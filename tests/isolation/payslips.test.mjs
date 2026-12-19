import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { fakeDb } from "../support/fake-db.mjs";

/** Payslips: only from a locked run, exact reconciliation with provider figures, nothing visible to employees until published, tenant isolated. */
const { suiteAction } = await import("../../src/server/suite.ts");
const { payslipFor } = await import("../../src/server/payslips.ts");
const { roles } = await import("../../src/config/roles.ts");
const { adminSettingsSchema } = await import("../../src/domain/admin.ts");

const A = randomUUID(), B = randomUUID(), user = randomUUID(), period = randomUUID();
const row = (org, collection, status, employee, data, reference) => ({ id: randomUUID(), organization_id: org, collection, reference, status, version: 1, employee_id: employee, site_id: null, sensitivity: "payroll", data });
const person = (n, extra = {}) => ({ id: randomUUID(), organization_id: A, user_id: null, employee_number: `E${n}`, first_name: "Test", last_name: `Person${String(n).padStart(4, "0")}`, email: null, job_title: null, department: null, status: "active", ...extra });

function setup(people = 3) {
  const staff = Array.from({ length: people }, (_, n) => person(n));
  const periodRow = row(A, "pay-periods", "approved", null, { name: "December", start: "2026-12-01", end: "2026-12-31", payDate: "2026-12-31" }, "PPD-1"); periodRow.id = period;
  const db = fakeDb({
    employees: staff, employee_private: staff.map((p) => ({ organization_id: A, employee_id: p.id, data: { niNumber: "QQ123456C" } })),
    suite_records: [periodRow, row(A, "pay-rates", "active", null, { name: "R", scope: "Default", hourly: 12.5, overtimeMultiplier: 1.5, from: "2026-01-01" }, "RAT-1"), ...staff.map((p, n) => row(A, "timesheets", "approved", p.id, { periodStart: "2026-12-01", periodEnd: "2026-12-07", hours: 40, overtimeHours: 0 }, `TMS-${n}`))],
    pay_runs: [], pay_run_lines: [], pay_run_sources: [], pay_run_amendments: [], payroll_settings: [], payroll_exports: [], payroll_export_templates: [], payslips: [], profiles: [],
    audit_events: [], suite_record_history: [], organization_settings: [], tenant_entitlements: [],
  });
  globalThis.__vardrenTestDb = db;
  const all = [...new Set(roles.flatMap((r) => r.caps))];
  const ctx = (caps = all, org = A, id = user) => ({ db, user: { id, name: "Admin", email: "a@example.invalid" }, organization: { id: org, name: "A", slug: "a" }, officer: { id, name: "Admin", collarNumber: "", siaLicence: "", organisationId: org, role: "admin", capabilities: caps, roleId: "org-admin", qualifications: [] }, support: null, sites: [], capabilities: caps, settings: adminSettingsSchema.parse({}), roleId: "org-admin", sessionId: randomUUID() });
  return { db, ctx, staff, tables: db.store.tables };
}
const lockedRun = async (ctx) => { const { run } = await suiteAction(ctx(), "payroll.runCreate", { periodId: period }); await suiteAction(ctx(), "payroll.runApprove", { id: run.id }); await suiteAction(ctx(), "payroll.runLock", { id: run.id }); return run; };
const withEmployer = (ctx) => suiteAction(ctx(), "payroll.saveSettings", { employerName: "Acme Security Ltd", payeReference: "123/AB456", employerAddress: "1 High Street, London" });
const ready = async (people = 3) => { const s = setup(people); await withEmployer(s.ctx); const run = await lockedRun(s.ctx); return { ...s, run }; };

test("payslips need a locked run and an employer name; creating them is repeatable", async () => {
  const { ctx } = setup();
  const { run } = await suiteAction(ctx(), "payroll.runCreate", { periodId: period });
  await assert.rejects(() => suiteAction(ctx(), "payroll.payslipsCreate", { runId: run.id }), (e) => e.status === 409 && /Lock the pay run/.test(e.message));
  await suiteAction(ctx(), "payroll.runApprove", { id: run.id }); await suiteAction(ctx(), "payroll.runLock", { id: run.id });
  await assert.rejects(() => suiteAction(ctx(), "payroll.payslipsCreate", { runId: run.id }), (e) => e.status === 409 && /employer name/.test(e.message));
  await withEmployer(ctx);
  assert.deepEqual(await suiteAction(ctx(), "payroll.payslipsCreate", { runId: run.id }), { created: 3, existing: 0 });
  assert.deepEqual(await suiteAction(ctx(), "payroll.payslipsCreate", { runId: run.id }), { created: 0, existing: 3 });
});

