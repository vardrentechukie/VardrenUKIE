import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { fakeDb } from "../support/fake-db.mjs";

/**
 * Two companies share one database. Company A's administrator, holding every capability, calls the suite's server
 * actions directly (the same functions /api/suite runs). Nothing from company B may appear in any answer, and no write
 * may change company B's rows. The in-memory database applies only the filters the server code itself asks for, as the
 * service role does in production, so a forgotten organisation filter makes these tests fail.
 */
const { suiteAction } = await import("../../src/server/suite.ts");
const { collections } = await import("../../src/config/suite/collections.ts");
const { apps } = await import("../../src/config/suite/apps.ts");
const { roles } = await import("../../src/config/roles.ts");
const { adminSettingsSchema } = await import("../../src/domain/admin.ts");

const A = randomUUID(), B = randomUUID();
const userA = randomUUID(), userB = randomUUID();
const siteA = randomUUID(), siteB = randomUUID();
const MARK = "COMPANY-B-PRIVATE";
const now = new Date().toISOString();
const employee = (org, user, id, last) => ({ id, organization_id: org, user_id: user, employee_number: last.slice(0, 6), first_name: "Test", last_name: last, preferred_name: null, email: `${last.toLowerCase()}@example.invalid`, phone: null, job_title: "Officer", department: null, employment_type: "full-time", contracted_hours: 40, line_manager_id: null, site_ids: [], start_date: "2026-01-01", end_date: null, status: "active", activated_at: now, created_at: now, updated_at: now });
const empA = randomUUID(), empB = randomUUID();
const record = (org, collection, emp, marker) => ({ id: randomUUID(), organization_id: org, collection: collection.id, reference: `${collection.prefix}-${marker}`, status: collection.initial ?? "draft", sensitivity: collection.sensitivity ?? "standard", employee_id: emp, site_id: null, owner_id: null, created_by: null, data: { title: marker, name: marker, notes: marker, date: "2026-12-01", start: "09:00", end: "17:00", periodStart: "2026-12-01", periodEnd: "2026-12-31", hours: 8 }, version: 1, created_at: now, updated_at: now });

const recordsA = collections.map((col) => record(A, col, empA, "company-a"));
const recordsB = collections.map((col) => record(B, col, empB, MARK));
const seed = {
  organizations: [{ id: A, name: "Company A", slug: "company-a" }, { id: B, name: MARK, slug: "company-b" }],
  sites: [{ id: siteA, organization_id: A, name: "Site A", active: true }, { id: siteB, organization_id: B, name: MARK, active: true }],
  employees: [employee(A, userA, empA, "Alpha"), employee(B, userB, empB, MARK)],
  employee_private: [{ employee_id: empA, organization_id: A, data: { niNumber: "A" } }, { employee_id: empB, organization_id: B, data: { niNumber: MARK } }],
  suite_records: [...recordsA, ...recordsB],
  organization_members: [{ organization_id: A, user_id: userA, role: "admin", role_id: "org-admin", site_ids: [], capabilities: [], qualifications: [], disabled: false }, { organization_id: B, user_id: userB, role: "admin", role_id: "org-admin", site_ids: [], capabilities: [], qualifications: [], disabled: false }],
  profiles: [{ id: userA, full_name: "Admin A" }, { id: userB, full_name: MARK }],
  organization_settings: [], tenant_entitlements: [], organization_profiles: [], audit_events: [], suite_record_history: [],
};

function setup() {
  const db = fakeDb(seed);
  globalThis.__vardrenTestDb = db;
  const capabilities = [...new Set(roles.flatMap((role) => role.caps))];
  const ctx = {
    db, user: { id: userA, name: "Admin A", email: "a@example.invalid" }, organization: { id: A, name: "Company A", slug: "company-a" },
    officer: { id: userA, name: "Admin A", collarNumber: "", siaLicence: "", organisationId: A, role: "admin", capabilities, roleId: "org-admin", qualifications: [] },
    support: null, sites: [{ id: siteA, organization_id: A, name: "Site A" }], capabilities, settings: adminSettingsSchema.parse({}), roleId: "org-admin", sessionId: randomUUID(),
  };
  return { db, ctx };
}
const leaks = (value) => JSON.stringify(value ?? null).includes(MARK);
const snapshotB = (db) => JSON.stringify(Object.fromEntries(Object.entries(db.store.tables).map(([table, rows]) => [table, rows.filter((row) => row.organization_id === B || row.id === B || row.employee_id === empB)])));
async function refused(promise) { try { const result = await promise; return { refused: false, result }; } catch (error) { return { refused: true, status: error.status, message: error.message }; } }

