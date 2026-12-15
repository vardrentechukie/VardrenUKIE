"use client";
import * as React from "react";
import { Home, Search, Bell, Moon, Sun, LayoutGrid, Briefcase, User } from "lucide-react";
import { Avatar } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { Drawer, DrawerContent } from "@/components/ui/drawer";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { EmptyState } from "@/components/patterns/states";
import { toast } from "@/components/ui/toast";
import { useTheme } from "@/components/providers/theme-provider";
import { useInstall } from "@/components/providers/pwa";
import { cn } from "@/lib/utils";
import { companyFromLocation } from "@/domain/tenant-address";
import { groupLabels } from "@/config/suite/apps";
import type { App, AppGroup, NavItem } from "@/config/suite/types";
import { suite, useLoad, type SuiteApps } from "./client";
import { DirectoryProvider } from "./directory";
import { CollectionView, Page } from "./collection-view";
import { ComplianceMatrix, Employees, LabourCosts, MyProfile, PayrollReview, Pipeline, Roster, Sites, Tiles, Timesheets, type Go } from "./views";
import { MyCalendar } from "./calendar";
import { useAppHeader } from "@/lib/use-app-header";
import { HomeView, navIdFor } from "./home";
import { iconFor } from "./icons";

export type LegacyRenderer = (section: string, tab?: string) => React.ReactNode;
export type Chrome = { siteSlot?: React.ReactNode; unread: number; onNotifications: () => void; onProfile: () => void; onSignOut: () => void };
type Place = { app: string | null; nav: string };
type NavTo = (app: string | null, nav?: string) => void;
const groups: AppGroup[] = ["security", "people", "business"];

/** The company's address for the current page, e.g. "/acme", so each application can have its own link. */
function basePath() {
  if (typeof window === "undefined") return null;
  const slug = companyFromLocation(window.location.pathname, window.location.search);
  return slug && window.location.pathname.split("/").filter(Boolean)[0] === slug ? `/${slug}` : null;
}
function readPlace(): Place {
  if (typeof window === "undefined") return { app: null, nav: "" };
  const base = basePath();
  if (!base) return { app: null, nav: "" };
  const parts = window.location.pathname.slice(base.length).split("/").filter(Boolean);
  return { app: parts[0] ?? null, nav: parts[1] ?? "" };
}

