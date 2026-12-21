"use client";
import * as React from "react";
import { ArrowDown, ArrowUp, Copy, Download, Plus, Trash2 } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Banner } from "@/components/ui/banner";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { EmptyState } from "@/components/patterns/states";
import { toast } from "@/components/ui/toast";
import { fields, fieldByKey, type Template } from "@/domain/export-template";
import { suite, SuiteError, useLoad } from "./client";
import { Page, Panel } from "./collection-view";
import { gbp } from "./pay-runs";

export type LayoutRow = { id: string; name: string; description: string; builtIn: boolean; definition: Template };
type Layouts = { templates: LayoutRow[]; canEdit: boolean; canSeeSensitive: boolean };
const failure = (error: unknown) => (error instanceof Error ? error.message : "That could not be completed.");
const select = "h-11 w-full rounded-xl border border-border-strong bg-surface-raised px-3 text-md text-fg sm:h-9";
const formatsFor = (kind: string) => (kind === "money" ? [["pounds", "Pounds (12.34)"], ["pence", "Pence (1234)"]] : kind === "hours" ? [["decimal", "Decimal hours (7.33)"], ["minutes", "Minutes (440)"], ["hhmm", "Hours and minutes (7:20)"]] : kind === "date" ? [["iso", "2026-12-31"], ["uk", "31/12/2026"]] : []);

/** Saves a copy of a file the browser can download. */
export function saveCsv(filename: string, csv: string) {
  const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
  const link = document.createElement("a"); link.href = url; link.download = filename; link.click(); URL.revokeObjectURL(url);
}

export function ExportLayouts() {
  const { data, error, loading, reload } = useLoad<Layouts>(() => suite("payroll.templates"), "layouts");
  const [editing, setEditing] = React.useState<{ id?: string; definition: Template } | null>(null);
  if (editing) return <LayoutEditor initial={editing} canSeeSensitive={data?.canSeeSensitive ?? false} done={(changed) => { setEditing(null); if (changed) reload(); }} />;
  return (
    <Page title="Export layouts" sub="A layout decides which columns a pay run export has, in what order, under which headings. Make one for each payroll provider you send figures to. Vardren's own layouts are generic and do not claim to match any provider's import format: check yours against your provider's instructions."
      actions={data?.canEdit ? <Button onClick={() => setEditing({ definition: { name: "", rows: "employee", delimiter: ",", header: true, quoteAll: false, lineEnding: "crlf", bom: false, columns: [{ header: "Employee number", field: "employeeNumber" }] } })}><Plus /> New layout</Button> : undefined}>
      {error ? <EmptyState title="Layouts could not be loaded" body={error} /> : loading && !data ? <p className="text-sm text-fg-muted">Loading…</p> :
        <div className="grid gap-3">{data?.templates.map((t) => (
          <div key={t.id} className="flex flex-wrap items-center justify-between gap-3 rounded-[28px] bg-surface-raised shadow-xs p-4">
            <div className="min-w-0"><div className="flex items-center gap-2 font-medium">{t.name}{t.builtIn && <Badge tone="outline">Built in</Badge>}</div><p className="text-sm text-fg-secondary">{t.builtIn ? t.description : `${t.definition.columns.length} columns, ${t.definition.rows === "employee" ? "one row per employee" : "one row per pay element"}`}</p></div>
            {data.canEdit && <div className="flex gap-2">
              <Button variant="secondary" size="sm" onClick={() => setEditing({ definition: { ...t.definition, name: t.builtIn ? `${t.name} copy` : t.name }, id: t.builtIn ? undefined : t.id })}>{t.builtIn ? <><Copy /> Copy and edit</> : "Edit"}</Button>
              {!t.builtIn && <Button variant="critical-outline" size="sm" aria-label={`Delete ${t.name}`} onClick={async () => { try { await suite("payroll.deleteTemplate", { id: t.id }); toast({ tone: "success", title: "Layout deleted" }); reload(); } catch (e) { toast({ tone: "critical", title: "Not deleted", description: failure(e) }); } }}><Trash2 /></Button>}
            </div>}
          </div>))}</div>}
    </Page>
  );
}

