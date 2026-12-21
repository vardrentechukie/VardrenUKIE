"use client";
import * as React from "react";
import { ArrowLeft, Check, Lock, Plus, RotateCcw, Trash2 } from "lucide-react";
import { Badge, type BadgeTone } from "@/components/ui/badge";
import { Banner } from "@/components/ui/banner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Field } from "@/components/ui/field";
import { Figures } from "@/components/ui/figures";
import { Input } from "@/components/ui/input";
import { SearchField } from "@/components/ui/search-field";
import { EmptyState } from "@/components/patterns/states";
import { toast } from "@/components/ui/toast";
import { suite, SuiteError, useLoad, type ListResult } from "./client";
import { Page, Panel } from "./collection-view";
import { RunExports } from "./export-layouts";
import { RunPayslips } from "./payslips";

type Element = { id: string; code: string; kind: "pay" | "reimbursement" | "deduction"; label: string; amountPence: number; minutes?: number; ratePence?: number; multiplierPercent?: number; note?: string; source?: { reference: string } };
type Issue = { severity: "blocking" | "warning"; message: string };
type Run = { id: string; reference: string; name: string; periodStart: string; periodEnd: string; payDate: string | null; status: "draft" | "approved" | "locked"; lineCount: number; grossPence: number; reimbursementPence: number; deductionPence: number; calculatedAt: string | null; approvedAt: string | null; lockedAt: string | null; settled: boolean };
type Line = { id: string; employeeId: string; employeeNumber: string; employeeName: string; regularMinutes: number; overtimeMinutes: number; elements: Element[]; issues: Issue[]; grossPence: number; reimbursementPence: number; deductionPence: number };
type Detail = { run: Run; canApprove: boolean; total: number; page: number; pageSize: number; blockingLines: number; warningLines: number; lines: Line[]; history: { id: number; action: string; reason: string; amountPence: number | null; by: string; at: string }[] };

/** Whole pence to pounds for display. Integer arithmetic only. */
export const gbp = (pence: number) => `${pence < 0 ? "-" : ""}£${Math.floor(Math.abs(pence) / 100).toLocaleString("en-GB")}.${String(Math.abs(pence) % 100).padStart(2, "0")}`;
const hm = (minutes: number) => `${Math.floor(minutes / 60)}h ${String(minutes % 60).padStart(2, "0")}m`;
const when = (iso: string | null) => (iso ? new Date(iso).toLocaleString("en-GB", { dateStyle: "medium", timeStyle: "short" }) : "");
const tone: Record<Run["status"], BadgeTone> = { draft: "warning", approved: "info", locked: "success" };
const words: Record<Run["status"], string> = { draft: "Draft", approved: "Approved", locked: "Locked" };
const failure = (error: unknown) => (error instanceof SuiteError && Array.isArray(error.details) ? `${error.message} ${(error.details as string[]).join(" ")}` : error instanceof Error ? error.message : "That could not be completed.");

export function PayRuns() {
  const [openId, setOpenId] = React.useState<string | null>(null);
  return openId ? <PayRunDetail id={openId} back={() => setOpenId(null)} /> : <PayRunList open={setOpenId} />;
}

