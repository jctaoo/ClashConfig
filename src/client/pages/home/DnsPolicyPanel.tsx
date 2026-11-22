import { ShieldCheck } from "lucide-react";
import RubberSegment from "@/client/components/RubberSegment";
import { useConfigStore } from "@/client/stores/config-store";
import { dnsNameserverOptions, dnsRuleOptions, type DNSPolicy } from "@/convert/dns-policy";
import { DnsDocs } from "./DnsDocs";

const nameserverLabels: Record<DNSPolicy["nameserver"], string> = { direct: "国内 DNS", strict: "国际 DNS" };
const ruleLabels: Record<DNSPolicy["rules"], string> = { "always-resolve": "按 IP 分流", remote: "跳过主动解析" };

function DnsChoices<Value extends string>({
  label,
  options,
  labels,
  value,
  disabled,
  onChange,
}: {
  label: string;
  options: readonly Value[];
  labels: Record<Value, string>;
  value: Value;
  disabled: boolean;
  onChange: (value: Value) => void;
}) {
  function selectOption(nextValue: string) {
    const selectedOption = options.find((option) => option === nextValue);
    if (selectedOption !== undefined) {
      onChange(selectedOption);
    }
  }

  return (
    <div className="min-w-0">
      <p className="mb-2 text-sm font-medium">{label}</p>
      <RubberSegment
        aria-label={label}
        className="workspace-segment w-full"
        items={options.map((option) => ({ value: option, label: labels[option] }))}
        value={value}
        onChange={selectOption}
        disabled={disabled}
        size="lg"
        radius={12}
        inset={4}
        equalSlots
        draggable={false}
        trackColor="var(--muted)"
        thumbColor="var(--primary)"
        textColor="var(--foreground)"
        activeTextColor="var(--primary-foreground)"
      />
    </div>
  );
}

export function DnsPolicyPanel() {
  const convert = useConfigStore((state) => state.formValues.convert);
  const dnsPolicy = useConfigStore((state) => state.formValues.dnsPolicy);
  const updateFormValues = useConfigStore((state) => state.updateFormValues);
  const { nameserver, rules } = dnsPolicy;

  return (
    <section aria-labelledby="dns-title" className="workspace-panel min-w-0 p-5 sm:p-6">
      <div className="flex items-center gap-3">
        <span className="workspace-icon">
          <ShieldCheck aria-hidden="true" />
        </span>
        <div>
          <h2 id="dns-title" className="text-lg font-semibold">
            DNS 策略
          </h2>
          <p className="mt-0.5 text-sm text-muted-foreground">
            {convert ? "选择默认 DNS 和未分类网站的解析行为。" : "开启配置优化后可应用 DNS 策略。"}
          </p>
        </div>
      </div>
      <div className="mt-5 grid gap-4 sm:grid-cols-2">
        <DnsChoices
          label="默认 DNS"
          options={dnsNameserverOptions}
          labels={nameserverLabels}
          value={nameserver}
          disabled={!convert}
          onChange={(value) => updateFormValues({ dnsPolicy: { ...dnsPolicy, nameserver: value } })}
        />
        <DnsChoices
          label="未命中域名规则"
          options={dnsRuleOptions}
          labels={ruleLabels}
          value={rules}
          disabled={!convert}
          onChange={(value) => updateFormValues({ dnsPolicy: { ...dnsPolicy, rules: value } })}
        />
      </div>
      {convert && <DnsDocs nameserver={nameserver} rules={rules} />}
    </section>
  );
}
