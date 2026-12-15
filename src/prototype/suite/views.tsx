"use client";
import * as React from "react";
import { ChevronLeft, ChevronRight, Download, UserPlus, AlertTriangle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { DataTable, type Column } from "@/components/ui/data-table";
import { Drawer, DrawerContent } from "@/components/ui/drawer";
import { Input } from "@/components/ui/input";
import { Field } from "@/components/ui/field";
import { SearchField } from "@/components/ui/search-field";
import { EmptyState } from "@/components/patterns/states";
import { toast } from "@/components/ui/toast";
import { cn } from "@/lib/utils";
import { collectionById } from "@/config/suite/collections";
import { suite, SuiteError, useLoad, type EmployeeLite, type Row } from "./client";
import { CollectionView, Page, Panel, RecordDrawer as RecordDrawerLazy } from "./collection-view";
import { useDirectory } from "./directory";
import { FieldInput } from "./fields";
import { AccountActions, AccountBadge, type AccountInfo } from "./account-actions";
import { Avatar } from "@/components/ui/avatar";
import { Legend, MonthGrid, MonthNav, DayAgenda, chipStyle, mondayOf, shiftLegend, type CalEvent } from "./calendar";

type Tile = { label: string; value: number | string; tone?: "neutral" | "warning" | "critical" | "success"; to?: { collection?: string; view?: string; statuses?: string[] } };
export type Go = (target: { collection?: string; view?: string; statuses?: string[] }) => void;

const toneText: Record<string, string> = { neutral: "text-fg", warning: "text-warning-text", critical: "text-critical-text", success: "text-success-text" };

export function Tiles({ app, go, title, sub }: { app: string; go: Go; title: string; sub?: string }) {
  const { data, error, loading } = useLoad<{ tiles: Tile[] }>(() => suite("suite.dashboard", { app }), app);
  return (
    <Page title={title} sub={sub}>
      {error ? <EmptyState title="The overview could not be loaded" body={error} /> : loading && !data ? <p className="text-sm text-fg-muted">Loading…</p> : !data?.tiles.length ? <EmptyState title="Nothing to summarise yet" body="Figures appear here as records are added." /> :
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">{data.tiles.map((tile) => (
          <button key={tile.label} type="button" disabled={!tile.to} onClick={() => tile.to && go(tile.to)} className="grid gap-1 rounded-xl border border-border bg-surface p-4 text-left shadow-xs transition-colors enabled:hover:bg-surface-hover">
            <span className="text-sm text-fg-secondary">{tile.label}</span>
            <span className={cn("text-2xl font-semibold tabular-nums", toneText[tile.tone ?? "neutral"])}>{tile.value}</span>
          </button>))}</div>}
    </Page>
  );
}

// ---------------------------------------------------------------- employees
const employmentTypes = ["permanent", "fixed-term", "zero-hours", "part-time", "contractor", "agency"];
const statusTone = { active: "success", onboarding: "info", applicant: "neutral", suspended: "warning", leaver: "neutral" } as const;

export function Employees() {
  const people = useDirectory();
  const [query, setQuery] = React.useState("");
  const [openId, setOpenId] = React.useState<string | null>(null);
  const [adding, setAdding] = React.useState(false);
  const { data, error, loading, reload } = useLoad<EmployeeLite[]>(() => suite("employees.list", { q: query || undefined }), query);
  const columns: Column<EmployeeLite>[] = [
    { key: "number", header: "No.", cell: (row) => <span className="font-mono text-xs">{row.number}</span>, sortValue: (row) => row.number },
    { key: "name", header: "Name", cell: (row) => <span className="font-medium">{row.name}</span>, sortValue: (row) => row.name },
    { key: "job", header: "Job title", cell: (row) => row.jobTitle ?? "—" },
    { key: "dept", header: "Department", cell: (row) => row.department ?? "—" },
    { key: "type", header: "Contract", cell: (row) => row.employmentType },
    { key: "status", header: "Status", cell: (row) => <Badge tone={statusTone[row.status as keyof typeof statusTone] ?? "neutral"}>{row.status}</Badge>, sortValue: (row) => row.status },
  ];
  return (
    <Page title="Employees" sub="One shared record for every person. HR, workforce, compliance and payroll all work from it." actions={<Button onClick={() => setAdding(true)}><UserPlus /> Add employee</Button>}>
      <div className="w-full sm:w-80"><SearchField value={query} onValueChange={setQuery} placeholder="Search name, number or job title" aria-label="Search employees" /></div>
      {error ? <EmptyState title="Employees could not be loaded" body={error} /> : loading && !data ? <p className="text-sm text-fg-muted">Loading…</p> : !data?.length ? <EmptyState title="No employees yet" body="Add the first person. They will start in onboarding and cannot be rostered until the mandatory steps are complete." action={<Button onClick={() => setAdding(true)}><UserPlus /> Add employee</Button>} /> :
        <DataTable columns={columns} rows={data} pageSize={15} onRowClick={(row) => setOpenId(row.id)} activeId={openId ?? undefined} />}
      {adding && <EmployeeForm onClose={() => setAdding(false)} onSaved={(employee) => { setAdding(false); reload(); setOpenId(employee.id); }} people={people.employees} />}
      {openId && <EmployeeProfile id={openId} onClose={() => setOpenId(null)} onChanged={reload} />}
    </Page>
  );
}

