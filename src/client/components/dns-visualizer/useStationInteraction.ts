import { useEffect, useId, useRef, useState, type KeyboardEvent } from "react";
import type { StationId } from "./dns-presentation";

/** 管理节点详情的预览和固定。固定的详情优先于悬停和键盘焦点触发的预览。 */
export function useStationInteraction(disabled: boolean) {
  const container = useRef<HTMLElement>(null);
  const detailId = useId();
  const [pinned, setPinned] = useState<StationId | null>(null);
  const [hovered, setHovered] = useState<StationId | null>(null);
  const [focused, setFocused] = useState<StationId | null>(null);
  const closeTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const active = disabled ? null : (pinned ?? hovered ?? focused);

  function dismiss() {
    clearTimeout(closeTimer.current);
    setPinned(null);
    setHovered(null);
    setFocused(null);
  }

  // Esc 只在当前实例的容器上处理，避免关闭其他实例中固定的详情。
  function onKeyDown(event: KeyboardEvent<HTMLElement>) {
    if (event.key === "Escape" && active && !event.defaultPrevented) {
      event.stopPropagation();
      dismiss();
    }
  }

  useEffect(() => {
    if (disabled) {
      dismiss();
    }
    return () => clearTimeout(closeTimer.current);
  }, [disabled]);

  useEffect(() => {
    if (!active) {
      return;
    }

    function onPointerDown(event: PointerEvent) {
      if (event.target instanceof Node && !container.current?.contains(event.target)) {
        dismiss();
      }
    }

    window.addEventListener("pointerdown", onPointerDown);
    return () => window.removeEventListener("pointerdown", onPointerDown);
  }, [active]);

  function keepOpen() {
    clearTimeout(closeTimer.current);
  }

  // 跨过节点与票面之间的空隙时允许短暂移出。
  function leave() {
    keepOpen();
    closeTimer.current = setTimeout(() => setHovered(null), 140);
  }

  function stationProps(id: StationId) {
    return {
      disabled,
      "data-inspected": active === id,
      "aria-expanded": active === id,
      "aria-controls": active === id ? detailId : undefined,
      onPointerEnter: () => {
        keepOpen();
        setHovered(id);
      },
      onPointerLeave: leave,
      onFocus: () => setFocused(id),
      onBlur: () => setFocused(null),
      onClick: () => {
        if (pinned === id) {
          dismiss();
          return;
        }
        setPinned(id);
      },
    };
  }

  return { container, onKeyDown, active, stationProps, detailId, pinned, dismiss, keepOpen, leave };
}

export type StationInteraction = ReturnType<typeof useStationInteraction>;
