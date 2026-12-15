"use client";
/**
 * Shift folder and end of shift. Pronto keeps every document from the officer's shift in a
 * Shift folder, lets unfinished forms be handed over, warns about unfinished documents at
 * end of shift, and keeps the shift on the device for 30 days.
 */
import * as React from "react";
import { FolderOpen, FilePen, Undo2, Hourglass, CircleCheck, ArrowRightLeft, LogOut, NotebookPen, ChevronRight, Send } from "lucide-react";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Ref, Timestamp } from "@/components/ui/ref";
import { SyncBadge } from "@/components/ui/status";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from "@/components/ui/dialog";
import { toast } from "@/components/ui/toast";
import { dataSource } from "@/services";
import { useVardren, D, type Submission } from "../store";
import { Body, ScreenHeader, SectionTitle } from "./kit";
import { EvidenceCard, useUntaggedBwv, TagDialog } from "../evidence/vault";
import type { Evidence } from "@/services/mock/data/ops";

const stateLabel: Record<Submission["state"], string> = {
  draft: "Draft", returned: "Returned", "awaiting-approval": "Awaiting witness", "handed-over": "Handed over", queued: "Saved on device", submitted: "Submitted",
};

export function ShiftFolder() {
  const s = useVardren();
  const [handover, setHandover] = React.useState<Submission | null>(null);
  const [endOpen, setEndOpen] = React.useState(false);
  const [tagging, setTagging] = React.useState<Evidence | null>(null);
  const untagged = useUntaggedBwv();
  const docs = s.submissions;
  const needs = docs.filter((d) => d.state === "draft" || d.state === "returned");
  const waiting = docs.filter((d) => d.state === "awaiting-approval" || d.state === "handed-over");
  const done = docs.filter((d) => d.state === "submitted" || d.state === "queued");
  const nbToday = s.notebook.length;

  const resume = (d: Submission) => {
    if (d.templateId === "witness-statement" || d.templateId === "officer-statement") return s.nav.push("app", { appId: d.templateId, mode: "new", incident: d.incidentRef ?? "" });
    if (d.templateId === "incident") { const i = s.incidents.find((x) => x.ref === d.ref) ?? s.incidents.find((x) => x.siteId === s.siteId); if (i) return s.nav.push("incident", { id: i.id }); }
    s.nav.push("app", { appId: d.templateId, mode: "new" });
  };

  const witnessResponds = (d: Submission) => {
    s.setSubmissions((xs) => xs.map((x) => (x.id === d.id ? { ...x, state: "submitted", note: `Signed by the witness online at ${new Date().toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" })}. Copied to your notebook.` } : x)));
    s.notify("Witness statement signed", `${d.ref} was signed by the witness and is now locked.`);
    s.log("Signed by witness online", d.ref);
    toast({ tone: "success", title: "Witness signed", description: `${d.ref} is now locked and submitted.` });
  };

  const Row = ({ d }: { d: Submission }) => (
    <li className="grid min-w-0 gap-2 px-3.5 py-3">
      <div className="flex min-w-0 items-start gap-3">
        <span className={cn("mt-0.5 grid size-8 shrink-0 place-items-center rounded-md", d.state === "returned" ? "bg-warning-subtle text-warning-text" : d.state === "draft" ? "bg-neutral-subtle text-fg-secondary" : d.state === "awaiting-approval" || d.state === "handed-over" ? "bg-primary-subtle text-primary" : "bg-success-subtle text-success-text")}>
          {d.state === "returned" ? <Undo2 className="size-4" /> : d.state === "draft" ? <FilePen className="size-4" /> : d.state === "awaiting-approval" ? <Hourglass className="size-4" /> : d.state === "handed-over" ? <ArrowRightLeft className="size-4" /> : <CircleCheck className="size-4" />}
        </span>
        <div className="min-w-0 flex-1">
          <p className="flex flex-wrap items-center gap-x-2 font-mono text-2xs uppercase tracking-wide text-fg-muted"><Ref className="normal-case">{d.ref}</Ref> · <Timestamp iso={d.at} className="text-2xs" /></p>
          <p className="truncate text-sm font-semibold">{d.title}</p>
          {d.note && <p className="text-xs text-fg-secondary">{d.note}</p>}
        </div>
        {d.state === "queued" ? <SyncBadge state="queued" /> : <Badge className="shrink-0" tone={d.state === "returned" ? "warning" : d.state === "submitted" ? "success" : d.state === "draft" ? "outline" : "info"}>{stateLabel[d.state]}</Badge>}
      </div>
      {(d.state === "draft" || d.state === "returned") && (
        <div className="grid grid-cols-2 gap-2 pl-11">
          <Button size="sm" onClick={() => resume(d)}>{d.state === "returned" ? "Correct" : "Resume"}</Button>
          <Button size="sm" variant="secondary" onClick={() => setHandover(d)}><ArrowRightLeft /> Hand over</Button>
        </div>
      )}
      {d.state === "awaiting-approval" && dataSource === "mock" && <div className="pl-11"><Button size="sm" variant="ghost" onClick={() => witnessResponds(d)}>Prototype: witness signs the link</Button></div>}
    </li>
  );

  return (
    <>
      <ScreenHeader title="Shift folder" subtitle={`${s.terms.shift} 07:00–19:00 · 05 Dec 2026 · ${D.me.collar}`} />
      <Body>
        <p className="rounded-md bg-neutral-subtle px-3 py-2 font-mono text-2xs uppercase tracking-wide text-fg-secondary">Kept on this device for 30 days · last sync {s.lastSync}</p>
        <section className="grid min-w-0 gap-2">
          <SectionTitle>Needs action · {needs.length}</SectionTitle>
          {needs.length ? <ul className="min-w-0 divide-y divide-border overflow-hidden rounded-lg border border-warning/50 bg-surface">{needs.map((d) => <Row key={d.id} d={d} />)}</ul> : <p className="text-sm text-fg-muted">Nothing unfinished.</p>}
        </section>
        {untagged.length > 0 && (
          <section className="grid min-w-0 gap-2">
            <SectionTitle>Body-worn video to tag · {untagged.length}</SectionTitle>
            <p className="-mt-1 text-xs text-fg-muted">Recorded on your body-worn camera this {s.terms.shift.toLowerCase()} with no incident ID. Tag it so it is kept and can be found.</p>
            {untagged.map((e) => <EvidenceCard key={e.ref} e={e} onPick={() => setTagging(e)} pickLabel="Tag to incident" />)}
          </section>
        )}
        {waiting.length > 0 && (
          <section className="grid min-w-0 gap-2">
            <SectionTitle>Waiting on someone else · {waiting.length}</SectionTitle>
            <ul className="min-w-0 divide-y divide-border overflow-hidden rounded-lg border border-border bg-surface">{waiting.map((d) => <Row key={d.id} d={d} />)}</ul>
          </section>
        )}
        <section className="grid min-w-0 gap-2">
          <SectionTitle>Submitted this {s.terms.shift.toLowerCase()} · {done.length}</SectionTitle>
          <ul className="min-w-0 divide-y divide-border overflow-hidden rounded-lg border border-border bg-surface">{done.map((d) => <Row key={d.id} d={d} />)}</ul>
        </section>
        <button onClick={() => s.nav.push("notebook")} className="flex items-center gap-3 rounded-lg border border-border bg-surface p-3.5 text-left hover:border-border-strong">
          <NotebookPen className="size-5 text-fg-muted" /><span className="flex-1"><span className="block text-sm font-semibold">Pocket notebook</span><span className="text-xs text-fg-muted">{nbToday} entries this {s.terms.shift.toLowerCase()}</span></span><ChevronRight className="size-4 text-fg-muted" />
        </button>
        <Button size="lg" variant="secondary" onClick={() => setEndOpen(true)} disabled={s.duty === "off-duty"}><LogOut /> {s.duty === "off-duty" ? `${s.terms.shift} ended` : `End ${s.terms.shift.toLowerCase()}`}</Button>
      </Body>
      <HandoverDialog doc={handover} onClose={() => setHandover(null)} />
      <EndShiftDialog open={endOpen} onOpenChange={setEndOpen} />
      <TagDialog e={tagging} onClose={() => setTagging(null)} />
    </>
  );
}

