import * as React from "react";
import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import { cn } from "@/lib/utils";

/**
 * The building block of every page: a white card with a large title, an optional round arrow that opens the full view,
 * and room for actions such as a black pill filter. Matches the dashboard reference (rounded panels on the pastel canvas).
 */
export function Widget({ title, titleId, href, onOpen, openLabel, actions, children, className, bodyClassName, as: Tag = "section" }: {
  title?: React.ReactNode; titleId?: string; href?: string; onOpen?: () => void; openLabel?: string; actions?: React.ReactNode;
  children: React.ReactNode; className?: string; bodyClassName?: string; as?: "section" | "div" | "article";
}) {
  const id = React.useId();
  const headingId = titleId ?? id;
  const label = openLabel ?? (typeof title === "string" ? `Open ${title}` : "Open");
  return (
    <Tag aria-labelledby={title ? headingId : undefined} className={cn("flex min-w-0 flex-col rounded-[28px] bg-surface-raised p-5 shadow-xs sm:p-6", className)}>
      {(title || actions || href || onOpen) && (
        <header className="mb-4 flex items-start gap-3">
          {title && <h2 id={headingId} className="min-w-0 flex-1 text-xl font-medium tracking-[-0.02em] text-fg">{title}</h2>}
          {actions && <div className="flex shrink-0 flex-wrap items-center gap-2">{actions}</div>}
          {href ? <Link href={href} aria-label={label} className={arrowClass}><ArrowUpRight className="size-4" aria-hidden /></Link>
            : onOpen ? <button type="button" onClick={onOpen} aria-label={label} className={arrowClass}><ArrowUpRight className="size-4" aria-hidden /></button> : null}
        </header>
      )}
      <div className={cn("min-w-0 flex-1", bodyClassName)}>{children}</div>
    </Tag>
  );
}

const arrowClass = "grid size-10 shrink-0 place-items-center rounded-full bg-surface-raised text-fg ring-1 ring-border transition-colors hover:bg-surface-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-border-focus";

/** Filter pills: the chosen one is black, the rest are outlined. Real toggle buttons with aria-pressed. */
export function PillFilter<T extends string>({ options, value, onChange, label, className }: { options: readonly { value: T; label: string; count?: number }[]; value: T; onChange: (value: T) => void; label: string; className?: string }) {
  return (
    <div role="group" aria-label={label} className={cn("flex flex-wrap gap-1.5", className)}>
      {options.map((option) => {
        const on = option.value === value;
        return (
          <button key={option.value} type="button" aria-pressed={on} onClick={() => onChange(option.value)}
            className={cn("inline-flex h-9 items-center gap-1.5 rounded-full px-4 text-sm transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-border-focus", on ? "bg-action font-medium text-action-foreground" : "bg-surface-raised text-fg ring-1 ring-border hover:ring-border-strong")}>
            {option.label}{option.count !== undefined && <span className={cn("tabular-nums text-xs", on ? "opacity-80" : "text-fg-muted")}>{option.count}</span>}
          </button>
        );
      })}
    </div>
  );
}
