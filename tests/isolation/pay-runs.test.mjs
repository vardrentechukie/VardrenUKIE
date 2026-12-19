import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { fakeDb } from "../support/fake-db.mjs";

/** Pay runs: exact money, every record however many there are, no cross-company leakage, permissions, approval, claims and locking. */
const { suiteAction } = await import("../../src/server/suite.ts");
const { roles } = await import("../../src/config/roles.ts");
const { adminSettingsSchema } = await import("../../src/domain/admin.ts");

const A = randomUUID(), B = randomUUID(), user = randomUUID(), other = randomUUID(), period = randomUUID();
const row = (org, collection, status, employee, data, reference) => ({ id: randomUUID(), organization_id: org, collection, reference, status, version: 1, employee_id: employee, site_id: null, sensitivity: "payroll", data });
const person = (org, n, extra = {}) => ({ id: randomUUID(), organization_id: org, user_id: null, employee_number: `E${n}`, first_name: "Test", last_name: `Person${String(n).padStart(4, "0")}`, job_title: null, status: "active", ...extra });
const rate = (org, ref, data, employeeId = null) => row(org, "pay-rates", "active", employeeId, { name: ref, scope: "Default", hourly: 12.5, overtimeMultiplier: 1.5, from: "2026-01-01", ...data }, ref);

function setup({ roleCaps, people = 3, extra = [] } = {}) {
  const staff = Array.from({ length: people }, (_, n) => person(A, n));
  const foreign = person(B, 1);
  const sheets = staff.map((p, n) => row(A, "timesheets", "approved", p.id, { periodStart: "2026-12-01", periodEnd: "2026-12-07", hours: 40, overtimeHours: n === 0 ? 5 : 0 }, `TMS-${n}`));
  const periodRow = row(A, "pay-periods", "approved", null, { name: "December", start: "2026-12-01", end: "2026-12-31", payDate: "2026-12-31" }, "PPD-1");
  periodRow.id = period;
  const db = fakeDb({
    employees: [...staff, foreign], organizations: [{ id: A, name: "A", slug: "a" }, { id: B, name: "B", slug: "b" }],
    suite_records: [periodRow, ...sheets, rate(A, "RAT-1", {}), rate(B, "RAT-B", { hourly: 99 }), row(B, "timesheets", "approved", foreign.id, { periodStart: "2026-12-01", periodEnd: "2026-12-07", hours: 99, overtimeHours: 0 }, "OTHER"), ...extra],
    pay_runs: [], pay_run_lines: [], pay_run_sources: [], pay_run_amendments: [], payroll_settings: [], profiles: [{ id: user, full_name: "Pat Payroll" }],
    audit_events: [], suite_record_history: [], organization_settings: [], tenant_entitlements: [], organization_profiles: [],
  });
  globalThis.__vardrenTestDb = db;
  const capabilities = roleCaps ?? [...new Set(roles.flatMap((r) => r.caps))];
  const ctx = (id = user, caps = capabilities) => ({ db, user: { id, name: "Admin", email: "a@example.invalid" }, organization: { id: A, name: "A", slug: "a" }, officer: { id, name: "Admin", collarNumber: "", siaLicence: "", organisationId: A, role: "admin", capabilities: caps, roleId: "org-admin", qualifications: [] }, support: null, sites: [], capabilities: caps, settings: adminSettingsSchema.parse({}), roleId: "org-admin", sessionId: randomUUID() });
  return { db, ctx, staff, tables: db.store.tables };
}

test("a run totals exactly to the penny and never includes another company", async () => {
  const { ctx, staff } = setup();
  const { run } = await suiteAction(ctx(), "payroll.runCreate", { periodId: period });
  assert.equal(run.lineCount, 3);
  assert.equal(run.grossPence, 35 * 1250 + 9375 + 2 * 40 * 1250); // person 0: 35 basic + 5 overtime, two others 40 basic
  const full = await suiteAction(ctx(), "payroll.runGet", { id: run.id });
  const first = full.lines.find((l) => l.employeeId === staff[0].id);
  assert.equal(first.regularMinutes, 35 * 60); assert.equal(first.overtimeMinutes, 300);
  assert.equal(first.grossPence, 35 * 1250 + 9375);
  assert.ok(!JSON.stringify(full).includes("OTHER"));
  assert.ok(full.lines.every((l) => staff.some((p) => p.id === l.employeeId)));
});

