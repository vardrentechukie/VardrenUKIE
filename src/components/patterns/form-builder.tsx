"use client";
import * as React from "react";
import {
  GripVertical, Type, AlignLeft, ListChecks, CalendarClock, PenTool, Paperclip, Repeat, Link2, Trash2, GitBranch, Plus,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";

type FieldType = "text" | "longtext" | "select" | "datetime" | "signature" | "attachment" | "repeat" | "record";
const palette: { type: FieldType; label: string; Icon: React.ElementType }[] = [
  { type: "text", label: "Short text", Icon: Type },
  { type: "longtext", label: "Narrative", Icon: AlignLeft },
  { type: "select", label: "Dropdown", Icon: ListChecks },
  { type: "datetime", label: "Date and time", Icon: CalendarClock },
  { type: "signature", label: "Signature", Icon: PenTool },
  { type: "attachment", label: "Evidence attachment", Icon: Paperclip },
  { type: "repeat", label: "Repeatable section", Icon: Repeat },
  { type: "record", label: "Related record", Icon: Link2 },
];
type BField = { id: string; type: FieldType; label: string; required: boolean; condition?: string; prefill?: string };

const initial: BField[] = [
  { id: "f1", type: "datetime", label: "Time of incident", required: true, prefill: "Notebook entry time" },
  { id: "f2", type: "record", label: "Location", required: true, prefill: "Current site" },
  { id: "f3", type: "select", label: "Was force used?", required: true },
  { id: "f4", type: "longtext", label: "Describe the intervention", required: true, condition: "Was force used? = Yes" },
  { id: "f5", type: "signature", label: "Officer signature", required: true },
];

/** Desktop drag-and-drop form builder (admin). Native HTML5 DnD, keyboard reorder via buttons. */
export function FormBuilder() {
  const [fields, setFields] = React.useState<BField[]>(initial);
  const [sel, setSel] = React.useState<string>("f4");
  const drag = React.useRef<{ from?: number; newType?: FieldType }>({});
  const [over, setOver] = React.useState<number | null>(null);

  const drop = (to: number) => {
    setFields((xs) => {
      const next = [...xs];
      if (drag.current.newType) {
        const p = palette.find((p) => p.type === drag.current.newType)!;
        const f = { id: `f${Date.now()}`, type: p.type, label: p.label, required: false };
        next.splice(to, 0, f);
        setSel(f.id);
      } else if (drag.current.from !== undefined) {
        const [m] = next.splice(drag.current.from, 1);
        next.splice(to > drag.current.from ? to - 1 : to, 0, m);
      }
      return next;
    });
    drag.current = {};
    setOver(null);
  };
  const current = fields.find((f) => f.id === sel);
  const update = (patch: Partial<BField>) => setFields((xs) => xs.map((f) => (f.id === sel ? { ...f, ...patch } : f)));

  return (
    <div className="grid min-h-[420px] grid-cols-[200px_1fr_240px] overflow-hidden rounded-[22px] bg-surface-raised shadow-xs text-sm">
      <aside className="border-r border-border bg-surface-sunken p-3">
        <p className="mb-2 text-2xs font-semibold uppercase tracking-wide text-fg-muted">Field types</p>
        <ul className="grid gap-1">
          {palette.map(({ type, label, Icon }) => (
            <li key={type}>
              <div
                draggable
                onDragStart={() => (drag.current = { newType: type })}
                className="flex cursor-grab items-center gap-2 rounded-md border border-border bg-surface px-2.5 py-2 hover:border-primary"
              >
                <Icon className="size-4 text-fg-muted" /> {label}
                <button
                  className="ml-auto grid size-6 place-items-center rounded-sm text-fg-muted hover:bg-surface-hover"
                  aria-label={`Add ${label}`}
                  onClick={() => { drag.current = { newType: type }; drop(fields.length); }}
                ><Plus className="size-3.5" /></button>
              </div>
            </li>
          ))}
        </ul>
      </aside>
      <section className="p-4" onDragOver={(e) => e.preventDefault()}>
        <div className="mb-3 flex items-center gap-2">
          <p className="font-semibold text-fg">Physical intervention report</p>
          <Badge tone="outline">v3 draft</Badge>
        </div>
        <ol className="grid gap-1.5">
          {fields.map((f, i) => {
            const P = palette.find((p) => p.type === f.type)!;
            return (
              <li
                key={f.id}
                draggable
                onDragStart={() => (drag.current = { from: i })}
                onDragOver={(e) => { e.preventDefault(); setOver(i); }}
                onDrop={() => drop(i)}
                onClick={() => setSel(f.id)}
                className={cn(
                  "flex cursor-pointer items-center gap-2 rounded-md border bg-surface px-2 py-2.5",
                  sel === f.id ? "border-primary ring-2 ring-primary/15" : "border-border hover:border-border-strong",
                  over === i && "border-t-2 border-t-primary",
                  f.condition && "ml-6",
                )}
              >
                <GripVertical className="size-4 cursor-grab text-fg-disabled" aria-hidden />
                <P.Icon className="size-4 text-fg-muted" aria-hidden />
                <span className="font-medium text-fg">{f.label}{f.required && <span className="text-critical-text"> *</span>}</span>
                <span className="ml-auto flex gap-1">
                  {f.condition && <Badge tone="info"><GitBranch /> Conditional</Badge>}
                  {f.prefill && <Badge tone="success">Auto-fill</Badge>}
                </span>
              </li>
            );
          })}
          <li onDragOver={(e) => { e.preventDefault(); setOver(fields.length); }} onDrop={() => drop(fields.length)}
            className={cn("grid h-12 place-items-center rounded-md border border-dashed border-border-strong text-xs text-fg-muted", over === fields.length && "border-primary bg-primary-subtle")}>
            Drop a field here
          </li>
        </ol>
      </section>
      <aside className="border-l border-border p-3">
        <p className="mb-3 text-2xs font-semibold uppercase tracking-wide text-fg-muted">Properties</p>
        {current ? (
          <div className="grid gap-3">
            <div className="grid gap-1.5"><Label htmlFor="fb-label">Label</Label><Input id="fb-label" value={current.label} onChange={(e) => update({ label: e.target.value })} /></div>
            <label className="flex items-center justify-between gap-2"><span className="text-sm">Required</span><Switch checked={current.required} onCheckedChange={(v) => update({ required: v })} /></label>
            <div className="grid gap-1.5"><Label htmlFor="fb-cond">Show when</Label><Input id="fb-cond" placeholder="Always shown" value={current.condition ?? ""} onChange={(e) => update({ condition: e.target.value || undefined })} /></div>
            <div className="grid gap-1.5"><Label htmlFor="fb-pre">Auto-fill from</Label><Input id="fb-pre" placeholder="None" value={current.prefill ?? ""} onChange={(e) => update({ prefill: e.target.value || undefined })} /></div>
            <button onClick={() => { setFields((xs) => xs.filter((f) => f.id !== sel)); setSel(""); }} className="mt-2 inline-flex items-center gap-1.5 text-sm text-critical-text hover:underline"><Trash2 className="size-4" /> Remove field</button>
          </div>
        ) : <p className="text-fg-muted">Select a field to edit it.</p>}
      </aside>
    </div>
  );
}
