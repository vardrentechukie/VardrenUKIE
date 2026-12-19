import "server-only";
import { randomUUID } from "node:crypto";
import { z } from "zod";
import { audit, can, type Context } from "./context";
import { HttpError } from "./auth-session";
import { dbOf } from "./chat";
import { allRows, entitledApps, loadRow, patchRecord, type RecordRow } from "./suite";
import { AmountError, toPence } from "@/domain/payroll-math";
import { calculateLine, fingerprint, kindTotals, pickRate, poundsToPence, type Issue, type PayElement, type PaidRecord, type RateRecord, type Source, type TimesheetInput } from "@/domain/pay-calc";
import { approvalBlockers, canMove } from "@/domain/pay-run";
import { exportAction } from "./pay-exports";
import { payslipAction } from "./payslips";

/**
 * Pay runs: a snapshot of one approved pay period, one line per employee, every figure in whole pence.
 * Calculated here with ordinary integer arithmetic. Never by AI. PAYE, National Insurance, pension and student loan are not calculated.
 */
const uuid = z.uuid();
const CHUNK = 100;

export type RunRow = {
  id: string; organization_id: string; reference: string; name: string; pay_period_id: string; period_start: string; period_end: string; pay_date: string | null;
  status: "draft" | "approved" | "locked"; line_count: number; gross_pence: number; reimbursement_pence: number; deduction_pence: number;
  calculated_at: string | null; calculated_by: string | null; approved_at: string | null; approved_by: string | null; locked_at: string | null; locked_by: string | null; settled_at: string | null;
  version: number; created_at: string; updated_at: string;
};
export type LineRow = {
  id: string; run_id: string; employee_id: string; employee_number: string; employee_name: string; regular_minutes: number; overtime_minutes: number;
  elements: PayElement[]; issues: Issue[]; gross_pence: number; reimbursement_pence: number; deduction_pence: number;
};
type Computed = { employeeId: string; employeeNumber: string; employeeName: string; regularMinutes: number; overtimeMinutes: number; elements: PayElement[]; issues: Issue[]; grossPence: number; reimbursementPence: number; deductionPence: number; sources: Source[] };

export const requireAccess = async (ctx: Context, cap: "payroll.manage" | "payroll.approve") => {
  if (!can(ctx, cap)) throw new HttpError(403, cap === "payroll.approve" ? "Your account does not have permission to approve payroll." : "Your account does not have permission to manage payroll.");
  if (!(await entitledApps(ctx)).has("payroll")) throw new HttpError(403, "Payroll is not enabled for this company.");
};
export const fail = (error: { message: string } | null, message = "That could not be saved. Refresh and try again.") => { if (error) throw new HttpError(409, message); };

export async function loadRun(ctx: Context, id: string): Promise<RunRow> {
  const { data, error } = await dbOf(ctx).from("pay_runs").select("*").eq("organization_id", ctx.organization.id).eq("id", id).maybeSingle();
  if (error) throw new HttpError(409, "The pay run could not be loaded.");
  if (!data) throw new HttpError(404, "Pay run not found.");
  return data as RunRow;
}
export const loadLines = (ctx: Context, runId: string) => allRows<LineRow>((from, to) => dbOf(ctx).from("pay_run_lines").select("*").eq("organization_id", ctx.organization.id).eq("run_id", runId).order("employee_name").order("id").range(from, to), "pay run lines");

export async function note(ctx: Context, run: RunRow, action: string, reason: string, extra: { employeeId?: string | null; amountPence?: number | null; detail?: Record<string, unknown> } = {}) {
  const { error } = await dbOf(ctx).from("pay_run_amendments").insert({ organization_id: ctx.organization.id, run_id: run.id, employee_id: extra.employeeId ?? null, action, reason, amount_pence: extra.amountPence ?? null, detail: extra.detail ?? {}, actor_id: ctx.user.id });
  if (error) throw new Error("The pay run change could not be recorded.");
  await audit(ctx, `Pay run ${action.replace("_", " ")}`, "payroll:pay-runs", run.reference, reason);
}

async function claimedElsewhere(ctx: Context, runId: string, ids: string[]) {
  const claimed = new Set<string>();
  for (let i = 0; i < ids.length; i += CHUNK) {
    const { data, error } = await dbOf(ctx).from("pay_run_sources").select("record_id, run_id").eq("organization_id", ctx.organization.id).in("record_id", ids.slice(i, i + CHUNK));
    if (error) throw new HttpError(409, "Claimed records could not be checked.");
    for (const row of (data ?? []) as { record_id: string; run_id: string }[]) if (row.run_id !== runId) claimed.add(row.record_id);
  }
  return claimed;
}

