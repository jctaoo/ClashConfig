export interface KvEntry {
  value: string;
  metadata: { updatedAt?: number; kvUpdatedAt?: number };
}

export const env = {
  geoip: "https://geosite.example.invalid/geoip.dat",
  geosite: "https://geosite.example.invalid/geosite.dat",
  mmdb: "https://geosite.example.invalid/country.mmdb",
  asn: "https://geosite.example.invalid/asn.mmdb",
  KV: {
    async getWithMetadata(_keys: string[], _options: { type: string }): Promise<Map<string, KvEntry>> {
      throw new Error("Each subscription test must provide its own in-memory KV entries");
    },
  },
};
