"use client";
import * as React from "react";
import { ChevronLeft, ChevronRight, Check } from "lucide-react";
import { Avatar } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { groupLabels } from "@/config/suite/apps";
import type { App, AppGroup } from "@/config/suite/types";
import { suite, useLoad, type SuiteApps } from "./client";
import { iconFor } from "./icons";
import { useNow } from "@/lib/use-now";

type Overview = {
  from: string; to: string; viewingAll: boolean;
  absences: { employeeId: string; name: string; jobTitle: string | null; items: { kind: "leave" | "absence"; label: string; start: string; end: string; status: string }[] }[];
  onboarding: { employeeId: string; name: string; jobTitle: string | null; done: number; total: number }[];
  upcoming: { id: string; kind: string; title: string; sub: string; when: string; app: string; collection: string; tone: "info" | "warning" }[];
};
type Go = (app: string | null, nav?: string) => void;
const groups: AppGroup[] = ["security", "people", "business"];
const DAY = 86_400_000;
const iso = (ms: number) => new Date(ms).toISOString().slice(0, 10);
const mondayOf = (ms: number) => { const d = new Date(ms); d.setUTCHours(0, 0, 0, 0); return d.getTime() - ((d.getUTCDay() + 6) % 7) * DAY; };

export const navIdFor = (apps: App[], appId: string, collection: string) => apps.find((app) => app.id === appId)?.nav.find((entry) => (entry.kind === "collection" && entry.collection === collection) || (entry.kind === "view" && entry.view === collection))?.id ?? apps.find((app) => app.id === appId)?.nav[0]?.id ?? "";

function barStyle(item: { kind: string; label: string; status: string }) {
  if (item.kind === "absence") return "bg-gradient-to-r from-amber-400 to-orange-400 text-white";
  if (item.status === "submitted") return "bg-gradient-to-r from-sky-200 to-indigo-200 text-indigo-900 ring-1 ring-indigo-300/60";
  return item.label === "Annual leave" ? "bg-gradient-to-r from-emerald-500 to-green-500 text-white" : "bg-gradient-to-r from-violet-600 to-indigo-500 text-white";
}

export function AbsenceTimeline({ data, onOpen }: { data: SuiteApps; onOpen?: () => void }) {
  const now = useNow();
  const [start, setStart] = React.useState(() => mondayOf(Date.now()));
  const span = 21;
  const { data: overview, error, loading } = useLoad<Overview>(() => suite("home.overview", { from: iso(start), days: span }), String(start));
  const days = Array.from({ length: span }, (_, i) => start + i * DAY);
  const today = iso(now);
  const col = (date: string, clampTo: "start" | "end") => { const index = Math.round((Date.parse(date) - start) / DAY); return Math.min(span, Math.max(0, index)) + (clampTo === "end" ? 1 : 0) + 1; };
  const rows = overview?.absences ?? [];
  return (
    <section aria-label="Planned absences" className="soft-panel grid gap-3 p-4 sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-xl font-semibold tracking-tight sm:text-2xl">Planned absences</h2>
        <div className="flex items-center gap-1.5">
          <button type="button" aria-label="Earlier" onClick={() => setStart(start - 7 * DAY)} className="soft-pill grid size-9 place-items-center"><ChevronLeft className="size-4" /></button>
          <button type="button" onClick={() => setStart(mondayOf(Date.now()))} className="soft-pill h-9 px-4 text-sm">{new Date(start).toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" })} – {new Date(start + (span - 1) * DAY).toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" })}</button>
          <button type="button" aria-label="Later" onClick={() => setStart(start + 7 * DAY)} className="soft-pill grid size-9 place-items-center"><ChevronRight className="size-4" /></button>
          {onOpen && <button type="button" onClick={onOpen} className="soft-pill h-9 px-4 text-sm">View all</button>}
        </div>
      </div>
      {error ? <p className="text-sm text-fg-muted">{error}</p> : (
        <div className="overflow-x-auto pb-1">
          <div className="grid min-w-[56rem] gap-y-2" style={{ gridTemplateColumns: `11rem repeat(${span}, minmax(2.1rem, 1fr))` }}>
            <div className="self-end pb-1 text-xs font-medium text-fg-muted">{data.employee && !overview?.viewingAll ? "You" : "Employees"}</div>
            {days.map((ms) => { const d = new Date(ms); const weekend = d.getUTCDay() === 0 || d.getUTCDay() === 6; const now = iso(ms) === today; return <div key={ms} className={cn("mx-0.5 grid place-items-center rounded-lg py-1 text-center text-2xs leading-tight", now ? "bg-primary font-semibold text-primary-foreground shadow-xs" : weekend ? "bg-surface-sunken text-fg-muted" : "soft-card text-fg-secondary")}><span>{d.toLocaleDateString("en-GB", { weekday: "short", timeZone: "UTC" })}</span><span className="tabular-nums">{d.getUTCDate()}</span></div>; })}
            {loading && !overview ? <p className="col-span-full py-6 text-center text-sm text-fg-muted">Loading…</p> : !rows.length ? <p className="col-span-full py-8 text-center text-sm text-fg-muted">No planned absences in this period.</p> :
              rows.map((row) => (
                <React.Fragment key={row.employeeId}>
                  <div className="soft-card flex items-center gap-2 p-2"><Avatar name={row.name} size={32} /><div className="min-w-0"><div className="truncate text-sm font-medium">{row.name}</div><div className="truncate text-xs text-fg-muted">{row.jobTitle ?? "—"}</div></div></div>
                  <div className="relative grid items-center" style={{ gridTemplateColumns: `repeat(${span}, minmax(2.1rem, 1fr))`, gridColumn: `2 / span ${span}` }}>
                    {days.map((ms, i) => { const d = new Date(ms).getUTCDay(); return <div key={ms} style={{ gridColumn: i + 1, gridRow: 1 }} className={cn("mx-0.5 h-12 rounded-lg", d === 0 || d === 6 ? "hatch bg-surface-sunken" : "bg-surface-raised/70", iso(ms) === today && "outline-dashed outline-1 outline-primary/60")} />; })}
                    {row.items.map((item, index) => { const from = col(item.start < iso(start) ? iso(start) : item.start, "start"); const to = col(item.end, "end"); if (to <= from) return null; return (
                      <div key={index} title={`${item.label} · ${item.status}`} style={{ gridColumn: `${from} / ${to}`, gridRow: 1 }} className={cn("z-10 mx-0.5 flex h-10 items-center gap-1.5 self-center overflow-hidden rounded-xl px-2 text-xs font-medium shadow-xs", barStyle(item))}>
                        <span className="truncate">{item.label}</span>{item.status === "submitted" ? <span className="ml-auto rounded-full bg-white/70 px-1.5 text-2xs">Pending</span> : item.status === "approved" ? <span className="ml-auto rounded-full bg-white/25 px-1.5 text-2xs">Approved</span> : null}
                      </div>); })}
                  </div>
                </React.Fragment>))}
          </div>
        </div>)}
    </section>
  );
}

