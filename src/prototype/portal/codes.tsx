"use client";
import * as React from "react";
import { Copy, Link2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { SearchField } from "@/components/ui/search-field";
import { toast } from "@/components/ui/toast";
import { codeLibraries, referencePrefixes, formatReference, organisationCode, parseReference } from "@/domain/codes";
import { services } from "@/services";
import { useVardren, D } from "../store";

/** Reference numbers, operational codes and record links: the shared language every module uses. */
export function CodesApp() {
  const s = useVardren();
  const [query, setQuery] = React.useState("");
  const [type, setType] = React.useState("INC");
  const [lookup, setLookup] = React.useState("");
  const [links, setLinks] = React.useState<{ from_reference: string; to_reference: string; relation: string }[] | null>(null);
  const org = organisationCode(D.ORG.name.split(" ")[0] || "VARDREN");
  const year = new Date().getFullYear();
  const example = formatReference(type, org, year, 142);
  const needle = query.trim().toLowerCase();
  const libraries = codeLibraries.map((library) => ({ ...library, rows: needle ? library.rows.filter((row) => `${row.code} ${row.label}`.toLowerCase().includes(needle)) : library.rows })).filter((library) => library.rows.length);
  const find = async () => {
    if (!parseReference(lookup.trim())) { toast({ tone: "warning", title: "Not a valid reference", description: "Use the format TYPE-ORG-YEAR-SEQUENCE, for example INC-OCS-2026-000142." }); return; }
    try { setLinks(await services.references.links(lookup.trim())); } catch (error) { toast({ tone: "critical", title: "Links could not be loaded", description: error instanceof Error ? error.message : "Retry." }); }
  };
  return (
    <div className="mx-auto grid max-w-[1400px] gap-5 p-3 sm:p-5 lg:p-6">
      <div><h1 className="text-[1.75rem] font-medium leading-tight tracking-[-0.03em] sm:text-[2rem]">References and codes</h1><p className="text-sm text-fg-secondary">The shared language used across every Vardren record, {s.role.name.toLowerCase()} view.</p></div>
      <div className="grid gap-4 lg:grid-cols-2">
        <section className="grid content-start gap-3 rounded-[28px] bg-surface-raised shadow-xs p-4 shadow-xs sm:p-5">
          <h2 className="text-base font-semibold">Reference format</h2>
          <p className="text-sm text-fg-secondary">Every record gets one permanent reference, allocated by the server: TYPE-ORG-YEAR-SEQUENCE. Sequences are per organisation, per type and reset each year. A reference is never reused and never grants access.</p>
          <label className="grid gap-1 text-sm font-medium">Record type
            <select value={type} onChange={(event) => setType(event.target.value)} className="h-11 rounded-md border border-border-strong bg-surface px-3 text-md sm:h-10 sm:text-sm">
              {referencePrefixes.map((prefix) => <option key={prefix.code} value={prefix.code}>{prefix.code} · {prefix.label}</option>)}
            </select>
          </label>
          <div className="flex items-center gap-2 rounded-lg bg-surface-sunken p-3">
            <code className="min-w-0 flex-1 truncate font-mono text-base font-semibold">{example}</code>
            <Button size="icon-sm" variant="ghost" aria-label="Copy example reference" onClick={() => { void navigator.clipboard?.writeText(example); toast({ title: "Copied", description: example }); }}><Copy /></Button>
          </div>
          <p className="text-xs text-fg-muted">Illustrative only. Real references are allocated by the server when a record is registered.</p>
        </section>
        <section className="grid content-start gap-3 rounded-[28px] bg-surface-raised shadow-xs p-4 shadow-xs sm:p-5">
          <h2 className="flex items-center gap-2 text-base font-semibold"><Link2 className="size-4" />Linked records</h2>
          <p className="text-sm text-fg-secondary">Look up a reference to see every record connected to it, such as the occurrence entry, evidence and dispatch task for one incident.</p>
          <div className="flex gap-2"><Input value={lookup} onChange={(event) => setLookup(event.target.value.toUpperCase())} placeholder="INC-OCS-2026-000142" aria-label="Vardren reference" onKeyDown={(event) => { if (event.key === "Enter") void find(); }} /><Button variant="secondary" onClick={() => void find()}>Find</Button></div>
          {links && (links.length === 0 ? <p className="text-sm text-fg-muted">No linked records yet.</p> : <ul className="grid gap-1.5">{links.map((link) => <li key={`${link.from_reference}${link.to_reference}${link.relation}`} className="rounded-md bg-surface-sunken px-3 py-2 font-mono text-xs">{link.from_reference} <span className="text-fg-muted">→ {link.relation} →</span> {link.to_reference}</li>)}</ul>)}
        </section>
      </div>
      <SearchField value={query} onValueChange={setQuery} placeholder="Search codes, for example CRM-001 or P1" aria-label="Search codes" className="max-w-xl" />
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {libraries.length === 0 && <p className="text-sm text-fg-muted">No codes match &ldquo;{query}&rdquo;.</p>}
        {libraries.map((library) => (
          <section key={library.id} className="grid content-start gap-2 rounded-[28px] bg-surface-raised shadow-xs p-4 shadow-xs">
            <h2 className="text-sm font-semibold">{library.title}</h2>
            {library.note && <p className="text-xs text-fg-muted">{library.note}</p>}
            <ul className="grid divide-y divide-border">{library.rows.map((row) => <li key={row.code} className="flex gap-3 py-1.5 text-sm"><code className="w-20 shrink-0 font-mono text-xs font-semibold text-primary">{row.code}</code><span className="min-w-0 text-fg-secondary">{row.label}</span></li>)}</ul>
          </section>
        ))}
      </div>
    </div>
  );
}
