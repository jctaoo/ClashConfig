import type { Ref } from "react";
import { Compass, ListFilter, Settings2, ShieldCheck } from "lucide-react";
import { LazyMotion, domAnimation } from "motion/react";
import { Button as AnimatedButton } from "@/client/components/animate-ui/primitives/buttons/button";
import { Button } from "@/client/components/ui/button";
import { Label } from "@/client/components/ui/label";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/client/components/ui/tabs";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/client/components/ui/tooltip";
import { useConfigStore } from "@/client/stores/config-store";
import { AdvancedSettingsPanel } from "./AdvancedSettingsPanel";
import { ConfigSwitch } from "./ConfigSwitch";
import { DnsPolicyPanel } from "./DnsPolicyPanel";
import { NodeSettingsPanel } from "./NodeSettingsPanel";
import { SubscriptionImportPanel } from "./SubscriptionImportPanel";
import { SubscriptionInputPanel } from "./SubscriptionInputPanel";
import "./config-form.css";

const settingsTabs = [
  { value: "dns", label: "DNS 策略", Icon: ShieldCheck, Panel: DnsPolicyPanel },
  { value: "nodes", label: "节点设置", Icon: ListFilter, Panel: NodeSettingsPanel },
  { value: "advanced", label: "高级设置", Icon: Settings2, Panel: AdvancedSettingsPanel },
] as const;

const optimizationDescription = "开启后应用下方的优化设置。关闭后保留原始配置，仅生成订阅链接。";

export function ConfigForm({
  onOpenGuide,
  guideButtonRef,
  subscriptionRef,
}: {
  onOpenGuide: () => void;
  guideButtonRef?: Ref<HTMLButtonElement>;
  subscriptionRef?: Ref<HTMLInputElement>;
}) {
  const convert = useConfigStore((state) => state.formValues.convert);
  const updateFormValues = useConfigStore((state) => state.updateFormValues);

  return (
    <LazyMotion features={domAnimation} strict>
      <div className="mb-6 grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-2 sm:mb-7">
        <h1 className="col-start-1 row-start-1 text-[1.9rem] leading-tight font-bold tracking-tight sm:text-4xl">
          订阅配置
        </h1>
        <p className="col-span-2 col-start-1 row-start-2 text-sm leading-relaxed text-muted-foreground sm:col-span-1 sm:text-base">
          转换 Clash 订阅，优化分流规则、筛选节点，并按需调整 DNS 策略以保护查询隐私。
        </p>
        <Button
          ref={guideButtonRef}
          variant="outline"
          className="col-start-2 row-start-1 h-10 rounded-xl text-primary sm:row-span-2"
          onClick={onOpenGuide}
        >
          <Compass aria-hidden="true" />
          配置引导
        </Button>
      </div>

      <div className="grid min-w-0 items-start gap-4 sm:gap-5 lg:grid-cols-[minmax(0,1fr)_22rem] lg:grid-rows-[auto_1fr]">
        <SubscriptionInputPanel inputRef={subscriptionRef} />
        <SubscriptionImportPanel />
        <Tabs defaultValue={settingsTabs[0].value} className="mt-2 min-w-0">
          <div className="flex min-w-0 flex-col gap-2 sm:flex-row sm:items-start sm:gap-4">
            <TabsList
              aria-label="优化设置"
              className="h-auto min-w-0 flex-1 flex-wrap justify-start gap-2 rounded-none bg-transparent p-0"
            >
              {settingsTabs.map(({ value, label, Icon }) => (
                <TabsTrigger
                  key={value}
                  value={value}
                  asChild
                  className="h-9 flex-none rounded-full border-border bg-card px-4 text-muted-foreground focus-visible:ring-inset data-[state=active]:border-border data-[state=active]:bg-secondary data-[state=active]:text-primary data-[state=active]:shadow-none data-[state=inactive]:hover:bg-accent data-[state=inactive]:hover:text-accent-foreground motion-safe:transition-colors dark:data-[state=active]:border-border dark:data-[state=active]:bg-secondary dark:data-[state=active]:text-primary pointer-coarse:h-11"
                >
                  <AnimatedButton hoverScale={1} tapScale={0.97}>
                    <Icon aria-hidden="true" />
                    {label}
                  </AnimatedButton>
                </TabsTrigger>
              ))}
            </TabsList>
            <Tooltip>
              <TooltipTrigger asChild>
                <div className="inline-flex h-9 shrink-0 items-center gap-2 self-end sm:self-start pointer-coarse:h-11">
                  <Label
                    htmlFor="configuration-mode"
                    className="w-18 cursor-pointer justify-end leading-4 whitespace-nowrap text-muted-foreground"
                  >
                    {convert ? "配置优化" : "仅转换订阅"}
                  </Label>
                  <ConfigSwitch
                    id="configuration-mode"
                    ariaLabel="配置优化（关闭时仅转换订阅）"
                    aria-describedby="configuration-mode-description"
                    checked={convert}
                    onChange={(value) => updateFormValues({ convert: value })}
                  />
                </div>
              </TooltipTrigger>
              <TooltipContent sideOffset={8} align="end" className="max-w-64 leading-relaxed">
                {optimizationDescription}
              </TooltipContent>
            </Tooltip>
            <p id="configuration-mode-description" className="sr-only">
              {optimizationDescription}
            </p>
          </div>
          {settingsTabs.map(({ value, Panel }) => (
            <TabsContent
              key={value}
              value={value}
              className="workspace-panel min-w-0 px-5 py-3 focus-visible:outline-2 focus-visible:outline-ring sm:px-6 sm:py-4"
            >
              <fieldset
                disabled={!convert}
                className="min-w-0 motion-safe:animate-[workspace-tab-enter_140ms_ease-out] lg:min-h-48"
              >
                <Panel disabled={!convert} />
              </fieldset>
            </TabsContent>
          ))}
        </Tabs>
      </div>
    </LazyMotion>
  );
}
