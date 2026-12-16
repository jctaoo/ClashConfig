import assert from "node:assert/strict";
import { afterEach, beforeEach, test, vi } from "vitest";
import { ClientType } from "../src/client";
import { convertClashConfig } from "../src/convert/convert";
import { dnsOverHttpsServers } from "../src/convert/dns-policy";
import { LandingProxyConfigError, parseLandingProxies, type LandingProxy } from "../src/landingProxies";
import worker from "../src/index";
import { dumpYAML, parseYAML } from "../src/utils";
import { buildSubscriptionPath } from "../src/client/lib/subscription-link";
import { env, type KvEntry } from "./fixtures/cloudflare-workers";
import { extractGeoDomains } from "../src/geo/geoHelper";

vi.mock("../src/geo/geoHelper", () => ({ extractGeoDomains: vi.fn() }));

type ConversionOptions = Parameters<typeof convertClashConfig>[0];

function landing(overrides: Partial<LandingProxy> = {}): LandingProxy {
  return {
    name: "🇸🇬 新加坡落地",
    viaRegion: "hk",
    proxy: {
      type: "socks5",
      server: "landing.example.invalid",
      port: 443,
      username: "test-user",
      password: "test-secret",
    },
    ...overrides,
  };
}

function airportConfig() {
  return {
    proxies: [
      { name: "HK Low x1", type: "ss", server: "192.0.2.1", port: 443, cipher: "aes-256-gcm", password: "airport" },
      { name: "HK High x3", type: "ss", server: "192.0.2.2", port: 443, cipher: "aes-256-gcm", password: "airport" },
      { name: "JP Low x1", type: "ss", server: "192.0.2.3", port: 443, cipher: "aes-256-gcm", password: "airport" },
    ],
  };
}

function convert(landingProxies?: LandingProxy[], overrides: Partial<ConversionOptions> = {}) {
  return convertClashConfig({
    config: airportConfig(),
    profile: "Test",
    clientType: ClientType.ClashVerge,
    clientPlatform: "windows",
    dnsPolicy: { nameserver: "strict", rules: "remote" },
    disableQuic: true,
    logLevel: "warning",
    extra: { lookupGeoSite: () => [] },
    landingProxies,
    ...overrides,
  });
}

const groupsWithLandingChoices = [
  "⚙️ 节点选择",
  "🌍 国外媒体",
  "💸 AI Services",
  "💸 Google AI Services",
  "🪙 Bybit",
  "🅿️ PikPak",
  "📲 电报消息",
  "📢 谷歌服务",
  "🍎 苹果服务",
  "Ⓜ️ 微软服务",
];

beforeEach(() => {
  vi.spyOn(console, "log").mockImplementation(() => {});
  vi.spyOn(globalThis, "fetch").mockRejectedValue(new Error("Tests must not fetch external resources"));
  vi.mocked(extractGeoDomains).mockReset().mockRejectedValue(new Error("Tests must provide geosite domain fixtures"));
});

afterEach(() => {
  vi.restoreAllMocks();
});

test("omitted and empty landing configurations preserve the original groups and automatic modes", () => {
  const original = convert();
  assert.deepEqual(convert([]), original);
  assert.deepEqual(original.proxies, airportConfig().proxies);
  const modes = original["proxy-groups"].filter((group: { type: string }) => group.type !== "select");
  assert.equal(modes.length, 4);
  assert.ok(modes.every((group: Record<string, unknown>) => group["include-all"] === true));
  assert.doesNotThrow(() => convert([], { clientType: ClientType.Stash }));
});

