"use client";
import * as React from "react";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { templates } from "@/config/forms/templates";
import { FormRenderer } from "../forms/renderer";
import { useVardren } from "../store";

const when = (iso: string) => new Date(iso).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "Europe/London" });

export function FormsPanel() {
  const s = useVardren();
  const [open, setOpen] = React.useState<{ id: string; draft?: string } | null>(null);
  const template = templates.find((item) => item.id === open?.id);
  const mine = [...s.submissions].sort((a, b) => b.at.localeCompare(a.at)).slice(0, 30);
  return (
    <div className="grid gap-5">
      <section className="grid gap-2"><h2 className="text-sm font-semibold">Start a form</h2>
        <ul className="grid gap-2 md:grid-cols-2 xl:grid-cols-3">{templates.map((item) => (
          <li key={item.id}><button type="button" onClick={() => setOpen({ id: item.id })} className="grid w-full gap-1 rounded-[28px] bg-surface-raised shadow-xs p-4 text-left shadow-xs hover:border-primary">
            <span className="flex items-center justify-between gap-2"><span className="text-sm font-semibold">{item.name}</span>{item.confidential && <Badge tone="warning">Confidential</Badge>}</span>
            <span className="text-xs text-fg-muted">{item.category} · v{item.version}</span>
            {item.description && <span className="text-xs text-fg-secondary">{item.description}</span>}
          </button></li>))}</ul>
      </section>
      <section className="grid gap-2"><h2 className="text-sm font-semibold">Recent submissions</h2>
        {mine.length === 0 ? <p className="rounded-xl border border-dashed border-border p-6 text-center text-sm text-fg-muted">No form submissions yet.</p> : (
          <ul className="grid gap-2">{mine.map((item) => (
            <li key={item.id}><button type="button" disabled={!(item.state === "draft" || item.state === "returned")} onClick={() => setOpen({ id: item.templateId, draft: item.ref })} className="flex w-full flex-wrap items-center justify-between gap-2 rounded-[28px] bg-surface-raised shadow-xs p-3 text-left disabled:cursor-default">
              <span className="grid gap-0.5"><span className="text-sm font-semibold">{item.title}</span><code className="font-mono text-xs text-primary">{item.ref}</code></span>
              <span className="flex items-center gap-2"><Badge tone={item.state === "returned" ? "warning" : "neutral"}>{item.state}</Badge><span className="text-xs text-fg-muted">{when(item.at)}</span></span>
            </button></li>))}</ul>)}
      </section>
      {open && template && (
        <Dialog open onOpenChange={(value) => { if (!value) setOpen(null); }}>
          <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-3xl">
            <DialogHeader><DialogTitle>{template.name}</DialogTitle><DialogDescription>{template.description ?? template.category}</DialogDescription></DialogHeader>
            <FormRenderer template={template} draftReference={open.draft} onDone={() => setOpen(null)} />
          </DialogContent>
        </Dialog>
      )}
    </div>
  );
}
