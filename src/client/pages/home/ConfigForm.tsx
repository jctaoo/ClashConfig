import { ListFilter, Settings2, ShieldCheck } from "lucide-react";
import { LazyMotion, domAnimation } from "motion/react";
import type { FocusEvent } from "react";
import { Button as AnimatedButton } from "@/client/components/animate-ui/primitives/buttons/button";
import { Label } from "@/client/components/ui/label";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/client/components/ui/tabs";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/client/components/ui/tooltip";
import { useConfigStore } from "@/client/stores/config-store";
import { AdvancedSettingsPanel } from "./AdvancedSettingsPanel";
import { ConfigSwitch } from "./ConfigSwitch";
import { DnsPolicyPanel } from "./DnsPolicyPanel";
import { NodeSettingsPanel } from "./NodeSettingsPanel";

const settingsTabs = [
  { value: "dns", label: "DNS 策略", Icon: ShieldCheck, Panel: DnsPolicyPanel },
  { value: "nodes", label: "节点设置", Icon: ListFilter, Panel: NodeSettingsPanel },
  { value: "advanced", label: "高级设置", Icon: Settings2, Panel: AdvancedSettingsPanel },
] as const;

const optimizationDescription = "开启后应用下方的优化设置。关闭后保留原始配置，仅生成订阅链接。";

function revealFocusedTab({ currentTarget: scroller, target: tab }: FocusEvent<HTMLDivElement>) {
  if (scroller.scrollWidth > scroller.clientWidth && tab.matches(":focus-visible")) {
    tab.scrollIntoView({ block: "nearest", inline: "nearest" });
  }
}

export function ConfigForm() {
  const convert = useConfigStore((state) => state.formValues.convert);
  const updateFormValues = useConfigStore((state) => state.updateFormValues);

  return (
    <LazyMotion features={domAnimation} strict>
      <Tabs defaultValue={settingsTabs[0].value} className="min-w-0">
        <div className="flex min-w-0 flex-col gap-2 sm:flex-row-reverse sm:items-start sm:gap-4">
          <Tooltip>
            <TooltipTrigger asChild>
              <div className="inline-flex h-9 shrink-0 items-center gap-2 self-end max-sm:me-4 sm:self-start pointer-coarse:h-11">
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
          <div
            className="min-w-0 max-sm:overflow-x-auto max-sm:scroll-px-4 max-sm:[scrollbar-width:none] max-sm:[&::-webkit-scrollbar]:hidden sm:flex-1"
            onFocus={revealFocusedTab}
          >
            <TabsList
              aria-label="优化设置"
              className="flex h-auto w-max justify-start gap-2 rounded-none bg-transparent p-0 max-sm:px-4 sm:max-w-full sm:flex-wrap"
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
          </div>
        </div>
        {settingsTabs.map(({ value, Panel }) => (
          <TabsContent
            key={value}
            value={value}
            className="workspace-panel min-w-0 px-5 py-3 focus-visible:outline-2 focus-visible:outline-ring max-sm:mx-4 sm:px-6 sm:py-4"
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
    </LazyMotion>
  );
}
