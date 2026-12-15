import { dnsOverHttpsServers } from "../../../convert/dns-policy";
import type { DnsQuery, DnsScene, Exit, GeoIpOutcome } from "./dns-scene";
import type { RouteOutcome, Tone } from "./route-outcome";
import type { PlaybackPhase } from "./useDnsPlayback";

export type StationId = "site" | "dns" | "gate" | Exit;

export interface StationDetail {
  title: string;
  badge: string;
  summary: string;
  rows: { label: string; value: string; mono?: boolean }[];
  note?: string;
}

interface DnsLabel {
  title: string;
  subtitle: string;
  tone: Tone;
}

export const resolverNames = { domestic: "国内 DNS", international: "国际 DNS" };
const geoIpRule = "GEOIP,CN,🇨🇳 国内网站";
const fallbackRule = "MATCH,🐟 漏网之鱼";
const gateLabels: Record<GeoIpOutcome, string> = { skipped: "no-resolve", matched: "命中", missed: "未命中" };

function servers(resolver: DnsQuery["resolver"]) {
  return dnsOverHttpsServers[resolver].map((url) => new URL(url).hostname).join(" · ");
}

function regionLabel(query: DnsQuery) {
  return query.resultRegion === "cn" ? "境内 IP" : "境外 IP";
}

function queryLabel(query: DnsQuery): DnsLabel {
  const title = query.configKey === "direct-nameserver" ? "国内 DNS (直连)" : resolverNames[query.resolver];
  if (query.purpose === "direct-dial") {
    return {
      title,
      subtitle: query.exposedToDomesticDns ? "直连建连 · 域名暴露" : "直连建连解析",
      tone: query.exposedToDomesticDns ? "leak" : "direct",
    };
  }
  if (query.exposedToDomesticDns) {
    return { title, subtitle: "查 IP 分流 · 域名暴露", tone: "leak" };
  }
  return { title, subtitle: "查 IP 判定分流", tone: query.reusedForDirectDial ? "direct" : "caution" };
}

/** 查询时只提示当前轮次的结果，避免把第二轮的暴露标到第一轮。 */
function describeQuery(query: DnsQuery, twoRounds: boolean) {
  const label = queryLabel(query);
  if (twoRounds && query.purpose === "rule") {
    return { ...label, cue: "第 1 轮：国际 DNS 查 IP 判定分流" };
  }
  if (twoRounds) {
    const cue = query.exposedToDomesticDns
      ? "第 2 轮：国内 DNS 重查建连，海外域名在此阶段暴露"
      : "第 2 轮：国内 DNS 重查就近 IP 用于直连建连";
    return { ...label, cue };
  }
  if (query.purpose === "direct-dial") {
    const cue = query.exposedToDomesticDns
      ? "跳过分流解析，但兜底直连建连把海外域名发给国内 DNS"
      : "规则跳过解析，直连建连由国内 DNS 获取就近 IP";
    return { ...label, cue };
  }
  if (query.exposedToDomesticDns) {
    return { ...label, cue: "先查国内 DNS 判分流，海外域名已暴露" };
  }
  const cue = query.reusedForDirectDial
    ? "国内 DNS 查得境内 IP，命中 GEOIP,CN"
    : "先查国际 DNS 判分流（未命中后仍走代理）";
  return { ...label, cue };
}

export function settledDnsLabel({ queries, defaultResolver }: DnsScene): DnsLabel {
  const [first, second] = queries;
  if (!first) {
    return { title: resolverNames[defaultResolver], subtitle: "本次跳过", tone: "direct" };
  }
  if (second) {
    return {
      title: "国际 → 国内 DNS",
      subtitle: second.exposedToDomesticDns ? "先判分流 · 第2轮暴露" : "先判分流 · 后国内重查",
      tone: second.exposedToDomesticDns ? "leak" : "direct",
    };
  }

  const label = queryLabel(first);
  if (!first.reusedForDirectDial) {
    return label;
  }
  return { ...label, subtitle: first.exposedToDomesticDns ? "暴露 · 建连复用" : "就近查询 · 建连复用" };
}

// answer 阶段的 IP 仍在返回途中，到达分流节点后才计入已完成的查询。
function completedQueries(phase: PlaybackPhase, total: number) {
  switch (phase.kind) {
    case "entry":
      return 0;
    case "query":
    case "answer":
      return phase.index;
    case "pause":
      return phase.index + 1;
    default:
      return total;
  }
}

function hitStation(phase: PlaybackPhase, scene: DnsScene): StationId | null {
  switch (phase.kind) {
    case "answer":
      return "dns";
    case "pause":
      return "gate";
    case "exit":
      return scene.queries.at(-1)?.purpose === "rule" ? "gate" : null;
    case "arrived":
      return scene.destination;
    default:
      return null;
  }
}

