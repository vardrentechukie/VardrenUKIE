"use client";
import { OfficerShortcutCard } from "./shortcut-card";
import { BookOpenText, FileSignature, ListChecks, NotebookPen, Route as RouteIcon, TriangleAlert, HeartPulse } from "lucide-react";
import { EmptyState } from "@/components/patterns/states";
import { OfficerRecordScreen } from "./record-screen";
import { useCompany } from "@/components/company/context";
import { companyHref, useOfficerLinks } from "./context";

const items = [
  { label: "Incidents", note: "Report and review incidents", Icon: TriangleAlert, tint: "bg-tint-peach", app: "operations", nav: "incidents" },
  { label: "Occurrence book", note: "Daily entries and your notebook", Icon: BookOpenText, tint: "bg-tint-lavender", app: "operations", nav: "occurrence" },
  { label: "Statements and forms", note: "Complete operational reports", Icon: FileSignature, tint: "bg-tint-mint", app: "operations", nav: "statements" },
  { label: "Pocket notebook", note: "Your personal notebook entries", Icon: NotebookPen, tint: "bg-tint-blush", app: "operations", nav: "notebook" },
  { label: "Patrols", note: "Start and complete patrols", Icon: RouteIcon, tint: "bg-tint-sky", app: "patrols", nav: "runs" },
  { label: "Site instructions", note: "Assignment instructions for your site", Icon: ListChecks, tint: "bg-tint-amber", app: "documents", nav: "instructions" },

] as const;

/** Where an officer's records live. Each tile opens the full screen for that record type; tiles for things this person cannot open are not drawn. */
export function OfficerOperations() {
  const links = useOfficerLinks();
  const { data } = useCompany();
  const canUseSafety = data.apps.some((app) => app.id === "operations");
  const shown = items.map((item) => ({ ...item, href: companyHref(links, item.app, item.nav) })).filter((item): item is typeof item & { href: string } => !!item.href);
  if (!shown.length && !canUseSafety) return <div className="p-4"><EmptyState title="Nothing to show" body="Your account has no operational records switched on. Ask your manager." /></div>;
  return (
    <div className="grid gap-4 px-4 py-3 md:px-1 md:py-2">
      <h1 className="text-xl font-semibold tracking-tight">Operations</h1>
      <ul className="grid grid-cols-2 gap-3 lg:grid-cols-3 xl:grid-cols-4">{shown.map(({ label, note, Icon, href, tint }) => <li key={label}><OfficerShortcutCard label={label} description={note} Icon={Icon} href={href} tint={tint} /></li>)}</ul>
      {canUseSafety && <section id="welfare" className="scroll-mt-4 rounded-[24px] bg-surface-raised p-3 shadow-xs">
        <h2 className="flex items-center gap-2 p-2 text-sm font-semibold"><HeartPulse className="size-5" aria-hidden /> Welfare checks</h2>
        <OfficerRecordScreen root="safety" />
      </section>}
    </div>
  );
}

