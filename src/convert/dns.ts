import { ClientCoreType, clientCoreType, ClientType, type ClientInfo } from "../client";
import {
  defaultDnsPolicy,
  dnsNameserverOptions,
  dnsOverHttpsServers,
  dnsRuleOptions,
  type DNSPolicy,
} from "./dns-policy";
import { extractNodeDnsPolicy, nodeDnsConfig, type NodeDnsConfig, type NodeDnsPolicy } from "./node-dns-policy";
import { z } from "zod";

export const DNSPolicySchema = z.object({
  nameserver: z.enum(dnsNameserverOptions).default(defaultDnsPolicy.nameserver).describe("DNS nameserver 组"),
  rules: z.enum(dnsRuleOptions).default(defaultDnsPolicy.rules).describe("未命中规则流量 DNS 解析策略"),
});

export type { DNSPolicy } from "./dns-policy";

const extraFakeIpFilters = [
  // stun
  "+.stun.*.*",
  "+.stun.*.*.*",
  "+.stun.*.*.*.*",
  "+.stun.*.*.*.*.*",
  // ntp
  "time.*.com",
  "time.*.gov",
  "time.*.edu.cn",
  "time.*.apple.com",
  "time-ios.apple.com",
  "time1.*.com",
  "time2.*.com",
  "time3.*.com",
  "time4.*.com",
  "time5.*.com",
  "time6.*.com",
  "time7.*.com",
  "ntp.*.com",
  "ntp1.*.com",
  "ntp2.*.com",
  "ntp3.*.com",
  "ntp4.*.com",
  "ntp5.*.com",
  "ntp6.*.com",
  "ntp7.*.com",
  "*.time.edu.cn",
  "*.ntp.org.cn",
  "+.pool.ntp.org",
  "time1.cloud.tencent.com",
  // QQ 系列游戏相关
  "pingfore.qq.com",
  "localhost.weixin.qq.com",
  // 微信快速登录检测失败 (private, 与 connectivity check 不包含)
  "localhost.work.weixin.qq.com",
];

interface DnsNameserver {
  /** 默认 DNS, 用于解析 DNS 服务器 的域名, 必须为 ip */
  defaultDNS: string[];
  /** 可以直连的 DoH */
  directDoH: string[];
  /** 国外 DoH */
  foreignDoH: string[];
}

function dnsNameserver(): DnsNameserver {
  // 默认 DNS, 用于解析 DNS 服务器 的域名
  const defaultDNS = ["tls://223.5.5.5"];

  const directDoH = [...dnsOverHttpsServers.domestic];
  const foreignDoH = [...dnsOverHttpsServers.international];

  return { defaultDNS, directDoH, foreignDoH };
}

function followRules(url: string) {
  // Mihomo 在 URL 片段内用 & 分隔参数，已有 ECS 设置时保留原片段。
  return url + (url.includes("#") ? "&RULES" : "#RULES");
}

function dnsConfigForMihomo(policy: DNSPolicy["nameserver"], { proxyDns, domainPolicy }: NodeDnsConfig) {
  const { defaultDNS, directDoH, foreignDoH } = dnsNameserver();
  const nameservers = policy === "direct" ? directDoH : foreignDoH;

  return {
    enable: true,
    listen: ":1053",
    ipv6: true,
    "prefer-h3": false,
    "use-hosts": true,
    "use-system-hosts": true,
    "enhanced-mode": "fake-ip",
    "fake-ip-range": "198.18.0.1/16",
    "fake-ip-filter": ["*", "+.lan", "+.local", "geosite:connectivity-check", "geosite:private", ...extraFakeIpFilters],
    "default-nameserver": defaultDNS,
    // 无节点默认 DNS 时，改由普通 DNS 上游逐个跟随路由。
    nameserver: proxyDns ? nameservers : nameservers.map(followRules),
    ...proxyDns,
    "respect-rules": !!proxyDns,
    // 用于 direct 出口域名解析的 DNS 服务器, 不会 respect rules
    ...(policy === "strict"
      ? {
          "direct-nameserver": directDoH,
          "direct-nameserver-follow-policy": false,
        }
      : {}),
    "nameserver-policy": {
      // Mihomo 按顺序处理集合，机场域名可能同时命中国内集合。
      ...domainPolicy,
      "geosite:private": "system",
      ...(policy === "strict"
        ? {
            "geosite:cn,steam@cn,category-games@cn,microsoft@cn,apple@cn": directDoH,
          }
        : {}),
    },
  };
}

function dnsConfigForClashPremium(
  policy: DNSPolicy["nameserver"],
  { proxyDns, domainPolicy }: NodeDnsConfig,
  lookupGeoSite: (name: string) => string[],
) {
  // clash premium not support strict nameserver policy
  if (policy === "strict") {
    console.warn("[Warning] Clash Premium not support strict nameserver policy, use direct instead.");
  }

  const { defaultDNS, directDoH } = dnsNameserver();

  const domainNameserverPolicy: Record<string, string> = {};

  // extra geosite filters, cause clash premium not support using geosite in fake-ip-filter
  const privateDomains = lookupGeoSite("private");
  const connectivityCheckDomains = lookupGeoSite("connectivity-check");
  const fakeIpFilters = [...privateDomains, ...connectivityCheckDomains];

  // simulate geosite:private in nameserver-policy here.
  // clash premium not support using geosite in nameserver-policy
  // TODO: in future version, support simulate direct-nameserver with domain here.
  for (const domain of privateDomains) {
    domainNameserverPolicy[domain] = "system";
  }

  return {
    enable: true,
    listen: ":1053",
    ipv6: true,
    "enhanced-mode": "fake-ip",
    "fake-ip-range": "198.18.0.1/16",
    "fake-ip-filter": ["*", "+.lan", "+.local", ...fakeIpFilters, ...extraFakeIpFilters],
    "default-nameserver": defaultDNS,
    nameserver: directDoH,
    "nameserver-policy": { ...domainNameserverPolicy, ...domainPolicy },
    ...proxyDns,
    "follow-rule": true,
  };
}

export function dnsConfig(
  policy: DNSPolicy["nameserver"],
  client: ClientInfo,
  nodes: NodeDnsPolicy,
  lookupGeoSite: (name: string) => string[],
) {
  const coreType = clientCoreType(client.clientType);
  const nodeDns = nodeDnsConfig(nodes, coreType, client.supportsNodePolicy);

  switch (coreType) {
    case ClientCoreType.Mihomo:
      return dnsConfigForMihomo(policy, nodeDns);
    case ClientCoreType.ClashPremium:
      return dnsConfigForClashPremium(policy, nodeDns, lookupGeoSite);
  }
}

const moduleMeta = import.meta;
if ("main" in moduleMeta && moduleMeta.main) {
  const { extractGeoDomains } = await import("../geo/geoHelper");
  const domains = await extractGeoDomains(
    "https://github.com/MetaCubeX/meta-rules-dat/releases/download/latest/geosite.dat",
    ["connectivity-check", "private"],
  );
  const config = dnsConfig(
    "strict",
    { clientType: ClientType.Stash, clientPlatform: null },
    extractNodeDnsPolicy(undefined, []),
    (code) => domains[code] ?? [],
  );
  console.log(JSON.stringify(config, null, 2));
}
