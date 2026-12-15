import Link from "next/link";
import { Wordmark } from "@/components/brand/wordmark";
import { Container } from "./ui";

const columns = [
  { title: "Product", links: [["Platform", "/platform"], ["Security", "/security"], ["Request a demo", "/contact"]] },
  { title: "Access", links: [["Sign in", "/prototype"]] },
];

export function SiteFooter() {
  return (
    <footer className="bg-(--vardren-deep-navy) text-slate-300">
      <Container className="grid gap-10 py-14 md:grid-cols-[1.5fr_1fr_1fr]">
        <div className="max-w-sm">
          <Wordmark tone="reverse" height={28} />
          <p className="mt-4 font-brand text-lg font-extrabold text-white">Your workforce. Your operations. One platform.</p>
          <p className="mt-2 text-sm leading-relaxed text-slate-400">Security workforce and operations software for the UK and Ireland.</p>
        </div>
        {columns.map((column) => (
          <nav key={column.title} aria-label={column.title}>
            <p className="text-xs font-semibold uppercase tracking-[0.16em] text-slate-500">{column.title}</p>
            <ul className="mt-4 grid gap-3 text-[15px]">
              {column.links.map(([label, href]) => <li key={href}><Link href={href} className="hover:text-white">{label}</Link></li>)}
            </ul>
          </nav>
        ))}
      </Container>
      <div className="border-t border-white/10">
        <Container className="flex flex-col gap-2 py-6 text-sm text-slate-500 sm:flex-row sm:justify-between">
          <p>© Vardren. All rights reserved.</p>
          <p>Designed for security operations across Scotland, England, Wales and Northern Ireland.</p>
        </Container>
      </div>
    </footer>
  );
}
