"use client";
import * as React from "react";
import { AlertTriangle, CalendarRange, Check, Clock, ChevronDown, ChevronLeft, ChevronRight, Plus, Send, Undo2, UserCheck } from "lucide-react";
import { Avatar } from "@/components/ui/avatar";
import { StatTile } from "@/components/ui/stat-tile";
import { Button } from "@/components/ui/button";
import { Drawer, DrawerContent } from "@/components/ui/drawer";
import { EmptyState } from "@/components/patterns/states";
import { toast } from "@/components/ui/toast";
import { cn } from "@/lib/utils";
import { collectionById } from "@/config/suite/collections";
import { suite, SuiteError, useLoad, type EmployeeLite, type Row } from "./client";
import { CollectionView, Page } from "./collection-view";
import { useDirectory } from "./directory";
import { FieldInput } from "./fields";
import { takeCreate } from "./intent";
import { tintClass, tintFor } from "@/lib/tint";
import { DayAgenda, MonthGrid, MonthNav, chipStyle, mondayOf, type CalEvent } from "./calendar";
import type { Go } from "./views";
import { useNow } from "@/lib/use-now";

// ---------------------------------------------------------------- shared types and helpers
export type Shift = { id: string; reference: string; status: string; version: number; employeeId: string | null; siteId: string | null; date: string; start: string; end: string; kind: string; role?: string; post?: string | null; qualifications?: string[]; claims?: { employeeId: string; at: string; warnings?: string[] }[]; published: boolean; declinedBy?: string; declineReason?: string | null };
type Rule = { id: string; siteId: string | null; days?: string[]; start: string; end: string; headcount: number; description: string; qualifications?: string[] };
export type RosterData = {
  from: string; to: string; shifts: Shift[]; employees: EmployeeLite[]; coverage: Rule[]; sites: { id: string; name: string }[]; canManage: boolean;
  leave?: { employeeId: string; start: string; end: string; label: string }[];
  availability?: { employeeId: string; days: string[]; from: string | null; until: string | null }[];
};
type Candidate = { employeeId: string; name: string; jobTitle: string | null; state: "ok" | "warn" | "blocked"; reasons: string[]; current: boolean };

const DAY = 86_400_000;
const iso = (ms: number) => new Date(ms).toISOString().slice(0, 10);
const addDays = (date: string, days: number) => iso(Date.parse(`${date}T00:00:00Z`) + days * DAY);
const weekdayNames = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
const weekdayOf = (date: string) => weekdayNames[(new Date(`${date}T00:00:00Z`).getUTCDay() + 6) % 7];
const nice = (date: string, opts: Intl.DateTimeFormatOptions = { weekday: "short", day: "numeric", month: "short" }) => new Date(`${date}T00:00:00Z`).toLocaleDateString("en-GB", { ...opts, timeZone: "UTC" });
const mins = (clock: string) => Number(clock.slice(0, 2)) * 60 + Number(clock.slice(3, 5));
const hoursOf = (shift: Pick<Shift, "start" | "end">) => { let m = mins(shift.end) - mins(shift.start); if (m <= 0) m += 1440; return m / 60; };
const ruleApplies = (rule: Rule, date: string) => !rule.days?.length || rule.days.includes(weekdayOf(date));
const first = (name: string) => name.split(" ")[0];

/** Where a shift stands, in the words a scheduler uses. */
export function shiftState(shift: Shift): { label: string; tone: "critical" | "draft" | "waiting" | "accepted" | "done" | "cancelled" } {
  if (shift.status === "cancelled") return { label: "Cancelled", tone: "cancelled" };
  if (shift.status === "completed") return { label: "Worked", tone: "done" };
  if (!shift.employeeId) return { label: shift.published ? "Unfilled" : "Unfilled draft", tone: "critical" };
  if (!shift.published) return { label: "Draft", tone: "draft" };
  if (shift.status === "confirmed") return { label: "Accepted", tone: "accepted" };
  return { label: "Waiting for officer", tone: "waiting" };
}
const stateBadge = { critical: "bg-critical-subtle text-critical-text", draft: "bg-surface-sunken text-fg-secondary", waiting: "bg-warning-subtle text-warning-text", accepted: "bg-success-subtle text-success-text", done: "bg-success-subtle text-success-text", cancelled: "bg-surface-sunken text-fg-muted" } as const;

function ShiftChip({ shift, label, onClick }: { shift: Shift; label: string; onClick: () => void }) {
  const state = shiftState(shift);
  const base = state.tone === "critical"
    ? "border border-dashed border-critical/60 bg-critical-subtle text-critical-text"
    : state.tone === "draft" ? "border border-dashed border-border-strong bg-surface text-fg"
    : shift.employeeId ? tintClass[tintFor(shift.employeeId)]
    : chipStyle({ kind: "shift", shiftKind: shift.kind, status: shift.status });
  return (
    <button type="button" onClick={onClick} title={`${shift.start}–${shift.end} · ${state.label}${shift.post ? ` · ${shift.post}` : ""}`}
      className={cn("grid w-full gap-px rounded-xl px-2 py-1.5 text-left text-xs leading-tight transition-transform hover:-translate-y-px", base)}>
      <span className="flex items-center justify-between gap-1 font-semibold tabular-nums">{shift.start}–{shift.end}{state.tone === "waiting" && <span aria-hidden className="size-1.5 shrink-0 rounded-full bg-warning" />}{state.tone === "accepted" && <Check aria-hidden className="size-3 shrink-0" />}</span>
      <span className="truncate opacity-90">{label}</span>
    </button>
  );
}

