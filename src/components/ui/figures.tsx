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

/** A date such as "2026-12-23 07:00" reads as "Wed 23 Dec, 07:00". Anything else is shown as given. */
function show(value: React.ReactNode): { text: React.ReactNode; long: boolean } {
  if (typeof value !== "string") return { text: value, long: false };
  const match = /^(\d{4})-(\d{2})-(\d{2})(?:[ T](\d{2}:\d{2}))?/.exec(value);
  if (match) {
    const day = new Date(Date.UTC(+match[1], +match[2] - 1, +match[3])).toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" });
    return { text: match[4] ? `${day}, ${match[4]}` : day, long: true };
  }
  return { text: value, long: value.length > 6 };
}

/**
 * Overview figures as large stat cards: the label, a round arrow when the card opens somewhere, the value in large type and a status pill.
 * The pill says the status in words, so colour is never the only signal. A card with somewhere to go is a real button.
 */
export function Figures({ items, label = "Figures", className }: { items: readonly Figure[]; label?: string; className?: string }) {
  return (
    <ul aria-label={label} className={cn("grid grid-cols-2 gap-2.5 sm:gap-3 lg:grid-cols-3 2xl:grid-cols-4", className)}>
      {items.map((item) => {
        const tone = item.quiet ? "neutral" : item.tone ?? "neutral";
        const { badge, note } = look[tone];
        const shown = show(item.value);
        const words = item.quiet ? "Nothing to act on" : note;
        const body = (
          <>
            <span className="flex items-start gap-3">
              <span className="min-w-0 flex-1 text-[0.95rem] font-medium leading-snug tracking-[-0.01em] sm:text-[1.05rem]">{item.label}</span>
              {item.onSelect && <span aria-hidden className="grid size-9 shrink-0 place-items-center rounded-full ring-1 ring-border transition-colors group-hover:bg-surface-hover"><ArrowUpRight className="size-4" /></span>}
            </span>
            <span className="mt-auto flex flex-col items-start gap-2 pt-4 sm:flex-row sm:items-end sm:justify-between sm:gap-3 sm:pt-5">
              <span className={cn("font-medium tracking-[-0.04em] tabular-nums", shown.long ? "text-xl leading-tight sm:text-[1.6rem]" : "text-[2.25rem] leading-none sm:text-[2.75rem]")}>{shown.text}</span>
              {words && <Badge tone={item.quiet ? "success" : badge} className="sm:mb-1">{words}</Badge>}
            </span>
          </>
        );
        const card = "group flex h-full min-h-36 sm:min-h-40 w-full flex-col rounded-[24px] bg-surface-raised p-4 text-left shadow-xs sm:rounded-[28px] sm:p-5";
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
    <ul aria-hidden className="grid grid-cols-2 gap-2.5 sm:gap-3 lg:grid-cols-3 2xl:grid-cols-4">
      {Array.from({ length: count }, (_, index) => <li key={index} className="h-40 animate-pulse rounded-[28px] bg-surface-raised/70 motion-reduce:animate-none" />)}
    </ul>
  );
}
