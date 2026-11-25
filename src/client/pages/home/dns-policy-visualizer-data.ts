import { dnsOverHttpsServers, type DNSPolicy } from "../../../convert/dns-policy";

export type StationId = "site" | "dns" | "gate" | "proxy" | "direct";
export type FallbackExit = "proxy" | "direct";
export type SiteOrigin = "domestic" | "overseas";
export type VisualTone = "neutral" | "direct" | "proxy" | "caution" | "leak";
export type SpeedBars = 1 | 2 | 3;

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

export interface SpeedImpact {
  /** 3 = fast/optimal, 2 = slower detour/suboptimal IP/extra RTT, 1 = cross-border slow or DNS leak. */
  bars: SpeedBars;
  tone: "optimal" | "caution" | "leak";
  /** Short pill text shown in the settled outcome bar. */
  badge: string;
  /** Short subtitle shown inside the active exit station card. */
  exitSublabel: string;
  /** Multiplier applied to the branch travel duration so slower routes visibly glide heavier. */
  branchDurationMultiplier: number;
  /** Multiplier applied to the local DNS probe round-trip (international DoH takes slightly longer). */
  probeDurationMultiplier: number;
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
  geoIpMatched: boolean;
  gateChipSuffix: string;
  dnsLabel: string;
  dnsTowerSublabel: string;
  /** Whether the local DNS tower participates in this request (rule stage or direct-dial stage). */
  usesLocalDns: boolean;
  /** Semantic tone for the local DNS tower and probe lines when engaged. */
  localDnsTone: "direct" | "caution" | "leak";
  /** True when an unmatched overseas domain is sent to domestic DNS. */
  hasDnsLeak: boolean;
  /** True when a globally deployed domestic site is queried through international DNS. */
  hasSuboptimalGlobalIp: boolean;
  ipTagText: string;
  ipTagTone: "direct" | "proxy" | "caution" | "leak";
  ipTagWidth: number;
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
}

export const DEMO_SITES = {
  domestic: {
    domain: "shop.example",
    sublabel: "国内小众站",
    optimalIp: "101.200.x.x",
    suboptimalIp: "203.0.113.x",
  },
  overseas: {
    domain: "news.example",
    sublabel: "国外小众站",
    ip: "198.51.100.x",
  },
} as const;

export const DEMO_DOMAIN = DEMO_SITES.domestic.domain;
export const DEMO_CN_IP = DEMO_SITES.domestic.optimalIp;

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
  ipTagPos: { x: 348, y: 78 },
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
};

