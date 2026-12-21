import type { Metadata } from "next";
import Link from "next/link";
import { Building2, LifeBuoy, ShieldCheck, ShieldAlert } from "lucide-react";
import { ButtonLink, Eyebrow, Section, SectionIntro } from "@/components/marketing/ui";
import { CtaBand, PageHero } from "@/components/marketing/sections";
import { cn } from "@/lib/utils";

export const metadata: Metadata = {
  title: "Resources, trust and company information",
  description: "Company information, how to reach Vardren, and an honest list of the trust documents that are available now and those still being prepared.",
  alternates: { canonical: "/resources" },
};

type Status = "Available" | "In preparation" | "Not yet available";

/**
 * Trust information. A row says "Available" only when the page exists and its content is implemented today.
 * Everything else is shown as in preparation, so the site never implies a policy, commitment or certification that does not exist.
 */
const items: { name: string; body: string; status: Status; href?: string }[] = [
  { name: "Security overview", body: "How authentication, access control, company data separation, audit history and offline records work.", status: "Available", href: "/security" },
  { name: "Company information", body: "Who is behind Vardren and how to reach us.", status: "Available", href: "#company" },
  { name: "Reporting a vulnerability", body: "How to tell us about a security problem.", status: "Available", href: "#vulnerability" },
  { name: "Customer support", body: "Customers are supported through their account and the contact form. Support hours and response targets are not yet published.", status: "In preparation" },
  { name: "Privacy notice", body: "How Vardren handles personal information.", status: "In preparation" },
  { name: "Terms of service", body: "The terms customers agree to.", status: "In preparation" },
  { name: "Data processing information", body: "Processor terms and sub-processors for customers' records.", status: "In preparation" },
  { name: "Hosting and data location", body: "Where Vardren is hosted and where customer data is stored.", status: "In preparation" },
  { name: "Backup and recovery", body: "How data is backed up and how quickly it can be restored.", status: "In preparation" },
  { name: "Service status page", body: "A public page showing availability and incidents.", status: "Not yet available" },
];

const tone: Record<Status, string> = { Available: "bg-(--mk-mint) text-(--mk-ink)", "In preparation": "bg-(--mk-peach) text-(--mk-ink)", "Not yet available": "bg-(--mk-line) text-(--mk-ink)" };

export default function ResourcesPage() {
  return (
    <>
      <PageHero eyebrow={<Eyebrow><ShieldCheck className="size-3.5" aria-hidden />Resources</Eyebrow>} title="Trust, openly stated." lead="Security companies hold sensitive records, so credibility matters. Here is what we can show today, and what we are still preparing. We would rather list a gap than imply something that is not in place.">
        <div className="mt-10 flex flex-wrap gap-3"><ButtonLink href="/security" arrow>Read the security overview</ButtonLink><ButtonLink href="/contact" variant="secondaryLight">Ask us a question</ButtonLink></div>
      </PageHero>

      <Section labelledBy="status-title">
        <SectionIntro id="status-title" eyebrow="Trust information" title="What is available and what is not yet." />
        <ul className="mt-12 grid gap-3 md:grid-cols-2">
          {items.map((i) => (
            <li key={i.name} className="mk-glass flex flex-col rounded-[24px] p-6">
              <div className="flex items-start justify-between gap-4">
                <h3 className="font-brand text-xl font-semibold tracking-tight text-(--mk-ink)">{i.href ? <Link href={i.href} className="underline-offset-4 hover:underline">{i.name}</Link> : i.name}</h3>
                <span className={cn("shrink-0 rounded-full px-3 py-1 text-[13px] font-medium", tone[i.status])}>{i.status}</span>
              </div>
              <p className="mt-3 text-[15px] leading-relaxed">{i.body}</p>
            </li>
          ))}
        </ul>
        <p className="mt-6 max-w-3xl text-sm text-(--mk-subtle)">Vardren helps your organisation keep and protect its records. It does not replace your own policies, data protection assessments or legal advice, and we do not claim any certification or accreditation.</p>
      </Section>

      <Section id="company" labelledBy="company-title" className="scroll-mt-24 pt-0 sm:pt-0">
        <div className="grid gap-4 lg:grid-cols-2">
          <div className="rounded-[32px] bg-(--mk-lavender) p-8 sm:p-10">
            <span className="flex size-12 items-center justify-center rounded-full bg-(--mk-ink) text-white"><Building2 className="size-5" aria-hidden /></span>
            <h2 id="company-title" className="mt-8 font-brand text-3xl font-semibold tracking-tight text-(--mk-ink)">Company information</h2>
            <dl className="mt-6 grid gap-3 text-[15px]">
              <div className="rounded-2xl bg-white/75 p-4"><dt className="text-(--mk-muted)">Company</dt><dd className="font-medium text-(--mk-ink)">Vardren Technologies</dd></div>
              <div className="rounded-2xl bg-white/75 p-4"><dt className="text-(--mk-muted)">Product</dt><dd className="font-medium text-(--mk-ink)">Vardren, workforce and operations software for security companies</dd></div>
              <div className="rounded-2xl bg-white/75 p-4"><dt className="text-(--mk-muted)">Development started</dt><dd className="font-medium text-(--mk-ink)">2026</dd></div>
              <div className="rounded-2xl bg-white/75 p-4"><dt className="text-(--mk-muted)">Founder</dt><dd className="font-medium text-(--mk-ink)">Kyle Robb, SIA-licensed Security Officer</dd></div>
              <div className="rounded-2xl bg-white/75 p-4"><dt className="text-(--mk-muted)">Market</dt><dd className="font-medium text-(--mk-ink)">United Kingdom</dd></div>
              <div className="rounded-2xl bg-white/75 p-4"><dt className="text-(--mk-muted)">Contact</dt><dd className="font-medium text-(--mk-ink)"><Link href="/contact" className="underline underline-offset-4">Request a demo or ask a question</Link></dd></div>
            </dl>
          </div>
          <div className="grid gap-4">
            <div id="vulnerability" className="mk-glass scroll-mt-24 rounded-[32px] p-8 sm:p-10">
              <span className="flex size-12 items-center justify-center rounded-full bg-(--mk-ink) text-white"><ShieldAlert className="size-5" aria-hidden /></span>
              <h2 className="mt-8 font-brand text-2xl font-semibold tracking-tight text-(--mk-ink)">Reporting a vulnerability</h2>
              <p className="mt-3 leading-relaxed">If you believe you have found a security problem in Vardren, tell us through the <Link href="/contact" className="font-medium text-(--mk-ink) underline underline-offset-4">contact form</Link>, starting your message with “Security”. Please give enough detail to reproduce it, and do not access or change anyone else’s data. A dedicated security address and a formal disclosure policy are in preparation.</p>
            </div>
            <div className="rounded-[32px] bg-(--mk-ice) p-8 sm:p-10">
              <span className="flex size-12 items-center justify-center rounded-full bg-(--mk-ink) text-white"><LifeBuoy className="size-5" aria-hidden /></span>
              <h2 className="mt-8 font-brand text-2xl font-semibold tracking-tight text-(--mk-ink)">Support</h2>
              <p className="mt-3 leading-relaxed text-(--mk-ink-soft)">Vardren is in development, so support is handled directly by the team. Get in touch through the contact form and we will reply. Published support hours and response targets will follow when we can commit to them.</p>
            </div>
          </div>
        </div>
      </Section>
      <CtaBand />
    </>
  );
}
