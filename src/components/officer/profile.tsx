"use client";
import Link from "next/link";
import { MyProfile } from "@/prototype/suite/views";
import { companyHref, useOfficerLinks } from "./context";

/** My details, plus the places an officer manages their own employment records. */
export function OfficerProfile() {
  const links = useOfficerLinks();
  const more = [
    { label: "Request leave", href: companyHref(links, "workplace", "leave") },
    { label: "My timesheets", href: companyHref(links, "workplace", "timesheets") },
    { label: "Payslips", href: companyHref(links, "workplace", "payslips") },
    { label: "My licences", href: companyHref(links, "workplace", "licences") },
    { label: "My training", href: companyHref(links, "workplace", "training") },
    { label: "Policies to read", href: companyHref(links, "workplace", "read") },
  ].filter((item): item is { label: string; href: string } => !!item.href);
  return (
    <div className="grid gap-4 p-4">
      {more.length > 0 && <ul className="grid grid-cols-2 gap-2">{more.map((item) => <li key={item.label}><Link href={item.href} className="flex min-h-14 items-center rounded-2xl bg-surface-raised px-4 text-sm font-semibold shadow-xs active:bg-surface-hover">{item.label}</Link></li>)}</ul>}
      <MyProfile />
    </div>
  );
}
