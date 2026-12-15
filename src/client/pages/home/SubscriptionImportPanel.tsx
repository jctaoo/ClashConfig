import { useRef, useState } from "react";
import { useAsync } from "react-use";
import { ArrowDownToLine, Copy, Download, Info, TriangleAlert } from "lucide-react";
import { QRCodeCanvas } from "qrcode.react";
import { toast } from "sonner";
import { QRCodeSkeleton } from "@/client/components/QRCodeSkeleton";
import { Ticket } from "@/client/components/Ticket";
import { Button } from "@/client/components/ui/button";
import { buildSubscriptionLink } from "@/client/lib/subscription-link";
import {
  canEncodeSubscriptionQrCode,
  copySubscriptionQrCode,
  downloadSubscriptionQrCode,
  subscriptionQrCodeOptions,
} from "@/client/lib/subscription-qr-code";
import { selectShowDnsPrivacyRisk, selectShowQuicPrivacyRisk, useConfigStore } from "@/client/stores/config-store";
import { ConfigPreviewDialog } from "./ConfigPreviewDialog";

export function SubscriptionImportPanel({ layout }: { layout: "sidebar" | "drawer" }) {
  const values = useConfigStore((state) => state.formValues);
  const showDnsPrivacyRisk = useConfigStore(selectShowDnsPrivacyRisk);
  const showQuicPrivacyRisk = useConfigStore(selectShowQuicPrivacyRisk);
  const usesInternationalDns = values.dnsPolicy.nameserver === "strict";
  const qrCodeRef = useRef<HTMLCanvasElement>(null);
  const linkTextRef = useRef<HTMLSpanElement>(null);

  const hasLandings = values.convert && values.landingProxies.length > 0;
  const { value, error } = useAsync(async () => {
    const result = await buildSubscriptionLink(values, window.location.origin);
    return { values, result };
  }, [values]);
  // useAsync 等待期间会保留上次结果，不能让用户导入旧配置。
  const generated = value?.values === values ? value.result : undefined;
  const { link = "", bytes = 0, warning = error ? "生成订阅链接失败，请重试。" : "" } = generated ?? {};
  let placeholder = "粘贴订阅地址后自动生成";
  if (values.subUrl.trim()) {
    placeholder = generated ? "请检查订阅地址和配置" : "正在生成订阅链接…";
  }
  const canShowQrCode = Boolean(link) && canEncodeSubscriptionQrCode(bytes);

  async function copyLink() {
    try {
      await navigator.clipboard.writeText(link);
      toast.success("已复制订阅链接");
    } catch {
      const selection = window.getSelection();
      const linkText = linkTextRef.current;
      if (!selection || !linkText) {
        toast.error("复制链接失败");
        return;
      }

      const range = document.createRange();
      range.selectNodeContents(linkText);
      selection.removeAllRanges();
      selection.addRange(range);
      toast.error("已选中链接，请手动复制");
    }
  }

  function importToClash() {
    window.location.href = `clash://install-config?url=${encodeURIComponent(link)}`;
    toast.success("正在打开 Clash 客户端");
  }

  const header = (
    <>
      <p className="sr-only" role="status">
        {link && "转换链接已生成。"}
      </p>

      <div className="grid gap-2.5">
        <div className="min-w-0">
          <SubscriptionLinkHeading />
          <Button
            type="button"
            variant="secondary"
            className="group h-11 w-full min-w-0 justify-between gap-2 rounded-lg bg-secondary/70 px-3 text-xs disabled:text-muted-foreground disabled:opacity-100 lg:h-10"
            aria-label="复制生成的订阅链接"
            disabled={!link}
            onClick={copyLink}
          >
            <span ref={linkTextRef} className="min-w-0 flex-1 truncate text-left group-enabled:font-mono select-text">
              {link || (warning ? "暂时无法生成链接" : placeholder)}
            </span>
            <span className="inline-flex shrink-0 items-center gap-1.5 text-primary group-disabled:text-muted-foreground">
              <Copy className="size-3.5" aria-hidden="true" />
              复制
            </span>
          </Button>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button
            size="sm"
            className="h-11 flex-1 disabled:bg-secondary disabled:text-muted-foreground disabled:opacity-100 lg:h-8"
            onClick={importToClash}
            disabled={!link}
          >
            <ArrowDownToLine className="size-3.5" aria-hidden="true" />
            导入到 Clash
          </Button>
          <ConfigPreviewDialog url={link} />
        </div>
      </div>

      <div role="status" className="mt-3 space-y-2 empty:hidden">
        {warning && (
          <p className="text-sm leading-5 text-[color:var(--warning)]">
            {bytes > 0 && `当前链接 ${bytes} 字节。`}
            {warning}
          </p>
        )}
        {link && (
          <p className="text-sm leading-5 text-[color:var(--warning)]">
            订阅地址{hasLandings && "和落地凭据"}未加密，请勿公开分享链接或二维码。
          </p>
        )}
        {values.convert && usesInternationalDns && (
          <p className="text-sm leading-5 text-muted-foreground">Stash 配置仍默认使用国内 DNS。</p>
        )}
        {(showDnsPrivacyRisk || showQuicPrivacyRisk) && (
          <div className="flex items-start gap-2 rounded-lg border border-[color:var(--warning)]/25 bg-[color:var(--warning)]/8 px-3 py-2 text-sm leading-5 text-[color:var(--warning)]">
            <TriangleAlert className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
            <div className="space-y-1">
              {showDnsPrivacyRisk && (
                <p>
                  {usesInternationalDns && "在 Stash 中"}按 IP 分流时，国内 DNS 服务商可能看到未命中规则的国外域名。
                </p>
              )}
              {showQuicPrivacyRisk && (
                <p>国内 DNS 下，QUIC 连接可能触发本地 DNS 查询。可在高级设置中启用「禁用 QUIC」。</p>
              )}
            </div>
          </div>
        )}
      </div>
    </>
  );

  const qrSection =
    bytes > 0 && !canShowQrCode ? (
      <p role="status" className="text-sm text-muted-foreground">
        {link ? "链接超过二维码容量，请复制链接导入。" : "缩短链接后可重新生成二维码。"}
      </p>
    ) : (
      <section className="grid justify-items-center gap-2 text-center" aria-labelledby="subscription-qr-title">
        <h3 id="subscription-qr-title" className="text-sm font-medium">
          扫码导入
        </h3>
        <div
          data-ready={canShowQrCode}
          className="grid size-44 shrink-0 place-items-center overflow-hidden rounded-xl border border-border/60 bg-muted/25 data-[ready=true]:border-border"
        >
          {canShowQrCode ? (
            <QRCodeCanvas ref={qrCodeRef} value={link} {...subscriptionQrCodeOptions} />
          ) : (
            <QRCodeSkeleton className="size-11/12 text-muted-foreground/25" />
          )}
        </div>
        <div className="flex flex-wrap justify-center gap-1">
          <Button
            variant="ghost"
            size="sm"
            className="h-11 text-xs text-muted-foreground lg:h-8"
            disabled={!canShowQrCode}
            onClick={() => downloadSubscriptionQrCode(qrCodeRef.current)}
          >
            <Download aria-hidden="true" />
            下载二维码
          </Button>
          <Button
            variant="ghost"
            size="sm"
            className="h-11 text-xs text-muted-foreground lg:h-8"
            disabled={!canShowQrCode}
            onClick={() => copySubscriptionQrCode(qrCodeRef.current)}
          >
            <Copy aria-hidden="true" />
            复制二维码
          </Button>
        </div>
      </section>
    );

  if (layout === "drawer") {
    return (
      <>
        {header}
        <div className="mt-4 border-t pt-4">{qrSection}</div>
      </>
    );
  }

  return <Ticket header={header}>{qrSection}</Ticket>;
}

function SubscriptionLinkHeading() {
  const [expanded, setExpanded] = useState(false);

  return (
    <div className="mb-2">
      <div className="flex items-center justify-between">
        <h3 className="text-sm font-medium">订阅链接</h3>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          className="-mr-2 gap-1 text-xs text-muted-foreground"
          aria-expanded={expanded}
          aria-controls="client-compatibility"
          onClick={() => setExpanded(!expanded)}
        >
          <Info className="size-3.5" aria-hidden="true" />
          兼容说明
        </Button>
      </div>
      <p id="client-compatibility" hidden={!expanded} className="py-1 text-xs leading-relaxed text-muted-foreground">
        本站通过 User-Agent 识别 Mihomo 和 Stash。使用 Mihomo 裸核时，请将 <code>mihomo -v</code> 的输出用作请求的
        User-Agent。
      </p>
    </div>
  );
}
