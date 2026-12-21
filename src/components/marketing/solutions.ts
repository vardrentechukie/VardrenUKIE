import { Building, Building2, CalendarDays, Car, Headset, ShieldCheck, ShoppingBag, type LucideIcon } from "lucide-react";
import type { MarketingModule } from "./modules";

export type Solution = {
  slug: string;
  name: string;
  icon: LucideIcon;
  tint: MarketingModule["tint"];
  /** Primary focus, as shown on cards and in the menu. */
  focus: string;
  headline: string;
  intro: string;
  /** What this kind of operation struggles with, in plain words. Written from experience of the work, not from customer claims. */
  challenges: { title: string; body: string }[];
  /** How Vardren helps. Every item describes something the product does today. `product` is a module slug. */
  helps: { product: string; title: string; body: string }[];
};

export const solutions: Solution[] = [
  {
    slug: "manned-guarding", name: "Manned guarding", icon: ShieldCheck, tint: "lavender", focus: "Rostering, attendance and compliance",
    headline: "Staff every post with people who are cleared to work it.",
    intro: "Manned guarding runs on getting the right licensed officer onto the right post, on time, every shift, and being able to prove it afterwards. Vardren keeps the roster, attendance and compliance checks in one record.",
    challenges: [
      { title: "Rotas that ignore licences", body: "A roster built in a spreadsheet cannot tell you that a licence has lapsed or a site induction was never done." },
      { title: "Attendance proven after the fact", body: "Late starts and no-shows surface in a client complaint rather than as the shift begins." },
      { title: "Timesheets typed twice", body: "Hours are rekeyed from paper or messages before payroll can start." },
    ],
    helps: [
      { product: "workforce", title: "Rosters, open shifts and cover", body: "Plan shift patterns by site, publish open shifts, collect availability and manage swaps and overtime." },
      { product: "workforce", title: "Clock in on the officer's own device", body: "Attendance is recorded against the rostered shift, with exceptions for a supervisor to review." },
      { product: "compliance", title: "Licences and vetting next to the roster", body: "SIA licence records, vetting, right to work and training appear where shifts are planned." },
      { product: "workforce", title: "Approved hours to payroll export", body: "Timesheets are reviewed and exported using fixed rules, never AI." },
    ],
  },
  {
    slug: "retail-security", name: "Retail security", icon: ShoppingBag, tint: "peach", focus: "Incident reporting and loss prevention",
    headline: "Record incidents once, at the speed of the shop floor.",
    intro: "Retail security officers deal with theft, aggression and constant interruptions. Reporting should not take longer than the incident. Vardren lets officers record what happened on their own device and gives teams a clear picture of repeat activity.",
    challenges: [
      { title: "Long incident reports", body: "Time spent writing up is time away from the shop floor." },
      { title: "Repeat offenders go unnoticed", body: "Information about known individuals sits in people's heads or in scattered notes." },
      { title: "Evidence is hard to hand over", body: "Statements, images and notes are gathered from several places when the police or a store manager ask." },
    ],
    helps: [
      { product: "operations", title: "Incident reporting and notebook entries", body: "Incidents with priorities and timelines, pocket notebook entries that lock when finalised, and witness statements." },
      { product: "operations", title: "Intelligence with access controls", body: "Reports, persons and vehicles of interest, exclusions and warning markers, shared only with the people who need them, and never between companies." },
      { product: "operations", title: "Evidence with a chain of custody", body: "Evidence is stored with a hash and a chain of custody." },
      { product: "connect", title: "Priority broadcasts", body: "Tell the team about a person of interest or a change on site, and see who has acknowledged." },
    ],
  },
  {
    slug: "event-security", name: "Event security", icon: CalendarDays, tint: "yellow", focus: "Temporary staffing and deployment",
    headline: "Deploy a large team for a single day, and brief all of them.",
    intro: "Events and match days need many people in the right place for a short time. Vardren helps you fill shifts, check who is cleared and make sure everyone has been briefed.",
    challenges: [
      { title: "Filling shifts quickly", body: "Demand peaks on specific dates, and cover is arranged through phone calls and group chats." },
      { title: "Knowing who is cleared", body: "Checking licences and site requirements for a big roster by hand is slow and easy to get wrong." },
      { title: "Briefing a large team", body: "Instructions go out in many messages and nobody can show who received them." },
    ],
    helps: [
      { product: "workforce", title: "Open shifts and availability", body: "Publish open shifts and collect availability from your officers, with coverage views by site." },
      { product: "compliance", title: "Licence and training visibility", body: "See SIA licences, qualifications and expiry dates in one matrix before you roster." },
      { product: "connect", title: "Broadcasts with tracked acknowledgement", body: "Send a briefing to everyone on shift and see who has confirmed it." },
      { product: "operations", title: "Incident and occurrence recording", body: "Officers record incidents on their own phone and supervisors see them as they come in." },
    ],
  },
  {
    slug: "mobile-security", name: "Mobile security", icon: Car, tint: "ice", focus: "Patrols, keyholding and response",
    headline: "Patrols and response jobs the control room can see.",
    intro: "Mobile teams cover many sites in a shift. Vardren records patrol routes, checkpoints, keyholding and response jobs, so the control room knows where everyone is and what has been done.",
    challenges: [
      { title: "Proving a patrol happened", body: "Paper tour sheets are easy to dispute and slow to collect." },
      { title: "Response jobs by phone", body: "Jobs are passed on by call or text, with no record of who accepted what and when." },
      { title: "Lone working", body: "Officers working alone need regular contact, and missed contact needs to be noticed." },
    ],
    helps: [
      { product: "command", title: "Patrol routes and checkpoints", body: "Routes, checkpoints and schedules, with exceptions where a checkpoint is missed." },
      { product: "command", title: "Response jobs and keyholding", body: "Create, dispatch and record response jobs and keyholding visits." },
      { product: "command", title: "Welfare checks and lone worker monitoring", body: "Welfare checks and lone worker monitoring, with escalation timers on anything unanswered. Emergency alerts in Vardren are messages and do not contact the emergency services." },
      { product: "workforce", title: "Rosters and attendance", body: "Rostered shifts and clock-ins for officers who move between sites." },
    ],
  },
  {
    slug: "corporate-security", name: "Corporate security", icon: Building2, tint: "mint", focus: "Site management and reporting",
    headline: "Run the site, and show the client how it went.",
    intro: "Corporate and industrial sites expect consistent service and clear reporting. Vardren keeps assignment instructions, risk assessments and records together, and lets you publish reports to each client.",
    challenges: [
      { title: "Site knowledge in people's heads", body: "Assignment instructions and risk assessments are out of date or hard to find when a new officer starts." },
      { title: "Reporting to the client", body: "Monthly packs are assembled by hand from several sources." },
      { title: "Service against contract", body: "It is hard to show performance against the service levels you agreed." },
    ],
    helps: [
      { product: "client", title: "Sites, contracts and service levels", body: "Clients, contacts, sites with assignment instructions and risk assessments, and service levels in one place." },
      { product: "client", title: "A client portal", body: "Publish reports to each client and receive their requests, timed and tracked." },
      { product: "operations", title: "Forms, policies and site documents", body: "Smart forms, policies and an asset register for radios, keys, uniforms and vehicles." },
      { product: "insights", title: "Reports and exports", body: "Operational insights by site, saved reports and exports for client reviews and tenders." },
    ],
  },
  {
    slug: "in-house-security", name: "In-house security", icon: Building, tint: "grey", focus: "Employee deployment and operations",
    headline: "Manage an in-house team without bolting on three tools.",
    intro: "In-house security teams still need rosters, records, communications and HR, but rarely have the software a security contractor would use. Vardren gives one team one connected platform.",
    challenges: [
      { title: "Generic HR and rota tools", body: "General-purpose tools do not understand licences, patrols or occurrence books." },
      { title: "Records spread across systems", body: "Incidents, shifts and personnel files live in different places." },
      { title: "Limited time to administer", body: "Small teams cannot spend their shifts on paperwork." },
    ],
    helps: [
      { product: "people", title: "Employee records and leave", body: "Records, onboarding, leave, absence and restricted HR cases." },
      { product: "workforce", title: "Rostering and attendance", body: "Shifts, cover and clock-ins for your own officers." },
      { product: "operations", title: "Incidents and occurrence book", body: "One place for what happened on site, kept intact when amended." },
      { product: "compliance", title: "Licences and training", body: "Track expiry dates and training for your team." },
    ],
  },
  {
    slug: "control-rooms", name: "Control rooms", icon: Headset, tint: "lilac", focus: "Dispatch, welfare and oversight",
    headline: "One live picture of every officer and incident.",
    intro: "Control rooms need to see who is where, what is happening and what has not been answered. Vardren Command brings the live board, dispatch and welfare checks together with the records the field creates.",
    challenges: [
      { title: "Updates chased by phone", body: "Supervisors call round for status, and nobody can later show who was told what." },
      { title: "Unanswered alerts", body: "An alert that nobody picks up needs to escalate rather than sit." },
      { title: "Handover between controllers", body: "Context is lost when one controller hands over to the next." },
    ],
    helps: [
      { product: "command", title: "Live board", body: "Officers and incidents on one board, updated as the field reports." },
      { product: "command", title: "Dispatch and escalation timers", body: "Dispatch the right person and escalate anything unanswered." },
      { product: "command", title: "Welfare checks and controller handover", body: "Run welfare checks, and hand over to the next controller with the log intact." },
      { product: "connect", title: "Messaging and broadcasts", body: "Priority broadcasts with tracked acknowledgement." },
    ],
  },
];

export const solutionBySlug = (slug: string) => solutions.find((s) => s.slug === slug);
