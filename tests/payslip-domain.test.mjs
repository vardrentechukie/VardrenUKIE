import test from "node:test";
import assert from "node:assert/strict";
import { deductionsOf, importRowSchema, reconcile, taxYearOf } from "../src/domain/payslip.ts";

test("UK tax year runs 6 April to 5 April", () => {
  assert.deepEqual(taxYearOf("2026-04-05"), { label: "2025-26", start: "2025-04-06", end: "2026-04-05" });
  assert.equal(taxYearOf("2026-04-06").label, "2026-27");
  assert.equal(taxYearOf("2026-12-31").label, "2026-27");
  assert.equal(taxYearOf("2027-01-01").label, "2026-27");
  assert.equal(taxYearOf("2099-03-31").label, "2098-99");
});

test("import rows parse pounds to exact pence and refuse bad or negative amounts", () => {
  const ok = importRowSchema.parse({ employeeNumber: "E1", tax: "£1,234.56", ni: "80.5", net: "1000", studentLoan: "" });
  assert.deepEqual([ok.tax, ok.ni, ok.net, ok.studentLoan], [123456, 8050, 100000, undefined]);
  for (const bad of [{ tax: "-5" }, { ni: "1.234" }, { net: "abc" }, { pension: "1e3" }]) assert.throws(() => importRowSchema.parse({ employeeNumber: "E1", ...bad }));
  assert.throws(() => importRowSchema.parse({ employeeNumber: "" }));
  assert.match(String(importRowSchema.safeParse({ employeeNumber: "E1", tax: "-5" }).error.issues[0].message), /Refunds/);
});

test("net pay is reconciled to the penny", () => {
  const row = importRowSchema.parse({ employeeNumber: "E1", tax: "100.00", ni: "50.00", other: "5.00", otherLabel: "Union" });
  const deductions = deductionsOf(row);
  assert.deepEqual(deductions.map((d) => [d.kind, d.label, d.amountPence]), [["tax", "Income tax (PAYE)", 10000], ["ni", "National Insurance", 5000], ["other", "Union", 500]]);
  assert.deepEqual(reconcile(50000, deductions, undefined), { ok: true, takenPence: 15500, netPence: 34500, source: "calculated" });
  assert.equal(reconcile(50000, deductions, 34500).source, "provider");
  const off = reconcile(50000, deductions, 34501);
  assert.equal(off.ok, false); assert.match(off.message, /345\.00.*345\.01/);
  assert.equal(reconcile(10000, deductions, undefined).ok, false);
});
