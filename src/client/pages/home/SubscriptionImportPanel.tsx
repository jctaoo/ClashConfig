import { useRef, useState } from "react";
import { ArrowDownToLine, Copy, Download, Eye, TriangleAlert } from "lucide-react";
import { QRCodeCanvas } from "qrcode.react";
import { toast } from "sonner";
import { QRCodeSkeleton } from "@/client/components/QRCodeSkeleton";
import { Button } from "@/client/components/ui/button";
import { selectShowDnsPrivacyRisk, selectShowQuicPrivacyRisk, useConfigStore } from "@/client/stores/config-store";
import { ConfigPreviewDialog } from "./ConfigPreviewDialog";
import { buildSubscriptionPath } from "@/client/lib/subscription-link";
import {
  canEncodeSubscriptionQrCode,
  copySubscriptionQrCode,
  downloadSubscriptionQrCode,
  subscriptionQrCodeOptions,
} from "@/client/lib/subscription-qr-code";

export function SubscriptionImportPanel() {
  const values = useConfigStore((state) => state.formValues);
  const showDnsPrivacyRisk = useConfigStore(selectShowDnsPrivacyRisk);
  const showQuicPrivacyRisk = useConfigStore(selectShowQuicPrivacyRisk);
  const usesInternationalDns = values.dnsPolicy.nameserver === "strict";
  const [previewOpen, setPreviewOpen] = useState(false);
  const qrCodeRef = useRef<HTMLCanvasElement>(null);
  const linkTextRef = useRef<HTMLSpanElement>(null);

  const subscriptionPath = buildSubscriptionPath(values);
  const link = subscriptionPath ? `${window.location.origin}${subscriptionPath}` : "";
  const canShowQrCode = canEncodeSubscriptionQrCode(link);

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

  return (
    <>
      <div className="min-w-0 lg:sticky lg:top-21 lg:col-start-2 lg:row-span-2 lg:row-start-1">
        <h2 id="result-title" className="mb-2 text-sm leading-5 font-bold text-muted-foreground">
          导入订阅
        </h2>
        <section aria-labelledby="result-title" className="workspace-panel subscription-panel min-w-0 px-4 pt-4 pb-2">
          <p className="sr-only" role="status">
            {link && "转换链接已生成。"}
          </p>

          <div className="grid gap-2.5">
            <div className="min-w-0">
              <p className="mb-2 text-xs font-semibold text-muted-foreground">生成的链接</p>
              <Button
                type="button"
                variant="secondary"
                className="group h-10 w-full min-w-0 justify-between gap-2 rounded-lg bg-secondary/70 px-3 text-xs disabled:text-muted-foreground disabled:opacity-100"
                aria-label="复制生成的订阅链接"
                disabled={!link}
                onClick={copyLink}
              >
                <span
                  ref={linkTextRef}
                  className="min-w-0 flex-1 truncate text-left group-enabled:font-mono select-text"
                >
                  {link || "粘贴订阅地址后自动生成"}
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
                className="h-9 flex-1 disabled:bg-secondary disabled:text-muted-foreground disabled:opacity-100 lg:h-8"
                onClick={importToClash}
                disabled={!link}
              >
                <ArrowDownToLine className="size-3.5" aria-hidden="true" />
                导入到 Clash
              </Button>
              <Button
                size="sm"
                variant="outline"
                className="h-9 flex-1 text-muted-foreground lg:h-8"
                onClick={() => setPreviewOpen(true)}
                disabled={!link}
              >
                <Eye className="size-3.5" aria-hidden="true" />
                预览配置
              </Button>
            </div>
          </div>

          <section
            className="mt-4 grid justify-items-center gap-2 border-t pt-4 text-center"
            aria-labelledby="subscription-qr-title"
          >
            <h3 id="subscription-qr-title" className="text-sm font-medium">
              手机或其他支持扫码的客户端导入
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
            {link && !canShowQrCode && (
              <p className="mt-1 text-xs leading-4 text-muted-foreground" role="status">
                链接过长，请复制。
              </p>
            )}
            <div className="flex flex-wrap justify-center gap-1">
              <Button
                variant="ghost"
                size="sm"
                className="text-xs text-muted-foreground"
                disabled={!canShowQrCode}
                onClick={() => downloadSubscriptionQrCode(qrCodeRef.current)}
              >
                <Download aria-hidden="true" />
                下载二维码
              </Button>
              <Button
                variant="ghost"
                size="sm"
                className="text-xs text-muted-foreground"
                disabled={!canShowQrCode}
                onClick={() => copySubscriptionQrCode(qrCodeRef.current)}
              >
                <Copy aria-hidden="true" />
                复制二维码图片
              </Button>
            </div>
          </section>
        </section>

        <div className="mt-3 px-4">
          <div role="status" className="space-y-2 not-empty:mb-4">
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

          <div className="text-xs">
            <h3 className="font-semibold text-foreground">客户端兼容说明</h3>
            <p className="mt-1 leading-relaxed text-muted-foreground">
              本站通过 User-Agent 识别 Mihomo 和 Stash。使用 Mihomo 裸核时，请将 <code>mihomo -v</code> 的输出用作请求的
              User-Agent。
            </p>
          </div>
        </div>
      </div>

      <ConfigPreviewDialog open={previewOpen} onOpenChange={setPreviewOpen} url={link} />
    </>
  );
}
