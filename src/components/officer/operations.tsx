"use client";
import Link from "next/link";
import { BookOpenText, FileSignature, Handshake, ListChecks, Route as RouteIcon, ShieldAlert, TriangleAlert } from "lucide-react";
import { EmptyState } from "@/components/patterns/states";
import { companyHref, useOfficerLinks } from "./context";

const items = [
  { label: "Incidents", note: "Report and review incidents", Icon: TriangleAlert, app: "operations", nav: "incidents" },
  { label: "Occurrence book", note: "Daily entries and your notebook", Icon: BookOpenText, app: "operations", nav: "occurrence" },
  { label: "Statements", note: "Witness and officer statements", Icon: FileSignature, app: "operations", nav: "statements" },
  { label: "Handover", note: "Hand over to the next shift", Icon: Handshake, app: "operations", nav: "handover" },
  { label: "Patrols", note: "Start and complete patrols", Icon: RouteIcon, app: "patrols", nav: "runs" },
  { label: "Site instructions", note: "Assignment instructions for your site", Icon: ListChecks, app: "documents", nav: "instructions" },
  { label: "Safeguarding", note: "Safeguarding reports", Icon: ShieldAlert, app: "operations", nav: "safeguarding" },
] as const;

/** Where an officer's records live. Each tile opens the full screen for that record type; tiles for things this person cannot open are not drawn. */
export function OfficerOperations() {
  const links = useOfficerLinks();
  const shown = items.map((item) => ({ ...item, href: companyHref(links, item.app, item.nav) })).filter((item): item is typeof item & { href: string } => !!item.href);
  if (!shown.length) return <div className="p-4"><EmptyState title="Nothing to show" body="Your account has no operational records switched on. Ask your manager." /></div>;
  return (
    <div className="grid gap-3 p-4">
      <h1 className="text-lg font-semibold">Operations</h1>
      <ul className="grid gap-2">{shown.map(({ label, note, Icon, href }) => (
        <li key={label}><Link href={href} className="flex min-h-16 items-center gap-3 rounded-2xl bg-surface-raised p-4 shadow-xs active:bg-surface-hover"><Icon className="size-6 shrink-0" aria-hidden /><span className="min-w-0"><span className="block text-sm font-semibold">{label}</span><span className="block truncate text-xs text-fg-muted">{note}</span></span></Link></li>))}</ul>
    </div>
  );
}