test("more than 1000 employees are all included", async () => {
  const { ctx, db } = setup({ people: 1200 });
  const capped = { ...db, from: (table) => { const q = db.from(table); const run = q.run.bind(q); q.run = () => { const r = run(); if (Array.isArray(r.data) && q.max === undefined) r.data = r.data.slice(0, 1000); return r; }; return q; } };
  globalThis.__vardrenTestDb = capped;
  const c = { ...ctx(), db: capped };
  const { run } = await suiteAction(c, "payroll.runCreate", { periodId: period });
  assert.equal(run.lineCount, 1200);
  assert.equal((await suiteAction(c, "payroll.runGet", { id: run.id })).blockingLines, 0);
  assert.equal(db.store.tables.pay_run_lines.length, 1200);
});

test("permissions: creating needs payroll.manage, approving needs payroll.approve, and other roles see nothing", async () => {
  const { ctx } = setup();
  const none = ["ops.core"], manage = ["ops.core", "payroll.manage"];
  await assert.rejects(() => suiteAction(ctx(user, none), "payroll.runCreate", { periodId: period }), (e) => e.status === 403);
  await assert.rejects(() => suiteAction(ctx(user, none), "payroll.runs", {}), (e) => e.status === 403);
  const { run } = await suiteAction(ctx(user, manage), "payroll.runCreate", { periodId: period });
  await assert.rejects(() => suiteAction(ctx(user, manage), "payroll.runApprove", { id: run.id }), (e) => e.status === 403);
  await assert.rejects(() => suiteAction(ctx(user, manage), "payroll.runLock", { id: run.id }), (e) => e.status === 403);
  await assert.rejects(() => suiteAction(ctx(user, manage), "payroll.saveSettings", {}), (e) => e.status === 403);
});

test("another company cannot read or change a run", async () => {
  const { ctx, tables } = setup();
  const { run } = await suiteAction(ctx(), "payroll.runCreate", { periodId: period });
  const foreign = { ...ctx(), organization: { id: B, name: "B", slug: "b" } };
  await assert.rejects(() => suiteAction(foreign, "payroll.runGet", { id: run.id }), (e) => e.status === 404);
  await assert.rejects(() => suiteAction(foreign, "payroll.runApprove", { id: run.id }), (e) => e.status === 404);
  assert.equal((await suiteAction(foreign, "payroll.runs", {})).runs.length, 0);
  assert.equal(tables.pay_runs[0].status, "draft");
});

test("a pay period must be approved, and has only one run", async () => {
  const { ctx, tables } = setup();
  tables.suite_records.find((r) => r.id === period).status = "review";
  await assert.rejects(() => suiteAction(ctx(), "payroll.runCreate", { periodId: period }), (e) => e.status === 409 && /Approve the pay period/.test(e.message));
  tables.suite_records.find((r) => r.id === period).status = "approved";
  await suiteAction(ctx(), "payroll.runCreate", { periodId: period });
  await assert.rejects(() => suiteAction(ctx(), "payroll.runCreate", { periodId: period }), (e) => e.status === 409 && /already has pay run/.test(e.message));
});

