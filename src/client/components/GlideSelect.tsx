// See public/react-bits.LICENSE.md for the React Bits Glide Select license.
"use client";

import React, {
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
} from "react";
import { Check, ChevronDown } from "lucide-react";
import { cn } from "@/client/lib/utils";

export interface GlideSelectOption {
  value: string;
  label: ReactNode;
  icon?: ReactNode;
  tag?: string;
}

export interface GlideSelectProps {
  options?: readonly (string | GlideSelectOption)[];
  value?: string;
  defaultValue?: string;
  onChange?: (value: string, option: GlideSelectOption) => void;
  placeholder?: string;
  showTags?: boolean;
  accentColor?: string;
  surfaceColor?: string;
  highlightColor?: string;
  textColor?: string;
  size?: "sm" | "md" | "lg";
  radius?: number;
  menuWidth?: number;
  placement?: "top" | "bottom";
  align?: "left" | "right";
  popDuration?: number;
  glideDuration?: number;
  rememberPosition?: boolean;
  disabled?: boolean;
  ariaLabel?: string;
  "aria-describedby"?: string;
  id?: string;
  iconOnly?: boolean;
  className?: string;
}

type Phase = "closed" | "open" | "closing";

const SIZES: Record<string, { chip: number; row: number; font: number }> = {
  sm: { chip: 28, row: 26, font: 12 },
  md: { chip: 32, row: 30, font: 13 },
  lg: { chip: 44, row: 40, font: 14 },
};
const GAP = 1;
const MENU_GAP = 6;
const DEFAULT_OPTIONS: (string | GlideSelectOption)[] = ["One", "Two", "Three"];
const STYLE = "@keyframes gs-swap{from{opacity:.6;filter:blur(2px)}}";

const normalizeOption = (option: string | GlideSelectOption): GlideSelectOption =>
  typeof option === "string" ? { value: option, label: option } : option;

function typeaheadIndex(items: GlideSelectOption[], from: number, key: string) {
  const prefix = key.toLowerCase();

  for (let offset = 1; offset <= items.length; offset++) {
    const index = (from + offset) % items.length;
    const { label, value } = items[index];
    const text = typeof label === "string" ? label : value;
    if (text.toLowerCase().startsWith(prefix)) {
      return index;
    }
  }

  return from;
}