export function SuiteWorkspace({ renderLegacy, openMobile, chrome }: { renderLegacy: LegacyRenderer; openMobile: (screen: string) => void; chrome: Chrome }) {
  const { data, error, loading, reload } = useLoad<SuiteApps>(() => suite("suite.apps"), "apps");
  const [place, setPlace] = React.useState<Place>({ app: null, nav: "" });
  const [sheet, setSheet] = React.useState(false);
  const [search, setSearch] = React.useState<{ open: boolean; q: string }>({ open: false, q: "" });
  // eslint-disable-next-line react-hooks/set-state-in-effect -- reads the current place from the URL after hydration and on back/forward
  React.useEffect(() => { setPlace(readPlace()); const onPop = () => setPlace(readPlace()); window.addEventListener("popstate", onPop); return () => window.removeEventListener("popstate", onPop); }, []);
  React.useEffect(() => {
    const onKey = (event: KeyboardEvent) => { if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") { event.preventDefault(); setSearch({ open: true, q: "" }); } };
    window.addEventListener("keydown", onKey); return () => window.removeEventListener("keydown", onKey);
  }, []);
  // Give a first-time administrator an employee record of their own, so rostering, leave and the directory work from the first day.
  const bootstrapped = React.useRef(false);
  React.useEffect(() => { if (data && !data.employee && !bootstrapped.current) { bootstrapped.current = true; suite("suite.bootstrap").then(reload).catch(() => undefined); } }, [data, reload]);

  const go = React.useCallback<NavTo>((app, nav = "") => {
    setPlace({ app, nav }); setSheet(false); setSearch((current) => ({ ...current, open: false }));
    const base = basePath();
    if (base) window.history.pushState(null, "", app ? `${base}/${app}${nav ? `/${nav}` : ""}` : base);
  }, []);

  if (error) return <div className="grid h-full place-items-center p-6"><EmptyState title="The workspace could not be loaded" body={error} action={<Button onClick={reload}>Try again</Button>} /></div>;
  if (loading && !data) return <div className="grid h-full place-items-center text-sm text-fg-muted">Loading your workspace…</div>;
  if (!data) return null;

  const app = data.apps.find((item) => item.id === place.app) ?? null;
  const item = app ? app.nav.find((entry) => entry.id === place.nav) ?? app.nav[0] : null;
  return (
    <DirectoryProvider home={data}>
      <div className="flex min-h-0 flex-1 gap-3 p-0 md:p-3">
        <Rail data={data} app={app} go={go} />
        <div className="flex min-h-0 min-w-0 flex-1 flex-col gap-3">
          <TopBar data={data} app={app} item={item} go={go} chrome={chrome} onSearch={() => setSearch({ open: true, q: "" })} />
          <main className="min-h-0 flex-1 overflow-y-auto pb-28 md:soft-panel md:pb-0">
            {app && item ? <AppView key={`${app.id}/${item.id}`} app={app} item={item} data={data} renderLegacy={renderLegacy} openMobile={openMobile} go={go} /> : <HomeView data={data} go={go} onSearch={(q) => setSearch({ open: true, q: q ?? "" })} />}
          </main>
        </div>
        <MobileBar data={data} app={app} go={go} chrome={chrome} onApps={() => setSheet(true)} />
        <AppsSheet open={sheet} onOpenChange={setSheet} data={data} go={go} />
        <SuiteSearch open={search.open} initial={search.q} onOpenChange={(open) => setSearch((current) => ({ ...current, open }))} data={data} go={go} />
      </div>
    </DirectoryProvider>
  );
}

/** Floating icon rail: one icon per application, grouped, with the name on hover. */
function Rail({ data, app, go }: { data: SuiteApps; app: App | null; go: NavTo }) {
  const button = (on: boolean) => cn("relative grid size-11 shrink-0 place-items-center rounded-2xl transition-all", on ? "bg-surface-raised text-primary shadow-xs" : "text-fg-muted hover:bg-surface-hover hover:text-fg");
  return (
    <aside aria-label="Applications" className="soft-panel hidden w-[4.5rem] shrink-0 flex-col items-center gap-2 py-3 md:flex">
      <button type="button" onClick={() => go(null)} aria-label="Vardren home" className="mb-1 grid size-11 place-items-center overflow-hidden rounded-2xl shadow-xs"><img src="/icons/icon-192.png" alt="" width={44} height={44} /></button>
      <button type="button" title="Home" aria-label="Home" aria-current={!app ? "page" : undefined} onClick={() => go(null)} className={button(!app)}><Home className="size-5" /></button>
      <nav aria-label="Applications" className="flex min-h-0 flex-1 flex-col items-center gap-1 overflow-y-auto px-1 [scrollbar-width:none]">
        {groups.map((group) => { const list = data.apps.filter((entry) => entry.group === group && entry.id !== "admin"); if (!list.length) return null; return (
          <div key={group} className="grid justify-items-center gap-1 border-t border-border pt-2 first:border-t-0">{list.map((entry) => { const Icon = iconFor(entry.icon); const on = entry.id === app?.id; return <button key={entry.id} type="button" title={entry.name} aria-label={entry.name} aria-current={on ? "page" : undefined} onClick={() => go(entry.id, entry.nav[0]?.id)} className={button(on)}><Icon className="size-5" />{on && <span className="absolute -left-1 h-5 w-1 rounded-full bg-primary" />}</button>; })}</div>); })}
      </nav>
      {data.apps.some((entry) => entry.id === "admin") && <button type="button" title="Administration" aria-label="Administration" onClick={() => go("admin", "settings")} className={button(app?.id === "admin")}>{(() => { const Icon = iconFor("Settings2"); return <Icon className="size-5" />; })()}</button>}
    </aside>
  );
}

function TopBar({ data, app, item, go, chrome, onSearch }: { data: SuiteApps; app: App | null; item: NavItem | null; go: NavTo; chrome: Chrome; onSearch: () => void }) {
  const { theme, toggle } = useTheme();
  const pwa = useInstall();
  const headerRef = useAppHeader<HTMLElement>();
  const pills: { id: string; label: string; on: boolean; run: () => void }[] = app
    ? app.nav.map((entry) => ({ id: entry.id, label: entry.label, on: item?.id === entry.id, run: () => go(app.id, entry.id) }))
    : [{ id: "home", label: "Dashboard", on: true, run: () => go(null) }, ...(data.apps.some((entry) => entry.id === "hr") ? [{ id: "employees", label: "Employees", on: false, run: () => go("hr", "employees") }] : []), ...(data.apps.some((entry) => entry.id === "analytics") ? [{ id: "reports", label: "Reports", on: false, run: () => go("analytics", "overview") }] : [])];
  return (
    <header ref={headerRef} className="soft-panel relative flex min-h-14 flex-wrap items-center gap-2 rounded-none px-3 py-2 max-md:rounded-b-[28px] max-md:bg-deep-navy! max-md:pt-[calc(env(safe-area-inset-top)+0.5rem)] max-md:text-white max-md:shadow-overlay max-md:border-0 md:rounded-[var(--radius-2xl)]">
      <div className="min-w-0 md:hidden"><div className="truncate text-sm font-semibold">{app?.name ?? data.organization.name}</div></div>
      <nav aria-label={app ? `${app.name} sections` : "Main"} className="hidden min-w-0 flex-1 items-center gap-1.5 overflow-x-auto py-0.5 [scrollbar-width:none] md:flex">
        {pills.map((pill) => <button key={pill.id} type="button" onClick={pill.run} aria-current={pill.on ? "page" : undefined} className={cn("h-10 shrink-0 whitespace-nowrap rounded-full px-4 text-sm transition-all", pill.on ? "soft-pill font-medium text-fg ring-1 ring-primary/20" : "text-fg-secondary hover:bg-surface-hover")}>{pill.label}</button>)}
      </nav>
      <div className="ml-auto flex items-center gap-1.5">
        {chrome.siteSlot}
        <button type="button" onClick={onSearch} aria-label="Search" className="soft-pill grid size-10 place-items-center text-fg-secondary"><Search className="size-4" /></button>
        <button type="button" onClick={toggle} aria-label={`Switch to ${theme === "dark" ? "light" : "dark"} mode`} className="soft-pill hidden size-10 place-items-center text-fg-secondary sm:grid">{theme === "dark" ? <Sun className="size-4" /> : <Moon className="size-4" />}</button>
        <button type="button" onClick={chrome.onNotifications} aria-label={`Notifications, ${chrome.unread} unread`} className="soft-pill relative grid size-10 place-items-center text-fg-secondary"><Bell className="size-4" />{chrome.unread > 0 && <span className="absolute right-2 top-2 size-2 rounded-full bg-primary" />}</button>
        <DropdownMenu><DropdownMenuTrigger asChild><button type="button" aria-label="Account menu" className="rounded-full ring-2 ring-white/70"><Avatar name={data.user.name} size={40} /></button></DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            {(pwa.canInstall || pwa.ios) && <DropdownMenuItem onSelect={() => { if (pwa.canInstall) void pwa.install(); else toast({ title: "Install Vardren on this device", description: "Tap the Share button, then Add to Home Screen." }); }}>Install the app</DropdownMenuItem>}
            {(pwa.push === "on" || pwa.push === "off" || pwa.push === "blocked") && <DropdownMenuItem onSelect={() => { void pwa.togglePush().then((message) => toast({ title: "Alerts", description: message })); }}>{pwa.push === "on" ? "Turn alerts off" : "Turn alerts on"}</DropdownMenuItem>}
            <DropdownMenuItem onSelect={chrome.onProfile}>Profile and account security</DropdownMenuItem>
            <DropdownMenuItem onSelect={() => window.dispatchEvent(new Event("vardren:lock"))}>Lock device</DropdownMenuItem>
            <DropdownMenuItem onSelect={() => window.dispatchEvent(new Event("vardren:set-pin"))}>Set or change PIN</DropdownMenuItem>
            <DropdownMenuItem onSelect={chrome.onSignOut}>Sign out</DropdownMenuItem>
          </DropdownMenuContent></DropdownMenu>
      </div>
      {app && <nav aria-label={`${app.name} sections`} className="order-last -mx-1 flex basis-full gap-1.5 overflow-x-auto px-1 pb-1 [scrollbar-width:none] md:hidden">{pills.map((pill) => <button key={pill.id} type="button" onClick={pill.run} aria-current={pill.on ? "page" : undefined} className={cn("h-9 shrink-0 whitespace-nowrap rounded-full px-3.5 text-sm", pill.on ? "bg-white font-medium text-deep-navy" : "bg-white/10 text-white/80")}>{pill.label}</button>)}</nav>}
    </header>
  );
}

/** Phone and installed-app navigation: attached to the bottom edge, clear of the home indicator, with the apps launcher raised in the middle. */
function MobileBar({ data, app, go, chrome, onApps }: { data: SuiteApps; app: App | null; go: NavTo; chrome: Chrome; onApps: () => void }) {
  const workplace = data.apps.find((entry) => entry.id === "workplace");
  const tab = (label: string, Icon: React.ElementType, on: boolean, run: () => void, badge = 0) => <button key={label} type="button" onClick={run} aria-current={on ? "page" : undefined} className={cn("relative flex h-14 min-w-14 flex-1 flex-col items-center justify-center gap-0.5 text-2xs font-medium transition-colors", on ? "text-primary" : "text-fg-muted")}><Icon className="size-[22px]" strokeWidth={on ? 2.2 : 1.6} />{label}{badge > 0 && <span className="absolute right-4 top-2 size-2 rounded-full bg-primary" />}{on && <span aria-hidden className="absolute bottom-1 h-1 w-5 rounded-full bg-primary" />}</button>;
  return (
    <nav aria-label="Main" className="fixed inset-x-0 bottom-0 z-30 flex items-end rounded-t-[28px] bg-surface-raised px-2 pb-[env(safe-area-inset-bottom)] pt-1 shadow-[0_-8px_28px_-12px_rgb(60_72_120_/_0.35)] md:hidden">
      {tab("Home", Home, !app, () => go(null))}
      {workplace ? tab("Me", Briefcase, app?.id === "workplace", () => go("workplace", "shifts")) : tab("Search", Search, false, () => window.dispatchEvent(new KeyboardEvent("keydown", { key: "k", ctrlKey: true })))}
      <div className="grid flex-1 place-items-center"><button type="button" onClick={onApps} aria-label="All applications" className="-mt-7 mb-1 grid size-14 place-items-center rounded-full bg-primary text-primary-foreground shadow-overlay ring-4 ring-surface-raised active:scale-95"><LayoutGrid className="size-6" /></button></div>
      {tab("Alerts", Bell, false, chrome.onNotifications, chrome.unread)}
      {tab("Profile", User, false, chrome.onProfile)}
    </nav>
  );
}

function AppsSheet({ open, onOpenChange, data, go }: { open: boolean; onOpenChange: (open: boolean) => void; data: SuiteApps; go: NavTo }) {
  return (
    <Drawer open={open} onOpenChange={onOpenChange}>
      <DrawerContent side="bottom" title="Applications" description={data.organization.name}>
        <div className="grid gap-4 overflow-y-auto p-4">
          {groups.map((group) => { const list = data.apps.filter((entry) => entry.group === group); if (!list.length) return null; return (
            <section key={group} className="grid gap-2"><h3 className="text-xs font-semibold uppercase tracking-wide text-fg-muted">{groupLabels[group]}</h3>
              <div className="grid grid-cols-3 gap-2">{list.map((entry) => { const Icon = iconFor(entry.icon); return <button key={entry.id} type="button" onClick={() => go(entry.id, entry.nav[0]?.id)} className="soft-card grid justify-items-center gap-1 p-3 text-center"><span className="grid size-10 place-items-center rounded-2xl bg-primary-subtle text-primary"><Icon className="size-5" /></span><span className="text-xs font-medium leading-tight">{entry.name}</span></button>; })}</div></section>); })}
        </div>
      </DrawerContent>
    </Drawer>
  );
}

type Hit = { kind: string; id: string; title: string; subtitle: string; app: string; collection?: string };
/** Search across applications, their sections and the records and people this person is allowed to see. */
function SuiteSearch({ open, initial, onOpenChange, data, go }: { open: boolean; initial: string; onOpenChange: (open: boolean) => void; data: SuiteApps; go: NavTo }) {
  const [q, setQ] = React.useState(initial);
  const [hits, setHits] = React.useState<Hit[]>([]);
  const [busy, setBusy] = React.useState(false);
  // eslint-disable-next-line react-hooks/set-state-in-effect -- search box starts from the given text each time it opens
  React.useEffect(() => { if (open) setQ(initial); }, [open, initial]);
  React.useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- clears results when the search is closed or too short
    if (!open || q.trim().length < 2) { setHits([]); return; }
    let live = true; setBusy(true);
    const timer = setTimeout(() => { suite<Hit[]>("suite.search", { q: q.trim() }).then((list) => { if (live) setHits(list); }).catch(() => { if (live) setHits([]); }).finally(() => { if (live) setBusy(false); }); }, 220);
    return () => { live = false; clearTimeout(timer); };
  }, [q, open]);
  const needle = q.trim().toLowerCase();
  const places = needle.length < 1 ? [] : data.apps.flatMap((entry) => entry.nav.filter((nav) => `${entry.name} ${nav.label}`.toLowerCase().includes(needle)).map((nav) => ({ app: entry.id, nav: nav.id, label: `${entry.name} · ${nav.label}` }))).slice(0, 8);
  const open_ = (hit: Hit) => hit.kind === "Application" ? go(hit.id, data.apps.find((entry) => entry.id === hit.id)?.nav[0]?.id) : hit.kind === "Employee" ? go("hr", "employees") : go(hit.app, navIdFor(data.apps, hit.app, hit.collection ?? ""));
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-xl" aria-describedby={undefined}>
        <div className="flex items-center gap-2 pr-8"><Search className="size-4 text-fg-muted" /><input autoFocus value={q} onChange={(event) => setQ(event.target.value)} placeholder="Search people, records, applications" aria-label="Search" className="h-10 flex-1 bg-transparent text-md outline-none" /></div>
        <div className="grid max-h-[50dvh] gap-1 overflow-y-auto" role="listbox" aria-label="Results">
          {places.map((place) => <button key={place.app + place.nav} type="button" onClick={() => go(place.app, place.nav)} className="flex items-center justify-between rounded-xl px-3 py-2 text-left text-sm hover:bg-surface-hover"><span>{place.label}</span><span className="text-xs text-fg-muted">Go to</span></button>)}
          {hits.map((hit) => <button key={hit.kind + hit.id} type="button" onClick={() => open_(hit)} className="grid gap-0.5 rounded-xl px-3 py-2 text-left hover:bg-surface-hover"><span className="text-sm font-medium">{hit.title}</span><span className="text-xs text-fg-muted">{hit.kind} · {hit.subtitle}</span></button>)}
          {needle.length >= 2 && !busy && !places.length && !hits.length && <p className="px-3 py-4 text-sm text-fg-muted">Nothing found. You only see what your permissions allow.</p>}
          {needle.length < 2 && <p className="px-3 py-4 text-sm text-fg-muted">Type at least two characters. Press Ctrl or Cmd + K any time.</p>}
        </div>
      </DialogContent>
    </Dialog>
  );
}

