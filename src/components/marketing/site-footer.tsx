import Link from "next/link";
import { Wordmark } from "@/components/brand/wordmark";
import { Container } from "./ui";
import { modules } from "./modules";

const columns = [
  { title: "Operations and communications", links: modules.filter((m) => m.group === "frontline").map((m) => [m.name, `/modules/${m.slug}`] as const) },
  { title: "People, clients and Theo", links: modules.filter((m) => m.group !== "frontline").map((m) => [m.name, `/modules/${m.slug}`] as const) },
  { title: "Company", links: [["Platform", "/platform"], ["Our story", "/our-story"], ["Pricing", "/pricing"], ["Security", "/security"], ["Request a demo", "/contact?reason=demo"], ["Contact sales", "/contact?reason=sales"], ["Sign in", "/login"]] as const },
];

export function SiteFooter() {
  return (
    <footer className="px-3 pb-3 sm:px-5 sm:pb-5">
      <div className="mk-glass mx-auto max-w-7xl rounded-[32px]">
        <Container className="grid gap-12 py-14 lg:grid-cols-[1.4fr_1fr_1fr_1fr]">
          <div className="max-w-sm">
            <Wordmark tone="default" height={64} className="-ml-5" />
            <p className="mt-5 font-brand text-2xl font-semibold tracking-tight text-(--mk-ink)">Built from frontline experience.</p>
            <p className="mt-3 text-[15px] leading-relaxed">Workforce and operations management for security companies, built for teams across the UK and Ireland.</p>
          </div>
          {columns.map((column) => (
            <nav key={column.title} aria-label={column.title}>
              <p className="text-sm font-medium text-(--mk-subtle)">{column.title}</p>
              <ul className="mt-4 grid gap-3 text-[15px]">
                {column.links.map(([label, href]) => <li key={label}><Link href={href} className="text-(--mk-ink-soft) hover:text-(--mk-ink) hover:underline underline-offset-4">{label}</Link></li>)}
              </ul>
            </nav>
          ))}
        </Container>
        <div className="border-t border-(--mk-line)">
          <Container className="flex flex-col gap-2 py-6 text-sm text-(--mk-subtle) sm:flex-row sm:justify-between">
            <p>© Vardren Technologies. All rights reserved.</p>
            <p>Vardren Technologies. Development began in 2026.</p>
          </Container>
        </div>
      </div>
    </footer>
  );
}