test("landing schema normalizes region IDs and rejects invalid or unsupported fields without exposing credentials", () => {
  assert.deepEqual(parseLandingProxies(undefined), []);
  assert.equal(parseLandingProxies([landing({ viaRegion: " HK " })])[0].viaRegion, "hk");
  assert.equal(parseLandingProxies([landing({ region: " SG " })])[0].region, "sg");

  const invalidValues = [
    null,
    {},
    [landing({ name: " " })],
    [landing({ viaRegion: "missing-region" })],
    [landing({ region: "missing-region" })],
    [landing(), landing()],
    [{ ...landing(), proxy: { ...landing().proxy, type: "http" } }],
    [{ ...landing(), proxy: { ...landing().proxy, port: 0 } }],
    [{ ...landing(), proxy: { ...landing().proxy, port: 65536 } }],
    [{ ...landing(), proxy: { ...landing().proxy, port: 443.5 } }],
    [{ ...landing(), proxy: { ...landing().proxy, server: " " } }],
    [{ ...landing(), proxy: { ...landing().proxy, "dialer-proxy": "DIRECT" } }],
  ];

  for (const value of invalidValues) {
    assert.throws(
      () => parseLandingProxies(value),
      (error) => {
        assert.ok(error instanceof LandingProxyConfigError);
        assert.ok(!error.message.includes("test-secret"));
        return true;
      },
    );
  }
});

test.each([ClientType.ClashVerge, ClientType.Stash])(
  "multiple landings keep regional dialers and append to node selection and nine business groups for client %i",
  (clientType) => {
    const landings = [landing(), landing({ name: "日本落地", viaRegion: "jp" })];
    const baseline = convert(undefined, { clientType });
    const config = convert(landings, { clientType });

    for (const [index, expectedDialer] of ["🇭🇰 香港节点", "🇯🇵 日本节点"].entries()) {
      const item = landings[index];
      const nodeName = item.name;
      const node = config.proxies.find((proxy: { name: string }) => proxy.name === nodeName);
      assert.deepEqual(node, { ...item.proxy, name: nodeName, udp: false, "dialer-proxy": expectedDialer });
      const group = config["proxy-groups"].find((group: { name: string }) => group.name === `${item.name}组`);
      assert.deepEqual(group.proxies, [nodeName]);
    }

    for (const name of groupsWithLandingChoices) {
      const group = config["proxy-groups"].find((group: { name: string }) => group.name === name);
      const original = baseline["proxy-groups"].find((group: { name: string }) => group.name === name);
      assert.deepEqual(group.proxies, [...original.proxies, ...landings.map((item) => `${item.name}组`)]);
    }

    for (const name of ["🔰 模式选择", "🇯🇵 日本节点", "🇭🇰 香港节点", "🇨🇳 国内网站", "🐟 漏网之鱼"]) {
      const original = baseline["proxy-groups"].find((group: { name: string }) => group.name === name);
      const group = config["proxy-groups"].find((group: { name: string }) => group.name === name);
      assert.deepEqual(group, original);
    }
  },
);

test.each([ClientType.ClashVerge, ClientType.Stash])(
  "automatic modes include landings and regional dialers contain filtered airport nodes for client %i",
  (clientType) => {
    const config = convert([landing()], {
      clientType,
      filter: { label: "HK only", regions: ["HK"], maxBillingRate: 1, excludeRegex: "high" },
    });
    assert.deepEqual(
      config.proxies.map((proxy: { name: string }) => proxy.name),
      ["HK Low x1", "🇸🇬 新加坡落地"],
    );

    const modes = config["proxy-groups"].filter((group: { type: string }) => group.type !== "select");
    assert.equal(modes.length, 4);
    for (const group of modes) {
      assert.equal(group["include-all"], true);
      assert.equal(group.proxies, undefined);
    }

    const dialer = config["proxy-groups"].find((group: { name: string }) => group.name === "🇭🇰 香港节点");
    assert.deepEqual(dialer.proxies, ["HK Low x1"]);
    assert.equal(config.proxies.at(-1)["dialer-proxy"], dialer.name);
    assert.ok(!config["proxy-groups"].some((group: { name: string }) => group.name === "🇸🇬 新加坡节点"));
  },
);

