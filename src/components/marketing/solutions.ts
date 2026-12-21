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
      { product: "people", title: "Licences and vetting next to the roster", body: "SIA licence records, vetting, right to work and training appear where shifts are planned." },
      { product: "workforce", title: "Approved hours to payroll export", body: "Timesheets are reviewed and exported using fixed rules, never AI." },
    ],
  },
  {
    slug: "retail-security", name: "Retail security", icon: ShoppingBag, tint: "peach", focus: "Incident reporting and loss prevention",
    headline: "Record incidents once, at the speed of the shop floor.",
    intro: "Retail security officers deal with theft, aggression and constant interruptions. Reporting should not take longer than the incident. Vardren lets officers record what happened on their own device and gives teams a clear picture of repeat activity.",
    challenges: [
      { title: "Long incident reports", body: "Time spent writing up is time away from the shop floor." },
      { title: "Details lost between shifts", body: "What happened earlier in the day is hard to find when the next shift starts." },
      { title: "Evidence is hard to hand over", body: "Statements, images and notes are gathered from several places when the police or a store manager ask." },
    ],
    helps: [
      { product: "operations", title: "Incident reporting and notebook entries", body: "Incidents with priorities and timelines, pocket notebook entries that lock when finalised, and witness statements." },
      { product: "operations", title: "Occurrence book and shift handovers", body: "A daily occurrence book per site, where corrections sit alongside the original entry, and handovers between shifts." },
      { product: "operations", title: "Evidence with a chain of custody", body: "Evidence is stored with a hash and a chain of custody." },
      { product: "communications", title: "Priority broadcasts", body: "Tell the team about a change on site, and see who has acknowledged." },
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
      { product: "people", title: "Licence and training visibility", body: "See SIA licences, qualifications and expiry dates in one matrix before you roster." },
      { product: "communications", title: "Broadcasts with tracked acknowledgement", body: "Send a briefing to everyone on shift and see who has confirmed it." },
      { product: "operations", title: "Incident and occurrence recording", body: "Officers record incidents on their own phone and supervisors see them as they come in." },
    ],
  },
  {
    slug: "mobile-security", name: "Mobile security", icon: Car, tint: "ice", focus: "Patrols and checkpoints",
    headline: "Patrols that supervisors can see.",
    intro: "Mobile teams cover many sites in a shift. Vardren records patrol routes and checkpoints, and shows supervisors what has been done and what has been missed.",
    challenges: [
      { title: "Proving a patrol happened", body: "Paper tour sheets are easy to dispute and slow to collect." },
      { title: "Updates by phone", body: "Jobs and changes are passed on by call or text, with no record of who was told what and when." },
      { title: "Handover between shifts", body: "What was found on patrol needs to be passed on, not lost." },
    ],
    helps: [
      { product: "operations", title: "Patrol routes and checkpoints", body: "Routes, checkpoints and schedules, with exceptions where a checkpoint is missed." },
      { product: "operations", title: "Incident reporting and handovers", body: "Officers record incidents and observations on their own phone, and hand over to the next shift with the record intact." },
      { product: "workforce", title: "Rosters and attendance", body: "Rostered shifts and clock-ins for officers who move between sites." },
    ],
  },
  {
    slug: "corporate-security", name: "Corporate security", icon: Building2, tint: "mint", focus: "Site management and reporting",
    headline: "Run the site, and show the client how it went.",
    intro: "Corporate and industrial sites expect consistent service and clear reporting. Vardren keeps assignment instructions, risk assessments and records together, with reporting for client reviews. A client portal is planned for a later release.",
    challenges: [
      { title: "Site knowledge in people's heads", body: "Assignment instructions and risk assessments are out of date or hard to find when a new officer starts." },
      { title: "Reporting to the client", body: "Monthly packs are assembled by hand from several sources." },
      { title: "Service against contract", body: "It is hard to show performance against the service levels you agreed." },
    ],
    helps: [
      { product: "clients-and-sites", title: "Sites, contracts and service levels", body: "Clients, contacts, sites with assignment instructions and risk assessments, and service levels in one place." },
      { product: "clients-and-sites", title: "Policies and site documents", body: "Keep the documents each site relies on in one place." },
      { product: "reports", title: "Reports and exports", body: "Operational insights by site and exports for client reviews." },
      { product: "operations", title: "Incidents and occurrence book", body: "A clear record of what happened on site, for you and for the client." },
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
      { product: "people", title: "Licences and training", body: "Track expiry dates and training for your team." },
    ],
  },
  {
    slug: "supervisors-and-control", name: "Supervisors and control", icon: Headset, tint: "lilac", focus: "Live board, handovers and oversight",
    headline: "One live picture of every officer and incident.",
    intro: "Supervisors and nominated controllers need to see who is on shift, what is happening and what is outstanding, without a dedicated control room. Vardren shows the live board alongside the roster and the records the field creates.",
    challenges: [
      { title: "Updates chased by phone", body: "Supervisors call round for status, and nobody can later show who was told what." },
      { title: "Knowing who is on shift", body: "Rosters, attendance and incidents sit in different places." },
      { title: "Handover between supervisors", body: "Context is lost when one supervisor hands over to the next." },
    ],
    helps: [
      { product: "operations", title: "Live board", body: "Officers and incidents on one board, updated as the field reports." },
      { product: "operations", title: "Shift handovers", body: "Hand over to the next supervisor with the log intact." },
      { product: "workforce", title: "Rosters and attendance", body: "See who is rostered and who has clocked in." },
      { product: "communications", title: "Messaging and broadcasts", body: "Priority broadcasts with tracked acknowledgement." },
    ],
  },
];

export const solutionBySlug = (slug: string) => solutions.find((s) => s.slug === slug);
