"use client";
/**
 * Guided statement capture, modelled on how frontline police take statements on a handheld:
 * prefilled header, structured witness details, declaration first, a prompted first-person
 * account with an identification checklist, exhibits produced from evidence already held,
 * page-by-page read-back with initials, then signatures and witness care. Enter once:
 * everything known from the incident, shift and notebook is filled in for the officer.
 */
import { downloadRecordPdf, recordText } from "../documents/record-pdf";
import * as React from "react";
import {
  Check, ChevronLeft, FileSignature, UserRound, PenLine, Paperclip, BookOpenCheck, Lock, NotebookPen, Eye, Plus,
  Sparkles, AlertTriangle, CircleCheck, Mic, Printer, X, Phone, Users, FilePlus2, Send, Video,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Ref } from "@/components/ui/ref";
import { Input, Textarea } from "@/components/ui/input";
import { Field } from "@/components/ui/field";
import { Switch } from "@/components/ui/checkbox";
import { Drawer, DrawerContent } from "@/components/ui/drawer";
import { toast } from "@/components/ui/toast";
import { SignaturePad } from "../forms/widgets";
import { useVardren, D, nextRef } from "../store";
import { LEGAL_REVIEW_NOTE } from "@/config/jurisdictions";
import { EvidencePicker } from "../evidence/vault";
import type { Evidence } from "@/services/mock/data/ops";
import { dataSource, services } from "@/services";

type Kind = "witness" | "officer";
type Sig = { data: string; at: string; by: string } | null;
type Party = { id: string; surname: string; forenames: string; dob: string; occupation: string; address: string; phone: string; role: "Witness" | "Victim" };

/** People already recorded against an incident (enter once). */
export const knownParties: Record<string, Party[]> = {};

const nowIso = () => new Date().toISOString();
const hm = (iso: string) => new Date(iso).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", timeZone: "UTC" });
const longDate = (iso: string) => new Date(iso).toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
const ageFrom = (dob: string) => { if (!dob) return null; const d = new Date(dob); const n = new Date(); let a = n.getFullYear() - d.getFullYear(); if (n < new Date(n.getFullYear(), d.getMonth(), d.getDate())) a--; return a; };
const initialsOf = (forenames: string, surname: string) => (forenames.split(/\s+/).filter(Boolean).map((x) => x[0]).join("") + (surname[0] ?? "")).toUpperCase();
const PAGE_CHARS = 1100;
/** Electronic statements lock in blocks of 10 lines (NPIA electronic witness statement rules, used by Pronto). */
const LINE_CHARS = 40;
function toLines(text: string) {
  const out: string[] = [];
  text.split("\n").forEach((para) => {
    if (!para.trim()) { out.push(""); return; }
    let cur = "";
    for (const word of para.split(/\s+/)) {
      if (cur && (cur + " " + word).length > LINE_CHARS) { out.push(cur); cur = word; } else cur = cur ? cur + " " + word : word;
    }
    if (cur) out.push(cur);
  });
  return out;
}

function paginate(text: string): string[] {
  const paras = text.split(/\n+/).map((p) => p.trim()).filter(Boolean);
  const pages: string[] = [];
  let cur = "";
  for (const p of paras) {
    if (cur && (cur + "\n\n" + p).length > PAGE_CHARS) { pages.push(cur); cur = p; } else cur = cur ? cur + "\n\n" + p : p;
  }
  if (cur || pages.length === 0) pages.push(cur);
  return pages;
}

