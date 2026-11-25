import { dnsOverHttpsServers, type DNSPolicy } from "../../../convert/dns-policy";

export type StationId = "site" | "dns" | "gate" | "proxy" | "direct";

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
  dnsLabel: string;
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
  tongueAngleProxy: number;
  tongueAngleDirect: number;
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

export const horizontalGeometry: StageGeometry = {
  width: 640,
  height: 196,
  site: { x: 84, y: 118 },
  dns: { x: 296, y: 30 },
  gate: { x: 296, y: 118 },
  gateLabel: { x: 296, y: 164 },
  proxy: { x: 554, y: 66 },
  direct: { x: 554, y: 162 },
  entryPath: {
    p0: { x: 138, y: 118 },
    p1: { x: 192, y: 118 },
    p2: { x: 244, y: 118 },
    p3: { x: 296, y: 118 },
  },
  probeStart: { x: 296, y: 110 },
  probeEnd: { x: 296, y: 50 },
  proxyPath: {
    p0: { x: 296, y: 118 },
    p1: { x: 368, y: 118 },
    p2: { x: 406, y: 66 },
    p3: { x: 492, y: 66 },
  },
  directPath: {
    p0: { x: 296, y: 118 },
    p1: { x: 368, y: 118 },
    p2: { x: 406, y: 162 },
    p3: { x: 492, y: 162 },
  },
  tongueAngleProxy: -21,
  tongueAngleDirect: 19,
  ipTagPos: { x: 344, y: 80 },
};

export const compactGeometry: StageGeometry = {
  width: 320,
  height: 256,
  site: { x: 84, y: 34 },
  dns: { x: 236, y: 124 },
  gate: { x: 84, y: 124 },
  gateLabel: { x: 84, y: 162 },
  proxy: { x: 84, y: 222 },
  direct: { x: 236, y: 222 },
  entryPath: {
    p0: { x: 84, y: 58 },
    p1: { x: 84, y: 80 },
    p2: { x: 84, y: 102 },
    p3: { x: 84, y: 124 },
  },
  probeStart: { x: 96, y: 124 },
  probeEnd: { x: 174, y: 124 },
  proxyPath: {
    p0: { x: 84, y: 124 },
    p1: { x: 84, y: 152 },
    p2: { x: 84, y: 174 },
    p3: { x: 84, y: 198 },
  },
  directPath: {
    p0: { x: 84, y: 124 },
    p1: { x: 84, y: 172 },
    p2: { x: 236, y: 150 },
    p3: { x: 236, y: 198 },
  },
  tongueAngleProxy: 90,
  tongueAngleDirect: 48,
  ipTagPos: { x: 138, y: 102 },
};

