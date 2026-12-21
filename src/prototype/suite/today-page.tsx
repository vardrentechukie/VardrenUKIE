"use client";
import * as React from "react";
import { AlertTriangle, ArrowUpRight, CalendarClock, Check, ChevronDown, MessagesSquare, Plane } from "lucide-react";
import { Avatar } from "@/components/ui/avatar";
import { Figures, FiguresSkeleton } from "@/components/ui/figures";
import { Badge } from "@/components/ui/badge";
import { PillFilter, Widget } from "@/components/ui/widget";
import { cn } from "@/lib/utils";
import { suite, useLoad, type SuiteApps } from "./client";
import { AbsenceTimeline, navIdFor, type Overview } from "./home";

type Go = (app: string | null, nav?: string) => void;
type Tile = { label: string; value: number | string; tone?: "neutral" | "warning" | "critical" | "success"; to?: { collection?: string; view?: string } };
type Task = { id: string; collection: string; label: string; title: string; status: string; app: string };

/** Figures worth a glance each morning, taken from the applications this person can open. Each is read from that application's own overview. */
const watched: { app: string; labels: string[] }[] = [
  { app: "workforce", labels: ["Open shifts", "Waiting for officer to accept", "Timesheets to approve"] },
  { app: "compliance", labels: ["Gaps and expired", "Expiring in 60 days"] },
];
const DAY = 86_400_000;
const iso = (ms: number) => new Date(ms).toISOString().slice(0, 10);
/** "2026-12-23 07:00" reads as "Wed 23 Dec · 07:00". Anything else is shown as given. */
const friendlyWhen = (when: string) => {
  const match = /^(\d{4})-(\d{2})-(\d{2})(?:[ T](\d{2}:\d{2}))?/.exec(when);
  if (!match) return when;
  const day = new Date(Date.UTC(+match[1], +match[2] - 1, +match[3])).toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" });
  return match[4] ? `${day} · ${match[4]}` : day;
};

function useStrip(data: SuiteApps) {
  const wanted = watched.filter((entry) => data.apps.some((app) => app.id === entry.app));
  const key = wanted.map((entry) => entry.app).join(",");
  return useLoad<{ app: string; tile: Tile }[]>(async () => {
    const results = await Promise.all(wanted.map((entry) => suite<{ tiles: Tile[] }>("suite.dashboard", { app: entry.app }).then((out) => out.tiles.filter((tile) => entry.labels.includes(tile.label)).map((tile) => ({ app: entry.app, tile }))).catch(() => [])));
    return results.flat();
  }, key);
}


