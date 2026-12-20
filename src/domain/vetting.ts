/**
 * Vetting rules: which checks a case needs, what state a case or check may move to, and whether a case can be approved.
 * Pure and deterministic. The server and the database both enforce the same rules; nothing here is decided by AI.
 * UK only for v1. The checks follow the shape of BS 7858 screening (identity, right to work, five-year history with gaps explained,
 * references, criminal record check, SIA licence) and are configurable per company. Vardren makes no claim of certification.
 */
export const checkTypes = ["identity", "right-to-work", "address-history", "employment-history", "references", "criminal-record", "sia-licence", "credit", "other"] as const;
export type CheckType = (typeof checkTypes)[number];
export const caseStatuses = ["invited", "in-progress", "submitted", "in-review", "referred", "approved", "rejected", "withdrawn"] as const;
export type CaseStatus = (typeof caseStatuses)[number];
export const checkStatuses = ["not-started", "in-progress", "submitted", "in-review", "passed", "failed", "referred", "waived"] as const;
export type CheckStatus = (typeof checkStatuses)[number];

export type CheckTemplate = { checkType: CheckType; label: string; instructions: string; required: boolean; active: boolean; slots: number };

/** Default checks for a UK security company. A company can switch checks off, make them optional, or change the wording. */
export const defaultTemplates: CheckTemplate[] = [
  { checkType: "identity", label: "Proof of identity", instructions: "A current passport or photo driving licence, and a recent proof of address.", required: true, active: true, slots: 1 },
  { checkType: "right-to-work", label: "Right to work in the UK", instructions: "A passport, birth certificate with National Insurance proof, biometric residence permit, or a Home Office share code.", required: true, active: true, slots: 1 },
  { checkType: "address-history", label: "Address history", instructions: "Every address for the last five years, with dates. Upload proof for your current address.", required: true, active: true, slots: 1 },
  { checkType: "employment-history", label: "Employment and education history (5 years)", instructions: "Everything you have done in the last five years: work, study, self-employment and unemployment. Any gap of 31 days or more must be explained.", required: true, active: true, slots: 1 },
  { checkType: "references", label: "References", instructions: "Referees who can cover your last five years. They must not be family members.", required: true, active: true, slots: 2 },
  { checkType: "criminal-record", label: "Criminal record check (DBS or Basic Disclosure)", instructions: "Upload your certificate, or give the details of an update-service subscription.", required: true, active: true, slots: 1 },
  { checkType: "sia-licence", label: "SIA licence", instructions: "Your SIA licence number and expiry date, with a photo of the front of the licence.", required: true, active: true, slots: 1 },
  { checkType: "credit", label: "Credit check", instructions: "Only where the role calls for it.", required: false, active: false, slots: 1 },
  { checkType: "other", label: "Other document", instructions: "Anything else your employer has asked for.", required: false, active: false, slots: 1 },
];

/** Merge a company's saved checks over the defaults. A saved row replaces the default of the same type. */
export function effectiveTemplates(saved: Partial<CheckTemplate>[]): CheckTemplate[] {
  return defaultTemplates.map((base) => {
    const override = saved.find((row) => row.checkType === base.checkType);
    return override ? { ...base, ...Object.fromEntries(Object.entries(override).filter(([, value]) => value !== undefined)) } as CheckTemplate : base;
  });
}

export type PlannedCheck = { checkType: CheckType; slot: number; label: string; required: boolean };
/** The checks a new case starts with: one per active template, one row per slot (for example two referees). */
export function planChecks(templates: CheckTemplate[]): PlannedCheck[] {
  const planned: PlannedCheck[] = [];
  for (const template of templates.filter((item) => item.active)) {
    for (let slot = 1; slot <= Math.max(1, Math.min(5, template.slots)); slot += 1) {
      planned.push({ checkType: template.checkType, slot, label: template.slots > 1 ? `${template.label} ${slot}` : template.label, required: template.required });
    }
  }
  return planned;
}

const caseMoves: Record<CaseStatus, CaseStatus[]> = {
  invited: ["in-progress", "withdrawn"],
  "in-progress": ["submitted", "withdrawn"],
  submitted: ["in-review", "in-progress", "withdrawn"],
  "in-review": ["referred", "approved", "rejected", "in-progress", "withdrawn"],
  referred: ["in-review", "approved", "rejected", "withdrawn"],
  approved: [], rejected: [], withdrawn: [],
};
export const caseIsOpen = (status: CaseStatus) => caseMoves[status].length > 0;
export const canMoveCase = (from: CaseStatus, to: CaseStatus) => caseMoves[from].includes(to);