test("company A sees none of company B's records in any collection list", async () => {
  const { ctx } = setup();
  let ownSeen = 0;
  for (const col of collections) {
    const result = await refused(suiteAction(ctx, "suite.list", { collection: col.id }));
    if (result.refused) continue; // not entitled or not permitted: also no leak
    assert.ok(!leaks(result.result), `suite.list ${col.id} returned company B data`);
    if (JSON.stringify(result.result).includes("company-a")) ownSeen++;
  }
  // Guard against a test that passes because nothing was returned at all.
  assert.ok(ownSeen >= collections.length / 2, `company A's own records came back in only ${ownSeen} of ${collections.length} collections`);
});

test("company A cannot open, change or move company B's records by id", async () => {
  const { db, ctx } = setup();
  const before = snapshotB(db);
  for (const row of recordsB) {
    for (const [action, input] of [["suite.get", { id: row.id }], ["suite.update", { id: row.id, version: 1, data: { title: "changed by A" } }], ["suite.transition", { id: row.id, to: "approved", version: 1, note: "by A" }]]) {
      const result = await refused(suiteAction(ctx, action, input));
      assert.ok(result.refused, `${action} on company B ${row.collection} was not refused`);
      assert.ok(!leaks(result.message), `${action} error message leaked company B data`);
    }
  }
  assert.equal(snapshotB(db), before, "company B's data changed");
});

test("company A's employee directory, profile and private data exclude company B", async () => {
  const { db, ctx } = setup();
  const before = snapshotB(db);
  const list = await suiteAction(ctx, "employees.list", {});
  assert.ok(!leaks(list));
  assert.ok(JSON.stringify(list).includes("Alpha"), "company A's own employee is listed");
  for (const [action, input] of [["employees.get", { id: empB }], ["employees.private", { id: empB }], ["employees.update", { id: empB, firstName: "Changed", lastName: "ByA" }], ["employees.activate", { id: empB }]]) {
    const result = await refused(suiteAction(ctx, action, input));
    assert.ok(result.refused || !leaks(result.result), `${action} exposed company B`);
  }
  assert.equal(snapshotB(db), before, "company B's employee changed");
});

test("search, dashboards, tasks, calendar, roster, matrix and exports exclude company B", async () => {
  const { ctx } = setup();
  const calls = [
    ["suite.search", { q: MARK.slice(0, 12) }], ["suite.search", { q: "company" }], ["suite.tasks", {}], ["home.overview", { from: "2026-12-01", days: 31 }],
    ["calendar.mine", { from: "2026-12-01", to: "2026-12-31" }], ["workforce.roster", { from: "2026-12-01", to: "2026-12-31" }], ["workforce.costs", { from: "2026-12-01", to: "2026-12-31" }],
    ["attendance.mine", {}], ["safety.mine", {}], ["safety.overdue", {}], ["patrols.available", {}],
    ["compliance.matrix", {}], ["payroll.export", { periodStart: "2026-12-01", periodEnd: "2026-12-31" }], ["suite.apps", {}],
    ...apps.map((app) => ["suite.dashboard", { app: app.id }]),
  ];
  let ran = 0;
  for (const [action, input] of calls) {
    const result = await refused(suiteAction(ctx, action, input));
    if (!result.refused) ran++;
    assert.ok(!leaks(result.refused ? result.message : result.result), `${action} ${JSON.stringify(input)} exposed company B`);
  }
  assert.ok(ran >= 5, `only ${ran} of the read actions ran; the test is not exercising them`);
});
