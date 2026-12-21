"use client";
import * as React from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { Avatar } from "@/components/ui/avatar";
import { cn } from "@/lib/utils";
import type { App } from "@/config/suite/types";
import { entryNav } from "@/config/suite/apps";
import { suite, useLoad, type SuiteApps } from "./client";
import { useNow } from "@/lib/use-now";

export type Overview = {
  from: string; to: string; viewingAll: boolean;
  absences: { employeeId: string; name: string; jobTitle: string | null; items: { kind: "leave" | "absence"; label: string; start: string; end: string; status: string }[] }[];
  onboarding: { employeeId: string; name: string; jobTitle: string | null; done: number; total: number }[];
  upcoming: { id: string; kind: string; title: string; sub: string; when: string; app: string; collection: string; tone: "info" | "warning" }[];
};
const DAY = 86_400_000;
const iso = (ms: number) => new Date(ms).toISOString().slice(0, 10);
const mondayOf = (ms: number) => { const d = new Date(ms); d.setUTCHours(0, 0, 0, 0); return d.getTime() - ((d.getUTCDay() + 6) % 7) * DAY; };

export const navIdFor = (apps: App[], appId: string, collection: string) => apps.find((app) => app.id === appId)?.nav.find((entry) => (entry.kind === "collection" && entry.collection === collection) || (entry.kind === "view" && entry.view === collection))?.id ?? entryNav(apps.find((app) => app.id === appId) ?? { id: "admin", nav: [] }) ?? "";

function barStyle(item: { kind: string; label: string; status: string }) {
  if (item.kind === "absence") return "bg-(--pastel-peach) text-black ring-1 ring-black/5";
  if (item.status === "submitted") return "bg-(--pastel-sky) text-black ring-1 ring-black/5";
  return item.label === "Annual leave" ? "bg-(--pastel-mint) text-black ring-1 ring-black/5" : "bg-(--pastel-lavender) text-black ring-1 ring-black/5";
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
