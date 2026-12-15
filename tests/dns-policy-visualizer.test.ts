import assert from "node:assert/strict";
import { describe, expect, it } from "vitest";
import { dnsNameserverOptions, dnsRuleOptions, type DNSPolicy } from "../src/convert/dns-policy";
import {
  buildDnsScene,
  exits,
  siteOrigins,
  type DnsQuery,
  type Exit,
  type SiteOrigin,
  type GeoIpOutcome,
} from "../src/client/components/dns-visualizer/dns-scene";
import { describeRoute, type Tone } from "../src/client/components/dns-visualizer/route-outcome";
import { describePlayback, describeStation } from "../src/client/components/dns-visualizer/dns-presentation";
import {
  compactGeometry,
  evaluateCubic,
  horizontalGeometry,
  probeTracks,
} from "../src/client/components/dns-visualizer/stage-geometry";

// 独立列出各类查询的预期结果，保留顺序以及复用和暴露发生的具体阶段。
type ExpectedQuery = Omit<DnsQuery, "resultIp">;
const international: ExpectedQuery = {
  purpose: "rule",
  resolver: "international",
  configKey: "nameserver",
  resultRegion: "cn",
  exposedToDomesticDns: false,
  reusedForDirectDial: false,
};
const internationalMiss: ExpectedQuery = { ...international, resultRegion: "overseas" };
const domestic: ExpectedQuery = { ...international, resolver: "domestic", reusedForDirectDial: true };
const domesticMiss: ExpectedQuery = {
  ...domestic,
  resultRegion: "overseas",
  exposedToDomesticDns: true,
  reusedForDirectDial: false,
};
const direct: ExpectedQuery = { ...domestic, purpose: "direct-dial", reusedForDirectDial: false };
const requery: ExpectedQuery = { ...direct, configKey: "direct-nameserver" };
const overseasDial: ExpectedQuery = { ...direct, resultRegion: "overseas", exposedToDomesticDns: true };
const overseasRequery: ExpectedQuery = { ...overseasDial, configKey: "direct-nameserver" };

type Scenario = [
  origin: SiteOrigin,
  nameserver: DNSPolicy["nameserver"],
  rules: DNSPolicy["rules"],
  fallback: Exit,
  geoIp: GeoIpOutcome,
  destination: Exit,
  tone: Tone,
  queries: ExpectedQuery[],
];

const scenarios: Scenario[] = [
  ["domestic", "strict", "always-resolve", "proxy", "matched", "direct", "direct", [international, requery]],
  ["domestic", "strict", "always-resolve", "direct", "matched", "direct", "direct", [international, requery]],
  ["domestic", "direct", "always-resolve", "proxy", "matched", "direct", "direct", [domestic]],
  ["domestic", "direct", "always-resolve", "direct", "matched", "direct", "direct", [domestic]],

  ["domestic", "strict", "remote", "proxy", "skipped", "proxy", "caution", []],
  ["domestic", "direct", "remote", "proxy", "skipped", "proxy", "caution", []],
  ["domestic", "strict", "remote", "direct", "skipped", "direct", "direct", [requery]],
  ["domestic", "direct", "remote", "direct", "skipped", "direct", "direct", [direct]],

  ["overseas", "strict", "always-resolve", "proxy", "missed", "proxy", "caution", [internationalMiss]],
  ["overseas", "strict", "always-resolve", "direct", "missed", "direct", "leak", [internationalMiss, overseasRequery]],
  ["overseas", "direct", "always-resolve", "proxy", "missed", "proxy", "leak", [domesticMiss]],
  [
    "overseas",
    "direct",
    "always-resolve",
    "direct",
    "missed",
    "direct",
    "leak",
    [{ ...domesticMiss, reusedForDirectDial: true }],
  ],

  ["overseas", "strict", "remote", "proxy", "skipped", "proxy", "proxy", []],
  ["overseas", "direct", "remote", "proxy", "skipped", "proxy", "proxy", []],
  ["overseas", "strict", "remote", "direct", "skipped", "direct", "leak", [overseasRequery]],
  ["overseas", "direct", "remote", "direct", "skipped", "direct", "leak", [overseasDial]],
];

