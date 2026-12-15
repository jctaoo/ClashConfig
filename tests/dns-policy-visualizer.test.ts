import assert from "node:assert/strict";
import { describe, expect, it } from "vitest";
import type { DNSPolicy } from "../src/convert/dns-policy";
import {
  buildDnsScene,
  type DnsQuery,
  type Exit,
  type SiteOrigin,
  type GeoIpOutcome,
} from "../src/client/components/dns-visualizer/dns-scene";
import { describeRoute, type Tone } from "../src/client/components/dns-visualizer/route-outcome";
import {
  describeQuery,
  describeStation,
  settledDnsLabel,
} from "../src/client/components/dns-visualizer/dns-presentation";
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
    const inputs = scenarios.map((row) => row.slice(0, 4).join("|"));
    expect(new Set(inputs).size).toBe(16);
    expect(inputs).toHaveLength(16);
  });

  it.each(scenarios)("%s | %s | %s | %s", (origin, nameserver, rules, fallback, geoIp, destination, tone, queries) => {
    const scene = buildDnsScene({ nameserver, rules }, fallback, origin);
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
    const scene = buildDnsScene({ nameserver: "strict", rules: "always-resolve" }, "direct", "overseas");
    const outcome = describeRoute(scene);
    assert(scene.queries.length === 2);
    expect(describeQuery(scene.queries[0], true).tone).not.toBe("leak");
    expect(describeQuery(scene.queries[1], true).tone).toBe("leak");
    expect(settledDnsLabel(scene).tone).toBe("leak");
    expect(describeStation("dns", scene, outcome).badge).toContain("第 2 轮");
    expect(outcome.result).toContain("第 2 轮暴露");
  });

  it("直连详情显示重查后的建连 IP，不混用国际 DNS 的选路结果", () => {
    const scene = buildDnsScene({ nameserver: "strict", rules: "always-resolve" }, "proxy", "domestic");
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
      const scene = buildDnsScene({ nameserver, rules: "remote" }, "proxy", "overseas");
      const outcome = describeRoute(scene);
      const dns = describeStation("dns", scene, outcome);
      expect(dns.summary).toContain("目标网站域名");
      expect(dns.note?.includes("nameserver-policy")).toBe(nameserver === "strict");
      expect(describeStation("proxy", scene, outcome).rows[1].value).toContain("未为目标域名发起本地查询");
    }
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