function PayRunList({ open }: { open: (id: string) => void }) {
  const runs = useLoad<{ runs: Run[]; canApprove: boolean }>(() => suite("payroll.runs"), "runs");
  const periods = useLoad<ListResult>(() => suite("suite.list", { collection: "pay-periods", status: ["approved"], limit: 100 }), "periods");
  const [pick, setPick] = React.useState("");
  const [busy, setBusy] = React.useState(false);
  const used = new Set((runs.data?.runs ?? []).map((run) => run.name));
  const available = (periods.data?.rows ?? []).filter((row) => !used.has(String(row.data.name)));
  const create = async () => {
    setBusy(true);
    try { const out = await suite<{ run: Run }>("payroll.runCreate", { periodId: pick }); toast({ tone: "success", title: "Pay run created", description: `${out.run.lineCount} employees calculated.` }); open(out.run.id); }
    catch (error) { toast({ tone: "critical", title: "Pay run not created", description: failure(error) }); } finally { setBusy(false); }
  };
  return (
    <Page title="Pay runs" sub="A pay run works out gross pay for an approved pay period: basic hours, overtime, allowances, expenses and agreed deductions. Vardren does not calculate PAYE, National Insurance, pension or student loan.">
      <Panel title="New pay run">
        {periods.error ? <Banner tone="critical">{periods.error}</Banner> : !available.length ? <p className="text-sm text-fg-secondary">There is no approved pay period without a pay run. Approve a pay period under Pay periods first.</p> :
          <div className="flex flex-wrap items-end gap-3">
            <Field label="Approved pay period" htmlFor="run-period" required><select id="run-period" value={pick} onChange={(event) => setPick(event.target.value)} className="h-11 min-w-64 rounded-xl border border-border-strong bg-surface-raised px-3.5 text-md text-fg"><option value="">Choose a pay period</option>{available.map((row) => <option key={row.id} value={row.id}>{String(row.data.name)} ({String(row.data.start)} to {String(row.data.end)})</option>)}</select></Field>
            <Button loading={busy} disabled={!pick} onClick={create}><Plus /> Create and calculate</Button>
          </div>}
      </Panel>
      {runs.error ? <EmptyState title="Pay runs could not be loaded" body={runs.error} /> : runs.loading && !runs.data ? <p className="text-sm text-fg-muted">Loading…</p> : !runs.data?.runs.length ? <EmptyState title="No pay runs yet" body="Create one from an approved pay period." /> :
        <div className="overflow-x-auto rounded-[28px] bg-surface-raised shadow-xs"><table className="w-full text-sm"><caption className="sr-only">Pay runs</caption>
          <thead><tr className="border-b border-border text-left text-xs text-fg-muted"><th scope="col" className="p-3 font-medium">Run</th><th scope="col" className="p-3 font-medium">Period</th><th scope="col" className="p-3 font-medium">Status</th><th scope="col" className="p-3 text-right font-medium">Employees</th><th scope="col" className="p-3 text-right font-medium">Gross pay</th></tr></thead>
          <tbody>{runs.data.runs.map((run) => <tr key={run.id} className="border-b border-border last:border-0 hover:bg-surface-hover"><td className="p-3"><button className="font-medium text-link underline-offset-4 hover:underline" onClick={() => open(run.id)}>{run.reference} · {run.name}</button></td><td className="p-3 text-fg-secondary">{run.periodStart} to {run.periodEnd}</td><td className="p-3"><Badge tone={tone[run.status]}>{words[run.status]}</Badge></td><td className="p-3 text-right tabular-nums">{run.lineCount}</td><td className="p-3 text-right tabular-nums">{gbp(run.grossPence)}</td></tr>)}</tbody></table></div>}
    </Page>
  );
}

