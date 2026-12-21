import type { Metadata } from "next";
import Link from "next/link";
import { ButtonLink, Eyebrow, Section } from "@/components/marketing/ui";
import { ArrowChip } from "@/components/marketing/ui";
import { CtaBand, PageHero } from "@/components/marketing/sections";
import { solutions } from "@/components/marketing/solutions";
import { tintClass } from "@/components/marketing/modules";
import { cn } from "@/lib/utils";

export const metadata: Metadata = {
  title: "Solutions for security businesses",
  description: "How Vardren fits manned guarding, retail, event, mobile, corporate and in-house security teams, and control rooms. Built from frontline experience.",
  alternates: { canonical: "/solutions" },
};

export default function SolutionsPage() {
  return (
    <>
      <PageHero eyebrow={<Eyebrow>Solutions</Eyebrow>} title="Built around how your kind of security works." lead="Every security business is different. See how the same connected platform fits the way you operate.">
        <div className="mt-10 flex flex-wrap gap-3"><ButtonLink href="/contact" arrow>Request a demo</ButtonLink><ButtonLink href="/platform" variant="secondaryLight">Explore the platform</ButtonLink></div>
      </PageHero>
      <Section>
        <ul className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {solutions.map((s) => (
            <li key={s.slug}>
              <Link href={`/solutions/${s.slug}`} className={cn("group flex h-full flex-col rounded-[28px] p-7 transition-transform duration-300 hover:-translate-y-1 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-black", tintClass[s.tint])}>
                <div className="flex items-start justify-between">
                  <span className="flex size-12 items-center justify-center rounded-full bg-white/80 text-(--mk-ink)"><s.icon className="size-5" aria-hidden /></span>
                  <ArrowChip />
                </div>
                <h2 className="mt-10 font-brand text-2xl font-semibold tracking-tight text-(--mk-ink)">{s.name}</h2>
                <p className="mt-2 leading-relaxed text-(--mk-ink-soft)">{s.focus}</p>
              </Link>
            </li>
          ))}
        </ul>
      </Section>
      <CtaBand />
    </>
  );
}
