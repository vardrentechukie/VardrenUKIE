import type { App, AppGroup, AppId, NavItem, NavRedirect } from "./types";

const c = (id: string, label: string, collection: string, extra: { statuses?: readonly string[] } = {}) => ({ id, label, kind: "collection" as const, collection, ...extra });
const l = (id: string, label: string, section: string, tab?: string, needs?: App["nav"][number]["needs"]) => ({ id, label, kind: "legacy" as const, section, tab, needs });
const v = (id: string, label: string, view: string, needs?: App["nav"][number]["needs"]) => ({ id, label, kind: "view" as const, view, needs });

/** Folds a section into another: it leaves the side rail and search, and its address redirects. */
/** A filtered list that now lives behind a status filter on its parent page. It leaves the rail, but figures that link to the filtered list still open it. */
const tucked = <T extends NavItem>(item: T): T => ({ ...item, hidden: true });
const folded = <T extends NavItem>(item: T, app: AppId, nav: string): T => ({ ...item, hidden: true, redirect: { app, nav } });

export const groupLabels: Record<AppGroup, string> = { security: "Security operations", people: "People and workforce", business: "Business management" };

/**
 * The application suite. Each application has its own navigation, dashboard and permissions, and they share one database and one sign-in.
 * Applications appear according to the member's permissions and the company's subscription.
 */