function EmployeeForm({ existing, onClose, onSaved, people }: { existing?: EmployeeLite; onClose: () => void; onSaved: (employee: EmployeeLite) => void; people: EmployeeLite[] }) {
  const dir = useDirectory();
  const [form, setForm] = React.useState({ firstName: existing?.firstName ?? "", lastName: existing?.lastName ?? "", preferredName: existing?.preferredName ?? "", email: existing?.email ?? "", phone: existing?.phone ?? "", jobTitle: existing?.jobTitle ?? "", department: existing?.department ?? "", employmentType: existing?.employmentType ?? "permanent", contractedHours: existing?.contractedHours ?? ("" as number | ""), lineManagerId: existing?.lineManagerId ?? "", startDate: existing?.startDate ?? "", siteIds: existing?.siteIds ?? ([] as string[]) });
  const [busy, setBusy] = React.useState(false);
  const [problem, setProblem] = React.useState<string>();
  const set = (key: string, value: unknown) => setForm((current) => ({ ...current, [key]: value }));
  const save = async () => {
    setBusy(true); setProblem(undefined);
    try {
      const body = { ...form, contractedHours: form.contractedHours === "" ? null : form.contractedHours, lineManagerId: form.lineManagerId || null, startDate: form.startDate || null, email: form.email || null, ...(existing ? { id: existing.id } : {}) };
      const saved = await suite<EmployeeLite>(existing ? "employees.update" : "employees.create", body);
      toast({ title: existing ? "Employee saved" : "Employee added", description: saved.name });
      onSaved(saved);
    } catch (error) { setProblem(error instanceof Error ? error.message : "That could not be saved."); } finally { setBusy(false); }
  };
  const t = (key: string, label: string, type: "text" | "email" | "phone" | "date" = "text", required = false) => <FieldInput field={{ key, label, type, required }} value={(form as Record<string, unknown>)[key]} onChange={(value) => set(key, value ?? "")} employees={people} sites={dir.sites} />;
  return (
    <Drawer open onOpenChange={(open) => !open && onClose()}>
      <DrawerContent title={existing ? "Edit employee" : "Add employee"} className="max-w-xl">
        <div className="grid flex-1 content-start gap-4 overflow-y-auto p-5">
          <div className="grid gap-4 sm:grid-cols-2">{t("firstName", "First name", "text", true)}{t("lastName", "Last name", "text", true)}</div>
          {t("preferredName", "Preferred name")}{t("email", "Email", "email")}{t("phone", "Phone", "phone")}{t("jobTitle", "Job title")}{t("department", "Department")}
          <FieldInput field={{ key: "employmentType", label: "Employment type", type: "select", options: employmentTypes, required: true }} value={form.employmentType} onChange={(value) => set("employmentType", value ?? "permanent")} employees={people} sites={dir.sites} />
          <FieldInput field={{ key: "contractedHours", label: "Contracted hours per week", type: "number" }} value={form.contractedHours} onChange={(value) => set("contractedHours", value ?? "")} employees={people} sites={dir.sites} />
          <FieldInput field={{ key: "lineManagerId", label: "Line manager", type: "employee" }} value={form.lineManagerId} onChange={(value) => set("lineManagerId", value ?? "")} employees={people.filter((person) => person.id !== existing?.id)} sites={dir.sites} />
          {t("startDate", "Start date", "date")}
          <Field label="Authorised sites" hint="Leave empty to allow every site."><div className="flex flex-wrap gap-1.5">{dir.sites.map((site) => { const on = form.siteIds.includes(site.id); return <button key={site.id} type="button" aria-pressed={on} onClick={() => set("siteIds", on ? form.siteIds.filter((item) => item !== site.id) : [...form.siteIds, site.id])} className={cn("rounded-md border px-2.5 py-1 text-sm", on ? "border-primary bg-primary-subtle text-primary-subtle-foreground" : "border-border-strong text-fg-secondary hover:bg-surface-hover")}>{site.name}</button>; })}</div></Field>
          {problem && <p role="alert" className="rounded-md bg-critical-subtle p-3 text-sm text-critical-text">{problem}</p>}
        </div>
        <div className="flex justify-end gap-2 border-t border-border p-4"><Button variant="secondary" onClick={onClose}>Cancel</Button><Button loading={busy} onClick={save}>Save</Button></div>
      </DrawerContent>
    </Drawer>
  );
}

type Profile = EmployeeLite & { private: Record<string, unknown> | null; canEdit: boolean; canEditSensitive: boolean; isMe: boolean; account: AccountInfo | null };
const privateFields = [{ key: "dateOfBirth", label: "Date of birth", type: "date" }, { key: "address", label: "Home address", type: "text" }, { key: "emergencyContact", label: "Emergency contact (name and number)", type: "text" }, { key: "niNumber", label: "National Insurance number", type: "text" }, { key: "payNotes", label: "Pay notes", type: "text" }] as const;
const profileTabs = [["details", "Details"], ["contracts", "Contracts"], ["leave-requests", "Leave"], ["absences", "Absence"], ["licences", "SIA licence"], ["vetting", "Vetting"], ["right-to-work", "Right to work"], ["qualifications", "Qualifications"], ["training-records", "Training"], ["performance-reviews", "Performance"], ["onboarding-tasks", "Onboarding"]] as const;

