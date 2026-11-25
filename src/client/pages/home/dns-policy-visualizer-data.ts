import { dnsOverHttpsServers, type DNSPolicy } from "../../../convert/dns-policy";

export type StationId = "site" | "dns" | "gate" | "proxy" | "direct";
export type FallbackExit = "proxy" | "direct";
export type SiteOrigin = "domestic" | "overseas";
export type VisualTone = "neutral" | "direct" | "proxy" | "caution" | "leak";
export type SpeedBars = 1 | 2 | 3;

export type DnsStagePurpose = "rule" | "direct-dial";
export type DnsResolverKind = "domestic" | "international";
export type DnsConfigKey = "nameserver" | "direct-nameserver";
export type DnsIpRegion = "cn" | "overseas";
export type GeoIpOutcome = "matched" | "missed" | "skipped";

export interface StationDetailRow {
  label: string;
  value: string;
  mono?: boolean;
}

export interface StationDetail {
  id: StationId;
  title: string;
  badge: string;
  summary: string;
  rows: StationDetailRow[];
  note?: string;
}

export interface DnsQueryStage {
  /** 1-based execution order of this DNS stage. */
  step: 1 | 2;
  /** Whether this lookup evaluates GEOIP,CN or resolves the final DIRECT dial target. */
  purpose: DnsStagePurpose;
  /** Upstream resolver group handling this stage. */
  resolver: DnsResolverKind;
  /** Exact Mihomo configuration key responsible for this stage. */
  configKey: DnsConfigKey;
  /** Title displayed on the DNS tower while this stage runs. */
  towerLabel: string;
  /** Subtitle displayed on the DNS tower while this stage runs. */
  towerSublabel: string;
  /** Mechanism pill text shown while this stage runs. */
  stageCue: string;
  /** Short purpose label used inside ticket details. */
  purposeLabel: string;
  /** Formatted upstream DoH endpoints derived from dnsOverHttpsServers. */
  serversSummary: string;
  /** Illustrative IP returned by this stage. */
  resultIp: string;
  /** Geographic classification of the returned IP for GEOIP,CN evaluation. */
  resultRegion: DnsIpRegion;
  /** Short stamp label shown beside the probe shaft for this stage. */
  ipTagText: string;
  /** SVG pill width accommodating ipTagText cleanly. */
  ipTagWidth: number;
  /** Semantic tone for the DNS tower, probe lines, and IP stamp during this stage. */
  tone: "direct" | "caution" | "leak";
  /** True when an overseas domain is sent to a domestic DNS resolver in this stage. */
  exposedToDomesticDns: boolean;
  /** True when direct dialing reuses this stage's cached answer via the shared domestic resolver. */
  reusedForDirectDial: boolean;
  /** Probe animation duration multiplier reflecting domestic vs international DoH RTT. */
  probeDurationMultiplier: number;
  /** Concise explanation of this stage for ticket details. */
  summary: string;
}

export interface SpeedImpact {
  /** 3 = fast/optimal final dial path, 2 = proxy detour or redundant lookup overhead, 1 = cross-border slow or exposure. */
  bars: SpeedBars;
  tone: "optimal" | "caution" | "leak";
  /** Short pill text shown in the settled outcome bar. */
  badge: string;
  /** Short subtitle shown inside the active exit station card. */
  exitSublabel: string;
  /** Multiplier applied to the branch travel duration reflecting final connection speed. */
  branchDurationMultiplier: number;
  /** Explanation displayed in station ticket details. */
  summary: string;
}

export interface DnsPolicyScene {
  siteOrigin: SiteOrigin;
  siteDomain: string;
  siteSublabel: string;
  resolvesByIp: boolean;
  usesDomesticDns: boolean;
  fallbackExit: FallbackExit;
  geoIpOutcome: GeoIpOutcome;
  geoIpMatched: boolean;
  gateChipSuffix: string;
  /** Ordered sequence of local DNS query stages executed by Mihomo for this request (0, 1, or 2 stages). */
  dnsStages: readonly DnsQueryStage[];
  hasTwoStageDns: boolean;
  reusesDnsCacheForDirect: boolean;
  /** True when any local DNS stage sends an overseas domain to a domestic resolver. */
  exposedToDomesticDns: boolean;
  /** 1-based stage step where domestic DNS exposure occurs, or null when unexposed. */
  exposureStage: 1 | 2 | null;
  /** Whether Mihomo performs at least one local DNS lookup for the target domain. */
  usesLocalDns: boolean;
  /** Settled DNS tower title derived from dnsStages. */
  dnsLabel: string;
  /** Settled DNS tower subtitle derived from dnsStages. */
  dnsTowerSublabel: string;
  /** Settled semantic tone for the DNS tower and resting probe trace. */
  localDnsTone: "direct" | "caution" | "leak";
  /** Settled mechanism cue shown in the stage top bar. */
  mechanismCue: string;
  mechanismTone: "direct" | "proxy" | "caution" | "leak";
  resultSentence: string;
  packetDestination: "proxy" | "direct";
  speedImpact: SpeedImpact;
  stations: Record<StationId, StationDetail>;
}

export interface Point2D {
  x: number;
  y: number;
}

export interface CubicCurve {
  p0: Point2D;
  p1: Point2D;
  p2: Point2D;
  p3: Point2D;
}

