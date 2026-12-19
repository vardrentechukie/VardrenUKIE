"use client";
import * as React from "react";
import { ArrowLeft, Download, FileUp } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Banner } from "@/components/ui/banner";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { EmptyState } from "@/components/patterns/states";
import { toast } from "@/components/ui/toast";
import { parseCsv } from "@/lib/csv-parse";
import { formatHours } from "@/domain/payroll-math";
import { importFields, type PayslipView } from "@/domain/payslip";
import { suite, SuiteError, useLoad } from "./client";
import { Page, Panel } from "./collection-view";
import { gbp } from "./pay-runs";

const longDate = (iso: string | null) => (iso ? new Date(`${iso}T12:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" }) : "Not set");
const failure = (error: unknown) => (error instanceof Error ? error.message : "That could not be completed.");

async function downloadPdf(id: string) {
  const organizationId = sessionStorage.getItem("vardren.selected-organization");
  const response = await fetch(`/api/payslips/${id}/pdf${organizationId ? `?organizationId=${encodeURIComponent(organizationId)}` : ""}`, { credentials: "same-origin" });
  if (!response.ok) throw new Error(((await response.json().catch(() => ({}))) as { error?: string }).error ?? "The PDF could not be created.");
  const url = URL.createObjectURL(await response.blob());
  const link = document.createElement("a"); link.href = url; link.download = response.headers.get("Content-Disposition")?.match(/filename="([^"]+)"/)?.[1] ?? "payslip.pdf"; link.click(); URL.revokeObjectURL(url);
}

const Line = ({ label, sub, value, strong }: { label: string; sub?: string; value: string; strong?: boolean }) => <div className={`flex items-baseline justify-between gap-3 py-1.5 ${strong ? "border-t border-border font-semibold" : ""}`}><span className="min-w-0">{label}{sub && <span className="block text-xs font-normal text-fg-muted">{sub}</span>}</span><span className="tabular-nums">{value}</span></div>;

/** The payslip as a page: employer and employee details, payments, deductions, net pay and year to date. */
export function PayslipDocument({ p }: { p: PayslipView }) {
  const pays = p.elements.filter((e) => e.kind === "pay"), agreed = p.elements.filter((e) => e.kind === "deduction"), repaid = p.elements.filter((e) => e.kind === "reimbursement");
  const ytd = p.yearToDate;
  const ytdRows: [string, number | undefined][] = [["Gross pay (provider)", ytd.providerGrossPence], ["Income tax (provider)", ytd.providerTaxPence], ["National Insurance (provider)", ytd.providerNiPence], ["Employee pension (provider)", ytd.providerPensionPence], ["Gross pay in Vardren pay runs", ytd.vardrenGrossPence]];
  const detail = (label: string, value: string) => <div><dt className="text-xs text-fg-muted">{label}</dt><dd className="text-sm font-medium">{value}</dd></div>;
  return (
    <article aria-label={`Payslip ${p.reference}`} className="mx-auto grid max-w-3xl gap-4 rounded-2xl border border-border bg-surface p-4 shadow-xs sm:p-6">
      <header className="flex flex-wrap items-start justify-between gap-3 border-b border-border pb-4">
        <div><h2 className="text-lg font-semibold">{p.employerName}</h2>{p.employerAddress && <p className="whitespace-pre-line text-xs text-fg-secondary">{p.employerAddress.replace(/, */g, "\n")}</p>}</div>
        <div className="text-right"><p className="text-xl font-semibold tracking-tight text-primary-subtle-foreground">Payslip</p><p className="text-xs text-fg-muted">Reference {p.reference}</p>{p.status === "draft" && <Badge tone="warning">Draft</Badge>}</div>
      </header>
      <dl className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        {detail("Employee", p.employeeName)}{detail("Employee number", p.employeeNumber)}{detail("National Insurance number", p.niNumber ?? "Not shown")}
        {detail("Pay date", longDate(p.payDate))}{detail("Pay period", `${longDate(p.periodStart)} to ${longDate(p.periodEnd)}`)}{detail("Tax code", p.taxCode ?? "Not provided")}
        {detail("Employer PAYE reference", p.payeReference ?? "Not set")}{detail("Tax year", p.taxYear)}
      </dl>
      <section aria-label="Payments"><h3 className="rounded-md bg-primary-subtle px-3 py-1 text-xs font-semibold uppercase tracking-wide text-primary-subtle-foreground">Payments</h3>
        {pays.map((e, i) => <Line key={e.id ?? i} label={e.label} sub={e.minutes ? `${formatHours(e.minutes)} hours at ${gbp(e.ratePence ?? 0)}${e.multiplierPercent && e.multiplierPercent !== 100 ? ` × ${e.multiplierPercent / 100}` : ""}` : undefined} value={gbp(e.amountPence)} />)}
        <Line strong label="Gross pay" value={gbp(p.grossPence)} /></section>
      <section aria-label="Deductions"><h3 className="rounded-md bg-primary-subtle px-3 py-1 text-xs font-semibold uppercase tracking-wide text-primary-subtle-foreground">Deductions</h3>
        {p.providerDeductions.map((d, i) => <Line key={i} label={d.label} value={`-${gbp(d.amountPence)}`} />)}
        {agreed.map((e, i) => <Line key={e.id ?? i} label={e.label} value={`-${gbp(e.amountPence)}`} />)}
        {!p.providerDeductions.length && !agreed.length && <Line label="No deductions" value={gbp(0)} />}
        <Line strong label="Total deductions" value={`-${gbp(p.providerDeductionPence + p.agreedDeductionPence)}`} /></section>
      {repaid.length > 0 && <section aria-label="Expenses repaid"><h3 className="rounded-md bg-primary-subtle px-3 py-1 text-xs font-semibold uppercase tracking-wide text-primary-subtle-foreground">Expenses repaid</h3>{repaid.map((e, i) => <Line key={e.id ?? i} label={e.label} value={gbp(e.amountPence)} />)}</section>}
      <div className="flex items-center justify-between rounded-xl bg-primary px-4 py-3 text-primary-foreground"><span className="text-sm font-semibold uppercase tracking-wide">Net pay</span><span className="text-xl font-semibold tabular-nums">{p.netPence === null ? "Awaiting payroll provider" : gbp(p.netPence)}</span></div>
      {ytdRows.some(([, v]) => v !== undefined) && <section aria-label="Year to date"><h3 className="rounded-md bg-primary-subtle px-3 py-1 text-xs font-semibold uppercase tracking-wide text-primary-subtle-foreground">Year to date, tax year {p.taxYear}</h3>{ytdRows.map(([label, v]) => v === undefined ? null : <Line key={label} label={label} value={gbp(v)} />)}</section>}
      <p className="text-xs text-fg-muted">Deductions listed above other than agreed ones, net pay and figures marked (provider) were calculated by your payroll provider and imported into Vardren. Hours and gross pay were calculated by Vardren from approved timesheets. Pay run {p.runReference}.</p>
    </article>
  );
}

export function PayslipPage({ id, back }: { id: string; back: () => void }) {
  const { data, error, loading } = useLoad<PayslipView>(() => suite("payslips.get", { id }), id);
  const [busy, setBusy] = React.useState(false);
  return (
    <Page title="Payslip" actions={<div className="flex gap-2"><Button variant="secondary" size="sm" onClick={back}><ArrowLeft /> Back</Button>{data && <Button size="sm" loading={busy} onClick={async () => { setBusy(true); try { await downloadPdf(id); } catch (e) { toast({ tone: "critical", title: "Not downloaded", description: failure(e) }); } finally { setBusy(false); } }}><Download /> Download PDF</Button>}</div>}>
      {error ? <EmptyState title="This payslip could not be opened" body={error} /> : loading && !data ? <p className="text-sm text-fg-muted">Loading…</p> : data ? <PayslipDocument p={data} /> : null}
    </Page>
  );
}

/** The employee's own published payslips, newest first. */
export function MyPayslips() {
  const { data, error, loading } = useLoad<{ payslips: { id: string; periodStart: string; periodEnd: string; payDate: string | null; grossPence: number; netPence: number | null; reference: string }[] }>(() => suite("payslips.mine"), "mine");
  const [open, setOpen] = React.useState<string | null>(null);
  if (open) return <PayslipPage id={open} back={() => setOpen(null)} />;
  return (
    <Page title="Payslips" sub="Your payslips appear here once your employer has published them.">
      {error ? <EmptyState title="Your payslips could not be loaded" body={error} /> : loading && !data ? <p className="text-sm text-fg-muted">Loading…</p> : !data?.payslips.length ? <EmptyState title="No payslips yet" body="When a payslip is published you will see it here." /> :
        <ul className="grid gap-2">{data.payslips.map((p) => <li key={p.id}><button className="flex w-full flex-wrap items-center justify-between gap-2 rounded-xl border border-border bg-surface p-3 text-left hover:bg-surface-hover" onClick={() => setOpen(p.id)}><span><span className="block font-medium">Pay date {longDate(p.payDate)}</span><span className="block text-xs text-fg-muted">{p.periodStart} to {p.periodEnd} · {p.reference}</span></span><span className="text-right tabular-nums"><span className="block text-xs text-fg-muted">Net pay</span><span className="font-semibold">{p.netPence === null ? "–" : gbp(p.netPence)}</span></span></button></li>)}</ul>}
    </Page>
  );
}

type Summary = { applied: boolean; rows: number; valid: number; errorCount: number; errors: { row: number; employeeNumber: string; message: string }[]; notInFile: number };
type RunPayslips = { runStatus: string; canApprove: boolean; total: number; imported: number; published: number; payslips: { id: string; employeeName: string; employeeNumber: string; status: string; grossPence: number; netPence: number | null; imported: boolean }[] };

/** On a locked pay run: create payslips, import the provider's figures, publish, and open any payslip. */
export function RunPayslips({ runId, status }: { runId: string; status: "draft" | "approved" | "locked" }) {
  const [page, setPage] = React.useState(0);
  const { data, error, reload } = useLoad<RunPayslips>(() => suite("payroll.payslips", { runId, page }), `${runId}|${page}|${status}`);
  const [busy, setBusy] = React.useState("");
  const [open, setOpen] = React.useState<string | null>(null);
  const [table, setTable] = React.useState<string[][] | null>(null);
  if (open) return <PayslipPage id={open} back={() => setOpen(null)} />;
  if (status !== "locked") return <Panel title="Payslips"><p className="text-sm text-fg-secondary">Lock the pay run, then create payslips from it.</p></Panel>;
  const act = async (name: string, action: string, done: (out: never) => string) => {
    setBusy(name);
    try { const out = await suite<never>(action, { runId }); toast({ tone: "success", title: done(out) }); reload(); } catch (e) { toast({ tone: "critical", title: "That did not work", description: failure(e) }); } finally { setBusy(""); }
  };
  return (
    <Panel title="Payslips">
      {error ? <Banner tone="critical">{error}</Banner> : !data ? <p className="text-sm text-fg-muted">Loading…</p> : <>
        {data.total === 0 ? <><p className="text-sm text-fg-secondary">Create a payslip for everyone in this run. Employer details come from Payroll settings.</p>{data.canApprove && <div><Button loading={busy === "create"} onClick={() => act("create", "payroll.payslipsCreate", (o: { created: number }) => `${o.created} payslips created`)}>Create payslips</Button></div>}</> : <>
          <p className="text-sm text-fg-secondary">{data.total} payslips · {data.imported} with provider figures · {data.published} published. Tax, National Insurance, pension, student loan and net pay come from your payroll provider: import them from its CSV, then publish.</p>
          {data.canApprove && <div className="flex flex-wrap items-center gap-2">
            <label className="inline-flex cursor-pointer items-center gap-2 rounded-full border border-border bg-surface-raised px-4 py-2 text-sm font-medium shadow-xs hover:bg-surface-hover"><FileUp className="size-4" aria-hidden /> Import provider figures (CSV)<input type="file" accept=".csv,text/csv" className="sr-only" onChange={async (event) => { const file = event.target.files?.[0]; event.target.value = ""; if (file) setTable(parseCsv(await file.text())); }} /></label>
            <Button loading={busy === "publish"} disabled={data.imported === data.published} onClick={() => act("publish", "payroll.payslipsPublish", (o: { published: number; waiting: number }) => `${o.published} published${o.waiting ? `, ${o.waiting} still waiting for provider figures` : ""}`)}>Publish payslips with provider figures</Button>
          </div>}
          {table && <ImportMapper runId={runId} table={table} close={() => setTable(null)} done={() => { setTable(null); reload(); }} />}
          <div className="overflow-x-auto rounded-lg border border-border"><table className="w-full text-sm"><caption className="sr-only">Payslips in this pay run</caption><thead><tr className="border-b border-border text-left text-xs text-fg-muted"><th scope="col" className="p-2 font-medium">Employee</th><th scope="col" className="p-2 text-right font-medium">Gross</th><th scope="col" className="p-2 text-right font-medium">Net</th><th scope="col" className="p-2 font-medium">Status</th><th scope="col" className="p-2"><span className="sr-only">Open</span></th></tr></thead>
            <tbody>{data.payslips.map((p) => <tr key={p.id} className="border-b border-border last:border-0"><td className="p-2">{p.employeeName}<span className="block text-xs text-fg-muted">{p.employeeNumber}</span></td><td className="p-2 text-right tabular-nums">{gbp(p.grossPence)}</td><td className="p-2 text-right tabular-nums">{p.netPence === null ? "–" : gbp(p.netPence)}</td><td className="p-2"><Badge tone={p.status === "published" ? "success" : p.imported ? "info" : "warning"}>{p.status === "published" ? "Published" : p.imported ? "Ready" : "Needs provider figures"}</Badge></td><td className="p-2 text-right"><Button variant="ghost" size="sm" onClick={() => setOpen(p.id)}>View</Button></td></tr>)}</tbody></table></div>
          {data.total > 100 && <div className="flex items-center justify-between text-sm text-fg-secondary"><span>Page {page + 1} of {Math.ceil(data.total / 100)}</span><div className="flex gap-2"><Button variant="secondary" size="sm" disabled={page === 0} onClick={() => setPage(page - 1)}>Previous</Button><Button variant="secondary" size="sm" disabled={(page + 1) * 100 >= data.total} onClick={() => setPage(page + 1)}>Next</Button></div></div>}
        </>}</>}
    </Panel>
  );
}

const guess = (header: string, key: string, label: string) => { const h = header.toLowerCase().replace(/[^a-z0-9]/g, ""), l = label.toLowerCase().replace(/[^a-z0-9]/g, ""); return h === key.toLowerCase() || h === l; };

/** Choose which column of the provider's file holds each figure, check it without saving, then import. */
function ImportMapper({ runId, table, close, done }: { runId: string; table: string[][]; close: () => void; done: () => void }) {
  const headers = table[0] ?? [];
  const [map, setMap] = React.useState<Record<string, number>>(() => Object.fromEntries(importFields.flatMap((f) => { const i = headers.findIndex((h) => guess(h, f.key, f.label)); return i >= 0 ? [[f.key, i]] : []; })));
  const [result, setResult] = React.useState<Summary | null>(null);
  const [busy, setBusy] = React.useState("");
  const rows = React.useMemo(() => table.slice(1).map((cells) => Object.fromEntries(Object.entries(map).map(([key, index]) => [key, cells[index] ?? ""]))), [table, map]);
  const send = async (dryRun: boolean) => {
    setBusy(dryRun ? "check" : "apply");
    try { const out = await suite<Summary>("payroll.payslipsImport", { runId, dryRun, rows }); setResult(out); if (!dryRun) { toast({ tone: "success", title: `${out.valid} payslips updated` }); done(); } }
    catch (e) { if (e instanceof SuiteError && e.details && typeof e.details === "object" && "errors" in e.details) setResult(e.details as Summary); toast({ tone: "critical", title: "Not imported", description: failure(e) }); } finally { setBusy(""); }
  };
  return (
    <div className="grid gap-3 rounded-lg border border-border p-3">
      <p className="text-sm font-medium">Match the columns in your file ({table.length - 1} rows)</p>
      <div className="grid gap-2 sm:grid-cols-2">{importFields.map((f) => <Field key={f.key} label={f.label + (f.required ? " (required)" : "")} htmlFor={`map-${f.key}`}><select id={`map-${f.key}`} className="h-11 w-full rounded-xl border border-border-strong bg-surface-raised px-3 text-md text-fg sm:h-9" value={map[f.key] ?? ""} onChange={(e) => { const next = { ...map }; if (e.target.value === "") delete next[f.key]; else next[f.key] = Number(e.target.value); setMap(next); setResult(null); }}><option value="">Not in the file</option>{headers.map((h, i) => <option key={i} value={i}>{h || `Column ${i + 1}`}</option>)}</select></Field>)}</div>
      {result && <Banner tone={result.errorCount ? "critical" : "success"} title={result.errorCount ? `${result.errorCount} row${result.errorCount === 1 ? "" : "s"} with problems. Nothing has been imported.` : `${result.valid} rows are ready to import${result.notInFile ? `. ${result.notInFile} payslips are not in the file.` : "."}`}>{result.errors.length > 0 && <ul className="mt-1 grid gap-0.5 text-xs">{result.errors.slice(0, 8).map((er) => <li key={er.row}>Row {er.row} {er.employeeNumber && `(${er.employeeNumber})`}: {er.message}</li>)}</ul>}</Banner>}
      <div className="flex flex-wrap gap-2"><Button variant="secondary" loading={busy === "check"} disabled={map.employeeNumber === undefined} onClick={() => send(true)}>Check the file</Button><Button loading={busy === "apply"} disabled={!result || result.errorCount > 0 || result.valid === 0} onClick={() => send(false)}>Import</Button><Button variant="ghost" onClick={close}>Cancel</Button></div>
    </div>
  );
}