function LayoutEditor({ initial, canSeeSensitive, done }: { initial: { id?: string; definition: Template }; canSeeSensitive: boolean; done: (changed: boolean) => void }) {
  const [t, setT] = React.useState<Template>(initial.definition);
  const [busy, setBusy] = React.useState(false);
  const [problem, setProblem] = React.useState("");
  const choices = fields.filter((f) => t.rows === "element" || f.scope === "employee");
  const patch = (index: number, change: Partial<Template["columns"][number]>) => setT({ ...t, columns: t.columns.map((c, i) => (i === index ? { ...c, ...change } : c)) });
  const move = (index: number, by: number) => { const next = [...t.columns]; const [item] = next.splice(index, 1); next.splice(index + by, 0, item); setT({ ...t, columns: next }); };
  const save = async () => {
    setBusy(true); setProblem("");
    try { await suite("payroll.saveTemplate", { id: initial.id, definition: t }); toast({ tone: "success", title: "Layout saved" }); done(true); }
    catch (e) { setProblem(e instanceof SuiteError ? e.message : failure(e)); } finally { setBusy(false); }
  };
  const preview = t.header ? t.columns.map((c) => c.header).join(t.delimiter === "\t" ? "⇥" : t.delimiter) : "";
  return (
    <Page title={initial.id ? "Edit layout" : "New layout"} actions={<Button variant="secondary" size="sm" onClick={() => done(false)}>Cancel</Button>}>
      {problem && <Banner tone="critical">{problem}</Banner>}
      <Panel title="Layout">
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Name" htmlFor="lay-name" required><Input id="lay-name" maxLength={80} value={t.name} onChange={(e) => setT({ ...t, name: e.target.value })} /></Field>
          <Field label="Each row is" htmlFor="lay-rows"><select id="lay-rows" className={select} value={t.rows} onChange={(e) => setT({ ...t, rows: e.target.value as Template["rows"], columns: e.target.value === "employee" ? t.columns.filter((c) => !c.field || fieldByKey.get(c.field)?.scope === "employee") : t.columns })}><option value="employee">One employee</option><option value="element">One pay element of one employee</option></select></Field>
          <Field label="Separator" htmlFor="lay-delim"><select id="lay-delim" className={select} value={t.delimiter} onChange={(e) => setT({ ...t, delimiter: e.target.value as Template["delimiter"] })}><option value=",">Comma</option><option value=";">Semicolon</option><option value={"\t"}>Tab</option></select></Field>
          <Field label="Line endings" htmlFor="lay-eol"><select id="lay-eol" className={select} value={t.lineEnding} onChange={(e) => setT({ ...t, lineEnding: e.target.value as Template["lineEnding"] })}><option value="crlf">Windows (CRLF)</option><option value="lf">Unix (LF)</option></select></Field>
        </div>
        <div className="flex flex-wrap gap-4 text-sm">
          {([["header", "Heading row"], ["quoteAll", "Put every value in quotes"], ["bom", "Byte order mark (helps Excel show accents)"]] as const).map(([key, label]) => <label key={key} className="flex items-center gap-2"><input type="checkbox" checked={t[key]} onChange={(e) => setT({ ...t, [key]: e.target.checked })} />{label}</label>)}
        </div>
      </Panel>
      <Panel title="Columns" action={<Button size="sm" variant="secondary" onClick={() => setT({ ...t, columns: [...t.columns, { header: "", field: "employeeNumber" }] })}><Plus /> Add column</Button>}>
        <ol className="grid gap-3">{t.columns.map((c, i) => {
          const def = c.field ? fieldByKey.get(c.field) : undefined;
          const formats = def ? formatsFor(def.kind) : [];
          return (
            <li key={i} className="grid gap-2 rounded-lg border border-border p-3 sm:grid-cols-[1fr_1fr_1fr_auto] sm:items-end">
              <Field label={`Heading ${i + 1}`} htmlFor={`col-h-${i}`}><Input id={`col-h-${i}`} maxLength={60} value={c.header} onChange={(e) => patch(i, { header: e.target.value })} /></Field>
              <Field label="Value" htmlFor={`col-f-${i}`}><select id={`col-f-${i}`} className={select} value={c.field ?? ""} onChange={(e) => patch(i, e.target.value ? { field: e.target.value, format: undefined, literal: undefined } : { field: null, literal: "", format: undefined })}>
                {choices.filter((f) => !f.sensitive || canSeeSensitive).map((f) => <option key={f.key} value={f.key}>{f.label}{f.sensitive ? " (sensitive)" : ""}</option>)}<option value="">A fixed value</option></select></Field>
              {c.field === null ? <Field label="Fixed value" htmlFor={`col-l-${i}`}><Input id={`col-l-${i}`} maxLength={80} value={c.literal ?? ""} onChange={(e) => patch(i, { literal: e.target.value })} /></Field>
                : formats.length ? <Field label="Written as" htmlFor={`col-x-${i}`}><select id={`col-x-${i}`} className={select} value={c.format ?? formats[0][0]} onChange={(e) => patch(i, { format: e.target.value })}>{formats.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></Field> : <div />}
              <div className="flex gap-1"><Button variant="ghost" size="sm" aria-label="Move left" disabled={i === 0} onClick={() => move(i, -1)}><ArrowUp /></Button><Button variant="ghost" size="sm" aria-label="Move right" disabled={i === t.columns.length - 1} onClick={() => move(i, 1)}><ArrowDown /></Button><Button variant="ghost" size="sm" aria-label={`Remove column ${i + 1}`} disabled={t.columns.length === 1} onClick={() => setT({ ...t, columns: t.columns.filter((_, n) => n !== i) })}><Trash2 /></Button></div>
            </li>);
        })}</ol>
        {preview && <p className="rounded-md bg-surface-hover p-2 font-mono text-xs text-fg-secondary" aria-label="Heading row preview">{preview}</p>}
      </Panel>
      <div><Button loading={busy} disabled={t.name.trim().length < 2 || t.columns.some((c) => !c.header.trim())} onClick={save}>Save layout</Button></div>
    </Page>
  );
}

type Exported = { id: string; template: string; filename: string; rows: number; employees: number; grossPence: number; sha256: string; at: string };
/** Export panel on a pay run: choose a layout, download, and see every earlier export. */
export function RunExports({ runId, status, canExport }: { runId: string; status: "draft" | "approved" | "locked"; canExport: boolean }) {
  const layouts = useLoad<Layouts>(() => suite("payroll.templates"), "layouts");
  const past = useLoad<{ exports: Exported[] }>(() => suite("payroll.runExports", { runId }), `exports|${runId}`);
  const [choice, setChoice] = React.useState("builtin:generic-employee");
  const [busy, setBusy] = React.useState("");
  const run = async (name: string, action: () => Promise<{ filename: string; csv: string; rows: number }>) => {
    setBusy(name);
    try { const out = await action(); saveCsv(out.filename, out.csv); toast({ tone: "success", title: "Export ready", description: `${out.rows} rows in ${out.filename}` }); past.reload(); }
    catch (e) { toast({ tone: "critical", title: "Not exported", description: failure(e) }); } finally { setBusy(""); }
  };
  if (status === "draft") return <Panel title="Export"><p className="text-sm text-fg-secondary">Approve the pay run to export it.</p></Panel>;
  return (
    <Panel title="Export for your payroll provider">
      {canExport ? <div className="flex flex-wrap items-end gap-3">
        <Field label="Layout" htmlFor="exp-layout"><select id="exp-layout" className={`${select} min-w-64`} value={choice} onChange={(e) => setChoice(e.target.value)}>{(layouts.data?.templates ?? []).map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}</select></Field>
        <Button loading={busy === "new"} onClick={() => run("new", () => suite("payroll.runExport", { runId, templateId: choice }))}><Download /> Export CSV</Button>
      </div> : <p className="text-sm text-fg-secondary">Only people who can approve payroll can export it.</p>}
      {status === "approved" && <p className="text-xs text-fg-muted">Lock the pay run once your provider has the figures, so nothing can change afterwards.</p>}
      {past.data?.exports.length ? <ul className="grid gap-2 text-sm">{past.data.exports.map((x) => <li key={x.id} className="flex flex-wrap items-center justify-between gap-2 border-t border-border pt-2"><span>{x.template} · {x.employees} employees · {gbp(x.grossPence)} gross<span className="block text-xs text-fg-muted">{new Date(x.at).toLocaleString("en-GB", { dateStyle: "medium", timeStyle: "short" })} · fingerprint {x.sha256.slice(0, 12)}</span></span>{canExport && <Button variant="secondary" size="sm" loading={busy === x.id} onClick={() => run(x.id, () => suite("payroll.runExportFile", { exportId: x.id }))}>Download again</Button>}</li>)}</ul> : null}
    </Panel>
  );
}
