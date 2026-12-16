import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { readConfigFile, sys } from "typescript";
import { afterEach, test, vi } from "vitest";
import worker from "../src/index";
import { buildSubscriptionPath } from "../src/client/lib/subscription-link";
import { useConfigStore } from "../src/client/stores/config-store";
import { env, type KvEntry } from "./fixtures/cloudflare-workers";
import * as geo from "../src/geo/geoHelper";

// 每个场景先预热一批，再采集以下批次。连续请求可减小单次计时的波动。
const batches = 5;
const batchSize = 20;
const initialVersion = 1;
const updatedVersion = 2;

const clients = {
  "Mihomo 1.19.19": "Mihomo Meta v1.19.19 windows amd64 with go1.24.7 test",
  "Mihomo 1.19.20": "Mihomo Meta v1.19.20 windows amd64 with go1.24.7 test",
  "Stash 5.0": "Stash/5.0.0 Clash/1.9.0",
  "Stash 5.1": "Stash/5.1.0 Clash/1.9.0",
  "Clash Verge": "clash-verge/v2.4.2",
  FlClash: "flclash/v0.9.4",
  "Clash Party": "mihomo.party/1.0",
  "ClashX Meta": "ClashX Meta/v1.4.24",
  "Clash Meta Android": "ClashMetaForAndroid/2.11.16.Meta",
  "Other Clash": "ClashMeta/1.19.14; mihomo/1.19.14",
};

const airport = readFileSync(new URL("./fixtures/airport.yaml", import.meta.url), "utf8");
const upstream = "https://airport.example/sub";
const token = "sk-" + "x".repeat(32);
const info = JSON.stringify({ token, url: upstream, label: "Demo", filter: { label: "Default" } });
const upstreamHeaders = {
  "Content-Disposition": "attachment; filename=Demo.yaml",
  "Profile-Update-Interval": "24",
  "Subscription-Userinfo": "upload=1000; download=5000000; total=1073741824; expire=1999999999",
  "Profile-Web-Page-Url": "https://airport.example",
};
const tokenHash = createHash("sha256").update(token).digest("hex");
const tokenKey = "kv:" + tokenHash;
const cacheKey = "sub:" + tokenHash;