const collectionToNav = (app: App, collection: string, statuses?: string[]) => app.nav.find((entry) => entry.kind === "collection" && entry.collection === collection && (!statuses || !entry.statuses || statuses.every((s) => entry.statuses!.includes(s)))) ?? app.nav.find((entry) => entry.kind === "collection" && entry.collection === collection);

function AppView({ app, item, data, renderLegacy, openMobile, go }: { app: App; item: NavItem; data: SuiteApps; renderLegacy: LegacyRenderer; openMobile: (screen: string) => void; go: NavTo }) {
  const inApp: Go = (target) => {
    if (target.view) { const entry = app.nav.find((nav) => nav.kind === "view" && nav.view === target.view); if (entry) { go(app.id, entry.id); return; } }
    if (target.collection) { const entry = collectionToNav(app, target.collection, target.statuses); if (entry) { go(app.id, entry.id); return; } }
    toast({ title: "That is in another application", description: "Open it from the home screen." });
  };
  switch (item.kind) {
    case "legacy": return <>{renderLegacy(item.section, item.tab)}</>;
    case "mobile": return <Page title={item.label} sub="This opens in the mobile workspace."><Button onClick={() => openMobile(item.screen)}>Open {item.label}</Button></Page>;
    case "collection": return <CollectionView collection={item.collection} statuses={item.statuses} title={item.label} />;
    case "view": return <ViewSwitch app={app} view={item.view} title={item.label} renderLegacy={renderLegacy} inApp={inApp} />;
  }
}