function PayRunDetail({ id, back }: { id: string; back: () => void }) {
  const [page, setPage] = React.useState(0);
  const [q, setQ] = React.useState("");
  const { data, error, loading, reload } = useLoad<Detail>(() => suite("payroll.runGet", { id, page, q: q || undefined }), `${id}|${page}|${q}`);
  const [busy, setBusy] = React.useState("");
  const [adjusting, setAdjusting] = React.useState<Line | null>(null);
  const [reason, setReason] = React.useState<{ title: string; submit: (reason: string) => Promise<void> } | null>(null);
  const act = async (name: string, action: string, input: Record<string, unknown> = {}, done?: string) => {
    setBusy(name);
    try { await suite(action, { id, ...input }); if (done) toast({ tone: "success", title: done }); reload(); }
    catch (caught) { toast({ tone: "critical", title: "That did not work", description: failure(caught) }); } finally { setBusy(""); }
  };
  if (error) return <Page title="Pay run" actions={<Button variant="secondary" onClick={back}><ArrowLeft /> All pay runs</Button>}><EmptyState title="The pay run could not be loaded" body={error} /></Page>;
  if (!data) return <Page title="Pay run"><p className="text-sm text-fg-muted">{loading ? "Loading…" : ""}</p></Page>;
  const { run } = data;
  const draft = run.status === "draft";
  const net = run.grossPence + run.reimbursementPence - run.deductionPence;
  const pages = Math.max(1, Math.ceil(run.lineCount / data.pageSize));
  return (
    <Page title={`${run.reference} · ${run.name}`} sub={`${run.periodStart} to ${run.periodEnd}${run.payDate ? ` · pay date ${run.payDate}` : ""}`}
      actions={<div className="flex flex-wrap items-center gap-2"><Badge tone={tone[run.status]}>{words[run.status]}</Badge><Button variant="secondary" size="sm" onClick={back}><ArrowLeft /> All pay runs</Button></div>}>
      <Figures label="Pay run totals" items={[{ key: "gross", label: "Gross pay", value: gbp(run.grossPence) }, { key: "reimb", label: "Expenses repaid", value: gbp(run.reimbursementPence) }, { key: "ded", label: "Agreed deductions", value: gbp(run.deductionPence) }, { key: "net", label: "Pay before tax and other statutory deductions", value: gbp(net) }]} />
      {data.blockingLines > 0 && draft && <Banner tone="critical" title={`${data.blockingLines} employee${data.blockingLines === 1 ? " has" : "s have"} a problem that stops approval`}>Open the employee rows marked below to see what to fix, then recalculate.</Banner>}
      {data.warningLines > 0 && draft && <Banner tone="warning" title={`${data.warningLines} employee${data.warningLines === 1 ? " has" : "s have"} a warning`}>Warnings do not stop approval but should be read.</Banner>}
      {run.status === "locked" && <Banner tone="success" title="This pay run is locked">Its figures are final. To correct a payment, add an adjustment to the next pay run.{!run.settled && " Some records are not yet marked as paid: lock it again to finish."}</Banner>}
      <div className="flex flex-wrap items-center gap-2">
        {draft && <><Button variant="secondary" loading={busy === "calc"} onClick={() => act("calc", "payroll.runRecalculate", {}, "Recalculated")}><RotateCcw /> Recalculate</Button>
          {data.canApprove && <Button loading={busy === "approve"} disabled={run.lineCount === 0} onClick={() => act("approve", "payroll.runApprove", {}, "Pay run approved")}><Check /> Approve</Button>}
          <Button variant="critical-outline" loading={busy === "delete"} onClick={async () => { await act("delete", "payroll.runDelete", {}, "Draft deleted"); back(); }}><Trash2 /> Delete draft</Button></>}
        {run.status === "approved" && data.canApprove && <><Button loading={busy === "lock"} onClick={() => act("lock", "payroll.runLock", {}, "Pay run locked")}><Lock /> Lock</Button>
          <Button variant="secondary" onClick={() => setReason({ title: "Reopen this pay run", submit: (text) => act("reopen", "payroll.runReopen", { reason: text }, "Pay run reopened") })}><RotateCcw /> Reopen</Button></>}
        {run.calculatedAt && <span className="text-xs text-fg-muted">Calculated {when(run.calculatedAt)}</span>}
      </div>
      <div className="max-w-sm"><SearchField aria-label="Search employees" value={q} onValueChange={(value) => { setPage(0); setQ(value); }} placeholder="Name or employee number" /></div>
      {!data.lines.length ? <EmptyState title={q ? "No employees match" : "No employees in this run"} body={q ? undefined : "Approve timesheets for the period, then recalculate."} /> :
        <div className="overflow-x-auto rounded-[28px] bg-surface-raised shadow-xs"><table className="w-full text-sm"><caption className="sr-only">Employees in this pay run</caption>
          <thead><tr className="border-b border-border text-left text-xs text-fg-muted"><th scope="col" className="p-3 font-medium">Employee</th><th scope="col" className="p-3 text-right font-medium">Basic</th><th scope="col" className="p-3 text-right font-medium">Overtime</th><th scope="col" className="p-3 text-right font-medium">Gross pay</th><th scope="col" className="p-3 text-right font-medium">Expenses</th><th scope="col" className="p-3 text-right font-medium">Deductions</th><th scope="col" className="p-3"><span className="sr-only">Details</span></th></tr></thead>
          <tbody>{data.lines.map((line) => <LineRows key={line.id} line={line} draft={draft} adjust={() => setAdjusting(line)} removeAdjustment={(element) => setReason({ title: `Remove ${element.label}`, submit: (text) => act("rm", "payroll.runRemoveAdjustment", { employeeId: line.employeeId, elementId: element.id, reason: text }, "Adjustment removed") })} />)}</tbody></table></div>}
      {pages > 1 && <div className="flex items-center justify-between text-sm text-fg-secondary"><span>Page {page + 1} of {pages}</span><div className="flex gap-2"><Button variant="secondary" size="sm" disabled={page === 0} onClick={() => setPage(page - 1)}>Previous</Button><Button variant="secondary" size="sm" disabled={page + 1 >= pages} onClick={() => setPage(page + 1)}>Next</Button></div></div>}
      <RunExports runId={run.id} status={run.status} canExport={data.canApprove} />
      <RunPayslips runId={run.id} status={run.status} />
      <Panel title="History">{!data.history.length ? <p className="text-sm text-fg-secondary">Nothing recorded yet.</p> : <ul className="grid gap-2 text-sm">{data.history.map((h) => <li key={h.id} className="flex flex-wrap justify-between gap-2 border-b border-border pb-2 last:border-0"><span><span className="font-medium">{h.action.replaceAll("_", " ")}</span> · {h.reason}{h.amountPence !== null && ` · ${gbp(h.amountPence)}`}</span><span className="text-fg-muted">{h.by} · {when(h.at)}</span></li>)}</ul>}</Panel>
      {adjusting && <AdjustDialog line={adjusting} close={() => setAdjusting(null)} submit={async (input) => { await act("adjust", "payroll.runAdjust", { employeeId: adjusting.employeeId, ...input }, "Adjustment added"); setAdjusting(null); }} />}
      {reason && <ReasonDialog title={reason.title} close={() => setReason(null)} submit={async (text) => { await reason.submit(text); setReason(null); }} />}
    </Page>
  );
}

