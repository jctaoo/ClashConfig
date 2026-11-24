import { useShallow } from "zustand/react/shallow";
import GlideSelect from "@/client/components/GlideSelect";
import { Label } from "@/client/components/ui/label";
import { useConfigStore } from "@/client/stores/config-store";
import { ConfigSwitch } from "./ConfigSwitch";

const logLevels = ["debug", "info", "warning", "error", "silent"] as const;

export function AdvancedSettingsPanel({ disabled }: { disabled: boolean }) {
  const { quic, level, ignoreRiskHighlight } = useConfigStore(
    useShallow(({ formValues: { quic, level }, ignoreRiskHighlight }) => ({ quic, level, ignoreRiskHighlight })),
  );
  const updateFormValues = useConfigStore((state) => state.updateFormValues);
  const setIgnoreRiskHighlight = useConfigStore((state) => state.setIgnoreRiskHighlight);

  return (
    <div className="grid gap-3">
      <div className="workspace-setting-item">
        <div className="min-w-0 space-y-1">
          <Label htmlFor="quic" className={disabled ? "w-fit" : "w-fit cursor-pointer"}>
            禁用 QUIC
          </Label>
          <p id="quic-description" className="text-sm leading-relaxed text-muted-foreground">
            限制部分 UDP 443 流量
          </p>
        </div>
        <ConfigSwitch
          id="quic"
          checked={quic}
          onChange={(value) => updateFormValues({ quic: value })}
          disabled={disabled}
          aria-describedby="quic-description"
        />
      </div>
      <div className="workspace-setting-item">
        <div className="min-w-0 space-y-1">
          <Label htmlFor="level">日志级别</Label>
          <p id="level-description" className="text-sm leading-relaxed text-muted-foreground">
            控制日志详细程度
          </p>
        </div>
        <GlideSelect
          id="level"
          ariaLabel="日志级别"
          aria-describedby="level-description"
          options={logLevels}
          value={level}
          onChange={(value) => updateFormValues({ level: value })}
          disabled={disabled}
          align="right"
          menuWidth={128}
          className="w-28 shrink-0"
        />
      </div>
      <div className="workspace-setting-item">
        <div className="min-w-0 space-y-1">
          <Label htmlFor="ignore-risk-highlight" className={disabled ? "w-fit" : "w-fit cursor-pointer"}>
            忽略风险高亮
          </Label>
          <p id="risk-highlight-description" className="text-sm leading-relaxed text-muted-foreground">
            保持默认背景，并隐藏导入订阅区的 DNS 风险提示。
          </p>
        </div>
        <ConfigSwitch
          id="ignore-risk-highlight"
          checked={ignoreRiskHighlight}
          onChange={setIgnoreRiskHighlight}
          disabled={disabled}
          aria-describedby="risk-highlight-description"
        />
      </div>
    </div>
  );
}
