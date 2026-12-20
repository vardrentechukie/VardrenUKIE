"use client";
import * as React from "react";
import Link from "next/link";
import { Briefcase, Home, Menu, MessagesSquare, PanelLeftClose, PanelLeftOpen, Plus, Search } from "lucide-react";
import { Drawer, DrawerContent } from "@/components/ui/drawer";
import { PillTabs, type PillTab } from "@/components/ui/pill-tabs";
import { cn } from "@/lib/utils";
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
export function Sidebar({ app }: { app: App | null }) {
  const { data, hrefFor } = useCompany();
  const [expanded, setExpanded] = React.useState(false);
  // eslint-disable-next-line react-hooks/set-state-in-effect -- reads the saved preference after hydration
  React.useEffect(() => { setExpanded(window.localStorage.getItem(SIDEBAR_KEY) === "expanded"); }, []);
  const toggle = () => { const next = !expanded; setExpanded(next); window.localStorage.setItem(SIDEBAR_KEY, next ? "expanded" : "collapsed"); };
  const wide = expanded ? "lg:inline" : "";
  const row = (key: string, label: string, Icon: React.ElementType, on: boolean, href: string) => (
    <Link key={key} href={href} title={label} aria-label={label} aria-current={on ? "page" : undefined}
      className={cn("relative flex h-10 w-10 shrink-0 items-center justify-center gap-3 rounded-full text-sm transition-colors focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-action", expanded && "lg:w-full lg:justify-start lg:px-3", on ? "bg-action font-semibold text-action-foreground" : "text-rail-muted hover:bg-rail-hover hover:text-rail-foreground")}>
      <Icon className="size-[18px] shrink-0" aria-hidden />
      <span className={cn("hidden truncate", wide)}>{label}</span>
    </Link>
  );
  const admin = data.apps.find((entry) => entry.id === "admin");
  return (
    <aside aria-label="Applications" className="hidden shrink-0 py-3 pl-3 md:flex">
      <div className={cn("flex w-14 flex-col items-center gap-1 rounded-[28px] bg-rail px-2 py-3 text-rail-foreground shadow-overlay", expanded && "lg:w-56 lg:items-stretch")}>
        <nav aria-label="Applications" className={cn("flex min-h-0 flex-1 flex-col items-center gap-1 overflow-y-auto [scrollbar-width:none]", expanded && "lg:items-stretch")}>
          {row("home", "Today", Home, !app, hrefFor(null))}
          {sidebarAreas.map((area) => {
            const list = area.apps.map((id) => data.apps.find((entry) => entry.id === id)).filter((entry): entry is App => !!entry && !foldedIntoLead(entry.id, data.apps));
            if (!list.length) return null;
            return (
              <div key={area.id} role="group" aria-label={area.label ?? "Your work"} className={cn("mt-1 flex flex-col items-center gap-1 border-t border-white/10 pt-2", expanded && "lg:items-stretch")}>
                {area.label && <p className={cn("hidden px-3 pb-0.5 text-2xs font-semibold uppercase tracking-wide text-rail-muted", wide)}>{area.label}</p>}
                {list.map((entry) => row(entry.id, sidebarLabel(entry), iconFor(entry.icon), inDestination(entry, app), hrefFor(entry.id, entryNav(entry))))}
              </div>
            );
          })}
        </nav>
        {admin && <div className={cn("mt-1 flex flex-col items-center border-t border-white/10 pt-2", expanded && "lg:items-stretch")}>{row("admin", sidebarLabel(admin), iconFor(admin.icon), app?.id === "admin", hrefFor("admin", entryNav(admin)))}</div>}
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
    <nav aria-label={`${sidebarLabel(app)} sections`} className="mx-3 mt-3 shrink-0 rounded-full bg-rail p-1.5 text-rail-foreground shadow-overlay md:mx-4">
      <div className="flex items-center gap-1 overflow-x-auto [scrollbar-width:none]">
        {members.map((member, memberIndex) => (
          <React.Fragment key={member.id}>
            {memberIndex > 0 && <span className="ml-2 shrink-0 border-l border-white/10 pl-3 text-xs font-semibold text-rail-muted">{member.name}</span>}
            {navGroups(member).map((group) => ({ ...group, items: group.items.filter((entry) => !overviewFolded(member.id, entry, data.apps)) })).filter((group) => group.items.length).map((group, index) => (
              <div key={group.label ?? `start-${index}`} role="group" aria-label={group.label ?? "Overview"} className={cn("flex shrink-0 items-center gap-1", (index > 0 || memberIndex > 0) && "ml-2 border-l border-white/10 pl-3")}>
                {group.label && <span aria-hidden className="shrink-0 pr-1 text-2xs font-semibold uppercase tracking-wide text-rail-muted">{group.label}</span>}
                {group.items.map((entry) => { const on = member.id === app.id && entry.id === item.id; return (
                  <Link key={entry.id} ref={on ? current : undefined} href={hrefFor(member.id, entry.id)} aria-current={on ? "page" : undefined}
                    className={cn("flex h-9 shrink-0 items-center whitespace-nowrap rounded-full px-3.5 text-sm transition-colors focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-action", on ? "bg-action font-semibold text-action-foreground" : "text-rail-muted hover:bg-rail-hover hover:text-rail-foreground")}>{entry.label}</Link>); })}
              </div>))}
          </React.Fragment>))}
      </div>
    </nav>
  );
}