/** Everything a run is made of, worked out fresh from approved records. Nothing is written. */
async function computeRun(ctx: Context, run: RunRow, existing: LineRow[]): Promise<Computed[]> {
  const db = dbOf(ctx), org = ctx.organization.id;
  const read = (collection: string, status: string, column: string, bounds: { from: string; to: string }) =>
    allRows<RecordRow>((from, to) => db.from("suite_records").select("id, reference, employee_id, data").eq("organization_id", org).eq("collection", collection).eq("status", status).gte(column, bounds.from).lte(column, bounds.to).order("id").range(from, to), collection);
  const [sheets, allowances, expenses, deductions, rateRows] = await Promise.all([
    read("timesheets", "approved", "data->>periodStart", { from: run.period_start, to: run.period_end }),
    read("allowances", "approved", "data->>date", { from: run.period_start, to: run.period_end }),
    read("expenses", "approved", "data->>date", { from: run.period_start, to: run.period_end }),
    allRows<RecordRow>((from, to) => db.from("suite_records").select("id, reference, employee_id, data").eq("organization_id", org).eq("collection", "deductions").eq("status", "approved").order("id").range(from, to), "deductions"),
    allRows<RecordRow>((from, to) => db.from("suite_records").select("id, reference, employee_id, data, status").eq("organization_id", org).eq("collection", "pay-rates").eq("status", "active").order("id").range(from, to), "pay rates"),
  ]);
  // A timesheet that straddles the period is left out (only whole periods inside the run count), exactly as the export always did.
  const wholeSheets = sheets.filter((row) => String(row.data.periodEnd ?? "") <= run.period_end);
  const claimed = await claimedElsewhere(ctx, run.id, [...wholeSheets, ...allowances, ...expenses, ...deductions].map((row) => row.id));
  const free = (rows: RecordRow[]) => rows.filter((row) => !claimed.has(row.id));

  const rates: RateRecord[] = rateRows.map((row) => ({ id: row.id, reference: row.reference, scope: String(row.data.scope ?? ""), employeeId: row.employee_id, role: row.data.role ? String(row.data.role) : null, hourly: row.data.hourly, overtimeMultiplier: row.data.overtimeMultiplier, from: String(row.data.from ?? ""), status: "active" }));
  const adjustmentsBy = new Map<string, PayElement[]>();
  for (const line of existing) { const kept = (line.elements ?? []).filter((e) => e.code === "adjustment"); if (kept.length) adjustmentsBy.set(line.employee_id, kept); }

  const by = new Map<string, { sheets: TimesheetInput[]; allowances: PaidRecord[]; expenses: PaidRecord[]; deductions: PaidRecord[]; problems: string[] }>();
  const slot = (id: string) => { const s = by.get(id) ?? { sheets: [], allowances: [], expenses: [], deductions: [], problems: [] }; by.set(id, s); return s; };
  const money = (row: RecordRow, label: string) => { try { return toPence(row.data.amount, `${label} ${row.reference} amount`); } catch (error) { if (error instanceof AmountError) { slot(row.employee_id!).problems.push(error.message); return 0; } throw error; } };
  for (const row of free(wholeSheets)) if (row.employee_id) slot(row.employee_id).sheets.push({ id: row.id, reference: row.reference, hours: row.data.hours, overtimeHours: row.data.overtimeHours });
  for (const row of free(allowances)) if (row.employee_id) slot(row.employee_id).allowances.push({ id: row.id, reference: row.reference, label: `${String(row.data.allowanceType ?? "Allowance")} allowance`, amountPence: money(row, "Allowance") });
  for (const row of free(expenses)) if (row.employee_id) slot(row.employee_id).expenses.push({ id: row.id, reference: row.reference, label: `Expenses: ${String(row.data.category ?? "Claim")}`, amountPence: money(row, "Expense") });
  for (const row of free(deductions)) if (row.employee_id) slot(row.employee_id).deductions.push({ id: row.id, reference: row.reference, label: `${String(row.data.deductionType ?? "Deduction")} (agreed)`, amountPence: money(row, "Deduction") });
  for (const id of adjustmentsBy.keys()) slot(id);

  const ids = [...by.keys()];
  const people = new Map<string, { number: string; name: string; jobTitle: string | null; status: string }>();
  for (let i = 0; i < ids.length; i += CHUNK) {
    const { data, error } = await db.from("employees").select("id, employee_number, first_name, last_name, job_title, status").eq("organization_id", org).in("id", ids.slice(i, i + CHUNK));
    if (error) throw new HttpError(409, "Employees could not be loaded for the pay run.");
    for (const p of (data ?? []) as { id: string; employee_number: string; first_name: string; last_name: string; job_title: string | null; status: string }[]) people.set(p.id, { number: p.employee_number, name: `${p.first_name} ${p.last_name}`, jobTitle: p.job_title, status: p.status });
  }

  const out: Computed[] = [];
  for (const [employeeId, items] of by) {
    const person = people.get(employeeId);
    if (!person) continue;
    const issues: Issue[] = items.problems.map((message) => ({ severity: "blocking" as const, message }));
    let result;
    try {
      const rate = pickRate(rates, { id: employeeId, jobTitle: person.jobTitle }, run.period_end);
      result = calculateLine({ timesheets: items.sheets, rate, allowances: items.allowances, expenses: items.expenses, deductions: items.deductions, adjustments: adjustmentsBy.get(employeeId) ?? [], newId: randomUUID });
    } catch (error) {
      if (!(error instanceof AmountError)) throw error;
      issues.push({ severity: "blocking", message: error.message });
      const kept = adjustmentsBy.get(employeeId) ?? [];
      result = { elements: kept, issues: [] as Issue[], regularMinutes: 0, overtimeMinutes: 0, sources: [] as Source[], ...kindTotals(kept) };
    }
    if (person.status === "leaver" || person.status === "applicant") issues.push({ severity: "warning", message: `This person's status is ${person.status}. Check they should be paid in this run.` });
    out.push({ employeeId, employeeNumber: person.number, employeeName: person.name, regularMinutes: result.regularMinutes, overtimeMinutes: result.overtimeMinutes, elements: result.elements, issues: [...issues, ...result.issues], grossPence: result.grossPence, reimbursementPence: result.reimbursementPence, deductionPence: result.deductionPence, sources: result.sources });
  }
  return out.sort((a, b) => a.employeeName.localeCompare(b.employeeName) || a.employeeNumber.localeCompare(b.employeeNumber));
}