export const apps: App[] = [
  { id: "operations", name: "Operations", group: "security", icon: "ClipboardList", description: "Incidents, occurrence book, notebook, statements, medical and safeguarding.", needs: ["ops.core"], nav: [
    v("overview", "Overview", "dashboard"),
    l("incidents", "Incidents", "Incidents"),
    l("occurrence", "Occurrence book", "Daily occurrence"),
    l("statements", "Statements", "Records", "statement"),
    l("handover", "Handover", "Control", "handover"),
    folded({ id: "notebook", label: "Pocket notebook", kind: "mobile", screen: "notebook" }, "operations", "occurrence"),
    l("medical", "Medical reports", "Records", "medical", ["medical.firstaid", "medical.clinical"]),
    c("safeguarding", "Safeguarding", "safeguarding"),
    c("property", "Property register", "property"),
  ] },
  { id: "command", name: "Command", group: "security", icon: "Radio", description: "Live board, dispatch, resources, welfare, escalations and major incidents.", needs: ["command", "ops.supervise"], nav: [
    v("overview", "Overview", "dashboard"),
    l("board", "Live board", "Control", "board"),
    v("bookons", "Book-ons", "today"),
    l("dispatch", "Dispatch", "Control", "dispatch"),
    l("welfare", "Welfare", "Control", "welfare"),
    c("escalations", "Escalations", "escalations"),
    c("log", "Control log", "control-log"),
    c("lone-worker", "Lone worker", "lone-worker"),
    c("assistance", "Assistance requests", "assistance-requests"),
    l("briefings", "Briefings", "Control", "briefing"),
    c("major", "Major incidents", "major-incidents"),
    l("emergency", "Emergency activations", "Control", "emergency"),
    folded(l("handover", "Controller handover", "Control", "handover"), "operations", "handover"),
  ] },
  { id: "intelligence", name: "Intelligence", group: "security", icon: "Eye", description: "Intelligence reports, persons, vehicles, exclusions, warning markers and briefings.", needs: ["intel.read"], nav: [
    v("overview", "Overview", "dashboard"),
    l("reports", "Intelligence reports", "Intelligence"),
    c("persons", "Persons", "persons"),
    c("vehicles", "Vehicles", "vehicles"),
    c("markers", "Warning markers", "warning-markers"),
    l("exclusions", "Exclusions", "Records", "exclusion"),
    c("locations", "Locations", "locations"),
    c("sightings", "Sightings", "sightings"),
    c("associations", "Associations", "associations"),
    c("briefings", "Intelligence briefings", "intel-briefings"),
  ] },
  { id: "communications", name: "Communications", group: "security", icon: "MessagesSquare", description: "Channels, direct messages, broadcasts, retention and client guest channels.", needs: ["ops.core"], nav: [
    l("messages", "Messages", "Communications"),
  ] },
  { id: "patrols", name: "Patrols & Response", group: "security", icon: "Route", description: "Routes, checkpoints, schedules, active patrols, response jobs and keyholding.", needs: ["ops.core"], nav: [
    v("overview", "Overview", "dashboard"),
    c("runs", "Active patrols", "patrol-runs"),
    tucked(c("exceptions", "Missed checkpoints", "patrol-runs", { statuses: ["exceptions", "missed", "aborted"] })),
    c("jobs", "Response jobs", "response-jobs"),
    c("routes", "Patrol routes", "patrol-routes"),
    c("schedules", "Patrol schedules", "patrol-schedules"),
    c("checkpoints", "Checkpoints", "checkpoints"),
    c("keys", "Keyholding", "keyholding", {}),
    c("inspections", "Site inspections", "site-inspections"),
    l("history", "Patrol records", "Control", "patrol"),
  ] },
  { id: "evidence", name: "Evidence", group: "security", icon: "FileSearch", description: "Protected originals, hashes, chain of custody, redacted copies and disclosure.", needs: ["evidence"], nav: [
    l("vault", "Evidence vault", "Records", "evidence"),
    l("disclosure", "Disclosure packages", "Records", "disclosure", ["ops.supervise"]),
  ] },

  { id: "hr", name: "Human Resources", group: "people", icon: "Users", description: "Employee records, contracts, onboarding, leave, absence, cases and offboarding.", needs: ["hr.directory", "hr.manage"], nav: [
    v("overview", "Overview", "dashboard"),
    v("employees", "Employees", "employees", ["hr.directory"]),
    c("leave", "Leave", "leave-requests"),
    c("absence", "Absence", "absences"),
    c("onboarding", "Onboarding", "onboarding-tasks"),
    v("probation", "Probation", "probation", ["hr.manage"]),
    c("cases", "Employee relations", "employee-cases"),
    c("organisation", "Organisation", "org-units"),
    c("contracts", "Contracts", "contracts"),
    c("performance", "Performance", "performance-reviews"),
    v("calibration", "Review calibration", "review-calibration", ["hr.manage"]),
    c("health", "Occupational health", "occupational-health"),
    c("benefits", "Benefits", "benefits"),
    folded(c("policies", "Policies", "policies"), "documents", "policies"),
    c("requests", "HR requests", "hr-requests"),
    v("acknowledgements", "Policy acknowledgements", "policy-acknowledgements", ["hr.manage"]),
    c("offboarding", "Offboarding", "offboarding"),
    v("reporting", "People reports", "reporting", ["hr.manage"]),
  ] },
  { id: "workforce", name: "Workforce", group: "people", icon: "CalendarClock", description: "Rostering, open shifts, availability, time and attendance, timesheets and coverage.", needs: ["workforce.read"], nav: [
    v("today", "Today", "today"),
    v("roster", "Schedule", "roster"),
    v("open", "Open shifts", "open-shifts"),
    v("coverage", "Sites and cover", "cover"),
    c("attendance", "Time and attendance", "attendance"),
    v("timesheets", "Timesheets", "timesheets"),
    c("swaps", "Shift swaps", "shift-swaps"),
    v("overview", "Overview", "dashboard"),
    c("shifts", "All shifts", "shifts"),
    c("availability", "Availability", "availability"),
    c("templates", "Shift templates", "shift-templates"),
    c("overtime", "Overtime", "overtime"),
    tucked(v("exceptions", "Exceptions", "attendance-exceptions")),
    c("working-time", "Working time exceptions", "working-time-exceptions"),
    v("costs", "Labour costs", "labour-costs", ["payroll.manage", "workforce.manage"]),
  ] },
  { id: "compliance", name: "Training & Compliance", group: "people", icon: "BadgeCheck", description: "SIA licensing, vetting, right to work, qualifications, training and the compliance matrix.", needs: ["compliance.read"], nav: [
    v("overview", "Overview", "dashboard"),
    v("matrix", "Compliance matrix", "compliance-matrix"),
    c("licences", "SIA licensing", "licences"),
    c("training", "Training records", "training-records"),
    c("qualifications", "Qualifications", "qualifications"),
    c("vetting", "Vetting", "vetting"),
    c("rtw", "Right to work", "right-to-work"),
    c("courses", "Training courses", "training-courses"),
    c("learning", "Learning", "learning-modules"),
    c("competency", "Competency", "competencies"),
    c("inductions", "Site inductions", "site-inductions"),
    folded(v("audit", "Audit preparation", "compliance-audit"), "compliance", "matrix"),
  ] },
  { id: "recruitment", name: "Recruitment", group: "people", icon: "UserPlus", description: "Vacancies, applicants, interviews, offers and conversion to employee records.", needs: ["recruitment"], nav: [
    v("overview", "Overview", "dashboard"),
    v("pipeline", "Pipeline", "pipeline"),
    c("vacancies", "Vacancies", "vacancies"),
    c("applicants", "Applicants", "applicants"),
    c("plans", "Interview plans", "interview-plans"),
    c("interviews", "Interviews", "interviews"),
    c("offers", "Offers", "offers"),
    tucked(c("pool", "Talent pool", "applicants", { statuses: ["talent-pool"] })),
    v("retention", "Candidate data", "retention", ["recruitment"]),
  ] },
  { id: "workplace", name: "My Workplace", group: "people", icon: "Briefcase", description: "Your shifts, leave, absence, payslips, training, documents and HR requests.", needs: [], nav: [
    v("shifts", "My calendar", "my-calendar"),
    v("claim", "Open shifts", "claim-shifts"),
    v("home", "Home", "dashboard"),
    c("leave", "Request leave", "leave-requests"),
    c("absence", "Report absence", "absences"),
    c("timesheets", "My timesheets", "timesheets"),
    v("payslips", "Payslips", "my-payslips"),
    c("oldpay", "Earlier payslips (imported)", "payslips"),
    c("attendance", "My attendance", "attendance"),
    c("swaps", "Shift swaps", "shift-swaps"),
    c("expenses", "Expenses", "expenses"),
    c("training", "My training", "training-records"),
    c("licences", "My licences", "licences"),
    folded(c("policies", "Policies", "policies"), "documents", "policies"),
    c("requests", "HR requests", "hr-requests"),
    v("reviews", "My reviews", "my-reviews"),
    v("read", "Policies to read", "my-policies"),
    v("profile", "My profile", "my-profile"),
  ] },
  { id: "payroll", name: "Payroll", group: "people", icon: "Banknote", description: "Pay periods, rates, timesheets, overtime, expenses, review, export and payslips.", needs: ["payroll.manage"], nav: [
    v("overview", "Overview", "dashboard"),
    c("periods", "Pay periods", "pay-periods"),
    v("review", "Payroll review", "payroll-review"),
    v("runs", "Pay runs", "pay-runs", ["payroll.manage"]),
    v("layouts", "Export layouts", "export-layouts", ["payroll.manage"]),
    v("payset", "Payroll settings", "payroll-settings", ["payroll.manage"]),
    folded(c("timesheets", "Timesheets", "timesheets"), "workforce", "timesheets"),
    c("rates", "Pay rates", "pay-rates"),
    c("exports", "Payroll export", "payroll-exports"),
    folded(c("overtime", "Overtime", "overtime"), "workforce", "overtime"),
    c("allowances", "Allowances", "allowances"),
    c("expenses", "Expenses", "expenses"),
    c("deductions", "Deductions", "deductions"),
    tucked(c("payslips", "Imported payslip records", "payslips")),
    folded(v("costs", "Labour costing", "labour-costs"), "workforce", "costs"),
  ] },

  { id: "clients", name: "Clients & Sites", group: "business", icon: "Building2", description: "Clients, contracts, sites, assignment instructions, risk assessments and service levels.", needs: ["clients.read"], nav: [
    v("overview", "Overview", "dashboard"),
    c("clients", "Clients", "clients"),
    v("sites", "Sites", "sites"),
    folded(c("instructions", "Assignment instructions", "assignment-instructions"), "documents", "instructions"),
    folded(c("risk", "Risk assessments", "risk-assessments"), "documents", "risk"),
    c("contracts", "Contracts", "client-contracts"),
    c("contacts", "Client contacts", "client-contacts"),
    folded(c("emergency", "Emergency procedures", "emergency-procedures"), "documents", "emergency"),
    c("performance", "Service levels", "service-levels"),
  ] },
  { id: "assets", name: "Assets", group: "business", icon: "Package", description: "Radios, cameras, phones, uniforms, keys and vehicles: issue, return, inspection and maintenance.", needs: ["ops.core"], nav: [
    folded(v("overview", "Overview", "dashboard"), "assets", "register"),
    c("register", "Asset register", "assets"),
    c("inspections", "Inspections", "asset-inspections"),
    c("maintenance", "Maintenance", "asset-maintenance"),
  ] },
  { id: "documents", name: "Documents & Forms", group: "business", icon: "FileText", description: "Document library, policies, smart forms and submissions.", needs: ["ops.core"], nav: [
    l("forms", "Forms", "Records", "forms"),
    c("policies", "Policies", "policies"),
    c("instructions", "Assignment instructions", "assignment-instructions"),
    c("risk", "Risk assessments", "risk-assessments"),
    c("emergency", "Emergency procedures", "emergency-procedures"),
    l("codes", "Reference library", "Codes"),
  ] },
  { id: "analytics", name: "Analytics", group: "business", icon: "BarChart3", description: "Operations, workforce, HR, recruitment, compliance, payroll and client reporting.", needs: ["reports", "ops.supervise"], nav: [
    v("overview", "Business overview", "dashboard"),
    l("operations", "Operational insights", "Insights"),
    folded(v("workforce", "Workforce", "analytics-workforce", ["workforce.read"]), "workforce", "overview"),
    folded(v("hr", "HR", "analytics-hr", ["hr.manage"]), "hr", "overview"),
    folded(v("compliance", "Compliance", "analytics-compliance", ["compliance.read"]), "compliance", "overview"),
    c("saved", "Saved reports", "report-templates"),
  ] },
  { id: "portal", name: "Client Portal", group: "business", icon: "Handshake", description: "Reports and service performance published to your clients.", needs: ["clients.read"], nav: [
    v("overview", "Overview", "dashboard"),
    c("reports", "Client reports", "portal-reports"),
    l("requests", "Client requests", "Records", "request"),
  ] },
  { id: "admin", name: "Administration", group: "business", icon: "Settings2", description: "Organisation, users, permissions, applications, sites, security, devices and audit.", needs: ["admin"], nav: [
    l("settings", "Settings", "Administration"),
    folded(v("applications", "Applications", "applications"), "admin", "settings"),
  ] },
];

