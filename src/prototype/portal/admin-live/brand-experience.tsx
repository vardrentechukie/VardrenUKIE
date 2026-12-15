"use client";
import * as React from "react";
import { Lock } from "lucide-react";
import { Input, Textarea } from "@/components/ui/input";
import { Field } from "@/components/ui/field";
import { Switch } from "@/components/ui/checkbox";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { toast } from "@/components/ui/toast";
import { chatCall, brandUpload } from "@/services/api";
import { Card } from "./provider";
import {
  brandConfigSchema, brandProblems, defaultBrand, defaultLabels, defaultTemplate, fontStacks, labelKeys, previewReference, referenceTemplateProblem,
  themeVariables, readableOn, contrast, type BrandConfig, type Entitlements, type LabelKey,
} from "@/domain/brand";
import { referencePrefixes } from "@/domain/codes";

type Version = { id: string; version: number; status: "draft" | "published" | "archived"; note: string | null; created_at: string; published_at: string | null };
type Format = { id: string; record_type: string; version: number; template: string; sequence_length: number; org_code: string | null; active: boolean; created_at: string };
type Asset = { id: string; kind: string; url: string; width: number; height: number };
type Admin = {
  plan: string; entitlements: Entitlements; draft: { config: BrandConfig } | null; published: { config: BrandConfig; version: number } | null;
  history: Version[]; audit: { action: string; at: string }[]; formats: Format[]; assets: Asset[];
};
const select = "h-10 w-full rounded-md border border-border bg-surface px-2 text-sm disabled:opacity-60";

function Locked({ allowed, children, what }: { allowed: boolean; children: React.ReactNode; what: string }) {
  if (allowed) return <>{children}</>;
  return <div className="grid gap-2 opacity-70" aria-disabled="true"><div className="pointer-events-none select-none" inert>{children}</div><p className="flex items-center gap-1.5 text-xs text-fg-muted"><Lock className="size-3" />{what} is not included in your plan.</p></div>;
}

/** A scaled sample of the app using only the draft's colour variables, so what you see is what the theme tokens will produce. */
function Preview({ config, mode, view, logos }: { config: BrandConfig; mode: "light" | "dark"; view: "desktop" | "mobile" | "admin"; logos: Record<string, string> }) {
  const vars = themeVariables(config, mode);
  const surface = mode === "dark" ? "#19191D" : "#FFFFFF", fg = mode === "dark" ? "#F2F2F5" : "#19191D";
  const name = config.appName || "Vardren";
  const logo = mode === "dark" ? logos.dark || logos.light : logos.light;
  const style = { ...vars, background: surface, color: fg, fontFamily: fontStacks[config.font].css } as React.CSSProperties;
  const brandMark = logo ? <img src={logo} alt="" style={{ height: 20, width: "auto" }} /> : <span className="text-sm font-semibold">{name}</span>;
  return (
    <div className="overflow-hidden rounded-lg border border-border" style={style} aria-label={`${view} preview`}>
      <div className="flex items-center justify-between px-3 py-2" style={{ background: vars["--primary"], color: vars["--primary-foreground"] }}>
        <span className="text-sm font-semibold">{name}</span><span className="text-xs opacity-90">{view === "mobile" ? "Menu" : view === "admin" ? "Administration" : "Control room"}</span>
      </div>
      <div className={view === "mobile" ? "mx-auto grid max-w-[260px] gap-2 p-3" : "grid gap-2 p-3"}>
        <div className="flex items-center gap-2">{brandMark}</div>
        <div className="rounded-md p-2 text-xs" style={{ background: vars["--primary-subtle"], color: vars["--primary-subtle-foreground"] }}>{config.tagline || "Operational software for your security team"}</div>
        <div className="flex flex-wrap gap-2">
          <button type="button" className="rounded-md px-3 py-1.5 text-xs font-medium" style={{ background: vars["--primary"], color: vars["--primary-foreground"] }}>Primary action</button>
          <button type="button" className="rounded-md border px-3 py-1.5 text-xs" style={{ borderColor: vars["--primary"], color: vars["--primary"] }}>Secondary</button>
          <span className="rounded-md px-2 py-1 text-xs font-medium" style={{ background: "#B42318", color: "#fff" }}>Critical (fixed colour)</span>
          <span className="rounded-md px-2 py-1 text-xs font-medium" style={{ background: "#067647", color: "#fff" }}>Resolved (fixed colour)</span>
        </div>
        <p className="text-2xs opacity-70">Status and emergency colours are set by Vardren and cannot be changed by a brand.</p>
      </div>
    </div>
  );
}

