import { describe, expect, it } from "vitest";
import type { DNSPolicy } from "../src/convert/dns-policy";
import {
  buildDnsPolicyScene,
  compactGeometry,
  evaluateCubic,
  horizontalGeometry,
  type DnsConfigKey,
  type DnsIpRegion,
  type DnsResolverKind,
  type DnsStagePurpose,
  type FallbackExit,
  type GeoIpOutcome,
  type SiteOrigin,
} from "../src/client/pages/home/dns-policy-visualizer-data";

interface ExpectedStage {
  step: 1 | 2;
  purpose: DnsStagePurpose;
  resolver: DnsResolverKind;
  configKey: DnsConfigKey;
  resultRegion: DnsIpRegion;
  exposedToDomesticDns: boolean;
  reusedForDirectDial: boolean;
}

interface MatrixCase {
  label: string;
  siteOrigin: SiteOrigin;
  nameserver: DNSPolicy["nameserver"];
  rules: DNSPolicy["rules"];
  fallbackExit: FallbackExit;
  expectedGeoIp: GeoIpOutcome;
  expectedExit: "proxy" | "direct";
  expectedExposureStage: 1 | 2 | null;
  expectedSpeedTone: "optimal" | "caution" | "leak";
  expectedStages: ExpectedStage[];
}

