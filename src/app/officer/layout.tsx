import { Suspense } from "react";
import type { Metadata, Viewport } from "next";
import { redirect } from "next/navigation";
import { Splash } from "@/components/brand/splash";
import { EmptyState } from "@/components/patterns/states";
import { OfficerShell } from "@/components/officer/shell";
import { loadOfficer } from "@/server/company-session";

export const metadata: Metadata = { title: { default: "Vardren", template: "%s · Vardren" }, manifest: "/officer/manifest.webmanifest", robots: { index: false, follow: false } };
export const viewport: Viewport = { themeColor: "#000000", viewportFit: "cover" };

/** The officer application. Authentication, organisation, MFA and device-lock checks run here on the server, before anything is drawn. */
export default function OfficerLayout({ children }: { children: React.ReactNode }) {
  return <Suspense fallback={<Splash message="Loading your shifts" detail="Checking your session and access" />}><Gate>{children}</Gate></Suspense>;
}

async function Gate({ children }: { children: React.ReactNode }) {
  const result = await loadOfficer();
  if (result.status === "redirect") redirect(result.to);
  if (result.status === "locked") redirect("/login?reason=locked&next=%2Fofficer%2Fhome");
  if (result.status === "error") return <div className="grid h-dvh place-items-center p-6"><EmptyState title="Vardren could not load" body={result.message} /></div>;
  return <OfficerShell organisation={result.data.organization.name} person={result.data.user.name} links={result.data.apps.flatMap((app) => app.nav.filter((entry) => !entry.hidden).map((entry) => `${app.id}/${entry.id}`))}>{children}</OfficerShell>;
}
