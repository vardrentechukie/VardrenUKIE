import Link from "next/link";
import { Menu, X } from "lucide-react";
import { Wordmark } from "@/components/brand/wordmark";
import { ButtonLink } from "./ui";
import { NavMenu, type NavItem } from "./nav-menu";
import { modules } from "./modules";
import { solutions } from "./solutions";

const productItems: NavItem[] = modules.map((m) => ({ href: `/modules/${m.slug}`, label: m.name, hint: m.purpose }));
const solutionItems: NavItem[] = solutions.map((s) => ({ href: `/solutions/${s.slug}`, label: s.name, hint: s.focus }));
const aboutItems: NavItem[] = [
  { href: "/our-story", label: "Our story", hint: "Why Vardren exists" },
  { href: "/resources#company", label: "Company details", hint: "Who is behind Vardren" },
];

/** Product | Solutions | Pricing | About | Resources | Contact. Sign in and Request a demo sit on the right. */
export const navLinks = [
  { href: "/pricing", label: "Pricing" },
  { href: "/our-story", label: "About" },
  { href: "/resources", label: "Resources" },
  { href: "/contact", label: "Contact" },
];

export function SiteHeader() {
  return (
    <header className="sticky top-0 z-40 px-3 pt-3 sm:px-5 sm:pt-4">
      <div className="mk-glass mx-auto flex h-[4.5rem] max-w-7xl items-center justify-between gap-4 rounded-full pl-5 pr-2 sm:pl-6">
        <Link href="/" aria-label="vardren. home" className="shrink-0 rounded-md focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-(--mk-signal)"><Wordmark tone="default" height={34} priority /></Link>
        <nav aria-label="Main" className="hidden items-center gap-0.5 lg:flex">
          <NavMenu label="Product" href="/modules" items={productItems} allLabel="All products" wide />
          <NavMenu label="Solutions" href="/solutions" items={solutionItems} allLabel="All solutions" wide />
          <Link href="/pricing" className="rounded-full px-4 py-2 text-[15px] font-medium text-(--mk-ink-soft) transition-colors hover:bg-(--mk-canvas) hover:text-(--mk-ink)">Pricing</Link>
          <NavMenu label="About" href="/our-story" items={aboutItems} />
          <Link href="/resources" className="rounded-full px-4 py-2 text-[15px] font-medium text-(--mk-ink-soft) transition-colors hover:bg-(--mk-canvas) hover:text-(--mk-ink)">Resources</Link>
          <Link href="/contact" className="rounded-full px-4 py-2 text-[15px] font-medium text-(--mk-ink-soft) transition-colors hover:bg-(--mk-canvas) hover:text-(--mk-ink)">Contact</Link>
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
          <div className="mk-glass absolute right-0 top-[88px] grid max-h-[80vh] w-[min(22rem,calc(100vw-1.5rem))] gap-1 overflow-y-auto rounded-[24px] bg-white/90 p-2">
            <MobileGroup title="Product" items={productItems} all="/modules" />
            <MobileGroup title="Solutions" items={solutionItems} all="/solutions" />
            {navLinks.map((link) => <Link key={link.href} href={link.href} className="rounded-2xl px-4 py-3 text-base font-medium text-(--mk-ink) hover:bg-white">{link.label}</Link>)}
            <Link href="/login" className="rounded-2xl px-4 py-3 text-base font-medium text-(--mk-ink) hover:bg-white">Sign in</Link>
            <ButtonLink href="/contact" className="mt-1" arrow>Request a demo</ButtonLink>
          </div>
        </details>
      </div>
    </header>
  );
}

function MobileGroup({ title, items, all }: { title: string; items: NavItem[]; all: string }) {
  return (
    <details className="group/sub rounded-2xl">
      <summary className="flex cursor-pointer list-none items-center justify-between rounded-2xl px-4 py-3 text-base font-medium text-(--mk-ink) hover:bg-white [&::-webkit-details-marker]:hidden">{title}<span aria-hidden className="text-lg transition-transform group-open/sub:rotate-45">+</span></summary>
      <div className="grid gap-0.5 pb-2 pl-2">
        {items.map((item) => <Link key={item.href} href={item.href} className="rounded-xl px-4 py-2.5 text-[15px] text-(--mk-ink-soft) hover:bg-white">{item.label}</Link>)}
        <Link href={all} className="rounded-xl px-4 py-2.5 text-[15px] font-medium text-(--mk-ink) hover:bg-white">All {title.toLowerCase()}</Link>
      </div>
    </details>
  );
}
