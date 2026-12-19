import "server-only";
import { z } from "zod";
import { audit, can, type Context } from "./context";
import { HttpError } from "./auth-session";
import { dbOf } from "./chat";
import { allRows, myEmployee } from "./suite";
import { fail, loadLines, loadRun, requireAccess } from "./pay-runs";
import { deductionsOf, importRowSchema, payslipReference, reconcile, taxYearOf, type PayslipView, type ProviderDeduction, type YearToDate } from "@/domain/payslip";

const uuid = z.uuid();
const CHUNK = 100;

type Row = {
  id: string; organization_id: string; run_id: string; employee_id: string; employee_number: string; employee_name: string; ni_number: string | null; tax_code: string | null; run_reference: string;
  period_start: string; period_end: string; pay_date: string | null; tax_year: string; employer_name: string; employer_address: string | null; paye_reference: string | null; accounts_office_reference: string | null;
  elements: PayslipView["elements"]; gross_pence: number; reimbursement_pence: number; agreed_deduction_pence: number; provider_deductions: ProviderDeduction[]; provider_deduction_pence: number;
  net_pence: number | null; net_source: "provider" | "calculated" | null; year_to_date: YearToDate; provider_reference: string | null; imported_at: string | null; imported_by: string | null;
  status: "draft" | "published"; published_at: string | null; published_by: string | null; created_by: string | null; created_at: string; updated_at: string;
};

const view = (r: Row, showNi: boolean): PayslipView => ({
  id: r.id, status: r.status, reference: payslipReference(r.run_reference, r.employee_number), employerName: r.employer_name, employerAddress: r.employer_address, payeReference: r.paye_reference, accountsOfficeReference: r.accounts_office_reference,
  employeeName: r.employee_name, employeeNumber: r.employee_number, niNumber: showNi ? r.ni_number : null, taxCode: r.tax_code, periodStart: r.period_start, periodEnd: r.period_end, payDate: r.pay_date, taxYear: r.tax_year, runReference: r.run_reference,
  elements: r.elements, grossPence: Number(r.gross_pence), reimbursementPence: Number(r.reimbursement_pence), agreedDeductionPence: Number(r.agreed_deduction_pence), providerDeductions: r.provider_deductions, providerDeductionPence: Number(r.provider_deduction_pence),
  netPence: r.net_pence === null ? null : Number(r.net_pence), netSource: r.net_source, yearToDate: r.year_to_date, providerReference: r.provider_reference, publishedAt: r.published_at,
});
const allForRun = (ctx: Context, runId: string) => allRows<Row>((from, to) => dbOf(ctx).from("payslips").select("*").eq("organization_id", ctx.organization.id).eq("run_id", runId).order("employee_name").order("id").range(from, to), "payslips");

async function generate(ctx: Context, raw: unknown) {
  const { runId } = z.object({ runId: uuid }).parse(raw);
  await requireAccess(ctx, "payroll.approve");
  const run = await loadRun(ctx, runId);
  if (run.status !== "locked" || !run.settled_at) throw new HttpError(409, "Lock the pay run before creating payslips from it.");
  const db = dbOf(ctx), org = ctx.organization.id;
  const { data: settings } = await db.from("payroll_settings").select("*").eq("organization_id", org).maybeSingle();
  const s = settings as { employer_name: string | null; employer_address: string | null; paye_reference: string | null; accounts_office_reference: string | null } | null;
  if (!s?.employer_name) throw new HttpError(409, "Set the employer name in Payroll settings first. It appears on every payslip.");
  const lines = await loadLines(ctx, run.id);
  const have = new Set((await allForRun(ctx, run.id)).map((p) => p.employee_id));
  const todo = lines.filter((l) => !have.has(l.employee_id));
  const taxYear = taxYearOf(run.pay_date ?? run.period_end);
  const showNi = can(ctx, "hr.sensitive");
  let created = 0;
  for (let i = 0; i < todo.length; i += CHUNK) {
    const batch = todo.slice(i, i + CHUNK), ids = batch.map((l) => l.employee_id);
    const ni = new Map<string, string>();
    if (showNi) {
      const { data, error } = await db.from("employee_private").select("employee_id, data").eq("organization_id", org).in("employee_id", ids);
      fail(error, "Employee details could not be loaded.");
      for (const r of (data ?? []) as { employee_id: string; data: Record<string, unknown> }[]) if (typeof r.data?.niNumber === "string" && r.data.niNumber) ni.set(r.employee_id, r.data.niNumber);
    }
    const { data: prior, error: priorError } = await db.from("payslips").select("employee_id, gross_pence").eq("organization_id", org).eq("tax_year", taxYear.label).neq("run_id", run.id).in("employee_id", ids);
    fail(priorError, "Earlier payslips could not be loaded.");
    const before = new Map<string, number>();
    for (const r of (prior ?? []) as { employee_id: string; gross_pence: number }[]) before.set(r.employee_id, (before.get(r.employee_id) ?? 0) + Number(r.gross_pence));
    const rows = batch.map((l) => ({
      organization_id: org, run_id: run.id, employee_id: l.employee_id, employee_number: l.employee_number, employee_name: l.employee_name, ni_number: ni.get(l.employee_id) ?? null,
      run_reference: run.reference, period_start: run.period_start, period_end: run.period_end, pay_date: run.pay_date, tax_year: taxYear.label,
      employer_name: s.employer_name, employer_address: s.employer_address, paye_reference: s.paye_reference, accounts_office_reference: s.accounts_office_reference,
      elements: l.elements, gross_pence: Number(l.gross_pence), reimbursement_pence: Number(l.reimbursement_pence), agreed_deduction_pence: Number(l.deduction_pence),
      year_to_date: { vardrenGrossPence: (before.get(l.employee_id) ?? 0) + Number(l.gross_pence) }, status: "draft", created_by: ctx.user.id,
    }));
    fail((await db.from("payslips").insert(rows as never)).error, "The payslips could not be created.");
    created += rows.length;
  }
  await audit(ctx, "Payslips created", "payroll:payslips", run.reference, `${created} created`);
  return { created, existing: have.size };
}

