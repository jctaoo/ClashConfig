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
