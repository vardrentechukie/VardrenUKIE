"use client";
import * as React from "react";
import Link from "next/link";
import { ChevronDown } from "lucide-react";
import { cn } from "@/lib/utils";

export type NavItem = { href: string; label: string; hint?: string };

const trigger = "inline-flex items-center gap-1 rounded-full px-4 py-2 text-[15px] font-medium text-(--mk-ink-soft) transition-colors hover:bg-(--mk-canvas) hover:text-(--mk-ink) focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-black";

/** A header link with a dropdown. Opens on click or Enter, closes on Escape, outside click or choosing a link. */
export function NavMenu({ label, href, items, wide, allLabel }: { label: string; href: string; items: NavItem[]; wide?: boolean; allLabel?: string }) {
  const [open, setOpen] = React.useState(false);
  const ref = React.useRef<HTMLDivElement>(null);
  const id = React.useId();

  React.useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => { if (!ref.current?.contains(e.target as Node)) setOpen(false); };
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") { setOpen(false); ref.current?.querySelector("button")?.focus(); } };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => { document.removeEventListener("mousedown", onDown); document.removeEventListener("keydown", onKey); };
  }, [open]);

  return (
    <div ref={ref} className="relative" onMouseEnter={() => setOpen(true)} onMouseLeave={() => setOpen(false)}>
      <button type="button" aria-expanded={open} aria-controls={id} onClick={() => setOpen(true)} className={trigger}>
        {label}<ChevronDown className={cn("size-4 transition-transform", open && "rotate-180")} aria-hidden />
      </button>
      {open && (
        <div id={id} className="absolute left-1/2 top-full z-50 -translate-x-1/2 pt-3">
          <div className={cn("mk-glass grid gap-1 rounded-[24px] p-2", wide ? "w-[34rem] grid-cols-2" : "w-72")}>
            {items.map((item) => (
              <Link key={item.href} href={item.href} onClick={() => setOpen(false)} className="rounded-2xl px-4 py-3 hover:bg-(--mk-canvas) focus-visible:outline-2 focus-visible:outline-black">
                <span className="block text-[15px] font-medium text-(--mk-ink)">{item.label}</span>
                {item.hint && <span className="mt-0.5 block text-[13px] leading-snug text-(--mk-muted)">{item.hint}</span>}
              </Link>
            ))}
            {allLabel && <Link href={href} onClick={() => setOpen(false)} className={cn("rounded-2xl px-4 py-3 text-[15px] font-medium text-(--mk-ink) underline-offset-4 hover:bg-(--mk-canvas) hover:underline", wide && "col-span-2")}>{allLabel}</Link>}
          </div>
        </div>
      )}
    </div>
  );
}