const totalsOf = (lines: readonly { grossPence: number; reimbursementPence: number; deductionPence: number }[]) => lines.reduce((t, l) => ({ gross: t.gross + l.grossPence, reimbursement: t.reimbursement + l.reimbursementPence, deduction: t.deduction + l.deductionPence }), { gross: 0, reimbursement: 0, deduction: 0 });
const fromRow = (row: LineRow) => ({ regularMinutes: row.regular_minutes, overtimeMinutes: row.overtime_minutes, elements: row.elements, grossPence: Number(row.gross_pence), reimbursementPence: Number(row.reimbursement_pence), deductionPence: Number(row.deduction_pence) });

async function writeLines(ctx: Context, run: RunRow, computed: Computed[], existing: LineRow[]) {
  const db = dbOf(ctx), org = ctx.organization.id;
  const now = new Date().toISOString();
  const rows = computed.map((line) => ({ organization_id: org, run_id: run.id, employee_id: line.employeeId, employee_number: line.employeeNumber, employee_name: line.employeeName, regular_minutes: line.regularMinutes, overtime_minutes: line.overtimeMinutes, elements: line.elements, issues: line.issues, gross_pence: line.grossPence, reimbursement_pence: line.reimbursementPence, deduction_pence: line.deductionPence, updated_at: now }));
  for (let i = 0; i < rows.length; i += 200) fail((await db.from("pay_run_lines").upsert(rows.slice(i, i + 200) as never, { onConflict: "run_id,employee_id" })).error, "The pay run lines could not be saved.");
  const keep = new Set(computed.map((line) => line.employeeId));
  const gone = existing.filter((line) => !keep.has(line.employee_id)).map((line) => line.id);
  for (let i = 0; i < gone.length; i += CHUNK) fail((await db.from("pay_run_lines").delete().eq("organization_id", org).in("id", gone.slice(i, i + CHUNK))).error, "Old pay run lines could not be removed.");
}

