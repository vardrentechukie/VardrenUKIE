import type { Metadata } from "next";
import { Building2, CheckCircle2, Handshake, LayoutDashboard, Settings2, ShieldCheck, Smartphone, ToggleRight, UsersRound, Workflow } from "lucide-react";
import { ButtonLink, Eyebrow, Highlight, Section, SectionIntro } from "@/components/marketing/ui";
import { CtaBand, ModuleGroups, PageHero } from "@/components/marketing/sections";
import { cn } from "@/lib/utils";

export const metadata: Metadata = {
  title: "Platform",
  description: "One connected platform for officers, control rooms, managers and clients: the Vardren officer app, desktop workspace, administration and client portal, sharing one sign-in and one record.",
  alternates: { canonical: "/platform" },
};

const surfaces = [
  { icon: Smartphone, name: "Officer app", who: "For officers on site", tint: "bg-(--mk-peach)", points: ["Runs on the officer’s own phone", "Clock in, patrols, incidents and the occurrence book", "Briefings and broadcasts to acknowledge", "Keeps working without signal and sends when it returns"] },
  { icon: LayoutDashboard, name: "Desktop workspace", who: "For control rooms and managers", tint: "bg-(--mk-lavender)", points: ["Live board, dispatch and welfare", "Rosters, timesheets and the compliance matrix", "HR records, recruitment and payroll review", "Reports across every site"] },
  { icon: Settings2, name: "Administration", who: "For your administrators", tint: "bg-(--mk-mint)", points: ["Organisation, users and permissions", "Which modules are switched on", "Sites, devices and security settings", "Audit history of sensitive actions"] },
  { icon: Handshake, name: "Client portal", who: "For your clients", tint: "bg-(--mk-sky)", points: ["Reports you publish to them", "Service performance against what you agreed", "Updates you choose to share", "Requests that are timed and tracked"] },
];

const principles = [
  { icon: Workflow, title: "One record", body: "Every module shares one sign-in and one database. The officer on the roster is the officer who clocks in, files the incident and appears on the client report." },
  { icon: ToggleRight, title: "Switch on what you use", body: "Modules appear according to your subscription and each person’s permissions. Start small and add the next module without another integration." },
  { icon: UsersRound, title: "Roles that match your structure", body: "Officers, supervisors, control, HR, payroll and administrators each see the tools their job needs, limited to the sites they work at." },
  { icon: ShieldCheck, title: "Approvals you control", body: "Choose who can approve incidents, statements and intelligence, and who can send broadcasts and welfare check requests." },
];

const onboarding = ["Company", "Services", "Compliance", "Contacts", "Sites", "Operations", "Modules", "Team", "Review"];

export default function PlatformPage() {
  return (
    <>
      <PageHero eyebrow={<Eyebrow>The platform</Eyebrow>} title={<>One platform for <Highlight>the whole operation.</Highlight></>} lead="Officers, control rooms, managers and clients each get a view built for their job. Underneath, they all read and write the same record.">
        <div className="mt-10 flex flex-wrap gap-3"><ButtonLink href="/contact" arrow>Request a demo</ButtonLink><ButtonLink href="/modules" variant="secondaryLight">See the products</ButtonLink></div>
      </PageHero>

      <Section labelledBy="surfaces-title">
        <SectionIntro id="surfaces-title" eyebrow="Four ways in" title="The right view for every person on the contract." />
        <ul className="mt-14 grid gap-4 md:grid-cols-2">
          {surfaces.map(({ icon: Icon, name, who, tint, points }) => (
            <li key={name} className={cn("rounded-[32px] p-8 sm:p-10", tint)}>
              <div className="flex items-center justify-between gap-4">
                <span className="flex size-12 items-center justify-center rounded-full bg-(--mk-ink) text-white"><Icon className="size-5" aria-hidden /></span>
                <span className="rounded-full bg-white/70 px-3 py-1.5 text-[13px] font-medium text-(--mk-ink-soft)">{who}</span>
              </div>
              <h3 className="mt-10 font-brand text-3xl font-semibold tracking-tight text-(--mk-ink)">{name}</h3>
              <ul className="mt-6 grid gap-2">
                {points.map((p) => <li key={p} className="flex gap-3 rounded-2xl bg-white/70 p-3.5 text-[15px] text-(--mk-ink)"><CheckCircle2 className="mt-0.5 size-4 shrink-0" aria-hidden />{p}</li>)}
              </ul>
            </li>
          ))}
        </ul>
      </Section>

      <Section labelledBy="principles-title" tone="ink" className="mx-3 rounded-[40px] sm:mx-5">
        <SectionIntro tone="dark" id="principles-title" eyebrow="How it fits together" title="One platform, not a set of separate products." />
        <ul className="mt-14 grid gap-3 md:grid-cols-2">
          {principles.map(({ icon: Icon, title, body }) => (
            <li key={title} className="rounded-[28px] bg-white/[0.06] p-8 ring-1 ring-white/10">
              <span className="flex size-12 items-center justify-center rounded-full bg-white text-(--mk-ink)"><Icon className="size-5" aria-hidden /></span>
              <h3 className="mt-8 font-brand text-2xl font-semibold tracking-tight text-white">{title}</h3>
              <p className="mt-3 leading-relaxed">{body}</p>
            </li>
          ))}
        </ul>
      </Section>

      <Section labelledBy="modules-title">
        <SectionIntro id="modules-title" eyebrow="Connected capabilities" title="Pick what you need." lead="Each product has its own page with what is inside and how it connects to the rest of Vardren." />
        <div className="mt-14"><ModuleGroups /></div>
      </Section>

      <Section labelledBy="setup-title" className="pt-0 sm:pt-0">
        <div className="mk-glass grid gap-10 rounded-[32px] p-8 sm:p-12 lg:grid-cols-[1fr_1.1fr] lg:items-center">
          <div>
            <Eyebrow><Building2 className="size-3.5" aria-hidden />Getting started</Eyebrow>
            <h2 id="setup-title" className="mt-6 font-brand text-3xl font-semibold tracking-tight text-(--mk-ink) sm:text-5xl">Set up in nine guided steps.</h2>
            <p className="mt-5 max-w-xl text-lg leading-relaxed">A guided set-up takes your company from registration details to your first sites, operating rules, modules and team, with SIA licensing and Approved Contractor Scheme details for UK companies. You review everything before it goes live.</p>
          </div>
          <ol className="grid grid-cols-3 gap-2">
            {onboarding.map((step, i) => (
              <li key={step} className={cn("flex aspect-[4/3] flex-col justify-between rounded-[22px] p-4", i === onboarding.length - 1 ? "bg-(--mk-ink) text-white" : "bg-white/85 text-(--mk-ink)")}>
                <span className={cn("text-sm", i === onboarding.length - 1 ? "text-white/60" : "text-(--mk-subtle)")}>{String(i + 1).padStart(2, "0")}</span>
                <span className="font-medium">{step}</span>
              </li>
            ))}
          </ol>
        </div>
      </Section>

      <CtaBand />
    </>
  );
}
