/**
 * The central route registry for the single-domain, path-based architecture (vardren.co.uk, no subdomains).
 * Navigation, redirects, breadcrumbs and links take their paths from here instead of repeating route strings.
 *
 * "planned" routes are the agreed target and have no page yet: never link to one, and never add a placeholder page for one.
 * Move a route to "live" in the same change that builds its page. Paths are lowercase, kebab-case and resource based; `[name]`
 * marks an immutable record identifier. Organisation names never appear in signed-in paths (public careers pages are the exception).
 */
import type { AppId } from "./suite/types";

export const routeAreas = ["marketing", "auth", "company", "officer", "command", "client", "careers", "theo", "admin", "account"] as const;
export type RouteArea = (typeof routeAreas)[number];

const target: Record<RouteArea, string> = {
  marketing: "/ /platform /modules /modules/[slug] /solutions /solutions/[slug] /security /integrations /pricing /about /our-story /contact /book-demo /resources /legal/privacy /legal/terms /legal/cookies /help",
  auth: "/login /logout /activate /forgot-password /reset-password /verify-email /mfa /mfa/setup /mfa/recovery /invite/[token] /select-organisation /launchpad /access-denied /session-expired",
  company: "/company /company/overview /company/notifications /company/tasks /company/search /company/workforce /company/workforce/roster /company/workforce/shifts /company/workforce/shifts/[id] /company/workforce/availability /company/workforce/open-shifts /company/workforce/shift-swaps /company/workforce/attendance /company/workforce/timesheets /company/workforce/payroll /company/workforce/pay-rules /company/workforce/coverage /company/workforce/forecasting /company/people /company/people/employees /company/people/employees/[id] /company/people/departments /company/people/organisation-chart /company/people/contracts /company/people/leave /company/people/absence /company/people/expenses /company/people/performance /company/people/probation /company/people/disciplinary /company/people/grievances /company/people/onboarding /company/people/offboarding /company/recruitment /company/recruitment/vacancies /company/recruitment/applicants /company/recruitment/applicants/[id] /company/recruitment/interviews /company/recruitment/offers /company/recruitment/vetting /company/recruitment/references /company/recruitment/screening /company/compliance /company/compliance/licences /company/compliance/training /company/compliance/qualifications /company/compliance/inductions /company/compliance/expirations /company/compliance/policies /company/compliance/audits /company/compliance/risk-register /company/operations /company/operations/incidents /company/operations/incidents/new /company/operations/incidents/[id] /company/operations/cases /company/operations/occurrence-book /company/operations/pocket-notebook /company/operations/statements /company/operations/evidence /company/operations/medical /company/operations/safeguarding /company/operations/accidents /company/operations/patrols /company/operations/keyholding /company/operations/lost-property /company/operations/visitors /company/operations/handovers /company/intelligence /company/intelligence/reports /company/intelligence/people /company/intelligence/vehicles /company/intelligence/sightings /company/intelligence/exclusions /company/intelligence/flags /company/communications /company/communications/channels /company/communications/channels/[id] /company/communications/messages /company/communications/messages/[id] /company/communications/announcements /company/clients /company/clients/[id] /company/contracts /company/contracts/[id] /company/sites /company/sites/[id] /company/sites/[id]/instructions /company/sites/[id]/risk-assessments /company/sites/[id]/coverage /company/assets /company/documents /company/analytics /company/reports /company/reports/builder /company/reports/scheduled /company/reports/exports /company/settings /company/settings/general /company/settings/branding /company/settings/users /company/settings/roles /company/settings/permissions /company/settings/integrations /company/settings/notifications /company/settings/billing /company/settings/security /company/settings/audit /company/settings/theo",
  officer: "/officer /officer/home /officer/shifts /officer/shifts/[id] /officer/open-shifts /officer/availability /officer/attendance /officer/timesheets /officer/duties /officer/incidents /officer/incidents/new /officer/incidents/[id] /officer/occurrence-book /officer/pocket-notebook /officer/statements /officer/evidence /officer/medical /officer/patrols /officer/patrols/[id] /officer/check-calls /officer/welfare /officer/handover /officer/assignment-instructions /officer/hr /officer/hr/leave /officer/hr/absence /officer/hr/expenses /officer/hr/documents /officer/hr/payslips /officer/training /officer/licences /officer/messages /officer/notifications /officer/theo /officer/profile /officer/settings /officer/sync /officer/offline",
  command: "/command /command/live /command/map /command/dispatch /command/incidents /command/incidents/[id] /command/resources /command/officers /command/sites /command/alerts /command/lone-worker /command/check-calls /command/welfare /command/mobile-response /command/alarm-response /command/keyholding /command/patrols /command/control-log /command/handovers /command/communications /command/reports /command/theo /command/settings",
  client: "/client /client/overview /client/sites /client/sites/[id] /client/contracts /client/coverage /client/incidents /client/incidents/[id] /client/patrols /client/service-performance /client/service-requests /client/complaints /client/reports /client/documents /client/messages /client/notifications /client/settings",
  careers: "/careers /careers/[organisation] /careers/[organisation]/vacancies /careers/[organisation]/vacancies/[id] /careers/[organisation]/vacancies/[id]/apply /candidate /candidate/applications /candidate/applications/[id] /candidate/documents /candidate/vetting /candidate/references /candidate/interviews /candidate/offers /candidate/onboarding /candidate/profile",
  theo: "/theo /theo/chat /theo/chat/[conversationId] /theo/history /theo/search /theo/knowledge /theo/knowledge/[documentId] /theo/memory /theo/automations /theo/automations/new /theo/automations/[id] /theo/actions /theo/actions/[id] /theo/outputs /theo/outputs/[id] /theo/voice /theo/settings /theo/usage",
  admin: "/admin /admin/announcements /admin/overview /admin/organisations /admin/organisations/new /admin/organisations/[id] /admin/organisations/[id]/users /admin/organisations/[id]/subscription /admin/organisations/[id]/entitlements /admin/organisations/[id]/usage /admin/organisations/[id]/security /admin/users /admin/subscriptions /admin/plans /admin/billing /admin/invoices /admin/feature-flags /admin/onboarding /admin/support /admin/support/tickets /admin/support/tickets/[id] /admin/theo /admin/theo/models /admin/theo/usage /admin/theo/costs /admin/theo/settings /admin/theo/audit /admin/system /admin/system/health /admin/system/jobs /admin/system/queues /admin/system/errors /admin/system/integrations /admin/system/storage /admin/system/backups /admin/system/maintenance /admin/audit /admin/security /admin/settings",
  account: "/account /account/profile /account/security /account/password /account/mfa /account/sessions /account/devices /account/preferences /account/notifications /account/organisations /account/privacy",
};

