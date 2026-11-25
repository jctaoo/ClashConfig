import { useId } from "react";
import RubberSegment from "@/client/components/RubberSegment";
import { Label } from "@/client/components/ui/label";
import { useConfigStore } from "@/client/stores/config-store";
import { dnsNameserverOptions, dnsRuleOptions, type DNSPolicy } from "@/convert/dns-policy";
import { DnsDocs } from "./DnsDocs";
import { DnsPolicyVisualizer } from "./DnsPolicyVisualizer";

const nameserverLabels: Record<DNSPolicy["nameserver"], string> = { direct: "国内 DNS", strict: "国际 DNS" };
const ruleLabels: Record<DNSPolicy["rules"], string> = { "always-resolve": "按 IP 分流", remote: "跳过主动解析" };
const nameserverDescriptions: Record<DNSPolicy["nameserver"], string> = {
  direct: "Mihomo 和 Stash 默认使用国内 DNS。",
  strict: "Mihomo 默认使用国际 DNS，已识别的国内域名仍用国内 DNS。",
};
const ruleDescriptions: Record<DNSPolicy["rules"], string> = {
  "always-resolve": "查询目标 IP，帮助识别应直连的国内网站。",
  remote: "沿用已知 IP 分流，部分未分类的国内网站可能走代理。",
};

function DnsChoices<Value extends string>({
  label,
  options,
  labels,
  value,
  description,
  disabled,
  onChange,
}: {
  label: string;
  options: readonly Value[];
  labels: Record<Value, string>;
  value: Value;
  description: string;
  disabled: boolean;
  onChange: (value: Value) => void;
}) {
  const descriptionId = useId();

  function selectOption(nextValue: string) {
    const selectedOption = options.find((option) => option === nextValue);
    if (selectedOption !== undefined) {
      onChange(selectedOption);
    }
  }

  return (
    <div className="workspace-setting-item flex-col items-stretch @min-[32rem]:flex-row @min-[32rem]:items-center">
      <div className="min-w-0 space-y-1">
        <Label asChild>
          <p>{label}</p>
        </Label>
        <p id={descriptionId} className="text-sm leading-relaxed text-muted-foreground" aria-live="polite">
          {description}
        </p>
      </div>
      <RubberSegment
        aria-label={label}
        aria-describedby={descriptionId}
        className="workspace-segment w-full @min-[32rem]:w-60 @min-[32rem]:shrink-0"
        items={options.map((option) => ({ value: option, label: labels[option] }))}
        value={value}
        onChange={selectOption}
        disabled={disabled}
        size="md"
        radius={8}
        inset={2}
        equalSlots
        stretch={0}
        draggable={false}
        trackColor="var(--muted)"
        thumbColor={disabled ? "var(--input)" : "var(--primary)"}
        textColor="var(--foreground)"
        activeTextColor={disabled ? "var(--foreground)" : "var(--primary-foreground)"}
      />
    </div>
  );
}

export function DnsPolicyPanel({ disabled }: { disabled: boolean }) {
  const dnsPolicy = useConfigStore((state) => state.formValues.dnsPolicy);
  const updateFormValues = useConfigStore((state) => state.updateFormValues);
  const { nameserver, rules } = dnsPolicy;

  return (
    <div className="relative min-w-0">
      {/* Feathered dot-grid backdrop radiating from the animation region across the entire DNS card */}
      <div
        className="dns-card-dotfield pointer-events-none absolute -inset-x-5 -inset-y-3 rounded-2xl sm:-inset-x-6 sm:-inset-y-4"
        aria-hidden="true"
      />
      <div className="relative z-10 min-w-0">
        <div className="@container grid min-w-0 gap-3.5">
          <DnsChoices
            label="默认 DNS"
            options={dnsNameserverOptions}
            labels={nameserverLabels}
            value={nameserver}
            description={nameserverDescriptions[nameserver]}
            disabled={disabled}
            onChange={(value) => updateFormValues({ dnsPolicy: { ...dnsPolicy, nameserver: value } })}
          />
          <DnsChoices
            label="未命中域名规则"
            options={dnsRuleOptions}
            labels={ruleLabels}
            value={rules}
            description={ruleDescriptions[rules]}
            disabled={disabled}
            onChange={(value) => updateFormValues({ dnsPolicy: { ...dnsPolicy, rules: value } })}
          />
        </div>
        <DnsPolicyVisualizer nameserver={nameserver} rules={rules} disabled={disabled} />
        <DnsDocs nameserver={nameserver} rules={rules} />
      </div>
    </div>
  );
}