function Segmented<T extends string>({ value, options, onChange, label }: { value: T; options: { value: T; label: string }[]; onChange: (value: T) => void; label: string }) {
  return <div role="tablist" aria-label={label} className="flex rounded-full bg-surface-raised p-1 ring-1 ring-border">{options.map((option) => <button key={option.value} role="tab" type="button" aria-selected={value === option.value} onClick={() => onChange(option.value)} className={cn("h-8 whitespace-nowrap rounded-full px-3.5 text-sm font-medium", value === option.value ? "bg-primary text-primary-foreground" : "text-fg-secondary")}>{option.label}</button>)}</div>;
}

function SiteSelect({ sites, value, onChange }: { sites: { id: string; name: string }[]; value: string; onChange: (value: string) => void }) {
  if (sites.length < 2) return null;
  return <select aria-label="Site" className="h-10 rounded-full border border-border-strong bg-surface px-4 text-sm" value={value} onChange={(event) => onChange(event.target.value)}><option value="">All sites</option>{sites.map((site) => <option key={site.id} value={site.id}>{site.name}</option>)}</select>;
}

// ---------------------------------------------------------------- the schedule board
type View = "site" | "officer" | "month";
type Draft = { date?: string; siteId?: string; post?: string };

export function Schedule({ go }: { go: Go }) {
  const [view, setView] = React.useState<View>("officer");
  const [from, setFrom] = React.useState(() => iso(mondayOf(Date.now())));
  const [month, setMonth] = React.useState(() => { const d = new Date(); return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1); });
  const [selected, setSelected] = React.useState(() => iso(Date.now()));
  const [siteId, setSiteId] = React.useState("");
  const [pick, setPick] = React.useState<Shift | null>(null);
  const [creating, setCreating] = React.useState<Draft | null>(null);
  const [publishing, setPublishing] = React.useState(false);
  const start = view === "month" ? iso(mondayOf(month)) : from;
  const span = view === "month" ? 42 : 7;
  const { data, error, loading, reload } = useLoad<RosterData>(() => suite("workforce.roster", { from: start, days: span, siteId: siteId || undefined }), `${start}|${span}|${siteId}`);
  React.useEffect(() => {
    if (!data || !takeCreate("shifts")) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- opens the form requested from the top bar, once
    if (data.canManage) setCreating({}); else toast({ title: "You can view the schedule but not add shifts" });
  }, [data]);

  const now = useNow();
  const days = Array.from({ length: 7 }, (_, index) => addDays(from, index));
  const today = iso(now);
  const live = (data?.shifts ?? []).filter((shift) => shift.status !== "cancelled");
  const inRange = view === "month" ? live : live.filter((shift) => shift.date >= days[0] && shift.date <= days[6]);
  const nameOf = (id: string | null) => data?.employees.find((person) => person.id === id)?.name ?? "";
  const siteName = (id: string | null) => data?.sites.find((site) => site.id === id)?.name ?? "";
  const drafts = inRange.filter((shift) => !shift.published).length;
  const counts = { unfilled: inRange.filter((shift) => !shift.employeeId).length, waiting: inRange.filter((shift) => shift.employeeId && shift.published && shift.status === "assigned").length, accepted: inRange.filter((shift) => shift.status === "confirmed").length, drafts };
  const rangeEnd = view === "month" ? addDays(start, 41) : days[6];

  const publishNow = async () => {
    setPublishing(true);
    try {
      const result = await suite<{ published: number; told: number }>("workforce.publish", { from: start, to: rangeEnd, siteId: siteId || undefined });
      toast({ title: `${result.published} shift${result.published === 1 ? "" : "s"} published`, description: result.told ? `${result.told} officer notification${result.told === 1 ? "" : "s"} sent. They can now accept or decline.` : "Officers can now see them." });
      reload();
    } catch (caught) { toast({ title: "Could not publish", description: caught instanceof Error ? caught.message : undefined, tone: "critical" }); }
    finally { setPublishing(false); }
  };

  const weekNav = view === "month"
    ? <MonthNav month={month} onChange={(value) => { setMonth(value); setSelected(iso(value)); }} />
    : <div className="flex items-center gap-1.5"><button type="button" aria-label="Previous week" onClick={() => setFrom(addDays(from, -7))} className="grid size-10 place-items-center rounded-full bg-surface-raised ring-1 ring-border hover:bg-surface-hover"><ChevronLeft className="size-4" /></button><button type="button" onClick={() => setFrom(iso(mondayOf(Date.now())))} className="h-10 min-w-40 rounded-full bg-surface-raised px-4 text-sm font-semibold ring-1 ring-border hover:bg-surface-hover">{nice(days[0], { day: "numeric", month: "short" })} – {nice(days[6], { day: "numeric", month: "short", year: "numeric" })}</button><button type="button" aria-label="Next week" onClick={() => setFrom(addDays(from, 7))} className="grid size-10 place-items-center rounded-full bg-surface-raised ring-1 ring-border hover:bg-surface-hover"><ChevronRight className="size-4" /></button></div>;

  return (
    <Page title="Schedule" sub="Plan by site or by officer. New shifts are drafts until you publish them; officers then accept or decline from their phone."
      actions={data?.canManage ? <>
        {drafts > 0 && <Button variant="secondary" loading={publishing} onClick={publishNow}><Send /> Publish {drafts} draft{drafts === 1 ? "" : "s"}</Button>}
        <Button onClick={() => setCreating({})}><Plus /> New shift</Button>
      </> : undefined}>
      <div className="flex flex-wrap items-center gap-2">
        <Segmented label="Schedule view" value={view} onChange={setView} options={[{ value: "officer", label: "By officer" }, { value: "site", label: "By site" }, { value: "month", label: "Month" }]} />
        {weekNav}
        <div className="ml-auto"><SiteSelect sites={data?.sites ?? []} value={siteId} onChange={setSiteId} /></div>
      </div>
      {data && <div className="grid grid-cols-2 gap-3 lg:grid-cols-4" role="group" aria-label="This period">
        <StatTile label="Scheduled hours" value={`${Math.round(inRange.filter((shift) => shift.employeeId).reduce((sum, shift) => sum + hoursOf(shift), 0) * 10) / 10}h`} icon={<Clock />} tint="lavender" />
        {counts.unfilled > 0
          ? <button type="button" onClick={() => go({ view: "open-shifts" })} className="rounded-xl text-left hover:opacity-90"><StatTile label="Unfilled" value={counts.unfilled} note="Open the list to cover them" icon={<AlertTriangle />} tint="peach" tone="critical" /></button>
          : <StatTile label="Unfilled" value={0} icon={<AlertTriangle />} tint="peach" />}
        <StatTile label="Waiting for officer" value={counts.waiting} note={counts.drafts > 0 ? `${counts.drafts} not yet published` : undefined} icon={<Send />} tint="amber" />
        <StatTile label="Accepted" value={counts.accepted} icon={<Check />} tint="mint" />
      </div>}
      {error ? <EmptyState title="The schedule could not be loaded" body={error} action={<Button variant="secondary" onClick={reload}>Try again</Button>} />
        : loading && !data ? <p className="text-sm text-fg-muted">Loading…</p>
        : !data ? null
        : view === "month" ? <MonthView data={data} shifts={live} month={month} selected={selected} onSelect={setSelected} onPick={setPick} nameOf={nameOf} />
        : view === "officer" ? <OfficerBoard data={data} days={days} today={today} shifts={inRange} onPick={setPick} onAdd={data.canManage ? (date) => setCreating({ date, siteId: siteId || undefined }) : undefined} />
        : <SiteBoard data={data} days={days} today={today} shifts={inRange} siteFilter={siteId} nameOf={nameOf} onPick={setPick} onAdd={data.canManage ? (draft) => setCreating(draft) : undefined} goCover={() => go({ view: "cover" })} />}
      {pick && data && <ShiftPanel shift={pick} siteName={siteName(pick.siteId)} nameOf={nameOf} canManage={data.canManage} onClose={() => setPick(null)} onDone={() => { setPick(null); reload(); }} />}
      {creating && <NewShiftDrawer initial={creating} onClose={() => setCreating(null)} onCreated={(shift) => { setCreating(null); reload(); setPick(shift); }} />}
    </Page>
  );
}