export const appById = (id: string) => apps.find((app) => app.id === id);
export const isAppId = (value: string): value is AppId => apps.some((app) => app.id === value);

type Layout = readonly (readonly [label: string | null, ids: readonly string[]])[];
/**
 * How each application's sections are grouped in its side rail. Overview (or the page people use most) comes first.
 * Sections the person may not open simply drop out; a section not listed here still appears, under "More", so nothing is lost.
 */
const navLayouts: Partial<Record<AppId, Layout>> = {
  operations: [[null, ["overview"]], ["Log", ["incidents", "occurrence", "notebook", "handover"]], ["Records", ["statements", "property"]], ["Care", ["medical", "safeguarding"]]],
  command: [[null, ["overview"]], ["Live", ["board", "bookons", "dispatch"]], ["Safety", ["welfare", "lone-worker", "assistance", "escalations", "emergency", "major"]], ["Record", ["log", "briefings", "handover"]]],
  intelligence: [[null, ["overview"]], ["Reports", ["reports", "briefings"]], ["People and vehicles", ["persons", "vehicles", "markers", "exclusions"]], ["Places and links", ["locations", "sightings", "associations"]]],
  patrols: [[null, ["overview"]], ["Live", ["runs", "exceptions", "jobs"]], ["Set-up", ["routes", "schedules", "checkpoints"]], ["Records", ["keys", "inspections", "history"]]],
  hr: [[null, ["overview"]], ["People", ["employees", "organisation"]], ["Time off", ["leave", "absence"]], ["Joining and leaving", ["onboarding", "probation", "offboarding"]], ["Employment", ["contracts", "performance", "calibration", "benefits", "policies", "acknowledgements", "requests"]], ["Restricted", ["cases", "health"]], ["Insight", ["reporting"]]],
  workforce: [["Plan", ["roster", "open", "coverage", "shifts", "templates", "availability"]], ["Time", ["today", "attendance", "exceptions", "working-time"]], ["Approvals", ["timesheets", "overtime", "swaps"]], ["Insight", ["overview", "costs"]]],
  compliance: [[null, ["overview"]], ["Checks", ["matrix", "licences", "vetting", "rtw"]], ["Training", ["training", "qualifications", "courses", "learning", "competency"]], ["Sites", ["inductions"]], ["Audit", ["audit"]]],
  recruitment: [[null, ["overview", "pipeline"]], ["Hiring", ["vacancies", "applicants", "plans", "interviews", "offers", "pool", "retention"]]],
  workplace: [[null, ["home", "shifts", "claim"]], ["Time off", ["leave", "absence"]], ["Time and pay", ["timesheets", "attendance", "swaps", "payslips", "oldpay", "expenses"]], ["Records", ["training", "licences", "policies", "read", "reviews", "requests", "profile"]]],
  payroll: [[null, ["overview"]], ["Run", ["periods", "runs", "review", "exports"]], ["Inputs", ["timesheets", "overtime", "expenses", "rates", "allowances", "deductions"]], ["Output", ["payslips", "costs"]], ["Setup", ["layouts", "payset"]]],
  clients: [[null, ["overview"]], ["Clients", ["clients", "contacts", "contracts", "performance"]], ["Sites", ["sites", "instructions", "risk", "emergency"]]],
  assets: [[null, ["overview", "register"]], ["Care", ["inspections", "maintenance"]]],
  documents: [["Library", ["forms", "policies", "codes"]], ["Site documents", ["instructions", "risk", "emergency"]]],
  analytics: [[null, ["overview"]], ["Areas", ["operations", "workforce", "hr", "compliance"]], ["Reports", ["saved"]]],
  portal: [[null, ["overview"]], ["Clients", ["reports", "requests"]]],
};

