"use client";
import * as React from "react";
import { Plus, History, Lock } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";
import { DataTable, type Column } from "@/components/ui/data-table";
import { Drawer, DrawerContent } from "@/components/ui/drawer";
import { Textarea } from "@/components/ui/input";
import { SearchField } from "@/components/ui/search-field";
import { EmptyState } from "@/components/patterns/states";
import { PillFilter, Widget } from "@/components/ui/widget";
import { toast } from "@/components/ui/toast";
import { collectionById } from "@/config/suite/collections";
import type { Collection } from "@/config/suite/types";
import { FieldInput, formatValue } from "./fields";
import { suite, SuiteError, statusOf, toneBadge, useLoad, type EmployeeLite, type ListResult, type Row } from "./client";
import { useDirectory } from "./directory";
import { takeCreate } from "./intent";

/** Page frame: a large title with its note and actions, then the page's cards. The surrounding canvas and panels come from the company shell. */
export function Page({ title, sub, actions, children }: { title: string; sub?: string; actions?: React.ReactNode; children: React.ReactNode }) {
  return (
    <div className="mx-auto grid w-full max-w-[1600px] gap-4 px-4 py-4 md:px-1 md:py-2">
      <div className="flex flex-wrap items-end justify-between gap-3 px-1"><div className="min-w-0"><h1 className="text-[1.75rem] font-medium leading-tight tracking-[-0.03em] sm:text-[2rem]">{title}</h1>{sub && <p className="mt-1 max-w-3xl text-sm text-fg-secondary">{sub}</p>}</div>{actions && <div className="flex flex-wrap gap-2">{actions}</div>}</div>
      {children}
    </div>
  );
}

export function Panel({ title, action, children, className }: { title: string; action?: React.ReactNode; children: React.ReactNode; className?: string }) {
  return <Widget title={title} actions={action} className={className} bodyClassName="grid content-start gap-3">{children}</Widget>;
}

function Shell({ embedded, title, sub, actions, children }: { embedded?: boolean; title: string; sub?: string; actions?: React.ReactNode; children: React.ReactNode }) {
  if (!embedded) return <Page title={title} sub={sub} actions={actions}>{children}</Page>;
  return <div className="grid grid-cols-[minmax(0,1fr)] gap-3"><div className="flex items-center justify-between gap-2"><h3 className="text-base font-medium">{title}</h3>{actions}</div>{children}</div>;
}

const LAYOUT_KEY = "vardren:list-layout";
const PAGE = 20;
const day = (iso: string) => new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "Europe/London" });

/** Records as a readable list: the title, then reference, person, site and last change, with the status pill on the right. */
function RecordList({ rows, col, onOpen, activeId }: { rows: Row[]; col: Collection; onOpen: (id: string) => void; activeId?: string }) {
  const [shown, setShown] = React.useState(PAGE);
  return (
    <div className="grid gap-3">
      <ul className="divide-y divide-border">
        {rows.slice(0, shown).map((row) => {
          const status = statusOf(col, row.status);
          return (
            <li key={row.id}>
              <button type="button" onClick={() => onOpen(row.id)} aria-current={activeId === row.id ? "true" : undefined}
                className="flex w-full items-center gap-4 rounded-2xl px-2 py-3.5 text-left transition-colors hover:bg-surface-hover aria-[current=true]:bg-surface-hover focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-border-focus">
                <span className="grid min-w-0 flex-1 gap-1">
                  <span className="line-clamp-2 text-[15px] font-medium leading-snug">{row.title || row.reference}</span>
                  <span className="flex flex-wrap gap-x-2 text-sm text-fg-muted"><span className="font-mono text-xs leading-5">{row.reference}</span>{row.employeeName && <span>{row.employeeName}</span>}{row.siteName && <span>{row.siteName}</span>}<span>Updated {day(row.updated_at)}</span></span>
                </span>
                <Badge tone={toneBadge[status.tone]} className="shrink-0">{status.label}</Badge>
              </button>
            </li>);
        })}
      </ul>
      {rows.length > shown && <Button variant="secondary" className="justify-self-center" onClick={() => setShown((value) => value + PAGE)}>Show {Math.min(PAGE, rows.length - shown)} more of {rows.length - shown}</Button>}
    </div>
  );
}