function HandoverDialog({ doc, onClose }: { doc: Submission | null; onClose: () => void }) {
  const s = useVardren();
  const [to, setTo] = React.useState<string | null>(null);
  const colleagues = D.staff.filter((p) => p.siteId === s.siteId && p.id !== D.me.id);
  return (
    <Dialog open={!!doc} onOpenChange={(o) => { if (!o) { onClose(); setTo(null); } }}>
      <DialogContent>
        <DialogHeader><DialogTitle>Hand over {doc?.ref}</DialogTitle><DialogDescription>The document moves to your colleague to finish. Everything you entered and the full history go with it.</DialogDescription></DialogHeader>
        <ul className="grid gap-1.5">
          {colleagues.map((p) => (
            <li key={p.id}><button onClick={() => setTo(p.id)} aria-pressed={to === p.id} className={cn("flex w-full items-center gap-3 rounded-md border px-3 py-2.5 text-left text-sm", to === p.id ? "border-primary bg-primary-subtle" : "border-border hover:border-border-strong")}>
              <span className="flex-1"><span className="block font-medium">{p.name}</span><span className="font-mono text-xs text-fg-muted">{p.collar} · {p.callsign} · {p.zone}</span></span>
            </button></li>
          ))}
        </ul>
        <DialogFooter>
          <Button variant="secondary" onClick={onClose}>Cancel</Button>
          <Button disabled={!to} onClick={() => {
            const p = D.staff.find((x) => x.id === to)!;
            s.setSubmissions((xs) => xs.map((x) => (x.id === doc!.id ? { ...x, state: "handed-over", note: `Handed over to ${p.name} (${p.collar}) at ${new Date().toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" })}.` } : x)));
            s.log(`Handed over to ${p.name}`, doc!.ref);
            toast({ tone: "success", title: "Handed over", description: `${doc!.ref} is now with ${p.name}.` });
            onClose(); setTo(null);
          }}><Send /> Hand over</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export function EndShiftDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (o: boolean) => void }) {
  const s = useVardren();
  const untagged = useUntaggedBwv();
  const queued = s.sync.filter((x) => x.state === "queued").length;
  const end = () => {
    s.setDuty("off-duty");
    s.log(`${s.terms.shift} ended`, D.me.collar);
    onOpenChange(false);
    toast({ title: `${s.terms.shift} ended`, description: "Your shift folder and notebook stay on this device for 30 days." });
    s.nav.reset("home");
  };
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader><DialogTitle>End {s.terms.shift.toLowerCase()}?</DialogTitle><DialogDescription>Check what is still open before you go off duty.</DialogDescription></DialogHeader>
        <ul className="grid gap-1.5 text-sm">
          <li className={cn("flex items-center justify-between rounded-md px-3 py-2", s.unfinished.length ? "bg-warning-subtle text-warning-subtle-foreground" : "bg-success-subtle")}><span>Unfinished documents</span><b className="font-mono">{s.unfinished.length}</b></li>
          {s.unfinished.map((d) => <li key={d.id} className="flex items-center gap-2 px-3 text-xs"><Ref>{d.ref}</Ref><span className="truncate text-fg-secondary">{d.title}</span></li>)}
          <li className={cn("flex items-center justify-between rounded-md px-3 py-2", untagged.length ? "bg-warning-subtle text-warning-subtle-foreground" : "bg-success-subtle")}><span>Untagged body-worn video</span><b className="font-mono">{untagged.length}</b></li>
          <li className={cn("flex items-center justify-between rounded-md px-3 py-2", queued ? "bg-warning-subtle text-warning-subtle-foreground" : "bg-success-subtle")}><span>Waiting to sync</span><b className="font-mono">{queued}</b></li>
          <li className={cn("flex items-center justify-between rounded-md px-3 py-2", s.tasks.some((t) => !t.done) ? "bg-neutral-subtle" : "bg-success-subtle")}><span>Open tasks</span><b className="font-mono">{s.tasks.filter((t) => !t.done).length}</b></li>
        </ul>
        {untagged.length > 0 && <p className="text-xs text-fg-muted">Untagged recordings are deleted after 31 days. Tag them to an incident if they may be evidential.</p>}
        {s.unfinished.length > 0 && <p className="text-xs text-fg-muted">Unfinished documents stay as drafts in your shift folder. Hand them over if someone else needs to finish them today.</p>}
        <DialogFooter>
          {(s.unfinished.length > 0 || untagged.length > 0) && <Button variant="secondary" onClick={() => { onOpenChange(false); if (s.screen.name !== "shift") s.nav.push("shift"); }}><FolderOpen /> Open shift folder</Button>}
          <Button onClick={end}><LogOut /> End {s.terms.shift.toLowerCase()}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
