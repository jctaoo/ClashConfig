import { useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { Globe, MapPin, Server, ShieldCheck, TriangleAlert, Waypoints } from "lucide-react";
import * as m from "motion/react-m";
import { cn } from "@/client/lib/utils";
import { gateLabels, regionLabel, type StationId, type DnsLabel } from "./dns-presentation";
import type { DnsScene, Exit } from "./dns-scene";
import { compactGeometry, horizontalGeometry, type Point2D, type StageGeometry } from "./stage-geometry";
import type { Playback } from "./useDnsPlayback";
import type { StationInteraction } from "./useStationInteraction";
import type { RouteOutcome, Tone } from "./route-outcome";
import { RoutingPaths } from "./RoutingPaths";

function useStageGeometry() {
  const container = useRef<HTMLDivElement>(null);
  const [geometry, setGeometry] = useState(horizontalGeometry);

  useLayoutEffect(() => {
    const element = container.current;
    if (!element) {
      return;
    }
    const measure = () => {
      const width = element.getBoundingClientRect().width;
      if (width > 0) {
        setGeometry(width < 472 ? compactGeometry : horizontalGeometry);
      }
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, []);
  return { container, geometry };
}

interface StageProps {
  scene: DnsScene;
  outcome: RouteOutcome;
  dns: DnsLabel;
  steps: DnsLabel[];
  playback: Playback;
  stationProps: StationInteraction["stationProps"];
}

interface StationProps {
  id: StationId;
  geometry: StageGeometry;
  stationProps: StageProps["stationProps"];
  hit: StationId | null;
  active?: boolean;
  tone?: Tone;
  children: ReactNode;
}

function StationButton({ id, geometry, stationProps, hit, active = true, tone, children }: StationProps) {
  const position = id === "gate" ? geometry.gateLabel : geometry[id];
  return (
    <button
      {...stationProps(id)}
      type="button"
      data-tone={tone}
      data-hit={hit === id}
      data-active={active}
      style={{ left: `${(position.x / geometry.width) * 100}%`, top: `${(position.y / geometry.height) * 100}%` }}
      className={cn(
        "dns-station-button absolute z-10 -translate-x-1/2 -translate-y-1/2 border border-border bg-card px-2.5 text-foreground shadow-2xs focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring",
        id === "gate"
          ? "rounded-full py-1 text-[11px] font-medium whitespace-nowrap"
          : "flex items-center gap-2 rounded-xl py-2 text-left",
        geometry.compact && id === "gate" && "px-1.5 text-[10px]",
        !active && "opacity-55 hover:opacity-100 focus-visible:opacity-100",
      )}
    >
      {children}
    </button>
  );
}

function StationLabel({ title, subtitle }: { title: ReactNode; subtitle: string }) {
  return (
    <span className="min-w-0 leading-tight whitespace-nowrap">
      <span className="flex items-center gap-1.5 text-xs font-semibold">{title}</span>
      <span className="block text-[11px] text-muted-foreground">{subtitle}</span>
    </span>
  );
}

function IpStamp({ position, text, tone, animate }: { position: Point2D; text: string; tone: Tone; animate: boolean }) {
  const width = text.length > 6 ? 76 : 58;
  return (
    <g transform={`translate(${position.x} ${position.y})`}>
      <m.g
        initial={animate ? { scale: 0, opacity: 0 } : false}
        animate={{ scale: 1, opacity: 1 }}
        transition={{ type: "spring", duration: 0.28, bounce: 0.22 }}
      >
        <rect
          x={-width / 2}
          y={-10}
          width={width}
          height={20}
          rx={10}
          fill="var(--card)"
          stroke={`var(--dns-${tone})`}
          strokeWidth={1.35}
        />
        <text y={3.5} textAnchor="middle" fill="var(--foreground)" fontSize={10} fontWeight={600} className="font-mono">
          {text}
        </text>
      </m.g>
    </g>
  );
}

function hitStation({ phase }: Playback, scene: DnsScene): StationId | null {
  switch (phase.kind) {
    case "answer":
      return "dns";
    case "pause":
      return "gate";
    case "exit":
      return scene.queries.at(-1)?.purpose === "rule" ? "gate" : null;
    case "arrived":
      return scene.destination;
    default:
      return null;
  }
}

const exits: Record<Exit, { title: string; icon: typeof Server }> = {
  proxy: { title: "代理出口", icon: Waypoints },
  direct: { title: "直连出口", icon: Server },
};

const trailSpan: Record<Tone, number> = { direct: 0.24, proxy: 0.24, caution: 0.16, leak: 0.12 };

export function DnsRoutingStage({ scene, outcome, dns, steps, playback, stationProps }: StageProps) {
  const { container, geometry } = useStageGeometry();
  const { compact } = geometry;
  const { phase, completed, settled, decided } = playback;
  const { site, destination, queries } = scene;
  const common = { geometry, stationProps, hit: hitStation(playback, scene) };
  const hasQueries = queries.length > 0;
  const twoRounds = queries.length === 2;
  const positions = twoRounds ? [geometry.ipTagStage1Pos, geometry.ipTagStage2Pos] : [geometry.ipTagPos];
  const activeDns = hasQueries && phase.kind !== "entry";
  const DnsIcon = dns.tone === "direct" ? ShieldCheck : TriangleAlert;
  const round = "index" in phase ? phase.index + 1 : Math.max(1, completed);
  const gateSuffix = decided ? gateLabels[scene.geoIpOutcome] : "判定中";

  return (
    <div ref={container} className="relative z-10 w-full px-1 py-4 sm:px-2 sm:py-6">
      <div
        className="relative mx-auto w-full select-none"
        style={{ maxWidth: compact ? 340 : 640, aspectRatio: `${geometry.width} / ${geometry.height}` }}
      >
        <svg
          viewBox={`0 0 ${geometry.width} ${geometry.height}`}
          className="pointer-events-none block size-full overflow-visible"
          aria-hidden="true"
        >
          <RoutingPaths
            geometry={geometry}
            destination={destination}
            dnsTone={dns.tone}
            hasQueries={hasQueries}
            span={trailSpan[outcome.tone]}
            playback={playback}
          />
          {queries.slice(0, completed).map((query, index) => {
            const region = regionLabel(query);

            const stamp = twoRounds ? [`① ${region} A`, `② ${region} B`][index] : region;
            return (
              <IpStamp
                key={query.purpose}
                position={positions[index]}
                text={stamp}
                tone={steps[index].tone}
                animate={!settled}
              />
            );
          })}
        </svg>

        <StationButton {...common} id="site">
          {site.region === "cn" ? (
            <MapPin className="size-4 shrink-0 text-primary" aria-hidden="true" />
          ) : (
            <Globe className="size-4 shrink-0 text-chart-5" aria-hidden="true" />
          )}
          <StationLabel title={<span className="font-mono">{site.domain}</span>} subtitle={site.sublabel} />
        </StationButton>

        <StationButton {...common} id="dns" active={activeDns} tone={dns.tone}>
          <DnsIcon
            className="size-4 shrink-0"
            style={{ color: activeDns ? `var(--dns-${dns.tone})` : "var(--muted-foreground)" }}
            aria-hidden="true"
          />
          <StationLabel
            title={
              <>
                {dns.title}
                {twoRounds && (
                  <span className="dns-stage-step-pill rounded px-1 py-px font-mono text-[10px] leading-none">
                    {settled ? "×2" : `${round}/2`}
                  </span>
                )}
              </>
            }
            subtitle={dns.subtitle}
          />
        </StationButton>

        <StationButton {...common} id="gate" active={decided} tone={destination}>
          <span className="font-mono">GEOIP,CN</span>
          {!compact && <span className="ms-1 text-muted-foreground">· {gateSuffix}</span>}
        </StationButton>

        {(["proxy", "direct"] as const).map((exit) => {
          const { title, icon: Icon } = exits[exit];
          const chosen = destination === exit;
          const active = chosen && decided;
          const tone = active ? outcome.tone : exit;
          const status = decided ? "未走此路" : "待分流判定";
          return (
            <StationButton {...common} key={exit} id={exit} active={active} tone={tone}>
              <Icon
                className="size-4 shrink-0"
                style={{ color: active ? `var(--dns-${tone})` : "var(--muted-foreground)" }}
                aria-hidden="true"
              />
              <StationLabel title={title} subtitle={active ? outcome.exitSublabel : status} />
            </StationButton>
          );
        })}
      </div>
    </div>
  );
}
