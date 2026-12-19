import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { PDFDocument } from "pdf-lib";
import { createPayslipPdf } from "../../src/server/payslip-pdf.ts";

const payslip = (over = {}) => ({
  id: "p1", status: "published", reference: "PRN-00001/E1", employerName: "Acme Security Ltd", employerAddress: "1 High Street, London, N1 1AA", payeReference: "123/AB456", accountsOfficeReference: "123PA00012345",
  employeeName: "Ann Lee", employeeNumber: "E1", niNumber: "QQ123456C", taxCode: "1257L", periodStart: "2026-12-01", periodEnd: "2026-12-31", payDate: "2026-12-31", taxYear: "2026-27", runReference: "PRN-00001",
  elements: [{ code: "regular", kind: "pay", label: "Basic hours", amountPence: 43750, minutes: 2100, ratePence: 1250, multiplierPercent: 100 }, { code: "overtime", kind: "pay", label: "Overtime", amountPence: 9375, minutes: 300, ratePence: 1250, multiplierPercent: 150 }, { code: "expense", kind: "reimbursement", label: "Expenses: Travel", amountPence: 1999 }, { code: "deduction", kind: "deduction", label: "Agreed repayment", amountPence: 500 }],
  grossPence: 53125, reimbursementPence: 1999, agreedDeductionPence: 500, providerDeductions: [{ kind: "tax", label: "Income tax (PAYE)", amountPence: 5000 }, { kind: "ni", label: "National Insurance", amountPence: 2000 }], providerDeductionPence: 7000, netPence: 47624, netSource: "provider",
  yearToDate: { providerGrossPence: 500000, providerTaxPence: 50000, vardrenGrossPence: 453125 }, providerReference: "P1", publishedAt: "2026-12-30T10:00:00Z", ...over,
});
const font = new Uint8Array(await readFile(new URL("../../public/fonts/vardren-poppins.woff", import.meta.url)));

test("a payslip PDF is one valid A4 page", async () => {
  const bytes = await createPayslipPdf(payslip(), font);
  const doc = await PDFDocument.load(bytes);
  assert.equal(doc.getPageCount(), 1);
  assert.deepEqual(doc.getPage(0).getSize(), { width: 595, height: 842 });
  assert.equal(doc.getTitle(), "Payslip PRN-00001/E1");
  assert.ok(Buffer.from(bytes).subarray(0, 5).toString() === "%PDF-");
});

test("odd characters, no provider figures and many elements still produce a PDF", async () => {
  const many = Array.from({ length: 12 }, (_, n) => ({ code: "allowance", kind: "pay", label: `Allowance ${n}`, amountPence: 100 }));
  for (const over of [{ employeeName: "Zoë Łukasz 😀", employerAddress: null, payeReference: null, niNumber: null, taxCode: null }, { status: "draft", netPence: null, netSource: null, providerDeductions: [], providerDeductionPence: 0, yearToDate: {} }, { elements: many }]) {
    const doc = await PDFDocument.load(await createPayslipPdf(payslip(over), font));
    assert.ok(doc.getPageCount() >= 1);
  }
});
