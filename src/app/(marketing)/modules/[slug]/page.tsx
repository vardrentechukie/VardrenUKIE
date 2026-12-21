import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { ArrowLeft, Check, UserRound } from "lucide-react";
import { ArrowChip, ButtonLink, Container, Eyebrow, Section, SectionIntro } from "@/components/marketing/ui";
import { CtaBand, PageHero } from "@/components/marketing/sections";
import { currentModuleSlug, groupMeta, moduleBySlug, modules, tintClass } from "@/components/marketing/modules";
import { cn } from "@/lib/utils";

export function generateStaticParams() {
  return modules.map((m) => ({ slug: m.slug }));
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const m = moduleBySlug((await params).slug);
  if (!m) return {};
  return {
    title: { absolute: `${m.name}: ${m.purpose} for security companies` },
    description: `${m.summary} ${m.intro.split(". ")[0]}.`,
    alternates: { canonical: `/modules/${m.slug}` },
    openGraph: { title: m.name, description: m.summary, url: `/modules/${m.slug}` },
  };
}

export default async function ModulePage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const m = moduleBySlug(slug);
  if (!m) {
    const current = currentModuleSlug(slug);
    if (current) redirect(`/modules/${current}`);
    if (slug === "theo") redirect("/modules");
    notFound();
  }
  const index = modules.indexOf(m);
  const next = modules[(index + 1) % modules.length];
  const related = m.connects.map(moduleBySlug).filter((r) => r !== undefined);
  const Icon = m.icon;

  return (
    <>
      <PageHero
        eyebrow={<Link href="/#modules" className="mk-glass inline-flex items-center gap-2 rounded-full px-3.5 py-1.5 text-[13px] font-medium text-(--mk-ink-soft) hover:bg-white"><ArrowLeft className="size-3.5" aria-hidden />{groupMeta[m.group].title}</Link>}
        title={m.headline}
        lead={m.intro}
      >
        <div className="mt-10 flex flex-wrap gap-3">
          <ButtonLink href={`/contact?module=${m.slug}`} arrow>Book a {m.name} demo</ButtonLink>
          <ButtonLink href="/platform" variant="secondaryLight">See the whole platform</ButtonLink>
        </div>
      </PageHero>

      <Section labelledBy="inside-title">
        <div className="grid gap-4 lg:grid-cols-[1.1fr_0.9fr]">
          <div className={cn("rounded-[32px] p-8 sm:p-10", tintClass[m.tint])}>
            <div className="flex items-center gap-4">
              <span className="flex size-14 items-center justify-center rounded-full bg-(--mk-ink) text-white"><Icon className="size-6" aria-hidden /></span>
              <div>
                <p className="text-sm text-(--mk-ink-soft)">{m.purpose}</p>
                <p className="font-brand text-2xl font-semibold tracking-tight text-(--mk-ink)">{m.name}</p>
              </div>
            </div>
            <h2 id="inside-title" className="mt-10 font-brand text-3xl font-semibold tracking-tight text-(--mk-ink) sm:text-4xl">What’s inside</h2>
            <ul className="mt-6 grid gap-2 sm:grid-cols-2">
              {m.features.map((f) => (
                <li key={f} className="flex items-start gap-3 rounded-2xl bg-white/75 p-4 text-[15px] leading-snug text-(--mk-ink)">
                  <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-(--mk-ink) text-white"><Check className="size-3.5" aria-hidden /></span>{f}
                </li>
              ))}
            </ul>
            {m.planned.length > 0 && (
              <div className="mt-8 rounded-2xl border border-dashed border-black/40 p-5">
                <p className="text-sm font-medium text-(--mk-ink)">Planned or still being tested. Not available to customers today.</p>
                <ul className="mt-3 grid gap-2">
                  {m.planned.map((f) => <li key={f} className="text-[15px] leading-snug text-(--mk-ink-soft)">{f}</li>)}
                </ul>
              </div>
            )}
          </div>
          <div className="mk-glass flex flex-col rounded-[32px] p-8 sm:p-10">
            <Eyebrow className="self-start">Who uses it</Eyebrow>
            <ul className="mt-6 grid gap-2">
              {m.users.map((u) => (
                <li key={u} className="flex items-center gap-3 rounded-2xl bg-white/80 p-4 font-medium text-(--mk-ink)">
                  <span className="flex size-9 items-center justify-center rounded-full bg-(--mk-canvas)"><UserRound className="size-4" aria-hidden /></span>{u}
                </li>
              ))}
            </ul>
            <p className="mt-auto pt-8 text-[15px] leading-relaxed">Everyone signs in to the same platform. What each person sees depends on their role and the sites they work at, and your administrators decide both.</p>
          </div>
        </div>
      </Section>

      <Section labelledBy="connects-title" className="pt-0 sm:pt-0">
        <SectionIntro id="connects-title" eyebrow="One record" title={`${m.name} works with`} lead="Modules share the same people, sites and records, so information entered once is there wherever it is needed." />
        <ul className="mt-12 grid gap-4 md:grid-cols-3">
          {related.map((r) => (
            <li key={r.slug}>
              <Link href={`/modules/${r.slug}`} className={cn("group flex h-full flex-col rounded-[28px] p-7 transition-transform duration-300 hover:-translate-y-1 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-(--mk-signal)", tintClass[r.tint])}>
                <div className="flex items-start justify-between">
                  <span className="flex size-12 items-center justify-center rounded-full bg-white/80 text-(--mk-ink)"><r.icon className="size-5" aria-hidden /></span>
                  <ArrowChip />
                </div>
                <h3 className="mt-10 font-brand text-2xl font-semibold tracking-tight text-(--mk-ink)">{r.name}</h3>
                <p className="mt-2 leading-relaxed text-(--mk-ink-soft)">{r.summary}</p>
              </Link>
            </li>
          ))}
        </ul>
        <Container className="mt-10 px-0 sm:px-0">
          <Link href={`/modules/${next.slug}`} className="group mk-glass flex items-center justify-between gap-4 rounded-full py-3 pl-6 pr-3 text-(--mk-ink) hover:bg-white">
            <span><span className="text-sm text-(--mk-subtle)">Next module</span><span className="ml-3 font-medium">{next.name}</span></span>
            <ArrowChip />
          </Link>
        </Container>
      </Section>

      <CtaBand href={`/contact?module=${m.slug}`} />
    </>
  );
}
