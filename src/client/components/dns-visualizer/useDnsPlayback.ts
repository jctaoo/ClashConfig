import { useEffectEvent, useLayoutEffect, useRef, useState, useSyncExternalStore } from "react";
import { animate, useMotionValue, type MotionValue } from "motion/react";
import type { DnsScene, SceneInput } from "./dns-scene";

const preference = "(prefers-reduced-motion: reduce)";
function subscribe(listener: () => void) {
  const media = window.matchMedia(preference);
  media.addEventListener("change", listener);
  return () => media.removeEventListener("change", listener);
}

function readPreference() {
  return window.matchMedia(preference).matches;
}

// idle 和 arrived 都显示完整路线，只有实际播放到 arrived 时才触发到站波纹。
export type PlaybackPhase =
  | { kind: "idle" | "entry" | "exit" | "arrived" }
  | { kind: "query" | "answer" | "pause"; index: number };

const entryEase = [0.22, 1, 0.36, 1] as const;
const exitEase = [0.16, 1, 0.3, 1] as const;

/** 串行播放一次选路。React 只处理阶段切换，逐帧位置由 MotionValue 驱动。 */
export function useDnsPlayback(
  input: SceneInput,
  queries: DnsScene["queries"],
  durationFactor: number,
  disabled: boolean,
) {
  const { nameserver, rules, origin, fallback } = input;
  const [replayCount, setReplayCount] = useState(0);
  const [phase, setPhase] = useState<PlaybackPhase>({ kind: "idle" });
  const reducedMotion = useSyncExternalStore(subscribe, readPreference, () => true);
  const previous = useRef({ ...input, replayCount });
  const entry = useMotionValue(1);
  const exit = useMotionValue(1);
  const query = useMotionValue(1);
  const answer = useMotionValue(1);

  // 每次渲染都会生成新的查询数组。开播时读取一次，避免展开详情时重启动画。
  const startPlayback = useEffectEvent((play: boolean) => {
    for (const value of [entry, exit, query, answer]) {
      value.jump(play ? 0 : 1);
    }
    if (!play) {
      setPhase({ kind: "idle" });
      return;
    }

    let active: MotionValue<number> | undefined;
    let pause: ReturnType<typeof setTimeout> | undefined;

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
  });

  useLayoutEffect(() => {
    // 兜底选项即使未被命中也应触发重播。初次挂载和仅切换动效偏好时显示终态。
    const last = previous.current;
    const changed =
      last.nameserver !== nameserver ||
      last.rules !== rules ||
      last.origin !== origin ||
      last.fallback !== fallback ||
      last.replayCount !== replayCount;
    previous.current = { nameserver, rules, origin, fallback, replayCount };
    return startPlayback(changed && !disabled && !reducedMotion);
  }, [nameserver, rules, origin, fallback, replayCount, disabled, reducedMotion]);

  return {
    phase,
    reducedMotion,
    progress: { entry, exit, query, answer },
    replay: () => setReplayCount((count) => count + 1),
  };
}

export type PlaybackProgress = ReturnType<typeof useDnsPlayback>["progress"];
