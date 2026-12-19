import "server-only";
import { createHash } from "node:crypto";
import { z } from "zod";
import { audit, can, type Context } from "./context";
import { HttpError } from "./auth-session";
import { dbOf } from "./chat";
import { allRows } from "./suite";
import { fail, loadLines, loadRun, requireAccess, type LineRow, type RunRow } from "./pay-runs";
import { builtInTemplates, renderExport, sensitiveFieldsOf, templateSchema, type ExportLine, type Template } from "@/domain/export-template";

const uuid = z.uuid();
const CHUNK = 100;
type TemplateRow = { id: string; name: string; definition: Template };

async function resolveTemplate(ctx: Context, id: string): Promise<{ id: string; name: string; template: Template }> {
  const built = builtInTemplates.find((t) => t.id === id);
  if (built) return { id, name: built.template.name, template: built.template };
  if (!uuid.safeParse(id).success) throw new HttpError(404, "Template not found.");
  const { data } = await dbOf(ctx).from("payroll_export_templates").select("id, name, definition").eq("organization_id", ctx.organization.id).eq("id", id).maybeSingle();
  if (!data) throw new HttpError(404, "Template not found.");
  const row = data as TemplateRow;
  return { id: row.id, name: row.name, template: templateSchema.parse({ ...row.definition, name: row.name }) };
}

function requireSensitive(ctx: Context, template: Template) {
  const sensitive = sensitiveFieldsOf(template);
  if (sensitive.length && !can(ctx, "hr.sensitive")) throw new HttpError(403, `This layout includes ${sensitive.join(", ")}, which needs permission to see sensitive employee details.`);
  return sensitive.length > 0;
}

/** The export lines for a run, with employee details read in batches. Sensitive details are read only when the layout uses them. */
async function exportLines(ctx: Context, lines: LineRow[], withNi: boolean): Promise<ExportLine[]> {
  const db = dbOf(ctx), org = ctx.organization.id;
  const people = new Map<string, { first: string; last: string; email: string | null; job: string | null; dept: string | null }>();
  const ni = new Map<string, string>();
  for (let i = 0; i < lines.length; i += CHUNK) {
    const ids = lines.slice(i, i + CHUNK).map((l) => l.employee_id);
    const { data, error } = await db.from("employees").select("id, first_name, last_name, email, job_title, department").eq("organization_id", org).in("id", ids);
    if (error) throw new HttpError(409, "Employee details could not be loaded for the export.");
    for (const p of (data ?? []) as { id: string; first_name: string; last_name: string; email: string | null; job_title: string | null; department: string | null }[]) people.set(p.id, { first: p.first_name, last: p.last_name, email: p.email, job: p.job_title, dept: p.department });
    if (withNi) {
      const { data: priv, error: privError } = await db.from("employee_private").select("employee_id, data").eq("organization_id", org).in("employee_id", ids);
      if (privError) throw new HttpError(409, "Employee details could not be loaded for the export.");
      for (const row of (priv ?? []) as { employee_id: string; data: Record<string, unknown> }[]) if (typeof row.data?.niNumber === "string" && row.data.niNumber) ni.set(row.employee_id, row.data.niNumber);
    }
  }
  return lines.map((l) => { const p = people.get(l.employee_id); return { employeeNumber: l.employee_number, employeeName: l.employee_name, firstName: p?.first ?? "", lastName: p?.last ?? "", email: p?.email ?? null, jobTitle: p?.job ?? null, department: p?.dept ?? null, niNumber: ni.get(l.employee_id) ?? null, regularMinutes: l.regular_minutes, overtimeMinutes: l.overtime_minutes, grossPence: Number(l.gross_pence), reimbursementPence: Number(l.reimbursement_pence), deductionPence: Number(l.deduction_pence), elements: l.elements }; });
}

async function build(ctx: Context, run: RunRow, template: Template) {
  const withNi = requireSensitive(ctx, template);
  const lines = await loadLines(ctx, run.id);
  const out = renderExport(template, { reference: run.reference, name: run.name, periodStart: run.period_start, periodEnd: run.period_end, payDate: run.pay_date }, await exportLines(ctx, lines, withNi));
  return { ...out, employees: lines.length, hash: createHash("sha256").update(out.csv, "utf8").digest("hex") };
}
const filenameFor = (run: RunRow, name: string) => `${run.reference}-${name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 60) || "export"}.csv`;

async function templates(ctx: Context) {
  await requireAccess(ctx, "payroll.manage");
  const { data, error } = await dbOf(ctx).from("payroll_export_templates").select("id, name, definition").eq("organization_id", ctx.organization.id).order("name").limit(200);
  fail(error, "Templates could not be loaded.");
  return {
    canEdit: can(ctx, "payroll.manage"), canSeeSensitive: can(ctx, "hr.sensitive"),
    templates: [...builtInTemplates.map((t) => ({ id: t.id, name: t.template.name, description: t.description, builtIn: true, definition: t.template })), ...((data ?? []) as TemplateRow[]).map((t) => ({ id: t.id, name: t.name, description: "", builtIn: false, definition: { ...t.definition, name: t.name } }))],
  };
}