export type NavGroup = { label: string | null; items: NavItem[] };
/** An application's sections in the order and groups shown in the side rail. Only sections the person can open are passed in. */
export function navGroups(app: Pick<App, "id" | "nav">): NavGroup[] {
  const nav = app.nav.filter((entry) => !entry.hidden);
  const layout = navLayouts[app.id];
  if (!layout) return [{ label: null, items: [...nav] }];
  const placed = new Set<string>();
  const groups: NavGroup[] = layout.map(([label, ids]) => ({ label, items: ids.flatMap((id) => { const item = nav.find((entry) => entry.id === id); if (!item || placed.has(id)) return []; placed.add(id); return [item]; }) }));
  const rest = nav.filter((entry) => !placed.has(entry.id));
  if (rest.length) groups.push({ label: "More", items: [...rest] });
  return groups.filter((group) => group.items.length);
}
/** The section an application opens on. */
export const entryNav = (app: Pick<App, "id" | "nav">) => navGroups(app)[0]?.items[0]?.id ?? app.nav[0]?.id;
/** Sections in the order the side rail shows them. */
export const orderedNav = (app: Pick<App, "id" | "nav">) => navGroups(app).flatMap((group) => group.items);

/**
 * The sidebar, grouped by the job people are doing rather than by application.
 * Applications missing from someone's permissions or plan simply drop out; an area with nothing left is hidden.
 * "Settings" (administration) is pinned to the bottom of the sidebar separately.
 */
