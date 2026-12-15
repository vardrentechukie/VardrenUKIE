import type { Capability } from "../roles";
import type { Collection, Field, Status, Tone, Transition } from "./types";

const st = (rows: [string, string, Tone?][]): Status[] => rows.map(([code, label, tone]) => ({ code, label, tone: tone ?? "neutral" }));
const tr = (from: string | string[], to: string, label: string, caps?: Capability[], note?: boolean): Transition => ({ from: Array.isArray(from) ? from : [from], to, label, caps, note });
const f = (key: string, label: string, type: Field["type"], extra: Partial<Field> = {}): Field => ({ key, label, type, ...extra });
const text = (key: string, label: string, required = false, extra: Partial<Field> = {}) => f(key, label, "text", { required, ...extra });
const long = (key: string, label: string, required = false, extra: Partial<Field> = {}) => f(key, label, "longtext", { required, ...extra });
const date = (key: string, label: string, required = false, extra: Partial<Field> = {}) => f(key, label, "date", { required, ...extra });
const when = (key: string, label: string, required = false) => f(key, label, "datetime", { required });
const time = (key: string, label: string, required = false) => f(key, label, "time", { required });
const num = (key: string, label: string, required = false, extra: Partial<Field> = {}) => f(key, label, "number", { required, ...extra });
const money = (key: string, label: string, required = false) => f(key, label, "money", { required });
const pick = (key: string, label: string, options: string[], required = false, extra: Partial<Field> = {}) => f(key, label, "select", { options, required, ...extra });
const many = (key: string, label: string, options: string[]) => f(key, label, "multiselect", { options });
const yes = (key: string, label: string) => f(key, label, "boolean");
const person = (key: string, label: string, required = false) => f(key, label, "employee", { required });

const manageHr: Capability[] = ["hr.manage"];
const manageWork: Capability[] = ["workforce.manage"];
const manageCompliance: Capability[] = ["compliance.manage", "hr.manage"];
const hrOrWork: Capability[] = ["hr.manage", "workforce.manage"];

const days = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
export const leaveTypes = ["Annual leave", "Maternity", "Paternity", "Adoption", "Shared parental", "Parental bereavement", "Compassionate", "Unpaid", "Time off in lieu", "Other"];

