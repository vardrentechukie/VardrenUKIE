"use client";
import * as React from "react";
import Link from "next/link";
import { cn } from "@/lib/utils";

export type PillTab = { id: string; label: string; icon?: React.ElementType; href?: string; onSelect?: () => void; current?: boolean };

/** Dark floating tab bar (phones). The current tab is the highlighted pill with its label. Links when it has an address, a button otherwise. */
export function PillTabs({ tabs, label = "Main", className }: { tabs: readonly PillTab[]; label?: string; className?: string }) {
  return (
    <nav aria-label={label} className={cn("flex items-center gap-1 rounded-full bg-rail p-1.5 text-rail-foreground shadow-overlay", className)}>
      {tabs.map(({ id, label: text, icon: Icon, href, onSelect, current }) => {
        const body = <>{Icon && <Icon className="size-5 shrink-0" aria-hidden />}<span className={cn("truncate text-xs font-semibold", !current && "sr-only min-[420px]:not-sr-only")}>{text}</span></>;
        const cls = cn("flex h-11 min-w-11 flex-1 items-center justify-center gap-1.5 rounded-full px-2 transition-colors focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-action", current ? "bg-action text-action-foreground" : "text-rail-foreground hover:bg-rail-hover");
        return href ? <Link key={id} href={href} aria-current={current ? "page" : undefined} className={cls}>{body}</Link>
          : <button key={id} type="button" onClick={onSelect} aria-current={current ? "page" : undefined} className={cls}>{body}</button>;
      })}
    </nav>
  );
}