/** Phone navigation: a dark bar fixed to the bottom edge, clear of the home indicator. The current tab is the highlighted pill; "New" opens the list of things to start. */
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
  return <div className="fixed inset-x-0 bottom-0 z-[var(--z-nav)] md:hidden"><PillTabs tabs={tabs} className="rounded-none rounded-t-3xl px-3 pb-[max(0.5rem,env(safe-area-inset-bottom))] pt-2 shadow-[0_-8px_24px_-12px_rgb(0_0_0/0.4)]" /></div>;
}

/** Phone menu: every area the person can open, grouped the same way as the desktop sidebar. */
export function MenuSheet({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  const { data, hrefFor } = useCompany();
  const tile = (entry: App) => { const Icon = iconFor(entry.icon); return <Link key={entry.id} href={hrefFor(entry.id, entryNav(entry))} onClick={() => onOpenChange(false)} className="grid justify-items-center gap-1 rounded-xl bg-surface-raised p-3 text-center shadow-xs"><span className="grid size-10 place-items-center rounded-full bg-action-subtle text-action-text"><Icon className="size-5" aria-hidden /></span><span className="text-xs font-medium leading-tight">{sidebarLabel(entry)}</span></Link>; };
  const admin = data.apps.find((entry) => entry.id === "admin");
  return (
    <Drawer open={open} onOpenChange={onOpenChange}>
      <DrawerContent side="bottom" title="Menu" description={data.organization.name}>
        <div className="grid gap-4 overflow-y-auto p-4">
          {sidebarAreas.map((area) => { const list = area.apps.map((id) => data.apps.find((entry) => entry.id === id)).filter((entry): entry is App => !!entry && !foldedIntoLead(entry.id, data.apps)); if (!list.length) return null; return (
            <section key={area.id} className="grid gap-2"><h3 className="text-xs font-semibold uppercase tracking-wide text-fg-muted">{area.label ?? "Your work"}</h3><div className="grid grid-cols-3 gap-2">{list.map(tile)}</div></section>); })}
          {admin && <section className="grid gap-2"><h3 className="text-xs font-semibold uppercase tracking-wide text-fg-muted">Administration</h3><div className="grid grid-cols-3 gap-2">{tile(admin)}</div></section>}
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
        {quick.length ? <ul className="grid gap-1 overflow-y-auto p-3">{quick.map((entry) => <li key={entry.label}><button type="button" onClick={() => { onOpenChange(false); onNew(entry); }} className="flex h-12 w-full items-center gap-3 rounded-lg px-4 text-left text-sm hover:bg-surface-hover"><span className="grid size-8 place-items-center rounded-md bg-primary-subtle text-primary"><entry.Icon className="size-4" aria-hidden /></span>{entry.label}</button></li>)}</ul>
          : <p className="p-5 text-sm text-fg-secondary">There is nothing you can create from here. Open a section from the menu to see what you can do there.</p>}
      </DrawerContent>
    </Drawer>
  );
}
