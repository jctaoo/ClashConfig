import { cn } from "@/client/lib/utils";
import "./qr-code-skeleton.css";

const gridSize = 21;
const finderSize = 7;
const finderOffset = gridSize - finderSize;
const finderOrigins = [
  [0, 0],
  [finderOffset, 0],
  [0, finderOffset],
] as const;

// Derive a stable pattern and stagger from each cell so rerenders don't reshuffle the dots.
const dots = Array.from({ length: gridSize ** 2 }, (_, index) => {
  const hash = Math.imul(index + 1, 2654435761);
  const seed = (hash ^ (hash >>> 13)) >>> 0;

  return { x: index % gridSize, y: Math.floor(index / gridSize), seed };
}).filter(({ x, y, seed }) => {
  const nearFinder = finderOrigins.some(
    ([left, top]) => x >= left - 1 && x <= left + finderSize && y >= top - 1 && y <= top + finderSize,
  );

  return !nearFinder && seed % 100 < 47;
});

export function QRCodeSkeleton({ className }: { className?: string }) {
  return (
    <svg
      aria-hidden="true"
      data-slot="qr-code-skeleton"
      viewBox="-1 -1 23 23"
      className={cn("block size-full fill-current text-muted-foreground/40", className)}
    >
      {finderOrigins.map(([x, y]) => (
        <g key={`${x}-${y}`}>
          <rect
            x={x + 0.65}
            y={y + 0.65}
            width="5.7"
            height="5.7"
            rx="1.3"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.1"
          />
          <rect x={x + 2.2} y={y + 2.2} width="2.6" height="2.6" rx="0.6" />
        </g>
      ))}
      {dots.map(({ x, y, seed }) => (
        <circle
          key={`${x}-${y}`}
          className={seed % 4 === 0 ? "qr-skeleton-pulse" : undefined}
          style={seed % 4 === 0 ? { animationDelay: `${(seed >>> 8) % 320}ms` } : undefined}
          cx={x + 0.5}
          cy={y + 0.5}
          r="0.35"
          opacity="0.72"
        />
      ))}
    </svg>
  );
}