/** The list for one collection, with filters, a create form and the record drawer. Everything else in the suite is built from this. */
export function CollectionView({ collection, statuses, employeeId, siteId, title, embedded }: { collection: string; statuses?: readonly string[]; employeeId?: string; siteId?: string; title?: string; embedded?: boolean }) {
  const col = collectionById(collection);
  const people = useDirectory();
  const [filter, setFilter] = React.useState<string>("");
  const [query, setQuery] = React.useState("");
  const [openId, setOpenId] = React.useState<string | null>(null);
  const [creating, setCreating] = React.useState(false);
  const active = filter ? [filter] : statuses ? [...statuses] : undefined;
  const [layout, setLayout] = React.useState<"list" | "table">("list");
  // eslint-disable-next-line react-hooks/set-state-in-effect -- reads the saved preference after hydration
  React.useEffect(() => { if (window.localStorage.getItem(LAYOUT_KEY) === "table") setLayout("table"); }, []);
  const chooseLayout = (next: "list" | "table") => { setLayout(next); window.localStorage.setItem(LAYOUT_KEY, next); };
  const { data, error, loading, reload } = useLoad<ListResult>(() => suite("suite.list", { collection, status: active, employeeId, siteId, q: query || undefined }), `${collection}|${active?.join(",")}|${employeeId}|${siteId}|${query}`);
  // Opened from "New": start the create form once we know this person may create here.
  React.useEffect(() => {
    if (!data || !takeCreate(collection)) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- opens the form requested from the top bar, once
    if (data.canCreate) setCreating(true); else toast({ title: "You can view these but not create them", description: "Ask an administrator if you need to add one." });
  }, [data, collection]);
  if (!col) return null;
  const columns: Column<Row>[] = [
    { key: "ref", header: "Reference", cell: (row) => <span className="font-mono text-xs text-fg-secondary">{row.reference}</span>, sortValue: (row) => row.reference },
    ...(col.employee ? [{ key: "employee", header: "Employee", cell: (row: Row) => row.employeeName ?? "—", sortValue: (row: Row) => row.employeeName ?? "" }] : []),
    ...(col.site ? [{ key: "site", header: "Site", cell: (row: Row) => row.siteName ?? "—", sortValue: (row: Row) => row.siteName ?? "" }] : []),
    ...(col.columns ?? col.title).map((key) => { const field = col.fields.find((item) => item.key === key)!; return { key, header: field.label, cell: (row: Row) => <span className="line-clamp-2">{formatValue(field, row.data[key], people.employees)}</span>, sortValue: (row: Row) => String(row.data[key] ?? "") }; }),
    { key: "status", header: "Status", cell: (row) => { const status = statusOf(col, row.status); return <Badge tone={toneBadge[status.tone]}>{status.label}</Badge>; }, sortValue: (row) => row.status },
  ];
  return (
    <Shell embedded={embedded} title={title ?? col.plural} sub={col.note} actions={data?.canCreate ? <Button onClick={() => setCreating(true)}><Plus /> New {col.label.toLowerCase()}</Button> : undefined}>
      <Widget className={embedded ? "p-0 shadow-none sm:p-0" : undefined}>
        <div className="mb-3 flex flex-wrap items-center gap-2">
          <div className="w-full sm:w-72"><SearchField value={query} onValueChange={setQuery} placeholder={`Search ${col.plural.toLowerCase()}`} aria-label="Search" /></div>
          {!statuses && <PillFilter label="Status" value={filter} onChange={setFilter} options={[{ value: "", label: "All" }, ...col.statuses.map((status) => ({ value: status.code, label: status.label }))]} />}
          <div className="ml-auto"><PillFilter label="Layout" value={layout} onChange={chooseLayout} options={[{ value: "list", label: "List" }, { value: "table", label: "Table" }]} /></div>
        </div>
        {error ? <EmptyState title="These could not be loaded" body={error} action={<Button variant="secondary" onClick={reload}>Try again</Button>} /> :
          loading && !data ? <p className="py-6 text-sm text-fg-muted">Loading…</p> :
          !data?.rows.length ? <EmptyState title={`No ${col.plural.toLowerCase()} yet`} body={data?.canCreate ? `Create the first ${col.label.toLowerCase()} to get started.` : "Nothing to show here."} action={data?.canCreate ? <Button onClick={() => setCreating(true)}><Plus /> New {col.label.toLowerCase()}</Button> : undefined} /> :
          layout === "table" ? <DataTable columns={columns} rows={data.rows} pageSize={15} onRowClick={(row) => setOpenId(row.id)} activeId={openId ?? undefined} />
          : <RecordList key={`${filter}|${query}`} rows={data.rows} col={col} onOpen={setOpenId} activeId={openId ?? undefined} />}
      </Widget>
      {creating && <RecordForm col={col} employeeId={employeeId} siteId={siteId} onClose={() => setCreating(false)} onSaved={(row) => { setCreating(false); reload(); setOpenId(row.id); }} />}
      {openId && <RecordDrawer id={openId} onClose={() => setOpenId(null)} onChanged={reload} />}
    </Shell>
  );
}