test.each([ClientType.ClashVerge, ClientType.Stash])(
  "missing or filtered-out dialer regions fail for client %i",
  (clientType) => {
    assert.throws(
      () => convert([landing({ viaRegion: "us" })], { clientType }),
      /no airport nodes in region us after filtering/,
    );

    const filters = [
      { label: "JP only", regions: ["JP"] },
      { label: "Low rate", maxBillingRate: 0.5 },
      { label: "Exclude HK", excludeRegex: "hk" },
    ];
    for (const filter of filters) {
      assert.throws(
        () => convert([landing()], { clientType, filter }),
        /no airport nodes in region hk after filtering/,
      );
    }
  },
);

test("landing names and generated groups cannot collide with nodes, groups, builtins, or each other", () => {
  for (const name of ["HK Low x1", "🇭🇰 香港节点", "DIRECT", "💸 AI Services"]) {
    assert.throws(() => convert([landing({ name })]), /Duplicate or reserved proxy name/);
  }

  const config = airportConfig();
  config.proxies.push({ ...config.proxies[0], name: "🇸🇬 新加坡落地组" });
  assert.throws(() => convert([landing()], { config }), /Duplicate or reserved proxy name/);
  assert.throws(() => convert([landing(), landing({ name: "🇸🇬 新加坡落地组" })]), /Duplicate or reserved proxy name/);
});

test("existing airport dialer references cannot create cycles through the new landing business choices", () => {
  const config = airportConfig();
  Object.assign(config.proxies[0], { "dialer-proxy": "💸 AI Services" });
  assert.throws(() => convert([landing()], { config }), /Proxy reference cycle/);
});

test("cycle checks include implicit node references in automatic groups", () => {
  for (const name of ["♻️ 延迟选优", "🚑 故障转移", "⚖️ 负载均衡(散列)", "☁️ 负载均衡(轮询)"]) {
    const config = airportConfig();
    Object.assign(config.proxies[0], { "dialer-proxy": name });
    assert.throws(() => convert([landing()], { config }), /Proxy reference cycle/);
  }
});

test("dangling airport dialer references are reported when landing proxies are enabled", () => {
  const config = airportConfig();
  Object.assign(config.proxies[0], { "dialer-proxy": "Deleted upstream group" });
  assert.throws(() => convert([landing()], { config }), /Unknown proxy reference: Deleted upstream group/);
});

test("UDP is opt-in and SOCKS5 authentication is optional", () => {
  const config = convert([landing({ proxy: { type: "socks5", server: "192.0.2.10", port: 1080, udp: true } })]);
  const node = config.proxies.at(-1);
  assert.equal(node.udp, true);
  assert.equal(node.username, undefined);
  assert.equal(node.password, undefined);
});

test.each([ClientType.MihomoBare, ClientType.Stash])(
  "native node DNS isolates UDP landings from airport defaults and suffix rules for client %i",
  (clientType) => {
    const airport = airportConfig();
    airport.proxies[0].server = "hk.example.invalid";
    const defaults = ["192.0.2.53"];
    const suffix = { "+.example.invalid": "192.0.2.54" };
    const dns = { "proxy-server-nameserver": defaults, "proxy-server-nameserver-policy": suffix };
    const udp = landing({ proxy: { ...landing().proxy, udp: true } });
    const shared = landing({ name: "shared", proxy: { ...udp.proxy, server: "HK.example.invalid" } });
    const config = convert([udp, shared], { clientType, supportsNodePolicy: true, config: { ...airport, dns } });

    assert.deepEqual(config.dns["proxy-server-nameserver"], defaults);
    assert.deepEqual(config.dns["proxy-server-nameserver-policy"], {
      ...suffix,
      [udp.proxy.server]: dnsOverHttpsServers.domestic,
    });
    assert.equal(config.dns["nameserver-policy"][udp.proxy.server], undefined);
  },
);