function formatServerList(servers: readonly string[]): string {
  return servers
    .map((url) => {
      return url.replace(/^https:\/\//, "").replace(/\/dns-query.*$/, "");
    })
    .join(" · ");
}

/**
 * Derives all copy, routing outcomes, speed/DNS quality indicators, and real-config detail entries
 * for a DNS policy combined with the animation-only fallback exit and site origin toggles.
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

  const geoIpMatched = resolvesByIp && isDomesticSite;
  const packetDestination: "proxy" | "direct" = geoIpMatched || fallbackDirect ? "direct" : "proxy";
  const directDialOnlyLookup = !resolvesByIp && fallbackDirect;
  const usesLocalDns = resolvesByIp || directDialOnlyLookup;

  const queriedViaDomesticDns = usesLocalDns && (usesDomesticDns || directDialOnlyLookup);
  const hasDnsLeak = !isDomesticSite && queriedViaDomesticDns;
  const hasSuboptimalGlobalIp = isDomesticSite && resolvesByIp && !usesDomesticDns;
  const hasRedundantLocalLookup = !isDomesticSite && resolvesByIp && !usesDomesticDns && !fallbackDirect;
  const hasDomesticProxyDetour = isDomesticSite && !resolvesByIp && !fallbackDirect;

  const siteDomain = isDomesticSite ? DEMO_SITES.domestic.domain : DEMO_SITES.overseas.domain;
  const siteSublabel = isDomesticSite ? DEMO_SITES.domestic.sublabel : DEMO_SITES.overseas.sublabel;

  const activeServers = usesDomesticDns ? dnsOverHttpsServers.domestic : dnsOverHttpsServers.international;
  const domesticServerSummary = formatServerList(dnsOverHttpsServers.domestic);
  const activeServerSummary = formatServerList(activeServers);

  const dnsLabel = directDialOnlyLookup && !usesDomesticDns ? "国内 DNS (直连)" : usesDomesticDns ? "国内 DNS" : "国际 DNS";

  let localDnsTone: "direct" | "caution" | "leak" = "direct";
  if (hasDnsLeak) {
    localDnsTone = "leak";
  } else if (hasSuboptimalGlobalIp || hasRedundantLocalLookup) {
    localDnsTone = "caution";
  }

  let dnsTowerSublabel: string;
  if (!usesLocalDns) {
    dnsTowerSublabel = "本次跳过";
  } else if (hasDnsLeak) {
    dnsTowerSublabel = directDialOnlyLookup ? "建连域名泄露" : "域名经国内泄露";
  } else if (hasSuboptimalGlobalIp) {
    dnsTowerSublabel = "可能返回偏远 IP";
  } else if (hasRedundantLocalLookup) {
    dnsTowerSublabel = "多余本地解析";
  } else if (directDialOnlyLookup) {
    dnsTowerSublabel = "直连就近解析";
  } else if (!isDomesticSite) {
    dnsTowerSublabel = "查询海外 IP";
  } else {
    dnsTowerSublabel = "就近查询 CN IP";
  }

  let gateChipSuffix: string;
  if (!resolvesByIp) {
    gateChipSuffix = "· no-resolve";
  } else if (geoIpMatched) {
    gateChipSuffix = "· 命中";
  } else {
    gateChipSuffix = "· 未命中";
  }

  let ipTagText: string;
  let ipTagTone: "direct" | "proxy" | "caution" | "leak";
  let ipTagWidth: number;
  if (isDomesticSite) {
    if (hasSuboptimalGlobalIp) {
      ipTagText = "非最优 IP";
      ipTagTone = "caution";
      ipTagWidth = 68;
    } else {
      ipTagText = "CN IP";
      ipTagTone = "direct";
      ipTagWidth = 54;
    }
  } else {
    ipTagText = "海外 IP";
    ipTagTone = hasDnsLeak ? "leak" : "proxy";
    ipTagWidth = 60;
  }

  const probeDurationMultiplier = queriedViaDomesticDns ? 0.86 : 1.24;

  let speedImpact: SpeedImpact;
  if (isDomesticSite) {
    if (hasSuboptimalGlobalIp) {
      speedImpact = {
        bars: 2,
        tone: "caution",
        badge: "非最优 IP · 直连偏慢",
        exitSublabel: "直连 · 可能偏慢",
        branchDurationMultiplier: 1.72,
        probeDurationMultiplier,
        summary: "面向全球的国内站经国际 DNS 解析时，可能返回偏向海外的 IP 导致直连变慢（ECS / direct-nameserver 可缓解）。",
      };
    } else if (hasDomesticProxyDetour) {
      speedImpact = {
        bars: 2,
        tone: "caution",
        badge: "国内站绕行代理",
        exitSublabel: "国内站绕行代理",
        branchDurationMultiplier: 1.38,
        probeDurationMultiplier,
        summary: "国内小众站未命中域名规则且跳过 GEOIP 解析，经代理绕行会额外增加延迟并消耗节点流量。",
      };
    } else {
      speedImpact = {
        bars: 3,
        tone: "optimal",
        badge: "就近直连 · 速度快",
        exitSublabel: resolvesByIp ? "就近直连 · 快" : "兜底就近直连",
        branchDurationMultiplier: 1.0,
        probeDurationMultiplier,
        summary: "由国内 DNS 返回就近境内 IP 并直连访问，往返延迟低且节点命中准确。",
      };
    }
  } else if (packetDestination === "direct") {
    speedImpact = {
      bars: 1,
      tone: "leak",
      badge: hasDnsLeak ? "泄露且跨境直连慢" : "跨境直连 · 偏慢",
      exitSublabel: "跨境直连 · 偏慢",
      branchDurationMultiplier: 1.82,
      probeDurationMultiplier,
      summary: hasDnsLeak
        ? "国外小众域名经国内 DNS 查询存在泄露风险，且直接跨境建连延迟高、易受阻。"
        : "国外小众站未走代理，跨境直连延迟偏高且易受网络波动影响。",
    };
  } else if (hasDnsLeak) {
    speedImpact = {
      bars: 1,
      tone: "leak",
      badge: "国内 DNS 泄露",
      exitSublabel: "泄露后仍走代理",
      branchDurationMultiplier: 1.18,
      probeDurationMultiplier,
      summary: "为了判断 GEOIP,CN 先把国外未知域名发往国内 DNS（存在泄露），查得海外 IP 后仍走代理，多了一次解析开销。",
    };
  } else if (hasRedundantLocalLookup) {
    speedImpact = {
      bars: 2,
      tone: "caution",
      badge: "多余解析 · 增延迟",
      exitSublabel: "多查一次后走代理",
      branchDurationMultiplier: 1.14,
      probeDurationMultiplier,
      summary: "先经国际 DNS 做了一次多余的本地解析，未命中 GEOIP,CN 后仍交由代理，增加了建连前等待时间。",
    };
  } else {
    speedImpact = {
      bars: 3,
      tone: "optimal",
      badge: "直达代理 · 速度优",
      exitSublabel: "代理端就近解析",
      branchDurationMultiplier: 1.0,
      probeDurationMultiplier,
      summary: "跳过本地 DNS，域名直达代理节点就近解析；无泄露风险，也没有多余的本地查询延迟。",
    };
  }

  let mechanismCue: string;
  let mechanismTone: "direct" | "proxy" | "caution" | "leak";
  if (hasDnsLeak) {
    mechanismCue = directDialOnlyLookup ? "兜底直连国外站，建连触发国内 DNS 泄露" : "先查国内 DNS，国外未知域名发生泄露";
    mechanismTone = "leak";
  } else if (hasSuboptimalGlobalIp) {
    mechanismCue = "国际 DNS 解析全球站，可能返偏远 IP 变慢";
    mechanismTone = "caution";
  } else if (hasRedundantLocalLookup) {
    mechanismCue = "先查国际 DNS 再走代理，多一次解析开销";
    mechanismTone = "caution";
  } else if (hasDomesticProxyDetour) {
    mechanismCue = "跳过 IP 分流，国内小众站改走代理绕行";
    mechanismTone = "caution";
  } else if (!isDomesticSite && packetDestination === "direct") {
    mechanismCue = "GEOIP 未命中，兜底跨境直连速度较慢";
    mechanismTone = "leak";
  } else if (!usesLocalDns) {
    mechanismCue = "零多余解析，域名直交代理端就近解析";
    mechanismTone = "proxy";
  } else if (directDialOnlyLookup) {
    mechanismCue = "规则跳过解析，直连建连经国内 DNS 就近解析";
    mechanismTone = "direct";
  } else {
    mechanismCue = "国内 DNS 就近查得境内 IP，命中直连";
    mechanismTone = "direct";
  }

  let resultSentence: string;
  if (isDomesticSite) {
    if (resolvesByIp) {
      if (usesDomesticDns) {
        resultSentence = "经国内 DNS 就近查得境内 IP，命中 GEOIP,CN 快速直连；缺点是国外未知域名也会发往国内 DNS。";
      } else {
        resultSentence = "经国际 DNS 查询，面向全球的国内站可能返回偏远 IP 致直连变慢（ECS 与 direct-nameserver 有所缓解）。";
      }
    } else if (fallbackDirect) {
      resultSentence = usesDomesticDns
        ? "跳过 GEOIP 解析并落入直连兜底，建连时经国内 DNS 就近解析，访问速度快。"
        : "跳过 GEOIP 解析并落入直连兜底，建连时经 direct-nameserver（国内 DNS）就近解析，访问速度快。";
    } else {
      resultSentence = "跳过本地解析，国内小众站未被识别而落入代理兜底，绕行代理会增加延迟。";
    }
  } else if (resolvesByIp) {
    if (usesDomesticDns) {
      resultSentence = fallbackDirect
        ? "先经国内 DNS 查询导致国外域名泄露，未命中 GEOIP,CN 后落入直连兜底，跨境直连偏慢。"
        : "先经国内 DNS 查询导致国外未知域名泄露，查得海外 IP 未命中 GEOIP,CN 后仍走代理。";
    } else {
      resultSentence = fallbackDirect
        ? "经国际 DNS 查得海外 IP 未命中 GEOIP,CN，落入直连兜底导致跨境直连速度偏慢。"
        : "先经国际 DNS 查得海外 IP，未命中 GEOIP,CN 后仍走代理；无国内泄露，但多了一次本地 DNS 解析。";
    }
  } else if (fallbackDirect) {
    resultSentence = "跳过 GEOIP 解析后落入直连兜底，建连经国内 DNS 查询国外域名（存在泄露），且跨境直连偏慢。";
  } else {
    resultSentence = "跳过本地解析，国外小众站直接交由代理节点就近解析；无 DNS 泄露，也没有多余解析开销。";
  }

  const resolvedExampleIp = isDomesticSite
    ? hasSuboptimalGlobalIp
      ? `${DEMO_SITES.domestic.suboptimalIp}（偏向海外的 CDN IP 示例）`
      : `${DEMO_SITES.domestic.optimalIp}（就近国内 IP 示例）`
    : `${DEMO_SITES.overseas.ip}（海外 IP 示例）`;

  const stations: Record<StationId, StationDetail> = {
    site: {
      id: "site",
      title: siteDomain,
      badge: siteSublabel,
      summary: isDomesticSite
        ? "演示一个未收录进国内域名列表、且可能面向全球部署 CDN 的国内小众网站。"
        : "演示一个未收录进代理域名列表的国外小众网站，用来观察 DNS 泄露与多余解析开销。",
      rows: [
        { label: "域名规则", value: "未命中 RULE-SET / GEOSITE 域名列表" },
        {
          label: "站点属性",
          value: isDomesticSite
            ? `国内网站（就近 IP 示例 ${DEMO_SITES.domestic.optimalIp}）`
            : `国外网站（海外 IP 示例 ${DEMO_SITES.overseas.ip}）`,
          mono: true,
        },
        { label: "入站模式", value: "enhanced-mode: fake-ip", mono: true },
      ],
    },
    dns: {
      id: "dns",
      title: directDialOnlyLookup && !usesDomesticDns ? "直连出口 DNS · 国内 DoH" : `默认 DNS · ${usesDomesticDns ? "国内 DNS" : "国际 DNS"}`,
      badge: !usesLocalDns
        ? "本次跳过"
        : hasDnsLeak
          ? "域名泄露"
          : hasSuboptimalGlobalIp
            ? "可能非最优 IP"
            : hasRedundantLocalLookup
              ? "多余查询"
              : directDialOnlyLookup
                ? "建连就近解析"
                : "分流前就近解析",
      summary: !usesLocalDns
        ? "规则保留 no-resolve 且兜底走代理，本地 DNS 不会收到这次域名查询。"
        : hasDnsLeak
          ? directDialOnlyLookup
            ? "虽然跳过了 GEOIP 规则解析，但国外站落入直连兜底后，建连仍把未知国外域名发给了国内 DoH。"
            : "为了判断 GEOIP,CN，Mihomo 把未分类的国外域名发往国内 DoH，造成国外未知域名向国内 DNS 泄露。"
          : hasSuboptimalGlobalIp
            ? "使用国际 DoH 查询面向全球的国内站时，上游按海外视角解析，可能返回对国外更优但国内直连偏慢的 IP。"
            : hasRedundantLocalLookup
              ? "为了判断 GEOIP,CN 主动向国际 DoH 发起一次本地查询，最终查得海外 IP 仍走代理，属于多余解析。"
              : directDialOnlyLookup
                ? "规则阶段跳过 GEOIP 解析，但命中直连兜底后，通过国内 DoH 为国内站获取就近境内 IP。"
                : "通过国内 DoH 就近解析国内小众站，返回最优境内 IP，直连速度不受影响。",
      rows: [
        {
          label: "配置项",
          value: directDialOnlyLookup && !usesDomesticDns
            ? "direct-nameserver (国内 DoH)"
            : usesDomesticDns
              ? "nameserver (国内 DoH)"
              : "nameserver (国际 DoH · respect-rules: true)",
          mono: true,
        },
        {
          label: "上游地址",
          value: directDialOnlyLookup ? domesticServerSummary : activeServerSummary,
          mono: true,
        },
        ...(usesLocalDns
          ? [
              { label: "示例结果", value: resolvedExampleIp, mono: true },
              { label: "速度/隐私", value: speedImpact.summary },
            ]
          : [{ label: "当前状态", value: "未触发本地解析（域名直接进入代理隧道）" }]),
      ],
      note: hasSuboptimalGlobalIp
        ? "部分国际 DoH 支持 ECS 缓解，Mihomo 也会在直连建连时调用 direct-nameserver 改善就近度，但规则判断阶段仍受国际 DNS 返回结果影响。"
        : hasDnsLeak
          ? "将默认 DNS 切换为国际 DNS，或开启「跳过主动解析 + 代理兜底」即可避免国外未知域名泄露给国内 DNS。"
          : "Mihomo 对已收录的国内域名仍通过 nameserver-policy 指定国内 DoH。",
    },
    gate: {
      id: "gate",
      title: "GEOIP,CN 分流规则",
      badge: !resolvesByIp
        ? fallbackDirect
          ? "跳过 → 兜底直连"
          : "跳过 → 兜底代理"
        : geoIpMatched
          ? "命中直连"
          : fallbackDirect
            ? "未命中 → 兜底直连"
            : "未命中 → 兜底代理",
      summary: !resolvesByIp
        ? fallbackDirect
          ? "附带 no-resolve，无已知 IP 时跳过本条规则，落入已设为直连的兜底出口。"
          : "附带 no-resolve，无已知 IP 时跳过本条规则，直接交由默认代理兜底出口。"
        : geoIpMatched
          ? "未附带 no-resolve，主动查询 IP 后识别为中国大陆 IP，命中直连分流。"
          : "未附带 no-resolve，主动查询后得到海外 IP，未命中 GEOIP,CN，继续落入 MATCH 兜底规则。",
      rows: [
        {
          label: "实际规则",
          value: resolvesByIp ? "GEOIP,CN,🇨🇳 国内网站" : "GEOIP,CN,🇨🇳 国内网站,no-resolve",
          mono: true,
        },
        {
          label: "分流结果",
          value: geoIpMatched
            ? "识别为境内 IP → 🇨🇳 国内网站（直连）"
            : resolvesByIp
              ? `示例 IP ${DEMO_SITES.overseas.ip} 不属于 CN → MATCH,🐟 漏网之鱼（${fallbackDirect ? "演示直连" : "默认代理"}）`
              : `跳过 → MATCH,🐟 漏网之鱼（${fallbackDirect ? "演示直连" : "默认代理"}）`,
        },
      ],
    },
    proxy: {
      id: "proxy",
      title: "代理出口",
      badge: packetDestination !== "proxy"
        ? "未走此路"
        : hasDomesticProxyDetour
          ? "绕行代理"
          : hasRedundantLocalLookup
            ? "多查一次后代理"
            : hasDnsLeak
              ? "泄露后代理"
              : "代理直达",
      summary: packetDestination !== "proxy"
        ? geoIpMatched
          ? "已查出境内 IP 并命中 GEOIP,CN，本次访问改走直连，不再绕行代理。"
          : "演示中将兜底出口切换为了直连出口，本次未分类访问未经过代理。"
        : hasDomesticProxyDetour
          ? "因为跳过本地 IP 解析，国内小众站落入代理兜底，经由远端代理节点转发回国内访问。"
          : hasRedundantLocalLookup
            ? "本地已先向国际 DNS 查询一次确认非境内 IP，最终仍走代理隧道，比直接跳过解析多了一次等待。"
            : hasDnsLeak
              ? "流量虽最终走了代理，但规则阶段已将国外未知域名发给了国内 DNS。"
              : "Mihomo 直接把域名送入代理隧道，由远端代理节点就近解析并建连，兼顾隐私与速度。",
      rows: [
        {
          label: "命中规则",
          value: packetDestination === "proxy" ? "MATCH,🐟 漏网之鱼" : "无",
          mono: packetDestination === "proxy",
        },
        {
          label: "DNS 解析方",
          value: packetDestination === "proxy"
            ? resolvesByIp
              ? "本地已先查一次分流，建连交由代理节点"
              : "远端代理节点就近解析（本地零请求）"
            : "未参与",
        },
        ...(packetDestination === "proxy" ? [{ label: "速度影响", value: speedImpact.summary }] : []),
      ],
    },
    direct: {
      id: "direct",
      title: "直连出口",
      badge: packetDestination !== "direct"
        ? "未走此路"
        : hasSuboptimalGlobalIp
          ? "直连 · 偏慢"
          : !isDomesticSite
            ? "跨境直连 · 慢"
            : "就近直连",
      summary: packetDestination !== "direct"
        ? isDomesticSite
          ? "因跳过主动解析且兜底走代理，未识别出国内站点，本次未能进入直连出口。"
          : "国外小众站走代理出口，不经本地直连。"
        : hasSuboptimalGlobalIp
          ? "虽走直连出口，但国际 DNS 解析面向全球的国内站时可能给出偏向海外的 CDN IP，导致直连变慢。"
          : !isDomesticSite
            ? "国外小众站落入直连兜底，从本地直接跨海连接目标站点，延迟较高且稳定性差。"
            : "经国内 DNS 获取就近境内 IP 并本地直连，避免国内流量绕行代理，速度理想。",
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
                label: "直连解析",
                value: usesDomesticDns
                  ? `nameserver（${domesticServerSummary}）`
                  : `direct-nameserver（${domesticServerSummary}）`,
                mono: true,
              },
              { label: "速度影响", value: speedImpact.summary },
            ]
          : []),
      ],
      note:
        packetDestination === "direct" && hasSuboptimalGlobalIp
          ? "ClashConfig 在国际 DNS 策略下为 Mihomo 额外配置了 direct-nameserver（国内 DoH）用于直连建连，可部分缓解全局 CDN 节点的就近度问题。"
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
    geoIpMatched,
    gateChipSuffix,
    dnsLabel,
    dnsTowerSublabel,
    usesLocalDns,
    localDnsTone,
    hasDnsLeak,
    hasSuboptimalGlobalIp,
    ipTagText,
    ipTagTone,
    ipTagWidth,
    mechanismCue,
    mechanismTone,
    resultSentence,
    packetDestination,
    speedImpact,
    stations,
  };
}