async function list(ctx: Context, raw: unknown) {
  const input = z.object({ runId: uuid, page: z.number().int().min(0).max(10_000).default(0), pageSize: z.number().int().min(10).max(200).default(100) }).parse(raw);
  await requireAccess(ctx, "payroll.manage");
  const run = await loadRun(ctx, input.runId);
  const all = await allForRun(ctx, run.id);
  const slice = all.slice(input.page * input.pageSize, (input.page + 1) * input.pageSize);
  return {
    runStatus: run.status, canApprove: can(ctx, "payroll.approve"), total: all.length, imported: all.filter((p) => p.imported_at).length, published: all.filter((p) => p.status === "published").length,
    payslips: slice.map((p) => ({ id: p.id, employeeName: p.employee_name, employeeNumber: p.employee_number, status: p.status, grossPence: Number(p.gross_pence), netPence: p.net_pence === null ? null : Number(p.net_pence), imported: !!p.imported_at })),
  };
}

const importInput = z.object({ runId: uuid, dryRun: z.boolean().default(true), rows: z.array(z.unknown()).min(1).max(5000) });
async function importFigures(ctx: Context, raw: unknown) {
  const input = importInput.parse(raw);
  await requireAccess(ctx, "payroll.approve");
  const run = await loadRun(ctx, input.runId);
  if (run.status !== "locked") throw new HttpError(409, "Payslips are completed after the pay run is locked.");
  const slips = await allForRun(ctx, run.id);
  if (!slips.length) throw new HttpError(409, "Create the payslips first.");
  const byNumber = new Map(slips.map((p) => [p.employee_number.toLowerCase(), p]));
  const errors: { row: number; employeeNumber: string; message: string }[] = [];
  const updates = new Map<string, Row>();
  input.rows.forEach((raw, index) => {
    const parsed = importRowSchema.safeParse(raw);
    const number = typeof (raw as { employeeNumber?: unknown })?.employeeNumber === "string" ? String((raw as { employeeNumber: string }).employeeNumber) : "";
    if (!parsed.success) { errors.push({ row: index + 1, employeeNumber: number, message: parsed.error.issues.map((i) => i.message).join(" ") }); return; }
    const r = parsed.data, slip = byNumber.get(r.employeeNumber.toLowerCase());
    if (!slip) { errors.push({ row: index + 1, employeeNumber: r.employeeNumber, message: "This employee is not in the pay run." }); return; }
    if (slip.status === "published") { errors.push({ row: index + 1, employeeNumber: r.employeeNumber, message: "This payslip is already published and cannot be changed." }); return; }
    if (updates.has(slip.id)) { errors.push({ row: index + 1, employeeNumber: r.employeeNumber, message: "This employee appears more than once in the file." }); return; }
    const deductions = deductionsOf(r);
    const result = reconcile(Number(slip.gross_pence) + Number(slip.reimbursement_pence) - Number(slip.agreed_deduction_pence), deductions, r.net);
    if (!result.ok) { errors.push({ row: index + 1, employeeNumber: r.employeeNumber, message: result.message }); return; }
    const ytd: YearToDate = { ...(slip.year_to_date ?? {}) };
    for (const [key, value] of [["providerGrossPence", r.ytdGross], ["providerTaxPence", r.ytdTax], ["providerNiPence", r.ytdNi], ["providerPensionPence", r.ytdPension]] as const) if (value !== undefined) ytd[key] = value;
    updates.set(slip.id, { ...slip, tax_code: r.taxCode || slip.tax_code, provider_deductions: deductions, provider_deduction_pence: result.takenPence, net_pence: result.netPence, net_source: result.source, year_to_date: ytd, provider_reference: r.providerReference || slip.provider_reference, imported_at: new Date().toISOString(), imported_by: ctx.user.id, updated_at: new Date().toISOString() });
  });
  const summary = { rows: input.rows.length, valid: updates.size, errors: errors.slice(0, 200), errorCount: errors.length, notInFile: slips.filter((p) => p.status === "draft" && !updates.has(p.id) && !p.imported_at).length };
  if (input.dryRun) return { applied: false, ...summary };
  if (errors.length) throw new HttpError(409, "Nothing was imported because some rows have problems. Fix them and try again.", summary);
  const rows = [...updates.values()];
  for (let i = 0; i < rows.length; i += 200) fail((await dbOf(ctx).from("payslips").upsert(rows.slice(i, i + 200) as never, { onConflict: "organization_id,run_id,employee_id" })).error, "The provider figures could not be saved.");
  await audit(ctx, "Provider payslip figures imported", "payroll:payslips", run.reference, `${rows.length} payslips`);
  return { applied: true, ...summary };
}

