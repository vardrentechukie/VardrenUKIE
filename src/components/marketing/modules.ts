import { BarChart3, Building2, CalendarClock, ClipboardList, MessagesSquare, Users, type LucideIcon } from "lucide-react";

export type ModuleGroup = "frontline" | "people" | "business";

export type MarketingModule = {
  slug: string;
  /** The product name as customers see it, for example "Vardren Workforce". */
  name: string;
  /** Short purpose, used in page titles. */
  purpose: string;
  group: ModuleGroup;
  icon: LucideIcon;
  /** One line for cards and the marquee. */
  summary: string;
  /** What is inside, in plain words. Every item here must exist in the product today. */
  features: string[];
  /** Things that are planned or still being tested. Shown separately and never described as available. */
  planned: string[];
  /** Page headline and opening paragraph for the module page. */
  headline: string;
  intro: string;
  /** Who uses it day to day. */
  users: string[];
  /** Modules it shares records with, by slug. */
  connects: string[];
  tint: "lavender" | "blush" | "mint" | "sky" | "butter" | "peach" | "lilac" | "ice" | "yellow" | "grey";
};

export const groupMeta: Record<ModuleGroup, { title: string; body: string }> = {
  frontline: { title: "Operations and communications", body: "What happens on site, recorded once, and how your teams stay in touch." },
  people: { title: "People and workforce", body: "Who is on shift, whether they are cleared to work, and how they are managed." },
  business: { title: "Clients and reporting", body: "The clients and sites you serve, and how you show the service delivered." },
};

/**
 * The six launch modules, plus Home and Settings inside the app. One platform, not separately branded systems.
 * Keep `features` to what the product does today and put everything else in `planned`: the website must not describe deferred or untested functionality as available.
 * Deferred for later releases (see `deferredLater`): standalone intelligence, advanced command and control, full recruitment and careers, advanced assets, a dedicated Theo workspace, the client portal, a custom report builder and statutory payroll.
 */
export const modules: MarketingModule[] = [
  { slug: "workforce", name: "Vardren Workforce", purpose: "Scheduling, attendance and payroll preparation", group: "people", icon: CalendarClock, tint: "lavender", summary: "Rosters, attendance, timesheets and payroll preparation.", features: ["Rosters, shift templates and open shifts", "Availability, swaps and overtime", "Coverage by site", "Clock in and out on the officer's own device", "Timesheets and working time exceptions", "Pay periods, review of approved hours and payroll export"], planned: [], headline: "Rosters built from people who can actually work the shift.", intro: "Plan shifts for every site, publish open shifts, collect availability and manage swaps and overtime. Officers clock in and out on their own device against the shift they were rostered for, and managers review timesheets and exceptions in one place. Approved hours go through payroll review and export using fixed rules. Vardren prepares payroll information; it does not calculate PAYE, National Insurance or pensions.", users: ["Schedulers", "Operations managers", "Payroll teams", "Security officers"], connects: ["people", "clients-and-sites", "reports"] },
  { slug: "people", name: "Vardren People", purpose: "Employees, licences, vetting and training", group: "people", icon: Users, tint: "mint", summary: "Employee records, leave, licences, vetting and training.", features: ["Employee records, contracts and onboarding", "Leave and absence", "Restricted HR cases", "SIA licence records and expiry dates", "Vetting and right-to-work records", "Training, qualifications and the compliance matrix", "Offboarding"], planned: ["A recorded manual licence check against the official register, with a verification history", "Blocking deployment where a mandatory licence requirement has not been met", "Configurable expiry reminders"], headline: "Every employee record, from first day to last.", intro: "Employee records and contracts, onboarding and offboarding, leave and absence, with SIA licence records, vetting, right to work, qualifications and training held alongside them. Sensitive personnel information is restricted to the people who need it. Vardren helps you keep your records in order; it does not replace your own compliance responsibilities and it does not guarantee compliance.", users: ["HR teams", "Compliance managers", "Managers", "Employees, for their own records"], connects: ["workforce", "operations", "reports"] },
  { slug: "operations", name: "Vardren Operations", purpose: "Incidents, occurrence book, patrols and handovers", group: "frontline", icon: ClipboardList, tint: "peach", summary: "Incidents, occurrence book, notebook, patrols and handovers.", features: ["Incident reporting with priorities and timelines", "Daily occurrence book per site, where entries are added rather than overwritten", "Pocket notebook entries that lock when finalised", "Witness statements and medical reports", "Evidence with hashes and chain of custody", "Patrol routes and checkpoints, with exceptions for missed checkpoints", "A live board of officers and incidents", "Shift handovers"], planned: ["Welfare checks, available once delivery, escalation and recovery have been fully tested. Vardren is not an emergency service and is not certified lone worker monitoring", "Tasks, and a fuller incident review and follow-up workflow", "Occurrence book search and export"], headline: "Less time on reports. More time on the job.", intro: "Officers record what happens on shift on their own device: incidents with priorities and timelines, the daily occurrence book, pocket notebook entries, witness statements and medical reports. Records lock when they are finalised, and corrections are added alongside the original. Patrols, checkpoints and handovers sit in the same place, so supervisors can see what is happening across every site.", users: ["Security officers", "Supervisors", "Operations managers"], connects: ["workforce", "clients-and-sites", "communications"] },
  { slug: "clients-and-sites", name: "Vardren Clients & Sites", purpose: "Clients, contracts and sites", group: "business", icon: Building2, tint: "grey", summary: "Clients, contracts, sites, assignment instructions and site documents.", features: ["Clients, contacts and contracts", "Sites with assignment instructions and risk assessments", "Policies and site documents", "Service levels"], planned: ["Contracted staffing requirements linked to the roster", "Published documents with version control and acknowledgement", "Approved client reports that exclude unrelated employee and incident information"], headline: "Show clients the service they are paying for.", intro: "Keep clients, contracts and sites together, with the assignment instructions and risk assessments each site needs. Officers read current instructions for the site they are working. A separate client portal is planned for a later release and is not available today.", users: ["Account managers", "Operations managers", "Supervisors"], connects: ["workforce", "operations", "reports"] },
  { slug: "communications", name: "Vardren Communications", purpose: "Messaging, announcements and briefings", group: "frontline", icon: MessagesSquare, tint: "ice", summary: "Messaging, announcements and briefings that must be acknowledged.", features: ["Direct messages, groups and site channels", "Company announcements", "Priority broadcasts with tracked acknowledgement", "Shared files in conversations"], planned: ["Audio and video calls, push-to-talk and AI features are not part of the first release"], headline: "Tell the right people, and know they got it.", intro: "Direct messages, groups and channels for every site, plus announcements and priority broadcasts that must be acknowledged. Messages that matter are kept on record, and access follows channel membership.", users: ["Everyone on shift", "Supervisors", "Managers"], connects: ["operations", "workforce", "clients-and-sites"] },
  { slug: "reports", name: "Vardren Reports", purpose: "Operational and workforce reporting", group: "business", icon: BarChart3, tint: "lilac", summary: "Operational, workforce and compliance reporting.", features: ["Operational insights by site", "Workforce, HR and compliance figures", "Exports for client reviews"], planned: ["Fixed reports for shift coverage, attendance, timesheets, incidents, occurrence book, patrols, licence expiry, training compliance and the monthly client service report, with PDF and CSV exports", "A custom report builder is planned for a later release"], headline: "Run the business on numbers you can trust.", intro: "Reporting across operations, workforce, HR and compliance, built from the same records your teams use every day, with access limited to what each person is allowed to see. Fixed reports with PDF and CSV exports are being built; the list below separates what is available from what is planned.", users: ["Directors", "Operations managers", "Finance teams"], connects: ["workforce", "operations", "clients-and-sites"] },
];

