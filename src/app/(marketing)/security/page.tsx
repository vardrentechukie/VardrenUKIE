import type { Metadata } from "next";
import { ClipboardList, FolderLock, KeyRound, Lock, ScrollText, ShieldCheck, UsersRound, WifiOff } from "lucide-react";
import { ButtonLink, Eyebrow, Highlight, Section, SectionIntro } from "@/components/marketing/ui";
import { CtaBand, PageHero } from "@/components/marketing/sections";
import { cn } from "@/lib/utils";

export const metadata: Metadata = {
  title: "Security",
  description: "How Vardren, built from frontline experience, protects security operations data: authentication, access control, company data separation, communications integrity, audit history and retention.",
  alternates: { canonical: "/security" },
};

const areas = [
  { icon: KeyRound, title: "Authentication", points: ["Salted password hashing and HTTP-only session cookies", "Authenticator-app two-factor verification, which administrators can require", "Sessions with an absolute eight-hour lifetime by default", "Saved recovery codes. Using one signs out every session and resets the authenticator", "Rate limits on sign-in and recovery, and no public sign-up: accounts are created from invitations"] },
  { icon: UsersRound, title: "Access control", points: ["Permissions by role, adjustable by your administrators", "People only see the sites they are assigned to", "Approval workflows for incidents", "Review and sign out of devices and sessions from the admin area"] },
  { icon: FolderLock, title: "Communications integrity", points: ["Sent messages cannot be deleted; edits and withdrawals keep the original on record", "Acknowledgements are recorded with the person and the time", "Shared files are stored privately and opened through short-lived links", "Previews and downloads of shared files are written to the audit history", "Restricted channels are limited to supervisors"] },
  { icon: ScrollText, title: "Audit and retention", points: ["Audit history for sensitive actions and administrative changes", "Finalised notebook entries are locked, and amendments are recorded alongside the original", "Retention review on a schedule you set. Nothing is deleted automatically"] },
  { icon: Lock, title: "Data protection", points: ["Each company's records are kept separate from every other company's", "Application data held in a private database and storage, accessed only through the Vardren server", "Integration credentials encrypted before they are stored", "The browser never receives database credentials", "Database access for public roles is removed from application tables"] },
  { icon: WifiOff, title: "Working offline", points: ["Selected officer workflows can queue records on the device and send them when the connection returns. Not every function works offline", "Queued records are scoped to the person’s account and organisation", "Clearing browser data also clears unsent records, so send promptly", "Offline behaviour is still being verified on supported devices"] },
];

const tints = ["bg-(--mk-lavender)", "bg-(--mk-blush)", "bg-(--mk-mint)", "bg-(--mk-sky)", "bg-(--mk-butter)", "bg-(--mk-peach)"];

export default function SecurityPage() {
  return (
    <>
      <PageHero eyebrow={<Eyebrow><ShieldCheck className="size-3.5" aria-hidden />Security</Eyebrow>} title={<>Built for records <Highlight>that matter.</Highlight></>} lead="Security companies hold sensitive information about people, incidents and intelligence. Vardren is designed so that your organisation controls who can reach it, and every important action leaves a trace." />

      <Section labelledBy="areas-title">
        <h2 id="areas-title" className="sr-only">How Vardren protects your data</h2>
        <div className="grid gap-4 md:grid-cols-2">
          {areas.map(({ icon: Icon, title, points }, i) => (
            <section key={title} aria-labelledby={`area-${i}`} className={cn("rounded-[32px] p-8 sm:p-10", tints[i % tints.length])}>
              <span className="flex size-12 items-center justify-center rounded-full bg-(--mk-ink) text-white"><Icon className="size-5" aria-hidden /></span>
              <h3 id={`area-${i}`} className="mt-8 font-brand text-2xl font-semibold tracking-tight text-(--mk-ink) sm:text-3xl">{title}</h3>
              <ul className="mt-6 grid gap-2">
                {points.map((point) => (
                  <li key={point} className="flex gap-3 rounded-2xl bg-white/70 p-3.5 text-[15px] leading-snug text-(--mk-ink)"><ShieldCheck className="mt-0.5 size-4 shrink-0 text-(--mk-signal)" aria-hidden />{point}</li>
                ))}
              </ul>
            </section>
          ))}
        </div>
      </Section>

      <Section labelledBy="honest-title" className="pt-0 sm:pt-0">
        <div className="mk-glass rounded-[32px] p-8 sm:p-12">
          <div className="flex items-center gap-3"><ClipboardList className="size-5 text-(--mk-ink)" aria-hidden /><span className="text-sm font-medium text-(--mk-subtle)">Good to know</span></div>
          <SectionIntro id="honest-title" title="Honest about what the platform does and doesn’t do." className="mt-4" />
          <div className="mt-6 grid max-w-3xl gap-4 text-lg leading-relaxed">
            <p>Anyone who can open a conversation can save the files shared in it, so add people to channels and groups with care. Emergency alerts are messages in Vardren. They do not contact the emergency services and are not a monitored alarm.</p>
            <p>Some controls described here are still being verified before launch, and we only describe what is implemented. Vardren helps your organisation keep and protect its records. It does not replace your own policies, data protection assessments or legal advice.</p>
          </div>
          <ButtonLink href="/contact" arrow className="mt-8">Ask us a security question</ButtonLink>
        </div>
      </Section>

      <CtaBand />
    </>
  );
}