const fullMatrixCases: MatrixCase[] = [
  // 1-2: Domestic + strict + always-resolve (2 stages: international rule -> domestic direct-nameserver dial)
  {
    label: "domestic | strict | always-resolve | fallback proxy",
    siteOrigin: "domestic",
    nameserver: "strict",
    rules: "always-resolve",
    fallbackExit: "proxy",
    expectedGeoIp: "matched",
    expectedExit: "direct",
    expectedExposureStage: null,
    expectedSpeedTone: "optimal",
    expectedStages: [
      {
        step: 1,
        purpose: "rule",
        resolver: "international",
        configKey: "nameserver",
        resultRegion: "cn",
        exposedToDomesticDns: false,
        reusedForDirectDial: false,
      },
      {
        step: 2,
        purpose: "direct-dial",
        resolver: "domestic",
        configKey: "direct-nameserver",
        resultRegion: "cn",
        exposedToDomesticDns: false,
        reusedForDirectDial: false,
      },
    ],
  },
  {
    label: "domestic | strict | always-resolve | fallback direct",
    siteOrigin: "domestic",
    nameserver: "strict",
    rules: "always-resolve",
    fallbackExit: "direct",
    expectedGeoIp: "matched",
    expectedExit: "direct",
    expectedExposureStage: null,
    expectedSpeedTone: "optimal",
    expectedStages: [
      {
        step: 1,
        purpose: "rule",
        resolver: "international",
        configKey: "nameserver",
        resultRegion: "cn",
        exposedToDomesticDns: false,
        reusedForDirectDial: false,
      },
      {
        step: 2,
        purpose: "direct-dial",
        resolver: "domestic",
        configKey: "direct-nameserver",
        resultRegion: "cn",
        exposedToDomesticDns: false,
        reusedForDirectDial: false,
      },
    ],
  },

  // 3-4: Domestic + direct + always-resolve (1 stage: domestic rule + cache reuse for direct dial)
  {
    label: "domestic | direct | always-resolve | fallback proxy",
    siteOrigin: "domestic",
    nameserver: "direct",
    rules: "always-resolve",
    fallbackExit: "proxy",
    expectedGeoIp: "matched",
    expectedExit: "direct",
    expectedExposureStage: null,
    expectedSpeedTone: "optimal",
    expectedStages: [
      {
        step: 1,
        purpose: "rule",
        resolver: "domestic",
        configKey: "nameserver",
        resultRegion: "cn",
        exposedToDomesticDns: false,
        reusedForDirectDial: true,
      },
    ],
  },
  {
    label: "domestic | direct | always-resolve | fallback direct",
    siteOrigin: "domestic",
    nameserver: "direct",
    rules: "always-resolve",
    fallbackExit: "direct",
    expectedGeoIp: "matched",
    expectedExit: "direct",
    expectedExposureStage: null,
    expectedSpeedTone: "optimal",
    expectedStages: [
      {
        step: 1,
        purpose: "rule",
        resolver: "domestic",
        configKey: "nameserver",
        resultRegion: "cn",
        exposedToDomesticDns: false,
        reusedForDirectDial: true,
      },
    ],
  },

  // 5-6: Domestic + remote + fallback proxy (0 local stages -> proxy detour)
  {
    label: "domestic | strict | remote | fallback proxy",
    siteOrigin: "domestic",
    nameserver: "strict",
    rules: "remote",
    fallbackExit: "proxy",
    expectedGeoIp: "skipped",
    expectedExit: "proxy",
    expectedExposureStage: null,
    expectedSpeedTone: "caution",
    expectedStages: [],
  },
  {
    label: "domestic | direct | remote | fallback proxy",
    siteOrigin: "domestic",
    nameserver: "direct",
    rules: "remote",
    fallbackExit: "proxy",
    expectedGeoIp: "skipped",
    expectedExit: "proxy",
    expectedExposureStage: null,
    expectedSpeedTone: "caution",
    expectedStages: [],
  },

  // 7-8: Domestic + remote + fallback direct (1 stage: direct-dial only via domestic DoH)
  {
    label: "domestic | strict | remote | fallback direct",
    siteOrigin: "domestic",
    nameserver: "strict",
    rules: "remote",
    fallbackExit: "direct",
    expectedGeoIp: "skipped",
    expectedExit: "direct",
    expectedExposureStage: null,
    expectedSpeedTone: "optimal",
    expectedStages: [
      {
        step: 1,
        purpose: "direct-dial",
        resolver: "domestic",
        configKey: "direct-nameserver",
        resultRegion: "cn",
        exposedToDomesticDns: false,
        reusedForDirectDial: false,
      },
    ],
  },
  {
    label: "domestic | direct | remote | fallback direct",
    siteOrigin: "domestic",
    nameserver: "direct",
    rules: "remote",
    fallbackExit: "direct",
    expectedGeoIp: "skipped",
    expectedExit: "direct",
    expectedExposureStage: null,
    expectedSpeedTone: "optimal",
    expectedStages: [
      {
        step: 1,
        purpose: "direct-dial",
        resolver: "domestic",
        configKey: "nameserver",
        resultRegion: "cn",
        exposedToDomesticDns: false,
        reusedForDirectDial: false,
      },
    ],
  },

  // 9: Overseas + strict + always-resolve + fallback proxy (1 stage: international rule -> proxy, no exposure)
  {
    label: "overseas | strict | always-resolve | fallback proxy",
    siteOrigin: "overseas",
    nameserver: "strict",
    rules: "always-resolve",
    fallbackExit: "proxy",
    expectedGeoIp: "missed",
    expectedExit: "proxy",
    expectedExposureStage: null,
    expectedSpeedTone: "caution",
    expectedStages: [
      {
        step: 1,
        purpose: "rule",
        resolver: "international",
        configKey: "nameserver",
        resultRegion: "overseas",
        exposedToDomesticDns: false,
        reusedForDirectDial: false,
      },
    ],
  },

  // 10: Overseas + strict + always-resolve + fallback direct (2 stages: international rule unexposed -> domestic direct-dial EXPOSED!)
  {
    label: "overseas | strict | always-resolve | fallback direct",
    siteOrigin: "overseas",
    nameserver: "strict",
    rules: "always-resolve",
    fallbackExit: "direct",
    expectedGeoIp: "missed",
    expectedExit: "direct",
    expectedExposureStage: 2,
    expectedSpeedTone: "leak",
    expectedStages: [
      {
        step: 1,
        purpose: "rule",
        resolver: "international",
        configKey: "nameserver",
        resultRegion: "overseas",
        exposedToDomesticDns: false,
        reusedForDirectDial: false,
      },
      {
        step: 2,
        purpose: "direct-dial",
        resolver: "domestic",
        configKey: "direct-nameserver",
        resultRegion: "overseas",
        exposedToDomesticDns: true,
        reusedForDirectDial: false,
      },
    ],
  },

  // 11-12: Overseas + direct + always-resolve (1 stage: domestic rule EXPOSED; direct fallback reuses cache)
  {
    label: "overseas | direct | always-resolve | fallback proxy",
    siteOrigin: "overseas",
    nameserver: "direct",
    rules: "always-resolve",
    fallbackExit: "proxy",
    expectedGeoIp: "missed",
    expectedExit: "proxy",
    expectedExposureStage: 1,
    expectedSpeedTone: "leak",
    expectedStages: [
      {
        step: 1,
        purpose: "rule",
        resolver: "domestic",
        configKey: "nameserver",
        resultRegion: "overseas",
        exposedToDomesticDns: true,
        reusedForDirectDial: false,
      },
    ],
  },
  {
    label: "overseas | direct | always-resolve | fallback direct",
    siteOrigin: "overseas",
    nameserver: "direct",
    rules: "always-resolve",
    fallbackExit: "direct",
    expectedGeoIp: "missed",
    expectedExit: "direct",
    expectedExposureStage: 1,
    expectedSpeedTone: "leak",
    expectedStages: [
      {
        step: 1,
        purpose: "rule",
        resolver: "domestic",
        configKey: "nameserver",
        resultRegion: "overseas",
        exposedToDomesticDns: true,
        reusedForDirectDial: true,
      },
    ],
  },

  // 13-14: Overseas + remote + fallback proxy (0 local stages -> optimal proxy)
  {
    label: "overseas | strict | remote | fallback proxy",
    siteOrigin: "overseas",
    nameserver: "strict",
    rules: "remote",
    fallbackExit: "proxy",
    expectedGeoIp: "skipped",
    expectedExit: "proxy",
    expectedExposureStage: null,
    expectedSpeedTone: "optimal",
    expectedStages: [],
  },
  {
    label: "overseas | direct | remote | fallback proxy",
    siteOrigin: "overseas",
    nameserver: "direct",
    rules: "remote",
    fallbackExit: "proxy",
    expectedGeoIp: "skipped",
    expectedExit: "proxy",
    expectedExposureStage: null,
    expectedSpeedTone: "optimal",
    expectedStages: [],
  },

  // 15-16: Overseas + remote + fallback direct (1 stage: direct-dial EXPOSED via domestic DoH)
  {
    label: "overseas | strict | remote | fallback direct",
    siteOrigin: "overseas",
    nameserver: "strict",
    rules: "remote",
    fallbackExit: "direct",
    expectedGeoIp: "skipped",
    expectedExit: "direct",
    expectedExposureStage: 1,
    expectedSpeedTone: "leak",
    expectedStages: [
      {
        step: 1,
        purpose: "direct-dial",
        resolver: "domestic",
        configKey: "direct-nameserver",
        resultRegion: "overseas",
        exposedToDomesticDns: true,
        reusedForDirectDial: false,
      },
    ],
  },
  {
    label: "overseas | direct | remote | fallback direct",
    siteOrigin: "overseas",
    nameserver: "direct",
    rules: "remote",
    fallbackExit: "direct",
    expectedGeoIp: "skipped",
    expectedExit: "direct",
    expectedExposureStage: 1,
    expectedSpeedTone: "leak",
    expectedStages: [
      {
        step: 1,
        purpose: "direct-dial",
        resolver: "domestic",
        configKey: "nameserver",
        resultRegion: "overseas",
        exposedToDomesticDns: true,
        reusedForDirectDial: false,
      },
    ],
  },
];

