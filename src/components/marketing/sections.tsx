import Link from "next/link";
import type { ReactNode } from "react";
import { ArrowChip, ButtonLink, Heading, Highlight, Lead } from "./ui";
import { groupMeta, modules, tintClass, type ModuleGroup } from "./modules";
import { cn } from "@/lib/utils";

/** The ten modules in three glass columns, each linking to its own page. */
export function ModuleGroups({ headingLevel = "h3" }: { headingLevel?: "h2" | "h3" }) {
  const groups = Object.keys(groupMeta) as ModuleGroup[];
  const H = headingLevel;
  return (
    <div className="grid gap-4 lg:grid-cols-3">
      {groups.map((group) => (
        <div key={group} className="mk-glass flex flex-col rounded-[32px] p-3">
          <div className="px-4 pb-5 pt-4">
            <H className="font-brand text-2xl font-semibold tracking-tight text-(--mk-ink)">{groupMeta[group].title}</H>
            <p className="mt-2 text-[15px] leading-relaxed">{groupMeta[group].body}</p>
          </div>
          <ul className="grid gap-2">
            {modules.filter((m) => m.group === group).map((m) => (
              <li key={m.slug}>
                <Link href={`/modules/${m.slug}`} className={cn("group flex items-center gap-4 rounded-[22px] p-4 transition-transform duration-300 hover:-translate-y-0.5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-(--mk-signal)", tintClass[m.tint])}>
                  <span className="flex size-11 shrink-0 items-center justify-center rounded-full bg-white/80 text-(--mk-ink)"><m.icon className="size-5" aria-hidden /></span>
                  <span className="min-w-0 flex-1">
                    <span className="block font-medium text-(--mk-ink)">{m.name}</span>
                    <span className="mt-0.5 block text-sm leading-snug text-(--mk-ink-soft)">{m.summary}</span>
                  </span>
                  <ArrowChip className="size-9" />
                </Link>
              </li>
            ))}
          </ul>
        </div>
      ))}
    </div>
  );
}

/** Closing call to action used at the foot of every marketing page. */
export function CtaBand({ title = <>Built for <Highlight>your operation.</Highlight></>, body = "Tell us about your security operation and we’ll show you how Vardren would work for your officers, your control room and your clients.", href = "/contact" }: { title?: ReactNode; body?: string; href?: string }) {
  return (
    <section aria-labelledby="cta-title" className="px-3 pb-3 sm:px-5 sm:pb-5">
      <div className="mk-wash relative mx-auto max-w-7xl overflow-hidden rounded-[40px] px-6 py-20 text-center sm:py-28">
        <div aria-hidden className="mk-grid pointer-events-none absolute inset-0" />
        <div className="relative mx-auto max-w-3xl">
          <Heading><span id="cta-title">{title}</span></Heading>
          <Lead className="mx-auto mt-6 max-w-xl">{body}</Lead>
          <div className="mt-10 flex flex-wrap justify-center gap-3">
            <ButtonLink href={href} arrow>Request a demo</ButtonLink>
            <ButtonLink href="/platform" variant="secondaryLight">Explore the platform</ButtonLink>
          </div>
        </div>
      </div>
    </section>
  );
}

/** Light hero used by inner pages. */
export function PageHero({ eyebrow, title, lead, children, id = "page-title" }: { eyebrow: ReactNode; title: ReactNode; lead?: ReactNode; children?: ReactNode; id?: string }) {
  return (
    <section aria-labelledby={id} className="mk-wash relative -mt-[92px] overflow-hidden pb-16 pt-[152px] sm:-mt-[96px] sm:pb-20 sm:pt-[184px]">
      <div aria-hidden className="mk-grid pointer-events-none absolute inset-0" />
      <div className="relative mx-auto w-full max-w-7xl px-5 sm:px-8">
        <div className="mk-rise max-w-4xl">
          {eyebrow}
          <Heading as="h1" className="mt-6 lg:text-7xl"><span id={id}>{title}</span></Heading>
          {lead && <Lead className="mt-6 max-w-2xl">{lead}</Lead>}
          {children}
        </div>
      </div>
    </section>
  );
}
