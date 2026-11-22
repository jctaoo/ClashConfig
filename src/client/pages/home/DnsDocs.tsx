import { ChevronDown, TriangleAlert } from "lucide-react";
import type { DNSPolicy } from "@/convert/dns-policy";

export function DnsDocs({ nameserver, rules }: DNSPolicy) {
  const usesInternationalDns = nameserver === "strict";
  const resolvesForIpRule = rules === "always-resolve";

  return (
    <>
      {!usesInternationalDns && resolvesForIpRule && (
        <p className="mt-4 flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2.5 text-sm leading-relaxed text-amber-950 dark:border-amber-900 dark:bg-amber-950/40 dark:text-amber-200">
          <TriangleAlert className="mt-0.5 size-4 shrink-0" aria-hidden="true" />按 IP 分流时，国内 DNS
          服务商可能看到未命中域名规则的国外网站。
        </p>
      )}

      <details className="group mt-4 border-t pt-1 text-sm text-muted-foreground">
        <summary className="flex min-h-10 cursor-pointer list-none items-center justify-between rounded-md hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring [&::-webkit-details-marker]:hidden">
          了解当前策略
          <ChevronDown className="size-4 transition-transform group-open:rotate-180" aria-hidden="true" />
        </summary>
        <div className="mt-1 space-y-2 leading-relaxed">
          <p>
            {usesInternationalDns
              ? "Mihomo 默认查询国际 DNS，已识别的国内域名和直连出口使用国内 DNS。本站生成的 Stash 配置仍默认使用国内 DNS。"
              : "Mihomo 和 Stash 默认查询国内 DNS。"}
          </p>
          <p>
            {resolvesForIpRule
              ? "未命中域名规则时，GEOIP,CN 可主动查询目标 IP，帮助识别应直连的国内网站。"
              : "GEOIP,CN 保留 no-resolve，只检查已知的目标 IP。部分未分类的国内网站可能走代理。"}
          </p>
          {usesInternationalDns && resolvesForIpRule && (
            <p>在 Stash 中，开启按 IP 分流后，国内 DNS 服务商可能收到未分类的国外域名。</p>
          )}
          <a
            href="https://wiki.metacubex.one/config/dns/diagram/"
            target="_blank"
            rel="noreferrer noopener"
            className="inline-block rounded-sm text-primary underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-ring"
          >
            Mihomo DNS 解析流程
          </a>
        </div>
      </details>
    </>
  );
}
