import test from "node:test";
import assert from "node:assert/strict";
import { can, mayRun, actionPermission, guardAdminChange } from "../src/domain/platform/roles.ts";

test("read-only can look but not change; support can only add support access", () => {
  assert.equal(mayRun("read_only", "platform.overview"), true);
  assert.equal(mayRun("read_only", "platform.createSupportCode"), false);
  assert.equal(mayRun("support", "platform.createSupportCode"), true);
  assert.equal(mayRun("support", "platform.suspend"), false);
  assert.equal(mayRun("support", "platform.addAdmin"), false);
  assert.equal(mayRun("owner", "platform.addAdmin"), true);
});
test("an action nobody listed is refused for every role", () => {
  for (const role of ["owner", "support", "read_only"]) assert.equal(mayRun(role, "platform.dropEverything"), false);
});
test("every console write needs more than the read permission", () => {
  for (const [action, permission] of Object.entries(actionPermission)) if (!["platform.overview", "platform.company", "platform.auditLog", "platform.admins", "platform.security", "platform.theoUsage", "platform.jobs", "platform.announcements"].includes(action)) assert.notEqual(permission, "read", action);
  assert.equal(can("read_only", "manage_admins"), false);
});
const rows = [{ userId: "a", role: "owner", enabled: true }, { userId: "b", role: "support", enabled: true }, { userId: "c", role: "owner", enabled: false }];
test("nobody changes or removes themselves", () => {
  assert.match(guardAdminChange("a", { kind: "remove", targetId: "a" }, rows, 0), /own access/);
  assert.match(guardAdminChange("b", { kind: "setRole", targetId: "b", role: "owner" }, rows, 0), /own access/);
});
test("the last owner cannot be removed or demoted unless the environment keeps an owner", () => {
  const solo = [{ userId: "a", role: "owner", enabled: true }, { userId: "z", role: "owner", enabled: true }];
  assert.equal(guardAdminChange("a", { kind: "remove", targetId: "z" }, solo, 0), null, "a owner remains");
  const last = [{ userId: "a", role: "support", enabled: true }, { userId: "z", role: "owner", enabled: true }];
  assert.match(guardAdminChange("a", { kind: "remove", targetId: "z" }, last, 0), /at least one owner/);
  assert.match(guardAdminChange("a", { kind: "setRole", targetId: "z", role: "support" }, last, 0), /at least one owner/);
  assert.equal(guardAdminChange("a", { kind: "remove", targetId: "z" }, last, 1), null, "the environment owner is the fallback");
});
test("a disabled or unknown person cannot be changed", () => {
  assert.match(guardAdminChange("a", { kind: "remove", targetId: "c" }, rows, 0), /not a platform administrator/);
  assert.match(guardAdminChange("a", { kind: "remove", targetId: "nobody" }, rows, 0), /not a platform administrator/);
});

import { mfaCoverage, validSupportReason } from "../src/domain/platform/security.ts";
test("two-step coverage is counted without rounding anyone up to complete", () => {
  assert.deepEqual(mfaCoverage(0, 0), { percent: 0, level: "empty" });
  assert.deepEqual(mfaCoverage(3, 3), { percent: 100, level: "complete" });
  assert.deepEqual(mfaCoverage(300, 299), { percent: 99, level: "partial" });
  assert.deepEqual(mfaCoverage(5, 0), { percent: 0, level: "none" });
  assert.equal(mfaCoverage(5, 9).level, "complete", "never more than everyone");
});
test("a support reason must be a real sentence, not filler", () => {
  assert.equal(validSupportReason("fix"), false);
  assert.equal(validSupportReason("aaaaaaaaaaaa"), false);
  assert.equal(validSupportReason("          "), false);
  assert.equal(validSupportReason("Ticket 1432, site access fault"), true);
  assert.equal(validSupportReason("x".repeat(201)), false);
});
