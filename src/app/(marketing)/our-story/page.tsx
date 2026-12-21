import type { Metadata } from "next";
import { Eyebrow, Highlight, Section, SectionIntro, ButtonLink } from "@/components/marketing/ui";
import { CtaBand, PageHero } from "@/components/marketing/sections";
import { Wordmark } from "@/components/brand/wordmark";
import { cn } from "@/lib/utils";

export const metadata: Metadata = {
  title: "Our story",
  description: "Vardren began development in 2026, founded by an SIA-licensed security officer, to make security work easier for officers and the companies they work for. Built from frontline experience.",
  alternates: { canonical: "/our-story" },
  openGraph: { title: "Our story · Vardren", description: "Born on the frontline. Vardren is being built by an SIA-licensed security officer who has lived the paperwork, the reports and the shift changes.", url: "/our-story" },
};

const values = [
  { name: "People first", body: "Technology should support officers, not create unnecessary burdens.", tint: "bg-(--mk-lavender)" },
  { name: "Simplicity", body: "Complex security operations deserve straightforward software.", tint: "bg-(--mk-peach)" },
  { name: "Accountability", body: "Reliable records, transparent processes and responsible decisions.", tint: "bg-(--mk-mint)" },
  { name: "Trust", body: "Protect sensitive information and respect the people behind it.", tint: "bg-(--mk-ice)" },
  { name: "Innovation with purpose", body: "Build functionality that solves genuine industry problems.", tint: "bg-(--mk-lilac)" },
  { name: "Industry understanding", body: "Develop software informed by real frontline experience.", tint: "bg-(--mk-yellow)" },
];

export default function OurStoryPage() {
  return (
    <>
      <PageHero eyebrow={<Eyebrow>Our story</Eyebrow>} title={<>Born on <Highlight>the frontline.</Highlight></>} lead="Vardren began development in 2026 with a clear ambition: to improve the way security companies and their officers work." />

      <Section labelledBy="story-title">
        <div className="grid gap-12 lg:grid-cols-[0.8fr_1.2fr]">
          <div className="lg:sticky lg:top-32 lg:self-start">
            <h2 id="story-title" className="sr-only">Our story</h2>
            <Wordmark tone="default" height={72} className="-ml-3" />
            <p className="mt-6 font-brand text-2xl font-semibold tracking-tight text-(--mk-ink)">Built from frontline experience.</p>
          </div>
          <div className="grid max-w-2xl gap-6 text-lg leading-relaxed text-(--mk-ink-soft) sm:text-xl">
            <p>Founded by someone with SIA Security Guarding licence experience across retail loss prevention, football match security and static guarding, Vardren is being developed with a firsthand understanding of the challenges facing the private security industry.</p>
            <p>From time-consuming incident reports and daily occurrence books to fragmented communications, workforce scheduling and administrative processes, we understand how much time can be spent managing security work rather than delivering it.</p>
            <p>We believe technology should make the job easier, not add another layer of complexity.</p>
            <p>That’s why we’re building Vardren: one connected platform bringing together workforce management, frontline operations, communications, HR and compliance.</p>
            <p>Designed around the people who use it, from the officer on the shop floor to the controller, operations manager and company director.</p>
            <p className="font-brand text-2xl font-semibold tracking-tight text-(--mk-ink) sm:text-3xl">Built from experience. Designed for the future of security.</p>
          </div>
        </div>
      </Section>

      <Section labelledBy="mission-title" className="pt-0 sm:pt-0">
        <h2 id="mission-title" className="sr-only">Mission and vision</h2>
        <div className="grid gap-4 md:grid-cols-2">
          <div className="rounded-[32px] bg-(--mk-ink) p-8 text-white sm:p-10">
            <p className="text-sm font-medium text-(--mk-yellow)">Our mission</p>
            <p className="mt-6 font-brand text-2xl font-semibold leading-snug tracking-tight sm:text-3xl">To simplify security operations through connected, intuitive technology that supports frontline officers and the organisations they work for.</p>
          </div>
          <div className="mk-glass rounded-[32px] p-8 sm:p-10">
            <p className="text-sm font-medium text-(--mk-subtle)">Our vision</p>
            <p className="mt-6 font-brand text-2xl font-semibold leading-snug tracking-tight text-(--mk-ink) sm:text-3xl">To become a trusted technology partner for security companies across the United Kingdom and Ireland, helping modernise how the industry operates.</p>
          </div>
        </div>
      </Section>

      <Section labelledBy="values-title" className="pt-0 sm:pt-0">
        <SectionIntro id="values-title" eyebrow="Our values" title={<>What we hold <Highlight>ourselves to.</Highlight></>} />
        <ul className="mt-14 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {values.map((v) => (
            <li key={v.name} className={cn("rounded-[28px] p-7", v.tint)}>
              <h3 className="font-brand text-2xl font-semibold tracking-tight text-(--mk-ink)">{v.name}</h3>
              <p className="mt-3 leading-relaxed text-(--mk-ink-soft)">{v.body}</p>
            </li>
          ))}
        </ul>
      </Section>

      <Section labelledBy="promise-title" className="pt-0 sm:pt-0">
        <div className="mk-glass rounded-[32px] p-8 text-center sm:p-14">
          <Eyebrow>Our promise</Eyebrow>
          <h2 id="promise-title" className="mx-auto mt-6 max-w-3xl font-brand text-3xl font-semibold leading-[1.2] tracking-tight text-(--mk-ink) text-balance sm:text-5xl">Less administration. Better-connected teams. <Highlight>More time for security.</Highlight></h2>
          <p className="mx-auto mt-6 max-w-2xl text-lg leading-relaxed">Vardren is a security software company, not a security contractor. We build the tools; your officers and your company do the work that keeps people safe.</p>
          <div className="mt-8 flex flex-wrap justify-center gap-3"><ButtonLink href="/contact" arrow>Book a demo</ButtonLink><ButtonLink href="/platform" variant="secondaryLight">Explore the platform</ButtonLink></div>
        </div>
      </Section>

      <CtaBand />
    </>
  );
}