export function EmployeeProfile({ id, onClose, onChanged }: { id: string; onClose: () => void; onChanged: () => void }) {
  const people = useDirectory();
  const { data, error, reload } = useLoad<Profile>(() => suite("employees.get", { id }), id);
  const [tab, setTab] = React.useState<string>("details");
  const [editing, setEditing] = React.useState(false);
  const [busy, setBusy] = React.useState(false);
  const [problem, setProblem] = React.useState<string>();
  const [secret, setSecret] = React.useState<Record<string, unknown> | null>(null);
  // eslint-disable-next-line react-hooks/set-state-in-effect -- shows private details once the server returns them
  React.useEffect(() => { if (data?.private) setSecret(data.private); }, [data]);
  const activate = async () => {
    setBusy(true); setProblem(undefined);
    try { await suite("employees.activate", { id }); toast({ title: "Employee activated" }); reload(); onChanged(); }
    catch (caught) { setProblem(caught instanceof SuiteError && caught.details?.blockers ? `Still to complete: ${caught.details.blockers.join(", ")}.` : caught instanceof Error ? caught.message : "That could not be done."); } finally { setBusy(false); }
  };
  const savePrivate = async () => {
    setBusy(true); setProblem(undefined);
    try { await suite("employees.private", { id, data: Object.fromEntries(Object.entries(secret ?? {}).filter(([, value]) => value !== "" && value !== undefined)) }); toast({ title: "Sensitive details saved" }); }
    catch (caught) { setProblem(caught instanceof Error ? caught.message : "That could not be saved."); } finally { setBusy(false); }
  };
  return (
    <Drawer open onOpenChange={(open) => !open && onClose()}>
      <DrawerContent title={data?.name ?? "Employee"} description={data ? `${data.number} · ${data.jobTitle ?? "No job title"}` : undefined} className="max-w-2xl">
        <div className="flex gap-1 overflow-x-auto border-b border-border px-3 py-2 [scrollbar-width:none]">{profileTabs.map(([key, label]) => <button key={key} type="button" aria-pressed={tab === key} onClick={() => setTab(key)} className={cn("whitespace-nowrap rounded-md px-2.5 py-1 text-sm", tab === key ? "bg-primary-subtle font-medium text-primary-subtle-foreground" : "text-fg-secondary hover:bg-surface-hover")}>{label}</button>)}</div>
        <div className="grid flex-1 content-start gap-4 overflow-y-auto p-5">
          {error && <p role="alert" className="text-sm text-critical-text">{error}</p>}
          {!data && !error && <p className="text-sm text-fg-muted">Loading…</p>}
          {data && tab === "details" && <>
            <div className="flex flex-wrap items-center gap-2"><Badge tone={statusTone[data.status as keyof typeof statusTone] ?? "neutral"}>{data.status}</Badge>{data.canEdit && <Button size="sm" variant="secondary" onClick={() => setEditing(true)}>Edit</Button>}{data.canEdit && data.status !== "active" && data.status !== "leaver" && <Button size="sm" loading={busy} onClick={activate}>Activate</Button>}<AccountBadge account={data.account} linked={!!data.userId} />{data.canEdit && <AccountActions employee={data} account={data.account} onDone={() => { reload(); onChanged(); }} />}</div>
            {data.canEdit && data.status !== "active" && data.status !== "leaver" && !data.userId && <p className="text-xs text-fg-muted">Once this employee is activated you can create their sign-in account here.</p>}
            {problem && <p role="alert" className="rounded-md bg-warning-subtle p-3 text-sm text-warning-text">{problem}</p>}
            <dl className="grid gap-3 sm:grid-cols-2">{([["Email", data.email], ["Phone", data.phone], ["Department", data.department], ["Contract", data.employmentType], ["Hours per week", data.contractedHours], ["Starts", data.startDate], ["Line manager", people.employees.find((person) => person.id === data.lineManagerId)?.name], ["Authorised sites", data.siteIds.length ? data.siteIds.map((siteId) => people.sites.find((site) => site.id === siteId)?.name ?? "—").join(", ") : "All sites"], ["Linked sign-in", data.userId ? (data.account?.email ?? "Yes") : "Not linked"]] as [string, unknown][]).map(([label, value]) => <div key={label}><dt className="text-xs font-medium text-fg-muted">{label}</dt><dd className="text-sm">{value === null || value === undefined || value === "" ? "—" : String(value)}</dd></div>)}</dl>
            {secret !== null ? <Panel title="Sensitive details" action={<span className="text-xs text-fg-muted">Restricted · access is logged</span>}>
              <div className="grid gap-3">{privateFields.map((field) => <FieldInput key={field.key} field={{ key: field.key, label: field.label, type: field.type }} value={secret?.[field.key] ?? ""} onChange={(value) => setSecret((current) => ({ ...(current ?? {}), [field.key]: value ?? "" }))} employees={[]} sites={[]} />)}</div>
              {data.canEditSensitive && <div><Button size="sm" loading={busy} onClick={savePrivate}>Save sensitive details</Button></div>}
              <p className="text-xs text-fg-muted">Bank details are not held here. Give them to your payroll provider.</p>
            </Panel> : <p className="text-xs text-fg-muted">Pay and personal details are restricted to people with HR sensitive-data access.</p>}
          </>}
          {data && tab !== "details" && <CollectionView collection={tab} employeeId={id} embedded />}
        </div>
      </DrawerContent>
      {editing && data && <EmployeeForm existing={data} people={people.employees} onClose={() => setEditing(false)} onSaved={() => { setEditing(false); reload(); onChanged(); }} />}
    </Drawer>
  );
}

