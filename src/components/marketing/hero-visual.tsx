import { ArrowUpRight, BadgeCheck, Bell, CalendarClock, ClipboardList, Footprints, HeartPulse, Home, LayoutGrid, MapPin, MessagesSquare, Radio, Search, Send, ShieldAlert, Siren } from "lucide-react";
import { cn } from "@/lib/utils";

/**
 * Illustrative product artwork for the home page hero.
 * Every name, site and figure here is placeholder content, not customer data.
 */
export function HeroVisual() {
  return (
    <figure className="relative mx-auto w-full max-w-6xl">
      <figcaption className="sr-only">Illustration of the Vardren control dashboard with the officer app and a compliance list. Placeholder content only.</figcaption>
      <div aria-hidden className="relative">
        <div className="xl:mx-24"><ControlDashboard /></div>
        <div className="mk-float absolute -bottom-16 left-0 hidden w-[232px] xl:block"><OfficerPhone /></div>
        <div className="mk-float-slow absolute -right-2 top-14 hidden w-[290px] xl:block"><CompliancePanel /></div>
      </div>
    </figure>
  );
}

function ControlDashboard() {
  const rail = [Home, LayoutGrid, Radio, CalendarClock, MessagesSquare];
  return (
    <div className="rounded-[34px] bg-(--mk-ink) p-2.5 shadow-[0_60px_120px_-50px_rgba(25,25,29,0.6)] sm:p-3">
      <div className="relative overflow-hidden rounded-[26px] bg-[radial-gradient(40rem_22rem_at_50%_0%,#ffffff,transparent),linear-gradient(135deg,var(--mk-lavender),#f3eef8_45%,var(--mk-blush))]">
        <div className="flex">
          <div className="hidden w-[76px] shrink-0 flex-col items-center gap-3 border-r border-white/70 py-5 sm:flex">
            <span className="flex size-11 items-center justify-center rounded-full bg-(--mk-ink) text-[11px] font-semibold text-white">V</span>
            <div className="mt-4 grid gap-3">
              {rail.map((Icon, i) => (
                <span key={i} className={cn("flex size-11 items-center justify-center rounded-full", i === 2 ? "bg-(--mk-ink) text-white" : "bg-white/80 text-(--mk-ink-soft)")}><Icon className="size-[18px]" /></span>
              ))}
            </div>
          </div>
          <div className="min-w-0 flex-1 p-4 sm:p-6 lg:p-8">
            <div className="flex items-center justify-end gap-2">
              <span className="flex size-9 items-center justify-center rounded-full bg-white/80"><Bell className="size-4 text-(--mk-ink-soft)" /></span>
              <span className="flex items-center gap-2 rounded-full bg-white/80 py-1 pl-1 pr-3 text-xs font-medium text-(--mk-ink)"><span className="flex size-7 items-center justify-center rounded-full bg-(--mk-mint) text-[10px] font-semibold">CR</span>Supervisor</span>
            </div>
            <p className="mt-2 text-center font-brand text-2xl font-semibold tracking-tight text-(--mk-ink) sm:text-[2rem]">Good evening</p>
            <div className="mt-4 flex justify-center gap-2 text-xs">
              {["Search", "Roster", "Broadcast"].map((label, i) => (
                <span key={label} className={cn("rounded-full px-3 py-1.5 font-medium", i === 0 ? "bg-white text-(--mk-ink) ring-1 ring-(--mk-signal)/40" : "bg-white/60 text-(--mk-ink-soft)")}>{label}</span>
              ))}
            </div>
            <div className="mx-auto mt-4 flex max-w-xl items-center gap-3 rounded-[20px] bg-white/90 p-2 pl-4 shadow-[0_20px_40px_-30px_rgba(25,25,29,0.5)]">
              <Search className="size-4 text-(--mk-subtle)" />
              <span className="flex-1 truncate text-sm text-(--mk-subtle)">Search officers, sites, incidents…</span>
              <span className="flex size-9 items-center justify-center rounded-full bg-(--mk-ink) text-white"><Send className="size-4" /></span>
            </div>

            <div className="mt-6 grid gap-3 sm:mt-8 md:grid-cols-[1.25fr_1fr_0.8fr]">
              <LiveBoard />
              <IncidentCard />
              <div className="grid gap-3 sm:grid-cols-2 md:grid-cols-1">
                <Stat label="Officers on shift" value="48" icon={Footprints} />
                <Stat label="Welfare checks due" value="3" icon={HeartPulse} />
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

function LiveBoard() {
  const rows = [
    ["Unit 04", "North gate", "On post", "bg-(--green-400)"],
    ["Unit 11", "Car park 2", "En route", "bg-(--amber-400)"],
    ["Unit 07", "Retail mall", "Patrolling", "bg-(--green-400)"],
    ["Unit 15", "Loading bay", "Welfare due", "bg-(--red-400)"],
  ];
  return (
    <div className="rounded-[22px] bg-(--mk-ink) p-4 text-white sm:p-5">
      <div className="flex items-center justify-between">
        <p className="text-sm font-medium">Live board</p>
        <span className="rounded-full bg-white/10 px-2.5 py-1 text-[11px]">View all</span>
      </div>
      <p className="mt-3 font-brand text-xl font-semibold leading-tight tracking-tight">Riverside Retail Park<br />Night shift</p>
      <ul className="mt-4 grid gap-2">
        {rows.map(([unit, post, status, dot]) => (
          <li key={unit} className="flex items-center gap-3 rounded-xl bg-white/[0.07] px-3 py-2 text-xs">
            <span className={cn("size-2 rounded-full", dot)} />
            <span className="font-medium">{unit}</span>
            <span className="min-w-0 flex-1 truncate text-white/60">{post}</span>
            <span className="text-white/80">{status}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

function IncidentCard() {
  return (
    <div className="flex flex-col rounded-[22px] bg-white/85 p-4 sm:p-5">
      <div className="flex items-center justify-between">
        <p className="text-sm font-medium text-(--mk-ink)">Incidents</p>
        <span className="rounded-full bg-(--mk-canvas) px-2.5 py-1 text-[11px] text-(--mk-ink-soft)">View all</span>
      </div>
      <span className="mt-3 inline-flex w-fit items-center gap-1.5 rounded-full bg-(--mk-canvas) px-2.5 py-1 text-[11px] text-(--mk-ink-soft)"><MapPin className="size-3" />Car park 2 · 22:41</span>
      <p className="mt-3 font-brand text-xl font-semibold leading-tight tracking-tight text-(--mk-ink)">Welfare concern reported by member of public</p>
      <div className="mt-auto flex flex-wrap gap-1.5 pt-4 text-[11px]">
        <span className="rounded-full bg-(--red-50) px-2.5 py-1 font-medium text-(--red-700)">High</span>
        <span className="rounded-full border border-(--mk-line) px-2.5 py-1 text-(--mk-ink-soft)">Officer attending</span>
        <span className="rounded-full border border-(--mk-line) px-2.5 py-1 text-(--mk-ink-soft)">Opened 22:41</span>
      </div>
    </div>
  );
}

function Stat({ label, value, icon: Icon }: { label: string; value: string; icon: typeof Footprints }) {
  return (
    <div className="flex flex-col justify-between rounded-[22px] bg-white/75 p-4">
      <p className="text-sm font-medium leading-snug text-(--mk-ink)">{label}</p>
      <div className="mt-4 flex items-end justify-between">
        <span className="flex size-9 items-center justify-center rounded-full bg-(--mk-ink) text-white"><Icon className="size-4" /></span>
        <span className="font-brand text-4xl font-semibold tracking-tight text-(--mk-ink)">{value}</span>
      </div>
    </div>
  );
}

function OfficerPhone() {
  const actions = [
    { label: "Report an incident", icon: ShieldAlert, tint: "bg-(--mk-lavender)" },
    { label: "Occurrence book", icon: ClipboardList, tint: "bg-(--mk-peach)" },
    { label: "Start patrol", icon: Footprints, tint: "bg-(--mk-butter)" },
    { label: "Welfare check-in", icon: HeartPulse, tint: "bg-(--mk-mint)" },
  ];
  return (
    <div className="rounded-[40px] bg-(--mk-ink) p-2 shadow-[0_40px_80px_-30px_rgba(25,25,29,0.6)]">
      <div className="overflow-hidden rounded-[32px] bg-(--mk-canvas)">
        <div className="bg-(--mk-peach)/70 px-4 pb-4 pt-5">
          <div className="mx-auto mb-4 h-5 w-20 rounded-full bg-(--mk-ink)" />
          <p className="text-[11px] text-(--mk-muted)">On shift</p>
          <p className="text-sm font-semibold text-(--mk-ink)">Riverside Retail Park</p>
          <div className="mt-3 rounded-2xl bg-white/70 p-3">
            <p className="text-xs text-(--mk-ink)">Clocked in <span className="font-semibold">19:58</span></p>
            <div className="mt-2 flex gap-1.5 text-[10px] text-(--mk-ink-soft)">
              <span className="rounded-full bg-white px-2 py-0.5">Patrol 2 of 6</span>
              <span className="rounded-full bg-white px-2 py-0.5">1 broadcast</span>
            </div>
          </div>
        </div>
        <div className="grid grid-cols-2 gap-2 p-3">
          {actions.map(({ label, icon: Icon, tint }) => (
            <div key={label} className={cn("flex h-[88px] flex-col justify-between rounded-2xl p-2.5", tint)}>
              <p className="text-[11px] font-medium leading-tight text-(--mk-ink)">{label}</p>
              <div className="flex items-end justify-between">
                <Icon className="size-5 text-(--mk-ink)/70" />
                <span className="flex size-6 items-center justify-center rounded-full bg-white/70"><ArrowUpRight className="size-3 text-(--mk-ink)" /></span>
              </div>
            </div>
          ))}
        </div>
        <div className="mx-3 mb-3 flex items-center justify-center gap-2 rounded-2xl bg-(--mk-ink) py-2.5 text-[11px] font-medium text-white"><Siren className="size-3.5" />Emergency alert</div>
      </div>
    </div>
  );
}

function CompliancePanel() {
  const rows = [
    ["Officer 0142", "Door supervision", "Valid", "bg-(--green-50) text-(--green-700)", "bg-(--green-400)"],
    ["Officer 0087", "Security guarding", "Expires in 21 days", "bg-(--amber-50) text-(--amber-700)", "bg-(--amber-400)"],
    ["Officer 0056", "Close protection", "Renewal needed", "bg-(--red-50) text-(--red-700)", "bg-(--red-400)"],
  ];
  return (
    <div className="mk-glass rounded-[26px] bg-white/85 p-3">
      <div className="flex items-center gap-2 px-2 pb-2 pt-1">
        <BadgeCheck className="size-4 text-(--mk-ink)" />
        <p className="text-sm font-medium text-(--mk-ink)">SIA licences</p>
      </div>
      <ul className="grid gap-1">
        {rows.map(([who, type, status, pill, dot]) => (
          <li key={who} className="flex items-center gap-3 rounded-2xl px-2 py-2">
            <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-(--mk-canvas)"><BadgeCheck className="size-4 text-(--mk-ink-soft)" /></span>
            <div className="min-w-0 flex-1">
              <p className="truncate text-[13px] font-medium text-(--mk-ink)">{who}</p>
              <p className="truncate text-[11px] text-(--mk-subtle)">{type}</p>
            </div>
            <span className={cn("flex shrink-0 items-center gap-1 rounded-full px-2 py-1 text-[10px] font-medium", pill)}><span className={cn("size-1.5 rounded-full", dot)} />{status}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
