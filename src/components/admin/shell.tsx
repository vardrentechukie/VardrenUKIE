"use client";
import * as React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Megaphone, Building2, Activity, LayoutDashboard, LifeBuoy, ScrollText, ShieldCheck, Sparkles, Timer, UsersRound } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Wordmark } from "@/components/brand/wordmark";
import { cn } from "@/lib/utils";
import { AdminActions, NoticeBar } from "./api";
import { roleLabels, type PlatformRole } from "@/domain/platform/roles";

const nav = [
  { href: "/admin", label: "Overview", icon: LayoutDashboard, exact: true },
  { href: "/admin/organisations", label: "Companies", icon: Building2 },
  { href: "/admin/users", label: "Platform users", icon: UsersRound },
  { href: "/admin/security", label: "Security", icon: ShieldCheck },
  { href: "/admin/theo/usage", label: "Theo usage", icon: Sparkles },
  { href: "/admin/announcements", label: "Announcements", icon: Megaphone },
  { href: "/admin/support", label: "Support access", icon: LifeBuoy },
  { href: "/admin/audit", label: "Audit log", icon: ScrollText },
  { href: "/admin/system/health", label: "System health", icon: Activity },
  { href: "/admin/system/jobs", label: "Background jobs", icon: Timer },
] as const;

/** The platform console frame. The server layout has already decided this person may see it. */
export function AdminShell({ email, role, children }: { email: string; role: PlatformRole; children: React.ReactNode }) {
  const pathname = usePathname();
  const current = (item: (typeof nav)[number]) => ("exact" in item && item.exact ? pathname === item.href : pathname === item.href || pathname.startsWith(`${item.href}/`));
  const links = (
    <nav aria-label="Platform" className="grid gap-0.5 max-md:grid-flow-col max-md:auto-cols-max">
      {nav.map((item) => (
        <Link key={item.href} href={item.href} aria-current={current(item) ? "page" : undefined}
          className={cn("flex h-10 items-center gap-2.5 whitespace-nowrap rounded-full px-3 text-sm transition-colors", current(item) ? "bg-action font-medium text-action-foreground" : "text-fg-muted hover:bg-surface-hover hover:text-fg")}>
          <item.icon className="size-4" aria-hidden /><span>{item.label}</span>
        </Link>))}
    </nav>
  );
  return (
    <AdminActions role={role}>
      <div className="app-wash flex h-dvh gap-3 p-0 text-fg md:p-3">
        <aside className="hidden w-60 shrink-0 flex-col rounded-[28px] bg-surface-raised shadow-xs md:flex">
          <div className="flex h-16 items-center gap-2 px-5"><Wordmark tone="auto" height={24} /><Badge tone="info">Platform</Badge></div>
          <div className="flex-1 p-2">{links}</div>
          <p className="truncate p-4 text-xs text-fg-muted" title={email}>{email}<span className="block">{roleLabels[role]}</span></p>
        </aside>
        <div className="flex min-w-0 flex-1 flex-col gap-3">
          <div className="flex min-h-14 items-center gap-2 bg-surface-raised px-4 pt-[env(safe-area-inset-top)] md:hidden"><Wordmark tone="auto" height={22} /><Badge tone="info">Platform</Badge></div>
          <div className="overflow-x-auto px-2 md:hidden">{links}</div>
          <main className="flex min-h-0 flex-1 flex-col overflow-y-auto">
            <div className="mx-auto grid w-full max-w-6xl content-start gap-6 p-6 lg:px-10 lg:py-8"><NoticeBar />{children}</div>
          </main>
        </div>
      </div>
    </AdminActions>
  );
}

export function PageHeader({ title, description, action }: { title: string; description?: string; action?: React.ReactNode }) {
  return <header className="flex flex-wrap items-end justify-between gap-3"><div><h1 className="text-[1.75rem] font-medium leading-tight tracking-[-0.03em] sm:text-[2rem]">{title}</h1>{description && <p className="mt-1 max-w-2xl text-sm text-fg-muted">{description}</p>}</div>{action}</header>;
}
