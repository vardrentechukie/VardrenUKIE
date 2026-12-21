import Link from "next/link";
import { existsSync } from "node:fs";
import path from "node:path";
import Image from "next/image";
import { Sparkles } from "lucide-react";
import { ArrowChip, Eyebrow, Highlight, Section, SectionIntro, TextLink } from "./ui";
import { deferredLater, tintClass } from "./modules";
import { solutions } from "./solutions";
import { cn } from "@/lib/utils";

/** Deferred and unfinished areas, stated plainly. Nothing here is available to customers today. */
export function PlannedLater() {
  return (
    <Section labelledBy="planned-title" className="pt-0 sm:pt-0">
      <div className="mk-glass rounded-[32px] p-8 sm:p-12">
        <Eyebrow><Sparkles className="size-3.5" aria-hidden />Planned for later releases</Eyebrow>
        <h2 id="planned-title" className="mt-6 font-brand text-3xl font-semibold tracking-tight text-(--mk-ink) sm:text-5xl">Not available today.</h2>
        <p className="mt-5 max-w-2xl text-lg leading-relaxed">The first release focuses on the everyday work: from your first roster to your monthly client report. These areas are planned for later and are not available to customers.</p>
        <ul className="mt-8 grid gap-2 md:grid-cols-2">
          {deferredLater.map((d) => (
            <li key={d.name} className="rounded-2xl bg-(--mk-canvas) p-4 text-[15px] leading-snug text-(--mk-ink)"><span className="font-medium">{d.name}.</span> <span className="text-(--mk-ink-soft)">{d.body}</span></li>
          ))}
        </ul>
        <p className="mt-6 text-sm text-(--mk-subtle)">Planned features may change before release.</p>
      </div>
    </Section>
  );
}

/** The founder's own words, supplied by Kyle Robb. No photograph is shown until an authentic one is supplied. */
export function FounderSection() {
  return (
    <Section labelledBy="founder-title" className="pt-0 sm:pt-0">
      <div className="grid gap-4 lg:grid-cols-[1.35fr_0.65fr]">
        <figure className="mk-glass rounded-[32px] p-8 sm:p-12">
          <Eyebrow>Our story</Eyebrow>
          <h2 id="founder-title" className="mt-6 font-brand text-3xl font-semibold tracking-tight text-(--mk-ink) sm:text-5xl">Designed by someone who <Highlight>understands the job.</Highlight></h2>
          <blockquote className="mt-8 grid max-w-2xl gap-5 text-lg leading-relaxed text-(--mk-ink-soft) sm:text-xl">
            <p>Having worked across retail loss prevention, football match security and static guarding, I’ve experienced how much time security officers spend completing reports and dealing with administrative processes.</p>
            <p>I started building Vardren in 2026 because I believe the industry deserves technology that makes the job easier, supports its officers and helps companies operate more effectively.</p>
          </blockquote>
          <p className="mt-8 font-brand text-lg font-semibold tracking-tight text-(--mk-ink)">Less administration. Better-connected teams. More time for security.</p>
          <TextLink href="/our-story" className="mt-6">Read our story</TextLink>
        </figure>
        <div className="flex flex-col justify-between rounded-[32px] bg-(--mk-ink) p-8 text-white sm:p-10">
          <span aria-hidden className="font-brand text-7xl font-semibold leading-none text-(--mk-yellow)">“</span>
          <div className="mt-10">
            <p className="font-brand text-2xl font-semibold tracking-tight">Kyle Robb</p>
            <p className="mt-2 text-[15px] leading-relaxed text-white/70">Founder, Vardren Technologies<br />SIA Security Guarding licence experience</p>
          </div>
        </div>
      </div>
    </Section>
  );
}

/** Real screenshots of the working product, with fictional demonstration data. Each file is shown only if it exists in public/product, so nothing is faked. */
const shots = [
  { file: "workforce-rostering.png", title: "Workforce rostering" },
  { file: "officer-app.png", title: "Officer mobile app" },
  { file: "incident-management.png", title: "Incident management" },
  { file: "people-and-licences.png", title: "People and licences" },
  { file: "communications.png", title: "Communications" },
  { file: "clients-and-sites.png", title: "Clients and sites" },
  { file: "reports.png", title: "Reports" },
];

