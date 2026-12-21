"use client";
/**
 * Vardren Records: one record per person, vehicle, location, organisation and item of property, linked to
 * every incident, notebook entry, statement and evidence item it appears in. Modelled on the POLE records
 * in NEC Connect and Niche RMS, adapted for security companies (no custody, charging or court workflows).
 */
import * as React from "react";
import { UsersRound, Car, MapPin, Building2, Package, AlertTriangle, ShieldAlert, Info, Plus, Link2, GitMerge, Search, Flag as FlagIcon, CircleCheck, Undo2, Target, ClipboardCheck, NotebookPen, FileSignature, FolderLock, Ban, Radar, History, PackageCheck } from "lucide-react";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input, Textarea } from "@/components/ui/input";
import { Field } from "@/components/ui/field";
import { Switch } from "@/components/ui/checkbox";
import { Ref, Timestamp } from "@/components/ui/ref";
import { InfoStatusBadge, RestrictionBadge } from "@/components/ui/status";
import { Drawer, DrawerContent } from "@/components/ui/drawer";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from "@/components/ui/dialog";
import { RestrictedState } from "@/components/patterns/states";
import { toast } from "@/components/ui/toast";
import { useVardren, D, R } from "../store";
import type { MasterRecord, MasterKind, Role, Flag } from "@/services/mock/data/records";
import type * as RT from "@/services/mock/data/records";
import { Body, ScreenHeader, SectionTitle, Group, KV, Chips } from "../mobile/kit";

export const kindIcon: Record<MasterKind, React.ElementType> = { person: UsersRound, vehicle: Car, location: MapPin, organisation: Building2, property: Package };
const nowIso = () => new Date().toISOString();
const ROLES_FOR: Record<MasterKind, Role[]> = {
  person: ["Subject", "Complainer", "Witness", "Reporting person", "Staff member", "Owner", "Finder"],
  vehicle: ["Vehicle used", "Owner"],
  location: ["Location of incident"],
  organisation: ["Store", "Client", "Owner"],
  property: ["Item stolen", "Item recovered", "Item found"],
};

/** Restricted records (people and vehicles) need the records.persons capability, like police record-level security. */
export function useCanSee() {
  const s = useVardren();
  return (r: MasterRecord) => r.access === "standard" || s.can("records.persons");
}

const toneCls = { critical: "border-critical/50 bg-critical-subtle text-critical-subtle-foreground", warning: "border-warning/50 bg-warning-subtle text-warning-subtle-foreground", info: "border-primary/40 bg-primary-subtle text-primary-subtle-foreground" } as const;
const toneIcon = { critical: ShieldAlert, warning: AlertTriangle, info: Info } as const;
const liveFlags = (r: MasterRecord) => r.flags.filter((f) => f.until >= "2026-12-05");

export function FlagChips({ r, max = 3 }: { r: MasterRecord; max?: number }) {
  const fs = liveFlags(r);
  if (!fs.length) return null;
  return <span className="flex flex-wrap gap-1">{fs.slice(0, max).map((f) => <Badge key={f.id} tone={f.tone === "critical" ? "critical" : f.tone === "warning" ? "warning" : "info"}>{f.label}</Badge>)}{fs.length > max && <Badge tone="outline">+{fs.length - max}</Badge>}</span>;
}

/** One line for a record anywhere in Vardren, with its warning flags. */
export function RecordRow({ r, role, onClick, right }: { r: MasterRecord; role?: string; onClick?: () => void; right?: React.ReactNode }) {
  const canSee = useCanSee()(r);
  const Icon = kindIcon[r.kind];
  const crit = liveFlags(r).some((f) => f.tone === "critical");
  const Comp: React.ElementType = onClick ? "button" : "div";
  return (
    <Comp onClick={onClick} className={cn("flex w-full min-w-0 items-start gap-3 px-3.5 py-2.5 text-left", onClick && "hover:bg-surface-hover")}>
      <span className={cn("mt-0.5 grid size-9 shrink-0 place-items-center rounded-md bg-neutral-subtle text-fg-secondary", crit && "bg-critical-subtle text-critical-text")}><Icon className="size-[18px]" /></span>
      <span className="grid min-w-0 flex-1 gap-1">
        <span className="flex min-w-0 items-center gap-2"><span className={cn("truncate text-sm font-medium", r.kind === "vehicle" && "font-mono")}>{canSee ? r.title : `Restricted ${R.kindLabel[r.kind].toLowerCase()} record`}</span>{role && <Badge tone="outline" className="shrink-0">{role}</Badge>}</span>
        <span className="truncate font-mono text-2xs text-fg-muted">{r.ref}{canSee ? ` · ${r.subtitle}` : ""}</span>
        <FlagChips r={r} />
      </span>
      {right}
    </Comp>
  );
}

/* ================= Search ================= */

const kindChips: { id: "all" | MasterKind; label: string }[] = [{ id: "all", label: "All" }, { id: "person", label: "People" }, { id: "vehicle", label: "Vehicles" }, { id: "location", label: "Locations" }, { id: "organisation", label: "Organisations" }, { id: "property", label: "Property" }];

