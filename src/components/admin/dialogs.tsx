"use client";
import * as React from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { plans } from "@/domain/plans";
import { validSupportReason } from "@/domain/platform/security";
import { isCompanyAddress } from "@/domain/tenant-address";
import { CompanyFields, companyErrors, emptyCompany, type CompanyFormValues } from "./company-form";

const selectClass = "h-10 rounded-md border border-border bg-surface-raised px-2 text-sm sm:h-8";

export type CreateCompanyPayload = { details: CompanyFormValues; slug: string; plan: string; ownerEmail?: string };

export function CreateCompanyDialog({ open, onOpenChange, onCreate }: { open: boolean; onOpenChange: (open: boolean) => void; onCreate: (input: CreateCompanyPayload) => Promise<void> }) {
  const [values, setValues] = React.useState<CompanyFormValues>(emptyCompany);
  const [slug, setSlug] = React.useState(""); const [touched, setTouched] = React.useState(false);
  const [plan, setPlan] = React.useState("standard"); const [owner, setOwner] = React.useState(""); const [ownerTouched, setOwnerTouched] = React.useState(false);
  const [showErrors, setShowErrors] = React.useState(false); const [busy, setBusy] = React.useState(false);
  const auto = (value: string) => value.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 63);
  // eslint-disable-next-line react-hooks/set-state-in-effect -- resets the form when it closes
  React.useEffect(() => { if (!open) { setValues(emptyCompany()); setSlug(""); setTouched(false); setPlan("standard"); setOwner(""); setOwnerTouched(false); setShowErrors(false); } }, [open]);
  const { errors } = companyErrors(values);
  const ownerValid = /^\S+@\S+\.\S+$/.test(owner.trim());
  const valid = !Object.keys(errors).length && isCompanyAddress(slug) && ownerValid;
  const change = (next: CompanyFormValues) => {
    setValues(next);
    if (!touched) setSlug(auto(next.tradingName || next.registeredName));
    if (!ownerTouched) setOwner(next.contactEmail);
  };
  return (
    <Dialog open={open} onOpenChange={onOpenChange}><DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-2xl">
      <DialogHeader><DialogTitle>Create company</DialogTitle><DialogDescription>Sets up an isolated workspace. The company owner then receives a private, single-use link to activate their account. Nothing is sent to anyone until you create the company.</DialogDescription></DialogHeader>
      <CompanyFields values={values} onChange={change} errors={errors} showErrors={showErrors} />
      <fieldset className="grid gap-3 sm:grid-cols-2"><legend className="mb-2 text-sm font-semibold">Workspace and owner</legend>
        <label className="grid gap-1 text-sm font-medium">Company address<div className="flex items-center rounded-md border border-border bg-surface-sunken pl-2 font-mono text-sm text-fg-muted">/<Input value={slug} onChange={(event) => { setTouched(true); setSlug(auto(event.target.value)); }} className="border-0 bg-transparent font-mono" placeholder="northgate" aria-invalid={showErrors && !isCompanyAddress(slug)} /></div>
          {slug && !isCompanyAddress(slug) ? <span className="text-xs font-normal text-critical-text">That address is reserved or too short.</span> : <span className="text-xs font-normal text-fg-muted">Where the company signs in. It cannot be changed later.</span>}</label>
        <label className="grid gap-1 text-sm font-medium">Plan<select value={plan} onChange={(event) => setPlan(event.target.value)} className={`${selectClass} h-10 capitalize`}>{plans.map((item) => <option key={item}>{item}</option>)}</select></label>
        <label className="grid gap-1 text-sm font-medium sm:col-span-2">Company owner email<Input type="email" value={owner} onChange={(event) => { setOwnerTouched(true); setOwner(event.target.value); }} aria-invalid={showErrors && !ownerValid} />
          {showErrors && !ownerValid ? <span role="alert" className="text-xs font-normal text-critical-text">Enter the owner&apos;s email address.</span> : <span className="text-xs font-normal text-fg-muted">The owner is invited by email after the company is created. Defaults to the primary contact.</span>}</label>
      </fieldset>
      <DialogFooter><Button variant="secondary" onClick={() => onOpenChange(false)}>Cancel</Button>
        <Button loading={busy} onClick={() => { if (!valid) { setShowErrors(true); return; } setBusy(true); void onCreate({ details: values, slug, plan, ownerEmail: owner.trim() }).finally(() => setBusy(false)); }}>Create company and invite owner</Button></DialogFooter>
    </DialogContent></Dialog>
  );
}

