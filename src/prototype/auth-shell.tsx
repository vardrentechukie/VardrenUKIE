"use client";
import * as React from "react";
import Link from "next/link";
import { AlertTriangle, ArrowLeft, CalendarClock, Check, CheckCircle2, Eye, EyeOff, Info, Lock, MapPin, Briefcase, ShieldCheck, Users } from "lucide-react";
import { cn } from "@/lib/utils";
import { Wordmark } from "@/components/brand/wordmark";
import { Input } from "@/components/ui/input";
import { useDevice } from "@/lib/use-device";

/*
 * Visual building blocks for the sign-in and signup screens.
 * Electric Yellow brand panel, black type and pills, white form surfaces and the four pastel module cards (src/styles/brand-surfaces.css).
 * Always light: the yellow panel and black ink do not change with the app theme.
 * Layout: the yellow brand panel beside the form on wide screens; a yellow header above a white sheet on phones.
 * Everything here is presentation only. The auth flow and its calls live in ./auth.tsx.
 */

export const TAGLINE = ["Your workforce.", "Your operations.", "One platform."] as const;

type Mode = "signin" | "signup";
type ShellProps = { mode?: Mode; onMode?: (mode: Mode) => void; children: React.ReactNode; footer?: React.ReactNode };

/**
 * Two separate designs, chosen from the device:
 *  - Phone / installed app: a full-bleed Electric Yellow header with the logo and tagline, and the form on a white sheet that rises from the bottom, clear of the notch and home bar.
 *  - Desktop and tablet: a yellow brand panel with the four module cards on one side and the form on plain white on the other.
 */
export function AuthShell(props: ShellProps) {
  const device = useDevice();
  return device === "phone" ? <PhoneAuthShell {...props} /> : <DesktopAuthShell {...props} />;
}

/** The tagline in black, with its last line in a black pill. Identical for every organisation. */
function Tagline({ className }: { className?: string }) {
  return (
    <h2 className={cn("font-brand font-semibold tracking-[-0.04em] text-balance text-black", className)}>
      {TAGLINE[0]} {TAGLINE[1]} <Pill>{TAGLINE[2]}</Pill>
    </h2>
  );
}

/** A word or phrase set in a black rounded pill with white lettering. */
export function Pill({ children }: { children: React.ReactNode }) {
  return <span className="whitespace-nowrap rounded-[0.32em] bg-black px-[0.2em] text-white [-webkit-box-decoration-break:clone] [box-decoration-break:clone]">{children}</span>;
}

/** The logo on a white chip, so its yellow stroke and full stop stay visible on the yellow panel. */
function LogoChip({ height, href }: { height: number; href?: string }) {
  const logo = <Wordmark height={height} priority />;
  const chip = "inline-flex w-fit items-center rounded-full bg-white px-4 py-2.5 shadow-[0_1px_2px_rgb(0_0_0/0.06)]";
  return href
    ? <Link href={href} aria-label="Vardren home" className={cn(chip, "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-black")}>{logo}</Link>
    : <span className={chip}>{logo}</span>;
}

function PhoneAuthShell({ mode, onMode, children, footer }: ShellProps) {
  const intro = Boolean(mode);
  return (
    <div className="mk-auth relative flex h-full flex-col overflow-hidden bg-(--mk-yellow)">
      <header className={cn("relative z-10 flex shrink-0 flex-col items-start gap-4 px-6 pt-[max(1.25rem,calc(env(safe-area-inset-top)+0.75rem))] transition-all duration-300", intro ? "pb-7" : "pb-5")}>
        <LogoChip height={intro ? 24 : 20} />
        {intro && <Tagline className="max-w-[20rem] text-[1.9rem] leading-[1.08]" />}
      </header>
      <main className="relative z-10 flex min-h-0 flex-1 flex-col rounded-t-[32px] bg-white px-5 pt-2.5 text-fg animate-[auth-rise_0.35s_ease-out]">
        <span aria-hidden className="mx-auto mb-3 h-1 w-9 shrink-0 rounded-full bg-(--mk-line)" />
        {mode && onMode && <div className="mb-3 shrink-0"><ModeSwitch mode={mode} onMode={onMode} block /></div>}
        <div className="mx-auto flex min-h-0 w-full max-w-[26rem] flex-1 flex-col justify-center gap-4 overflow-y-auto overscroll-contain pb-3 [scrollbar-width:none]">{children}</div>
        <footer className="mx-auto grid w-full max-w-[26rem] shrink-0 gap-1 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-1 text-center text-2xs text-(--mk-muted)">
          {footer}
          <p className="flex items-center justify-center gap-1.5"><Lock className="size-3" aria-hidden /> Every sign-in is recorded</p>
        </footer>
      </main>
    </div>
  );
}

