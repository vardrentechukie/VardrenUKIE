import { BarChart3, Building2, CalendarClock, ClipboardList, MessagesSquare, Radio, ShieldCheck, Sparkles, Users, type LucideIcon } from "lucide-react";

export type ModuleGroup = "frontline" | "people" | "business";

export type MarketingModule = {
  slug: string;
  /** The product name as customers see it, for example "Vardren Workforce". */
  name: string;
  group: ModuleGroup;
  icon: LucideIcon;
  /** The product's purpose in a few words, as in the brand architecture. Used in page titles. */
  purpose: string;
  /** One line for cards and the marquee. */
  summary: string;
  /** What is inside, in plain words. Every item exists in the product today, except on a module marked "in-development". */
  features: string[];
  /** Page headline and opening paragraph for the module page. */
  headline: string;
  intro: string;
  /** Who uses it day to day. */
  users: string[];
  /** Modules it shares records with, by slug. */
  connects: string[];
  tint: "lavender" | "blush" | "mint" | "sky" | "butter" | "peach" | "lilac" | "ice" | "yellow" | "grey";
  /** Set on a capability that is not yet available to customers. The page says so plainly. */
  status?: "in-development";
};

export const groupMeta: Record<ModuleGroup, { title: string; body: string }> = {
  frontline: { title: "Frontline operations", body: "What happens on site and in the control room, recorded once and seen live." },
  people: { title: "People and workforce", body: "Who is on shift, whether they are cleared to work, and how they are managed." },
  business: { title: "Clients, insight and Theo", body: "The clients you serve, how you perform and the assistant helping your team." },
};

/**
 * One platform, eight connected capabilities and Theo. They are not separately branded systems.
 * The marketing website groups the workspace modules (see `modules` in config/suite/apps.ts) under these names:
 * Workforce also holds payroll, Operations also holds intelligence, forms and the asset register, People and Compliance split the old People module,
 * Client holds clients and sites, Connect is internal communications and Insights is reporting.
 */