export function RecordsSearch() {
  const s = useVardren();
  const p = s.screen.params ?? {};
  const initial = (p.kind as MasterKind | undefined) ?? (p.appId === "persons" ? "person" : p.appId === "vehicles" ? "vehicle" : "all");
  const [kind, setKind] = React.useState<"all" | MasterKind>(initial);
  const [q, setQ] = React.useState("");
  const [fuzzy, setFuzzy] = React.useState(true);
  const [flagged, setFlagged] = React.useState(false);
  const list = s.records
    .filter((r) => !r.mergedInto && (kind === "all" || r.kind === kind))
    .filter((r) => !flagged || liveFlags(r).length)
    .map((r) => ({ r, score: q.trim() ? (fuzzy ? R.matchScore(q, r) : `${r.ref} ${r.title} ${r.subtitle}`.toLowerCase().includes(q.toLowerCase()) ? 2 : 0) : 1 }))
    .filter((x) => x.score > 0)
    .sort((a, b) => b.score - a.score || b.r.involvements.length - a.r.involvements.length);
  return (
    <>
      <ScreenHeader title="Vardren Records" subtitle="One record per person, vehicle, place and item" actions={<Button size="sm" onClick={() => s.nav.push("record-new", { kind: kind === "all" ? "person" : kind, name: q })}><Plus /> New</Button>} />
      <Body>
        <div className="relative"><Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-fg-muted" /><Input value={q} onChange={(e) => setQ(e.target.value)} className="pl-9" placeholder="Name, reg, place, description or ref" aria-label="Search records" /></div>
        <Chips value={kind} onChange={setKind} options={kindChips.map((c) => ({ ...c, count: s.records.filter((r) => !r.mergedInto && (c.id === "all" || r.kind === c.id)).length }))} />
        <div className="flex flex-wrap gap-x-5 gap-y-2 text-sm">
          <label className="flex items-center gap-2"><Switch checked={fuzzy} onCheckedChange={setFuzzy} /> Sounds like</label>
          <label className="flex items-center gap-2"><Switch checked={flagged} onCheckedChange={setFlagged} /> Only flagged</label>
        </div>
        {list.length ? <Group>{list.map(({ r, score }) => <RecordRow key={r.ref} r={r} onClick={() => s.nav.push("record", { ref: r.ref })} right={score === 1 && q.trim() ? <Badge tone="neutral" className="shrink-0">Sounds like</Badge> : undefined} />)}</Group>
          : <p className="text-sm text-fg-muted">No records match. Check the spelling, or create a new record.</p>}
        <button onClick={() => s.nav.push("record-new", { kind: kind === "all" ? "person" : kind, name: q })} className="flex items-center gap-3 rounded-lg border border-dashed border-border-strong p-3 text-left text-sm text-fg-secondary"><Plus className="size-5" /> Not found? Create a new record. Vardren checks for duplicates first.</button>
        {!s.can("records.persons") && <p className="text-xs text-fg-muted">Some people and vehicle records are restricted to retail crime officers and supervisors. You can see that they exist, but not who they are.</p>}
      </Body>
    </>
  );
}

/* ================= Record view ================= */

const eventIcon = { Incident: AlertTriangle, "Notebook entry": NotebookPen, Statement: FileSignature, Evidence: FolderLock, Exclusion: Ban, Intelligence: Radar } as const;

