import type { DnsScene, Exit } from "./dns-scene";

export type Tone = Exit | "caution" | "leak";

export interface RouteOutcome {
  tone: Tone;
  cue: string;
  result: string;
  exitBadge: string;
  exitSummary: string;
  exitSublabel: string;
  badge: string;
  speedSummary: string;
  durationFactor: number;
}

// 速度提示和播放倍率只用于对比示例路径，没有测量用户网络。
const outcomes = {
  proxyDetour: {
    tone: "caution",
    cue: "跳过 IP 分流，国内小众站改走代理绕行",
    result: "跳过目标域名本地解析，国内小众站未命中规则而落入代理兜底，绕行代理会增加延迟。",
    exitBadge: "绕行代理",
    exitSummary: "因跳过本地 IP 分流，国内小众站落入代理兜底，交给代理端解析并转发访问。",
    badge: "国内站绕行代理",
    exitSublabel: "国内站绕行代理",
    durationFactor: 1.38,
    speedSummary: "未命中域名规则且跳过 IP 分流，国内小众站落入代理兜底，绕行代理会增加延迟并消耗节点流量。",
  },
  directRequery: {
    tone: "direct",
    cue: "两轮查询：先国际判分流，再国内重查建连",
    result:
      "先经国际 DNS 查得境内 IP 命中 GEOIP,CN，再由国内 direct-nameserver 重查就近 IP 建立直连。首轮地址仅用于选路，直连速度良好。",
    exitBadge: "国内重查直连",
    exitSummary:
      "选定直连后，由国内 direct-nameserver 重查得到就近境内 IP 并实际建立 TCP 连接，国际 DNS 首轮返回的 IP 仅用于选路。",
    badge: "重查就近直连 · 快",
    exitSublabel: "国内重查直连",
    durationFactor: 1.0,
    speedSummary:
      "国际 DNS 返回的 IP 仅用于命中 GEOIP,CN。最终由国内 direct-nameserver 重查就近 IP 建连，直连速度良好（仅建连前多一轮查询）。",
  },
  directReuse: {
    tone: "direct",
    cue: "国内 DNS 查得境内 IP，复用结果快速直连",
    result:
      "经国内 DNS 查得境内 IP 命中 GEOIP,CN，直连建连直接复用有效解析结果，速度快。缺点是海外未知域名也会发往国内 DNS。",
    exitBadge: "复用解析直连",
    exitSummary: "与分流阶段共用国内 nameserver，直接复用首轮有效解析结果建立直连，速度最快。",
    badge: "复用解析直连 · 快",
    exitSublabel: "复用解析直连",
    durationFactor: 1.0,
    speedSummary: "国内 DNS 首轮已获取就近境内 IP，命中 GEOIP,CN 后直接复用缓存结果建连，速度最快。",
  },
  directDial: {
    tone: "direct",
    cue: "跳过分流解析，直连建连由国内 DNS 获取就近 IP",
    result: "跳过 GEOIP 主动解析并落入直连兜底，建连时由国内 DNS 就近解析直连，访问速度快。",
    exitBadge: "就近直连",
    exitSummary: "跳过分流解析后落入直连兜底，建连时经国内 DoH 获取就近境内 IP 并直连。",
    badge: "就近直连 · 速度快",
    exitSublabel: "兜底就近直连",
    durationFactor: 1.0,
    speedSummary: "直连建连阶段通过国内 DoH 获取就近境内 IP，直接从本地建连，访问速度快。",
  },
  exposedProxy: {
    tone: "leak",
    cue: "先查国内 DNS，海外未知域名发生暴露",
    result: "先经国内 DNS 查询导致海外未知域名暴露，查得境外 IP 未命中 GEOIP,CN 后仍交给代理端解析。",
    exitBadge: "暴露后代理",
    exitSummary: "流量最终交给代理端解析建连，但分流阶段已把海外未知域名发给了国内 DNS。",
    badge: "国内 DNS 暴露",
    exitSublabel: "暴露后仍走代理",
    durationFactor: 1.18,
    speedSummary: "分流阶段已把海外未知域名发往国内 DNS（存在暴露），查得境外 IP 后仍走代理，多了一次本地查询开销。",
  },
  extraLookup: {
    tone: "caution",
    cue: "先查国际 DNS 再走代理，多一次本地解析",
    result: "先经国际 DNS 查得境外 IP 未命中 GEOIP,CN，随后交给代理端解析。不经过国内 DNS，但多了一次本地解析。",
    exitBadge: "多查一次后代理",
    exitSummary: "第 1 轮已由本地国际 DNS 查得境外 IP，未命中 GEOIP,CN 后仍交给代理端解析建连。",
    badge: "多余解析 · 增延迟",
    exitSublabel: "多查一次后走代理",
    durationFactor: 1.14,
    speedSummary: "先经国际 DNS 做了一次本地查询确认非境内 IP，最终仍交给代理端解析并建连，增加了建连前等待时间。",
  },
  remoteProxy: {
    tone: "proxy",
    cue: "跳过目标域名本地解析，交给代理端解析",
    result: "跳过目标域名本地解析，直接交由代理节点就近解析并建连。本地未为该域名发起 DNS 查询，无暴露也无多余解析。",
    exitBadge: "代理直达",
    exitSummary: "Mihomo 未为目标网站域名发起本地查询，直接把域名送入代理隧道由远端节点解析建连。",
    badge: "直达代理 · 速度优",
    exitSublabel: "代理端就近解析",
    durationFactor: 1.0,
    speedSummary: "Mihomo 未为目标网站域名发起本地查询，直接交由代理节点就近解析并建连，兼顾隐私与速度。",
  },
  overseasRequery: {
    tone: "leak",
    cue: "两轮查询：先国际判分流，第 2 轮国内重查暴露域名",
    result:
      "先经国际 DNS 查得境外 IP 未命中 GEOIP,CN，兜底选定直连后由国内 direct-nameserver 重查建连。海外域名在第 2 轮暴露且跨境直连偏慢。",
    exitBadge: "重查暴露 · 慢",
    exitSummary:
      "兜底选定直连后，由国内 direct-nameserver 重查建连地址，不仅跨境直连偏慢，还导致海外域名在第 2 轮暴露。",
    badge: "第 2 轮暴露 · 直连慢",
    exitSublabel: "跨境直连 · 偏慢",
    durationFactor: 1.82,
    speedSummary:
      "首轮国际 DNS 未命中 GEOIP,CN 后落入直连兜底。第二轮经国内 direct-nameserver 重查导致海外域名暴露，且跨境直连偏慢。",
  },
} satisfies Record<string, RouteOutcome>;