export function MyProfile() {
  const dir = useDirectory();
  if (!dir.me) return <Page title="My profile"><EmptyState title="No employee record is linked to your account" body="Ask HR to link your sign-in to your employee record." /></Page>;
  return <Page title="My profile" sub="Your own record. You can see your own details; HR makes changes."><MyProfileBody id={dir.me.id} /></Page>;
}
function MyProfileBody({ id }: { id: string }) {
  const { data, error } = useLoad<Profile>(() => suite("employees.get", { id }), id);
  const balance = useLoad<{ year: number; entitlementHours: number; approvedHours: number; pendingHours: number; remainingHours: number; note: string }>(() => suite("hr.leaveBalance", {}), "balance");
  if (error) return <p className="text-sm text-critical-text">{error}</p>;
  if (!data) return <p className="text-sm text-fg-muted">Loading…</p>;
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <Panel title={data.name}><dl className="grid gap-2 text-sm">{([["Employee number", data.number], ["Job title", data.jobTitle], ["Department", data.department], ["Email", data.email], ["Phone", data.phone], ["Contract", data.employmentType], ["Contracted hours", data.contractedHours], ["Started", data.startDate]] as [string, unknown][]).map(([label, value]) => <div key={label} className="flex justify-between gap-3"><dt className="text-fg-muted">{label}</dt><dd>{value === null || value === "" || value === undefined ? "—" : String(value)}</dd></div>)}</dl></Panel>
      <Panel title={`Annual leave ${balance.data?.year ?? ""}`}>{balance.data ? <><div className="grid grid-cols-3 gap-2 text-center"><div><div className="text-2xl font-semibold tabular-nums">{balance.data.remainingHours}</div><div className="text-xs text-fg-muted">hours left</div></div><div><div className="text-2xl font-semibold tabular-nums">{balance.data.approvedHours}</div><div className="text-xs text-fg-muted">approved</div></div><div><div className="text-2xl font-semibold tabular-nums">{balance.data.pendingHours}</div><div className="text-xs text-fg-muted">awaiting approval</div></div></div><p className="text-xs text-fg-muted">{balance.data.note}</p></> : <p className="text-sm text-fg-muted">Loading…</p>}</Panel>
    </div>
  );
}

// ---------------------------------------------------------------- roster
type Shift = { id: string; reference: string; status: string; version: number; employeeId: string | null; siteId: string | null; date: string; start: string; end: string; kind: string; role?: string; qualifications?: string[] };
type RosterData = { from: string; to: string; shifts: Shift[]; employees: EmployeeLite[]; coverage: { siteId: string | null; days?: string[]; start: string; end: string; headcount: number; description: string }[]; sites: { id: string; name: string }[]; canManage: boolean };
const isoDay = (date: Date) => date.toISOString().slice(0, 10);
const monday = (date: Date) => { const copy = new Date(date); copy.setUTCHours(0, 0, 0, 0); const dow = (copy.getUTCDay() + 6) % 7; copy.setUTCDate(copy.getUTCDate() - dow); return copy; };
const dayNames = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];

