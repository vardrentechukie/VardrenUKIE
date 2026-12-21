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
  /** The sending organisation's legal name. Shown as context only; the email itself always wears the Vardren identity. */
  organizationName: string; origin: string | null;
  /** Emails from Vardren itself (website enquiries) name no organisation. */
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

import { brand as vardren } from "../config/brand.ts";

const INK = vardren.colours.black;
const PAPER = vardren.colours.white;
const YELLOW = vardren.colours.yellow;
const BORDER = vardren.colours.grey;
const CANVAS = "#F1F1EF";
const MUTED = "#525252";
const PASTEL = vardren.colours.pastel;
const TONES: Record<Tone, { accent: string; background: string; label?: string }> = {
  default: { accent: INK, background: "#F7F7F7" },
  success: { accent: "#12805C", background: PASTEL.mint, label: "Confirmation" },
  warning: { accent: "#B45309", background: PASTEL.peach, label: "Important update" },
  critical: { accent: "#C0262D", background: "#FDE8E8", label: "Priority notice" },
};

type Family = "welcome" | "security" | "workforce" | "people" | "payroll" | "operations" | "recruitment" | "platform";
type Theme = { label: string; hero: string; text: string; detail: string; art: [string, string, string, string] };
const THEMES: Record<Family, Theme> = {
  welcome:     { label: "Getting started",       hero: YELLOW,          text: INK,   detail: "#F8F7E9", art: [INK, PAPER, PASTEL.lavender, INK] },
  security:    { label: "Account security",       hero: INK,             text: PAPER, detail: "#F4F3FC", art: [YELLOW, "#333333", PASTEL.lavender, PAPER] },
  workforce:   { label: "Workforce",              hero: PASTEL.lavender, text: INK,   detail: "#F3F3FC", art: [INK, YELLOW, PAPER, PASTEL.ice] },
  people:      { label: "People & HR",            hero: PASTEL.mint,     text: INK,   detail: "#F0F8F5", art: [INK, PAPER, PASTEL.lavender, PASTEL.ice] },
  payroll:     { label: "Payroll",                hero: PASTEL.peach,    text: INK,   detail: "#FCF5EB", art: [INK, YELLOW, PAPER, PASTEL.lilac] },
  operations:  { label: "Operations & records",  hero: PASTEL.ice,      text: INK,   detail: "#EDF9FA", art: [INK, YELLOW, PASTEL.lavender, PAPER] },
  recruitment: { label: "Recruitment",            hero: PASTEL.lilac,    text: INK,   detail: "#F8F2FB", art: [INK, PAPER, PASTEL.mint, YELLOW] },
  platform:    { label: "Vardren platform",       hero: YELLOW,          text: INK,   detail: "#F8F7E9", art: [INK, PASTEL.lavender, PAPER, INK] },
};
const PRIORITY: Omit<Theme, "label"> = { hero: INK, text: PAPER, detail: "#FFF4F4", art: [YELLOW, "#404040", "#C0262D", PAPER] };

export const escapeHtml = (value: string) => value.replace(/[&<>"']/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[char]!));
const safeUrl = (value: string) => (/^https?:\/\//i.test(value) ? value : "#");
const first = (name: string | null | undefined) => (name ?? "").trim().split(/\s+/)[0] ?? "";
const hello = (name?: string | null) => (first(name) ? `Hi ${first(name)},` : "Hello,");
export const longDate = (value: string | number | Date) => new Date(value).toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "long", year: "numeric", timeZone: "Europe/London" });
export const shortDate = (value: string | number | Date) => new Date(value).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "Europe/London" });
const range = (start: string, end?: string | null) => (!end || end === start ? shortDate(start) : `${shortDate(start)} to ${shortDate(end)}`);

/**
 * Signature email design. Every essential element is text or a solid-colour presentation table:
 * the geometric accent, rounded corners and canvas texture are progressive visual enhancements.
 */
