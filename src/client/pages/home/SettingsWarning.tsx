import { TriangleAlert } from "lucide-react";

export function SettingsWarning({ children }: { children: string }) {
  return (
    <span>
      <TriangleAlert aria-hidden="true" className="mr-1 inline size-3.5 align-[-0.125em] text-[color:var(--warning)]" />
      {children}
    </span>
  );
}
