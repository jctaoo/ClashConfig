import { describe, expect, it } from "vitest";
import {
  buildDnsPolicyScene,
  compactGeometry,
  DEMO_SITES,
  evaluateCubic,
  horizontalGeometry,
} from "../src/client/pages/home/dns-policy-visualizer-data";

describe("buildDnsPolicyScene — domestic niche site", () => {
  it("flags proxy detour under remote rule + proxy fallback (matrix bottom-left & bottom-right)", () => {
    for (const nameserver of ["direct", "strict"] as const) {
      const scene = buildDnsPolicyScene({ nameserver, rules: "remote" }, "proxy", "domestic");

      expect(scene.siteOrigin).toBe("domestic");
      expect(scene.siteDomain).toBe(DEMO_SITES.domestic.domain);
      expect(scene.resolvesByIp).toBe(false);
      expect(scene.usesLocalDns).toBe(false);
      expect(scene.packetDestination).toBe("proxy");
      expect(scene.speedImpact.tone).toBe("caution");
      expect(scene.speedImpact.bars).toBe(2);
      expect(scene.speedImpact.branchDurationMultiplier).toBeGreaterThan(1);
      expect(scene.stations.dns.badge).toBe("本次跳过");
      expect(scene.stations.gate.rows[0]?.value).toBe("GEOIP,CN,🇨🇳 国内网站,no-resolve");
      expect(scene.stations.proxy.badge).toBe("绕行代理");
    }
  });

  it("uses optimal domestic direct-dial lookup under remote rule + direct fallback", () => {
    const scene = buildDnsPolicyScene({ nameserver: "strict", rules: "remote" }, "direct", "domestic");

    expect(scene.resolvesByIp).toBe(false);
    expect(scene.usesLocalDns).toBe(true);
    expect(scene.localDnsTone).toBe("direct");
    expect(scene.hasDnsLeak).toBe(false);
    expect(scene.packetDestination).toBe("direct");
    expect(scene.speedImpact.tone).toBe("optimal");
    expect(scene.speedImpact.bars).toBe(3);
    expect(scene.stations.dns.rows[0]?.value).toContain("direct-nameserver");
  });

  it("highlights suboptimal global-CDN IP slowdown under strict + always-resolve (matrix top-right)", () => {
    const scene = buildDnsPolicyScene({ nameserver: "strict", rules: "always-resolve" }, "proxy", "domestic");

    expect(scene.resolvesByIp).toBe(true);
    expect(scene.geoIpMatched).toBe(true);
    expect(scene.usesLocalDns).toBe(true);
    expect(scene.hasSuboptimalGlobalIp).toBe(true);
    expect(scene.localDnsTone).toBe("caution");
    expect(scene.ipTagText).toBe("非最优 IP");
    expect(scene.packetDestination).toBe("direct");
    expect(scene.speedImpact.tone).toBe("caution");
    expect(scene.speedImpact.bars).toBe(2);
    expect(scene.speedImpact.branchDurationMultiplier).toBeGreaterThan(1.5);
    expect(scene.stations.dns.rows[1]?.value).toContain("cloudflare-dns.com");
    expect(scene.stations.direct.badge).toBe("直连 · 偏慢");
    expect(scene.stations.direct.rows[1]?.value).toContain("direct-nameserver");
  });

  it("resolves locally with optimal direct speed under direct + always-resolve", () => {
    const scene = buildDnsPolicyScene({ nameserver: "direct", rules: "always-resolve" }, "proxy", "domestic");

    expect(scene.resolvesByIp).toBe(true);
    expect(scene.geoIpMatched).toBe(true);
    expect(scene.hasDnsLeak).toBe(false);
    expect(scene.hasSuboptimalGlobalIp).toBe(false);
    expect(scene.localDnsTone).toBe("direct");
    expect(scene.ipTagText).toBe("CN IP");
    expect(scene.packetDestination).toBe("direct");
    expect(scene.speedImpact.tone).toBe("optimal");
    expect(scene.speedImpact.bars).toBe(3);
    expect(scene.stations.dns.rows[1]?.value).toContain("223.5.5.5");
  });
});