async function saveTotals(ctx: Context, run: RunRow, computed: Computed[], extra: Record<string, unknown> = {}) {
  const t = totalsOf(computed);
  const { data, error } = await dbOf(ctx).from("pay_runs").update({ line_count: computed.length, gross_pence: t.gross, reimbursement_pence: t.reimbursement, deduction_pence: t.deduction, version: run.version + 1, updated_at: new Date().toISOString(), ...extra }).eq("organization_id", ctx.organization.id).eq("id", run.id).eq("version", run.version).select("*").single();
  fail(error, "Someone else changed this pay run. Reload it and try again.");
  return data as RunRow;
}

const dto = (run: RunRow) => ({ id: run.id, reference: run.reference, name: run.name, payPeriodId: run.pay_period_id, periodStart: run.period_start, periodEnd: run.period_end, payDate: run.pay_date, status: run.status, lineCount: run.line_count, grossPence: Number(run.gross_pence), reimbursementPence: Number(run.reimbursement_pence), deductionPence: Number(run.deduction_pence), calculatedAt: run.calculated_at, approvedAt: run.approved_at, lockedAt: run.locked_at, settled: !!run.settled_at, version: run.version });

// ------------------------------------------------------------------ actions
async function list(ctx: Context) {
  await requireAccess(ctx, "payroll.manage");
  const { data, error } = await dbOf(ctx).from("pay_runs").select("*").eq("organization_id", ctx.organization.id).order("created_at", { ascending: false }).limit(200);
  fail(error, "Pay runs could not be loaded.");
  return { runs: ((data ?? []) as RunRow[]).map(dto), canApprove: can(ctx, "payroll.approve") };
}

async function get(ctx: Context, raw: unknown) {
  const input = z.object({ id: uuid, page: z.number().int().min(0).max(10_000).default(0), pageSize: z.number().int().min(10).max(200).default(100), q: z.string().trim().max(80).optional() }).parse(raw);
  await requireAccess(ctx, "payroll.manage");
  const run = await loadRun(ctx, input.id);
  const db = dbOf(ctx), org = ctx.organization.id;
  let query = db.from("pay_run_lines").select("*").eq("organization_id", org).eq("run_id", run.id);
  if (input.q) query = query.or(`employee_name.ilike.%${input.q.replace(/[%,()]/g, "")}%,employee_number.ilike.%${input.q.replace(/[%,()]/g, "")}%`);
  const { data, error } = await query.order("employee_name").order("id").range(input.page * input.pageSize, input.page * input.pageSize + input.pageSize - 1);
  fail(error, "Pay run lines could not be loaded.");
  const light = await allRows<{ employee_name: string; issues: Issue[] }>((from, to) => db.from("pay_run_lines").select("employee_name, issues").eq("organization_id", org).eq("run_id", run.id).order("id").range(from, to), "pay run lines");
  const withIssues = light.filter((line) => line.issues?.length);
  const { data: history } = await db.from("pay_run_amendments").select("id, employee_id, action, reason, amount_pence, actor_id, created_at").eq("organization_id", org).eq("run_id", run.id).order("id", { ascending: false }).limit(50);
  const actorIds = [...new Set(((history ?? []) as { actor_id: string | null }[]).map((h) => h.actor_id).filter((id): id is string => !!id))];
  const names = new Map<string, string>();
  if (actorIds.length) { const { data: profiles } = await db.from("profiles").select("id, full_name").in("id", actorIds); for (const p of (profiles ?? []) as { id: string; full_name: string | null }[]) names.set(p.id, p.full_name ?? "Unknown"); }
  return {
    run: dto(run), canApprove: can(ctx, "payroll.approve"), total: run.line_count, page: input.page, pageSize: input.pageSize,
    blockingLines: withIssues.filter((line) => line.issues.some((i) => i.severity === "blocking")).length, warningLines: withIssues.filter((line) => !line.issues.some((i) => i.severity === "blocking")).length,
    lines: ((data ?? []) as LineRow[]).map((l) => ({ id: l.id, employeeId: l.employee_id, employeeNumber: l.employee_number, employeeName: l.employee_name, regularMinutes: l.regular_minutes, overtimeMinutes: l.overtime_minutes, elements: l.elements, issues: l.issues, grossPence: Number(l.gross_pence), reimbursementPence: Number(l.reimbursement_pence), deductionPence: Number(l.deduction_pence) })),
    history: ((history ?? []) as { id: number; employee_id: string | null; action: string; reason: string; amount_pence: number | null; actor_id: string | null; created_at: string }[]).map((h) => ({ id: h.id, employeeId: h.employee_id, action: h.action, reason: h.reason, amountPence: h.amount_pence === null ? null : Number(h.amount_pence), by: h.actor_id ? names.get(h.actor_id) ?? "Unknown" : "System", at: h.created_at })),
  };
}