/** Today: what needs this person's decision, what is coming up, and who is away. It replaces the old home page and uses only records the person is already allowed to see. */
export function TodayView({ data, go }: { data: SuiteApps; go: Go }) {
  const overview = useLoad<Overview>(() => suite("home.overview", { days: 7 }), "today-overview");
  const tasks = useLoad<Task[]>(() => suite("suite.tasks"), "today-tasks");
  const strip = useStrip(data);
  const [timeline, setTimeline] = React.useState(false);
  const [kind, setKind] = React.useState("");
  const has = (id: string) => data.apps.some((app) => app.id === id);
  const o = overview.data;
  const queue = tasks.data ?? [];
  const first = data.user.name.split(" ")[0] || "";
  const hour = new Date().getHours();
  const date = new Date().toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long", timeZone: "Europe/London" });
  const days = o ? Array.from({ length: 7 }, (_, index) => Date.parse(o.from) + index * DAY) : [];
  const offOn = (day: string) => (o?.absences ?? []).filter((row) => row.items.some((item) => item.start <= day && item.end >= day));
  const leaveApp = has("hr") ? "hr" : has("workplace") ? "workplace" : null;
  const openLeave = () => leaveApp && go(leaveApp, navIdFor(data.apps, leaveApp, "leave-requests"));
  const figures = strip.data ?? [];
  const greeting = first ? `${hour < 12 ? "Good morning" : hour < 18 ? "Good afternoon" : "Good evening"}, ${first}` : "";
  const kinds = [...new Set(queue.map((task) => task.label))];
  const shownTasks = kind ? queue.filter((task) => task.label === kind) : queue;
  const today = o ? iso(Date.parse(o.from)) : "";
  return (
    <div className="grid gap-4 px-4 py-4 md:px-1 md:py-2">
      <PhoneToday data={data} go={go} overview={o} date={date} greeting={greeting} />

      <header className="hidden items-end justify-between gap-3 px-1 md:flex">
        <div><p className="text-sm text-fg-secondary">{date}</p><h1 className="text-[2rem] font-medium leading-tight tracking-[-0.03em]"><span className="sr-only">Today: </span>{greeting || "Today"}</h1></div>
      </header>

      <div className="hidden gap-4 md:grid xl:grid-cols-[minmax(0,1.55fr)_minmax(0,1fr)]">
        <div className="grid content-start gap-4">
          {strip.loading && !strip.data ? <FiguresSkeleton count={2} /> : figures.length > 0 && <Figures className="lg:grid-cols-2 2xl:grid-cols-3" label="Figures to watch" items={figures.map(({ app, tile }) => ({ key: app + tile.label, label: tile.label, value: tile.value, tone: tile.tone ?? "neutral", quiet: (tile.tone === "warning" || tile.tone === "critical") && Number(tile.value) === 0, onSelect: tile.to ? () => go(app, navIdFor(data.apps, app, tile.to?.collection ?? tile.to?.view ?? "")) : undefined }))} />}

          <Widget title="Needs you" actions={queue.length ? <Badge tone="warning">{queue.length} waiting</Badge> : undefined}>
            {kinds.length > 1 && <PillFilter className="mb-3" label="Show" value={kind} onChange={setKind} options={[{ value: "", label: "All", count: queue.length }, ...kinds.map((label) => ({ value: label, label, count: queue.filter((task) => task.label === label).length }))]} />}
            {tasks.error ? <p role="alert" className="text-sm text-critical-text">{tasks.error}</p> : tasks.loading && !tasks.data ? <p className="text-sm text-fg-muted">Loading…</p> : !queue.length ? (
              <p className="flex items-center gap-2 rounded-2xl bg-tint-mint p-4 text-sm text-black"><Check className="size-4" aria-hidden /> Nothing is waiting for your decision.</p>
            ) : (
              <ul className="divide-y divide-border">{shownTasks.slice(0, 12).map((task) => (
                <li key={task.id}>
                  <button type="button" onClick={() => go(task.app, navIdFor(data.apps, task.app, task.collection))} className="flex w-full items-center gap-4 rounded-2xl px-2 py-3.5 text-left hover:bg-surface-hover">
                    <span className="grid min-w-0 flex-1 gap-1"><span className="truncate text-[15px] font-medium">{task.title}</span><span className="text-sm text-fg-muted">{task.label}</span></span>
                    <Badge tone="info" className="shrink-0">{task.status === "submitted" || task.status === "requested" ? "To decide" : "Open"}</Badge>
                  </button>
                </li>))}</ul>)}
          </Widget>
        </div>

        <div className="grid content-start gap-4">
          <Widget title={o?.viewingAll === false ? "Your time off" : "Who is off"} onOpen={leaveApp ? openLeave : undefined} openLabel="Open leave" actions={<span className="rounded-full bg-action px-3.5 py-2 text-xs font-medium text-action-foreground">Next 7 days</span>}>
            {overview.error ? <p role="alert" className="text-sm text-critical-text">{overview.error}</p> : !o ? <p className="text-sm text-fg-muted">Loading…</p> : (
              <div className="grid gap-4">
                <ol className="grid grid-cols-7 gap-1.5 text-center">{days.map((ms) => { const d = iso(ms); const people = offOn(d); const isToday = d === today; return (
                  <li key={d} className="grid justify-items-center gap-2">
                    <span className={cn("text-xs", isToday ? "font-semibold text-fg" : "text-fg-muted")}>{new Date(ms).toLocaleDateString("en-GB", { weekday: "short", timeZone: "UTC" })} {new Date(ms).getUTCDate()}</span>
                    <span title={people.map((row) => row.name).join(", ") || "Nobody off"} className={cn("grid size-11 place-items-center rounded-full text-sm font-semibold tabular-nums", people.length ? "bg-tint-peach text-black" : "bg-tint-mint text-black", isToday && "ring-2 ring-fg ring-offset-2 ring-offset-surface-raised")}>
                      {people.length ? people.length : <Check className="size-4" aria-hidden />}
                      <span className="sr-only">{people.length ? `${people.length} off` : "Nobody off"}</span>
                    </span>
                  </li>); })}</ol>
                <p className="flex flex-wrap gap-3 text-xs text-fg-muted"><span className="inline-flex items-center gap-1.5"><span aria-hidden className="size-3 rounded-full bg-tint-mint" />Nobody off</span><span className="inline-flex items-center gap-1.5"><span aria-hidden className="size-3 rounded-full bg-tint-peach" />Number off</span></p>
                {offOn(today).length > 0 && <ul className="grid gap-2 border-t border-border pt-3">{offOn(today).slice(0, 4).map((row) => <li key={row.employeeId} className="flex items-center gap-2.5 text-sm"><Avatar name={row.name} size={28} /><span className="truncate font-medium">{row.name}</span><span className="ml-auto truncate text-xs text-fg-muted">{row.items[0]?.label}</span></li>)}</ul>}
              </div>)}
          </Widget>

          {!!o?.upcoming.length && (
            <Widget title="Coming up">
              <table className="w-full text-left text-sm">
                <thead className="text-xs text-fg-muted"><tr><th scope="col" className="pb-2 font-medium">When</th><th scope="col" className="pb-2 font-medium">What</th><th scope="col" className="pb-2 font-medium">Detail</th></tr></thead>
                <tbody className="divide-y divide-border">{o.upcoming.map((item) => (
                  <tr key={item.id} onClick={() => go(item.app, navIdFor(data.apps, item.app, item.collection))} className="cursor-pointer hover:bg-surface-hover">
                    <td className="whitespace-nowrap py-3 pr-3 align-top font-medium tabular-nums">{friendlyWhen(item.when)}</td>
                    <td className="py-3 pr-3 align-top"><button type="button" onClick={(event) => { event.stopPropagation(); go(item.app, navIdFor(data.apps, item.app, item.collection)); }} className="text-left font-medium hover:underline">{item.title}</button><span className="block text-xs text-fg-muted">{item.kind}</span></td>
                    <td className="py-3 align-top">{item.tone === "warning" ? <Badge tone="warning">{item.sub}</Badge> : <span className="text-fg-secondary">{item.sub}</span>}</td>
                  </tr>))}</tbody>
              </table>
            </Widget>)}

          {has("hr") && !!o?.onboarding.length && (
            <Widget title="Onboarding" onOpen={() => go("hr", navIdFor(data.apps, "hr", "onboarding-tasks"))} openLabel="Open onboarding">
              <ul className="grid gap-3">{o.onboarding.slice(0, 4).map((person) => (
                <li key={person.employeeId} className="grid gap-1.5">
                  <div className="flex items-center gap-2 text-sm"><Avatar name={person.name} size={28} /><span className="truncate font-medium">{person.name}</span><span className="ml-auto text-xs tabular-nums text-fg-muted">{person.done} of {person.total || 9}</span></div>
                  <div className="h-2 overflow-hidden rounded-full bg-surface-sunken"><div className="h-full rounded-full bg-fg" style={{ width: `${person.total ? (person.done / person.total) * 100 : 0}%` }} /></div>
                </li>))}</ul>
            </Widget>)}
        </div>
      </div>

      {has("hr") || has("workplace") ? (
        <div className="hidden md:block">
          <button type="button" onClick={() => setTimeline((value) => !value)} aria-expanded={timeline} className="flex h-10 items-center gap-1.5 rounded-full bg-surface-raised px-4 text-sm font-medium ring-1 ring-border hover:ring-border-strong"><ChevronDown className={cn("size-4 transition-transform", timeline && "rotate-180")} aria-hidden />Three-week absence calendar</button>
          {timeline && <div className="mt-3"><AbsenceTimeline data={data} onOpen={openLeave} /></div>}
        </div>) : null}
    </div>
  );
}

