"use client";
import * as React from "react";
import Link from "next/link";
import Image from "next/image";
import { Briefcase, Home, Menu, MessagesSquare, PanelLeftClose, PanelLeftOpen, Plus, Search, ShieldCheck } from "lucide-react";
import { Wordmark } from "@/components/brand/wordmark";
import { Drawer, DrawerContent } from "@/components/ui/drawer";
import type { PillTab } from "@/components/ui/pill-tabs";
import { cn } from "@/lib/utils";
import { moduleOf, moduleTile } from "@/lib/modules";
import { destinationApps, destinationLabel, destinationOf, entryNav, foldedIntoLead, navGroups, overviewFolded, sidebarAreas } from "@/config/suite/apps";
import type { App, AppId, NavItem } from "@/config/suite/types";
import { iconFor } from "@/prototype/suite/icons";
import type { SuiteApps } from "@/prototype/suite/client";
import { useCompany } from "./context";
import { quickFor, type Quick } from "./quick-actions";

export const sidebarLabel = (app: App) => destinationLabel(app.id as AppId, app.name);
/** True when this application is the one open, or shares a sidebar entry with it. */
const inDestination = (entry: App, open: App | null) => !!open && (entry.id === open.id || !!destinationOf(entry.id)?.members.includes(open.id as AppId));
const SIDEBAR_KEY = "vardren:sidebar";

/**
 * The application rail: a floating dark pill of icons (labels on hover, focus and in the accessible name). The current application is the highlighted circle.
 * "Show labels" widens it for people who prefer words, and the choice is remembered. Tablets always keep the icon pill.
 */
