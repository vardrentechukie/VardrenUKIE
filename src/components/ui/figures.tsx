import * as React from "react";
import { AlertTriangle, CheckCircle2, CircleAlert, Gauge } from "lucide-react";
import { cn } from "@/lib/utils";
import { StatTile } from "./stat-tile";
import type { Tint } from "@/lib/tint";

export type FigureTone = "neutral" | "warning" | "critical" | "success";
export type Figure = { key: string; label: string; value: React.ReactNode; tone?: FigureTone; /** A zero that is not a worry reads "Nothing to act on". */ quiet?: boolean; onSelect?: () => void };

const look: Record<FigureTone, { Icon: React.ElementType; tint: Tint; note: string }> = {
  critical: { Icon: AlertTriangle, tint: "peach", note: "Needs action" },
  warning: { Icon: CircleAlert, tint: "amber", note: "Needs attention" },
  success: { Icon: CheckCircle2, tint: "mint", note: "On track" },
  neutral: { Icon: Gauge, tint: "lavender", note: "" },
};

/**
 * Overview figures as soft stat tiles. Each tile has an icon, a label and a large value; the note repeats the status in words so colour is never
 * the only signal. A figure with somewhere to go is a real button (keyboard and focus ring); one without is plain text.
 */
export function Figures({ items, label = "Figures", className }: { items: readonly Figure[]; label?: string; className?: string }) {
  return (
    <ul aria-label={label} className={cn("grid grid-cols-2 gap-3 lg:grid-cols-3 2xl:grid-cols-4", className)}>
      {items.map((item) => {
        const tone = item.quiet ? "neutral" : item.tone ?? "neutral";
        const { Icon, tint, note } = look[tone];
        const tile = <StatTile label={item.label} value={item.value} note={item.quiet ? "Nothing to act on" : note || undefined} icon={<Icon />} tint={item.quiet ? "mint" : tint} tone={tone === "critical" || tone === "warning" ? tone : undefined} className="h-full" />;
        return (
          <li key={item.key} className="min-w-0">
            {item.onSelect
              ? <button type="button" onClick={item.onSelect} className="block h-full w-full rounded-xl text-left transition-transform hover:-translate-y-px focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-border-focus motion-reduce:transition-none">{tile}</button>
              : tile}
          </li>
        );
      })}
    </ul>
  );
}

/** Placeholder while figures load, the same shape as the tiles so the page does not jump. */
export function FiguresSkeleton({ count = 4 }: { count?: number }) {
  return (
    <ul aria-hidden className="grid grid-cols-2 gap-3 lg:grid-cols-3 2xl:grid-cols-4">
      {Array.from({ length: count }, (_, index) => <li key={index} className="h-[5.5rem] animate-pulse rounded-xl bg-surface-sunken motion-reduce:animate-none" />)}
    </ul>
  );
}
