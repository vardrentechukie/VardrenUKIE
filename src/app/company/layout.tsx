import { Suspense } from "react";
import { redirect } from "next/navigation";
import { Splash } from "@/components/brand/splash";
import { EmptyState } from "@/components/patterns/states";
import { CompanyShell } from "@/components/company/shell";
import { loadCompany } from "@/server/company-session";

/**
 * The signed-in company workspace. The session, organisation, MFA and device-lock checks all happen here on the server,
 * before anything is rendered, and the pages beneath share the result.
 */
export default function CompanyLayout({ children }: { children: React.ReactNode }) {
  return <Suspense fallback={<Splash message="Loading your workspace" detail="Checking your session and access" />}><Gate>{children}</Gate></Suspense>;
}

async function Gate({ children }: { children: React.ReactNode }) {
  const result = await loadCompany();
  if (result.status === "redirect") redirect(result.to);
  if (result.status === "locked") redirect("/login?reason=locked&next=%2Fcompany");
  if (result.status === "error") return <div className="grid h-dvh place-items-center p-6"><EmptyState title="The workspace could not be loaded" body={result.message} /></div>;
  return <CompanyShell data={result.data}>{children}</CompanyShell>;
}