function DayHeads({ days, today, lead }: { days: string[]; today: string; lead: React.ReactNode }) {
  return <>{lead}{days.map((day) => <div key={day} aria-current={day === today ? "date" : undefined} className={cn("grid place-items-center rounded-full py-1.5 leading-tight", day === today ? "bg-primary text-primary-foreground" : "text-fg-secondary")}><span className="text-2xs font-medium uppercase tracking-wide">{nice(day, { weekday: "short" })}</span><span className="text-base font-semibold tabular-nums">{nice(day, { day: "numeric" })}</span></div>)}</>;
}

/** Everyone active, whether they have a shift or not, so you can see who is free. Leave and unavailability show in the cells. */
function OfficerBoard({ data, days, today, shifts, onPick, onAdd }: { data: RosterData; days: string[]; today: string; shifts: Shift[]; onPick: (shift: Shift) => void; onAdd?: (date: string) => void }) {
  const open = shifts.filter((shift) => !shift.employeeId);
  const onLeave = (id: string, day: string) => data.leave?.find((item) => item.employeeId === id && item.start <= day && item.end >= day);
  const unavailable = (id: string, day: string) => { const rules = (data.availability ?? []).filter((item) => item.employeeId === id && (!item.from || item.from <= day) && (!item.until || item.until >= day)); return rules.length > 0 && rules.every((item) => item.days.length > 0 && !item.days.includes(weekdayOf(day))); };
  const siteName = (id: string | null) => data.sites.find((site) => site.id === id)?.name ?? "";
  const people = [...data.employees].sort((a, b) => Number(shifts.some((s) => s.employeeId === b.id)) - Number(shifts.some((s) => s.employeeId === a.id)) || a.name.localeCompare(b.name));
  if (!people.length && !open.length) return <EmptyState title="No one to schedule yet" body="Active employees appear here. Add people in People, then come back to give them shifts." />;
  const cell = (key: string, day: string, list: Shift[], label: (shift: Shift) => string, empty?: React.ReactNode) => (
    <div key={key} className={cn("group grid min-h-14 content-start gap-1 rounded-2xl p-1", day === today ? "bg-tint-amber/20" : "bg-surface-sunken/60")}>
      {list.map((shift) => <ShiftChip key={shift.id} shift={shift} label={label(shift)} onClick={() => onPick(shift)} />)}
      {!list.length && empty}
      {!list.length && !empty && onAdd && <button type="button" onClick={() => onAdd(day)} aria-label={`Add a shift on ${nice(day)}`} className="grid h-full min-h-10 place-items-center rounded-lg text-fg-muted opacity-0 transition-opacity hover:bg-surface-hover focus-visible:opacity-100 group-hover:opacity-100"><Plus className="size-4" /></button>}
    </div>
  );
  return (
    <div className="overflow-x-auto rounded-[28px] bg-surface-raised p-3 shadow-xs sm:p-4">
      <div className="grid min-w-[52rem] gap-1" style={{ gridTemplateColumns: "11rem repeat(7, minmax(0, 1fr))" }}>
        <DayHeads days={days} today={today} lead={<div className="self-end px-2 pb-1 text-xs font-medium text-fg-muted">{people.length} officer{people.length === 1 ? "" : "s"}</div>} />
        {open.length > 0 && <>
          <div className="flex items-center gap-2 rounded-2xl bg-critical-subtle p-2.5 text-sm font-semibold text-critical-text"><AlertTriangle className="size-4" />Unfilled</div>
          {days.map((day) => cell(`open-${day}`, day, open.filter((shift) => shift.date === day).sort((a, b) => a.start.localeCompare(b.start)), (shift) => shift.post || siteName(shift.siteId) || "Unfilled"))}
        </>}
        {people.map((person) => {
          const mine = shifts.filter((shift) => shift.employeeId === person.id);
          const hours = Math.round(mine.reduce((sum, shift) => sum + hoursOf(shift), 0) * 10) / 10;
          const over = person.contractedHours ? hours > person.contractedHours : false;
          return (
            <React.Fragment key={person.id}>
              <div className="flex items-center gap-2.5 rounded-2xl bg-surface-sunken/60 p-2"><Avatar name={person.name} size={36} tint={tintFor(person.id)} /><div className="min-w-0"><p className="truncate text-sm font-semibold">{person.name}</p><p className={cn("text-2xs tabular-nums", over ? "text-warning-text" : "text-fg-muted")}>{hours}h{person.contractedHours ? ` of ${person.contractedHours}h` : ""}</p></div></div>
              {days.map((day) => {
                const leave = onLeave(person.id, day);
                const empty = leave ? <span className="grid min-h-10 place-items-center rounded-lg bg-tint-mint text-2xs font-medium text-tint-mint-ink">{leave.label}</span>
                  : unavailable(person.id, day) ? <span className="grid min-h-10 place-items-center rounded-lg text-2xs text-fg-muted [background:repeating-linear-gradient(135deg,transparent,transparent_6px,var(--color-surface-sunken,#eee)_6px,var(--color-surface-sunken,#eee)_12px)]">Unavailable</span> : undefined;
                return cell(`${person.id}-${day}`, day, mine.filter((shift) => shift.date === day).sort((a, b) => a.start.localeCompare(b.start)), (shift) => shift.post || siteName(shift.siteId) || shift.kind, empty);
              })}
            </React.Fragment>
          );
        })}
      </div>
    </div>
  );
}

