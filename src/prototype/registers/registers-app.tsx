"use client";
import { SavedViews } from "@/components/patterns/saved-views";
import * as React from "react";
import { FileDigit, Link2, Plus } from "lucide-react";
import { cn } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input, Textarea } from "@/components/ui/input";
import { SearchField } from "@/components/ui/search-field";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { toast } from "@/components/ui/toast";
import { services } from "@/services";
import { kindById, registerKinds, registerReadable, registerProblem, type RegisterField, type RegisterKind, type RegisterRecord } from "@/domain/registers";
import { useVardren, D } from "../store";
import { LiveBoard } from "./live-board";
import { FormsPanel } from "./forms-panel";

let pendingTab = "";
/** Lets the app launcher open a specific register tab. Read when the Control or Records section mounts. */
export function requestRegisterTab(tab: string) { pendingTab = tab; if (typeof window !== "undefined") window.dispatchEvent(new CustomEvent("vardren:register-tab", { detail: tab })); }

const when = (iso: string) => new Date(iso).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "Europe/London" });
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const select = "h-11 w-full rounded-md border border-border-strong bg-surface px-3 text-md sm:h-10 sm:text-sm";

function FieldInput({ field, value, onChange, disabled }: { field: RegisterField; value: string; onChange: (value: string) => void; disabled?: boolean }) {
  return (
    <label className="grid gap-1 text-sm font-medium">{field.label}{field.required && <span className="sr-only"> (required)</span>}
      {field.kind === "textarea" ? <Textarea value={value} onChange={(event) => onChange(event.target.value)} disabled={disabled} className="min-h-24" />
        : field.kind === "select" ? <select value={value} onChange={(event) => onChange(event.target.value)} disabled={disabled} className={select}><option value="">Choose…</option>{field.options?.map((option) => <option key={option}>{option}</option>)}</select>
        : <Input type={field.kind === "datetime" ? "datetime-local" : "text"} value={value} onChange={(event) => onChange(event.target.value)} disabled={disabled} />}
      {field.hint && <span className="text-xs font-normal text-fg-muted">{field.hint}</span>}
    </label>
  );
}

async function sha256(file: File) {
  const digest = await crypto.subtle.digest("SHA-256", await file.arrayBuffer());
  return [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, "0")).join("");
}