export function StatementFlow({ kind, incidentRef, partyId, taskId, continuationOf, draftRef, onExit }: { kind: Kind; incidentRef?: string; partyId?: string; taskId?: string; continuationOf?: string; draftRef?: string; onExit: () => void }) {
  const s = useVardren();
  const inc = s.incidents.find((i) => i.ref === incidentRef);
  const site = D.sites.find((x) => x.id === inc?.siteId) ?? s.site;
  const J = s.jurisdictionFor(site.id);
  const roleLabel = (r: Party["role"]) => (r === "Victim" ? J.victimTerm : r);
  const DECLARATION = J.declaration;
  const scots = J.id === "scotland";
  const draft = s.submissions.find((item) => item.ref === draftRef && item.state === "draft");
  const saved = draft?.values as Partial<{ witness:Party; interpreter:string; remote:boolean; email:string; needs:string[]; adult:string; declAck:boolean; text:string; exhibits:{id:string;label:string;title:string;ref:string}[]; initials:Record<number,string>; witnessSig:Sig; officerSig:Sig; declined:boolean; agreed:boolean; vps:boolean; declinedReason:string; care:{court:string;avoid:string;share:string;contact:string;support:string}; continuationOf:string }> | undefined;
  const [ref] = React.useState(() => draft?.ref ?? nextRef(`STM-${site.code}`));
  const [startedAt] = React.useState(() => draft?.at ?? nowIso());
  const officer = `${D.me.name} (${D.me.collar})`;
  const parties = incidentRef ? knownParties[incidentRef] ?? [] : [];
  const savedPeople = s.can("records.persons") ? s.records.filter((record) => record.kind === "person" && !record.mergedInto) : [];
  const [personQuery, setPersonQuery] = React.useState("");
  const toParty = (record: (typeof s.records)[number]): Party => {
    const field = (names: string[]) => record.fields.find(([key]) => names.includes(key.toLowerCase()))?.[1] ?? "";
    const name = field(["name", "full name"]) || record.title;
    const parts = name.trim().split(/\s+/);
    const dob = field(["date of birth", "dob"]);
    return { id: record.ref, forenames: parts.slice(0, -1).join(" "), surname: parts.length > 1 ? parts[parts.length - 1] : name, dob: /^\d{4}-\d{2}-\d{2}$/.test(dob) ? dob : "", occupation: field(["occupation", "occupation or reason known"]), address: "", phone: "", role: "Witness" };
  };
  const savedPreset = savedPeople.find((person) => person.ref === partyId);
  const preset = parties.find((p) => p.id === partyId) ?? (savedPreset ? toParty(savedPreset) : undefined);

  // ---- state ----
  const [w, setWitness] = React.useState<Party>(() => saved?.witness ?? preset ?? (kind === "officer"
    ? { id: "me", surname: D.me.name.trim().split(/\s+/).slice(-1)[0] ?? "", forenames: D.me.name.trim().split(/\s+/).slice(0, -1).join(" ") || D.me.name, dob: "", occupation: `${s.role.name}, ${D.ORG.name} (SIA ${D.me.sia})`, address: D.ORG.name, phone: "Via control", role: "Witness" }
    : { id: "new", surname: "", forenames: "", dob: "", occupation: "", address: "", phone: "", role: "Witness" }));
  const [interpreter, setInterpreter] = React.useState(saved?.interpreter ?? "");
  const [remote, setRemote] = React.useState(saved?.remote ?? false);
  const [email, setEmail] = React.useState(saved?.email ?? "");
  const [needs, setNeeds] = React.useState<string[]>(saved?.needs ?? []);
  const [adult, setAdult] = React.useState(saved?.adult ?? "");
  const [declAck, setDeclAck] = React.useState(saved?.declAck ?? false);
  const [text, setText] = React.useState(saved?.text ?? "");
  const [exhibits, setExhibits] = React.useState<{ id: string; label: string; title: string; ref: string }[]>(saved?.exhibits ?? []);
  const [initials, setInitials] = React.useState<Record<number, string>>(saved?.initials ?? {});
  const [witnessSig, setWitnessSig] = React.useState<Sig>(saved?.witnessSig ?? null);
  const [officerSig, setOfficerSig] = React.useState<Sig>(saved?.officerSig ?? null);
  const [declined, setDeclined] = React.useState(saved?.declined ?? false);
  const [agreed, setAgreed] = React.useState(saved?.agreed ?? false);
  const [vps, setVps] = React.useState(saved?.vps ?? false);
  const [declinedReason, setDeclinedReason] = React.useState(saved?.declinedReason ?? "");
  const [care, setCare] = React.useState(saved?.care ?? { court: "", avoid: "", share: "", contact: "Phone", support: "" });
  const [done, setDone] = React.useState<{ state: "submitted" | "queued" | "awaiting-approval" | "returned"; url?: string; emailed?: boolean } | null>(null);
  const [submitting, setSubmitting] = React.useState(false);
  const [sheet, setSheet] = React.useState<null | "advokate" | "notebook" | "exhibit" | "person">(null);
  const setW = (person: Party) => {setWitness(person);setInitials({});setWitnessSig(null);setOfficerSig(null);setAgreed(false);};
  const selectPerson = (record: (typeof s.records)[number]) => {
    setW(toParty(record));
    setSheet(null);
  };

  const age = ageFrom(w.dob);
  const inits = initialsOf(w.forenames, w.surname) || "XX";
  const pages = paginate(text);
  const fullName = `${w.forenames} ${w.surname.toUpperCase()}`.trim();

  const allSteps = ["start", "person", "declaration", "account", "exhibits", "readback", "sign", "care", "submit"] as const;
  type StepId = (typeof allSteps)[number];
  // A telephone statement has no signing step on this device: the witness signs or rejects it from a link.
  const steps: readonly StepId[] = kind === "witness"
    ? allSteps.filter((x) => !(remote && x === "sign"))
    : allSteps.filter((x) => x !== "person" && x !== "care");
  const [idx, setIdx] = React.useState(0);
  const step = steps[idx];
  const labels: Record<string, string> = { start: "Statement details", person: kind === "witness" ? `${roleLabel(w.role)} details` : "Your details", declaration: J.declarationTitle, account: "Account", exhibits: `${J.exhibitTerm}s`, readback: "Read back", sign: "Signatures", care: "Witness care", submit: "Check and submit" };

  const clearAcknowledgements = () => {setInitials({});setWitnessSig(null);setOfficerSig(null);setAgreed(false);};
  const append = (t: string) => {clearAcknowledgements();setText((x) => (x.trim() ? x.replace(/\s+$/, "") + "\n\n" + t : t));};
  const openingText = () => J.opening?.({
    kind,
    employment: kind === "officer" ? s.role.name : w.occupation ? w.occupation.charAt(0).toLowerCase() + w.occupation.slice(1) : "",
    place: `${site.name}, ${site.town}`,
    date: longDate(inc?.reportedAt ?? startedAt),
    time: inc ? hm(inc.reportedAt) : "…",
  });
  // Jurisdictions with a standard opening (Scotland) start the account with it, filled from the site and incident.
  const goNext = () => {
    if (steps[idx + 1] === "account" && !text.trim()) {
      const o = continuationOf ? `Further to my statement ${continuationOf}, I wish to add the following.\n\n` : openingText();
      if (o) setText(o);
    }
    setIdx(idx + 1);
  };

  const addExhibit = (e: Evidence) => {
    const label = `${inits}/${exhibits.length + 1}`;
    setExhibits((xs) => [...xs, { id: e.ref, label, title: e.title, ref: e.ref }]);
    const at = e.recordedOn ?? nowIso();
    const byMe = kind === "officer" && e.owner === D.me.name;
    const desc = e.kind === "bwv" ? `body-worn video recorded by ${byMe ? "me" : e.owner ?? "the officer"} on ${longDate(at)} from ${hm(at)} hours`
      : e.kind === "cctv" ? `CCTV footage titled "${e.title}"` : `${e.title.charAt(0).toLowerCase()}${e.title.slice(1)}`;
    append(scots ? `I can identify ${desc}, held in Vardren Evidence as ${e.ref}, labelled ${label}.` : `I produce ${desc}, held in Vardren Evidence as ${e.ref}, as exhibit ${label}.`);
  };

  const canNext = (() => {
    switch (step) {
      case "person": return !!(w.surname && w.forenames && w.occupation) && (age === null || age >= 18 || !!adult) && (dataSource === "api" || !remote || /.+@.+\..+/.test(email));
      case "declaration": return declAck;
      case "account": return text.trim().length > 40;
      case "readback": return kind === "officer" || remote || declined || (J.pageInitials === "required" ? pages.every((_, i) => !!initials[i]) : agreed);
      case "sign": return kind === "officer" ? !!officerSig : (!!witnessSig || J.witnessSignature === "optional" || (declined && !!declinedReason)) && !!officerSig;
      case "care": return !!care.court && !!care.share;
      default: return true;
    }
  })();

  const saveDraft = async () => {
    if(submitting)return;
    setSubmitting(true);
    try {
      s.setSubmissions((items) => [{id:ref,ref,templateId:kind === "witness" ? "witness-statement" : "officer-statement",title:fullName ? `Statement of ${fullName}` : "Untitled statement",at:startedAt,state:"draft",incidentRef,values:{witness:w,interpreter,remote,email,needs,adult,declAck,text,exhibits,initials,witnessSig,officerSig,declined,agreed,vps,declinedReason,care,continuationOf}},...items.filter((item) => item.ref !== ref)]);
      await s.commit(ref,"Statement draft");
      onExit();
    } catch(error) { toast({tone:"critical",title:"Draft not saved",description:error instanceof Error?error.message:"Retry saving."}); }
    finally {setSubmitting(false);}
  };
  const linkExhibits = () => {
    if (!exhibits.length) return;
    s.setEvidenceLinks((ls) => [...ls, ...exhibits.map((x) => ({ ref: x.ref, recordRef: ref, recordType: "Statement" as const, at: nowIso(), by: D.me.name, exhibit: `${J.exhibitTerm} ${x.label}` }))]);
    exhibits.forEach((x) => s.custody(x.ref, `Produced in statement ${ref} as ${J.exhibitTerm.toLowerCase()} ${x.label}`));
  };
  const submit = async () => {
    if (submitting) return;
    setSubmitting(true);
    try {
    linkExhibits();
    if(kind === "witness" && savedPeople.some((person) => person.ref === w.id)) {
      s.setRecords((records) => records.map((record) => record.ref !== w.id || record.involvements.some((item) => item.recordRef === ref) ? record : {...record, involvements:[...record.involvements,{recordRef:ref,recordType:"Statement",role:w.role === "Victim" ? "Complainer" : "Witness",at:nowIso(),summary:"Witness statement"}]}));
    }
    const title = `Statement of ${fullName}${remote ? " (by telephone)" : ""}${continuationOf ? `, continuation of ${continuationOf}` : ""}`;
    if (remote && dataSource === "api") {
      if (!s.online) throw new Error("Reconnect before preparing a secure witness approval link. You can save this statement as a draft.");
      s.setSubmissions((items) => [{ id: ref, ref, templateId: "witness-statement", title, at: nowIso(),
        values: { text, exhibits, witness: w, officerSignature: officerSig, declarationAccepted: declAck, care, appropriateAdult: adult, jurisdiction: J.id, continuationOf },
        state: "awaiting-approval", incidentRef, note: "A private approval link is being prepared. No email is sent." }, ...items.filter((item) => item.ref !== ref)]);
      await s.flushWrites();
      const approval = await services.statements.issueApproval(ref, email.trim() ? { email: email.trim(), name: fullName } : undefined);
      s.log(approval.emailed ? "Witness approval link emailed" : "Witness approval link prepared", ref);
      if (approval.emailed) toast({ tone: "success", title: "Approval link emailed", description: `${fullName} can review and sign from the email.` });
      setDone({ state: "awaiting-approval", url: approval.url, emailed: approval.emailed });
      return;
    }
    if (remote) {
      s.setSubmissions((xs) => [{ id: ref, ref, templateId: "witness-statement", title, at: nowIso(), values: { text, exhibits }, state: "awaiting-approval", incidentRef, note: `Approval link sent to ${email} at ${hm(nowIso())}. They can sign or reject it.` }, ...xs.filter((item) => item.ref !== ref)]);
      s.log("Sent to witness for approval", ref);
      toast({ title: "Approval link sent", description: `${fullName} can sign or reject ${ref} from the link. You will get a notification.` });
      // Prototype: the witness signs from the link a few seconds later.
      setTimeout(() => {
        s.setSubmissions((xs) => xs.map((x) => (x.id === ref ? { ...x, state: "submitted", note: `Signed by the witness online. Copied to your notebook and ${inc ? inc.ref : "the case"}.` } : x)));
        s.notify("Witness statement signed", `${fullName} signed ${ref} online. It is now locked.`);
        toast({ tone: "success", title: "Witness signed online", description: `${ref} is now locked and submitted.` });
      }, 9000);
      if (taskId) s.setTasks((ts) => ts.map((t) => (t.id === taskId ? { ...t, done: true } : t)));
      setDone({ state: "awaiting-approval" });
      return;
    }
    const state = s.online ? "submitted" : "queued";
    s.setSubmissions((xs) => [{ id: ref, ref, templateId: kind === "witness" ? "witness-statement" : "officer-statement", title, at: nowIso(), values: { text, exhibits, witness: w, witnessSignature: witnessSig, officerSignature: officerSig, initials, declarationAccepted: declAck, declined, declinedReason, care, appropriateAdult: adult, jurisdiction: J.id, continuationOf }, state, incidentRef }, ...xs.filter((item) => item.ref !== ref)]);
    if (inc) s.setIncidents((xs) => xs.map((x) => (x.id === inc.id ? { ...x, linked: [...x.linked, { id: ref, type: kind === "witness" ? "Witness statement" : "Officer statement", ref, title, by: D.me.name, access: "restricted", state: "finalised" }], timeline: [...x.timeline, { at: nowIso(), text: `${kind === "witness" ? "Witness" : "Officer"} statement ${ref} taken (${pages.length} page${pages.length > 1 ? "s" : ""}, ${exhibits.length} exhibit${exhibits.length === 1 ? "" : "s"})`, by: D.me.name }] } : x)));
    if (taskId) s.setTasks((ts) => ts.map((t) => (t.id === taskId ? { ...t, done: true } : t)));
    s.log("Statement taken and locked", ref);
    if (continuationOf) {
      const nb = `NB-4417-${String(s.notebook.length + 92).padStart(4, "0")}`;
      s.setNotebook((n) => [...n, { id: nb, ref: nb, at: nowIso(), recordedAt: nowIso(), category: "Statement", text: `Continuation statement ${ref} taken from ${fullName}, further to statement ${continuationOf}.`, location: site.name, photos: 0, state: "finalised", incidentRef, amendments: [], sync: s.online ? "synced" : "queued" }]);
    }
    await s.commit(ref, kind === "witness" ? "Witness statement" : "Officer statement");
    setDone({ state });
    } catch (error) { toast({ tone: "critical", title: "Statement not submitted", description: error instanceof Error ? error.message : "Retry sync before leaving." }); }
    finally { setSubmitting(false); }
  };

  React.useEffect(() => {
    if (dataSource !== "api" || done?.state !== "awaiting-approval" || !done.url) return;
    let current = true;
    const refresh = async () => {
      try {
        const submission = await services.statements.approvalStatus(ref);
        if (!current || !["submitted", "returned"].includes(String(submission.state))) return;
        s.setSubmissions((items) => items.map((item) => item.ref === ref ? { ...item, ...submission } : item));
        setDone((value) => value ? { ...value, state: submission.state as "submitted" | "returned" } : value);
        s.notify("Witness responded", ref + (submission.state === "submitted" ? " was signed by the witness." : " was returned for correction."));
      } catch { /* A temporary connection failure leaves the statement pending. */ }
    };
    const timer = setInterval(() => { void refresh(); }, 15_000);
    return () => { current = false; clearInterval(timer); };
  }, [done?.state, done?.url, ref]); // eslint-disable-line react-hooks/exhaustive-deps

  if (done) return (
    <div className="grid content-start gap-4 p-4">
      <div className="grid justify-items-center gap-2 rounded-lg border border-border bg-surface p-6 text-center">
        <CircleCheck className="size-12 text-success" />
        <p className="text-lg font-semibold">{done.state === "awaiting-approval" ? dataSource === "api" ? "Witness approval link ready" : "Sent to the witness for approval" : done.state === "returned" ? "Witness requested correction" : done.state === "submitted" ? "Statement submitted" : "Statement saved on this device"}</p>
        <Ref className="text-base">{ref}</Ref>
        <p className="text-sm text-fg-secondary">{pages.length} page{pages.length > 1 ? "s" : ""} · {exhibits.length} exhibit{exhibits.length === 1 ? "" : "s"} · locked{inc && <> · linked to <Ref>{inc.ref}</Ref></>}</p>
        <p className="text-xs text-fg-muted">{done.state === "awaiting-approval" ? dataSource === "api" ? (done.emailed ? `The private link has been emailed to ${email.trim()}. ${fullName} can review and sign, or request a correction.` : `Share the private link with ${fullName}. They can review and sign, or request a correction. No email has been sent.`) : `${fullName} has been sent a secure link with reference ${ref}. They can sign or reject it.` : done.state === "queued" ? "It will submit when you reconnect. It has not been received yet." : "Any correction must be made as a further statement. The original is never changed."}</p>
      </div>
      {done.url && <Field label="Private witness approval link"><Input readOnly value={done.url} onFocus={(event) => event.target.select()} /></Field>}
      {done.url && <Button variant="secondary" onClick={async () => { try { await navigator.clipboard.writeText(done.url!); toast({ title: "Approval link copied" }); } catch { toast({ title: "Select and copy the link above" }); } }}>Copy approval link</Button>}
      <Button variant="secondary" onClick={async () => {
        try {
          // A shareable copy leaves out the witness's address, phone and date of birth. The full record stays in Vardren.
          const content = recordText([
            { heading: "Statement of", rows: [["Name", fullName], ["Occupation", w.occupation], ["Role", w.role], ["Interpreter", interpreter], ["Taken by telephone", remote ? "Yes" : ""], ["Incident", inc?.ref]] },
            { heading: J.declarationTitle, rows: [["Declaration", DECLARATION]] },
          ]) + `\n\nACCOUNT\n${text}` + (exhibits.length ? `\n\n${J.exhibitTerm.toUpperCase()}S\n${exhibits.map((x) => `${x.label}  ${x.title}${x.ref ? ` (${x.ref})` : ""}`).join("\n")}` : "");
          const status = done.state === "submitted" ? "Signed copy" : done.state === "awaiting-approval" ? "Copy: awaiting witness signature" : done.state === "returned" ? "Copy: correction requested" : "Copy";
          await downloadRecordPdf({ title: `Statement of ${fullName}`, reference: ref, status, exportedBy: D.me.name, content, organizationName: D.ORG.name, logoUrl: s.preferences?.branding.logo, accent: s.preferences?.branding.accent });
          s.log("Statement copy exported (PDF)", ref);
          toast({ tone: "success", title: "Statement copy downloaded" });
        } catch (error) { toast({ tone: "critical", title: "Copy not created", description: error instanceof Error ? error.message : "Try again." }); }
      }}><Printer /> Print or share a copy</Button>
      {done.state !== "awaiting-approval" && <Button variant="secondary" onClick={() => { onExit(); s.nav.push("app", { appId: kind === "witness" ? "witness-statement" : "officer-statement", mode: "new", incident: incidentRef ?? "", party: w.id, cont: ref }); }}><FilePlus2 /> Add a continuation statement</Button>}
      <Button variant="secondary" onClick={() => { onExit(); s.nav.push("shift"); }}>Open shift folder</Button>
      {inc && <Button variant="secondary" onClick={() => { onExit(); s.nav.push("incident", { id: inc.id }); }}>Open {inc.ref}</Button>}
      <Button onClick={onExit}>Done</Button>
    </div>
  );

  return (
    <div className="flex min-h-full flex-col bg-background">
      {/* Terminal-style status line */}
      <div className="sticky top-0 z-20 border-b border-border bg-surface">
        <div className="flex items-center gap-1 px-2 pt-1.5">
          <button onClick={() => (idx === 0 ? onExit() : setIdx(idx - 1))} className="grid size-10 place-items-center rounded-md hover:bg-surface-hover" aria-label="Back"><ChevronLeft className="size-6" /></button>
          <div className="min-w-0 flex-1">
            <p className="truncate text-md font-semibold leading-tight">{labels[step]}</p>
            <p className="truncate font-mono text-2xs text-fg-muted">{ref} · {kind === "witness" ? "WITNESS" : "OFFICER"} STMT · {J.code} · {idx + 1}/{steps.length}</p>
          </div>
          <Badge tone="outline"><Lock /> Restricted</Badge>
        </div>
        <div className="flex gap-1 px-3 pb-2 pt-1.5">{steps.map((x, i) => <span key={x} className={cn("h-1 flex-1 rounded-full", i < idx ? "bg-primary" : i === idx ? "bg-primary/60" : "bg-border")} />)}</div>
      </div>

      <div className="grid flex-1 content-start gap-4 p-4">
        {step === "start" && <>
          <p className="flex items-center gap-2 text-xs text-fg-muted"><Sparkles className="size-3.5 text-primary" /> Filled in from {inc ? <Ref>{inc.ref}</Ref> : "your shift"}, your profile and this device. Check and continue.</p>
          <dl className="divide-y divide-border rounded-lg border border-border bg-surface text-sm">
            {[
              ["Statement type", `${kind === "witness" ? "Witness statement" : "Officer statement"}${continuationOf ? " (continuation)" : ""}`],
              ...(continuationOf ? [["Continues", <Ref key="c">{continuationOf}</Ref>]] : []),
              ["Reference", <Ref key="r">{ref}</Ref>],
              ["Incident", inc ? <span key="i"><Ref>{inc.ref}</Ref><span className="block text-xs text-fg-muted">{inc.title}</span></span> : "Not linked"],
              ["Date", longDate(startedAt)],
              ["Time started", <span key="t" className="font-mono">{hm(startedAt)}</span>],
              ["Place taken", `${site.name}${inc ? `, ${inc.zone}` : ""}`],
              ["Taken by", officer],
              ["Jurisdiction", <span key="j">{J.name} <span className="text-xs text-fg-muted">(set by {site.name})</span></span>],
            ].map(([k, v]) => <div key={k as string} className="grid grid-cols-[112px_1fr] gap-3 px-3.5 py-2.5"><dt className="text-fg-muted">{k}</dt><dd>{v}</dd></div>)}
          </dl>
          {kind === "witness" && <>
            <p className="text-2xs font-semibold uppercase tracking-wide text-fg-muted">How is the statement being taken?</p>
            <div className="grid grid-cols-2 gap-2">
              {([[false, "In person", Users, "Witness reads and signs on this device"], [true, "By telephone", Phone, "Witness signs or rejects from a secure link"]] as const).map(([r, l, Icon, sub]) => (
                <button key={l} onClick={() => {setRemote(r);setInitials({});setWitnessSig(null);setOfficerSig(null);setAgreed(false);}} aria-pressed={remote === r} className={cn("grid gap-1 rounded-lg border bg-surface p-3 text-left", remote === r ? "border-primary ring-1 ring-primary" : "border-border")}>
                  <Icon className="size-5 text-fg-muted" /><span className="text-sm font-semibold">{l}</span><span className="text-xs text-fg-muted">{sub}</span>
                </button>
              ))}
            </div>
          </>}
          {kind === "witness" && parties.length > 0 && !preset && <>
            <p className="text-2xs font-semibold uppercase tracking-wide text-fg-muted">People already recorded on this incident</p>
            <div className="grid gap-2">
              {parties.map((p) => (
                <button key={p.id} onClick={() => { setW(p); setIdx(idx + 1); }} className={cn("flex items-center gap-3 rounded-lg border bg-surface p-3 text-left", w.id === p.id ? "border-primary" : "border-border hover:border-border-strong")}>
                  <UserRound className="size-5 text-fg-muted" /><span className="flex-1"><span className="block text-sm font-semibold">{p.forenames} {p.surname.toUpperCase()}</span><span className="text-xs text-fg-muted">{p.role} · {p.occupation}</span></span><Badge tone="info">{p.role}</Badge>
                </button>
              ))}
              <button onClick={() => { setW({ id: "new", surname: "", forenames: "", dob: "", occupation: "", address: "", phone: "", role: "Witness" }); setIdx(idx + 1); }} className="flex items-center gap-3 rounded-lg border border-dashed border-border p-3 text-left text-sm text-fg-secondary"><Plus className="size-5" /> Someone else</button>
            </div>
          </>}
          {preset && <p className="rounded-md bg-primary-subtle/60 p-3 text-sm">Statement of <b>{preset.forenames} {preset.surname.toUpperCase()}</b> ({preset.role.toLowerCase()}), from the selected record.</p>}
        </>}

        {step === "person" && <>
          {w.id !== "new" && <p className="flex items-center gap-2 text-xs text-fg-muted"><Sparkles className="size-3.5 text-primary" /> Details selected from an existing record. Confirm them with the {w.role.toLowerCase()}.</p>}
          {s.can("records.persons") && <Button type="button" variant="secondary" onClick={() => setSheet("person")}><UserRound /> Choose a saved person</Button>}
          <div className="flex gap-1.5">{(["Witness", "Victim"] as const).map((r) => <button key={r} onClick={() => setW({ ...w, role: r })} className={cn("h-10 flex-1 rounded-md border text-sm", w.role === r ? "border-primary bg-primary-subtle font-semibold" : "border-border bg-surface")}>{roleLabel(r)}</button>)}</div>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Surname" required><Input value={w.surname} onChange={(e) => setW({ ...w, surname: e.target.value })} className="uppercase" /></Field>
            <Field label="Forenames" required><Input value={w.forenames} onChange={(e) => setW({ ...w, forenames: e.target.value })} /></Field>
          </div>
          <div className="grid grid-cols-[1fr_auto] items-end gap-3">
            <Field label="Date of birth"><Input type="date" value={w.dob} onChange={(e) => setW({ ...w, dob: e.target.value })} /></Field>
            <div className="pb-2.5">{age !== null ? <Badge tone={age >= 18 ? "success" : "warning"}>{age >= 18 ? "Over 18" : `Under 18 (${age})`}</Badge> : <Badge tone="outline">Age not given</Badge>}</div>
          </div>
          {age !== null && age < 18 && (
            <div className="grid gap-2 rounded-md border border-warning bg-warning-subtle/50 p-3">
              <p className="flex items-center gap-2 text-sm font-medium"><AlertTriangle className="size-4 text-warning" /> Under 18: a parent, guardian or appropriate adult should be present.</p>
              <Field label="Name and relationship of adult present" required><Input value={adult} onChange={(e) => setAdult(e.target.value)} /></Field>
            </div>
          )}
          <Field label="Occupation" required><Input value={w.occupation} onChange={(e) => setW({ ...w, occupation: e.target.value })} /></Field>
          <div className="grid gap-3 rounded-lg border border-border bg-surface-sunken p-3">
            <p className="flex items-center gap-1.5 text-xs font-medium text-fg-muted"><Lock className="size-3.5" /> Contact details are included in this restricted statement record.</p>
            <Field label="Address"><Input value={w.address} onChange={(e) => setW({ ...w, address: e.target.value })} /></Field>
            <Field label="Phone"><Input value={w.phone} onChange={(e) => setW({ ...w, phone: e.target.value })} /></Field>
            {remote && <Field label={dataSource === "api" ? "Witness email (optional)" : "Email for the approval link"} required={dataSource === "mock"} hint={dataSource === "api" ? "Vardren prepares a private link for you to share. It does not send an email." : "The witness gets a secure link and a reference to sign or reject the statement."}><Input type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="name@example.com" className={cn(!email && "border-warning bg-warning-subtle/60")} /></Field>}
          </div>
          <Field label="Interpreter" hint="Leave blank if not needed."><Input value={interpreter} onChange={(e) => setInterpreter(e.target.value)} placeholder="Language and interpreter name" /></Field>
          <Field label="Needs or support">
            <div className="flex flex-wrap gap-1.5">{["Reading difficulty: statement read aloud", "Hearing", "Visual", "Feels intimidated", "Medical condition"].map((n) => { const on = needs.includes(n); return <button key={n} type="button" onClick={() => setNeeds(on ? needs.filter((x) => x !== n) : [...needs, n])} className={cn("min-h-9 rounded-md border px-2.5 text-sm", on ? "border-primary bg-primary-subtle" : "border-border bg-surface text-fg-secondary")}>{on && <Check className="mr-1 inline size-3.5" />}{n}</button>; })}</div>
          </Field>
        </>}

        {step === "declaration" && <>
          <div className="rounded-lg border-2 border-brand bg-surface p-4 dark:border-light-blue">
            <p className="flex items-center justify-between text-2xs font-semibold uppercase tracking-wide text-fg-muted">{J.declarationTitle} · {J.name}<Badge tone="warning">Legal review needed</Badge></p>
            <p className="mt-2 text-md leading-relaxed">{DECLARATION(pages.length)}</p>
            {J.pageInitials === "required" && <p className="mt-1 text-xs text-fg-muted">The page count fills in automatically from the finished statement at read-back.</p>}
            <p className="mt-3 text-xs text-fg-muted">Read this to the {kind === "witness" ? roleLabel(w.role).toLowerCase() : "statement maker"} before taking the account. {LEGAL_REVIEW_NOTE}</p>
            <p className="mt-1 text-xs text-fg-muted">Basis: {J.basis}</p>
          </div>
          {kind === "witness" && needs.includes("Reading difficulty: statement read aloud") && <p className="text-sm text-fg-secondary">The declaration and statement will be read aloud. This is recorded on the statement.</p>}
          <label className="flex items-start gap-3 rounded-lg border border-border bg-surface p-3.5 text-sm">
            <Switch checked={declAck} onCheckedChange={setDeclAck} className="mt-0.5" />
            <span>{kind === "witness" ? (scots ? `${w.forenames || "The witness"} has been given this information and understands it.` : `${w.forenames || "The witness"} has read, or had read to them, the declaration and understands it.`) : (scots ? "I understand this statement may be given to Police Scotland and the Procurator Fiscal." : "I have read the declaration and understand it.")}</span>
          </label>
        </>}

        {step === "account" && <>
          <p className="text-xs text-fg-muted">Write in the {kind === "witness" ? "witness's" : "first person, in your"} own words. Tap a prompt to start a paragraph; everything already known is filled in.</p>
          <div className="-mx-4 flex gap-1.5 overflow-x-auto px-4 pb-0.5">
            {(kind === "witness" ? [
              ["Introduction", `I am ${fullName}${age !== null ? `, aged ${age}` : ""}. I am ${w.occupation ? `employed as ${w.occupation.charAt(0).toLowerCase()}${w.occupation.slice(1)}` : "…"}.`],
              ["Time and place", inc ? `On ${longDate(inc.reportedAt)} at about ${hm(inc.reportedAt)} hours I was at ${site.name}, ${inc.zone}.` : `On ${longDate(startedAt)} at about … hours I was at ${site.name}.`],
              ["What I saw", "I saw "],
              ["What happened next", "After this, "],
              ["Injury, damage or loss", "As a result of this "],
              ["Recognition", "I have / have not seen this person before. "],
            ] : [
              ["Introduction", `I am ${D.me.name}, ${s.role.name.toLowerCase()} employed by ${D.ORG.name}, SIA licence ${D.me.sia}, collar number ${D.me.collar}.`],
              ["On duty", inc ? `On ${longDate(inc.reportedAt)} I was on duty in uniform at ${site.name}, working the ${s.terms.shift.toLowerCase()} 07:00 to 19:00.` : `On ${longDate(startedAt)} I was on duty at ${site.name}.`],
              ["What I saw", "At about … hours I saw "],
              ["Actions taken", "I then "],
              ["Use of force", "I used the following force, which I believed was reasonable and necessary because "],
              ["Notes", "I made notes of these events in my pocket notebook, reference "],
            ]).filter(([l]) => !J.opening || !["Introduction", "Time and place", "On duty"].includes(l)).concat(J.opening ? [["Standard opening", openingText() ?? ""]] : []).map(([l, t]) => <button key={l} type="button" onClick={() => append(t)} className="min-h-9 shrink-0 rounded-full border border-border bg-surface px-3 text-sm hover:border-primary">+ {l}</button>)}
          </div>
          <div className="grid grid-cols-2 gap-2">
            <Button variant="secondary" onClick={() => setSheet("advokate")}><Eye /> Description (ADVOKATE)</Button>
            {kind === "officer" ? <Button variant="secondary" onClick={() => setSheet("notebook")}><NotebookPen /> From notebook</Button> : <Button variant="secondary" onClick={() => setSheet("exhibit")}><Paperclip /> Add {J.exhibitTerm.toLowerCase()}</Button>}
          </div>
          <div className="relative">
            <Textarea rows={14} value={text} onChange={(e) => {clearAcknowledgements();setText(e.target.value);}} className="pb-10 font-[inherit] text-[15px] leading-relaxed" placeholder="Statement text" aria-label="Statement account" />
            <button type="button" aria-label="Dictate" onClick={() => { if (dataSource === "api") { toast({ title: "Use device dictation", description: "Use your device keyboard microphone to dictate into this field." }); return; } setTimeout(() => append("The male then walked quickly towards the east mall exit holding the bag close to his body."), 900); }} className="absolute bottom-2 right-2 grid size-9 place-items-center rounded-md text-fg-muted hover:bg-surface-hover"><Mic className="size-4" /></button>
          </div>
          <p className="flex justify-between font-mono text-2xs text-fg-muted"><span>{text.trim() ? text.trim().split(/\s+/).length : 0} words</span><span>{pages.length} page{pages.length > 1 ? "s" : ""} at read-back</span></p>
        </>}

        {step === "exhibits" && <>
          <p className="text-xs text-fg-muted">{J.exhibitTerm}s come from Vardren Evidence: body-worn video, CCTV, photos and uploads. Labels use the maker&apos;s initials ({inits}) and a number.</p>
          {exhibits.length > 0 && <ul className="divide-y divide-border rounded-lg border border-border bg-surface">{exhibits.map((x) => <li key={x.id} className="flex items-center gap-3 px-3.5 py-2.5 text-sm"><span className="rounded bg-brand px-1.5 py-0.5 font-mono text-xs font-semibold text-white dark:bg-primary">{x.label}</span><span className="flex-1">{x.title}<span className="block"><Ref>{x.ref}</Ref></span></span><button aria-label="Remove" onClick={() => setExhibits(exhibits.filter((e) => e.id !== x.id))}><X className="size-4 text-fg-muted" /></button></li>)}</ul>}
          <Button variant="secondary" onClick={() => setSheet("exhibit")}><Plus /> Add from Vardren Evidence</Button>
          {exhibits.length === 0 && <p className="text-sm text-fg-muted">No exhibits. You can continue without any.</p>}
        </>}

        {step === "readback" && <>
          {remote && <p className="flex gap-2 rounded-md border border-primary/40 bg-primary-subtle/50 p-3 text-sm"><Phone className="mt-0.5 size-4 shrink-0 text-primary" /> Read the statement back to {w.forenames || "the witness"} over the phone. They will read it again and sign or reject it from the link.</p>}
          <p className="text-xs text-fg-muted">{remote ? "Lines lock in blocks of 10 as the statement is written." : kind === "witness" ? `Hand the device to ${w.forenames || "the witness"}, or read the statement aloud. They initial each page.` : "Read your statement through before signing."}</p>
          {pages.map((pg, i) => (
            <article key={i} className="rounded-lg border border-border bg-white p-4 text-[#101D32] shadow-sm dark:bg-surface dark:text-fg">
              <header className="flex items-baseline justify-between border-b border-border pb-2 text-xs">
                <span className="font-semibold">Statement of {fullName || "—"}</span><span className="font-mono">Page {i + 1} of {pages.length} · {ref}</span>
              </header>
              {i === 0 && !scots && <p className="mt-2 border-b border-dashed border-border pb-2 text-xs italic">{DECLARATION(pages.length)}</p>}
              <LineBlocks text={pg} startLine={pages.slice(0, i).reduce((n, p) => n + toLines(p).length + 1, 0)} />
              {kind === "witness" && !remote && J.pageInitials === "required" && (
                <footer className="mt-3 flex items-center justify-end gap-2 border-t border-border pt-2 text-xs">
                  Initials
                  {initials[i] ? <button onClick={() => setInitials({ ...initials, [i]: "" })} className="rounded border border-success bg-success-subtle px-2 py-1 font-mono font-semibold">{initials[i]} ✓</button>
                    : <Button size="sm" variant="secondary" disabled={declined} onClick={() => setInitials({ ...initials, [i]: inits })}>Witness initials page {i + 1}</Button>}
                </footer>
              )}
            </article>
          ))}
          {kind === "witness" && !remote && J.pageInitials === "optional" && <label className="flex items-start gap-3 rounded-md border border-primary bg-surface p-3.5 text-sm"><Switch checked={agreed} onCheckedChange={setAgreed} className="mt-0.5" /><span>{w.forenames || "The witness"} has read the statement, or had it read to them, and agrees it is an accurate record of what they said.</span></label>}
          {kind === "witness" && !remote && <label className="flex items-center justify-between gap-3 rounded-md border border-border bg-surface p-3 text-sm">{J.pageInitials === "required" ? "Witness does not want to initial or sign" : "Witness does not agree the statement is accurate"}<Switch checked={declined} onCheckedChange={setDeclined} /></label>}
          <Button variant="ghost" onClick={() => setIdx(steps.indexOf("account" as never))}><PenLine /> Make changes before signing</Button>
        </>}

        {step === "sign" && <>
          {kind === "witness" && (declined ? (
            <Field label={J.pageInitials === "required" ? "Reason the witness declined to sign" : "What the witness disagrees with"} required hint="Record their words where possible."><Textarea rows={3} value={declinedReason} onChange={(e) => setDeclinedReason(e.target.value)} /></Field>
          ) : (
            <Field label={`Signature of ${fullName}`} required={J.witnessSignature === "required"} hint={J.signatureNote}><SignaturePad value={witnessSig} onChange={setWitnessSig} signer={fullName} /></Field>
          ))}
          <Field label={kind === "witness" ? `Statement taken by ${officer}` : `Signature of ${officer}`} required><SignaturePad value={officerSig} onChange={setOfficerSig} signer={officer} /></Field>
          <p className="font-mono text-2xs text-fg-muted">Started {hm(startedAt)} · {site.name}{interpreter && ` · interpreter: ${interpreter}`}</p>
        </>}

        {step === "care" && <>
          <Field label={J.courtQuestion} required>
            <div className="flex gap-1.5">{["Yes", "No", "Not sure"].map((o) => <button key={o} type="button" onClick={() => setCare({ ...care, court: o })} className={cn("h-11 flex-1 rounded-md border text-sm", care.court === o ? "border-primary bg-primary-subtle font-semibold" : "border-border bg-surface")}>{o}</button>)}</div>
          </Field>
          <Field label={J.shareQuestion} required>
            <div className="flex gap-1.5">{["Yes", "No"].map((o) => <button key={o} type="button" onClick={() => setCare({ ...care, share: o })} className={cn("h-11 flex-1 rounded-md border text-sm", care.share === o ? "border-primary bg-primary-subtle font-semibold" : "border-border bg-surface")}>{o}</button>)}</div>
          </Field>
          {J.victimStatement && w.role === "Victim" && <label className="flex items-center justify-between gap-3 rounded-md border border-border bg-surface p-3 text-sm">{J.victimStatement}<Switch checked={vps} onCheckedChange={setVps} /></label>}
          <Field label="Dates to avoid (next 3 months)"><Input value={care.avoid} onChange={(e) => setCare({ ...care, avoid: e.target.value })} placeholder="e.g. 22–30 Dec, holiday" /></Field>
          <Field label="Preferred contact"><div className="flex gap-1.5">{["Phone", "Email", "Via employer"].map((o) => <button key={o} type="button" onClick={() => setCare({ ...care, contact: o })} className={cn("h-10 flex-1 rounded-md border text-sm", care.contact === o ? "border-primary bg-primary-subtle font-semibold" : "border-border bg-surface")}>{o}</button>)}</div></Field>
          <Field label="Support offered or needed"><Textarea rows={2} value={care.support} onChange={(e) => setCare({ ...care, support: e.target.value })} placeholder={w.role === "Victim" ? (scots ? "e.g. Victim Support Scotland details given" : "e.g. Victim Support details given") : ""} /></Field>
          <ul className="grid gap-1.5 rounded-md bg-neutral-subtle p-3 text-xs text-fg-secondary">{J.careNotes.map((n) => <li key={n}>• {n}</li>)}<li className="text-fg-muted">{LEGAL_REVIEW_NOTE}</li></ul>
        </>}

        {step === "submit" && <>
          <dl className="divide-y divide-border rounded-lg border border-border bg-surface text-sm">
            {[
              ["Maker", fullName], ["Pages", `${pages.length}${kind === "witness" ? `, initialled ${Object.values(initials).filter(Boolean).length}/${pages.length}` : ""}`], ["Exhibits", exhibits.map((x) => x.label).join(", ") || "None"],
              ["Jurisdiction", J.name], ["Signed", kind === "officer" ? "By you" : declined ? (scots ? "Witness disputes accuracy" : "Declined by witness") : witnessSig ? "Witness and officer" : "Officer (witness agreed accuracy)"], ...(kind === "witness" ? [["Court", care.court], ["Share with police", care.share]] : []),
              ["Incident", inc?.ref ?? "Not linked"],
            ].map(([k, v]) => <div key={k} className="grid grid-cols-[120px_1fr] gap-3 px-3.5 py-2.5"><dt className="text-fg-muted">{k}</dt><dd>{v}</dd></div>)}
          </dl>
          <p className="flex gap-2 rounded-md bg-neutral-subtle p-3 text-xs"><Lock className="size-4 shrink-0" /> Submitting locks the statement. Later corrections are taken as a further statement and the original stays unchanged.</p>
        </>}
      </div>

      <div className="px-4 pb-3"><Button variant="secondary" disabled={submitting} onClick={saveDraft}>Save draft and exit</Button></div>
      {/* Bottom action bar */}
      <div className="sticky bottom-0 z-20 grid grid-cols-[auto_1fr] gap-2 border-t border-border bg-surface p-3">
        <Button variant="secondary" size="lg" onClick={() => (idx === 0 ? onExit() : setIdx(idx - 1))}>{idx === 0 ? "Cancel" : "Back"}</Button>
        {step === "submit"
          ? <Button size="lg" loading={submitting} onClick={submit}>{remote ? <><Send /> {dataSource === "api" ? "Prepare witness approval link" : "Send to witness to sign"}</> : <><FileSignature /> Submit and lock</>}</Button>
          : <Button size="lg" disabled={!canNext} onClick={goNext}>{step === "readback" ? "Read back complete" : step === "declaration" ? (scots ? "Information given" : "Declaration read") : "Continue"}</Button>}
      </div>

      <Drawer open={sheet === "person"} onOpenChange={(open) => !open && setSheet(null)}>
        <DrawerContent side="bottom" title="Choose a saved person" description="Select a person and confirm their details before continuing.">
          <div className="grid gap-3 p-4"><Input value={personQuery} onChange={(event) => setPersonQuery(event.target.value)} placeholder="Search name or reference" aria-label="Search saved people" />
            <ul className="max-h-[50vh] overflow-y-auto">{savedPeople.filter((person) => `${person.title} ${person.ref}`.toLowerCase().includes(personQuery.trim().toLowerCase())).slice(0, 50).map((person) => <li key={person.ref}><button type="button" className="flex w-full items-center gap-3 rounded-md p-3 text-left hover:bg-surface-hover" onClick={() => selectPerson(person)}><UserRound className="size-4"/><span className="flex-1">{person.title}</span><Ref>{person.ref}</Ref></button></li>)}</ul>
            {!savedPeople.some((person) => `${person.title} ${person.ref}`.toLowerCase().includes(personQuery.trim().toLowerCase())) && <p className="text-sm text-fg-muted">No matching saved people. Enter the details below.</p>}
          </div>
        </DrawerContent>
      </Drawer>
      <EvidencePicker open={sheet === "exhibit"} onOpenChange={(o) => !o && setSheet(null)} incidentRef={incidentRef || undefined} exclude={exhibits.map((x) => x.ref)} onPick={addExhibit} title={`Add a ${J.exhibitTerm.toLowerCase()}`} />
      <Drawer open={sheet === "advokate"} onOpenChange={(o) => !o && setSheet(null)}>
        <DrawerContent side="bottom" title="Description and identification" description="ADVOKATE prompts. Only what the witness tells you is added to the statement.">
          <Advokate onInsert={(t) => { append(t); setSheet(null); }} />
        </DrawerContent>
      </Drawer>
      <Drawer open={sheet === "notebook"} onOpenChange={(o) => !o && setSheet(null)}>
        <DrawerContent side="bottom" title="Insert from your notebook" description="Finalised entries only. The notebook reference is added so the statement can be checked against it.">
          <ul className="max-h-[60vh] divide-y divide-border overflow-y-auto">
            {[...s.notebook].filter((n) => n.state === "finalised").sort((a, b) => Number(b.incidentRef === incidentRef) - Number(a.incidentRef === incidentRef)).map((n) => (
              <li key={n.id}><button className="grid w-full gap-1 px-5 py-3 text-left hover:bg-surface-hover" onClick={() => { append(`At about ${hm(n.at)} hours, ${n.text.charAt(0).toLowerCase()}${n.text.slice(1)}${n.amendments.length ? ` ${n.amendments.map((a) => a.text).join(" ")}` : ""} (pocket notebook ${n.ref})`); setSheet(null); toast({ title: "Inserted from notebook", description: n.ref }); }}>
                <span className="flex items-center gap-2 text-xs"><Ref>{n.ref}</Ref><span className="font-mono">{hm(n.at)}</span>{n.incidentRef === incidentRef && incidentRef && <Badge tone="info">This incident</Badge>}</span>
                <span className="line-clamp-2 text-sm">{n.text}</span>
              </button></li>
            ))}
          </ul>
        </DrawerContent>
      </Drawer>
    </div>
  );
}

