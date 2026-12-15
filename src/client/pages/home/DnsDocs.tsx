import { ChevronDown } from "lucide-react";
import {
  Table,
  TableBody,
  TableCaption,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/client/components/ui/table";
import { dnsOverHttpsServers, type DNSPolicy } from "@/convert/dns-policy";

const dnsServerGroups = [
  { label: "国内 DNS", addresses: dnsOverHttpsServers.domestic },
  { label: "国际 DNS", addresses: dnsOverHttpsServers.international },
];

export function DnsDocs({ nameserver, rules }: DNSPolicy) {
  const resolvesByIp = rules === "always-resolve";
  const defaultDns = nameserver === "strict" ? "国际 DNS" : "国内 DNS";
  const domesticLookup = nameserver === "strict" ? "国际 DNS 选路，国内 DNS 重查建连" : "国内 DNS（直连复用）";
  const unmatchedDomesticDns = resolvesByIp ? domesticLookup : "由代理解析";
  const unmatchedOverseasDns = resolvesByIp ? defaultDns : "由代理解析";
  const rows = [
    { site: "国内网站", match: "命中", dns: "国内 DNS", route: "直连" },
    { site: "国外网站", match: "命中", dns: "由代理解析", route: "走代理" },
    {
      site: "国内网站",
      match: "未命中",
      dns: unmatchedDomesticDns,
      route: resolvesByIp ? "境内 IP 可直连" : "无已知 IP 时走代理",
    },
    { site: "国外网站", match: "未命中", dns: unmatchedOverseasDns, route: "通常走代理" },
  ];

  return (
    <details className="group mt-5 border-t border-border/60 pt-1.5 text-sm text-muted-foreground">
      <summary className="flex min-h-9 w-fit cursor-pointer list-none items-center gap-1.5 rounded-md hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring [&::-webkit-details-marker]:hidden">
        <ChevronDown className="size-4 motion-safe:transition-transform group-open:rotate-180" aria-hidden="true" />
        DNS 解析与分流细节
      </summary>
      <div className="mt-1 space-y-3 pb-1 leading-relaxed">
        <Table className="text-xs sm:text-sm">
          <TableCaption className="mt-0 caption-top pb-2 text-left font-semibold text-foreground">
            当前策略下不同网站使用的 DNS
          </TableCaption>
          <TableHeader>
            <TableRow>
              <TableHead scope="col" className="h-8 pl-0">
                场景
              </TableHead>
              <TableHead scope="col" className="h-8">
                解析方式
              </TableHead>
              <TableHead scope="col" className="h-8 pr-0">
                访问方式
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.map(({ site, match, dns, route }) => (
              <TableRow key={`${site}-${match}`}>
                <TableHead scope="row" className="h-auto py-2 pl-0 whitespace-normal">
                  {site}
                  <span className="block text-xs font-normal text-muted-foreground">{match}规则</span>
                </TableHead>
                <TableCell className="whitespace-normal">{dns}</TableCell>
                <TableCell className="pr-0 whitespace-normal">{route}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
        <details className="border-y py-1">
          <summary className="w-fit cursor-pointer rounded-md py-1 hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring">
            查看 DNS 服务器地址
          </summary>
          <dl className="grid gap-3 pt-1 pb-2">
            {dnsServerGroups.map(({ label, addresses }) => (
              <div key={label} className="min-w-0">
                <dt className="font-semibold text-foreground">{label}</dt>
                <dd className="mt-1">
                  <ul className="space-y-1 text-xs wrap-anywhere">
                    {addresses.map((address) => (
                      <li key={address}>
                        <code>{address}</code>
                      </li>
                    ))}
                  </ul>
                </dd>
              </div>
            ))}
          </dl>
        </details>
        {nameserver === "strict" && (
          <p>
            Mihomo 通过 <code>nameserver-policy</code> 为已识别的国内域名指定国内 DNS；选定直连出口后，也会通过{" "}
            <code>direct-nameserver</code> 用国内 DNS 重新解析建连地址。
          </p>
        )}
        <p>
          <code>GEOIP,CN</code>{" "}
          {resolvesByIp ? (
            <>可主动解析域名来获取目标 IP。</>
          ) : (
            <>
              保留 <code>no-resolve</code>，只检查已知的目标 IP。
            </>
          )}
        </p>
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
  );
}
