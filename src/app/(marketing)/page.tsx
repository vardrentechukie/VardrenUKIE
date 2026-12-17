import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, BadgeCheck, CalendarClock, ClipboardCheck, FileLock2, Fingerprint, KeyRound, Layers3, Lock, Radio, ScrollText, ShieldCheck, Smartphone, Split, UsersRound, WifiOff } from "lucide-react";
import { ButtonLink, Container, Eyebrow, Heading, Highlight, Lead, Section, SectionIntro } from "@/components/marketing/ui";
import { HeroVisual } from "@/components/marketing/hero-visual";
import { modules, tintClass } from "@/components/marketing/modules";
import { CtaBand, ModuleGroups } from "@/components/marketing/sections";
import { InsideEveryModule, TheoPreview, WhoItIsFor } from "@/components/marketing/home-sections";
import { cn } from "@/lib/utils";

export const metadata: Metadata = {
  title: { absolute: "Vardren · Security workforce and operations software for the UK" },
  description: "Rostering, HR, time and attendance, compliance, security operations, command and control and client reporting in one platform. Built for security providers and in-house security teams across the UK.",
  alternates: { canonical: "/" },
  openGraph: {
    title: "Vardren · Your workforce. Your operations. One platform.",
    description: "One platform for security workforce management, frontline operations and command and control, across the UK.",
    url: "/",
  },
};

const fragments = [
  { icon: CalendarClock, title: "Rotas in one system", body: "Shifts, availability and timesheets live in a workforce tool that never sees what happened on site." },
  { icon: ScrollText, title: "Incidents in another", body: "Occurrence books, notebooks and statements sit on paper, in spreadsheets or in personal chat threads." },
  { icon: Radio, title: "Control on the phone", body: "Supervisors chase updates by call and text, so nobody can prove who was told what, and when." },
];

const steps = [
  { n: "01", title: "Plan", body: "Build rosters from people who are licensed, vetted and trained for the site, with assignment instructions and risk assessments attached." },
  { n: "02", title: "Deploy", body: "Officers clock in on their own device, see their post and patrols, and receive briefings and broadcasts that must be acknowledged." },
  { n: "03", title: "Respond", body: "Incidents, occurrences and welfare checks reach control as they happen. Dispatch, escalate and hand over from one live board." },
  { n: "04", title: "Prove", body: "Timesheets flow to payroll, records stay locked and auditable, and clients see the service you delivered through their own portal." },
];

const frontline = [
  { icon: Split, title: "Operations and workforce in one record", body: "The officer on the roster is the officer who clocks in, files the incident and appears on the client report. No re-keying between systems." },
  { icon: Radio, title: "Command and control built in", body: "A live board, dispatch with escalation timers, welfare checks and controller handover sit alongside rostering, not in a separate product." },
  { icon: ScrollText, title: "Evidence you can stand behind", body: "Locked notebook entries, a tamper-evident occurrence book and hashed evidence with a chain of custody, ready for a client, an insurer or a court." },
  { icon: WifiOff, title: "Works where the signal doesn't", body: "Records are encrypted and queued on the device in plant rooms and basements, then sent when the connection returns. Nothing is overwritten silently." },
];

const controls = [
  { icon: Fingerprint, text: "Authenticator-app two-factor sign-in" },
  { icon: UsersRound, text: "Role-based access, limited to the sites a person works at" },
  { icon: Lock, text: "Each company's data kept separate from every other" },
  { icon: FileLock2, text: "Private file storage with short-lived access links" },
  { icon: ClipboardCheck, text: "Audit history for sensitive actions and approvals" },
  { icon: KeyRound, text: "Eight-hour sessions, with sign-out of other devices" },
];

const compliance = [
  "SIA licence records and expiry dates for every officer",
  "Vetting, right to work and qualifications in one matrix",
  "Training records, site inductions and competency",
  "Audit preparation views for inspections and tenders",
];

const nations = ["England", "Scotland", "Wales", "Northern Ireland"];

