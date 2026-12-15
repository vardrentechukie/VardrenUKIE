/**
 * Vardren email templates. Pure functions: no network, no environment, so they can be previewed and tested.
 *
 * Rules every template follows:
 *  - Emails never carry record content (no incident text, no statement text, no medical or HR detail).
 *    They say that something needs attention and give a private link, or state a decision the person already owns.
 *  - Every value is escaped. Links are only ever https (or http for local development).
 *  - Layout is table based with inline styles so it holds up in Outlook, Gmail and Apple Mail.
 */

export type Brand = {
  organizationName: string; origin: string | null;
  /** The company's own logo, as a path on this site (/api/brand/asset?...) or an absolute https address. */
  logoUrl?: string | null;
  /** The company's primary colour (#rrggbb). Status colours stay fixed so a warning always looks like one. */
  primary?: string | null;
  /** Extra footer text the company chose (professional plans and above). */
  footer?: string | null;
  /** False only where the plan allows removing "Powered by Vardren". */
  poweredBy?: boolean;
  /** Emails from Vardren itself (website enquiries): Vardren's own logo at the top and no "Powered by" line. */
  platform?: boolean;
};
export type Rendered = { subject: string; html: string; text: string };
type Tone = "default" | "success" | "warning" | "critical";
type Spec = {
  subject: string;
  preheader: string;
  title: string;
  body: string[];
  details?: [string, string][];
  cta?: { label: string; url: string };
  note?: string[];
  tone?: Tone;
  /** Shown instead of a button, for things like one-time codes. */
  code?: string;
  /** Smaller, tighter code text for long values such as a temporary password. */
  codeCompact?: boolean;
};

const PRIMARY = "#635BDF";
const INK = "#19191D";
const MUTED = "#6b7280";
const TONES: Record<Tone, string> = { default: PRIMARY, success: "#12805C", warning: "#B45309", critical: "#C0262D" };

export const escapeHtml = (value: string) => value.replace(/[&<>"']/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[char]!));
const safeUrl = (value: string) => (/^https?:\/\//i.test(value) ? value : "#");
const first = (name: string | null | undefined) => (name ?? "").trim().split(/\s+/)[0] ?? "";
const hello = (name?: string | null) => (first(name) ? `Hi ${first(name)},` : "Hello,");
export const longDate = (value: string | number | Date) => new Date(value).toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "long", year: "numeric", timeZone: "Europe/London" });
const shortDate = (value: string | number | Date) => new Date(value).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "Europe/London" });
const range = (start: string, end?: string | null) => (!end || end === start ? shortDate(start) : `${shortDate(start)} to ${shortDate(end)}`);

