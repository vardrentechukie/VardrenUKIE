import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID, createHash } from "node:crypto";
import { fakeDb } from "../support/fake-db.mjs";

/** Pay run exports: every row however many people, exact figures, reproducible and tamper-evident, permissioned, tenant-isolated. */
const { suiteAction } = await import("../../src/server/suite.ts");
const { roles } = await import("../../src/config/roles.ts");
const { adminSettingsSchema } = await import("../../src/domain/admin.ts");

const A = randomUUID(), B = randomUUID(), user = randomUUID(), period = randomUUID();
const row = (org, collection, status, employee, data, reference) => ({ id: randomUUID(), organization_id: org, collection, reference, status, version: 1, employee_id: employee, site_id: null, sensitivity: "payroll", data });
const person = (n, extra = {}) => ({ id: randomUUID(), organization_id: A, user_id: null, employee_number: `E${n}`, first_name: "Test", last_name: `Person${String(n).padStart(4, "0")}`, email: null, job_title: null, department: null, status: "active", ...extra });

function setup(people = 3, tweak = (staff) => staff) {
  const staff = tweak(Array.from({ length: people }, (_, n) => person(n)));
  const periodRow = row(A, "pay-periods", "approved", null, { name: "December", start: "2026-12-01", end: "2026-12-31", payDate: "2026-12-31" }, "PPD-1"); periodRow.id = period;
  const db = fakeDb({
    employees: staff, employee_private: staff.map((p) => ({ organization_id: A, employee_id: p.id, data: { niNumber: "QQ123456C" } })),
    suite_records: [periodRow, row(A, "pay-rates", "active", null, { name: "R", scope: "Default", hourly: 12.5, overtimeMultiplier: 1.5, from: "2026-01-01" }, "RAT-1"), ...staff.map((p, n) => row(A, "timesheets", "approved", p.id, { periodStart: "2026-12-01", periodEnd: "2026-12-07", hours: 40, overtimeHours: n === 0 ? 5 : 0 }, `TMS-${n}`))],
    pay_runs: [], pay_run_lines: [], pay_run_sources: [], pay_run_amendments: [], payroll_settings: [], payroll_exports: [], payroll_export_templates: [], profiles: [],
    audit_events: [], suite_record_history: [], organization_settings: [], tenant_entitlements: [],
  });
  globalThis.__vardrenTestDb = db;
  const all = [...new Set(roles.flatMap((r) => r.caps))];
  const ctx = (caps = all, org = A, id = user) => ({ db, user: { id, name: "Admin", email: "a@example.invalid" }, organization: { id: org, name: "A", slug: "a" }, officer: { id, name: "Admin", collarNumber: "", siaLicence: "", organisationId: org, role: "admin", capabilities: caps, roleId: "org-admin", qualifications: [] }, support: null, sites: [], capabilities: caps, settings: adminSettingsSchema.parse({}), roleId: "org-admin", sessionId: randomUUID() });
  return { db, ctx, staff, tables: db.store.tables };
}
const approvedRun = async (ctx) => { const { run } = await suiteAction(ctx(), "payroll.runCreate", { periodId: period }); await suiteAction(ctx(), "payroll.runApprove", { id: run.id }); return run; };
const sha = (text) => createHash("sha256").update(text, "utf8").digest("hex");

test("a draft run cannot be exported; an approved one exports exact figures and records the file", async () => {
  const { ctx, tables } = setup();
  const { run } = await suiteAction(ctx(), "payroll.runCreate", { periodId: period });
  await assert.rejects(() => suiteAction(ctx(), "payroll.runExport", { runId: run.id, templateId: "builtin:generic-employee" }), (e) => e.status === 409);
  await suiteAction(ctx(), "payroll.runApprove", { id: run.id });
  const out = await suiteAction(ctx(), "payroll.runExport", { runId: run.id, templateId: "builtin:generic-employee" });
  const lines = out.csv.trim().split("\r\n");
  assert.equal(lines.length, 4); assert.equal(out.rows, 3);
  assert.equal(lines[1], "E0,Test,Person0000,35.00,5.00,437.50,93.75,0.00,531.25,0.00,0.00");
  assert.equal(out.sha256, sha(out.csv));
  assert.equal(tables.payroll_exports.length, 1);
  assert.equal(tables.payroll_exports[0].content_sha256, out.sha256);
  assert.equal(tables.payroll_exports[0].gross_pence, 35 * 1250 + 9375 + 2 * 50000);
  assert.ok(tables.audit_events.some((a) => a.action === "Payroll export generated"));
});

test("more than 1000 employees are all exported", async () => {
  const { ctx, db } = setup(1200);
  const capped = { ...db, from: (table) => { const q = db.from(table); const run = q.run.bind(q); q.run = () => { const r = run(); if (Array.isArray(r.data) && q.max === undefined) r.data = r.data.slice(0, 1000); return r; }; return q; } };
  const c = () => ({ ...ctx(), db: capped });
  const { run } = await suiteAction(c(), "payroll.runCreate", { periodId: period });
  await suiteAction(c(), "payroll.runApprove", { id: run.id });
  const out = await suiteAction(c(), "payroll.runExport", { runId: run.id, templateId: "builtin:generic-elements" });
  assert.equal(out.employees, 1200); assert.equal(out.rows, 1201 + 0); // 1200 basic rows plus one overtime row
});