test("a missing rate blocks approval, and the fix lets it through; approving claims the records", async () => {
  const { ctx, tables } = setup();
  tables.suite_records.splice(tables.suite_records.findIndex((r) => r.reference === "RAT-1"), 1);
  const { run } = await suiteAction(ctx(), "payroll.runCreate", { periodId: period });
  assert.equal((await suiteAction(ctx(), "payroll.runGet", { id: run.id })).blockingLines, 3);
  await assert.rejects(() => suiteAction(ctx(), "payroll.runApprove", { id: run.id }), (e) => e.status === 409 && e.details.some((d) => /No active pay rate/.test(d)));
  tables.suite_records.push(rate(A, "RAT-2", {}));
  await suiteAction(ctx(), "payroll.runRecalculate", { id: run.id });
  const approved = await suiteAction(ctx(), "payroll.runApprove", { id: run.id });
  assert.equal(approved.run.status, "approved");
  assert.equal(tables.pay_run_sources.length, 3);
  await assert.rejects(() => suiteAction(ctx(), "payroll.runRecalculate", { id: run.id }), (e) => e.status === 409);
  await assert.rejects(() => suiteAction(ctx(), "payroll.runAdjust", { id: run.id, employeeId: tables.employees[0].id, kind: "pay", label: "Bonus", amount: "10", reason: "late" }), (e) => e.status === 409);
});

test("changing a timesheet after calculation makes the run stale until it is recalculated", async () => {
  const { ctx, tables } = setup();
  const { run } = await suiteAction(ctx(), "payroll.runCreate", { periodId: period });
  tables.suite_records.find((r) => r.reference === "TMS-1").data.hours = 41;
  await assert.rejects(() => suiteAction(ctx(), "payroll.runApprove", { id: run.id }), (e) => e.status === 409 && e.details.some((d) => /Recalculate/.test(d)));
  await suiteAction(ctx(), "payroll.runRecalculate", { id: run.id });
  assert.equal((await suiteAction(ctx(), "payroll.runApprove", { id: run.id })).run.status, "approved");
});

test("adjustments are exact, attributable, survive recalculation and can be removed", async () => {
  const { ctx, staff, tables } = setup();
  const { run } = await suiteAction(ctx(), "payroll.runCreate", { periodId: period });
  const before = run.grossPence;
  const added = await suiteAction(ctx(), "payroll.runAdjust", { id: run.id, employeeId: staff[1].id, kind: "pay", label: "Backpay", amount: "19.99", reason: "Underpaid in November" });
  assert.equal(added.run.grossPence, before + 1999);
  await suiteAction(ctx(), "payroll.runRecalculate", { id: run.id });
  const detail = await suiteAction(ctx(), "payroll.runGet", { id: run.id });
  assert.equal(detail.run.grossPence, before + 1999);
  const line = detail.lines.find((l) => l.employeeId === staff[1].id);
  const adjustment = line.elements.find((e) => e.code === "adjustment");
  assert.equal(adjustment.amountPence, 1999);
  assert.ok(detail.history.some((h) => h.action === "adjustment_added" && h.by === "Pat Payroll" && h.reason === "Underpaid in November" && h.amountPence === 1999));
  for (const bad of ["1.999", "-5", "abc", "0"]) await assert.rejects(() => suiteAction(ctx(), "payroll.runAdjust", { id: run.id, employeeId: staff[1].id, kind: "pay", label: "x1", amount: bad, reason: "test" }), (e) => e.status === 400);
  await assert.rejects(() => suiteAction(ctx(), "payroll.runAdjust", { id: run.id, employeeId: randomUUID(), kind: "pay", label: "Bonus", amount: "5", reason: "test" }), (e) => e.status === 404);
  const removed = await suiteAction(ctx(), "payroll.runRemoveAdjustment", { id: run.id, employeeId: staff[1].id, elementId: adjustment.id, reason: "Entered in error" });
  assert.equal(removed.run.grossPence, before);
  assert.ok(tables.audit_events.some((a) => a.action.includes("Pay run adjustment added")));
});

test("a record already in another approved run is not paid twice", async () => {
  const { ctx, tables } = setup();
  const sheet = tables.suite_records.find((r) => r.reference === "TMS-0");
  tables.pay_runs.push({ id: randomUUID(), organization_id: A, reference: "PRN-OLD", status: "locked" });
  tables.pay_run_sources.push({ organization_id: A, run_id: tables.pay_runs[0].id, record_id: sheet.id, collection: "timesheets" });
  const { run } = await suiteAction(ctx(), "payroll.runCreate", { periodId: period });
  assert.equal(run.lineCount, 2);
});