function formatServerList(servers: readonly string[]): string {
  return servers
    .map((url) => {
      return url.replace(/^https:\/\//, "").replace(/\/dns-query.*$/, "");
    })
    .join(" · ");
}

/** Derives all copy, routing outcomes, and real-config detail entries for a DNS policy state. */
export function buildDnsPolicyScene({ nameserver, rules }: DNSPolicy): DnsPolicyScene {
  const resolvesByIp = rules === "always-resolve";
  const usesDomesticDns = nameserver === "direct";
  const dnsLabel = usesDomesticDns ? "国内 DNS" : "国际 DNS";
  const activeServers = usesDomesticDns ? dnsOverHttpsServers.domestic : dnsOverHttpsServers.international;
  const domesticServerSummary = formatServerList(dnsOverHttpsServers.domestic);
  const activeServerSummary = formatServerList(activeServers);

  let resultSentence: string;
  if (resolvesByIp) {
    if (usesDomesticDns) {
      resultSentence = "先经国内 DNS 查得境内 IP，命中 GEOIP,CN 转为直连；未分类域名会发往国内 DNS。";
    } else {
      resultSentence = "先经国际 DNS 查得境内 IP，命中 GEOIP,CN 转为直连；未分类域名不经国内 DNS。";
    }
  } else if (usesDomesticDns) {
    resultSentence = "跳过本地解析，域名直接交由代理端解析并走代理；国内 DNS 未参与此次分流。";
  } else {
    resultSentence = "跳过本地解析，域名直接交由代理端解析并走代理。";
  }

  const mechanismCue = resolvesByIp ? "为了判断分流，先查一次 IP" : "域名直接交给代理端解析";

  const stations: Record<StationId, StationDetail> = {
    site: {
      id: "site",
      title: DEMO_DOMAIN,
      badge: "示例站点",
      summary: "演示一个未收录进国内域名列表的国内网站，用来观察新增 DNS 查询如何改变去向。",
      rows: [
        { label: "域名规则", value: "未命中 RULE-SET,direct / GEOSITE,cn" },
        { label: "示例归属", value: `中国大陆（示例 IP ${DEMO_CN_IP}）`, mono: true },
        { label: "入站模式", value: "enhanced-mode: fake-ip", mono: true },
      ],
    },
    dns: {
      id: "dns",
      title: `默认 DNS · ${dnsLabel}`,
      badge: resolvesByIp ? "本次已查询" : "本次跳过",
      summary: resolvesByIp
        ? usesDomesticDns
          ? "为了判断 GEOIP,CN，Mihomo 主动向国内 DoH 发起解析并返回境内 IP。"
          : "为了判断 GEOIP,CN，Mihomo 通过国际 DoH（respect-rules）发起解析并返回境内 IP。"
        : "规则保留 no-resolve，本地默认 DNS 未收到这次域名查询。",
      rows: [
        {
          label: "配置项",
          value: usesDomesticDns ? "nameserver (国内 DoH)" : "nameserver (国际 DoH · respect-rules: true)",
          mono: true,
        },
        { label: "上游地址", value: activeServerSummary, mono: true },
        ...(resolvesByIp
          ? [{ label: "示例结果", value: `${DEMO_CN_IP}（示例境内 IP）`, mono: true }]
          : [{ label: "当前状态", value: "未触发本地解析（仅已识别直连域名按需查询）" }]),
      ],
      note: usesDomesticDns
        ? "选择国内 DNS 且开启按 IP 分流时，所有未命中域名规则的网站都会先经国内 DNS 查询。"
        : "Mihomo 对已识别的国内域名仍通过 nameserver-policy 使用国内 DNS。",
    },
    gate: {
      id: "gate",
      title: "GEOIP,CN 分流规则",
      badge: resolvesByIp ? "命中直连" : "跳过解析",
      summary: resolvesByIp
        ? "未附带 no-resolve，因此暂停分流并主动查询 IP；查得境内 IP 后命中直连规则。"
        : "附带 no-resolve，无已知 IP 时直接跳过本条规则，落入兜底代理。",
      rows: [
        {
          label: "实际规则",
          value: resolvesByIp ? "GEOIP,CN,🇨🇳 国内网站" : "GEOIP,CN,🇨🇳 国内网站,no-resolve",
          mono: true,
        },
        {
          label: "分流结果",
          value: resolvesByIp ? `示例 IP ${DEMO_CN_IP} 属于 CN → 🇨🇳 国内网站` : "跳过 → MATCH,🐟 漏网之鱼",
        },
      ],
    },
    proxy: {
      id: "proxy",
      title: "代理出口",
      badge: resolvesByIp ? "未走此路" : "本次去向",
      summary: resolvesByIp
        ? "因为已提前查出境内 IP 并命中 GEOIP,CN，本次访问已改道直连，不再绕行代理。"
        : "Mihomo 直接把域名送入代理隧道，由远端代理节点完成 DNS 解析并建立连接。",
      rows: [
        { label: "命中规则", value: resolvesByIp ? "无（已被 GEOIP,CN 截流）" : "MATCH,🐟 漏网之鱼", mono: !resolvesByIp },
        {
          label: "DNS 解析方",
          value: resolvesByIp ? "未参与" : "远端代理节点（本地不发出 DNS 请求）",
        },
      ],
    },
    direct: {
      id: "direct",
      title: "直连出口",
      badge: resolvesByIp ? "本次去向" : "未走此路",
      summary: resolvesByIp
        ? "已确认为境内 IP，直接从本地网络访问目标站点，避免国内流量绕行代理。"
        : "因跳过主动解析，未获知目标位于境内，本次未能进入直连出口。",
      rows: [
        { label: "命中规则", value: resolvesByIp ? "GEOIP,CN,🇨🇳 国内网站" : "无（被 no-resolve 跳过）", mono: resolvesByIp },
        ...(resolvesByIp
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
        resolvesByIp && !usesDomesticDns
          ? "国际 DNS 策略下，Mihomo 仍通过 direct-nameserver 使用国内 DNS 为直连建连获取就近节点。"
          : undefined,
    },
  };

  return {
    resolvesByIp,
    usesDomesticDns,
    dnsLabel,
    mechanismCue,
    resultSentence,
    packetDestination: resolvesByIp ? "direct" : "proxy",
    stations,
  };
}
