"use client";
import * as React from "react";
import Link from "next/link";
import { LifeBuoy, Pause, Play } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { plans } from "@/domain/plans";
import { Async, AuditList, Panel, Stat } from "./common";
import { ago, call, time, when, useAdminActions, useAdminData, useCan } from "./api";
import { EditCompanyDialog, IssuedCodeDialog, IssuedLinkDialog, OwnerInviteDialog, SupportDialog, SuspendDialog } from "./dialogs";
import { emptyCompany, type CompanyFormValues } from "./company-form";
import { jurisdictions } from "@/domain/platform/company";
import { PageHeader } from "./shell";
import { supportStatus, type CompanyAccount, type CompanyDetail } from "./types";
import { useNow } from "@/lib/use-now";

export function CompanyDetailPage({ id }: { id: string }) {
  const state = useAdminData<CompanyDetail>("platform.company", { id });
  const { change } = useAdminActions();
  const now = useNow();
  const manage = useCan("manage_companies"); const support = useCan("support");
  const [suspending, setSuspending] = React.useState(false);
  const [supporting, setSupporting] = React.useState(false);
  const [editing, setEditing] = React.useState(false);
  const [inviting, setInviting] = React.useState(false);
  const [link, setLink] = React.useState<{ url: string; email: string } | null>(null);
  const [issued, setIssued] = React.useState<{ code: string; company: string; sessionMinutes: number } | null>(null);
  return <Async state={state}>{(data) => {
    const item = data.company;
    return <>
      <PageHeader title={item.name} description={`/${item.slug} · created ${new Date(item.created_at).toLocaleDateString("en-GB", { timeZone: "Europe/London", dateStyle: "long" })}`}
        action={<div className="flex flex-wrap gap-2">
          {support && !item.suspended_at && <Button variant="secondary" onClick={() => setSupporting(true)}><LifeBuoy /> Support access</Button>}
          {manage && (item.suspended_at ? <Button variant="secondary" onClick={() => void change(() => call("platform.restore", { id }), `${item.name} was restored.`, state.reload)}><Play /> Restore</Button>
            : <Button variant="critical-outline" onClick={() => setSuspending(true)}><Pause /> Suspend</Button>)}
        </div>} />
      <nav aria-label="Breadcrumb" className="-mt-4 text-xs text-fg-muted"><Link className="underline" href="/admin/organisations">Companies</Link> / {item.name}</nav>
      {item.suspended_at && <p role="status" className="rounded-lg border border-warning/30 bg-warning-subtle px-3 py-2 text-sm text-warning-subtle-foreground">Suspended. Nobody here can sign in or use the workspace. Reason: {item.suspended_reason}</p>}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
        <Stat label="Active people" value={item.active_members} /><Stat label="Sites" value={item.sites} /><Stat label="Incidents" value={item.incidents} /><Stat label="Messages" value={item.messages} /><Stat label="Last activity" value={ago(item.last_activity, now)} />
      </div>
      <section className="grid gap-3 sm:grid-cols-3" aria-label="Plan, modules and Theo">
        <div className="soft-card grid content-start gap-2 p-4"><h2 className="text-sm font-semibold">Plan</h2>
          <label className="text-sm"><span className="sr-only">Plan</span><select value={item.plan} disabled={!manage} className="h-10 w-full rounded-md border border-border bg-surface-raised px-2 text-sm capitalize sm:h-8"
            onChange={(event) => void change(() => call("platform.setPlan", { id, plan: event.target.value }), `${item.name} is now on ${event.target.value}.`, state.reload)}>{plans.map((plan) => <option key={plan} value={plan}>{plan}</option>)}</select></label></div>
        <div className="soft-card grid content-start gap-2 p-4"><h2 className="text-sm font-semibold">Modules</h2>
          <p className="text-sm text-fg-muted">{data.modules.all ? "Every module." : `${data.modules.granted.length} of ${data.modules.available.length} modules.`}</p>
          {manage && <Button asChild variant="secondary" size="sm" className="w-fit"><Link href={`/admin/organisations/${id}/entitlements`}>Edit modules</Link></Button>}</div>
        <div className="soft-card grid content-start gap-2 p-4"><h2 className="text-sm font-semibold">Theo</h2>
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" role="switch" className="size-4 accent-primary" disabled={!manage} checked={data.theoEnabled} aria-label={`Theo for ${item.name}`}
            onChange={(event) => void change(() => call("platform.setTheo", { id, enabled: event.target.checked }), `Theo was switched ${event.target.checked ? "on" : "off"} for ${item.name}.`, state.reload)} />{data.theoEnabled ? "On" : "Off"}</label>
          <p className="text-xs text-fg-muted">Only administrators in this company can use Theo.</p></div>
      </section>
      <section className="grid gap-3 lg:grid-cols-2" aria-label="Company record and owner">
        <div className="soft-card grid content-start gap-2 p-4"><div className="flex items-center justify-between gap-2"><h2 className="text-sm font-semibold">Company record</h2>{manage && <Button size="sm" variant="secondary" onClick={() => setEditing(true)}>{data.account ? "Edit" : "Add details"}</Button>}</div>
          {data.account ? <dl className="grid gap-1 text-sm">
            {([["Registered name", data.account.registered_name], ["Registration number", data.account.company_number ?? "Not recorded"], ["Address", [data.account.address_line1, data.account.address_line2, data.account.city, data.account.postcode].filter(Boolean).join(", ")], ["Contact", `${data.account.contact_name}, ${data.account.contact_title}`], ["Contact email", data.account.contact_email],
              ["Status", data.account.account_status === "trial" ? `Trial${data.account.trial_ends_on ? ` until ${new Date(data.account.trial_ends_on).toLocaleDateString("en-GB", { dateStyle: "long" })}` : ""}` : "Active"], ["Billing", `${data.account.billing_frequency === "annual" ? "Annual" : "Monthly"}, ${data.account.currency}`], ["Employee allowance", data.account.employee_allowance.toLocaleString("en-GB")], ["Jurisdiction", jurisdictions.find((item) => item.id === data.account!.jurisdiction)?.label ?? data.account.jurisdiction]] as const).map(([label, value]) => <div key={label} className="flex gap-3"><dt className="w-32 shrink-0 text-fg-muted">{label}</dt><dd className="min-w-0 break-words">{value}</dd></div>)}
          </dl> : <p className="text-sm text-fg-muted">This company was created before account records existed. Add its details to set an employee allowance and billing information.</p>}</div>
        <div className="soft-card grid content-start gap-2 p-4"><h2 className="text-sm font-semibold">Company owner</h2>
          {data.ownerInvite ? <>
            <p className="flex flex-wrap items-center gap-2 text-sm"><span className="min-w-0 break-all">{data.ownerInvite.email}</span><Badge tone={data.ownerInvite.state === "accepted" ? "success" : data.ownerInvite.state === "pending" ? "info" : "warning"}>{{ accepted: "Activated", pending: "Invited", expired: "Link expired", revoked: "Revoked" }[data.ownerInvite.state]}</Badge></p>
            <p className="text-xs text-fg-muted">{data.ownerInvite.state === "accepted" ? `Activated ${data.account?.owner_activated_at ? when(data.account.owner_activated_at) : ""}` : data.ownerInvite.state === "pending" ? `Link expires ${when(data.ownerInvite.expires_at)}` : "No working link. Send a new invitation."}{data.ownerInvite.send_count ? ` · email sent ${when(data.ownerInvite.last_sent_at ?? data.ownerInvite.created_at)}` : data.ownerInvite.state === "pending" ? " · email not sent" : ""}</p>
          </> : <p className="text-sm text-fg-muted">No owner has been invited yet.</p>}
          {manage && <div className="flex flex-wrap gap-2"><Button size="sm" variant="secondary" onClick={() => setInviting(true)}>{data.ownerInvite?.state === "accepted" ? "Invite a replacement owner" : data.ownerInvite ? "Resend invitation" : "Invite owner"}</Button>
            {data.ownerInvite?.state === "pending" && <Button size="sm" variant="critical-outline" onClick={() => void change(() => call("platform.revokeOwnerInvite", { id }), "The owner invitation was revoked. Its link no longer works.", state.reload)}>Revoke</Button>}</div>}</div>
      </section>
      <section className="grid gap-2"><h2 className="text-sm font-semibold">Support access</h2>
        <Panel><ul className="divide-y divide-border">
          {data.support.map((row) => { const status = supportStatus(row, now); const live = status === "In session" || status === "Waiting to be used";
            return <li key={row.id} className="flex flex-wrap items-center gap-3 px-4 py-3"><div className="min-w-0 flex-1"><p className="truncate text-sm">{row.session_minutes} minute session{row.note ? ` · ${row.note}` : ""}</p>
              <p className="text-xs text-fg-muted">Created {ago(row.created_at, now)}{row.session_until && row.redeemed_at ? ` · ends ${time(row.session_until)}` : ""}</p></div>
              <Badge tone={status === "In session" ? "warning" : status === "Waiting to be used" ? "info" : "neutral"}>{status}</Badge>
              {support && live && <Button size="sm" variant="critical-outline" onClick={() => void change(() => call("platform.revokeSupport", { id: row.id }), "Support access was revoked.", state.reload)}>Revoke</Button>}</li>; })}
          {!data.support.length && <li className="list-none px-4 py-6 text-center text-sm text-fg-muted">No support access has been given to this company.</li>}
        </ul></Panel></section>
      <section className="grid gap-2"><div className="flex items-center justify-between"><h2 className="text-sm font-semibold">Platform actions on this company</h2><Link className="text-xs underline" href={`/admin/audit?company=${id}`}>All of them</Link></div><AuditList rows={data.audit.map((row) => ({ ...row, organization_name: null, organization_id: id }))} showCompany={false} /></section>

      <SuspendDialog company={suspending ? item : null} onClose={() => setSuspending(false)} onConfirm={(reason) => { setSuspending(false); void change(() => call("platform.suspend", { id, reason }), `${item.name} was suspended. Nobody there can sign in or use the workspace.`, state.reload); }} />
      <SupportDialog company={supporting ? item : null} onClose={() => setSupporting(false)} onCreate={(minutes, note) => { setSupporting(false); void change(async () => { const result = await call<{ code: string; sessionMinutes: number }>("platform.createSupportCode", { id, minutes, note }); setIssued({ code: result.code, company: item.name, sessionMinutes: result.sessionMinutes }); return "Support code created. It is shown once."; }, "Support code created.", state.reload); }} />
      <EditCompanyDialog open={editing} initial={accountForm(data.account, item.name)} onClose={() => setEditing(false)} onSave={(values) => change(async () => { await call("platform.updateCompany", { id, details: values }); setEditing(false); return "Company details were saved."; }, "Saved.", state.reload)} />
      <OwnerInviteDialog open={inviting} defaultEmail={data.ownerInvite?.state === "accepted" ? "" : data.ownerInvite?.email ?? data.account?.contact_email ?? ""} onClose={() => setInviting(false)} onSend={(email) => change(async () => {
        const result = await call<{ email: string; emailed: boolean; path?: string }>("platform.inviteOwner", { id, email }); setInviting(false);
        if (!result.emailed && result.path) setLink({ url: `${location.origin}${result.path}`, email: result.email });
        return result.emailed ? `An activation email was sent to ${result.email}.` : "The invitation was created but not emailed.";
      }, "Invitation sent.", state.reload)} />
      <IssuedLinkDialog link={link} onClose={() => setLink(null)} />
      <IssuedCodeDialog issued={issued} onClose={() => setIssued(null)} />
    </>;
  }}</Async>;
}

/** The edit form's starting values from the stored record, or blanks for a company that predates account records. */
function accountForm(account: CompanyAccount | null, name: string): CompanyFormValues {
  if (!account) return { ...emptyCompany(), registeredName: name };
  return {
    registeredName: account.registered_name, tradingName: account.trading_name ?? "", companyNumber: account.company_number ?? "", addressLine1: account.address_line1, addressLine2: account.address_line2 ?? "", city: account.city, postcode: account.postcode, country: account.country,
    phone: account.phone, email: account.email, website: account.website ?? "", contactName: account.contact_name, contactTitle: account.contact_title, contactEmail: account.contact_email, contactPhone: account.contact_phone,
    billingFrequency: account.billing_frequency, employeeAllowance: String(account.employee_allowance), subscriptionStartsOn: account.subscription_starts_on, trialEndsOn: account.trial_ends_on ?? "", timezone: account.timezone, currency: account.currency, jurisdiction: account.jurisdiction, accountStatus: account.account_status,
  };
}