test("UDP landings reuse the built-in default unless an airport suffix matches", () => {
  const udp = landing({ proxy: { ...landing().proxy, udp: true } });
  const options = { clientType: ClientType.MihomoBare, supportsNodePolicy: true };
  assert.deepEqual(convert([udp], options).dns, convert([], options).dns);

  const airport = airportConfig();
  airport.proxies[0].server = "hk.example.invalid";
  const suffix = { "+.example.invalid": "192.0.2.54" };
  const config = { ...airport, dns: { "nameserver-policy": suffix } };
  assert.deepEqual(convert([udp], { ...options, config }).dns["proxy-server-nameserver-policy"], {
    ...suffix,
    [udp.proxy.server]: dnsOverHttpsServers.domestic,
  });
});

test("without airport DNS only legacy Stash needs an explicit default for a UDP landing", () => {
  const udp = landing({ proxy: { ...landing().proxy, udp: true } });
  const mihomo = { clientType: ClientType.MihomoBare, supportsNodePolicy: false };
  assert.deepEqual(convert([udp], mihomo).dns, convert([], mihomo).dns);

  const stash = { clientType: ClientType.Stash, supportsNodePolicy: false };
  const { dns } = convert([udp], stash);
  assert.deepEqual(dns["nameserver-policy"], { [udp.proxy.server]: dnsOverHttpsServers.domestic });
  assert.equal(dns["proxy-server-nameserver"], undefined);
  assert.equal(dns["proxy-server-nameserver-policy"], undefined);
});

test("airport defaults only require an override for UDP domains on supported clients", () => {
  function options(supportsNodePolicy = true) {
    const config = { ...airportConfig(), dns: { "proxy-server-nameserver": ["192.0.2.53"] } };
    return { clientType: ClientType.MihomoBare, supportsNodePolicy, config };
  }

  const udp = landing({ proxy: { ...landing().proxy, udp: true } });
  const ip = landing({ proxy: { ...udp.proxy, server: "192.0.2.10" } });
  const baseline = convert([], options()).dns;
  assert.deepEqual(convert([landing()], options()).dns, baseline);
  assert.deepEqual(convert([ip], options()).dns, baseline);
  assert.deepEqual(convert([ip], options(false)).dns, baseline);
  assert.deepEqual(convert([udp], options()).dns["proxy-server-nameserver-policy"], {
    [udp.proxy.server]: dnsOverHttpsServers.domestic,
  });
});

test.each([ClientType.MihomoBare, ClientType.Stash])(
  "legacy client %i separates UDP landing DNS even when the airport only supplies a default",
  (clientType) => {
    const airport = airportConfig();
    airport.proxies[0].server = "hk.airport.example";
    const defaults = ["192.0.2.53"];
    const udp = landing({ proxy: { ...landing().proxy, udp: true } });
    const { dns } = convert([udp], {
      clientType,
      supportsNodePolicy: false,
      config: { ...airport, dns: { "proxy-server-nameserver": defaults } },
    });

    assert.equal(dns["proxy-server-nameserver"], undefined);
    assert.equal(dns["proxy-server-nameserver-policy"], undefined);
    assert.deepEqual(dns["nameserver-policy"]["hk.airport.example"], defaults);
    assert.deepEqual(dns["nameserver-policy"][udp.proxy.server], dnsOverHttpsServers.domestic);
  },
);

test("legacy Mihomo preserves airport DNS rules without adding a landing override", () => {
  const airport = airportConfig();
  airport.proxies[0].server = "hk.airport.example";
  const resolver = "tcp://dns.airport.example:5353";
  const config = convert([landing()], {
    clientType: ClientType.MihomoBare,
    supportsNodePolicy: false,
    config: { ...airport, dns: { "nameserver-policy": { "+.airport.example": resolver } } },
  });

  assert.equal(config.dns["proxy-server-nameserver"], undefined);
  assert.equal(config.dns["nameserver-policy"]["+.airport.example"], resolver);
  assert.equal(config.dns["nameserver-policy"][landing().proxy.server], undefined);
});