function RecordDialog({ kind, record, onClose, canWrite, initial }: { kind: RegisterKind; record: RegisterRecord | null; onClose: () => void; canWrite: boolean; initial?: Record<string, string> }) {
  const s = useVardren();
  const creating = !record;
  const locked = Boolean(record && kind.lockedFrom?.includes(record.status));
  const [fields, setFields] = React.useState<Record<string, string>>(record?.fields ?? initial ?? {});
  const [status, setStatus] = React.useState(record?.status ?? kind.statuses[0].code);
  const [note, setNote] = React.useState("");
  const [busy, setBusy] = React.useState(false);
  const [linkTo, setLinkTo] = React.useState("");
  const [links, setLinks] = React.useState<{ from_reference: string; to_reference: string; relation: string }[]>([]);
  React.useEffect(() => { if (record) void services.references.links(record.ref).then(setLinks).catch(() => setLinks([])); }, [record]);
  const set = (key: string, value: string) => setFields((current) => ({ ...current, [key]: value }));
  const clean = () => Object.fromEntries(kind.fields.map((field) => [field.key, fields[field.key] ?? ""]).filter(([, value]) => value !== ""));

  const save = async () => {
    setBusy(true);
    try {
      const by = D.me.name, at = new Date().toISOString();
      if (creating) {
        const ref = await services.references.allocate(kind.prefix);
        const siteId = uuid.test(s.site?.id ?? "") ? s.site.id : undefined;
        const next: RegisterRecord = { ref, kind: kind.id, status, ...(siteId ? { siteId } : {}), createdAt: at, createdBy: D.me.id, fields: clean(), history: [{ at, by, status }] };
        const problem = registerProblem(null, next);
        if (problem) { toast({ tone: "warning", title: "Check the form", description: problem }); return; }
        s.setRegisters((all) => [...all, next]);
        toast({ title: `${kind.label} created`, description: ref });
      } else {
        const changed = status !== record.status;
        const next: RegisterRecord = { ...record, status, fields: locked ? record.fields : clean(), history: changed ? [...record.history, { at, by, status, ...(note.trim() ? { note: note.trim() } : {}) }] : record.history };
        const problem = registerProblem(record, next);
        if (problem) { toast({ tone: "warning", title: "Check the form", description: problem }); return; }
        s.setRegisters((all) => all.map((item) => (item.ref === record.ref ? next : item)));
        toast({ title: "Saved", description: record.ref });
      }
      onClose();
    } catch (error) { toast({ tone: "critical", title: "Could not save", description: error instanceof Error ? error.message : "Retry." }); } finally { setBusy(false); }
  };
  const addLink = async () => {
    if (!record) return;
    try { await services.references.link(record.ref, linkTo.trim()); setLinks(await services.references.links(record.ref)); setLinkTo(""); } catch (error) { toast({ tone: "warning", title: "Link not added", description: error instanceof Error ? error.message : "Check the reference." }); }
  };
  const downloadManifest = async () => {
    const refs = (fields.references ?? "").split(/\s+/).map((item) => item.trim()).filter(Boolean);
    const lines = ["reference,type,status,sha256"];
    for (const ref of refs) {
      const found = s.registers.find((item) => item.ref === ref) ?? s.incidents.find((item) => item.ref === ref);
      if (!found) { lines.push(`${ref},not available to you,,`); continue; }
      const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(JSON.stringify(found)));
      lines.push(`${ref},${"kind" in found ? found.kind : "incident"},${found.status},${[...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, "0")).join("")}`);
    }
    const body = [`# Vardren disclosure manifest ${record?.ref ?? ""}`, `# Recipient: ${(fields.recipient ?? "").replace(/\n/g, " ")}`, `# Generated: ${new Date().toISOString()}`, ...lines].join("\n");
    const url = URL.createObjectURL(new Blob([body], { type: "text/csv" }));
    const link = document.createElement("a"); link.href = url; link.download = `${record?.ref ?? "manifest"}.csv`; link.click(); setTimeout(() => URL.revokeObjectURL(url), 1000);
  };
  const hashFile = async (file?: File) => { if (!file) return; set("sha256", await sha256(file)); toast({ title: "Hash generated", description: `${file.name} was not uploaded. Only its SHA-256 hash was recorded.` }); };

  return (
    <Dialog open onOpenChange={(open) => { if (!open) onClose(); }}>
      <DialogContent className="sm:max-w-2xl">
        <DialogHeader><DialogTitle>{creating ? `New ${kind.label.toLowerCase()}` : record.ref}</DialogTitle><DialogDescription>{kind.note ?? kind.label}</DialogDescription></DialogHeader>
        <div className="grid gap-3">
          {kind.fields.map((field) => <FieldInput key={field.key} field={field} value={fields[field.key] ?? ""} onChange={(value) => set(field.key, value)} disabled={locked || !canWrite} />)}
          {kind.id === "evidence" && canWrite && !locked && <label className="inline-flex w-fit cursor-pointer items-center gap-2 rounded-md border border-border-strong px-3 py-2 text-sm font-semibold hover:bg-surface-hover"><FileDigit className="size-4" />Generate hash from a file<input type="file" hidden onChange={(event) => { void hashFile(event.target.files?.[0]); event.target.value = ""; }} /></label>}
          {kind.id === "disclosure" && record && <Button variant="secondary" className="w-fit" onClick={() => void downloadManifest()}>Download manifest with hashes</Button>}
          <label className="grid gap-1 text-sm font-medium">Status
            <select value={status} onChange={(event) => setStatus(event.target.value)} disabled={!canWrite} className={select}>{kind.statuses.map((item) => <option key={item.code} value={item.code}>{item.code} · {item.label}</option>)}</select></label>
          {!creating && status !== record.status && <Input value={note} onChange={(event) => setNote(event.target.value)} placeholder="Reason or note for this change (optional)" aria-label="Reason for status change" />}
          {locked && <p className="rounded-md bg-warning-subtle p-2.5 text-sm text-warning-subtle-foreground">This record is locked. Its content cannot be edited. You can still change its status.</p>}
        </div>
        {record && (
          <div className="grid gap-3 border-t border-border pt-3">
            <div><h3 className="text-sm font-semibold">History</h3><ul className="mt-1 grid gap-1 text-xs text-fg-secondary">{record.history.map((entry, index) => <li key={index}>{when(entry.at)} · {entry.by} · {kind.statuses.find((item) => item.code === entry.status)?.label ?? entry.status}{entry.note ? ` · ${entry.note}` : ""}</li>)}</ul></div>
            <div className="grid gap-2"><h3 className="flex items-center gap-1.5 text-sm font-semibold"><Link2 className="size-4" />Linked records</h3>
              {links.length ? <ul className="grid gap-1">{links.map((link) => <li key={`${link.from_reference}${link.to_reference}`} className="rounded bg-surface-sunken px-2 py-1 font-mono text-xs">{link.from_reference} → {link.to_reference}</li>)}</ul> : <p className="text-xs text-fg-muted">Nothing linked yet.</p>}
              {canWrite && <div className="flex gap-2"><Input value={linkTo} onChange={(event) => setLinkTo(event.target.value.toUpperCase())} placeholder="INC-OCS-2026-000142" aria-label="Reference to link" /><Button variant="secondary" onClick={() => void addLink()} disabled={!linkTo.trim()}>Link</Button></div>}
            </div>
          </div>
        )}
        <div className="flex justify-end gap-2"><Button variant="secondary" onClick={onClose}>Close</Button>{canWrite && <Button loading={busy} onClick={() => void save()}>{creating ? "Create" : "Save"}</Button>}</div>
      </DialogContent>
    </Dialog>
  );
}