describe("DNS 场景", () => {
  it("覆盖所有策略、站点和兜底出口组合", () => {
    // 只从选项推导输入组合。新增选项后，缺少独立预期的场景会在这里报错。
    const policies = dnsNameserverOptions.flatMap((nameserver) =>
      dnsRuleOptions.map((rules) => ({ nameserver, rules })),
    );
    const demos = siteOrigins.flatMap((origin) => exits.map((fallback) => ({ origin, fallback })));
    const expected = policies.flatMap((policy) => demos.map((demo) => ({ ...policy, ...demo })));
    const inputs = scenarios.map(([origin, nameserver, rules, fallback]) => ({ origin, nameserver, rules, fallback }));

    expect(inputs).toHaveLength(expected.length);
    expect(inputs).toEqual(expect.arrayContaining(expected));
  });

  it.each(scenarios)("%s | %s | %s | %s", (origin, nameserver, rules, fallback, geoIp, destination, tone, queries) => {
    const scene = buildDnsScene({ nameserver, rules, fallback, origin });
    const outcome = describeRoute(scene);
    expect(scene.geoIpOutcome).toBe(geoIp);
    expect(scene.destination).toBe(destination);
    expect(scene.queries).toMatchObject(queries);
    expect(outcome.tone).toBe(tone);
    const skipped = destination === "direct" ? "proxy" : "direct";
    expect(describeStation(skipped, scene, outcome).badge).toBe("未走此路");
    expect(describeStation(destination, scene, outcome).badge).not.toBe("未走此路");
    for (const id of ["site", "dns", "gate", "proxy", "direct"] as const) {
      const rows = describeStation(id, scene, outcome).rows;
      expect(new Set(rows.map((row) => row.label)).size).toBe(rows.length);
    }
  });

  it("海外站兜底直连在第二轮才出现暴露提示", () => {
    const scene = buildDnsScene({
      nameserver: "strict",
      rules: "always-resolve",
      fallback: "direct",
      origin: "overseas",
    });
    const outcome = describeRoute(scene);
    const first = describePlayback(scene, { kind: "query", index: 0 }, outcome);
    const second = describePlayback(scene, { kind: "query", index: 1 }, outcome);
    const arrived = describePlayback(scene, { kind: "arrived" }, outcome);

    expect(first.dns.tone).not.toBe("leak");
    expect(first.cue).not.toContain("暴露");
    expect(second.dns.tone).toBe("leak");
    expect(second.cue).toContain("暴露");
    expect(second.stamps).toMatchObject([{ slot: "first", tone: "caution" }]);
    expect(arrived.dns.tone).toBe("leak");
    expect(arrived.stamps).toMatchObject([
      { slot: "first", tone: "caution" },
      { slot: "second", tone: "leak" },
    ]);
    expect(describeStation("dns", scene, outcome).badge).toContain("第 2 轮");
    expect(outcome.result).toContain("第 2 轮暴露");
  });

  it("直连详情显示重查后的建连 IP，不混用国际 DNS 的选路结果", () => {
    const scene = buildDnsScene({
      nameserver: "strict",
      rules: "always-resolve",
      fallback: "proxy",
      origin: "domestic",
    });
    const outcome = describeRoute(scene);
    assert(scene.queries.length === 2);
    const [rule, dial] = scene.queries;
    expect(rule.resultIp).not.toBe(dial.resultIp);
    expect(outcome.durationFactor).toBe(1);
    const dns = describeStation("dns", scene, outcome);
    expect(dns.rows[0].value).toContain("nameserver");
    expect(dns.rows[2].value).toContain("direct-nameserver");
    const address = describeStation("direct", scene, outcome).rows[1].value;
    expect(address).toContain("direct-nameserver");
    expect(address).toContain(dial.resultIp);
    expect(address).not.toContain(rule.resultIp);
  });

  it("跳过目标域名本地解析时区分两种默认 DNS", () => {
    for (const nameserver of ["strict", "direct"] as const) {
      const scene = buildDnsScene({ nameserver, rules: "remote", fallback: "proxy", origin: "overseas" });
      const outcome = describeRoute(scene);
      const dns = describeStation("dns", scene, outcome);
      expect(dns.summary).toContain("目标网站域名");
      expect(dns.note?.includes("nameserver-policy")).toBe(nameserver === "strict");
      expect(describeStation("proxy", scene, outcome).rows[1].value).toContain("未为目标域名发起本地查询");
    }
  });
});

