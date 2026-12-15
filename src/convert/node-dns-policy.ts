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

/** 保留能匹配机场节点的精确域名、后缀和单级通配规则，交由内核决定匹配优先级。 */
export function extractNodeDnsPolicy(dns: AnyJson | undefined, proxies: AnyJson[]) {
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

  return { defaults, policy, unmatched, directRules: [...directRules] };
}

export type NodeDnsPolicy = ReturnType<typeof extractNodeDnsPolicy>;

/** 将机场策略放入内核支持的 DNS 字段，避免节点默认 DNS 绕过普通域名策略。 */
export function nodeDnsConfig(nodes: NodeDnsPolicy, core: ClientCoreType, supportsNodePolicy?: boolean) {
  const premium = core === ClientCoreType.ClashPremium;
  const hasPolicy = Object.keys(nodes.policy).length > 0;
  // 仅旧版 Mihomo 有匹配策略时省略节点默认 DNS。未知内核版本沿用原配置。
  const legacy = premium ? !supportsNodePolicy : supportsNodePolicy === false && hasPolicy;
  const defaults = nodes.defaults.length ? nodes.defaults : [...dnsOverHttpsServers.domestic];

  if (!legacy) {
    return {
      proxyDns: {
        "proxy-server-nameserver": defaults,
        ...(hasPolicy ? { "proxy-server-nameserver-policy": nodes.policy } : {}),
      },
      domainPolicy: {},
    };
  }

  const domainPolicy = { ...nodes.policy };
  for (const domain of nodes.unmatched) {
    domainPolicy[domain] = defaults;
  }

  return { proxyDns: undefined, domainPolicy };
}

export type NodeDnsConfig = ReturnType<typeof nodeDnsConfig>;
