import * as React from "react";
import { cn } from "@/lib/utils";
import { tintClass, type Tint } from "@/lib/tint";

/**
 * A figure with a soft icon tile, as used across schedule and Today headers. The icon is decoration: the label and value carry the meaning.
 * Pass onClick or href-less `asChild` use by wrapping it in a button or link yourself.
 */
export function StatTile({ label, value, note, icon, tint = "amber", className, tone }: { label: string; value: React.ReactNode; note?: React.ReactNode; icon?: React.ReactNode; tint?: Tint; className?: string; tone?: "critical" | "warning" }) {
  return (
    <div className={cn("flex min-w-0 items-center gap-3 rounded-xl bg-surface-raised p-3 sm:p-4 shadow-xs", className)}>
      {icon && <span aria-hidden className={cn("grid size-9 shrink-0 sm:size-11 place-items-center rounded-lg [&_svg]:size-5", tintClass[tint])}>{icon}</span>}
      <div className="min-w-0">
        <p className="line-clamp-2 text-xs text-fg-secondary">{label}</p>
        <p className={cn("text-2xl font-semibold leading-tight tabular-nums", tone === "critical" && "text-critical-text", tone === "warning" && "text-warning-text")}>{value}</p>
        {note && <p className="truncate text-xs text-fg-muted">{note}</p>}
      </div>
    </div>
  );
}