export type RailEntry = { key: string; label: string; Icon: React.ElementType; current: boolean; href: string };
export function Sidebar({ app, officerNavigation }: { app: App | null; officerNavigation?: readonly RailEntry[] }) {
  const { data, hrefFor, platformAdmin } = useCompany();
  const [expanded, setExpanded] = React.useState(true);
  // eslint-disable-next-line react-hooks/set-state-in-effect -- reads the saved preference after hydration
  React.useEffect(() => { setExpanded(window.localStorage.getItem(SIDEBAR_KEY) !== "collapsed"); }, []);
  const toggle = () => { const next = !expanded; setExpanded(next); window.localStorage.setItem(SIDEBAR_KEY, next ? "expanded" : "collapsed"); };
  const wide = expanded ? "lg:inline" : "";
  const row = (key: string, label: string, Icon: React.ElementType, on: boolean, href: string) => (
    <Link key={key} href={href} title={label} aria-label={label} aria-current={on ? "page" : undefined}
      className={cn("relative flex h-10 w-10 shrink-0 items-center justify-center gap-3 rounded-full text-[15px] transition-colors focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-border-focus", expanded && "lg:w-full lg:justify-start lg:pl-2 lg:pr-3", on ? "bg-action font-semibold text-action-foreground" : "text-rail-foreground hover:bg-rail-hover")}>
      <span aria-hidden className={cn("grid size-7 shrink-0 place-items-center rounded-full", moduleTile[moduleOf(key === "home" ? null : key)])}><Icon className="size-4" /></span>
      <span className={cn("hidden truncate", wide)}>{label}</span>
    </Link>
  );
  const admin = data.apps.find((entry) => entry.id === "admin");
  const homeHref = officerNavigation ? "/officer/home" : hrefFor(null);
  return (
    <aside aria-label="Applications" className="hidden shrink-0 md:flex">
      <div className={cn("flex w-16 flex-col items-center gap-1 rounded-[28px] bg-rail px-2.5 py-4 text-rail-foreground shadow-xs", expanded && "lg:w-60 lg:items-stretch lg:px-3")}>
        <Link href={homeHref} aria-label="Vardren, Today" className={cn("mb-3 flex h-9 shrink-0 items-center justify-center rounded-full", expanded && "lg:justify-start lg:px-2")}>
          <Image src="/brand/vardren-mark.png" alt="" width={30} height={23} className={cn("h-[23px] w-[30px]", expanded && "lg:hidden")} />
          <span className={cn("hidden", expanded && "lg:inline-flex")}><Wordmark tone="auto" height={24} /></span>
        </Link>
        <nav aria-label="Applications" className={cn("flex min-h-0 flex-1 flex-col items-center gap-1 overflow-y-auto [scrollbar-width:none]", expanded && "lg:items-stretch")}>
          {officerNavigation ? officerNavigation.map((entry) => row(entry.key, entry.label, entry.Icon, entry.current, entry.href)) : <>
          {row("home", "Today", Home, !app, homeHref)}
          {sidebarAreas.map((area) => {
            const list = area.apps.map((id) => data.apps.find((entry) => entry.id === id)).filter((entry): entry is App => !!entry && !foldedIntoLead(entry.id, data.apps));
            if (!list.length) return null;
            return (
              <div key={area.id} role="group" aria-label={area.label ?? "Your work"} className={cn("mt-1.5 flex flex-col items-center gap-0.5", expanded && "lg:items-stretch")}>
                {area.label && <p className={cn("hidden px-3 pb-0.5 text-2xs font-semibold uppercase tracking-wide text-rail-muted", wide)}>{area.label}</p>}
                {list.map((entry) => row(entry.id, sidebarLabel(entry), iconFor(entry.icon), inDestination(entry, app), hrefFor(entry.id, entryNav(entry))))}
              </div>
            );
          })}</>}
        </nav>
        {!officerNavigation && (admin || platformAdmin) && <div className={cn("mt-1.5 flex flex-col items-center gap-0.5", expanded && "lg:items-stretch")}>
          {admin && row("admin", sidebarLabel(admin), iconFor(admin.icon), app?.id === "admin", hrefFor("admin", entryNav(admin)))}
          {platformAdmin && row("platform-admin", "Platform admin", ShieldCheck, false, "/admin")}
        </div>}
        <button type="button" onClick={toggle} aria-label={expanded ? "Hide labels" : "Show labels"} aria-expanded={expanded} title={expanded ? "Hide labels" : "Show labels"} className={cn("mt-1 hidden size-10 items-center justify-center gap-3 rounded-full text-rail-muted hover:bg-rail-hover hover:text-rail-foreground focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-action lg:flex", expanded && "lg:w-full lg:justify-start lg:px-3")}>
          {expanded ? <PanelLeftClose className="size-[18px]" aria-hidden /> : <PanelLeftOpen className="size-[18px]" aria-hidden />}<span className={cn("hidden text-sm", wide)}>Hide labels</span>
        </button>
      </div>
    </aside>
  );
}

/**
 * Sections as a top bar, the same dark pill as the application rail: one scrolling row, grouped under short headings.
 * Applications that share a destination (for example Command and Patrols) appear in the same bar, each under its own name.
 * The current section scrolls into view, which matters most on phones and tablets.
 */