function ViewSwitch({ app, view, title, renderLegacy, inApp }: { app: App; view: string; title: string; renderLegacy: LegacyRenderer; inApp: Go }) {
  switch (view) {
    case "dashboard": return app.id === "operations" ? <>{renderLegacy("Overview")}</> : <Tiles app={app.id} go={inApp} title={`${app.name}`} sub={app.description} />;
    case "employees": return <Employees />;
    case "roster": return <Roster />;
    case "my-calendar": return <MyCalendar />;
    case "compliance-matrix": return <ComplianceMatrix />;
    case "compliance-audit": return <ComplianceMatrix gapsOnly title="Audit preparation: gaps and expiries" />;
    case "pipeline": return <Pipeline />;
    case "sites": return <Sites go={inApp} />;
    case "labour-costs": return <LabourCosts />;
    case "timesheets": return <Timesheets />;
    case "payroll-review": return <PayrollReview />;
    case "my-profile": return <MyProfile />;
    case "reporting": return <Tiles app="hr" go={inApp} title="HR reporting" sub="Headcount, onboarding, leave and absence at a glance." />;
    case "analytics-workforce": return <Tiles app="workforce" go={inApp} title="Workforce analytics" />;
    case "analytics-hr": return <Tiles app="hr" go={inApp} title="HR analytics" />;
    case "analytics-compliance": return <Tiles app="compliance" go={inApp} title="Compliance analytics" />;
    case "attendance-exceptions": return <CollectionView collection="attendance" statuses={["disputed", "clocked-in"]} title="Attendance exceptions" />;
    case "applications": return <Applications />;
    default: return <Page title={title}><EmptyState title="Not available" body="This section is not available." /></Page>;
  }
}