async function create(ctx: Context, raw: unknown) {
  const input = z.object({ periodId: uuid }).parse(raw);
  await requireAccess(ctx, "payroll.manage");
  const period = await loadRow(ctx, input.periodId);
  if (period.collection !== "pay-periods") throw new HttpError(404, "Pay period not found.");
  if (period.status !== "approved") throw new HttpError(409, "Approve the pay period before creating a pay run for it.");
  const db = dbOf(ctx);
  const { data: existing } = await db.from("pay_runs").select("id, reference").eq("organization_id", ctx.organization.id).eq("pay_period_id", period.id).maybeSingle();
  if (existing) throw new HttpError(409, `This pay period already has pay run ${(existing as { reference: string }).reference}.`);
  const { data: reference, error: refError } = await db.rpc("suite_next_reference", { p_organization_id: ctx.organization.id, p_collection: "pay-runs", p_prefix: "PRN" });
  fail(refError);
  const start = String(period.data.start ?? ""), end = String(period.data.end ?? "");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(start) || !/^\d{4}-\d{2}-\d{2}$/.test(end) || end < start) throw new HttpError(409, "The pay period has no valid start and end dates.");
  const payDate = /^\d{4}-\d{2}-\d{2}$/.test(String(period.data.payDate ?? "")) ? String(period.data.payDate) : null;
  const { data, error } = await db.from("pay_runs").insert({ organization_id: ctx.organization.id, reference: String(reference), name: String(period.data.name ?? period.reference).slice(0, 160), pay_period_id: period.id, period_start: start, period_end: end, pay_date: payDate, status: "draft", created_by: ctx.user.id } as never).select("*").single();
  fail(error, "The pay run could not be created. It may already exist.");
  const run = data as RunRow;
  await audit(ctx, "Pay run created", "payroll:pay-runs", run.reference);
  return recalculate(ctx, { id: run.id });
}

async function recalculate(ctx: Context, raw: unknown) {
  const input = z.object({ id: uuid }).parse(raw);
  await requireAccess(ctx, "payroll.manage");
  const run = await loadRun(ctx, input.id);
  if (run.status !== "draft") throw new HttpError(409, "Only a draft pay run can be recalculated. Reopen it first.");
  const existing = await loadLines(ctx, run.id);
  const computed = await computeRun(ctx, run, existing);
  await writeLines(ctx, run, computed, existing);
  const saved = await saveTotals(ctx, run, computed, { calculated_at: new Date().toISOString(), calculated_by: ctx.user.id });
  await note(ctx, saved, "recalculated", "Calculated from approved records", { detail: { lines: computed.length, grossPence: Number(saved.gross_pence) } });
  return { run: dto(saved) };
}