export function ProductShowcase() {
  const present = shots.filter((s) => existsSync(path.join(process.cwd(), "public", "product", s.file)));
  if (present.length === 0) return null;
  return (
    <Section labelledBy="showcase-title">
      <SectionIntro id="showcase-title" eyebrow="The product" title="See the software itself." lead="Screenshots from the working platform. All names, sites and figures are fictional demonstration data." />
      <ul className="mt-12 grid gap-4 md:grid-cols-2">
        {present.map((s) => (
          <li key={s.file} className="mk-glass overflow-hidden rounded-[28px]">
            <Image src={`/product/${s.file}`} alt={`${s.title} screen of Vardren, with fictional demonstration data`} width={1600} height={1000} className="h-auto w-full" />
            <p className="p-5 font-brand text-lg font-semibold tracking-tight text-(--mk-ink)">{s.title}</p>
          </li>
        ))}
      </ul>
    </Section>
  );
}

export function SolutionsPreview() {
  return (
    <Section labelledBy="solutions-title">
      <div className="flex flex-col justify-between gap-6 sm:flex-row sm:items-end">
        <SectionIntro id="solutions-title" eyebrow="Solutions" title="Fits the way your security business works." />
        <TextLink href="/solutions">All solutions</TextLink>
      </div>
      <ul className="mt-12 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {solutions.map((s) => (
          <li key={s.slug}>
            <Link href={`/solutions/${s.slug}`} className={cn("group flex h-full flex-col rounded-[24px] p-6 transition-transform duration-300 hover:-translate-y-1 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-black", tintClass[s.tint])}>
              <div className="flex items-start justify-between"><span className="flex size-11 items-center justify-center rounded-full bg-white/80 text-(--mk-ink)"><s.icon className="size-5" aria-hidden /></span><ArrowChip className="size-9" /></div>
              <h3 className="mt-8 font-brand text-xl font-semibold tracking-tight text-(--mk-ink)">{s.name}</h3>
              <p className="mt-1.5 text-[15px] leading-snug text-(--mk-ink-soft)">{s.focus}</p>
            </Link>
          </li>
        ))}
      </ul>
    </Section>
  );
}

const faqs = [
  { q: "Can we start with one product?", a: "Yes. Products are switched on according to your subscription, so you can start with the one you need most and add others later without a new integration." },
  { q: "Do officers need company phones?", a: "No. The officer app runs on the phones your officers already carry, and records are tied to their own account." },
  { q: "Can our clients log in?", a: "Not yet. A separate client portal is planned for a later release, once its access controls and workflows have been tested." },
  { q: "Is Theo available?", a: "Not yet. Theo is in development, nothing in Vardren depends on it, and it will never make employment, disciplinary or vetting decisions." },
  { q: "Where is our data held?", a: "Each company’s records are kept separate from every other company’s. Full hosting and data location details are still being prepared, and we will share them with you in writing before you rely on Vardren." },
  { q: "Which countries does Vardren support?", a: "Today Vardren is built for security companies in the United Kingdom, with SIA and Approved Contractor Scheme details." },
];

export function Faq() {
  return (
    <Section labelledBy="faq-title" className="pt-0 sm:pt-0">
      <SectionIntro id="faq-title" title="Questions we are often asked." />
      <div className="mt-10 grid gap-3">
        {faqs.map(({ q, a }) => (
          <details key={q} className="mk-glass group rounded-[24px] p-6 open:bg-white">
            <summary className="flex cursor-pointer list-none items-center justify-between gap-4 font-brand text-xl font-semibold tracking-tight text-(--mk-ink) [&::-webkit-details-marker]:hidden">
              {q}
              <span aria-hidden className="flex size-9 shrink-0 items-center justify-center rounded-full bg-(--mk-ink) text-lg text-white transition-transform group-open:rotate-45">+</span>
            </summary>
            <p className="mt-4 max-w-3xl text-lg leading-relaxed">{a}</p>
          </details>
        ))}
      </div>
    </Section>
  );
}