function LineRows({ line, draft, adjust, removeAdjustment }: { line: Line; draft: boolean; adjust: () => void; removeAdjustment: (element: Element) => void }) {
  const [openRow, setOpenRow] = React.useState(false);
  const blocking = line.issues.some((i) => i.severity === "blocking");
  const money = (pence: number) => (pence ? gbp(pence) : "–");
  const basic = line.elements.find((e) => e.code === "regular"), overtime = line.elements.find((e) => e.code === "overtime");
  return (
    <>
      <tr className="border-b border-border last:border-0">
        <td className="p-3"><div className="font-medium">{line.employeeName}</div><div className="text-xs text-fg-muted">{line.employeeNumber}{line.issues.length > 0 && <> · <Badge tone={blocking ? "critical" : "warning"}>{blocking ? "Fix before approval" : "Check"}</Badge></>}</div></td>
        <td className="p-3 text-right tabular-nums">{basic ? <>{money(basic.amountPence)}<div className="text-xs text-fg-muted">{hm(basic.minutes ?? 0)}</div></> : "–"}</td>
        <td className="p-3 text-right tabular-nums">{overtime ? <>{money(overtime.amountPence)}<div className="text-xs text-fg-muted">{hm(overtime.minutes ?? 0)}</div></> : "–"}</td>
        <td className="p-3 text-right font-medium tabular-nums">{gbp(line.grossPence)}</td><td className="p-3 text-right tabular-nums">{money(line.reimbursementPence)}</td><td className="p-3 text-right tabular-nums">{money(line.deductionPence)}</td>
        <td className="p-3 text-right"><Button variant="ghost" size="sm" aria-expanded={openRow} onClick={() => setOpenRow(!openRow)}>{openRow ? "Hide" : "Details"}</Button></td>
      </tr>
      {openRow && <tr className="border-b border-border bg-surface-hover/40"><td colSpan={7} className="p-3"><div className="grid gap-2">
        {line.issues.map((issue, n) => <Banner key={n} tone={issue.severity === "blocking" ? "critical" : "warning"}>{issue.message}</Banner>)}
        <ul className="grid gap-1 text-sm">{line.elements.map((e) => <li key={e.id} className="flex flex-wrap justify-between gap-2"><span>{e.label}{e.minutes ? ` · ${hm(e.minutes)} at ${gbp(e.ratePence ?? 0)}/h${e.multiplierPercent && e.multiplierPercent !== 100 ? ` × ${e.multiplierPercent / 100}` : ""}` : ""}{e.source ? ` · ${e.source.reference}` : ""}{e.code === "adjustment" && e.note ? ` · ${e.note}` : ""}<Badge tone="outline" className="ml-2">{e.kind === "pay" ? "Pay" : e.kind === "reimbursement" ? "Repaid" : "Deduction"}</Badge></span><span className="flex items-center gap-2 tabular-nums">{e.kind === "deduction" ? "-" : ""}{gbp(e.amountPence)}{draft && e.code === "adjustment" && <Button variant="ghost" size="sm" aria-label={`Remove ${e.label}`} onClick={() => removeAdjustment(e)}><Trash2 /></Button>}</span></li>)}</ul>
        {draft && <div><Button variant="secondary" size="sm" onClick={adjust}><Plus /> Add adjustment</Button></div>}
      </div></td></tr>}
    </>
  );
}

