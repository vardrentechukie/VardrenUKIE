"use client";
import * as React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { CalendarClock, FolderOpen, Home, MessagesSquare, UserRound, WifiOff } from "lucide-react";
import { cn } from "@/lib/utils";
import { OfficerLinks } from "./context";

const tabs = [
  { href: "/officer/home", label: "Home", Icon: Home },
  { href: "/officer/shifts", label: "Shifts", Icon: CalendarClock },
  { href: "/officer/operations", label: "Operations", Icon: FolderOpen },
  { href: "/officer/chat", label: "Chat", Icon: MessagesSquare },
  { href: "/officer/profile", label: "Profile", Icon: UserRound },
] as const;

/** Whether the browser reports a connection. It is a hint only: a request can still fail, so every action reports its own result. */
function useOnline() {
  return React.useSyncExternalStore(
    (notify) => { window.addEventListener("online", notify); window.addEventListener("offline", notify); return () => { window.removeEventListener("online", notify); window.removeEventListener("offline", notify); }; },
    () => navigator.onLine,
    () => true,
  );
}

/** The officer application frame: a slim header, the page, and a five-tab bottom bar with large touch targets. */
export function OfficerShell({ organisation, person, links, children }: { organisation: string; person: string; links: string[]; children: React.ReactNode }) {
  const path = usePathname();
  const online = useOnline();
  const set = React.useMemo(() => new Set(links), [links]);
  return (
    <OfficerLinks value={set}>
      <div className="mx-auto flex min-h-dvh w-full max-w-lg flex-col bg-background">
        <a href="#officer-main" className="sr-only focus:not-sr-only focus:absolute focus:left-2 focus:top-2 focus:z-50 focus:rounded-md focus:bg-surface focus:px-3 focus:py-2">Skip to content</a>
        <header className="sticky top-0 z-30 flex items-center justify-between gap-3 border-b border-border bg-background/95 px-4 pb-2 pt-[max(0.5rem,env(safe-area-inset-top))] backdrop-blur">
          <div className="min-w-0"><p className="truncate text-sm font-semibold">{organisation}</p><p className="truncate text-xs text-fg-muted">{person}</p></div>
          <span role="status" className={cn("inline-flex shrink-0 items-center gap-1 rounded-full px-2.5 py-1 text-xs font-medium", online ? "bg-success-subtle text-success-text" : "bg-warning-subtle text-warning-text")}>
            {!online && <WifiOff className="size-3.5" aria-hidden />}{online ? "Online" : "No connection"}
          </span>
        </header>
        {!online && <p role="alert" className="bg-warning-subtle px-4 py-2 text-xs text-warning-text">You are offline. What you see may be out of date, and nothing you send now reaches Vardren until you reconnect.</p>}
        <main id="officer-main" className="min-w-0 flex-1 pb-24">{children}</main>
        <nav aria-label="Primary" className="fixed inset-x-0 bottom-0 z-30 mx-auto w-full max-w-lg rounded-t-[28px] bg-surface-raised pb-[env(safe-area-inset-bottom)] shadow-[0_-8px_28px_-12px_rgb(0_0_0_/_0.3)]">
          <ul className="grid grid-cols-5 px-1 pt-1">
            {tabs.map(({ href, label, Icon }) => {
              const active = path === href || path.startsWith(`${href}/`);
              return (
                <li key={href}>
                  <Link href={href} aria-current={active ? "page" : undefined} className={cn("relative flex h-16 w-full flex-col items-center justify-center gap-0.5 rounded-2xl text-2xs font-medium", active ? "text-fg" : "text-fg-muted")}>
                    <span className={cn("grid h-8 w-12 place-items-center rounded-full", active && "bg-[var(--vardren-yellow)] text-black")}><Icon className="size-[22px]" strokeWidth={active ? 2.2 : 1.6} aria-hidden /></span>
                    {label}
                  </Link>
                </li>
              );
            })}
          </ul>
        </nav>
      </div>
    </OfficerLinks>
  );
}
