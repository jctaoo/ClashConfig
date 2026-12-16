import { useShallow } from "zustand/react/shallow";
import { Input } from "@/client/components/ui/input";
import { Label } from "@/client/components/ui/label";
import { useConfigStore } from "@/client/stores/config-store";
import { ConfigSwitch } from "./ConfigSwitch";
import { LandingSettingsPanel } from "./LandingSettingsPanel";

const nodeFields = [
  {
    id: "regions",
    label: "节点地区",
    description: "填写要保留的地区代码，多个用逗号分隔。",
    input: { placeholder: "例如 HK,JP,US" },
  },
  {
    id: "rate",
    label: "最大计费倍率",
    description: "排除标注倍率高于此值的节点。",
    input: { type: "number", min: 1, placeholder: "例如 2" },
  },
  {
    id: "filter",
    label: "自定义排除规则",
    description: "用正则表达式匹配要排除的节点名称。",
    input: { placeholder: "例如 test|trial" },
  },
] as const;

export function NodeSettingsPanel({ disabled }: { disabled: boolean }) {
  const excludeInfoNodes = useConfigStore((state) => state.formValues.excludeInfoNodes);
  const values = useConfigStore(useShallow(({ formValues: { regions, rate, filter } }) => ({ regions, rate, filter })));
  const updateFormValues = useConfigStore((state) => state.updateFormValues);

  return (
    <div className="@container grid min-w-0 gap-3">
      <div className="workspace-setting-item">
        <div className="min-w-0 space-y-1">
          <Label htmlFor="excludeInfoNodes" className={disabled ? "w-fit" : "w-fit cursor-pointer"}>
            过滤订阅信息节点
          </Label>
          <div id="excludeInfoNodes-description" className="space-y-1 text-sm leading-relaxed">
            <p className="text-muted-foreground">按名称过滤显示剩余流量、重置时间、套餐到期日或官网地址的节点。</p>
            {excludeInfoNodes && !disabled && (
              <p className="text-[color:var(--warning)]">
                自动识别可能误过滤正常节点或漏掉信息节点。导入前可打开「预览配置」核对节点列表。
              </p>
            )}
          </div>
        </div>
        <ConfigSwitch
          id="excludeInfoNodes"
          checked={excludeInfoNodes}
          onChange={(value) => updateFormValues({ excludeInfoNodes: value })}
          disabled={disabled}
          aria-describedby="excludeInfoNodes-description"
        />
      </div>
      {nodeFields.map(({ id, label, description, input }) => (
        <div
          key={id}
          className="workspace-setting-item flex-col items-stretch @min-[32rem]:flex-row @min-[32rem]:items-center"
        >
          <div className="min-w-0 space-y-1">
            <Label htmlFor={id}>{label}</Label>
            <p id={`${id}-description`} className="text-sm leading-relaxed text-muted-foreground">
              {description}
            </p>
          </div>
          <Input
            {...input}
            id={id}
            aria-describedby={`${id}-description`}
            variant="filled"
            className="@min-[32rem]:w-60 @min-[32rem]:shrink-0"
            value={values[id]}
            onChange={(event) => updateFormValues({ [id]: event.target.value })}
          />
        </div>
      ))}
      <LandingSettingsPanel disabled={disabled} />
    </div>
  );
}