export function RecordView() {
  const s = useVardren();
  const r = s.recordBy(s.screen.params?.ref ?? "");
  const canSee = useCanSee();
  const [flagOpen, setFlagOpen] = React.useState(false);
  const [linkOpen, setLinkOpen] = React.useState(false);
  const [mergeWith, setMergeWith] = React.useState<MasterRecord | null>(null);
  React.useEffect(() => { if (r) s.log("Viewed", r.ref); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  if (!r) return null;
  if (r.mergedInto) return <><ScreenHeader title={r.ref} /><Body><p className="text-sm">This record was merged into <button className="font-mono text-link underline" onClick={() => s.nav.replace("record", { ref: r.mergedInto! })}>{r.mergedInto}</button>.</p></Body></>;
  if (!canSee(r)) return <><ScreenHeader title={r.ref} subtitle={`${R.kindLabel[r.kind]} record`} /><Body><RestrictedState reason="This record is restricted to retail crime officers and supervisors. Your request is logged." onRequest={() => { s.log("Access requested", r.ref); toast({ title: "Access request sent", description: "Your supervisor has been asked to review." }); }} /></Body></>;
  const Icon = kindIcon[r.kind];
  const dups = s.records.filter((x) => x.ref !== r.ref && !x.mergedInto && x.kind === r.kind && R.soundsLike(x.title.split(" ").pop() ?? "") === R.soundsLike(r.title.split(" ").pop() ?? "") && x.title.split(" ")[0].toUpperCase() === r.title.split(" ")[0].toUpperCase());
  const audit = s.audit.filter((a) => a.record === r.ref).slice(0, 6);
  const open = (i: MasterRecord["involvements"][number]) => {
    if (i.recordType === "Incident") { const x = s.incidents.find((y) => y.ref === i.recordRef); if (x) return s.nav.push("incident", { id: x.id }); }
    if (i.recordType === "Notebook entry") { const x = s.notebook.find((y) => y.ref === i.recordRef); if (x) return s.nav.push("notebook-entry", { id: x.id }); }
    if (i.recordType === "Statement") { const x = s.submissions.find((item) => item.ref === i.recordRef); if (x) return s.nav.push("app", { appId:x.templateId, ref:x.ref }); }
    if (i.recordType === "Evidence") { const x = s.evidence.find((y) => y.ref === i.recordRef); if (x) return s.nav.push("evidence-item", { id: x.id }); }
    if (i.recordType === "Exclusion") { const x = D.exclusions.find((y) => y.ref === i.recordRef); if (x) return s.nav.push("exclusion", { id: x.id }); }
    if (i.recordType === "Intelligence") { const x = D.intel.find((y) => y.ref === i.recordRef); if (x) return s.nav.push("intel-detail", { id: x.id }); }
    toast({ title: i.recordRef, description: "This record is archived or held outside the prototype." });
  };
  return (
    <>
      <ScreenHeader title={r.ref} subtitle={`${R.kindLabel[r.kind]} record · viewing is audited`} actions={<Button size="sm" variant="secondary" onClick={() => setLinkOpen(true)}><Link2 /> Link</Button>} />
      <Body>
        {liveFlags(r).map((f) => { const TI = toneIcon[f.tone]; return (
          <div key={f.id} className={cn("flex gap-3 rounded-lg border p-3", toneCls[f.tone])}>
            <TI className="mt-0.5 size-5 shrink-0" /><span className="min-w-0 flex-1"><span className="block font-semibold">{f.label}</span><span className="block text-sm">{f.note}</span><span className="mt-1 block font-mono text-2xs opacity-80">Set by {f.by} · review by {f.until}</span></span>
          </div>); })}
        <div className="flex gap-3"><span className="grid size-14 shrink-0 place-items-center rounded-lg bg-neutral-subtle text-fg-secondary"><Icon className="size-7" /></span><div className="min-w-0"><h2 className={cn("text-lg font-semibold", r.kind === "vehicle" && "font-mono")}>{r.title}</h2><p className="text-sm text-fg-secondary">{r.subtitle}</p><div className="mt-1 flex flex-wrap gap-1"><InfoStatusBadge status={r.info} />{r.access === "restricted" && <RestrictionBadge level="restricted" />}</div></div></div>

        {dups.length > 0 && (
          <div className="grid gap-2 rounded-lg border border-warning/50 bg-warning-subtle/60 p-3 text-sm">
            <p className="flex items-center gap-2 font-semibold"><GitMerge className="size-4" /> Possible duplicate</p>
            {dups.map((d) => <div key={d.ref} className="flex items-center justify-between gap-2"><span className="min-w-0 truncate"><Ref>{d.ref}</Ref> {d.title}</span>{s.can("ops.supervise") ? <Button size="sm" variant="secondary" onClick={() => setMergeWith(d)}>Merge</Button> : <Button size="sm" variant="ghost" onClick={() => { s.log("Possible duplicate reported", `${r.ref} / ${d.ref}`); toast({ title: "Reported to supervisor", description: `${r.ref} and ${d.ref} will be checked and merged if they are the same.` }); }}>Report</Button>}</div>)}
          </div>
        )}

        <Group>{r.fields.map(([k, v]) => <KV key={k} k={k} v={v} />)}<KV k="Source" v={r.source} /><KV k="Review by" v={r.review} mono /></Group>

        {r.kind === "person" && s.can("records.persons") && <Button variant="secondary" onClick={() => s.nav.push("app", { appId:"witness-statement", mode:"new", party:r.ref })}><FileSignature /> Take a witness statement</Button>}
        {r.property && <PropertyPanel r={r} />}

        <section className="grid gap-2">
          <SectionTitle action={<button onClick={() => setFlagOpen(true)} className="inline-flex items-center gap-1 text-sm font-medium text-link"><FlagIcon className="size-4" /> Add flag</button>}>Flags · {liveFlags(r).length}</SectionTitle>
          {!liveFlags(r).length && <p className="text-sm text-fg-muted">No warning flags.</p>}
        </section>

        <section className="grid gap-2">
          <SectionTitle>Involved in · {r.involvements.length}</SectionTitle>
          {r.involvements.length ? <Group>{[...r.involvements].sort((a, b) => b.at.localeCompare(a.at)).map((i, k) => { const EI = eventIcon[i.recordType]; return (
            <button key={k} onClick={() => open(i)} className="flex w-full min-w-0 items-start gap-3 px-3.5 py-2.5 text-left hover:bg-surface-hover">
              <span className="mt-0.5 grid size-8 shrink-0 place-items-center rounded-md bg-neutral-subtle text-fg-secondary"><EI className="size-4" /></span>
              <span className="grid min-w-0 flex-1 gap-0.5"><span className="flex min-w-0 items-center gap-2"><span className="truncate text-sm font-medium">{i.summary}</span><Badge tone="outline" className="shrink-0">{i.role}</Badge></span><span className="truncate font-mono text-2xs text-fg-muted">{i.recordRef} · {i.recordType} · <Timestamp iso={i.at} withDate className="text-2xs" /></span></span>
            </button>); })}</Group> : <p className="text-sm text-fg-muted">Not linked to anything yet.</p>}
        </section>

        {r.associates.length > 0 && (
          <section className="grid gap-2"><SectionTitle>Linked records · {r.associates.length}</SectionTitle>
            <Group>{r.associates.map((a) => { const x = s.recordBy(a.ref); return x ? <RecordRow key={a.ref} r={x} role={a.relation} onClick={() => s.nav.push("record", { ref: x.ref })} /> : null; })}</Group>
          </section>
        )}

        <section className="grid gap-2"><SectionTitle>Audit</SectionTitle>
          <ol className="grid gap-1.5 text-xs">{audit.map((a, i) => <li key={i} className="flex gap-2"><History className="size-3.5 shrink-0 text-fg-muted" /><span className="font-mono text-fg-muted">{new Date(a.at).toISOString().slice(11, 16)}</span><span>{a.who}: {a.action}</span></li>)}<li className="text-fg-muted">Created {r.created.slice(0, 10)} · every view, change and link is logged.</li></ol>
        </section>
      </Body>
      <FlagDialog r={r} open={flagOpen} onOpenChange={setFlagOpen} />
      <LinkDialog r={r} open={linkOpen} onOpenChange={setLinkOpen} />
      <MergeDialog keep={r} drop={mergeWith} onClose={() => setMergeWith(null)} />
    </>
  );
}

function FlagDialog({ r, open, onOpenChange }: { r: MasterRecord; open: boolean; onOpenChange: (o: boolean) => void }) {
  const s = useVardren();
  const [type, setType] = React.useState(R.FLAG_TYPES[0].label);
  const [note, setNote] = React.useState("");
  const [months, setMonths] = React.useState("6");
  const ft = R.FLAG_TYPES.find((f) => f.label === type)!;
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader><DialogTitle>Add a warning flag</DialogTitle><DialogDescription>Flags show to everyone who sees {r.ref}, on every screen. They expire unless someone reviews them.</DialogDescription></DialogHeader>
        <div className="grid gap-1.5">{R.FLAG_TYPES.filter((f) => f.label !== "Excluded").map((f) => <button key={f.label} onClick={() => setType(f.label)} aria-pressed={type === f.label} className={cn("rounded-md border px-3 py-2 text-left text-sm", type === f.label ? "border-primary bg-primary-subtle" : "border-border")}><span className="font-medium">{f.label}</span><span className="block text-xs text-fg-muted">{f.hint}</span></button>)}</div>
        <Field label="Why" required hint="Facts only. Say what happened and when."><Textarea rows={2} value={note} onChange={(e) => setNote(e.target.value)} /></Field>
        <Field label="Review in"><Select value={months} onValueChange={setMonths}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent>{["1", "3", "6", "12"].map((m) => <SelectItem key={m} value={m}>{m} month{m === "1" ? "" : "s"}</SelectItem>)}</SelectContent></Select></Field>
        <DialogFooter>
          <Button variant="secondary" onClick={() => onOpenChange(false)}>Cancel</Button>
          <Button disabled={note.trim().length < 5} onClick={() => {
            const until = new Date(Date.now() + Number(months) * 30 * 864e5).toISOString().slice(0, 10);
            const f: Flag = { id: `f-${Date.now()}`, label: type, tone: ft.tone, note, from: nowIso().slice(0, 10), until, by: D.me.name.replace(/^(\w)\w+ /, "$1. ") };
            s.setRecords((xs) => xs.map((x) => (x.ref === r.ref ? { ...x, flags: [...x.flags, f] } : x)));
            s.log(`Flag added: ${type}`, r.ref, note);
            toast({ tone: "success", title: "Flag added", description: `${type} on ${r.ref} until ${until}.` });
            onOpenChange(false); setNote("");
          }}><FlagIcon /> Add flag</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function LinkDialog({ r, open, onOpenChange }: { r: MasterRecord; open: boolean; onOpenChange: (o: boolean) => void }) {
  const s = useVardren();
  const incs = s.incidents.filter((i) => i.siteId === s.siteId);
  const [inc, setInc] = React.useState<string | null>(null);
  const [role, setRole] = React.useState<Role>(ROLES_FOR[r.kind][0]);
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader><DialogTitle>Link {r.ref} to an incident</DialogTitle><DialogDescription>The record and the incident will each show the other.</DialogDescription></DialogHeader>
        <ul className="grid max-h-56 gap-1.5 overflow-y-auto">{incs.map((i) => <li key={i.id}><button onClick={() => setInc(i.ref)} aria-pressed={inc === i.ref} className={cn("w-full rounded-md border px-3 py-2 text-left text-sm", inc === i.ref ? "border-primary bg-primary-subtle" : "border-border")}><Ref>{i.ref}</Ref><span className="block truncate">{i.title}</span></button></li>)}</ul>
        <Field label="Role"><Select value={role} onValueChange={(v) => setRole(v as Role)}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent>{ROLES_FOR[r.kind].map((x) => <SelectItem key={x} value={x}>{x}</SelectItem>)}</SelectContent></Select></Field>
        <DialogFooter>
          <Button variant="secondary" onClick={() => onOpenChange(false)}>Cancel</Button>
          <Button disabled={!inc} onClick={() => { linkRecord(s, r.ref, inc!, role); onOpenChange(false); }}><Link2 /> Link</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function linkRecord(s: ReturnType<typeof useVardren>, ref: string, eventRef: string, role: Role, recordType: "Incident" | "Notebook entry" = "Incident") {
  const ev = recordType === "Incident" ? s.incidents.find((i) => i.ref === eventRef)?.title : s.notebook.find((n) => n.ref === eventRef)?.text.slice(0, 60);
  s.setRecords((xs) => xs.map((x) => (x.ref === ref ? { ...x, involvements: [...x.involvements, { recordRef: eventRef, recordType, role, at: nowIso(), summary: ev ?? eventRef }] } : x)));
  s.log(`Linked to ${eventRef} as ${role}`, ref);
  const r = s.recordBy(ref);
  const crit = r ? liveFlags(r).filter((f) => f.tone === "critical") : [];
  toast({ tone: crit.length ? "warning" : "success", title: crit.length ? `Linked. Warning: ${crit.map((f) => f.label).join(", ")}` : "Linked", description: `${ref} is linked to ${eventRef} as ${role}.` });
}

function MergeDialog({ keep, drop, onClose }: { keep: MasterRecord; drop: MasterRecord | null; onClose: () => void }) {
  const s = useVardren();
  return (
    <Dialog open={!!drop} onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <DialogHeader><DialogTitle>Merge {drop?.ref} into {keep.ref}?</DialogTitle><DialogDescription>Everything linked to {drop?.ref} moves to {keep.ref}. {drop?.ref} stays as a pointer so old links still work. The merge is logged.</DialogDescription></DialogHeader>
        {drop && <div className="grid gap-2 text-sm"><p><b>Keep:</b> {keep.title} <span className="text-fg-muted">({keep.involvements.length} link{keep.involvements.length === 1 ? "" : "s"})</span></p><p><b>Merge in:</b> {drop.title} <span className="text-fg-muted">({drop.involvements.length} links, {drop.flags.length} flags)</span></p></div>}
        <DialogFooter>
          <Button variant="secondary" onClick={onClose}>Cancel</Button>
          <Button onClick={() => {
            const d = drop!;
            s.setRecords((xs) => xs.map((x) => x.ref === keep.ref ? { ...x, involvements: [...x.involvements, ...d.involvements], flags: [...x.flags, ...d.flags], fields: [...x.fields, ["Also recorded as", d.title] as [string, string]] } : x.ref === d.ref ? { ...x, mergedInto: keep.ref } : x));
            s.log(`Merged ${d.ref} into this record`, keep.ref);
            toast({ tone: "success", title: "Records merged", description: `${d.ref} is now part of ${keep.ref}.` });
            onClose();
          }}><GitMerge /> Merge</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/* ================= Property ================= */

function PropertyPanel({ r }: { r: MasterRecord }) {
  const s = useVardren();
  const p = r.property!;
  const [action, setAction] = React.useState<null | "Returned to owner" | "Handed to police" | "Checked out" | "In store" | "Disposed">(null);
  const [who, setWho] = React.useState("");
  const [signed, setSigned] = React.useState(false);
  const done = p.status === "Returned to owner" || p.status === "Handed to police" || p.status === "Disposed";
  return (
    <section className="grid gap-2">
      <SectionTitle>Property · {p.status}</SectionTitle>
      <Group><KV k="Status" v={<Badge tone={done ? "neutral" : "info"}>{p.status}</Badge>} /><KV k="Stored in" v={p.storage} />{p.seal && <KV k="Seal number" v={p.seal} mono />}</Group>
      <ol className="grid gap-2 rounded-[22px] bg-surface-raised shadow-xs p-3 text-sm">{p.txns.map((t, i) => <li key={i} className="grid gap-0.5"><span>{t.action}</span><span className="font-mono text-2xs text-fg-muted">{new Date(t.at).toISOString().slice(0, 16).replace("T", " ")} · {t.by}{t.signedBy ? ` · signed by ${t.signedBy}` : ""}</span></li>)}</ol>
      {!done && <div className="grid grid-cols-2 gap-2">
        {p.status === "In store" ? <Button variant="secondary" onClick={() => setAction("Checked out")}>Check out</Button> : <Button variant="secondary" onClick={() => setAction("In store")}>Check back in</Button>}
        <Button variant="secondary" onClick={() => setAction("Returned to owner")}>Return to owner</Button>
        <Button variant="secondary" onClick={() => setAction("Handed to police")}>Hand to police</Button>
        <Button variant="ghost" onClick={() => setAction("Disposed")}>Dispose</Button>
      </div>}
      <Dialog open={!!action} onOpenChange={(o) => !o && setAction(null)}>
        <DialogContent>
          <DialogHeader><DialogTitle>{action}</DialogTitle><DialogDescription>Every movement of property is signed for and kept in the record.</DialogDescription></DialogHeader>
          <Field label={action === "Handed to police" ? "Officer and police reference" : action === "Returned to owner" ? "Owner's name and ID seen" : action === "Checked out" ? "Who and why" : "Notes"} required><Input value={who} onChange={(e) => setWho(e.target.value)} /></Field>
          <label className="flex items-center justify-between rounded-md border border-border px-3 py-2 text-sm">Signature taken on this device<Switch checked={signed} onCheckedChange={setSigned} /></label>
          <DialogFooter>
            <Button variant="secondary" onClick={() => setAction(null)}>Cancel</Button>
            <Button disabled={!who || !signed} onClick={() => {
              s.setRecords((xs) => xs.map((x) => (x.ref === r.ref ? { ...x, property: { ...p, status: action!, storage: action === "In store" ? p.storage : action === "Checked out" ? `Checked out to ${who}` : "—", txns: [...p.txns, { at: nowIso(), action: `${action}: ${who}`, by: D.me.name, signedBy: who.split(",")[0] }] } } : x)));
              s.log(`Property ${action!.toLowerCase()}`, r.ref, who);
              toast({ tone: "success", title: "Property updated", description: `${r.ref}: ${action}.` });
              setAction(null); setWho(""); setSigned(false);
            }}><PackageCheck /> Confirm</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </section>
  );
}

export function PropertyStore() {
  const s = useVardren();
  const [st, setSt] = React.useState("Held");
  const items = s.records.filter((r) => r.kind === "property" && !r.mergedInto).filter((r) => st === "All" || (st === "Held" ? r.property?.status === "In store" || r.property?.status === "Checked out" : r.property?.status !== "In store" && r.property?.status !== "Checked out"));
  return (
    <>
      <ScreenHeader title="Property" subtitle="Lost, recovered and seized items" actions={<Button size="sm" onClick={() => s.nav.push("record-new", { kind: "property" })}><Plus /> Book in</Button>} />
      <Body>
        <Chips value={st} onChange={setSt} options={["Held", "Released", "All"].map((x) => ({ id: x, label: x }))} />
        <Group>{items.map((r) => <RecordRow key={r.ref} r={r} role={r.property?.status} onClick={() => s.nav.push("record", { ref: r.ref })} />)}</Group>
        {!items.length && <p className="text-sm text-fg-muted">Nothing here.</p>}
      </Body>
    </>
  );
}

/* ================= New record with duplicate check ================= */

export function RecordNew() {
  const s = useVardren();
  const p = s.screen.params ?? {};
  const [kind, setKind] = React.useState<MasterKind>((p.kind as MasterKind) || "person");
  const [a, setA] = React.useState(p.name ?? "");
  const [b, setB] = React.useState("");
  const [c, setC] = React.useState("");
  const [ptype, setPtype] = React.useState("Lost property");
  const [role, setRole] = React.useState<Role>((p.role as Role) || ROLES_FOR[(p.kind as MasterKind) || "person"][0]);
  const labels: Record<MasterKind, [string, string, string]> = {
    person: ["Full name (or 'Unidentified male')", "Description", "Occupation or reason known"],
    vehicle: ["Registration", "Colour, make and model", "Notes"],
    location: ["Place name", "Address or zone", "Access or hazards"],
    organisation: ["Organisation name", "Type (client, tenant, partner)", "Contact"],
    property: ["What is it", "Where found or recovered", "Stored in"],
  };
  const query = kind === "vehicle" ? a.replace(/\s/g, "") : a;
  const matches = query.trim().length >= 3 ? s.records.filter((r) => r.kind === kind && !r.mergedInto && (R.matchScore(a, r) > 0 || (kind === "vehicle" && r.title.replace(/\s/g, "").toUpperCase() === query.toUpperCase()))) : [];
  const incident = p.incident;
  const use = (r: MasterRecord) => {
    if (incident) { linkRecord(s, r.ref, incident, role, (p.recordType as "Incident" | "Notebook entry") || "Incident"); s.nav.pop(); }
    else s.nav.replace("record", { ref: r.ref });
  };
  const create = () => {
    const n = s.records.filter((r) => r.kind === kind).length + 440;
    const ref = `${R.kindPrefix[kind]}-0${n}`;
    const title = kind === "person" ? a.replace(/(\S+)$/, (m) => (/unidentified/i.test(a) ? m : m.toUpperCase())) : kind === "vehicle" ? a.toUpperCase() : a;
    const rec: MasterRecord = {
      id: `r-${ref.toLowerCase()}`, ref, kind, title, subtitle: kind === "property" ? `${ptype} · ${b}` : b || "No description yet",
      fields: [[labels[kind][0].replace(/ \(.*/, ""), a], [labels[kind][1], b || "—"], ...(c ? [[labels[kind][2], c] as [string, string]] : [])],
      flags: [], involvements: incident ? [{ recordRef: incident, recordType: (p.recordType as "Incident" | "Notebook entry") || "Incident", role, at: nowIso(), summary: s.incidents.find((i) => i.ref === incident)?.title ?? incident }] : [],
      associates: [], info: kind === "person" && /unidentified/i.test(a) ? "observed" : "reported", source: s.site.name || "Vardren", review: new Date(Date.now() + 365 * 864e5).toISOString().slice(0, 10),
      access: kind === "person" && (role === "Subject" || /unidentified/i.test(a)) || kind === "vehicle" ? "restricted" : "standard", created: nowIso(),
      property: kind === "property" ? { status: "In store", storage: c || "Security control room", txns: [{ at: nowIso(), action: `${ptype} booked in: ${b || "location not given"}`, by: D.me.name, signedBy: D.me.name }] } : undefined,
    };
    s.setRecords((xs) => [rec, ...xs]);
    s.log("Record created", ref);
    toast({ tone: "success", title: "Record created", description: `${ref}${incident ? ` and linked to ${incident}` : ""}.` });
    if (incident) s.nav.pop(); else s.nav.replace("record", { ref });
  };
  return (
    <>
      <ScreenHeader title={`New ${R.kindLabel[kind].toLowerCase()} record`} subtitle={incident ? `Will be linked to ${incident}` : "Checked against existing records as you type"} />
      <Body>
        {!incident && <Chips value={kind} onChange={(k) => { setKind(k); setRole(ROLES_FOR[k][0]); }} options={kindChips.filter((x) => x.id !== "all").map((x) => ({ id: x.id as MasterKind, label: x.label }))} />}
        {kind === "property" && <Chips value={ptype} onChange={setPtype} options={["Lost property", "Recovered stolen", "Seized"].map((x) => ({ id: x, label: x }))} />}
        <Field label={labels[kind][0]} required><Input value={a} onChange={(e) => setA(e.target.value)} className={cn(kind === "vehicle" && "font-mono uppercase")} /></Field>
        {matches.length > 0 && (
          <div className="grid gap-2 rounded-lg border border-warning/50 bg-warning-subtle/50 p-3">
            <p className="flex items-center gap-2 text-sm font-semibold"><GitMerge className="size-4" /> {matches.length === 1 ? "This may already exist" : `${matches.length} possible matches`}</p>
            <p className="-mt-1 text-xs text-fg-secondary">Use the existing record so everything about them stays in one place.</p>
            <Group>{matches.map((r) => <RecordRow key={r.ref} r={r} right={<Button size="sm" onClick={() => use(r)}>Use this</Button>} />)}</Group>
          </div>
        )}
        <Field label={labels[kind][1]}><Textarea rows={2} value={b} onChange={(e) => setB(e.target.value)} /></Field>
        <Field label={labels[kind][2]}><Input value={c} onChange={(e) => setC(e.target.value)} /></Field>
        {incident && <Field label="Role in the incident"><Select value={role} onValueChange={(v) => setRole(v as Role)}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent>{ROLES_FOR[kind].map((x) => <SelectItem key={x} value={x}>{x}</SelectItem>)}</SelectContent></Select></Field>}
        <Button size="lg" disabled={a.trim().length < 2} onClick={create}>{matches.length ? "None of these, create new" : "Create record"}</Button>
      </Body>
    </>
  );
}

/* ================= Records on an incident or notebook entry ================= */

export function InvolvedRecords({ eventRef, recordType = "Incident" }: { eventRef: string; recordType?: "Incident" | "Notebook entry" }) {
  const s = useVardren();
  const inv = s.involvedIn(eventRef);
  const [open, setOpen] = React.useState(false);
  const [q, setQ] = React.useState("");
  const [kind, setKind] = React.useState<MasterKind>("person");
  const [role, setRole] = React.useState<Role>("Subject");
  const found = s.records.filter((r) => !r.mergedInto && r.kind === kind && !inv.some((x) => x.record.ref === r.ref)).filter((r) => !q.trim() || R.matchScore(q, r) > 0).slice(0, 8);
  const crit = inv.filter((x) => liveFlags(x.record).some((f) => f.tone === "critical"));
  return (
    <section className="grid min-w-0 gap-2">
      <SectionTitle action={<button onClick={() => setOpen(true)} className="inline-flex items-center gap-1 text-sm font-medium text-link"><Plus className="size-4" /> Add</button>}>People, vehicles, places · {inv.length}</SectionTitle>
      {crit.length > 0 && <p className="flex items-center gap-2 rounded-md bg-critical-subtle px-3 py-2 text-sm text-critical-subtle-foreground"><ShieldAlert className="size-4 shrink-0" /> {crit.length} linked record{crit.length > 1 ? "s have" : " has"} a warning flag. Check before you approach.</p>}
      {inv.length ? <Group>{inv.map(({ record, role }) => <RecordRow key={record.ref + role} r={record} role={role} onClick={() => s.nav.push("record", { ref: record.ref })} />)}</Group>
        : <button onClick={() => setOpen(true)} className="flex items-center gap-3 rounded-lg border border-dashed border-border-strong p-3 text-left text-sm text-fg-secondary"><UsersRound className="size-5" /> Link the people, vehicles, places and property involved</button>}
      <Drawer open={open} onOpenChange={setOpen}>
        <DrawerContent side="bottom" title="Add to this record" description="Search Vardren Records first. Create a new record only if it is not there.">
          <div className="grid max-h-[65vh] gap-3 overflow-y-auto p-5">
            <Chips value={kind} onChange={(k) => { setKind(k); setRole(ROLES_FOR[k][0]); }} options={kindChips.filter((x) => x.id !== "all").map((x) => ({ id: x.id as MasterKind, label: x.label }))} />
            <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search by name, reg, place or ref" aria-label="Search records to link" />
            <Field label="Role"><Select value={role} onValueChange={(v) => setRole(v as Role)}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent>{ROLES_FOR[kind].map((x) => <SelectItem key={x} value={x}>{x}</SelectItem>)}</SelectContent></Select></Field>
            <Group>{found.map((r) => <RecordRow key={r.ref} r={r} right={<Button size="sm" onClick={() => { linkRecord(s, r.ref, eventRef, role, recordType); setOpen(false); setQ(""); }}>Link</Button>} />)}</Group>
            {!found.length && <p className="text-sm text-fg-muted">No match.</p>}
            <Button variant="secondary" onClick={() => { setOpen(false); s.nav.push("record-new", { kind, name: q, incident: eventRef, role, recordType }); }}><Plus /> Create new {R.kindLabel[kind].toLowerCase()} record</Button>
          </div>
        </DrawerContent>
      </Drawer>
    </section>
  );
}

/* ================= Supervisor review ================= */

export function ReviewQueue() {
  const s = useVardren();
  const [returning, setReturning] = React.useState<string | null>(null);
  const [note, setNote] = React.useState("");
  if (!s.can("ops.supervise")) return <><ScreenHeader title="Review queue" /><Body><RestrictedState reason="Only supervisors review and approve records." /></Body></>;
  const awaiting = s.reviews.filter((r) => r.state === "awaiting");
  const decided = s.reviews.filter((r) => r.state !== "awaiting");
  const approve = (id: string) => {
    const rv = s.reviews.find((r) => r.id === id)!;
    const inc = s.incidents.find((i) => i.ref === rv.recordRef);
    const made = rv.recordType === "Incident" ? (R.TRIGGERS[inc?.sub ?? ""] ?? R.TRIGGERS.default) : [];
    s.setReviews((xs) => xs.map((r) => (r.id === id ? { ...r, state: "approved" } : r)));
    if (inc) s.setIncidents((xs) => xs.map((i) => (i.id === inc.id ? { ...i, state: "approved" } : i)));
    if (made.length) s.setTasks((ts) => [...made.map((t, k) => ({ id: `tt-${Date.now()}-${k}`, title: `${t} (${rv.recordRef})`, due: new Date(Date.now() + 4 * 36e5).toISOString(), priority: "routine" as const, done: false, from: "Vardren (on approval)", site: rv.siteId })), ...ts]);
    s.log("Approved", rv.recordRef);
    toast({ tone: "success", title: "Approved", description: made.length ? `${made.length} follow-up tasks were created.` : `${rv.recordRef} is approved.` });
  };
  return (
    <>
      <ScreenHeader title="Review queue" subtitle={`${awaiting.length} waiting for you`} />
      <Body>
        {awaiting.map((rv) => (
          <div key={rv.id} className="grid gap-2 rounded-[22px] bg-surface-raised shadow-xs p-3.5">
            <p className="flex items-center justify-between gap-2"><Ref>{rv.recordRef}</Ref><Badge tone="outline">{rv.recordType}</Badge></p>
            <p className="font-medium">{rv.title}</p>
            <p className="font-mono text-2xs text-fg-muted">Submitted by {rv.by} · <Timestamp iso={rv.submitted} className="text-2xs" /></p>
            <ul className="grid gap-1 text-sm">{rv.checks.map((c) => { const bad = /outstanding|No |not verified|Not yet/i.test(c); return <li key={c} className="flex gap-2">{bad ? <AlertTriangle className="mt-0.5 size-4 shrink-0 text-warning-text" /> : <CircleCheck className="mt-0.5 size-4 shrink-0 text-success-text" />}{c}</li>; })}</ul>
            <div className="grid grid-cols-3 gap-2">
              <Button variant="secondary" onClick={() => { const i = s.incidents.find((x) => x.ref === rv.recordRef); if (i) s.nav.push("incident", { id: i.id }); else toast({ title: rv.recordRef, description: "Opens the record." }); }}>Open</Button>
              <Button variant="secondary" onClick={() => setReturning(rv.id)}><Undo2 /> Return</Button>
              <Button onClick={() => approve(rv.id)}><ClipboardCheck /> Approve</Button>
            </div>
          </div>
        ))}
        {!awaiting.length && <p className="text-sm text-fg-muted">Nothing waiting for review.</p>}
        {decided.length > 0 && <section className="grid gap-2"><SectionTitle>Done this shift</SectionTitle><Group>{decided.map((rv) => <div key={rv.id} className="flex items-center justify-between gap-2 px-3.5 py-2.5 text-sm"><span className="min-w-0 truncate"><Ref>{rv.recordRef}</Ref> {rv.title}</span><Badge tone={rv.state === "approved" ? "success" : "warning"}>{rv.state === "approved" ? "Approved" : "Returned"}</Badge></div>)}</Group></section>}
      </Body>
      <Dialog open={!!returning} onOpenChange={(o) => !o && setReturning(null)}>
        <DialogContent>
          <DialogHeader><DialogTitle>Return to the officer</DialogTitle><DialogDescription>They will see your note in their shift folder.</DialogDescription></DialogHeader>
          <Field label="What needs fixing" required><Textarea rows={3} value={note} onChange={(e) => setNote(e.target.value)} placeholder="e.g. Link the people involved and add the location" /></Field>
          <DialogFooter>
            <Button variant="secondary" onClick={() => setReturning(null)}>Cancel</Button>
            <Button disabled={note.trim().length < 5} onClick={() => { const rv = s.reviews.find((r) => r.id === returning)!; s.setReviews((xs) => xs.map((r) => (r.id === returning ? { ...r, state: "returned", note } : r))); s.log("Returned", rv.recordRef, note); toast({ title: "Returned", description: `${rv.by} has been told what to fix.` }); setReturning(null); setNote(""); }}><Undo2 /> Return</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}

/* ================= Problems ================= */

export function Problems() {
  const s = useVardren();
  return (
    <>
      <ScreenHeader title="Problems" subtitle="Repeat issues with a plan to fix them" />
      <Body>
        {s.problems.map((p) => (
          <button key={p.id} onClick={() => s.nav.push("problem", { id: p.id })} className="grid gap-1.5 rounded-[22px] bg-surface-raised shadow-xs p-3.5 text-left hover:border-border-strong">
            <span className="flex items-center justify-between gap-2"><Ref>{p.ref}</Ref><Badge tone={p.status === "open" ? "warning" : p.status === "monitoring" ? "info" : "neutral"}>{p.status}</Badge></span>
            <span className="font-medium">{p.title}</span>
            <span className="text-sm text-fg-secondary">{p.summary}</span>
            <span className="font-mono text-2xs text-fg-muted">Owner {p.owner} · {p.actions.filter((a) => a.done).length}/{p.actions.length} actions done · review {p.review}</span>
          </button>
        ))}
      </Body>
    </>
  );
}

export function ProblemView() {
  const s = useVardren();
  const p = s.problems.find((x) => x.id === s.screen.params?.id);
  const [txt, setTxt] = React.useState("");
  if (!p) return null;
  const set = (fn: (x: RT.Problem) => RT.Problem) => s.setProblems((xs) => xs.map((x) => (x.id === p.id ? fn(x) : x)));
  return (
    <>
      <ScreenHeader title={p.ref} subtitle={`Problem · owner ${p.owner}`} />
      <Body>
        <div><h2 className="text-lg font-semibold">{p.title}</h2><p className="text-sm text-fg-secondary">{p.summary}</p></div>
        <section className="grid gap-2"><SectionTitle>Objectives</SectionTitle><ul className="grid gap-1.5 text-sm">{p.objectives.map((o) => <li key={o} className="flex gap-2"><Target className="mt-0.5 size-4 shrink-0 text-primary" />{o}</li>)}</ul></section>
        <section className="grid gap-2"><SectionTitle>Actions · {p.actions.filter((a) => a.done).length}/{p.actions.length}</SectionTitle>
          <Group>{p.actions.map((a) => <label key={a.id} className="flex items-start gap-3 px-3.5 py-2.5 text-sm"><input type="checkbox" className="mt-1 size-4 accent-[var(--primary)]" checked={a.done} onChange={() => { set((x) => ({ ...x, actions: x.actions.map((y) => (y.id === a.id ? { ...y, done: !y.done } : y)) })); s.log(a.done ? "Action reopened" : "Action done", p.ref, a.text); }} /><span className={cn("flex-1", a.done && "text-fg-muted line-through")}>{a.text}<span className="block font-mono text-2xs text-fg-muted no-underline">{a.owner} · due {a.due}</span></span></label>)}</Group>
          <div className="flex gap-2"><Input value={txt} onChange={(e) => setTxt(e.target.value)} placeholder="Add an action" aria-label="New action" /><Button disabled={!txt.trim()} onClick={() => { set((x) => ({ ...x, actions: [...x.actions, { id: `a-${Date.now()}`, text: txt, owner: D.me.name, due: new Date(Date.now() + 7 * 864e5).toISOString().slice(0, 10), done: false }] })); setTxt(""); }}><Plus /></Button></div>
        </section>
        <section className="grid gap-2"><SectionTitle>Incidents · {p.incidents.length}</SectionTitle>
          <Group>{p.incidents.map((ref) => { const i = s.incidents.find((x) => x.ref === ref); return <button key={ref} onClick={() => i ? s.nav.push("incident", { id: i.id }) : toast({ title: ref, description: "Archived incident." })} className="flex w-full items-center gap-3 px-3.5 py-2.5 text-left text-sm hover:bg-surface-hover"><AlertTriangle className="size-4 text-fg-muted" /><span className="min-w-0 flex-1 truncate">{i?.title ?? "Archived incident"}</span><Ref>{ref}</Ref></button>; })}</Group>
        </section>
        <section className="grid gap-2"><SectionTitle>People, vehicles, places · {p.links.length}</SectionTitle>
          <Group>{p.links.map((ref) => { const r = s.recordBy(ref); return r ? <RecordRow key={ref} r={r} onClick={() => s.nav.push("record", { ref })} /> : null; })}</Group>
        </section>
      </Body>
    </>
  );
}