export function EditCompanyDialog({ open, initial, onClose, onSave }: { open: boolean; initial: CompanyFormValues; onClose: () => void; onSave: (values: CompanyFormValues) => Promise<void> }) {
  const [values, setValues] = React.useState(initial); const [showErrors, setShowErrors] = React.useState(false); const [busy, setBusy] = React.useState(false);
  // eslint-disable-next-line react-hooks/set-state-in-effect -- loads the current record each time the dialog opens
  React.useEffect(() => { if (open) { setValues(initial); setShowErrors(false); } }, [open, initial]);
  const { errors } = companyErrors(values);
  return (
    <Dialog open={open} onOpenChange={(next) => { if (!next) onClose(); }}><DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-2xl">
      <DialogHeader><DialogTitle>Edit company details</DialogTitle><DialogDescription>Changes are recorded in the platform audit trail. The company address and plan are changed elsewhere.</DialogDescription></DialogHeader>
      <CompanyFields values={values} onChange={setValues} errors={errors} showErrors={showErrors} />
      <DialogFooter><Button variant="secondary" onClick={onClose}>Cancel</Button>
        <Button loading={busy} onClick={() => { if (Object.keys(errors).length) { setShowErrors(true); return; } setBusy(true); void onSave(values).finally(() => setBusy(false)); }}>Save changes</Button></DialogFooter>
    </DialogContent></Dialog>
  );
}

export function OwnerInviteDialog({ open, defaultEmail, onClose, onSend }: { open: boolean; defaultEmail: string; onClose: () => void; onSend: (email: string) => Promise<void> }) {
  const [email, setEmail] = React.useState(defaultEmail); const [busy, setBusy] = React.useState(false);
  // eslint-disable-next-line react-hooks/set-state-in-effect -- loads the current address each time the dialog opens
  React.useEffect(() => { if (open) setEmail(defaultEmail); }, [open, defaultEmail]);
  const valid = /^\S+@\S+\.\S+$/.test(email.trim());
  return (
    <Dialog open={open} onOpenChange={(next) => { if (!next) onClose(); }}><DialogContent>
      <DialogHeader><DialogTitle>Invite the company owner</DialogTitle><DialogDescription>Sends a new private link that works once and expires in 7 days. Any earlier link stops working straight away.</DialogDescription></DialogHeader>
      <label className="grid gap-1 text-sm font-medium">Owner email<Input type="email" value={email} onChange={(event) => setEmail(event.target.value)} /></label>
      <DialogFooter><Button variant="secondary" onClick={onClose}>Cancel</Button><Button loading={busy} disabled={!valid} onClick={() => { setBusy(true); void onSend(email.trim()).finally(() => setBusy(false)); }}>Send invitation</Button></DialogFooter>
    </DialogContent></Dialog>
  );
}

export function IssuedLinkDialog({ link, onClose }: { link: { url: string; email: string } | null; onClose: () => void }) {
  return (
    <Dialog open={!!link} onOpenChange={(open) => { if (!open) onClose(); }}><DialogContent>
      <DialogHeader><DialogTitle>Email was not sent</DialogTitle><DialogDescription>Email is not set up on this server, so nothing was sent to {link?.email}. Give them this link yourself, by a channel you trust. It is shown once, works once and expires in 7 days.</DialogDescription></DialogHeader>
      <p className="select-all break-all rounded-lg border border-border bg-surface-sunken p-3 font-mono text-xs">{link?.url}</p>
      <DialogFooter><Button onClick={onClose}>Done</Button></DialogFooter>
    </DialogContent></Dialog>
  );
}

