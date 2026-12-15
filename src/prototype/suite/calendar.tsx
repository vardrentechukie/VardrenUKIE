"use client";
import * as React from "react";
import { ChevronLeft, ChevronRight, CalendarDays } from "lucide-react";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { suite, useLoad } from "./client";
import { Page } from "./collection-view";
import { useNow } from "@/lib/use-now";

/** One thing on a calendar. Dates are plain YYYY-MM-DD so there is no time-zone drift. */
export type CalEvent = { id: string; kind: "shift" | "leave" | "training" | "open"; title: string; sub?: string; shiftKind?: string; start: string; end: string; status?: string; who?: string; raw?: unknown };

const DAY = 86_400_000;
export const isoDay = (ms: number) => new Date(ms).toISOString().slice(0, 10);
export const mondayOf = (ms: number) => { const d = new Date(ms); d.setUTCHours(0, 0, 0, 0); return d.getTime() - ((d.getUTCDay() + 6) % 7) * DAY; };
const monthStart = (ms: number) => { const d = new Date(ms); return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1); };
const addMonths = (ms: number, n: number) => { const d = new Date(ms); return Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + n, 1); };
const monthLabel = (ms: number) => new Date(ms).toLocaleDateString("en-GB", { month: "long", year: "numeric", timeZone: "UTC" });
const weekdays = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

/** Colour for an event: shift types each get their own, so a week reads at a glance. */
export function chipStyle(event: Pick<CalEvent, "kind" | "shiftKind" | "status">) {
  if (event.kind === "open") return "border border-dashed border-amber-400 bg-amber-50 text-amber-900 dark:bg-amber-400/10 dark:text-amber-200";
  if (event.kind === "leave") return event.status === "submitted" ? "bg-emerald-100 text-emerald-900 ring-1 ring-emerald-300 dark:bg-emerald-400/15 dark:text-emerald-200" : "bg-emerald-500 text-white";
  if (event.kind === "training") return "bg-teal-500 text-white";
  switch (event.shiftKind) {
    case "Night": return "bg-slate-800 text-white dark:bg-slate-600";
    case "Early": return "bg-sky-500 text-white";
    case "Late": return "bg-orange-500 text-white";
    case "Other": return "bg-fuchsia-500 text-white";
    default: return "bg-primary text-primary-foreground";
  }
}
const dot = (event: CalEvent) => chipStyle(event).split(" ").find((c) => c.startsWith("bg-")) ?? "bg-primary";

export function Legend({ items }: { items: { label: string; className: string }[] }) {
  return <ul className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-fg-secondary">{items.map((item) => <li key={item.label} className="flex items-center gap-1.5"><span className={cn("size-2.5 rounded-full", item.className)} />{item.label}</li>)}</ul>;
}
export const shiftLegend = [
  { label: "Day", className: "bg-primary" }, { label: "Early", className: "bg-sky-500" }, { label: "Late", className: "bg-orange-500" }, { label: "Night", className: "bg-slate-800" },
  { label: "Open shift", className: "border border-dashed border-amber-400 bg-amber-50" }, { label: "Leave", className: "bg-emerald-500" }, { label: "Training", className: "bg-teal-500" },
];

export function MonthNav({ month, onChange }: { month: number; onChange: (month: number) => void }) {
  return (
    <div className="flex items-center gap-1.5">
      <button type="button" aria-label="Previous month" onClick={() => onChange(addMonths(month, -1))} className="soft-pill grid size-10 place-items-center"><ChevronLeft className="size-4" /></button>
      <button type="button" onClick={() => onChange(monthStart(Date.now()))} className="soft-pill h-10 min-w-40 px-4 text-sm font-semibold">{monthLabel(month)}</button>
      <button type="button" aria-label="Next month" onClick={() => onChange(addMonths(month, 1))} className="soft-pill grid size-10 place-items-center"><ChevronRight className="size-4" /></button>
    </div>
  );
}

/**
 * A month as a calendar: weeks in rows, events as coloured chips on the days they fall on.
 * Large screens show the chips; phones show dots and the chosen day's list underneath.
 */
