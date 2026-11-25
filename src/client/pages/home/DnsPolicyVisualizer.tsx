import { useCallback, useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from "react";
import { ArrowRight, Globe, MapPin, RotateCcw, Server, ShieldCheck, TriangleAlert, Waypoints, X } from "lucide-react";
import { AnimatePresence, animate, useMotionValue, useReducedMotion } from "motion/react";
import * as m from "motion/react-m";
import { Button } from "@/client/components/ui/button";
import { cn } from "@/client/lib/utils";
import type { DNSPolicy } from "@/convert/dns-policy";
import {
  buildDnsPolicyScene,
  compactGeometry,
  cubicToSvgPath,
  evaluateCubic,
  horizontalGeometry,
  type CubicCurve,
  type DnsQueryStage,
  type FallbackExit,
  type Point2D,
  type SiteOrigin,
  type SpeedImpact,
  type StageGeometry,
  type StationId,
  type VisualTone,
} from "./dns-policy-visualizer-data";
import "./dns-policy-visualizer.css";

type AnimationPhase = "settled" | "to-gate" | "probing-up" | "probing-down" | "gate-beat" | "to-dest";

const COMPACT_BREAKPOINT_PX = 472;
const HOVER_CLOSE_DELAY_MS = 140;
const GATE_BEAT_MS = 420;
const COMET_TAIL_SPAN = 0.24;
const COMET_TAIL_SAMPLES = 9;
const PROBE_STREAK_FRACTION = 0.34;

const siteOriginOptions: ReadonlyArray<{ value: SiteOrigin; label: string }> = [
  { value: "domestic", label: "国内" },
  { value: "overseas", label: "国外" },
];

const fallbackExitOptions: ReadonlyArray<{ value: FallbackExit; label: string }> = [
  { value: "proxy", label: "代理" },
  { value: "direct", label: "直连" },
];

interface DnsPolicyVisualizerProps {
  nameserver: DNSPolicy["nameserver"];
  rules: DNSPolicy["rules"];
  disabled?: boolean;
}

function toPercent(value: number, total: number): string {
  return `${(value / total) * 100}%`;
}

function toneToCssVar(tone: Exclude<VisualTone, "neutral">): string {
  switch (tone) {
    case "direct":
      return "var(--dns-direct)";
    case "proxy":
      return "var(--dns-proxy)";
    case "caution":
      return "var(--dns-caution)";
    case "leak":
      return "var(--dns-leak)";
  }
}

/**
 * Samples a curved polyline trailing behind the packet head along a cubic Bézier curve,
 * stretching at cruising speed and tapering cleanly as the packet starts or docks.
 */
function buildCometTailPath(
  curve: CubicCurve,
  headT: number,
  span: number,
): { d: string; tail: Point2D; head: Point2D; opacity: number } {
  const clampedHead = Math.max(0, Math.min(1, headT));
  const speedEnvelope = Math.sin(Math.min(1, clampedHead) * Math.PI);
  const dynamicSpan = span * (0.25 + 0.75 * speedEnvelope);
  const startT = Math.max(0, clampedHead - dynamicSpan);

  if (clampedHead - startT < 0.006) {
    const pt = evaluateCubic(curve, clampedHead);
    return { d: "", tail: pt, head: pt, opacity: 0 };
  }

  const points: Point2D[] = [];
  for (let i = 0; i <= COMET_TAIL_SAMPLES; i += 1) {
    const sampleT = startT + ((clampedHead - startT) * i) / COMET_TAIL_SAMPLES;
    points.push(evaluateCubic(curve, sampleT));
  }

  const d = points
    .map((pt, index) => {
      return `${index === 0 ? "M" : "L"} ${pt.x.toFixed(1)} ${pt.y.toFixed(1)}`;
    })
    .join(" ");

  return {
    d,
    tail: points[0],
    head: points[points.length - 1],
    opacity: Math.min(1, speedEnvelope * 1.3),
  };
}

function SpeedQualityBadge({ speedImpact, exposed }: { speedImpact: SpeedImpact; exposed: boolean }) {
  return (
    <span
      data-tone={speedImpact.tone}
      className="dns-speed-pill inline-flex shrink-0 items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-medium whitespace-nowrap"
    >
      {exposed ? (
        <TriangleAlert className="size-3 shrink-0" aria-hidden="true" />
      ) : (
        <span className="inline-flex h-3 items-end gap-0.5" aria-hidden="true">
          <span className={cn("h-1.5 w-[3px] rounded-full bg-current", speedImpact.bars < 1 && "opacity-25")} />
          <span className={cn("h-2.5 w-[3px] rounded-full bg-current", speedImpact.bars < 2 && "opacity-25")} />
          <span className={cn("h-3 w-[3px] rounded-full bg-current", speedImpact.bars < 3 && "opacity-25")} />
        </span>
      )}
      <span>{speedImpact.badge}</span>
    </span>
  );
}

/**
 * Interactive single-shot optical routing animation driven by the ordered `dnsStages` model,
 * supporting zero, one, or two sequential DNS query rounds with crisp DrawSVG rails and ticket details.
 */
export function DnsPolicyVisualizer({ nameserver, rules, disabled = false }: DnsPolicyVisualizerProps) {
  const motionReducedMotion = useReducedMotion() ?? false;
  const [mediaReducedMotion, setMediaReducedMotion] = useState(false);
  const prefersReducedMotion = motionReducedMotion || mediaReducedMotion;
  const stageRef = useRef<HTMLDivElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);

  // Imperative SVG refs for crisp DrawSVG progressive rails and dual-filament curved comet trail.
  const entryCoreRef = useRef<SVGPathElement>(null);
  const entryCasingRef = useRef<SVGPathElement>(null);
  const proxyCoreRef = useRef<SVGPathElement>(null);
  const proxyCasingRef = useRef<SVGPathElement>(null);
  const directCoreRef = useRef<SVGPathElement>(null);
  const directCasingRef = useRef<SVGPathElement>(null);
  const probeUpCoreRef = useRef<SVGLineElement>(null);
  const probeDownCoreRef = useRef<SVGLineElement>(null);
  const probeStreakRef = useRef<SVGLineElement>(null);
  const cometTailRef = useRef<SVGPathElement>(null);
  const cometFilamentRef = useRef<SVGPathElement>(null);
  const cometGradRef = useRef<SVGLinearGradientElement>(null);
  const cometFilamentGradRef = useRef<SVGLinearGradientElement>(null);

  const hoverCloseTimerRef = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const hitResetTimerRef = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const lastSequenceKeyRef = useRef<string | null>(null);
  const runIdRef = useRef(0);
  const uid = useId().replace(/:/g, "");
  const resultId = `${uid}-result`;
  const detailRegionId = `${uid}-detail`;
  const cometGradId = `${uid}-comet-grad`;
  const cometFilamentGradId = `${uid}-comet-filament-grad`;

  const [isCompact, setIsCompact] = useState(false);
  const [siteOrigin, setSiteOrigin] = useState<SiteOrigin>("domestic");
  const [fallbackExit, setFallbackExit] = useState<FallbackExit>("proxy");
  const [phase, setPhase] = useState<AnimationPhase>("settled");
  const [activeDnsStageIndex, setActiveDnsStageIndex] = useState<number | null>(null);
  const [gateEvaluated, setGateEvaluated] = useState(true);
  const [replayCount, setReplayCount] = useState(0);
  const [confirmWaveKey, setConfirmWaveKey] = useState(0);
  const [hitStation, setHitStation] = useState<StationId | null>(null);
  const [pinnedStation, setPinnedStation] = useState<StationId | null>(null);
  const [hoveredStation, setHoveredStation] = useState<StationId | null>(null);
  const [focusedStation, setFocusedStation] = useState<StationId | null>(null);

  const scene = useMemo(() => {
    return buildDnsPolicyScene({ nameserver, rules }, fallbackExit, siteOrigin);
  }, [fallbackExit, nameserver, rules, siteOrigin]);

  const geometry: StageGeometry = isCompact ? compactGeometry : horizontalGeometry;
  const { dnsStages, hasTwoStageDns, usesLocalDns, localDnsTone, packetDestination, speedImpact, resolvesByIp } = scene;
  const routesDirect = packetDestination === "direct";
  const activeRouteAccent = routesDirect ? "var(--dns-direct)" : "var(--dns-proxy)";

  const activeStage: DnsQueryStage | null =
    phase !== "settled" && activeDnsStageIndex !== null ? (dnsStages[activeDnsStageIndex] ?? null) : null;
  const previewStage: DnsQueryStage | null =
    phase === "to-gate" && dnsStages.length > 0 ? dnsStages[0] : null;
  const displayedStage = activeStage ?? previewStage;

  const displayedDnsTone: "direct" | "caution" | "leak" = displayedStage ? displayedStage.tone : localDnsTone;
  const displayedDnsLabel = displayedStage ? displayedStage.towerLabel : scene.dnsLabel;
  const displayedDnsSublabel = displayedStage ? displayedStage.towerSublabel : scene.dnsTowerSublabel;
  const displayedStepBadge = hasTwoStageDns
    ? displayedStage
      ? `${displayedStage.step}/2`
      : "×2"
    : null;
  const displayedMechanismCue = activeStage ? activeStage.stageCue : scene.mechanismCue;
  const displayedMechanismTone = activeStage ? activeStage.tone : scene.mechanismTone;
  const dnsAccent = toneToCssVar(displayedDnsTone);

  // Core motion values driving packet core, probe bead, stage IP badges, and concentric ripples.
  const packetX = useMotionValue(routesDirect ? geometry.directPath.p3.x : geometry.proxyPath.p3.x);
  const packetY = useMotionValue(routesDirect ? geometry.directPath.p3.y : geometry.proxyPath.p3.y);
  const packetOpacity = useMotionValue(1);
  const packetScale = useMotionValue(1);
  const probeBeaconX = useMotionValue(geometry.probeStart.x);
  const probeBeaconY = useMotionValue(geometry.probeStart.y);
  const probeBeaconOpacity = useMotionValue(0);
  const ipStamp1Scale = useMotionValue(dnsStages.length >= 1 ? 1 : 0);
  const ipStamp2Scale = useMotionValue(dnsStages.length >= 2 ? 1 : 0);
  const hubRingScale = useMotionValue(0.6);
  const hubRingOpacity = useMotionValue(0);
  const dnsPulseScale = useMotionValue(0.76);
  const dnsPulseOpacity = useMotionValue(0);
  const destPulseScale = useMotionValue(0.76);
  const destPulseOpacity = useMotionValue(0);
  const destPulseInnerScale = useMotionValue(0.7);
  const destPulseInnerOpacity = useMotionValue(0);

  const probeOffset = isCompact ? { dx: 0, dy: 4 } : { dx: 4, dy: 0 };

  const setPathDrawProgress = useCallback((pathEl: SVGPathElement | null, progress: number, visibleOpacity: number) => {
    if (!pathEl) {
      return;
    }

    const clamped = Math.max(0, Math.min(1, progress));
    const totalLength = pathEl.getTotalLength();
    if (totalLength <= 0) {
      return;
    }

    if (clamped <= 0.002) {
      pathEl.style.opacity = "0";
      pathEl.style.strokeDasharray = `${totalLength}`;
      pathEl.style.strokeDashoffset = `${totalLength}`;
      return;
    }

    pathEl.style.opacity = String(visibleOpacity);
    pathEl.style.strokeDasharray = `${totalLength}`;
    pathEl.style.strokeDashoffset = `${(totalLength * (1 - clamped)).toFixed(2)}`;
  }, []);

  const setCometTail = useCallback((curve: CubicCurve | null, headT: number, span = COMET_TAIL_SPAN) => {
    const tailEl = cometTailRef.current;
    const filamentEl = cometFilamentRef.current;
    const gradEl = cometGradRef.current;
    const filamentGradEl = cometFilamentGradRef.current;
    if (!tailEl || !filamentEl || !gradEl || !filamentGradEl) {
      return;
    }

    if (!curve) {
      tailEl.setAttribute("d", "");
      tailEl.style.opacity = "0";
      filamentEl.setAttribute("d", "");
      filamentEl.style.opacity = "0";
      return;
    }

    const outer = buildCometTailPath(curve, headT, span);
    const inner = buildCometTailPath(curve, headT, span * 0.58);

    tailEl.setAttribute("d", outer.d);
    tailEl.style.opacity = outer.opacity.toFixed(2);
    gradEl.setAttribute("x1", outer.tail.x.toFixed(1));
    gradEl.setAttribute("y1", outer.tail.y.toFixed(1));
    gradEl.setAttribute("x2", outer.head.x.toFixed(1));
    gradEl.setAttribute("y2", outer.head.y.toFixed(1));

    filamentEl.setAttribute("d", inner.d);
    filamentEl.style.opacity = (inner.opacity * 0.85).toFixed(2);
    filamentGradEl.setAttribute("x1", inner.tail.x.toFixed(1));
    filamentGradEl.setAttribute("y1", inner.tail.y.toFixed(1));
    filamentGradEl.setAttribute("x2", inner.head.x.toFixed(1));
    filamentGradEl.setAttribute("y2", inner.head.y.toFixed(1));
  }, []);

  const setProbeLineProgress = useCallback(
    (line: SVGLineElement | null, from: Point2D, to: Point2D, progress: number, maxOpacity: number) => {
      if (!line) {
        return;
      }

      const clamped = Math.max(0, Math.min(1, progress));
      line.setAttribute("x1", String(from.x));
      line.setAttribute("y1", String(from.y));
      line.setAttribute("x2", (from.x + (to.x - from.x) * clamped).toFixed(2));
      line.setAttribute("y2", (from.y + (to.y - from.y) * clamped).toFixed(2));
      line.setAttribute("opacity", clamped > 0.01 ? String(maxOpacity) : "0");
    },
    [],
  );

  const setProbeStreak = useCallback((from: Point2D, to: Point2D, headT: number | null) => {
    const streakEl = probeStreakRef.current;
    if (!streakEl) {
      return;
    }

    if (headT === null) {
      streakEl.setAttribute("opacity", "0");
      return;
    }

    const startT = Math.max(0, headT - PROBE_STREAK_FRACTION);
    const envelope = Math.sin(Math.min(1, headT) * Math.PI);
    streakEl.setAttribute("x1", (from.x + (to.x - from.x) * startT).toFixed(2));
    streakEl.setAttribute("y1", (from.y + (to.y - from.y) * startT).toFixed(2));
    streakEl.setAttribute("x2", (from.x + (to.x - from.x) * headT).toFixed(2));
    streakEl.setAttribute("y2", (from.y + (to.y - from.y) * headT).toFixed(2));
    streakEl.setAttribute("opacity", (envelope * 0.92).toFixed(2));
  }, []);

  const triggerStationHit = useCallback((station: StationId) => {
    clearTimeout(hitResetTimerRef.current);
    setHitStation(null);
    requestAnimationFrame(() => {
      setHitStation(station);
      hitResetTimerRef.current = setTimeout(() => {
        setHitStation(null);
      }, 560);
    });
  }, []);

  const stopAllMotion = useCallback(() => {
    packetX.stop();
    packetY.stop();
    packetOpacity.stop();
    packetScale.stop();
    probeBeaconX.stop();
    probeBeaconY.stop();
    probeBeaconOpacity.stop();
    ipStamp1Scale.stop();
    ipStamp2Scale.stop();
    hubRingScale.stop();
    hubRingOpacity.stop();
    dnsPulseScale.stop();
    dnsPulseOpacity.stop();
    destPulseScale.stop();
    destPulseOpacity.stop();
    destPulseInnerScale.stop();
    destPulseInnerOpacity.stop();
  }, [
    destPulseInnerOpacity,
    destPulseInnerScale,
    destPulseOpacity,
    destPulseScale,
    dnsPulseOpacity,
    dnsPulseScale,
    hubRingOpacity,
    hubRingScale,
    ipStamp1Scale,
    ipStamp2Scale,
    packetOpacity,
    packetScale,
    packetX,
    packetY,
    probeBeaconOpacity,
    probeBeaconX,
    probeBeaconY,
  ]);

  const jumpToSettled = useCallback(
    (targetGeo: StageGeometry, isDirect: boolean, stageCount: number) => {
      stopAllMotion();
      const targetEndpoint = isDirect ? targetGeo.directPath.p3 : targetGeo.proxyPath.p3;
      const offset = targetGeo.width < 400 ? { dx: 0, dy: 4 } : { dx: 4, dy: 0 };
      const upFrom = { x: targetGeo.probeStart.x - offset.dx, y: targetGeo.probeStart.y - offset.dy };
      const upTo = { x: targetGeo.probeEnd.x - offset.dx, y: targetGeo.probeEnd.y - offset.dy };
      const downFrom = { x: targetGeo.probeEnd.x + offset.dx, y: targetGeo.probeEnd.y + offset.dy };
      const downTo = { x: targetGeo.probeStart.x + offset.dx, y: targetGeo.probeStart.y + offset.dy };
      const showDnsTrace = stageCount > 0;

      setPathDrawProgress(entryCoreRef.current, 1, 0.94);
      setPathDrawProgress(entryCasingRef.current, 1, 1);
      setPathDrawProgress(proxyCoreRef.current, isDirect ? 0 : 1, 0.96);
      setPathDrawProgress(proxyCasingRef.current, isDirect ? 0 : 1, 1);
      setPathDrawProgress(directCoreRef.current, isDirect ? 1 : 0, 0.96);
      setPathDrawProgress(directCasingRef.current, isDirect ? 1 : 0, 1);
      setCometTail(null, 0);
      setProbeStreak(upFrom, upTo, null);

      setProbeLineProgress(probeUpCoreRef.current, upFrom, upTo, showDnsTrace ? 1 : 0, 0.95);
      setProbeLineProgress(probeDownCoreRef.current, downFrom, downTo, showDnsTrace ? 1 : 0, 0.78);

      packetX.jump(targetEndpoint.x);
      packetY.jump(targetEndpoint.y);
      packetOpacity.jump(1);
      packetScale.jump(1);
      probeBeaconX.jump(targetGeo.probeStart.x);
      probeBeaconY.jump(targetGeo.probeStart.y);
      probeBeaconOpacity.jump(0);
      ipStamp1Scale.jump(stageCount >= 1 ? 1 : 0);
      ipStamp2Scale.jump(stageCount >= 2 ? 1 : 0);
      hubRingOpacity.jump(0);
      dnsPulseOpacity.jump(0);
      destPulseOpacity.jump(0);
      destPulseInnerOpacity.jump(0);
      setActiveDnsStageIndex(null);
      setGateEvaluated(true);
      setPhase("settled");
    },
    [
      destPulseInnerOpacity,
      destPulseOpacity,
      dnsPulseOpacity,
      hubRingOpacity,
      ipStamp1Scale,
      ipStamp2Scale,
      packetOpacity,
      packetScale,
      packetX,
      packetY,
      probeBeaconOpacity,
      probeBeaconX,
      probeBeaconY,
      setCometTail,
      setPathDrawProgress,
      setProbeLineProgress,
      setProbeStreak,
      stopAllMotion,
    ],
  );

  // Track live prefers-reduced-motion changes so dynamic OS/browser toggles take effect immediately.
  useEffect(() => {
    if (typeof window === "undefined" || typeof window.matchMedia !== "function") {
      return;
    }

    const mediaQuery = window.matchMedia("(prefers-reduced-motion: reduce)");
    const syncReducedMotion = () => {
      setMediaReducedMotion(mediaQuery.matches);
    };

    syncReducedMotion();
    mediaQuery.addEventListener("change", syncReducedMotion);

    return () => {
      mediaQuery.removeEventListener("change", syncReducedMotion);
    };
  }, []);

  // Measure the stage width so narrow mobile screens switch to the compact vertical geometry.
  useLayoutEffect(() => {
    const element = stageRef.current;
    if (!element) {
      return;
    }

    const syncCompact = () => {
      const width = element.getBoundingClientRect().width;
      if (width > 0) {
        setIsCompact(width < COMPACT_BREAKPOINT_PX);
      }
    };

    syncCompact();
    const observer = new ResizeObserver(syncCompact);
    observer.observe(element);

    return () => {
      observer.disconnect();
    };
  }, []);

  // Keep settled SVG draw lengths aligned whenever viewport switches between horizontal and compact.
  useEffect(() => {
    if (phase === "settled") {
      jumpToSettled(geometry, routesDirect, dnsStages.length);
    }
  }, [dnsStages.length, geometry, jumpToSettled, phase, routesDirect]);

  // Choreograph the DrawSVG + sequential DNS stage sequence on policy/site/fallback change or replay.
  useEffect(() => {
    const sequenceKey = `${nameserver}|${rules}|${fallbackExit}|${siteOrigin}|${replayCount}`;
    if (lastSequenceKeyRef.current === null || lastSequenceKeyRef.current === sequenceKey) {
      lastSequenceKeyRef.current = sequenceKey;
      jumpToSettled(geometry, routesDirect, dnsStages.length);
      return;
    }

    lastSequenceKeyRef.current = sequenceKey;

    const runId = ++runIdRef.current;
    const isStale = () => {
      return runIdRef.current !== runId;
    };

    if (disabled || prefersReducedMotion) {
      jumpToSettled(geometry, routesDirect, dnsStages.length);
      return;
    }

    let cancelled = false;
    let beatTimer: ReturnType<typeof setTimeout> | undefined;
    const isAborted = () => {
      return cancelled || isStale();
    };

    const waitMs = (ms: number) => {
      return new Promise<void>((resolve) => {
        beatTimer = setTimeout(() => {
          beatTimer = undefined;
          resolve();
        }, ms);
      });
    };

    const runCometAlongCurve = async (
      curve: CubicCurve,
      coreEl: SVGPathElement | null,
      casingEl: SVGPathElement | null,
      duration: number,
      ease: [number, number, number, number],
      tailSpan = COMET_TAIL_SPAN,
    ) => {
      const controls = animate(0, 1, {
        duration,
        ease,
        onUpdate: (latest) => {
          if (isAborted()) {
            return;
          }

          const point = evaluateCubic(curve, latest);
          packetX.set(point.x);
          packetY.set(point.y);
          setPathDrawProgress(coreEl, latest, 0.96);
          setPathDrawProgress(casingEl, latest, 1);
          setCometTail(curve, latest, tailSpan);
        },
      });
      await controls.finished;
      if (!isAborted()) {
        setPathDrawProgress(coreEl, 1, 0.96);
        setPathDrawProgress(casingEl, 1, 1);
        setCometTail(null, 0);
      }
    };

    const runLinePulse = async (
      from: Point2D,
      to: Point2D,
      coreLine: SVGLineElement | null,
      duration: number,
      maxOpacity: number,
    ) => {
      probeBeaconX.jump(from.x);
      probeBeaconY.jump(from.y);
      probeBeaconOpacity.jump(1);

      const controls = animate(0, 1, {
        duration,
        ease: [0.22, 1, 0.36, 1],
        onUpdate: (latest) => {
          if (isAborted()) {
            return;
          }

          setProbeLineProgress(coreLine, from, to, latest, maxOpacity);
          setProbeStreak(from, to, latest);
          probeBeaconX.set(from.x + (to.x - from.x) * latest);
          probeBeaconY.set(from.y + (to.y - from.y) * latest);
        },
      });

      await controls.finished;
      if (!isAborted()) {
        setProbeLineProgress(coreLine, from, to, 1, maxOpacity);
        setProbeStreak(from, to, null);
        probeBeaconOpacity.jump(0);
      }
    };

    const triggerHubRadar = () => {
      hubRingScale.jump(0.5);
      hubRingOpacity.jump(0.75);
      animate(hubRingScale, 2.2, { duration: 0.38, ease: [0.16, 1, 0.3, 1] });
      animate(hubRingOpacity, 0, { duration: 0.38, ease: "easeOut" });
    };

    const triggerDnsRipple = () => {
      dnsPulseScale.jump(0.72);
      dnsPulseOpacity.jump(0.78);
      animate(dnsPulseScale, 1.54, { duration: 0.44, ease: [0.16, 1, 0.3, 1] });
      animate(dnsPulseOpacity, 0, { duration: 0.44, ease: "easeOut" });
    };

    const triggerDestinationRipples = () => {
      destPulseScale.jump(0.72);
      destPulseOpacity.jump(0.78);
      animate(destPulseScale, 1.58, { duration: 0.48, ease: [0.16, 1, 0.3, 1] });
      animate(destPulseOpacity, 0, { duration: 0.48, ease: "easeOut" });

      destPulseInnerScale.jump(0.68);
      destPulseInnerOpacity.jump(0.55);
      animate(destPulseInnerScale, 1.32, { duration: 0.42, delay: 0.07, ease: [0.16, 1, 0.3, 1] });
      animate(destPulseInnerOpacity, 0, { duration: 0.42, delay: 0.07, ease: "easeOut" });
    };

    const playSequence = async () => {
      const offset = geometry.width < 400 ? { dx: 0, dy: 4 } : { dx: 4, dy: 0 };
      const upFrom = { x: geometry.probeStart.x - offset.dx, y: geometry.probeStart.y - offset.dy };
      const upTo = { x: geometry.probeEnd.x - offset.dx, y: geometry.probeEnd.y - offset.dy };
      const downFrom = { x: geometry.probeEnd.x + offset.dx, y: geometry.probeEnd.y + offset.dy };
      const downTo = { x: geometry.probeStart.x + offset.dx, y: geometry.probeStart.y + offset.dy };

      // Pace branch velocity and comet streak length to physically reflect final dial latency.
      const branchDuration = Number((0.46 * speedImpact.branchDurationMultiplier).toFixed(2));
      const branchCometSpan = speedImpact.bars === 3 ? COMET_TAIL_SPAN : speedImpact.bars === 2 ? 0.16 : 0.12;
      const targetCurve = routesDirect ? geometry.directPath : geometry.proxyPath;
      const targetCoreEl = routesDirect ? directCoreRef.current : proxyCoreRef.current;
      const targetCasingEl = routesDirect ? directCasingRef.current : proxyCasingRef.current;
      const targetStation: StationId = routesDirect ? "direct" : "proxy";

      stopAllMotion();
      hubRingOpacity.jump(0);
      dnsPulseOpacity.jump(0);
      destPulseOpacity.jump(0);
      destPulseInnerOpacity.jump(0);
      probeBeaconOpacity.jump(0);
      ipStamp1Scale.jump(0);
      ipStamp2Scale.jump(0);
      setCometTail(null, 0);
      setProbeStreak(upFrom, upTo, null);

      // Reset all active rails before progressive DrawSVG reveal.
      setPathDrawProgress(entryCoreRef.current, 0, 0.96);
      setPathDrawProgress(entryCasingRef.current, 0, 1);
      setPathDrawProgress(proxyCoreRef.current, 0, 0.96);
      setPathDrawProgress(proxyCasingRef.current, 0, 1);
      setPathDrawProgress(directCoreRef.current, 0, 0.96);
      setPathDrawProgress(directCasingRef.current, 0, 1);
      setProbeLineProgress(probeUpCoreRef.current, upFrom, upTo, 0, 0.95);
      setProbeLineProgress(probeDownCoreRef.current, downFrom, downTo, 0, 0.78);

      // Phase 1: Depart from origin site, drawing the entry rail behind the comet.
      setActiveDnsStageIndex(null);
      setGateEvaluated(!resolvesByIp);
      setPhase("to-gate");
      packetX.jump(geometry.entryPath.p0.x);
      packetY.jump(geometry.entryPath.p0.y);
      packetOpacity.jump(0.2);
      packetScale.jump(0.84);
      animate(packetOpacity, 1, { duration: 0.14, ease: "easeOut" });
      animate(packetScale, 1, { type: "spring", duration: 0.24, bounce: 0.16 });

      if (dnsStages.length === 0) {
        await runCometAlongCurve(
          geometry.entryPath,
          entryCoreRef.current,
          entryCasingRef.current,
          0.32,
          [0.25, 0.1, 0.25, 1],
        );
        if (isAborted()) {
          return;
        }

        setPhase("to-dest");
        await runCometAlongCurve(
          targetCurve,
          targetCoreEl,
          targetCasingEl,
          branchDuration,
          [0.16, 1, 0.3, 1],
          branchCometSpan,
        );
        if (isAborted()) {
          return;
        }

        triggerDestinationRipples();
        triggerStationHit(targetStation);
        setConfirmWaveKey((count) => {
          return count + 1;
        });
        setPhase("settled");
        return;
      }

      // Brake at junction hub, execute each ordered DNS stage in sequence, then launch to final exit.
      await runCometAlongCurve(
        geometry.entryPath,
        entryCoreRef.current,
        entryCasingRef.current,
        0.34,
        [0.22, 1, 0.36, 1],
      );
      if (isAborted()) {
        return;
      }

      for (let stageIdx = 0; stageIdx < dnsStages.length; stageIdx += 1) {
        const stage = dnsStages[stageIdx];
        const probeUpDuration = Number((0.3 * stage.probeDurationMultiplier).toFixed(2));
        const probeDownDuration = Number((0.26 * stage.probeDurationMultiplier).toFixed(2));

        if (stageIdx > 0) {
          setProbeLineProgress(probeUpCoreRef.current, upFrom, upTo, 0, 0.95);
          setProbeLineProgress(probeDownCoreRef.current, downFrom, downTo, 0, 0.78);
        }

        setActiveDnsStageIndex(stageIdx);
        setPhase("probing-up");
        await runLinePulse(upFrom, upTo, probeUpCoreRef.current, probeUpDuration, 0.95);
        if (isAborted()) {
          return;
        }

        triggerDnsRipple();
        triggerStationHit("dns");

        setPhase("probing-down");
        await runLinePulse(downFrom, downTo, probeDownCoreRef.current, probeDownDuration, 0.78);
        if (isAborted()) {
          return;
        }

        const stageStamp = stageIdx === 0 ? ipStamp1Scale : ipStamp2Scale;
        animate(stageStamp, 1, { type: "spring", duration: 0.28, bounce: 0.22 });
        animate(packetScale, [1, 1.24, 1], { duration: 0.26, ease: [0.16, 1, 0.3, 1] });
        triggerHubRadar();

        if (stage.purpose === "rule") {
          setGateEvaluated(true);
          triggerStationHit("gate");
        }

        if (stageIdx < dnsStages.length - 1) {
          setPhase("gate-beat");
          await waitMs(GATE_BEAT_MS);
          if (isAborted()) {
            return;
          }
        }
      }

      setPhase("to-dest");
      await runCometAlongCurve(
        targetCurve,
        targetCoreEl,
        targetCasingEl,
        branchDuration,
        [0.16, 1, 0.3, 1],
        branchCometSpan,
      );
      if (isAborted()) {
        return;
      }

      triggerDestinationRipples();
      triggerStationHit(targetStation);
      setConfirmWaveKey((count) => {
        return count + 1;
      });
      setActiveDnsStageIndex(null);
      setPhase("settled");
    };

    void playSequence();

    return () => {
      cancelled = true;
      if (beatTimer !== undefined) {
        clearTimeout(beatTimer);
      }
      stopAllMotion();
    };
  }, [
    destPulseInnerOpacity,
    destPulseInnerScale,
    destPulseOpacity,
    destPulseScale,
    disabled,
    dnsPulseOpacity,
    dnsPulseScale,
    dnsStages,
    fallbackExit,
    geometry,
    hubRingOpacity,
    hubRingScale,
    ipStamp1Scale,
    ipStamp2Scale,
    jumpToSettled,
    nameserver,
    packetOpacity,
    packetScale,
    packetX,
    packetY,
    prefersReducedMotion,
    probeBeaconOpacity,
    probeBeaconX,
    probeBeaconY,
    replayCount,
    resolvesByIp,
    routesDirect,
    rules,
    setCometTail,
    setPathDrawProgress,
    setProbeLineProgress,
    setProbeStreak,
    siteOrigin,
    speedImpact.bars,
    speedImpact.branchDurationMultiplier,
    stopAllMotion,
    triggerStationHit,
  ]);

  // Dismiss pinned station details on Escape or outside click.
  useEffect(() => {
    if (!pinnedStation) {
      return;
    }

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setPinnedStation(null);
      }
    };

    const handlePointerDown = (event: PointerEvent) => {
      const container = containerRef.current;
      if (container && event.target instanceof Node && !container.contains(event.target)) {
        setPinnedStation(null);
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    window.addEventListener("pointerdown", handlePointerDown);

    return () => {
      window.removeEventListener("keydown", handleKeyDown);
      window.removeEventListener("pointerdown", handlePointerDown);
    };
  }, [pinnedStation]);

  useEffect(() => {
    return () => {
      clearTimeout(hoverCloseTimerRef.current);
      clearTimeout(hitResetTimerRef.current);
    };
  }, []);

  const clearHoverTimer = () => {
    clearTimeout(hoverCloseTimerRef.current);
  };

  const scheduleHoverClear = () => {
    clearTimeout(hoverCloseTimerRef.current);
    hoverCloseTimerRef.current = setTimeout(() => {
      setHoveredStation(null);
    }, HOVER_CLOSE_DELAY_MS);
  };

  const handleStationEnter = (id: StationId) => {
    if (disabled) {
      return;
    }

    clearHoverTimer();
    setHoveredStation(id);
  };

  const handleStationLeave = () => {
    scheduleHoverClear();
  };

  const handleStationClick = (id: StationId) => {
    if (disabled) {
      return;
    }

    setPinnedStation((current) => {
      if (current === id) {
        return null;
      }

      return id;
    });
  };

  const handleStationFocus = (id: StationId) => {
    if (disabled) {
      return;
    }

    setFocusedStation(id);
  };

  const handleStationBlur = () => {
    setFocusedStation(null);
  };

  const entryPathD = cubicToSvgPath(geometry.entryPath);
  const proxyPathD = cubicToSvgPath(geometry.proxyPath);
  const directPathD = cubicToSvgPath(geometry.directPath);
  const fullSettledPathD = routesDirect
    ? `${entryPathD} ${directPathD.replace(/^M [^ ]+ [^ ]+/, "")}`
    : `${entryPathD} ${proxyPathD.replace(/^M [^ ]+ [^ ]+/, "")}`;

  const probeUpStart = { x: geometry.probeStart.x - probeOffset.dx, y: geometry.probeStart.y - probeOffset.dy };
  const probeUpEnd = { x: geometry.probeEnd.x - probeOffset.dx, y: geometry.probeEnd.y - probeOffset.dy };
  const probeDownStart = { x: geometry.probeEnd.x + probeOffset.dx, y: geometry.probeEnd.y + probeOffset.dy };
  const probeDownEnd = { x: geometry.probeStart.x + probeOffset.dx, y: geometry.probeStart.y + probeOffset.dy };

  const isRouteDecided =
    phase === "settled" || phase === "to-dest" || phase === "gate-beat" || activeDnsStageIndex === 1 || !resolvesByIp;
  const isDirectActive = routesDirect && isRouteDecided;
  const isProxyActive = !routesDirect && isRouteDecided;
  const isDnsEngaged = usesLocalDns && phase !== "to-gate";
  const destCenter = routesDirect ? geometry.direct : geometry.proxy;
  const hubAccent = isDirectActive ? "var(--dns-direct)" : isProxyActive ? "var(--dns-proxy)" : activeRouteAccent;
  const packetAccent = isDirectActive ? "var(--dns-direct)" : isProxyActive ? "var(--dns-proxy)" : activeRouteAccent;
  const showConfirmationWave = confirmWaveKey > 0 && phase === "settled" && !disabled && !prefersReducedMotion;

  const proxyStationTone: Exclude<VisualTone, "neutral"> =
    !routesDirect && isProxyActive && speedImpact.tone === "caution" ? "caution" : "proxy";
  const directStationTone: Exclude<VisualTone, "neutral"> =
    routesDirect && isDirectActive && speedImpact.tone === "caution"
      ? "caution"
      : routesDirect && isDirectActive && speedImpact.tone === "leak"
        ? "leak"
        : "direct";

  const proxyCardSublabel = !routesDirect
    ? isProxyActive
      ? speedImpact.exitSublabel
      : "待分流判定"
    : "未走此路";
  const directCardSublabel = routesDirect
    ? isDirectActive
      ? speedImpact.exitSublabel
      : "待分流判定"
    : "未走此路";

  const displayedGateSuffix = resolvesByIp && !gateEvaluated ? "· 判定中" : scene.gateChipSuffix;

  const stage1 = dnsStages[0] ?? null;
  const stage2 = dnsStages[1] ?? null;
  const stage1Pos = hasTwoStageDns ? geometry.ipTagStage1Pos : geometry.ipTagPos;
  const stage2Pos = geometry.ipTagStage2Pos;

  const activeStationId = disabled ? null : (pinnedStation ?? hoveredStation ?? focusedStation);
  const activeStation = activeStationId ? scene.stations[activeStationId] : null;

  let activeStationTone: VisualTone = "neutral";
  if (activeStationId === "dns") {
    activeStationTone = usesLocalDns ? localDnsTone : "neutral";
  } else if (activeStationId === "proxy") {
    if (!routesDirect) {
      activeStationTone = speedImpact.tone === "caution" ? "caution" : speedImpact.tone === "leak" ? "leak" : "proxy";
    }
  } else if (activeStationId === "direct") {
    if (routesDirect) {
      activeStationTone = speedImpact.tone === "caution" ? "caution" : speedImpact.tone === "leak" ? "leak" : "direct";
    }
  } else if (activeStationId === "gate") {
    activeStationTone = routesDirect ? "direct" : "proxy";
  }

  return (
    <section
      ref={containerRef}
      aria-label="DNS 策略路径演示"
      aria-describedby={resultId}
      aria-disabled={disabled || undefined}
      className={cn("relative mt-7 min-w-0 sm:mt-8", disabled && "opacity-55")}
    >
      {/* Whisper-soft feathered hairline separating config controls from the live visualizer */}
      <div
        className="pointer-events-none mb-6 h-px w-full bg-gradient-to-r from-transparent via-border/75 to-transparent sm:mb-7"
        aria-hidden="true"
      />

      <div className="dns-stage-bay relative">
        {/* Soft radial focal tint spreading smoothly across the stage without hard rectangular edges */}
        <div
          className="pointer-events-none absolute -inset-x-5 -top-10 -bottom-6 overflow-hidden rounded-2xl sm:-inset-x-6"
          aria-hidden="true"
        >
          <div className="dns-stage-ambient" data-layer="proxy" style={{ opacity: isProxyActive ? 1 : 0 }} />
          <div className="dns-stage-ambient" data-layer="direct" style={{ opacity: isDirectActive ? 1 : 0 }} />
          <div
            className="dns-stage-ambient"
            data-layer="dns-direct"
            style={{ opacity: isDnsEngaged && displayedDnsTone === "direct" ? 1 : 0 }}
          />
          <div
            className="dns-stage-ambient"
            data-layer="dns-caution"
            style={{ opacity: isDnsEngaged && displayedDnsTone === "caution" ? 1 : 0 }}
          />
          <div
            className="dns-stage-ambient"
            data-layer="dns-leak"
            style={{ opacity: isDnsEngaged && displayedDnsTone === "leak" ? 1 : 0 }}
          />
        </div>

        {/* Stage top bar: mechanism cue, animation-only site & fallback switches, and replay button */}
        <div className="relative z-10 flex flex-wrap items-center justify-between gap-2 pb-4 sm:pb-5">
          <div
            className="inline-flex min-w-0 items-center gap-2 rounded-full border border-border/75 bg-card/90 px-2.5 py-1 text-xs font-medium text-foreground shadow-2xs"
            aria-live="polite"
          >
            <span
              className="size-2 shrink-0 rounded-full motion-safe:transition-colors"
              style={{ backgroundColor: toneToCssVar(displayedMechanismTone) }}
              aria-hidden="true"
            />
            <span className="truncate">{displayedMechanismCue}</span>
          </div>

          <div className="ms-auto flex flex-wrap items-center gap-1.5">
            <div
              role="radiogroup"
              aria-label="演示网站属性（仅动画演示）"
              title="仅用于动画演示国内或海外小众网站，不影响正式配置"
              className="inline-flex items-center gap-0.5 rounded-lg border border-border/75 bg-card/85 p-0.5 text-[11px]"
            >
              <span className="px-1.5 text-muted-foreground select-none">站点</span>
              {siteOriginOptions.map((option) => {
                const selected = siteOrigin === option.value;
                return (
                  <button
                    key={option.value}
                    type="button"
                    role="radio"
                    aria-checked={selected}
                    disabled={disabled}
                    onClick={() => {
                      if (siteOrigin !== option.value) {
                        setSiteOrigin(option.value);
                      }
                    }}
                    className={cn(
                      "rounded-md px-2 py-0.5 font-medium whitespace-nowrap motion-safe:transition-colors focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-ring",
                      selected
                        ? "bg-secondary text-foreground shadow-2xs"
                        : "text-muted-foreground hover:text-foreground",
                    )}
                  >
                    {option.label}
                  </button>
                );
              })}
            </div>

            <div
              role="radiogroup"
              aria-label="演示兜底出口（仅动画演示）"
              title="仅用于动画演示 🐟 漏网之鱼 出口，不影响正式配置"
              className="inline-flex items-center gap-0.5 rounded-lg border border-border/75 bg-card/85 p-0.5 text-[11px]"
            >
              <span className="px-1.5 text-muted-foreground select-none">兜底</span>
              {fallbackExitOptions.map((option) => {
                const selected = fallbackExit === option.value;
                return (
                  <button
                    key={option.value}
                    type="button"
                    role="radio"
                    aria-checked={selected}
                    disabled={disabled}
                    onClick={() => {
                      if (fallbackExit !== option.value) {
                        setFallbackExit(option.value);
                      }
                    }}
                    className={cn(
                      "rounded-md px-2 py-0.5 font-medium whitespace-nowrap motion-safe:transition-colors focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-ring",
                      selected
                        ? "bg-secondary text-foreground shadow-2xs"
                        : "text-muted-foreground hover:text-foreground",
                    )}
                  >
                    {option.label}
                  </button>
                );
              })}
            </div>

            <Button
              type="button"
              variant="ghost"
              size="icon"
              disabled={disabled}
              aria-label="重播路径动画"
              title="重播路径动画"
              className="size-7 shrink-0 rounded-lg text-muted-foreground hover:text-foreground"
              onClick={() => {
                setReplayCount((count) => {
                  return count + 1;
                });
              }}
            >
              <RotateCcw className="size-3.5" aria-hidden="true" />
            </Button>
          </div>
        </div>

        {/* Optical Stage (capped at 640px wide so SVG coordinates stay 1:1 with HTML station pills) */}
        <div ref={stageRef} className="relative z-10 w-full px-1 py-4 sm:px-2 sm:py-6">
          <div
            className="relative mx-auto w-full select-none"
            style={{
              maxWidth: isCompact ? "340px" : "640px",
              aspectRatio: `${geometry.width} / ${geometry.height}`,
            }}
          >
            <svg
              viewBox={`0 0 ${geometry.width} ${geometry.height}`}
              className="pointer-events-none block size-full overflow-visible"
              aria-hidden="true"
            >
              <defs>
                {/* Vivid unblurred comet trail gradient aligned along the moving curve tangent */}
                <linearGradient id={cometGradId} ref={cometGradRef} gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="1" y2="0">
                  <stop offset="0%" stopColor={packetAccent} stopOpacity="0" />
                  <stop offset="52%" stopColor={packetAccent} stopOpacity="0.48" />
                  <stop offset="100%" stopColor={packetAccent} stopOpacity="0.95" />
                </linearGradient>

                {/* Crisp white inner photon filament riding inside the comet head */}
                <linearGradient
                  id={cometFilamentGradId}
                  ref={cometFilamentGradRef}
                  gradientUnits="userSpaceOnUse"
                  x1="0"
                  y1="0"
                  x2="1"
                  y2="0"
                >
                  <stop offset="0%" stopColor="var(--white)" stopOpacity="0" />
                  <stop offset="100%" stopColor="var(--white)" stopOpacity="0.82" />
                </linearGradient>
              </defs>

              {/* Short stub leads stopping cleanly at pill borders */}
              <line
                x1={isCompact ? geometry.site.x : geometry.entryPath.p0.x - 10}
                y1={isCompact ? geometry.entryPath.p0.y - 10 : geometry.site.y}
                x2={geometry.entryPath.p0.x}
                y2={geometry.entryPath.p0.y}
                stroke={activeRouteAccent}
                strokeWidth={2.5}
                opacity={0.92}
              />
              <line
                x1={geometry.proxyPath.p3.x}
                y1={geometry.proxyPath.p3.y}
                x2={isCompact ? geometry.proxyPath.p3.x : geometry.proxyPath.p3.x + 8}
                y2={isCompact ? geometry.proxyPath.p3.y + 8 : geometry.proxyPath.p3.y}
                stroke={isProxyActive ? "var(--dns-proxy)" : "var(--dns-track-idle)"}
                strokeWidth={isProxyActive ? 2.5 : 2}
                strokeDasharray={isProxyActive ? undefined : "4 5"}
              />
              <line
                x1={geometry.directPath.p3.x}
                y1={geometry.directPath.p3.y}
                x2={isCompact ? geometry.directPath.p3.x : geometry.directPath.p3.x + 8}
                y2={isCompact ? geometry.directPath.p3.y + 8 : geometry.directPath.p3.y}
                stroke={isDirectActive ? "var(--dns-direct)" : "var(--dns-track-idle)"}
                strokeWidth={isDirectActive ? 2.5 : 2}
                strokeDasharray={isDirectActive ? undefined : "4 5"}
              />

              {/* Base dormant rail guides */}
              <path d={entryPathD} fill="none" stroke="var(--dns-track-idle)" strokeWidth={2.25} strokeLinecap="round" />
              <path
                d={proxyPathD}
                fill="none"
                stroke="var(--dns-track-idle)"
                strokeWidth={2}
                strokeDasharray="4 5"
                strokeLinecap="round"
              />
              <path
                d={directPathD}
                fill="none"
                stroke="var(--dns-track-idle)"
                strokeWidth={2}
                strokeDasharray="4 5"
                strokeLinecap="round"
              />

              {/* Dormant DNS probe shaft */}
              <line
                x1={geometry.probeStart.x}
                y1={geometry.probeStart.y}
                x2={geometry.probeEnd.x}
                y2={geometry.probeEnd.y}
                stroke="var(--dns-track-idle)"
                strokeWidth={1.75}
                strokeDasharray="3 5"
                strokeLinecap="round"
                opacity={usesLocalDns ? 0.22 : 0.9}
              />

              {/* Bypass cut mark when local DNS is completely skipped */}
              {!usesLocalDns && (
                <g
                  transform={`translate(${(geometry.probeStart.x + geometry.probeEnd.x) / 2}, ${(geometry.probeStart.y + geometry.probeEnd.y) / 2})`}
                >
                  <circle r={9} fill="var(--card)" stroke="var(--border)" strokeWidth={1.25} />
                  <path
                    d="M -3.2 -3.2 L 3.2 3.2 M 3.2 -3.2 L -3.2 3.2"
                    stroke="var(--muted-foreground)"
                    strokeWidth={1.5}
                    strokeLinecap="round"
                  />
                </g>
              )}

              {/* Unblurred crisp outer optical rail casing (gives depth without fuzzy neon bloom) */}
              <g style={{ opacity: "var(--dns-casing-opacity)" }}>
                <path
                  ref={entryCasingRef}
                  d={entryPathD}
                  fill="none"
                  stroke={activeRouteAccent}
                  strokeWidth={6}
                  strokeLinecap="round"
                />
                <path
                  ref={proxyCasingRef}
                  d={proxyPathD}
                  fill="none"
                  stroke="var(--dns-proxy)"
                  strokeWidth={6}
                  strokeLinecap="round"
                />
                <path
                  ref={directCasingRef}
                  d={directPathD}
                  fill="none"
                  stroke="var(--dns-direct)"
                  strokeWidth={6}
                  strokeLinecap="round"
                />
              </g>

              {/* Crisp DrawSVG-style progressive core rails */}
              <path
                ref={entryCoreRef}
                d={entryPathD}
                fill="none"
                stroke={activeRouteAccent}
                strokeWidth={2.6}
                strokeLinecap="round"
              />
              <path
                ref={proxyCoreRef}
                d={proxyPathD}
                fill="none"
                stroke="var(--dns-proxy)"
                strokeWidth={2.75}
                strokeLinecap="round"
              />
              <path
                ref={directCoreRef}
                d={directPathD}
                fill="none"
                stroke="var(--dns-direct)"
                strokeWidth={2.75}
                strokeLinecap="round"
              />

              {/* Single crisp confirmation light wave sweeping once across the active rail upon docking */}
              {showConfirmationWave && (
                <path
                  key={confirmWaveKey}
                  d={fullSettledPathD}
                  fill="none"
                  stroke="var(--white)"
                  strokeWidth={1.9}
                  strokeLinecap="round"
                  className="dns-rail-confirmation"
                />
              )}

              {/* Active dual-track DNS probe lines (query up + IP answer down) */}
              <line
                ref={probeUpCoreRef}
                x1={probeUpStart.x}
                y1={probeUpStart.y}
                x2={usesLocalDns ? probeUpEnd.x : probeUpStart.x}
                y2={usesLocalDns ? probeUpEnd.y : probeUpStart.y}
                stroke={dnsAccent}
                strokeWidth={2.35}
                strokeLinecap="round"
                opacity={usesLocalDns ? 0.95 : 0}
              />
              <line
                ref={probeDownCoreRef}
                x1={probeDownStart.x}
                y1={probeDownStart.y}
                x2={usesLocalDns ? probeDownEnd.x : probeDownStart.x}
                y2={usesLocalDns ? probeDownEnd.y : probeDownStart.y}
                stroke={dnsAccent}
                strokeWidth={1.75}
                strokeDasharray="3 3"
                strokeLinecap="round"
                opacity={usesLocalDns ? 0.78 : 0}
              />

              {/* Crisp trailing photon streak behind the vertical DNS probe bead */}
              <line
                ref={probeStreakRef}
                x1={probeUpStart.x}
                y1={probeUpStart.y}
                x2={probeUpStart.x}
                y2={probeUpStart.y}
                stroke={dnsAccent}
                strokeWidth={3.6}
                strokeLinecap="round"
                opacity={0}
              />

              {/* Directional chevron ticks showing round-trip query & answer once resolved */}
              {usesLocalDns && (
                <m.g style={{ opacity: hasTwoStageDns && activeDnsStageIndex === 1 ? ipStamp2Scale : ipStamp1Scale }}>
                  {isCompact ? (
                    <>
                      <path
                        d={`M ${geometry.probeEnd.x - 10} ${geometry.probeEnd.y - 7.5} L ${geometry.probeEnd.x - 6} ${geometry.probeEnd.y - 4} L ${geometry.probeEnd.x - 10} ${geometry.probeEnd.y - 0.5}`}
                        fill="none"
                        stroke={dnsAccent}
                        strokeWidth={1.5}
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      />
                      <path
                        d={`M ${geometry.probeStart.x + 10} ${geometry.probeStart.y + 0.5} L ${geometry.probeStart.x + 6} ${geometry.probeStart.y + 4} L ${geometry.probeStart.x + 10} ${geometry.probeStart.y + 7.5}`}
                        fill="none"
                        stroke={dnsAccent}
                        strokeWidth={1.5}
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      />
                    </>
                  ) : (
                    <>
                      <path
                        d={`M ${geometry.probeEnd.x - 7.5} ${geometry.probeEnd.y + 10} L ${geometry.probeEnd.x - 4} ${geometry.probeEnd.y + 6} L ${geometry.probeEnd.x - 0.5} ${geometry.probeEnd.y + 10}`}
                        fill="none"
                        stroke={dnsAccent}
                        strokeWidth={1.5}
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      />
                      <path
                        d={`M ${geometry.probeStart.x + 0.5} ${geometry.probeStart.y - 10} L ${geometry.probeStart.x + 4} ${geometry.probeStart.y - 6} L ${geometry.probeStart.x + 7.5} ${geometry.probeStart.y - 10}`}
                        fill="none"
                        stroke={dnsAccent}
                        strokeWidth={1.5}
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      />
                    </>
                  )}
                </m.g>
              )}

              {/* Razor-sharp dual-filament curved comet tail (zero Gaussian blur) */}
              <path
                ref={cometTailRef}
                d=""
                fill="none"
                stroke={`url(#${cometGradId})`}
                strokeWidth={4}
                strokeLinecap="round"
                opacity={0}
              />
              <path
                ref={cometFilamentRef}
                d=""
                fill="none"
                stroke={`url(#${cometFilamentGradId})`}
                strokeWidth={1.5}
                strokeLinecap="round"
                opacity={0}
              />

              {/* DNS query/answer traveling photon bead */}
              <m.g style={{ x: probeBeaconX, y: probeBeaconY, opacity: probeBeaconOpacity }}>
                <circle r={7} fill={dnsAccent} opacity={0.2} />
                <circle r={3.8} fill={dnsAccent} />
                <circle r={1.4} fill="var(--white)" />
              </m.g>

              {/* Expanding hub radar ping when each DNS stage returns */}
              <g transform={`translate(${geometry.gate.x} ${geometry.gate.y})`}>
                <m.circle
                  r={11}
                  fill="none"
                  stroke={dnsAccent}
                  strokeWidth={1.6}
                  style={{ scale: hubRingScale, opacity: hubRingOpacity }}
                />
              </g>

              {/* DNS Tower confirmation ripple */}
              <g transform={`translate(${geometry.dns.x} ${geometry.dns.y})`}>
                <m.circle
                  r={25}
                  fill="none"
                  stroke={dnsAccent}
                  strokeWidth={1.7}
                  style={{ scale: dnsPulseScale, opacity: dnsPulseOpacity }}
                />
              </g>

              {/* Concentric dual destination arrival ripples */}
              <g transform={`translate(${destCenter.x} ${destCenter.y})`}>
                <m.circle
                  r={27}
                  fill="none"
                  stroke={activeRouteAccent}
                  strokeWidth={1.7}
                  style={{ scale: destPulseScale, opacity: destPulseOpacity }}
                />
                <m.circle
                  r={22}
                  fill="none"
                  stroke={activeRouteAccent}
                  strokeWidth={1.2}
                  style={{ scale: destPulseInnerScale, opacity: destPulseInnerOpacity }}
                />
              </g>

              {/* Hairline connector from junction hub to GEOIP,CN chip */}
              {!isCompact && (
                <line
                  x1={geometry.gate.x}
                  y1={geometry.gate.y + 8}
                  x2={geometry.gateLabel.x}
                  y2={geometry.gateLabel.y - 14}
                  stroke="var(--border)"
                  strokeWidth={1.25}
                />
              )}

              {/* Clean single branching junction hub */}
              <circle
                cx={geometry.gate.x}
                cy={geometry.gate.y}
                r={6.5}
                fill="var(--card)"
                stroke={hubAccent}
                strokeWidth={2.25}
              />
              <circle cx={geometry.gate.x} cy={geometry.gate.y} r={2.3} fill={hubAccent} />

              {/* Stage 1 IP stamp badge (left of probe shaft in two-stage desktop mode, right in single-stage) */}
              {stage1 && (
                <g transform={`translate(${stage1Pos.x} ${stage1Pos.y})`}>
                  <m.g style={{ scale: ipStamp1Scale, opacity: ipStamp1Scale }}>
                    <rect
                      x={-stage1.ipTagWidth / 2}
                      y={-10}
                      width={stage1.ipTagWidth}
                      height={20}
                      rx={10}
                      fill="var(--card)"
                      stroke={toneToCssVar(stage1.tone)}
                      strokeWidth={1.35}
                    />
                    <text
                      x={0}
                      y={3.5}
                      textAnchor="middle"
                      fill="var(--foreground)"
                      fontSize={10}
                      fontWeight={600}
                      fontFamily="ui-monospace, SFMono-Regular, Menlo, monospace"
                    >
                      {stage1.ipTagText}
                    </text>
                  </m.g>
                </g>
              )}

              {/* Stage 2 IP stamp badge (right of probe shaft on desktop, below stage 1 on compact mobile) */}
              {stage2 && (
                <g transform={`translate(${stage2Pos.x} ${stage2Pos.y})`}>
                  <m.g style={{ scale: ipStamp2Scale, opacity: ipStamp2Scale }}>
                    <rect
                      x={-stage2.ipTagWidth / 2}
                      y={-10}
                      width={stage2.ipTagWidth}
                      height={20}
                      rx={10}
                      fill="var(--card)"
                      stroke={toneToCssVar(stage2.tone)}
                      strokeWidth={1.35}
                    />
                    <text
                      x={0}
                      y={3.5}
                      textAnchor="middle"
                      fill="var(--foreground)"
                      fontSize={10}
                      fontWeight={600}
                      fontFamily="ui-monospace, SFMono-Regular, Menlo, monospace"
                    >
                      {stage2.ipTagText}
                    </text>
                  </m.g>
                </g>
              )}

              {/* Crisp Luminous Packet Core / Docked Marker */}
              <m.g style={{ x: packetX, y: packetY, opacity: packetOpacity, scale: packetScale }}>
                <circle r={10.5} fill={packetAccent} opacity={0.18} />
                <circle r={6} fill="var(--card)" stroke={packetAccent} strokeWidth={2.5} />
                <circle r={2.6} fill={packetAccent} />
                <circle r={1} fill="var(--white)" opacity={0.92} />
              </m.g>
            </svg>

            {/* Interactive HTML Station Nodes (full keyboard, hover, and click support) */}
            {/* 1. Origin Website Node */}
            <button
              type="button"
              disabled={disabled}
              data-tone="neutral"
              data-active="true"
              data-hit={hitStation === "site"}
              data-inspected={activeStationId === "site"}
              aria-expanded={activeStationId === "site"}
              aria-controls={activeStationId === "site" ? detailRegionId : undefined}
              onPointerEnter={() => {
                handleStationEnter("site");
              }}
              onPointerLeave={handleStationLeave}
              onFocus={() => {
                handleStationFocus("site");
              }}
              onBlur={handleStationBlur}
              onClick={() => {
                handleStationClick("site");
              }}
              style={{
                left: toPercent(geometry.site.x, geometry.width),
                top: toPercent(geometry.site.y, geometry.height),
              }}
              className="dns-station-button absolute z-10 flex -translate-x-1/2 -translate-y-1/2 items-center gap-2 rounded-xl border border-border bg-card px-2.5 py-2 text-left shadow-2xs focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
            >
              {siteOrigin === "domestic" ? (
                <MapPin className="size-4 shrink-0 text-primary" aria-hidden="true" />
              ) : (
                <Globe className="size-4 shrink-0" style={{ color: "var(--dns-proxy)" }} aria-hidden="true" />
              )}
              <span className="min-w-0 leading-tight">
                <span className="block font-mono text-xs font-semibold text-foreground">{scene.siteDomain}</span>
                <span className="block text-[11px] whitespace-nowrap text-muted-foreground">{scene.siteSublabel}</span>
              </span>
            </button>

            {/* 2. Local DNS Tower */}
            <button
              type="button"
              disabled={disabled}
              data-tone={displayedDnsTone}
              data-active={isDnsEngaged}
              data-hit={hitStation === "dns"}
              data-inspected={activeStationId === "dns"}
              aria-expanded={activeStationId === "dns"}
              aria-controls={activeStationId === "dns" ? detailRegionId : undefined}
              onPointerEnter={() => {
                handleStationEnter("dns");
              }}
              onPointerLeave={handleStationLeave}
              onFocus={() => {
                handleStationFocus("dns");
              }}
              onBlur={handleStationBlur}
              onClick={() => {
                handleStationClick("dns");
              }}
              style={{
                left: toPercent(geometry.dns.x, geometry.width),
                top: toPercent(geometry.dns.y, geometry.height),
              }}
              className={cn(
                "dns-station-button absolute z-10 flex -translate-x-1/2 -translate-y-1/2 items-center gap-2 rounded-xl border border-border bg-card px-2.5 py-2 text-left shadow-2xs focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring",
                !usesLocalDns && "opacity-65 hover:opacity-100 focus-visible:opacity-100",
              )}
            >
              {displayedDnsTone === "direct" ? (
                <ShieldCheck
                  className="size-4 shrink-0"
                  style={{ color: isDnsEngaged ? dnsAccent : "var(--muted-foreground)" }}
                  aria-hidden="true"
                />
              ) : (
                <TriangleAlert
                  className="size-4 shrink-0"
                  style={{ color: isDnsEngaged ? dnsAccent : "var(--muted-foreground)" }}
                  aria-hidden="true"
                />
              )}
              <span className="min-w-0 leading-tight">
                <span className="flex items-center gap-1.5 text-xs font-semibold whitespace-nowrap text-foreground">
                  <span>{displayedDnsLabel}</span>
                  {displayedStepBadge && (
                    <span
                      data-tone={displayedDnsTone}
                      className="dns-stage-step-pill inline-flex items-center rounded px-1 py-px font-mono text-[10px] leading-none font-semibold"
                    >
                      {displayedStepBadge}
                    </span>
                  )}
                </span>
                <span className="block text-[11px] whitespace-nowrap text-muted-foreground">
                  {displayedDnsSublabel}
                </span>
              </span>
            </button>

            {/* 3. GEOIP,CN Rule Gate Chip */}
            <button
              type="button"
              disabled={disabled}
              data-tone={isDirectActive ? "direct" : "proxy"}
              data-active={gateEvaluated}
              data-hit={hitStation === "gate"}
              data-inspected={activeStationId === "gate"}
              aria-expanded={activeStationId === "gate"}
              aria-controls={activeStationId === "gate" ? detailRegionId : undefined}
              onPointerEnter={() => {
                handleStationEnter("gate");
              }}
              onPointerLeave={handleStationLeave}
              onFocus={() => {
                handleStationFocus("gate");
              }}
              onBlur={handleStationBlur}
              onClick={() => {
                handleStationClick("gate");
              }}
              style={{
                left: toPercent(geometry.gateLabel.x, geometry.width),
                top: toPercent(geometry.gateLabel.y, geometry.height),
              }}
              className={cn(
                "dns-station-button absolute z-10 -translate-x-1/2 -translate-y-1/2 rounded-full border border-border bg-card px-2.5 py-1 text-[11px] font-medium whitespace-nowrap text-foreground shadow-2xs focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring",
                isCompact && "px-1.5 py-1 text-[10px]",
              )}
            >
              <span className="font-mono">GEOIP,CN</span>
              {!isCompact && <span className="ms-1 text-muted-foreground">{displayedGateSuffix}</span>}
            </button>

            {/* 4. Proxy Exit Station */}
            <button
              type="button"
              disabled={disabled}
              data-tone={proxyStationTone}
              data-active={isProxyActive}
              data-hit={hitStation === "proxy"}
              data-inspected={activeStationId === "proxy"}
              aria-expanded={activeStationId === "proxy"}
              aria-controls={activeStationId === "proxy" ? detailRegionId : undefined}
              onPointerEnter={() => {
                handleStationEnter("proxy");
              }}
              onPointerLeave={handleStationLeave}
              onFocus={() => {
                handleStationFocus("proxy");
              }}
              onBlur={handleStationBlur}
              onClick={() => {
                handleStationClick("proxy");
              }}
              style={{
                left: toPercent(geometry.proxy.x, geometry.width),
                top: toPercent(geometry.proxy.y, geometry.height),
              }}
              className={cn(
                "dns-station-button absolute z-10 flex -translate-x-1/2 -translate-y-1/2 items-center gap-2 rounded-xl border border-border bg-card px-2.5 py-2 text-left shadow-2xs focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring",
                !isProxyActive && "opacity-55 hover:opacity-100 focus-visible:opacity-100",
              )}
            >
              <Waypoints
                className="size-4 shrink-0"
                style={{ color: isProxyActive ? toneToCssVar(proxyStationTone) : "var(--muted-foreground)" }}
                aria-hidden="true"
              />
              <span className="min-w-0 leading-tight">
                <span className="block text-xs font-semibold whitespace-nowrap text-foreground">代理出口</span>
                <span className="block text-[11px] whitespace-nowrap text-muted-foreground">{proxyCardSublabel}</span>
              </span>
            </button>

            {/* 5. Direct Exit Station */}
            <button
              type="button"
              disabled={disabled}
              data-tone={directStationTone}
              data-active={isDirectActive}
              data-hit={hitStation === "direct"}
              data-inspected={activeStationId === "direct"}
              aria-expanded={activeStationId === "direct"}
              aria-controls={activeStationId === "direct" ? detailRegionId : undefined}
              onPointerEnter={() => {
                handleStationEnter("direct");
              }}
              onPointerLeave={handleStationLeave}
              onFocus={() => {
                handleStationFocus("direct");
              }}
              onBlur={handleStationBlur}
              onClick={() => {
                handleStationClick("direct");
              }}
              style={{
                left: toPercent(geometry.direct.x, geometry.width),
                top: toPercent(geometry.direct.y, geometry.height),
              }}
              className={cn(
                "dns-station-button absolute z-10 flex -translate-x-1/2 -translate-y-1/2 items-center gap-2 rounded-xl border border-border bg-card px-2.5 py-2 text-left shadow-2xs focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring",
                !isDirectActive && "opacity-55 hover:opacity-100 focus-visible:opacity-100",
              )}
            >
              <Server
                className="size-4 shrink-0"
                style={{ color: isDirectActive ? toneToCssVar(directStationTone) : "var(--muted-foreground)" }}
                aria-hidden="true"
              />
              <span className="min-w-0 leading-tight">
                <span className="block text-xs font-semibold whitespace-nowrap text-foreground">直连出口</span>
                <span className="block text-[11px] whitespace-nowrap text-muted-foreground">{directCardSublabel}</span>
              </span>
            </button>
          </div>
        </div>

        {/* Single-sentence outcome bar with speed & quality indicator */}
        <div className="relative z-10 mt-3 flex flex-wrap items-center justify-between gap-2.5 pt-3.5 pb-2 sm:mt-4 sm:pt-4 sm:pb-2.5">
          <div className="flex min-w-0 flex-1 items-start gap-2 sm:items-center">
            <ArrowRight
              className="mt-0.5 size-3.5 shrink-0 sm:mt-0"
              style={{ color: activeRouteAccent }}
              aria-hidden="true"
            />
            <p
              id={resultId}
              className="min-w-0 text-xs leading-relaxed font-medium text-foreground sm:text-[13px]"
              aria-live="polite"
            >
              {scene.resultSentence}
            </p>
          </div>

          <SpeedQualityBadge speedImpact={speedImpact} exposed={scene.exposedToDomesticDns} />
        </div>
      </div>

      {/* Floating ticket-style station detail inspector feeding top-to-bottom from the stage edge */}
      <AnimatePresence>
        {activeStation && (
          <m.div
            key="ticket-chute"
            initial="closed"
            animate="open"
            exit="closed"
            variants={{
              closed: { transition: { duration: prefersReducedMotion ? 0.14 : 0.24 } },
              open: {},
            }}
            className="pointer-events-none absolute inset-x-[-14px] top-full z-30 overflow-hidden px-[14px] pt-2.5 pb-8"
            onPointerEnter={clearHoverTimer}
            onPointerLeave={handleStationLeave}
          >
            <m.div
              id={detailRegionId}
              role="region"
              aria-label={`${activeStation.title} 详情`}
              variants={
                prefersReducedMotion
                  ? {
                      closed: { opacity: 0 },
                      open: { opacity: 1 },
                    }
                  : {
                      closed: {
                        y: "-104%",
                        opacity: 0,
                        transition: {
                          y: { duration: 0.22, ease: [0.4, 0, 1, 1] },
                          opacity: { duration: 0.16, ease: "easeIn" },
                        },
                      },
                      open: {
                        y: "0%",
                        opacity: 1,
                        transition: {
                          y: { duration: 0.36, ease: [0.16, 1, 0.3, 1] },
                          opacity: { duration: 0.18, ease: "easeOut" },
                        },
                      },
                    }
              }
              className="dns-ticket-wrapper pointer-events-auto text-popover-foreground will-change-transform"
            >
              {/* Inner keyed wrapper gives a crisp feed nudge when gliding directly from one station to another */}
              <m.div
                key={`${activeStation.id}-${siteOrigin}-${fallbackExit}`}
                initial={prefersReducedMotion ? { opacity: 0.9 } : { y: -8, opacity: 0.65 }}
                animate={{ y: 0, opacity: 1 }}
                transition={{ duration: prefersReducedMotion ? 0.12 : 0.2, ease: [0.16, 1, 0.3, 1] }}
              >
                {/* Upper ticket head: title, stamped status badge, and mechanism summary */}
                <div className="rounded-t-xl border border-b-0 border-border bg-popover px-4 pt-3 pb-2">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex min-w-0 flex-wrap items-center gap-2">
                      <h3 className="text-xs font-semibold tracking-tight text-foreground sm:text-sm">
                        {activeStation.title}
                      </h3>
                      <m.span
                        key={`${activeStation.id}-${activeStation.badge}`}
                        data-tone={activeStationTone}
                        initial={
                          prefersReducedMotion
                            ? { opacity: 0 }
                            : { scale: 1.32, rotate: -6, opacity: 0 }
                        }
                        animate={
                          prefersReducedMotion
                            ? { opacity: 1 }
                            : { scale: 1, rotate: -1.2, opacity: 1 }
                        }
                        transition={
                          prefersReducedMotion
                            ? { duration: 0.12 }
                            : {
                                type: "spring",
                                duration: 0.26,
                                bounce: 0.2,
                                delay: 0.18,
                              }
                        }
                        className="dns-ticket-stamp inline-flex items-center rounded-md px-2 py-0.5 text-[11px] leading-none font-semibold tracking-wide"
                      >
                        {activeStation.badge}
                      </m.span>
                    </div>
                    {pinnedStation && (
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        aria-label="关闭节点详情"
                        className="-mt-1 -me-1.5 size-6 shrink-0 rounded-md text-muted-foreground hover:text-foreground"
                        onClick={() => {
                          setPinnedStation(null);
                        }}
                      >
                        <X className="size-3.5" aria-hidden="true" />
                      </Button>
                    )}
                  </div>
                  <p className="mt-1.5 text-xs leading-relaxed text-muted-foreground">{activeStation.summary}</p>
                </div>

                {/* Perforated tear seam with genuine transparent semicircular side notches */}
                <div
                  className="dns-ticket-seam relative -my-px flex h-4 items-center overflow-hidden bg-popover"
                  aria-hidden="true"
                >
                  <span className="pointer-events-none absolute top-0 -left-2 size-4 rounded-full border border-border" />
                  <span className="pointer-events-none absolute top-0 -right-2 size-4 rounded-full border border-border" />
                  <span className="mx-3.5 block w-full border-t border-dashed border-border" />
                </div>

                {/* Lower ticket stub: config lines revealed top-to-bottom */}
                <div className="rounded-b-xl border border-t-0 border-border bg-popover px-4 pt-2 pb-3.5">
                  <dl className="grid gap-1.5 text-xs">
                    {activeStation.rows.map((row, index) => {
                      return (
                        <m.div
                          key={row.label}
                          initial={prefersReducedMotion ? false : { y: -4, opacity: 0 }}
                          animate={{ y: 0, opacity: 1 }}
                          transition={{
                            duration: prefersReducedMotion ? 0 : 0.18,
                            delay: prefersReducedMotion ? 0 : 0.08 + index * 0.035,
                            ease: [0.16, 1, 0.3, 1],
                          }}
                          className="grid gap-0.5 sm:grid-cols-[5.5rem_minmax(0,1fr)] sm:gap-2"
                        >
                          <dt className="text-muted-foreground">{row.label}</dt>
                          <dd className={cn("min-w-0 text-foreground wrap-anywhere", row.mono && "font-mono text-[11px]")}>
                            {row.value}
                          </dd>
                        </m.div>
                      );
                    })}
                  </dl>
                  {activeStation.note && (
                    <m.p
                      initial={prefersReducedMotion ? false : { y: -4, opacity: 0 }}
                      animate={{ y: 0, opacity: 1 }}
                      transition={{
                        duration: prefersReducedMotion ? 0 : 0.2,
                        delay: prefersReducedMotion ? 0 : 0.18,
                        ease: [0.16, 1, 0.3, 1],
                      }}
                      className="mt-2.5 border-t border-dashed border-border/70 pt-2 text-[11px] leading-relaxed text-muted-foreground"
                    >
                      {activeStation.note}
                    </m.p>
                  )}
                </div>
              </m.div>
            </m.div>
          </m.div>
        )}
      </AnimatePresence>
    </section>
  );
}