describe("buildDnsPolicyScene — full 16-combination matrix", () => {
  it("covers all 16 distinct policy combinations", () => {
    const keys = new Set(
      fullMatrixCases.map((entry) => {
        return `${entry.siteOrigin}|${entry.nameserver}|${entry.rules}|${entry.fallbackExit}`;
      }),
    );

    expect(fullMatrixCases).toHaveLength(16);
    expect(keys.size).toBe(16);
  });

  it.each(fullMatrixCases)("$label", (entry) => {
    const scene = buildDnsPolicyScene(
      { nameserver: entry.nameserver, rules: entry.rules },
      entry.fallbackExit,
      entry.siteOrigin,
    );

    expect(scene.geoIpOutcome).toBe(entry.expectedGeoIp);
    expect(scene.packetDestination).toBe(entry.expectedExit);
    expect(scene.exposureStage).toBe(entry.expectedExposureStage);
    expect(scene.exposedToDomesticDns).toBe(entry.expectedExposureStage !== null);
    expect(scene.usesLocalDns).toBe(entry.expectedStages.length > 0);
    expect(scene.hasTwoStageDns).toBe(entry.expectedStages.length === 2);
    expect(scene.speedImpact.tone).toBe(entry.expectedSpeedTone);

    expect(
      scene.dnsStages.map((stage) => {
        return {
          step: stage.step,
          purpose: stage.purpose,
          resolver: stage.resolver,
          configKey: stage.configKey,
          resultRegion: stage.resultRegion,
          exposedToDomesticDns: stage.exposedToDomesticDns,
          reusedForDirectDial: stage.reusedForDirectDial,
        };
      }),
    ).toEqual(entry.expectedStages);
  });
});

