"use client";
import { Async } from "./common";
import { useAdminData } from "./api";
import { PageHeader } from "./shell";
import type { JobsData } from "./types";
import { cn } from "@/lib/utils";
import type { Overview } from "./types";

function Health({ label, ok, detail, neutral }: { label: string; ok: boolean; detail: string; neutral?: boolean }) {
  return <div className="flex items-start gap-3 rounded-xl border border-border bg-surface p-4"><span className={cn("mt-1.5 size-2 shrink-0 rounded-full", ok ? "bg-success" : neutral ? "bg-warning" : "bg-critical")} aria-hidden /><div><p className="text-sm font-medium">{label} <span className="sr-only">{ok ? "OK" : "Needs attention"}</span></p><p className="text-xs text-fg-muted">{detail}</p></div></div>;
}

export function HealthPage() {
  const state = useAdminData<Overview>("platform.overview");
  const jobs = useAdminData<JobsData>("platform.jobs");
  return <>
    <PageHeader title="System health" description="Checks the platform can make about itself. Deployment status and logs are in Railway." />
    <Async state={state}>{(data) => { const suspended = data.companies.filter((item) => item.suspended_at).length; return <div className="grid gap-3 sm:grid-cols-2">
      <Health label="Database" ok={data.health.databaseMs < 1500} detail={`Responded in ${data.health.databaseMs} ms`} />
      <Health label="Live chat signals" ok={data.health.chatSignalConfigured} detail={data.health.chatSignalConfigured ? "Configured" : "CHAT_SIGNAL_SECRET is missing or too short. Live chat updates fall back to refresh."} />
      <Health label="Platform administrators" ok={data.health.platformAdmins > 0} detail={`${data.health.platformAdmins} configured. Each needs two-step sign-in and a PIN.`} />
      <Health label="Theo" ok={data.theo.migrationApplied && data.theo.serverReady} neutral detail={!data.theo.migrationApplied ? "Database migration not applied." : data.theo.serverReady ? `Ready (${data.theo.dataMode === "live" ? "live data" : "test data only"}) for ${data.theo.enabledCompanyIds.length} companies.` : data.theo.serverReason ?? "Server not configured."} />
      {jobs.data && <Health label="Background jobs" ok={jobs.data.jobs.every((job) => job.health === "ok")} neutral={!jobs.data.jobs.some((job) => job.health === "late" || job.health === "failing")}
        detail={jobs.data.jobs.some((job) => job.health === "late" || job.health === "failing") ? `${jobs.data.jobs.filter((job) => job.health === "late" || job.health === "failing").length} need attention. See Background jobs.` : jobs.data.jobs.every((job) => job.health === "ok") ? "All reporting normally." : "Some have not reported yet."} />}
      <Health label="Suspended companies" ok={suspended === 0} neutral detail={suspended ? `${suspended} suspended` : "None"} />
      <p className="text-xs text-fg-muted sm:col-span-2">Server time {new Date(data.health.serverTime).toLocaleString("en-GB", { timeZone: "Europe/London" })}. Background job monitoring arrives with its own stage.</p>
    </div>; }}</Async>
  </>;
}
