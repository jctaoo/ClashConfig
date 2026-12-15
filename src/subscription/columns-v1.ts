import type { LandingProxy } from "../landingProxies";
import { logLevels, SubscriptionParamsSchema, type SubscriptionParams } from "./params";

const options = { noConvert: 1, direct: 2, alwaysResolve: 4, allowQuic: 8 };
const levelShift = 4;
const presence = { username: 1, password: 2, udp: 4, udpEnabled: 8 };
const column = { name: 0, viaRegion: 1, server: 2, port: 3, username: 4, password: 5, flags: 6, region: 7 };
const columnCount = Object.keys(column).length;
const separator = "\0";

function escapeField(value: string) {
  return value.replaceAll("~", "~~").replaceAll(separator, "~0");
}

function unescapeField(value: string) {
  if (!value.includes("~")) {
    return value;
  }
  return value.replace(/~[~0]?/g, (token) => {
    if (token === "~") {
      throw new Error("Invalid field escape");
    }
    return token === "~~" ? "~" : separator;
  });
}

function readInteger(value: string) {
  const number = Number(value);
  if (!Number.isSafeInteger(number) || number < 0 || String(number) !== value) {
    throw new Error("Invalid integer");
  }
  return number;
}

function optionFlags(params: SubscriptionParams) {
  let flags = logLevels.indexOf(params.level) << levelShift;
  if (params.nameserver === "direct") {
    flags |= options.direct;
  }
  if (params.rules === "always-resolve") {
    flags |= options.alwaysResolve;
  }
  if (!params.quic) {
    flags |= options.allowQuic;
  }
  return flags;
}

function proxyFlags(proxy: LandingProxy["proxy"]) {
  let flags = 0;
  if (proxy.username !== undefined) {
    flags |= presence.username;
  }
  if (proxy.password !== undefined) {
    flags |= presence.password;
  }
  if (proxy.udp !== undefined) {
    flags |= presence.udp;
  }
  if (proxy.udp) {
    flags |= presence.udpEnabled;
  }
  return flags;
}

/** 按列写入代理，同一字段的值相邻，便于 Deflate 复用重复内容。 */
export function serializeV1(params: SubscriptionParams) {
  if (!params.convert) {
    return [String(options.noConvert), escapeField(params.sub), "", "", ""].join(separator);
  }

  const fields = [
    String(optionFlags(params)),
    params.sub,
    params.regions ?? "",
    String(params.rate ?? ""),
    params.filter ?? "",
  ];
  const start = fields.length;
  const count = params.landing.length;
  for (const [index, { name, viaRegion, region, proxy }] of params.landing.entries()) {
    const base = start + index;
    fields[base + column.name * count] = name;
    fields[base + column.viaRegion * count] = viaRegion;
    fields[base + column.server * count] = proxy.server;
    fields[base + column.port * count] = String(proxy.port);
    fields[base + column.username * count] = proxy.username ?? "";
    fields[base + column.password * count] = proxy.password ?? "";
    fields[base + column.flags * count] = String(proxyFlags(proxy));
    fields[base + column.region * count] = region ?? "";
  }
  return fields.map(escapeField).join(separator);
}

function readLandings(fields: string[]): LandingProxy[] {
  const count = fields.length / columnCount;
  if (!Number.isInteger(count)) {
    throw new Error("Incomplete landing columns");
  }

  const landings: LandingProxy[] = [];
  for (let i = 0; i < count; i++) {
    const flags = readInteger(fields[i + column.flags * count]);
    if (flags > 15) {
      throw new Error("Unknown landing flags");
    }
    if (flags & presence.udpEnabled && !(flags & presence.udp)) {
      throw new Error("Invalid landing flags");
    }

    const proxy: LandingProxy["proxy"] = {
      type: "socks5",
      server: fields[i + column.server * count],
      port: readInteger(fields[i + column.port * count]),
    };
    const username = fields[i + column.username * count];
    const password = fields[i + column.password * count];
    if (flags & presence.username) {
      proxy.username = username;
    } else if (username) {
      throw new Error("Unexpected username");
    }
    if (flags & presence.password) {
      proxy.password = password;
    } else if (password) {
      throw new Error("Unexpected password");
    }
    if (flags & presence.udp) {
      proxy.udp = Boolean(flags & presence.udpEnabled);
    }
    const landing: LandingProxy = {
      name: fields[i + column.name * count],
      viaRegion: fields[i + column.viaRegion * count],
      proxy,
    };
    const region = fields[i + column.region * count];
    if (region) {
      landing.region = region;
    }
    landings.push(landing);
  }
  return landings;
}

/** 还原 v1 的五个固定字段和八列落地代理，并校验配置。 */
export function parseV1(text: string): SubscriptionParams {
  const [bits, sub, regions, rate, filter, ...landings] = text.split(separator).map(unescapeField);
  if (filter === undefined) {
    throw new Error("Incomplete subscription header");
  }

  const flags = readInteger(bits);
  if (flags >= logLevels.length << levelShift) {
    throw new Error("Invalid subscription flags");
  }
  const convert = !(flags & options.noConvert);
  if (!convert && (flags !== options.noConvert || regions || rate || filter || landings.length)) {
    throw new Error("Unexpected optimization parameters");
  }

  return SubscriptionParamsSchema.parse({
    sub,
    convert,
    nameserver: flags & options.direct ? "direct" : "strict",
    rules: flags & options.alwaysResolve ? "always-resolve" : "remote",
    quic: !(flags & options.allowQuic),
    level: logLevels[flags >> levelShift],
    regions: regions || undefined,
    rate: rate ? readInteger(rate) : undefined,
    filter: filter || undefined,
    landing: readLandings(landings),
  });
}