export function Roster() {
  const [mode, setMode] = React.useState<"week" | "month">("week");
  const [from, setFrom] = React.useState(() => isoDay(monday(new Date())));
  const [month, setMonth] = React.useState(() => { const d = new Date(); return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1); });
  const [selected, setSelected] = React.useState(() => isoDay(new Date()));
  const [siteId, setSiteId] = React.useState("");
  const [pick, setPick] = React.useState<Shift | null>(null);
  const [creating, setCreating] = React.useState(false);
  const start = mode === "week" ? from : isoDay(new Date(mondayOf(month)));
  const span = mode === "week" ? 7 : 42;
  const { data, error, loading, reload } = useLoad<RosterData>(() => suite("workforce.roster", { from: start, days: span, siteId: siteId || undefined }), `${start}|${span}|${siteId}`);
  const days = Array.from({ length: 7 }, (_, index) => isoDay(new Date(Date.parse(from) + index * 86_400_000)));
  const shift = (offset: number) => setFrom(isoDay(new Date(Date.parse(from) + offset * 86_400_000)));
  const nameOf = (id: string | null) => data?.employees.find((person) => person.id === id)?.name ?? "";
  const live = (data?.shifts ?? []).filter((item) => item.status !== "cancelled");
  const gaps = data && mode === "week" ? days.flatMap((day) => data.coverage.filter((rule) => (!rule.siteId || !siteId || rule.siteId === siteId) && (!rule.days?.length || rule.days.includes(dayNames[(new Date(day).getUTCDay() + 6) % 7]))).map((rule) => {
    const covering = live.filter((item) => item.date === day && item.siteId === rule.siteId && item.employeeId).length;
    return covering < rule.headcount ? { day, rule, short: rule.headcount - covering } : null;
  }).filter(Boolean) as { day: string; rule: RosterData["coverage"][number]; short: number }[]) : [];
  const asEvent = (item: Shift): CalEvent => ({ id: item.id, kind: item.employeeId ? "shift" : "open", title: `${item.start}–${item.end}`, sub: item.employeeId ? nameOf(item.employeeId) : "Open shift", shiftKind: item.kind, start: item.date, end: item.date, status: item.status, who: item.employeeId ? nameOf(item.employeeId).split(" ")[0] : "Open", raw: item });
  const events = live.map(asEvent);
  const open = (event: CalEvent) => setPick(event.raw as Shift);
  // Week view rows: everyone with a shift this week, then open shifts.
  const rowPeople = data ? data.employees.filter((person) => live.some((item) => item.employeeId === person.id)) : [];
  const today = isoDay(new Date());
  const weekHours = (id: string) => live.filter((item) => item.employeeId === id).reduce((sum, item) => { const [sh, sm] = item.start.split(":").map(Number); const [eh, em] = item.end.split(":").map(Number); let mins = eh * 60 + em - (sh * 60 + sm); if (mins <= 0) mins += 1440; return sum + mins; }, 0) / 60;
  const cell = (day: string, list: Shift[]) => (
    <div key={day} className={cn("grid min-h-14 content-start gap-1 rounded-xl p-1", day === today ? "bg-primary-subtle" : "bg-surface")}>
      {list.map((item) => <button key={item.id} type="button" onClick={() => setPick(item)} className={cn("truncate rounded-lg px-1.5 py-1 text-left text-2xs font-semibold tabular-nums", chipStyle(asEvent(item)))} title={`${item.start}–${item.end}${item.role ? ` · ${item.role}` : ""}`}>{item.start}–{item.end}</button>)}
    </div>
  );
  const nav = mode === "week"
    ? <><button type="button" aria-label="Previous week" onClick={() => shift(-7)} className="soft-pill grid size-10 place-items-center"><ChevronLeft className="size-4" /></button><button type="button" onClick={() => setFrom(isoDay(monday(new Date())))} className="soft-pill h-10 min-w-44 px-4 text-sm font-semibold">{new Date(days[0]).toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" })} – {new Date(days[6]).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" })}</button><button type="button" aria-label="Next week" onClick={() => shift(7)} className="soft-pill grid size-10 place-items-center"><ChevronRight className="size-4" /></button></>
    : <MonthNav month={month} onChange={(value) => { setMonth(value); setSelected(isoDay(new Date(value))); }} />;
  return (
    <Page title="Rostering" sub="Assigning a shift checks qualifications, licence, site, leave, overlaps, rest and weekly hours."
      actions={<><div role="tablist" aria-label="Calendar view" className="soft-pill flex p-1">{(["week", "month"] as const).map((value) => <button key={value} role="tab" type="button" aria-selected={mode === value} onClick={() => setMode(value)} className={cn("h-8 rounded-full px-4 text-sm font-medium capitalize", mode === value ? "bg-primary text-primary-foreground" : "text-fg-secondary")}>{value}</button>)}</div>{nav}{data?.canManage && <Button onClick={() => setCreating(true)}>New shift</Button>}</>}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Legend items={shiftLegend.filter((item) => ["Day", "Early", "Late", "Night", "Open shift"].includes(item.label))} />
        {data && data.sites.length > 1 && <select aria-label="Site" className="h-10 rounded-full border border-border-strong bg-surface px-4 text-sm" value={siteId} onChange={(event) => setSiteId(event.target.value)}><option value="">All sites</option>{data.sites.map((site) => <option key={site.id} value={site.id}>{site.name}</option>)}</select>}
      </div>
      {gaps.length > 0 && <div role="status" className="flex items-start gap-2 rounded-2xl border border-warning/40 bg-warning-subtle p-3 text-sm text-warning-text"><AlertTriangle className="mt-0.5 size-4 shrink-0" /><div>{gaps.length} coverage gap{gaps.length === 1 ? "" : "s"} this week: {gaps.slice(0, 4).map((gap) => `${new Date(gap.day).toLocaleDateString("en-GB", { weekday: "short", day: "numeric" })} ${gap.rule.start}–${gap.rule.end} (${gap.short} short)`).join("; ")}{gaps.length > 4 ? "…" : ""}</div></div>}
      {error ? <EmptyState title="The roster could not be loaded" body={error} /> : loading && !data ? <p className="text-sm text-fg-muted">Loading…</p> : mode === "month" ? (
        <div className="grid gap-4 lg:grid-cols-[1fr_20rem]"><MonthGrid month={month} events={events} selected={selected} onSelect={setSelected} onPick={open} /><DayAgenda day={selected} events={events} onPick={open} /></div>
      ) : (
        <div className="soft-card overflow-x-auto p-2 sm:p-3">
          <div className="grid min-w-[44rem] gap-1" style={{ gridTemplateColumns: "9rem repeat(7, minmax(0, 1fr))" }}>
            <div />
            {days.map((day) => <div key={day} className={cn("rounded-xl py-1.5 text-center text-xs font-semibold", day === today ? "bg-primary text-primary-foreground" : "text-fg-secondary")}>{new Date(day).toLocaleDateString("en-GB", { weekday: "short", day: "numeric", timeZone: "UTC" })}</div>)}
            {rowPeople.length === 0 && live.filter((item) => !item.employeeId).length === 0 && <p className="col-span-8 p-4 text-sm text-fg-muted">No shifts this week.</p>}
            {rowPeople.map((person) => <React.Fragment key={person.id}>
              <div className="flex items-center gap-2 rounded-xl bg-surface p-2"><Avatar name={person.name} size={28} /><div className="min-w-0"><p className="truncate text-xs font-semibold">{person.name}</p><p className="text-2xs text-fg-muted">{Math.round(weekHours(person.id) * 10) / 10}h</p></div></div>
              {days.map((day) => cell(day, live.filter((item) => item.employeeId === person.id && item.date === day).sort((a, b) => a.start.localeCompare(b.start))))}
            </React.Fragment>)}
            {live.some((item) => !item.employeeId) && <>
              <div className="flex items-center gap-2 rounded-xl bg-amber-50 p-2 text-xs font-semibold text-amber-900 dark:bg-amber-400/10 dark:text-amber-200">Open shifts</div>
              {days.map((day) => cell(day, live.filter((item) => !item.employeeId && item.date === day).sort((a, b) => a.start.localeCompare(b.start))))}
            </>}
          </div>
        </div>
      )}
      {pick && data && <AssignDrawer shift={pick} data={data} onClose={() => setPick(null)} onDone={() => { setPick(null); reload(); }} />}
      {creating && <Drawer open onOpenChange={(open) => !open && setCreating(false)}><DrawerContent title="New shift" className="max-w-xl"><div className="overflow-y-auto p-5"><NewShift onDone={() => { setCreating(false); reload(); }} /></div></DrawerContent></Drawer>}
    </Page>
  );
}