export function BrandExperience() {
  const [data, setData] = React.useState<Admin | null>(null);
  const [config, setConfig] = React.useState<BrandConfig>(defaultBrand);
  const [dirty, setDirty] = React.useState(false);
  const [busy, setBusy] = React.useState(false);
  const [mode, setMode] = React.useState<"light" | "dark">("light");
  const [view, setView] = React.useState<"desktop" | "mobile" | "admin">("desktop");
  const [error, setError] = React.useState("");
  const load = React.useCallback(async () => {
    try {
      const result = await chatCall<Admin>("brand.admin");
      setData(result); setError("");
      setConfig(brandConfigSchema.parse((result.draft ?? result.published)?.config ?? defaultBrand)); setDirty(false);
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Brand settings could not be loaded."); }
  }, []);
  // eslint-disable-next-line react-hooks/set-state-in-effect -- loads server data when the screen opens; the loading flag is set before the request
  React.useEffect(() => { void load(); }, [load]);
  const set = (change: (value: BrandConfig) => BrandConfig) => { setConfig((value) => change(structuredClone(value))); setDirty(true); };
  const run = async (task: () => Promise<void>, failure: string) => { setBusy(true); try { await task(); } catch (cause) { toast({ tone: "critical", title: failure, description: cause instanceof Error ? cause.message : "Retry." }); } finally { setBusy(false); } };

  if (error) return <p role="alert" className="text-sm text-critical">{error}</p>;
  if (!data) return <p className="text-sm text-fg-muted">Loading brand settings…</p>;
  const e = data.entitlements;
  const problems = brandProblems(config);
  const assetUrls = Object.fromEntries(data.assets.map((asset) => [asset.id, asset.url]));
  const logoUrls = { light: assetUrls[config.logos.light] ?? "", dark: assetUrls[config.logos.dark] ?? "" };
  const draftSaved = !!data.draft && !dirty;

  const save = () => run(async () => {
    const result = await chatCall<{ removed: string[]; problems: string[] }>("brand.saveDraft", { config });
    if (result.removed.length) toast({ tone: "warning", title: "Some settings are not in your plan", description: "Left out: " + result.removed.join(", ") + "." });
    else toast({ tone: "success", title: "Draft saved" });
    await load();
  }, "Draft not saved");
  const publish = () => run(async () => { const result = await chatCall<{ version: number }>("brand.publish"); toast({ tone: "success", title: `Version ${result.version} is live`, description: "Everyone in your organisation sees it the next time the app refreshes." }); await load(); }, "Not published");
  const discard = () => run(async () => { await chatCall("brand.discardDraft"); await load(); }, "Draft not discarded");
  const rollback = (id: string) => run(async () => { const result = await chatCall<{ version: number }>("brand.rollback", { id }); toast({ tone: "success", title: `Restored as version ${result.version}` }); await load(); }, "Not restored");
  const upload = (kind: "logo-light" | "logo-dark" | "icon" | "favicon", slot: keyof BrandConfig["logos"]) => (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0]; event.target.value = "";
    if (!file) return;
    void run(async () => { const asset = await brandUpload(file, kind); setData((value) => value && { ...value, assets: [{ id: asset.id, kind, url: asset.url, width: asset.width, height: asset.height }, ...value.assets] }); set((value) => { value.logos[slot] = asset.id; return value; }); }, "Logo not uploaded");
  };
  const colourField = (label: string, key: "primary" | "primaryDark" | "secondary" | "accent", locked: boolean, hint?: string) => (
    <Field label={label} hint={hint}>
      <div className="flex items-center gap-2">
        <Input type="color" className="h-10 w-14 p-1" disabled={locked} value={config.colours[key] || "#635BDF"} onChange={(event) => set((value) => { value.colours[key] = event.target.value.toUpperCase(); return value; })} />
        <Input value={config.colours[key]} disabled={locked} placeholder="Not set" maxLength={7} onChange={(event) => set((value) => { value.colours[key] = event.target.value; return value; })} />
        {config.colours[key] && !locked && key !== "primary" && <Button size="sm" variant="ghost" onClick={() => set((value) => { value.colours[key] = ""; return value; })}>Clear</Button>}
      </div>
    </Field>
  );
  const logoField = (label: string, kind: "logo-light" | "logo-dark" | "icon" | "favicon", slot: keyof BrandConfig["logos"]) => (
    <Field label={label} hint="PNG, JPEG or WebP, up to 300 KB. SVG is not accepted.">
      <div className="flex items-center gap-3">
        {assetUrls[config.logos[slot]] ? <img src={assetUrls[config.logos[slot]]} alt="" className="h-10 max-w-32 rounded border border-border bg-white object-contain p-1" /> : <span className="grid h-10 w-24 place-items-center rounded border border-dashed border-border text-2xs text-fg-muted">None</span>}
        <Input type="file" accept="image/png,image/jpeg,image/webp" onChange={upload(kind, slot)} disabled={busy} />
        {config.logos[slot] && <Button size="sm" variant="ghost" onClick={() => set((value) => { value.logos[slot] = ""; return value; })}>Remove</Button>}
      </div>
    </Field>
  );

  return (
    <div className="grid gap-5">
      <div className="flex flex-wrap items-center gap-2 text-sm">
        <Badge tone={data.published ? "success" : "neutral"}>{data.published ? `Live: version ${data.published.version}` : "Nothing published yet"}</Badge>
        {data.draft && <Badge tone="warning">{dirty ? "Unsaved changes" : "Draft saved"}</Badge>}
        <Badge tone="neutral">Plan: {data.plan}</Badge>
        <p className="text-xs text-fg-muted">Branding changes how Vardren looks and reads. It never changes who can see records, and it never changes evidence, audit trails or status colours.</p>
      </div>

      <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_380px]">
        <Tabs defaultValue="identity" className="grid min-w-0 content-start gap-4">
          <TabsList>
            {[["identity", "Identity"], ["appearance", "Appearance"], ["signin", "Sign-in"], ["comms", "Emails and support"], ["documents", "Documents"], ["terms", "Terminology"], ["references", "References"], ["clients", "Client portal"], ["publish", "Publish and history"]].map(([id, label]) => <TabsTrigger key={id} value={id}>{label}</TabsTrigger>)}
          </TabsList>

          <TabsContent value="identity" className="grid gap-4">
            <Card title="Application identity" sub="The name and logos people see across the app, the PIN screen and the browser tab.">
              <Locked allowed={e.appName} what="A custom application name">
                <Field label="Application name" hint="Leave empty to show Vardren."><Input value={config.appName} maxLength={40} onChange={(event) => set((value) => { value.appName = event.target.value; return value; })} /></Field>
                <Field label="Tagline"><Input value={config.tagline} maxLength={120} onChange={(event) => set((value) => { value.tagline = event.target.value; return value; })} /></Field>
              </Locked>
              {logoField("Logo for light backgrounds", "logo-light", "light")}
              {logoField("Logo for dark backgrounds", "logo-dark", "dark")}
              {logoField("App icon", "icon", "icon")}
              {logoField("Browser tab icon", "favicon", "favicon")}
              <Locked allowed={e.removeVardrenBranding} what="Removing “Powered by Vardren”">
                <label className="flex items-center justify-between gap-3 text-sm">Show “Powered by Vardren”<Switch checked={config.showPoweredByVardren} onCheckedChange={(enabled) => set((value) => { value.showPoweredByVardren = enabled; return value; })} /></label>
              </Locked>
            </Card>
          </TabsContent>

          <TabsContent value="appearance" className="grid gap-4">
            <Card title="Colours and typography" sub="Hover, tint and text colours are worked out for you so text always stays readable. Warning, critical and success colours are fixed by Vardren.">
              {colourField("Primary colour", "primary", false, "Buttons, links and highlights.")}
              <Locked allowed={e.colours === "full"} what="Dark-mode, secondary and accent colours">
                {colourField("Primary colour in dark mode", "primaryDark", e.colours !== "full", "Optional. A lighter shade that stays visible on dark backgrounds.")}
                {colourField("Secondary colour", "secondary", e.colours !== "full")}
                {colourField("Accent colour", "accent", e.colours !== "full")}
              </Locked>
              <Locked allowed={e.font} what="Custom typography">
                <Field label="Typeface"><select className={select} value={config.font} onChange={(event) => set((value) => { value.font = event.target.value as BrandConfig["font"]; return value; })}>{Object.entries(fontStacks).map(([key, item]) => <option key={key} value={key}>{item.label}</option>)}</select></Field>
              </Locked>
              <p className="text-xs text-fg-muted">Contrast on white: {contrast(config.colours.primary, "#FFFFFF").toFixed(1)}:1 · text on the brand colour will be {readableOn(config.colours.primary) === "#FFFFFF" ? "white" : "dark"}.</p>
              {problems.map((problem) => <p key={problem} role="alert" className="text-sm text-critical">{problem}</p>)}
            </Card>
          </TabsContent>

          <TabsContent value="signin" className="grid gap-4">
            <Card title="Sign-in and PIN screens" sub="Shown before anyone has signed in, so keep it to wording you are happy to show publicly.">
              <Locked allowed={e.login} what="Sign-in branding">
                <Field label="Headline"><Input value={config.login.headline} maxLength={80} onChange={(event) => set((value) => { value.login.headline = event.target.value; return value; })} /></Field>
                <Field label="Message"><Textarea value={config.login.message} maxLength={300} onChange={(event) => set((value) => { value.login.message = event.target.value; return value; })} /></Field>
                <Field label="PIN screen message"><Input value={config.login.pinMessage} maxLength={120} onChange={(event) => set((value) => { value.login.pinMessage = event.target.value; return value; })} /></Field>
              </Locked>
            </Card>
          </TabsContent>

          <TabsContent value="comms" className="grid gap-4">
            <Card title="Emails" sub="Applied to invitations and notification emails sent for your organisation.">
              <Locked allowed={e.emails} what="Email branding">
                <Field label="Sender name"><Input value={config.emails.fromName} maxLength={60} onChange={(event) => set((value) => { value.emails.fromName = event.target.value; return value; })} /></Field>
                <Field label="Signature"><Textarea value={config.emails.signature} maxLength={300} onChange={(event) => set((value) => { value.emails.signature = event.target.value; return value; })} /></Field>
                <Field label="Footer"><Textarea value={config.emails.footer} maxLength={300} onChange={(event) => set((value) => { value.emails.footer = event.target.value; return value; })} /></Field>
              </Locked>
            </Card>
            <Card title="Support and legal links">
              <Locked allowed={e.support} what="Support and legal details">
                <Field label="Support email"><Input type="email" value={config.support.email} onChange={(event) => set((value) => { value.support.email = event.target.value; return value; })} /></Field>
                <Field label="Support phone"><Input value={config.support.phone} maxLength={40} onChange={(event) => set((value) => { value.support.phone = event.target.value; return value; })} /></Field>
                <Field label="Support hours"><Input value={config.support.hours} maxLength={120} onChange={(event) => set((value) => { value.support.hours = event.target.value; return value; })} /></Field>
                <Field label="Support website" hint="https only"><Input value={config.support.url} onChange={(event) => set((value) => { value.support.url = event.target.value; return value; })} /></Field>
                <Field label="Privacy policy link" hint="https only"><Input value={config.legal.privacyUrl} onChange={(event) => set((value) => { value.legal.privacyUrl = event.target.value; return value; })} /></Field>
                <Field label="Terms link" hint="https only"><Input value={config.legal.termsUrl} onChange={(event) => set((value) => { value.legal.termsUrl = event.target.value; return value; })} /></Field>
              </Locked>
            </Card>
          </TabsContent>

          <TabsContent value="documents" className="grid gap-4">
            <Card title="Generated documents and reports" sub="Header and footer text added to PDFs and exports. The record itself, its hashes and its audit history are never altered by branding.">
              <Locked allowed={e.documents} what="Document branding">
                <Field label="Header text"><Input value={config.documents.headerText} maxLength={120} onChange={(event) => set((value) => { value.documents.headerText = event.target.value; return value; })} /></Field>
                <Field label="Footer text"><Input value={config.documents.footerText} maxLength={200} onChange={(event) => set((value) => { value.documents.footerText = event.target.value; return value; })} /></Field>
                <Field label="Confidentiality notice"><Input value={config.documents.confidentiality} maxLength={200} onChange={(event) => set((value) => { value.documents.confidentiality = event.target.value; return value; })} /></Field>
              </Locked>
            </Card>
          </TabsContent>

          <TabsContent value="terms" className="grid gap-4">
            <Card title="Navigation and module names" sub="Renames menu items and screen titles. Records, exports and legal wording keep their standard names so they stay comparable across organisations.">
              <Locked allowed={e.labels} what="Custom terminology">
                <div className="grid gap-3 sm:grid-cols-2">
                  {labelKeys.map((key: LabelKey) => <Field key={key} label={defaultLabels[key]}><Input value={config.labels[key] ?? ""} placeholder={defaultLabels[key]} maxLength={40} onChange={(event) => set((value) => { if (event.target.value) value.labels[key] = event.target.value; else delete value.labels[key]; return value; })} /></Field>)}
                </div>
              </Locked>
            </Card>
          </TabsContent>

          <TabsContent value="references" className="grid gap-4">
            <ReferenceDesigner data={data} entitled={e.referenceFormats} onChanged={load} />
          </TabsContent>

          <TabsContent value="clients" className="grid gap-4">
            <Card title="Client portal" sub="What your clients see on their message link. Staff names are never shown there, whatever the branding.">
              <Locked allowed={e.clientBranding} what="Client portal branding">
                <Field label="Portal name"><Input value={config.client.name} maxLength={60} onChange={(event) => set((value) => { value.client.name = event.target.value; return value; })} /></Field>
                <Field label="Welcome message"><Textarea value={config.client.message} maxLength={300} onChange={(event) => set((value) => { value.client.message = event.target.value; return value; })} /></Field>
                <Field label="Portal colour" hint="Leave empty to use the primary colour.">
                  <div className="flex items-center gap-2"><Input type="color" className="h-10 w-14 p-1" value={config.client.primary || config.colours.primary} onChange={(event) => set((value) => { value.client.primary = event.target.value.toUpperCase(); return value; })} />{config.client.primary && <Button size="sm" variant="ghost" onClick={() => set((value) => { value.client.primary = ""; return value; })}>Use primary</Button>}</div>
                </Field>
              </Locked>
            </Card>
          </TabsContent>

          <TabsContent value="publish" className="grid gap-4">
            <Card title="Publish" sub="Saving keeps a private draft. Publishing makes it live for everyone in your organisation and asks you to confirm with your PIN.">
              <div className="flex flex-wrap gap-2">
                <Button onClick={save} disabled={busy || !dirty}>Save draft</Button>
                <Button variant="secondary" onClick={publish} disabled={busy || !draftSaved || problems.length > 0}>Publish draft</Button>
                {data.draft && <Button variant="ghost" onClick={discard} disabled={busy}>Discard draft</Button>}
              </div>
              {!draftSaved && <p className="text-xs text-fg-muted">Save your changes before publishing.</p>}
              {problems.length > 0 && <p className="text-xs text-critical">Fix the colour problems on the Appearance tab before publishing.</p>}
            </Card>
            <Card title="Version history" sub="Every published version is kept. Restoring makes a new version from an older one.">
              <ul className="grid gap-2 text-sm">
                {data.history.map((version) => (
                  <li key={version.id} className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-border p-2">
                    <span>Version {version.version} · {version.status}{version.note ? ` · ${version.note}` : ""} · {new Date(version.published_at ?? version.created_at).toLocaleString("en-GB")}</span>
                    {(version.status === "archived") && <Button size="sm" variant="secondary" disabled={busy} onClick={() => rollback(version.id)}>Restore</Button>}
                  </li>
                ))}
                {!data.history.length && <li className="text-fg-muted">No versions yet.</li>}
              </ul>
            </Card>
            <Card title="Recent branding activity">
              <ul className="grid gap-1 text-xs text-fg-secondary">{data.audit.map((entry, index) => <li key={index}>{new Date(entry.at).toLocaleString("en-GB")} · {entry.action}</li>)}{!data.audit.length && <li>Nothing yet.</li>}</ul>
            </Card>
          </TabsContent>
        </Tabs>

        <aside className="grid content-start gap-3 xl:sticky xl:top-4" aria-label="Live preview">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-sm font-semibold">Live preview</h2>
            <div className="flex gap-1">
              {(["desktop", "mobile", "admin"] as const).map((item) => <Button key={item} size="sm" variant={view === item ? "primary" : "secondary"} onClick={() => setView(item)}>{item}</Button>)}
              <Button size="sm" variant="secondary" onClick={() => setMode(mode === "light" ? "dark" : "light")}>{mode === "light" ? "Dark" : "Light"}</Button>
            </div>
          </div>
          <Preview config={config} mode={mode} view={view} logos={logoUrls} />
          <p className="text-xs text-fg-muted">A simplified preview of the colours, name and typeface. Open the app after publishing to check the real screens.</p>
        </aside>
      </div>
    </div>
  );
}

