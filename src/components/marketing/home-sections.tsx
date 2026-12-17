import Link from "next/link";
import { CalendarClock, Check, ClipboardCheck, HardHat, Headset, LayoutDashboard, Sparkles, UsersRound, Handshake, Wallet, type LucideIcon } from "lucide-react";
import { Eyebrow, Highlight, Section, SectionIntro, TextLink } from "./ui";
import { modules, tintClass } from "./modules";
import { cn } from "@/lib/utils";

/** Every module with what is inside it. Content comes from modules.ts, so it cannot drift from the module pages. */
export function InsideEveryModule() {
  return (
    <Section labelledBy="inside-title" className="pt-0 sm:pt-0">
      <SectionIntro id="inside-title" eyebrow="What is inside" title={<>Ten modules, <Highlight>in detail.</Highlight></>} lead="What each module covers today. Every module has its own page with who uses it and how it connects to the rest of the platform." />
      <ul className="mt-14 grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {modules.map((m) => (
          <li key={m.slug} className="mk-glass flex flex-col rounded-[28px] p-6">
            <div className="flex items-center gap-3">
              <span className={cn("flex size-11 shrink-0 items-center justify-center rounded-full text-(--mk-ink)", tintClass[m.tint])}><m.icon className="size-5" aria-hidden /></span>
              <h3 className="font-brand text-xl font-semibold tracking-tight text-(--mk-ink)">{m.name}</h3>
            </div>
            <p className="mt-4 text-[15px] leading-relaxed">{m.summary}</p>
            <ul className="mt-4 grid gap-2">
              {m.features.map((f) => (
                <li key={f} className="flex gap-2.5 text-[15px] leading-snug text-(--mk-ink-soft)"><Check className="mt-0.5 size-4 shrink-0 text-(--mk-signal)" aria-hidden />{f}</li>
              ))}
            </ul>
            <Link href={`/modules/${m.slug}`} className="mt-auto pt-6 text-[15px] font-medium text-(--mk-ink) underline-offset-4 hover:underline">Read more about {m.name}</Link>
          </li>
        ))}
      </ul>
    </Section>
  );
}

const roles: { icon: LucideIcon; name: string; body: string; tint: string }[] = [
  { icon: HardHat, name: "Security officers", body: "Clock in, follow patrols, file incidents and notebook entries, and acknowledge briefings on their own phone.", tint: "bg-(--mk-peach)" },
  { icon: ClipboardCheck, name: "Supervisors and managers", body: "Review incidents, statements and timesheets, approve what needs approval and see every site they are responsible for.", tint: "bg-(--mk-lavender)" },
  { icon: Headset, name: "Control room", body: "Watch the live board, dispatch, run welfare checks and hand over to the next controller.", tint: "bg-(--mk-blush)" },
  { icon: CalendarClock, name: "Schedulers", body: "Build rosters, fill open shifts and manage swaps against licences and availability.", tint: "bg-(--mk-butter)" },
  { icon: Wallet, name: "Payroll", body: "Review approved timesheets and export hours, with sensitive pay information restricted to the people who need it.", tint: "bg-(--mk-mint)" },
  { icon: UsersRound, name: "HR and compliance", body: "Employee records, recruitment, absence, licences, vetting and training in one place.", tint: "bg-(--mk-sky)" },
  { icon: LayoutDashboard, name: "Administrators", body: "Set up the organisation, users, permissions and modules, and review the audit history.", tint: "bg-(--mk-lavender)" },
  { icon: Handshake, name: "Your clients", body: "See the reports and updates you choose to publish, and raise requests that are tracked.", tint: "bg-(--mk-sky)" },
];

export function WhoItIsFor() {
  return (
    <Section labelledBy="roles-title" className="pt-0 sm:pt-0">
      <SectionIntro id="roles-title" eyebrow="Who uses Vardren" title="A view built for every role on the contract." lead="Permissions follow the job, and people only see the sites they work at. Your administrators can adjust what each role can do." />
      <ul className="mt-14 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {roles.map(({ icon: Icon, name, body, tint }) => (
          <li key={name} className={cn("rounded-[24px] p-6", tint)}>
            <span className="flex size-11 items-center justify-center rounded-full bg-(--mk-ink) text-white"><Icon className="size-5" aria-hidden /></span>
            <h3 className="mt-8 font-brand text-xl font-semibold tracking-tight text-(--mk-ink)">{name}</h3>
            <p className="mt-2 text-[15px] leading-relaxed text-(--mk-ink-soft)">{body}</p>
          </li>
        ))}
      </ul>
      <p className="mt-6"><TextLink href="/platform">See how the platform fits together</TextLink></p>
    </Section>
  );
}

/** Theo is not live. This section says so plainly and promises nothing beyond what is planned. */
export function TheoPreview() {
  return (
    <Section labelledBy="theo-title" className="pt-0 sm:pt-0">
      <div className="mk-glass grid gap-10 rounded-[32px] p-8 sm:p-12 lg:grid-cols-[1.1fr_1fr] lg:items-center">
        <div>
          <Eyebrow><Sparkles className="size-3.5" aria-hidden />In development</Eyebrow>
          <h2 id="theo-title" className="mt-6 font-brand text-3xl font-semibold tracking-tight text-(--mk-ink) sm:text-5xl">Meet Theo, your AI colleague.</h2>
          <p className="mt-5 max-w-xl text-lg leading-relaxed">Theo is the assistant being built into Vardren for administrators, schedulers and payroll officers. It is not yet available to customers, and nothing in the platform depends on it.</p>
        </div>
        <ul className="grid gap-2">
          {[
            "Answers questions from the information your role is allowed to see",
            "Helps draft reports and summaries for you to check",
            "Proposes actions, which only happen after you approve them",
            "Never makes employment, disciplinary or vetting decisions",
          ].map((t) => (
            <li key={t} className="flex gap-3 rounded-2xl bg-white/80 p-4 text-[15px] leading-snug text-(--mk-ink)"><Check className="mt-0.5 size-4 shrink-0 text-(--mk-signal)" aria-hidden />{t}</li>
          ))}
        </ul>
      </div>
      <p className="mt-3 text-center text-xs text-(--mk-subtle)">Planned capabilities. They may change before release.</p>
    </Section>
  );
}