function describeStamp(query: DnsQuery, twoRounds: boolean) {
  const region = regionLabel(query);
  const { tone } = queryLabel(query);
  if (!twoRounds) {
    return { slot: "single", text: region, tone } as const;
  }
  if (query.purpose === "rule") {
    return { slot: "first", text: `① ${region} A`, tone } as const;
  }
  return { slot: "second", text: `② ${region} B`, tone } as const;
}

/** 从同一播放阶段派生工具栏、节点和路径所需的展示信息。 */
export function describePlayback(scene: DnsScene, phase: PlaybackPhase, outcome: RouteOutcome) {
  const { queries } = scene;
  const hasQueries = queries.length > 0;
  const twoRounds = queries.length === 2;
  const completed = completedQueries(phase, queries.length);
  const decided = scene.geoIpOutcome === "skipped" || completed > 0;
  const settled = phase.kind === "idle" || phase.kind === "arrived";

  // 切换策略时，上一帧的轮次可能已经超出新场景的查询范围。
  const current = "index" in phase ? queries[phase.index] : undefined;
  const step = current && describeQuery(current, twoRounds);
  // 入场时节点先显示首轮 DNS，工具栏等到发出查询再切换到该轮提示。
  const preview = phase.kind === "entry" && queries[0] ? queryLabel(queries[0]) : undefined;
  const round = "index" in phase ? phase.index + 1 : Math.max(1, completed);
  const roundLabel = settled ? "×2" : `${round}/2`;

  return {
    phase,
    completed,
    settled,
    decided,
    hasQueries,
    activeDns: hasQueries && phase.kind !== "entry",
    dns: step ?? preview ?? settledDnsLabel(scene),
    roundLabel: twoRounds ? roundLabel : undefined,
    cue: step?.cue ?? outcome.cue,
    tone: step?.tone ?? outcome.tone,
    hit: hitStation(phase, scene),
    gateSuffix: decided ? gateLabels[scene.geoIpOutcome] : "判定中",
    stamps: queries.slice(0, completed).map((query) => describeStamp(query, twoRounds)),
  };
}

export type PlaybackPresentation = ReturnType<typeof describePlayback>;

function siteDetail({ site, defaultResolver }: DnsScene): StationDetail {
  const domesticDns = defaultResolver === "international" ? "nameserver-policy 指定的国内 DNS" : "国内 DNS";
  return {
    title: site.domain,
    badge: site.sublabel,
    summary: `模拟首次 TCP 访问一个未命中域名规则和 nameserver-policy 的${site.sublabel}，请求只带域名。`,
    rows: [
      { label: "域名规则", value: "未命中 RULE-SET / GEOSITE 与 nameserver-policy" },
      {
        label: "样本归属",
        value: site.region === "cn" ? "国内网站（选路和直连均为境内 IP 示例）" : "海外网站（查询结果为境外 IP 示例）",
      },
      { label: "入站模式", value: "enhanced-mode: fake-ip（首次 TCP 仅带域名）", mono: true },
    ],
    note: `命中域名规则时，国内网站由${domesticDns} 解析后直连，国外网站由代理端解析并走代理。`,
  };
}

function queryRows(query: DnsQuery, label: string) {
  const resolver = resolverNames[query.resolver];
  return [
    { label, value: `${query.configKey}（${resolver}）→ ${query.resultIp}（${regionLabel(query)}）`, mono: true },
    { label: `${resolver} 上游`, value: servers(query.resolver), mono: true },
  ];
}

function queryBadge(query: DnsQuery) {
  if (query.exposedToDomesticDns) {
    return "域名暴露";
  }
  if (query.reusedForDirectDial) {
    return "查 IP · 建连复用";
  }
  return query.purpose === "direct-dial" ? "仅建连解析" : "多余本地查询";
}

