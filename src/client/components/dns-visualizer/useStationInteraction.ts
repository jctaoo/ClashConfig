import { useEffect, useId, useRef, useState } from "react";
import type { StationId } from "./dns-presentation";

/** 固定的详情优先于悬停和焦点预览。关闭时保留按钮焦点，等下一次进入再展开。 */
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

    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        dismiss();
      }
    }
    function onPointerDown(event: PointerEvent) {
      if (event.target instanceof Node && !container.current?.contains(event.target)) {
        dismiss();
      }
    }

    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("pointerdown", onPointerDown);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("pointerdown", onPointerDown);
    };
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

  return { container, active, stationProps, detailId, pinned, dismiss, keepOpen, leave };
}

export type StationInteraction = ReturnType<typeof useStationInteraction>;