async function save(ctx: Context, raw: unknown) {
  const input = z.object({ id: uuid.optional(), definition: z.unknown() }).parse(raw);
  await requireAccess(ctx, "payroll.manage");
  const template = templateSchema.parse(input.definition);
  requireSensitive(ctx, template);
  if (builtInTemplates.some((t) => t.template.name.toLowerCase() === template.name.toLowerCase())) throw new HttpError(409, "That name is used by a built-in layout. Choose another name.");
  const { name, ...definition } = template;
  const db = dbOf(ctx);
  const query = input.id
    ? db.from("payroll_export_templates").update({ name, definition, updated_by: ctx.user.id, updated_at: new Date().toISOString() } as never).eq("organization_id", ctx.organization.id).eq("id", input.id).select("id").single()
    : db.from("payroll_export_templates").insert({ organization_id: ctx.organization.id, name, definition, created_by: ctx.user.id, updated_by: ctx.user.id } as never).select("id").single();
  const { data, error } = await query;
  fail(error, "The layout could not be saved. The name may already be used.");
  await audit(ctx, input.id ? "Payroll export layout changed" : "Payroll export layout created", "payroll:export-templates", name);
  return { id: (data as { id: string }).id };
}

async function remove(ctx: Context, raw: unknown) {
  const { id } = z.object({ id: uuid }).parse(raw);
  await requireAccess(ctx, "payroll.manage");
  const template = await resolveTemplate(ctx, id);
  fail((await dbOf(ctx).from("payroll_export_templates").delete().eq("organization_id", ctx.organization.id).eq("id", id)).error, "The layout could not be deleted.");
  await audit(ctx, "Payroll export layout deleted", "payroll:export-templates", template.name);
  return { deleted: true };
}

async function runExport(ctx: Context, raw: unknown) {
  const input = z.object({ runId: uuid, templateId: z.string().max(60) }).parse(raw);
  await requireAccess(ctx, "payroll.approve");
  const run = await loadRun(ctx, input.runId);
  if (run.status === "draft") throw new HttpError(409, "Approve the pay run before exporting it.");
  const t = await resolveTemplate(ctx, input.templateId);
  const built = await build(ctx, run, t.template);
  const filename = filenameFor(run, t.name);
  const { data, error } = await dbOf(ctx).from("payroll_exports").insert({ organization_id: ctx.organization.id, run_id: run.id, template_name: t.name, definition: t.template, filename, row_count: built.rows, employee_count: built.employees, gross_pence: Number(run.gross_pence), content_sha256: built.hash, created_by: ctx.user.id } as never).select("id").single();
  fail(error, "The export could not be recorded, so it was not released.");
  await audit(ctx, "Payroll export generated", "payroll:pay-runs", run.reference, `Layout "${t.name}", ${built.rows} rows, sha256 ${built.hash.slice(0, 12)}`);
  return { id: (data as { id: string }).id, filename, csv: built.csv, rows: built.rows, employees: built.employees, sha256: built.hash, locked: run.status === "locked" };
}

async function history(ctx: Context, raw: unknown) {
  const { runId } = z.object({ runId: uuid }).parse(raw);
  await requireAccess(ctx, "payroll.manage");
  await loadRun(ctx, runId);
  const rows = await allRows<{ id: string; template_name: string; filename: string; row_count: number; employee_count: number; gross_pence: number; content_sha256: string; created_by: string | null; created_at: string }>((from, to) => dbOf(ctx).from("payroll_exports").select("id, template_name, filename, row_count, employee_count, gross_pence, content_sha256, created_by, created_at").eq("organization_id", ctx.organization.id).eq("run_id", runId).order("created_at", { ascending: false }).order("id").range(from, to), "exports");
  return { canExport: can(ctx, "payroll.approve"), exports: rows.map((r) => ({ id: r.id, template: r.template_name, filename: r.filename, rows: r.row_count, employees: r.employee_count, grossPence: Number(r.gross_pence), sha256: r.content_sha256, at: r.created_at })) };
}

/** Produces an earlier export again from its saved layout and checks it is byte for byte the same. If the run has since been reopened and changed, it refuses. */
async function file(ctx: Context, raw: unknown) {
  const { exportId } = z.object({ exportId: uuid }).parse(raw);
  await requireAccess(ctx, "payroll.approve");
  const { data } = await dbOf(ctx).from("payroll_exports").select("*").eq("organization_id", ctx.organization.id).eq("id", exportId).maybeSingle();
  if (!data) throw new HttpError(404, "Export not found.");
  const record = data as { run_id: string; template_name: string; definition: Template; filename: string; content_sha256: string };
  const run = await loadRun(ctx, record.run_id);
  if (run.status === "draft") throw new HttpError(409, "This pay run has been reopened since it was exported. Approve it again and make a new export.");
  const built = await build(ctx, run, templateSchema.parse({ ...record.definition, name: record.template_name }));
  if (built.hash !== record.content_sha256) throw new HttpError(409, "This pay run has changed since it was exported, so the original file can no longer be reproduced. Make a new export.");
  await audit(ctx, "Payroll export downloaded again", "payroll:pay-runs", run.reference);
  return { filename: record.filename, csv: built.csv, rows: built.rows, sha256: built.hash };
}

export async function exportAction(ctx: Context, action: string, input: unknown): Promise<unknown> {
  switch (action) {
    case "payroll.templates": return templates(ctx);
    case "payroll.saveTemplate": return save(ctx, input);
    case "payroll.deleteTemplate": return remove(ctx, input);
    case "payroll.runExport": return runExport(ctx, input);
    case "payroll.runExports": return history(ctx, input);
    case "payroll.runExportFile": return file(ctx, input);
    default: throw new HttpError(404, "Unknown action.");
  }
}