/**
 * Phone only: the officer's Today in the app style. A big Electric Yellow card with the next shift and round black shortcuts,
 * the four pastel module cards, and the full list of shifts and next steps. Everything shown is read from the person's own overview.
 */
function PhoneToday({ data, go, overview, date, greeting }: { data: SuiteApps; go: Go; overview: Overview | undefined; date: string; greeting: string }) {
  const has = (id: string) => data.apps.some((app) => app.id === id);
  const upcoming = overview?.upcoming ?? [];
  const next = upcoming.find((item) => item.kind.toLowerCase().includes("shift")) ?? upcoming[0];
  const waiting = upcoming.filter((item) => item.tone === "warning").length;
  const leaveApp = has("workplace") ? "workplace" : has("hr") ? "hr" : null;
  const shiftsApp = has("workplace") ? "workplace" : has("workforce") ? "workforce" : null;
  const shortcuts = [
    shiftsApp && { label: "Shifts", Icon: CalendarClock, go: () => go(shiftsApp) },
    leaveApp && { label: "Time off", Icon: Plane, go: () => go(leaveApp) },
    has("communications") && { label: "Messages", Icon: MessagesSquare, go: () => go("communications") },
    has("operations") && { label: "Report", Icon: AlertTriangle, go: () => go("operations") },
  ].filter(Boolean) as { label: string; Icon: React.ElementType; go: () => void }[];
  const cards = [
    shiftsApp && { label: "My shifts", sub: waiting ? `${waiting} waiting for you` : "Rota and open shifts", tint: "bg-tint-sky", go: () => go(shiftsApp) },
    leaveApp && { label: "Time off", sub: "Leave and absence", tint: "bg-tint-mint", go: () => go(leaveApp) },
    has("operations") && { label: "Incidents", sub: "Report and follow up", tint: "bg-tint-peach", go: () => go("operations") },
    has("communications") && { label: "Messages", sub: "Team and control room", tint: "bg-tint-blush", go: () => go("communications") },
  ].filter(Boolean) as { label: string; sub: string; tint: string; go: () => void }[];
  return (
    <div className="grid gap-3 md:hidden">
      <section aria-label="Your day" className="grid gap-5 rounded-[28px] bg-tint-amber p-5 text-black">
        <div className="grid gap-0.5">
          <h1 className="text-sm font-medium"><span className="sr-only">Today: </span>{greeting || "Today"}</h1>
          <p className="text-xs text-black/70">{date}</p>
        </div>
        <div className="grid gap-1">
          <p className="text-xs font-medium uppercase tracking-wide text-black/70">{next ? `Next · ${next.kind}` : "Next shift"}</p>
          {overview ? next ? (
            <>
              <p className="text-[1.75rem] font-semibold leading-tight tracking-[-0.03em] tabular-nums">{friendlyWhen(next.when)}</p>
              <p className="text-sm font-medium">{next.title}</p>
              <p className="text-xs text-black/70">{next.sub}</p>
            </>
          ) : <p className="text-xl font-semibold tracking-[-0.02em]">Nothing scheduled</p> : <p className="text-sm text-black/70">Loading…</p>}
        </div>
        {shortcuts.length > 0 && (
          <ul className="grid grid-cols-4 gap-2">
            {shortcuts.map(({ label, Icon, go: open }) => (
              <li key={label}>
                <button type="button" onClick={open} className="grid w-full justify-items-center gap-1.5 text-xs font-medium focus-visible:outline-none">
                  <span className="grid size-12 place-items-center rounded-full bg-black text-white [button:focus-visible_&]:ring-2 [button:focus-visible_&]:ring-white [button:focus-visible_&]:ring-offset-2 [button:focus-visible_&]:ring-offset-black"><Icon className="size-5" aria-hidden /></span>
                  {label}
                </button>
              </li>))}
          </ul>)}
      </section>

      {cards.length > 0 && (
        <ul aria-label="Shortcuts" className="grid grid-cols-2 gap-3">
          {cards.map((card) => (
            <li key={card.label}>
              <button type="button" onClick={card.go} className={cn("flex min-h-32 w-full flex-col justify-between rounded-[24px] p-4 text-left text-black focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-black", card.tint)}>
                <span className="grid size-9 place-items-center self-end rounded-full bg-white/70"><ArrowUpRight className="size-4" aria-hidden /></span>
                <span className="grid gap-0.5"><span className="text-base font-semibold tracking-[-0.01em]">{card.label}</span><span className="text-xs text-black/70">{card.sub}</span></span>
              </button>
            </li>))}
        </ul>)}

      {upcoming.length > 0 && (
        <section aria-label="Coming up" className="grid gap-2 pt-2">
          <h2 className="px-1 text-sm font-semibold">Coming up</h2>
          <ul className="grid gap-2">{upcoming.map((item) => (
            <li key={item.id}>
              <button type="button" onClick={() => go(item.app, navIdFor(data.apps, item.app, item.collection))} className="flex w-full items-center gap-3 rounded-2xl bg-surface-raised p-3.5 text-left shadow-xs">
                <span className="grid min-w-0 flex-1 gap-0.5">
                  <span className="text-xs text-fg-muted">{item.kind} · {friendlyWhen(item.when)}</span>
                  <span className="truncate text-sm font-medium">{item.title}</span>
                  <span className="truncate text-xs text-fg-secondary">{item.sub}</span>
                </span>
                {item.tone === "warning" && <span className="shrink-0 rounded-full bg-black px-2.5 py-1 text-2xs font-semibold text-white">Action</span>}
              </button>
            </li>))}</ul>
        </section>)}
    </div>
  );
}
