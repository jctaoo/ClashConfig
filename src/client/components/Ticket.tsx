import type { ComponentProps, ReactNode } from "react";
import { cn } from "@/client/lib/utils";
import "./ticket.css";

type TicketProps = ComponentProps<"div"> & {
  header: ReactNode;
};

/** 票面上下两区由带半圆缺口的撕线分隔。外层保持透明，让缺口透出实际背景。 */
export function Ticket({ header, children, className, ...props }: TicketProps) {
  return (
    <div {...props} className={cn("ticket text-popover-foreground", className)}>
      <div className="rounded-t-xl border border-b-0 bg-popover px-4 pt-3 pb-2">{header}</div>
      <div className="ticket-seam relative -my-px flex h-4 items-center overflow-hidden bg-popover" aria-hidden="true">
        <span className="absolute top-0 -left-2 size-4 rounded-full border" />
        <span className="absolute top-0 -right-2 size-4 rounded-full border" />
        <span className="mx-3.5 flex-1 border-t border-dashed" />
      </div>
      <div className="rounded-b-xl border border-t-0 bg-popover px-4 pt-2 pb-3.5">{children}</div>
    </div>
  );
}