test("every employee gets a payslip, however many, with exact gross pay and a tax year", async () => {
  const { ctx, db, tables } = await (async () => { const s = setup(1200); await withEmployer(s.ctx); return s; })();
  const capped = { ...db, from: (table) => { const q = db.from(table); const run = q.run.bind(q); q.run = () => { const r = run(); if (Array.isArray(r.data) && q.max === undefined) r.data = r.data.slice(0, 1000); return r; }; return q; } };
  const c = () => ({ ...ctx(), db: capped });
  const { run } = await suiteAction(c(), "payroll.runCreate", { periodId: period });
  await suiteAction(c(), "payroll.runApprove", { id: run.id }); await suiteAction(c(), "payroll.runLock", { id: run.id });
  assert.equal((await suiteAction(c(), "payroll.payslipsCreate", { runId: run.id })).created, 1200);
  assert.equal(tables.payslips.length, 1200);
  assert.ok(tables.payslips.every((p) => p.gross_pence === 50000 && p.tax_year === "2026-27" && p.employer_name === "Acme Security Ltd" && p.status === "draft"));
  const list = await suiteAction(c(), "payroll.payslips", { runId: run.id, page: 11, pageSize: 100 });
  assert.equal(list.total, 1200); assert.equal(list.payslips.length, 100);
});

test("year to date in Vardren adds up earlier payslips in the same tax year only", async () => {
  const { ctx, staff, tables, run } = await (async () => { const s = setup(1); await withEmployer(s.ctx); const other = randomUUID(); s.tables.payslips.push({ id: randomUUID(), organization_id: A, run_id: other, employee_id: s.staff[0].id, tax_year: "2026-27", gross_pence: 70000 }, { id: randomUUID(), organization_id: A, run_id: randomUUID(), employee_id: s.staff[0].id, tax_year: "2025-26", gross_pence: 99999 }); return { ...s, run: await lockedRun(s.ctx) }; })();
  await suiteAction(ctx(), "payroll.payslipsCreate", { runId: run.id });
  const mine = tables.payslips.find((p) => p.run_id === run.id && p.employee_id === staff[0].id);
  assert.deepEqual(mine.year_to_date, { vardrenGrossPence: 120000 });
});

test("National Insurance numbers are only copied by people allowed to see them", async () => {
  const s = setup(); await withEmployer(s.ctx); const run = await lockedRun(s.ctx);
  const noSensitive = ["ops.core", "payroll.manage", "payroll.approve"];
  await suiteAction(s.ctx(noSensitive), "payroll.payslipsCreate", { runId: run.id });
  assert.ok(s.tables.payslips.every((p) => p.ni_number === null));
});

test("provider figures: exact reconciliation, atomic import, dry run changes nothing", async () => {
  const { ctx, tables, run } = await ready();
  await suiteAction(ctx(), "payroll.payslipsCreate", { runId: run.id });
  const good = (n) => ({ employeeNumber: `E${n}`, taxCode: "1257L", tax: "50.00", ni: "20.00", pension: "10.00", net: "420.00", ytdGross: "5000.00", ytdTax: "500", providerReference: `P${n}` });
  const dry = await suiteAction(ctx(), "payroll.payslipsImport", { runId: run.id, dryRun: true, rows: [good(0), good(1)] });
  assert.equal(dry.applied, false); assert.equal(dry.valid, 2); assert.equal(dry.notInFile, 1);
  assert.ok(tables.payslips.every((p) => !p.imported_at));
  const bad = await suiteAction(ctx(), "payroll.payslipsImport", { runId: run.id, dryRun: true, rows: [good(0), { ...good(1), net: "419.99" }, { ...good(2), tax: "-1" }, { employeeNumber: "NOPE" }, good(0)] });
  assert.equal(bad.errorCount, 4);
  assert.match(bad.errors[0].message, /does not match/); assert.match(bad.errors[1].message, /Refunds/); assert.match(bad.errors[2].message, /not in the pay run/); assert.match(bad.errors[3].message, /more than once/);
  await assert.rejects(() => suiteAction(ctx(), "payroll.payslipsImport", { runId: run.id, dryRun: false, rows: [good(0), { ...good(1), net: "1.00" }] }), (e) => e.status === 409);
  assert.ok(tables.payslips.every((p) => !p.imported_at), "an import with any bad row must change nothing");
  const done = await suiteAction(ctx(), "payroll.payslipsImport", { runId: run.id, dryRun: false, rows: [good(0), good(1), { employeeNumber: "E2", tax: "100", ni: "0" }] });
  assert.equal(done.applied, true);
  const p0 = tables.payslips.find((p) => p.employee_number === "E0");
  assert.equal(p0.net_pence, 42000); assert.equal(p0.net_source, "provider"); assert.equal(p0.provider_deduction_pence, 8000); assert.equal(p0.tax_code, "1257L");
  assert.equal(p0.year_to_date.providerGrossPence, 500000);
  const p2 = tables.payslips.find((p) => p.employee_number === "E2");
  assert.equal(p2.net_pence, 40000); assert.equal(p2.net_source, "calculated");
});

