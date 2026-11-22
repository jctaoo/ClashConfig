import { Settings2 } from "lucide-react";
import { useShallow } from "zustand/react/shallow";
import { Input } from "@/client/components/ui/input";
import { Label } from "@/client/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/client/components/ui/select";
import SquishSwitch, { type SquishSwitchProps } from "@/client/components/SquishSwitch";
import { cn } from "@/client/lib/utils";
import { useConfigStore } from "@/client/stores/config-store";

const logLevels = ["debug", "info", "warning", "error", "silent"] as const;

function WorkspaceSwitch(props: Pick<SquishSwitchProps, "checked" | "disabled" | "id" | "onChange">) {
  return (
    <SquishSwitch
      {...props}
      width={44}
      height={24}
      radius={12}
      speed={76}
      stretch={11}
      colorDuration={150}
      hoverScale={1}
      trackColor="var(--input)"
      trackOnColor="var(--primary)"
      thumbColor="var(--card)"
      thumbOnColor="var(--primary-foreground)"
    />
  );
}

export function AdvancedSettingsPanel() {
  const { convert, quic, level, regions, rate, filter } = useConfigStore(
    useShallow(({ formValues: { convert, quic, level, regions, rate, filter } }) => ({
      convert,
      quic,
      level,
      regions,
      rate,
      filter,
    })),
  );
  const updateFormValues = useConfigStore((state) => state.updateFormValues);

  return (
    <section aria-labelledby="advanced-settings-title" className="workspace-panel min-w-0 p-5 sm:p-6">
      <div className="flex items-center gap-3">
        <span className="workspace-icon">
          <Settings2 aria-hidden="true" />
        </span>
        <h2 id="advanced-settings-title" className="text-lg font-semibold">
          高级设置
        </h2>
      </div>
      <div className="mt-5 space-y-5">
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="flex items-center justify-between gap-3">
            <Label htmlFor="convert" className="min-h-9 cursor-pointer">
              配置优化
            </Label>
            <WorkspaceSwitch
              id="convert"
              checked={convert}
              onChange={(value) => updateFormValues({ convert: value })}
            />
          </div>
          <div className="flex items-center justify-between gap-3">
            <Label htmlFor="quic" className={cn("min-h-9", convert ? "cursor-pointer" : "text-muted-foreground")}>
              禁用 QUIC
            </Label>
            <WorkspaceSwitch
              id="quic"
              checked={quic}
              onChange={(value) => updateFormValues({ quic: value })}
              disabled={!convert}
            />
          </div>
        </div>
        <fieldset disabled={!convert} className="grid min-w-0 gap-4 border-t pt-5 sm:grid-cols-2">
          <div className="space-y-2">
            <Label htmlFor="level">日志级别</Label>
            <Select value={level} onValueChange={(value) => updateFormValues({ level: value })} disabled={!convert}>
              <SelectTrigger id="level" className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent align="start">
                {logLevels.map((logLevel) => (
                  <SelectItem key={logLevel} value={logLevel}>
                    {logLevel}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-2">
            <Label htmlFor="regions">节点地区（逗号分隔）</Label>
            <Input
              id="regions"
              placeholder="例如 HK,JP,US"
              value={regions}
              onChange={(event) => updateFormValues({ regions: event.target.value })}
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="rate">最大计费倍率</Label>
            <Input
              id="rate"
              type="number"
              min={1}
              placeholder="例如 2"
              value={rate}
              onChange={(event) => updateFormValues({ rate: event.target.value })}
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="filter">排除节点（正则）</Label>
            <Input
              id="filter"
              placeholder={"例如 (?i)\\b(test|trial)\\b"}
              value={filter}
              onChange={(event) => updateFormValues({ filter: event.target.value })}
            />
          </div>
        </fieldset>
      </div>
    </section>
  );
}