function NewShift({ onDone }: { onDone: () => void }) {
  const col = collectionById("shifts")!;
  const dir = useDirectory();
  const [data, setData] = React.useState<Record<string, unknown>>({ kind: "Day" });
  const [site, setSite] = React.useState("");
  const [busy, setBusy] = React.useState(false);
  const [problem, setProblem] = React.useState<string>();
  const save = async () => { setBusy(true); setProblem(undefined); try { await suite("suite.create", { collection: "shifts", data, siteId: site || null }); toast({ title: "Shift created" }); onDone(); } catch (caught) { setProblem(caught instanceof Error ? caught.message : "That could not be saved."); } finally { setBusy(false); } };
  return <div className="grid gap-4"><FieldInput field={{ key: "_s", label: "Site", type: "site", required: true }} value={site} onChange={(value) => setSite(String(value ?? ""))} employees={dir.employees} sites={dir.sites} />{col.fields.map((field) => <FieldInput key={field.key} field={field} value={data[field.key]} onChange={(value) => setData((current) => ({ ...current, [field.key]: value }))} employees={dir.employees} sites={dir.sites} />)}{problem && <p role="alert" className="rounded-md bg-critical-subtle p-3 text-sm text-critical-text">{problem}</p>}<div><Button loading={busy} onClick={save}>Create open shift</Button></div></div>;
}

function AssignDrawer({ shift, data, onClose, onDone }: { shift: Shift; data: RosterData; onClose: () => void; onDone: () => void }) {
  const [choice, setChoice] = React.useState(shift.employeeId ?? "");
  const [conflicts, setConflicts] = React.useState<{ rule: string; message: string; blocking: boolean }[]>([]);
  const [busy, setBusy] = React.useState(false);
  const [problem, setProblem] = React.useState<string>();
  React.useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- clears conflicts when no person is chosen
    if (!choice) { setConflicts([]); return; }
    let live = true;
    suite<typeof conflicts>("workforce.conflicts", { employeeId: choice, data: shift as unknown as Record<string, unknown>, siteId: shift.siteId, shiftId: shift.id }).then((list) => { if (live) setConflicts(list); }).catch(() => undefined);
    return () => { live = false; };
  }, [choice, shift]);
  const blocked = conflicts.some((item) => item.blocking);
  const save = async (force = false) => {
    setBusy(true); setProblem(undefined);
    try { await suite("workforce.assign", { id: shift.id, employeeId: choice || null, version: shift.version, force }); toast({ title: choice ? "Shift assigned" : "Shift unassigned" }); onDone(); }
    catch (caught) { setProblem(caught instanceof Error ? caught.message : "That could not be done."); } finally { setBusy(false); }
  };
  return (
    <Drawer open onOpenChange={(open) => !open && onClose()}>
      <DrawerContent title={`Shift ${shift.reference}`} description={`${shift.date} · ${shift.start}–${shift.end}`} className="max-w-md">
        <div className="grid flex-1 content-start gap-4 overflow-y-auto p-5">
          {data.canManage ? <>
            <Field label="Assign to" htmlFor="assign"><select id="assign" className="h-10 w-full rounded-md border border-border-strong bg-surface px-3 text-sm" value={choice} onChange={(event) => setChoice(event.target.value)}><option value="">Unassigned (open)</option>{data.employees.map((person) => <option key={person.id} value={person.id}>{person.name}</option>)}</select></Field>
            {conflicts.length > 0 && <ul className="grid gap-2" aria-label="Checks">{conflicts.map((item) => <li key={item.message} className={cn("rounded-md p-2 text-sm", item.blocking ? "bg-critical-subtle text-critical-text" : "bg-warning-subtle text-warning-text")}>{item.blocking ? "Cannot assign: " : "Warning: "}{item.message}</li>)}</ul>}
            {problem && <p role="alert" className="text-sm text-critical-text">{problem}</p>}
            <div className="flex gap-2"><Button disabled={blocked} loading={busy} onClick={() => save(conflicts.length > 0)}>{conflicts.length && !blocked ? "Assign anyway and record exception" : "Save"}</Button><Button variant="secondary" onClick={onClose}>Close</Button></div>
          </> : <p className="text-sm text-fg-secondary">{shift.employeeId ? data.employees.find((person) => person.id === shift.employeeId)?.name : "Open shift"}</p>}
        </div>
      </DrawerContent>
    </Drawer>
  );
}

// ---------------------------------------------------------------- compliance matrix
type Matrix = { generatedAt: string; columns: string[]; rows: { employeeId: string; name: string; number: string; status: string; cells: { key: string; label: string; state: "ok" | "expiring" | "expired" | "missing" | "pending"; detail?: string }[] }[] };
const cellStyle = { ok: "bg-success-subtle text-success-subtle-foreground", expiring: "bg-warning-subtle text-warning-subtle-foreground", expired: "bg-critical-subtle text-critical-subtle-foreground", missing: "bg-critical-subtle text-critical-subtle-foreground", pending: "bg-neutral-subtle text-neutral-subtle-foreground" } as const;
const cellLabel = { ok: "Valid", expiring: "Expiring", expired: "Expired", missing: "Missing", pending: "In progress" } as const;

export function ComplianceMatrix({ gapsOnly, title }: { gapsOnly?: boolean; title?: string }) {
  const { data, error, loading } = useLoad<Matrix>(() => suite("compliance.matrix"), "matrix");
  const rows = (data?.rows ?? []).filter((row) => !gapsOnly || row.cells.some((cell) => cell.state !== "ok"));
  return (
    <Page title={title ?? "Compliance matrix"} sub="Every person against every requirement. Records show what has been entered and verified in Vardren. They do not certify anything.">
      {error ? <EmptyState title="The matrix could not be loaded" body={error} /> : loading && !data ? <p className="text-sm text-fg-muted">Loading…</p> : !rows.length ? <EmptyState title={gapsOnly ? "No gaps found" : "No people to show"} body={gapsOnly ? "Everyone has a valid record for every requirement." : "Add employees to see their compliance status."} /> :
        <div className="overflow-x-auto rounded-xl border border-border bg-surface"><table className="w-full min-w-[760px] text-sm"><thead><tr className="border-b border-border text-left text-xs text-fg-muted"><th className="p-3 font-medium">Employee</th>{data!.columns.map((column) => <th key={column} className="p-3 font-medium">{column}</th>)}</tr></thead>
          <tbody>{rows.map((row) => <tr key={row.employeeId} className="border-b border-border last:border-0"><td className="p-3"><div className="font-medium">{row.name}</div><div className="text-xs text-fg-muted">{row.number}{row.status === "onboarding" ? " · onboarding" : ""}</div></td>{row.cells.map((cell) => <td key={cell.key} className="p-2"><span title={cell.detail} className={cn("inline-flex rounded-md px-2 py-1 text-xs font-medium", cellStyle[cell.state])}>{cellLabel[cell.state]}{cell.detail && cell.state !== "ok" ? ` · ${cell.detail}` : ""}</span></td>)}</tr>)}</tbody></table></div>}
    </Page>
  );
}

