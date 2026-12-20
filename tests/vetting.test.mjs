import test from "node:test";
import assert from "node:assert/strict";
import { approvalBlockers, canMoveCase, canMoveCheck, caseIsOpen, applicantMayEdit, effectiveTemplates, historyGaps, historyWindowStart, planChecks, submissionBlockers, vettingFileError, defaultTemplates } from "../src/domain/vetting.ts";

test("a new case starts with the active checks, two referee slots, and nothing optional marked required", () => {
  const plan = planChecks(effectiveTemplates([]));
  assert.deepEqual(plan.map((c) => c.checkType + c.slot), ["identity1", "right-to-work1", "address-history1", "employment-history1", "references1", "references2", "criminal-record1", "sia-licence1"]);
  assert.ok(plan.every((c) => c.required));
  assert.equal(plan.find((c) => c.checkType === "references" && c.slot === 2).label, "References 2");
});

test("a company can switch a check off, make it optional, or add the credit check", () => {
  const plan = planChecks(effectiveTemplates([{ checkType: "sia-licence", active: false }, { checkType: "references", slots: 3, required: false }, { checkType: "credit", active: true, required: true }]));
  assert.ok(!plan.some((c) => c.checkType === "sia-licence"));
  assert.equal(plan.filter((c) => c.checkType === "references").length, 3);
  assert.ok(plan.filter((c) => c.checkType === "references").every((c) => !c.required));
  assert.ok(plan.find((c) => c.checkType === "credit").required);
  assert.equal(defaultTemplates.find((t) => t.checkType === "credit").active, false, "defaults are untouched");
});

test("case status moves only along allowed paths and closed cases cannot reopen", () => {
  assert.ok(canMoveCase("invited", "in-progress"));
  assert.ok(!canMoveCase("invited", "approved"), "cannot approve before the applicant submits");
  assert.ok(!canMoveCase("submitted", "approved"), "must be in review first");
  assert.ok(canMoveCase("in-review", "approved"));
  for (const closed of ["approved", "rejected", "withdrawn"]) { assert.equal(caseIsOpen(closed), false); assert.ok(!canMoveCase(closed, "in-review")); }
});

test("check status: a decided check can only go back to review, never straight to another outcome", () => {
  assert.ok(canMoveCheck("submitted", "passed"));
  assert.ok(!canMoveCheck("not-started", "passed"), "an empty check cannot pass");
  assert.ok(!canMoveCheck("passed", "failed"));
  assert.ok(canMoveCheck("passed", "in-review"));
});

test("the applicant can edit only until the case is submitted and never a decided check", () => {
  assert.ok(applicantMayEdit("in-progress", "in-progress"));
  assert.ok(!applicantMayEdit("in-review", "not-started"));
  assert.ok(!applicantMayEdit("in-progress", "passed"));
  assert.ok(!applicantMayEdit("approved", "not-started"));
});

test("submission needs documents and declarations only where the check calls for them", () => {
  const base = planChecks(effectiveTemplates([])).map((c) => ({ ...c, status: "not-started", hasDocument: false, declared: false }));
  const blockers = submissionBlockers(base);
  assert.ok(blockers.includes("Proof of identity: upload a document."));
  assert.ok(blockers.includes("References 2: complete this section."));
  assert.ok(!blockers.includes("Proof of identity: complete this section."));
  assert.deepEqual(submissionBlockers(base.map((c) => ({ ...c, hasDocument: true, declared: true }))), []);
  assert.deepEqual(submissionBlockers(base.map((c) => ({ ...c, required: false }))), []);
});

test("approval is blocked by anything required that has not passed or been waived", () => {
  const checks = [{ label: "ID", required: true, status: "passed" }, { label: "DBS", required: true, status: "referred" }, { label: "Credit", required: false, status: "failed" }, { label: "RTW", required: true, status: "waived" }];
  assert.deepEqual(approvalBlockers(checks), ["DBS is referred."]);
  assert.deepEqual(approvalBlockers(checks.filter((c) => c.label !== "DBS")), []);
  assert.deepEqual(approvalBlockers([{ label: "ID", required: true, status: "failed" }]), ["ID is failed."]);
});

test("five-year window starts exactly five years back", () => {
  assert.equal(historyWindowStart("2026-12-20"), "2021-12-20");
  assert.equal(historyWindowStart("2028-02-29"), "2023-03-01");
});

test("history gaps: 31 days or more inside the window are reported, shorter ones are not", () => {
  const today = "2026-12-20";
  assert.deepEqual(historyGaps([{ from: "2021-01-01", to: null }], today), []);
  const gaps = historyGaps([{ from: "2021-12-20", to: "2023-06-01" }, { from: "2023-08-15", to: null }], today);
  assert.equal(gaps.length, 1);
  assert.deepEqual([gaps[0].from, gaps[0].to], ["2023-06-01", "2023-08-15"]);
  assert.equal(historyGaps([{ from: "2021-12-20", to: "2023-06-01" }, { from: "2023-06-20", to: null }], today).length, 0, "19 days is allowed");
  assert.equal(historyGaps([{ from: "2021-12-20", to: "2025-01-01" }], today).at(-1).to, today, "an unexplained tail is a gap");
  assert.equal(historyGaps([], today)[0].days > 1800, true, "no history at all is one large gap");
});

test("overlapping and out-of-order entries and bad dates do not hide or invent gaps", () => {
  const today = "2026-12-20";
  const entries = [{ from: "2024-01-01", to: null }, { from: "2021-12-20", to: "2024-06-30" }, { from: "not-a-date", to: "2022-01-01" }, { from: "2023-01-01", to: "2022-01-01" }];
  assert.deepEqual(historyGaps(entries, today), []);
});

test("vetting files: only PDF and common images, never empty, 25 MB at most", () => {
  assert.equal(vettingFileError("application/pdf", 1000), null);
  assert.match(vettingFileError("application/x-msdownload", 1000), /PDF, JPEG/);
  assert.match(vettingFileError("image/png", 0), /empty/);
  assert.match(vettingFileError("image/png", 26 * 1024 * 1024), /25 MB/);
  assert.equal(vettingFileError("image/png", 25 * 1024 * 1024), null);
});