test("Stash landings retain chained proxies and supported group icons without DNS overrides", () => {
  const landings = [
    landing(),
    landing({ name: "日本落地", viaRegion: "jp", proxy: { type: "socks5", server: "192.0.2.10", port: 1080 } }),
  ];
  const config = convert(landings, {
    clientType: ClientType.Stash,
    extra: { lookupGeoSite: (code) => (code === "private" ? ["+.lan.example"] : ["connectivity.example"]) },
  });

  assert.equal(config.dns["follow-rule"], true);
  assert.equal(config.dns["respect-rules"], undefined);
  assert.equal(config.dns["nameserver-policy"][landings[0].proxy.server], undefined);
  assert.equal(config.dns["nameserver-policy"]["192.0.2.10"], undefined);
  assert.equal(config.dns["nameserver-policy"]["+.lan.example"], "system");
  assert.ok(config.dns["fake-ip-filter"].includes("connectivity.example"));
  assert.ok(config["proxy-groups"].every((group: { icon?: string }) => !group.icon?.endsWith(".svg")));
});

function subscriptionPath(landingProxies: LandingProxy[], convert = true, regions = "") {
  return buildSubscriptionPath({
    subUrl: "https://subscription.example.invalid",
    dnsPolicy: { nameserver: "strict", rules: "remote" },
    convert,
    quic: true,
    level: "warning",
    regions,
    rate: "",
    excludeInfoNodes: false,
    filter: "",
    landingProxies,
  });
}

function requestSubscription(path: string, userAgent = "clash-verge/v2.4.2") {
  const url = new URL(path, "https://worker.example.invalid");
  return worker.fetch(new Request(url, { headers: { "User-Agent": userAgent } }));
}

test.each(["clash-verge/v2.4.2", "Stash/3.2.5"])(
  "web link generates chained YAML without a Token for %s",
  async (ua) => {
    vi.mocked(fetch).mockResolvedValue(new Response(dumpYAML(airportConfig())));
    vi.mocked(extractGeoDomains).mockResolvedValue({ private: [], "connectivity-check": [] });
    const first = landing();
    first.proxy.password = "密码 +&=#%2B🔑";
    const second = landing({
      name: "日本落地",
      viaRegion: "jp",
      proxy: { type: "socks5", server: "192.0.2.20", port: 1080, udp: true },
    });
    const path = await subscriptionPath([first, second]);
    const params = new URL(path, "https://worker.example.invalid").searchParams;
    assert.deepEqual([...params.keys()], ["p"]);
    assert.match(params.get("p")!, /^1\.[A-Za-z0-9_-]+$/);
    const response = await requestSubscription(path, ua);
    assert.equal(response.status, 200);
    const config = parseYAML(await response.text()) as ReturnType<typeof convert>;
    assert.equal(config.proxies.at(-2).password, first.proxy.password);
    assert.equal(config.proxies.at(-2)["dialer-proxy"], "🇭🇰 香港节点");
    assert.equal(config.proxies.at(-1)["dialer-proxy"], "🇯🇵 日本节点");
    assert.equal(config.proxies.at(-1).server, second.proxy.server);
    assert.equal(config.proxies.at(-1).udp, true);
    assert.equal(config.proxies.at(-1).password, undefined);
    const selection = config["proxy-groups"].find((group: { name: string }) => group.name === "⚙️ 节点选择");
    assert.deepEqual(selection.proxies.slice(-2), [`${first.name}组`, "日本落地组"]);

    const logs = JSON.stringify(vi.mocked(console.log).mock.calls);
    assert.ok(!logs.includes(first.proxy.password));
    assert.ok(!logs.includes("landing="));
    assert.ok(!logs.includes(params.get("p")!));
  },
);