function DesktopAuthShell({ mode, onMode, children, footer }: ShellProps) {
  return (
    <div className="mk-auth h-full overflow-y-auto bg-white">
      <div className="mx-auto grid min-h-full w-full max-w-[96rem] gap-4 p-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,34rem)] xl:grid-cols-[minmax(0,1.1fr)_minmax(0,38rem)]">
        <BrandPanel />
        <div className="flex min-w-0 flex-col">
          <header className="flex items-center justify-between gap-3 py-2 lg:justify-end">
            <span className="lg:hidden"><Wordmark height={24} priority /></span>
            <Link href="/" className="group inline-flex min-h-10 items-center gap-1.5 rounded-full px-4 text-sm font-medium text-(--mk-ink-soft) ring-1 ring-(--mk-line) transition-colors hover:bg-(--mk-canvas) hover:text-black focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-black"><ArrowLeft className="size-4 transition-transform group-hover:-translate-x-0.5" aria-hidden /> Back to website</Link>
          </header>
          <main className="mx-auto flex w-full max-w-[28rem] min-w-0 flex-1 flex-col justify-center py-10">
            <div className="flex w-full flex-col gap-6">
              {mode && onMode && <ModeSwitch mode={mode} onMode={onMode} block />}
              <div className="flex w-full flex-col gap-6">{children}</div>
            </div>
            <footer className="mt-8 grid w-full gap-2 text-center text-xs text-(--mk-muted)">
              {footer}
              <p className="flex items-center justify-center gap-1.5"><Lock className="size-3" aria-hidden /> Secure access for authorised personnel. Every sign-in is recorded.</p>
            </footer>
          </main>
        </div>
      </div>
    </div>
  );
}

function ModeSwitch({ mode, onMode, block }: { mode: Mode; onMode: (mode: Mode) => void; block?: boolean }) {
  return (
    <div role="group" aria-label="Choose" className={cn("inline-grid grid-cols-2 rounded-full bg-(--mk-canvas) p-1 text-sm", block && "grid w-full")}>
      {(["signin", "signup"] as const).map((item) => (
        <button key={item} type="button" aria-pressed={mode === item} onClick={() => onMode(item)}
          className={cn("min-h-10 rounded-full px-5 font-medium transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-black", mode === item ? "bg-black text-white" : "text-(--mk-muted) hover:text-black")}>
          {item === "signin" ? "Sign in" : "Create organisation"}
        </button>
      ))}
    </div>
  );
}

/** Wide screens: the yellow brand panel with the tagline, the four module cards and how access is protected. */
/** The top-left corner of the yellow panel is cut out in white and holds the large logo, with curved inner corners. */
function CornerLogo() {
  const curve = "pointer-events-none absolute size-8 bg-white";
  return (
    <div className="absolute left-0 top-0 z-10 rounded-br-[32px] bg-white pb-5 pr-9 xl:pr-10">
      <Link href="/" aria-label="Vardren home" className="relative inline-flex items-center rounded-full px-9 pt-8 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-black xl:px-10 xl:pt-9">
        <Wordmark height={52} priority />
      </Link>
      <span aria-hidden className={cn(curve, "left-full top-0 [mask-image:radial-gradient(circle_at_100%_100%,transparent_2rem,#000_calc(2rem+0.5px))]")} />
      <span aria-hidden className={cn(curve, "left-0 top-full [mask-image:radial-gradient(circle_at_100%_100%,transparent_2rem,#000_calc(2rem+0.5px))]")} />
    </div>
  );
}

function BrandPanel() {
  return (
    <aside aria-label="About Vardren" className="hidden relative min-w-0 flex-col justify-between gap-8 overflow-hidden rounded-[32px] bg-(--mk-yellow) p-9 lg:flex xl:p-10">
      <CornerLogo />
      <div aria-hidden className="h-14 xl:h-16" />
      <div className="grid gap-8">
        <div className="grid gap-5">
          <Tagline className="max-w-2xl text-[2.8rem] leading-[1.04] xl:text-[3.5rem]" />
          <p className="max-w-lg text-lg leading-relaxed text-pretty text-black/75">{"Rostering, HR, compliance, frontline operations and command and control for security teams across the UK."}</p>
        </div>
        <ModuleCards />
      </div>
      <ul className="flex flex-wrap gap-2 text-sm font-medium text-black">
        <li className="inline-flex items-center gap-2 rounded-full bg-white/60 px-3.5 py-2"><ShieldCheck className="size-4" aria-hidden /> Two-factor sign-in for everyone</li>
        <li className="inline-flex items-center gap-2 rounded-full bg-white/60 px-3.5 py-2"><MapPin className="size-4" aria-hidden /> Data held in London</li>
        <li className="inline-flex items-center gap-2 rounded-full bg-white/60 px-3.5 py-2"><Lock className="size-4" aria-hidden /> Every sign-in is audited</li>
      </ul>
    </aside>
  );
}