export interface StageGeometry {
  width: number;
  height: number;
  site: Point2D;
  dns: Point2D;
  gate: Point2D;
  gateLabel: Point2D;
  proxy: Point2D;
  direct: Point2D;
  entryPath: CubicCurve;
  probeStart: Point2D;
  probeEnd: Point2D;
  proxyPath: CubicCurve;
  directPath: CubicCurve;
  ipTagPos: Point2D;
  ipTagStage1Pos: Point2D;
  ipTagStage2Pos: Point2D;
}

export const DEMO_SITES = {
  domestic: {
    domain: "shop.example",
    sublabel: "国内小众站",
    ruleIp: "118.24.x.x",
    directIp: "101.200.x.x",
  },
  overseas: {
    domain: "news.example",
    sublabel: "海外小众站",
    ruleIp: "198.51.100.x",
    directIp: "203.0.113.x",
  },
} as const;

export const DEMO_DOMAIN = DEMO_SITES.domestic.domain;
export const DEMO_CN_IP = DEMO_SITES.domestic.directIp;

/** Evaluates a point along a cubic Bézier curve at normalized progress t in [0, 1]. */
export function evaluateCubic(curve: CubicCurve, t: number): Point2D {
  const u = 1 - t;
  const uu = u * u;
  const tt = t * t;
  const uuu = uu * u;
  const ttt = tt * t;

  return {
    x: uuu * curve.p0.x + 3 * uu * t * curve.p1.x + 3 * u * tt * curve.p2.x + ttt * curve.p3.x,
    y: uuu * curve.p0.y + 3 * uu * t * curve.p1.y + 3 * u * tt * curve.p2.y + ttt * curve.p3.y,
  };
}

/** Formats a cubic Bézier segment as an SVG path data string. */
export function cubicToSvgPath({ p0, p1, p2, p3 }: CubicCurve): string {
  return `M ${p0.x} ${p0.y} C ${p1.x} ${p1.y}, ${p2.x} ${p2.y}, ${p3.x} ${p3.y}`;
}

const horizontalGate: Point2D = { x: 296, y: 118 };

export const horizontalGeometry: StageGeometry = {
  width: 640,
  height: 202,
  site: { x: 84, y: 118 },
  dns: { x: 296, y: 30 },
  gate: horizontalGate,
  gateLabel: { x: 296, y: 168 },
  proxy: { x: 554, y: 66 },
  direct: { x: 554, y: 166 },
  entryPath: {
    p0: { x: 138, y: 118 },
    p1: { x: 192, y: 118 },
    p2: { x: 244, y: 118 },
    p3: horizontalGate,
  },
  probeStart: { x: 296, y: 109 },
  probeEnd: { x: 296, y: 52 },
  proxyPath: {
    p0: horizontalGate,
    p1: { x: 374, y: 118 },
    p2: { x: 406, y: 66 },
    p3: { x: 492, y: 66 },
  },
  directPath: {
    p0: horizontalGate,
    p1: { x: 374, y: 118 },
    p2: { x: 406, y: 166 },
    p3: { x: 492, y: 166 },
  },
  ipTagPos: { x: 350, y: 76 },
  ipTagStage1Pos: { x: 238, y: 76 },
  ipTagStage2Pos: { x: 354, y: 76 },
};

const compactGate: Point2D = { x: 84, y: 124 };

export const compactGeometry: StageGeometry = {
  width: 320,
  height: 260,
  site: { x: 84, y: 34 },
  dns: { x: 236, y: 124 },
  gate: compactGate,
  gateLabel: { x: 36, y: 124 },
  proxy: { x: 84, y: 226 },
  direct: { x: 236, y: 226 },
  entryPath: {
    p0: { x: 84, y: 58 },
    p1: { x: 84, y: 80 },
    p2: { x: 84, y: 102 },
    p3: compactGate,
  },
  probeStart: { x: 94, y: 124 },
  probeEnd: { x: 172, y: 124 },
  proxyPath: {
    p0: compactGate,
    p1: { x: 84, y: 156 },
    p2: { x: 84, y: 180 },
    p3: { x: 84, y: 202 },
  },
  directPath: {
    p0: compactGate,
    p1: { x: 84, y: 174 },
    p2: { x: 236, y: 152 },
    p3: { x: 236, y: 202 },
  },
  ipTagPos: { x: 136, y: 102 },
  ipTagStage1Pos: { x: 136, y: 80 },
  ipTagStage2Pos: { x: 136, y: 102 },
};

