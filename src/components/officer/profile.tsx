"use client";
import { BadgeCheck, CalendarClock, ClipboardList, FileText, GraduationCap, Plane } from "lucide-react";
import { OfficerShortcutCard, type Shortcut } from "./shortcut-card";
import { MyProfile } from "@/prototype/suite/views";
import { companyHref, useOfficerLinks } from "./context";

/** My details, plus the places an officer manages their own employment records. */
export function OfficerProfile() {
  const links = useOfficerLinks();
  const options: (Omit<Shortcut, "href"> & { href: string | null })[] = [
    { label: "Request leave", Icon: Plane, tint: "bg-tint-mint", href: companyHref(links, "workplace", "leave") },
    { label: "My timesheets", Icon: CalendarClock, tint: "bg-tint-sky", href: companyHref(links, "workplace", "timesheets") },
    { label: "Payslips", Icon: FileText, tint: "bg-tint-peach", href: companyHref(links, "workplace", "payslips") },
    { label: "My licences", Icon: BadgeCheck, tint: "bg-tint-lavender", href: companyHref(links, "workplace", "licences") },
    { label: "My training", Icon: GraduationCap, tint: "bg-tint-blush", href: companyHref(links, "workplace", "training") },
    { label: "Policies to read", Icon: ClipboardList, tint: "bg-tint-mint", href: companyHref(links, "workplace", "read") },
  ];
  const more = options.filter((item): item is Shortcut => !!item.href);
  return (
    <div className="grid gap-4 px-4 py-3 md:px-1 md:py-2">
      <h1 className="text-xl font-semibold tracking-tight">My account</h1>
      {more.length > 0 && <ul className="grid grid-cols-2 gap-3 lg:grid-cols-3 xl:grid-cols-4">{more.map((item) => <li key={item.label}><OfficerShortcutCard {...item} /></li>)}</ul>}
      <MyProfile />
    </div>
  );
}