export function SectionNav({ app, item }: { app: App; item: NavItem }) {
  const { data, hrefFor } = useCompany();
  const members = destinationApps(app, data.apps);
  const current = React.useRef<HTMLAnchorElement>(null);
  React.useEffect(() => { current.current?.scrollIntoView({ block: "nearest", inline: "center" }); }, [app.id, item.id]);
  if (members.reduce((sum, member) => sum + navGroups(member).reduce((count, group) => count + group.items.filter((entry) => !overviewFolded(member.id, entry, data.apps)).length, 0), 0) < 2) return null;
  return (
    <nav aria-label={`${sidebarLabel(app)} sections`} className="shrink-0 px-4 pt-1 md:px-0 md:pt-0">
      <div className="flex items-center gap-1.5 overflow-x-auto py-0.5 [scrollbar-width:none]">
        {members.map((member, memberIndex) => (
          <React.Fragment key={member.id}>
            {memberIndex > 0 && <span className="ml-2 shrink-0 border-l border-border pl-3 text-xs font-semibold text-fg-muted">{member.name}</span>}
            {navGroups(member).map((group) => ({ ...group, items: group.items.filter((entry) => !overviewFolded(member.id, entry, data.apps)) })).filter((group) => group.items.length).map((group, index) => (
              <div key={group.label ?? `start-${index}`} role="group" aria-label={group.label ?? "Overview"} className={cn("flex shrink-0 items-center gap-1", (index > 0 || memberIndex > 0) && "ml-2 border-l border-border pl-3")}>
                {group.label && <span aria-hidden className="shrink-0 pr-1 text-2xs font-semibold uppercase tracking-wide text-fg-muted">{group.label}</span>}
                {group.items.map((entry) => { const on = member.id === app.id && entry.id === item.id; return (
                  <Link key={entry.id} ref={on ? current : undefined} href={hrefFor(member.id, entry.id)} aria-current={on ? "page" : undefined}
                    className={cn("flex h-10 shrink-0 items-center whitespace-nowrap rounded-full px-4 text-sm transition-colors focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-border-focus", on ? "bg-action font-semibold text-action-foreground" : "bg-surface-raised text-fg ring-1 ring-border hover:ring-border-strong")}>{entry.label}</Link>); })}
              </div>))}
          </React.Fragment>))}
      </div>
    </nav>
  );
}

/** Phone navigation: a white bar fixed to the bottom edge, clear of the home indicator, with "New" as a raised black button in the middle. The current tab is black with a small bar under its label. */
export function MobileBar({ app, onMenu, onNew, onSearch }: { app: App | null; onMenu: () => void; onNew: () => void; onSearch: () => void }) {
  const { data, hrefFor } = useCompany();
  const workplace = data.apps.find((entry) => entry.id === "workplace");
  const messages = data.apps.find((entry) => entry.id === "communications");
  const tabs: PillTab[] = [
    { id: "today", label: "Today", icon: Home, href: hrefFor(null), current: !app },
    workplace ? { id: "work", label: "My work", icon: Briefcase, href: hrefFor("workplace", entryNav(workplace)), current: app?.id === "workplace" } : { id: "search", label: "Search", icon: Search, onSelect: onSearch },
    { id: "new", label: "New", icon: Plus, onSelect: onNew },
    messages ? { id: "messages", label: "Messages", icon: MessagesSquare, href: hrefFor("communications", entryNav(messages)), current: app?.id === "communications" } : { id: "search2", label: "Search", icon: Search, onSelect: onSearch },
    { id: "menu", label: "Menu", icon: Menu, onSelect: onMenu, current: !!app && app.id !== "workplace" && app.id !== "communications" },
  ];
  return <WorkspaceMobileBar tabs={tabs} />;
}

/** The same responsive navigation control for the company and frontline workspaces. */
export function WorkspaceMobileBar({ tabs }: { tabs: readonly PillTab[] }) {
  return (
    <nav aria-label="Main" className="fixed inset-x-0 bottom-0 z-[var(--z-nav)] rounded-t-[28px] bg-nav pb-[env(safe-area-inset-bottom)] text-nav-foreground shadow-[0_-8px_28px_-14px_rgb(0_0_0/0.35)] md:hidden">
      <ul className="grid grid-cols-5 items-end px-2 pt-1">
        {tabs.map(({ id, label, icon: Icon, href, onSelect, current }) => {
          if (id === "new") return (
            <li key={id} className="grid place-items-center">
              <button type="button" onClick={onSelect} aria-label="New" aria-haspopup="dialog" className="-mt-6 mb-1.5 grid size-14 place-items-center rounded-full bg-black text-white ring-4 ring-nav transition-transform active:scale-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-black dark:bg-action dark:text-action-foreground dark:focus-visible:outline-action">
                {Icon && <Icon className="size-6" strokeWidth={2.4} aria-hidden />}
              </button>
            </li>);
          const body = <>{Icon && <Icon className="size-[22px]" strokeWidth={current ? 2.3 : 1.7} aria-hidden />}<span className={cn("text-2xs", current ? "font-semibold" : "font-medium")}>{label}</span>{current && <span aria-hidden className="absolute bottom-1 h-1 w-5 rounded-full bg-current" />}</>;
          const cls = cn("relative flex h-14 w-full flex-col items-center justify-center gap-0.5 rounded-xl transition-colors focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-current", current ? "text-nav-foreground" : "text-fg-muted hover:text-nav-foreground");
          return <li key={id}>{href ? <Link href={href} aria-current={current ? "page" : undefined} className={cls}>{body}</Link> : <button type="button" onClick={onSelect} aria-current={current ? "page" : undefined} className={cls}>{body}</button>}</li>;
        })}
      </ul>
    </nav>
  );
}