export const sidebarAreas: { id: string; label: string | null; apps: AppId[] }[] = [
  { id: "mine", label: null, apps: ["workplace", "communications"] },
  { id: "operations", label: "Operations", apps: ["command", "operations", "patrols", "intelligence", "evidence"] },
  { id: "workforce", label: "Workforce", apps: ["workforce", "hr", "compliance", "recruitment", "payroll"] },
  { id: "clients", label: "Clients", apps: ["clients", "portal"] },
  { id: "business", label: "Business", apps: ["assets", "documents", "analytics"] },
];

/** Shorter names for the sidebar, where space is tight. The application keeps its full name on its own pages. */
export const sidebarNames: Partial<Record<AppId, string>> = { workplace: "My work", communications: "Messages", command: "Control room", operations: "Incidents and records", patrols: "Patrols", hr: "People", compliance: "Compliance", clients: "Clients and sites", portal: "Client portal", documents: "Documents", analytics: "Reports", admin: "Settings" };

/**
 * Applications that share one sidebar entry and one side rail. The first member is the lead: the entry opens on it.
 * Each member keeps its own id, URL and permissions, so links and access are unchanged.
 */
export const destinations: { id: AppId; label: string; members: readonly AppId[] }[] = [
  { id: "command", label: "Control room", members: ["command", "patrols"] },
  { id: "operations", label: "Incidents and records", members: ["operations", "evidence"] },
  { id: "hr", label: "People", members: ["hr", "recruitment", "compliance"] },
  { id: "clients", label: "Clients and sites", members: ["clients", "portal"] },
  { id: "documents", label: "Library and assets", members: ["documents", "assets"] },
];