test("repeated plain landing values produce the same ordered proxies as a compressed link", async () => {
  const landings = [landing(), landing({ name: "日本落地", viaRegion: "jp" })];
  const plain = new URLSearchParams({ sub: "https://subscription.example.invalid" });
  for (const item of landings) {
    plain.append("landing", JSON.stringify(item));
  }

  const yaml = dumpYAML(airportConfig());
  vi.mocked(fetch).mockImplementation(async () => new Response(yaml));
  const original = await requestSubscription("/sub?" + plain);
  const packed = await requestSubscription(await subscriptionPath(landings));
  assert.equal(original.status, 200);
  assert.equal(packed.status, 200);
  assert.equal(await original.text(), await packed.text());
});

test("invalid landing parameters fail before fetching the subscription", async () => {
  const badPort = { ...landing(), proxy: { ...landing().proxy, port: 0 } };
  assert.equal(await subscriptionPath([badPort]), "");
  assert.equal(await subscriptionPath([landing(), landing()]), "");
  const plain = new URLSearchParams({
    sub: "https://subscription.example.invalid",
    landing: JSON.stringify(landing()),
  });
  for (const value of ["", "test-secret", "[]", JSON.stringify(badPort), JSON.stringify(landing())]) {
    const response = await requestSubscription("/sub?" + plain + "&landing=" + encodeURIComponent(value));
    assert.equal(response.status, 400);
    assert.ok(!(await response.text()).includes("test-secret"));
  }
  assert.equal(vi.mocked(fetch).mock.calls.length, 0);
});

test("obsolete landingProxies parameters cannot silently drop the configured exit", async () => {
  const response = await requestSubscription("/sub?sub=https%3A%2F%2Fsubscription.example.invalid&landingProxies=old");
  assert.equal(response.status, 400);
  assert.equal(vi.mocked(fetch).mock.calls.length, 0);
});

test("disabled optimization omits landings and preserves upstream YAML", async () => {
  const yaml = dumpYAML(airportConfig());
  vi.mocked(fetch).mockImplementation(async () => new Response(yaml));
  const path = await subscriptionPath([landing()], false);
  assert.ok(!path.includes("landing"));
  const response = await requestSubscription(path);
  assert.equal(await response.text(), yaml);

  const plain = new URLSearchParams({
    sub: "https://subscription.example.invalid",
    convert: "false",
    landing: "invalid",
  });
  const original = await requestSubscription("/sub?" + plain);
  assert.equal(await original.text(), yaml);
});

test("a filtered out landing region returns HTTP 400 without a Token", async () => {
  vi.mocked(fetch).mockResolvedValue(new Response(dumpYAML(airportConfig())));
  const response = await requestSubscription(await subscriptionPath([landing()], true, "JP"));
  assert.equal(response.status, 400);
  assert.match(await response.text(), /no airport nodes/);
});

function tokenRequest(landingProxies: unknown, userAgent = "clash-verge/v2.4.2") {
  const subInfo = {
    token: `sk-${"a".repeat(32)}`,
    label: "Token integration",
    url: "https://subscription.example.invalid",
    filter: { label: "Default" },
    landingProxies,
  };
  const cacheValue = JSON.stringify({ content: airportConfig(), headers: { rawHeaders: {} } });
  vi.spyOn(env.KV, "getWithMetadata").mockImplementation(async (keys: string[]) => {
    return new Map<string, KvEntry>(
      keys.map((key) => [
        key,
        key.startsWith("kv:")
          ? { value: JSON.stringify(subInfo), metadata: { updatedAt: 1 } }
          : { value: cacheValue, metadata: { kvUpdatedAt: 1 } },
      ]),
    );
  });

  return worker.fetch(
    new Request(`https://worker.example.invalid/${subInfo.token}`, { headers: { "User-Agent": userAgent } }),
  );
}