export function SupportDialog({ company, onClose, onCreate }: { company: { name: string } | null; onClose: () => void; onCreate: (minutes: number, note: string) => void }) {
  const [minutes, setMinutes] = React.useState(60); const [note, setNote] = React.useState("");
  // eslint-disable-next-line react-hooks/set-state-in-effect -- resets the dialog's fields when it closes
  React.useEffect(() => { if (!company) { setMinutes(60); setNote(""); } }, [company]);
  return (
    <Dialog open={!!company} onOpenChange={(open) => { if (!open) onClose(); }}><DialogContent>
      <DialogHeader><DialogTitle>Support access to {company?.name}</DialogTitle><DialogDescription>Creates a one-time code. Whoever redeems it gets full administrator rights in this company until the time runs out. The company&apos;s own administrators can see them and everything they do.</DialogDescription></DialogHeader>
      <label className="grid gap-1 text-sm font-medium">Session length<select value={minutes} onChange={(event) => setMinutes(Number(event.target.value))} className={selectClass}>{[15, 30, 60, 120, 240].map((m) => <option key={m} value={m}>{m} minutes</option>)}</select></label>
      <label className="grid gap-1 text-sm font-medium">Why is it needed? <span className="font-normal text-fg-muted">(required, recorded and shown in the audit log)</span><Input value={note} onChange={(event) => setNote(event.target.value)} maxLength={200} placeholder="Ticket 1432, fixing site access" /></label>
      <DialogFooter><Button variant="secondary" onClick={onClose}>Cancel</Button><Button disabled={!validSupportReason(note)} onClick={() => onCreate(minutes, note.trim())}>Create code</Button></DialogFooter>
    </DialogContent></Dialog>
  );
}

export function IssuedCodeDialog({ issued, onClose }: { issued: { code: string; company: string; sessionMinutes: number } | null; onClose: () => void }) {
  return (
    <Dialog open={!!issued} onOpenChange={(open) => { if (!open) onClose(); }}><DialogContent>
      <DialogHeader><DialogTitle>Support code for {issued?.company}</DialogTitle><DialogDescription>Shown once. Give it to one person. It must be used within 1 hour, works once, then opens a {issued?.sessionMinutes}-minute full-admin session.</DialogDescription></DialogHeader>
      <p className="select-all rounded-lg border border-border bg-surface-sunken p-3 text-center font-mono text-lg tracking-widest">{issued?.code}</p>
      <DialogFooter><Button onClick={onClose}>Done</Button></DialogFooter>
    </DialogContent></Dialog>
  );
}

export function SuspendDialog({ company, onClose, onConfirm }: { company: { name: string } | null; onClose: () => void; onConfirm: (reason: string) => void }) {
  const [reason, setReason] = React.useState("");
  // eslint-disable-next-line react-hooks/set-state-in-effect -- resets the dialog's fields when it closes
  React.useEffect(() => { if (!company) setReason(""); }, [company]);
  return (
    <Dialog open={!!company} onOpenChange={(open) => { if (!open) onClose(); }}><DialogContent>
      <DialogHeader><DialogTitle>Suspend {company?.name}?</DialogTitle><DialogDescription>Nobody in this company can sign in or use the workspace, and client chat links stop working, until you restore it. Nothing is deleted.</DialogDescription></DialogHeader>
      <label className="grid gap-1 text-sm font-medium">Reason (recorded in the audit trail)<Input value={reason} onChange={(event) => setReason(event.target.value)} maxLength={300} placeholder="Unpaid invoice, security review, requested by the company…" /></label>
      <DialogFooter><Button variant="secondary" onClick={onClose}>Cancel</Button><Button variant="critical" disabled={reason.trim().length < 5} onClick={() => onConfirm(reason.trim())}>Suspend company</Button></DialogFooter>
    </DialogContent></Dialog>
  );
}