/** Each site's posts down the side and the days across, with what the cover plan needs against what is rostered. */
function SiteBoard({ data, days, today, shifts, siteFilter, nameOf, onPick, onAdd, goCover }: { data: RosterData; days: string[]; today: string; shifts: Shift[]; siteFilter: string; nameOf: (id: string | null) => string; onPick: (shift: Shift) => void; onAdd?: (draft: Draft) => void; goCover: () => void }) {
  const sites = data.sites.filter((site) => (!siteFilter || site.id === siteFilter) && (data.coverage.some((rule) => rule.siteId === site.id) || shifts.some((shift) => shift.siteId === site.id)));
  if (!sites.length) return <EmptyState title="No sites with cover or shifts this week" body="Set out the posts each site needs in Sites and cover, then roll them forward into shifts." action={<Button onClick={goCover}><CalendarRange /> Open sites and cover</Button>} />;
  return (
    <div className="grid gap-4">
      {sites.map((site) => {
        const rules = data.coverage.filter((rule) => rule.siteId === site.id);
        const here = shifts.filter((shift) => shift.siteId === site.id);
        const posts = [...new Set([...rules.map((rule) => rule.description), ...here.map((shift) => shift.post || "")])].sort((a, b) => (a === "" ? 1 : b === "" ? -1 : a.localeCompare(b)));
        return (
          <section key={site.id} aria-label={site.name} className="overflow-x-auto rounded-[28px] bg-surface-raised p-3 shadow-xs sm:p-4">
            <div className="grid min-w-[52rem] gap-1" style={{ gridTemplateColumns: "11rem repeat(7, minmax(0, 1fr))" }}>
              <DayHeads days={days} today={today} lead={<div className="self-end px-2 pb-1 text-sm font-semibold">{site.name}</div>} />
              <div className="px-2 text-2xs font-medium uppercase tracking-wide text-fg-muted self-center">Rostered / needed</div>
              {days.map((day) => {
                const needed = rules.filter((rule) => ruleApplies(rule, day)).reduce((sum, rule) => sum + Number(rule.headcount || 0), 0);
                const filled = here.filter((shift) => shift.date === day && shift.employeeId).length;
                const short = needed > filled;
                return <div key={day} className={cn("rounded-lg py-1 text-center text-2xs font-semibold tabular-nums", !needed ? "text-fg-muted" : short ? "bg-critical-subtle text-critical-text" : "bg-success-subtle text-success-text")}>{needed ? `${filled} / ${needed}` : filled ? `${filled}` : "–"}</div>;
              })}
              {posts.map((post) => (
                <React.Fragment key={post || "other"}>
                  <div className="flex items-center rounded-2xl bg-surface-sunken/60 p-2.5"><p className="truncate text-sm font-semibold">{post || "Other shifts"}</p></div>
                  {days.map((day) => {
                    const list = here.filter((shift) => shift.date === day && (shift.post || "") === post).sort((a, b) => a.start.localeCompare(b.start));
                    return (
                      <div key={day} className={cn("group grid min-h-14 content-start gap-1 rounded-2xl p-1", day === today ? "bg-tint-amber/20" : "bg-surface-sunken/60")}>
                        {list.map((shift) => <ShiftChip key={shift.id} shift={shift} label={shift.employeeId ? nameOf(shift.employeeId) : "Unfilled"} onClick={() => onPick(shift)} />)}
                        {!list.length && onAdd && <button type="button" onClick={() => onAdd({ date: day, siteId: site.id, post: post || undefined })} aria-label={`Add a shift at ${site.name} on ${nice(day)}`} className="grid min-h-10 place-items-center rounded-lg text-fg-muted opacity-0 transition-opacity hover:bg-surface-hover focus-visible:opacity-100 group-hover:opacity-100"><Plus className="size-4" /></button>}
                      </div>
                    );
                  })}
                </React.Fragment>
              ))}
            </div>
          </section>
        );
      })}
    </div>
  );
}

