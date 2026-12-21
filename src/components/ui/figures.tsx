import * as React from "react";
import { ArrowUpRight } from "lucide-react";
import { cn } from "@/lib/utils";
import { Badge, type BadgeTone } from "./badge";

export type FigureTone = "neutral" | "warning" | "critical" | "success";
export type Figure = { key: string; label: string; value: React.ReactNode; tone?: FigureTone; /** A zero that is not a worry reads "Nothing to act on". */ quiet?: boolean; onSelect?: () => void };

const look: Record<FigureTone, { badge: BadgeTone; note: string }> = {
  critical: { badge: "critical", note: "Needs action" },
  warning: { badge: "warning", note: "Needs attention" },
  success: { badge: "success", note: "On track" },
  neutral: { badge: "neutral", note: "" },
};

/**
 * Overview figures as large stat cards: the label, a round arrow when the card opens somewhere, the value in large type and a status pill.
 * The pill says the status in words, so colour is never the only signal. A card with somewhere to go is a real button.
 */
export function Figures({ items, label = "Figures", className }: { items: readonly Figure[]; label?: string; className?: string }) {
  return (
    <ul aria-label={label} className={cn("grid grid-cols-1 gap-3 min-[480px]:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4", className)}>
      {items.map((item) => {
        const tone = item.quiet ? "neutral" : item.tone ?? "neutral";
        const { badge, note } = look[tone];
        const words = item.quiet ? "Nothing to act on" : note;
        const body = (
          <>
            <span className="flex items-start gap-3">
              <span className="min-w-0 flex-1 text-[1.05rem] font-medium leading-snug tracking-[-0.01em]">{item.label}</span>
              {item.onSelect && <span aria-hidden className="grid size-9 shrink-0 place-items-center rounded-full ring-1 ring-border transition-colors group-hover:bg-surface-hover"><ArrowUpRight className="size-4" /></span>}
            </span>
            <span className="mt-auto flex items-end justify-between gap-3 pt-5">
              <span className="text-[2.75rem] font-medium leading-none tracking-[-0.04em] tabular-nums">{item.value}</span>
              {words && <Badge tone={item.quiet ? "success" : badge} className="mb-1">{words}</Badge>}
            </span>
          </>
        );
        const card = "group flex h-full min-h-40 w-full flex-col rounded-[28px] bg-surface-raised p-5 text-left shadow-xs";
        return (
          <li key={item.key} className="min-w-0">
            {item.onSelect
              ? <button type="button" onClick={item.onSelect} className={cn(card, "transition-transform hover:-translate-y-px focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-border-focus motion-reduce:transition-none")}>{body}</button>
              : <div className={card}>{body}</div>}
          </li>
        );
      })}
    </ul>
  );
}

/** Placeholder while figures load, the same shape as the tiles so the page does not jump. */
export function FiguresSkeleton({ count = 4 }: { count?: number }) {
  return (
    <ul aria-hidden className="grid grid-cols-1 gap-3 min-[480px]:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4">
      {Array.from({ length: count }, (_, index) => <li key={index} className="h-40 animate-pulse rounded-[28px] bg-surface-raised/70 motion-reduce:animate-none" />)}
    </ul>
  );
}
