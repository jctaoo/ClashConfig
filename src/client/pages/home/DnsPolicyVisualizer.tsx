import { useCallback, useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from "react";
import { ArrowRight, Globe, RotateCcw, Server, ShieldCheck, TriangleAlert, Waypoints, X } from "lucide-react";
import { animate, useMotionValue, useReducedMotion } from "motion/react";
import * as m from "motion/react-m";
import { Button } from "@/client/components/ui/button";
import { cn } from "@/client/lib/utils";
import type { DNSPolicy } from "@/convert/dns-policy";
import {
  buildDnsPolicyScene,
  compactGeometry,
  cubicToSvgPath,
  DEMO_DOMAIN,
  evaluateCubic,
  horizontalGeometry,
  type StageGeometry,
  type StationId,
} from "./dns-policy-visualizer-data";
import "./dns-policy-visualizer.css";

type AnimationPhase = "settled" | "to-gate" | "probing-up" | "probing-down" | "switching" | "to-dest";

const COMPACT_BREAKPOINT_PX = 472;
const HOVER_CLOSE_DELAY_MS = 140;

interface DnsPolicyVisualizerProps {
  nameserver: DNSPolicy["nameserver"];
  rules: DNSPolicy["rules"];
  disabled?: boolean;
}

function toPercent(value: number, total: number): string {
  return `${(value / total) * 100}%`;
}

/**
 * Interactive single-shot optical switchyard animation showing how ClashConfig's
 * DNS strategy changes local DNS lookup behavior and connection routing.
 */
export function DnsPolicyVisualizer({ nameserver, rules, disabled = false }: DnsPolicyVisualizerProps) {
  const prefersReducedMotion = useReducedMotion() ?? false;
  const stageRef = useRef<HTMLDivElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const probeUpLineRef = useRef<SVGLineElement>(null);
  const probeDownLineRef = useRef<SVGLineElement>(null);
  const hoverCloseTimerRef = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const hasMountedRef = useRef(false);
  const runIdRef = useRef(0);
  const resultId = useId();
  const detailRegionId = useId();

  const [isCompact, setIsCompact] = useState(false);
  const [phase, setPhase] = useState<AnimationPhase>("settled");
  const [replayCount, setReplayCount] = useState(0);
  const [pinnedStation, setPinnedStation] = useState<StationId | null>(null);
  const [hoveredStation, setHoveredStation] = useState<StationId | null>(null);
  const [focusedStation, setFocusedStation] = useState<StationId | null>(null);

  const scene = useMemo(() => {
    return buildDnsPolicyScene({ nameserver, rules });
  }, [nameserver, rules]);

  const geometry: StageGeometry = isCompact ? compactGeometry : horizontalGeometry;
  const { resolvesByIp, usesDomesticDns } = scene;
  const dnsAccent = usesDomesticDns ? "var(--dns-domestic)" : "var(--dns-direct)";
  const activeRouteAccent = resolvesByIp ? "var(--dns-direct)" : "var(--dns-proxy)";

  // Core motion values driving SVG tracks, probe pulses, switch tongue, and packet position.
  const packetX = useMotionValue(resolvesByIp ? geometry.directPath.p3.x : geometry.proxyPath.p3.x);
  const packetY = useMotionValue(resolvesByIp ? geometry.directPath.p3.y : geometry.proxyPath.p3.y);
  const packetOpacity = useMotionValue(1);
  const tongueAngle = useMotionValue(resolvesByIp ? geometry.tongueAngleDirect : geometry.tongueAngleProxy);
  const probeBeaconX = useMotionValue(geometry.probeStart.x);
  const probeBeaconY = useMotionValue(geometry.probeStart.y);
  const probeBeaconOpacity = useMotionValue(0);
  const ipStampScale = useMotionValue(resolvesByIp ? 1 : 0);
  const dnsPulseScale = useMotionValue(0.8);
  const dnsPulseOpacity = useMotionValue(0);
  const destPulseScale = useMotionValue(0.8);
  const destPulseOpacity = useMotionValue(0);

  const probeOffset = isCompact ? { dx: 0, dy: 4 } : { dx: 4, dy: 0 };

  const setProbeLineProgress = useCallback(
    (
      line: SVGLineElement | null,
      from: { x: number; y: number },
      to: { x: number; y: number },
      progress: number,
    ) => {
      if (!line) {
        return;
      }

      const clamped = Math.max(0, Math.min(1, progress));
      line.setAttribute("x1", String(from.x));
      line.setAttribute("y1", String(from.y));
      line.setAttribute("x2", String(from.x + (to.x - from.x) * clamped));
      line.setAttribute("y2", String(from.y + (to.y - from.y) * clamped));
      line.setAttribute("opacity", clamped > 0.01 ? "1" : "0");
    },
    [],
  );

  const stopAllMotion = useCallback(() => {
    packetX.stop();
    packetY.stop();
    packetOpacity.stop();
    tongueAngle.stop();
    probeBeaconX.stop();
    probeBeaconY.stop();
    probeBeaconOpacity.stop();
    ipStampScale.stop();
    dnsPulseScale.stop();
    dnsPulseOpacity.stop();
    destPulseScale.stop();
    destPulseOpacity.stop();
  }, [
    destPulseOpacity,
    destPulseScale,
    dnsPulseOpacity,
    dnsPulseScale,
    ipStampScale,
    packetOpacity,
    packetX,
    packetY,
    probeBeaconOpacity,
    probeBeaconX,
    probeBeaconY,
    tongueAngle,
  ]);

  const jumpToSettled = useCallback(
    (targetGeo: StageGeometry, isResolveByIp: boolean) => {
      stopAllMotion();
      const targetEndpoint = isResolveByIp ? targetGeo.directPath.p3 : targetGeo.proxyPath.p3;
      const offset = targetGeo.width < 400 ? { dx: 0, dy: 4 } : { dx: 4, dy: 0 };
      const upFrom = { x: targetGeo.probeStart.x - offset.dx, y: targetGeo.probeStart.y - offset.dy };
      const upTo = { x: targetGeo.probeEnd.x - offset.dx, y: targetGeo.probeEnd.y - offset.dy };
      const downFrom = { x: targetGeo.probeEnd.x + offset.dx, y: targetGeo.probeEnd.y + offset.dy };
      const downTo = { x: targetGeo.probeStart.x + offset.dx, y: targetGeo.probeStart.y + offset.dy };

      packetX.jump(targetEndpoint.x);
      packetY.jump(targetEndpoint.y);
      packetOpacity.jump(1);
      tongueAngle.jump(isResolveByIp ? targetGeo.tongueAngleDirect : targetGeo.tongueAngleProxy);
      setProbeLineProgress(probeUpLineRef.current, upFrom, upTo, isResolveByIp ? 1 : 0);
      setProbeLineProgress(probeDownLineRef.current, downFrom, downTo, isResolveByIp ? 1 : 0);
      probeBeaconX.jump(targetGeo.probeStart.x);
      probeBeaconY.jump(targetGeo.probeStart.y);
      probeBeaconOpacity.jump(0);
      ipStampScale.jump(isResolveByIp ? 1 : 0);
      dnsPulseOpacity.jump(0);
      destPulseOpacity.jump(0);
      setPhase("settled");
    },
    [
      destPulseOpacity,
      dnsPulseOpacity,
      ipStampScale,
      packetOpacity,
      packetX,
      packetY,
      probeBeaconOpacity,
      probeBeaconX,
      probeBeaconY,
      setProbeLineProgress,
      stopAllMotion,
      tongueAngle,
    ],
  );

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

  // Keep settled coordinates aligned whenever viewport layout switches between horizontal and compact.
  useEffect(() => {
    if (phase === "settled") {
      jumpToSettled(geometry, resolvesByIp);
    }
  }, [geometry, jumpToSettled, phase, resolvesByIp]);

  // Choreograph the finite single-shot animation on switch change or manual replay.
  useEffect(() => {
    if (!hasMountedRef.current) {
      hasMountedRef.current = true;
      jumpToSettled(geometry, resolvesByIp);
      return;
    }

    const runId = ++runIdRef.current;
    const isStale = () => {
      return runIdRef.current !== runId;
    };

    if (disabled || prefersReducedMotion) {
      jumpToSettled(geometry, resolvesByIp);
      return;
    }

    let cancelled = false;
    const isAborted = () => {
      return cancelled || isStale();
    };

    const runAlongCurve = async (
      curve: StageGeometry["entryPath"],
      duration: number,
      ease: [number, number, number, number],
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
        },
      });
      await controls.finished;
    };

    const runLinePulse = async (
      from: { x: number; y: number },
      to: { x: number; y: number },
      lineElement: SVGLineElement | null,
      duration: number,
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

          setProbeLineProgress(lineElement, from, to, latest);
          probeBeaconX.set(from.x + (to.x - from.x) * latest);
          probeBeaconY.set(from.y + (to.y - from.y) * latest);
        },
      });

      await controls.finished;
      if (!isAborted()) {
        setProbeLineProgress(lineElement, from, to, 1);
        probeBeaconOpacity.jump(0);
      }
    };

    const triggerRingPulse = (scaleMv: typeof dnsPulseScale, opacityMv: typeof dnsPulseOpacity) => {
      scaleMv.jump(0.76);
      opacityMv.jump(0.8);
      animate(scaleMv, 1.48, { duration: 0.42, ease: [0.16, 1, 0.3, 1] });
      animate(opacityMv, 0, { duration: 0.42, ease: "easeOut" });
    };

    const playSequence = async () => {
      const offset = geometry.width < 400 ? { dx: 0, dy: 4 } : { dx: 4, dy: 0 };
      const upFrom = { x: geometry.probeStart.x - offset.dx, y: geometry.probeStart.y - offset.dy };
      const upTo = { x: geometry.probeEnd.x - offset.dx, y: geometry.probeEnd.y - offset.dy };
      const downFrom = { x: geometry.probeEnd.x + offset.dx, y: geometry.probeEnd.y + offset.dy };
      const downTo = { x: geometry.probeStart.x + offset.dx, y: geometry.probeStart.y + offset.dy };

      stopAllMotion();
      dnsPulseOpacity.jump(0);
      destPulseOpacity.jump(0);
      probeBeaconOpacity.jump(0);
      ipStampScale.jump(0);
      setProbeLineProgress(probeUpLineRef.current, upFrom, upTo, 0);
      setProbeLineProgress(probeDownLineRef.current, downFrom, downTo, 0);

      // Before DNS resolves, the rule gate hasn't matched GEOIP,CN yet, so the switch starts on the default proxy side.
      if (resolvesByIp) {
        tongueAngle.jump(geometry.tongueAngleProxy);
      } else {
        animate(tongueAngle, geometry.tongueAngleProxy, { type: "spring", duration: 0.28, bounce: 0 });
      }

      // Phase 1: Depart from origin site to the central GEOIP,CN gate.
      setPhase("to-gate");
      packetX.jump(geometry.entryPath.p0.x);
      packetY.jump(geometry.entryPath.p0.y);
      packetOpacity.jump(0.2);
      animate(packetOpacity, 1, { duration: 0.14, ease: "easeOut" });

      if (!resolvesByIp) {
        // Bypass mode: glide continuously straight past the gate into the proxy exit.
        await runAlongCurve(geometry.entryPath, 0.34, [0.25, 0.1, 0.25, 1]);
        if (isAborted()) {
          return;
        }

        setPhase("to-dest");
        await runAlongCurve(geometry.proxyPath, 0.46, [0.16, 1, 0.3, 1]);
        if (isAborted()) {
          return;
        }

        triggerRingPulse(destPulseScale, destPulseOpacity);
        setPhase("settled");
        return;
      }

      // Active resolve mode: brake at the gate, fire DNS probe, stamp CN IP, throw the switch, and divert to Direct.
      await runAlongCurve(geometry.entryPath, 0.34, [0.22, 1, 0.36, 1]);
      if (isAborted()) {
        return;
      }

      setPhase("probing-up");
      await runLinePulse(upFrom, upTo, probeUpLineRef.current, 0.34);
      if (isAborted()) {
        return;
      }

      triggerRingPulse(dnsPulseScale, dnsPulseOpacity);

      setPhase("probing-down");
      await runLinePulse(downFrom, downTo, probeDownLineRef.current, 0.3);
      if (isAborted()) {
        return;
      }

      animate(ipStampScale, 1, { type: "spring", duration: 0.28, bounce: 0.16 });

      setPhase("switching");
      const switchControls = animate(tongueAngle, geometry.tongueAngleDirect, {
        type: "spring",
        duration: 0.32,
        bounce: 0.12,
      });
      await switchControls.finished;
      if (isAborted()) {
        return;
      }

      setPhase("to-dest");
      await runAlongCurve(geometry.directPath, 0.46, [0.16, 1, 0.3, 1]);
      if (isAborted()) {
        return;
      }

      triggerRingPulse(destPulseScale, destPulseOpacity);
      setPhase("settled");
    };

    void playSequence();

    return () => {
      cancelled = true;
      stopAllMotion();
    };
  }, [
    destPulseOpacity,
    destPulseScale,
    disabled,
    dnsPulseOpacity,
    dnsPulseScale,
    geometry,
    ipStampScale,
    jumpToSettled,
    nameserver,
    packetOpacity,
    packetX,
    packetY,
    prefersReducedMotion,
    probeBeaconOpacity,
    probeBeaconX,
    probeBeaconY,
    replayCount,
    resolvesByIp,
    rules,
    setProbeLineProgress,
    stopAllMotion,
    tongueAngle,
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

  const activeStationId = disabled ? null : (pinnedStation ?? hoveredStation ?? focusedStation);
  const activeStation = activeStationId ? scene.stations[activeStationId] : null;

  const entryPathD = cubicToSvgPath(geometry.entryPath);
  const proxyPathD = cubicToSvgPath(geometry.proxyPath);
  const directPathD = cubicToSvgPath(geometry.directPath);
  const probeUpStart = { x: geometry.probeStart.x - probeOffset.dx, y: geometry.probeStart.y - probeOffset.dy };
  const probeUpEnd = { x: geometry.probeEnd.x - probeOffset.dx, y: geometry.probeEnd.y - probeOffset.dy };
  const probeDownStart = { x: geometry.probeEnd.x + probeOffset.dx, y: geometry.probeEnd.y + probeOffset.dy };
  const probeDownEnd = { x: geometry.probeStart.x + probeOffset.dx, y: geometry.probeStart.y + probeOffset.dy };

  // Determine visual active state of rails and stations during the shot so the track lights up as the switch throws.
  const isDirectRailLit = resolvesByIp && (phase === "switching" || phase === "to-dest" || phase === "settled");
  const isProxyRailLit = !resolvesByIp || (!isDirectRailLit && phase !== "probing-up" && phase !== "probing-down");
  const isDnsEngaged = resolvesByIp && phase !== "to-gate";
  const isPacketStamped = resolvesByIp && (phase === "switching" || phase === "to-dest" || phase === "settled");
  const destCenter = resolvesByIp ? geometry.direct : geometry.proxy;

  return (
    <section
      ref={containerRef}
      aria-label="DNS 策略路径演示"
      aria-describedby={resultId}
      aria-disabled={disabled || undefined}
      className={cn("relative mt-4 min-w-0", disabled && "opacity-55")}
    >
      <div className="dns-stage-bay relative overflow-hidden rounded-xl border border-border/80">
        {/* Mechanism cue header inside the stage: concise mechanism prompt + quiet replay trigger */}
        <div className="flex items-center justify-between gap-2 px-3.5 pt-2.5 pb-0.5 sm:px-4">
          <div
            className="inline-flex min-w-0 items-center gap-2 rounded-full border border-border/75 bg-card/90 px-2.5 py-1 text-xs font-medium text-foreground shadow-2xs"
            aria-live="polite"
          >
            <span
              className="size-2 shrink-0 rounded-full motion-safe:transition-colors"
              style={{ backgroundColor: resolvesByIp ? dnsAccent : "var(--dns-proxy)" }}
              aria-hidden="true"
            />
            <span className="truncate">{scene.mechanismCue}</span>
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

        {/* Optical Switchyard Stage (capped at 640px wide so SVG coordinates stay 1:1 with HTML station pills) */}
        <div ref={stageRef} className="w-full px-1 sm:px-2">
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
              {/* Short stub leads running beneath z-10 station pills so rails stay visually attached at every width */}
              <line
                x1={geometry.site.x}
                y1={geometry.site.y}
                x2={geometry.entryPath.p0.x}
                y2={geometry.entryPath.p0.y}
                stroke={activeRouteAccent}
                strokeWidth={2.5}
                opacity={0.9}
              />
              <line
                x1={geometry.proxyPath.p3.x}
                y1={geometry.proxyPath.p3.y}
                x2={geometry.proxy.x}
                y2={geometry.proxy.y}
                stroke={!resolvesByIp ? "var(--dns-proxy)" : "var(--dns-track-idle)"}
                strokeWidth={!resolvesByIp ? 2.5 : 2}
                strokeDasharray={!resolvesByIp ? undefined : "4 5"}
              />
              <line
                x1={geometry.directPath.p3.x}
                y1={geometry.directPath.p3.y}
                x2={geometry.direct.x}
                y2={geometry.direct.y}
                stroke={isDirectRailLit ? "var(--dns-direct)" : "var(--dns-track-idle)"}
                strokeWidth={isDirectRailLit ? 2.5 : 2}
                strokeDasharray={isDirectRailLit ? undefined : "4 5"}
              />

              {/* Base dormant rail guides */}
              <path d={entryPathD} fill="none" stroke="var(--dns-track-idle)" strokeWidth={2.5} strokeLinecap="round" />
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
                opacity={resolvesByIp ? 0.25 : 0.9}
              />

              {/* Bypass cut mark when no-resolve skips local DNS */}
              {!resolvesByIp && (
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

              {/* Active illuminated entry rail */}
              <path
                d={entryPathD}
                fill="none"
                stroke={activeRouteAccent}
                strokeWidth={2.5}
                strokeLinecap="round"
                opacity={0.9}
              />

              {/* Active illuminated Proxy rail */}
              <path
                d={proxyPathD}
                fill="none"
                stroke="var(--dns-proxy)"
                strokeWidth={isProxyRailLit && !resolvesByIp ? 2.75 : 2}
                strokeLinecap="round"
                opacity={isProxyRailLit && !resolvesByIp ? 0.95 : 0}
                style={{ transition: "opacity 220ms ease" }}
              />

              {/* Active illuminated Direct rail */}
              <path
                d={directPathD}
                fill="none"
                stroke="var(--dns-direct)"
                strokeWidth={2.75}
                strokeLinecap="round"
                opacity={isDirectRailLit ? 0.95 : 0}
                style={{ transition: "opacity 220ms ease" }}
              />

              {/* Active dual-track DNS probe beams (query up + IP answer down) */}
              <line
                ref={probeUpLineRef}
                x1={probeUpStart.x}
                y1={probeUpStart.y}
                x2={resolvesByIp ? probeUpEnd.x : probeUpStart.x}
                y2={resolvesByIp ? probeUpEnd.y : probeUpStart.y}
                stroke={dnsAccent}
                strokeWidth={2.25}
                strokeLinecap="round"
                opacity={resolvesByIp ? 0.95 : 0}
              />
              <line
                ref={probeDownLineRef}
                x1={probeDownStart.x}
                y1={probeDownStart.y}
                x2={resolvesByIp ? probeDownEnd.x : probeDownStart.x}
                y2={resolvesByIp ? probeDownEnd.y : probeDownStart.y}
                stroke={dnsAccent}
                strokeWidth={1.75}
                strokeDasharray="3 3"
                strokeLinecap="round"
                opacity={resolvesByIp ? 0.78 : 0}
              />

              {/* Subtle directional chevron ticks showing round-trip query & answer once resolved */}
              {resolvesByIp && (
                <m.g style={{ opacity: ipStampScale }}>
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

              {/* DNS query/answer traveling pulse bead */}
              <m.g style={{ x: probeBeaconX, y: probeBeaconY, opacity: probeBeaconOpacity }}>
                <circle r={7} fill={dnsAccent} opacity={0.24} />
                <circle r={3.6} fill={dnsAccent} />
              </m.g>

              {/* DNS Tower confirmation ripple */}
              <g transform={`translate(${geometry.dns.x} ${geometry.dns.y})`}>
                <m.circle
                  r={24}
                  fill="none"
                  stroke={dnsAccent}
                  strokeWidth={1.75}
                  style={{ scale: dnsPulseScale, opacity: dnsPulseOpacity }}
                />
              </g>

              {/* Destination arrival ripple */}
              <g transform={`translate(${destCenter.x} ${destCenter.y})`}>
                <m.circle
                  r={26}
                  fill="none"
                  stroke={activeRouteAccent}
                  strokeWidth={1.75}
                  style={{ scale: destPulseScale, opacity: destPulseOpacity }}
                />
              </g>

              {/* Hairline connector from junction pivot to GEOIP,CN chip */}
              {!isCompact && (
                <line
                  x1={geometry.gate.x}
                  y1={geometry.gate.y + 10}
                  x2={geometry.gateLabel.x}
                  y2={geometry.gateLabel.y - 14}
                  stroke="var(--border)"
                  strokeWidth={1.25}
                />
              )}

              {/* Mechanical Track Switch Tongue pivoting smoothly between Proxy and Direct */}
              <g transform={`translate(${geometry.gate.x} ${geometry.gate.y})`}>
                <m.g style={{ rotate: tongueAngle }}>
                  <line
                    x1={0}
                    y1={0}
                    x2={24}
                    y2={0}
                    stroke={isDirectRailLit ? "var(--dns-direct)" : "var(--dns-proxy)"}
                    strokeWidth={3.25}
                    strokeLinecap="round"
                  />
                  <circle cx={24} cy={0} r={2.5} fill={isDirectRailLit ? "var(--dns-direct)" : "var(--dns-proxy)"} />
                </m.g>
              </g>

              {/* Central pivot hub */}
              <circle
                cx={geometry.gate.x}
                cy={geometry.gate.y}
                r={7.5}
                fill="var(--card)"
                stroke={isDirectRailLit ? "var(--dns-direct)" : "var(--dns-proxy)"}
                strokeWidth={2.25}
              />
              <circle
                cx={geometry.gate.x}
                cy={geometry.gate.y}
                r={2.5}
                fill={isDirectRailLit ? "var(--dns-direct)" : "var(--dns-proxy)"}
              />

              {/* CN IP stamp badge pinned beside the probe shaft after DNS returns */}
              <g transform={`translate(${geometry.ipTagPos.x} ${geometry.ipTagPos.y})`}>
                <m.g style={{ scale: ipStampScale, opacity: ipStampScale }}>
                  <rect
                    x={-26}
                    y={-10}
                    width={52}
                    height={20}
                    rx={10}
                    fill="var(--card)"
                    stroke={dnsAccent}
                    strokeWidth={1.25}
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
                    CN IP
                  </text>
                </m.g>
              </g>

              {/* Traveling & Docked Request Packet */}
              <m.g style={{ x: packetX, y: packetY, opacity: packetOpacity }}>
                <circle
                  r={10}
                  fill={isPacketStamped ? "var(--dns-direct)" : "var(--dns-proxy)"}
                  opacity={0.18}
                />
                <circle
                  r={5.75}
                  fill="var(--card)"
                  stroke={isPacketStamped ? "var(--dns-direct)" : "var(--dns-proxy)"}
                  strokeWidth={2.4}
                />
                <circle r={2.3} fill={isPacketStamped ? "var(--dns-direct)" : "var(--dns-proxy)"} />
              </m.g>
            </svg>

          {/* Interactive HTML Station Nodes (full keyboard, hover, and click support) */}
          {/* 1. Origin Website Node */}
          <button
            type="button"
            disabled={disabled}
            data-tone="neutral"
            data-active="true"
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
            <Globe className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
            <span className="min-w-0 leading-tight">
              <span className="block font-mono text-xs font-semibold text-foreground">{DEMO_DOMAIN}</span>
              <span className="block text-[11px] text-muted-foreground">示例国内站</span>
            </span>
          </button>

          {/* 2. Default DNS Tower */}
          <button
            type="button"
            disabled={disabled}
            data-tone={usesDomesticDns ? "domestic" : "direct"}
            data-active={isDnsEngaged}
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
              !resolvesByIp && "opacity-65 hover:opacity-100 focus-visible:opacity-100",
            )}
          >
            {usesDomesticDns ? (
              <TriangleAlert
                className="size-4 shrink-0"
                style={{ color: isDnsEngaged ? "var(--dns-domestic)" : "var(--muted-foreground)" }}
                aria-hidden="true"
              />
            ) : (
              <ShieldCheck
                className="size-4 shrink-0"
                style={{ color: isDnsEngaged ? "var(--dns-direct)" : "var(--muted-foreground)" }}
                aria-hidden="true"
              />
            )}
            <span className="min-w-0 leading-tight">
              <span className="block text-xs font-semibold whitespace-nowrap text-foreground">{scene.dnsLabel}</span>
              <span className="block text-[11px] whitespace-nowrap text-muted-foreground">
                {resolvesByIp ? "主动查询 IP" : "本次跳过"}
              </span>
            </span>
          </button>

          {/* 3. GEOIP,CN Rule Gate Chip */}
          <button
            type="button"
            disabled={disabled}
            data-tone={resolvesByIp ? "direct" : "proxy"}
            data-active="true"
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
            {!isCompact && (
              <span className="ms-1 text-muted-foreground">{resolvesByIp ? "· 命中" : "· no-resolve"}</span>
            )}
          </button>

          {/* 4. Proxy Exit Station */}
          <button
            type="button"
            disabled={disabled}
            data-tone="proxy"
            data-active={!resolvesByIp}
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
              resolvesByIp && "opacity-55 hover:opacity-100 focus-visible:opacity-100",
            )}
          >
            <Waypoints
              className="size-4 shrink-0"
              style={{ color: !resolvesByIp ? "var(--dns-proxy)" : "var(--muted-foreground)" }}
              aria-hidden="true"
            />
            <span className="min-w-0 leading-tight">
              <span className="block text-xs font-semibold whitespace-nowrap text-foreground">代理出口</span>
              <span className="block text-[11px] whitespace-nowrap text-muted-foreground">
                {resolvesByIp ? "未走此路" : "代理端解析"}
              </span>
            </span>
          </button>

          {/* 5. Direct Exit Station */}
          <button
            type="button"
            disabled={disabled}
            data-tone="direct"
            data-active={isDirectRailLit}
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
              !isDirectRailLit && "opacity-55 hover:opacity-100 focus-visible:opacity-100",
            )}
          >
            <Server
              className="size-4 shrink-0"
              style={{ color: isDirectRailLit ? "var(--dns-direct)" : "var(--muted-foreground)" }}
              aria-hidden="true"
            />
            <span className="min-w-0 leading-tight">
              <span className="block text-xs font-semibold whitespace-nowrap text-foreground">直连出口</span>
              <span className="block text-[11px] whitespace-nowrap text-muted-foreground">
                {isDirectRailLit ? "国内直连" : "未走此路"}
              </span>
            </span>
          </button>
          </div>
        </div>

        {/* Single-sentence outcome bar (always visible at rest) */}
        <div className="flex items-start gap-2 border-t border-border/70 bg-card/75 px-3.5 py-2.5 sm:items-center sm:px-4">
          <ArrowRight
            className="mt-0.5 size-3.5 shrink-0 sm:mt-0"
            style={{ color: activeRouteAccent }}
            aria-hidden="true"
          />
          <p id={resultId} className="min-w-0 text-xs leading-relaxed font-medium text-foreground sm:text-[13px]" aria-live="polite">
            {scene.resultSentence}
          </p>
        </div>
      </div>

      {/* Floating station detail inspector (only shown on hover, keyboard focus, or click) */}
      {activeStation && (
        <div
          id={detailRegionId}
          role="region"
          aria-label={`${activeStation.title} 详情`}
          onPointerEnter={clearHoverTimer}
          onPointerLeave={handleStationLeave}
          className="absolute inset-x-0 top-[calc(100%+8px)] z-30 rounded-xl border border-border bg-popover/98 p-3.5 text-popover-foreground shadow-lg backdrop-blur-sm motion-safe:animate-in motion-safe:fade-in-0 motion-safe:zoom-in-98 motion-safe:duration-150"
        >
          <div className="flex items-start justify-between gap-2">
            <div className="flex min-w-0 flex-wrap items-center gap-2">
              <h3 className="text-xs font-semibold text-foreground sm:text-sm">{activeStation.title}</h3>
              <span className="rounded-full bg-secondary px-2 py-0.5 text-[11px] font-medium text-secondary-foreground">
                {activeStation.badge}
              </span>
            </div>
            {pinnedStation && (
              <Button
                type="button"
                variant="ghost"
                size="icon"
                aria-label="关闭节点详情"
                className="-mt-1 -me-1 size-6 shrink-0 rounded-md text-muted-foreground hover:text-foreground"
                onClick={() => {
                  setPinnedStation(null);
                }}
              >
                <X className="size-3.5" aria-hidden="true" />
              </Button>
            )}
          </div>
          <p className="mt-1.5 text-xs leading-relaxed text-muted-foreground">{activeStation.summary}</p>
          <dl className="mt-2.5 grid gap-1.5 border-t border-border/70 pt-2.5 text-xs">
            {activeStation.rows.map((row) => {
              return (
                <div key={row.label} className="grid gap-0.5 sm:grid-cols-[5.5rem_minmax(0,1fr)] sm:gap-2">
                  <dt className="text-muted-foreground">{row.label}</dt>
                  <dd className={cn("min-w-0 text-foreground wrap-anywhere", row.mono && "font-mono text-[11px]")}>
                    {row.value}
                  </dd>
                </div>
              );
            })}
          </dl>
          {activeStation.note && (
            <p className="mt-2 border-t border-border/60 pt-2 text-[11px] leading-relaxed text-muted-foreground">
              {activeStation.note}
            </p>
          )}
        </div>
      )}
    </section>
  );
}