type CatalogueRow = { id: string; name: string; group: string; description: string; includedInPlan: boolean; switchedOff: boolean; available: boolean; locked: boolean };
function Applications() {
  const { data, error, loading, reload } = useLoad<CatalogueRow[]>(() => suite("suite.catalogue"), "catalogue");
  const [busy, setBusy] = React.useState("");
  const toggle = async (row: CatalogueRow) => {
    setBusy(row.id);
    try { await suite("suite.setApp", { app: row.id, enabled: row.switchedOff }); toast({ title: row.switchedOff ? `${row.name} switched on` : `${row.name} switched off`, description: "People will see the change the next time they open the workspace." }); reload(); }
    catch (caught) { toast({ title: "Could not change that", description: caught instanceof Error ? caught.message : undefined, tone: "critical" }); } finally { setBusy(""); }
  };
  return (
    <Page title="Applications" sub="Applications included in your plan can be switched on or off for the whole company. Switching one off hides it and blocks its data. Nothing is deleted.">
      {error ? <EmptyState title="Applications could not be loaded" body={error} /> : loading && !data ? <p className="text-sm text-fg-muted">Loading…</p> :
        <div className="grid gap-2">{data?.map((row) => <div key={row.id} className="flex items-center justify-between gap-3 rounded-xl border border-border bg-surface p-3"><div><div className="font-medium">{row.name}</div><div className="text-xs text-fg-secondary">{row.description}</div></div>
          {!row.includedInPlan ? <span className="text-xs text-fg-muted">Not in your plan</span> : row.locked ? <span className="text-xs text-fg-muted">Always on</span> : <Button size="sm" variant={row.switchedOff ? "primary" : "secondary"} loading={busy === row.id} onClick={() => toggle(row)}>{row.switchedOff ? "Switch on" : "Switch off"}</Button>}</div>)}</div>}
    </Page>
  );
}
