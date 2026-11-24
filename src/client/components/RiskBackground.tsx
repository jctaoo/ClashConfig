import { cn } from "@/client/lib/utils";
import "./risk-background.css";

/** Draws the risk tint beneath other background effects in a positioned, isolated page container. */
export function RiskBackground({ visible, animate = false }: { visible: boolean; animate?: boolean }) {
  return (
    <div
      aria-hidden="true"
      className={cn(
        "risk-background pointer-events-none absolute inset-0 -z-20 opacity-0 data-[visible=true]:opacity-100",
        animate && "motion-safe:transition-opacity motion-safe:duration-[240ms] motion-safe:ease-out",
      )}
      data-visible={visible}
    />
  );
}
