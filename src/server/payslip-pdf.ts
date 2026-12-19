import { PDFDocument, rgb } from "pdf-lib";
import fontkit from "@pdf-lib/fontkit";
import { formatHours } from "@/domain/payroll-math";
import type { PayslipView } from "@/domain/payslip";

const W = 595, H = 842, M = 48;
const gbp = (pence: number) => `£${Math.floor(pence / 100).toLocaleString("en-GB")}.${String(pence % 100).padStart(2, "0")}`;
const longDate = (iso: string | null) => (iso ? new Date(`${iso}T12:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" }) : "Not set");

/** A one-page A4 payslip from the stored figures. Text the font cannot draw is replaced with a question mark rather than failing the download. */
export async function createPayslipPdf(p: PayslipView, fontBytes: Uint8Array): Promise<Uint8Array> {
  const pdf = await PDFDocument.create();
  pdf.registerFontkit(fontkit);
  const font = await pdf.embedFont(fontBytes, { subset: true });
  const supported = new Set(font.getCharacterSet());
  const clean = (text: string) => [...text.replace(/[\r\n\t]+/g, " ")].map((c) => (supported.has(c.codePointAt(0)!) ? c : "?")).join("");
  const ink = rgb(0.1, 0.11, 0.14), muted = rgb(0.4, 0.43, 0.48), line = rgb(0.84, 0.85, 0.88), accent = rgb(0.39, 0.36, 0.87), tint = rgb(0.95, 0.94, 0.99);
  const page = pdf.addPage([W, H]);
  let y = H - M;
  const text = (s: string, x: number, size = 9, color = ink, align: "left" | "right" = "left", maxWidth = 0) => {
    let t = clean(s);
    if (maxWidth) while (t.length > 1 && font.widthOfTextAtSize(t, size) > maxWidth) t = t.slice(0, -1);
    const width = font.widthOfTextAtSize(t, size);
    page.drawText(t, { x: align === "right" ? x - width : x, y, size, font, color });
  };
  const rule = (gap = 6) => { page.drawLine({ start: { x: M, y: y - gap }, end: { x: W - M, y: y - gap }, thickness: 0.6, color: line }); };
  const row = (left: string, right: string, opts: { sub?: string; bold?: boolean; mid?: string } = {}) => {
    text(left, M, 9.5, ink, "left", 300); if (opts.mid) text(opts.mid, 410, 8.5, muted, "right"); text(right, W - M, 9.5, ink, "right");
    if (opts.sub) { y -= 11; text(opts.sub, M, 7.5, muted, "left", 360); }
    y -= 16;
  };
  const heading = (label: string) => { y -= 6; page.drawRectangle({ x: M, y: y - 5, width: W - 2 * M, height: 18, color: tint }); text(label.toUpperCase(), M + 8, 8, accent); y -= 24; };

  page.drawRectangle({ x: 0, y: H - 6, width: W, height: 6, color: accent });
  text(p.employerName, M, 14); y -= 14;
  if (p.employerAddress) for (const part of p.employerAddress.split(/[\r\n,]+/).map((s) => s.trim()).filter(Boolean).slice(0, 4)) { text(part, M, 8.5, muted); y -= 11; }
  text("PAYSLIP", W - M, 18, accent, "right"); 
  y -= 18;
  text(`${p.status === "published" ? "" : "DRAFT · "}Reference ${p.reference}`, W - M, 8.5, muted, "right");
  y -= 22; rule(0); y -= 16;

  const col2 = 310;
  const pair = (l1: string, v1: string, l2: string, v2: string) => { text(l1, M, 8, muted); text(l2, col2, 8, muted); y -= 12; text(v1, M, 10.5, ink, "left", 240); text(v2, col2, 10.5, ink, "left", 230); y -= 20; };
  pair("Employee", p.employeeName, "Pay date", longDate(p.payDate));
  pair("Employee number", p.employeeNumber, "Pay period", `${longDate(p.periodStart)} to ${longDate(p.periodEnd)}`);
  pair("National Insurance number", p.niNumber ?? "Not shown", "Tax code", p.taxCode ?? "Not provided");
  pair("Employer PAYE reference", p.payeReference ?? "Not set", "Tax year", p.taxYear);

  heading("Payments");
  const pays = p.elements.filter((e) => e.kind === "pay");
  for (const e of pays) row(e.label, gbp(e.amountPence), { mid: e.minutes ? `${formatHours(e.minutes)} h × ${gbp(e.ratePence ?? 0)}${e.multiplierPercent && e.multiplierPercent !== 100 ? ` × ${e.multiplierPercent / 100}` : ""}` : undefined });
  if (!pays.length) row("No pay elements", gbp(0));
  rule(0); y -= 14; text("Gross pay", M, 10.5); text(gbp(p.grossPence), W - M, 10.5, ink, "right"); y -= 18;

  heading("Deductions");
  const agreed = p.elements.filter((e) => e.kind === "deduction");
  for (const d of p.providerDeductions) row(d.label, `-${gbp(d.amountPence)}`);
  for (const e of agreed) row(e.label, `-${gbp(e.amountPence)}`);
  if (!p.providerDeductions.length && !agreed.length) row("No deductions", gbp(0));
  const totalDeductions = p.providerDeductionPence + p.agreedDeductionPence;
  rule(0); y -= 14; text("Total deductions", M, 10.5); text(`-${gbp(totalDeductions)}`, W - M, 10.5, ink, "right"); y -= 18;

  const repaid = p.elements.filter((e) => e.kind === "reimbursement");
  if (repaid.length) { heading("Expenses repaid"); for (const e of repaid) row(e.label, gbp(e.amountPence)); y -= 6; }

  y -= 6;
  page.drawRectangle({ x: M, y: y - 10, width: W - 2 * M, height: 30, color: accent });
  text("NET PAY", M + 10, 11, rgb(1, 1, 1)); text(p.netPence === null ? "Awaiting payroll provider" : gbp(p.netPence), W - M - 10, 13, rgb(1, 1, 1), "right"); y -= 38;

  const ytd = p.yearToDate;
  const ytdRows: [string, number | undefined][] = [["Gross pay (provider)", ytd.providerGrossPence], ["Income tax (provider)", ytd.providerTaxPence], ["National Insurance (provider)", ytd.providerNiPence], ["Employee pension (provider)", ytd.providerPensionPence], ["Gross pay in Vardren pay runs", ytd.vardrenGrossPence]];
  if (ytdRows.some(([, v]) => v !== undefined)) { heading(`Year to date, tax year ${p.taxYear}`); for (const [label, v] of ytdRows) if (v !== undefined) row(label, gbp(v)); }

  y = Math.min(y, 120) < 80 ? 80 : y;
  page.drawLine({ start: { x: M, y: 72 }, end: { x: W - M, y: 72 }, thickness: 0.6, color: line });
  const notes = [
    "Income tax, National Insurance, pension, student loan and other deductions listed above, net pay and the year-to-date figures marked (provider) were calculated by your payroll provider and imported into Vardren.",
    `Hours and gross pay were calculated by Vardren from approved timesheets. Pay run ${p.runReference}.${p.accountsOfficeReference ? ` Accounts Office reference ${p.accountsOfficeReference}.` : ""} Keep this payslip for your records.`,
  ];
  let fy = 60;
  for (const note of notes) {
    let current = "";
    for (const word of clean(note).split(" ")) {
      if (current && font.widthOfTextAtSize(`${current} ${word}`, 7) > W - 2 * M) { page.drawText(current, { x: M, y: fy, size: 7, font, color: muted }); fy -= 9; current = word; } else current = current ? `${current} ${word}` : word;
    }
    if (current) { page.drawText(current, { x: M, y: fy, size: 7, font, color: muted }); fy -= 9; }
  }
  pdf.setTitle(`Payslip ${p.reference}`); pdf.setSubject(`Payslip for ${p.periodStart} to ${p.periodEnd}`); pdf.setCreator("Vardren");
  return pdf.save();
}