export function HomeView({ data, go, onSearch }: { data: SuiteApps; go: Go; onSearch: (q?: string) => void }) {
  const overview = useLoad<Overview>(() => suite("home.overview", { days: 21 }), "overview");
  const tasks = useLoad<{ id: string; collection: string; label: string; title: string; status: string; app: string }[]>(() => suite("suite.tasks"), "tasks");
  const [q, setQ] = React.useState("");
  const hour = new Date().getHours();
  const first = data.user.name.split(" ")[0] || "";
  const has = (id: string) => data.apps.some((app) => app.id === id);
  const actions = [
    has("hr") && { label: "Add an employee", run: () => go("hr", "employees") },
    has("workplace") && { label: "Request leave", run: () => go("workplace", navIdFor(data.apps, "workplace", "leave-requests")) },
    has("workforce") && { label: "Open the roster", run: () => go("workforce", "roster") },
    has("compliance") && { label: "Compliance matrix", run: () => go("compliance", "matrix") },
    has("operations") && { label: "Incidents", run: () => go("operations", "incidents") },
  ].filter(Boolean) as { label: string; run: () => void }[];
  const o = overview.data;
  return (
    <div className="grid gap-4 p-3 sm:p-5">
      <AbsenceTimeline data={data} onOpen={has("hr") ? () => go("hr", navIdFor(data.apps, "hr", "leave-requests")) : undefined} />
      <div className="grid gap-4 xl:grid-cols-[1.15fr_1.15fr_1fr]">
        <section aria-label="Upcoming" className="soft-panel grid content-start gap-3 p-4 sm:p-5">
          <div className="flex items-center justify-between"><h2 className="text-lg font-semibold">Coming up</h2></div>
          {!o?.upcoming.length && !tasks.data?.length ? <p className="flex items-center gap-2 text-sm text-fg-secondary"><Check className="size-4 text-success" /> Nothing is waiting for you.</p> : null}
          <ul className="grid gap-2">
            {o?.upcoming.map((item, index) => <li key={item.id}><button type="button" onClick={() => go(item.app, navIdFor(data.apps, item.app, item.collection))} className={cn("grid w-full gap-0.5 rounded-2xl p-3 text-left transition-transform hover:-translate-y-px", index === 0 && item.tone === "warning" ? "bg-gradient-to-br from-amber-200 to-yellow-300 text-amber-950 shadow-xs" : "soft-card")}><span className="text-xs opacity-70">{item.kind} · {item.when}</span><span className="text-sm font-semibold">{item.title}</span><span className="text-xs opacity-80">{item.sub}</span></button></li>)}
            {tasks.data?.slice(0, 5).map((task) => <li key={task.id}><button type="button" onClick={() => go(task.app, navIdFor(data.apps, task.app, task.collection))} className="soft-card grid w-full gap-0.5 p-3 text-left hover:-translate-y-px"><span className="text-xs text-fg-muted">To approve · {task.label}</span><span className="text-sm font-medium">{task.title}</span></button></li>)}
          </ul>
        </section>
        <section aria-label="Onboarding" className="soft-panel grid content-start gap-3 p-4 sm:p-5">
          <div className="flex items-center justify-between"><h2 className="text-lg font-semibold">Onboarding</h2>{has("hr") && <button type="button" onClick={() => go("hr", navIdFor(data.apps, "hr", "onboarding-tasks"))} className="soft-pill h-8 px-3 text-xs">View all</button>}</div>
          {!o?.onboarding.length ? <p className="text-sm text-fg-secondary">{has("hr") ? "No one is being onboarded right now." : "Onboarding progress is shown to HR."}</p> :
            <div className="grid gap-2 sm:grid-cols-2">{o.onboarding.map((person) => (
              <button key={person.employeeId} type="button" onClick={() => go("hr", "employees")} className="soft-card grid justify-items-center gap-1 p-3 text-center hover:-translate-y-px"><Avatar name={person.name} size={44} /><span className="text-sm font-semibold">{person.name}</span><span className="text-xs text-fg-muted">{person.jobTitle ?? "New starter"}</span>
                <span className="mt-1 w-full rounded-lg bg-surface-sunken px-2 py-1 text-xs tabular-nums">{person.done}/{person.total || 9} tasks done</span>
                <span className="h-1.5 w-full overflow-hidden rounded-full bg-surface-sunken"><span className="block h-full rounded-full bg-primary" style={{ width: `${person.total ? (person.done / person.total) * 100 : 0}%` }} /></span></button>))}</div>}
        </section>
        <section aria-label="Quick actions" className="soft-panel grid content-between gap-4 p-4 sm:p-5">
          <div className="grid justify-items-center gap-3 pt-2 text-center">
            <div aria-hidden className="size-24 rounded-full bg-[radial-gradient(circle_at_30%_25%,#ffffff_0,#c9c6fb_28%,#635BDF_70%,#4a43b8_100%)] shadow-[0_18px_40px_-12px_rgba(99,91,223,0.65),inset_0_-8px_16px_rgba(255,255,255,0.35)]" />
            <h2 className="text-lg font-semibold leading-snug">{hour < 12 ? "Good morning" : hour < 18 ? "Good afternoon" : "Good evening"}{first ? `, ${first}` : ""}<br /><span className="font-normal text-fg-secondary">What can I help with today?</span></h2>
          </div>
          <div className="flex flex-wrap justify-center gap-2">{actions.map((action) => <button key={action.label} type="button" onClick={action.run} className="soft-pill h-9 px-3.5 text-sm hover:-translate-y-px">{action.label}</button>)}</div>
          <form onSubmit={(event) => { event.preventDefault(); onSearch(q); }} className="soft-card flex items-center gap-2 p-2 pl-4"><input value={q} onChange={(event) => setQ(event.target.value)} placeholder="Search people, records and applications" aria-label="Search" className="h-9 min-w-0 flex-1 bg-transparent text-sm outline-none placeholder:text-fg-muted" /><Button size="sm" type="submit">Search</Button></form>
        </section>
      </div>
      <div className="grid gap-4">
        {groups.map((group) => { const list = data.apps.filter((app) => app.group === group && app.id !== "workplace"); if (!list.length) return null; return (
          <section key={group} aria-label={groupLabels[group]} className="grid gap-2"><h2 className="px-1 text-sm font-semibold text-fg-secondary">{groupLabels[group]}</h2>
            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">{list.map((app) => { const Icon = iconFor(app.icon); return <button key={app.id} type="button" onClick={() => go(app.id, app.nav[0]?.id)} className="soft-card flex items-start gap-3 p-4 text-left transition-transform hover:-translate-y-0.5"><span className="grid size-10 shrink-0 place-items-center rounded-2xl bg-primary-subtle text-primary"><Icon className="size-5" aria-hidden /></span><span className="grid gap-0.5"><span className="font-semibold">{app.name}</span><span className="line-clamp-2 text-xs text-fg-secondary">{app.description}</span></span></button>; })}</div></section>); })}
      </div>
    </div>
  );
}
