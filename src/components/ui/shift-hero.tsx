import * as React from "react";
import { cn } from "@/lib/utils";

/**
 * The "today's shift" card: the one thing an officer needs first. The Vardren logo gradient with white text (AA on all three stops). The action goes in the footer, usually a SlideToConfirm.
 */
export function ShiftHero({ eyebrow = "Today's shift", time, detail, status, children, className }: { eyebrow?: string; time: string; detail?: React.ReactNode; status?: React.ReactNode; children?: React.ReactNode; className?: string }) {
  return (
    <section aria-label={eyebrow} className={cn("relative overflow-hidden rounded-xl bg-(image:--brand-gradient) p-5 text-white shadow-xs", className)}>
      <span aria-hidden className="absolute -right-10 -top-10 size-36 rounded-full bg-white/20" />
      <p className="relative text-sm font-medium">{eyebrow}</p>
      <p className="relative mt-1 text-3xl font-bold tabular-nums tracking-tight">{time}</p>
      {detail && <p className="relative mt-0.5 text-sm">{detail}</p>}
      {status && <p className="relative mt-2 inline-flex rounded-full bg-white/20 px-2.5 py-0.5 text-xs font-semibold">{status}</p>}
      {children && <div className="relative mt-4">{children}</div>}
    </section>
  );
}