export const collections: Collection[] = [
  // ---------------------------------------------------------------- HUMAN RESOURCES
  { id: "org-units", app: "hr", label: "Organisation unit", plural: "Organisation", prefix: "ORG", sensitivity: "standard", read: ["hr.directory"], write: manageHr,
    statuses: st([["active", "Active", "success"], ["closed", "Closed"]]), initial: "active", transitions: [tr("active", "closed", "Close", manageHr), tr("closed", "active", "Reopen", manageHr)],
    title: ["name"], columns: ["name", "kind", "code", "parent", "manager"],
    fields: [pick("kind", "Type", ["Legal entity", "Region", "Department", "Operational team", "Cost centre"], true), text("name", "Name", true), text("code", "Code"), text("parent", "Reports into", false, { hint: "Name of the parent unit" }), person("manager", "Responsible manager"), long("notes", "Notes")] },

  { id: "contracts", app: "hr", label: "Employment contract", plural: "Contracts", prefix: "CON", sensitivity: "hr", read: ["hr.manage"], write: manageHr, self: true, employee: "required",
    statuses: st([["draft", "Draft"], ["pending-approval", "Awaiting approval", "warning"], ["approved", "Approved", "info"], ["issued", "Issued", "info"], ["signed", "Signed", "success"], ["superseded", "Superseded"], ["ended", "Ended"]]),
    initial: "draft", locked: ["approved", "issued", "signed", "superseded", "ended"],
    transitions: [tr("draft", "pending-approval", "Submit for approval", manageHr), tr("pending-approval", "approved", "Approve", ["hr.sensitive", "admin"], true), tr("pending-approval", "draft", "Return to draft", ["hr.sensitive", "admin"], true),
      tr("approved", "issued", "Issue to employee", manageHr), tr("issued", "signed", "Record signature", manageHr), tr(["signed", "issued"], "superseded", "Supersede with variation", manageHr, true), tr("signed", "ended", "End contract", manageHr, true)],
    title: ["template", "contractType"], columns: ["template", "contractType", "startDate", "endDate", "hours"],
    note: "A contract must be approved before it can be issued. Approved contracts are never edited: a variation is a new contract that supersedes the old one, and every earlier version is kept.",
    fields: [pick("template", "Template", ["Permanent", "Fixed term", "Zero hours", "Part time", "Contractor", "Variation letter"], true), pick("contractType", "Contract type", ["Permanent", "Fixed-term", "Zero-hours", "Part-time", "Contractor", "Agency"], true), date("startDate", "Start date", true), date("endDate", "End date (fixed term)"), date("probationEnd", "Probation ends"), num("hours", "Contracted hours per week"), money("rate", "Hourly rate (£)"), money("salary", "Annual salary (£)"), num("noticeWeeks", "Notice period (weeks)"), long("terms", "Special terms")] },

  { id: "onboarding-tasks", app: "hr", label: "Onboarding step", plural: "Onboarding", prefix: "ONB", sensitivity: "hr", read: ["hr.manage", "compliance.manage"], write: manageCompliance, self: true, employee: "required",
    statuses: st([["pending", "To do", "warning"], ["in-progress", "In progress", "info"], ["done", "Complete", "success"], ["blocked", "Blocked", "critical"]]), initial: "pending",
    transitions: [tr(["pending", "blocked"], "in-progress", "Start", manageCompliance), tr(["pending", "in-progress"], "done", "Mark complete", manageCompliance), tr(["pending", "in-progress"], "blocked", "Block", manageCompliance, true), tr("done", "pending", "Reopen", manageHr, true)],
    title: ["step"], columns: ["order", "step", "owner", "dueDate"],
    note: "Employees who have not completed the mandatory steps are blocked from shift assignment.",
    fields: [num("order", "Order"), pick("step", "Step", ["Personal information", "Right to work", "Vetting", "Licensing", "Employment contract", "Payroll information", "Induction", "Equipment", "Activation"], true), yes("mandatory", "Mandatory before deployment"), text("owner", "Responsible team"), date("dueDate", "Due"), long("notes", "Notes")] },

  { id: "leave-requests", app: "hr", label: "Leave request", plural: "Leave", prefix: "LVE", sensitivity: "hr", read: ["hr.manage", "workforce.manage"], write: hrOrWork, self: true, selfCreate: true, employee: "required",
    statuses: st([["submitted", "Awaiting approval", "warning"], ["approved", "Approved", "success"], ["declined", "Declined", "critical"], ["cancelled", "Cancelled"]]), initial: "submitted", locked: ["approved", "declined", "cancelled"],
    transitions: [tr("submitted", "approved", "Approve", hrOrWork), tr("submitted", "declined", "Decline", hrOrWork, true), tr(["submitted", "approved"], "cancelled", "Cancel", hrOrWork, true)],
    title: ["leaveType", "startDate"], columns: ["leaveType", "startDate", "endDate", "hours"],
    note: "Approved leave is taken into account when shifts are assigned.",
    fields: [pick("leaveType", "Leave type", leaveTypes, true), date("startDate", "First day", true), date("endDate", "Last day", true), num("hours", "Hours of leave", true, { hint: "Working hours you will not work" }), long("reason", "Notes"), yes("halfDay", "Includes a part day")] },

  { id: "absences", app: "hr", label: "Absence", plural: "Absence", prefix: "ABS", sensitivity: "hr", read: ["hr.manage", "workforce.manage"], write: hrOrWork, self: true, selfCreate: true, employee: "required",
    statuses: st([["reported", "Reported", "warning"], ["certified", "Self-certified / fit note on file", "info"], ["return-pending", "Return to work due", "warning"], ["closed", "Closed", "success"]]), initial: "reported",
    transitions: [tr("reported", "certified", "Record certificate", hrOrWork), tr(["reported", "certified"], "return-pending", "Employee returned", hrOrWork), tr(["return-pending", "reported", "certified"], "closed", "Complete return-to-work", hrOrWork, true)],
    title: ["absenceType", "startDate"], columns: ["absenceType", "startDate", "endDate", "reason"],
    note: "Absence indicators support a manager's judgement. They never decide a disciplinary outcome.",
    fields: [pick("absenceType", "Type", ["Sickness", "Unauthorised absence", "Lateness", "Missed shift", "Long-term sickness", "Other"], true), date("startDate", "First day", true), date("endDate", "Last day"), text("reason", "Reason given"), yes("fitNote", "Fit note received"), yes("selfCert", "Self-certification completed"), date("returnDate", "Returned on"), long("returnNotes", "Return-to-work interview"), long("adjustments", "Reasonable adjustments agreed")] },

  { id: "employee-cases", app: "hr", label: "Employee relations case", plural: "Employee relations", prefix: "ERC", sensitivity: "case", read: ["hr.cases"], write: ["hr.cases"], employee: "required",
    statuses: st([["opened", "Opened", "info"], ["investigating", "Investigating", "warning"], ["hearing", "Hearing", "warning"], ["decision", "Decision made", "info"], ["appeal", "Appeal", "warning"], ["closed", "Closed", "success"]]), initial: "opened",
    transitions: [tr("opened", "investigating", "Begin investigation", ["hr.cases"]), tr(["opened", "investigating"], "hearing", "Schedule hearing", ["hr.cases"]), tr(["investigating", "hearing"], "decision", "Record outcome", ["hr.cases"], true), tr("decision", "appeal", "Lodge appeal", ["hr.cases"], true), tr(["decision", "appeal", "opened", "investigating"], "closed", "Close case", ["hr.cases"], true)],
    title: ["caseType", "summary"], columns: ["caseType", "summary", "caseManager", "reviewDate"],
    note: "Restricted. Separate from operational intelligence. Only people granted HR case access can see these cases.",
    fields: [pick("caseType", "Case type", ["Disciplinary", "Grievance", "Capability", "Investigation", "Conduct", "Appeal"], true), text("summary", "Summary", true), person("caseManager", "Case manager", true), long("allegations", "Allegations or concerns"), long("meetings", "Meeting records"), long("evidenceNotes", "Evidence and correspondence"), long("outcome", "Outcome and letter reference"), date("reviewDate", "Review date")] },

  { id: "performance-reviews", app: "hr", label: "Review", plural: "Performance", prefix: "PRF", sensitivity: "hr", read: ["hr.manage"], write: manageHr, self: true, employee: "required",
    statuses: st([["scheduled", "Scheduled", "info"], ["in-progress", "In progress", "warning"], ["completed", "Completed", "success"], ["signed-off", "Signed off", "success"]]), initial: "scheduled", locked: ["signed-off"],
    transitions: [tr("scheduled", "in-progress", "Start", manageHr), tr("in-progress", "completed", "Complete", manageHr), tr("completed", "signed-off", "Sign off", manageHr)],
    title: ["reviewType", "reviewDate"], columns: ["reviewType", "reviewDate", "reviewer", "rating"],
    fields: [pick("reviewType", "Review type", ["Probation review", "Annual appraisal", "One-to-one", "Performance improvement plan", "Competency assessment", "Management review"], true), date("reviewDate", "Date", true), person("reviewer", "Reviewer"), pick("rating", "Overall rating", ["Exceeds", "Meets", "Partly meets", "Does not meet", "Not rated"]), long("objectives", "Objectives"), long("feedback", "Feedback"), long("actions", "Agreed actions")] },

  { id: "occupational-health", app: "hr", label: "Occupational health record", plural: "Occupational health", prefix: "OHR", sensitivity: "health", read: ["hr.health"], write: ["hr.health"], employee: "required",
    statuses: st([["referred", "Referred", "info"], ["assessed", "Assessed", "warning"], ["adjustments", "Adjustments in place", "success"], ["closed", "Closed"]]), initial: "referred",
    transitions: [tr("referred", "assessed", "Record assessment", ["hr.health"]), tr("assessed", "adjustments", "Record adjustments", ["hr.health"]), tr(["referred", "assessed", "adjustments"], "closed", "Close", ["hr.health"], true)],
    title: ["referralType"], columns: ["referralType", "referredOn", "reviewDate"],
    note: "Restricted health information. Kept apart from the personnel file with its own access and retention.",
    fields: [pick("referralType", "Type", ["Referral", "Assessment", "Reasonable adjustment", "Fitness for work"], true), date("referredOn", "Date"), long("details", "Details"), long("adjustments", "Adjustments recommended"), date("reviewDate", "Review date")] },

  { id: "benefits", app: "hr", label: "Benefit", plural: "Benefits", prefix: "BEN", sensitivity: "hr", read: ["hr.manage"], write: manageHr, self: true, employee: "required",
    statuses: st([["active", "Active", "success"], ["ended", "Ended"]]), initial: "active", transitions: [tr("active", "ended", "End benefit", manageHr)],
    title: ["benefit"], columns: ["benefit", "provider", "startDate", "value"],
    fields: [pick("benefit", "Benefit", ["Pension", "Private medical", "Life cover", "Cycle to work", "Employee assistance", "Other"], true), text("provider", "Provider"), date("startDate", "Start"), money("value", "Value (£)"), long("notes", "Notes")] },

  { id: "policies", app: "hr", label: "Policy", plural: "Policies", prefix: "POL", sensitivity: "standard", read: ["ops.core"], write: ["hr.manage", "documents.manage"],
    statuses: st([["draft", "Draft"], ["published", "Published", "success"], ["retired", "Retired"]]), initial: "draft", locked: ["retired"],
    transitions: [tr("draft", "published", "Publish to all staff", ["hr.manage", "documents.manage"]), tr("published", "retired", "Retire", ["hr.manage", "documents.manage"], true)],
    title: ["title"], columns: ["title", "version", "owner", "reviewDate"],
    fields: [text("title", "Policy", true), text("version", "Version", true), text("owner", "Owner"), date("reviewDate", "Review due"), yes("acknowledge", "Staff must acknowledge"), long("body", "Policy text", true)] },

  { id: "policy-acknowledgements", app: "hr", label: "Acknowledgement", plural: "Acknowledgements", prefix: "ACK", sensitivity: "standard", read: ["hr.manage"], write: ["hr.manage"], self: true, selfCreate: true, employee: "required",
    statuses: st([["acknowledged", "Acknowledged", "success"]]), initial: "acknowledged", locked: ["acknowledged"], title: ["policy", "version"], columns: ["policy", "version", "acknowledgedAt"],
    fields: [text("policy", "Policy", true), text("version", "Version", true), when("acknowledgedAt", "Acknowledged at")] },

  { id: "hr-requests", app: "hr", label: "HR request", plural: "HR requests", prefix: "HRQ", sensitivity: "hr", read: ["hr.manage"], write: manageHr, self: true, selfCreate: true, employee: "required",
    statuses: st([["open", "Open", "warning"], ["in-progress", "In progress", "info"], ["resolved", "Resolved", "success"]]), initial: "open",
    transitions: [tr("open", "in-progress", "Pick up", manageHr), tr(["open", "in-progress"], "resolved", "Resolve", manageHr, true), tr("resolved", "open", "Reopen", manageHr, true)],
    title: ["subject"], columns: ["category", "subject"],
    fields: [pick("category", "Category", ["Pay", "Contract", "Leave", "Personal details", "Policy question", "Other"], true), text("subject", "Subject", true), long("detail", "Details", true)] },

  { id: "offboarding", app: "hr", label: "Leaver", plural: "Offboarding", prefix: "OFF", sensitivity: "hr", read: ["hr.manage"], write: manageHr, employee: "required",
    statuses: st([["notified", "Leaver notified", "warning"], ["in-progress", "Leaving tasks open", "info"], ["completed", "Left", "success"]]), initial: "notified",
    transitions: [tr("notified", "in-progress", "Begin leaving tasks", manageHr), tr(["notified", "in-progress"], "completed", "Complete and deactivate", manageHr, true)],
    title: ["reason"], columns: ["reason", "lastDay", "noticeGiven"],
    note: "Completing a leaver deactivates the employee. Their operational records are kept.",
    fields: [pick("reason", "Reason for leaving", ["Resignation", "Dismissal", "Redundancy", "Retirement", "End of contract", "Other"], true), date("noticeGiven", "Notice given"), date("lastDay", "Last working day", true), yes("exitInterview", "Exit interview held"), yes("holidayPaid", "Outstanding holiday settled"), yes("equipmentReturned", "Equipment returned"), yes("accessRevoked", "Access revoked"), long("finalPay", "Final payroll instructions"), long("notes", "Notes")] },

  // ---------------------------------------------------------------- WORKFORCE
  { id: "shifts", app: "workforce", label: "Shift", plural: "Shifts", prefix: "SHF", sensitivity: "standard", read: ["workforce.read"], write: manageWork, self: true, employee: "optional", site: "required",
    statuses: st([["open", "Open", "warning"], ["assigned", "Assigned", "info"], ["confirmed", "Confirmed", "success"], ["cancelled", "Cancelled"], ["completed", "Completed", "success"]]), initial: "open",
    transitions: [tr("assigned", "confirmed", "Confirm", manageWork), tr(["open", "assigned", "confirmed"], "cancelled", "Cancel", manageWork, true), tr(["confirmed", "assigned"], "completed", "Mark complete", manageWork)],
    title: ["date", "start", "role"], columns: ["date", "start", "end", "kind", "role"],
    fields: [date("date", "Date", true), time("start", "Starts", true), time("end", "Ends", true), pick("kind", "Shift type", ["Day", "Night", "Early", "Late", "Other"], true), num("breakMinutes", "Unpaid break (minutes)"), text("role", "Role", false, { hint: "For example Site Security Officer" }), many("qualifications", "Qualifications needed", ["SIA Security Guarding", "SIA Door Supervision", "SIA CCTV", "First Aid at Work", "FREC 3", "FREC 4", "NEBOSH"]), yes("overtime", "Overtime shift"), long("notes", "Notes")] },

  { id: "shift-templates", app: "workforce", label: "Shift template", plural: "Shift templates", prefix: "TPL", sensitivity: "standard", read: ["workforce.read"], write: manageWork, site: "optional",
    statuses: st([["active", "Active", "success"], ["retired", "Retired"]]), initial: "active", transitions: [tr("active", "retired", "Retire", manageWork), tr("retired", "active", "Reactivate", manageWork)],
    title: ["name"], columns: ["name", "kind", "start", "end", "days"],
    fields: [text("name", "Name", true), pick("kind", "Shift type", ["Day", "Night", "Early", "Late", "Other"], true), time("start", "Starts", true), time("end", "Ends", true), many("days", "Days", days), num("headcount", "Officers needed"), many("qualifications", "Qualifications needed", ["SIA Security Guarding", "SIA Door Supervision", "SIA CCTV", "First Aid at Work"])] },

  { id: "availability", app: "workforce", label: "Availability", plural: "Availability", prefix: "AVL", sensitivity: "standard", read: ["workforce.read"], write: manageWork, self: true, selfCreate: true, employee: "required",
    statuses: st([["current", "Current", "success"], ["replaced", "Replaced"]]), initial: "current", transitions: [tr("current", "replaced", "Replace", manageWork)],
    title: ["summary"], columns: ["summary", "days", "from"],
    fields: [text("summary", "Summary", true), many("days", "Available on", days), time("earliest", "Earliest start"), time("latest", "Latest finish"), date("from", "From"), date("until", "Until"), long("preferences", "Preferences")] },

  { id: "attendance", app: "workforce", label: "Attendance", plural: "Time and attendance", prefix: "ATT", sensitivity: "standard", read: ["workforce.read"], write: manageWork, self: true, employee: "required", site: "optional",
    statuses: st([["clocked-in", "Clocked in", "info"], ["completed", "Completed", "success"], ["approved", "Approved", "success"], ["disputed", "Disputed", "warning"]]), initial: "clocked-in", locked: ["approved"],
    transitions: [tr("clocked-in", "completed", "Clock out", manageWork), tr("completed", "approved", "Approve", manageWork), tr(["completed"], "disputed", "Query", manageWork, true), tr("disputed", "completed", "Resolve", manageWork, true)],
    title: ["date"], columns: ["date", "clockIn", "clockOut", "breakMinutes", "shiftRef"],
    fields: [date("date", "Date", true), when("clockIn", "Clocked in"), when("clockOut", "Clocked out"), num("breakMinutes", "Break (minutes)"), text("shiftRef", "Shift reference"), pick("method", "Recorded by", ["Self (app)", "QR code", "Location", "Supervisor", "Manual correction"]), long("notes", "Notes")] },

  { id: "timesheets", app: "workforce", label: "Timesheet", plural: "Timesheets", prefix: "TMS", sensitivity: "standard", read: ["workforce.manage", "payroll.manage"], write: manageWork, self: true, selfCreate: true, employee: "required",
    statuses: st([["submitted", "Submitted", "warning"], ["approved", "Approved", "success"], ["rejected", "Returned", "critical"]]), initial: "submitted", locked: ["approved"],
    transitions: [tr("submitted", "approved", "Approve", manageWork), tr("submitted", "rejected", "Return", manageWork, true), tr("rejected", "submitted", "Resubmit", manageWork)],
    title: ["periodStart"], columns: ["periodStart", "periodEnd", "hours", "overtimeHours"],
    fields: [date("periodStart", "Period start", true), date("periodEnd", "Period end", true), num("hours", "Total hours", true), num("overtimeHours", "Of which overtime"), long("notes", "Notes")] },

  { id: "shift-swaps", app: "workforce", label: "Shift swap", plural: "Shift swaps", prefix: "SWP", sensitivity: "standard", read: ["workforce.manage"], write: manageWork, self: true, selfCreate: true, employee: "required",
    statuses: st([["requested", "Requested", "warning"], ["agreed", "Colleague agreed", "info"], ["approved", "Approved", "success"], ["declined", "Declined", "critical"]]), initial: "requested",
    transitions: [tr("requested", "agreed", "Colleague agreed", manageWork), tr(["requested", "agreed"], "approved", "Approve", manageWork), tr(["requested", "agreed"], "declined", "Decline", manageWork, true)],
    title: ["shiftRef"], columns: ["shiftRef", "swapWith", "reason"],
    fields: [text("shiftRef", "Shift reference", true), person("swapWith", "Swap with"), long("reason", "Reason")] },

  { id: "overtime", app: "workforce", label: "Overtime", plural: "Overtime", prefix: "OVT", sensitivity: "standard", read: ["workforce.manage", "payroll.manage"], write: manageWork, self: true, selfCreate: true, employee: "required", site: "optional",
    statuses: st([["requested", "Requested", "warning"], ["approved", "Approved", "success"], ["declined", "Declined", "critical"]]), initial: "requested", locked: ["approved"],
    transitions: [tr("requested", "approved", "Approve", manageWork), tr("requested", "declined", "Decline", manageWork, true)],
    title: ["date"], columns: ["date", "hours", "reason"],
    fields: [date("date", "Date", true), num("hours", "Hours", true), text("reason", "Reason", true)] },

  { id: "coverage", app: "workforce", label: "Coverage requirement", plural: "Coverage", prefix: "COV", sensitivity: "standard", read: ["workforce.read"], write: manageWork, site: "required",
    statuses: st([["active", "Active", "success"], ["retired", "Retired"]]), initial: "active", transitions: [tr("active", "retired", "Retire", manageWork)],
    title: ["description"], columns: ["description", "days", "start", "end", "headcount"],
    note: "The contracted staffing for a site. The roster is measured against it.",
    fields: [text("description", "Description", true), many("days", "Days", days), time("start", "From", true), time("end", "To", true), num("headcount", "Officers required", true), many("qualifications", "Qualifications needed", ["SIA Security Guarding", "SIA Door Supervision", "SIA CCTV", "First Aid at Work"])] },

  { id: "working-time-exceptions", app: "workforce", label: "Working time exception", plural: "Authorised exceptions", prefix: "WTE", sensitivity: "hr", read: ["workforce.manage", "hr.manage"], write: manageWork, employee: "required",
    statuses: st([["recorded", "Recorded", "info"]]), initial: "recorded", locked: ["recorded"], title: ["rule", "date"], columns: ["rule", "date", "reason"],
    note: "Where a manager lawfully authorises an exception to a working-time or rest rule, the reason is kept here.",
    fields: [pick("rule", "Rule", ["Weekly working time", "Daily rest (11 hours)", "Weekly rest", "Break", "Leave clash", "Other"], true), date("date", "Date", true), long("reason", "Reason and basis", true)] },

  // ---------------------------------------------------------------- COMPLIANCE
  { id: "licences", app: "compliance", label: "SIA licence", plural: "SIA licensing", prefix: "LIC", sensitivity: "hr", read: ["compliance.read", "hr.manage"], write: manageCompliance, self: true, employee: "required",
    statuses: st([["valid", "Valid", "success"], ["expiring", "Expiring soon", "warning"], ["expired", "Expired", "critical"], ["revoked", "Revoked or suspended", "critical"], ["unchecked", "Awaiting verification", "warning"]]), initial: "unchecked",
    transitions: [tr(["unchecked", "expiring", "expired"], "valid", "Verified valid", manageCompliance), tr("valid", "expiring", "Mark expiring", manageCompliance), tr(["valid", "expiring"], "expired", "Mark expired", manageCompliance), tr(["valid", "expiring", "unchecked"], "revoked", "Revoked or suspended", manageCompliance, true)],
    title: ["licenceType", "number"], columns: ["licenceType", "number", "expiry", "verifiedOn"],
    note: "Vardren records the verification you perform on the SIA register. It does not itself certify a licence.",
    fields: [pick("licenceType", "Licence", ["Security Guarding", "Door Supervision", "CCTV", "Key Holding", "Close Protection", "Cash and Valuables in Transit"], true), text("number", "Licence number", true), date("expiry", "Expiry date", true), date("verifiedOn", "Last verified on the SIA register"), person("verifiedBy", "Verified by"), long("notes", "Notes")] },

  { id: "vetting", app: "compliance", label: "Screening check", plural: "Vetting", prefix: "VET", sensitivity: "hr", read: ["compliance.read", "hr.manage"], write: manageCompliance, employee: "required",
    statuses: st([["requested", "Requested", "info"], ["in-progress", "In progress", "warning"], ["passed", "Passed", "success"], ["failed", "Failed", "critical"], ["referred", "Referred for review", "warning"]]), initial: "requested", locked: ["passed", "failed"],
    transitions: [tr("requested", "in-progress", "Begin", manageCompliance), tr(["requested", "in-progress", "referred"], "passed", "Pass", manageCompliance, true), tr(["in-progress", "referred"], "failed", "Fail", manageCompliance, true), tr("in-progress", "referred", "Refer for review", manageCompliance, true)],
    title: ["check"], columns: ["check", "requestedOn", "completedOn"],
    note: "Supports BS 7858 screening workflows. Vardren makes no claim of certification.",
    fields: [pick("check", "Check", ["Identity", "Address history", "Employment history (5 years)", "Gaps explained", "Character references", "Basic disclosure", "Credit check (where relevant)", "Other"], true), date("requestedOn", "Requested"), date("completedOn", "Completed"), text("provider", "Provider or referee"), long("evidenceNotes", "Evidence and findings")] },

  { id: "right-to-work", app: "compliance", label: "Right to work check", plural: "Right to work", prefix: "RTW", sensitivity: "hr", read: ["compliance.read", "hr.manage"], write: manageCompliance, employee: "required",
    statuses: st([["valid", "Valid", "success"], ["follow-up", "Follow-up due", "warning"], ["lapsed", "Lapsed", "critical"]]), initial: "valid",
    transitions: [tr("valid", "follow-up", "Follow-up due", manageCompliance), tr(["valid", "follow-up", "lapsed"], "valid", "Re-checked", manageCompliance, true), tr("follow-up", "lapsed", "Lapsed", manageCompliance, true)],
    title: ["documentType"], columns: ["documentType", "checkedOn", "followUp"],
    fields: [pick("documentType", "Document checked", ["Passport", "Birth certificate and NI number", "Biometric residence permit", "Share code (online check)", "Other"], true), date("checkedOn", "Checked on", true), person("checkedBy", "Checked by", true), date("followUp", "Follow-up date"), long("notes", "Notes")] },

  { id: "qualifications", app: "compliance", label: "Qualification", plural: "Qualifications", prefix: "QUA", sensitivity: "standard", read: ["compliance.read", "hr.manage"], write: manageCompliance, self: true, employee: "required",
    statuses: st([["valid", "Valid", "success"], ["expiring", "Expiring soon", "warning"], ["expired", "Expired", "critical"]]), initial: "valid",
    transitions: [tr("valid", "expiring", "Mark expiring", manageCompliance), tr(["valid", "expiring"], "expired", "Mark expired", manageCompliance), tr(["expiring", "expired"], "valid", "Renewed", manageCompliance)],
    title: ["name"], columns: ["name", "awardedBy", "issued", "expiry"],
    fields: [text("name", "Qualification", true), text("awardedBy", "Awarding body"), text("certificateNumber", "Certificate number"), date("issued", "Issued"), date("expiry", "Expires")] },

  { id: "training-courses", app: "compliance", label: "Course", plural: "Training courses", prefix: "CRS", sensitivity: "standard", read: ["ops.core"], write: manageCompliance,
    statuses: st([["active", "Active", "success"], ["retired", "Retired"]]), initial: "active", transitions: [tr("active", "retired", "Retire", manageCompliance)],
    title: ["title"], columns: ["title", "delivery", "validityMonths", "mandatory"],
    fields: [text("title", "Course", true), pick("delivery", "Delivery", ["Internal", "External", "Online"], true), text("provider", "Provider"), num("hours", "Duration (hours)"), num("validityMonths", "Valid for (months)"), yes("mandatory", "Mandatory"), many("roles", "Mandatory for roles", ["Security Officer", "Supervisor", "Door Supervisor", "Mobile Response Officer", "Control Room Operator", "Manager"]), long("description", "Description")] },

  { id: "training-records", app: "compliance", label: "Training record", plural: "Training records", prefix: "TRN", sensitivity: "standard", read: ["compliance.read", "hr.manage"], write: manageCompliance, self: true, employee: "required",
    statuses: st([["booked", "Booked", "info"], ["completed", "Completed", "success"], ["failed", "Not passed", "critical"], ["expired", "Expired", "critical"], ["cancelled", "Cancelled"]]), initial: "booked",
    transitions: [tr("booked", "completed", "Record completion", manageCompliance), tr("booked", "failed", "Not passed", manageCompliance, true), tr("completed", "expired", "Mark expired", manageCompliance), tr("booked", "cancelled", "Cancel", manageCompliance, true)],
    title: ["course"], columns: ["course", "date", "result", "expiry"],
    fields: [text("course", "Course", true), date("date", "Date", true), pick("result", "Result", ["Pass", "Fail", "Attended", "Not assessed"]), text("trainer", "Trainer"), date("expiry", "Expires"), text("certificate", "Certificate reference")] },

  { id: "learning-modules", app: "compliance", label: "Learning module", plural: "Learning", prefix: "LRN", sensitivity: "standard", read: ["ops.core"], write: manageCompliance,
    statuses: st([["draft", "Draft"], ["published", "Published", "success"], ["retired", "Retired"]]), initial: "draft",
    transitions: [tr("draft", "published", "Publish", manageCompliance), tr("published", "retired", "Retire", manageCompliance)],
    title: ["title"], columns: ["title", "passMark", "durationMinutes"],
    fields: [text("title", "Module", true), num("durationMinutes", "Minutes"), num("passMark", "Pass mark (%)"), long("content", "Content", true), long("questions", "Assessment questions", false, { hint: "One per line: question | correct answer" })] },

  { id: "learning-completions", app: "compliance", label: "Completion", plural: "Learning completions", prefix: "LRC", sensitivity: "standard", read: ["compliance.read", "hr.manage"], write: manageCompliance, self: true, selfCreate: true, employee: "required",
    statuses: st([["passed", "Passed", "success"], ["failed", "Not passed", "critical"]]), initial: "passed", locked: ["passed", "failed"],
    title: ["module"], columns: ["module", "score", "completedAt"],
    fields: [text("module", "Module", true), num("score", "Score (%)"), when("completedAt", "Completed at")] },

  { id: "competencies", app: "compliance", label: "Competency assessment", plural: "Competency", prefix: "CMP", sensitivity: "standard", read: ["compliance.read", "hr.manage"], write: manageCompliance, self: true, employee: "required",
    statuses: st([["competent", "Competent", "success"], ["developing", "Developing", "warning"], ["not-yet", "Not yet competent", "critical"]]), initial: "developing",
    transitions: [tr(["developing", "not-yet"], "competent", "Sign off as competent", manageCompliance, true), tr(["competent", "developing"], "not-yet", "Not yet competent", manageCompliance, true), tr(["not-yet", "competent"], "developing", "Developing", manageCompliance)],
    title: ["competency"], columns: ["competency", "level", "assessedOn", "role"],
    fields: [text("competency", "Competency", true), text("role", "Role requirement"), pick("level", "Level", ["Foundation", "Practitioner", "Advanced", "Expert"]), date("assessedOn", "Assessed on"), person("assessor", "Assessor"), long("notes", "Notes")] },

  { id: "site-inductions", app: "compliance", label: "Site induction", plural: "Site inductions", prefix: "IND", sensitivity: "standard", read: ["compliance.read", "workforce.read"], write: ["compliance.manage", "workforce.manage", "patrols.manage"], self: true, employee: "required", site: "required",
    statuses: st([["booked", "Booked", "info"], ["completed", "Completed", "success"], ["outdated", "Instructions changed: repeat", "warning"]]), initial: "booked",
    transitions: [tr("booked", "completed", "Record induction", ["compliance.manage", "workforce.manage", "patrols.manage"]), tr("completed", "outdated", "Instructions changed", ["compliance.manage", "workforce.manage"])],
    title: ["date"], columns: ["date", "instructionVersion", "assessment"],
    fields: [date("date", "Date", true), text("instructionVersion", "Assignment instruction version"), pick("assessment", "Assessment", ["Passed", "Not passed", "Not assessed"]), person("inductor", "Inducted by")] },

  // ---------------------------------------------------------------- RECRUITMENT
  { id: "vacancies", app: "recruitment", label: "Vacancy", plural: "Vacancies", prefix: "VAC", sensitivity: "standard", read: ["recruitment"], write: ["recruitment"], site: "optional",
    statuses: st([["draft", "Draft"], ["pending-approval", "Awaiting approval", "warning"], ["approved", "Approved", "info"], ["published", "Published", "success"], ["closed", "Closed"]]), initial: "draft",
    transitions: [tr("draft", "pending-approval", "Request hiring approval", ["recruitment"]), tr("pending-approval", "approved", "Approve", ["hr.manage", "admin"], true), tr("pending-approval", "draft", "Return", ["hr.manage", "admin"], true), tr("approved", "published", "Publish on careers page", ["recruitment"]), tr(["published", "approved"], "closed", "Close", ["recruitment"], true)],
    title: ["title"], columns: ["title", "department", "openings", "closing"],
    fields: [text("title", "Job title", true), text("department", "Department"), pick("employmentType", "Employment type", ["Permanent", "Fixed-term", "Part-time", "Zero-hours", "Contractor"], true), num("openings", "Openings", true), text("salaryRange", "Pay range"), date("closing", "Closing date"), long("description", "Description", true), long("requirements", "Requirements")] },

  { id: "applicants", app: "recruitment", label: "Applicant", plural: "Applicants", prefix: "APP", sensitivity: "hr", read: ["recruitment"], write: ["recruitment"],
    statuses: st([["applied", "Applied", "info"], ["screening", "Screening", "info"], ["interview", "Interview", "warning"], ["offer", "Offer", "warning"], ["vetting", "Vetting", "warning"], ["hired", "Hired", "success"], ["rejected", "Not progressed", "critical"], ["talent-pool", "Talent pool"]]), initial: "applied", locked: ["hired"],
    transitions: [tr("applied", "screening", "Shortlist for screening", ["recruitment"]), tr("screening", "interview", "Invite to interview", ["recruitment"]), tr("interview", "offer", "Move to offer", ["recruitment"], true), tr("offer", "vetting", "Offer accepted: begin vetting", ["recruitment"]), tr("vetting", "hired", "Hire", ["recruitment"], true),
      tr(["applied", "screening", "interview", "offer", "vetting"], "rejected", "Do not progress", ["recruitment"], true), tr(["applied", "screening", "interview", "rejected"], "talent-pool", "Add to talent pool", ["recruitment"]), tr(["talent-pool", "rejected"], "screening", "Reconsider", ["recruitment"])],
    title: ["firstName", "lastName"], columns: ["firstName", "lastName", "vacancy", "source", "rating"],
    note: "A person moves through the stages by a human decision. Hiring creates the employee record, so nothing is typed twice.",
    fields: [text("firstName", "First name", true), text("lastName", "Last name", true), f("email", "Email", "email", { required: true }), f("phone", "Phone", "phone"), text("vacancy", "Vacancy reference"), pick("source", "Source", ["Careers page", "Referral", "Job board", "Agency", "Walk-in", "Other"]), pick("rating", "Screening rating", ["Strong", "Good", "Mixed", "Weak"]), yes("rightToWorkClaimed", "States they can work in the UK"), yes("holdsSia", "States they hold a relevant SIA licence"), long("notes", "Notes")] },

  { id: "interviews", app: "recruitment", label: "Interview", plural: "Interviews", prefix: "INT", sensitivity: "hr", read: ["recruitment"], write: ["recruitment"],
    statuses: st([["scheduled", "Scheduled", "info"], ["held", "Held", "success"], ["cancelled", "Cancelled"]]), initial: "scheduled",
    transitions: [tr("scheduled", "held", "Record scorecard", ["recruitment"]), tr("scheduled", "cancelled", "Cancel", ["recruitment"], true)],
    title: ["applicant", "when"], columns: ["applicant", "when", "interviewers", "total"],
    fields: [text("applicant", "Applicant reference", true), when("when", "Date and time", true), text("interviewers", "Interviewers"), text("location", "Location or link"), pick("experience", "Experience", ["1", "2", "3", "4", "5"]), pick("communication", "Communication", ["1", "2", "3", "4", "5"]), pick("judgement", "Judgement", ["1", "2", "3", "4", "5"]), pick("fit", "Role fit", ["1", "2", "3", "4", "5"]), pick("total", "Overall", ["Strong hire", "Hire", "Unsure", "No hire"]), long("notes", "Interview notes")] },

  { id: "offers", app: "recruitment", label: "Offer", plural: "Offers", prefix: "OFR", sensitivity: "hr", read: ["recruitment"], write: ["recruitment"],
    statuses: st([["draft", "Draft"], ["approved", "Approved", "info"], ["sent", "Sent", "warning"], ["accepted", "Accepted", "success"], ["declined", "Declined", "critical"]]), initial: "draft", locked: ["sent", "accepted", "declined"],
    transitions: [tr("draft", "approved", "Approve", ["hr.manage", "admin"], true), tr("approved", "sent", "Send offer", ["recruitment"]), tr("sent", "accepted", "Accepted", ["recruitment"]), tr("sent", "declined", "Declined", ["recruitment"], true)],
    title: ["applicant"], columns: ["applicant", "jobTitle", "startDate", "pay"],
    fields: [text("applicant", "Applicant reference", true), text("jobTitle", "Job title", true), date("startDate", "Proposed start"), text("pay", "Pay offered"), long("conditions", "Conditions (checks, licence, references)")] },

  // ---------------------------------------------------------------- PAYROLL
  { id: "pay-periods", app: "payroll", label: "Pay period", plural: "Pay periods", prefix: "PPD", sensitivity: "payroll", read: ["payroll.manage"], write: ["payroll.manage"],
    statuses: st([["open", "Open", "info"], ["review", "In review", "warning"], ["approved", "Approved", "success"], ["exported", "Exported", "success"], ["closed", "Closed"]]), initial: "open", locked: ["exported", "closed"],
    transitions: [tr("open", "review", "Begin payroll review", ["payroll.manage"]), tr("review", "open", "Reopen", ["payroll.manage"], true), tr("review", "approved", "Approve for export", ["payroll.manage"], true), tr("approved", "exported", "Mark exported", ["payroll.manage"]), tr("exported", "closed", "Close", ["payroll.manage"])],
    title: ["name"], columns: ["name", "frequency", "start", "end", "payDate"],
    fields: [text("name", "Name", true), pick("frequency", "Frequency", ["Weekly", "Fortnightly", "Four-weekly", "Monthly"], true), date("start", "Starts", true), date("end", "Ends", true), date("payDate", "Pay date")] },

  { id: "pay-rates", app: "payroll", label: "Pay rate", plural: "Pay rates", prefix: "RAT", sensitivity: "payroll", read: ["payroll.manage"], write: ["payroll.manage"], employee: "optional", site: "optional",
    statuses: st([["active", "Active", "success"], ["superseded", "Superseded"]]), initial: "active", transitions: [tr("active", "superseded", "Supersede", ["payroll.manage"])],
    title: ["name"], columns: ["name", "scope", "hourly", "overtimeMultiplier", "from"],
    fields: [text("name", "Name", true), pick("scope", "Applies to", ["Employee", "Role", "Site", "Default"], true), text("role", "Role"), money("hourly", "Hourly rate (£)", true), num("overtimeMultiplier", "Overtime multiplier"), money("nightPremium", "Night premium (£ per hour)"), date("from", "Effective from", true)] },

  { id: "allowances", app: "payroll", label: "Allowance", plural: "Allowances", prefix: "ALW", sensitivity: "payroll", read: ["payroll.manage"], write: ["payroll.manage"], employee: "required",
    statuses: st([["pending", "Pending", "warning"], ["approved", "Approved", "success"], ["paid", "Included in payroll", "success"]]), initial: "pending", locked: ["paid"],
    transitions: [tr("pending", "approved", "Approve", ["payroll.manage"]), tr("approved", "paid", "Mark included", ["payroll.manage"])],
    title: ["allowanceType"], columns: ["allowanceType", "amount", "date"],
    fields: [pick("allowanceType", "Allowance", ["Travel", "Uniform", "On-call", "Shift premium", "Other"], true), money("amount", "Amount (£)", true), date("date", "Date", true), text("note", "Note")] },

  { id: "expenses", app: "payroll", label: "Expense claim", plural: "Expenses", prefix: "EXP", sensitivity: "payroll", read: ["payroll.manage"], write: ["payroll.manage"], self: true, selfCreate: true, employee: "required",
    statuses: st([["submitted", "Submitted", "warning"], ["approved", "Approved", "success"], ["rejected", "Rejected", "critical"], ["paid", "Paid", "success"]]), initial: "submitted", locked: ["paid"],
    transitions: [tr("submitted", "approved", "Approve", ["payroll.manage", "workforce.manage"]), tr("submitted", "rejected", "Reject", ["payroll.manage", "workforce.manage"], true), tr("approved", "paid", "Mark paid", ["payroll.manage"])],
    title: ["category", "date"], columns: ["category", "date", "amount"],
    fields: [pick("category", "Category", ["Travel", "Mileage", "Subsistence", "Equipment", "Training", "Other"], true), date("date", "Date", true), money("amount", "Amount (£)", true), long("description", "What was it for?", true)] },

  { id: "deductions", app: "payroll", label: "Deduction", plural: "Deductions", prefix: "DED", sensitivity: "payroll", read: ["payroll.manage"], write: ["payroll.manage"], employee: "required",
    statuses: st([["pending", "Pending", "warning"], ["approved", "Authorised", "success"], ["applied", "Applied", "success"], ["cancelled", "Cancelled"]]), initial: "pending", locked: ["applied"],
    transitions: [tr("pending", "approved", "Authorise", ["payroll.manage"], true), tr("approved", "applied", "Mark applied", ["payroll.manage"]), tr(["pending", "approved"], "cancelled", "Cancel", ["payroll.manage"], true)],
    title: ["deductionType"], columns: ["deductionType", "amount", "authority"],
    note: "A deduction needs the employee's written agreement or a legal basis. Record it in the authority field.",
    fields: [pick("deductionType", "Type", ["Equipment loss", "Overpayment", "Court order", "Agreed repayment", "Other"], true), money("amount", "Amount (£)", true), text("authority", "Authority or agreement", true), long("note", "Note")] },

  { id: "payroll-exports", app: "payroll", label: "Payroll export", plural: "Exports", prefix: "PEX", sensitivity: "payroll", read: ["payroll.manage"], write: ["payroll.manage"],
    statuses: st([["generated", "Generated", "info"], ["sent", "Sent to payroll provider", "success"]]), initial: "generated", transitions: [tr("generated", "sent", "Mark sent", ["payroll.manage"])],
    title: ["period", "format"], columns: ["period", "format", "rows", "generatedAt"],
    fields: [text("period", "Pay period reference", true), pick("format", "Format", ["CSV (generic)", "Sage", "Xero", "Other provider"], true), num("rows", "Employees included"), when("generatedAt", "Generated at")] },

  { id: "payslips", app: "payroll", label: "Payslip", plural: "Payslips", prefix: "PSL", sensitivity: "payroll", read: ["payroll.manage"], write: ["payroll.manage"], self: true, employee: "required",
    statuses: st([["available", "Available", "success"]]), initial: "available", locked: ["available"],
    title: ["period"], columns: ["period", "gross", "net", "payDate"],
    note: "Imported from your payroll provider. Vardren does not calculate PAYE, pensions or statutory pay.",
    fields: [text("period", "Pay period", true), date("payDate", "Pay date"), money("gross", "Gross (£)"), money("net", "Net (£)"), text("providerReference", "Provider reference")] },

  // ---------------------------------------------------------------- CLIENTS & SITES
  { id: "clients", app: "clients", label: "Client", plural: "Clients", prefix: "CLI", sensitivity: "standard", read: ["clients.read"], write: ["clients.manage"],
    statuses: st([["prospect", "Prospect", "info"], ["active", "Active", "success"], ["paused", "Paused", "warning"], ["ended", "Ended"]]), initial: "active",
    transitions: [tr("prospect", "active", "Activate", ["clients.manage"]), tr("active", "paused", "Pause", ["clients.manage"], true), tr("paused", "active", "Resume", ["clients.manage"]), tr(["active", "paused"], "ended", "End", ["clients.manage"], true)],
    title: ["name"], columns: ["name", "accountManager", "industry"],
    fields: [text("name", "Client", true), text("industry", "Sector"), person("accountManager", "Account manager"), text("address", "Address"), long("reporting", "Reporting requirements"), long("notes", "Notes")] },

  { id: "client-contacts", app: "clients", label: "Contact", plural: "Contacts", prefix: "CCT", sensitivity: "standard", read: ["clients.read"], write: ["clients.manage"],
    statuses: st([["active", "Active", "success"], ["left", "No longer there"]]), initial: "active", transitions: [tr("active", "left", "Mark as left", ["clients.manage"])],
    title: ["name"], columns: ["name", "client", "role", "escalationLevel"],
    fields: [text("name", "Name", true), text("client", "Client reference or name", true), text("role", "Role"), f("email", "Email", "email"), f("phone", "Phone", "phone"), pick("escalationLevel", "Escalation level", ["Day to day", "Level 1", "Level 2", "Level 3", "Emergency"])] },

  { id: "client-contracts", app: "clients", label: "Service contract", plural: "Contracts", prefix: "SVC", sensitivity: "standard", read: ["clients.read"], write: ["clients.manage"], site: "optional",
    statuses: st([["draft", "Draft"], ["active", "Active", "success"], ["renewal", "Renewal due", "warning"], ["ended", "Ended"]]), initial: "draft",
    transitions: [tr("draft", "active", "Activate", ["clients.manage"]), tr("active", "renewal", "Renewal due", ["clients.manage"]), tr("renewal", "active", "Renewed", ["clients.manage"], true), tr(["active", "renewal"], "ended", "End", ["clients.manage"], true)],
    title: ["client", "service"], columns: ["client", "service", "start", "renewalDate", "weeklyHours"],
    fields: [text("client", "Client", true), text("service", "Service", true), date("start", "Starts", true), date("end", "Ends"), date("renewalDate", "Renewal date"), num("weeklyHours", "Contracted hours per week"), money("chargeRate", "Charge rate (£ per hour)"), person("accountManager", "Account manager"), long("sla", "Service levels and reporting")] },

  { id: "assignment-instructions", app: "clients", label: "Assignment instruction", plural: "Assignment instructions", prefix: "AIN", sensitivity: "standard", read: ["ops.core"], write: ["clients.manage", "patrols.manage"], site: "required",
    statuses: st([["draft", "Draft"], ["published", "Published", "success"], ["superseded", "Superseded"]]), initial: "draft", locked: ["published", "superseded"],
    transitions: [tr("draft", "published", "Publish and require acknowledgement", ["clients.manage", "patrols.manage"]), tr("published", "superseded", "Supersede", ["clients.manage", "patrols.manage"])],
    title: ["title", "version"], columns: ["title", "version", "effective"],
    note: "Published instructions are never edited. A new version replaces them and officers must acknowledge it.",
    fields: [text("title", "Title", true), text("version", "Version", true), date("effective", "Effective from"), long("body", "Instructions", true)] },

  { id: "instruction-acknowledgements", app: "clients", label: "Acknowledgement", plural: "Acknowledgements", prefix: "IAK", sensitivity: "standard", read: ["clients.read"], write: ["clients.manage"], self: true, selfCreate: true, employee: "required", site: "required",
    statuses: st([["acknowledged", "Acknowledged", "success"]]), initial: "acknowledged", locked: ["acknowledged"], title: ["instruction", "version"], columns: ["instruction", "version", "acknowledgedAt"],
    fields: [text("instruction", "Instruction reference", true), text("version", "Version", true), when("acknowledgedAt", "Acknowledged at")] },

  { id: "risk-assessments", app: "clients", label: "Risk assessment", plural: "Risk assessments", prefix: "RAS", sensitivity: "standard", read: ["ops.core"], write: ["clients.manage", "patrols.manage"], site: "required",
    statuses: st([["draft", "Draft"], ["approved", "Approved", "success"], ["review-due", "Review due", "warning"], ["superseded", "Superseded"]]), initial: "draft",
    transitions: [tr("draft", "approved", "Approve", ["clients.manage", "patrols.manage"]), tr("approved", "review-due", "Review due", ["clients.manage"]), tr(["review-due", "approved"], "superseded", "Supersede", ["clients.manage", "patrols.manage"])],
    title: ["title"], columns: ["title", "rating", "reviewDate"],
    fields: [text("title", "Title", true), pick("rating", "Overall risk", ["Low", "Medium", "High"]), long("hazards", "Hazards", true), long("controls", "Control measures", true), date("reviewDate", "Review date")] },

  { id: "emergency-procedures", app: "clients", label: "Emergency procedure", plural: "Emergency procedures", prefix: "EPR", sensitivity: "standard", read: ["ops.core"], write: ["clients.manage", "patrols.manage"], site: "required",
    statuses: st([["draft", "Draft"], ["approved", "Approved", "success"], ["superseded", "Superseded"]]), initial: "draft",
    transitions: [tr("draft", "approved", "Approve", ["clients.manage", "patrols.manage"]), tr("approved", "superseded", "Supersede", ["clients.manage", "patrols.manage"])],
    title: ["title"], columns: ["title", "version"],
    fields: [text("title", "Procedure", true), text("version", "Version"), long("body", "Approved response instructions", true)] },

  { id: "service-levels", app: "clients", label: "Service level result", plural: "Performance", prefix: "SLR", sensitivity: "standard", read: ["clients.read"], write: ["clients.manage"], site: "optional",
    statuses: st([["met", "Met", "success"], ["missed", "Missed", "critical"]]), initial: "met", transitions: [tr("met", "missed", "Mark missed", ["clients.manage"]), tr("missed", "met", "Mark met", ["clients.manage"])],
    title: ["metric", "period"], columns: ["metric", "period", "target", "actual"],
    fields: [text("client", "Client", true), text("metric", "Measure", true), text("period", "Period", true), num("target", "Target"), num("actual", "Actual"), long("notes", "Notes")] },

  // ---------------------------------------------------------------- ASSETS
  { id: "assets", app: "assets", label: "Asset", plural: "Assets", prefix: "AST", sensitivity: "standard", read: ["ops.core"], write: ["assets.manage"], employee: "optional", site: "optional",
    statuses: st([["in-stock", "In stock", "success"], ["issued", "Issued", "info"], ["maintenance", "In maintenance", "warning"], ["lost", "Lost", "critical"], ["damaged", "Damaged", "critical"], ["retired", "Retired"]]), initial: "in-stock",
    transitions: [tr("in-stock", "issued", "Issue", ["assets.manage"]), tr("issued", "in-stock", "Return to stock", ["assets.manage"]), tr(["in-stock", "issued"], "maintenance", "Send for maintenance", ["assets.manage"]), tr("maintenance", "in-stock", "Back in stock", ["assets.manage"]), tr(["issued", "in-stock"], "lost", "Report lost", ["assets.manage"], true), tr(["issued", "in-stock", "maintenance"], "damaged", "Report damaged", ["assets.manage"], true), tr(["in-stock", "lost", "damaged", "maintenance"], "retired", "Retire", ["assets.manage"], true)],
    title: ["name"], columns: ["name", "assetType", "serial", "condition"],
    fields: [text("name", "Description", true), pick("assetType", "Type", ["Radio", "Body-worn camera", "Mobile phone", "Uniform", "ID card", "Key", "Vehicle", "Protective equipment", "Other"], true), text("serial", "Serial number"), text("qrLabel", "QR label"), pick("condition", "Condition", ["New", "Good", "Fair", "Poor"]), date("purchased", "Purchased"), long("notes", "Notes")] },

  { id: "asset-inspections", app: "assets", label: "Inspection", plural: "Inspections", prefix: "AIS", sensitivity: "standard", read: ["ops.core"], write: ["assets.manage", "patrols.manage"],
    statuses: st([["pass", "Pass", "success"], ["fail", "Fail", "critical"]]), initial: "pass", title: ["asset", "date"], columns: ["asset", "date", "inspector"],
    fields: [text("asset", "Asset reference", true), date("date", "Date", true), person("inspector", "Inspector"), long("findings", "Findings")] },

  { id: "asset-maintenance", app: "assets", label: "Maintenance job", plural: "Maintenance", prefix: "MNT", sensitivity: "standard", read: ["ops.core"], write: ["assets.manage"],
    statuses: st([["scheduled", "Scheduled", "info"], ["due", "Due", "warning"], ["done", "Done", "success"]]), initial: "scheduled", transitions: [tr("scheduled", "due", "Mark due", ["assets.manage"]), tr(["scheduled", "due"], "done", "Mark done", ["assets.manage"])],
    title: ["asset", "dueDate"], columns: ["asset", "dueDate", "doneOn"],
    fields: [text("asset", "Asset reference", true), date("dueDate", "Due", true), date("doneOn", "Done on"), text("supplier", "Supplier"), long("notes", "Notes")] },

  // ---------------------------------------------------------------- PATROLS & RESPONSE
  { id: "patrol-routes", app: "patrols", label: "Patrol route", plural: "Patrol routes", prefix: "RTE", sensitivity: "standard", read: ["ops.core"], write: ["patrols.manage"], site: "required",
    statuses: st([["active", "Active", "success"], ["inactive", "Inactive"]]), initial: "active", transitions: [tr("active", "inactive", "Deactivate", ["patrols.manage"]), tr("inactive", "active", "Activate", ["patrols.manage"])],
    title: ["name"], columns: ["name", "estimatedMinutes", "schedule"],
    fields: [text("name", "Route name", true), num("estimatedMinutes", "Estimated minutes"), text("schedule", "Schedule summary"), long("instructions", "Route instructions")] },

  { id: "checkpoints", app: "patrols", label: "Checkpoint", plural: "Checkpoints", prefix: "CHK", sensitivity: "standard", read: ["ops.core"], write: ["patrols.manage"], site: "required",
    statuses: st([["active", "Active", "success"], ["inactive", "Inactive"]]), initial: "active", transitions: [tr("active", "inactive", "Deactivate", ["patrols.manage"]), tr("inactive", "active", "Activate", ["patrols.manage"])],
    title: ["name"], columns: ["name", "route", "order", "method"],
    note: "The method used is recorded with every scan. A scan is evidence of a method, not absolute proof of attendance.",
    fields: [text("name", "Checkpoint", true), text("route", "Route reference or name", true), num("order", "Order"), pick("method", "Verification method", ["QR code", "NFC tag", "Location", "Manual entry"], true), text("code", "Tag or code value"), text("locationNotes", "Where to find it")] },

  { id: "patrol-schedules", app: "patrols", label: "Patrol schedule", plural: "Patrol schedules", prefix: "SCH", sensitivity: "standard", read: ["ops.core"], write: ["patrols.manage"], site: "required",
    statuses: st([["active", "Active", "success"], ["paused", "Paused"]]), initial: "active", transitions: [tr("active", "paused", "Pause", ["patrols.manage"]), tr("paused", "active", "Resume", ["patrols.manage"])],
    title: ["route", "pattern"], columns: ["route", "pattern", "days", "windowStart"],
    fields: [text("route", "Route", true), pick("pattern", "Pattern", ["Fixed times", "Randomised within window"], true), many("days", "Days", days), time("windowStart", "Window opens"), time("windowEnd", "Window closes"), num("perShift", "Patrols per shift")] },

  { id: "patrol-runs", app: "patrols", label: "Patrol", plural: "Active patrols", prefix: "PTR", sensitivity: "standard", read: ["ops.core"], write: ["ops.core"], self: true, selfCreate: true, employee: "required", site: "required",
    statuses: st([["in-progress", "In progress", "info"], ["completed", "Completed", "success"], ["exceptions", "Completed with missed checkpoints", "warning"], ["missed", "Missed", "critical"], ["aborted", "Aborted", "critical"]]), initial: "in-progress", locked: ["completed", "exceptions", "missed", "aborted"],
    transitions: [tr("in-progress", "completed", "Finish patrol", ["ops.core"]), tr("in-progress", "exceptions", "Finish with missed checkpoints", ["ops.core"], true), tr("in-progress", "aborted", "Abort", ["ops.core"], true), tr("in-progress", "missed", "Mark missed", ["patrols.manage"], true)],
    title: ["route", "startedAt"], columns: ["route", "startedAt", "checkpointsDone", "missedCheckpoints"],
    fields: [text("route", "Route", true), when("startedAt", "Started"), when("finishedAt", "Finished"), num("checkpointsDone", "Checkpoints completed"), num("missedCheckpoints", "Checkpoints missed"), long("scans", "Scans", false, { hint: "One per line: checkpoint | method | time" }), long("observations", "Observations")] },

  { id: "response-jobs", app: "patrols", label: "Response job", plural: "Response jobs", prefix: "RSP", sensitivity: "standard", read: ["ops.core"], write: ["ops.core"], employee: "optional", site: "optional",
    statuses: st([["received", "Received", "warning"], ["dispatched", "Dispatched", "info"], ["on-scene", "On scene", "info"], ["completed", "Completed", "success"], ["cancelled", "Cancelled"]]), initial: "received",
    transitions: [tr("received", "dispatched", "Dispatch", ["ops.core"]), tr("dispatched", "on-scene", "On scene", ["ops.core"]), tr(["on-scene", "dispatched"], "completed", "Complete", ["ops.core"], true), tr(["received", "dispatched"], "cancelled", "Cancel", ["ops.core"], true)],
    title: ["jobType", "premises"], columns: ["jobType", "premises", "receivedAt", "attendedAt"],
    fields: [pick("jobType", "Job type", ["Alarm activation", "Keyholder callout", "Incident callout", "Welfare visit", "Other"], true), text("premises", "Premises", true), when("receivedAt", "Received"), when("attendedAt", "Attended"), text("alarmReference", "Alarm or client reference"), long("outcome", "Outcome")] },

  { id: "keyholding", app: "patrols", label: "Key record", plural: "Keyholding", prefix: "KEY", sensitivity: "standard", read: ["patrols.manage", "ops.supervise"], write: ["patrols.manage"], employee: "optional", site: "required",
    statuses: st([["secure", "Held securely", "success"], ["signed-out", "Signed out", "warning"], ["missing", "Missing", "critical"]]), initial: "secure",
    transitions: [tr("secure", "signed-out", "Sign out", ["patrols.manage"]), tr("signed-out", "secure", "Return", ["patrols.manage"]), tr(["secure", "signed-out"], "missing", "Report missing", ["patrols.manage"], true)],
    title: ["keyRef", "description"], columns: ["keyRef", "description", "location"],
    note: "Do not record alarm codes or key codes here. Record where a key is held, who has it and when it moved.",
    fields: [text("keyRef", "Key reference", true), text("description", "Description", true), text("location", "Where it is held"), when("signedOutAt", "Signed out at"), when("returnedAt", "Returned at"), long("notes", "Notes")] },

  { id: "site-inspections", app: "patrols", label: "Site inspection", plural: "Site inspections", prefix: "SIN", sensitivity: "standard", read: ["ops.core"], write: ["ops.core"], employee: "optional", site: "required",
    statuses: st([["satisfactory", "Satisfactory", "success"], ["action-required", "Action required", "warning"], ["closed", "Actions closed", "success"]]), initial: "satisfactory",
    transitions: [tr("action-required", "closed", "Close actions", ["patrols.manage", "ops.supervise"], true)],
    title: ["date"], columns: ["date", "outcome"],
    fields: [date("date", "Inspection date", true), pick("outcome", "Outcome", ["Satisfactory", "Action required"], true), yes("perimeter", "Perimeter secure"), yes("lighting", "Lighting adequate"), yes("fireRoutes", "Fire routes clear"), yes("equipmentOk", "Equipment working"), long("observations", "Observations"), long("actions", "Actions required")] },

  // ---------------------------------------------------------------- COMMAND
  { id: "control-log", app: "command", label: "Control log entry", plural: "Control log", prefix: "CLG", sensitivity: "standard", read: ["command"], write: ["command"], site: "optional",
    statuses: st([["logged", "Logged", "success"]]), initial: "logged", locked: ["logged"], title: ["summary"], columns: ["summary", "category", "decision"],
    note: "Controller entries are not edited after the event. A correction is a new entry.",
    fields: [pick("category", "Category", ["Decision", "Instruction given", "Resource change", "Contact made", "Note"], true), text("summary", "Summary", true), long("decision", "Decision and reasoning")] },

  { id: "lone-worker", app: "command", label: "Lone worker check", plural: "Lone worker checks", prefix: "LWC", sensitivity: "standard", read: ["command", "ops.supervise"], write: ["command"], self: true, employee: "required", site: "optional",
    statuses: st([["active", "Timer running", "info"], ["safe", "Checked in safe", "success"], ["overdue", "Overdue", "critical"], ["resolved", "Resolved", "success"]]), initial: "active", locked: ["safe", "resolved"],
    transitions: [tr(["active", "overdue"], "resolved", "Resolve", ["command", "ops.supervise"], true)],
    title: ["location"], columns: ["location", "startedAt", "dueAt", "checkedInAt"],
    note: "Officers start and stop these timers from the mobile app. An overdue timer alerts control and supervisors; Vardren does not call emergency services.",
    fields: [text("location", "Where the officer is working"), when("startedAt", "Started"), when("dueAt", "Check-in due"), when("checkedInAt", "Checked in"), when("alertedAt", "Control alerted"), long("outcome", "Outcome")] },

  { id: "assistance-requests", app: "command", label: "Assistance request", plural: "Assistance requests", prefix: "AQR", sensitivity: "standard", read: ["command", "ops.supervise"], write: ["command"], self: true, employee: "required", site: "optional",
    statuses: st([["requested", "Requested", "warning"], ["assigned", "Colleague assigned", "info"], ["closed", "Closed", "success"]]), initial: "requested", locked: ["closed"],
    transitions: [tr("requested", "assigned", "Assign colleague", ["command", "ops.supervise"]), tr(["requested", "assigned"], "closed", "Close", ["command", "ops.supervise"], true)],
    title: ["reason"], columns: ["reason", "location", "requestedAt", "assignedTo"],
    fields: [text("reason", "Why a colleague is needed", true), text("location", "Location"), when("requestedAt", "Requested"), person("assignedTo", "Colleague sent"), long("notes", "Notes")] },

  { id: "escalations", app: "command", label: "Escalation", plural: "Escalations", prefix: "ESC", sensitivity: "standard", read: ["command"], write: ["command"], site: "optional",
    statuses: st([["raised", "Raised", "warning"], ["acknowledged", "Acknowledged", "info"], ["resolved", "Resolved", "success"]]), initial: "raised",
    transitions: [tr("raised", "acknowledged", "Acknowledge", ["command"]), tr(["raised", "acknowledged"], "resolved", "Resolve", ["command"], true)],
    title: ["summary"], columns: ["summary", "level", "dueBy"],
    fields: [text("summary", "What is being escalated", true), pick("level", "Level", ["Supervisor", "Duty manager", "Director", "Client"], true), when("dueBy", "Respond by"), long("detail", "Detail")] },

  { id: "major-incidents", app: "command", label: "Major incident", plural: "Major incidents", prefix: "MAJ", sensitivity: "standard", read: ["command"], write: ["command"], site: "optional",
    statuses: st([["declared", "Declared", "critical"], ["contained", "Contained", "warning"], ["stood-down", "Stood down", "success"]]), initial: "declared",
    transitions: [tr("declared", "contained", "Contained", ["command"], true), tr(["declared", "contained"], "stood-down", "Stand down", ["command"], true)],
    title: ["name"], columns: ["name", "commander", "declaredAt"],
    note: "Call the emergency services first. Vardren supports coordination and the record. It does not replace emergency response.",
    fields: [text("name", "Incident name", true), person("commander", "Incident commander"), when("declaredAt", "Declared at"), long("situation", "Situation", true), long("objectives", "Objectives"), long("log", "Coordination log")] },

  // ---------------------------------------------------------------- INTELLIGENCE
  { id: "persons", app: "intelligence", label: "Person record", plural: "Persons", prefix: "PER", sensitivity: "standard", read: ["records.persons"], write: ["intel.write"],
    statuses: st([["active", "Active", "success"], ["review", "Review due", "warning"], ["archived", "Archived"]]), initial: "active", transitions: [tr("active", "review", "Review due", ["intel.write"]), tr(["review", "active"], "archived", "Archive", ["intel.approve"], true), tr("review", "active", "Reviewed", ["intel.write"])],
    title: ["name"], columns: ["name", "descriptors", "basis", "reviewDate"],
    note: "Allegation, unverified intelligence and established findings are kept apart. Matching suggests records for a person to review. It never merges them. Records are not shared with other companies.",
    fields: [text("name", "Name or description", true), pick("basis", "Basis", ["Allegation", "Unverified intelligence", "Established finding"], true), text("descriptors", "Descriptors"), text("source", "Source", true), date("reviewDate", "Review date", true), long("notes", "Notes")] },

  { id: "vehicles", app: "intelligence", label: "Vehicle record", plural: "Vehicles", prefix: "VEH", sensitivity: "standard", read: ["records.persons"], write: ["intel.write"],
    statuses: st([["active", "Active", "success"], ["review", "Review due", "warning"], ["archived", "Archived"]]), initial: "active", transitions: [tr("active", "review", "Review due", ["intel.write"]), tr("review", "active", "Reviewed", ["intel.write"]), tr(["review", "active"], "archived", "Archive", ["intel.approve"], true)],
    title: ["registration"], columns: ["registration", "description", "basis"],
    fields: [text("registration", "Registration", true), text("description", "Make, model and colour"), pick("basis", "Basis", ["Allegation", "Unverified intelligence", "Established finding"], true), text("source", "Source"), date("reviewDate", "Review date"), long("notes", "Notes")] },

  { id: "locations", app: "intelligence", label: "Location", plural: "Locations", prefix: "LOC", sensitivity: "standard", read: ["intel.read"], write: ["intel.write"], site: "optional",
    statuses: st([["active", "Active", "success"], ["archived", "Archived"]]), initial: "active", transitions: [tr("active", "archived", "Archive", ["intel.write"])],
    title: ["name"], columns: ["name", "type", "repeatIncidents"],
    fields: [text("name", "Location", true), pick("type", "Type", ["Shop", "Car park", "Entrance", "Transport", "Public space", "Other"]), num("repeatIncidents", "Incidents in 28 days"), long("notes", "Notes")] },

  { id: "sightings", app: "intelligence", label: "Sighting", plural: "Sightings", prefix: "SIG", sensitivity: "standard", read: ["intel.read"], write: ["intel.write"], site: "optional",
    statuses: st([["recorded", "Recorded", "info"], ["verified", "Verified", "success"], ["unfounded", "Unfounded"]]), initial: "recorded", transitions: [tr("recorded", "verified", "Verify", ["intel.approve"], true), tr("recorded", "unfounded", "Unfounded", ["intel.approve"], true)],
    title: ["subject", "seenAt"], columns: ["subject", "seenAt", "observer"],
    fields: [text("subject", "Person or vehicle (reference)", true), when("seenAt", "Seen at", true), text("observer", "Observed by"), long("details", "What was seen", true)] },

  { id: "associations", app: "intelligence", label: "Association", plural: "Associations", prefix: "ASC", sensitivity: "standard", read: ["records.persons"], write: ["intel.write"],
    statuses: st([["proposed", "Proposed", "warning"], ["supported", "Supported", "success"], ["rejected", "Rejected"]]), initial: "proposed", transitions: [tr("proposed", "supported", "Supported by evidence", ["intel.approve"], true), tr("proposed", "rejected", "Reject", ["intel.approve"], true)],
    title: ["from", "to"], columns: ["from", "to", "relationship"],
    note: "Only record a relationship the evidence supports. Say what supports it.",
    fields: [text("from", "Record A", true), text("to", "Record B", true), text("relationship", "Relationship", true), long("support", "What supports this", true)] },

  { id: "warning-markers", app: "intelligence", label: "Warning marker", plural: "Warning markers", prefix: "WRN", sensitivity: "standard", read: ["intel.read"], write: ["intel.write"],
    statuses: st([["proposed", "Proposed", "warning"], ["active", "Active", "critical"], ["expired", "Expired"], ["withdrawn", "Withdrawn"]]), initial: "proposed",
    transitions: [tr("proposed", "active", "Approve", ["intel.approve"], true), tr("active", "expired", "Expire", ["intel.approve"]), tr(["proposed", "active"], "withdrawn", "Withdraw", ["intel.approve"], true)],
    title: ["subject", "warning"], columns: ["subject", "warning", "expiry"],
    note: "A warning marker must be based on evidence and carries an expiry. It is never permanent.",
    fields: [text("subject", "Person or vehicle (reference)", true), pick("warning", "Warning", ["Violence", "Weapons", "Theft", "Aggression to staff", "Medical", "Other"], true), long("basis", "Evidence for the marker", true), date("expiry", "Expires", true)] },

  { id: "intel-briefings", app: "intelligence", label: "Intelligence briefing", plural: "Intelligence briefings", prefix: "IBR", sensitivity: "standard", read: ["intel.read"], write: ["intel.approve"], site: "optional",
    statuses: st([["draft", "Draft"], ["approved", "Approved", "info"], ["distributed", "Distributed", "success"]]), initial: "draft", locked: ["distributed"],
    transitions: [tr("draft", "approved", "Approve", ["intel.approve"], true), tr("approved", "distributed", "Distribute", ["intel.approve"])],
    title: ["title"], columns: ["title", "audience"],
    fields: [text("title", "Title", true), text("audience", "Audience"), long("body", "Approved content", true)] },

  // ---------------------------------------------------------------- OPERATIONS (extras)
  { id: "safeguarding", app: "operations", label: "Safeguarding record", plural: "Safeguarding", prefix: "SFG", sensitivity: "health", read: ["ops.supervise"], write: ["ops.core"], site: "optional",
    statuses: st([["reported", "Reported", "warning"], ["lead-reviewing", "With safeguarding lead", "info"], ["referred", "Referred", "info"], ["closed", "Closed", "success"]]), initial: "reported",
    transitions: [tr("reported", "lead-reviewing", "Assign to safeguarding lead", ["ops.supervise"]), tr("lead-reviewing", "referred", "Record referral", ["ops.supervise"], true), tr(["lead-reviewing", "referred", "reported"], "closed", "Close", ["ops.supervise"], true)],
    title: ["concern"], columns: ["concern", "lead", "followUp"],
    note: "Restricted. Visible to supervisors and the safeguarding lead only. Administrators do not see these automatically.",
    fields: [text("concern", "Nature of concern", true), text("personAtRisk", "Person at risk (initials or reference)", true), long("immediateRisks", "Immediate risks"), long("actions", "Actions taken"), long("referral", "Referral information"), person("lead", "Responsible safeguarding lead"), date("followUp", "Follow-up date")] },

  { id: "property", app: "operations", label: "Property record", plural: "Property register", prefix: "PRP", sensitivity: "standard", read: ["ops.core"], write: ["ops.core"], site: "optional", employee: "optional",
    statuses: st([["logged", "Logged and stored", "info"], ["police", "Held for police", "warning"], ["returned", "Returned", "success"], ["disposed", "Disposed", "neutral"]]), initial: "logged",
    transitions: [tr("logged", "police", "Handed to police", ["ops.core"], true), tr("logged", "returned", "Returned to owner", ["ops.core"], true), tr("logged", "disposed", "Dispose", ["ops.supervise"], true)],
    title: ["item"], columns: ["item", "propertyType", "storage", "heldFor"],
    fields: [text("item", "Item", true), pick("propertyType", "Type", ["Lost property", "Found property", "Recovered merchandise", "Held for police", "Returned item"], true), text("storage", "Storage location", true), text("heldFor", "Owner or held for"), long("transfers", "Transfer history"), long("disposal", "Disposal or return details")] },

  // ---------------------------------------------------------------- CLIENT PORTAL
  { id: "portal-reports", app: "portal", label: "Client report", plural: "Client reports", prefix: "CRP", sensitivity: "standard", read: ["clients.read"], write: ["clients.manage"], site: "optional",
    statuses: st([["draft", "Draft"], ["approved", "Approved", "info"], ["published", "Visible to client", "success"], ["withdrawn", "Withdrawn"]]), initial: "draft", locked: ["published"],
    transitions: [tr("draft", "approved", "Approve", ["clients.manage"], true), tr("approved", "published", "Publish to client", ["clients.manage"]), tr(["approved", "published"], "withdrawn", "Withdraw", ["clients.manage"], true)],
    title: ["title"], columns: ["title", "client", "period"],
    note: "A client sees only what is explicitly published here, for their own contracts and sites. Internal HR records and intelligence are never shown.",
    fields: [text("title", "Report", true), text("client", "Client", true), text("period", "Period"), long("summary", "Summary for the client", true), num("shiftCoverage", "Shift coverage (%)"), num("patrolCompletion", "Patrol completion (%)"), num("incidents", "Incidents")] },

  { id: "report-templates", app: "analytics", label: "Report template", plural: "Saved reports", prefix: "RPT", sensitivity: "standard", read: ["reports"], write: ["reports"],
    statuses: st([["active", "Active", "success"], ["retired", "Retired"]]), initial: "active", transitions: [tr("active", "retired", "Retire", ["reports"])],
    title: ["name"], columns: ["name", "area", "schedule", "recipients"],
    fields: [text("name", "Report", true), pick("area", "Area", ["Operations", "Intelligence", "Workforce", "HR", "Recruitment", "Compliance", "Payroll", "Clients", "Patrols", "Assets"], true), pick("schedule", "Schedule", ["On demand", "Daily", "Weekly", "Monthly"]), text("recipients", "Recipients"), long("filters", "Filters and notes")] },
];

export const collectionById = (id: string) => collections.find((item) => item.id === id);
