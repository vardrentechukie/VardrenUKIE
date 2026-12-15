"use client";
/**
 * Vardren Evidence: Vardren's own digital evidence management.
 * Body-worn video, CCTV, photos and documents are stored in Vardren, hashed on upload and never
 * altered. Items are tagged to incidents with categories that set retention. Redaction makes
 * working copies. Sharing with police is a time-limited secure link. Every view, change and
 * share is added to the item's chain of custody.
 */
import { downloadRecordPdf, recordText } from "../documents/record-pdf";
import * as React from "react";
import { loadRemoteVideo } from "./remote-video";
import { RedactionDialog } from "./redaction-dialog";
import { Video, Image as ImageIcon, FileText, Mic, Film, Link2, Unlink, Tag, Play, Pause, ShieldCheck, Share2, EyeOff, Download, History, Plus, Send, Camera, Upload, Clock, Ban, Search, Receipt, CircleCheck } from "lucide-react";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Field } from "@/components/ui/field";
import { Switch } from "@/components/ui/checkbox";
import { Ref, Timestamp } from "@/components/ui/ref";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Timeline } from "@/components/patterns/timeline";
import { EvidencePreview } from "@/components/patterns/evidence-preview";
import { FileUpload } from "@/components/patterns/file-upload";
import { Drawer, DrawerContent } from "@/components/ui/drawer";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from "@/components/ui/dialog";
import { toast } from "@/components/ui/toast";
import { services, dataSource } from "@/services";
import type { Evidence } from "@/services/mock/data/ops";
import { useVardren, D, type EvidenceLink } from "../store";
import { Body, ScreenHeader, SectionTitle, Group, KV, Chips } from "../mobile/kit";

const typeIcon = { bwv: Video, cctv: Film, photo: ImageIcon, audio: Mic, document: FileText, receipt: Receipt, statement: FileText, external: Link2 } as const;
const typeLabel = { bwv: "Body-worn video", cctv: "CCTV", photo: "Photograph", audio: "Audio", document: "Document", receipt: "Receipt", statement: "Statement", external: "External reference" } as const;
export const CATEGORIES = ["Evidential", "Non-evidential", "Theft", "Assault", "Use of force", "Public order", "Property", "Medical", "Third-party CCTV"];
const retentionFor = (cats: string[]) => (cats.includes("Evidential") ? "Until case closed + 6 years" : cats.length ? "13 months" : "Untagged: deleted after 31 days");

/** Compact evidence row used wherever evidence is linked. */
export function EvidenceCard({ e, onUnlink, onPick, pickLabel, linkedAt }: { e: Evidence; onUnlink?: () => void; onPick?: () => void; pickLabel?: string; linkedAt?: EvidenceLink }) {
  const s = useVardren();
  const Icon = typeIcon[e.kind];
  const pending = e.status === "On camera" || e.status === "Awaiting upload";
  return (
    <div className="grid min-w-0 gap-2 rounded-lg border border-border bg-surface p-3">
      <div className="flex min-w-0 items-start gap-3">
        <span className="grid size-10 shrink-0 place-items-center rounded-md bg-brand text-white dark:bg-primary"><Icon className="size-5" /></span>
        <div className="min-w-0 flex-1">
          <p className="font-mono text-2xs uppercase tracking-wide text-fg-muted">{e.ref} · {typeLabel[e.kind]}{e.copy === "working" ? " · working copy" : ""}</p>
          <p className="truncate text-sm font-semibold">{e.title}</p>
          <p className="text-xs text-fg-secondary">{e.recordedOn && <>Recorded <Timestamp iso={e.recordedOn} withDate className="text-xs" /></>}{e.duration && <> · <span className="font-mono">{e.duration}</span></>}{e.owner && <> · {e.owner}</>}</p>
        </div>
        <Badge className="shrink-0" tone={pending ? "warning" : "success"}>{e.status ?? "Stored"}</Badge>
      </div>
      <div className="flex flex-wrap items-center gap-1.5 text-xs">
        <span className={cn("rounded px-1.5 py-0.5 font-mono", e.incident ? "bg-neutral-subtle" : "bg-warning-subtle text-warning-subtle-foreground")}>{e.incident || "Not tagged"}</span>
        {(e.categories ?? []).map((c) => <Badge key={c} tone="outline">{c}</Badge>)}
        {e.origin === "Public upload link" && <Badge tone="info">Public upload</Badge>}
      </div>
      {linkedAt && <p className="text-2xs text-fg-muted">Linked by {linkedAt.by} · <Timestamp iso={linkedAt.at} className="text-2xs" />{linkedAt.exhibit && <> · {linkedAt.exhibit}</>}</p>}
      <div className="flex flex-wrap gap-2">
        {onPick && <Button size="sm" onClick={onPick} disabled={pending}><Link2 /> {pickLabel ?? "Link"}</Button>}
        <Button size="sm" variant="secondary" onClick={() => s.nav.push("evidence-item", { id: e.id })} disabled={pending}><Play /> View</Button>
        {onUnlink && <Button size="sm" variant="ghost" onClick={onUnlink}><Unlink /> Unlink</Button>}
      </div>
      {e.status === "On camera" && <p className="text-xs text-warning-text">Still on the camera. It uploads when the camera is docked or back on 4G.</p>}
      {e.status === "Awaiting upload" && <p className="text-xs text-warning-text">Secure upload link sent. Waiting for the file.</p>}
    </div>
  );
}

