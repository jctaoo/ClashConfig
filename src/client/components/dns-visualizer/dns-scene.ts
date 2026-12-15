import type { DNSPolicy } from "../../../convert/dns-policy";

export const exits = ["proxy", "direct"] as const;
export type Exit = (typeof exits)[number];
export type GeoIpOutcome = "matched" | "missed" | "skipped";

const sites = {
  domestic: {
    domain: "shop.example",
    region: "cn",
    sublabel: "国内小众站",
    ruleIp: "118.24.x.x",
    directIp: "101.200.x.x",
  },
  overseas: {
    domain: "news.example",
    region: "overseas",
    sublabel: "海外小众站",
    ruleIp: "198.51.100.x",
    directIp: "203.0.113.x",
  },
} as const;

export type SiteOrigin = keyof typeof sites;
export const siteOrigins = Object.keys(sites) as SiteOrigin[];
type Site = (typeof sites)[SiteOrigin];

export interface SceneInput extends DNSPolicy {
  origin: SiteOrigin;
  fallback: Exit;
}

export interface DnsQuery {
  purpose: "rule" | "direct-dial";
  resolver: "domestic" | "international";
  configKey: "nameserver" | "direct-nameserver";
  resultIp: string;
  resultRegion: Site["region"];
  reusedForDirectDial: boolean;
  exposedToDomesticDns: boolean;
}

interface Scenario {
  site: Site;
  defaultResolver: DnsQuery["resolver"];
  geoIpOutcome: GeoIpOutcome;
}

// 代理可以跳过本地解析。演示中的直连总有建连地址，来源是首轮复用或独立查询。
export type DnsScene = Scenario &
  (
    | { destination: "proxy"; queries: readonly [] | readonly [DnsQuery] }
    | { destination: "direct"; queries: readonly [DnsQuery] | readonly [DnsQuery, DnsQuery] }
  );

/** 演示未命中域名规则、首次仅带域名的 TCP 请求。样本 IP 归属固定，不发起实际查询。 */
export function buildDnsScene({ nameserver, rules, fallback, origin }: SceneInput): DnsScene {
  const site = sites[origin];
  const defaultResolver: DnsQuery["resolver"] = nameserver === "direct" ? "domestic" : "international";
  const geoIpOutcome = evaluateGeoIp(rules, site.region);
  const destination = geoIpOutcome === "matched" ? "direct" : fallback;
  const scenario = { site, defaultResolver, geoIpOutcome };
  const lookup = geoIpOutcome === "skipped" ? undefined : ruleQuery(scenario, destination);

  if (destination === "proxy") {
    return { ...scenario, destination, queries: lookup ? [lookup] : [] };
  }

  if (lookup?.reusedForDirectDial) {
    return { ...scenario, destination, queries: [lookup] };
  }

  const dial: DnsQuery = {
    purpose: "direct-dial",
    resolver: "domestic",
    configKey: defaultResolver === "domestic" ? "nameserver" : "direct-nameserver",
    resultIp: site.directIp,
    resultRegion: site.region,
    reusedForDirectDial: false,
    exposedToDomesticDns: origin === "overseas",
  };
  return { ...scenario, destination, queries: lookup ? [lookup, dial] : [dial] };
}

function ruleQuery({ site, defaultResolver }: Scenario, destination: Exit): DnsQuery {
  const domestic = defaultResolver === "domestic";
  return {
    purpose: "rule",
    resolver: defaultResolver,
    configKey: "nameserver",
    resultIp: domestic && site.region === "cn" ? site.directIp : site.ruleIp,
    resultRegion: site.region,
    // 同一组国内上游按缓存仍有效演示。国际 DNS 的回答只用于选路。
    reusedForDirectDial: domestic && destination === "direct",
    exposedToDomesticDns: domestic && site.region === "overseas",
  };
}

function evaluateGeoIp(rules: DNSPolicy["rules"], region: Site["region"]): GeoIpOutcome {
  if (rules === "remote") {
    return "skipped";
  }
  return region === "cn" ? "matched" : "missed";
}
