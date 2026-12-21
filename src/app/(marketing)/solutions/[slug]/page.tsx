import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, Check } from "lucide-react";
import { ArrowChip, ButtonLink, Eyebrow, Section, SectionIntro } from "@/components/marketing/ui";
import { CtaBand, PageHero } from "@/components/marketing/sections";
import { solutionBySlug, solutions } from "@/components/marketing/solutions";
import { moduleBySlug, tintClass } from "@/components/marketing/modules";
import { cn } from "@/lib/utils";

export function generateStaticParams() {
  return solutions.map((s) => ({ slug: s.slug }));
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const s = solutionBySlug((await params).slug);
  if (!s) return {};
  return {
    title: { absolute: `${s.name} software · Vardren` },
    description: `${s.headline} ${s.intro.split(". ")[0]}.`,
    alternates: { canonical: `/solutions/${s.slug}` },
    openGraph: { title: `${s.name} · Vardren`, description: s.focus, url: `/solutions/${s.slug}` },
  };
}

export default async function SolutionPage({ params }: { params: Promise<{ slug: string }> }) {
  const s = solutionBySlug((await params).slug);
  if (!s) notFound();
  const products = [...new Set(s.helps.map((h) => h.product))].map(moduleBySlug).filter((m) => m !== undefined);
  return (
    <>
      <PageHero
        eyebrow={<Link href="/solutions" className="mk-glass inline-flex items-center gap-2 rounded-full px-3.5 py-1.5 text-[13px] font-medium text-(--mk-ink-soft) hover:bg-white"><ArrowLeft className="size-3.5" aria-hidden />Solutions</Link>}
        title={s.headline}
        lead={s.intro}
      >
        <div className="mt-10 flex flex-wrap gap-3"><ButtonLink href="/contact" arrow>Request a demo</ButtonLink><ButtonLink href="/modules" variant="secondaryLight">See the products</ButtonLink></div>
      </PageHero>

      <Section labelledBy="challenges-title">
        <SectionIntro id="challenges-title" eyebrow={s.name} title="What makes it hard." />
        <ul className="mt-12 grid gap-4 md:grid-cols-3">
          {s.challenges.map((c) => (
            <li key={c.title} className="mk-glass rounded-[28px] p-7">
              <h3 className="font-brand text-xl font-semibold tracking-tight text-(--mk-ink)">{c.title}</h3>
              <p className="mt-3 leading-relaxed">{c.body}</p>
            </li>
          ))}
        </ul>
      </Section>

      <Section labelledBy="helps-title" className="pt-0 sm:pt-0">
        <div className={cn("rounded-[32px] p-8 sm:p-10", tintClass[s.tint])}>
          <h2 id="helps-title" className="font-brand text-3xl font-semibold tracking-tight text-(--mk-ink) sm:text-4xl">How Vardren helps</h2>
          <ul className="mt-8 grid gap-3 md:grid-cols-2">
            {s.helps.map((h) => (
              <li key={h.title} className="flex gap-3 rounded-2xl bg-white/75 p-5">
                <span className="mt-0.5 flex size-6 shrink-0 items-center justify-center rounded-full bg-(--mk-ink) text-white"><Check className="size-3.5" aria-hidden /></span>
                <span><span className="block font-medium text-(--mk-ink)">{h.title}</span><span className="mt-1 block text-[15px] leading-snug text-(--mk-ink-soft)">{h.body}</span></span>
              </li>
            ))}
          </ul>
        </div>
      </Section>

      <Section labelledBy="products-title" className="pt-0 sm:pt-0">
        <SectionIntro id="products-title" eyebrow="One platform" title="The products behind it." lead="These are connected capabilities of one product, so they share the same people, sites and records." />
        <ul className="mt-12 grid gap-4 md:grid-cols-2 xl:grid-cols-4">
          {products.map((m) => (
            <li key={m.slug}>
              <Link href={`/modules/${m.slug}`} className={cn("group flex h-full flex-col rounded-[28px] p-6 transition-transform duration-300 hover:-translate-y-1 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-black", tintClass[m.tint])}>
                <div className="flex items-start justify-between"><span className="flex size-11 items-center justify-center rounded-full bg-white/80 text-(--mk-ink)"><m.icon className="size-5" aria-hidden /></span><ArrowChip className="size-9" /></div>
                <h3 className="mt-8 font-brand text-xl font-semibold tracking-tight text-(--mk-ink)">{m.name}</h3>
                <p className="mt-2 text-[15px] leading-snug text-(--mk-ink-soft)">{m.summary}</p>
              </Link>
            </li>
          ))}
        </ul>
      </Section>
      <CtaBand />
    </>
  );
}