/** Tag an item to an incident: sets categories and retention, and records it in the chain of custody. */
export function useTagEvidence() {
  const s = useVardren();
  return async (e: Evidence, incident: string, categories: string[]) => {
    await services.evidence.tag(e.ref, { incident, categories });
    s.setEvidence((xs) => xs.map((x) => (x.ref === e.ref ? { ...x, incident, categories, retention: retentionFor(categories) } : x)));
    s.custody(e.ref, `Tagged to ${incident}, category ${categories.join(", ")}`);
    s.log(`Evidence ${e.ref} tagged`, incident);
    return { ...e, incident, categories, retention: retentionFor(categories) };
  };
}

/** Picker: the officer's recent evidence and camera uploads, items on the incident, or find by reference. */
export function EvidencePicker({ open, onOpenChange, incidentRef, exclude = [], onPick, title = "Link evidence" }: { open: boolean; onOpenChange: (o: boolean) => void; incidentRef?: string; exclude?: string[]; onPick: (e: Evidence) => void; title?: string }) {
  const s = useVardren();
  const tag = useTagEvidence();
  const [q, setQ] = React.useState("");
  const [cat, setCat] = React.useState("All");
  const items = s.evidence
    .filter((e) => e.owner === D.me.name || e.origin === "Public upload link" || (incidentRef && e.incident === incidentRef))
    .filter((e) => !exclude.includes(e.ref))
    .filter((e) => cat === "All" || (cat === "This incident" ? e.incident === incidentRef : cat === "Untagged" ? !e.incident : typeLabel[e.kind] === cat))
    .filter((e) => !q.trim() || `${e.ref} ${e.title}`.toLowerCase().includes(q.toLowerCase()))
    .sort((a, b) => Number(b.incident === incidentRef) - Number(a.incident === incidentRef) || (b.recordedOn ?? "").localeCompare(a.recordedOn ?? ""));
  const pick = async (e: Evidence) => {
    const out = incidentRef && !e.incident ? await tag(e, incidentRef, ["Evidential"]) : e;
    if (incidentRef && !e.incident) toast({ title: "Tagged", description: `${e.ref} is now tagged to ${incidentRef} (Evidential).` });
    onPick(out); onOpenChange(false); setQ("");
  };
  return (
    <Drawer open={open} onOpenChange={onOpenChange}>
      <DrawerContent side="bottom" title={title} description={incidentRef ? `Untagged items are tagged to ${incidentRef} when you link them.` : "Items stay in Vardren Evidence. Linking records the reference."}>
        <div className="grid max-h-[65vh] gap-3 overflow-y-auto p-5">
          <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search by EVD reference or title" aria-label="Search evidence" />
          <Chips value={cat} onChange={setCat} options={["All", ...(incidentRef ? ["This incident"] : []), "Untagged", "Body-worn video", "CCTV", "Photograph"].map((c) => ({ id: c, label: c }))} />
          {items.length ? items.map((e) => <EvidenceCard key={e.ref} e={e} onPick={() => pick(e)} pickLabel={incidentRef && !e.incident ? "Tag and link" : "Link"} />) : <p className="text-sm text-fg-muted">No matching evidence.</p>}
          <Button variant="secondary" onClick={() => { onOpenChange(false); s.nav.push("evidence-new", incidentRef ? { incident: incidentRef } : undefined); }}><Camera /> Capture or upload new evidence</Button>
        </div>
      </DrawerContent>
    </Drawer>
  );
}