export const destinationOf = (id: string) => destinations.find((entry) => entry.members.includes(id as AppId));

/**
 * The twelve modules a company switches on and buys. A module is one or more applications that share a sidebar entry, a plan entitlement
 * and an on/off switch. Its id is its lead application's id, so entitlements stored against that application still apply. Permissions are
 * unchanged: each section still checks who may open it. "My work" and "Settings" come with every plan.
 */
export type SuiteModule = { id: AppId; label: string; description: string; members: readonly AppId[]; included?: boolean };
const moduleDescriptions: Partial<Record<AppId, string>> = {
  command: "Live board, dispatch, welfare, lone worker, escalations, patrol routes, response jobs and keyholding.",
  operations: "Incidents, occurrence book, statements, medical, safeguarding, property and evidence.",
  hr: "Employee records, contracts, leave and absence, recruitment, SIA licensing, vetting and training.",
  clients: "Clients, contracts, sites, service levels, and the reports you publish to clients.",
  documents: "Forms, policies, site documents, reference library and the asset register.",
};
export const modules: SuiteModule[] = apps
  .filter((app) => { const group = destinationOf(app.id); return !group || group.members[0] === app.id; })
  .map((app) => { const group = destinationOf(app.id); return { id: app.id, label: group?.label ?? sidebarNames[app.id] ?? app.name, description: moduleDescriptions[app.id] ?? app.description, members: group?.members ?? [app.id], included: app.id === "workplace" || app.id === "admin" }; });