function RecordForm({ col, existing, employeeId, siteId, onClose, onSaved }: { col: Collection; existing?: Row; employeeId?: string; siteId?: string; onClose: () => void; onSaved: (row: Row) => void }) {
  const people = useDirectory();
  const [data, setData] = React.useState<Record<string, unknown>>(() => existing?.data ?? {});
  const [employee, setEmployee] = React.useState<string>(existing?.employee_id ?? employeeId ?? "");
  const [site, setSite] = React.useState<string>(existing?.site_id ?? siteId ?? "");
  const [busy, setBusy] = React.useState(false);
  const [problem, setProblem] = React.useState<string>();
  const self = people.me && !people.canPick;
  const save = async () => {
    setBusy(true); setProblem(undefined);
    try {
      const body = { data, employeeId: self ? people.me!.id : employee || null, siteId: site || null };
      const row = existing ? await suite<Row>("suite.update", { id: existing.id, version: existing.version, ...body }) : await suite<Row>("suite.create", { collection: col.id, ...body });
      toast({ title: existing ? "Saved" : `${col.label} created`, description: row.reference });
      onSaved(row);
    } catch (error) { setProblem(error instanceof Error ? error.message : "That could not be saved."); } finally { setBusy(false); }
  };
  return (
    <Drawer open onOpenChange={(open) => !open && onClose()}>
      <DrawerContent title={existing ? `Edit ${col.label.toLowerCase()}` : `New ${col.label.toLowerCase()}`} description={col.note} className="max-w-xl">
        <div className="grid flex-1 content-start gap-4 overflow-y-auto p-5">
          {col.employee && !self && <FieldInput field={{ key: "_employee", label: "Employee", type: "employee", required: col.employee === "required" }} value={employee} onChange={(value) => setEmployee(String(value ?? ""))} employees={people.employees} sites={people.sites} />}
          {col.site && <FieldInput field={{ key: "_site", label: "Site", type: "site", required: col.site === "required" }} value={site} onChange={(value) => setSite(String(value ?? ""))} employees={people.employees} sites={people.sites} />}
          {col.fields.map((field) => <FieldInput key={field.key} field={field} value={data[field.key]} onChange={(value) => setData((current) => ({ ...current, [field.key]: value }))} employees={people.employees} sites={people.sites} />)}
          {problem && <p role="alert" className="rounded-md bg-critical-subtle p-3 text-sm text-critical-text">{problem}</p>}
        </div>
        <div className="flex justify-end gap-2 border-t border-border p-4"><Button variant="secondary" onClick={onClose}>Cancel</Button><Button loading={busy} onClick={save}>Save</Button></div>
      </DrawerContent>
    </Drawer>
  );
}

