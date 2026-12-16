import { z } from "zod";
import { ClientCoreType } from "../client";
import { dnsOverHttpsServers } from "./dns-policy";
import type { AnyJson } from "./type";

type Policy = Record<string, string | string[]>;

const ipv4 = z.ipv4();
const ipv6 = z.ipv6();
const hostname = z.hostname();

function isDomain(host: string) {
  return hostname.safeParse(host).success && !ipv4.safeParse(host).success;
}

/** 仅为 DNS 服务器本身生成精确直连规则，不将节点域名或凭据写入路由。 */
function directRule(address: string) {
  if (address === "system" || address === "dhcp://system") {
    return;
  }

  let host = address;
  if (!ipv6.safeParse(address).success) {
    const url = URL.parse(address.includes("://") ? address : "udp://" + address);
    if (!url || !["udp:", "tcp:", "tls:", "https:", "quic:", "h3:"].includes(url.protocol)) {
      return;
    }
    host = url.hostname.replace(/^\[|\]$/g, "").toLowerCase();
  }

  if (ipv4.safeParse(host).success) {
    return `IP-CIDR,${host}/32,DIRECT,no-resolve`;
  }
  if (ipv6.safeParse(host).success) {
    return `IP-CIDR6,${host}/128,DIRECT,no-resolve`;
  }
  if (isDomain(host)) {
    return `DOMAIN,${host},DIRECT`;
  }
}

function servers(value: unknown): string[] {
  const entries = Array.isArray(value) ? value : [value];
  return entries.filter((item): item is string => typeof item === "string" && !!item.trim());
}

function matches(pattern: string, domain: string) {
  if (pattern.startsWith("+.")) {
    return domain === pattern.slice(2) || domain.endsWith(pattern.slice(1));
  }
  if (pattern.startsWith("*.")) {
    const dot = domain.indexOf(".");
    return dot > 0 && domain.slice(dot) === pattern.slice(1);
  }
  return domain === pattern;
}

/** 提取订阅节点的 DNS 规则，为需要本地解析的订阅外节点保留默认 DoH。 */
export function extractNodeDnsPolicy(
  dns: AnyJson | undefined,
  proxies: AnyJson[],
  extraServers: readonly string[] = [],
) {
  const domains = new Set<string>();
  for (const { server } of proxies) {
    if (typeof server === "string" && isDomain(server)) {
      domains.add(server.toLowerCase());
    }
  }

  // 识别机场为节点域名配置的专用 DNS 的行为
  const defaults = servers(dns?.["proxy-server-nameserver"]);
  const dedicated = dns?.["proxy-server-nameserver-policy"];
  const source = dedicated && Object.keys(dedicated).length ? dedicated : dns?.["nameserver-policy"];
  const policy: Policy = {};
  const unmatched = new Set(domains);

  for (const [key, value] of Object.entries(source ?? {})) {
    const pattern = key.toLowerCase();
    const addresses = servers(value);
    if (!addresses.length || !isDomain(pattern.replace(/^[+*]\./, ""))) {
      continue;
    }

    for (const domain of domains) {
      if (matches(pattern, domain)) {
        unmatched.delete(domain);
        policy[pattern] = Array.isArray(value) ? addresses : addresses[0];
      }
    }
  }

  const directRules = new Set<string>();
  for (const address of [...defaults, ...Object.values(policy).flat()]) {
    const rule = directRule(address);
    if (rule) {
      directRules.add(rule);
    }
  }

  // 同一域名无法按节点区分解析策略，共用时保留机场配置。
  const extraPolicy: Policy = {};
  for (const server of extraServers) {
    const domain = server.toLowerCase();
    if (!isDomain(domain) || domains.has(domain)) {
      continue;
    }

    // 机场指定了节点默认 DNS，或其规则匹配该域名时，才单独指定国内 DoH。
    if (defaults.length || Object.keys(policy).some((pattern) => matches(pattern, domain))) {
      extraPolicy[domain] = [...dnsOverHttpsServers.domestic];
    } else {
      unmatched.add(domain);
    }
  }

  return { defaults, policy, unmatched, extraPolicy, directRules: [...directRules] };
}

export type NodeDnsPolicy = ReturnType<typeof extractNodeDnsPolicy>;

/** 将订阅和额外节点的解析策略写入内核支持的 DNS 字段。 */
export function nodeDnsConfig(nodes: NodeDnsPolicy, core: ClientCoreType, supportsNodePolicy?: boolean) {
  const premium = core === ClientCoreType.ClashPremium;
  const policy = { ...nodes.policy, ...nodes.extraPolicy };
  const hasPolicy = Object.keys(policy).length > 0;

  // Stash 从 iOS/tvOS 3.6、macOS 4.3 起支持 proxy-server-nameserver，5.1 起支持节点域名策略。
  // 当前未区分 Stash 平台，低于 5.1 或版本未知时统一回退到 nameserver-policy。
  // TODO: 能确认支持节点默认 DNS 后，无需分流时保留 proxy-server-nameserver。
  // 旧版 Mihomo 配置 proxy-server-nameserver 后，节点解析使用独立解析器，跳过 nameserver-policy。
  // 需要按域名分流时省略该字段，让节点解析回退到普通解析器。
  const legacy = premium ? !supportsNodePolicy : supportsNodePolicy === false && hasPolicy;
  const defaults = nodes.defaults.length ? nodes.defaults : [...dnsOverHttpsServers.domestic];

  if (!legacy) {
    return {
      proxyDns: {
        "proxy-server-nameserver": defaults,
        ...(hasPolicy ? { "proxy-server-nameserver-policy": policy } : {}),
      },
      domainPolicy: {},
    };
  }

  // 兼容路径没有节点默认 DNS，需在通用策略中逐个补齐未匹配的节点域名。
  for (const domain of nodes.unmatched) {
    policy[domain] = defaults;
  }

  return { proxyDns: undefined, domainPolicy: policy };
}

export type NodeDnsConfig = ReturnType<typeof nodeDnsConfig>;