export const modules: MarketingModule[] = [
  { slug: "operations", purpose: "Operational reporting", name: "Vardren Operations", group: "frontline", icon: ClipboardList, tint: "peach", summary: "Incident reporting, occurrence book, evidence, intelligence and site documents.", features: ["Incident reporting with priorities and timelines", "Tamper-evident daily occurrence book", "Pocket notebook entries that lock when finalised", "Witness statements and medical reports", "Evidence with hashes, chain of custody and disclosure packages", "Intelligence reports with review and approval", "Smart forms, policies and site documents", "Asset register with issue, return and inspection"], headline: "Less time on reports. More time on the job.", intro: "Officers record what happens on shift on their own device: incidents with priorities and timelines, the daily occurrence book, pocket notebook entries, witness statements and medical reports. Records lock when they are finalised, corrections are added alongside the original, and evidence is stored with a hash and a chain of custody. Intelligence, forms, site documents and the asset register sit in the same place, with access limited to the people who need them.", users: ["Security officers", "Supervisors", "Investigators", "Operations managers"], connects: ["command", "client", "compliance"] },
  { slug: "command", purpose: "Control room management", name: "Vardren Command", group: "frontline", icon: Radio, tint: "yellow", summary: "Control room management: live board, dispatch, welfare and patrols.", features: ["Live board of officers and incidents", "Dispatch, escalations and major incidents", "Welfare checks and lone worker monitoring", "Patrol routes, checkpoints and schedules", "Response jobs and keyholding"], headline: "See every deployment live, and act on it.", intro: "Control rooms and supervisors work from a live board of officers and incidents. Dispatch the right person, start escalation timers on anything unanswered, run welfare checks and lone worker monitoring, and hand over to the next controller with the log intact. Patrol routes, checkpoints and missed-checkpoint exceptions sit in the same place, so the control room and the field work from one picture.", users: ["Control room operators", "Duty managers", "Supervisors", "Mobile patrol officers"], connects: ["operations", "connect", "workforce"] },
  { slug: "connect", purpose: "Internal communications", name: "Vardren Connect", group: "frontline", icon: MessagesSquare, tint: "ice", summary: "Internal communications: messaging, announcements and shift handovers.", features: ["Direct messages, groups and site channels", "Priority broadcasts with tracked acknowledgement", "Shift handovers", "Guest channels for clients"], headline: "Tell the right people, and know they got it.", intro: "Direct messages, groups and channels for every site and incident, plus priority broadcasts that must be acknowledged. Shift handovers sit in the same place, and guest channels let you keep clients informed without sharing your internal conversations.", users: ["Everyone on shift", "Control rooms", "Clients, through guest channels"], connects: ["command", "operations", "client"] },
  { slug: "workforce", purpose: "Scheduling and attendance", name: "Vardren Workforce", group: "people", icon: CalendarClock, tint: "lavender", summary: "Scheduling, attendance, timesheets and payroll export.", features: ["Rosters, shift templates and open shifts", "Availability, swaps and overtime", "Coverage by site", "Clock in and out on the officer's device", "Timesheets and working time exceptions", "Pay periods, payroll review and export", "Payslips for employees"], headline: "Rosters built from people who can actually work the shift.", intro: "Plan shifts and patterns for every site, publish open shifts, collect availability and manage swaps and overtime. Officers clock in and out on their own device against the shift they were rostered for, and supervisors review timesheets and exceptions in one place. Approved hours flow into payroll review and export, using fixed rules rather than AI. Coverage views show where a site is short before it becomes a problem.", users: ["Schedulers", "Operations managers", "Payroll teams", "Security officers"], connects: ["people", "compliance", "client"] },
  { slug: "people", purpose: "Human resources", name: "Vardren People", group: "people", icon: Users, tint: "mint", summary: "Human resources: employee records, recruitment, leave and absence.", features: ["Employee records, contracts and onboarding", "Leave and absence", "Restricted HR cases", "Recruitment from vacancy to offer", "Offboarding"], headline: "Every employee record, from first application to last day.", intro: "Employee records and contracts, recruitment from vacancy to offer, onboarding and offboarding, leave, absence and HR cases, with sensitive personnel information restricted to the people who need it. When an applicant is hired, their record carries straight into the roster.", users: ["HR teams", "Recruiters", "Managers", "Employees, for their own records"], connects: ["workforce", "compliance", "insights"] },
  { slug: "compliance", purpose: "Licensing, vetting and training", name: "Vardren Compliance", group: "people", icon: ShieldCheck, tint: "mint", summary: "Licensing, vetting and training records in one matrix.", features: ["SIA licence records and expiry dates", "Vetting and right to work", "Qualifications and training records", "Site inductions and competency", "The compliance matrix", "Audit preparation views"], headline: "Know who is cleared to work before you roster them.", intro: "SIA licence records, vetting, right to work, qualifications and training sit next to the roster, so checks happen where shifts are planned rather than after the fact. Expiry dates are tracked for every officer and shown in one matrix. Vardren helps you keep your records in order; it does not replace your own compliance responsibilities, and it does not guarantee compliance.", users: ["Compliance managers", "HR teams", "Schedulers", "Directors"], connects: ["workforce", "people", "insights"] },
  { slug: "client", purpose: "Customer portal", name: "Vardren Client", group: "business", icon: Building2, tint: "grey", summary: "Customer portal: reports, service levels and tracked requests.", features: ["Clients, contacts and contracts", "Sites with assignment instructions and risk assessments", "Service levels", "Reports published to each client", "Timed and tracked client requests"], headline: "Show clients the service they are paying for.", intro: "Keep clients, contracts and sites together, with the assignment instructions and risk assessments each site needs. Publish reports to each client, show service performance against what you agreed, and receive their requests timed and tracked, so nothing is lost in an inbox.", users: ["Account managers", "Operations managers", "Your clients"], connects: ["workforce", "operations", "insights"] },
  { slug: "insights", purpose: "Reporting and analytics", name: "Vardren Insights", group: "business", icon: BarChart3, tint: "lilac", summary: "Reporting and analytics across operations, workforce and compliance.", features: ["Operational insights by site", "Saved reports", "Workforce, HR and compliance figures", "Exports for clients and tenders"], headline: "Run the business on numbers you can trust.", intro: "Reporting across operations, workforce, HR and compliance, built from the same records your teams use every day. Save the reports you need and export them for client reviews, tenders and board packs.", users: ["Directors", "Operations managers", "Finance teams"], connects: ["workforce", "operations", "client"] },
  { slug: "theo", purpose: "Integrated AI assistant", name: "Theo", group: "business", icon: Sparkles, tint: "lilac", status: "in-development", summary: "Integrated AI assistant, in development for administrators.", features: ["Answers questions from the information your role is allowed to see", "Helps draft reports and summaries for you to check", "Proposes actions, which only happen after you approve them", "Never makes employment, disciplinary or vetting decisions"], headline: "Meet Theo, your AI colleague.", intro: "Theo is the assistant being built into Vardren for administrators, schedulers and payroll officers. It is not yet available to customers, and nothing in the platform depends on it. These are planned capabilities and may change before release.", users: ["Administrators", "Schedulers", "Payroll officers"], connects: ["insights", "workforce", "operations"] },
];

/** Website addresses from before the modules were renamed, and the product that now holds each. */
export const legacyModuleSlugs: Record<string, string> = {
  "control-room": "command", "incidents-and-records": "operations", intelligence: "operations", "library-and-assets": "operations",
  communications: "connect", payroll: "workforce", "clients-and-sites": "client", reports: "insights",
  "security-operations": "operations", "command-and-control": "command", "site-management": "client",
  "workforce-management": "workforce", "time-and-attendance": "workforce", "human-resources": "people",
  "client-portal": "client", analytics: "insights",
};

/** Module colours on the website: lavender workforce, peach operations, mint people, ice blue communications, lilac analytics and Theo. */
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
