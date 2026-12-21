import type { Metadata } from "next";
import { Building2, Fingerprint, Handshake, LayoutDashboard, Lock, Settings2, Smartphone, ClipboardCheck } from "lucide-react";
import { ButtonLink, Eyebrow, Highlight, Section, SectionIntro } from "@/components/marketing/ui";
import { CtaBand, PageHero } from "@/components/marketing/sections";
import { ModulePicker } from "./module-picker";

export const metadata: Metadata = {
  title: "Pricing",
  description: "Vardren is quoted around the products you switch on and the size of your team. Choose what you need and request a quote.",
  alternates: { canonical: "/pricing" },
};

const included = [
  { icon: Smartphone, text: "The officer app, on the phones your team already carry" },
  { icon: LayoutDashboard, text: "The desktop workspace for control rooms and managers" },
  { icon: Settings2, text: "Administration for users, permissions, sites and devices" },
  { icon: Building2, text: "Guided company set-up for security companies" },
  { icon: Fingerprint, text: "Two-factor sign-in and role-based access" },
  { icon: ClipboardCheck, text: "Audit history for sensitive actions" },
  { icon: Lock, text: "Your company’s data kept separate from every other" },
  { icon: Handshake, text: "One sign-in and one record across every module" },
];

const faqs = [
  { q: "Can we start with one module?", a: "Yes. Modules are switched on according to your subscription, so you can start with the one you need most and add others later without a new integration." },
  { q: "Do officers need company phones?", a: "No. The officer app runs on the phones your officers already carry, and records are tied to their own account." },
  { q: "Can our clients see their reports?", a: "Yes, with Vardren Client. You choose what is published to each client, and their requests are timed and tracked." },
  { q: "Does Vardren support Ireland?", a: "Vardren is being built for security companies across the UK and Ireland. Today the set-up covers UK licensing, with SIA and Approved Contractor Scheme details. Tell us if you operate in Ireland and we will be straightforward about where we are." },
];

export default function PricingPage() {
  return (
    <>
      <PageHero eyebrow={<Eyebrow>Pricing</Eyebrow>} title={<>Pay for what <Highlight>you use.</Highlight></>} lead="Every operation is different, so we quote around the products you switch on and the size of your team. Choose what you need below and we’ll come back to you with a quote.">
        <div className="mt-10 flex flex-wrap gap-3"><ButtonLink href="#picker" arrow>Build your quote</ButtonLink><ButtonLink href="/contact" variant="secondaryLight">Talk to us</ButtonLink></div>
      </PageHero>

      <Section id="picker" labelledBy="picker-title" className="scroll-mt-24">
        <SectionIntro id="picker-title" eyebrow="Step one" title="Choose your products." lead="Pick as many or as few as you like. Theo is in development, so it is shown for interest only. Your selection is carried into the demo form." />
        <div className="mt-12"><ModulePicker /></div>
      </Section>

      <Section labelledBy="included-title" className="pt-0 sm:pt-0">
        <div className="grid gap-4 lg:grid-cols-[0.9fr_1.1fr]">
          <div className="rounded-[32px] bg-(--mk-lavender) p-8 sm:p-10">
            <h2 id="included-title" className="font-brand text-3xl font-semibold tracking-tight text-(--mk-ink) sm:text-5xl">Included with every plan.</h2>
            <p className="mt-5 text-lg leading-relaxed text-(--mk-ink-soft)">Whichever modules you choose, the platform around them comes as standard.</p>
          </div>
          <ul className="mk-glass grid gap-2 rounded-[32px] p-3 sm:grid-cols-2">
            {included.map(({ icon: Icon, text }) => (
              <li key={text} className="flex items-start gap-3 rounded-[22px] bg-white/80 p-4 text-[15px] leading-snug text-(--mk-ink)">
                <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-(--mk-ink) text-white"><Icon className="size-4" aria-hidden /></span>{text}
              </li>
            ))}
          </ul>
        </div>
      </Section>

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

      <CtaBand />
    </>
  );
}