/** Evidence on an incident (by tag) or linked to a notebook entry. */
export function EvidenceLinks({ recordRef, recordType, incidentRef }: { recordRef: string; recordType: "Incident" | "Notebook entry"; incidentRef?: string }) {
  const s = useVardren();
  const [open, setOpen] = React.useState(false);
  const [reqOpen, setReqOpen] = React.useState(false);
  const isInc = recordType === "Incident";
  const links = isInc ? [] : s.evidenceLinks.filter((l) => l.recordRef === recordRef);
  const items = isInc ? s.evidence.filter((e) => e.incident === recordRef) : links.map((l) => s.evidence.find((e) => e.ref === l.ref)).filter(Boolean) as Evidence[];
  const link = (e: Evidence) => {
    if (!isInc) s.setEvidenceLinks((ls) => [...ls, { ref: e.ref, recordRef, recordType, at: new Date().toISOString(), by: D.me.name }]);
    s.custody(e.ref, `Linked to ${recordType.toLowerCase()} ${recordRef}`);
    toast({ tone: "success", title: "Evidence linked", description: `${e.ref} is linked to ${recordRef}.` });
  };
  return (
    <section className="grid min-w-0 gap-2">
      <SectionTitle action={<button onClick={() => setOpen(true)} className="inline-flex items-center gap-1 text-sm font-medium text-link"><Link2 className="size-4" /> Link</button>}>Evidence · {items.length}</SectionTitle>
      {items.length === 0 && <button onClick={() => setOpen(true)} className="flex items-center gap-3 rounded-lg border border-dashed border-border-strong p-3 text-left text-sm text-fg-secondary"><Tag className="size-5" /> Link body-worn video, photos or CCTV from Vardren Evidence</button>}
      {items.map((e) => { const l = links.find((x) => x.ref === e.ref); return <EvidenceCard key={e.ref} e={e} linkedAt={l} onUnlink={isInc ? undefined : () => { s.setEvidenceLinks((ls) => ls.filter((x) => x !== l)); s.custody(e.ref, `Unlinked from ${recordRef}`); toast({ title: "Unlinked", description: "The evidence itself is unchanged." }); }} />; })}
      {isInc && <Button variant="secondary" onClick={() => setReqOpen(true)}><Send /> Request footage from a store or witness</Button>}
      <EvidencePicker open={open} onOpenChange={setOpen} incidentRef={incidentRef} exclude={items.map((e) => e.ref)} onPick={link} />
      {isInc && <RequestUploadDialog open={reqOpen} onOpenChange={setReqOpen} incidentRef={recordRef} />}
    </section>
  );
}

