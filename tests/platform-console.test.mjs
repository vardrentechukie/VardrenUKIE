import test from "node:test";
import assert from "node:assert/strict";
import { auditQuery, auditRange, likeTerm } from "../src/domain/platform/audit-query.ts";
import { normaliseEntitlements, sellableModules, grantedModules } from "../src/domain/platform/entitlements.ts";

test("audit filters reject bad dates, reversed ranges and oversized text", () => {
  assert.equal(auditQuery.safeParse({ from: "2026-13-40" }).success, false);
  assert.equal(auditQuery.safeParse({ from: "2026-12-20", to: "2026-12-19" }).success, false);
  assert.equal(auditQuery.safeParse({ actor: "x".repeat(121) }).success, false);
  assert.equal(auditQuery.safeParse({ organizationId: "not-a-uuid" }).success, false);
  assert.equal(auditQuery.parse({}).page, 1);
});
test("the audit end date is inclusive of the whole day", () => {
  assert.deepEqual(auditRange({ from: "2026-12-19", to: "2026-12-19" }), { start: "2026-12-19T00:00:00.000Z", end: "2026-12-20T00:00:00.000Z" });
  assert.deepEqual(auditRange({}), { start: null, end: null });
});
test("search text cannot act as a wildcard or break a filter", () => {
  assert.equal(likeTerm("50%_off"), "50\\%\\_off");
  assert.equal(likeTerm("a,b)(c"), "a b  c");
});
test("module entitlements refuse unknown modules and an empty list", () => {
  assert.equal(normaliseEntitlements(["not-a-module"]).ok, false);
  assert.equal(normaliseEntitlements([]).ok, false);
  assert.equal(normaliseEntitlements(["workplace"]).ok, false, "my work comes with every plan and is not sold separately");
});
test("a list naming every sellable module is stored as null, a partial list is kept", () => {
  const all = sellableModules.map((entry) => entry.id);
  assert.deepEqual(normaliseEntitlements(all), { ok: true, apps: null });
  const partial = normaliseEntitlements([all[0], all[0]]);
  assert.deepEqual(partial, { ok: true, apps: [all[0]] });
  assert.deepEqual(grantedModules(null), all);
  assert.deepEqual(grantedModules([all[0]]), [all[0]]);
});

import { jobHealth, knownJobs } from "../src/domain/platform/jobs.ts";
const at = (secondsAgo, now) => new Date(now - secondsAgo * 1000).toISOString();
test("a job that has never reported is 'never', not 'ok'", () => {
  assert.equal(jobHealth(null, Date.now()), "never");
  assert.equal(jobHealth({ job: "x", expected_every_seconds: 60, last_success_at: null, last_failure_at: null, last_started_at: null }, Date.now()), "never");
});
test("job health: recent success is ok, a newer failure is failing, silence beyond three gaps is late", () => {
  const now = Date.now();
  const row = (success, failure) => ({ job: "x", expected_every_seconds: 60, last_started_at: null, last_success_at: success === null ? null : at(success, now), last_failure_at: failure === null ? null : at(failure, now) });
  assert.equal(jobHealth(row(30, null), now), "ok");
  assert.equal(jobHealth(row(30, 100), now), "ok", "an old failure does not matter once it has succeeded since");
  assert.equal(jobHealth(row(100, 30), now), "failing");
  assert.equal(jobHealth(row(null, 30), now), "failing");
  assert.equal(jobHealth(row(170, null), now), "ok", "three gaps of 60 seconds is the limit");
  assert.equal(jobHealth(row(200, null), now), "late");
  assert.equal(jobHealth({ ...row(100, null), expected_every_seconds: 10 }, now), "ok", "never less than two minutes of grace");
});
test("the two safety sweeps are marked as safety jobs", () => {
  assert.deepEqual(knownJobs.filter((job) => job.safety).map((job) => job.job).sort(), ["duty-sweep", "lone-worker-sweep"]);
});