/** Decorative: the four core modules in their module colours. Hidden from assistive technology because it is illustration, not data. */
function ModuleCards() {
  const cards = [
    { Icon: Users, title: "Workforce", meta: "Officers, licences and sites", wash: "bg-(--mk-lavender)" },
    { Icon: CalendarClock, title: "Scheduling", meta: "Rosters, gaps and cover", wash: "bg-(--mk-ice)" },
    { Icon: AlertTriangle, title: "Incidents", meta: "Reports, evidence and follow-up", wash: "bg-(--mk-peach)" },
    { Icon: Briefcase, title: "Human resources", meta: "Leave, absence and reviews", wash: "bg-(--mk-mint)" },
  ];
  return (
    <div aria-hidden className="grid max-w-2xl grid-cols-2 gap-3">
      {cards.map(({ Icon, title, meta, wash }, index) => (
        <div key={title} style={{ animationDelay: `${120 + index * 90}ms` }} className={cn("auth-rise flex min-h-28 flex-col justify-between gap-4 rounded-[24px] p-4 xl:p-5 text-black", wash)}>
          <span className="grid size-10 place-items-center rounded-full bg-black text-white"><Icon className="size-[18px]" /></span>
          <span className="grid gap-1">
            <span className="text-lg font-semibold tracking-[-0.02em]">{title}</span>
            <span className="text-sm text-black/70">{meta}</span>
          </span>
        </div>
      ))}
    </div>
  );
}

/** Numbered step rail. Completed steps show a tick; the current one is announced. */
export function StepRail({ labels, current }: { labels: string[]; current: number }) {
  const phone = useDevice() === "phone";
  const caption = <p className={cn("font-medium uppercase tracking-[0.08em] text-(--mk-subtle)", phone ? "text-2xs" : "text-xs")} aria-live="polite">Step {current + 1} of {labels.length} <span aria-hidden>·</span> <span className="text-(--mk-ink)">{labels[current]}</span></p>;
  if (phone) return (
    <nav aria-label="Progress" className="grid gap-1.5">
      <ol className="flex gap-1.5">{labels.map((label, index) => <li key={label} aria-current={index === current ? "step" : undefined} className={cn("h-1 flex-1 rounded-full transition-colors duration-300", index <= current ? "bg-(--mk-ink)" : "bg-(--mk-line)")}><span className="sr-only">{label}{index < current ? " (complete)" : ""}</span></li>)}</ol>
      {caption}
    </nav>
  );
  return (
    <nav aria-label="Progress" className="grid gap-3">
      <ol className="flex items-center gap-1.5">
        {labels.map((label, index) => {
          const state = index < current ? "done" : index === current ? "current" : "todo";
          return (
            <li key={label} aria-current={state === "current" ? "step" : undefined} className="flex flex-1 items-center gap-1.5 last:flex-none">
              <span title={label} className={cn("grid size-7 shrink-0 place-items-center rounded-full text-xs font-semibold transition-colors duration-200",
                state === "done" && "bg-(--mk-ink) text-(--mk-canvas)", state === "current" && "bg-(--mk-yellow) text-black ring-2 ring-black", state === "todo" && "text-(--mk-subtle) ring-1 ring-(--mk-line)")}>
                {state === "done" ? <Check className="size-3.5" aria-hidden /> : index + 1}
                <span className="sr-only">{label}{state === "done" ? " (complete)" : ""}</span>
              </span>
              {index < labels.length - 1 && <span aria-hidden className={cn("h-0.5 flex-1 rounded-full transition-colors duration-300", index < current ? "bg-(--mk-ink)" : "bg-(--mk-line)")} />}
            </li>
          );
        })}
      </ol>
      {caption}
    </nav>
  );
}

/** One screen of the flow. Re-keyed per step so it animates in, and moves focus to its heading for screen readers. */
export function StepPanel({ children, onSubmit, className }: { children: React.ReactNode; onSubmit?: (event: React.FormEvent) => void; className?: string }) {
  const Tag = onSubmit ? "form" : "div";
  const phone = useDevice() === "phone";
  return <Tag onSubmit={onSubmit} noValidate={onSubmit ? true : undefined} className={cn("auth-step grid min-w-0", phone ? "gap-4" : "gap-5", className)}>{children}</Tag>;
}