describe("DNS 播放阶段", () => {
  it("跳过本地查询时，DNS 节点始终不亮，也不显示 IP", () => {
    const scene = buildDnsScene({ nameserver: "strict", rules: "remote", origin: "domestic", fallback: "proxy" });
    const outcome = describeRoute(scene);
    for (const kind of ["idle", "entry", "exit", "arrived"] as const) {
      const view = describePlayback(scene, { kind }, outcome);
      expect(view.activeDns).toBe(false);
      expect(view.roundLabel).toBeUndefined();
      expect(view.stamps).toEqual([]);
      expect(view.gateSuffix).toBe("no-resolve");
    }
  });

  it("单次查询要等答案送达分流节点才显示 IP 和判定结果", () => {
    const scene = buildDnsScene({
      nameserver: "direct",
      rules: "always-resolve",
      origin: "domestic",
      fallback: "proxy",
    });
    const outcome = describeRoute(scene);
    const answer = describePlayback(scene, { kind: "answer", index: 0 }, outcome);
    const exit = describePlayback(scene, { kind: "exit" }, outcome);

    expect(answer).toMatchObject({ activeDns: true, hit: "dns", stamps: [], gateSuffix: "判定中" });
    expect(exit).toMatchObject({ hit: "gate", gateSuffix: "命中", stamps: [{ slot: "single", text: "境内 IP" }] });
    expect(exit.roundLabel).toBeUndefined();
  });

  it("两轮查询在暂停时保留第一轮，出站时显示第二轮，到达后显示总轮数", () => {
    const scene = buildDnsScene({
      nameserver: "strict",
      rules: "always-resolve",
      origin: "domestic",
      fallback: "proxy",
    });
    const outcome = describeRoute(scene);
    const entry = describePlayback(scene, { kind: "entry" }, outcome);
    const pause = describePlayback(scene, { kind: "pause", index: 0 }, outcome);
    const exit = describePlayback(scene, { kind: "exit" }, outcome);
    const arrived = describePlayback(scene, { kind: "arrived" }, outcome);

    expect(entry).toMatchObject({ activeDns: false, roundLabel: "1/2", stamps: [] });
    expect(pause).toMatchObject({ activeDns: true, roundLabel: "1/2", hit: "gate", stamps: [{ slot: "first" }] });
    expect(exit.roundLabel).toBe("2/2");
    expect(exit.stamps).toHaveLength(2);
    expect(arrived).toMatchObject({ roundLabel: "×2", hit: "direct", cue: outcome.cue });
  });
});

describe("分流路径", () => {
  it("两条出口路径都从分流节点开始", () => {
    for (const geometry of [horizontalGeometry, compactGeometry]) {
      expect(evaluateCubic(geometry.entryPath, 1)).toEqual(geometry.gate);
      expect(evaluateCubic(geometry.proxyPath, 0)).toEqual(geometry.gate);
      expect(evaluateCubic(geometry.directPath, 0)).toEqual(geometry.gate);
      expect(evaluateCubic(geometry.proxyPath, 1)).toEqual(geometry.proxyPath.p3);
      expect(evaluateCubic(geometry.directPath, 1)).toEqual(geometry.directPath.p3);
    }
  });
});

it("查询和返回轨道关于中心线对称，方向相反", () => {
  for (const geometry of [horizontalGeometry, compactGeometry]) {
    const { query, answer } = probeTracks(geometry);
    for (const axis of ["x", "y"] as const) {
      expect(query.from[axis] + answer.to[axis]).toBe(2 * geometry.probeStart[axis]);
      expect(query.to[axis] + answer.from[axis]).toBe(2 * geometry.probeEnd[axis]);
    }
    expect(query.from).not.toEqual(answer.to);
  }
});