describe("buildDnsPolicyScene — overseas niche site", () => {
  it("flags domestic DNS leak under direct + always-resolve (matrix top-left)", () => {
    const scene = buildDnsPolicyScene({ nameserver: "direct", rules: "always-resolve" }, "proxy", "overseas");

    expect(scene.siteOrigin).toBe("overseas");
    expect(scene.siteDomain).toBe(DEMO_SITES.overseas.domain);
    expect(scene.usesLocalDns).toBe(true);
    expect(scene.geoIpMatched).toBe(false);
    expect(scene.gateChipSuffix).toBe("· 未命中");
    expect(scene.hasDnsLeak).toBe(true);
    expect(scene.localDnsTone).toBe("leak");
    expect(scene.ipTagText).toBe("海外 IP");
    expect(scene.packetDestination).toBe("proxy");
    expect(scene.speedImpact.tone).toBe("leak");
    expect(scene.stations.dns.badge).toBe("域名泄露");
  });

  it("highlights redundant local lookup before proxying under strict + always-resolve (matrix top-right)", () => {
    const scene = buildDnsPolicyScene({ nameserver: "strict", rules: "always-resolve" }, "proxy", "overseas");

    expect(scene.usesLocalDns).toBe(true);
    expect(scene.geoIpMatched).toBe(false);
    expect(scene.hasDnsLeak).toBe(false);
    expect(scene.localDnsTone).toBe("caution");
    expect(scene.packetDestination).toBe("proxy");
    expect(scene.speedImpact.tone).toBe("caution");
    expect(scene.speedImpact.bars).toBe(2);
    expect(scene.stations.dns.badge).toBe("多余查询");
    expect(scene.stations.proxy.badge).toBe("多查一次后代理");
  });

  it("routes straight to proxy with optimal speed and zero leak under remote + proxy fallback", () => {
    const scene = buildDnsPolicyScene({ nameserver: "strict", rules: "remote" }, "proxy", "overseas");

    expect(scene.usesLocalDns).toBe(false);
    expect(scene.hasDnsLeak).toBe(false);
    expect(scene.packetDestination).toBe("proxy");
    expect(scene.speedImpact.tone).toBe("optimal");
    expect(scene.speedImpact.bars).toBe(3);
    expect(scene.stations.proxy.badge).toBe("代理直达");
  });

  it("warns about slow cross-border direct and leak under remote + direct fallback", () => {
    const scene = buildDnsPolicyScene({ nameserver: "strict", rules: "remote" }, "direct", "overseas");

    expect(scene.usesLocalDns).toBe(true);
    expect(scene.hasDnsLeak).toBe(true);
    expect(scene.localDnsTone).toBe("leak");
    expect(scene.packetDestination).toBe("direct");
    expect(scene.speedImpact.tone).toBe("leak");
    expect(scene.speedImpact.bars).toBe(1);
    expect(scene.speedImpact.branchDurationMultiplier).toBeGreaterThan(1.7);
  });
});

describe("branch geometry continuity", () => {
  it("starts both branch rails directly from the central gate hub", () => {
    for (const geometry of [horizontalGeometry, compactGeometry]) {
      expect(evaluateCubic(geometry.entryPath, 1)).toEqual(geometry.gate);
      expect(evaluateCubic(geometry.proxyPath, 0)).toEqual(geometry.gate);
      expect(evaluateCubic(geometry.directPath, 0)).toEqual(geometry.gate);
      expect(evaluateCubic(geometry.proxyPath, 1)).toEqual(geometry.proxyPath.p3);
      expect(evaluateCubic(geometry.directPath, 1)).toEqual(geometry.directPath.p3);
    }
  });
});
