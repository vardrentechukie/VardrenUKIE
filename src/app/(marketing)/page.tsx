import type { Metadata } from "next";
import Link from "next/link";
import { BellRing, ClipboardCheck, FileSignature, Lock, MessagesSquare, Radio, Settings2, ShieldCheck, Smartphone, UsersRound, Building2, Store, Ticket, ArrowRight, FolderLock, WifiOff, ScrollText } from "lucide-react";
import { ButtonLink, Container, Eyebrow, Heading, Lead, Section } from "@/components/marketing/ui";
import { ConsoleMock, OfflineMock, PhoneMock } from "@/components/marketing/visuals";

export const metadata: Metadata = {
  title: "Operational software for UK security companies",
  description: "Vardren gives security companies one secure platform for incidents, the daily occurrence book, officer notebooks, intelligence and tracked communications. Your workforce. Your operations. One platform.",
};

const problems = [
  { title: "Paper notebooks and photos", body: "Handwritten notes are hard to search, easy to lose and slow to turn into something a client or a court can use." },
  { title: "Messaging apps and spreadsheets", body: "Instructions in personal chat threads and incidents in spreadsheets leave you unable to prove who was told what, and when." },
  { title: "Tools that stop at the control room", body: "Control sees one picture and officers see another. Supervisors chase updates by phone instead of seeing them as they happen." },
];

const modules = [
  { icon: Smartphone, name: "Vardren Mobile", body: "A focused workspace on the officer’s own device: notebook, incidents, the occurrence book and chat, with an emergency alert within reach." },
  { icon: ScrollText, name: "Incidents", body: "Report, review and close incidents with priorities, timelines and a linked chat channel. Export the register to CSV for clients." },
  { icon: ClipboardCheck, name: "Daily occurrence book", body: "A tamper-evident daily log for each site. Entries cannot be edited or deleted, and corrections are added as new entries." },
  { icon: FileSignature, name: "Officer notebook", body: "Pocket-notebook entries that are finalised and locked, with amendments recorded alongside the original." },
  { icon: Radio, name: "Intelligence", body: "Reports, alerts and briefings graded by source and information, approved before they are shared, with review dates." },
  { icon: MessagesSquare, name: "Vardren Chat", body: "Direct messages, groups, site and incident channels, priority broadcasts with tracked acknowledgement, check-ins and file previews." },
];

const audiences = [
  { icon: Building2, title: "Contract guarding", body: "Run many sites and clients from one platform, with each officer seeing only the sites they are assigned to." },
  { icon: Store, title: "Retail and loss prevention", body: "Record incidents consistently and share graded intelligence with the stores that need it." },
  { icon: Ticket, title: "Events and door supervision", body: "Send tracked broadcasts to every channel at once and see who has acknowledged." },
  { icon: UsersRound, title: "Control rooms", body: "Brief, check on and coordinate officers from one conversation view, with incidents linked in." },
];

const steps = [
  { n: "01", title: "Capture it once", body: "Officers record incidents, notebook entries and occurrences on their device. Records are saved as they type and queued if the signal drops." },
  { n: "02", title: "Control it live", body: "Supervisors and control see updates as they arrive, review and approve through workflows you configure, and keep everyone informed." },
  { n: "03", title: "Close it out properly", body: "The record, the conversation and the audit trail stay together, ready for the client, the police or your own review." },
];

const controls = [
  "Sign-in with authenticator-app two-factor verification",
  "Role-based access, limited to the sites a person works at",
  "Eight-hour sessions, with sign-out of other devices",
  "Private file storage with short-lived access links",
  "Audit history for sensitive actions and approvals",
  "Retention review you schedule. No automatic deletion",
];

