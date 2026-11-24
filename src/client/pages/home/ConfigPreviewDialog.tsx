import { useEffect, useState } from "react";
import { CircleAlert, Eye, LoaderCircle } from "lucide-react";
import Editor from "@monaco-editor/react";
import { Alert, AlertDescription, AlertTitle } from "@/client/components/ui/alert";
import { Button } from "@/client/components/ui/button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/client/components/ui/dialog";
import { Label } from "@/client/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/client/components/ui/select";

// 常见的 Clash 客户端 User-Agent
const USER_AGENTS = [
  { label: "Clash Verge Rev", value: "clash-verge/v2.0.0", description: "Mihomo 内核" },
  { label: "Mihomo Party", value: "mihomo.party/v1.8.8 (clash.meta)", description: "Mihomo 内核" },
  {
    label: "ClashX Meta",
    value: "ClashX Meta/v1.4.24 (com.metacubex.ClashX.meta; build:622; macOS 26.0.0) Alamofire/5.10.2",
    description: "Mihomo 内核",
  },
  { label: "Clash Meta for Android", value: "ClashMetaForAndroid/2.11.16.Meta", description: "Mihomo 内核" },
  {
    label: "Clash Meta 裸内核",
    value: "Mihomo Meta v1.19.14 windows amd64 with go1.24.7 Wed Sep 24 09:12:02 UTC 2025",
    description: "Mihomo 裸核",
  },
  { label: "其他 Clash Meta 客户端", value: "clash", description: "Mihomo 内核" },
  { label: "Stash", value: "Stash/3.1.1 Clash/1.9.0", description: "Clash Premium 内核" },
];

type PreviewState = { status: "loading" } | { status: "ready"; yaml: string } | { status: "error"; message: string };

function PreviewContent({ url, userAgent }: { url: string; userAgent: string }) {
  const [preview, setPreview] = useState<PreviewState>({ status: "loading" });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const controller = new AbortController();

    async function loadPreview() {
      let result: PreviewState;

      try {
        const response = await fetch(url, {
          headers: { "X-Preview-UA": userAgent },
          signal: controller.signal,
        });

        if (response.ok) {
          result = { status: "ready", yaml: await response.text() };
        } else {
          const message =
            response.status === 400
              ? "请检查订阅地址和配置选项，或选择其他客户端后重试。"
              : "请确认原始地址是可用的 Clash 订阅链接，或稍后重试。";
          result = { status: "error", message };
        }
      } catch {
        result = { status: "error", message: "未能连接预览服务，请检查网络连接后重试。" };
      }

      if (!controller.signal.aborted) {
        setPreview(result);
      }
    }

    void loadPreview();
    return () => controller.abort();
  }, [url, userAgent, attempt]);

  if (preview.status === "loading") {
    return (
      <div
        className="flex min-h-24 items-center justify-center gap-2 rounded-lg border bg-card px-4 py-5 text-sm text-muted-foreground"
        role="status"
      >
        <LoaderCircle className="size-4 shrink-0 motion-safe:animate-spin" aria-hidden="true" />
        正在生成配置预览…
      </div>
    );
  }

  if (preview.status === "error") {
    return (
      <Alert className="gap-y-1 rounded-lg border-destructive/25 p-4 sm:p-5 [&>svg]:text-destructive">
        <CircleAlert aria-hidden="true" />
        <AlertTitle className="line-clamp-none font-semibold">配置预览失败</AlertTitle>
        <AlertDescription>
          <p>{preview.message}</p>
        </AlertDescription>
        <div className="col-start-2 mt-3 flex flex-wrap gap-2">
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={() => {
              setPreview({ status: "loading" });
              setAttempt((value) => value + 1);
            }}
          >
            重试
          </Button>
          <DialogClose asChild>
            <Button type="button" size="sm" variant="ghost">
              返回检查订阅
            </Button>
          </DialogClose>
        </div>
      </Alert>
    );
  }

  return (
    <div className="h-[60dvh] overflow-hidden rounded-md border">
      <Editor
        height="100%"
        defaultLanguage="yaml"
        value={preview.yaml}
        theme="vs-dark"
        loading={
          <div className="flex h-full items-center justify-center gap-2 text-sm text-muted-foreground" role="status">
            <LoaderCircle className="size-4 shrink-0 motion-safe:animate-spin" aria-hidden="true" />
            正在加载编辑器…
          </div>
        }
        options={{
          readOnly: true,
          minimap: { enabled: false },
          scrollBeyondLastLine: false,
          fontSize: 13,
          lineNumbers: "on",
          renderLineHighlight: "none",
          overviewRulerBorder: false,
          wordWrap: "on",
        }}
      />
    </div>
  );
}

export function ConfigPreviewDialog({ url }: { url: string }) {
  const [open, setOpen] = useState(false);
  const [userAgent, setUserAgent] = useState(USER_AGENTS[0].value);

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button size="sm" variant="outline" className="h-11 flex-1 text-muted-foreground lg:h-8" disabled={!url}>
          <Eye className="size-3.5" aria-hidden="true" />
          预览配置
        </Button>
      </DialogTrigger>
      <DialogContent className="max-h-[calc(100dvh-2rem)] overflow-y-auto p-4 sm:max-w-4xl sm:p-6">
        <DialogHeader className="text-left">
          <DialogTitle>配置预览</DialogTitle>
          <DialogDescription className="sr-only">查看所选客户端生成的订阅配置。</DialogDescription>
        </DialogHeader>

        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="space-y-1">
            <Label htmlFor="user-agent">客户端类型（User-Agent）</Label>
            <p className="text-xs leading-relaxed text-muted-foreground">
              不同客户端会生成不同的配置内容，例如 Stash 会展开 GEOSITE 规则
            </p>
          </div>
          <Select value={userAgent} onValueChange={setUserAgent}>
            <SelectTrigger id="user-agent" className="w-full min-w-0 sm:w-64 sm:shrink-0">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {USER_AGENTS.map((ua) => (
                <SelectItem key={ua.value} value={ua.value} className="py-2">
                  <div className="flex flex-col items-start">
                    <span>{ua.label}</span>
                    <span className="text-xs text-muted-foreground">{ua.description}</span>
                  </div>
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        {open && url && <PreviewContent key={`${userAgent}:${url}`} url={url} userAgent={userAgent} />}
      </DialogContent>
    </Dialog>
  );
}