const adjustInput = z.object({ id: uuid, employeeId: uuid, kind: z.enum(["pay", "reimbursement", "deduction"]), label: z.string().trim().min(2).max(80), amount: z.string().trim().max(14), reason: z.string().trim().min(3).max(500) });
async function adjust(ctx: Context, raw: unknown) {
  const input = adjustInput.parse(raw);
  await requireAccess(ctx, "payroll.manage");
  const run = await loadRun(ctx, input.id);
  if (run.status !== "draft") throw new HttpError(409, "Adjustments can only be added to a draft pay run. Reopen it first, or add the correction to the next run.");
  let pence: number;
  try { pence = poundsToPence(input.amount, "The amount"); } catch (error) { throw new HttpError(400, error instanceof AmountError ? error.message : "Invalid amount."); }
  if (pence < 1 || pence > 100_000_000) throw new HttpError(400, "The amount must be between £0.01 and £1,000,000.00.");
  const db = dbOf(ctx), org = ctx.organization.id;
  const { data: person } = await db.from("employees").select("id, employee_number, first_name, last_name").eq("organization_id", org).eq("id", input.employeeId).maybeSingle();
  if (!person) throw new HttpError(404, "Employee not found.");
  const p = person as { id: string; employee_number: string; first_name: string; last_name: string };
  const { data: current } = await db.from("pay_run_lines").select("*").eq("organization_id", org).eq("run_id", run.id).eq("employee_id", p.id).maybeSingle();
  const line = current as LineRow | null;
  const element: PayElement = { id: randomUUID(), code: "adjustment", kind: input.kind, label: input.label, amountPence: pence, note: input.reason };
  const elements = [...(line?.elements ?? []), element];
  const totals = kindTotals(elements);
  const row = { organization_id: org, run_id: run.id, employee_id: p.id, employee_number: p.employee_number, employee_name: `${p.first_name} ${p.last_name}`, regular_minutes: line?.regular_minutes ?? 0, overtime_minutes: line?.overtime_minutes ?? 0, elements, issues: line?.issues ?? [], gross_pence: totals.grossPence, reimbursement_pence: totals.reimbursementPence, deduction_pence: totals.deductionPence, updated_at: new Date().toISOString() };
  fail((await db.from("pay_run_lines").upsert(row as never, { onConflict: "run_id,employee_id" })).error, "The adjustment could not be saved.");
  await note(ctx, run, "adjustment_added", input.reason, { employeeId: p.id, amountPence: input.kind === "deduction" ? -pence : pence, detail: { kind: input.kind, label: input.label } });
  return recalculate(ctx, { id: run.id });
}

async function removeAdjustment(ctx: Context, raw: unknown) {
  const input = z.object({ id: uuid, employeeId: uuid, elementId: uuid, reason: z.string().trim().min(3).max(500) }).parse(raw);
  await requireAccess(ctx, "payroll.manage");
  const run = await loadRun(ctx, input.id);
  if (run.status !== "draft") throw new HttpError(409, "Adjustments can only be removed from a draft pay run.");
  const db = dbOf(ctx), org = ctx.organization.id;
  const { data } = await db.from("pay_run_lines").select("*").eq("organization_id", org).eq("run_id", run.id).eq("employee_id", input.employeeId).maybeSingle();
  const line = data as LineRow | null;
  const target = line?.elements.find((e) => e.id === input.elementId && e.code === "adjustment");
  if (!line || !target) throw new HttpError(404, "Adjustment not found.");
  const elements = line.elements.filter((e) => e.id !== input.elementId);
  const totals = kindTotals(elements);
  fail((await db.from("pay_run_lines").update({ elements, gross_pence: totals.grossPence, reimbursement_pence: totals.reimbursementPence, deduction_pence: totals.deductionPence, updated_at: new Date().toISOString() }).eq("organization_id", org).eq("id", line.id)).error, "The adjustment could not be removed.");
  await note(ctx, run, "adjustment_removed", input.reason, { employeeId: input.employeeId, amountPence: target.kind === "deduction" ? -target.amountPence : target.amountPence, detail: { label: target.label } });
  return recalculate(ctx, { id: run.id });
}

async function approve(ctx: Context, raw: unknown) {
  const input = z.object({ id: uuid }).parse(raw);
  await requireAccess(ctx, "payroll.approve");
  const run = await loadRun(ctx, input.id);
  if (!canMove(run.status, "approved")) throw new HttpError(409, "Only a draft pay run can be approved.");
  const db = dbOf(ctx), org = ctx.organization.id;
  const { data: settings } = await db.from("payroll_settings").select("require_second_approver").eq("organization_id", org).maybeSingle();
  const existing = await loadLines(ctx, run.id);
  const fresh = await computeRun(ctx, run, existing);
  const stored = new Map(existing.map((l) => [l.employee_id, fingerprint(fromRow(l))]));
  const stale = fresh.length !== existing.length || fresh.some((line) => stored.get(line.employeeId) !== fingerprint(line));
  const blockers = approvalBlockers({ lineCount: existing.length, lines: existing.map((l) => ({ employeeName: l.employee_name, issues: l.issues ?? [] })), stale, approverId: ctx.user.id, calculatorId: run.calculated_by, requireSecondPerson: !!(settings as { require_second_approver?: boolean } | null)?.require_second_approver });
  if (blockers.length) throw new HttpError(409, "This pay run cannot be approved yet.", blockers);
  const claims = [...new Map(fresh.flatMap((line) => line.sources).map((s) => [s.id, s])).values()];
  const rows = claims.map((s) => ({ organization_id: org, run_id: run.id, record_id: s.id, collection: s.collection }));
  for (let i = 0; i < rows.length; i += 200) {
    const { error } = await db.from("pay_run_sources").insert(rows.slice(i, i + 200) as never);
    if (error) { await db.from("pay_run_sources").delete().eq("organization_id", org).eq("run_id", run.id); throw new HttpError(409, "A timesheet, allowance, expense or deduction in this run has just been taken by another pay run. Recalculate and try again."); }
  }
  const { data, error } = await db.from("pay_runs").update({ status: "approved", approved_by: ctx.user.id, approved_at: new Date().toISOString(), version: run.version + 1, updated_at: new Date().toISOString() }).eq("organization_id", org).eq("id", run.id).eq("version", run.version).select("*").single();
  if (error) { await db.from("pay_run_sources").delete().eq("organization_id", org).eq("run_id", run.id); throw new HttpError(409, "Someone else changed this pay run. Reload it and try again."); }
  await note(ctx, data as RunRow, "approved", "Approved for export", { detail: { lines: existing.length, grossPence: Number((data as RunRow).gross_pence) } });
  return { run: dto(data as RunRow) };
}

