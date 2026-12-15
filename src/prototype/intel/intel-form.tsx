"use client";
import * as React from "react";
import { Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Field } from "@/components/ui/field";
import { Input, Textarea } from "@/components/ui/input";
import { toast } from "@/components/ui/toast";
import { useVardren, nextRef } from "../store";
import type { Intel, RecordInfo } from "@/services/mock/data/ops";

export const intelKinds: Intel["kind"][] = ["Intelligence report", "Operational alert", "Regional briefing", "Site information", "Sighting"];
const basis: { id: RecordInfo; label: string }[] = [
  { id: "verified", label: "Verified" }, { id: "observed", label: "Observed first-hand" }, { id: "reported", label: "Reported by another person" }, { id: "unverified", label: "Unverified" },
];
const sourceGrades = [["A", "A · Always reliable"], ["B", "B · Mostly reliable"], ["C", "C · Sometimes reliable"], ["D", "D · Unreliable"], ["E", "E · Untested source"]] as const;
const assessments = [["1", "1 · Known to be true"], ["2", "2 · Known to the source, not the officer"], ["3", "3 · Not known to the source, corroborated"], ["4", "4 · Not known to the source"], ["5", "5 · Suspected to be false"]] as const;
const selectClass = "h-10 w-full rounded-md border border-border bg-surface px-3 text-sm focus-visible:outline-2 focus-visible:outline-focus";

const inDays = (days: number) => new Date(Date.now() + days * 86_400_000).toISOString().slice(0, 10);

/** Create an intelligence report, alert or briefing. Reports from people who cannot approve wait for approval. */
export function IntelDialog({ open, onOpenChange, onCreated }: { open: boolean; onOpenChange: (open: boolean) => void; onCreated?: (item: Intel) => void }) {
  const s = useVardren();
  const [title, setTitle] = React.useState("");
  const [kind, setKind] = React.useState<Intel["kind"]>("Intelligence report");
  const [info, setInfo] = React.useState<RecordInfo>("reported");
  const [source, setSource] = React.useState<string>("A");
  const [assessment, setAssessment] = React.useState<string>("2");
  const [sourceName, setSourceName] = React.useState("");
  const [distribution, setDistribution] = React.useState("");
  const [expires, setExpires] = React.useState("");
  const [body, setBody] = React.useState("");
  const [restricted, setRestricted] = React.useState(false);
  const [touched, setTouched] = React.useState(false);
  const autoApprove = s.can("intel.approve");

  // eslint-disable-next-line react-hooks/set-state-in-effect -- resets the form each time the dialog opens
  React.useEffect(() => { if (open) { setExpires(inDays(30)); setDistribution(s.site.name); setSourceName(""); setTouched(false); } }, [open]); // eslint-disable-line react-hooks/exhaustive-deps
  const errors = {
    title: title.trim().length < 4 ? "Give the report a short, clear title." : "",
    body: body.trim().length < 10 ? "Describe what you know, how you know it and why it matters." : "",
    expires: !expires ? "Choose a review date." : "",
  };
  const invalid = Boolean(errors.title || errors.body || errors.expires);

  const submit = () => {
    setTouched(true);
    if (invalid) return;
    const ref = nextRef(kind === "Operational alert" ? "ALR" : "INT");
    const item: Intel = {
      id: crypto.randomUUID(), ref, title: title.trim(), kind, grade: `${source}${assessment}`, status: autoApprove ? "approved" : "pending", info, at: new Date().toISOString(), expires,
      distribution: distribution.trim() || s.site.name, source: sourceName.trim() || "Officer observation", body: body.trim(), restricted: restricted && s.can("ops.supervise"),
    };
    s.setIntel((all) => [item, ...all]);
    s.log("Intelligence created", ref);
    toast({ tone: "success", title: autoApprove ? "Intelligence published" : "Sent for approval", description: autoApprove ? `${ref} is now in the feed.` : `${ref} will be shared once an approver has reviewed it.` });
    onCreated?.(item);
    setTitle(""); setBody(""); setRestricted(false);
    onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-xl">
        <DialogHeader><DialogTitle>New intelligence</DialogTitle><DialogDescription>{autoApprove ? "You can approve, so this publishes straight away." : "An approver reviews this before it reaches the wider feed."} Record facts separately from opinion.</DialogDescription></DialogHeader>
        <Field label="Title" required error={touched ? errors.title : undefined}><Input value={title} maxLength={140} onChange={(event) => setTitle(event.target.value)} placeholder="e.g. Group targeting fragrance counters" /></Field>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Type"><select className={selectClass} value={kind} onChange={(event) => setKind(event.target.value as Intel["kind"])}>{intelKinds.map((item) => <option key={item}>{item}</option>)}</select></Field>
          <Field label="Basis of information"><select className={selectClass} value={info} onChange={(event) => setInfo(event.target.value as RecordInfo)}>{basis.map((item) => <option key={item.id} value={item.id}>{item.label}</option>)}</select></Field>
          <Field label="Source reliability"><select className={selectClass} value={source} onChange={(event) => setSource(event.target.value)}>{sourceGrades.map(([id, label]) => <option key={id} value={id}>{label}</option>)}</select></Field>
          <Field label="Information assessment"><select className={selectClass} value={assessment} onChange={(event) => setAssessment(event.target.value)}>{assessments.map(([id, label]) => <option key={id} value={id}>{label}</option>)}</select></Field>
        </div>
        <Field label="Details" required error={touched ? errors.body : undefined} hint="What, where, when, who, and how you know."><Textarea rows={5} value={body} maxLength={5000} onChange={(event) => setBody(event.target.value)} /></Field>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Source"><Input value={sourceName} maxLength={120} onChange={(event) => setSourceName(event.target.value)} placeholder="Officer observation" /></Field>
          <Field label="Review or expiry date" required error={touched ? errors.expires : undefined}><Input type="date" value={expires} min={inDays(0)} onChange={(event) => setExpires(event.target.value)} /></Field>
        </div>
        <Field label="Distribution"><Input value={distribution} maxLength={160} onChange={(event) => setDistribution(event.target.value)} /></Field>
        {s.can("ops.supervise") && <label className="flex items-center gap-2 text-sm"><input type="checkbox" className="size-4" checked={restricted} onChange={(event) => setRestricted(event.target.checked)} />Restrict to supervisors</label>}
        <DialogFooter><Button variant="secondary" onClick={() => onOpenChange(false)}>Cancel</Button><Button onClick={submit}><Plus /> {autoApprove ? "Publish" : "Submit for approval"}</Button></DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/** Approve or reject pending intelligence. Changes are saved with the record and added to the audit trail. */
export function useIntelDecision() {
  const s = useVardren();
  return (item: Intel, status: "approved" | "rejected") => {
    s.setIntel((all) => all.map((entry) => (entry.id === item.id ? { ...entry, status } : entry)));
    s.log(status === "approved" ? "Intelligence approved" : "Intelligence rejected", item.ref);
    toast({ tone: status === "approved" ? "success" : undefined, title: status === "approved" ? "Approved for distribution" : "Rejected", description: item.ref });
  };
}

export const isExpired = (item: Intel) => item.expires < new Date().toISOString().slice(0, 10);
