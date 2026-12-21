import * as React from "react";
import { AlertTriangle, FileLock2, Inbox, RefreshCw, WifiOff, CloudUpload } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

function StateFrame({ icon: Icon, tone = "neutral", title, body, children, className }: {
  icon: React.ElementType; tone?: "neutral" | "critical" | "warning"; title: string; body?: React.ReactNode; children?: React.ReactNode; className?: string;
}) {
  return (
    <div className={cn("flex flex-col items-center gap-3 rounded-[28px] bg-surface-raised px-6 py-12 text-center", className)}>
      <span className={cn("grid size-11 place-items-center rounded-full", {
        neutral: "bg-neutral-subtle text-fg-secondary",
        critical: "bg-critical-subtle text-critical-text",
        warning: "bg-warning-subtle text-warning-text",
      }[tone])}>
        <Icon className="size-5" aria-hidden />
      </span>
      <div className="grid max-w-sm gap-1">
        <p className="text-base font-semibold text-fg">{title}</p>
        {body && <p className="text-sm text-fg-secondary">{body}</p>}
      </div>
      {children && <div className="mt-1 flex flex-wrap justify-center gap-2">{children}</div>}
    </div>
  );
}

export function EmptyState({ title, body, action, icon = Inbox }: { title: string; body?: string; action?: React.ReactNode; icon?: React.ElementType }) {
  return <StateFrame icon={icon} title={title} body={body}>{action}</StateFrame>;
}

export function ErrorState({ title = "This couldn't be loaded", body = "Check your connection and try again. Nothing you entered has been lost.", onRetry, reference }: { title?: string; body?: string; onRetry?: () => void; reference?: string }) {
  return (
    <StateFrame icon={AlertTriangle} tone="warning" title={title} body={<>{body}{reference && <span className="mt-1 block font-mono text-xs text-fg-muted">Error ref {reference}</span>}</>}>
      {onRetry && <Button variant="secondary" onClick={onRetry}><RefreshCw /> Try again</Button>}
    </StateFrame>
  );
}

/** Shown in place of content the user's role cannot see. Never reveals the content. */
export function RestrictedState({ reason, onRequest, onJustify }: { reason: string; onRequest?: () => void; onJustify?: () => void }) {
  return (
    <StateFrame icon={FileLock2} title="Access restricted" body={reason}>
      {onJustify && <Button variant="secondary" onClick={onJustify}>Record justification and view</Button>}
      {onRequest && <Button variant="ghost" onClick={onRequest}>Request access</Button>}
    </StateFrame>
  );
}

/** Thin banner for connectivity. Offline is a normal state, not an error. */
export function OfflineBanner({ pending, lastSync, onRetry, className }: { pending: number; lastSync: string; onRetry?: () => void; className?: string }) {
  return (
    <div role="status" className={cn("flex items-center gap-3 border-b border-warning/30 bg-warning-subtle px-4 py-2 text-sm text-warning-subtle-foreground", className)}>
      <WifiOff className="size-4 shrink-0" aria-hidden />
      <p className="min-w-0 flex-1">
        <span className="font-semibold">Working offline.</span>{" "}
        {pending > 0 ? `${pending} item${pending === 1 ? "" : "s"} saved on this device, waiting to sync.` : "New records will be saved on this device."}{" "}
        <span className="whitespace-nowrap font-mono text-xs opacity-80">Last sync {lastSync}</span>
      </p>
      {onRetry && (
        <button onClick={onRetry} className="inline-flex min-h-9 items-center gap-1 rounded-sm px-2 font-medium hover:underline">
          <RefreshCw className="size-3.5" /> Retry
        </button>
      )}
    </div>
  );
}

/** Honest submission confirmation: distinguishes "saved on device" from "received by server". */
export function SubmissionConfirmation({ state, reference, onDone }: { state: "queued" | "delivered"; reference: string; onDone?: () => void }) {
  const delivered = state === "delivered";
  return (
    <div className="flex flex-col items-center gap-3 px-6 py-8 text-center">
      <span className={cn("grid size-14 place-items-center rounded-full", delivered ? "bg-success-subtle text-success-text" : "bg-warning-subtle text-warning-text")}>
        {delivered ? <CloudUpload className="size-7" /> : <WifiOff className="size-7" />}
      </span>
      <p className="text-lg font-semibold text-fg">{delivered ? "Report submitted" : "Saved on this device"}</p>
      <p className="max-w-xs text-sm text-fg-secondary">
        {delivered
          ? "The server has received your report and it is with your supervisor for review."
          : "Not yet submitted. It will send automatically when you reconnect. Do not treat this record as received until it shows as Synced."}
      </p>
      <p className="font-mono text-sm text-fg">{reference}</p>
      {onDone && <Button onClick={onDone} variant={delivered ? "primary" : "secondary"}>Done</Button>}
    </div>
  );
}
