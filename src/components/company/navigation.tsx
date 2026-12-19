"use client";
import * as React from "react";
import Link from "next/link";
import { Briefcase, Check, Home, Menu, MessagesSquare, PanelLeftClose, PanelLeftOpen, Plus, Search } from "lucide-react";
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

/** Sections as a contextual sidebar, grouped under short headings. Applications that share a sidebar entry (for example Command and Patrols) share one, each under its own name. */
export function SectionNav({ app, item }: { app: App; item: NavItem }) {
  const { data, hrefFor } = useCompany();
  const members = destinationApps(app, data.apps);
  if (members.reduce((sum, member) => sum + member.nav.length, 0) < 2) return null;
  return (
    <nav aria-label={`${sidebarLabel(app)} sections`} className="my-3 ml-3 hidden w-[13.5rem] shrink-0 flex-col gap-3 overflow-y-auto rounded-xl bg-surface-raised px-2 py-3 shadow-xs lg:flex">
      {members.map((member, memberIndex) => (
        <div key={member.id} className="grid gap-3">
          {memberIndex > 0 && <p className="mt-1 border-t border-border px-2.5 pt-3 text-xs font-semibold text-fg">{member.name}</p>}
          {navGroups(member).map((group) => ({ ...group, items: group.items.filter((entry) => !overviewFolded(member.id, entry, data.apps)) })).filter((group) => group.items.length).map((group, index) => (
            <div key={group.label ?? `start-${index}`} role="group" aria-label={group.label ?? "Overview"} className="grid gap-px">
              {group.label && <p className="px-2.5 pb-0.5 text-2xs font-semibold uppercase tracking-wide text-fg-muted">{group.label}</p>}
              {group.items.map((entry) => { const on = member.id === app.id && entry.id === item.id; return (
                <Link key={entry.id} href={hrefFor(member.id, entry.id)} aria-current={on ? "page" : undefined} className={cn("flex h-8 w-full items-center rounded-md px-2.5 text-left text-sm transition-colors", on ? "bg-action-subtle font-semibold text-fg" : "text-fg-secondary hover:bg-surface-hover hover:text-fg")}><span className="truncate">{entry.label}</span></Link>); })}
            </div>))}
        </div>))}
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

/** Phone list of an application's sections, in place of a strip of tabs that scrolls off the screen. */
export function SectionsSheet({ open, onOpenChange, app, item }: { open: boolean; onOpenChange: (open: boolean) => void; app: App | null; item: NavItem | null }) {
  const { data, hrefFor } = useCompany();
  if (!app) return null;
  return (
    <Drawer open={open} onOpenChange={onOpenChange}>
      <DrawerContent side="bottom" title={sidebarLabel(app)} description="Choose a section">
        <div className="grid gap-3 overflow-y-auto p-3">{destinationApps(app, data.apps).flatMap((member, memberIndex) => navGroups(member).map((group, index) => ({ member, memberIndex, group, index }))).map(({ member, memberIndex, group, index }) => (
          <div key={`${member.id}/${group.label ?? index}`} className="grid gap-1">
            {(group.label || (memberIndex > 0 && index === 0)) && <p className="px-4 text-xs font-semibold uppercase tracking-wide text-fg-muted">{memberIndex > 0 ? `${member.name}${group.label ? ` · ${group.label}` : ""}` : group.label}</p>}
            <ul className="grid gap-1">{group.items.map((entry) => { const on = member.id === app.id && entry.id === item?.id; return <li key={entry.id}><Link href={hrefFor(member.id, entry.id)} onClick={() => onOpenChange(false)} aria-current={on ? "page" : undefined} className={cn("flex h-12 w-full items-center justify-between rounded-lg px-4 text-left text-sm", on ? "bg-primary-subtle font-semibold text-fg" : "hover:bg-surface-hover")}>{entry.label}{on && <Check className="size-4 text-primary" aria-hidden />}</Link></li>; })}</ul>
          </div>))}</div>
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
