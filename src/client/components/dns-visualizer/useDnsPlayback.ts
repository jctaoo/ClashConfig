import { useLayoutEffect, useRef, useState, useSyncExternalStore } from "react";
import { animate, useMotionValue, type MotionValue } from "motion/react";
import type { DnsScene } from "./dns-scene";

const preference = "(prefers-reduced-motion: reduce)";
function subscribe(listener: () => void) {
  const media = window.matchMedia(preference);
  media.addEventListener("change", listener);
  return () => media.removeEventListener("change", listener);
}

function readPreference() {
  return window.matchMedia(preference).matches;
}

type Phase = { kind: "idle" | "entry" | "exit" | "arrived" } | { kind: "query" | "answer" | "pause"; index: number };

const entryEase = [0.22, 1, 0.36, 1] as const;
const exitEase = [0.16, 1, 0.3, 1] as const;

/** 串行播放一次选路。React 只处理阶段切换，逐帧位置由 MotionValue 驱动。 */
export function useDnsPlayback(scene: DnsScene, durationFactor: number, disabled: boolean) {
  const [replayCount, setReplayCount] = useState(0);
  const [phase, setPhase] = useState<Phase>({ kind: "idle" });
  const reducedMotion = useSyncExternalStore(subscribe, readPreference, () => true);
  const previous = useRef({ scene, replayCount });
  const entry = useMotionValue(1);
  const exit = useMotionValue(1);
  const query = useMotionValue(1);
  const answer = useMotionValue(1);

  useLayoutEffect(() => {
    // 初次挂载、Strict Mode 重放和偏好切换都直接显示终态。
    const changed = previous.current.scene !== scene || previous.current.replayCount !== replayCount;
    previous.current = { scene, replayCount };
    const play = changed && !disabled && !reducedMotion;
    for (const value of [entry, exit, query, answer]) {
      value.jump(play ? 0 : 1);
    }
    if (!play) {
      setPhase({ kind: "idle" });
      return;
    }

    let active: MotionValue<number> | undefined;
    let pause: ReturnType<typeof setTimeout> | undefined;
    const { queries } = scene;

    function travel(value: MotionValue<number>, duration: number, onComplete: () => void) {
      active = value;
      animate(value, 1, { duration, ease: value === exit ? exitEase : entryEase, onComplete });
    }

    function depart() {
      setPhase({ kind: "exit" });
      travel(exit, 0.46 * durationFactor, () => setPhase({ kind: "arrived" }));
    }

    function startQuery(index: number) {
      const stage = queries[index];
      if (!stage) {
        depart();
        return;
      }

      const pace = stage.resolver === "domestic" ? 0.86 : 1.18;
      query.jump(0);
      answer.jump(0);
      setPhase({ kind: "query", index });
      travel(query, 0.3 * pace, () => {
        setPhase({ kind: "answer", index });
        travel(answer, 0.26 * pace, () => finishQuery(index));
      });
    }

    function finishQuery(index: number) {
      if (index + 1 === queries.length) {
        depart();
        return;
      }

      // 留出读首轮 IP 的时间，再复用同一对查询轨道。
      setPhase({ kind: "pause", index });
      pause = setTimeout(() => startQuery(index + 1), 420);
    }

    setPhase({ kind: "entry" });
    travel(entry, queries.length ? 0.34 : 0.32, () => startQuery(0));

    return () => {
      active?.stop();
      clearTimeout(pause);
    };
  }, [scene, replayCount, disabled, reducedMotion, durationFactor, entry, exit, query, answer]);

  const settled = phase.kind === "idle" || phase.kind === "arrived";
  const completed = completedQueries(phase, scene.queries.length);
  const decided = scene.geoIpOutcome === "skipped" || completed > 0;

  return {
    phase,
    completed,
    settled,
    decided,
    reducedMotion,
    progress: { entry, exit, query, answer },
    replay: () => setReplayCount((count) => count + 1),
  };
}

function completedQueries(phase: Phase, total: number) {
  switch (phase.kind) {
    case "entry":
      return 0;
    case "query":
    case "answer":
      return phase.index;
    case "pause":
      return phase.index + 1;
    default:
      return total;
  }
}

export type Playback = ReturnType<typeof useDnsPlayback>;