export function RegistersApp({ group }: { group: "control" | "records" }) {
  const s = useVardren();
  const staff = s.can("ops.supervise") || s.can("command");
  const heldCaps = ["ops.core", "ops.supervise", "command", "medical.firstaid", "medical.clinical", "evidence", "security.ops", "records.persons"].filter((cap) => s.can(cap as never));
  const kinds = registerKinds.filter((kind) => kind.group === group && registerReadable(kind, heldCaps, true));
  const [kindId, setKindId] = React.useState(() => { const wanted = pendingTab; pendingTab = ""; if (wanted && (wanted === "forms" || wanted === "board" || kinds.some((item) => item.id === wanted))) return wanted; return group === "control" ? "board" : (kinds[0]?.id ?? ""); });
  React.useEffect(() => { const listen = (event: Event) => { const wanted = (event as CustomEvent<string>).detail; if (wanted === "forms" || wanted === "board" || kinds.some((item) => item.id === wanted)) { pendingTab = ""; setKindId(wanted); } }; window.addEventListener("vardren:register-tab", listen); return () => window.removeEventListener("vardren:register-tab", listen); });
  const [query, setQuery] = React.useState("");
  const [filter, setFilter] = React.useState("");
  const [open, setOpen] = React.useState<{ record: RegisterRecord | null; initial?: Record<string, string> } | null>(null);
  const showBoard = group === "control" && kindId === "board";
  const showForms = group === "records" && kindId === "forms";
  const kind = showBoard || showForms ? kinds[0] : (kindById(kindId) ?? kinds[0]);
  if (!kind) return <div className="p-6 text-sm text-fg-muted">Nothing is available to your role here.</div>;
  const canWrite = !kind.supervisorWrites || staff;
  const needle = query.trim().toLowerCase();
  const rows = s.registers.filter((record) => record.kind === kind.id && (!filter || record.status === filter) && (!needle || `${record.ref} ${Object.values(record.fields).join(" ")}`.toLowerCase().includes(needle)))
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const title = group === "control" ? "Control" : "Records";
  return (
    <div className="mx-auto grid max-w-[1600px] gap-4 px-1 py-2">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div><h1 className="text-[1.75rem] font-medium leading-tight tracking-[-0.03em] sm:text-[2rem]">{title}</h1><p className="text-sm text-fg-secondary">{group === "control" ? "Dispatch, welfare, patrols, briefings and handovers." : "Medical, evidence, statements, cases, exclusions and client requests."}</p></div>
        {group === "control" && <Button variant="critical" onClick={() => { setKindId("emergency"); setOpen({ record: null, initial: { title: `${D.me.name} at ${s.site.name}`, location: s.site.name } }); }}>Raise emergency</Button>}
        {canWrite && !showBoard && !showForms && <Button onClick={() => setOpen({ record: null })}><Plus />New {kind.label.toLowerCase()}</Button>}
      </div>
      <div role="tablist" aria-label={`${title} registers`} className="flex gap-1.5 overflow-x-auto py-0.5">
        {group === "control" && <button type="button" role="tab" aria-selected={showBoard} onClick={() => setKindId("board")} className={cn("h-10 shrink-0 rounded-full px-4 text-sm font-medium", showBoard ? "bg-action text-action-foreground" : "bg-surface-raised text-fg ring-1 ring-border hover:ring-border-strong")}>Live board</button>}
        {kinds.map((item) => <button key={item.id} type="button" role="tab" aria-selected={!showBoard && !showForms && kind.id === item.id} onClick={() => { setKindId(item.id); setFilter(""); }} className={cn("h-10 shrink-0 rounded-full px-4 text-sm font-medium", !showBoard && !showForms && kind.id === item.id ? "bg-action text-action-foreground" : "bg-surface-raised text-fg ring-1 ring-border hover:ring-border-strong")}>{item.plural}<span className="ml-1.5 rounded-full bg-surface-sunken px-1.5 py-0.5 text-2xs text-fg-muted">{s.registers.filter((record) => record.kind === item.id).length}</span></button>)}
        {group === "records" && <button type="button" role="tab" aria-selected={showForms} onClick={() => setKindId("forms")} className={cn("h-10 shrink-0 rounded-full px-4 text-sm font-medium", showForms ? "bg-action text-action-foreground" : "bg-surface-raised text-fg ring-1 ring-border hover:ring-border-strong")}>Forms</button>}
      </div>
      {showForms ? <FormsPanel /> : showBoard ? <LiveBoard records={s.registers} onOpen={(ref, id) => { const found = s.registers.find((item) => item.ref === ref); if (found) { setKindId(id); setOpen({ record: found }); } }} /> : <>
      {kind.note && <p className="rounded-lg bg-primary-subtle p-3 text-sm text-primary-subtle-foreground">{kind.note}</p>}
      <div className="flex flex-wrap gap-2">
        <SearchField value={query} onValueChange={setQuery} placeholder={`Search ${kind.plural.toLowerCase()}`} aria-label="Search" className="min-w-0 flex-1 sm:max-w-sm" />
        <select value={filter} onChange={(event) => setFilter(event.target.value)} aria-label="Filter by status" className={cn(select, "w-auto")}><option value="">All statuses</option>{kind.statuses.map((item) => <option key={item.code} value={item.code}>{item.label}</option>)}</select>
      </div>
      <SavedViews storageKey={`vardren.register-views.${kind.id}`} current={{ query, filter }} onApply={(view) => { setQuery(view.query); setFilter(view.filter); }} isDefault={(view) => !view.query && !view.filter} />
      {rows.length === 0 ? <p className="rounded-xl border border-dashed border-border p-8 text-center text-sm text-fg-muted">No {kind.plural.toLowerCase()} yet.{canWrite ? ` Choose “New ${kind.label.toLowerCase()}” to add the first.` : ""}</p> : (
        <div className="overflow-x-auto rounded-[22px] bg-surface-raised shadow-xs">
          <table className="w-full text-sm">
            <thead><tr className="border-b border-border bg-surface-sunken text-left text-xs font-semibold text-fg-secondary"><th className="h-9 px-3">Reference</th><th className="px-3">{kind.label}</th><th className="px-3">Status</th><th className="px-3">Recorded by</th><th className="px-3">Created</th></tr></thead>
            <tbody>{rows.map((record) => (
              <tr key={record.ref} tabIndex={0} onClick={() => setOpen({ record })} onKeyDown={(event) => { if (event.key === "Enter" || event.key === " ") { event.preventDefault(); setOpen({ record }); } }} className="cursor-pointer border-b border-border last:border-0 hover:bg-surface-hover focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-primary">
                <td className="h-11 px-3"><code className="font-mono text-xs font-semibold text-primary">{record.ref}</code></td>
                <td className="max-w-md truncate px-3 font-medium">{record.fields.title || kind.label}</td>
                <td className="px-3"><Badge tone="info">{kind.statuses.find((item) => item.code === record.status)?.label ?? record.status}</Badge></td>
                <td className="px-3 text-fg-secondary">{record.history[0]?.by}</td>
                <td className="whitespace-nowrap px-3 text-fg-muted">{when(record.createdAt)}</td>
              </tr>
            ))}</tbody>
          </table>
        </div>
      )}
      </>}
      {open && <RecordDialog key={open.record?.ref ?? "new"} kind={kind} record={open.record} initial={open.initial} canWrite={canWrite} onClose={() => setOpen(null)} />}
    </div>
  );
}