function proxyOutcome(scene: DnsScene): RouteOutcome {
  if (scene.site.region === "cn") {
    return outcomes.proxyDetour;
  }

  const [lookup] = scene.queries;
  if (!lookup) {
    return outcomes.remoteProxy;
  }
  return lookup.exposedToDomesticDns ? outcomes.exposedProxy : outcomes.extraLookup;
}

function directOutcome(scene: Extract<DnsScene, { destination: "direct" }>): RouteOutcome {
  const [first, second] = scene.queries;
  if (second) {
    return second.exposedToDomesticDns ? outcomes.overseasRequery : outcomes.directRequery;
  }

  if (!first.exposedToDomesticDns) {
    return first.reusedForDirectDial ? outcomes.directReuse : outcomes.directDial;
  }

  const reused = first.reusedForDirectDial;
  return {
    tone: "leak",
    cue: reused ? "先查国内 DNS，海外未知域名发生暴露" : "兜底直连海外站，建连触发国内 DNS 暴露",
    result: reused
      ? "先经国内 DNS 查询导致海外域名暴露，未命中 GEOIP,CN 后落入直连兜底并复用解析结果，跨境直连偏慢。"
      : `跳过 GEOIP 解析后落入直连兜底，建连经国内 ${first.configKey} 查询海外域名（发生暴露），且跨境直连偏慢。`,
    exitBadge: "跨境直连 · 慢",
    exitSummary: reused
      ? "与分流阶段共用国内 nameserver，复用首轮结果跨境直连，速度慢且首轮已暴露海外域名。"
      : "跳过分流解析后落入直连兜底，建连时经国内 DoH 解析海外域名（发生暴露）并跨境直连。",
    badge: "暴露且跨境直连慢",
    exitSublabel: "跨境直连 · 偏慢",
    durationFactor: 1.82,
    speedSummary: "海外小众站经国内 DNS 解析存在域名暴露，且直接跨境建连延迟高、稳定性差。",
  };
}

/** 每条路径只选择一次结果，工具栏、出口、速度提示和详情共用这一选择。 */
export function describeRoute(scene: DnsScene): RouteOutcome {
  return scene.destination === "direct" ? directOutcome(scene) : proxyOutcome(scene);
}
