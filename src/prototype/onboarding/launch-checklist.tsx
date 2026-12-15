"use client";
import * as React from "react";
import { ArrowRight, Check, Rocket } from "lucide-react";
import type { LaunchItem } from "@/domain/onboarding";
import { cn } from "@/lib/utils";
import { toast } from "@/components/ui/toast";
import { loadLaunchChecklist, type LaunchChecklist } from "./api";

/** The administrator's launch checklist on the home screen. Hidden once everything is done. */
export function LaunchChecklistCard({ open }: { open: (target: "onboarding" | "admin") => void }) {
  const [list, setList] = React.useState<LaunchChecklist | null>(null);
  React.useEffect(() => { let live = true; loadLaunchChecklist().then((next) => { if (live) setList(next); }).catch(() => undefined); return () => { live = false; }; }, []);
  if (!list) return null;
  const done = list.items.filter((item) => item.done).length;
  if (done === list.items.length) return null;
  const act = (item: LaunchItem) => {
    if (item.action === "onboarding") open("onboarding");
    else if (item.action === "pin") window.dispatchEvent(new Event("vardren:set-pin"));
    else if (item.action === "email") toast({ title: "Email sending is set up on the server", description: "Whoever runs your Vardren server adds RESEND_API_KEY and EMAIL_FROM. Until then, copy invitation links from Administration." });
    else open("admin");
  };
  return (
    <section aria-labelledby="launch-title" className="overflow-hidden rounded-lg border border-border bg-surface">
      <div className="grid gap-2 border-b border-border p-4">
        <div className="flex items-center gap-2"><Rocket className="size-4 text-primary" aria-hidden /><h2 id="launch-title" className="text-sm font-semibold">Launch checklist</h2><span className="ml-auto text-xs text-fg-muted">{done} of {list.items.length} done</span></div>
        <div className="h-1.5 overflow-hidden rounded-full bg-border" role="progressbar" aria-label="Launch progress" aria-valuenow={done} aria-valuemin={0} aria-valuemax={list.items.length}><div className="h-full rounded-full bg-primary" style={{ width: `${(done / list.items.length) * 100}%` }} /></div>
      </div>
      <ul className="divide-y divide-border">
        {list.items.map((item) => (
          <li key={item.id}>
            <button type="button" disabled={item.done} onClick={() => act(item)} className="flex w-full items-center gap-3 px-4 py-3 text-left enabled:hover:bg-surface-hover">
              <span className={cn("grid size-6 shrink-0 place-items-center rounded-full", item.done ? "bg-success-subtle text-success-text" : "ring-1 ring-border-strong")}>{item.done && <Check className="size-3.5" aria-hidden />}</span>
              <span className="min-w-0 flex-1"><span className={cn("block text-sm font-medium", item.done && "text-fg-muted line-through")}>{item.title}</span>{!item.done && <span className="block text-xs text-fg-muted">{item.body}</span>}</span>
              {item.done ? <span className="sr-only">Done</span> : <ArrowRight className="size-4 shrink-0 text-fg-muted" aria-hidden />}
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}
