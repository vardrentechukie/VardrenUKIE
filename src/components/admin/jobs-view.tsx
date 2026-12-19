"use client";
import { Badge, type BadgeTone } from "@/components/ui/badge";
import { Async, Empty, Panel } from "./common";
import { ago, useAdminData } from "./api";
import { PageHeader } from "./shell";
import { useNow } from "@/lib/use-now";
import type { JobsData } from "./types";

const tone: Record<string, BadgeTone> = { ok: "success", late: "warning", failing: "critical", never: "neutral" };
const words: Record<string, string> = { ok: "Running", late: "Late", failing: "Failing", never: "Not reported yet" };

export function JobsPage() {
  const state = useAdminData<JobsData>("platform.jobs");
  const now = useNow();
  return <>
    <PageHeader title="Background jobs" description="The checks Vardren runs by itself: the lone-worker and book-on sweeps, retention and reminders, and the database's own scheduled jobs." />
    <Async state={state}>{(data) => <>
      {!data.migrationApplied && <p role="status" className="rounded-lg border border-warning/30 bg-warning-subtle px-3 py-2 text-sm text-warning-subtle-foreground">Job monitoring is not available yet: its database migration has not been applied. The jobs still run; they are just not being recorded.</p>}
      <section className="grid gap-2"><h2 className="text-sm font-semibold">Application jobs</h2>
        <Panel><ul className="divide-y divide-border">
          {data.jobs.map((job) => <li key={job.job} className="grid gap-1 px-4 py-3 lg:grid-cols-[minmax(0,2fr)_9rem_minmax(0,2fr)] lg:items-center lg:gap-4">
            <span className="min-w-0"><span className="block text-sm font-medium">{job.label}{job.safety && <span className="ml-2 text-xs font-normal text-fg-muted">safety-critical</span>}</span>
              <span className="block text-xs text-fg-muted">Expected every {job.everySeconds >= 3600 ? `${job.everySeconds / 3600} hour` : `${job.everySeconds / 60} minute`}</span></span>
            <span><Badge tone={tone[job.health]}>{words[job.health]}</Badge></span>
            <span className="min-w-0 text-xs text-fg-muted">
              {job.lastSuccessAt ? `Last succeeded ${ago(job.lastSuccessAt, now)}` : "Has not succeeded yet"}{job.lastDurationMs !== null ? ` · ${job.lastDurationMs} ms` : ""} · {job.runs.toLocaleString("en-GB")} runs, {job.failures.toLocaleString("en-GB")} failed
              {job.health === "failing" && job.lastError && <span className="block break-words font-mono text-critical-text">{job.lastError}</span>}</span>
          </li>)}
        </ul></Panel>
        {data.jobs.some((job) => job.safety && (job.health === "late" || job.health === "failing")) && <p role="alert" className="text-sm text-critical-text">A safety-critical check is not running normally. Check the application server in Railway now.</p>}
      </section>
      <section className="grid gap-2"><h2 className="text-sm font-semibold">Database scheduled jobs</h2>
        <Panel><ul className="divide-y divide-border">
          {data.scheduled.rows.map((row) => <li key={row.jobname} className="grid gap-1 px-4 py-3 lg:grid-cols-[minmax(0,2fr)_9rem_minmax(0,2fr)] lg:items-center lg:gap-4">
            <span className="min-w-0"><span className="block truncate font-mono text-sm">{row.jobname}</span><span className="block font-mono text-xs text-fg-muted">{row.schedule}</span></span>
            <span><Badge tone={!row.active ? "neutral" : row.last_status === "failed" ? "critical" : row.last_status ? "success" : "neutral"}>{!row.active ? "Paused" : row.last_status === "failed" ? "Failed" : row.last_status ? "Succeeded" : "No runs yet"}</Badge></span>
            <span className="min-w-0 text-xs text-fg-muted">{row.last_run_at ? `Last run ${ago(row.last_run_at, now)}` : "Has not run"}{row.last_status === "failed" && row.last_message && <span className="block break-words font-mono text-critical-text">{row.last_message}</span>}</span>
          </li>)}
          {!data.scheduled.available && <Empty>Scheduled job details are not available here yet (the job monitoring migration has not been applied).</Empty>}
          {data.scheduled.available && !data.scheduled.rows.length && <Empty>No scheduled jobs found.</Empty>}
        </ul></Panel></section>
    </>}</Async>
  </>;
}