async function publish(ctx: Context, raw: unknown) {
  const { runId } = z.object({ runId: uuid }).parse(raw);
  await requireAccess(ctx, "payroll.approve");
  const run = await loadRun(ctx, runId);
  if (run.status !== "locked") throw new HttpError(409, "Payslips can only be published from a locked pay run.");
  const slips = await allForRun(ctx, run.id);
  const ready = slips.filter((p) => p.status === "draft" && p.imported_at && p.net_pence !== null);
  const now = new Date().toISOString();
  for (let i = 0; i < ready.length; i += CHUNK) fail((await dbOf(ctx).from("payslips").update({ status: "published", published_at: now, published_by: ctx.user.id, updated_at: now } as never).eq("organization_id", ctx.organization.id).eq("status", "draft").in("id", ready.slice(i, i + CHUNK).map((p) => p.id))).error, "The payslips could not be published.");
  await audit(ctx, "Payslips published", "payroll:payslips", run.reference, `${ready.length} published, ${slips.filter((p) => p.status === "draft").length - ready.length} waiting for provider figures`);
  return { published: ready.length, waiting: slips.filter((p) => p.status === "draft").length - ready.length };
}

async function mine(ctx: Context) {
  const me = await myEmployee(ctx);
  if (!me) return { payslips: [] as { id: string; periodStart: string; periodEnd: string; payDate: string | null; grossPence: number; netPence: number | null; reference: string }[] };
  const { data, error } = await dbOf(ctx).from("payslips").select("id, run_reference, employee_number, period_start, period_end, pay_date, gross_pence, net_pence").eq("organization_id", ctx.organization.id).eq("employee_id", me.id).eq("status", "published").order("pay_date", { ascending: false }).order("id").limit(240);
  fail(error, "Your payslips could not be loaded.");
  return { payslips: ((data ?? []) as { id: string; run_reference: string; employee_number: string; period_start: string; period_end: string; pay_date: string | null; gross_pence: number; net_pence: number | null }[]).map((r) => ({ id: r.id, periodStart: r.period_start, periodEnd: r.period_end, payDate: r.pay_date, grossPence: Number(r.gross_pence), netPence: r.net_pence === null ? null : Number(r.net_pence), reference: payslipReference(r.run_reference, r.employee_number) })) };
}

/** A payslip for the person it belongs to (once published) or for payroll staff. Payroll staff reading one is recorded. */
export async function payslipFor(ctx: Context, id: string, purpose: "viewed" | "downloaded"): Promise<PayslipView> {
  if (!uuid.safeParse(id).success) throw new HttpError(404, "Payslip not found.");
  const { data } = await dbOf(ctx).from("payslips").select("*").eq("organization_id", ctx.organization.id).eq("id", id).maybeSingle();
  const row = data as Row | null;
  if (!row) throw new HttpError(404, "Payslip not found.");
  const me = await myEmployee(ctx);
  const own = !!me && me.id === row.employee_id;
  if (own && row.status === "published") return view(row, true);
  if (can(ctx, "payroll.manage") || can(ctx, "payroll.approve")) {
    await audit(ctx, `Payslip ${purpose} by payroll staff`, "payroll:payslips", payslipReference(row.run_reference, row.employee_number));
    return view(row, can(ctx, "hr.sensitive"));
  }
  throw new HttpError(404, "Payslip not found.");
}

export async function payslipAction(ctx: Context, action: string, input: unknown): Promise<unknown | undefined> {
  switch (action) {
    case "payroll.payslipsCreate": return generate(ctx, input);
    case "payroll.payslips": return list(ctx, input);
    case "payroll.payslipsImport": return importFigures(ctx, input);
    case "payroll.payslipsPublish": return publish(ctx, input);
    case "payslips.mine": return mine(ctx);
    case "payslips.get": { const { id } = z.object({ id: uuid }).parse(input); return payslipFor(ctx, id, "viewed"); }
    default: return undefined;
  }
}