export default function Home() {
  return (
    <>
      <section className="relative overflow-hidden bg-(--vardren-midnight-navy)">
        <div aria-hidden className="pointer-events-none absolute inset-0 bg-[radial-gradient(60rem_30rem_at_80%_-10%,rgba(37,99,235,0.35),transparent),radial-gradient(40rem_24rem_at_0%_100%,rgba(96,165,250,0.12),transparent)]" />
        <Container className="relative grid items-center gap-14 py-20 sm:py-28 lg:grid-cols-[1.1fr_1fr]">
          <div>
            <Eyebrow tone="dark">Operational software for security companies</Eyebrow>
            <Heading as="h1" tone="dark" className="mt-5">Your workforce. Your operations. One platform.</Heading>
            <Lead tone="dark" className="mt-6 max-w-xl">Vardren gives your officers, supervisors and control room one secure platform for incidents, the occurrence book, notebooks, intelligence and tracked communications. Captured once, on the officer’s device, and ready when the client or the police ask for it.</Lead>
            <div className="mt-9 flex flex-wrap gap-3">
              <ButtonLink href="/contact" arrow>Request a demo</ButtonLink>
              <ButtonLink href="/platform" variant="secondaryDark">Explore the platform</ButtonLink>
            </div>
            <p className="mt-6 text-sm text-slate-400">Rostering, HR, compliance, frontline operations and command and control. For security providers and in-house teams across the UK and Ireland.</p>
          </div>
          <div className="relative flex flex-col items-center gap-6 lg:items-end">
            <ConsoleMock />
            <div className="lg:-mt-16 lg:mr-auto lg:-translate-x-6"><PhoneMock /></div>
          </div>
        </Container>
      </section>

      <Section>
        <div className="max-w-2xl">
          <Eyebrow>The problem</Eyebrow>
          <Heading className="mt-3">Your records are only as good as where they live.</Heading>
          <Lead className="mt-4">Most security companies run on a mix of notebooks, messaging apps and spreadsheets. It works until someone needs the full story.</Lead>
        </div>
        <ul className="mt-12 grid gap-5 md:grid-cols-3">
          {problems.map((item) => (
            <li key={item.title} className="rounded-2xl border border-slate-200 bg-(--vardren-cloud-grey) p-6">
              <h3 className="text-lg font-semibold text-(--vardren-midnight-navy)">{item.title}</h3>
              <p className="mt-2 leading-relaxed text-slate-600">{item.body}</p>
            </li>
          ))}
        </ul>
      </Section>

      <Section tone="grey">
        <div className="max-w-2xl">
          <Eyebrow>The platform</Eyebrow>
          <Heading className="mt-3">Everything a shift needs, in one place.</Heading>
          <Lead className="mt-4">Vardren covers the operational record from the first note to the final approval, with each part built to work with the others.</Lead>
        </div>
        <ul className="mt-12 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {modules.map(({ icon: Icon, name, body }) => (
            <li key={name} className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
              <span className="flex size-11 items-center justify-center rounded-xl bg-(--blue-50) text-(--vardren-signal-blue)"><Icon className="size-5" aria-hidden /></span>
              <h3 className="mt-5 text-lg font-semibold text-(--vardren-midnight-navy)">{name}</h3>
              <p className="mt-2 leading-relaxed text-slate-600">{body}</p>
            </li>
          ))}
        </ul>
        <Link href="/platform" className="mt-10 inline-flex items-center gap-2 font-semibold text-(--vardren-signal-blue) hover:underline">See every module <ArrowRight className="size-4" aria-hidden /></Link>
      </Section>

      <Section>
        <div className="max-w-2xl">
          <Eyebrow>How it works</Eyebrow>
          <Heading className="mt-3">From the first note to the final sign-off.</Heading>
        </div>
        <ol className="mt-12 grid gap-8 md:grid-cols-3">
          {steps.map((step) => (
            <li key={step.n} className="border-t-2 border-(--vardren-signal-blue) pt-5">
              <p className="font-brand text-sm font-extrabold text-(--vardren-signal-blue)">{step.n}</p>
              <h3 className="mt-2 text-xl font-semibold text-(--vardren-midnight-navy)">{step.title}</h3>
              <p className="mt-2 leading-relaxed text-slate-600">{step.body}</p>
            </li>
          ))}
        </ol>
      </Section>

      <Section tone="navy">
        <div className="max-w-3xl">
          <Eyebrow tone="dark">Communications built for security</Eyebrow>
          <Heading tone="dark" className="mt-3">Prove how fast your team responds. Win the contract.</Heading>
          <Lead tone="dark" className="mt-4">Clients and tender panels ask the same question: when something goes wrong, how quickly does someone answer? Vardren Chat times every alert, check-in and client request, escalates the ones nobody has answered, and turns the evidence into reports you can hand over.</Lead>
        </div>
        <ul className="mt-10 grid gap-4 text-slate-200 sm:grid-cols-2 lg:grid-cols-3">
          {["Escalation timers: unanswered alerts, check-ins and client requests escalate to supervisors, then control", "Response-time reports by site and type, as CSV or a branded PDF for tenders and monthly client reviews", "Conversation records as a PDF with exact times, acknowledgements and a SHA-256 integrity hash", "A private client page: share the updates you choose and receive requests that are timed and tracked", "Welfare check-ins, broadcasts and emergency alerts that must be acknowledged", "Replies, reactions, @mentions, pinned messages and search", "Edits and withdrawals keep the original wording on record", "Image, PDF and text previews inside the conversation"].map((item) => (
            <li key={item} className="flex gap-3 rounded-xl border border-white/10 bg-white/5 p-4"><ShieldCheck className="mt-0.5 size-5 shrink-0 text-(--vardren-light-blue)" aria-hidden />{item}</li>
          ))}
        </ul>
        <p className="mt-6 max-w-3xl text-sm text-slate-400">Escalation is shown to supervisors and control on any device with Vardren open. Emergency alerts are messages in Vardren: they do not contact the emergency services and are not a monitored alarm. Call 999 if anyone is in danger.</p>
      </Section>

      <Section>
        <div className="grid items-center gap-12 lg:grid-cols-2">
          <OfflineMock />
          <div>
            <Eyebrow>Built for the real world</Eyebrow>
            <Heading className="mt-3">Plant rooms and basements don’t have signal. Your records still need to be saved.</Heading>
            <Lead className="mt-4">Operational records are encrypted and queued on the device, survive a reload and are sent automatically when the connection comes back. If someone else has updated the same record, you choose which version stands. Nothing is overwritten silently.</Lead>
            <ul className="mt-6 grid gap-3 text-slate-700">
              <li className="flex gap-3"><WifiOff className="mt-0.5 size-5 shrink-0 text-(--vardren-signal-blue)" aria-hidden />Pending records are visible so nothing goes missing</li>
              <li className="flex gap-3"><Lock className="mt-0.5 size-5 shrink-0 text-(--vardren-signal-blue)" aria-hidden />Encrypted on the device and tied to the person’s account</li>
            </ul>
          </div>
        </div>
      </Section>

      <Section tone="grey">
        <div className="max-w-2xl">
          <Eyebrow>Who it’s for</Eyebrow>
          <Heading className="mt-3">Designed around how UK security companies work.</Heading>
        </div>
        <ul className="mt-12 grid gap-5 sm:grid-cols-2">
          {audiences.map(({ icon: Icon, title, body }) => (
            <li key={title} className="flex gap-5 rounded-2xl border border-slate-200 bg-white p-6">
              <span className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-(--vardren-midnight-navy) text-white"><Icon className="size-5" aria-hidden /></span>
              <div><h3 className="text-lg font-semibold text-(--vardren-midnight-navy)">{title}</h3><p className="mt-1 leading-relaxed text-slate-600">{body}</p></div>
            </li>
          ))}
        </ul>
      </Section>

      <Section>
        <div className="grid gap-12 lg:grid-cols-[1fr_1.1fr]">
          <div>
            <Eyebrow>Security and control</Eyebrow>
            <Heading className="mt-3">You decide who sees what.</Heading>
            <Lead className="mt-4">Sensitive records such as restricted intelligence are protected by permissions your organisation controls, with the actions that matter written to an audit history.</Lead>
            <ButtonLink href="/security" variant="secondaryLight" arrow className="mt-8">How Vardren protects your data</ButtonLink>
          </div>
          <ul className="grid gap-3 sm:grid-cols-2">
            {controls.map((item, index) => {
              const Icon = [Lock, UsersRound, ClipboardCheck, FolderLock, ScrollText, BellRing][index];
              return (
                <li key={item} className="flex gap-3 rounded-xl border border-slate-200 bg-white p-4 text-[15px] leading-snug text-slate-700">
                  <Icon className="mt-0.5 size-5 shrink-0 text-(--vardren-signal-blue)" aria-hidden />{item}
                </li>
              );
            })}
          </ul>
        </div>
      </Section>

      <section className="bg-(--vardren-signal-blue)">
        <Container className="flex flex-col items-start justify-between gap-8 py-16 md:flex-row md:items-center">
          <div className="max-w-xl">
            <h2 className="font-brand text-3xl font-extrabold tracking-tight text-white sm:text-4xl">See Vardren on your own sites.</h2>
            <p className="mt-3 text-lg text-blue-100">Tell us about your operation and we’ll show you how it would work for your officers and your control room.</p>
          </div>
          <ButtonLink href="/contact" className="bg-white text-(--vardren-midnight-navy) hover:bg-slate-100" arrow>Request a demo</ButtonLink>
        </Container>
      </section>
    </>
  );
}
