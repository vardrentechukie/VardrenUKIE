import Link from "next/link";
import { Menu, X } from "lucide-react";
import { Wordmark } from "@/components/brand/wordmark";
import { ButtonLink } from "./ui";

export const navLinks = [
  { href: "/modules", label: "Products" },
  { href: "/pricing", label: "Pricing" },
  { href: "/platform", label: "Platform" },
  { href: "/our-story", label: "Our story" },
  { href: "/security", label: "Security" },
  { href: "/contact", label: "Contact" },
];

export function SiteHeader() {
  return (
    <header className="sticky top-0 z-40 px-3 pt-3 sm:px-5 sm:pt-4">
      <div className="mk-glass mx-auto flex h-[4.5rem] max-w-7xl items-center justify-between gap-4 rounded-full pl-5 pr-2 sm:pl-6">
        <Link href="/" aria-label="vardren. home" className="shrink-0 rounded-md focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-(--mk-signal)"><Wordmark tone="default" height={34} priority /></Link>
        <nav aria-label="Main" className="hidden items-center gap-1 lg:flex">
          {navLinks.map((link) => (
            <Link key={link.href} href={link.href} className="rounded-full px-4 py-2 text-[15px] font-medium text-(--mk-ink-soft) transition-colors hover:bg-(--mk-canvas) hover:text-(--mk-ink)">{link.label}</Link>
          ))}
        </nav>
        <div className="hidden items-center gap-1 lg:flex">
          <Link href="/login" className="rounded-full px-4 py-2 text-[15px] font-medium text-(--mk-ink-soft) transition-colors hover:bg-(--mk-canvas) hover:text-(--mk-ink)">Sign in</Link>
          <ButtonLink href="/contact" variant="outline" className="min-h-11 px-5">Request a demo</ButtonLink>
        </div>
        <details className="group relative lg:hidden">
          <summary className="flex size-12 cursor-pointer list-none items-center justify-center rounded-full bg-(--mk-ink) text-white [&::-webkit-details-marker]:hidden" aria-label="Menu">
            <Menu className="size-5 group-open:hidden" aria-hidden />
            <X className="hidden size-5 group-open:block" aria-hidden />
          </summary>
          <div className="mk-glass absolute right-0 top-[88px] grid w-[min(20rem,calc(100vw-1.5rem))] gap-1 rounded-[24px] bg-white/90 p-2">
            {navLinks.map((link) => <Link key={link.href} href={link.href} className="rounded-2xl px-4 py-3 text-base font-medium text-(--mk-ink) hover:bg-white">{link.label}</Link>)}
            <Link href="/login" className="rounded-2xl px-4 py-3 text-base font-medium text-(--mk-ink) hover:bg-white">Sign in</Link>
            <ButtonLink href="/contact" className="mt-1" arrow>Request a demo</ButtonLink>
          </div>
        </details>
      </div>
    </header>
  );
}