test("only payslips with provider figures are published; employees see only their own published ones", async () => {
  const { ctx, tables, run, staff } = await ready();
  await suiteAction(ctx(), "payroll.payslipsCreate", { runId: run.id });
  await suiteAction(ctx(), "payroll.payslipsImport", { runId: run.id, dryRun: false, rows: [{ employeeNumber: "E0", tax: "50", net: "450" }, { employeeNumber: "E1", tax: "40" }] });
  const out = await suiteAction(ctx(), "payroll.payslipsPublish", { runId: run.id });
  assert.deepEqual(out, { published: 2, waiting: 1 });
  const slip = (n) => tables.payslips.find((p) => p.employee_number === `E${n}`);
  // Link two employees to sign-ins.
  const u0 = randomUUID(), u1 = randomUUID();
  tables.employees.find((e) => e.id === staff[0].id).user_id = u0; tables.employees.find((e) => e.id === staff[2].id).user_id = u1;
  const asEmployee = (id) => ctx(["ops.core"], A, id);
  const mine = await suiteAction(asEmployee(u0), "payslips.mine", {});
  assert.equal(mine.payslips.length, 1); assert.equal(mine.payslips[0].netPence, 45000);
  const view = await suiteAction(asEmployee(u0), "payslips.get", { id: slip(0).id });
  assert.equal(view.niNumber, "QQ123456C"); assert.equal(view.netPence, 45000);
  await assert.rejects(() => suiteAction(asEmployee(u0), "payslips.get", { id: slip(1).id }), (e) => e.status === 404); // someone else's
  await assert.rejects(() => suiteAction(asEmployee(u1), "payslips.get", { id: slip(2).id }), (e) => e.status === 404); // own but not published
  assert.equal((await suiteAction(asEmployee(u1), "payslips.mine", {})).payslips.length, 0);
  await assert.rejects(() => suiteAction(asEmployee(randomUUID()), "payroll.payslips", { runId: run.id }), (e) => e.status === 403);
  // Published payslips can no longer be imported over.
  await assert.rejects(() => suiteAction(ctx(), "payroll.payslipsImport", { runId: run.id, dryRun: false, rows: [{ employeeNumber: "E0", tax: "1", net: "499" }] }), (e) => e.status === 409);
});

test("payroll staff can read payslips, it is audited, and National Insurance is hidden without hr.sensitive", async () => {
  const { ctx, tables, run } = await ready(1);
  await suiteAction(ctx(), "payroll.payslipsCreate", { runId: run.id });
  const id = tables.payslips[0].id;
  assert.equal((await payslipFor(ctx(), id, "viewed")).niNumber, "QQ123456C");
  assert.equal((await payslipFor(ctx(["ops.core", "payroll.manage"]), id, "viewed")).niNumber, null);
  assert.ok(tables.audit_events.filter((a) => a.action === "Payslip viewed by payroll staff").length >= 2);
});

test("another company cannot see or change payslips", async () => {
  const { ctx, tables, run } = await ready(1);
  await suiteAction(ctx(), "payroll.payslipsCreate", { runId: run.id });
  const foreign = (caps) => ctx(caps, B, randomUUID());
  await assert.rejects(() => payslipFor(foreign(undefined), tables.payslips[0].id, "viewed"), (e) => e.status === 404);
  await assert.rejects(() => suiteAction(foreign(undefined), "payroll.payslips", { runId: run.id }), (e) => e.status === 404);
  await assert.rejects(() => suiteAction(foreign(undefined), "payroll.payslipsImport", { runId: run.id, rows: [{ employeeNumber: "E0" }] }), (e) => e.status === 404);
  await assert.rejects(() => suiteAction(foreign(undefined), "payroll.payslipsPublish", { runId: run.id }), (e) => e.status === 404);
});