async function reopen(ctx: Context, raw: unknown) {
  const input = z.object({ id: uuid, reason: z.string().trim().min(3).max(500) }).parse(raw);
  await requireAccess(ctx, "payroll.approve");
  const run = await loadRun(ctx, input.id);
  if (!canMove(run.status, "draft")) throw new HttpError(409, run.status === "locked" ? "A locked pay run cannot be reopened. Add the correction to the next pay run." : "Only an approved pay run can be reopened.");
  const db = dbOf(ctx), org = ctx.organization.id;
  const { data, error } = await db.from("pay_runs").update({ status: "draft", version: run.version + 1, updated_at: new Date().toISOString() }).eq("organization_id", org).eq("id", run.id).eq("version", run.version).select("*").single();
  fail(error, "Someone else changed this pay run. Reload it and try again.");
  fail((await db.from("pay_run_sources").delete().eq("organization_id", org).eq("run_id", run.id)).error, "The records held by this run could not be released.");
  await note(ctx, data as RunRow, "reopened", input.reason);
  return { run: dto(data as RunRow) };
}

/** Marks what the run paid as paid, so nothing is included twice. Safe to repeat: it only touches records that are still waiting. */
async function settle(ctx: Context, run: RunRow) {
  const db = dbOf(ctx), org = ctx.organization.id;
  const { data: sources } = await db.from("pay_run_sources").select("record_id, collection").eq("organization_id", org).eq("run_id", run.id).in("collection", ["allowances", "expenses", "deductions"]);
  const target: Record<string, string> = { allowances: "paid", expenses: "paid", deductions: "applied" };
  const items = (sources ?? []) as { record_id: string; collection: string }[];
  for (let i = 0; i < items.length; i += CHUNK) {
    const { data: rows } = await db.from("suite_records").select("*").eq("organization_id", org).in("id", items.slice(i, i + CHUNK).map((s) => s.record_id));
    for (const row of (rows ?? []) as RecordRow[]) if (row.status === "approved") await patchRecord(ctx, row, { status: target[row.collection], note: `Included in pay run ${run.reference}` });
  }
  const period = await loadRow(ctx, run.pay_period_id);
  if (period.status === "approved") await patchRecord(ctx, period, { status: "exported", note: `Pay run ${run.reference} locked` });
  const { error } = await db.from("pay_runs").update({ settled_at: new Date().toISOString() }).eq("organization_id", org).eq("id", run.id);
  fail(error, "The pay run was locked but its records could not be marked. Lock it again to finish.");
}

async function lock(ctx: Context, raw: unknown) {
  const input = z.object({ id: uuid }).parse(raw);
  await requireAccess(ctx, "payroll.approve");
  let run = await loadRun(ctx, input.id);
  if (run.status === "locked" && !run.settled_at) { await settle(ctx, run); return { run: dto(await loadRun(ctx, run.id)) }; }
  if (!canMove(run.status, "locked")) throw new HttpError(409, "Only an approved pay run can be locked.");
  const db = dbOf(ctx);
  const { data, error } = await db.from("pay_runs").update({ status: "locked", locked_by: ctx.user.id, locked_at: new Date().toISOString(), version: run.version + 1, updated_at: new Date().toISOString() }).eq("organization_id", ctx.organization.id).eq("id", run.id).eq("version", run.version).select("*").single();
  fail(error, "Someone else changed this pay run. Reload it and try again.");
  run = data as RunRow;
  await note(ctx, run, "locked", "Locked. Figures are final", { detail: { grossPence: Number(run.gross_pence) } });
  await settle(ctx, run);
  return { run: dto(await loadRun(ctx, run.id)) };
}