function MonthView({ data, shifts, month, selected, onSelect, onPick, nameOf }: { data: RosterData; shifts: Shift[]; month: number; selected: string; onSelect: (day: string) => void; onPick: (shift: Shift) => void; nameOf: (id: string | null) => string }) {
  const events: CalEvent[] = shifts.map((shift) => ({ id: shift.id, kind: shift.employeeId ? "shift" : "open", title: `${shift.start}–${shift.end}`, sub: shift.employeeId ? nameOf(shift.employeeId) : "Unfilled", shiftKind: shift.kind, start: shift.date, end: shift.date, status: shift.status, who: shift.employeeId ? first(nameOf(shift.employeeId)) : "Open", raw: shift }));
  void data;
  return <div className="grid gap-4 lg:grid-cols-[1fr_20rem]"><MonthGrid month={month} events={events} selected={selected} onSelect={onSelect} onPick={(event) => onPick(event.raw as Shift)} /><DayAgenda day={selected} events={events} onPick={(event) => onPick(event.raw as Shift)} /></div>;
}

// ---------------------------------------------------------------- shift panel with Find cover
export function ShiftPanel({ shift, siteName, nameOf, canManage, onClose, onDone }: { shift: Shift; siteName: string; nameOf: (id: string | null) => string; canManage: boolean; onClose: () => void; onDone: () => void }) {
  const state = shiftState(shift);
  const editable = canManage && ["open", "assigned"].includes(shift.status);
  const { data: list, error, loading } = useLoad<Candidate[]>(() => editable ? suite("workforce.candidates", { shiftId: shift.id }) : Promise.resolve([]), `${shift.id}|${shift.version}`);
  const [busy, setBusy] = React.useState("");
  const [showBlocked, setShowBlocked] = React.useState(false);
  const assign = async (employeeId: string | null, force = false) => {
    setBusy(employeeId ?? "none");
    try {
      await suite("workforce.assign", { id: shift.id, employeeId, version: shift.version, force });
      toast({ title: employeeId ? `${nameOf(employeeId) || "Officer"} is on this shift` : "Shift is unfilled again", description: employeeId && !shift.published ? "It's a draft. Publish the week to tell them." : undefined });
      onDone();
    } catch (caught) {
      const details = caught instanceof SuiteError ? (caught.details as { needsConfirmation?: boolean } | undefined) : undefined;
      toast({ title: details?.needsConfirmation ? "This needs an override" : "Could not assign", description: caught instanceof Error ? caught.message : undefined, tone: "critical" });
    } finally { setBusy(""); }
  };
  const cancel = async () => {
    setBusy("cancel");
    try { await suite("suite.transition", { id: shift.id, to: "cancelled", version: shift.version, note: "Cancelled from the schedule" }); toast({ title: "Shift cancelled" }); onDone(); }
    catch (caught) { toast({ title: "Could not cancel", description: caught instanceof Error ? caught.message : undefined, tone: "critical" }); } finally { setBusy(""); }
  };
  const ready = (list ?? []).filter((item) => item.state === "ok" && !item.current);
  const warn = (list ?? []).filter((item) => item.state === "warn" && !item.current);
  const blocked = (list ?? []).filter((item) => item.state === "blocked" && !item.current);
  const row = (item: Candidate) => (
    <li key={item.employeeId} className="flex items-start gap-3 rounded-2xl bg-surface p-3">
      <Avatar name={item.name} size={32} />
      <div className="min-w-0 flex-1"><p className="truncate text-sm font-semibold">{item.name}</p><p className="truncate text-xs text-fg-muted">{item.jobTitle ?? "Officer"}</p>
        {item.reasons.length > 0 && <ul className={cn("mt-1 grid gap-0.5 text-xs", item.state === "blocked" ? "text-critical-text" : "text-warning-text")}>{item.reasons.map((reason) => <li key={reason}>{reason}</li>)}</ul>}</div>
      {item.state !== "blocked" && <Button size="sm" variant={item.state === "ok" ? "primary" : "secondary"} loading={busy === item.employeeId} disabled={!!busy && busy !== item.employeeId} onClick={() => assign(item.employeeId, item.state === "warn")}>{item.state === "ok" ? "Assign" : "Assign anyway"}</Button>}
    </li>
  );
  return (
    <Drawer open onOpenChange={(open) => !open && onClose()}>
      <DrawerContent title={`${nice(shift.date, { weekday: "long", day: "numeric", month: "long" })} · ${shift.start}–${shift.end}`} description={[siteName, shift.post, shift.role].filter(Boolean).join(" · ") || shift.reference} className="max-w-lg">
        <div className="grid flex-1 content-start gap-4 overflow-y-auto p-5">
          <div className="flex items-center gap-3 rounded-2xl bg-surface-raised p-3 shadow-xs">
            {shift.employeeId ? <Avatar name={nameOf(shift.employeeId)} size={40} /> : <span className="grid size-10 place-items-center rounded-full bg-critical-subtle text-critical-text"><AlertTriangle className="size-5" /></span>}
            <div className="min-w-0 flex-1"><p className="text-sm font-semibold">{shift.employeeId ? nameOf(shift.employeeId) : "No one on this shift"}</p><p className="text-xs text-fg-muted">{shift.reference} · {shift.kind}{shift.qualifications?.length ? ` · needs ${shift.qualifications.join(", ")}` : ""}</p></div>
            <span className={cn("rounded-full px-2.5 py-1 text-xs font-medium", stateBadge[state.tone])}>{state.label}</span>
          </div>
          {shift.declinedBy && !shift.employeeId && <p className="rounded-2xl bg-warning-subtle p-3 text-sm text-warning-text">Declined by {nameOf(shift.declinedBy) || "an officer"}{shift.declineReason ? `: ${shift.declineReason}` : "."}</p>}
          {!shift.published && <p className="rounded-2xl bg-surface-sunken p-3 text-sm text-fg-secondary">This shift is a draft. Officers will not see it, and nobody is told, until you publish it from the schedule.</p>}
          {editable ? <>
            <div className="flex items-center justify-between"><h3 className="text-base font-semibold">{shift.employeeId ? "Change officer" : "Find cover"}</h3>{shift.employeeId && <Button size="sm" variant="secondary" loading={busy === "none"} onClick={() => assign(null)}>Remove officer</Button>}</div>
            <p className="-mt-2 text-xs text-fg-muted">Checked against licence and qualifications, site access, leave, overlapping shifts, rest breaks and weekly hours.</p>
            {error ? <p className="text-sm text-critical-text">{error}</p> : loading && !list ? <p className="text-sm text-fg-muted">Checking who can work this shift…</p> : <>
              {ready.length > 0 && <section className="grid gap-2"><h4 className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-success-text"><UserCheck className="size-4" />Ready ({ready.length})</h4><ul className="grid gap-2">{ready.map(row)}</ul></section>}
              {warn.length > 0 && <section className="grid gap-2"><h4 className="text-xs font-semibold uppercase tracking-wide text-warning-text">{`Needs a manager's override (${warn.length})`}</h4><ul className="grid gap-2">{warn.map(row)}</ul></section>}
              {!ready.length && !warn.length && <p className="rounded-2xl bg-critical-subtle p-3 text-sm text-critical-text">Nobody can work this shift as it stands. The reasons are listed below.</p>}
              {blocked.length > 0 && <section className="grid gap-2"><button type="button" onClick={() => setShowBlocked(!showBlocked)} className="flex items-center gap-1 text-left text-xs font-semibold uppercase tracking-wide text-fg-muted">{`Can't work it (${blocked.length})`}<ChevronDown className={cn("size-4 transition-transform", showBlocked && "rotate-180")} /></button>{showBlocked && <ul className="grid gap-2">{blocked.map(row)}</ul>}</section>}
            </>}
            <div className="border-t border-border pt-3"><Button variant="secondary" loading={busy === "cancel"} onClick={cancel}>Cancel this shift</Button></div>
          </> : <p className="text-sm text-fg-secondary">{canManage ? "This shift can no longer be changed here." : "You can view this shift. Ask a scheduler to make changes."}</p>}
        </div>
      </DrawerContent>
    </Drawer>
  );
}

// ---------------------------------------------------------------- new shift
function NewShiftDrawer({ initial, onClose, onCreated }: { initial: Draft; onClose: () => void; onCreated: (shift: Shift) => void }) {
  const col = collectionById("shifts")!;
  const dir = useDirectory();
  const [data, setData] = React.useState<Record<string, unknown>>(() => ({ kind: "Day", date: initial.date, post: initial.post }));
  const [site, setSite] = React.useState(initial.siteId ?? "");
  const [busy, setBusy] = React.useState(false);
  const [problem, setProblem] = React.useState<string>();
  const shown = col.fields.filter((field) => !["overtime", "notes"].includes(field.key));
  const save = async () => {
    setBusy(true); setProblem(undefined);
    try {
      const row = await suite<Row>("suite.create", { collection: "shifts", data, siteId: site || null, draft: true });
      onCreated({ id: row.id, reference: row.reference, status: row.status, version: row.version, employeeId: row.employee_id, siteId: row.site_id, ...(row.data as Omit<Shift, "id" | "reference" | "status" | "version" | "employeeId" | "siteId" | "published">), published: false });
    } catch (caught) { setProblem(caught instanceof Error ? caught.message : "That could not be saved."); } finally { setBusy(false); }
  };
  return (
    <Drawer open onOpenChange={(open) => !open && onClose()}>
      <DrawerContent title="New shift" description="Saved as a draft. Next you'll pick who works it." className="max-w-xl">
        <div className="grid gap-4 overflow-y-auto p-5">
          <FieldInput field={{ key: "_site", label: "Site", type: "site", required: true }} value={site} onChange={(value) => setSite(String(value ?? ""))} employees={dir.employees} sites={dir.sites} />
          {shown.map((field) => <FieldInput key={field.key} field={field} value={data[field.key]} onChange={(value) => setData((current) => ({ ...current, [field.key]: value }))} employees={dir.employees} sites={dir.sites} />)}
          {problem && <p role="alert" className="rounded-md bg-critical-subtle p-3 text-sm text-critical-text">{problem}</p>}
          <div><Button loading={busy} onClick={save}>Create and find cover</Button></div>
        </div>
      </DrawerContent>
    </Drawer>
  );
}

// ---------------------------------------------------------------- open shifts
export function OpenShifts() {
  const from = iso(useNow());
  const [siteId, setSiteId] = React.useState("");
  const [pick, setPick] = React.useState<Shift | null>(null);
  const { data, error, loading, reload } = useLoad<RosterData>(() => suite("workforce.roster", { from, days: 42, siteId: siteId || undefined }), `${from}|${siteId}`);
  const open = (data?.shifts ?? []).filter((shift) => !shift.employeeId && shift.status === "open").sort((a, b) => (a.date + a.start).localeCompare(b.date + b.start));
  const dates = [...new Set(open.map((shift) => shift.date))];
  const nameOf = (id: string | null) => data?.employees.find((person) => person.id === id)?.name ?? "";
  const siteName = (id: string | null) => data?.sites.find((site) => site.id === id)?.name ?? "";
  return (
    <Page title="Open shifts" sub="Every shift in the next six weeks with nobody on it, soonest first. Find cover shows who can work each one." actions={<SiteSelect sites={data?.sites ?? []} value={siteId} onChange={setSiteId} />}>
      {error ? <EmptyState title="Open shifts could not be loaded" body={error} action={<Button variant="secondary" onClick={reload}>Try again</Button>} /> : loading && !data ? <p className="text-sm text-fg-muted">Loading…</p> :
        !open.length ? <EmptyState title="No open shifts" body="Every shift in the next six weeks has someone on it." /> :
        <div className="grid gap-4">{dates.map((date) => (
          <section key={date} className="grid gap-2" aria-label={nice(date, { weekday: "long", day: "numeric", month: "long" })}>
            <h2 className="text-sm font-semibold text-fg-secondary">{nice(date, { weekday: "long", day: "numeric", month: "long" })}{date === from ? " · today" : ""}</h2>
            <ul className="grid gap-2">{open.filter((shift) => shift.date === date).map((shift) => (
              <li key={shift.id} className="flex flex-wrap items-center gap-3 rounded-2xl bg-surface-raised p-3 shadow-xs">
                <span className="grid h-11 min-w-24 place-items-center rounded-2xl bg-critical-subtle px-3 text-sm font-semibold tabular-nums text-critical-text">{shift.start}–{shift.end}</span>
                <div className="min-w-0 flex-1"><p className="truncate text-sm font-semibold">{[siteName(shift.siteId), shift.post].filter(Boolean).join(" · ") || "Shift"}</p><p className="truncate text-xs text-fg-muted">{[shift.kind, shift.qualifications?.length ? `needs ${shift.qualifications.join(", ")}` : null, !shift.published ? "draft" : null, shift.declinedBy ? `declined by ${nameOf(shift.declinedBy)}` : null].filter(Boolean).join(" · ")}</p></div>
                {!!shift.claims?.length && <span className="rounded-full bg-primary-subtle px-3 py-1 text-xs font-semibold" title={shift.claims.map((claim) => nameOf(claim.employeeId)).filter(Boolean).join(", ")}>{shift.claims.length} claim{shift.claims.length === 1 ? "" : "s"}: {shift.claims.map((claim) => nameOf(claim.employeeId)).filter(Boolean).join(", ")}</span>}
                {data?.canManage && <Button size="sm" onClick={() => setPick(shift)}><UserCheck /> Find cover</Button>}
              </li>))}</ul>
          </section>))}</div>}
      {pick && data && <ShiftPanel shift={pick} siteName={siteName(pick.siteId)} nameOf={nameOf} canManage={data.canManage} onClose={() => setPick(null)} onDone={() => { setPick(null); reload(); }} />}
    </Page>
  );
}

// ---------------------------------------------------------------- sites and cover
type RollResult = { rollId: string; created: number; assigned: number; from: string; to: string };

export function SitesAndCover({ go }: { go: Go }) {
  const now = useNow();
  const today = iso(now);
  const { data, error, loading } = useLoad<RosterData>(() => suite("workforce.roster", { from: today, days: 1 }), "cover");
  const mondays = Array.from({ length: 8 }, (_, index) => iso(mondayOf(now) + (index + 1) * 7 * DAY));
  const [start, setStart] = React.useState(mondays[0]);
  const [weeks, setWeeks] = React.useState(2);
  const [siteId, setSiteId] = React.useState("");
  const [keep, setKeep] = React.useState(true);
  const [busy, setBusy] = React.useState(false);
  const [result, setResult] = React.useState<RollResult | null>(null);
  const roll = async () => {
    setBusy(true);
    try { setResult(await suite<RollResult>("workforce.rollForward", { from: start, weeks, siteId: siteId || undefined, keepOfficers: keep })); }
    catch (caught) { toast({ title: "Could not roll forward", description: caught instanceof Error ? caught.message : undefined, tone: "critical" }); } finally { setBusy(false); }
  };
  const undo = async () => {
    if (!result) return;
    setBusy(true);
    try { const { removed } = await suite<{ removed: number }>("workforce.undoRoll", { rollId: result.rollId }); toast({ title: `Removed ${removed} draft shift${removed === 1 ? "" : "s"}` }); setResult(null); }
    catch (caught) { toast({ title: "Could not undo", description: caught instanceof Error ? caught.message : undefined, tone: "critical" }); } finally { setBusy(false); }
  };
  const select = "h-10 rounded-full border border-border-strong bg-surface px-4 text-sm";
  return (
    <Page title="Sites and cover" sub="Set out the posts each site needs: times, days, how many officers and what they must hold. Roll forward turns that plan into draft shifts.">
      {error ? <EmptyState title="Sites could not be loaded" body={error} /> : loading && !data ? <p className="text-sm text-fg-muted">Loading…</p> : !data ? null : <>
        {data.canManage && (
          <section aria-label="Roll forward" className="soft-panel grid min-w-0 gap-3 p-4 sm:p-5">
            <div><h2 className="text-lg font-semibold">Roll forward</h2><p className="text-sm text-fg-secondary">Creates the shifts the cover plan needs. Posts that already have their shifts are left alone, so it is safe to run again.</p></div>
            <div className="flex flex-wrap items-end gap-2">
              <label className="grid gap-1 text-xs font-medium text-fg-secondary">From the week of<select className={select} value={start} onChange={(event) => setStart(event.target.value)}>{mondays.map((monday) => <option key={monday} value={monday}>{nice(monday, { weekday: "short", day: "numeric", month: "short" })}</option>)}</select></label>
              <label className="grid gap-1 text-xs font-medium text-fg-secondary">For<select className={select} value={weeks} onChange={(event) => setWeeks(Number(event.target.value))}>{[1, 2, 3, 4, 6, 8].map((n) => <option key={n} value={n}>{n} week{n === 1 ? "" : "s"}</option>)}</select></label>
              {data.sites.length > 1 && <label className="grid gap-1 text-xs font-medium text-fg-secondary">Sites<select className={select} value={siteId} onChange={(event) => setSiteId(event.target.value)}><option value="">All sites</option>{data.sites.map((site) => <option key={site.id} value={site.id}>{site.name}</option>)}</select></label>}
              <label className="flex h-10 items-center gap-2 rounded-full bg-surface px-4 text-sm"><input type="checkbox" checked={keep} onChange={(event) => setKeep(event.target.checked)} className="size-4 accent-[var(--color-primary)]" />{"Keep last week's officers where they pass every check"}</label>
              <Button loading={busy && !result} onClick={roll}><CalendarRange /> Roll forward</Button>
            </div>
            {result && (
              <div role="status" className="flex flex-wrap items-center gap-3 rounded-2xl bg-primary-subtle p-3 text-sm">
                <p className="flex-1">{result.created ? <>Created <strong>{result.created}</strong> draft shift{result.created === 1 ? "" : "s"} from {nice(result.from)} to {nice(result.to)}{result.assigned ? <>, <strong>{result.assigned}</strong> with last week&apos;s officer</> : null}. Nobody is told until you publish.</> : "Nothing to add: those weeks already have every shift the cover plan needs."}</p>
                {result.created > 0 && <Button size="sm" variant="secondary" loading={busy} onClick={undo}><Undo2 /> Undo</Button>}
                <Button size="sm" onClick={() => go({ view: "roster" })}>Open the schedule</Button>
              </div>
            )}
          </section>
        )}
        {!data.sites.length ? <EmptyState title="No sites yet" body="Add your sites in Clients and sites. Their cover plans are set out here." /> :
          <div className="grid min-w-0 gap-4">{data.sites.map((site) => <section key={site.id} className="soft-panel min-w-0 overflow-x-auto p-4 sm:p-5"><CollectionView collection="coverage" siteId={site.id} title={site.name} embedded /></section>)}</div>}
      </>}
    </Page>
  );
}

// ---------------------------------------------------------------- officer: accept or decline
/** The officer's own published shifts that are waiting for an answer. */
export function ShiftsToAccept({ events, onDone }: { events: CalEvent[]; onDone: () => void }) {
  const waiting = events.filter((event) => event.kind === "shift" && event.status === "assigned").sort((a, b) => a.start.localeCompare(b.start));
  const [busy, setBusy] = React.useState("");
  const [declining, setDeclining] = React.useState<string | null>(null);
  const [reason, setReason] = React.useState("");
  if (!waiting.length) return null;
  const answer = async (id: string, accept: boolean) => {
    setBusy(id + accept);
    try { await suite("workforce.respond", { id, accept, reason: accept ? undefined : reason || undefined }); toast({ title: accept ? "Shift accepted" : "Shift declined", description: accept ? undefined : "Your scheduler will find cover." }); setDeclining(null); setReason(""); onDone(); }
    catch (caught) { toast({ title: "That didn't work", description: caught instanceof Error ? caught.message : undefined, tone: "critical" }); } finally { setBusy(""); }
  };
  return (
    <section aria-label="Shifts to accept" className="soft-panel grid gap-3 p-4">
      <h2 className="text-base font-semibold">Shifts to accept ({waiting.length})</h2>
      <ul className="grid gap-2">{waiting.map((event) => (
        <li key={event.id} className="grid gap-2 rounded-2xl bg-surface-raised p-3 shadow-xs">
          <div className="flex flex-wrap items-center gap-3"><div className="min-w-0 flex-1"><p className="text-sm font-semibold">{nice(event.start, { weekday: "long", day: "numeric", month: "long" })} · {event.title}</p><p className="text-xs text-fg-muted">{event.sub}</p></div>
            <div className="flex gap-2"><Button size="sm" loading={busy === event.id + "true"} onClick={() => answer(event.id, true)}><Check /> Accept</Button><Button size="sm" variant="secondary" onClick={() => setDeclining(declining === event.id ? null : event.id)}>Decline</Button></div></div>
          {declining === event.id && <div className="flex flex-wrap gap-2"><input value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Reason (optional)" aria-label="Reason for declining" className="h-9 min-w-0 flex-1 rounded-full border border-border-strong bg-surface px-4 text-sm" /><Button size="sm" variant="secondary" loading={busy === event.id + "false"} onClick={() => answer(event.id, false)}>Confirm decline</Button></div>}
        </li>))}</ul>
    </section>
  );
}
