import { RotateCcw } from "lucide-react";
import RubberSegment from "@/client/components/RubberSegment";
import { Button } from "@/client/components/ui/button";
import { exits, siteOrigins, type Exit, type SiteOrigin } from "./dns-scene";
import type { Tone } from "./route-outcome";

const siteLabels: Record<SiteOrigin, string> = { domestic: "国内", overseas: "国外" };
const exitLabels: Record<Exit, string> = { proxy: "代理", direct: "直连" };
const siteOptions = siteOrigins.map((value) => ({ value, label: siteLabels[value] }));
const exitOptions = exits.map((value) => ({ value, label: exitLabels[value] }));

interface ChoiceProps<Value extends string> {
  label: string;
  options: { value: Value; label: string }[];
  value: Value;
  onChange: (value: Value) => void;
  disabled: boolean;
}

function DemoChoice<Value extends string>({ label, options, value, onChange, disabled }: ChoiceProps<Value>) {
  return (
    <div className="inline-flex items-center gap-1" title="仅用于动画演示，不影响生成的配置">
      <span className="text-[11px] text-muted-foreground">{label}</span>
      <RubberSegment
        aria-label={`演示${label}（仅动画演示）`}
        className="w-19 text-xs [--rs-focus:var(--ring)] [&_button]:px-1 [&_span]:px-1"
        items={options}
        value={value}
        onChange={(_, index) => {
          onChange(options[index].value);
        }}
        disabled={disabled}
        size="sm"
        radius={8}
        inset={2}
        stretch={0}
        draggable={false}
        trackColor="var(--muted)"
        thumbColor="var(--secondary)"
        textColor="var(--foreground)"
        activeTextColor="var(--primary)"
      />
    </div>
  );
}

interface ControlsProps {
  cue: string;
  tone: Tone;
  origin: SiteOrigin;
  fallback: Exit;
  onOriginChange: (origin: SiteOrigin) => void;
  onFallbackChange: (exit: Exit) => void;
  onReplay: () => void;
  disabled: boolean;
  reducedMotion: boolean;
}

export function DnsVisualizerControls({
  cue,
  tone,
  origin,
  fallback,
  onOriginChange,
  onFallbackChange,
  onReplay,
  disabled,
  reducedMotion,
}: ControlsProps) {
  return (
    <div className="relative z-10 flex flex-wrap items-center justify-between gap-2 pb-4 sm:pb-5">
      <div
        className="inline-flex min-w-0 items-center gap-2 rounded-full border border-border/75 bg-card/90 px-2.5 py-1 text-xs font-medium text-foreground shadow-2xs"
        aria-live="polite"
      >
        <span
          className="size-2 shrink-0 rounded-full motion-safe:transition-colors"
          style={{ backgroundColor: `var(--dns-${tone})` }}
          aria-hidden="true"
        />
        <span>{cue}</span>
      </div>
      <div className="ms-auto flex flex-wrap items-center justify-end gap-1.5 sm:gap-2">
        <DemoChoice label="站点" options={siteOptions} value={origin} onChange={onOriginChange} disabled={disabled} />
        <DemoChoice
          label="兜底"
          options={exitOptions}
          value={fallback}
          onChange={onFallbackChange}
          disabled={disabled}
        />
        <Button
          type="button"
          variant="ghost"
          size="icon"
          disabled={disabled || reducedMotion}
          aria-label="重播路径动画"
          title="重播路径动画"
          className="size-7 rounded-lg text-muted-foreground"
          onClick={onReplay}
        >
          <RotateCcw className="size-3.5" aria-hidden="true" />
        </Button>
      </div>
    </div>
  );
}