export function MonthGrid({ month, events, selected, onSelect, onPick, maxChips = 3 }: { month: number; events: CalEvent[]; selected?: string; onSelect?: (day: string) => void; onPick?: (event: CalEvent) => void; maxChips?: number }) {
  const now = useNow();
  const first = mondayOf(month);
  const weeks = Math.ceil(((Date.UTC(new Date(month).getUTCFullYear(), new Date(month).getUTCMonth() + 1, 0) - first) / DAY + 1) / 7);
  const today = isoDay(now);
  const byDay = React.useMemo(() => {
    const map = new Map<string, CalEvent[]>();
    for (const event of events) for (let t = Date.parse(event.start); t <= Date.parse(event.end); t += DAY) { const key = isoDay(t); map.set(key, [...(map.get(key) ?? []), event]); }
    for (const list of map.values()) list.sort((a, b) => (a.kind === "shift" ? a.title : "0").localeCompare(b.kind === "shift" ? b.title : "0"));
    return map;
  }, [events]);
  return (
    <div className="soft-card overflow-hidden p-2 sm:p-3">
      <div className="grid grid-cols-7 pb-1 text-center text-2xs font-semibold uppercase tracking-wide text-fg-muted">{weekdays.map((name) => <div key={name} className="py-1">{name}</div>)}</div>
      <div className="grid grid-cols-7 gap-1">
        {Array.from({ length: weeks * 7 }, (_, index) => {
          const ms = first + index * DAY; const day = isoDay(ms); const d = new Date(ms);
          const inMonth = d.getUTCMonth() === new Date(month).getUTCMonth(); const list = byDay.get(day) ?? []; const weekend = d.getUTCDay() === 0 || d.getUTCDay() === 6;
          return (
            <div key={day} role="button" tabIndex={0} aria-label={`${d.toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" })}, ${list.length} item${list.length === 1 ? "" : "s"}`} aria-pressed={selected === day}
              onClick={() => onSelect?.(day)} onKeyDown={(event) => { if (event.key === "Enter" || event.key === " ") { event.preventDefault(); onSelect?.(day); } }}
              className={cn("flex min-h-16 cursor-pointer flex-col gap-1 rounded-xl p-1 text-left outline-none transition-colors focus-visible:ring-2 focus-visible:ring-primary sm:min-h-28 sm:p-1.5", inMonth ? (weekend ? "bg-surface-sunken/70" : "bg-surface") : "bg-transparent opacity-45", selected === day && "ring-2 ring-primary")}>
              <span className={cn("grid size-6 place-items-center self-start rounded-full text-xs font-semibold tabular-nums sm:size-7 sm:text-sm", day === today ? "bg-primary text-primary-foreground" : "text-fg-secondary")}>{d.getUTCDate()}</span>
              <div className="hidden min-w-0 flex-col gap-1 sm:flex">
                {list.slice(0, maxChips).map((event) => (
                  <button key={event.id + day} type="button" onClick={(click) => { if (onPick) { click.stopPropagation(); onPick(event); } }} title={`${event.title}${event.sub ? ` · ${event.sub}` : ""}`}
                    className={cn("truncate rounded-lg px-1.5 py-0.5 text-left text-2xs font-medium leading-snug", chipStyle(event))}>{event.who ? <><b>{event.who}</b> </> : null}{event.title}</button>
                ))}
                {list.length > maxChips && <span className="px-1 text-2xs font-medium text-fg-muted">+{list.length - maxChips} more</span>}
              </div>
              <div className="flex flex-wrap gap-0.5 sm:hidden">{list.slice(0, 4).map((event) => <span key={event.id + day} className={cn("size-1.5 rounded-full", dot(event))} />)}</div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

/** The chosen day as a list: the detail view on a phone, and a handy summary on a desktop. */
export function DayAgenda({ day, events, onPick }: { day: string; events: CalEvent[]; onPick?: (event: CalEvent) => void }) {
  const list = events.filter((event) => event.start <= day && event.end >= day).sort((a, b) => a.title.localeCompare(b.title));
  return (
    <section aria-label="Selected day" className="soft-card grid content-start gap-2 p-4">
      <h2 className="flex items-center gap-2 text-sm font-semibold"><CalendarDays className="size-4 text-primary" />{new Date(day).toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" })}</h2>
      {list.length === 0 ? <p className="text-sm text-fg-muted">Nothing planned.</p> : <ul className="grid gap-2">{list.map((event) => (
        <li key={event.id}><button type="button" onClick={() => onPick?.(event)} className="flex w-full items-center gap-3 rounded-2xl bg-surface p-3 text-left"><span className={cn("h-10 w-1.5 shrink-0 rounded-full", dot(event))} /><span className="min-w-0"><span className="block text-sm font-semibold">{event.who ? `${event.who} · ` : ""}{event.title}</span>{event.sub && <span className="block truncate text-xs text-fg-secondary">{event.sub}</span>}</span></button></li>
      ))}</ul>}
    </section>
  );
}

/** "My shifts": the person's own month, with leave and training on the same calendar. */
export function MyCalendar() {
  const now = useNow();
  const [month, setMonth] = React.useState(() => monthStart(Date.now()));
  const [selected, setSelected] = React.useState(() => isoDay(Date.now()));
  const from = isoDay(mondayOf(month));
  const { data, error, loading } = useLoad<{ events: (Omit<CalEvent, "who"> & { collection: string })[]; linked: boolean }>(() => suite("calendar.mine", { from, days: 42 }), from);
  const events = (data?.events ?? []) as CalEvent[];
  const next = events.filter((event) => event.kind === "shift" && event.start >= isoDay(now)).sort((a, b) => a.start.localeCompare(b.start))[0];
  return (
    <Page title="My calendar" sub="Your shifts, leave and training in one place." actions={<MonthNav month={month} onChange={(value) => { setMonth(value); setSelected(isoDay(value)); }} />}>
      {error ? <p className="text-sm text-fg-muted">{error}</p> : data && !data.linked ? <p className="soft-card p-4 text-sm text-fg-secondary">Your account is not linked to an employee record yet, so there is nothing to show. Ask HR to link it.</p> : (
        <>
          {next && <div className="soft-card flex flex-wrap items-center gap-3 bg-gradient-to-r from-primary-subtle to-surface-raised p-4"><span className="grid size-11 place-items-center rounded-2xl bg-primary text-primary-foreground"><CalendarDays className="size-5" /></span><div><p className="text-xs text-fg-secondary">Next shift</p><p className="text-sm font-semibold">{new Date(next.start).toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" })} · {next.title}</p><p className="text-xs text-fg-secondary">{next.sub}</p></div></div>}
          <Legend items={shiftLegend.filter((item) => ["Day", "Early", "Late", "Night", "Leave", "Training"].includes(item.label))} />
          <div className="grid gap-4 lg:grid-cols-[1fr_20rem]">
            <MonthGrid month={month} events={events} selected={selected} onSelect={setSelected} />
            <DayAgenda day={selected} events={events} />
          </div>
          {loading && !data && <p className="text-sm text-fg-muted">Loading…</p>}
        </>
      )}
    </Page>
  );
}

export function WeekButton({ onClick, children }: { onClick: () => void; children: React.ReactNode }) {
  return <Button variant="secondary" size="sm" onClick={onClick}>{children}</Button>;
}