function AdjustDialog({ line, close, submit }: { line: Line; close: () => void; submit: (input: { kind: string; label: string; amount: string; reason: string }) => Promise<void> }) {
  const [form, setForm] = React.useState({ kind: "pay", label: "", amount: "", reason: "" });
  const [busy, setBusy] = React.useState(false);
  const set = (key: keyof typeof form) => (event: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setForm({ ...form, [key]: event.target.value });
  return (
    <Dialog open onOpenChange={(next) => !next && close()}><DialogContent>
      <DialogHeader><DialogTitle>Add an adjustment for {line.employeeName}</DialogTitle></DialogHeader>
      <p className="text-sm text-fg-secondary">Use this to correct an earlier payment or add a one-off amount. It is recorded against you with your reason and cannot be hidden.</p>
      <Field label="Type" htmlFor="adj-kind" required><select id="adj-kind" value={form.kind} onChange={set("kind")} className="h-11 w-full rounded-xl border border-border-strong bg-surface-raised px-3.5 text-md text-fg"><option value="pay">Extra pay (counts towards gross pay)</option><option value="reimbursement">Expenses repaid</option><option value="deduction">Agreed deduction</option></select></Field>
      <Field label="Description" htmlFor="adj-label" required><Input id="adj-label" value={form.label} maxLength={80} onChange={set("label")} /></Field>
      <Field label="Amount (£)" htmlFor="adj-amount" required hint="Pounds and pence, for example 19.99"><Input id="adj-amount" inputMode="decimal" value={form.amount} onChange={set("amount")} /></Field>
      <Field label="Reason" htmlFor="adj-reason" required><Input id="adj-reason" value={form.reason} maxLength={500} onChange={set("reason")} /></Field>
      <div className="flex justify-end gap-2"><Button variant="secondary" onClick={close}>Cancel</Button><Button loading={busy} disabled={form.label.trim().length < 2 || !form.amount || form.reason.trim().length < 3} onClick={async () => { setBusy(true); try { await submit(form); } finally { setBusy(false); } }}>Add adjustment</Button></div>
    </DialogContent></Dialog>
  );
}

function ReasonDialog({ title, close, submit }: { title: string; close: () => void; submit: (reason: string) => Promise<void> }) {
  const [text, setText] = React.useState("");
  const [busy, setBusy] = React.useState(false);
  return (
    <Dialog open onOpenChange={(next) => !next && close()}><DialogContent>
      <DialogHeader><DialogTitle>{title}</DialogTitle></DialogHeader>
      <Field label="Reason" htmlFor="reason-text" required hint="Recorded in the pay run history"><Input id="reason-text" value={text} maxLength={500} onChange={(event) => setText(event.target.value)} /></Field>
      <div className="flex justify-end gap-2"><Button variant="secondary" onClick={close}>Cancel</Button><Button loading={busy} disabled={text.trim().length < 3} onClick={async () => { setBusy(true); try { await submit(text); } finally { setBusy(false); } }}>Confirm</Button></div>
    </DialogContent></Dialog>
  );
}

type Settings = { employerName: string; payeReference: string; accountsOfficeReference: string; employerAddress: string; requireSecondApprover: boolean; canEdit: boolean };
/** Employer details that appear on payslips, and the optional rule that a second person approves each run. */
export function PayrollSettings() {
  const { data, error, loading } = useLoad<Settings>(() => suite("payroll.settings"), "settings");
  if (error) return <Page title="Payroll settings"><EmptyState title="Settings could not be loaded" body={error} /></Page>;
  if (!data) return <Page title="Payroll settings"><p className="text-sm text-fg-muted">{loading ? "Loading…" : ""}</p></Page>;
  return <SettingsForm initial={data} />;
}

function SettingsForm({ initial }: { initial: Settings }) {
  const [form, setForm] = React.useState<Settings>(initial);
  const [busy, setBusy] = React.useState(false);
  const text = (key: "employerName" | "payeReference" | "accountsOfficeReference" | "employerAddress") => ({ value: form[key], disabled: !form.canEdit, onChange: (event: React.ChangeEvent<HTMLInputElement>) => setForm({ ...form, [key]: event.target.value }) });
  const save = async () => { setBusy(true); try { await suite("payroll.saveSettings", form); toast({ tone: "success", title: "Payroll settings saved" }); } catch (caught) { toast({ tone: "critical", title: "Not saved", description: failure(caught) }); } finally { setBusy(false); } };
  return (
    <Page title="Payroll settings" sub="These details appear on payslips. Only people who can approve payroll can change them.">
      <Panel title="Employer"><div className="grid max-w-xl gap-3">
        <Field label="Employer name" htmlFor="ps-name"><Input id="ps-name" maxLength={160} {...text("employerName")} /></Field>
        <Field label="PAYE reference" htmlFor="ps-paye" hint="For example 123/AB456, as shown on your HMRC paperwork"><Input id="ps-paye" maxLength={40} {...text("payeReference")} /></Field>
        <Field label="Accounts Office reference" htmlFor="ps-ao"><Input id="ps-ao" maxLength={40} {...text("accountsOfficeReference")} /></Field>
        <Field label="Employer address" htmlFor="ps-addr"><Input id="ps-addr" maxLength={400} {...text("employerAddress")} /></Field>
        <label className="flex items-start gap-2 text-sm"><input type="checkbox" className="mt-1" checked={form.requireSecondApprover} disabled={!form.canEdit} onChange={(event) => setForm({ ...form, requireSecondApprover: event.target.checked })} /><span><span className="font-medium">A different person must approve each pay run</span><br /><span className="text-fg-secondary">The person who last calculated a run cannot approve it.</span></span></label>
        {form.canEdit && <div><Button loading={busy} onClick={save}>Save settings</Button></div>}
      </div></Panel>
    </Page>
  );
}