async function remove(ctx: Context, raw: unknown) {
  const input = z.object({ id: uuid }).parse(raw);
  await requireAccess(ctx, "payroll.manage");
  const run = await loadRun(ctx, input.id);
  if (run.status !== "draft") throw new HttpError(409, "Only a draft pay run can be deleted.");
  const { data: exported } = await dbOf(ctx).from("pay_run_amendments").select("id").eq("organization_id", ctx.organization.id).eq("run_id", run.id).eq("action", "approved").limit(1);
  if ((exported ?? []).length) throw new HttpError(409, "This pay run was approved before and has history that must be kept, so it cannot be deleted.");
  fail((await dbOf(ctx).from("pay_runs").delete().eq("organization_id", ctx.organization.id).eq("id", run.id)).error, "The pay run could not be deleted.");
  await audit(ctx, "Pay run deleted", "payroll:pay-runs", run.reference);
  return { deleted: true };
}

const settingsInput = z.object({ employerName: z.string().trim().max(160).optional(), payeReference: z.string().trim().max(40).optional(), accountsOfficeReference: z.string().trim().max(40).optional(), employerAddress: z.string().trim().max(400).optional(), requireSecondApprover: z.boolean().optional() });
async function settingsGet(ctx: Context) {
  await requireAccess(ctx, "payroll.manage");
  const { data } = await dbOf(ctx).from("payroll_settings").select("*").eq("organization_id", ctx.organization.id).maybeSingle();
  const row = data as { employer_name: string | null; paye_reference: string | null; accounts_office_reference: string | null; employer_address: string | null; require_second_approver: boolean } | null;
  return { employerName: row?.employer_name ?? "", payeReference: row?.paye_reference ?? "", accountsOfficeReference: row?.accounts_office_reference ?? "", employerAddress: row?.employer_address ?? "", requireSecondApprover: row?.require_second_approver ?? false, canEdit: can(ctx, "payroll.approve") };
}
async function settingsSave(ctx: Context, raw: unknown) {
  const input = settingsInput.parse(raw);
  await requireAccess(ctx, "payroll.approve");
  const blank = (value?: string) => (value && value.length ? value : null);
  const { error } = await dbOf(ctx).from("payroll_settings").upsert({ organization_id: ctx.organization.id, employer_name: blank(input.employerName), paye_reference: blank(input.payeReference), accounts_office_reference: blank(input.accountsOfficeReference), employer_address: blank(input.employerAddress), require_second_approver: input.requireSecondApprover ?? false, updated_by: ctx.user.id, updated_at: new Date().toISOString() } as never, { onConflict: "organization_id" });
  fail(error, "The payroll settings could not be saved.");
  await audit(ctx, "Payroll settings changed", "payroll:settings", ctx.organization.id);
  return settingsGet(ctx);
}

export async function payrollAction(ctx: Context, action: string, input: unknown): Promise<unknown | undefined> {
  switch (action) {
    case "payroll.runs": return list(ctx);
    case "payroll.runGet": return get(ctx, input);
    case "payroll.runCreate": return create(ctx, input);
    case "payroll.runRecalculate": return recalculate(ctx, input);
    case "payroll.runAdjust": return adjust(ctx, input);
    case "payroll.runRemoveAdjustment": return removeAdjustment(ctx, input);
    case "payroll.runApprove": return approve(ctx, input);
    case "payroll.runReopen": return reopen(ctx, input);
    case "payroll.runLock": return lock(ctx, input);
    case "payroll.runDelete": return remove(ctx, input);
    case "payroll.settings": return settingsGet(ctx);
    case "payroll.saveSettings": return settingsSave(ctx, input);
    case "payroll.templates": case "payroll.saveTemplate": case "payroll.deleteTemplate": case "payroll.runExport": case "payroll.runExports": case "payroll.runExportFile": return exportAction(ctx, action, input);
    default: return payslipAction(ctx, action, input);
  }
}