const originalKV = env.KV;
afterEach(() => {
  env.KV = originalKV;
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

type Route = { path: string } & (
  | { cache: "none" | "miss"; entry?: never }
  | { cache: "hit" | "stale"; entry: KvEntry }
);

async function loadGeoSite() {
  if (process.env.GEOSITE_FILE) {
    return readFileSync(process.env.GEOSITE_FILE);
  }

  const { config, error } = readConfigFile("wrangler.jsonc", sys.readFile);
  if (error || typeof config?.vars?.geosite !== "string") {
    throw new Error("Missing GeoSite URL in wrangler.jsonc");
  }
  const response = await fetch(config.vars.geosite, { signal: AbortSignal.timeout(60_000) });
  if (!response.ok) {
    throw new Error(`GeoSite download failed: HTTP ${response.status}`);
  }
  return Buffer.from(await response.arrayBuffer());
}

async function webPaths() {
  const plain = `/sub?${new URLSearchParams({ sub: upstream })}`;
  const defaults = { ...useConfigStore.getState().formValues, subUrl: upstream };
  const packed = await buildSubscriptionPath(defaults);
  const landing = await buildSubscriptionPath({
    ...defaults,
    regions: "HK,JP",
    rate: "1",
    filter: "demo 02$",
    dnsPolicy: { nameserver: "direct", rules: "always-resolve" },
    landingProxies: [
      {
        name: "Benchmark",
        viaRegion: "hk",
        proxy: { type: "socks5", server: "landing.example", port: 1080, udp: true },
      },
    ],
  });
  return { plain, packed, landing };
}

type GeoSiteData = Awaited<ReturnType<typeof loadGeoSite>>;
type WebPaths = Awaited<ReturnType<typeof webPaths>>;

/** 为一批请求固定输入，写回的数据仅供后续批次使用，避免未命中在批内变为命中。 */
function installFixtures({ cache, entry }: Route, data: GeoSiteData) {
  const updatedAt = cache === "stale" ? updatedVersion : initialVersion;
  let written: KvEntry | undefined;
  let reads = 0;
  let writes = 0;
  let fetches = 0;
  let geoFetches = 0;

  vi.stubGlobal("fetch", async (url: string) => {
    if (url === env.geosite) {
      geoFetches++;
      return new Response(data);
    }
    if (url !== upstream) {
      throw new Error("Unexpected upstream");
    }
    fetches++;
    return new Response(airport, { headers: upstreamHeaders });
  });

  const kv = {
    async getWithMetadata(keys: string[]) {
      reads++;
      const entries = new Map<string, KvEntry>();
      for (const key of keys) {
        if (key === tokenKey) {
          entries.set(key, { value: info, metadata: { updatedAt } });
        } else if (key === cacheKey && entry) {
          entries.set(key, entry);
        }
      }
      return entries;
    },
    async put(key: string, value: string, options: Pick<KvEntry, "metadata">) {
      if (key !== cacheKey) {
        throw new Error("Unexpected cache key");
      }
      written = { value, metadata: options.metadata };
      writes++;
    },
  };
  env.KV = kv;

  return function verifyBatch(ua: string) {
    const expectedReads = cache === "none" ? 0 : batchSize;
    const expectedWrites = cache === "miss" || cache === "stale" ? batchSize : 0;
    const expectedFetches = cache === "hit" ? 0 : batchSize;
    const expectedGeoFetches = ua.startsWith("Stash/") ? batchSize : 0;

    if (
      reads !== expectedReads ||
      writes !== expectedWrites ||
      fetches !== expectedFetches ||
      geoFetches !== expectedGeoFetches
    ) {
      throw new Error(`Unexpected KV or upstream activity for ${ua} (${cache})`);
    }
    return written;
  };
}

function elapsedCpuMs(start: NodeJS.CpuUsage) {
  const { user, system } = process.cpuUsage(start);
  return (user + system) / 1000;
}

async function measureBatch(data: GeoSiteData, ua: string, route: Route) {
  const verify = installFixtures(route, data);
  const { path, cache } = route;
  const url = new URL(path, "https://worker.example");

  async function request() {
    const response = await worker.fetch(new Request(url, { headers: { "User-Agent": ua } }));
    const yaml = await response.text();
    if (
      response.status !== 200 ||
      !yaml.includes("mixed-port: 7890") ||
      !response.headers.has("Subscription-Userinfo")
    ) {
      throw new Error(`Invalid subscription for ${ua} (${cache}): ${response.status}`);
    }
    return yaml;
  }

  // 计时包含请求和响应校验，批次环境的准备和调用次数核对在计时区间外。
  let yaml = "";
  const start = process.cpuUsage();
  for (let i = 0; i < batchSize; i++) {
    yaml = await request();
  }
  const ms = elapsedCpuMs(start) / batchSize;
  return { ms, written: verify(ua), yaml };
}

async function measureClient(data: GeoSiteData, paths: WebPaths, ua: string) {
  const plain = await measureBatch(data, ua, { path: paths.plain, cache: "none" });
  const packed = await measureBatch(data, ua, { path: paths.packed, cache: "none" });
  const landing = await measureBatch(data, ua, { path: paths.landing, cache: "none" });

  // 命中和配置更新都从同一次未命中写回的缓存开始。
  const path = "/" + token;
  const miss = await measureBatch(data, ua, { path, cache: "miss" });
  const entry = miss.written;
  if (entry?.metadata.kvUpdatedAt !== initialVersion) {
    throw new Error("Missing subscription cache metadata");
  }

  const hit = await measureBatch(data, ua, { path, cache: "hit", entry });
  const stale = await measureBatch(data, ua, { path, cache: "stale", entry });
  if (miss.yaml !== hit.yaml || stale.yaml !== miss.yaml || stale.written?.metadata.kvUpdatedAt !== updatedVersion) {
    throw new Error("Token cache output mismatch");
  }

  if (!landing.yaml.includes("dialer-proxy:") || landing.yaml.includes("JP Demo 02")) {
    throw new Error("Landing or filtering did not run");
  }

  return { plain: plain.ms, packed: packed.ms, landing: landing.ms, stale: stale.ms, hit: hit.ms, miss: miss.ms };
}

type ClientTimes = Awaited<ReturnType<typeof measureClient>>;

function median(samples: number[]) {
  return samples.toSorted((a, b) => a - b)[Math.floor(samples.length / 2)];
}

function summarizeClient(client: string, samples: ClientTimes[]) {
  const routeMedian = (route: keyof ClientTimes) => median(samples.map((sample) => sample[route]));
  return {
    client,
    plain: routeMedian("plain"),
    packed: routeMedian("packed"),
    landing: routeMedian("landing"),
    stale: routeMedian("stale"),
    hit: routeMedian("hit"),
    miss: routeMedian("miss"),
  };
}

test("subscription CPU per request", { timeout: 420_000 }, async () => {
  vi.spyOn(console, "log").mockImplementation(() => {});
  const data = await loadGeoSite();
  const geoSiteSha256 = createHash("sha256").update(data).digest("hex");
  const paths = await webPaths();
  const scenarios = Object.entries(clients).map(([client, ua]) => ({ client, ua, samples: [] as ClientTimes[] }));
  const geoSamples: number[] = [];

  const extract = geo.extractGeoDomains;
  const geoSpy = vi.spyOn(geo, "extractGeoDomains");

  async function runRound({ collectSamples }: { collectSamples: boolean }) {
    // GeoSite 已计入请求总耗时。使用本轮的采样设置，单独记录每次提取的耗时。
    geoSpy.mockImplementation(async (url, codes) => {
      const start = process.cpuUsage();
      const domains = await extract(url, codes);
      const ms = elapsedCpuMs(start);
      if (codes.some((code) => !domains[code]?.length)) {
        throw new Error("Missing required GeoSite domains");
      }
      if (collectSamples) {
        geoSamples.push(ms);
      }
      return domains;
    });

    for (const { ua, samples } of scenarios) {
      const times = await measureClient(data, paths, ua);
      if (collectSamples) {
        samples.push(times);
      }
    }
  }

  // 预热执行相同的请求和校验，首次加载与初始化的耗时不进入统计。
  await runRound({ collectSamples: false });
  for (let round = 0; round < batches; round++) {
    await runRound({ collectSamples: true });
  }

  // 路径取各批均值的中位数，GeoSite 取单次提取耗时的中位数。
  const rows = scenarios.map(({ client, samples }) => summarizeClient(client, samples));
  const report = { batches, batchSize, rows, geoSiteSha256, geoCpuMs: median(geoSamples) };
  writeFileSync("subscription-cpu.json", JSON.stringify(report, null, 2));
});