/** Planned for later releases. Shown on the website as planned only; none of this is available to customers today. */
export const deferredLater: { name: string; body: string }[] = [
  { name: "Intelligence", body: "Standalone intelligence reporting with review and restricted access." },
  { name: "Advanced command and control", body: "Dispatch, escalation timers and major incident management for dedicated control rooms." },
  { name: "Recruitment and careers", body: "A full recruitment pipeline and public careers portal." },
  { name: "Advanced asset management", body: "Issue, inspection and maintenance of radios, keys, uniforms and vehicles." },
  { name: "Client portal", body: "A separate external portal for your clients, once its access controls and workflows have been tested." },
  { name: "Custom report builder", body: "Build and save your own reports." },
  { name: "Theo", body: "An integrated AI assistant. Not available to customers, and nothing in Vardren depends on it." },
];

/** Website addresses from before the modules were consolidated, and the module that now holds each. */
export const legacyModuleSlugs: Record<string, string> = {
  "control-room": "operations", command: "operations", "incidents-and-records": "operations", intelligence: "operations",
  connect: "communications", payroll: "workforce", compliance: "people", client: "clients-and-sites", insights: "reports",
  "library-and-assets": "clients-and-sites", "security-operations": "operations", "command-and-control": "operations", "site-management": "clients-and-sites",
  "workforce-management": "workforce", "time-and-attendance": "workforce", "human-resources": "people", "client-portal": "clients-and-sites", analytics: "reports",
};

/** Module colours on the website: lavender workforce, peach operations, mint people, ice blue communications, lilac reports. */
export const tintClass: Record<MarketingModule["tint"], string> = {
  lavender: "bg-(--mk-lavender)",
  blush: "bg-(--mk-blush)",
  mint: "bg-(--mk-mint)",
  sky: "bg-(--mk-sky)",
  butter: "bg-(--mk-butter)",
  peach: "bg-(--mk-peach)",
  lilac: "bg-(--mk-lilac)",
  ice: "bg-(--mk-ice)",
  yellow: "bg-(--mk-yellow)",
  grey: "bg-(--mk-line)",
};

export const moduleBySlug = (slug: string) => modules.find((m) => m.slug === slug);
/** A module slug, or an older one mapped to its module. */
export const currentModuleSlug = (slug: string) => (moduleBySlug(slug) ? slug : legacyModuleSlugs[slug]);