test("locking marks allowances, expenses and deductions paid, moves the period on, and a locked run cannot be reopened", async () => {
  const { ctx, tables } = setup({ extra: [] });
  const emp = tables.employees[0];
  tables.suite_records.push(
    row(A, "allowances", "approved", emp.id, { allowanceType: "Travel", amount: 20, date: "2026-12-10" }, "ALW-1"),
    row(A, "expenses", "approved", emp.id, { category: "Travel", amount: 19.99, date: "2026-12-11" }, "EXP-1"),
    row(A, "deductions", "approved", emp.id, { deductionType: "Agreed repayment", amount: 5, authority: "Signed agreement" }, "DED-1"),
    row(A, "expenses", "submitted", emp.id, { category: "Other", amount: 500, date: "2026-12-11" }, "EXP-PENDING"),
  );
  const { run } = await suiteAction(ctx(), "payroll.runCreate", { periodId: period });
  const line = (await suiteAction(ctx(), "payroll.runGet", { id: run.id })).lines.find((l) => l.employeeId === emp.id);
  assert.equal(line.reimbursementPence, 1999); assert.equal(line.deductionPence, 500);
  assert.ok(!JSON.stringify(line).includes("EXP-PENDING"));
  await suiteAction(ctx(), "payroll.runApprove", { id: run.id });
  const reopened = await suiteAction(ctx(), "payroll.runReopen", { id: run.id, reason: "Missed a timesheet" });
  assert.equal(reopened.run.status, "draft"); assert.equal(tables.pay_run_sources.length, 0);
  await suiteAction(ctx(), "payroll.runApprove", { id: run.id });
  const locked = await suiteAction(ctx(), "payroll.runLock", { id: run.id });
  assert.equal(locked.run.status, "locked"); assert.equal(locked.run.settled, true);
  const status = (ref) => tables.suite_records.find((r) => r.reference === ref).status;
  assert.deepEqual([status("ALW-1"), status("EXP-1"), status("DED-1"), status("EXP-PENDING"), status("PPD-1")], ["paid", "paid", "applied", "submitted", "exported"]);
  await assert.rejects(() => suiteAction(ctx(), "payroll.runReopen", { id: run.id, reason: "please" }), (e) => e.status === 409 && /locked/.test(e.message));
  await assert.rejects(() => suiteAction(ctx(), "payroll.runRecalculate", { id: run.id }), (e) => e.status === 409);
  await assert.rejects(() => suiteAction(ctx(), "payroll.runDelete", { id: run.id }), (e) => e.status === 409);
});

test("when the company requires a second approver, the calculator cannot approve", async () => {
  const { ctx, tables } = setup();
  await suiteAction(ctx(), "payroll.saveSettings", { employerName: "A Ltd", payeReference: "123/AB456", requireSecondApprover: true });
  assert.equal(tables.payroll_settings[0].require_second_approver, true);
  const { run } = await suiteAction(ctx(), "payroll.runCreate", { periodId: period });
  await assert.rejects(() => suiteAction(ctx(), "payroll.runApprove", { id: run.id }), (e) => e.status === 409 && e.details.some((d) => /different person/.test(d)));
  assert.equal((await suiteAction(ctx(randomUUID()), "payroll.runApprove", { id: run.id })).run.status, "approved");
});

test("an employee with bad timesheet data is flagged instead of being paid from it", async () => {
  const { ctx, tables } = setup();
  tables.suite_records.find((r) => r.reference === "TMS-2").data.hours = "abc";
  const { run } = await suiteAction(ctx(), "payroll.runCreate", { periodId: period });
  const detail = await suiteAction(ctx(), "payroll.runGet", { id: run.id });
  assert.equal(detail.blockingLines, 1);
  await assert.rejects(() => suiteAction(ctx(), "payroll.runApprove", { id: run.id }), (e) => e.status === 409);
});