export function render(spec: Spec, brand: Brand, family: Family = "welcome"): Rendered {
  const tone = TONES[spec.tone ?? "default"];
  const theme = spec.tone === "critical" ? { ...THEMES[family], ...PRIORITY } : THEMES[family];
  const logo = brand.origin ? `${brand.origin}${vardren.assets.emailLogo}` : null;
  const heading = logo
    ? `<img src="${escapeHtml(logo)}" alt="${vardren.name}" width="198" height="48" class="email-logo" style="display:block;width:198px;max-width:100%;height:auto;border:0;outline:none;background-color:${PAPER};color:${INK};font-size:24px;font-weight:700">`
    : `<span style="font-size:28px;line-height:1.2;font-weight:800;letter-spacing:-1px;color:${INK}">${vardren.name}</span><span style="color:${INK};background-color:${YELLOW};font-size:28px;font-weight:800">.</span>`;
  const context = brand.platform ? "" : `<p style="margin:0;font-size:12px;line-height:1.35;color:${MUTED};font-weight:700;overflow-wrap:anywhere">${escapeHtml(brand.organizationName)}</p>`;
  const status = tone.label
    ? `<table role="presentation" cellpadding="0" cellspacing="0" style="margin:0 0 12px"><tr><td bgcolor="${tone.background}" style="background-color:${tone.background};border-radius:20px;padding:6px 11px;font-size:12px;line-height:1.4;font-weight:700;color:${INK}"><span style="color:${tone.accent};font-size:15px;line-height:12px">&#9679;</span>&nbsp; ${tone.label}</td></tr></table>`
    : "";
  // Solid-colour geometric motifs echo the interlocking V and pastel tiles of the website.
  // No additional image request, font, script or background asset is needed to see the artwork.
  const tile = (colour: string, radius: string) => `<td class="art-tile" width="45" height="45" bgcolor="${colour}" style="width:45px;height:45px;background-color:${colour};border-radius:${radius};font-size:0;line-height:0">&nbsp;</td>`;
  const artwork = `<table role="presentation" class="art-grid" aria-hidden="true" width="96" cellpadding="0" cellspacing="0" style="width:96px;table-layout:fixed"><tr>${tile(theme.art[0], "24px 24px 4px 24px")}<td class="art-gap" width="6" style="font-size:0">&nbsp;</td>${tile(theme.art[1], "24px 24px 24px 4px")}</tr><tr><td class="art-gap-row" colspan="3" height="6" style="font-size:0;line-height:0">&nbsp;</td></tr><tr>${tile(theme.art[2], "24px 4px 24px 24px")}<td class="art-gap" width="6" style="font-size:0">&nbsp;</td>${tile(theme.art[3], "4px 24px 24px 24px")}</tr></table>`;
  const paragraphs = spec.body.map((line) => `<p style="margin:0 0 17px;font-size:16px;line-height:1.7;color:${INK};overflow-wrap:anywhere">${escapeHtml(line)}</p>`).join("");
  const details = spec.details?.length
    ? `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" bgcolor="${theme.detail}" style="width:100%;margin:6px 0 26px;background-color:${theme.detail};border-radius:14px;table-layout:fixed"><tbody>${spec.details.map(([label, value], index) => `<tr><td style="padding:16px 20px;${index !== 0 ? `border-top:1px solid ${BORDER};` : ""}font-size:16px;line-height:1.45;word-wrap:break-word;overflow-wrap:anywhere"><p style="margin:0 0 6px;font-size:12px;line-height:1.4;color:${MUTED};font-weight:700">${escapeHtml(label)}</p><p style="margin:0;color:${INK};font-weight:700">${escapeHtml(value)}</p></td></tr>`).join("")}</tbody></table>`
    : "";
  const code = spec.code
    ? `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" bgcolor="${INK}" style="width:100%;margin:6px 0 26px;background-color:${INK};border-radius:14px;table-layout:fixed"><tr><td align="center" style="padding:24px 16px;color:${PAPER}"><p style="margin:0 0 12px;font-size:13px;line-height:1.5;font-weight:700;color:${PAPER}">${spec.codeCompact ? "Temporary password" : "Your code"}</p><p style="margin:0;font-family:'Courier New',monospace;font-size:${spec.codeCompact ? "23px" : "36px"};line-height:1.4;font-weight:700;letter-spacing:${spec.codeCompact ? ".02em" : ".14em"};word-break:break-all;color:${YELLOW}">${escapeHtml(spec.code)}</p></td></tr></table>`
    : "";
  const ctaUrl = spec.cta ? safeUrl(spec.cta.url) : null;
  const button = spec.cta && ctaUrl
    ? `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="width:100%;margin:6px 0 18px;table-layout:fixed"><tbody><tr><td align="center" bgcolor="${YELLOW}" style="background-color:${YELLOW};border-radius:12px;mso-padding-alt:17px 22px"><a href="${escapeHtml(ctaUrl)}" style="display:block;padding:17px 22px;mso-padding-alt:0;border-radius:12px;background-color:${YELLOW};color:${INK};font-size:16px;line-height:1.4;font-weight:700;text-decoration:none;word-wrap:break-word">${escapeHtml(spec.cta.label)}&nbsp; &#8594;</a></td></tr></tbody></table>
<p style="margin:0 0 24px;font-size:12px;line-height:1.65;color:${MUTED}">If the button does not work, copy this link into your browser:<br><span style="color:${INK};word-break:break-all;word-wrap:break-word">${escapeHtml(ctaUrl)}</span></p>`
    : "";
  const notes = spec.note?.length
    ? `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" bgcolor="${tone.background}" style="width:100%;background-color:${tone.background};border-radius:10px;table-layout:fixed"><tbody><tr><td style="padding:16px 18px;border-left:4px solid ${tone.accent};font-size:13px;line-height:1.65;color:${INK};overflow-wrap:anywhere">${spec.note.map((line, index) => `<p style="margin:0 0 ${index === spec.note!.length - 1 ? "0" : "8px"}">${escapeHtml(line)}</p>`).join("")}</td></tr></tbody></table>`
    : "";
  const sender = brand.platform ? `Sent by ${vardren.company}.` : `Sent by ${brand.organizationName} through Vardren.`;
  const html = `<!doctype html>
<html lang="en-GB">
<head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="color-scheme" content="light"><meta name="supported-color-schemes" content="light">
<title>${escapeHtml(spec.subject)}</title>
<style>
  @media only screen and (max-width:480px) {
    .email-outer { padding:12px 10px !important; }
    .email-header { padding:17px 22px !important; }
    .email-hero { padding:27px 22px !important; }
    .email-content { padding:26px 22px !important; }
    .email-title { font-size:32px !important; line-height:1.12 !important; }
    .email-logo-cell { width:150px !important; }
    .email-logo { width:150px !important; }
    .email-art { width:66px !important; padding-left:10px !important; }
    .art-grid { width:56px !important; }
    .art-tile { width:26px !important; height:26px !important; border-radius:12px !important; }
    .art-gap { width:4px !important; }
    .art-gap-row { height:4px !important; }
    .email-footer { padding:24px 22px !important; }
    .email-context { max-width:110px !important; }
  }
  @media only screen and (max-width:360px) {
    .email-art { display:none !important; width:0 !important; max-width:0 !important; overflow:hidden !important; mso-hide:all !important; }
    .email-title { font-size:30px !important; }
  }
</style>
</head>
<body style="margin:0;padding:0;background-color:${CANVAS};-webkit-text-size-adjust:100%;-ms-text-size-adjust:100%;font-family:Arial,Helvetica,sans-serif">
<div style="display:none!important;max-height:0;max-width:0;overflow:hidden;opacity:0;color:transparent;mso-hide:all;font-size:1px;line-height:1px">${escapeHtml(spec.preheader)}&#8199;&#847;&#8199;&#847;&#8199;&#847;</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" bgcolor="${CANVAS}" style="width:100%;background-color:${CANVAS};background-image:radial-gradient(#D9D9D5 1px,transparent 1px);background-size:18px 18px;border-collapse:collapse"><tbody><tr><td class="email-outer" align="center" style="padding:36px 14px">
<!--[if mso]><table role="presentation" width="600" cellpadding="0" cellspacing="0"><tr><td><![endif]-->
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" bgcolor="${PAPER}" style="width:100%;max-width:600px;font-family:Arial,Helvetica,sans-serif;background-color:${PAPER};border:1px solid ${BORDER};border-radius:20px;box-shadow:0 12px 40px rgba(0,0,0,.08);table-layout:fixed"><tbody>
<tr><td class="email-header" bgcolor="${PAPER}" style="padding:20px 32px;background-color:${PAPER};border-radius:19px 19px 0 0">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td class="email-logo-cell" width="198" valign="middle" style="width:198px">${heading}</td><td class="email-context" align="right" valign="middle" style="padding-left:10px;word-wrap:break-word;overflow-wrap:anywhere">${context}</td></tr></table>
</td></tr>
<tr><td class="email-hero" bgcolor="${theme.hero}" style="padding:38px 32px 40px;background-color:${theme.hero};color:${theme.text}">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="width:100%;table-layout:fixed"><tr>
<td valign="middle" style="color:${theme.text};word-wrap:break-word;overflow-wrap:anywhere">
<p style="margin:0 0 14px;font-size:13px;line-height:1.4;font-weight:700;color:${theme.text}">${escapeHtml(theme.label)}</p>
${status}
<h1 class="email-title" style="margin:0;font-size:40px;line-height:1.1;letter-spacing:-1.35px;color:${theme.text};font-weight:800;overflow-wrap:anywhere">${escapeHtml(spec.title)}</h1>
</td>
<td class="email-art" width="118" valign="middle" align="right" aria-hidden="true" style="width:118px;padding-left:22px">${artwork}</td>
</tr></table>
</td></tr>
<tr><td class="email-content" bgcolor="${PAPER}" style="padding:34px 32px 32px;background-color:${PAPER}">
${paragraphs}${details}${code}${button}${notes}
</td></tr>
<tr><td class="email-footer" bgcolor="${INK}" style="padding:27px 32px 28px;background-color:${INK};color:${PAPER};border-radius:0 0 19px 19px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td valign="top">
<p style="margin:0 0 8px;color:${PAPER};font-size:20px;font-weight:800;letter-spacing:-.6px;line-height:1.2">${escapeHtml(vardren.tagline)}</p>
<p style="margin:0 0 2px;font-size:12px;color:#D0D0D0;line-height:1.5">${escapeHtml(vardren.company)}</p>
<p style="margin:0;font-size:12px;color:#D0D0D0;line-height:1.5;overflow-wrap:anywhere">${escapeHtml(sender)}</p>
</td><td valign="top" align="right" width="28" style="width:28px"><table role="presentation" cellpadding="0" cellspacing="0"><tr><td width="14" height="14" bgcolor="${YELLOW}" style="width:14px;height:14px;background-color:${YELLOW};border-radius:50%;font-size:0;line-height:0">&nbsp;</td></tr></table></td></tr></table>
</td></tr>
</tbody></table>
<!--[if mso]></td></tr></table><![endif]-->
</td></tr></tbody></table>
</body>
</html>`;
  const lines = [vardren.name.toUpperCase(), ...(brand.platform ? [] : [brand.organizationName]), "", spec.title, "", ...spec.body, ""];
  if (spec.details?.length) lines.push(...spec.details.map(([label, value]) => `${label}: ${value}`), "");
  if (spec.code) lines.push(`${spec.codeCompact ? "Temporary password" : "Code"}: ${spec.code}`, "");
  if (spec.cta) lines.push(`${spec.cta.label}: ${safeUrl(spec.cta.url)}`, "");
  if (spec.note?.length) lines.push(...spec.note, "");
  lines.push(vardren.company, vardren.tagline, sender);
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
  ownerInvitation: (d: { name?: string | null; company: string; url: string; expires: string | number; reminder?: boolean }): Spec => ({
    subject: d.reminder ? `Reminder: activate ${d.company} on Vardren` : `Activate ${d.company} on Vardren`, preheader: "Verify your email address, choose a password and set up two-step sign-in.",
    title: d.reminder ? "Your invitation is still waiting" : `Welcome to Vardren`,
    body: [hello(d.name), `Vardren has set up a workspace for ${d.company} and named you as its owner. Use the private link below to verify your email address, choose your own password, set up two-step sign-in and accept the terms. Then you can finish setting up the company and invite your team.`, "Nobody at Vardren will ever ask you for your password."],
    cta: { label: "Activate your account", url: url(d.url) },
    note: [`This single-use link expires on ${longDate(d.expires)}. If you were not expecting it, ignore this email and tell your Vardren contact.`] }),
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
  demoRequestInternal: (d: { name: string; email: string; company: string; role?: string | null; size?: string | null; country?: string | null; interests?: string | null; message?: string | null }): Spec => ({
    subject: `New demo request: ${d.company}`, preheader: `${d.name} at ${d.company}`, title: "New demo request",
    body: ["Someone has asked for a demonstration through the website."], details: [["Name", d.name], ["Email", d.email], ["Company", d.company], ...(d.role ? ([["Role", d.role]] as [string, string][]) : []), ...(d.size ? ([["Officers", d.size]] as [string, string][]) : []), ...(d.country ? ([["Operates in", d.country]] as [string, string][]) : []), ...(d.interests ? ([["Modules", d.interests]] as [string, string][]) : []), ...(d.message ? ([["Message", d.message]] as [string, string][]) : [])] }),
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

const TEMPLATE_FAMILY: Record<TemplateId, Family> = {
  invitation: "welcome", ownerInvitation: "welcome", accountReady: "welcome", accountCredentials: "security",
  passwordChanged: "security", newDevice: "security", recoveryCode: "security",
  statementReview: "operations", statementSigned: "operations", statementCorrection: "operations",
  leaveRequested: "people", leaveDecision: "people", onboardingTasks: "people", documentToSign: "people",
  qualificationExpiring: "people", trainingBooked: "people",
  shiftAssigned: "workforce", shiftChanged: "workforce", openShifts: "workforce", timesheetDecision: "workforce",
  payslipReady: "payroll", approvalWaiting: "operations", incidentEscalation: "operations", weeklyDigest: "operations",
  applicationReceived: "recruitment", interviewInvite: "recruitment", offerExtended: "recruitment",
  demoRequestReceived: "platform", demoRequestInternal: "platform", companyWelcome: "welcome",
  companySuspended: "platform", companyReinstated: "platform", supportAccess: "security",
};

export function renderTemplate<K extends TemplateId>(id: K, data: TemplateData<K>, brand: Brand): Rendered {
  return render((templates[id] as (input: TemplateData<K>) => Spec)(data), brand, TEMPLATE_FAMILY[id]);
}