const structuredData = {
  "@context": "https://schema.org",
  "@graph": [
    { "@type": "Organization", name: "Vardren Technologies", brand: "Vardren", slogan: "Your workforce. Your operations. One platform.", areaServed: ["GB"] },
    { "@type": "SoftwareApplication", name: "Vardren", applicationCategory: "BusinessApplication", operatingSystem: "Web browser", description: "Security workforce and operations management software for security providers and in-house security teams across the UK.", featureList: modules.map((m) => m.name).join(", ") },
  ],
};

export default function Home() {
  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(structuredData) }} />
      {/* Hero */}
      <section aria-labelledby="hero-title" className="mk-wash relative -mt-[92px] overflow-hidden pb-24 pt-[148px] sm:-mt-[96px] sm:pb-32 sm:pt-[168px]">
        <div aria-hidden className="mk-grid pointer-events-none absolute inset-0" />
        <Container className="relative">
          <div className="mk-rise mx-auto max-w-5xl text-center">
            <Eyebrow>Security workforce and operations software · UK</Eyebrow>
            <Heading as="h1" className="mt-7"><span id="hero-title">Your workforce. Your operations. <Highlight>One platform.</Highlight></span></Heading>
            <Lead className="mx-auto mt-7 max-w-2xl">Vardren brings rostering, HR, compliance, frontline security operations and command and control together, so the people you deploy and the work they do live in one record.</Lead>
            <div className="mt-10 flex flex-wrap justify-center gap-3">
              <ButtonLink href="/contact" arrow>Book a demo</ButtonLink>
              <ButtonLink href="#modules" variant="secondaryLight">Explore the modules</ButtonLink>
            </div>
          </div>
          <div className="mk-rise mt-16 sm:mt-20" style={{ animationDelay: "150ms" }}>
            <HeroVisual />
          </div>
          <p className="mt-16 text-center text-xs text-(--mk-subtle) lg:mt-20">Illustrative interface. Names, sites and figures are placeholders.</p>
        </Container>
      </section>

      {/* Module marquee */}
      <section aria-label="The ten Vardren modules" className="border-y border-white bg-white/50 py-6">
        <div className="mk-marquee overflow-hidden">
          <ul className="mk-marquee-track flex w-max gap-3">
            {[...modules, ...modules].map((m, i) => (
              <li key={`${m.slug}-${i}`} aria-hidden={i >= modules.length || undefined} className="flex items-center gap-3 rounded-full bg-white px-4 py-2.5 text-[15px] font-medium text-(--mk-ink) shadow-[0_8px_24px_-18px_rgba(25,25,29,0.5)]">
                <span className={cn("flex size-8 items-center justify-center rounded-full", tintClass[m.tint])}><m.icon className="size-4" aria-hidden /></span>
                {m.name}
              </li>
            ))}
          </ul>
        </div>
      </section>

      {/* Problem */}
      <Section labelledBy="problem-title">
        <div className="grid gap-12 lg:grid-cols-[1fr_1.15fr] lg:items-end">
          <SectionIntro id="problem-title" eyebrow="The problem" title={<>Security runs on three systems. <span className="text-(--mk-subtle)">The record lives in none of them.</span></>} />
          <Lead className="lg:pb-2">Most security providers stitch together a rostering tool, paper or spreadsheet records and a phone. It works until a client, an auditor or the police asks for the full story of a shift.</Lead>
        </div>
        <ol className="mt-14 grid gap-4 md:grid-cols-3">
          {fragments.map(({ icon: Icon, title, body }, i) => (
            <li key={title} className="mk-glass relative rounded-(--mk-radius) p-7">
              <div className="flex items-center justify-between">
                <span className="flex size-12 items-center justify-center rounded-full bg-(--mk-ink) text-white"><Icon className="size-5" aria-hidden /></span>
                <span className="font-brand text-sm font-medium text-(--mk-subtle)">0{i + 1}</span>
              </div>
              <h3 className="mt-8 font-brand text-2xl font-semibold tracking-tight text-(--mk-ink)">{title}</h3>
              <p className="mt-3 leading-relaxed">{body}</p>
            </li>
          ))}
        </ol>
        <div className="mt-4 flex flex-col items-start justify-between gap-6 rounded-(--mk-radius) bg-(--mk-ink) p-7 text-white sm:flex-row sm:items-center sm:p-8">
          <div className="flex items-center gap-4">
            <span className="flex size-12 shrink-0 items-center justify-center rounded-full bg-white text-(--mk-ink)"><Layers3 className="size-5" aria-hidden /></span>
            <p className="font-brand text-xl font-semibold tracking-tight sm:text-2xl">Vardren replaces the handoffs with one platform.</p>
          </div>
          <ButtonLink href="/platform" variant="light" arrow>See the platform</ButtonLink>
        </div>
      </Section>

      {/* Modules */}
      <Section id="modules" labelledBy="modules-title" className="scroll-mt-24">
        <SectionIntro id="modules-title" eyebrow="Ten modules, one platform" title="Everything a security operation runs on." lead="Start with the modules you need. Each one shares the same people, sites and records, so adding the next one never means another integration." />
        <div className="mt-14"><ModuleGroups /></div>
      </Section>

      <InsideEveryModule />

      {/* How it works */}
      <Section labelledBy="how-title" tone="ink" className="mx-3 rounded-[40px] sm:mx-5">
        <div className="grid gap-12 lg:grid-cols-[0.9fr_1.1fr]">
          <div className="lg:sticky lg:top-32 lg:self-start">
            <SectionIntro tone="dark" id="how-title" eyebrow="How it works" title={<>From the rota to the <Highlight tone="dark">client report.</Highlight></>} lead="One shift, followed through every part of Vardren. The same record carries from planning to proof, so nothing is typed twice." />
            <ButtonLink href="/contact" variant="light" arrow className="mt-10">Walk through it with us</ButtonLink>
          </div>
          <ol className="grid gap-3">
            {steps.map((step) => (
              <li key={step.n} className="group grid gap-4 rounded-[28px] bg-white/[0.06] p-7 ring-1 ring-white/10 transition-colors hover:bg-white/[0.09] sm:grid-cols-[88px_1fr] sm:p-8">
                <span className="font-brand text-5xl font-semibold tracking-tight text-white/25 transition-colors group-hover:text-(--vardren-light-blue)">{step.n}</span>
                <div>
                  <h3 className="font-brand text-2xl font-semibold tracking-tight text-white">{step.title}</h3>
                  <p className="mt-2 leading-relaxed">{step.body}</p>
                </div>
              </li>
            ))}
          </ol>
        </div>
      </Section>

      {/* Frontline difference */}
      <Section labelledBy="diff-title">
        <SectionIntro id="diff-title" align="center" eyebrow="Built for the frontline" title={<>Not another rostering tool with <Highlight>incidents bolted on.</Highlight></>} lead="Vardren was designed around what officers, supervisors and control rooms actually do on shift, with workforce management built in from the start." />
        <ul className="mt-14 grid gap-4 md:grid-cols-2">
          {frontline.map(({ icon: Icon, title, body }, i) => (
            <li key={title} className={cn("rounded-(--mk-radius) p-8", i === 0 ? "bg-(--mk-lavender)" : i === 1 ? "bg-(--mk-blush)" : i === 2 ? "bg-(--mk-mint)" : "bg-(--mk-sky)")}>
              <span className="flex size-12 items-center justify-center rounded-full bg-(--mk-ink) text-white"><Icon className="size-5" aria-hidden /></span>
              <h3 className="mt-10 font-brand text-2xl font-semibold tracking-tight text-(--mk-ink)">{title}</h3>
              <p className="mt-3 max-w-lg leading-relaxed text-(--mk-ink-soft)">{body}</p>
            </li>
          ))}
        </ul>
      </Section>

      {/* Security and compliance */}
      <Section labelledBy="trust-title" className="pt-0 sm:pt-0">
        <div className="grid gap-4 lg:grid-cols-2">
          <div className="mk-glass rounded-[32px] p-8 sm:p-10">
            <Eyebrow><ShieldCheck className="size-3.5" aria-hidden />Security</Eyebrow>
            <h2 id="trust-title" className="mt-6 font-brand text-3xl font-semibold tracking-tight text-(--mk-ink) sm:text-4xl">You decide who sees what.</h2>
            <p className="mt-4 max-w-lg text-lg leading-relaxed">Incident records, intelligence and personnel files are sensitive. Vardren protects them with controls your organisation sets.</p>
            <ul className="mt-8 grid gap-2 sm:grid-cols-2">
              {controls.map(({ icon: Icon, text }) => (
                <li key={text} className="flex gap-3 rounded-2xl bg-white/80 p-4 text-[15px] leading-snug text-(--mk-ink-soft)"><Icon className="mt-0.5 size-5 shrink-0 text-(--mk-signal)" aria-hidden />{text}</li>
              ))}
            </ul>
            <Link href="/security" className="group mt-8 inline-flex items-center gap-1.5 font-medium text-(--mk-ink) underline-offset-4 hover:underline">How Vardren protects your data<ArrowRight className="size-4 transition-transform group-hover:translate-x-0.5" aria-hidden /></Link>
          </div>
          <div className="flex flex-col rounded-[32px] bg-(--mk-butter) p-8 sm:p-10">
            <Eyebrow className="w-fit bg-white/70"><BadgeCheck className="size-3.5" aria-hidden />Compliance</Eyebrow>
            <h2 className="mt-6 font-brand text-3xl font-semibold tracking-tight text-(--mk-ink) sm:text-4xl">Only deploy people who are cleared to work.</h2>
            <p className="mt-4 max-w-lg text-lg leading-relaxed text-(--mk-ink-soft)">Licences, vetting and training sit next to the roster, so compliance is checked where shifts are planned rather than after the fact.</p>
            <ul className="mt-8 grid gap-2">
              {compliance.map((item) => (
                <li key={item} className="flex items-center gap-3 rounded-2xl bg-white/70 p-4 text-[15px] text-(--mk-ink)"><span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-(--mk-ink) text-white"><BadgeCheck className="size-3.5" aria-hidden /></span>{item}</li>
              ))}
            </ul>
          </div>
        </div>
      </Section>

      <WhoItIsFor />

      <TheoPreview />

      {/* UK */}
      <Section labelledBy="region-title" className="pt-0 sm:pt-0">
        <div className="mk-glass grid gap-10 overflow-hidden rounded-[32px] p-8 sm:p-12 lg:grid-cols-[1.1fr_1fr] lg:items-center">
          <div>
            <Eyebrow>Made for the UK</Eyebrow>
            <h2 id="region-title" className="mt-6 font-brand text-3xl font-semibold tracking-tight text-(--mk-ink) sm:text-5xl">Built around how security works here.</h2>
            <p className="mt-5 max-w-xl text-lg leading-relaxed">Vardren is set up for the right regulator from the first day: SIA licensing and Approved Contractor Scheme details. Written in British English, in the language your officers already use.</p>
            <div className="mt-8 flex flex-wrap gap-2">
              {nations.map((n) => <span key={n} className="rounded-full bg-white px-4 py-2 text-[15px] font-medium text-(--mk-ink)">{n}</span>)}
            </div>
          </div>
          <div aria-hidden className="relative grid grid-cols-2 gap-3">
            <div className="rounded-[24px] bg-(--mk-lavender) p-5">
              <p className="text-sm text-(--mk-ink-soft)">United Kingdom</p>
              <p className="mt-6 font-brand text-3xl font-semibold tracking-tight text-(--mk-ink)">SIA</p>
              <p className="mt-1 text-sm text-(--mk-ink-soft)">Security Industry Authority</p>
            </div>
            <div className="rounded-[24px] bg-(--mk-mint) p-5">
              <p className="text-sm text-(--mk-ink-soft)">United Kingdom</p>
              <p className="mt-6 font-brand text-3xl font-semibold tracking-tight text-(--mk-ink)">ACS</p>
              <p className="mt-1 text-sm text-(--mk-ink-soft)">Approved Contractor Scheme</p>
            </div>
            <div className="col-span-2 flex items-center gap-4 rounded-[24px] bg-(--mk-ink) p-5 text-white">
              <span className="flex size-11 items-center justify-center rounded-full bg-white text-(--mk-ink)"><Smartphone className="size-5" /></span>
              <p className="text-[15px] leading-snug">One app for officers in England, Scotland, Wales and Northern Ireland, on the phones they already carry.</p>
            </div>
          </div>
        </div>
      </Section>

      <CtaBand />
    </>
  );
}
