import { useId, useState } from "react";
import { ArrowRight, TriangleAlert } from "lucide-react";
import { domAnimation, LazyMotion } from "motion/react";
import type { DNSPolicy } from "@/convert/dns-policy";
import { cn } from "@/client/lib/utils";
import { buildDnsScene, type Exit, type SiteOrigin } from "./dns-scene";
import { describeRoute, type RouteOutcome } from "./route-outcome";
import { describePlayback } from "./dns-presentation";
import { useDnsPlayback } from "./useDnsPlayback";
import { useStationInteraction } from "./useStationInteraction";
import { DnsVisualizerControls } from "./DnsVisualizerControls";
import { DnsRoutingStage } from "./DnsRoutingStage";
import { StationDetails } from "./StationDetails";
import "./dns-visualizer.css";

function OutcomeBar({ outcome, id }: { outcome: RouteOutcome; id: string }) {
  return (
    <div className="relative z-10 mt-3 flex flex-wrap items-center justify-between gap-2.5 pt-3.5 pb-2 sm:mt-4 sm:pt-4 sm:pb-2.5">
      <div className="flex min-w-0 flex-[1_1_16rem] items-start gap-2 sm:items-center">
        <ArrowRight
          className="mt-0.5 size-3.5 shrink-0 sm:mt-0"
          style={{ color: `var(--dns-${outcome.tone})` }}
          aria-hidden="true"
        />
        <p id={id} className="text-xs leading-relaxed font-medium text-foreground sm:text-[13px]" aria-live="polite">
          {outcome.result}
        </p>
      </div>
      <span
        data-tone={outcome.tone}
        className="dns-speed-pill inline-flex shrink-0 items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-medium whitespace-nowrap"
      >
        {outcome.tone === "leak" ? (
          <TriangleAlert className="size-3" aria-hidden="true" />
        ) : (
          <span className="inline-flex h-3 items-end gap-0.5" aria-hidden="true">
            <span className="h-1.5 w-[3px] rounded-full bg-current" />
            <span className="h-2.5 w-[3px] rounded-full bg-current" />
            <span className={cn("h-3 w-[3px] rounded-full bg-current", outcome.tone === "caution" && "opacity-25")} />
          </span>
        )}
        {outcome.badge}
      </span>
    </div>
  );
}

interface DnsPolicyVisualizerProps extends DNSPolicy {
  disabled?: boolean;
}

/** 演示给定策略的 DNS 查询和选路过程。站点与兜底出口仅在当前实例内切换。 */
export function DnsPolicyVisualizer({ nameserver, rules, disabled = false }: DnsPolicyVisualizerProps) {
  const resultId = useId();
  const [origin, setOrigin] = useState<SiteOrigin>("domestic");
  const [fallback, setFallback] = useState<Exit>("proxy");

  const input = { nameserver, rules, fallback, origin };
  const scene = buildDnsScene(input);
  const outcome = describeRoute(scene);
  const { phase, reducedMotion, progress, replay } = useDnsPlayback(
    input,
    scene.queries,
    outcome.durationFactor,
    disabled,
  );
  const presentation = describePlayback(scene, phase, outcome);
  const interaction = useStationInteraction(disabled);
  const { decided, dns, activeDns } = presentation;

  return (
    <LazyMotion features={domAnimation} strict>
      <section
        ref={interaction.container}
        onKeyDown={interaction.onKeyDown}
        aria-label="DNS 策略路径演示"
        aria-describedby={resultId}
        aria-disabled={disabled || undefined}
        className={cn("dns-visualizer relative min-w-0", disabled && "opacity-55")}
      >
        <div className="dns-stage-bay relative">
          <div className="pointer-events-none absolute inset-0 overflow-hidden rounded-2xl" aria-hidden="true">
            <div className="dns-stage-ambient" data-layer={scene.destination} style={{ opacity: decided ? 1 : 0 }} />
            <div className="dns-stage-ambient" data-layer={`dns-${dns.tone}`} style={{ opacity: activeDns ? 1 : 0 }} />
          </div>
          <DnsVisualizerControls
            cue={presentation.cue}
            tone={presentation.tone}
            origin={origin}
            fallback={fallback}
            onOriginChange={setOrigin}
            onFallbackChange={setFallback}
            onReplay={replay}
            disabled={disabled}
            reducedMotion={reducedMotion}
          />
          <DnsRoutingStage
            scene={scene}
            outcome={outcome}
            presentation={presentation}
            progress={progress}
            stationProps={interaction.stationProps}
          />
          <OutcomeBar outcome={outcome} id={resultId} />
        </div>
        <StationDetails interaction={interaction} scene={scene} outcome={outcome} reducedMotion={reducedMotion} />
      </section>
    </LazyMotion>
  );
}