describe("buildDnsPolicyScene — two-stage & exposure semantics", () => {
  it("keeps stage 1 unexposed and flags exposure only in stage 2 for overseas + strict + always-resolve + direct fallback", () => {
    const scene = buildDnsPolicyScene({ nameserver: "strict", rules: "always-resolve" }, "direct", "overseas");

    expect(scene.dnsStages).toHaveLength(2);
    expect(scene.dnsStages[0]?.exposedToDomesticDns).toBe(false);
    expect(scene.dnsStages[0]?.tone).not.toBe("leak");
    expect(scene.dnsStages[1]?.exposedToDomesticDns).toBe(true);
    expect(scene.dnsStages[1]?.tone).toBe("leak");
    expect(scene.dnsStages[1]?.configKey).toBe("direct-nameserver");
    expect(scene.stations.dns.badge).toContain("第 2 轮");
    expect(scene.resultSentence).toContain("第 2 轮暴露");
  });

  it("bases speed hint on final domestic direct-nameserver dial for domestic + strict + always-resolve", () => {
    const scene = buildDnsPolicyScene({ nameserver: "strict", rules: "always-resolve" }, "proxy", "domestic");

    expect(scene.dnsStages).toHaveLength(2);
    expect(scene.dnsStages[0]?.resultIp).not.toBe(scene.dnsStages[1]?.resultIp);
    expect(scene.speedImpact.tone).toBe("optimal");
    expect(scene.speedImpact.bars).toBe(3);
    expect(scene.speedImpact.branchDurationMultiplier).toBe(1);
    expect(scene.stations.dns.rows[0]?.value).toContain("nameserver");
    expect(scene.stations.dns.rows[2]?.value).toContain("direct-nameserver");
    expect(scene.stations.direct.rows[1]?.value).toContain("direct-nameserver");
  });

  it("qualifies zero local DNS wording on proxy path as targeting the site domain", () => {
    const scene = buildDnsPolicyScene({ nameserver: "strict", rules: "remote" }, "proxy", "overseas");

    expect(scene.dnsStages).toHaveLength(0);
    expect(scene.stations.dns.summary).toContain("目标网站域名");
    expect(scene.stations.proxy.rows[1]?.value).toContain("未为目标域名发起本地查询");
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
