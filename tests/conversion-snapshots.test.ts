import { readFileSync } from "node:fs";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import worker from "../src/index";
import { buildSubscriptionPath } from "../src/client/lib/subscription-link";
import type { LandingProxy } from "../src/landingProxies";
import { parseYAML } from "../src/utils";
import { env, type KvEntry } from "./fixtures/cloudflare-workers";

vi.mock("../src/geo/geoHelper", () => ({
  extractGeoDomains: async () => ({
    private: ["+.lan.example"],
    "connectivity-check": ["check.example"],
  }),
}));

const airport = readFileSync(new URL("./fixtures/airport.yaml", import.meta.url), "utf8");
const upstream = "https://airport.example/sub?token=a+b%2Fc&format=clash";
const token = "sk-" + "x".repeat(32);
const cached = JSON.stringify({ content: parseYAML(airport), headers: { rawHeaders: {} } });
const landing: LandingProxy = {
  name: "测试落地",
  viaRegion: "hk",
  proxy: { type: "socks5", server: "landing.example", port: 1080, udp: true },
};

const mihomoLegacy = "Mihomo Meta v1.19.19 windows amd64 with go1.24.7 test";
const mihomoModern = "Mihomo Meta v1.19.20 windows amd64 with go1.24.7 test";
const stashLegacy = "Stash/5.0.0 Clash/1.9.0";
const stashModern = "Stash/5.1.0 Clash/1.9.0";

beforeEach(() => {
  vi.spyOn(console, "log").mockImplementation(() => {});
  vi.spyOn(globalThis, "fetch")
    .mockRejectedValue(new Error("Unexpected network request"))
    .mockResolvedValueOnce(new Response(airport));
});

afterEach(() => {
  vi.restoreAllMocks();
});

async function requestYaml(path: string, userAgent: string) {
  const url = new URL(path, "https://worker.example");
  const response = await worker.fetch(new Request(url, { headers: { "User-Agent": userAgent } }));
  expect(response.status).toBe(200);
  return response.text();
}

test.each([
  { name: "mihomo-legacy", ua: mihomoLegacy },
  { name: "mihomo-modern", ua: mihomoModern },
  { name: "stash-legacy", ua: stashLegacy },
  { name: "stash-modern", ua: stashModern },
  { name: "mihomo-with-landing", ua: mihomoModern, landingProxies: [landing] },
  { name: "stash-with-landing", ua: stashLegacy, landingProxies: [landing] },
])("$name produces the same YAML with and without a Token", async ({ name, ua, landingProxies = [] }) => {
  const params = new URLSearchParams({ sub: upstream });
  for (const proxy of landingProxies) {
    params.append("landing", JSON.stringify(proxy));
  }
  const yaml = await requestYaml(`/sub?${params}`, ua);
  await expect(yaml).toMatchFileSnapshot(`./__snapshots__/${name}.yaml`);

  // Token 路径从 KV 读取解析过的对象，与直接转换原始 YAML 的结果逐字比较。
  const info = JSON.stringify({ token, url: upstream, label: "Demo", filter: { label: "Default" }, landingProxies });
  vi.spyOn(env.KV, "getWithMetadata").mockImplementation(async (keys) => {
    return new Map<string, KvEntry>(
      keys.map((key) => [
        key,
        key.startsWith("kv:")
          ? { value: info, metadata: { updatedAt: 1 } }
          : { value: cached, metadata: { kvUpdatedAt: 1 } },
      ]),
    );
  });
  expect(await requestYaml(`/${token}`, ua)).toBe(yaml);
  expect(fetch).toHaveBeenCalledExactlyOnceWith(upstream, expect.anything());
});

test.each(["clash-verge/v2.4.2", "flclash/v0.9.4"])("%s applies filters, DNS and routing", async (ua) => {
  const params = new URLSearchParams({
    sub: upstream,
    regions: "HK,JP,SG",
    rate: "1",
    filter: "demo 01$",
    nameserver: "direct",
    rules: "always-resolve",
    quic: "false",
  });
  const yaml = await requestYaml(`/sub?${params}`, ua);
  await expect(yaml).toMatchFileSnapshot("./__snapshots__/clash-verge.yaml");

  const packed = await buildSubscriptionPath({
    subUrl: upstream,
    convert: true,
    dnsPolicy: { nameserver: "direct", rules: "always-resolve" },
    quic: false,
    level: "warning",
    regions: "HK,JP,SG",
    rate: "1",
    filter: "demo 01$",
    landingProxies: [],
  });
  vi.mocked(fetch).mockResolvedValueOnce(new Response(airport));
  expect(await requestYaml(packed, ua)).toBe(yaml);
  expect(fetch).toHaveBeenLastCalledWith(upstream, expect.anything());
});