function ReferenceDesigner({ data, entitled, onChanged }: { data: Admin; entitled: boolean; onChanged: () => Promise<void> }) {
  const [type, setType] = React.useState("*");
  const active = data.formats.find((format) => format.record_type === type && format.active) ?? data.formats.find((format) => format.record_type === "*" && format.active);
  const [template, setTemplate] = React.useState(active?.template ?? defaultTemplate);
  const [length, setLength] = React.useState(active?.sequence_length ?? 6);
  const [orgCode, setOrgCode] = React.useState(active?.org_code ?? "");
  const [busy, setBusy] = React.useState(false);
  // eslint-disable-next-line react-hooks/set-state-in-effect -- loads the selected reference format into the editor
  React.useEffect(() => { setTemplate(active?.template ?? defaultTemplate); setLength(active?.sequence_length ?? 6); setOrgCode(active?.org_code ?? ""); }, [active?.id]);
  const problem = referenceTemplateProblem(template);
  const example = problem ? "" : previewReference(template, length, { type: type === "*" ? "INC" : type, org: orgCode || "ACME", site: "HQ", year: new Date().getFullYear(), sequence: 142 });
  const act = async (action: string, input: unknown, done: string) => { setBusy(true); try { await chatCall(action, input); toast({ tone: "success", title: done }); await onChanged(); } catch (cause) { toast({ tone: "critical", title: "Not saved", description: cause instanceof Error ? cause.message : "Retry." }); } finally { setBusy(false); } };
  return (
    <>
      <Card title="Reference numbers" sub="Applies to new records only. Every reference already issued keeps its number for ever, and the counter can never repeat or go backwards.">
        <Locked allowed={entitled} what="Custom reference formats">
          <Field label="Applies to"><select className={select} value={type} onChange={(event) => setType(event.target.value)}><option value="*">All record types</option>{referencePrefixes.map((prefix) => <option key={prefix.code} value={prefix.code}>{prefix.code} · {prefix.label}</option>)}</select></Field>
          <Field label="Format" hint="Use {TYPE}, {ORG}, {SITE}, {YEAR} and {SEQ}. {TYPE} and {SEQ} are required."><Input value={template} maxLength={60} onChange={(event) => setTemplate(event.target.value)} /></Field>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Counter length"><Input type="number" min={4} max={9} value={length} onChange={(event) => setLength(Math.min(9, Math.max(4, Number(event.target.value) || 6)))} /></Field>
            <Field label="Organisation code" hint="2 to 6 capital letters or numbers. Empty uses the default."><Input value={orgCode} maxLength={6} onChange={(event) => setOrgCode(event.target.value.toUpperCase())} /></Field>
          </div>
          {problem ? <p role="alert" className="text-sm text-critical">{problem}</p> : <p className="text-sm">Next reference will look like <code className="rounded bg-neutral-subtle px-1.5 py-0.5">{example}</code></p>}
          {!template.includes("{YEAR}") && <p className="text-xs text-fg-muted">Without {"{YEAR}"} the counter runs on for ever instead of restarting each year.</p>}
          <div className="flex gap-2">
            <Button disabled={busy || !!problem} onClick={() => act("brand.saveReferenceFormat", { recordType: type, template, sequenceLength: length, orgCode }, "Reference format saved")}>Save format</Button>
            {active && <Button variant="secondary" disabled={busy} onClick={() => act("brand.resetReferenceFormat", { recordType: type }, "Back to the standard format")}>Use the standard format</Button>}
          </div>
        </Locked>
      </Card>
      <Card title="Format history">
        <ul className="grid gap-1 text-xs text-fg-secondary">{data.formats.map((format) => <li key={format.id}>{format.record_type === "*" ? "All types" : format.record_type} · v{format.version} · <code>{format.template}</code> · {format.active ? "in use" : "retired"} · {new Date(format.created_at).toLocaleDateString("en-GB")}</li>)}{!data.formats.length && <li>The standard format is in use: {defaultTemplate}.</li>}</ul>
      </Card>
    </>
  );
}
