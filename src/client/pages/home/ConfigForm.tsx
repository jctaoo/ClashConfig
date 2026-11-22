import type { Ref } from "react";
import { Compass } from "lucide-react";
import { LazyMotion, domAnimation } from "motion/react";
import { Button } from "@/client/components/ui/button";
import { AdvancedSettingsPanel } from "./AdvancedSettingsPanel";
import { DnsPolicyPanel } from "./DnsPolicyPanel";
import { SubscriptionImportPanel } from "./SubscriptionImportPanel";
import { SubscriptionInputPanel } from "./SubscriptionInputPanel";
import "./config-form.css";

export function ConfigForm({
  onOpenGuide,
  guideButtonRef,
  subscriptionRef,
}: {
  onOpenGuide: () => void;
  guideButtonRef?: Ref<HTMLButtonElement>;
  subscriptionRef?: Ref<HTMLInputElement>;
}) {
  return (
    <LazyMotion features={domAnimation} strict>
      <div className="mb-6 grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-2 border-b pb-6 sm:mb-7 sm:pb-7">
        <h1 className="col-start-1 row-start-1 text-[1.9rem] leading-tight font-bold tracking-tight sm:text-4xl">
          订阅配置
        </h1>
        <p className="col-span-2 col-start-1 row-start-2 text-sm leading-relaxed text-muted-foreground sm:col-span-1 sm:text-base">
          粘贴原始订阅地址，生成可导入 Clash 的链接。
        </p>
        <Button
          ref={guideButtonRef}
          variant="outline"
          className="col-start-2 row-start-1 h-10 rounded-xl text-primary sm:row-end-3"
          onClick={onOpenGuide}
        >
          <Compass aria-hidden="true" />
          配置引导
        </Button>
      </div>

      <div className="grid min-w-0 items-start gap-4 sm:gap-5 lg:grid-cols-[minmax(0,1fr)_22rem]">
        <SubscriptionInputPanel inputRef={subscriptionRef} />
        <SubscriptionImportPanel />
        <DnsPolicyPanel />
        <AdvancedSettingsPanel />
      </div>
    </LazyMotion>
  );
}