/** Phone menu: every area the person can open, grouped the same way as the desktop sidebar. */
export function MenuSheet({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  const { data, hrefFor, platformAdmin } = useCompany();
  const tile = (entry: App) => { const Icon = iconFor(entry.icon); return <Link key={entry.id} href={hrefFor(entry.id, entryNav(entry))} onClick={() => onOpenChange(false)} className="grid justify-items-center gap-1 rounded-xl bg-surface-raised p-3 text-center shadow-xs"><span className={cn("grid size-10 place-items-center rounded-full", moduleTile[moduleOf(entry.id)])}><Icon className="size-5" aria-hidden /></span><span className="text-xs font-medium leading-tight">{sidebarLabel(entry)}</span></Link>; };
  const admin = data.apps.find((entry) => entry.id === "admin");
  return (
    <Drawer open={open} onOpenChange={onOpenChange}>
      <DrawerContent side="bottom" title="Menu" description={data.organization.name}>
        <div className="grid gap-4 overflow-y-auto p-4">
          {sidebarAreas.map((area) => { const list = area.apps.map((id) => data.apps.find((entry) => entry.id === id)).filter((entry): entry is App => !!entry && !foldedIntoLead(entry.id, data.apps)); if (!list.length) return null; return (
            <section key={area.id} className="grid gap-2"><h3 className="text-xs font-semibold uppercase tracking-wide text-fg-muted">{area.label ?? "Your work"}</h3><div className="grid grid-cols-3 gap-2">{list.map(tile)}</div></section>); })}
          {(admin || platformAdmin) && <section className="grid gap-2"><h3 className="text-xs font-semibold uppercase tracking-wide text-fg-muted">Administration</h3><div className="grid grid-cols-3 gap-2">{admin && tile(admin)}{platformAdmin && <Link href="/admin" onClick={() => onOpenChange(false)} className="grid justify-items-center gap-1 rounded-xl bg-surface-raised p-3 text-center shadow-xs"><span className="grid size-10 place-items-center rounded-full bg-action-subtle text-action-text"><ShieldCheck className="size-5" aria-hidden /></span><span className="text-xs font-medium leading-tight">Platform admin</span></Link>}</div></section>}
        </div>
      </DrawerContent>
    </Drawer>
  );
}

/** Phone list of the "New" jobs. */
export function NewSheet({ open, onOpenChange, data, onNew }: { open: boolean; onOpenChange: (open: boolean) => void; data: SuiteApps; onNew: (quick: Quick) => void }) {
  const quick = quickFor(data);
  return (
    <Drawer open={open} onOpenChange={onOpenChange}>
      <DrawerContent side="bottom" title="New" description="Start something new">
        {quick.length ? <ul className="grid gap-1 overflow-y-auto p-3">{quick.map((entry) => <li key={entry.label}><button type="button" onClick={() => { onOpenChange(false); onNew(entry); }} className="flex h-12 w-full items-center gap-3 rounded-lg px-4 text-left text-sm hover:bg-surface-hover"><span className="grid size-8 place-items-center rounded-full bg-tint-amber text-black"><entry.Icon className="size-4" aria-hidden /></span>{entry.label}</button></li>)}</ul>
          : <p className="p-5 text-sm text-fg-secondary">There is nothing you can create from here. Open a section from the menu to see what you can do there.</p>}
      </DrawerContent>
    </Drawer>
  );
}

