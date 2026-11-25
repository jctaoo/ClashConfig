import { dnsOverHttpsServers, type DNSPolicy } from "../../../convert/dns-policy";

export type StationId = "site" | "dns" | "gate" | "proxy" | "direct";
export type FallbackExit = "proxy" | "direct";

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

export interface DnsPolicyScene {
  resolvesByIp: boolean;
  usesDomesticDns: boolean;
  fallbackExit: FallbackExit;
  dnsLabel: string;
  dnsTowerSublabel: string;
  /** Whether the local DNS tower participates in this request (rule stage or direct-dial stage). */
  usesLocalDns: boolean;
  /** Which DNS accent color the local DNS tower uses when engaged. */
  localDnsTone: "direct" | "domestic";
  mechanismCue: string;
  resultSentence: string;
  packetDestination: "proxy" | "direct";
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

export const DEMO_DOMAIN = "shop.example";
export const DEMO_CN_IP = "101.200.x.x";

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
  ipTagPos: { x: 344, y: 80 },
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
 * Derives all copy, routing outcomes, and real-config detail entries for a DNS policy state
 * combined with the animation-only fallback exit toggle (`MATCH,🐟 漏网之鱼`).
 */
export function buildDnsPolicyScene(
  { nameserver, rules }: DNSPolicy,
  fallbackExit: FallbackExit = "proxy",
): DnsPolicyScene {
  const resolvesByIp = rules === "always-resolve";
  const usesDomesticDns = nameserver === "direct";
  const fallbackDirect = fallbackExit === "direct";
  const packetDestination: "proxy" | "direct" = resolvesByIp || fallbackDirect ? "direct" : "proxy";

  const activeServers = usesDomesticDns ? dnsOverHttpsServers.domestic : dnsOverHttpsServers.international;
  const domesticServerSummary = formatServerList(dnsOverHttpsServers.domestic);
  const activeServerSummary = formatServerList(activeServers);

  // Under remote + direct fallback, GEOIP,CN skips resolution, but dialing DIRECT still resolves locally via domestic DNS.
  const directDialOnlyLookup = !resolvesByIp && fallbackDirect;
  const usesLocalDns = resolvesByIp || directDialOnlyLookup;
  const dnsLabel = directDialOnlyLookup && !usesDomesticDns ? "国内 DNS (直连)" : usesDomesticDns ? "国内 DNS" : "国际 DNS";
  const localDnsTone: "direct" | "domestic" = directDialOnlyLookup || usesDomesticDns ? "domestic" : "direct";

  let dnsTowerSublabel: string;
  if (resolvesByIp) {
    dnsTowerSublabel = "主动查询 IP";
  } else if (directDialOnlyLookup) {
    dnsTowerSublabel = "直连建连解析";
  } else {
    dnsTowerSublabel = "本次跳过";
  }

  let mechanismCue: string;
  if (resolvesByIp) {
    mechanismCue = "为了判断分流，先查一次 IP";
  } else if (directDialOnlyLookup) {
    mechanismCue = "规则跳过解析，直连建连仍查国内 DNS";
  } else {
    mechanismCue = "域名直接交给代理端解析";
  }

  let resultSentence: string;
  if (resolvesByIp) {
    if (usesDomesticDns) {
      resultSentence = fallbackDirect
        ? "先经国内 DNS 查得境内 IP，命中 GEOIP,CN 直连；未分类域名会发往国内 DNS。"
        : "先经国内 DNS 查得境内 IP，命中 GEOIP,CN 改为直连；未分类域名会发往国内 DNS。";
    } else {
      resultSentence = fallbackDirect
        ? "先经国际 DNS 查得境内 IP，命中 GEOIP,CN 直连（建连再经 direct-nameserver）。"
        : "先经国际 DNS 查得境内 IP，命中 GEOIP,CN 改为直连；未分类域名不经国内 DNS。";
    }
  } else if (directDialOnlyLookup) {
    resultSentence = usesDomesticDns
      ? "跳过 GEOIP 主动解析，兜底走直连出口，建连时仍由国内 DNS 解析域名。"
      : "跳过 GEOIP 主动解析，兜底走直连出口，建连时由 direct-nameserver（国内 DNS）解析。";
  } else if (usesDomesticDns) {
    resultSentence = "跳过本地解析，域名直接交由代理端解析并走代理；国内 DNS 未参与此次分流。";
  } else {
    resultSentence = "跳过本地解析，域名直接交由代理端解析并走代理。";
  }

  const stations: Record<StationId, StationDetail> = {
    site: {
      id: "site",
      title: DEMO_DOMAIN,
      badge: "示例站点",
      summary: "演示一个未收录进国内域名列表的国内网站，用来观察 DNS 查询与兜底出口如何影响连接。",
      rows: [
        { label: "域名规则", value: "未命中 RULE-SET,direct / GEOSITE,cn" },
        { label: "示例归属", value: `中国大陆（示例 IP ${DEMO_CN_IP}）`, mono: true },
        { label: "入站模式", value: "enhanced-mode: fake-ip", mono: true },
      ],
    },
    dns: {
      id: "dns",
      title: directDialOnlyLookup && !usesDomesticDns ? "直连出口 DNS · 国内 DoH" : `默认 DNS · ${usesDomesticDns ? "国内 DNS" : "国际 DNS"}`,
      badge: resolvesByIp ? "分流前查询" : directDialOnlyLookup ? "建连时查询" : "本次跳过",
      summary: resolvesByIp
        ? usesDomesticDns
          ? "为了判断 GEOIP,CN，Mihomo 主动向国内 DoH 发起解析并返回境内 IP。"
          : "为了判断 GEOIP,CN，Mihomo 通过国际 DoH（respect-rules）发起解析并返回境内 IP。"
        : directDialOnlyLookup
          ? usesDomesticDns
            ? "规则阶段跳过了 GEOIP 解析，但命中直连兜底后，建连必须通过国内 DoH 获取目标 IP。"
            : "规则阶段跳过了 GEOIP 解析，但命中直连兜底后，Mihomo 会用 direct-nameserver（国内 DoH）建连解析。"
          : "规则保留 no-resolve 且兜底走代理，本地 DNS 未收到这次域名查询。",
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
          ? [{ label: "示例结果", value: `${DEMO_CN_IP}（示例境内 IP）`, mono: true }]
          : [{ label: "当前状态", value: "未触发本地解析（域名直接进入代理隧道）" }]),
      ],
      note: resolvesByIp && usesDomesticDns
        ? "选择国内 DNS 且开启按 IP 分流时，所有未命中域名规则的网站都会先经国内 DNS 查询。"
        : directDialOnlyLookup
          ? "只要流量最终落到直连出口，就无法把域名交给远端代理解析，必然触发一次本地 DNS 查询。"
          : "Mihomo 对已识别的国内域名仍通过 nameserver-policy 使用国内 DNS。",
    },
    gate: {
      id: "gate",
      title: "GEOIP,CN 分流规则",
      badge: resolvesByIp ? "命中直连" : fallbackDirect ? "跳过 → 兜底直连" : "跳过 → 兜底代理",
      summary: resolvesByIp
        ? "未附带 no-resolve，因此暂停分流并主动查询 IP；查得境内 IP 后命中直连规则。"
        : fallbackDirect
          ? "附带 no-resolve，无已知 IP 时跳过本条规则，落入已设为直连的兜底出口。"
          : "附带 no-resolve，无已知 IP 时跳过本条规则，落入默认代理兜底出口。",
      rows: [
        {
          label: "实际规则",
          value: resolvesByIp ? "GEOIP,CN,🇨🇳 国内网站" : "GEOIP,CN,🇨🇳 国内网站,no-resolve",
          mono: true,
        },
        {
          label: "分流结果",
          value: resolvesByIp
            ? `示例 IP ${DEMO_CN_IP} 属于 CN → 🇨🇳 国内网站`
            : fallbackDirect
              ? "跳过 → MATCH,🐟 漏网之鱼（演示设为直连）"
              : "跳过 → MATCH,🐟 漏网之鱼（默认代理）",
        },
      ],
    },
    proxy: {
      id: "proxy",
      title: "代理出口",
      badge: packetDestination === "proxy" ? "本次去向" : "未走此路",
      summary: packetDestination === "proxy"
        ? "Mihomo 直接把域名送入代理隧道，由远端代理节点完成 DNS 解析并建立连接。"
        : resolvesByIp
          ? "因为已提前查出境内 IP 并命中 GEOIP,CN，本次访问改道直连，不再绕行代理。"
          : "演示中将兜底出口切换为了直连出口，本次未分类访问不经过代理。",
      rows: [
        {
          label: "命中规则",
          value: packetDestination === "proxy" ? "MATCH,🐟 漏网之鱼" : "无",
          mono: packetDestination === "proxy",
        },
        {
          label: "DNS 解析方",
          value: packetDestination === "proxy" ? "远端代理节点（本地不发出 DNS 请求）" : "未参与",
        },
      ],
    },
    direct: {
      id: "direct",
      title: "直连出口",
      badge: packetDestination === "direct" ? "本次去向" : "未走此路",
      summary: packetDestination === "direct"
        ? resolvesByIp
          ? "已确认为境内 IP，直接从本地网络访问目标站点，避免国内流量绕行代理。"
          : "兜底出口设为直连时，未分类流量直接从本地发出，并在建连时向国内 DNS 查询目标 IP。"
        : "因跳过主动解析且兜底走代理，未获知目标位于境内，本次未能进入直连出口。",
      rows: [
        {
          label: "命中规则",
          value: resolvesByIp
            ? "GEOIP,CN,🇨🇳 国内网站"
            : fallbackDirect
              ? "MATCH,🐟 漏网之鱼（演示设为直连）"
              : "无（被 no-resolve 跳过）",
          mono: resolvesByIp,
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
            ]
          : []),
      ],
      note:
        packetDestination === "direct" && !usesDomesticDns
          ? "国际 DNS 策略下，Mihomo 仍通过 direct-nameserver 使用国内 DNS 为直连建连获取就近节点。"
          : undefined,
    },
  };

  return {
    resolvesByIp,
    usesDomesticDns,
    fallbackExit,
    dnsLabel,
    dnsTowerSublabel,
    usesLocalDns,
    localDnsTone,
    mechanismCue,
    resultSentence,
    packetDestination,
    stations,
  };
}