/** Routes that have a page today. Everything else in `target` is planned. */
const live = new Set(["/", "/admin", "/admin/organisations", "/admin/organisations/[id]", "/admin/organisations/[id]/entitlements", "/admin/users", "/admin/announcements", "/admin/security", "/admin/theo/usage", "/admin/support", "/admin/system/health", "/admin/system/jobs", "/admin/audit", "/client", "/company", "/console", "/contact", "/invite", "/login", "/modules", "/modules/[slug]", "/officer", "/officer/home", "/officer/shifts", "/officer/operations", "/officer/chat", "/officer/profile", "/platform", "/pricing", "/security", "/statement/approve", "/support"]);
/** Company workspace pages are live under /company/<application>/<section> once the workspace resolves them (see workspaceSegments). */
const liveWorkspace = (path: string) => { if (path === "/company") return true; const [, base, segment, section, extra] = path.split("/"); return base === "company" && !!appIdForSegment(segment) && !extra && (section === undefined || /^[a-z0-9-]{1,40}$/.test(section)); };

export type RouteEntry = { path: string; area: RouteArea; status: "live" | "planned"; dynamic: boolean };
export const routeRegistry: readonly RouteEntry[] = routeAreas.flatMap((area) => target[area].split(" ").map((path) => ({ path, area, status: (live.has(path) ? "live" : "planned") as RouteEntry["status"], dynamic: path.includes("[") })));

/** Lowercase kebab-case segments, `[identifier]` for records. */
export const isValidRoutePath = (path: string) => path === "/" || /^(\/(\[[a-zA-Z]+\]|[a-z0-9]+(-[a-z0-9]+)*))+$/.test(path);

/** The first path segment of every area, for reserving those names so no company address can collide with them. */
export const topLevelSegments = [...new Set(routeRegistry.map((entry) => entry.path.split("/")[1]).filter(Boolean))].filter((segment) => !segment.startsWith("["));

/**
 * How each application appears in a signed-in company path: /company/<segment>/<section>.
 * Sections keep their application's section id. Segments follow the target structure where it has one.
 */
export const workspaceSegments: Record<AppId, string> = {
  operations: "operations", command: "command", intelligence: "intelligence", communications: "communications", patrols: "patrols", evidence: "evidence",
  hr: "people", workforce: "workforce", compliance: "compliance", recruitment: "recruitment", workplace: "my-work", payroll: "payroll",
  clients: "clients", assets: "assets", documents: "documents", analytics: "reports", portal: "client-portal", admin: "settings",
};
const appBySegment = new Map(Object.entries(workspaceSegments).map(([app, segment]) => [segment, app as AppId]));
export const appIdForSegment = (segment: string | undefined) => (segment ? appBySegment.get(segment) ?? null : null);
export const segmentForApp = (app: AppId) => workspaceSegments[app];
export const COMPANY_BASE = "/company";

/** A signed-in company address such as /company/people/employees. */
export const companyPath = (app?: AppId | null, section?: string) => (app ? `${COMPANY_BASE}/${segmentForApp(app)}${section ? `/${section}` : ""}` : COMPANY_BASE);

/** True for any path in the registry that has a page. */
export const isLiveRoute = (path: string) => live.has(path) || liveWorkspace(path);

/** Signed-in areas whose responses must never be stored by browsers, service workers or shared caches. */
export const privateAreas: readonly RouteArea[] = ["company", "officer", "command", "theo", "admin", "account"];
export const privatePathPatterns = [...new Set([...privateAreas.map((area) => `/${area}`), "/launchpad", "/candidate", "/select-organisation", "/prototype", "/app"])];
