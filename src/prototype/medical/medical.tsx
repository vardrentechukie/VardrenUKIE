"use client";
import { downloadRecordPdf, recordText } from "../documents/record-pdf";
import * as React from "react";
import { useOperationalWriteStatus } from "../operational-collection";
import {
  Ambulance, Stethoscope, ClipboardList, Clock, Plus, Lock, ShieldCheck, FileDown, History, PenLine, Check, CircleCheck, CircleDashed,
  AlertTriangle, UserRound, Activity, HeartPulse, Syringe, FileSignature, ArrowRightLeft, Flag, ChevronRight, EyeOff, Copy,
} from "lucide-react";
import { ResponsiveContainer, LineChart, Line, XAxis, YAxis, Tooltip, CartesianGrid, Legend } from "recharts";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Ref, Timestamp } from "@/components/ui/ref";
import { RestrictionBadge, StatusDot } from "@/components/ui/status";
import { Field } from "@/components/ui/field";
import { Input, Textarea } from "@/components/ui/input";
import { Switch } from "@/components/ui/checkbox";
import { RestrictedState } from "@/components/patterns/states";
import { ConfirmDialog } from "@/components/patterns/confirm-dialog";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { toast } from "@/components/ui/toast";
import { BodyDiagram, SignaturePad, type BodyMark } from "../forms/widgets";
import { useVardren, D, nextRef } from "../store";
import { Body, ScreenHeader, SectionTitle, Group, KV, ListRow, Chips } from "../mobile/kit";
import type { MedicalIncident } from "@/services/mock/data/ops";