export const moduleOf = (id: string) => modules.find((entry) => entry.members.includes(id as AppId));
/**
 * Whether a plan includes an application. `granted` is the list stored against the company (null means every module). An id stored against any
 * application of a module grants the whole module, so plans saved before applications were grouped keep working. "My work" and "Settings" come with every plan.
 */
export const planIncludes = (granted: readonly string[] | null, appId: string) => {
  const entry = moduleOf(appId);
  if (!entry) return false;
  return entry.included === true || granted === null || granted.some((id) => moduleOf(id)?.id === entry.id);
};
/** The applications of the same destination that this person can open, lead first. An application on its own returns just itself. */
export function destinationApps<T extends { id: string }>(app: T, available: readonly T[]): T[] {
  const group = destinationOf(app.id);
  if (!group) return [app];
  const list = group.members.flatMap((id) => available.filter((entry) => entry.id === id));
  return list.length ? list : [app];
}
/** True when the sidebar should leave this application out because its destination's lead application is shown instead. */
export const foldedIntoLead = (id: string, available: readonly { id: string }[]) => {
  const group = destinationOf(id);
  if (!group) return false;
  const lead = group.members.find((member) => available.some((entry) => entry.id === member));
  return !!lead && lead !== id;
};
/** The name to show for an application in the sidebar, top bar and Theo: its destination's name when it shares one. */
export const destinationLabel = (id: AppId, fallback: string) => destinationOf(id)?.label ?? sidebarNames[id] ?? fallback;

const isOverview = (entry: NavItem) => entry.kind === "view" && entry.view === "dashboard" && !entry.hidden;
/** The application whose overview stands for a shared destination: the first member this person can open. */
const overviewLead = (id: string, available: readonly { id: string; nav: readonly NavItem[] }[]) => {
  const group = destinationOf(id);
  return group?.members.map((member) => available.find((entry) => entry.id === member)).find((entry) => entry?.nav.some(isOverview));
};
/** True when an application's overview is shown by another member of the same destination, so the rail lists only one. */
export const overviewFolded = (appId: string, entry: NavItem, available: readonly { id: string; nav: readonly NavItem[] }[]) => isOverview(entry) && !!overviewLead(appId, available) && overviewLead(appId, available)?.id !== appId;
/** The applications whose figures a destination's overview combines. An application outside any destination shows only its own. */
export const overviewApps = (appId: string, available: readonly { id: string; nav: readonly NavItem[] }[]) => {
  const group = destinationOf(appId);
  if (!group) return [appId];
  const members = group.members.filter((member) => available.some((entry) => entry.id === member && entry.nav.some(isOverview)));
  return members.length ? members : [appId];
};

/**
 * Where a section address really goes. Folded sections and shared overviews redirect to the section that now holds their content,
 * but only when the person can open that section. Otherwise the original entry stays, so nobody is sent to a page they cannot use.
 * `available` is the person's own list of applications, already limited to what they may open.
 */
export function resolveNav(available: readonly { id: string; nav: readonly NavItem[] }[], appId: string, navId: string): { app: string; nav: string } {
  let current = { app: appId, nav: navId };
  for (let hop = 0; hop < 3; hop++) {
    const app = available.find((entry) => entry.id === current.app);
    const entry = app?.nav.find((item) => item.id === current.nav);
    if (!app || !entry) return current;
    let next: { app: string; nav: string } | null = null;
    if (entry.redirect) next = { app: entry.redirect.app, nav: entry.redirect.nav };
    else if (overviewFolded(app.id, entry, available)) { const lead = overviewLead(app.id, available)!; next = { app: lead.id, nav: lead.nav.find(isOverview)!.id }; }
    if (!next || !available.some((candidate) => candidate.id === next!.app && candidate.nav.some((item) => item.id === next!.nav))) return current;
    current = next;
  }
  return current;
}
export type { NavRedirect };
