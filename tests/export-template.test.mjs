import test from "node:test";
import assert from "node:assert/strict";
import { builtInTemplates, renderExport, sensitiveFieldsOf, templateSchema } from "../src/domain/export-template.ts";

const run = { reference: "PRN-00001", name: "December", periodStart: "2026-12-01", periodEnd: "2026-12-31", payDate: "2026-12-31" };
const line = (over = {}) => ({ employeeNumber: "E1", employeeName: "Ann Lee", firstName: "Ann", lastName: "Lee", email: null, jobTitle: null, department: null, niNumber: "QQ123456C", regularMinutes: 2100, overtimeMinutes: 300, grossPence: 62500, reimbursementPence: 1999, deductionPence: 500,
  elements: [{ code: "regular", kind: "pay", label: "Basic hours", amountPence: 43750, minutes: 2100, ratePence: 1250 }, { code: "overtime", kind: "pay", label: "Overtime", amountPence: 9375, minutes: 300, ratePence: 1250 }, { code: "allowance", kind: "pay", label: "Travel allowance", amountPence: 9375 }, { code: "expense", kind: "reimbursement", label: "Expenses: Travel", amountPence: 1999 }, { code: "deduction", kind: "deduction", label: "Agreed repayment", amountPence: 500 }], ...over });
const generic = (id) => builtInTemplates.find((t) => t.id === id).template;

test("built-in templates are valid and render exact figures", () => {
  for (const t of builtInTemplates) assert.doesNotThrow(() => templateSchema.parse(t.template));
  const out = renderExport(generic("builtin:generic-employee"), run, [line()]);
  assert.equal(out.rows, 1);
  assert.equal(out.csv, "Employee number,First name,Last name,Basic hours,Overtime hours,Basic pay,Overtime pay,Other pay,Gross pay,Expenses,Deductions\r\nE1,Ann,Lee,35.00,5.00,437.50,93.75,93.75,625.00,19.99,5.00\r\n");
});

test("element rows write one line per pay element with types", () => {
  const out = renderExport(generic("builtin:generic-elements"), run, [line()]);
  const lines = out.csv.trim().split("\r\n");
  assert.equal(out.rows, 5); assert.equal(lines.length, 6);
  assert.equal(lines[1], "E1,Ann,Lee,2026-12-31,regular,pay,Basic hours,35.00,12.50,437.50");
  assert.ok(lines[5].includes(",deduction,deduction,Agreed repayment,"));
});

test("column mapping: order, headers, formats, fixed values, delimiter, line endings and byte order mark", () => {
  const t = templateSchema.parse({ name: "Mine", rows: "employee", delimiter: ";", header: true, quoteAll: true, lineEnding: "lf", bom: true, columns: [{ header: "Payroll code", field: "employeeNumber" }, { header: "Company", field: null, literal: "ACME" }, { header: "Mins", field: "basicHours", format: "minutes" }, { header: "Pence", field: "grossPay", format: "pence" }, { header: "When", field: "payDate", format: "uk" }, { header: "H", field: "overtimeHours", format: "hhmm" }] });
  assert.equal(renderExport(t, run, [line()]).csv, '\ufeff"Payroll code";"Company";"Mins";"Pence";"When";"H"\n"E1";"ACME";"2100";"62500";"31/12/2026";"5:00"\n');
});

test("typed text cannot become a spreadsheet formula, quotes and delimiters are escaped, figures are untouched", () => {
  const out = renderExport(generic("builtin:generic-employee"), run, [line({ firstName: "=cmd|' /C calc'!A1", lastName: 'O"Neil, Jr' })]);
  const row = out.csv.split("\r\n")[1];
  assert.ok(row.startsWith("E1,'=cmd|' /C calc'!A1,\"O\"\"Neil, Jr\","), row);
  const neg = renderExport(templateSchema.parse({ name: "Net only", rows: "employee", columns: [{ header: "Net", field: "payBeforeStatutory" }] }), run, [line({ grossPence: 0, reimbursementPence: 0, deductionPence: 0 })]);
  assert.equal(neg.csv, "Net\r\n0.00\r\n");
});

test("invalid templates are refused", () => {
  const bad = [{ name: "x", rows: "employee", columns: [] }, { name: "x", rows: "employee", columns: [{ header: "A", field: "nope" }] }, { name: "x", rows: "employee", columns: [{ header: "A", field: "elementLabel" }] }, { name: "x", rows: "employee", columns: [{ header: "A", field: "grossPay" }, { header: "a", field: "grossPay" }] }, { name: "x", rows: "employee", delimiter: "|", columns: [{ header: "A", field: "grossPay" }] }, { name: "x", rows: "employee", columns: [{ header: "A", field: null }] }, { name: "x", rows: "employee", columns: [{ header: "A", field: "grossPay", format: "iso" }] }, { name: "x", rows: "employee", columns: [{ header: "A", field: "employeeNumber", format: "pounds" }] }];
  for (const b of bad) assert.throws(() => templateSchema.parse(b), undefined, JSON.stringify(b));
});

test("sensitive fields are identified", () => {
  assert.deepEqual(sensitiveFieldsOf(templateSchema.parse({ name: "ni", rows: "employee", columns: [{ header: "NI", field: "niNumber" }] })), ["National Insurance number"]);
  assert.deepEqual(sensitiveFieldsOf(generic("builtin:generic-employee")), []);
});