// ---------------------------------------------------------------- recruitment pipeline
const stages = [["applied", "Applied"], ["screening", "Screening"], ["interview", "Interview"], ["offer", "Offer"], ["vetting", "Vetting"], ["hired", "Hired"]] as const;
export function Pipeline() {
  const [openId, setOpenId] = React.useState<string | null>(null);
  const { data, error, loading, reload } = useLoad<{ rows: Row[] }>(() => suite("suite.list", { collection: "applicants", limit: 500 }), "pipeline");
  const col = collectionById("applicants")!;
  const hire = async (row: Row) => { try { await suite("recruitment.hire", { id: row.id }); toast({ title: "Hired", description: "An employee record was created and onboarding has started." }); reload(); } catch (caught) { toast({ title: "Could not hire", description: caught instanceof Error ? caught.message : undefined, tone: "critical" }); } };
  return (
    <Page title="Recruitment pipeline" sub="Move applicants forward from their record. Hiring creates the employee record, so nothing is typed twice.">
      {error ? <EmptyState title="The pipeline could not be loaded" body={error} /> : loading && !data ? <p className="text-sm text-fg-muted">Loading…</p> :
        <div className="grid gap-2 overflow-x-auto md:grid-cols-3 xl:grid-cols-6">{stages.map(([code, label]) => {
          const list = (data?.rows ?? []).filter((row) => row.status === code);
          return <section key={code} className="grid min-w-48 content-start gap-2 rounded-xl border border-border bg-surface-sunken p-2"><h3 className="flex justify-between px-1 text-xs font-semibold text-fg-secondary">{label}<span className="tabular-nums text-fg-muted">{list.length}</span></h3>
            {list.map((row) => <div key={row.id} className="grid gap-1 rounded-lg border border-border bg-surface p-2 text-sm"><button type="button" className="text-left font-medium hover:underline" onClick={() => setOpenId(row.id)}>{String(row.data.firstName)} {String(row.data.lastName)}</button><span className="text-xs text-fg-muted">{String(row.data.vacancy ?? "") || row.reference}</span>{code === "vetting" && <Button size="sm" onClick={() => hire(row)}>Hire</Button>}</div>)}
          </section>; })}</div>}
      <p className="text-xs text-fg-muted">{col.statuses.length} stages. Applicants who are not progressed or are in the talent pool are listed under Applicants.</p>
      {openId && <RecordDrawerLazy id={openId} onClose={() => setOpenId(null)} onChanged={reload} />}
    </Page>
  );
}