const GlideSelect: React.FC<GlideSelectProps> = ({
  options = DEFAULT_OPTIONS,
  value,
  defaultValue,
  onChange,
  placeholder = "Select…",
  showTags = true,
  accentColor = "var(--primary)",
  surfaceColor = "var(--popover)",
  highlightColor = "var(--accent)",
  textColor = "var(--popover-foreground)",
  size = "md",
  radius = 10,
  menuWidth = 176,
  placement = "bottom",
  align = "left",
  popDuration = 180,
  glideDuration = 220,
  rememberPosition = true,
  disabled = false,
  ariaLabel = "Select",
  "aria-describedby": descriptionId,
  id: triggerId,
  iconOnly = false,
  className = "",
}) => {
  const items = options.map(normalizeOption);
  const [inner, setInner] = useState(defaultValue ?? "");
  const current = value ?? inner;
  const selected = items.findIndex((it) => it.value === current);
  const [phase, setPhase] = useState<Phase>("closed");
  const [active, setActive] = useState<number | null>(null);
  const [side, setSide] = useState<"top" | "bottom">(placement);
  const rootRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const pillRef = useRef<HTMLSpanElement>(null);
  const instant = useRef(false);
  const closeTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const scrub = useRef<{ id: number; top: number } | null>(null);
  const id = useId();
  const valueId = `${id}-value`;
  const describedBy = descriptionId ? `${valueId} ${descriptionId}` : valueId;
  const S = SIZES[size] ?? SIZES.md;
  const step = S.row + GAP;
  const popOut = Math.round((popDuration * 2) / 3);

  useLayoutEffect(() => {
    if (phase !== "open") {
      return;
    }

    const menu = menuRef.current;
    const root = rootRef.current;
    if (!menu || !root) {
      return;
    }

    const bounds = root.getBoundingClientRect();
    const preferredSpace = placement === "bottom" ? window.innerHeight - bounds.bottom : bounds.top;
    const fallbackSide = placement === "bottom" ? "top" : "bottom";
    setSide(preferredSpace >= menu.offsetHeight + MENU_GAP ? placement : fallbackSide);

    menu.style.transitionDuration = instant.current ? "0ms" : "";
    menu.dataset.state = "closed";
    void menu.offsetHeight;
    menu.dataset.state = "open";

    const pill = pillRef.current;
    if (pill) {
      pill.style.transition = "none";
      pill.style.transform = `translateY(${Math.max(0, selected) * step}px)`;
      pill.style.opacity = "0";
      void pill.offsetHeight;
      pill.style.transition = "";
    }
  }, [phase, placement, selected, step]);

  useLayoutEffect(() => {
    const pill = pillRef.current;
    if (!pill || phase !== "open") {
      return;
    }
    if (active === null) {
      pill.style.opacity = "0";
      return;
    }

    const jump = instant.current || pill.style.opacity !== "1";
    pill.style.transitionDuration = jump ? "0ms, 150ms" : "";
    pill.style.transform = `translateY(${active * step}px)`;
    pill.style.opacity = "1";
    instant.current = false;
  }, [active, phase, step]);

  const open = (viaKey: boolean) => {
    if (disabled || items.length === 0) {
      return;
    }

    clearTimeout(closeTimer.current);
    instant.current = true;
    const firstOption = viaKey ? 0 : null;
    setActive(selected >= 0 ? selected : firstOption);
    setPhase("open");
  };
  const close = useCallback(
    (mode: "instant" | "pop") => {
      setActive(null);
      scrub.current = null;
      clearTimeout(closeTimer.current);
      const el = menuRef.current;
      if (mode === "instant" || !el) {
        setPhase("closed");
        return;
      }
      el.style.transitionDuration = "";
      el.dataset.state = "closed";
      setPhase("closing");
      closeTimer.current = setTimeout(() => setPhase("closed"), popOut + 20);
    },
    [popOut],
  );
  const pick = (i: number, viaKey: boolean) => {
    const it = items[i];
    if (!it) {
      close("instant");
      return;
    }
    if (it.value !== current) {
      if (value === undefined) {
        setInner(it.value);
      }
      onChange?.(it.value, it);
      if (!viaKey && rootRef.current) {
        rootRef.current.dataset.swap = "";
      }
    }
    close("instant");
    triggerRef.current?.focus({ preventScroll: true });
  };

  const onTriggerKey = (e: React.KeyboardEvent<HTMLButtonElement>) => {
    const k = e.key;
    const n = items.length;
    const cur = active ?? Math.max(0, selected);
    if (phase !== "open") {
      if (k === "Enter" || k === " " || k === "ArrowDown" || k === "ArrowUp") {
        e.preventDefault();
        open(true);
      }
      return;
    }
    const go = (i: number) => {
      e.preventDefault();
      instant.current = true;
      setActive(Math.min(n - 1, Math.max(0, i)));
    };
    if (k === "ArrowDown" || k === "ArrowUp") {
      const next = k === "ArrowDown" ? cur + 1 : cur - 1;
      go(active === null ? cur : next);
    } else if (k === "Home" || k === "End") {
      go(k === "Home" ? 0 : n - 1);
    } else if (k === "Enter" || k === " ") {
      e.preventDefault();
      pick(cur, true);
    } else if (k === "Escape" || k === "Tab") {
      if (k === "Escape") {
        e.preventDefault();
      }
      close("instant");
    } else if (k.length === 1 && !e.metaKey && !e.ctrlKey && !e.altKey) {
      go(typeaheadIndex(items, cur, k));
    }
  };

  useEffect(() => {
    if (phase !== "open") {
      return;
    }
    const onDown = (e: PointerEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
        close("pop");
      }
    };
    document.addEventListener("pointerdown", onDown, true);
    return () => document.removeEventListener("pointerdown", onDown, true);
  }, [close, phase]);
  useEffect(() => {
    if (disabled && phase !== "closed") {
      close("instant");
    }
  }, [close, disabled, phase]);
  useEffect(() => () => clearTimeout(closeTimer.current), []);

  const rowAt = (y: number) => {
    const gesture = scrub.current;
    if (!gesture) {
      return null;
    }

    const index = Math.floor((y - gesture.top) / step);
    return index >= 0 && index < items.length ? index : null;
  };
  const onListDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0 || scrub.current) {
      return;
    }
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    scrub.current = { id: e.pointerId, top: e.currentTarget.getBoundingClientRect().top };
    instant.current = true;
    setActive(rowAt(e.clientY));
  };
  const onListMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!scrub.current || scrub.current.id !== e.pointerId) {
      return;
    }

    const index = rowAt(e.clientY);
    if (index !== active) {
      setActive(index);
    }
  };
  const onListUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!scrub.current || scrub.current.id !== e.pointerId) {
      return;
    }

    const index = e.type === "pointerup" ? rowAt(e.clientY) : null;
    scrub.current = null;
    if (index !== null) {
      pick(index, false);
    } else if (!rememberPosition) {
      setActive(null);
    }
  };
  const onListOver = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerType === "touch" || scrub.current) {
      return;
    }
    const row = (e.target as HTMLElement).closest<HTMLElement>("[data-index]");
    if (!row) {
      return;
    }

    const index = Number(row.dataset.index);
    if (index !== active) {
      setActive(index);
    }
  };

  const origin = `${side === "bottom" ? "top" : "bottom"} ${align}`;
  return (
    <div
      ref={rootRef}
      className={`group relative inline-block data-[disabled]:opacity-50${className ? ` ${className}` : ""}`}
      data-size={size}
      data-disabled={disabled ? "" : undefined}
      style={
        {
          "--gs-accent": accentColor,
          "--gs-surface": surfaceColor,
          "--gs-highlight": highlightColor,
          "--gs-text": textColor,
          "--gs-trigger-text": iconOnly ? "var(--muted-foreground)" : textColor,
          "--gs-trigger-surface": iconOnly ? "transparent" : "var(--muted)",
          "--gs-radius": `${radius}px`,
          "--gs-inner-radius": `${Math.max(3, radius - 4)}px`,
          "--gs-chip": `${S.chip}px`,
          "--gs-row": `${S.row}px`,
          "--gs-font": `${S.font}px`,
          "--gs-menu-w": `${menuWidth}px`,
          "--gs-pop": `${popDuration}ms`,
          "--gs-pop-out": `${popOut}ms`,
          "--gs-glide": `${glideDuration}ms`,
          "--gs-origin": origin,
        } as CSSProperties
      }
      onAnimationEnd={(e) => {
        if (e.animationName === "gs-swap" && rootRef.current) {
          delete rootRef.current.dataset.swap;
        }
      }}
    >
      <style>{STYLE}</style>
      <button
        ref={triggerRef}
        id={triggerId}
        type="button"
        role="combobox"
        aria-haspopup="listbox"
        aria-expanded={phase === "open"}
        aria-controls={phase === "open" ? `${id}-list` : undefined}
        aria-activedescendant={active !== null ? `${id}-${active}` : undefined}
        aria-label={ariaLabel}
        aria-describedby={describedBy}
        disabled={disabled}
        className={cn(
          "group/trigger relative m-0 inline-flex touch-manipulation items-center gap-1.5 rounded-md border-0 leading-none font-medium outline-none select-none [-webkit-tap-highlight-color:transparent] [background:var(--gs-trigger-surface)] [color:var(--gs-trigger-text)] [font-size:var(--gs-font)] [transition:background-color_100ms_ease,transform_160ms_cubic-bezier(0.23,1,0.32,1)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:cursor-not-allowed enabled:active:scale-[0.97] motion-reduce:enabled:active:scale-100 motion-reduce:[transition:background-color_100ms_ease] aria-expanded:[background:var(--gs-highlight)] [@media(hover:hover)_and_(pointer:fine)]:enabled:hover:[background:var(--gs-highlight)]",
          iconOnly ? "size-9 justify-center sm:size-10" : "h-[var(--gs-chip)] w-full justify-between pr-2 pl-2.5",
        )}
        onPointerDown={(e) => {
          if (e.button !== 0 || disabled) {
            return;
          }
          e.currentTarget.focus({ preventScroll: true });
          if (phase === "open") {
            close("pop");
          } else {
            open(false);
          }
        }}
        onClick={(event) => {
          // Keyboard and assistive clicks do not emit a pointerdown event.
          if (event.detail === 0 && !disabled) {
            if (phase === "open") {
              close("instant");
            } else {
              open(true);
            }
          }
        }}
        onKeyDown={onTriggerKey}
      >
        {iconOnly && items[selected]?.icon}
        <span
          id={valueId}
          className={cn(
            "data-[empty]:opacity-60 group-data-[swap]:animate-[gs-swap_160ms_ease] motion-reduce:group-data-[swap]:animate-none",
            iconOnly && "sr-only",
          )}
          key={current}
          data-empty={selected < 0 ? "" : undefined}
        >
          {selected >= 0 ? items[selected].label : placeholder}
        </span>
        {!iconOnly && (
          <ChevronDown
            className="size-3.5 shrink-0 text-muted-foreground transition-transform group-aria-expanded/trigger:rotate-180 motion-reduce:transition-none"
            aria-hidden="true"
          />
        )}
      </button>
      {phase !== "closed" ? (
        <div
          ref={menuRef}
          className="absolute z-20 min-w-full scale-95 p-1 opacity-0 shadow-md ring-1 ring-border [width:var(--gs-menu-w)] [border-radius:var(--gs-radius)] [background:var(--gs-surface)] [transform-origin:var(--gs-origin)] [transition:opacity_var(--gs-pop)_cubic-bezier(0.23,1,0.32,1),transform_var(--gs-pop)_cubic-bezier(0.23,1,0.32,1)] data-[state=open]:scale-100 data-[state=open]:opacity-100 data-[state=closed]:pointer-events-none data-[state=closed]:[transition-duration:var(--gs-pop-out)] data-[side=bottom]:top-[calc(100%+6px)] data-[side=top]:bottom-[calc(100%+6px)] data-[align=left]:left-0 data-[align=right]:right-0 motion-reduce:[transform:none]! motion-reduce:[transition:opacity_var(--gs-pop)_ease] motion-reduce:data-[state=closed]:[transition-duration:var(--gs-pop-out)]"
          data-state="open"
          aria-hidden={phase === "closing" || undefined}
          data-side={side}
          data-align={align}
        >
          <div
            id={`${id}-list`}
            role="listbox"
            aria-label={ariaLabel}
            className="group/list relative grid touch-none gap-px"
            data-live={active !== null ? "" : undefined}
            onPointerOver={onListOver}
            onPointerLeave={() => {
              if (!scrub.current && !rememberPosition) setActive(null);
            }}
            onPointerDown={onListDown}
            onPointerMove={onListMove}
            onPointerUp={onListUp}
            onPointerCancel={onListUp}
            onLostPointerCapture={onListUp}
          >
            <span
              ref={pillRef}
              className="pointer-events-none absolute top-0 right-0 left-0 opacity-0 [height:var(--gs-row)] [border-radius:var(--gs-inner-radius)] [background:var(--gs-highlight)] [transition:transform_var(--gs-glide)_cubic-bezier(0.23,1,0.32,1),opacity_150ms_ease] motion-reduce:[transition:opacity_150ms_ease]"
              aria-hidden="true"
            />
            {items.map((it, i) => (
              <div
                key={it.value}
                id={`${id}-${i}`}
                role="option"
                aria-selected={i === selected}
                data-index={i}
                onClick={(event) => {
                  if (event.detail === 0) {
                    pick(i, true);
                  }
                }}
                className="relative z-[1] flex cursor-pointer items-center gap-2 pr-2 pl-2.5 select-none [-webkit-tap-highlight-color:transparent] [height:var(--gs-row)] [border-radius:var(--gs-inner-radius)] [color:var(--gs-text)] [font-size:var(--gs-font)] [transition:background-color_150ms_ease] aria-selected:[background:color-mix(in_srgb,var(--gs-highlight)_60%,transparent)] group-data-[live]/list:aria-selected:bg-transparent"
              >
                {it.icon}
                <span className="min-w-0 flex-1 truncate font-medium">{it.label}</span>
                {showTags && it.tag ? (
                  <span className="shrink-0 [color:color-mix(in_srgb,var(--gs-text)_55%,transparent)] [font-size:calc(var(--gs-font)_-_2px)]">
                    {it.tag}
                  </span>
                ) : null}
                <span
                  className="inline-flex shrink-0 invisible [color:var(--gs-accent)] data-[on]:visible"
                  data-on={i === selected ? "" : undefined}
                  aria-hidden="true"
                >
                  <Check className="size-3.5" />
                </span>
              </div>
            ))}
          </div>
        </div>
      ) : null}
    </div>
  );
};

export default GlideSelect;
