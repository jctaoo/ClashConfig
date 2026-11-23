export const dnsNameserverOptions = ["direct", "strict"] as const;
export const dnsRuleOptions = ["always-resolve", "remote"] as const;

export interface DNSPolicy {
  nameserver: (typeof dnsNameserverOptions)[number];
  rules: (typeof dnsRuleOptions)[number];
}

export const defaultDnsPolicy = {
  nameserver: "strict",
  rules: "remote",
} as const satisfies DNSPolicy;

export const dnsOverHttpsServers = {
  domestic: ["https://223.5.5.5/dns-query", "https://doh.pub/dns-query"],
  international: [
    "https://cloudflare-dns.com/dns-query",
    "https://77.88.8.8/dns-query",
    "https://8.8.4.4/dns-query#ecs=1.1.1.1/24&ecs-override=true",
    "https://208.67.222.222/dns-query#ecs=1.1.1.1/24&ecs-override=true",
    "https://9.9.9.9/dns-query",
  ],
} as const;
