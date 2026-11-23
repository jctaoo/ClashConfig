import { useRef, useState } from "react";
import { ArrowDownToLine, ChevronDown, Copy, Download, Eye } from "lucide-react";
import { QRCodeCanvas } from "qrcode.react";
import { toast } from "sonner";
import { QRCodeSkeleton } from "@/client/components/QRCodeSkeleton";
import { Button } from "@/client/components/ui/button";
import { Input } from "@/client/components/ui/input";
import { Label } from "@/client/components/ui/label";
import { useConfigStore } from "@/client/stores/config-store";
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
  const [previewOpen, setPreviewOpen] = useState(false);
  const qrCodeRef = useRef<HTMLCanvasElement>(null);

  const subscriptionPath = buildSubscriptionPath(values);
  const link = subscriptionPath ? `${window.location.origin}${subscriptionPath}` : "";
  const canShowQrCode = canEncodeSubscriptionQrCode(link);

  async function copyLink() {
    try {
      await navigator.clipboard.writeText(link);
      toast.success("已复制订阅链接");
    } catch {
      toast.error("复制失败，请手动复制订阅链接");
    }
  }

  function importToClash() {
    window.location.href = `clash://install-config?url=${encodeURIComponent(link)}`;
    toast.success("正在打开 Clash 客户端");
  }

  return (
    <>
      <section
        aria-labelledby="result-title"
        className="workspace-panel subscription-panel min-w-0 p-5 sm:p-6 lg:sticky lg:top-21 lg:col-start-2 lg:row-span-3 lg:row-start-1"
      >
        <h2 id="result-title" className="text-lg font-semibold">
          导入订阅
        </h2>
        <p className="mt-1.5 min-h-5 text-sm leading-relaxed text-muted-foreground" role="status">
          {link ? "链接已生成，可导入 Clash 或手动复制。" : "填好订阅地址后，导入按钮即可使用。"}
        </p>

        <div className="mt-5 grid gap-2.5">
          <Button className="h-11 rounded-xl" onClick={importToClash} disabled={!link}>
            <ArrowDownToLine aria-hidden="true" />
            导入到 Clash
          </Button>
          <div className="mt-1">
            <Label htmlFor="gen-link" className="mb-2 text-xs text-muted-foreground">
              生成的链接
            </Label>
            <Input
              id="gen-link"
              readOnly
              className="h-10 rounded-lg bg-muted/60 font-mono text-xs"
              value={link}
              placeholder="等待订阅地址"
            />
          </div>
          <Button variant="outline" className="h-10 rounded-lg" onClick={copyLink} disabled={!link}>
            <Copy aria-hidden="true" />
            复制链接
          </Button>
        </div>

        <div className="mt-4 flex flex-wrap items-center justify-center gap-1 border-t pt-2.5">
          <Button
            variant="ghost"
            className="h-10 text-muted-foreground"
            onClick={() => setPreviewOpen(true)}
            disabled={!link}
          >
            <Eye aria-hidden="true" />
            预览配置
          </Button>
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

        <details className="group mt-1 text-xs text-muted-foreground">
          <summary className="flex min-h-9 cursor-pointer list-none items-center justify-center gap-1 rounded-md hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring [&::-webkit-details-marker]:hidden">
            客户端兼容说明
            <ChevronDown className="size-3.5 transition-transform group-open:rotate-180" aria-hidden="true" />
          </summary>
          <p className="mt-1 leading-relaxed">
            本站通过 User-Agent 识别 Mihomo 和 Stash。使用 Mihomo 裸核时，请将 <code>mihomo -v</code> 的输出用作请求的
            User-Agent。
          </p>
        </details>
      </section>

      <ConfigPreviewDialog open={previewOpen} onOpenChange={setPreviewOpen} url={link} />
    </>
  );
}