export function Head({ Icon, title, body, eyebrow, highlight }: { Icon: React.ElementType; title: string; body?: React.ReactNode; eyebrow?: string; /** A word or phrase of the title to set in a pill. */ highlight?: string }) {
  const ref = React.useRef<HTMLHeadingElement>(null);
  React.useEffect(() => {
    // Move focus to the new heading after a step change, unless the step already focused one of its fields.
    const active = document.activeElement;
    if (!active || active === document.body || !ref.current?.closest(".auth-step")?.contains(active)) ref.current?.focus({ preventScroll: true });
  }, [title]);
  const phone = useDevice() === "phone";
  const at = highlight ? title.lastIndexOf(highlight) : -1;
  return (
    <div className="grid gap-3.5">
      {!phone && <div className="flex items-center gap-3">
        <span className="grid size-11 place-items-center rounded-full bg-(--mk-yellow) text-black"><Icon className="size-5" aria-hidden /></span>
        {eyebrow && <p className="inline-flex items-center gap-2 rounded-full bg-(--mk-lilac) px-3 py-1 text-xs font-medium text-black">{eyebrow}</p>}
      </div>}
      <div className="grid gap-2">
        <h1 ref={ref} tabIndex={-1} className={cn("font-brand font-semibold leading-[1.12] tracking-[-0.035em] text-(--mk-ink) outline-none", phone ? "text-[1.6rem]" : "text-[2rem]")}>
          {at >= 0 ? <>{title.slice(0, at)}<Pill>{highlight}</Pill>{title.slice(at + highlight!.length)}</> : title}
        </h1>
        {body && <p className={cn("text-(--mk-muted)", phone ? "text-sm leading-snug" : "text-[15px] leading-relaxed")}>{body}</p>}
      </div>
    </div>
  );
}

export function Back({ onClick, label = "Back" }: { onClick: () => void; label?: string }) {
  return <button type="button" onClick={onClick} className="-ml-2 inline-flex min-h-9 w-fit items-center gap-1.5 rounded-full px-2 text-sm font-medium text-fg-muted transition-colors hover:bg-surface-hover hover:text-fg"><ArrowLeft className="size-4" aria-hidden /> {label}</button>;
}

/** Inline banner for errors, information and success. Errors are announced immediately. */
export function Notice({ tone = "critical", title, children }: { tone?: "critical" | "info" | "success" | "warning"; title?: string; children: React.ReactNode }) {
  const Icon = tone === "success" ? CheckCircle2 : tone === "info" ? Info : AlertTriangle;
  return (
    <div role={tone === "critical" ? "alert" : "status"} className={cn("flex gap-3 rounded-2xl border p-3.5 text-sm",
      tone === "critical" && "border-critical/30 bg-critical-subtle text-critical-text", tone === "success" && "border-success/30 bg-success-subtle text-success-text",
      tone === "info" && "border-border bg-surface-sunken text-fg-secondary", tone === "warning" && "border-warning/30 bg-warning-subtle text-warning-text")}>
      <Icon className="mt-0.5 size-4 shrink-0" aria-hidden />
      <div className="grid gap-0.5">{title && <p className="font-semibold">{title}</p>}<div>{children}</div></div>
    </div>
  );
}

export function PasswordInput({ id, value, onChange, autoComplete, shown, onToggle, invalid, autoFocus }: { id: string; value: string; onChange: (value: string) => void; autoComplete: string; shown: boolean; onToggle: () => void; invalid?: boolean; autoFocus?: boolean }) {
  return (
    <div className="relative">
      <Input id={id} type={shown ? "text" : "password"} value={value} onChange={(event) => onChange(event.target.value)} autoComplete={autoComplete} autoFocus={autoFocus} autoCapitalize="none" spellCheck={false} className="h-12 pr-12 text-base" aria-invalid={invalid} />
      <button type="button" onClick={onToggle} className="absolute inset-y-0 right-0 grid w-12 place-items-center rounded-r-2xl text-fg-muted hover:text-fg" aria-label={shown ? "Hide password" : "Show password"} aria-pressed={shown}>{shown ? <EyeOff className="size-4" /> : <Eye className="size-4" />}</button>
    </div>
  );
}

/** Shown while an existing session is being restored, so the form does not flash before the workspace opens. */
export function CheckingSession() {
  return (
    <div className="grid gap-5" role="status" aria-live="polite">
      <span className="sr-only">Checking for an existing session…</span>
      <div aria-hidden className="grid gap-3">
        <span className="size-11 animate-pulse rounded-full bg-surface-sunken" />
        <span className="h-8 w-2/3 animate-pulse rounded-lg bg-surface-sunken" />
        <span className="h-4 w-full animate-pulse rounded bg-surface-sunken" />
      </div>
      <span aria-hidden className="h-12 w-full animate-pulse rounded-2xl bg-surface-sunken" />
      <span aria-hidden className="h-12 w-full animate-pulse rounded-2xl bg-surface-sunken" />
    </div>
  );
}
