"use client";
import * as React from "react";
import { Home, Search, Menu, Check } from "lucide-react";
import * as Icons from "lucide-react";
import { Wordmark } from "@/components/brand/wordmark";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/patterns/states";
import { toast } from "@/components/ui/toast";
import { cn } from "@/lib/utils";
import { companyFromLocation } from "@/domain/tenant-address";
import { groupLabels } from "@/config/suite/apps";
import type { App, AppGroup, NavItem } from "@/config/suite/types";
import { suite, useLoad, type SuiteApps } from "./client";
import { DirectoryProvider } from "./directory";
import { CollectionView, Page, Panel } from "./collection-view";
import { ComplianceMatrix, Employees, LabourCosts, MyProfile, PayrollReview, Pipeline, Roster, Sites, Tiles, Timesheets, type Go } from "./views";

export type LegacyRenderer = (section: string, tab?: string) => React.ReactNode;
type Place = { app: string | null; nav: string };

const iconFor = (name: string) => (Icons as unknown as Record<string, React.ElementType>)[name] ?? Icons.Box;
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

export function SuiteWorkspace({ renderLegacy, openMobile, onSearch }: { renderLegacy: LegacyRenderer; openMobile: (screen: string) => void; onSearch: () => void }) {
  const { data, error, loading, reload } = useLoad<SuiteApps>(() => suite("suite.apps"), "apps");
  const [place, setPlace] = React.useState<Place>({ app: null, nav: "" });
  const [menu, setMenu] = React.useState(false);
  React.useEffect(() => { setPlace(readPlace()); const onPop = () => setPlace(readPlace()); window.addEventListener("popstate", onPop); return () => window.removeEventListener("popstate", onPop); }, []);
  // Give a first-time administrator an employee record of their own, so rostering, leave and the directory work from the first day.
  const bootstrapped = React.useRef(false);
  React.useEffect(() => { if (data && !data.employee && !bootstrapped.current) { bootstrapped.current = true; suite("suite.bootstrap").then(reload).catch(() => undefined); } }, [data, reload]);

  const go = React.useCallback((app: string | null, nav = "") => {
    setPlace({ app, nav }); setMenu(false);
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
      <div className="flex min-h-0 flex-1">
        <aside aria-label="Applications" className={cn("shrink-0 flex-col border-r border-nav-border bg-nav text-nav-foreground md:flex md:w-[15.5rem]", menu ? "fixed inset-y-0 left-0 z-40 flex w-72" : "hidden")}>
          <div className="flex h-12 items-center justify-between border-b border-nav-border px-3"><Wordmark tenant tone="auto" height={18} /></div>
          <div className="p-2"><button type="button" onClick={onSearch} className="flex h-8 w-full items-center gap-2 rounded-md border border-nav-border px-2 text-sm text-nav-muted hover:bg-nav-hover hover:text-nav-foreground"><Search className="size-4" /> Search<kbd className="ml-auto rounded border border-nav-border px-1 font-mono text-2xs">⌘K</kbd></button></div>
          <nav aria-label="Workspace navigation" className="min-h-0 flex-1 overflow-y-auto px-2 pb-3">
            <button type="button" onClick={() => go(null)} aria-current={!app ? "page" : undefined} className={cn("mt-1 flex h-8 w-full items-center gap-2.5 rounded-md px-2 text-sm", !app ? "bg-nav-hover font-medium" : "text-nav-muted hover:bg-nav-hover hover:text-nav-foreground")}><Home className="size-4" /> Home</button>
            {groups.map((group) => {
              const list = data.apps.filter((entry) => entry.group === group);
              if (!list.length) return null;
              return <div key={group} className="mt-3"><h3 className="px-2 py-1 text-2xs font-medium uppercase tracking-wider text-nav-muted">{groupLabels[group]}</h3>
                <ul className="grid gap-0.5">{list.map((entry) => { const Icon = iconFor(entry.icon); const on = entry.id === app?.id; return (
                  <li key={entry.id}><button type="button" onClick={() => go(entry.id, entry.nav[0]?.id)} aria-current={on ? "page" : undefined} className={cn("flex h-8 w-full items-center gap-2.5 rounded-md px-2 text-sm transition-colors", on ? "bg-nav-hover font-medium" : "text-nav-muted hover:bg-nav-hover hover:text-nav-foreground")}><Icon className="size-4 shrink-0" aria-hidden /><span className="truncate">{entry.name}</span></button>
                    {on && <ul className="ml-4 mt-0.5 grid gap-0.5 border-l border-nav-border pl-2">{entry.nav.map((nav) => <li key={nav.id}><button type="button" onClick={() => go(entry.id, nav.id)} aria-current={item?.id === nav.id ? "page" : undefined} className={cn("h-7 w-full truncate rounded-md px-2 text-left text-sm", item?.id === nav.id ? "bg-nav-hover font-medium text-nav-foreground" : "text-nav-muted hover:bg-nav-hover hover:text-nav-foreground")}>{nav.label}</button></li>)}</ul>}
                  </li>); })}</ul></div>;
            })}
          </nav>
        </aside>
        {menu && <button type="button" aria-label="Close menu" className="fixed inset-0 z-30 bg-overlay md:hidden" onClick={() => setMenu(false)} />}
        <div className="flex min-h-0 min-w-0 flex-1 flex-col bg-background">
          <div className="flex h-10 items-center gap-2 border-b border-border px-3 md:hidden"><Button variant="ghost" size="icon-sm" aria-label="Open applications" onClick={() => setMenu(true)}><Menu /></Button><span className="truncate text-sm font-medium">{app ? `${app.name}${item ? ` · ${item.label}` : ""}` : "Home"}</span></div>
          <div className="min-h-0 flex-1 overflow-y-auto">
            {app && item ? <AppView key={`${app.id}/${item.id}`} app={app} item={item} data={data} renderLegacy={renderLegacy} openMobile={openMobile} go={go} /> : <HomeView data={data} go={go} />}
          </div>
        </div>
      </div>
    </DirectoryProvider>
  );
}

function HomeView({ data, go }: { data: SuiteApps; go: (app: string | null, nav?: string) => void }) {
  const tasks = useLoad<{ id: string; collection: string; label: string; title: string; status: string; app: string }[]>(() => suite("suite.tasks"), "tasks");
  const hour = new Date().getHours();
  const first = data.user.name.split(" ")[0] || "";
  const nav = (app: App) => app.nav[0]?.id ?? "";
  return (
    <Page title={`${hour < 12 ? "Good morning" : hour < 18 ? "Good afternoon" : "Good evening"}${first ? `, ${first}` : ""}`} sub={data.organization.name}>
      <div className="grid gap-4 lg:grid-cols-[2fr_1fr]">
        <div className="grid content-start gap-4">
          {data.apps.some((app) => app.id === "workplace") && <MyDay go={go} apps={data.apps} />}
          {groups.map((group) => { const list = data.apps.filter((app) => app.group === group && app.id !== "workplace"); if (!list.length) return null; return (
            <section key={group} aria-label={groupLabels[group]} className="grid gap-2"><h2 className="text-sm font-semibold text-fg-secondary">{groupLabels[group]}</h2>
              <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">{list.map((app) => { const Icon = iconFor(app.icon); return <button key={app.id} type="button" onClick={() => go(app.id, nav(app))} className="grid gap-1 rounded-xl border border-border bg-surface p-3 text-left shadow-xs transition-colors hover:bg-surface-hover"><span className="flex items-center gap-2 font-medium"><Icon className="size-4 text-primary" aria-hidden /> {app.name}</span><span className="line-clamp-2 text-xs text-fg-secondary">{app.description}</span></button>; })}</div></section>); })}
        </div>
        <Panel title="My tasks">
          {tasks.loading && !tasks.data ? <p className="text-sm text-fg-muted">Loading…</p> : !tasks.data?.length ? <p className="flex items-center gap-2 text-sm text-fg-secondary"><Check className="size-4 text-success" /> Nothing is waiting for you.</p> :
            <ul className="grid gap-2">{tasks.data.map((task) => <li key={task.id}><button type="button" onClick={() => go(task.app, navIdFor(data.apps, task.app, task.collection))} className="grid w-full gap-0.5 rounded-lg border border-border p-2 text-left hover:bg-surface-hover"><span className="text-xs text-fg-muted">{task.label}</span><span className="text-sm">{task.title}</span></button></li>)}</ul>}
        </Panel>
      </div>
    </Page>
  );
}

function MyDay({ go, apps }: { go: (app: string | null, nav?: string) => void; apps: App[] }) {
  const { data } = useLoad<{ tiles: { label: string; value: number | string; tone?: string; to?: { collection?: string } }[] }>(() => suite("suite.dashboard", { app: "workplace" }), "myday");
  if (!data?.tiles.length) return null;
  return <section aria-label="My workplace" className="grid gap-2"><h2 className="text-sm font-semibold text-fg-secondary">My workplace</h2><div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-4">{data.tiles.map((tile) => <button key={tile.label} type="button" onClick={() => go("workplace", tile.to?.collection ? navIdFor(apps, "workplace", tile.to.collection) : "home")} className="grid gap-1 rounded-xl border border-border bg-surface p-3 text-left shadow-xs hover:bg-surface-hover"><span className="text-xs text-fg-secondary">{tile.label}</span><span className="text-lg font-semibold tabular-nums">{tile.value}</span></button>)}</div></section>;
}

const navIdFor = (apps: App[], appId: string, collection: string) => apps.find((app) => app.id === appId)?.nav.find((entry) => entry.kind === "collection" && entry.collection === collection)?.id ?? apps.find((app) => app.id === appId)?.nav[0]?.id ?? "";
const collectionToNav = (app: App, collection: string, statuses?: string[]) => app.nav.find((entry) => entry.kind === "collection" && entry.collection === collection && (!statuses || !entry.statuses || statuses.every((s) => entry.statuses!.includes(s)))) ?? app.nav.find((entry) => entry.kind === "collection" && entry.collection === collection);

function AppView({ app, item, data, renderLegacy, openMobile, go }: { app: App; item: NavItem; data: SuiteApps; renderLegacy: LegacyRenderer; openMobile: (screen: string) => void; go: (app: string | null, nav?: string) => void }) {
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
