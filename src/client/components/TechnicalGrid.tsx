import { useMedia } from "react-use";
import CursorGrid from "@/client/components/CursorGrid";
import { useCanvasThemeColors } from "@/client/lib/canvas-theme-colors";
import { cn } from "@/client/lib/utils";
import "./technical-grid.css";

const motionQuery = "(hover: hover) and (pointer: fine) and (prefers-reduced-motion: no-preference)";

export function TechnicalGrid({ className, warning = false }: { className?: string; warning?: boolean }) {
  const colors = useCanvasThemeColors();
  const interactive = useMedia(motionQuery, false);
  const highlightColor = warning ? colors?.warning : colors?.primary;
  const gridColor = warning ? colors?.warning : colors?.ring;

  return (
    <div
      className={cn("technical-grid pointer-events-none absolute inset-x-0 top-0 -z-10", className)}
      aria-hidden="true"
    >
      {gridColor && highlightColor && (
        <CursorGrid
          cellSize={32}
          color={highlightColor}
          gridColor={gridColor}
          gridOpacity={0.16}
          edgeFade={0}
          radius={128}
          maxOpacity={interactive ? 0.46 : 0}
          fillOpacity={interactive ? 0.025 : 0}
          holdTime={0}
          fadeDuration={320}
          spotlight={0}
          clickPulse={false}
          intro={false}
          dpr={1}
        />
      )}
    </div>
  );
}