const checkMoves: Record<CheckStatus, CheckStatus[]> = {
  "not-started": ["in-progress", "submitted"],
  "in-progress": ["submitted"],
  submitted: ["in-review", "passed", "failed", "referred", "waived", "in-progress"],
  "in-review": ["passed", "failed", "referred", "waived", "in-progress"],
  referred: ["passed", "failed", "waived", "in-review"],
  failed: ["in-review"],
  passed: ["in-review"],
  waived: ["in-review"],
};
export const canMoveCheck = (from: CheckStatus, to: CheckStatus) => checkMoves[from].includes(to);
/** The applicant may only touch a check that has not been decided. */
export const applicantMayEdit = (caseStatus: CaseStatus, checkStatus: CheckStatus) => (caseStatus === "invited" || caseStatus === "in-progress") && ["not-started", "in-progress", "submitted"].includes(checkStatus);

export type CheckState = { checkType: CheckType; slot: number; label: string; required: boolean; status: CheckStatus; hasDocument: boolean; declared: boolean };

/** What stops the applicant submitting: every required check needs a declaration and, where the check calls for it, a document. */
const needsDocument: Record<CheckType, boolean> = { identity: true, "right-to-work": true, "address-history": false, "employment-history": false, references: false, "criminal-record": true, "sia-licence": true, credit: false, other: true };
const needsDeclaration: Record<CheckType, boolean> = { identity: false, "right-to-work": false, "address-history": true, "employment-history": true, references: true, "criminal-record": false, "sia-licence": true, credit: true, other: false };
export function submissionBlockers(checks: CheckState[]): string[] {
  const out: string[] = [];
  for (const check of checks.filter((item) => item.required)) {
    if (needsDocument[check.checkType] && !check.hasDocument) out.push(`${check.label}: upload a document.`);
    if (needsDeclaration[check.checkType] && !check.declared) out.push(`${check.label}: complete this section.`);
  }
  return out;
}

/** What stops a vetting officer approving the case. Never overridable: a failed required check blocks approval, and a waiver needs a reason. */
export function approvalBlockers(checks: Pick<CheckState, "label" | "required" | "status">[]): string[] {
  return checks.filter((check) => check.required && check.status !== "passed" && check.status !== "waived").map((check) => `${check.label} is ${check.status.replace("-", " ")}.`);
}

/** Five-year history with gaps. Dates are ISO yyyy-mm-dd; an open-ended entry runs to `today`. Returns the gaps of `minGapDays` or more inside the window. */
export type HistoryEntry = { from: string; to?: string | null };
const DAY = 86_400_000;
const valid = (value: unknown): value is string => typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(Date.parse(`${value}T00:00:00Z`));
const ms = (value: string) => Date.parse(`${value}T00:00:00Z`);
export function historyWindowStart(today: string, years = 5) {
  const d = new Date(`${today}T00:00:00Z`);
  d.setUTCFullYear(d.getUTCFullYear() - years);
  return d.toISOString().slice(0, 10);
}
export function historyGaps(entries: HistoryEntry[], today: string, minGapDays = 31, years = 5): { from: string; to: string; days: number }[] {
  const start = ms(historyWindowStart(today, years));
  const end = ms(today);
  const spans = entries.filter((entry) => valid(entry.from)).map((entry) => ({ from: ms(entry.from), to: entry.to && valid(entry.to) ? ms(entry.to) : end }))
    .filter((span) => span.to >= span.from && span.to >= start && span.from <= end).sort((a, b) => a.from - b.from);
  const gaps: { from: string; to: string; days: number }[] = [];
  let covered = start;
  for (const span of spans) {
    if (span.from - covered > minGapDays * DAY) gaps.push(gap(covered, span.from));
    covered = Math.max(covered, span.to);
  }
  if (end - covered > minGapDays * DAY) gaps.push(gap(covered, end));
  return gaps;
}
function gap(from: number, to: number) { return { from: new Date(from).toISOString().slice(0, 10), to: new Date(to).toISOString().slice(0, 10), days: Math.round((to - from) / DAY) }; }

/** An uploaded vetting file: only these types, 25 MB at most. The server also checks the file's own signature. */
export const vettingFileTypes = ["image/jpeg", "image/png", "image/webp", "application/pdf"] as const;
export const vettingFileMaxBytes = 25 * 1024 * 1024;
export const vettingFileError = (type: string, size: number) =>
  !(vettingFileTypes as readonly string[]).includes(type) ? "Upload a PDF, JPEG, PNG or WebP file." : size < 1 ? "This file is empty." : size > vettingFileMaxBytes ? "Files can be up to 25 MB." : null;