function dnsDetail({ queries, defaultResolver, site }: DnsScene): StationDetail {
  const [first, second] = queries;
  const policyNote =
    defaultResolver === "domestic"
      ? "本策略默认由国内 nameserver 解析。"
      : "已识别的国内域名由 nameserver-policy 指定国内 DoH。";
  if (!first) {
    return {
      title: `默认 DNS · ${resolverNames[defaultResolver]}`,
      badge: "本次跳过",
      summary: "规则保留 no-resolve 且兜底走代理，Mihomo 未为目标网站域名发起本地查询。",
      rows: [
        { label: "配置项", value: `nameserver（${resolverNames[defaultResolver]} · respect-rules: true）`, mono: true },
        { label: "上游地址", value: servers(defaultResolver), mono: true },
        { label: "当前状态", value: "目标网站域名交给代理端解析" },
      ],
      note: `「零本地解析」仅指本次请求的目标网站域名。${policyNote}`,
    };
  }
  if (second) {
    return {
      title: "两轮本地 DNS 解析 · 国际 → 国内",
      badge: second.exposedToDomesticDns ? "第 2 轮域名暴露" : "两轮独立解析",
      summary: second.exposedToDomesticDns
        ? "国际 DNS 查得境外 IP，未命中 GEOIP,CN。兜底直连触发国内 DNS 重查，海外域名在第二轮暴露。"
        : "国际 DNS 查得境内 IP，命中 GEOIP,CN。选定直连后，国内 DNS 重查实际 TCP 建连地址。",
      rows: [...queryRows(first, "第 1 轮 · 选路"), ...queryRows(second, "第 2 轮 · 建连")],
      note: second.exposedToDomesticDns
        ? "若将兜底出口改回代理，本例不会触发第二轮国内 DNS 查询。"
        : "首轮 IP 仅用于选路，直连由 direct-nameserver 重新解析。",
    };
  }

  const purpose = first.purpose === "rule" ? "分流选路解析（GEOIP,CN）" : "直连建连解析（DIRECT）";
  const reuse = first.reusedForDirectDial ? "，建连复用缓存" : "";
  const exposure = first.exposedToDomesticDns ? "，海外域名已暴露给国内 DNS" : "";
  return {
    title: queryLabel(first).title,
    badge: queryBadge(first),
    summary: `${purpose}通过 ${first.configKey} 查询 ${site.domain}，返回${regionLabel(first)} ${first.resultIp}${reuse}${exposure}。`,
    rows: [{ label: "解析阶段", value: purpose + reuse }, ...queryRows(first, "示例结果")],
    note: first.exposedToDomesticDns ? "本例切换为国际 DNS 并配合代理兜底，可避免将海外域名发往国内 DNS。" : policyNote,
  };
}

function gateDetail({ queries, geoIpOutcome, destination }: DnsScene): StationDetail {
  const lookup = queries.find((query) => query.purpose === "rule");
  const matched = geoIpOutcome === "matched";
  const exit = destination === "direct" ? "直连" : "代理";
  const basis = lookup
    ? `第 1 轮 ${lookup.configKey} 返回 ${lookup.resultIp}（${regionLabel(lookup)}）`
    : "无已知 IP，跳过 GEOIP,CN";
  const route = matched ? "命中 → 🇨🇳 国内网站（DIRECT）" : `${fallbackRule}（演示设为${exit}）`;
  return {
    title: "GEOIP,CN 分流规则",
    badge: matched ? "命中直连" : `${gateLabels[geoIpOutcome]} → 兜底${exit}`,
    summary: matched ? `${basis}，命中直连分流。` : `${basis}，落入${exit}兜底。`,
    rows: [
      { label: "实际规则", value: lookup ? geoIpRule : `${geoIpRule},no-resolve`, mono: true },
      { label: "判定依据", value: basis, mono: Boolean(lookup) },
      { label: "分流去向", value: route },
    ],
    note: lookup ? "GEOIP,CN 可主动解析域名获取目标 IP。" : "no-resolve 只检查已知的目标 IP，不主动发起 DNS 查询。",
  };
}

function exitDetail(exit: Exit, scene: DnsScene, outcome: RouteOutcome): StationDetail {
  const title = exit === "direct" ? "直连出口" : "代理出口";
  const matched = scene.geoIpOutcome === "matched";
  if (exit !== scene.destination) {
    return {
      title,
      badge: "未走此路",
      summary: matched
        ? "已命中 GEOIP,CN 并选定直连，本次访问不再经过代理出口。"
        : "本次访问由兜底规则选定了另一出口。",
      rows: [
        { label: "命中规则", value: "无" },
        { label: "解析方式", value: "未参与" },
      ],
    };
  }

  const detail = { title, badge: outcome.exitBadge, summary: outcome.exitSummary };
  const rule = { label: "命中规则", value: matched ? geoIpRule : fallbackRule, mono: true };
  const speed = { label: "速度影响", value: outcome.speedSummary };
  if (scene.destination === "proxy") {
    const [first] = scene.queries;
    const resolution = first
      ? `分流前已由本地${resolverNames[first.resolver]} 查询，建连交给代理端解析`
      : "交给代理端解析（Mihomo 未为目标域名发起本地查询）";
    return { ...detail, rows: [rule, { label: "解析方式", value: resolution }, speed] };
  }

  const [first, second] = scene.queries;
  const dial = second ?? first;
  const reuse = dial.reusedForDirectDial ? "复用首轮 " : "";
  return {
    ...detail,
    rows: [
      rule,
      {
        label: "建连解析",
        value: `${reuse}${dial.configKey}（${servers(dial.resolver)}）→ ${dial.resultIp}`,
        mono: true,
      },
      speed,
    ],
    note: second ? "本例首轮结果只用于选路，选定 DIRECT 后由 direct-nameserver 重新解析建连地址。" : undefined,
  };
}

/** 只为当前查看的节点组织详情，动画播放不依赖票面文案。 */
export function describeStation(id: StationId, scene: DnsScene, outcome: RouteOutcome): StationDetail {
  switch (id) {
    case "site":
      return siteDetail(scene);
    case "dns":
      return dnsDetail(scene);
    case "gate":
      return gateDetail(scene);
    case "proxy":
    case "direct":
      return exitDetail(id, scene, outcome);
  }
}