test("Token subscriptions generate landing YAML from KV without leaking credentials into conversion logs", async () => {
  const logs: unknown[][] = [];
  vi.spyOn(console, "log").mockImplementation((...args: unknown[]) => {
    logs.push(args);
  });
  const response = await tokenRequest([landing()]);
  assert.equal(response.status, 200);
  const content = parseYAML(await response.text()) as ReturnType<typeof convert>;
  assert.equal(content.proxies.at(-1)["dialer-proxy"], "🇭🇰 香港节点");
  assert.equal(content.proxies.at(-1).password, "test-secret");
  assert.ok(!JSON.stringify(logs).includes("test-secret"));
  assert.equal(
    content["proxy-groups"].filter((group: { name: string }) => group.name === `${landing().name}组`).length,
    1,
  );
});

test("FlClash on Windows can download a Token subscription with a landing proxy", async () => {
  const response = await tokenRequest([landing()], "FlClash/v0.9.4 clash-verge Platform/windows");
  assert.equal(response.status, 200);
  const content = parseYAML(await response.text()) as ReturnType<typeof convert>;
  const node = content.proxies.at(-1);
  assert.equal(node["dialer-proxy"], "🇭🇰 香港节点");
  assert.equal(node.udp, false);
});

test("a FlClash mention in an unrelated User-Agent does not grant subscription access", async () => {
  const response = await tokenRequest(undefined, "Mozilla/5.0 FlClash/v0.9.4");
  assert.equal(response.status, 400);
  assert.equal(vi.mocked(env.KV.getWithMetadata).mock.calls.length, 0);
});

test.each(["FlClash/v0.9.4 clash-verge Platform/windows", "Stash/5.1.0"])(
  "%s groups exits by destination and keeps each dialer on Token and web subscriptions",
  async (ua) => {
    vi.mocked(extractGeoDomains).mockResolvedValue({ private: [], "connectivity-check": [] });
    vi.mocked(fetch).mockResolvedValue(new Response(dumpYAML(airportConfig())));
    const exits = [
      landing({ name: "新加坡落地1", region: "sg" }),
      landing({ name: "独立出口" }),
      landing({ name: "日本落地1", region: "jp" }),
      landing({ name: "新加坡落地2", region: "SG", viaRegion: "jp" }),
    ];
    const path = await subscriptionPath(exits);
    assert.match(path, /^\/sub\?p=1\./);
    const web = await requestSubscription(path, ua);
    const token = await tokenRequest(exits, ua);
    for (const response of [web, token]) {
      assert.equal(response.status, 200);
      const config = parseYAML(await response.text()) as ReturnType<typeof convert>;
      const groups = config["proxy-groups"];
      const group = (name: string) => groups.find((item: { name: string }) => item.name === name);
      assert.deepEqual(group("🇸🇬 新加坡落地").proxies, ["新加坡落地1", "新加坡落地2"]);
      assert.deepEqual(group("独立出口组").proxies, ["独立出口"]);
      assert.deepEqual(group("🇯🇵 日本落地").proxies, ["日本落地1"]);
      assert.deepEqual(group("🇯🇵 日本节点").proxies, ["JP Low x1"]);
      assert.equal(group("🇯🇵 日本落地").icon, group("🇯🇵 日本节点").icon);
      if (ua.startsWith("Stash")) {
        assert.equal(group("🇸🇬 新加坡落地").icon, undefined);
      } else {
        assert.match(group("🇸🇬 新加坡落地").icon, /\/sg\.svg$/);
      }
      for (const name of groupsWithLandingChoices) {
        const choices = group(name).proxies;
        assert.deepEqual(choices.slice(-3), ["🇸🇬 新加坡落地", "独立出口组", "🇯🇵 日本落地"]);
        assert.equal(choices.indexOf("🇸🇬 新加坡落地"), choices.length - 3);
      }
      const dialer = (name: string) =>
        config.proxies.find((node: { name: string }) => node.name === name)["dialer-proxy"];
      assert.equal(dialer("新加坡落地1"), "🇭🇰 香港节点");
      assert.equal(dialer("新加坡落地2"), "🇯🇵 日本节点");
    }
  },
);