/** Secure upload link so a store, venue or member of the public can send CCTV or phone footage straight into Vardren. */
function RequestUploadDialog({ open, onOpenChange, incidentRef }: { open: boolean; onOpenChange: (o: boolean) => void; incidentRef: string }) {
  const s = useVardren();
  const [who, setWho] = React.useState("");
  const [contact, setContact] = React.useState("");
  const [what, setWhat] = React.useState("");
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader><DialogTitle>Request footage</DialogTitle><DialogDescription>Sends a secure upload link. Files go straight into Vardren Evidence, hashed on arrival and tagged to {incidentRef}. The link expires after 7 days.</DialogDescription></DialogHeader>
        <Field label="Who" required><Input value={who} onChange={(e) => setWho(e.target.value)} placeholder="e.g. Manager, Unit 9" /></Field>
        <Field label="Mobile or email" required><Input value={contact} onChange={(e) => setContact(e.target.value)} placeholder="07… or name@example.com" /></Field>
        <Field label="What to send" hint="Shown to them on the upload page."><Input value={what} onChange={(e) => setWhat(e.target.value)} placeholder="e.g. Till camera, 13:50 to 14:15" /></Field>
        <DialogFooter>
          <Button variant="secondary" onClick={() => onOpenChange(false)}>Cancel</Button>
          <Button disabled={!who || !contact} onClick={() => {
            const n = s.evidence.length + 100;
            const ref = `EVD-${s.site.code}-0${n}`;
            const at = new Date().toISOString();
            s.setEvidence((xs) => [...xs, { id: ref, ref, kind: "cctv", title: what ? `${what} (${who})` : `Footage from ${who}`, copy: "original", incident: incidentRef, size: "—", disclosure: "not-disclosed", recordedOn: at, owner: who, categories: ["Evidential", "Third-party CCTV"], retention: retentionFor(["Evidential"]), status: "Awaiting upload", origin: "Public upload link", shares: [], custody: [{ at, who: D.me.name, action: `Secure upload link sent to ${who}` }] }]);
            s.log("Upload link sent", ref);
            toast({ tone: "success", title: "Upload link sent", description: `${who} can upload until ${new Date(Date.now() + 7 * 864e5).toLocaleDateString("en-GB")}.` });
            onOpenChange(false); setWho(""); setContact(""); setWhat("");
          }}><Send /> Send link</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/** Body-worn video recorded this shift that has not been tagged yet. */
export function useUntaggedBwv() {
  const s = useVardren();
  return s.evidence.filter((e) => e.owner === D.me.name && e.kind === "bwv" && !e.incident);
}

/** Tag dialog: pick incident and categories. Used from the shift folder and the viewer. */
export function TagDialog({ e, onClose }: { e: Evidence | null; onClose: () => void }) {
  const s = useVardren();
  const tag = useTagEvidence();
  const incs = s.incidents.filter((i) => i.siteId === s.siteId && i.status !== "closed");
  const [inc, setInc] = React.useState<string | null>(null);
  const [cats, setCats] = React.useState<string[]>(["Evidential"]);
  const close = () => { onClose(); setInc(null); setCats(["Evidential"]); };
  return (
    <Dialog open={!!e} onOpenChange={(o) => !o && close()}>
      <DialogContent>
        <DialogHeader><DialogTitle>Tag {e?.ref}</DialogTitle><DialogDescription>Tagging links the recording to the incident and sets how long it is kept.</DialogDescription></DialogHeader>
        <ul className="grid gap-1.5">{incs.map((i) => <li key={i.id}><button onClick={() => setInc(i.ref)} aria-pressed={inc === i.ref} className={cn("w-full rounded-md border px-3 py-2 text-left text-sm", inc === i.ref ? "border-primary bg-primary-subtle" : "border-border")}><Ref>{i.ref}</Ref><span className="block truncate">{i.title}</span></button></li>)}</ul>
        <div className="flex flex-wrap gap-1.5">{CATEGORIES.map((c) => { const on = cats.includes(c); return <button key={c} onClick={() => setCats(on ? cats.filter((x) => x !== c) : [...cats, c])} aria-pressed={on} className={cn("min-h-9 rounded-md border px-2.5 text-sm", on ? "border-primary bg-primary-subtle" : "border-border")}>{c}</button>; })}</div>
        <p className="text-xs text-fg-muted">Kept: {retentionFor(cats)}</p>
        <DialogFooter>
          <Button variant="secondary" onClick={close}>Cancel</Button>
          <Button disabled={!inc || !cats.length} onClick={async () => { await tag(e!, inc!, cats); toast({ tone: "success", title: "Tagged", description: `${e!.ref} is tagged to ${inc}.` }); close(); }}><Tag /> Tag</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/* ================= Screens ================= */

export function EvidenceList() {
  const s = useVardren();
  const [cat, setCat] = React.useState("Mine");
  const [q, setQ] = React.useState("");
  const list = s.evidence
    .filter((e) => cat === "All" || (cat === "Mine" ? e.owner === D.me.name : cat === "Untagged" ? !e.incident : cat === "Shared" ? (e.shares ?? []).some((x) => !x.revoked) : typeLabel[e.kind] === cat))
    .filter((e) => !q.trim() || `${e.ref} ${e.title} ${e.incident}`.toLowerCase().includes(q.toLowerCase()))
    .sort((a, b) => (b.recordedOn ?? "").localeCompare(a.recordedOn ?? ""));
  if (!s.can("evidence")) return <><ScreenHeader title="Vardren Evidence" /><Body><p className="text-sm text-fg-muted">Digital evidence is limited to authorised roles.</p></Body></>;
  return (
    <>
      <ScreenHeader title="Vardren Evidence" subtitle={`${s.evidence.length} items · originals hashed and never altered`} actions={<Button size="sm" onClick={() => s.nav.push("evidence-new")}><Plus /> Add</Button>} />
      <Body>
        <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search EVD reference, title or incident" aria-label="Search evidence" />
        <Chips value={cat} onChange={setCat} options={["Mine", "All", "Untagged", "Body-worn video", "CCTV", "Photograph", "Shared"].map((c) => ({ id: c, label: c }))} />
        <div className="grid gap-2">{list.map((e) => <EvidenceCard key={e.ref} e={e} />)}</div>
      </Body>
    </>
  );
}

/** Vardren's own evidence viewer: playback, details, chain of custody, redaction and police sharing. */
export function EvidenceItem() {
  const s = useVardren();
  const e = s.evidence.find((x) => x.id === s.screen.params?.id);
  const [previewUrl, setPreviewUrl] = React.useState<string>();
  const [verifying, setVerifying] = React.useState(false);
  const [playing, setPlaying] = React.useState(false);
  const [pos, setPos] = React.useState(0);
  const [tagOpen, setTagOpen] = React.useState(false);
  const [redactOpen, setRedactOpen] = React.useState(false);
  const [shareOpen, setShareOpen] = React.useState(false);
  const [reviewed,setReviewed]=React.useState(false);
  const evidenceRef = e?.ref;
  React.useEffect(() => {
    if (dataSource !== "api" || !evidenceRef) return;
    let active = true;
    void Promise.all([services.evidence.previewUrl(evidenceRef), services.evidence.get(evidenceRef)]).then(([url, item]) => {
      if (!active) return;
      setPreviewUrl(url);
      if (item) s.setEvidence((xs) => xs.map((x) => x.ref === item.ref ? item : x));
    }).catch((error) => toast({ tone: "critical", title: "Evidence could not open", description: error instanceof Error ? error.message : "Try again." }));
    return () => { active = false; };
  }, [evidenceRef]); // eslint-disable-line react-hooks/exhaustive-deps

  React.useEffect(() => { if (!playing) return; const t = setInterval(() => setPos((p) => (p >= 100 ? (setPlaying(false), 100) : p + 2)), 200); return () => clearInterval(t); }, [playing]);
  if (!e) return null;
  if (!s.can("evidence")) return <><ScreenHeader title={e.ref} /><Body><p className="text-sm text-fg-muted">Restricted evidence.</p></Body></>;
  const dur = e.duration ? e.duration.split(":").reduce((a, b) => a * 60 + Number(b), 0) : 0;
  const cur = Math.round((dur * pos) / 100);
  const fmt = (n: number) => `${String(Math.floor(n / 60)).padStart(2, "0")}:${String(n % 60).padStart(2, "0")}`;
  const video = e.kind === "bwv" || e.kind === "cctv" || e.kind === "audio";
  const activeShares = (e.shares ?? []).filter((x) => !x.revoked);
  return (
    <>
      <ScreenHeader title={e.ref} subtitle={`${typeLabel[e.kind]} · ${e.copy === "original" ? "Original" : `Working copy of ${e.derivedFrom ?? "original"}`}`} />
      <Body>
        <div className="grid gap-0 overflow-hidden rounded-lg border border-border">
          <EvidencePreview kind={e.kind} copy={e.copy} reference={e.ref} title={e.title} src={previewUrl} duration={e.duration} hash={e.hash} className="rounded-none border-0" />
          {dataSource === "mock" && video && dur > 0 && (
            <div className="grid gap-1.5 border-t border-border bg-deep-navy px-3 py-2 text-white">
              <div className="flex items-center gap-3">
                <button onClick={() => { if (pos >= 100) setPos(0); setPlaying(!playing); }} aria-label={playing ? "Pause" : "Play"} className="grid size-8 place-items-center rounded-full bg-white text-deep-navy">{playing ? <Pause className="size-4" /> : <Play className="size-4" />}</button>
                <input type="range" min={0} max={100} value={pos} onChange={(ev) => setPos(Number(ev.target.value))} aria-label="Position" className="flex-1 accent-[#60A5FA]" />
                <span className="font-mono text-2xs">{fmt(cur)} / {e.duration}</span>
              </div>
              {e.recordedOn && <p className="font-mono text-2xs text-nav-muted">Camera time {new Date(new Date(e.recordedOn).getTime() + cur * 1000).toISOString().slice(11, 19)} · {e.device ?? e.origin}</p>}
            </div>
          )}
        </div>
        {e.copy === "working" && <p className="rounded-md border border-dashed border-border-strong p-3 text-sm text-fg-secondary">Working copy. It is not the original and must not be disclosed as the original.</p>}
        <div className="grid grid-cols-3 gap-2">
          <Button variant="secondary" onClick={() => setTagOpen(true)}><Tag /> {e.incident ? "Retag" : "Tag"}</Button>
          <Button variant="secondary" disabled={dataSource === "api" || e.copy === "working" || !video && e.kind !== "photo" && e.kind !== "receipt"} title={dataSource === "api" ? "Media redaction is not available in this deployment." : undefined} onClick={() => setRedactOpen(true)}><EyeOff /> Redact</Button>
          <Button onClick={() => setShareOpen(true)} disabled={!e.incident}><Share2 /> Share</Button>
        </div>
        {!e.incident && <p className="-mt-2 text-xs text-warning-text">Tag this item to an incident before it can be shared.</p>}
        <Tabs defaultValue="details">
          <TabsList><TabsTrigger value="details">Details</TabsTrigger><TabsTrigger value="custody">Chain of custody</TabsTrigger><TabsTrigger value="sharing">Sharing{activeShares.length ? ` · ${activeShares.length}` : ""}</TabsTrigger></TabsList>
          <TabsContent value="details" className="grid gap-3">
            <Group>
              <KV k="Title" v={e.title} />
              <KV k="Incident" v={e.incident || "Not tagged"} mono />
              <KV k="Categories" v={(e.categories ?? []).join(", ") || "None"} />
              <KV k="Recorded on" v={e.recordedOn ? <Timestamp iso={e.recordedOn} withDate className="text-sm text-fg" /> : "—"} />
              <KV k="Recorded by" v={e.owner ?? "—"} />
              <KV k="Source" v={e.device ?? e.origin ?? "—"} />
              <KV k="Size" v={e.size} />
              <KV k="Retention" v={e.retention ?? "—"} />
              <KV k="SHA-256" v={e.hash ?? "Not hashed yet"} mono />
            </Group>
            <Button variant="secondary" disabled={!e.hash} loading={verifying} onClick={async () => {
              setVerifying(true);
              try { await services.evidence.verifyIntegrity(e.ref); toast({ tone: "success", title: "Integrity verified", description: "The downloaded file matches its stored SHA-256 hash." }); }
              catch (error) { toast({ tone: "critical", title: "Integrity check failed", description: error instanceof Error ? error.message : "Verification could not complete." }); }
              finally { setVerifying(false); }
            }}><ShieldCheck /> Verify integrity</Button>
          </TabsContent>
          <TabsContent value="custody" className="grid gap-3">
            <Timeline items={[...e.custody].reverse().map((c, i) => ({ id: String(i), at: c.at, title: c.action, author: c.who, icon: History }))} />
            <Button variant="secondary" onClick={async () => {
              try {
                const content = recordText([
                  { heading: "Item", rows: [["Title", e.title], ["Type", e.kind], ["Copy", e.copy === "original" ? "Protected original" : "Working copy"], ["Incident", e.incident || "Not tagged"], ["Origin", e.origin], ["Recorded on", e.recordedOn], ["Device", e.device], ["Owner", e.owner], ["Size", e.size], ["Duration", e.duration], ["Retention", e.retention], ["Disclosure", e.disclosure]] },
                  { heading: "Integrity", rows: [["SHA-256", e.hash ?? "Not hashed yet"]] },
                ]) + "\n\nCHAIN OF CUSTODY\n" + e.custody.map((c, i) => `${i + 1}. ${new Date(c.at).toLocaleString("en-GB")}  ${c.who}  ${c.action}`).join("\n");
                await downloadRecordPdf({ title: `Chain of custody: ${e.title}`, reference: e.ref, status: e.status ?? "Stored", exportedBy: D.me.name, content, organizationName: D.ORG.name, logoUrl: s.preferences?.branding.logo, accent: s.preferences?.branding.accent });
                s.custody(e.ref, "Chain of custody report exported (PDF)");
                toast({ tone: "success", title: "Custody report downloaded" });
              } catch (error) { toast({ tone: "critical", title: "Custody report not created", description: error instanceof Error ? error.message : "Try again." }); }
            }}><Download /> Export custody report</Button>
          </TabsContent>
          <TabsContent value="sharing" className="grid gap-2">
            {e.copy === "working" && <label className="flex items-start gap-2 rounded-md border border-border p-3 text-sm"><input type="checkbox" checked={reviewed} onChange={(event)=>setReviewed(event.target.checked)}/>I reviewed this complete working copy and confirmed that it is ready for disclosure.</label>}
            {(e.shares ?? []).length === 0 && <p className="text-sm text-fg-muted">Not shared. Only Vardren users with evidence access can see it.</p>}
            {(e.shares ?? []).map((x) => (
              <div key={x.id} className={cn("grid gap-1 rounded-lg border p-3 text-sm", x.revoked ? "border-border opacity-60" : "border-primary/40")}>
                <p className="flex items-center justify-between gap-2"><span className="font-semibold">{x.to}</span><Badge tone={x.revoked ? "neutral" : x.pending ? "warning" : "success"}>{x.revoked ? "Revoked" : x.pending ? "Awaiting approval" : "Active"}</Badge></p>
                <p className="text-xs text-fg-secondary">{x.force}{x.policeRef && <> · <span className="font-mono">{x.policeRef}</span></>} · {x.copyRef === e.ref ? "original" : x.copyRef} · {x.download ? "view and download" : "view only"}</p>
                <p className="font-mono text-2xs text-fg-muted">{x.id} · shared {new Date(x.at).toISOString().slice(11, 16)} by {x.by} · expires {new Date(x.expires).toLocaleDateString("en-GB")}</p>
                {!x.revoked && x.pending && s.can("ops.supervise") && <Button size="sm" className="justify-self-start" onClick={async () => {
                  try {
                    const result = await services.evidence.approveShare(e.ref, x.id,reviewed);
                    if (result.url) await navigator.clipboard?.writeText(result.url).catch(() => undefined);
                    s.setEvidence((xs) => xs.map((y) => (y.ref === e.ref ? { ...y, disclosure: "disclosed", shares: (y.shares ?? []).map((z) => (z.id === x.id ? { ...z, pending: false } : z)) } : y)));
                    s.custody(e.ref, `Share ${x.id} to ${x.to} approved`);
                    toast({ tone: "success", title: "Approved", description: result.url ? `Secure link copied. Send it to ${x.to}.` : `Share request for ${x.to} approved.` });
                  } catch (error) { toast({ tone: "critical", title: "Approval failed", description: error instanceof Error ? error.message : "The share could not be approved." }); }
                }}><Send /> Approve and send</Button>}
                {!x.revoked && <Button size="sm" variant="ghost" className="justify-self-start" onClick={async () => {
                  try {
                    if (dataSource === "api") await services.evidence.revokeShare(e.ref, x.id);
                    s.setEvidence((xs) => xs.map((y) => (y.ref === e.ref ? { ...y, shares: (y.shares ?? []).map((z) => (z.id === x.id ? { ...z, revoked: true } : z)) } : y)));
                    s.custody(e.ref, `Share ${x.id} to ${x.to} revoked`);
                    toast({ title: "Share revoked", description: "The link no longer opens." });
                  } catch (error) { toast({ tone: "critical", title: "Could not revoke", description: error instanceof Error ? error.message : "The share remains active." }); }
                }}><Ban /> Revoke</Button>}
              </div>
            ))}
          </TabsContent>
        </Tabs>
      </Body>
      <TagDialog e={tagOpen ? e : null} onClose={() => setTagOpen(false)} />
      <RedactionDialog e={e} open={redactOpen} onOpenChange={setRedactOpen}/>
      <ShareDialog e={e} open={shareOpen} onOpenChange={setShareOpen} />
    </>
  );
}

function ShareDialog({ e, open, onOpenChange }: { e: Evidence; open: boolean; onOpenChange: (o: boolean) => void }) {
  const s = useVardren();
  const copies = [e, ...s.evidence.filter((x) => x.derivedFrom === e.ref)];
  const [copy, setCopy] = React.useState(e.ref);
  const [force, setForce] = React.useState("Police Scotland");
  const [to, setTo] = React.useState("");
  const [pref, setPref] = React.useState("");
  const [days, setDays] = React.useState("14");
  const [download, setDownload] = React.useState(false);
  const supervisor = s.can("ops.supervise");
  const [reviewed,setReviewed]=React.useState(false);
  const working=copies.find((item)=>item.ref===copy)?.copy==="working";
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader><DialogTitle>Share with police</DialogTitle><DialogDescription>Creates a secure, time-limited link for one named officer. Every view and download is added to the chain of custody.</DialogDescription></DialogHeader>
        <Field label="Copy to share" required><Select value={copy} onValueChange={setCopy}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent>{copies.map((c) => <SelectItem key={c.ref} value={c.ref}>{c.ref} · {c.copy === "original" ? "original" : "redacted working copy"}</SelectItem>)}</SelectContent></Select></Field>
        <Field label="Force" required><Select value={force} onValueChange={setForce}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent>{["Police Scotland", "British Transport Police", "Metropolitan Police Service", "Police Service of Northern Ireland", "Other force"].map((f) => <SelectItem key={f} value={f}>{f}</SelectItem>)}</SelectContent></Select></Field>
        <Field label="Officer name and email" required><Input value={to} onChange={(ev) => setTo(ev.target.value)} placeholder="PC 2231 J. Moffat, name@scotland.police.uk" /></Field>
        <Field label="Police reference"><Input value={pref} onChange={(ev) => setPref(ev.target.value)} className="font-mono" placeholder="e.g. PS-2026-118842" /></Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Link expires"><Select value={days} onValueChange={setDays}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent>{["7", "14", "30"].map((d) => <SelectItem key={d} value={d}>{d} days</SelectItem>)}</SelectContent></Select></Field>
          <label className="flex items-end justify-between gap-2 pb-2 text-sm">Allow download<Switch checked={download} onCheckedChange={setDownload} /></label>
        </div>
        {working && supervisor && <label className="flex items-start gap-2 rounded-md border border-border p-3 text-sm"><input type="checkbox" checked={reviewed} onChange={(event)=>setReviewed(event.target.checked)}/>I reviewed this complete working copy and confirmed that it is ready for disclosure.</label>}
        {!supervisor && <p className="flex gap-2 rounded-md bg-warning-subtle p-2.5 text-xs text-warning-subtle-foreground"><Clock className="size-4 shrink-0" /> A supervisor must approve before the link is sent.</p>}
        <DialogFooter>
          <Button variant="secondary" onClick={() => onOpenChange(false)}>Cancel</Button>
          <Button disabled={!to||(working&&supervisor&&!reviewed)} onClick={async () => {
            try {
            const r = await services.evidence.share(copy, { to, force, policeRef: pref || undefined, days: Number(days), download, approved: supervisor,reviewed });
            if (r.url) await navigator.clipboard?.writeText(r.url).catch(() => undefined);
            const expires = new Date(Date.now() + Number(days) * 864e5).toISOString();
            const share = { id: r.shareId, to, force, policeRef: pref || undefined, at: new Date().toISOString(), by: D.me.name, expires, download, copyRef: copy, pending: !supervisor };
            s.setEvidence((xs) => xs.map((x) => (x.ref === e.ref ? { ...x, shares: [...(x.shares ?? []), share], disclosure: supervisor ? "disclosed" : "requested" } : x)));
            s.custody(e.ref, supervisor ? `Shared ${copy} with ${to} (${force}) by secure link, expires in ${days} days` : `Share of ${copy} to ${to} (${force}) requested, awaiting supervisor approval`);
            toast({ tone: "success", title: supervisor ? "Secure link prepared" : "Sent for approval", description: supervisor ? `${r.url ? "Link copied. Send it to" : "Share access recorded for"} ${to}. Access expires ${new Date(r.expires).toLocaleDateString("en-GB")}.` : "Your supervisor will approve the share." });
            onOpenChange(false); setTo(""); setPref("");
            } catch(error) {toast({tone:"critical",title:"Share not created",description:error instanceof Error?error.message:"Try again."});}
          }}><Send /> {supervisor ? "Send secure link" : "Request approval"}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export function EvidenceNew() {
  const s = useVardren();
  const incident = s.screen.params?.incident ?? "";
  const [kind, setKind] = React.useState<Evidence["kind"]>("photo");
  const [title, setTitle] = React.useState("");
  const [inc, setInc] = React.useState(incident || "none");
  const [cats, setCats] = React.useState<string[]>(["Evidential"]);
  const [file, setFile] = React.useState<File | null>(null);
  const [saving, setSaving] = React.useState(false);
  const [sourceLink,setSourceLink] = React.useState("");
  const [importedLink,setImportedLink] = React.useState(false);
  const [importing,setImporting] = React.useState(false);
  const openFilePicker = React.useRef<() => void>(() => {});
  const cameraInput = React.useRef<HTMLInputElement>(null);
  const attachPicker = React.useCallback((open: () => void) => { openFilePicker.current = open; }, []);
  const selectFiles = React.useCallback((files: File[]) => {setImportedLink(false);setFile(files[0] ?? null);}, []);
  const save = async () => {
    if (!file) return;
    setSaving(true);
    const tagged = inc === "none" ? "" : inc;
    try {
      const evidenceItem = await services.evidence.create({ file, title, kind, siteId: s.siteId, incident: tagged || undefined, categories: tagged ? cats : [], source:importedLink ? "external-link" : undefined });
      s.setEvidence((xs) => [evidenceItem, ...xs]);
      s.log("Evidence uploaded", evidenceItem.ref);
      toast({ tone: "success", title: "Evidence stored", description: `${evidenceItem.ref} was uploaded and its SHA-256 hash recorded.` });
      s.nav.replace("evidence-item", { id: evidenceItem.id });
    } catch (error) {
      toast({ tone: "critical", title: "Evidence upload failed", description: error instanceof Error ? error.message : "Try again when the connection is available." });
    } finally { setSaving(false); }
  };
  return (
    <>
      <ScreenHeader title="Add evidence" subtitle={incident ? `Tagged to ${incident}` : "Originals are hashed on upload and never altered"} />
      <Body>
        <Field label="Type" required>
          <div className="grid grid-cols-3 gap-1.5">{(["photo", "bwv", "cctv", "audio", "document", "receipt"] as const).map((k) => { const I = typeIcon[k]; return <button key={k} onClick={() => setKind(k)} aria-pressed={kind === k} className={cn("grid min-h-16 place-items-center gap-1 rounded-md border p-2 text-xs", kind === k ? "border-primary bg-primary-subtle font-semibold" : "border-border bg-surface")}><I className="size-5" />{typeLabel[k]}</button>; })}</div>
        </Field>
        {kind === "bwv" && <p className="flex gap-2 rounded-md bg-neutral-subtle p-3 text-sm"><Video className="mt-0.5 size-4 shrink-0" /> Add an exported recording or use a direct download link from your camera provider.</p>}
        {(kind === "bwv" || kind === "cctv") && dataSource === "api" && <div className="grid gap-2 rounded-md border border-border p-3"><Field label="Provider download link" hint="Use a direct HTTPS MP4, WebM or QuickTime link. The provider must permit browser downloads. Links are not saved."><Input type="password" autoComplete="off" value={sourceLink} onChange={(event)=>setSourceLink(event.target.value)} placeholder="Paste a direct video link"/></Field><Button variant="secondary" loading={importing} disabled={!sourceLink} onClick={async()=>{setImporting(true);try{const downloaded=await loadRemoteVideo(sourceLink);setFile(downloaded);setImportedLink(true);setSourceLink("");toast({tone:"success",title:"Video ready",description:"Review the details and save the evidence."});}catch(error){toast({tone:"critical",title:"Video could not be loaded",description:error instanceof Error?error.message:"Try another direct link."});}finally{setImporting(false);}}}>Load from provider</Button></div>}
        <div className="grid grid-cols-2 gap-2">
          <Button variant="secondary" onClick={() => cameraInput.current?.click()}><Camera /> Capture</Button>
          <Button variant="secondary" onClick={() => openFilePicker.current()}><Upload /> Upload file</Button>
        </div>
        <input ref={cameraInput} type="file" accept="image/*" capture="environment" className="sr-only" onChange={(event) => {setImportedLink(false);setFile(event.target.files?.[0] ?? null);}} />
        <FileUpload accept="image/*,video/*,audio/*,application/pdf,text/plain" onFilesSelected={selectFiles} onReady={attachPicker} />
        {file && <p className="flex items-center gap-2 text-sm text-success-text"><CircleCheck className="size-4" /> {file.name} · {(file.size / 1_000_000).toFixed(1)} MB · SHA-256 recorded after upload.</p>}
        <Field label="Title" required hint="What it shows, e.g. Empty display shelf, Unit 14"><Input value={title} onChange={(ev) => setTitle(ev.target.value)} className={cn(!title && "border-warning bg-warning-subtle/60")} /></Field>
        <Field label="Tag to incident"><Select value={inc} onValueChange={setInc}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent><SelectItem value="none">Not yet</SelectItem>{s.incidents.filter((i) => i.siteId === s.siteId).map((i) => <SelectItem key={i.id} value={i.ref}>{i.ref}</SelectItem>)}</SelectContent></Select></Field>
        {inc !== "none" && <div className="flex flex-wrap gap-1.5">{CATEGORIES.map((c) => { const on = cats.includes(c); return <button key={c} onClick={() => setCats(on ? cats.filter((x) => x !== c) : [...cats, c])} aria-pressed={on} className={cn("min-h-9 rounded-md border px-2.5 text-sm", on ? "border-primary bg-primary-subtle" : "border-border")}>{c}</button>; })}</div>}
        <Button size="lg" loading={saving} disabled={!title || !file} onClick={save}><ShieldCheck /> Save evidence</Button>
      </Body>
    </>
  );
}

export { Search };
