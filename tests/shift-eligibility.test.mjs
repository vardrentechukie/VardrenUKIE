import test from "node:test";
import assert from "node:assert/strict";
import { shiftSpan, shiftHours, timeConflicts, availabilityConflicts, inductionConflict, claimsOf, withClaim, withoutClaim, withoutClaims } from "../src/domain/shift-eligibility.ts";

const rules = { minRestHours: 11, weeklyHoursLimit: 48, maxShiftHours: 12 };
const shift = (date, start, end, extra = {}) => ({ date, start, end, ...extra });
const ruleNames = (list) => list.map((item) => item.rule).sort();

test("a night shift ends the next day and hours exclude the unpaid break", () => {
  const [a, b] = shiftSpan("2026-12-21", "19:00", "07:00");
  assert.equal((b - a) / 3_600_000, 12);
  assert.equal(shiftHours(shift("2026-12-21", "07:00", "19:00", { breakMinutes: 60 })), 11);
});
test("an overlapping shift blocks; a short rest and long week only warn", () => {
  const overlap = timeConflicts(shift("2026-12-21", "08:00", "16:00"), [shift("2026-12-21", "14:00", "22:00")], rules);
  assert.deepEqual(overlap.filter((item) => item.blocking).map((item) => item.rule), ["overlap"]);
  const rest = timeConflicts(shift("2026-12-22", "06:00", "14:00"), [shift("2026-12-21", "14:00", "22:00")], rules);
  assert.deepEqual(ruleNames(rest), ["rest"]); assert.equal(rest[0].blocking, false);
  const week = ["15", "16", "17", "18", "19", "20"].map((day) => shift(`2026-12-${day}`, "08:00", "18:00"));
  assert.ok(ruleNames(timeConflicts(shift("2026-12-21", "08:00", "18:00"), week, rules)).includes("weekly-hours"));
});
test("exactly the minimum rest is allowed", () => {
  assert.deepEqual(timeConflicts(shift("2026-12-22", "09:00", "17:00"), [shift("2026-12-21", "14:00", "22:00")], rules), []);
});
test("a shift longer than the company limit warns", () => {
  assert.deepEqual(ruleNames(timeConflicts(shift("2026-12-21", "06:00", "20:00"), [], rules)), ["shift-length"]);
});
test("availability: no record means no restriction; day, time window and dates are honoured", () => {
  const monday = shift("2026-12-21", "08:00", "16:00");
  assert.deepEqual(availabilityConflicts(monday, []), []);
  assert.deepEqual(availabilityConflicts(monday, [{ days: ["Monday"], earliest: "07:00", latest: "17:00" }]), []);
  assert.equal(availabilityConflicts(monday, [{ days: ["Tuesday"] }])[0].rule, "availability");
  assert.equal(availabilityConflicts(monday, [{ days: ["Monday"], earliest: "09:00" }]).length, 1);
  assert.equal(availabilityConflicts(monday, [{ days: ["Monday"], latest: "15:00" }]).length, 1);
  assert.deepEqual(availabilityConflicts(monday, [{ days: ["Tuesday"], until: "2026-12-01" }]), [], "an expired record does not apply");
  assert.equal(availabilityConflicts(shift("2026-12-21", "20:00", "06:00"), [{ days: ["Monday"], latest: "23:00" }]).length, 1, "an overnight shift cannot finish by a same-day latest time");
  assert.equal(availabilityConflicts(monday, [{ days: ["Tuesday"] }])[0].blocking, false);
});
test("site induction warns only where the site records inductions", () => {
  assert.deepEqual(inductionConflict(false, []), []);
  assert.equal(inductionConflict(true, [])[0].rule, "induction");
  assert.equal(inductionConflict(true, [{ status: "outdated" }]).length, 1);
  assert.deepEqual(inductionConflict(true, [{ status: "completed" }]), []);
  assert.equal(inductionConflict(true, [])[0].blocking, false);
});
test("claims are added once per person, withdrawn individually and cleared on assignment", () => {
  let data = { date: "2026-12-21" };
  data = withClaim(data, { employeeId: "a", at: "t1" });
  data = withClaim(data, { employeeId: "b", at: "t2" });
  data = withClaim(data, { employeeId: "a", at: "t3", warnings: ["x"] });
  assert.deepEqual(claimsOf(data).map((claim) => claim.employeeId).sort(), ["a", "b"]);
  assert.equal(claimsOf(data).find((claim) => claim.employeeId === "a").at, "t3");
  data = withoutClaim(data, "a");
  assert.deepEqual(claimsOf(data).map((claim) => claim.employeeId), ["b"]);
  assert.deepEqual(withoutClaims(data), { date: "2026-12-21" });
  assert.deepEqual(withoutClaim({ date: "x" }, "z"), { date: "x" });
  assert.deepEqual(claimsOf({ claims: "nonsense" }), []);
});