export function RecordDrawer({ id, onClose, onChanged }: { id: string; onClose: () => void; onChanged: () => void }) {
  const people = useDirectory();
  const { data: row, error, reload } = useLoad<Row>(() => suite("suite.get", { id }), id);
  const [editing, setEditing] = React.useState(false);
  const [note, setNote] = React.useState("");
  const [busy, setBusy] = React.useState(false);
  const [problem, setProblem] = React.useState<string>();
  const col = row ? collectionById(row.collection) : undefined;
  const move = async (to: string, needsNote: boolean) => {
    if (needsNote && !note.trim()) { setProblem("Add a reason first."); return; }
    setBusy(true); setProblem(undefined);
    try { await suite("suite.transition", { id, to, version: row?.version, note: note.trim() || undefined }); setNote(""); reload(); onChanged(); }
    catch (caught) { setProblem(caught instanceof SuiteError ? caught.message : "That could not be done."); } finally { setBusy(false); }
  };
  const status = row && col ? statusOf(col, row.status) : undefined;
  const moves = row && col ? (col.transitions ?? []).filter((item) => item.from.includes(row.status)) : [];
  return (
    <Drawer open onOpenChange={(open) => !open && onClose()}>
      <DrawerContent title={row && col ? `${col.label} ${row.reference}` : "Record"} description={row?.title} className="max-w-xl">
        <div className="grid flex-1 content-start gap-5 overflow-y-auto p-5">
          {error && <p role="alert" className="text-sm text-critical-text">{error}</p>}
          {!row && !error && <p className="text-sm text-fg-muted">Loading…</p>}
          {row && col && status && <>
            <div className="flex flex-wrap items-center gap-2 rounded-2xl bg-surface-sunken p-3"><Badge tone={toneBadge[status.tone]}>{status.label}</Badge>{col.locked?.includes(row.status) && <span className="inline-flex items-center gap-1 text-xs text-fg-muted"><Lock className="size-3" /> Locked</span>}{row.employeeName && <span className="text-sm text-fg-secondary">{row.employeeName}</span>}{row.siteName && <span className="text-sm text-fg-secondary">· {row.siteName}</span>}</div>
            <dl className="grid gap-x-4 gap-y-4 sm:grid-cols-2">{col.fields.map((field) => <div key={field.key} className={cn("grid content-start gap-1", field.type === "longtext" && "sm:col-span-2")}><dt className="text-xs font-medium text-fg-muted">{field.label}</dt><dd className="whitespace-pre-wrap text-[15px]">{formatValue(field, row.data[field.key], people.employees)}</dd></div>)}</dl>
            {moves.length > 0 && <div className="grid gap-3 rounded-[22px] bg-tint-amber p-4 text-black">
              <p className="text-sm font-semibold">Next step</p>
              {moves.some((item) => item.note) && <Textarea value={note} onChange={(event) => setNote(event.target.value)} placeholder="Reason or note (required for some steps)" className="min-h-16" />}
              <div className="flex flex-wrap gap-2">{moves.map((item) => <Button key={item.to + item.label} size="sm" variant={item.to === moves[0].to ? "primary" : "secondary"} loading={busy} onClick={() => move(item.to, !!item.note)}>{item.label}</Button>)}</div>
            </div>}
            {problem && <p role="alert" className="rounded-md bg-critical-subtle p-3 text-sm text-critical-text">{problem}</p>}
            {row.canWrite && <div><Button variant="secondary" size="sm" onClick={() => setEditing(true)}>Edit</Button></div>}
            <details className="rounded-[22px] bg-surface-sunken p-4"><summary className="flex cursor-pointer items-center gap-2 text-sm font-medium"><History className="size-4" /> History ({row.history?.length ?? 0})</summary>
              <ol className="mt-3 grid gap-3 border-l-2 border-border pl-4">{row.history?.map((entry) => <li key={entry.version} className="relative grid gap-0.5 text-sm before:absolute before:-left-[1.3rem] before:top-1.5 before:size-2 before:rounded-full before:bg-fg"><span className="font-medium">Version {entry.version} · {statusOf(col, entry.status).label}</span><span className="text-xs text-fg-muted">{new Date(entry.changed_at).toLocaleString("en-GB")}{entry.note ? ` · ${entry.note}` : ""}</span></li>)}</ol>
            </details>
          </>}
        </div>
      </DrawerContent>
      {editing && row && col && <RecordForm col={col} existing={row} onClose={() => setEditing(false)} onSaved={() => { setEditing(false); reload(); onChanged(); }} />}
    </Drawer>
  );
}
export type { EmployeeLite };