function formatServerList(servers: readonly string[]): string {
  return servers
    .map((url) => {
      return url.replace(/^https:\/\//, "").replace(/\/dns-query.*$/, "");
    })
    .join(" · ");
}

/**
 * Derives the ordered DNS query stages, routing outcome, speed indicator, and station ticket details
 * for a DNS policy combined with the animation-only fallback exit and site origin toggles.
 *
 * Mirrors verified Mihomo v1.19.34 behavior:
 * - Under strict + always-resolve + DIRECT exit, Mihomo first resolves via `nameserver` (international DoH)
 *   to evaluate `GEOIP,CN`, then re-resolves via `direct-nameserver` (domestic DoH) before TCP dialing.
 * - Under domestic nameserver + always-resolve + DIRECT exit, both stages share `nameserver` and reuse cache.
 */
export function buildDnsPolicyScene(
  { nameserver, rules }: DNSPolicy,
  fallbackExit: FallbackExit = "proxy",
  siteOrigin: SiteOrigin = "domestic",
): DnsPolicyScene {
  const isDomesticSite = siteOrigin === "domestic";
  const resolvesByIp = rules === "always-resolve";
  const usesDomesticDns = nameserver === "direct";
  const fallbackDirect = fallbackExit === "direct";

  const geoIpOutcome: GeoIpOutcome = !resolvesByIp ? "skipped" : isDomesticSite ? "matched" : "missed";
  const geoIpMatched = geoIpOutcome === "matched";
  const packetDestination: "proxy" | "direct" = geoIpMatched || fallbackDirect ? "direct" : "proxy";
  const routesDirect = packetDestination === "direct";

  const domesticServerSummary = formatServerList(dnsOverHttpsServers.domestic);
  const internationalServerSummary = formatServerList(dnsOverHttpsServers.international);

  const siteDomain = isDomesticSite ? DEMO_SITES.domestic.domain : DEMO_SITES.overseas.domain;
  const siteSublabel = isDomesticSite ? DEMO_SITES.domestic.sublabel : DEMO_SITES.overseas.sublabel;

  const dnsStages: DnsQueryStage[] = [];

  if (resolvesByIp) {
    const stage1Resolver: DnsResolverKind = usesDomesticDns ? "domestic" : "international";
    const stage1Exposed = !isDomesticSite && stage1Resolver === "domestic";
    const stage1Reused = routesDirect && stage1Resolver === "domestic";
    const stage1HasSecondRound = routesDirect && stage1Resolver === "international";
    const stage1RedundantForProxy = !routesDirect && stage1Resolver === "international";

    const stage1Ip = isDomesticSite
      ? stage1Resolver === "international"
        ? DEMO_SITES.domestic.ruleIp
        : DEMO_SITES.domestic.directIp
      : DEMO_SITES.overseas.ruleIp;

    let stage1Tone: "direct" | "caution" | "leak" = "direct";
    if (stage1Exposed) {
      stage1Tone = "leak";
    } else if (stage1RedundantForProxy || stage1HasSecondRound) {
      stage1Tone = "caution";
    }

    let stage1Sublabel: string;
    if (stage1Exposed) {
      stage1Sublabel = "查 IP 分流 · 域名暴露";
    } else if (stage1Resolver === "international") {
      stage1Sublabel = "查 IP 判定分流";
    } else {
      stage1Sublabel = "查 IP 判定分流";
    }

    const stage1IpTagText = stage1HasSecondRound
      ? isDomesticSite
        ? "① 境内 IP A"
        : "① 境外 IP A"
      : isDomesticSite
        ? "境内 IP"
        : "境外 IP";

    const stage1IpTagWidth = stage1HasSecondRound ? 76 : 58;

    dnsStages.push({
      step: 1,
      purpose: "rule",
      resolver: stage1Resolver,
      configKey: "nameserver",
      towerLabel: stage1Resolver === "domestic" ? "国内 DNS" : "国际 DNS",
      towerSublabel: stage1Sublabel,
      stageCue: stage1Exposed
        ? "先查国内 DNS 判分流，海外域名已暴露"
        : stage1HasSecondRound
          ? "第 1 轮：国际 DNS 查 IP 判定分流"
          : stage1RedundantForProxy
            ? "先查国际 DNS 判分流（未命中后仍走代理）"
            : "国内 DNS 查得境内 IP，命中 GEOIP,CN",
      purposeLabel: "分流选路解析（GEOIP,CN）",
      serversSummary: stage1Resolver === "domestic" ? domesticServerSummary : internationalServerSummary,
      resultIp: stage1Ip,
      resultRegion: isDomesticSite ? "cn" : "overseas",
      ipTagText: stage1IpTagText,
      ipTagWidth: stage1IpTagWidth,
      tone: stage1Tone,
      exposedToDomesticDns: stage1Exposed,
      reusedForDirectDial: stage1Reused,
      probeDurationMultiplier: stage1Resolver === "domestic" ? 0.86 : 1.18,
      summary: stage1Exposed
        ? `为了判断 GEOIP,CN，nameserver（国内 DoH）查询 ${siteDomain} 返回境外 IP ${stage1Ip}，海外域名已在此阶段暴露给国内 DNS。`
        : stage1Resolver === "international"
          ? isDomesticSite
            ? `为了判断 GEOIP,CN，nameserver（国际 DoH）查询 ${siteDomain} 返回境内 IP ${stage1Ip}；该地址仅用于选定直连，不直接用于 TCP 建连。`
            : `为了判断 GEOIP,CN，nameserver（国际 DoH）查询 ${siteDomain} 返回境外 IP ${stage1Ip}，未命中 GEOIP,CN（此阶段不经过国内 DNS）。`
          : `为了判断 GEOIP,CN，nameserver（国内 DoH）就近查询 ${siteDomain} 返回境内 IP ${stage1Ip}，命中直连并复用该有效解析结果。`,
    });

    if (stage1HasSecondRound) {
      const stage2Exposed = !isDomesticSite;
      const stage2Ip = isDomesticSite ? DEMO_SITES.domestic.directIp : DEMO_SITES.overseas.directIp;

      dnsStages.push({
        step: 2,
        purpose: "direct-dial",
        resolver: "domestic",
        configKey: "direct-nameserver",
        towerLabel: "国内 DNS (直连)",
        towerSublabel: stage2Exposed ? "直连建连 · 域名暴露" : "直连建连解析",
        stageCue: stage2Exposed
          ? "第 2 轮：国内 DNS 重查建连，海外域名在此阶段暴露"
          : "第 2 轮：国内 DNS 重查就近 IP 用于直连建连",
        purposeLabel: "直连建连重查（DIRECT）",
        serversSummary: domesticServerSummary,
        resultIp: stage2Ip,
        resultRegion: isDomesticSite ? "cn" : "overseas",
        ipTagText: stage2Exposed ? "② 境外 IP B" : "② 境内 IP B",
        ipTagWidth: 76,
        tone: stage2Exposed ? "leak" : "direct",
        exposedToDomesticDns: stage2Exposed,
        reusedForDirectDial: false,
        probeDurationMultiplier: 0.86,
        summary: stage2Exposed
          ? `未命中 GEOIP,CN 且兜底选定直连后，Mihomo 通过 direct-nameserver（国内 DoH）重新解析 ${siteDomain} 获取建连地址 ${stage2Ip}，海外域名在第二轮暴露给国内 DNS。`
          : `命中 GEOIP,CN 选定直连后，Mihomo 通过 direct-nameserver（国内 DoH）重新解析 ${siteDomain} 获取就近境内 IP ${stage2Ip}，实际 TCP 连接至该地址。`,
      });
    }
  } else if (routesDirect) {
    const configKey: DnsConfigKey = usesDomesticDns ? "nameserver" : "direct-nameserver";
    const exposed = !isDomesticSite;
    const dialIp = isDomesticSite ? DEMO_SITES.domestic.directIp : DEMO_SITES.overseas.directIp;

    dnsStages.push({
      step: 1,
      purpose: "direct-dial",
      resolver: "domestic",
      configKey,
      towerLabel: usesDomesticDns ? "国内 DNS" : "国内 DNS (直连)",
      towerSublabel: exposed ? "直连建连 · 域名暴露" : "直连建连解析",
      stageCue: exposed
        ? "跳过分流解析，但兜底直连建连把海外域名发给国内 DNS"
        : "规则跳过解析，直连建连由国内 DNS 获取就近 IP",
      purposeLabel: "直连建连解析（DIRECT）",
      serversSummary: domesticServerSummary,
      resultIp: dialIp,
      resultRegion: isDomesticSite ? "cn" : "overseas",
      ipTagText: isDomesticSite ? "境内 IP" : "境外 IP",
      ipTagWidth: 58,
      tone: exposed ? "leak" : "direct",
      exposedToDomesticDns: exposed,
      reusedForDirectDial: false,
      probeDurationMultiplier: 0.86,
      summary: exposed
        ? `规则阶段跳过了 GEOIP 解析，但落入直连兜底后，建连仍经 ${configKey}（国内 DoH）查询 ${siteDomain} 返回 ${dialIp}，导致海外域名暴露给国内 DNS。`
        : `规则阶段跳过了 GEOIP 解析，落入直连兜底后由 ${configKey}（国内 DoH）查询 ${siteDomain} 返回就近境内 IP ${dialIp} 用于直连建连。`,
    });
  }

  const usesLocalDns = dnsStages.length > 0;
  const hasTwoStageDns = dnsStages.length === 2;
  const reusesDnsCacheForDirect = dnsStages.some((stage) => {
    return stage.reusedForDirectDial;
  });
  const exposedStageObj = dnsStages.find((stage) => {
    return stage.exposedToDomesticDns;
  });
  const exposedToDomesticDns = exposedStageObj !== undefined;
  const exposureStage: 1 | 2 | null = exposedStageObj ? exposedStageObj.step : null;

  const hasRedundantLocalLookup =
    !isDomesticSite && resolvesByIp && !usesDomesticDns && packetDestination === "proxy";
  const hasDomesticProxyDetour = isDomesticSite && !resolvesByIp && packetDestination === "proxy";

  let gateChipSuffix: string;
  if (geoIpOutcome === "skipped") {
    gateChipSuffix = "· no-resolve";
  } else if (geoIpOutcome === "matched") {
    gateChipSuffix = "· 命中";
  } else {
    gateChipSuffix = "· 未命中";
  }

  let dnsLabel: string;
  let dnsTowerSublabel: string;
  let localDnsTone: "direct" | "caution" | "leak";

  if (!usesLocalDns) {
    dnsLabel = usesDomesticDns ? "国内 DNS" : "国际 DNS";
    dnsTowerSublabel = "本次跳过";
    localDnsTone = "direct";
  } else if (hasTwoStageDns) {
    dnsLabel = "国际 → 国内 DNS";
    dnsTowerSublabel = exposedToDomesticDns ? "先判分流 · 第2轮暴露" : "先判分流 · 后国内重查";
    localDnsTone = exposedToDomesticDns ? "leak" : "direct";
  } else {
    const onlyStage = dnsStages[0];
    dnsLabel = onlyStage.towerLabel;
    dnsTowerSublabel = onlyStage.reusedForDirectDial
      ? exposedToDomesticDns
        ? "暴露 · 建连复用"
        : "就近查询 · 建连复用"
      : onlyStage.towerSublabel;
    localDnsTone = onlyStage.tone;
  }

  // Speed hints are evaluated strictly against the final connection path and resolved dial IP.
  let speedImpact: SpeedImpact;
  if (isDomesticSite) {
    if (hasDomesticProxyDetour) {
      speedImpact = {
        bars: 2,
        tone: "caution",
        badge: "国内站绕行代理",
        exitSublabel: "国内站绕行代理",
        branchDurationMultiplier: 1.38,
        summary: "未命中域名规则且跳过 IP 分流，国内小众站落入代理兜底，绕行代理会增加延迟并消耗节点流量。",
      };
    } else if (hasTwoStageDns) {
      speedImpact = {
        bars: 3,
        tone: "optimal",
        badge: "重查就近直连 · 快",
        exitSublabel: "国内重查直连",
        branchDurationMultiplier: 1.0,
        summary: "国际 DNS 返回的 IP 仅用于命中 GEOIP,CN；最终由国内 direct-nameserver 重查就近 IP 建连，直连速度良好（仅建连前多一轮查询）。",
      };
    } else if (reusesDnsCacheForDirect) {
      speedImpact = {
        bars: 3,
        tone: "optimal",
        badge: "复用解析直连 · 快",
        exitSublabel: "复用解析直连",
        branchDurationMultiplier: 1.0,
        summary: "国内 DNS 首轮已获取就近境内 IP，命中 GEOIP,CN 后直接复用缓存结果建连，速度最快。",
      };
    } else {
      speedImpact = {
        bars: 3,
        tone: "optimal",
        badge: "就近直连 · 速度快",
        exitSublabel: "兜底就近直连",
        branchDurationMultiplier: 1.0,
        summary: "直连建连阶段通过国内 DoH 获取就近境内 IP，直接从本地建连，访问速度快。",
      };
    }
  } else if (routesDirect) {
    speedImpact = {
      bars: 1,
      tone: "leak",
      badge: exposureStage === 2 ? "第 2 轮暴露 · 直连慢" : "暴露且跨境直连慢",
      exitSublabel: "跨境直连 · 偏慢",
      branchDurationMultiplier: 1.82,
      summary:
        exposureStage === 2
          ? "首轮国际 DNS 未命中 GEOIP,CN 后落入直连兜底；第二轮经国内 direct-nameserver 重查导致海外域名暴露，且跨境直连偏慢。"
          : "海外小众站经国内 DNS 解析存在域名暴露，且直接跨境建连延迟高、稳定性差。",
    };
  } else if (exposedToDomesticDns) {
    speedImpact = {
      bars: 1,
      tone: "leak",
      badge: "国内 DNS 暴露",
      exitSublabel: "暴露后仍走代理",
      branchDurationMultiplier: 1.18,
      summary: "分流阶段已把海外未知域名发往国内 DNS（存在暴露），查得境外 IP 后仍走代理，多了一次本地查询开销。",
    };
  } else if (hasRedundantLocalLookup) {
    speedImpact = {
      bars: 2,
      tone: "caution",
      badge: "多余解析 · 增延迟",
      exitSublabel: "多查一次后走代理",
      branchDurationMultiplier: 1.14,
      summary: "先经国际 DNS 做了一次本地查询确认非境内 IP，最终仍交给代理端解析并建连，增加了建连前等待时间。",
    };
  } else {
    speedImpact = {
      bars: 3,
      tone: "optimal",
      badge: "直达代理 · 速度优",
      exitSublabel: "代理端就近解析",
      branchDurationMultiplier: 1.0,
      summary: "Mihomo 未为目标网站域名发起本地查询，直接交由代理节点就近解析并建连，兼顾隐私与速度。",
    };
  }

  let mechanismCue: string;
  let mechanismTone: "direct" | "proxy" | "caution" | "leak";

  if (exposureStage === 2) {
    mechanismCue = "两轮查询：先国际判分流，第 2 轮国内重查暴露域名";
    mechanismTone = "leak";
  } else if (exposedToDomesticDns) {
    mechanismCue = resolvesByIp ? "先查国内 DNS，海外未知域名发生暴露" : "兜底直连海外站，建连触发国内 DNS 暴露";
    mechanismTone = "leak";
  } else if (hasTwoStageDns) {
    mechanismCue = "两轮查询：先国际判分流，再国内重查建连";
    mechanismTone = "direct";
  } else if (hasRedundantLocalLookup) {
    mechanismCue = "先查国际 DNS 再走代理，多一次本地解析";
    mechanismTone = "caution";
  } else if (hasDomesticProxyDetour) {
    mechanismCue = "跳过 IP 分流，国内小众站改走代理绕行";
    mechanismTone = "caution";
  } else if (!usesLocalDns) {
    mechanismCue = "跳过目标域名本地解析，交给代理端解析";
    mechanismTone = "proxy";
  } else if (reusesDnsCacheForDirect) {
    mechanismCue = "国内 DNS 查得境内 IP，复用结果快速直连";
    mechanismTone = "direct";
  } else {
    mechanismCue = "跳过分流解析，直连建连由国内 DNS 获取就近 IP";
    mechanismTone = "direct";
  }

  let resultSentence: string;
  if (isDomesticSite) {
    if (hasTwoStageDns) {
      resultSentence =
        "先经国际 DNS 查得境内 IP 命中 GEOIP,CN，再由国内 direct-nameserver 重查就近 IP 建立直连；首轮地址仅用于选路，直连速度良好。";
    } else if (reusesDnsCacheForDirect) {
      resultSentence =
        "经国内 DNS 查得境内 IP 命中 GEOIP,CN，直连建连直接复用有效解析结果，速度快；缺点是海外未知域名也会发往国内 DNS。";
    } else if (routesDirect) {
      resultSentence = usesDomesticDns
        ? "跳过 GEOIP 主动解析并落入直连兜底，建连时由国内 nameserver 就近解析直连，访问速度快。"
        : "跳过 GEOIP 主动解析并落入直连兜底，建连时由国内 direct-nameserver 就近解析直连，访问速度快。";
    } else {
      resultSentence = "跳过目标域名本地解析，国内小众站未命中规则而落入代理兜底，绕行代理会增加延迟。";
    }
  } else if (exposureStage === 2) {
    resultSentence =
      "先经国际 DNS 查得境外 IP 未命中 GEOIP,CN，兜底选定直连后由国内 direct-nameserver 重查建连；海外域名在第 2 轮暴露且跨境直连偏慢。";
  } else if (resolvesByIp) {
    if (usesDomesticDns) {
      resultSentence = routesDirect
        ? "先经国内 DNS 查询导致海外域名暴露，未命中 GEOIP,CN 后落入直连兜底并复用解析结果，跨境直连偏慢。"
        : "先经国内 DNS 查询导致海外未知域名暴露，查得境外 IP 未命中 GEOIP,CN 后仍交给代理端解析。";
    } else {
      resultSentence =
        "先经国际 DNS 查得境外 IP 未命中 GEOIP,CN，随后交给代理端解析；不经过国内 DNS，但多了一次本地解析。";
    }
  } else if (routesDirect) {
    resultSentence = usesDomesticDns
      ? "跳过 GEOIP 解析后落入直连兜底，建连经国内 nameserver 查询海外域名（发生暴露），且跨境直连偏慢。"
      : "跳过 GEOIP 解析后落入直连兜底，建连经国内 direct-nameserver 查询海外域名（发生暴露），且跨境直连偏慢。";
  } else {
    resultSentence =
      "跳过目标域名本地解析，直接交由代理节点就近解析并建连；本地未为该域名发起 DNS 查询，无暴露也无多余解析。";
  }

  const dnsTicketRows: StationDetailRow[] = [];
  if (!usesLocalDns) {
    dnsTicketRows.push(
      {
        label: "配置项",
        value: usesDomesticDns ? "nameserver (国内 DoH)" : "nameserver (国际 DoH · respect-rules: true)",
        mono: true,
      },
      {
        label: "上游地址",
        value: usesDomesticDns ? domesticServerSummary : internationalServerSummary,
        mono: true,
      },
      {
        label: "当前状态",
        value: "本次未为目标网站域名发起本地查询（直接交给代理端解析）",
      },
    );
  } else if (hasTwoStageDns) {
    const [stage1, stage2] = dnsStages;
    dnsTicketRows.push(
      {
        label: "第 1 轮 · 选路",
        value: `${stage1.configKey}（国际 DoH）→ ${stage1.resultIp}（${stage1.resultRegion === "cn" ? "境内 IP，仅用于 GEOIP,CN" : "境外 IP，未命中 GEOIP,CN"}）`,
        mono: true,
      },
      {
        label: "国际上游",
        value: stage1.serversSummary,
        mono: true,
      },
      {
        label: "第 2 轮 · 建连",
        value: `${stage2.configKey}（国内 DoH）→ ${stage2.resultIp}（${stage2.exposedToDomesticDns ? "境外 IP · 本轮域名暴露" : "就近境内 IP · 实际 TCP 建连"}）`,
        mono: true,
      },
      {
        label: "国内上游",
        value: stage2.serversSummary,
        mono: true,
      },
    );
  } else {
    const [onlyStage] = dnsStages;
    dnsTicketRows.push(
      {
        label: "解析阶段",
        value: onlyStage.reusedForDirectDial ? `${onlyStage.purposeLabel} → 建连复用缓存` : onlyStage.purposeLabel,
      },
      {
        label: "配置项",
        value:
          onlyStage.configKey === "direct-nameserver"
            ? "direct-nameserver (国内 DoH)"
            : onlyStage.resolver === "domestic"
              ? "nameserver (国内 DoH)"
              : "nameserver (国际 DoH · respect-rules: true)",
        mono: true,
      },
      {
        label: "上游地址",
        value: onlyStage.serversSummary,
        mono: true,
      },
      {
        label: "示例结果",
        value: `${onlyStage.resultIp}（${onlyStage.resultRegion === "cn" ? "境内 IP" : "境外 IP"}${onlyStage.exposedToDomesticDns ? " · 域名已暴露给国内 DNS" : ""}）`,
        mono: true,
      },
    );
  }

  let dnsTicketTitle: string;
  let dnsTicketBadge: string;
  let dnsTicketSummary: string;
  let dnsTicketNote: string;

  if (!usesLocalDns) {
    dnsTicketTitle = `默认 DNS · ${usesDomesticDns ? "国内 DNS" : "国际 DNS"}`;
    dnsTicketBadge = "本次跳过";
    dnsTicketSummary = "规则保留 no-resolve 且兜底走代理，Mihomo 未为目标网站域名发起本地查询。";
    dnsTicketNote = "此处「零本地解析」仅指未为目标网站域名查询本地 DNS；已识别的国内域名仍由 nameserver-policy 交国内 DoH。";
  } else if (hasTwoStageDns) {
    dnsTicketTitle = "两轮本地 DNS 解析 · 国际 → 国内";
    dnsTicketBadge = exposedToDomesticDns ? "第 2 轮域名暴露" : "两轮独立解析";
    dnsTicketSummary = exposedToDomesticDns
      ? "第 1 轮由国际 DoH 查得境外 IP 判定未命中 GEOIP,CN；落入直连兜底后，第 2 轮改由国内 direct-nameserver 重查建连，海外域名在第二轮暴露。"
      : "第 1 轮由国际 DoH 查得境内 IP 判定命中 GEOIP,CN；选定直连后，第 2 轮由国内 direct-nameserver 重查就近 IP 并实际建立 TCP 连接。";
    dnsTicketNote = exposedToDomesticDns
      ? "若将兜底出口改回代理，未命中 GEOIP,CN 后将直接交给代理端解析，不会触发第二轮国内 direct-nameserver 查询。"
      : "首次国际 DNS 返回的 IP 仅用于选路；Mihomo 选定 DIRECT 后会再经 direct-nameserver 解析实际建连地址。";
  } else {
    const [onlyStage] = dnsStages;
    dnsTicketTitle =
      onlyStage.configKey === "direct-nameserver"
        ? "直连出口 DNS · 国内 DoH"
        : `默认 DNS · ${onlyStage.resolver === "domestic" ? "国内 DNS" : "国际 DNS"}`;
    dnsTicketBadge = onlyStage.exposedToDomesticDns
      ? "域名暴露"
      : onlyStage.reusedForDirectDial
        ? "查 IP · 建连复用"
        : onlyStage.purpose === "direct-dial"
          ? "仅建连解析"
          : "多余本地查询";
    dnsTicketSummary = onlyStage.summary;
    dnsTicketNote = onlyStage.exposedToDomesticDns
      ? "只要海外域名在分流或直连建连任一阶段发往国内 DNS，就会产生暴露；切换为国际 DNS 并配合代理兜底可避免。"
      : onlyStage.reusedForDirectDial
        ? "国内模式下分流与直连共用国内 nameserver，演示按有效缓存复用处理，不再额外切到另一组解析器。"
        : "Mihomo 对已收录的国内域名仍通过 nameserver-policy 指定国内 DoH。";
  }

  const firstRuleStage = dnsStages.find((stage) => {
    return stage.purpose === "rule";
  });
  const directDialStage = dnsStages.find((stage) => {
    return stage.purpose === "direct-dial";
  });

  const stations: Record<StationId, StationDetail> = {
    site: {
      id: "site",
      title: siteDomain,
      badge: siteSublabel,
      summary: isDomesticSite
        ? "模拟首次 TCP 访问一个未命中域名规则和 nameserver-policy 的国内小众站，请求只带域名。"
        : "模拟首次 TCP 访问一个未命中域名规则和 nameserver-policy 的海外小众站，请求只带域名。",
      rows: [
        { label: "域名规则", value: "未命中 RULE-SET / GEOSITE 与 nameserver-policy" },
        {
          label: "样本归属",
          value: isDomesticSite
            ? `国内网站（选路/直连均为境内 IP 示例）`
            : `海外网站（查询结果为境外 IP 示例）`,
        },
        { label: "入站模式", value: "enhanced-mode: fake-ip（首次 TCP 仅带域名）", mono: true },
      ],
    },
    dns: {
      id: "dns",
      title: dnsTicketTitle,
      badge: dnsTicketBadge,
      summary: dnsTicketSummary,
      rows: dnsTicketRows,
      note: dnsTicketNote,
    },
    gate: {
      id: "gate",
      title: "GEOIP,CN 分流规则",
      badge:
        geoIpOutcome === "skipped"
          ? fallbackDirect
            ? "跳过 → 兜底直连"
            : "跳过 → 兜底代理"
          : geoIpOutcome === "matched"
            ? "命中直连"
            : fallbackDirect
              ? "未命中 → 兜底直连"
              : "未命中 → 兜底代理",
      summary:
        geoIpOutcome === "skipped"
          ? fallbackDirect
            ? "附带 no-resolve，首次仅带域名访问时跳过本条规则，落入已设为直连的兜底出口。"
            : "附带 no-resolve，首次仅带域名访问时跳过本条规则，直接交由代理兜底出口。"
          : geoIpOutcome === "matched"
            ? hasTwoStageDns
              ? "未附带 no-resolve，依据第 1 轮国际 DNS 返回的境内 IP 命中直连，随后触发第 2 轮国内直连重查。"
              : "未附带 no-resolve，依据国内 DNS 返回的境内 IP 命中直连分流，建连直接复用该解析结果。"
            : fallbackDirect
              ? "未附带 no-resolve，依据第 1 轮返回的境外 IP 判定未命中 GEOIP,CN，继续落入直连兜底。"
              : "未附带 no-resolve，依据第 1 轮返回的境外 IP 判定未命中 GEOIP,CN，继续落入代理兜底。",
      rows: [
        {
          label: "实际规则",
          value: resolvesByIp ? "GEOIP,CN,🇨🇳 国内网站" : "GEOIP,CN,🇨🇳 国内网站,no-resolve",
          mono: true,
        },
        {
          label: "判定依据",
          value: firstRuleStage
            ? `第 1 轮 ${firstRuleStage.configKey} 返回 ${firstRuleStage.resultIp}（${firstRuleStage.resultRegion === "cn" ? "境内 IP" : "境外 IP"}）`
            : "无已知 IP，跳过 GEOIP,CN",
          mono: Boolean(firstRuleStage),
        },
        {
          label: "分流去向",
          value: geoIpMatched
            ? "命中 → 🇨🇳 国内网站（DIRECT）"
            : `MATCH,🐟 漏网之鱼（${fallbackDirect ? "演示设为直连" : "默认代理"}）`,
        },
      ],
    },
    proxy: {
      id: "proxy",
      title: "代理出口",
      badge:
        packetDestination !== "proxy"
          ? "未走此路"
          : hasDomesticProxyDetour
            ? "绕行代理"
            : hasRedundantLocalLookup
              ? "多查一次后代理"
              : exposedToDomesticDns
                ? "暴露后代理"
                : "代理直达",
      summary:
        packetDestination !== "proxy"
          ? geoIpMatched
            ? "已命中 GEOIP,CN 并选定直连，本次访问不再经过代理出口。"
            : "演示中将兜底出口切换为了直连，本次未分类访问未经过代理。"
          : hasDomesticProxyDetour
            ? "因跳过本地 IP 分流，国内小众站落入代理兜底，交给代理端解析并转发访问。"
            : hasRedundantLocalLookup
              ? "第 1 轮已由本地国际 DNS 查得境外 IP，未命中 GEOIP,CN 后仍交给代理端解析建连。"
              : exposedToDomesticDns
                ? "流量最终交给代理端解析建连，但分流阶段已把海外未知域名发给了国内 DNS。"
                : "Mihomo 未为目标网站域名发起本地查询，直接把域名送入代理隧道由远端节点解析建连。",
      rows: [
        {
          label: "命中规则",
          value: packetDestination === "proxy" ? "MATCH,🐟 漏网之鱼" : "无",
          mono: packetDestination === "proxy",
        },
        {
          label: "解析方式",
          value:
            packetDestination === "proxy"
              ? firstRuleStage
                ? `分流前已由本地 ${firstRuleStage.resolver === "domestic" ? "国内" : "国际"} DNS 查询，建连交给代理端解析`
                : "交给代理端解析（Mihomo 未为目标域名发起本地查询）"
              : "未参与",
        },
        ...(packetDestination === "proxy" ? [{ label: "速度影响", value: speedImpact.summary }] : []),
      ],
    },
    direct: {
      id: "direct",
      title: "直连出口",
      badge:
        packetDestination !== "direct"
          ? "未走此路"
          : !isDomesticSite
            ? exposureStage === 2
              ? "重查暴露 · 慢"
              : "跨境直连 · 慢"
            : hasTwoStageDns
              ? "国内重查直连"
              : reusesDnsCacheForDirect
                ? "复用解析直连"
                : "就近直连",
      summary:
        packetDestination !== "direct"
          ? isDomesticSite
            ? "因跳过主动解析且兜底走代理，未识别出国内站点，本次未能进入直连出口。"
            : "海外小众站走代理出口，不经本地直连。"
          : hasTwoStageDns
            ? isDomesticSite
              ? "选定直连后，由国内 direct-nameserver 重查得到就近境内 IP 并实际建立 TCP 连接，首轮国际 IP 仅用于选路。"
              : "兜底选定直连后，由国内 direct-nameserver 重查建连地址，不仅跨境直连偏慢，还导致海外域名在第 2 轮暴露。"
            : reusesDnsCacheForDirect
              ? isDomesticSite
                ? "与分流阶段共用国内 nameserver，直接复用首轮有效解析结果建立直连，速度最快。"
                : "与分流阶段共用国内 nameserver，复用首轮结果跨境直连，速度慢且首轮已暴露海外域名。"
              : isDomesticSite
                ? "跳过分流解析后落入直连兜底，建连时经国内 DoH 获取就近境内 IP 并直连。"
                : "跳过分流解析后落入直连兜底，建连时经国内 DoH 解析海外域名（发生暴露）并跨境直连。",
      rows: [
        {
          label: "命中规则",
          value: geoIpMatched
            ? "GEOIP,CN,🇨🇳 国内网站"
            : fallbackDirect
              ? "MATCH,🐟 漏网之鱼（演示设为直连）"
              : "无（未命中或被 no-resolve 跳过）",
          mono: geoIpMatched,
        },
        ...(packetDestination === "direct"
          ? [
              {
                label: "建连解析",
                value: directDialStage
                  ? `${directDialStage.configKey}（${directDialStage.serversSummary}）→ ${directDialStage.resultIp}`
                  : `复用首轮 nameserver（${domesticServerSummary}）→ ${firstRuleStage?.resultIp ?? DEMO_CN_IP}`,
                mono: true,
              },
              { label: "速度影响", value: speedImpact.summary },
            ]
          : []),
      ],
      note:
        packetDestination === "direct" && hasTwoStageDns
          ? "官方 Mihomo 行为：国际 nameserver 的首次结果仅用于命中规则；选定 DIRECT 后会由 direct-nameserver 重新解析并连接新 IP。"
          : undefined,
    },
  };

  return {
    siteOrigin,
    siteDomain,
    siteSublabel,
    resolvesByIp,
    usesDomesticDns,
    fallbackExit,
    geoIpOutcome,
    geoIpMatched,
    gateChipSuffix,
    dnsStages,
    hasTwoStageDns,
    reusesDnsCacheForDirect,
    exposedToDomesticDns,
    exposureStage,
    usesLocalDns,
    dnsLabel,
    dnsTowerSublabel,
    localDnsTone,
    mechanismCue,
    mechanismTone,
    resultSentence,
    packetDestination,
    speedImpact,
    stations,
  };
}