const nowIso = () => new Date().toISOString();
const hm = (iso?: string) => (iso ? new Date(iso).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", timeZone: "UTC" }) : "—");

const statusLabel: Record<MedicalIncident["status"], string> = { awaiting: "Awaiting assistance", assigned: "Assigned", "on-scene": "On scene", transporting: "Transporting", documentation: "Documentation", complete: "Complete" };
const docTone = { "not-started": "neutral", "in-progress": "info", "awaiting-review": "warning", finalised: "success" } as const;
const docLabel = { "not-started": "Not started", "in-progress": "In progress", "awaiting-review": "Awaiting clinical review", finalised: "Finalised" };

function PriorityChip({ p }: { p?: "P1" | "P2" | "P3" }) {
  if (!p) return <Badge tone="outline">Not triaged</Badge>;
  return <Badge tone={p === "P1" ? "critical" : p === "P2" ? "warning" : "neutral"}>{p}</Badge>;
}

/* ================= Medical dashboard ================= */
export function MedicalDashboard() {
  const s = useVardren();
  const clinical = s.can("medical.clinical");
  const md = s.medical;
  const active = md.filter((m) => m.status !== "complete" && m.status !== "awaiting");
  const awaiting = md.filter((m) => m.status === "awaiting");
  const outstanding = md.filter((m) => m.documentation !== "finalised" && m.documentation !== "not-started");
  const done = md.filter((m) => m.status === "complete");
  const responders = s.staff.filter((x) => x.kind === "Medical responder");
  const amb = md.filter((m) => m.ambulance && !m.ambulance.departed);
  const assign = (m: MedicalIncident) => {
    s.setMedical((xs) => xs.map((x) => (x.id === m.id ? { ...x, status: "assigned", responders: [D.me.name], priority: x.priority ?? "P3" } : x)));
    s.log("Assigned to medical incident", m.ref);
    toast({ tone: "success", title: "You are assigned", description: `${m.ref} · ${m.location}` });
  };
  return (
    <>
      <ScreenHeader title="Vardren Medical" subtitle={`${s.site.name} · medical operations`} actions={clinical ? <Button size="sm" onClick={() => s.nav.push("eprf", { id: "new" })}><Plus /> ePRF</Button> : <Button size="sm" onClick={() => s.nav.push("app", { appId: "first-aid", mode: "new" })}><Plus /> First aid</Button>} />
      <Body>
        <div className="grid grid-cols-2 gap-2">
          {[
            { label: "Active", v: active.length, Icon: Activity },
            { label: "Awaiting assistance", v: awaiting.length, Icon: Clock, tone: awaiting.length ? "warning" : undefined },
            { label: "Ambulances", v: amb.length, Icon: Ambulance },
            { label: "Docs outstanding", v: outstanding.length, Icon: ClipboardList },
          ].map(({ label, v, Icon, tone }) => (
            <div key={label} className="grid gap-1 rounded-lg border border-border bg-surface p-3">
              <Icon className={cn("size-4 text-fg-muted", tone === "warning" && "text-warning")} />
              <span className="font-mono text-2xl font-semibold tabular">{v}</span>
              <span className="text-xs text-fg-muted">{label}</span>
            </div>
          ))}
        </div>

        {awaiting.length > 0 && <>
          <SectionTitle>Awaiting assistance</SectionTitle>
          {awaiting.map((m) => (
            <div key={m.id} className="grid gap-2 rounded-lg border border-warning bg-warning-subtle/40 p-3.5">
              <div className="flex items-center gap-2"><PriorityChip p={m.priority} /><Ref>{m.ref}</Ref><span className="ml-auto text-xs text-fg-muted">Reported <Timestamp iso={m.reportedAt} /></span></div>
              <p className="font-semibold">{m.complaint}</p>
              <p className="text-sm text-fg-secondary">{m.location}</p>
              <Button onClick={() => assign(m)}><Check /> Accept and attend</Button>
            </div>
          ))}
        </>}

        <SectionTitle>Active</SectionTitle>
        <Group>
          {active.map((m) => (
            <ListRow key={m.id} icon={Stethoscope} title={<span className="flex items-center gap-2"><PriorityChip p={m.priority} />{m.complaint}</span>}
              meta={<>{statusLabel[m.status]} · {m.location} · {m.responders.join(", ") || "unassigned"}{m.ambulance && " · ambulance requested"}</>}
              onClick={() => (clinical ? s.nav.push("eprf", { id: m.id }) : s.nav.push("medical-summary", { id: m.id }))} />
          ))}
        </Group>

        <SectionTitle>Responders</SectionTitle>
        <Group>
          {responders.map((r) => (
            <div key={r.id} className="flex min-h-12 items-center gap-3 px-3.5 py-2 text-sm">
              <StatusDot tone={r.status === "available" ? "success" : r.status === "needs-assistance" ? "critical" : "info"} label={r.status.replace("-", " ")} />
              <span className="flex-1 font-medium">{r.name}</span><span className="font-mono text-xs text-fg-muted">{r.callsign}</span><span className="text-xs text-fg-muted">{r.zone}</span>
            </div>
          ))}
        </Group>

        <SectionTitle>Ambulance requests</SectionTitle>
        <Group>
          {md.filter((m) => m.ambulance).map((m) => (
            <ListRow key={m.id} icon={Ambulance} title={<><Ref>{m.ambulance!.ref ?? "Ref pending"}</Ref></>}
              meta={<>Requested {hm(m.ambulance!.requested)}{m.ambulance!.arrived ? ` · arrived ${hm(m.ambulance!.arrived)}` : " · awaiting arrival"}{m.ambulance!.destination ? ` · ${m.ambulance!.destination}` : ""}</>}
              right={<Badge tone={m.ambulance!.departed ? "success" : "info"}>{m.ambulance!.departed ? "Departed" : "Requested"}</Badge>} />
          ))}
        </Group>

        <SectionTitle>Documentation and handovers</SectionTitle>
        <Group>
          {[...outstanding, ...done.filter((d) => !outstanding.includes(d))].map((m) => (
            <ListRow key={m.id} icon={ClipboardList} title={<><Ref>{m.ref}</Ref> · {clinical ? m.patientInitials : "Patient"}</>} meta={m.complaint}
              right={<Badge tone={docTone[m.documentation]}>{docLabel[m.documentation]}</Badge>}
              onClick={() => (clinical ? s.nav.push("eprf", { id: m.id }) : s.nav.push("medical-summary", { id: m.id }))} />
          ))}
        </Group>
        <p className="text-xs text-fg-muted">Medical records are held separately from security records. Security staff see only that medical assistance was provided.</p>
      </Body>
    </>
  );
}

/** Redacted summary shown to users without clinical access. */
export function MedicalSummary() {
  const s = useVardren();
  const m = s.medical.find((x) => x.id === s.screen.params?.id) ?? s.medical[0];
  return (
    <>
      <ScreenHeader title="Medical assistance" subtitle={<Ref>{m.ref}</Ref>} />
      <Body>
        <Group>
          <KV k="Status" v={statusLabel[m.status]} />
          <KV k="Location" v={m.location} />
          <KV k="Reported" v={<Timestamp iso={m.reportedAt} />} />
          <KV k="Responders" v={m.responders.join(", ") || "—"} />
          <KV k="Ambulance" v={m.ambulance ? "Requested" : "Not requested"} />
        </Group>
        <RestrictedState reason="Clinical details, patient identity and treatment are restricted to authorised clinical staff. Your view shows only that medical assistance was provided." />
      </Body>
    </>
  );
}

/* ================= ePRF list ================= */
export function EprfList() {
  const s = useVardren();
  const [f, setF] = React.useState<"all" | "open" | "review" | "final">("open");
  if (!s.can("medical.clinical")) return <><ScreenHeader title="Patient report forms" /><Body><RestrictedState reason="ePRFs are restricted clinical records. Your role does not include clinical access." /></Body></>;
  const list = s.medical.filter((m) => f === "all" || (f === "open" ? ["not-started", "in-progress"].includes(m.documentation) : f === "review" ? m.documentation === "awaiting-review" : m.documentation === "finalised"));
  return (
    <>
      <ScreenHeader title="Patient report forms" subtitle="Restricted clinical records · every view is audited" actions={<Button size="sm" onClick={() => s.nav.push("eprf", { id: "new" })}><Plus /> New</Button>} />
      <Body>
        <Chips value={f} onChange={setF} options={[{ id: "open", label: "Open" }, { id: "review", label: "Awaiting review" }, { id: "final", label: "Finalised" }, { id: "all", label: "All" }]} />
        <Group>
          {list.map((m) => (
            <ListRow key={m.id} icon={ClipboardList} title={<span className="flex items-center gap-2"><Ref>{m.ref}</Ref> {m.patientInitials}</span>} meta={<>{m.complaint} · <Timestamp iso={m.reportedAt} /></>}
              right={<Badge tone={docTone[m.documentation]}>{docLabel[m.documentation]}</Badge>} onClick={() => s.nav.push("eprf", { id: m.id })} />
          ))}
          {list.length === 0 && <p className="p-6 text-center text-sm text-fg-muted">No records.</p>}
        </Group>
      </Body>
    </>
  );
}

/* ================= ePRF ================= */
type Obs = { id: string; at: string; rr: string; spo2: string; hr: string; sys: string; dia: string; temp: string; e: string; v: string; m: string; bg: string; pain: string; avpu: string };
type Med = { id: string; drug: string; dose: string; route: string; at: string; by: string };
export type Eprf = {
  times: Record<"call" | "arrival" | "contact" | "departure", string>;
  patient: { unknown: boolean; name: string; dob: string; age: string; sex: string; address: string; nok: string; gp: string };
  complaint: string; circumstances: string;
  sample: { signs: string; allergies: string; nkda: boolean; meds: string; past: string; lastIntake: string; events: string };
  abcde: Record<"a" | "b" | "c" | "d" | "e", { finding: string; notes: string }>;
  obs: Obs[]; marks: BodyMark[];
  interventions: string[]; meds: Med[];
  consent: { type: string; capacityNotes: string; infoGiven: boolean; sig: { data: string; at: string; by: string } | null; refused: boolean };
  ambulance: { requested: string; ref: string; category: string; arrived: string; departed: string; destination: string; crew: string };
  handoverFormat: "ATMIST" | "SBAR"; handoverText: string; handoverTo: string;
  outcome: string; outcomeNotes: string;
  clinicianSig: { data: string; at: string; by: string } | null;
  state: "draft" | "finalised" | "awaiting-review"; amendments: { at: string; by: string; text: string; reason: string }[];
};

const T = (h: string) => `2026-12-05T${h}:00Z`;
function seed(m?: MedicalIncident): Eprf {
  const demo = false;
  const o = (at: string, rr: string, spo2: string, hr: string, sys: string, dia: string, e: string, v: string, mm: string, pain: string): Obs => ({ id: at, at: T(at), rr, spo2, hr, sys, dia, temp: "36.8", e, v, m: mm, bg: "", pain, avpu: "A" });
  return {
    times: { call: m?.reportedAt ?? nowIso(), arrival: demo ? T("21:45") : "", contact: demo ? T("21:46") : "", departure: "" },
    patient: demo ? { unknown: false, name: "K. B— (redacted in prototype)", dob: "", age: "24", sex: "Female", address: "", nok: "Friend present (J.)", gp: "" } : { unknown: false, name: "", dob: "", age: "", sex: "", address: "", nok: "", gp: "" },
    complaint: m?.complaint ?? "", circumstances: demo ? "Struck to face by another patron at front of stage barrier. No reported loss of consciousness. Walked to barrier pit with steward." : "",
    sample: demo ? { signs: "Swelling and bleeding to left cheek, reports pain 6/10.", allergies: "", nkda: true, meds: "Nil regular", past: "Asthma (mild)", lastIntake: "Drink 21:15", events: "As above" } : { signs: "", allergies: "", nkda: false, meds: "", past: "", lastIntake: "", events: "" },
    abcde: {
      a: { finding: demo ? "Patent" : "", notes: "" }, b: { finding: demo ? "Normal effort" : "", notes: "" }, c: { finding: demo ? "Minor external bleeding" : "", notes: demo ? "Controlled with direct pressure" : "" },
      d: { finding: demo ? "Alert" : "", notes: demo ? "Pupils equal and reactive" : "" }, e: { finding: demo ? "Injury noted" : "", notes: demo ? "Left cheek, see body map" : "" },
    },
    obs: demo ? [o("21:47", "18", "98", "104", "132", "84", "4", "5", "6", "6"), o("21:57", "16", "98", "96", "128", "82", "4", "5", "6", "5"), o("22:07", "16", "99", "90", "124", "80", "4", "5", "6", "4")] : [],
    marks: demo ? [{ id: "bm1", view: "front", x: 44, y: 12, kind: "Swelling", note: "Left cheek, approx 3cm", at: T("21:48") }, { id: "bm2", view: "front", x: 45, y: 14, kind: "Cut", note: "1cm laceration below left eye", at: T("21:48") }] : [],
    interventions: demo ? ["Direct pressure", "Cold compress"] : [], meds: [],
    consent: { type: demo ? "Verbal" : "", capacityNotes: "", infoGiven: demo, sig: null, refused: false },
    ambulance: m?.ambulance ? { requested: m.ambulance.requested, ref: m.ambulance.ref ?? "", category: "Advised by SAS", arrived: m.ambulance.arrived ?? "", departed: m.ambulance.departed ?? "", destination: m.ambulance.destination ?? "", crew: "" } : { requested: "", ref: "", category: "", arrived: "", departed: "", destination: "", crew: "" },
    handoverFormat: "ATMIST", handoverText: "", handoverTo: "",
    outcome: m?.status === "complete" ? "Discharged on scene" : "", outcomeNotes: "",
    clinicianSig: null, state: m?.documentation === "finalised" ? "finalised" : m?.documentation === "awaiting-review" ? "awaiting-review" : "draft", amendments: [],
  };
}

const sections = [
  { id: "incident", label: "Incident and times", Icon: Clock },
  { id: "patient", label: "Patient", Icon: UserRound },
  { id: "complaint", label: "Presenting complaint", Icon: Stethoscope },
  { id: "history", label: "History (SAMPLE)", Icon: ClipboardList },
  { id: "abcde", label: "Primary survey (ABCDE)", Icon: HeartPulse },
  { id: "obs", label: "Observations", Icon: Activity },
  { id: "body", label: "Body map", Icon: UserRound },
  { id: "treatment", label: "Treatment", Icon: Syringe },
  { id: "consent", label: "Consent and capacity", Icon: FileSignature },
  { id: "ambulance", label: "Ambulance", Icon: Ambulance },
  { id: "handover", label: "Clinical handover", Icon: ArrowRightLeft },
  { id: "outcome", label: "Outcome", Icon: Flag },
  { id: "finalise", label: "Review and finalise", Icon: Lock },
] as const;
type SecId = (typeof sections)[number]["id"];

function Opts({ value, onChange, options, disabled }: { value: string; onChange: (v: string) => void; options: string[]; disabled?: boolean }) {
  return (
    <div className="flex flex-wrap gap-1.5" role="radiogroup">
      {options.map((o) => (
        <button key={o} type="button" role="radio" aria-checked={value === o} disabled={disabled} onClick={() => onChange(value === o ? "" : o)}
          className={cn("min-h-10 rounded-md border px-3 text-sm", value === o ? "border-primary bg-primary-subtle font-medium text-primary-subtle-foreground" : "border-border bg-surface text-fg-secondary", disabled && "opacity-60")}>{o}</button>
      ))}
    </div>
  );
}

function TimeField({ label, value, onChange, disabled }: { label: string; value: string; onChange: (v: string) => void; disabled?: boolean }) {
  return (
    <Field label={label}>
      <div className="flex gap-2">
        <Input readOnly value={value ? hm(value) : ""} placeholder="Not recorded" className="font-mono" />
        <Button variant="secondary" disabled={disabled} onClick={() => onChange(nowIso())}>Now</Button>
      </div>
    </Field>
  );
}

const done = (r: Eprf, id: SecId): boolean => {
  switch (id) {
    case "incident": return !!r.times.contact;
    case "patient": return r.patient.unknown || !!(r.patient.name && (r.patient.age || r.patient.dob));
    case "complaint": return !!r.complaint;
    case "history": return !!(r.sample.signs && (r.sample.nkda || r.sample.allergies));
    case "abcde": return Object.values(r.abcde).every((x) => x.finding);
    case "obs": return r.obs.length > 0;
    case "body": return true;
    case "treatment": return true;
    case "consent": return !!r.consent.type;
    case "ambulance": return true;
    case "handover": return true;
    case "outcome": return !!r.outcome;
    case "finalise": return r.state !== "draft";
  }
};

export function Eprf() {
  const s = useVardren();
  const writeStatus = useOperationalWriteStatus();
  const id = s.screen.params?.id ?? "new";
  const mi = s.medical.find((x) => x.id === id);
  const [ref] = React.useState(() => mi?.ref ?? (s.clinicalReports.some((item) => item.ref === id) ? id : nextRef("MED-" + s.site.code)));
  const saved = s.clinicalReports.find((item) => item.ref === ref);
  const [r, setReport] = React.useState<Eprf>(() => saved?.report ?? seed(mi));
  const setR: React.Dispatch<React.SetStateAction<Eprf>> = (action) => {
    const next = typeof action === "function" ? action(r) : action;
    setReport(next);
    s.setClinicalReports((items) => [{ id: ref, ref, report: next }, ...items.filter((item) => item.ref !== ref)]);
  };
  const [sec, setSec] = React.useState<SecId | null>(null);
  const [amendOpen, setAmendOpen] = React.useState(false);
  const [finalOpen, setFinalOpen] = React.useState(false);
  const [auditOpen, setAuditOpen] = React.useState(false);
  React.useEffect(() => { s.log("Viewed clinical record", ref); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  if (!s.can("medical.clinical")) return <><ScreenHeader title="Patient report form" /><Body><RestrictedState reason="This is a restricted clinical record. Only authorised clinical staff can open it. Your attempt has been recorded." /></Body></>;

  const locked = r.state !== "draft";
  const up = <K extends keyof Eprf>(k: K, v: Eprf[K]) => setR((x) => ({ ...x, [k]: v }));
  const completed = sections.filter((x) => done(r, x.id)).length;

  if (!sec) return (
    <>
      <ScreenHeader title="Patient report form" subtitle={<><Ref>{ref}</Ref>{mi?.incidentRef && <> · <Ref>{mi.incidentRef}</Ref></>}</>}
        actions={<Button size="icon-sm" variant="ghost" aria-label="Audit trail" onClick={() => setAuditOpen(true)}><History /></Button>} />
      <Body>
        <div className="flex flex-wrap items-center gap-1.5"><RestrictionBadge level="restricted" /><Badge tone="outline"><EyeOff /> Separate from security records</Badge>
          <Badge tone={r.state === "finalised" ? "success" : r.state === "awaiting-review" ? "warning" : "info"}>{r.state === "finalised" ? <><Lock /> Finalised</> : r.state === "awaiting-review" ? "Awaiting clinical review" : writeStatus === "failed" ? "Draft · not synced" : writeStatus === "queued" ? "Draft · saved on device" : writeStatus === "saving" ? "Draft · saving…" : "Draft · saved"}</Badge></div>
        <div className="grid gap-1.5 rounded-lg border border-border bg-surface p-3.5">
          <div className="flex items-center justify-between text-sm"><span className="font-medium">{r.patient.unknown ? "Unknown patient" : r.patient.name || "Patient not yet recorded"}</span><span className="text-xs text-fg-muted">{completed} of {sections.length} sections</span></div>
          <div className="h-1.5 overflow-hidden rounded-full bg-neutral-subtle"><div className="h-full bg-primary" style={{ width: `${(completed / sections.length) * 100}%` }} /></div>
          <p className="text-xs text-fg-muted">{r.complaint || "No presenting complaint yet"}{r.obs.length > 0 && ` · last obs ${hm(r.obs[r.obs.length - 1].at)}`}</p>
        </div>
        <Group>
          {sections.map((x) => (
            <button key={x.id} onClick={() => setSec(x.id)} className="flex min-h-14 w-full items-center gap-3 px-3.5 text-left hover:bg-surface-hover">
              {done(r, x.id) ? <CircleCheck className="size-5 text-success" /> : <CircleDashed className="size-5 text-fg-muted" />}
              <x.Icon className="size-4 text-fg-muted" />
              <span className="flex-1 text-sm font-medium">{x.label}</span>
              {x.id === "obs" && <span className="text-xs text-fg-muted">{r.obs.length} sets</span>}
              {x.id === "body" && <span className="text-xs text-fg-muted">{r.marks.length} marks</span>}
              <ChevronRight className="size-4 text-fg-muted" />
            </button>
          ))}
        </Group>
        {locked && <Button variant="secondary" onClick={() => setAmendOpen(true)}><PenLine /> Add amendment</Button>}
        {r.amendments.length > 0 && <><SectionTitle>Amendments</SectionTitle><Group>{r.amendments.map((a, i) => <ListRow key={i} icon={PenLine} title={a.text} meta={<>{a.by} · <Timestamp iso={a.at} /> · {a.reason}</>} />)}</Group></>}
        <p className="text-xs text-fg-muted">Vardren records what you assess and do. It does not suggest diagnoses or treatment.</p>
      </Body>
      <AmendDialog open={amendOpen} onOpenChange={setAmendOpen} onSave={(text, reason) => { setR((x) => ({ ...x, amendments: [...x.amendments, { at: nowIso(), by: D.me.name, text, reason }] })); s.log("Clinical amendment", ref, reason); toast({ tone: "success", title: "Amendment recorded", description: "The original entry is preserved." }); }} />
      <Dialog open={auditOpen} onOpenChange={setAuditOpen}>
        <DialogContent>
          <DialogHeader><DialogTitle>Clinical audit trail</DialogTitle><DialogDescription>Every view, edit and export of this record.</DialogDescription></DialogHeader>
          <ul className="grid max-h-80 gap-2 overflow-y-auto text-sm">
            {s.audit.filter((a) => a.record === ref).concat(D.audit.filter((a) => a.record === ref)).slice(0, 12).map((a, i) => <li key={i} className="flex gap-3"><Timestamp iso={a.at} /><span>{a.who}: {a.action}{a.reason && ` (${a.reason})`}</span></li>)}
          </ul>
        </DialogContent>
      </Dialog>
    </>
  );

  const idx = sections.findIndex((x) => x.id === sec);
  const meta = sections[idx];
  const go = (d: number) => { const n = sections[idx + d]; setSec(n ? n.id : null); };

  return (
    <>
      <ScreenHeader title={meta.label} subtitle={<><Ref>{ref}</Ref> · section {idx + 1} of {sections.length}</>} back={false}
        actions={<Button size="sm" variant="ghost" onClick={() => setSec(null)}>Sections</Button>} />
      <Body>
        {locked && sec !== "finalise" && <p className="flex items-center gap-2 rounded-md bg-neutral-subtle p-3 text-xs"><Lock className="size-3.5" /> This record is locked. Use an amendment to add information.</p>}
        <fieldset disabled={locked && sec !== "finalise"} className="grid gap-4">
          {sec === "incident" && <>
            <Group><KV k="Record" v={ref} mono /><KV k="Linked incident" v={mi?.incidentRef ?? "Not linked"} mono /><KV k="Site" v={s.site.name} /><KV k="Location" v={mi?.location ?? s.site.zones[0]} /></Group>
            <TimeField label="Call received" value={r.times.call} onChange={(v) => up("times", { ...r.times, call: v })} />
            <TimeField label="Arrived at patient" value={r.times.arrival} onChange={(v) => up("times", { ...r.times, arrival: v })} />
            <TimeField label="Patient contact" value={r.times.contact} onChange={(v) => up("times", { ...r.times, contact: v })} />
            <TimeField label="Left scene / care ended" value={r.times.departure} onChange={(v) => up("times", { ...r.times, departure: v })} />
          </>}
          {sec === "patient" && <>
            <label className="flex items-center justify-between gap-3 rounded-md border border-border bg-surface p-3 text-sm">Patient identity unknown<Switch checked={r.patient.unknown} onCheckedChange={(v) => up("patient", { ...r.patient, unknown: v })} /></label>
            {!r.patient.unknown && <>
              <Field label="Name" required><Input value={r.patient.name} onChange={(e) => up("patient", { ...r.patient, name: e.target.value })} /></Field>
              <div className="grid grid-cols-2 gap-3"><Field label="Date of birth"><Input type="date" value={r.patient.dob} onChange={(e) => up("patient", { ...r.patient, dob: e.target.value })} /></Field><Field label="Age (or estimate)"><Input inputMode="numeric" value={r.patient.age} onChange={(e) => up("patient", { ...r.patient, age: e.target.value })} /></Field></div>
            </>}
            <Field label="Sex"><Opts value={r.patient.sex} onChange={(v) => up("patient", { ...r.patient, sex: v })} options={["Female", "Male", "Other", "Not known"]} /></Field>
            <Field label="Address" hint="Only if needed for onward care."><Input value={r.patient.address} onChange={(e) => up("patient", { ...r.patient, address: e.target.value })} /></Field>
            <Field label="Next of kin / person present"><Input value={r.patient.nok} onChange={(e) => up("patient", { ...r.patient, nok: e.target.value })} /></Field>
          </>}
          {sec === "complaint" && <>
            <Field label="Presenting complaint" required hint="In the patient's words where possible."><Textarea rows={2} value={r.complaint} onChange={(e) => up("complaint", e.target.value)} /></Field>
            <Field label="Circumstances / mechanism"><Textarea rows={4} value={r.circumstances} onChange={(e) => up("circumstances", e.target.value)} /></Field>
          </>}
          {sec === "history" && <>
            <Field label="Signs and symptoms" required><Textarea rows={2} value={r.sample.signs} onChange={(e) => up("sample", { ...r.sample, signs: e.target.value })} /></Field>
            <label className="flex items-center justify-between gap-3 rounded-md border border-border bg-surface p-3 text-sm">No known allergies<Switch checked={r.sample.nkda} onCheckedChange={(v) => up("sample", { ...r.sample, nkda: v })} /></label>
            {!r.sample.nkda && <Field label="Allergies" required><Input value={r.sample.allergies} onChange={(e) => up("sample", { ...r.sample, allergies: e.target.value })} /></Field>}
            <Field label="Medications"><Input value={r.sample.meds} onChange={(e) => up("sample", { ...r.sample, meds: e.target.value })} /></Field>
            <Field label="Past medical history"><Input value={r.sample.past} onChange={(e) => up("sample", { ...r.sample, past: e.target.value })} /></Field>
            <Field label="Last oral intake"><Input value={r.sample.lastIntake} onChange={(e) => up("sample", { ...r.sample, lastIntake: e.target.value })} /></Field>
            <Field label="Events leading up"><Textarea rows={2} value={r.sample.events} onChange={(e) => up("sample", { ...r.sample, events: e.target.value })} /></Field>
          </>}
          {sec === "abcde" && (["a", "b", "c", "d", "e"] as const).map((k) => {
            const cfg = {
              a: ["Airway", ["Patent", "Partially obstructed", "Obstructed", "Adjunct in place"]],
              b: ["Breathing", ["Normal effort", "Increased effort", "Noisy", "Absent"]],
              c: ["Circulation", ["No concerns noted", "Minor external bleeding", "Major external bleeding", "Pale / clammy"]],
              d: ["Disability (AVPU)", ["Alert", "Voice", "Pain", "Unresponsive"]],
              e: ["Exposure", ["No injury found", "Injury noted", "Rash", "Temperature concern"]],
            } as const;
            const [label, opts] = cfg[k];
            return (
              <div key={k} className="grid gap-2 rounded-lg border border-border bg-surface p-3">
                <p className="text-sm font-semibold">{label}</p>
                <Opts value={r.abcde[k].finding} onChange={(v) => up("abcde", { ...r.abcde, [k]: { ...r.abcde[k], finding: v } })} options={[...opts]} />
                <Input placeholder="Notes" value={r.abcde[k].notes} onChange={(e) => up("abcde", { ...r.abcde, [k]: { ...r.abcde[k], notes: e.target.value } })} />
              </div>
            );
          })}
          {sec === "obs" && <Observations obs={r.obs} onChange={(o) => up("obs", o)} locked={locked} />}
          {sec === "body" && <BodyDiagram value={r.marks} onChange={(m) => up("marks", m)} readOnly={locked} />}
          {sec === "treatment" && <>
            <Field label="Interventions">
              <div className="flex flex-wrap gap-1.5">
                {["Direct pressure", "Dressing applied", "Cold compress", "Recovery position", "Airway adjunct", "Oxygen", "CPR", "AED applied", "Splint / immobilisation", "Reassurance only"].map((o) => {
                  const on = r.interventions.includes(o);
                  return <button key={o} type="button" aria-pressed={on} onClick={() => up("interventions", on ? r.interventions.filter((x) => x !== o) : [...r.interventions, o])} className={cn("min-h-10 rounded-md border px-3 text-sm", on ? "border-primary bg-primary-subtle font-medium" : "border-border bg-surface text-fg-secondary")}>{on && <Check className="mr-1 inline size-3.5" />}{o}</button>;
                })}
              </div>
            </Field>
            <Medications meds={r.meds} onChange={(m) => up("meds", m)} />
          </>}
          {sec === "consent" && <>
            <Field label="Consent to assessment and treatment" required><Opts value={r.consent.type} onChange={(v) => up("consent", { ...r.consent, type: v })} options={["Verbal", "Implied", "Written", "Unable to consent (acted in best interests)"]} /></Field>
            <Field label="Capacity" hint="Record your assessment in your own words. Vardren does not make or record a capacity determination for you."><Textarea rows={3} value={r.consent.capacityNotes} onChange={(e) => up("consent", { ...r.consent, capacityNotes: e.target.value })} placeholder="e.g. Able to understand, retain, weigh and communicate information about…" /></Field>
            <label className="flex items-center justify-between gap-3 rounded-md border border-border bg-surface p-3 text-sm">Information about risks and options given to patient<Switch checked={r.consent.infoGiven} onCheckedChange={(v) => up("consent", { ...r.consent, infoGiven: v })} /></label>
            <label className="flex items-center justify-between gap-3 rounded-md border border-border bg-surface p-3 text-sm">Patient declined some or all care<Switch checked={r.consent.refused} onCheckedChange={(v) => up("consent", { ...r.consent, refused: v })} /></label>
            {r.consent.refused && <Button variant="secondary" onClick={() => s.nav.push("app", { appId: "patient-refusal", mode: "new", incident: mi?.incidentRef ?? "" })}><FileSignature /> Complete refusal of care record</Button>}
            <Field label="Patient signature (optional)" hint="A signature confirms the patient was given information. It is not evidence of capacity."><SignaturePad value={r.consent.sig} onChange={(v) => up("consent", { ...r.consent, sig: v })} signer="Patient" /></Field>
          </>}
          {sec === "ambulance" && <>
            <TimeField label="Ambulance requested" value={r.ambulance.requested} onChange={(v) => up("ambulance", { ...r.ambulance, requested: v })} />
            <Field label="Ambulance service reference"><Input className="font-mono" value={r.ambulance.ref} onChange={(e) => up("ambulance", { ...r.ambulance, ref: e.target.value })} /></Field>
            <Field label="Response category (as advised by ambulance service)"><Input value={r.ambulance.category} onChange={(e) => up("ambulance", { ...r.ambulance, category: e.target.value })} /></Field>
            <TimeField label="Ambulance arrived" value={r.ambulance.arrived} onChange={(v) => up("ambulance", { ...r.ambulance, arrived: v })} />
            <TimeField label="Ambulance departed" value={r.ambulance.departed} onChange={(v) => up("ambulance", { ...r.ambulance, departed: v })} />
            <Field label="Destination"><Input value={r.ambulance.destination} onChange={(e) => up("ambulance", { ...r.ambulance, destination: e.target.value })} /></Field>
            <p className="text-xs text-fg-muted">Prototype: Vardren does not contact the ambulance service. Request ambulances through your normal route.</p>
          </>}
          {sec === "handover" && <Handover r={r} up={up} refId={ref} />}
          {sec === "outcome" && <>
            <Field label="Outcome" required><Opts value={r.outcome} onChange={(v) => up("outcome", v)} options={["Discharged on scene", "Advised to see GP / pharmacy", "Self-presenting to hospital", "Conveyed by ambulance", "Handed to other clinician", "Declined care", "Left before assessment complete"]} /></Field>
            <Field label="Advice given and notes"><Textarea rows={3} value={r.outcomeNotes} onChange={(e) => up("outcomeNotes", e.target.value)} /></Field>
          </>}
          {sec === "finalise" && <>
            <Group>{sections.slice(0, -1).map((x) => <ListRow key={x.id} icon={done(r, x.id) ? CircleCheck : AlertTriangle} tone={done(r, x.id) ? undefined : "warning"} title={x.label} meta={done(r, x.id) ? "Complete" : "Incomplete"} onClick={() => setSec(x.id)} />)}</Group>
            {r.state === "draft" ? <>
              <Field label="Clinician signature" required><SignaturePad value={r.clinicianSig} onChange={(v) => up("clinicianSig", v)} signer={`${D.me.name} · ${s.role.qualifications[0]}`} /></Field>
              <Button block size="lg" disabled={!r.clinicianSig} onClick={() => setFinalOpen(true)}><Lock /> Finalise and lock</Button>
            </> : <>
              <div className="flex items-center gap-2 rounded-md bg-success-subtle p-3 text-sm"><Lock className="size-4" /> {r.state === "finalised" ? "Finalised and locked" : "Locked · awaiting clinical review"}</div>
              {r.state === "awaiting-review" && s.can("medical.review") && <Button onClick={() => { setR((x) => ({ ...x, state: "finalised" })); s.setMedical((xs) => xs.map((x) => (x.ref === ref ? { ...x, documentation: "finalised" } : x))); s.log("Clinical review completed", ref); toast({ tone: "success", title: "Review completed" }); }}><ShieldCheck /> Complete clinical review</Button>}
              <Button variant="secondary" onClick={() => setAmendOpen(true)}><PenLine /> Add amendment</Button>
              <Button variant="secondary" onClick={async () => {
                try {
                  const obs = r.obs.map((o) => `${o.at ? new Date(o.at).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" }) : "--:--"}  RR ${o.rr || "-"}  SpO2 ${o.spo2 || "-"}  HR ${o.hr || "-"}  BP ${o.sys || "-"}/${o.dia || "-"}  Temp ${o.temp || "-"}  GCS ${[o.e, o.v, o.m].every(Boolean) ? Number(o.e) + Number(o.v) + Number(o.m) : "-"}  AVPU ${o.avpu || "-"}  Pain ${o.pain || "-"}`).join("\n");
                  const content = recordText([
                    { heading: "Times", rows: [["Call", r.times.call], ["Arrival", r.times.arrival], ["Patient contact", r.times.contact], ["Departure", r.times.departure]] },
                    { heading: "Patient", rows: [["Name", r.patient.unknown ? "Unknown" : r.patient.name], ["Date of birth", r.patient.dob], ["Age", r.patient.age], ["Sex", r.patient.sex], ["Next of kin", r.patient.nok], ["GP", r.patient.gp]] },
                    { heading: "Presentation", rows: [["Presenting complaint", r.complaint], ["Circumstances", r.circumstances], ["Signs and symptoms", r.sample.signs], ["Allergies", r.sample.nkda ? "No known drug allergies" : r.sample.allergies], ["Medication", r.sample.meds], ["Past history", r.sample.past], ["Last oral intake", r.sample.lastIntake], ["Events", r.sample.events]] },
                    { heading: "Primary survey", rows: (["a", "b", "c", "d", "e"] as const).map((k) => [k.toUpperCase(), [r.abcde[k].finding, r.abcde[k].notes].filter(Boolean).join(". ")]) },
                    { heading: "Observations", rows: [["Recorded", obs ? `\n${obs}` : ""]] },
                    { heading: "Treatment", rows: [["Interventions", r.interventions.join(", ")], ["Medicines", r.meds.map((m) => `${m.drug} ${m.dose} ${m.route} at ${m.at} by ${m.by}`).join("; ")]] },
                    { heading: "Consent", rows: [["Type", r.consent.type], ["Capacity notes", r.consent.capacityNotes], ["Refused care", r.consent.refused ? "Yes" : ""]] },
                    { heading: "Ambulance", rows: [["Requested", r.ambulance.requested], ["Reference", r.ambulance.ref], ["Category", r.ambulance.category], ["Arrived", r.ambulance.arrived], ["Departed", r.ambulance.departed], ["Destination", r.ambulance.destination], ["Crew", r.ambulance.crew]] },
                    { heading: `Handover (${r.handoverFormat})`, rows: [["Handed to", r.handoverTo], ["Handover", r.handoverText]] },
                    { heading: "Outcome", rows: [["Outcome", r.outcome], ["Notes", r.outcomeNotes], ["Signed by clinician", r.clinicianSig ? `${r.clinicianSig.by} at ${r.clinicianSig.at}` : ""]] },
                    { heading: "Amendments", rows: r.amendments.map((a) => [`${a.at} ${a.by}`, `${a.text} (reason: ${a.reason})`]) },
                  ]);
                  await downloadRecordPdf({ title: "Patient report: receiving clinician copy", reference: ref, status: r.state === "finalised" ? "Finalised" : "Awaiting clinical review", exportedBy: D.me.name, content, organizationName: D.ORG.name, logoUrl: s.preferences?.branding.logo, accent: s.preferences?.branding.accent });
                  s.log("Exported (PDF)", ref, "Hospital handover copy");
                  toast({ tone: "success", title: "PDF downloaded", description: "Hand it only to the receiving clinician. The export is recorded." });
                } catch (error) { toast({ tone: "critical", title: "PDF could not be created", description: error instanceof Error ? error.message : "Try again." }); }
              }}><FileDown /> Export PDF for receiving clinician</Button>
            </>}
          </>}
        </fieldset>
        {sec !== "finalise" && <div className="grid grid-cols-2 gap-2 pt-2">
          <Button variant="secondary" onClick={() => go(-1)}>{idx === 0 ? "Sections" : "Back"}</Button>
          <Button onClick={() => go(1)}>Next</Button>
        </div>}
      </Body>
      <ConfirmDialog open={finalOpen} onOpenChange={setFinalOpen} title="Finalise this patient report?" description="The record will be locked and sent for clinical review. Later changes are added as amendments, and the original stays visible." confirmLabel="Finalise"
        onConfirm={async () => {
          try {
          setR((x) => ({ ...x, state: "awaiting-review" }));
          if (mi) s.setMedical((xs) => xs.map((x) => (x.id === mi.id ? { ...x, documentation: "awaiting-review" } : x)));
          else s.setMedical((xs) => [{ id: ref, ref, siteId: s.site.id, location: s.site.zones[0], status: "documentation", reportedAt: r.times.call, responders: [D.me.name], complaint: r.complaint || "Not recorded", patientInitials: r.patient.name ? r.patient.name.split(" ").map((p) => p[0]).join(".") + "." : "—", documentation: "awaiting-review", priority: "P3" }, ...xs]);
          await s.commit(ref, "Patient report");
          s.log("Finalised", ref);
          } catch (error) { toast({ tone: "critical", title: "Report not submitted", description: error instanceof Error ? error.message : "Retry sync before leaving." }); }
        }} />
      <AmendDialog open={amendOpen} onOpenChange={setAmendOpen} onSave={(text, reason) => { setR((x) => ({ ...x, amendments: [...x.amendments, { at: nowIso(), by: D.me.name, text, reason }] })); s.log("Clinical amendment", ref, reason); toast({ tone: "success", title: "Amendment recorded", description: "The original entry is preserved." }); }} />
    </>
  );
}

function AmendDialog({ open, onOpenChange, onSave }: { open: boolean; onOpenChange: (o: boolean) => void; onSave: (text: string, reason: string) => void }) {
  const [text, setText] = React.useState("");
  const [reason, setReason] = React.useState("");
  return (
    <Dialog open={open} onOpenChange={(o) => { onOpenChange(o); if (!o) { setText(""); setReason(""); } }}>
      <DialogContent>
        <DialogHeader><DialogTitle>Add amendment</DialogTitle><DialogDescription>Amendments are time-stamped and attributed. The original record is never overwritten.</DialogDescription></DialogHeader>
        <Field label="Amendment" required><Textarea rows={3} value={text} onChange={(e) => setText(e.target.value)} /></Field>
        <Field label="Reason" required><Input value={reason} onChange={(e) => setReason(e.target.value)} /></Field>
        <DialogFooter><Button variant="secondary" onClick={() => onOpenChange(false)}>Cancel</Button><Button disabled={!text || !reason} onClick={() => { onSave(text, reason); onOpenChange(false); setText(""); setReason(""); }}>Save amendment</Button></DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function Observations({ obs, onChange, locked }: { obs: Obs[]; onChange: (o: Obs[]) => void; locked: boolean }) {
  const blank: Obs = { id: "", at: "", rr: "", spo2: "", hr: "", sys: "", dia: "", temp: "", e: "", v: "", m: "", bg: "", pain: "", avpu: "" };
  const [draft, setDraft] = React.useState<Obs | null>(null);
  const gcs = (o: Obs) => (o.e && o.v && o.m ? Number(o.e) + Number(o.v) + Number(o.m) : null);
  const data = obs.map((o) => ({ t: hm(o.at), HR: Number(o.hr) || null, RR: Number(o.rr) || null, SpO2: Number(o.spo2) || null, Sys: Number(o.sys) || null }));
  const f = (k: keyof Obs, label: string, unit?: string) => draft && (
    <Field label={label}><div className="flex items-center gap-1.5"><Input inputMode="decimal" className="font-mono" value={draft[k]} onChange={(e) => setDraft({ ...draft, [k]: e.target.value })} />{unit && <span className="text-xs text-fg-muted">{unit}</span>}</div></Field>
  );
  return (
    <>
      {obs.length > 1 && (
        <div className="rounded-lg border border-border bg-surface p-3">
          <p className="mb-2 text-sm font-semibold">Trend</p>
          <div className="h-48"><ResponsiveContainer width="100%" height="100%">
            <LineChart data={data} margin={{ top: 4, right: 8, bottom: 0, left: -20 }}>
              <CartesianGrid stroke="var(--border)" vertical={false} />
              <XAxis dataKey="t" tick={{ fontSize: 11, fill: "var(--text-muted)" }} stroke="var(--border)" />
              <YAxis tick={{ fontSize: 11, fill: "var(--text-muted)" }} stroke="var(--border)" />
              <Tooltip contentStyle={{ background: "var(--surface)", border: "1px solid var(--border)", borderRadius: 8, fontSize: 12 }} />
              <Legend wrapperStyle={{ fontSize: 11 }} />
              <Line type="monotone" dataKey="HR" stroke="var(--chart-1)" strokeWidth={2} dot={{ r: 3 }} />
              <Line type="monotone" dataKey="Sys" stroke="var(--chart-2)" strokeWidth={2} dot={{ r: 3 }} />
              <Line type="monotone" dataKey="RR" stroke="var(--chart-3)" strokeWidth={2} dot={{ r: 3 }} />
              <Line type="monotone" dataKey="SpO2" stroke="var(--chart-4)" strokeWidth={2} dot={{ r: 3 }} />
            </LineChart>
          </ResponsiveContainer></div>
          <p className="mt-1 text-2xs text-fg-muted">Displayed as recorded. Vardren does not interpret observations or calculate early-warning scores.</p>
        </div>
      )}
      <div className="overflow-x-auto rounded-lg border border-border bg-surface">
        <table className="w-full text-sm">
          <thead className="bg-surface-sunken text-2xs uppercase tracking-wide text-fg-muted"><tr>{["Time", "RR", "SpO₂", "HR", "BP", "Temp", "GCS", "Pain"].map((h) => <th key={h} className="whitespace-nowrap px-2.5 py-2 text-left font-semibold">{h}</th>)}</tr></thead>
          <tbody className="font-mono text-[13px] tabular">
            {obs.map((o) => <tr key={o.id} className="border-t border-border">
              <td className="px-2.5 py-2">{hm(o.at)}</td><td className="px-2.5">{o.rr || "—"}</td><td className="px-2.5">{o.spo2 ? `${o.spo2}%` : "—"}</td><td className="px-2.5">{o.hr || "—"}</td>
              <td className="whitespace-nowrap px-2.5">{o.sys ? `${o.sys}/${o.dia}` : "—"}</td><td className="px-2.5">{o.temp || "—"}</td><td className="px-2.5">{gcs(o) ?? "—"}</td><td className="px-2.5">{o.pain || "—"}</td>
            </tr>)}
            {obs.length === 0 && <tr><td colSpan={8} className="p-4 text-center font-sans text-fg-muted">No observations recorded.</td></tr>}
          </tbody>
        </table>
      </div>
      {!locked && !draft && <Button onClick={() => setDraft({ ...blank, id: String(Date.now()), at: nowIso() })}><Plus /> Record observation set</Button>}
      {draft && (
        <div className="grid gap-3 rounded-lg border border-primary bg-surface p-3">
          <p className="flex items-center justify-between text-sm font-semibold">New set <span className="font-mono text-xs font-normal text-fg-muted">{hm(draft.at)}</span></p>
          <div className="grid grid-cols-2 gap-3">{f("rr", "Resp. rate", "/min")}{f("spo2", "SpO₂", "%")}{f("hr", "Pulse", "bpm")}{f("temp", "Temp", "°C")}{f("sys", "BP systolic", "mmHg")}{f("dia", "BP diastolic", "mmHg")}{f("bg", "Blood glucose", "mmol/L")}{f("pain", "Pain score", "/10")}</div>
          <div className="grid grid-cols-3 gap-3">{f("e", "GCS eyes (1–4)")}{f("v", "GCS verbal (1–5)")}{f("m", "GCS motor (1–6)")}</div>
          <p className="text-sm">GCS total: <span className="font-mono font-semibold">{gcs(draft) ?? "—"}</span> <span className="text-xs text-fg-muted">(sum of components)</span></p>
          <div className="grid grid-cols-2 gap-2"><Button variant="secondary" onClick={() => setDraft(null)}>Cancel</Button><Button onClick={() => { onChange([...obs, draft]); setDraft(null); }}>Save set</Button></div>
        </div>
      )}
    </>
  );
}

function Medications({ meds, onChange }: { meds: Med[]; onChange: (m: Med[]) => void }) {
  const s = useVardren();
  const allowed = s.can("medical.medication");
  const [d, setD] = React.useState<Med | null>(null);
  return (
    <div className="grid gap-2">
      <p className="text-sm font-semibold">Medication administered</p>
      {!allowed ? (
        <p className="flex items-start gap-2 rounded-md bg-neutral-subtle p-3 text-xs text-fg-secondary"><Lock className="mt-0.5 size-3.5 shrink-0" /> Medication can only be recorded by staff whose qualifications include it (for example, a registered paramedic). Your role: {s.role.qualifications.join(", ")}.</p>
      ) : <>
        {meds.map((m) => <div key={m.id} className="rounded-md border border-border bg-surface p-3 text-sm"><p className="font-medium">{m.drug} · {m.dose} · {m.route}</p><p className="text-xs text-fg-muted">{hm(m.at)} · {m.by}</p></div>)}
        {d ? (
          <div className="grid gap-3 rounded-lg border border-primary bg-surface p-3">
            <Field label="Medicine (from organisation formulary)"><Opts value={d.drug} onChange={(v) => setD({ ...d, drug: v })} options={["Paracetamol", "Salbutamol", "Glucose gel", "Aspirin", "Oxygen", "Entonox"]} /></Field>
            <div className="grid grid-cols-2 gap-3"><Field label="Dose"><Input value={d.dose} onChange={(e) => setD({ ...d, dose: e.target.value })} /></Field><Field label="Route"><Input value={d.route} onChange={(e) => setD({ ...d, route: e.target.value })} /></Field></div>
            <p className="text-2xs text-fg-muted">Record what you administered under your own scope of practice. Vardren does not suggest medicines or doses.</p>
            <div className="grid grid-cols-2 gap-2"><Button variant="secondary" onClick={() => setD(null)}>Cancel</Button><Button disabled={!d.drug || !d.dose} onClick={() => { onChange([...meds, d]); setD(null); }}>Record</Button></div>
          </div>
        ) : <Button variant="secondary" onClick={() => setD({ id: String(Date.now()), drug: "", dose: "", route: "", at: nowIso(), by: `${D.me.name} (${s.role.qualifications[0]})` })}><Plus /> Record medication</Button>}
      </>}
    </div>
  );
}

function Handover({ r, up, refId }: { r: Eprf; up: <K extends keyof Eprf>(k: K, v: Eprf[K]) => void; refId: string }) {
  const last = r.obs[r.obs.length - 1];
  const gen = (fmt: "ATMIST" | "SBAR") => {
    const age = r.patient.age ? `${r.patient.age}y` : "age unknown";
    const obsTxt = last ? `RR ${last.rr || "—"}, SpO₂ ${last.spo2 || "—"}%, HR ${last.hr || "—"}, BP ${last.sys || "—"}/${last.dia || "—"}, GCS ${last.e && last.v && last.m ? +last.e + +last.v + +last.m : "—"} at ${hm(last.at)}` : "No observations recorded";
    const tx = [...r.interventions, ...r.meds.map((m) => `${m.drug} ${m.dose} ${m.route} ${hm(m.at)}`)].join(", ") || "None recorded";
    if (fmt === "ATMIST") return [`A: ${age}, ${r.patient.sex || "sex not recorded"}`, `T: Incident ${hm(r.times.call)}, patient contact ${hm(r.times.contact)}`, `M: ${r.circumstances || "Not recorded"}`, `I: ${r.marks.map((m) => `${m.kind} (${m.note || m.view})`).join("; ") || r.complaint || "Not recorded"}`, `S: ${obsTxt}`, `T: ${tx}`].join("\n");
    return [`S: ${r.complaint || "Not recorded"}`, `B: ${age}. PMH ${r.sample.past || "not recorded"}. Allergies ${r.sample.nkda ? "none known" : r.sample.allergies || "not recorded"}. Meds ${r.sample.meds || "not recorded"}.`, `A: ${Object.entries(r.abcde).map(([k, v]) => `${k.toUpperCase()} ${v.finding || "—"}`).join(", ")}. ${obsTxt}`, `R: (clinician to complete)`].join("\n");
  };
  return <>
    <Chips value={r.handoverFormat} onChange={(v) => up("handoverFormat", v)} options={[{ id: "ATMIST", label: "ATMIST" }, { id: "SBAR", label: "SBAR" }]} />
    <Button variant="secondary" onClick={() => up("handoverText", gen(r.handoverFormat))}><ArrowRightLeft /> Assemble from this record</Button>
    <Field label={`${r.handoverFormat} handover`} hint="Assembled only from what you recorded. Check and edit before handing over."><Textarea rows={8} className="font-mono text-[13px]" value={r.handoverText} onChange={(e) => up("handoverText", e.target.value)} /></Field>
    <Field label="Handed over to"><Input value={r.handoverTo} onChange={(e) => up("handoverTo", e.target.value)} placeholder="Name, role, service" /></Field>
    <Button variant="ghost" onClick={() => { navigator.clipboard?.writeText(r.handoverText).catch(() => {}); toast({ title: "Copied", description: `Handover text for ${refId}` }); }}><Copy /> Copy</Button>
  </>;
}
