import { useId } from "react";
import { useTransform, type MotionValue } from "motion/react";
import * as m from "motion/react-m";
import {
  cubicToSvgPath,
  evaluateCubic,
  probeTracks,
  type CubicCurve,
  type Point2D,
  type StageGeometry,
} from "./stage-geometry";
import { exits, type Exit } from "./dns-scene";
import type { PlaybackPresentation } from "./dns-presentation";
import type { PlaybackProgress } from "./useDnsPlayback";

const COMET_TAIL_SAMPLES = 9;
const idleColor = "var(--dns-track-idle)";

// 拖尾沿同一条贝塞尔曲线反向采样，起步和到站时缩短。
function buildCometTailPath(
  curve: CubicCurve,
  headT: number,
  span: number,
): { d: string; tail: Point2D; head: Point2D; opacity: number } {
  const clampedHead = Math.max(0, Math.min(1, headT));
  const speedEnvelope = Math.sin(clampedHead * Math.PI);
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

interface PacketProps {
  curve: CubicCurve;
  progress: MotionValue<number>;
  span: number;
  color: string;
}

function Trail({ curve, progress, span, color, inner = false }: PacketProps & { inner?: boolean }) {
  const id = useId();
  const trail = useTransform(progress, (t) => buildCometTailPath(curve, t, span));
  const d = useTransform(trail, (frame) => frame.d);
  const opacity = useTransform(trail, (frame) => frame.opacity * (inner ? 0.85 : 1));
  const x1 = useTransform(trail, (frame) => frame.tail.x);
  const y1 = useTransform(trail, (frame) => frame.tail.y);
  const x2 = useTransform(trail, (frame) => frame.head.x);
  const y2 = useTransform(trail, (frame) => frame.head.y);

  return (
    <>
      <defs>
        <m.linearGradient id={id} gradientUnits="userSpaceOnUse" x1={x1} y1={y1} x2={x2} y2={y2}>
          <stop offset="0%" stopColor={color} stopOpacity={0} />
          <stop offset="100%" stopColor={color} stopOpacity={0.95} />
        </m.linearGradient>
      </defs>
      <m.path
        d={d}
        fill="none"
        stroke={`url(#${id})`}
        strokeWidth={inner ? 1.5 : 4}
        strokeLinecap="round"
        style={{ opacity }}
      />
    </>
  );
}

function Packet({ curve, progress, span, color }: PacketProps) {
  const x = useTransform(progress, (t) => evaluateCubic(curve, t).x);
  const y = useTransform(progress, (t) => evaluateCubic(curve, t).y);
  return (
    <>
      <Trail curve={curve} progress={progress} span={span} color={color} />
      <Trail curve={curve} progress={progress} span={span * 0.58} color="var(--white)" inner />
      <m.g style={{ x, y }}>
        <circle r={10.5} fill={color} opacity={0.18} />
        <circle r={6} fill="var(--card)" stroke={color} strokeWidth={2.5} />
        <circle r={2.6} fill={color} />
        <circle r={1} fill="var(--white)" opacity={0.92} />
      </m.g>
    </>
  );
}

function Rail({ path, color, progress }: { path: string; color: string; progress: MotionValue<number> }) {
  const opacity = useTransform(progress, [0, 0.005], [0, 1]);
  return (
    <m.g fill="none" stroke={color} strokeLinecap="round" style={{ opacity }}>
      <m.path d={path} strokeWidth={6} style={{ pathLength: progress, opacity: "var(--dns-casing-opacity)" }} />
      <m.path d={path} strokeWidth={2.7} style={{ pathLength: progress }} />
    </m.g>
  );
}

interface ProbeProps {
  from: Point2D;
  to: Point2D;
  progress: MotionValue<number>;
  active: boolean;
  returning?: boolean;
  completed: boolean;
}

function Probe({ from, to, progress, active, returning = false, completed }: ProbeProps) {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const x = useTransform(progress, (t) => from.x + dx * t);
  const y = useTransform(progress, (t) => from.y + dy * t);
  const tailX = useTransform(progress, (t) => from.x + dx * Math.max(0, t - 0.34));
  const tailY = useTransform(progress, (t) => from.y + dy * Math.max(0, t - 0.34));
  const opacity = useTransform(progress, (t) => Math.sin(t * Math.PI));
  const angle = (Math.atan2(dy, dx) * 180) / Math.PI;

  return (
    <>
      <m.line
        x1={from.x}
        y1={from.y}
        x2={x}
        y2={y}
        stroke="currentColor"
        strokeWidth={returning ? 1.75 : 2.35}
        strokeDasharray={returning ? "3 3" : undefined}
        opacity={returning ? 0.78 : 0.95}
      />
      {completed && (
        <path
          d="M -10 -3.5 L -6 0 L -10 3.5"
          transform={`translate(${to.x} ${to.y}) rotate(${angle})`}
          fill="none"
          stroke="currentColor"
          strokeWidth={1.5}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      )}
      {active && (
        <>
          <m.line
            x1={tailX}
            y1={tailY}
            x2={x}
            y2={y}
            stroke="currentColor"
            strokeWidth={3.6}
            strokeLinecap="round"
            style={{ opacity }}
          />
          <m.g style={{ x, y }}>
            <circle r={7} fill="currentColor" opacity={0.2} />
            <circle r={3.8} fill="currentColor" />
            <circle r={1.4} fill="var(--white)" />
          </m.g>
        </>
      )}
    </>
  );
}

function Ripple({ center, radius, delay = 0 }: { center: Point2D; radius: number; delay?: number }) {
  return (
    <g transform={`translate(${center.x} ${center.y})`}>
      <m.circle
        r={radius}
        fill="none"
        stroke="currentColor"
        strokeWidth={1.7}
        initial={{ scale: 0.7, opacity: 0.78 }}
        animate={{ scale: 1.58, opacity: 0 }}
        transition={{ duration: 0.44, delay, ease: "easeOut" }}
      />
    </g>
  );
}

interface PathsProps {
  geometry: StageGeometry;
  destination: Exit;
  span: number;
  presentation: PlaybackPresentation;
  progress: PlaybackProgress;
}

export function RoutingPaths({ geometry, destination, span, presentation, progress }: PathsProps) {
  const { phase, completed, settled, decided, dns, hasQueries } = presentation;
  const { gate, probeStart, probeEnd, entryPath } = geometry;
  const tracks = probeTracks(geometry);
  const target = destination === "direct" ? geometry.directPath : geometry.proxyPath;
  const entryD = cubicToSvgPath(entryPath);
  const exitD = cubicToSvgPath(target);
  const color = `var(--dns-${destination})`;
  const onExit = phase.kind === "exit" || settled;
  const probing = phase.kind === "query" || phase.kind === "answer";
  const { compact } = geometry;

  return (
    <>
      <g stroke={idleColor} fill="none" strokeWidth={2} strokeLinecap="round">
        <path d={entryD} />
        {exits.map((exit) => {
          const endpoint = exit === "direct" ? geometry.directPath.p3 : geometry.proxyPath.p3;
          const active = destination === exit && onExit;
          return (
            <line
              key={exit}
              x1={endpoint.x}
              y1={endpoint.y}
              x2={geometry[exit].x}
              y2={geometry[exit].y}
              stroke={active ? color : idleColor}
              strokeDasharray={active ? undefined : "4 5"}
            />
          );
        })}
        <path d={cubicToSvgPath(geometry.proxyPath)} strokeDasharray="4 5" />
        <path d={cubicToSvgPath(geometry.directPath)} strokeDasharray="4 5" />
        <line
          x1={probeStart.x}
          y1={probeStart.y}
          x2={probeEnd.x}
          y2={probeEnd.y}
          strokeDasharray="3 5"
          opacity={hasQueries ? 0.22 : 0.9}
        />
      </g>
      <Rail path={entryD} color={color} progress={progress.entry} />
      <Rail path={exitD} color={color} progress={progress.exit} />
      {phase.kind === "arrived" && (
        <g color={color}>
          <path
            d={`${entryD} ${exitD}`}
            fill="none"
            stroke="var(--white)"
            strokeWidth={1.9}
            strokeLinecap="round"
            className="dns-rail-confirmation"
          />
          <Ripple center={geometry[destination]} radius={27} />
          <Ripple center={geometry[destination]} radius={22} delay={0.07} />
        </g>
      )}

      {hasQueries ? (
        <g color={`var(--dns-${dns.tone})`}>
          <Probe
            {...tracks.query}
            progress={progress.query}
            active={phase.kind === "query"}
            completed={!probing && completed > 0}
          />
          <Probe
            {...tracks.answer}
            progress={progress.answer}
            active={phase.kind === "answer"}
            completed={!probing && completed > 0}
            returning
          />
          {phase.kind === "answer" && <Ripple center={geometry.dns} radius={25} />}
          {completed > 0 && !settled && <Ripple key={completed} center={gate} radius={11} />}
        </g>
      ) : (
        <g transform={`translate(${(probeStart.x + probeEnd.x) / 2} ${(probeStart.y + probeEnd.y) / 2})`}>
          <circle r={9} fill="var(--card)" stroke="var(--border)" strokeWidth={1.25} />
          <path
            d="M -3.2 -3.2 L 3.2 3.2 M 3.2 -3.2 L -3.2 3.2"
            stroke="var(--muted-foreground)"
            strokeWidth={1.5}
            strokeLinecap="round"
          />
        </g>
      )}

      {!compact && (
        <line
          x1={gate.x}
          y1={gate.y + 8}
          x2={geometry.gateLabel.x}
          y2={geometry.gateLabel.y - 14}
          stroke="var(--border)"
          strokeWidth={1.25}
        />
      )}
      <circle
        cx={gate.x}
        cy={gate.y}
        r={6.5}
        fill="var(--card)"
        stroke={decided ? color : idleColor}
        strokeWidth={2.25}
      />
      <circle cx={gate.x} cy={gate.y} r={2.3} fill={color} />
      <Packet
        key={onExit ? "exit" : "entry"}
        curve={onExit ? target : entryPath}
        progress={onExit ? progress.exit : progress.entry}
        span={onExit ? span : 0.24}
        color={color}
      />
    </>
  );
}