test("regional landing names cannot shadow a generated group or an airport node", () => {
  for (const name of ["🇸🇬 新加坡落地", "HK Low x1"]) {
    assert.throws(() => convert([landing({ name, region: "sg" })]), /Duplicate or reserved proxy name/);
  }
});

test("Token subscriptions without landing configuration retain their existing behavior", async () => {
  const response = await tokenRequest(undefined);
  assert.equal(response.status, 200);
  const content = parseYAML(await response.text()) as ReturnType<typeof convert>;
  assert.equal(content.proxies.length, airportConfig().proxies.length);
  assert.ok(content["proxy-groups"].some((group: Record<string, unknown>) => group["include-all"] === true));
});

test("invalid Token landing configuration returns HTTP 400 without credentials", async () => {
  const response = await tokenRequest([{ ...landing(), proxy: { ...landing().proxy, port: 0 } }]);
  assert.equal(response.status, 400);
  const message = await response.text();
  assert.match(message, /Invalid landingProxies/);
  assert.ok(!message.includes("test-secret"));
});

test("a Token landing whose dialer region is unavailable returns HTTP 400", async () => {
  const response = await tokenRequest([landing({ viaRegion: "us" })]);
  assert.equal(response.status, 400);
  assert.match(await response.text(), /no airport nodes in region us after filtering/);
});

test.each(["Stash/3.2.5 Clash/1.9.0", "Stash/4.1.0 Clash/1.9.0"])(
  "Stash Token requests generate chained landing YAML for %s",
  async (userAgent) => {
    vi.mocked(extractGeoDomains).mockResolvedValue({
      private: ["+.lan.example"],
      "connectivity-check": ["connectivity.example"],
    });
    const landings = [landing(), landing({ name: "日本落地", viaRegion: "jp" })];
    const response = await tokenRequest(landings, userAgent);
    assert.equal(response.status, 200);
    const content = parseYAML(await response.text()) as ReturnType<typeof convert>;

    assert.deepEqual(
      content.proxies.slice(-2).map((proxy: Record<string, unknown>) => proxy["dialer-proxy"]),
      ["🇭🇰 香港节点", "🇯🇵 日本节点"],
    );
    assert.equal(content.dns["follow-rule"], true);
    assert.equal(content.dns["nameserver-policy"][landings[0].proxy.server], undefined);
    assert.equal(content.dns["nameserver-policy"]["+.lan.example"], "system");
    assert.ok(content["proxy-groups"].every((group: { icon?: string }) => !group.icon?.endsWith(".svg")));
    assert.ok(
      content["proxy-groups"]
        .filter((group: { type: string }) => group.type !== "select")
        .every((group: Record<string, unknown>) => group["include-all"] === true),
    );
    for (const name of groupsWithLandingChoices) {
      const group = content["proxy-groups"].find((group: { name: string }) => group.name === name);
      assert.deepEqual(
        group.proxies.slice(-2),
        landings.map((item) => `${item.name}组`),
      );
    }

    assert.equal(vi.mocked(extractGeoDomains).mock.calls.length, 1);
    assert.deepEqual(vi.mocked(extractGeoDomains).mock.calls[0], [env.geosite, ["private", "connectivity-check"]]);
  },
);

test("Stash Token requests still reject invalid landing configurations", async () => {
  const response = await tokenRequest([{ ...landing(), proxy: { ...landing().proxy, port: 0 } }], "Stash/3.2.5");
  assert.equal(response.status, 400);
  assert.match(await response.text(), /Invalid landingProxies/);
  assert.equal(vi.mocked(extractGeoDomains).mock.calls.length, 0);
});