// ---------------------------------------------------------------- sites, labour cost, payroll review
export function Sites({ go }: { go: Go }) {
  const dir = useDirectory();
  return (
    <Page title="Sites" sub="Each site's instructions, risk assessments and emergency procedures are linked from here. Create and edit sites in Administration.">
      {!dir.sites.length ? <EmptyState title="No sites yet" body="Add sites in Administration." /> : <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">{dir.sites.map((site) => <section key={site.id} className="grid gap-3 rounded-xl border border-border bg-surface p-4"><h2 className="font-semibold">{site.name}</h2><div className="flex flex-wrap gap-2"><Button size="sm" variant="secondary" onClick={() => go({ collection: "assignment-instructions" })}>Instructions</Button><Button size="sm" variant="secondary" onClick={() => go({ collection: "risk-assessments" })}>Risk</Button><Button size="sm" variant="secondary" onClick={() => go({ collection: "coverage" })}>Coverage</Button></div></section>)}</div>}
    </Page>
  );
}

export function LabourCosts() {
  const [from, setFrom] = React.useState(() => isoDay(monday(new Date())));
  const [to, setTo] = React.useState(() => isoDay(new Date(Date.parse(isoDay(monday(new Date()))) + 6 * 86_400_000)));
  const { data, error, loading } = useLoad<{ rows: { siteId: string | null; siteName: string; hours: number; cost: number; unratedHours: number }[]; note: string }>(() => suite("workforce.costs", { from, to }), `${from}|${to}`);
  const total = data?.rows.reduce((sum, row) => sum + row.cost, 0) ?? 0;
  return (
    <Page title="Labour costs" sub={data?.note ?? "Estimated from rostered shifts and your pay rates."}>
      <div className="flex flex-wrap gap-3"><Field label="From" htmlFor="lc-from" required><Input id="lc-from" type="date" value={from} onChange={(event) => setFrom(event.target.value)} /></Field><Field label="To" htmlFor="lc-to" required><Input id="lc-to" type="date" value={to} onChange={(event) => setTo(event.target.value)} /></Field></div>
      {error ? <EmptyState title="Costs could not be loaded" body={error} /> : loading && !data ? <p className="text-sm text-fg-muted">Loading…</p> : !data?.rows.length ? <EmptyState title="No rostered shifts in this period" /> :
        <><div className="overflow-x-auto rounded-xl border border-border bg-surface"><table className="w-full text-sm"><thead><tr className="border-b border-border text-left text-xs text-fg-muted"><th className="p-3 font-medium">Site</th><th className="p-3 font-medium">Hours</th><th className="p-3 font-medium">Estimated cost</th><th className="p-3 font-medium">Hours without a rate</th></tr></thead><tbody>{data.rows.map((row) => <tr key={row.siteId ?? "none"} className="border-b border-border last:border-0"><td className="p-3">{row.siteName}</td><td className="p-3 tabular-nums">{row.hours}</td><td className="p-3 tabular-nums">£{row.cost.toFixed(2)}</td><td className={cn("p-3 tabular-nums", row.unratedHours > 0 && "text-warning-text")}>{row.unratedHours}</td></tr>)}</tbody></table></div><p className="text-sm font-medium">Total estimated: £{total.toFixed(2)}</p></>}
    </Page>
  );
}

export function PayrollReview() {
  const { data, error, loading } = useLoad<{ rows: Row[] }>(() => suite("suite.list", { collection: "pay-periods", status: ["approved", "exported"] }), "periods");
  const [busy, setBusy] = React.useState("");
  const download = async (row: Row) => {
    setBusy(row.id);
    try {
      const out = await suite<{ filename: string; csv: string; rows: number; note: string }>("payroll.export", { periodId: row.id });
      const url = URL.createObjectURL(new Blob([out.csv], { type: "text/csv" }));
      const link = document.createElement("a"); link.href = url; link.download = out.filename; link.click(); URL.revokeObjectURL(url);
      toast({ title: "Export ready", description: `${out.rows} employees. ${out.note}` });
    } catch (caught) { toast({ title: "Could not export", description: caught instanceof Error ? caught.message : undefined, tone: "critical" }); } finally { setBusy(""); }
  };
  return (
    <Page title="Payroll review" sub="Approve timesheets and expenses, approve the pay period, then export hours for your payroll provider. Vardren prepares payroll. It does not calculate PAYE, pensions or statutory pay.">
      <div className="grid gap-3 sm:grid-cols-3"><Panel title="1. Timesheets"><p className="text-sm text-fg-secondary">Approve every submitted timesheet. Only approved hours are exported.</p></Panel><Panel title="2. Expenses"><p className="text-sm text-fg-secondary">Approve or reject claims. Only approved claims are exported.</p></Panel><Panel title="3. Approve the period">  <p className="text-sm text-fg-secondary">Move the pay period to Approved, then export below.</p></Panel></div>
      {error ? <EmptyState title="Pay periods could not be loaded" body={error} /> : loading && !data ? <p className="text-sm text-fg-muted">Loading…</p> : !data?.rows.length ? <EmptyState title="No approved pay periods" body="Approve a pay period under Pay periods to export it." /> :
        <div className="grid gap-2">{data.rows.map((row) => <div key={row.id} className="flex items-center justify-between gap-3 rounded-xl border border-border bg-surface p-3"><div><div className="font-medium">{String(row.data.name)}</div><div className="text-xs text-fg-muted">{String(row.data.start)} to {String(row.data.end)} · {row.status}</div></div><Button size="sm" loading={busy === row.id} onClick={() => download(row)}><Download /> Export CSV</Button></div>)}</div>}
    </Page>
  );
}

/** Timesheets, with generation from clocked attendance for a pay period. */
export function Timesheets() {
  const [from, setFrom] = React.useState(() => isoDay(monday(new Date(Date.now() - 7 * 86_400_000))));
  const [to, setTo] = React.useState(() => isoDay(new Date(Date.parse(isoDay(monday(new Date(Date.now() - 7 * 86_400_000)))) + 6 * 86_400_000)));
  const [busy, setBusy] = React.useState(false);
  const [version, setVersion] = React.useState(0);
  const generate = async () => {
    setBusy(true);
    try {
      const out = await suite<{ created: string[]; skipped: number; incomplete: number }>("timesheets.generate", { periodStart: from, periodEnd: to });
      const extra = [out.skipped ? `${out.skipped} already had a timesheet for this period` : "", out.incomplete ? `${out.incomplete} attendance record${out.incomplete === 1 ? " was" : "s were"} incomplete and left out` : ""].filter(Boolean).join(". ");
      toast({ tone: out.created.length ? "success" : "info", title: out.created.length ? `${out.created.length} timesheet${out.created.length === 1 ? "" : "s"} created` : "No new timesheets", description: extra || (out.created.length ? "They are submitted and ready to approve." : "No completed attendance was found in this period.") });
      setVersion((value) => value + 1);
    } catch (caught) { toast({ tone: "critical", title: "Timesheets not created", description: caught instanceof Error ? caught.message : undefined }); } finally { setBusy(false); }
  };
  return (
    <div className="grid">
      <div className="mx-auto w-full max-w-[1600px] px-3 pt-3 sm:px-5 lg:px-8">
        <Panel title="Create timesheets from attendance">
          <p className="text-sm text-fg-secondary">Totals each person&apos;s completed clock-ins for the period, less breaks. Hours above their contracted hours are shown as overtime. People who already have a timesheet for the period are skipped.</p>
          <div className="flex flex-wrap items-end gap-3">
            <Field label="Period start" htmlFor="ts-from" required><Input id="ts-from" type="date" value={from} onChange={(event) => setFrom(event.target.value)} /></Field>
            <Field label="Period end" htmlFor="ts-to" required><Input id="ts-to" type="date" value={to} onChange={(event) => setTo(event.target.value)} /></Field>
            <Button loading={busy} disabled={!from || !to || to < from} onClick={generate}>Create timesheets</Button>
          </div>
        </Panel>
      </div>
      <CollectionView key={version} collection="timesheets" title="Timesheets" />
    </div>
  );
}