function Advokate({ onInsert }: { onInsert: (t: string) => void }) {
  const [d, setD] = React.useState<Record<string, string>>({});
  const fields: [string, string, string][] = [
    ["desc", "Description", "e.g. male, white, 30–40, about 180cm, slim, short dark hair, grey hooded top, black holdall"],
    ["A", "Amount of time under observation", "e.g. about 2 minutes"],
    ["D", "Distance", "e.g. about 5 metres"],
    ["V", "Visibility", "e.g. good, store lighting"],
    ["O", "Obstructions", "e.g. none / shelving partly blocked view"],
    ["K", "Known or seen before", "e.g. not known; seen once last week"],
    ["A2", "Any reason to remember", "e.g. he looked directly at me"],
    ["T", "Time since seen", "e.g. about 20 minutes"],
    ["E", "Errors or differences from first description", "e.g. none"],
  ];
  const build = () => [
    d.desc && `The person I saw was ${d.desc}.`,
    d.A && `I watched them for ${d.A}`, d.D && `from a distance of ${d.D}.`, d.V && `Visibility was ${d.V}.`, d.O && `My view was ${/^none$/i.test(d.O) ? "not obstructed" : `obstructed by ${d.O}`}.`,
    d.K && `${d.K.charAt(0).toUpperCase()}${d.K.slice(1)}.`, d.A2 && `I remember them because ${d.A2}.`, d.T && `It was ${d.T} between seeing them and giving this description.`, d.E && `Differences from my first description: ${d.E}.`,
  ].filter(Boolean).join(" ").replace(/ for ([^.]*?) from/, " for $1, from");
  return (
    <div className="grid max-h-[65vh] gap-3 overflow-y-auto p-5">
      {fields.map(([k, l, ph]) => <Field key={k} label={k === "desc" ? l : `${k[0]} · ${l}`}><Input value={d[k] ?? ""} onChange={(e) => setD({ ...d, [k]: e.target.value })} placeholder={ph} /></Field>)}
      <Button disabled={!build()} onClick={() => onInsert(build())}><BookOpenCheck /> Add to statement</Button>
    </div>
  );
}


/** Statement text shown as numbered lines, locked in blocks of 10. */
function LineBlocks({ text, startLine }: { text: string; startLine: number }) {
  const lines = toLines(text);
  if (!text.trim()) return <p className="mt-3 text-sm text-fg-muted">No text</p>;
  return (
    <div className="mt-3 grid">
      {lines.map((l, i) => {
        const n = startLine + i + 1;
        return (
          <React.Fragment key={i}>
            <div className="grid grid-cols-[1.75rem_1fr] gap-2 text-[13.5px] leading-relaxed"><span className="select-none pt-0.5 text-right font-mono text-2xs text-fg-muted">{n % 5 === 0 ? n : ""}</span><span className="min-h-[1.6em]">{l}</span></div>
            {n % 10 === 0 && <div className="my-1 flex items-center gap-2 font-mono text-2xs uppercase tracking-wide text-fg-muted"><span className="h-px flex-1 border-t border-dashed border-border-strong" /><Lock className="size-3" /> Lines {n - 9}–{n} locked<span className="h-px flex-1 border-t border-dashed border-border-strong" /></div>}
          </React.Fragment>
        );
      })}
    </div>
  );
}
