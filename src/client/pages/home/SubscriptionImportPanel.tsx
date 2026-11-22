import { useState } from "react";
import { ArrowDownToLine, ChevronDown, Copy, Eye, QrCode } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/client/components/ui/button";
import { Input } from "@/client/components/ui/input";
import { Label } from "@/client/components/ui/label";
import { useConfigStore } from "@/client/stores/config-store";
import { ConfigPreviewDialog } from "./ConfigPreviewDialog";
import { QRCodeDialog } from "./QRCodeDialog";
import { buildSubscriptionPath } from "./subscription-link";

export function SubscriptionImportPanel() {
  const values = useConfigStore((state) => state.formValues);
  const [previewOpen, setPreviewOpen] = useState(false);
  const [qrcodeOpen, setQrcodeOpen] = useState(false);

  const subscriptionPath = buildSubscriptionPath(values);
  const link = subscriptionPath ? `${window.location.origin}${subscriptionPath}` : "";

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
          <Button
            variant="ghost"
            className="h-10 text-muted-foreground"
            onClick={() => setQrcodeOpen(true)}
            disabled={!link}
          >
            <QrCode aria-hidden="true" />
            二维码
          </Button>
        </div>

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
      <QRCodeDialog open={qrcodeOpen} onOpenChange={setQrcodeOpen} url={link} />
    </>
  );
}