test("an export can be reproduced exactly, and is refused once the run has changed", async () => {
  const { ctx, staff } = setup();
  const run = await approvedRun(ctx);
  const first = await suiteAction(ctx(), "payroll.runExport", { runId: run.id, templateId: "builtin:generic-employee" });
  const again = await suiteAction(ctx(), "payroll.runExportFile", { exportId: first.id });
  assert.equal(again.csv, first.csv);
  const list = await suiteAction(ctx(), "payroll.runExports", { runId: run.id });
  assert.equal(list.exports.length, 1); assert.equal(list.exports[0].sha256, first.sha256);
  await suiteAction(ctx(), "payroll.runReopen", { id: run.id, reason: "Late correction" });
  await assert.rejects(() => suiteAction(ctx(), "payroll.runExportFile", { exportId: first.id }), (e) => e.status === 409 && /reopened/.test(e.message));
  await suiteAction(ctx(), "payroll.runAdjust", { id: run.id, employeeId: staff[1].id, kind: "pay", label: "Backpay", amount: "10.00", reason: "Underpaid" });
  await suiteAction(ctx(), "payroll.runApprove", { id: run.id });
  await assert.rejects(() => suiteAction(ctx(), "payroll.runExportFile", { exportId: first.id }), (e) => e.status === 409 && /changed since/.test(e.message));
  await assert.rejects(() => suiteAction(ctx(), "payroll.runDelete", { id: run.id }), (e) => e.status === 409);
});

test("permissions: exporting needs payroll.approve, a National Insurance column needs hr.sensitive", async () => {
  const { ctx } = setup();
  const run = await approvedRun(ctx);
  const manage = ["ops.core", "payroll.manage"], approve = ["ops.core", "payroll.manage", "payroll.approve"], sensitive = [...approve, "hr.sensitive"];
  await assert.rejects(() => suiteAction(ctx(manage), "payroll.runExport", { runId: run.id, templateId: "builtin:generic-employee" }), (e) => e.status === 403);
  await assert.rejects(() => suiteAction(ctx(["ops.core"]), "payroll.templates", {}), (e) => e.status === 403);
  const layout = { name: "With NI", rows: "employee", columns: [{ header: "NI", field: "niNumber" }, { header: "Gross", field: "grossPay" }] };
  await assert.rejects(() => suiteAction(ctx(approve), "payroll.saveTemplate", { definition: layout }), (e) => e.status === 403);
  const saved = await suiteAction(ctx(sensitive), "payroll.saveTemplate", { definition: layout });
  await assert.rejects(() => suiteAction(ctx(approve), "payroll.runExport", { runId: run.id, templateId: saved.id }), (e) => e.status === 403 && /National Insurance/.test(e.message));
  const out = await suiteAction(ctx(sensitive), "payroll.runExport", { runId: run.id, templateId: saved.id });
  assert.ok(out.csv.includes("QQ123456C,"));
});

test("another company cannot use or see a run, export or layout", async () => {
  const { ctx } = setup();
  const run = await approvedRun(ctx);
  const first = await suiteAction(ctx(), "payroll.runExport", { runId: run.id, templateId: "builtin:generic-employee" });
  const saved = await suiteAction(ctx(), "payroll.saveTemplate", { definition: { name: "Mine", rows: "employee", columns: [{ header: "N", field: "employeeNumber" }] } });
  const other = (id) => ctx(undefined, B, id);
  await assert.rejects(() => suiteAction(other(), "payroll.runExport", { runId: run.id, templateId: "builtin:generic-employee" }), (e) => e.status === 404);
  await assert.rejects(() => suiteAction(other(), "payroll.runExportFile", { exportId: first.id }), (e) => e.status === 404);
  await assert.rejects(() => suiteAction(other(), "payroll.runExports", { runId: run.id }), (e) => e.status === 404);
  assert.ok(!(await suiteAction(other(), "payroll.templates", {})).templates.some((t) => t.id === saved.id));
});

test("layouts: validated, named uniquely, and spreadsheet formulas in names are neutralised", async () => {
  const { ctx, tables } = setup(2, (staff) => { staff[0].first_name = "=HYPERLINK(\"x\")"; return staff; });
  const run = await approvedRun(ctx);
  await assert.rejects(() => suiteAction(ctx(), "payroll.saveTemplate", { definition: { name: "Bad", rows: "employee", columns: [{ header: "X", field: "nonsense" }] } }), (e) => e.name === "ZodError");
  await assert.rejects(() => suiteAction(ctx(), "payroll.saveTemplate", { definition: { name: "Generic: one row per employee", rows: "employee", columns: [{ header: "N", field: "employeeNumber" }] } }), (e) => e.status === 409);
  const saved = await suiteAction(ctx(), "payroll.saveTemplate", { definition: { name: "Names", rows: "employee", columns: [{ header: "First", field: "firstName" }, { header: "Gross", field: "grossPay", format: "pence" }] } });
  const out = await suiteAction(ctx(), "payroll.runExport", { runId: run.id, templateId: saved.id });
  assert.equal(out.csv, `First,Gross\r\n"'=HYPERLINK(""x"")",53125\r\nTest,50000\r\n`);
  assert.equal(tables.payroll_export_templates.length, 1);
  await suiteAction(ctx(), "payroll.deleteTemplate", { id: saved.id });
  assert.equal(tables.payroll_export_templates.length, 0);
});