/** Wraps a spec in the Vardren layout. */
export function render(spec: Spec, brand: Brand): Rendered {
  const own = brand.primary && /^#[0-9a-fA-F]{6}$/.test(brand.primary) ? brand.primary : PRIMARY;
  const accent = !spec.tone || spec.tone === "default" ? own : TONES[spec.tone];
  const absolute = (value: string | null | undefined) => (!value ? null : /^https?:\/\//i.test(value) ? value : brand.origin && value.startsWith("/") ? brand.origin + value : null);
  const vardrenLogo = brand.origin ? `${brand.origin}/brand/vardren-email-logo.png` : null;
  const companyLogo = brand.platform ? null : absolute(brand.logoUrl);
  const headerImage = brand.platform ? vardrenLogo : companyLogo;
  const heading = headerImage
    ? `<img src="${escapeHtml(headerImage)}" alt="${escapeHtml(brand.platform ? "Vardren" : brand.organizationName)}" style="display:block;border:0;height:auto;width:auto;max-width:${brand.platform ? 150 : 200}px;max-height:${brand.platform ? 60 : 56}px">`
    : `<span style="font-size:22px;font-weight:800;letter-spacing:-.02em;color:${brand.platform ? PRIMARY : INK}">${escapeHtml(brand.platform ? "Vardren" : brand.organizationName)}</span>`;
  const poweredBy = !brand.platform && brand.poweredBy !== false
    ? `<tr><td align="center" style="padding:20px 8px 0;font-size:12px;color:#7b8194">Powered by<br>${vardrenLogo ? `<img src="${escapeHtml(vardrenLogo)}" width="96" alt="Vardren" style="display:inline-block;border:0;height:auto;margin-top:6px">` : `<strong style="color:${PRIMARY}">Vardren</strong>`}</td></tr>`
    : `<tr><td align="center" style="padding:18px 8px 0;font-size:12px;color:#7b8194">${brand.platform ? "Vardren &middot; Security. Connected." : "&nbsp;"}</td></tr>`;
  const custom = brand.footer ? `<p style="margin:0 0 8px;font-size:12px;line-height:1.6;color:${MUTED}">${escapeHtml(brand.footer)}</p>` : "";
  const paragraphs = spec.body.map((line) => `<p style="margin:0 0 14px;font-size:16px;line-height:1.6;color:${INK}">${escapeHtml(line)}</p>`).join("");
  const details = spec.details?.length
    ? `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:6px 0 22px;background:#f5f6fa;border-radius:14px"><tbody>${spec.details
        .map(([label, value], index) => `<tr><td style="padding:${index === 0 ? "14px" : "6px"} 18px ${index === spec.details!.length - 1 ? "14px" : "6px"};font-size:14px;line-height:1.5"><span style="display:block;font-size:12px;color:${MUTED};text-transform:uppercase;letter-spacing:.06em">${escapeHtml(label)}</span><span style="color:${INK};font-weight:600">${escapeHtml(value)}</span></td></tr>`)
        .join("")}</tbody></table>`
    : "";
  const code = spec.code
    ? `<p style="margin:6px 0 22px;text-align:center"><span style="display:inline-block;background:#f5f6fa;border-radius:14px;padding:14px 26px;font:700 ${spec.codeCompact ? "20px" : "28px"}/1.2 'Courier New',monospace;letter-spacing:${spec.codeCompact ? ".06em" : ".28em"};word-break:break-all;color:${INK}">${escapeHtml(spec.code)}</span></p>`
    : "";
  const button = spec.cta
    ? `<table role="presentation" cellpadding="0" cellspacing="0" style="margin:8px 0 22px"><tbody><tr><td style="border-radius:999px;background:${accent}"><a href="${escapeHtml(safeUrl(spec.cta.url))}" style="display:inline-block;padding:14px 28px;border-radius:999px;background:${accent};color:#ffffff;font-size:15px;font-weight:700;text-decoration:none">${escapeHtml(spec.cta.label)}</a></td></tr></tbody></table>
<p style="margin:0 0 18px;font-size:12px;line-height:1.6;color:${MUTED}">If the button does not work, copy this link into your browser:<br><span style="word-break:break-all;color:${accent}">${escapeHtml(safeUrl(spec.cta.url))}</span></p>`
    : "";
  const notes = (spec.note ?? []).map((line) => `<p style="margin:0 0 8px;font-size:13px;line-height:1.6;color:${MUTED}">${escapeHtml(line)}</p>`).join("");
  const html = `<!doctype html>
<html lang="en-GB"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light"><title>${escapeHtml(spec.subject)}</title></head>
<body style="margin:0;padding:0;background:#e8ebf2;-webkit-text-size-adjust:100%">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;color:transparent">${escapeHtml(spec.preheader)}&#8199;&#847;&#8199;&#847;&#8199;&#847;</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#e8ebf2"><tbody><tr><td align="center" style="padding:28px 14px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;font-family:Arial,Helvetica,sans-serif"><tbody>
<tr><td style="padding:0 6px 18px" align="left">${heading}</td></tr>
<tr><td style="background:#ffffff;border-radius:24px;overflow:hidden;box-shadow:0 6px 24px rgba(60,72,120,.10)">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tbody>
<tr><td style="height:6px;background:${accent};font-size:0;line-height:0">&nbsp;</td></tr>
<tr><td style="padding:34px 34px 14px">
${companyLogo ? "" : `<p style="margin:0 0 6px;font-size:12px;font-weight:700;letter-spacing:.08em;text-transform:uppercase;color:${accent}">${escapeHtml(brand.organizationName)}</p>`}
<h1 style="margin:0 0 18px;font-size:26px;line-height:1.25;letter-spacing:-.02em;color:${INK}">${escapeHtml(spec.title)}</h1>
${paragraphs}${details}${code}${button}${notes}
</td></tr>
<tr><td style="padding:0 34px 28px"><table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tbody><tr><td style="border-top:1px solid #e6e8f0;padding-top:16px;font-size:12px;line-height:1.6;color:${MUTED}">${custom}This message was sent by ${escapeHtml(brand.organizationName)}. Emails never contain the details of incidents, statements or personal records. Sign in to see those.</td></tr></tbody></table></td></tr>
</tbody></table></td></tr>
${poweredBy}
</tbody></table></td></tr></tbody></table></body></html>`;
  const lines = [brand.organizationName.toUpperCase(), "", spec.title, "", ...spec.body, ""];
  if (spec.details?.length) lines.push(...spec.details.map(([label, value]) => `${label}: ${value}`), "");
  if (spec.code) lines.push(`Code: ${spec.code}`, "");
  if (spec.cta) lines.push(`${spec.cta.label}: ${safeUrl(spec.cta.url)}`, "");
  if (spec.note?.length) lines.push(...spec.note, "");
  if (brand.footer) lines.push(brand.footer);
  lines.push("Emails never contain the details of incidents, statements or personal records." + (!brand.platform && brand.poweredBy !== false ? " Powered by Vardren." : ""));
  return { subject: spec.subject, html, text: lines.join("\n") };
}

const url = (value: string) => value;

/** Every email the platform sends. Each takes plain data and returns a spec; `renderTemplate` adds the layout. */
export const templates = {
  // ---- Accounts and access ----------------------------------------------------------------------------------
  invitation: (d: { name?: string | null; inviter?: string | null; role?: string | null; url: string; expires: string | number }): Spec => ({
    subject: "You have been invited to Vardren", preheader: "Set up your account and choose your own password.", title: "You are invited",
    body: [hello(d.name), `${d.inviter ? `${d.inviter} has invited you` : "You have been invited"} to join on Vardren. Set up your account and choose your own password. Nobody else will ever see it.`],
    details: d.role ? [["Your role", d.role]] : undefined, cta: { label: "Accept invitation", url: url(d.url) },
    note: [`This private link expires on ${longDate(d.expires)}. If you were not expecting it, ignore this email.`] }),
  accountReady: (d: { name?: string | null; url: string }): Spec => ({
    subject: "Your Vardren account is ready", preheader: "Sign in to see your shifts, leave and tasks.", title: "Your account is ready",
    body: [hello(d.name), "Your employee record is now linked to your Vardren account. You can see your shifts, request leave, book training and complete your tasks in one place."], cta: { label: "Open Vardren", url: url(d.url) }, tone: "success" }),
  accountCredentials: (d: { name?: string | null; email: string; password: string; url: string; expires: string | number; reset?: boolean }): Spec => ({
    subject: d.reset ? "Your new Vardren temporary password" : "Your Vardren sign-in details", preheader: "Sign in, then choose your own password.", title: d.reset ? "Your password has been reset" : "Your account has been created",
    body: [hello(d.name), d.reset ? "Your HR team has issued you a new temporary password for Vardren." : "Your HR team has created your Vardren account. You can use it to see your shifts, request leave and complete your tasks.", "Sign in with the email address and temporary password below. You will be asked to choose your own password straight away."],
    details: [["Sign-in email", d.email]], code: d.password, codeCompact: true, cta: { label: "Sign in to Vardren", url: url(d.url) },
    note: [`This temporary password works until ${longDate(d.expires)}. After that, ask HR to issue a new one.`, "Do not share it or forward this email. Nobody from your company or Vardren will ask you for it."], tone: "warning" }),
  passwordChanged: (d: { name?: string | null; when: string | number; url: string }): Spec => ({
    subject: "Your Vardren password was changed", preheader: "If this was not you, secure your account now.", title: "Password changed",
    body: [hello(d.name), `The password for your Vardren account was changed on ${longDate(d.when)}.`, "If you made this change, you do not need to do anything. If you did not, reset your password straight away and tell your administrator."],
    cta: { label: "Review account security", url: url(d.url) }, tone: "warning" }),
  newDevice: (d: { name?: string | null; device: string; when: string | number; url: string }): Spec => ({
    subject: "New sign-in to your Vardren account", preheader: "Check that this was you.", title: "New sign-in",
    body: [hello(d.name), "Your account was signed in to from a device we have not seen before."], details: [["Device", d.device], ["Time", new Date(d.when).toLocaleString("en-GB", { timeZone: "Europe/London", dateStyle: "long", timeStyle: "short" })]],
    cta: { label: "This was not me", url: url(d.url) }, note: ["If it was you, no action is needed."], tone: "warning" }),
  recoveryCode: (d: { name?: string | null; code: string; minutes: number }): Spec => ({
    subject: "Your Vardren recovery code", preheader: "Use this code to recover your account.", title: "Account recovery",
    body: [hello(d.name), `Enter this code to recover your account. It works once and expires in ${d.minutes} minutes.`], code: d.code, note: ["Vardren staff will never ask you for this code."], tone: "warning" }),

  // ---- Statements and evidence ------------------------------------------------------------------------------
  statementReview: (d: { name?: string | null; reference: string; url: string; expires: string | number }): Spec => ({
    subject: `Please review your statement (${d.reference})`, preheader: "Read it carefully, then sign or ask for a correction.", title: "Please review your statement",
    body: [hello(d.name), "You gave a statement and it is ready for you to read. If it is accurate, sign it. If anything is wrong, request a correction. You do not need an account."],
    details: [["Reference", d.reference]], cta: { label: "Review your statement", url: url(d.url) }, note: [`This private link expires on ${longDate(d.expires)}. Do not forward it.`] }),
  statementSigned: (d: { reference: string; signer: string; url: string }): Spec => ({
    subject: `Statement ${d.reference} has been signed`, preheader: "The witness has approved their statement.", title: "Statement signed",
    body: ["A witness has read and signed their statement."], details: [["Reference", d.reference], ["Signed by", d.signer]], cta: { label: "Open the record", url: url(d.url) }, tone: "success" }),
  statementCorrection: (d: { reference: string; url: string }): Spec => ({
    subject: `Correction requested on statement ${d.reference}`, preheader: "A witness has asked for a change.", title: "Correction requested",
    body: ["A witness has asked for a correction to their statement. Review the request and update the statement."], details: [["Reference", d.reference]], cta: { label: "Review the request", url: url(d.url) }, tone: "warning" }),

  // ---- HR ---------------------------------------------------------------------------------------------------
  leaveRequested: (d: { manager?: string | null; employee: string; leaveType: string; start: string; end?: string | null; days?: number | null; url: string }): Spec => ({
    subject: `Leave request from ${d.employee}`, preheader: "Waiting for your decision.", title: "Leave request to approve",
    body: [hello(d.manager), `${d.employee} has asked for leave and is waiting for your decision.`],
    details: [["Type", d.leaveType], ["Dates", range(d.start, d.end)], ...(d.days ? ([["Days", String(d.days)]] as [string, string][]) : [])], cta: { label: "Review request", url: url(d.url) } }),
  leaveDecision: (d: { name?: string | null; leaveType: string; start: string; end?: string | null; decision: "approved" | "declined"; reason?: string | null; url: string }): Spec => ({
    subject: `Your leave has been ${d.decision}`, preheader: `${d.leaveType}, ${range(d.start, d.end)}`, title: d.decision === "approved" ? "Leave approved" : "Leave declined",
    body: [hello(d.name), d.decision === "approved" ? "Your leave request has been approved. Enjoy the time off." : "Your leave request has not been approved this time."],
    details: [["Type", d.leaveType], ["Dates", range(d.start, d.end)], ...(d.reason ? ([["Note", d.reason]] as [string, string][]) : [])], cta: { label: "View my leave", url: url(d.url) }, tone: d.decision === "approved" ? "success" : "warning" }),
  onboardingTasks: (d: { name?: string | null; remaining: number; startDate?: string | null; url: string }): Spec => ({
    subject: "Welcome to the team: finish your onboarding", preheader: `${d.remaining} step${d.remaining === 1 ? "" : "s"} left before your first day.`, title: "Welcome aboard",
    body: [hello(d.name), `We are glad you are joining. There ${d.remaining === 1 ? "is 1 step" : `are ${d.remaining} steps`} left to complete before you start: your details, documents and licences.`],
    details: d.startDate ? [["Start date", longDate(d.startDate)]] : undefined, cta: { label: "Continue onboarding", url: url(d.url) } }),
  documentToSign: (d: { name?: string | null; title: string; due?: string | null; url: string }): Spec => ({
    subject: `Please read and sign: ${d.title}`, preheader: "A document needs your acknowledgement.", title: "A document needs your signature",
    body: [hello(d.name), "Please read the document and confirm that you have understood it."], details: [["Document", d.title], ...(d.due ? ([["Due", longDate(d.due)]] as [string, string][]) : [])], cta: { label: "Read and sign", url: url(d.url) } }),
  qualificationExpiring: (d: { name?: string | null; item: string; expires: string; days: number; url: string }): Spec => ({
    subject: `${d.item} expires in ${d.days} days`, preheader: "Renew it before it lapses so you can stay on the roster.", title: "Renew before it expires",
    body: [hello(d.name), `Your ${d.item} is due to expire. You cannot be rostered to work that needs it once it has lapsed.`], details: [["Item", d.item], ["Expires", longDate(d.expires)]], cta: { label: "Upload the renewed document", url: url(d.url) }, tone: d.days <= 14 ? "critical" : "warning" }),
  trainingBooked: (d: { name?: string | null; course: string; date: string; location?: string | null; url: string }): Spec => ({
    subject: `Training booked: ${d.course}`, preheader: longDate(d.date), title: "Training booked",
    body: [hello(d.name), "You have been booked on training."], details: [["Course", d.course], ["Date", longDate(d.date)], ...(d.location ? ([["Where", d.location]] as [string, string][]) : [])], cta: { label: "View details", url: url(d.url) } }),

  // ---- Workforce --------------------------------------------------------------------------------------------
  shiftAssigned: (d: { name?: string | null; site: string; date: string; start: string; end: string; role?: string | null; url: string }): Spec => ({
    subject: `New shift: ${shortDate(d.date)} at ${d.site}`, preheader: `${d.start} to ${d.end}`, title: "You have a new shift",
    body: [hello(d.name), "You have been assigned a shift. Please confirm that you can work it."], details: [["Site", d.site], ["Date", longDate(d.date)], ["Time", `${d.start} to ${d.end}`], ...(d.role ? ([["Role", d.role]] as [string, string][]) : [])], cta: { label: "Confirm shift", url: url(d.url) } }),
  shiftChanged: (d: { name?: string | null; site: string; date: string; start: string; end: string; change: "changed" | "cancelled"; url: string }): Spec => ({
    subject: `Shift ${d.change}: ${shortDate(d.date)} at ${d.site}`, preheader: d.change === "cancelled" ? "You no longer need to work this shift." : "The time or place has changed.", title: d.change === "cancelled" ? "Shift cancelled" : "Shift changed",
    body: [hello(d.name), d.change === "cancelled" ? "This shift has been cancelled. You do not need to attend." : "A shift you were assigned has changed. Check the new details."], details: [["Site", d.site], ["Date", longDate(d.date)], ["Time", `${d.start} to ${d.end}`]], cta: { label: "View my shifts", url: url(d.url) }, tone: "warning" }),
  openShifts: (d: { name?: string | null; count: number; url: string }): Spec => ({
    subject: `${d.count} open shift${d.count === 1 ? "" : "s"} you can pick up`, preheader: "First to confirm gets the shift.", title: "Shifts available",
    body: [hello(d.name), `There ${d.count === 1 ? "is 1 open shift" : `are ${d.count} open shifts`} that match your licence and availability.`], cta: { label: "See open shifts", url: url(d.url) } }),
  timesheetDecision: (d: { name?: string | null; period: string; decision: "approved" | "returned"; note?: string | null; url: string }): Spec => ({
    subject: `Your timesheet was ${d.decision}`, preheader: d.period, title: d.decision === "approved" ? "Timesheet approved" : "Timesheet returned",
    body: [hello(d.name), d.decision === "approved" ? "Your timesheet has been approved and will go to payroll." : "Your timesheet has been returned. Please check the note, correct it and submit it again."],
    details: [["Period", d.period], ...(d.note ? ([["Note", d.note]] as [string, string][]) : [])], cta: { label: "Open timesheet", url: url(d.url) }, tone: d.decision === "approved" ? "success" : "warning" }),
  payslipReady: (d: { name?: string | null; period: string; url: string }): Spec => ({
    subject: "Your payslip is ready", preheader: d.period, title: "Payslip ready",
    body: [hello(d.name), "Your payslip is available. For your privacy the amounts are not shown in this email."], details: [["Pay period", d.period]], cta: { label: "View payslip", url: url(d.url) }, tone: "success" }),

  // ---- Operations -------------------------------------------------------------------------------------------
  approvalWaiting: (d: { name?: string | null; label: string; count: number; url: string }): Spec => ({
    subject: `${d.count} ${d.label} waiting for you`, preheader: "Decisions are held up until you act.", title: "Waiting for your decision",
    body: [hello(d.name), `${d.count} ${d.label.toLowerCase()} ${d.count === 1 ? "is" : "are"} waiting for you.`], cta: { label: "Open my tasks", url: url(d.url) } }),
  incidentEscalation: (d: { name?: string | null; site: string; level: string; url: string }): Spec => ({
    subject: `Incident escalated at ${d.site}`, preheader: "Sign in to see the details.", title: "An incident needs attention",
    body: [hello(d.name), "An incident has been escalated to you. The details are not included in this email. Sign in to read and respond."], details: [["Site", d.site], ["Level", d.level]], cta: { label: "Open incident", url: url(d.url) }, tone: "critical" }),
  weeklyDigest: (d: { name?: string | null; lines: string[]; url: string }): Spec => ({
    subject: "Your week in Vardren", preheader: "What is coming up and what needs you.", title: "Your week ahead",
    body: [hello(d.name), ...d.lines], cta: { label: "Open Vardren", url: url(d.url) } }),

  // ---- Recruitment ------------------------------------------------------------------------------------------
  applicationReceived: (d: { name?: string | null; role: string; company: string }): Spec => ({
    subject: `We have received your application for ${d.role}`, preheader: "Thanks for applying.", title: "Application received",
    body: [hello(d.name), `Thank you for applying for ${d.role} at ${d.company}. We have received your application and will be in touch if we would like to take it further.`], tone: "success" }),
  interviewInvite: (d: { name?: string | null; role: string; when: string | number; where: string; url?: string }): Spec => ({
    subject: `Interview invitation: ${d.role}`, preheader: longDate(d.when), title: "You are invited to interview",
    body: [hello(d.name), `We would like to meet you about the ${d.role} role.`], details: [["When", new Date(d.when).toLocaleString("en-GB", { timeZone: "Europe/London", dateStyle: "full", timeStyle: "short" })], ["Where", d.where]],
    cta: d.url ? { label: "Confirm or suggest another time", url: url(d.url) } : undefined }),
  offerExtended: (d: { name?: string | null; role: string; company: string; url: string; expires?: string | null }): Spec => ({
    subject: `Your offer from ${d.company}`, preheader: d.role, title: "We would like to offer you the role",
    body: [hello(d.name), `${d.company} would like to offer you the position of ${d.role}. Your offer letter is ready to read.`], cta: { label: "View your offer", url: url(d.url) }, note: d.expires ? [`Please reply by ${longDate(d.expires)}.`] : undefined, tone: "success" }),

  // ---- Website and platform ---------------------------------------------------------------------------------
  demoRequestReceived: (d: { name?: string | null; company: string }): Spec => ({
    subject: "Thanks for your interest in Vardren", preheader: "We will be in touch to arrange your demo.", title: "We have your request",
    body: [hello(d.name), `Thank you for asking about Vardren for ${d.company}. A member of the team will contact you to arrange a demonstration.`], tone: "success" }),
  demoRequestInternal: (d: { name: string; email: string; company: string; role?: string | null; size?: string | null; message?: string | null }): Spec => ({
    subject: `New demo request: ${d.company}`, preheader: `${d.name} at ${d.company}`, title: "New demo request",
    body: ["Someone has asked for a demonstration through the website."], details: [["Name", d.name], ["Email", d.email], ["Company", d.company], ...(d.role ? ([["Role", d.role]] as [string, string][]) : []), ...(d.size ? ([["Officers", d.size]] as [string, string][]) : []), ...(d.message ? ([["Message", d.message]] as [string, string][]) : [])] }),
  companyWelcome: (d: { name?: string | null; company: string; url: string; expires?: string | number }): Spec => ({
    subject: `Welcome to Vardren, ${d.company}`, preheader: "Your company workspace is ready.", title: `${d.company} is set up`,
    body: [hello(d.name), "Your company workspace is ready. Sign in to add your sites, invite your team and choose which applications to switch on."], cta: { label: "Open your workspace", url: url(d.url) },
    note: d.expires ? [`This private link expires on ${longDate(d.expires)}.`] : undefined, tone: "success" }),
  companySuspended: (d: { name?: string | null; company: string; reason?: string | null; contact: string }): Spec => ({
    subject: `Access to ${d.company} has been paused`, preheader: "Contact us to restore access.", title: "Access paused",
    body: [hello(d.name), `Access to the ${d.company} workspace has been paused. Your data is safe and has not been deleted.`, ...(d.reason ? [d.reason] : []), `To restore access, contact ${d.contact}.`], tone: "critical" }),
  companyReinstated: (d: { name?: string | null; company: string; url: string }): Spec => ({
    subject: `Access to ${d.company} has been restored`, preheader: "You can sign in again.", title: "Access restored",
    body: [hello(d.name), `The ${d.company} workspace is active again. You can sign in as normal.`], cta: { label: "Sign in", url: url(d.url) }, tone: "success" }),
  supportAccess: (d: { name?: string | null; company: string; minutes: number; reason: string }): Spec => ({
    subject: "Vardren support has been given temporary access", preheader: `Access lasts ${d.minutes} minutes.`, title: "Support access granted",
    body: [hello(d.name), `A Vardren support engineer has been given temporary access to ${d.company} to help with a request. Everything they do is recorded in your audit log.`], details: [["Reason", d.reason], ["Lasts", `${d.minutes} minutes`]], tone: "warning" }),
} satisfies Record<string, (data: never) => Spec>;

export type TemplateId = keyof typeof templates;
export type TemplateData<K extends TemplateId> = Parameters<(typeof templates)[K]>[0];

export function renderTemplate<K extends TemplateId>(id: K, data: TemplateData<K>, brand: Brand): Rendered {
  return render((templates[id] as (input: TemplateData<K>) => Spec)(data), brand);
}
