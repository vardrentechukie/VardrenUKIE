import Link from "next/link";
import type { ReactNode } from "react";
import { ArrowRight, ArrowUpRight } from "lucide-react";
import { cn } from "@/lib/utils";

type Tone = "light" | "dark";

export function Container({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cn("mx-auto w-full max-w-7xl px-5 sm:px-8", className)}>{children}</div>;
}

/** Small pill label above a heading. */
export function Eyebrow({ children, tone = "light", className }: { children: ReactNode; tone?: Tone; className?: string }) {
  return (
    <p className={cn("inline-flex items-center gap-2 rounded-full px-3.5 py-1.5 text-[13px] font-medium", tone === "dark" ? "bg-white/10 text-white/80 ring-1 ring-white/15" : "mk-glass text-(--mk-ink-soft)", className)}>
      <span aria-hidden className={cn("size-1.5 rounded-full", tone === "dark" ? "bg-(--mk-yellow)" : "bg-(--mk-ink)")} />
      {children}
    </p>
  );
}

export function Heading({ children, tone = "light", as: Tag = "h2", className }: { children: ReactNode; tone?: Tone; as?: "h1" | "h2" | "h3"; className?: string }) {
  return (
    <Tag className={cn("font-brand font-semibold tracking-[-0.035em] text-balance", Tag === "h1" ? "text-[2.75rem] leading-[1.1] sm:text-6xl lg:text-[5.25rem]" : "text-[2.15rem] leading-[1.1] sm:text-5xl", tone === "dark" ? "text-white" : "text-(--mk-ink)", className)}>
      {children}
    </Tag>
  );
}

/** A word or phrase set in an Electric Yellow pill with black lettering inside a heading. */
export function Highlight({ children, tone = "light" }: { children: ReactNode; tone?: Tone }) {
  return <span className={cn("rounded-[0.32em] px-[0.2em] [-webkit-box-decoration-break:clone] [box-decoration-break:clone]", tone === "dark" ? "bg-(--mk-yellow) text-black" : "bg-(--mk-yellow) text-black")}>{children}</span>;
}

export function Lead({ children, tone = "light", className }: { children: ReactNode; tone?: Tone; className?: string }) {
  return <p className={cn("text-lg leading-relaxed text-pretty sm:text-xl", tone === "dark" ? "text-white/70" : "text-(--mk-muted)", className)}>{children}</p>;
}

const button = {
  base: "group inline-flex min-h-12 items-center justify-center gap-2 rounded-full px-6 text-[15px] font-medium transition-all duration-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-black active:scale-[0.98]",
  primary: "bg-black text-white hover:bg-[#262626]",
  outline: "bg-white text-black ring-1 ring-black hover:bg-(--mk-canvas)",
  yellow: "bg-(--mk-yellow) text-black hover:brightness-95",
  secondaryLight: "mk-glass text-(--mk-ink) hover:bg-white",
  secondaryDark: "bg-white/10 text-white ring-1 ring-white/20 hover:bg-white/15",
  light: "bg-white text-(--mk-ink) hover:bg-white/90",
};

export function ButtonLink({ href, children, variant = "primary", arrow, className }: { href: string; children: ReactNode; variant?: keyof Omit<typeof button, "base">; arrow?: boolean; className?: string }) {
  return (
    <Link href={href} className={cn(button.base, button[variant], className)}>
      {children}
      {arrow && <ArrowRight className="size-4 transition-transform duration-200 group-hover:translate-x-0.5" aria-hidden />}
    </Link>
  );
}

/** Round arrow chip used on linked cards. */
export function ArrowChip({ className, tone = "light" }: { className?: string; tone?: Tone }) {
  return (
    <span aria-hidden className={cn("flex size-10 shrink-0 items-center justify-center rounded-full transition-transform duration-300 group-hover:rotate-45", tone === "dark" ? "bg-(--mk-yellow) text-black" : "bg-(--mk-yellow) text-black", className)}>
      <ArrowUpRight className="size-4" />
    </span>
  );
}

export function TextLink({ href, children, className }: { href: string; children: ReactNode; className?: string }) {
  return (
    <Link href={href} className={cn("group inline-flex items-center gap-1.5 font-medium text-(--mk-ink) underline-offset-4 hover:underline", className)}>
      {children}<ArrowRight className="size-4 transition-transform group-hover:translate-x-0.5" aria-hidden />
    </Link>
  );
}

export function Section({ children, className, id, tone = "white", labelledBy }: { children: ReactNode; className?: string; id?: string; tone?: "white" | "grey" | "navy" | "ink"; labelledBy?: string }) {
  const dark = tone === "navy" || tone === "ink";
  return (
    <section id={id} aria-labelledby={labelledBy} className={cn("py-16 sm:py-24", tone === "grey" && "bg-white/60", dark && "bg-(--mk-ink) text-white/70", className)}>
      <Container>{children}</Container>
    </section>
  );
}

/** Heading block used at the top of most sections. */
export function SectionIntro({ eyebrow, title, lead, tone = "light", id, align = "left", className }: { eyebrow?: ReactNode; title: ReactNode; lead?: ReactNode; tone?: Tone; id?: string; align?: "left" | "center"; className?: string }) {
  return (
    <div className={cn("max-w-3xl", align === "center" && "mx-auto text-center", className)}>
      {eyebrow && <Eyebrow tone={tone}>{eyebrow}</Eyebrow>}
      <Heading tone={tone} className={cn(eyebrow ? "mt-5" : undefined)}><span id={id}>{title}</span></Heading>
      {lead && <Lead tone={tone} className={cn("mt-5", align === "center" && "mx-auto max-w-2xl")}>{lead}</Lead>}
    </div>
  );
}
