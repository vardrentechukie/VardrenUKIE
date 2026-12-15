import "server-only";
import { z } from "zod";
import {
  environmentFor, firstIncompleteStep, launchChecklist, normaliseProfile, onboardingSteps, recommendedApps, seedProfile, shiftHours, validateOnboardingStep,
  type OnboardingProfile, type OnboardingStep,
} from "@/domain/onboarding";
import { apps } from "@/config/suite/apps";
import type { Json } from "@/lib/supabase/database.types";
import { getLocalAuth } from "@/lib/local-auth/server";
import { dbOf } from "./chat";
import { audit, requireCapability, type Context } from "./context";
import { HttpError } from "./auth-session";
import { readSettings } from "./settings";
import { insertRecord } from "./suite";
import { emailConfigured } from "./email";

type Row = { profile: unknown; onboarding_step: OnboardingStep; completed_steps: string[]; onboarding_completed_at: string | null; revision: number };
type Applied = { clients?: Record<string, string>; shiftTemplates?: Record<string, string>; courses?: Record<string, string>; payRate?: string };

const fail = (error: { message: string } | null, message = "Setup could not be saved. Refresh and try again.") => { if (error) throw new HttpError(409, message); };
const stepSchema = z.enum(onboardingSteps);
const appIds = apps.map((app) => app.id);

async function load(ctx: Context): Promise<Row | null> {
  const { data, error } = await dbOf(ctx).from("organization_profiles").select("profile,onboarding_step,completed_steps,onboarding_completed_at,revision").eq("organization_id", ctx.organization.id).maybeSingle();
  if (error) throw new HttpError(503, "Company setup is not available yet. Ask your administrator to apply the latest database migration.", { code: "ONBOARDING_UNAVAILABLE" });
  return data as Row | null;
}

async function snapshot(ctx: Context) {
  const row = await load(ctx);
  const profile = row ? normaliseProfile(row.profile) : seedProfile({
    organizationName: ctx.organization.name, userName: ctx.officer.name, email: String(ctx.user.email ?? ""),
    sites: ctx.sites.map((site) => ({ id: site.id, name: site.name, code: site.code, address: site.address, jurisdiction: (site as { jurisdiction?: string }).jurisdiction })),
  });
  if (!profile.modules.apps.length) profile.modules.apps = recommendedApps(profile);
  return {
    profile, step: row?.onboarding_step ?? "company", completedSteps: row?.completed_steps ?? [], completedAt: row?.onboarding_completed_at ?? null, revision: row?.revision ?? 0,
    organization: { name: ctx.organization.name, slug: (ctx.organization as { slug?: string }).slug ?? "" },
    user: { name: ctx.officer.name, email: String(ctx.user.email ?? ""), twoFactorEnabled: Boolean(ctx.user.twoFactorEnabled) },
    apps: apps.map((app) => ({ id: app.id, name: app.name, group: app.group, description: app.description, locked: app.id === "admin" })),
    recommended: recommendedApps(profile),
  };
}

function options(ctx: Context) {
  return { appIds, ownEmail: String(ctx.user.email ?? ""), twoFactorEnabled: Boolean(ctx.user.twoFactorEnabled) };
}

/** Writes the profile with an optimistic revision check, creating the row the first time. */
async function write(ctx: Context, revision: number, values: { profile: OnboardingProfile & { applied?: Applied }; onboarding_step: OnboardingStep; completed_steps: string[]; onboarding_completed_at?: string | null }) {
  const db = dbOf(ctx);
  const payload = { ...values, profile: values.profile as unknown as Json, revision: revision + 1, updated_by: ctx.user.id, updated_at: new Date().toISOString() };
  if (revision === 0) {
    const { data: existing } = await db.from("organization_profiles").select("revision").eq("organization_id", ctx.organization.id).maybeSingle();
    if (existing) throw new HttpError(409, "Someone else saved this setup. Reload to see their changes.");
    const { error } = await db.from("organization_profiles").insert({ organization_id: ctx.organization.id, ...payload });
    fail(error);
  } else {
    const { data, error } = await db.from("organization_profiles").update(payload).eq("organization_id", ctx.organization.id).eq("revision", revision).select("revision").maybeSingle();
    fail(error);
    if (!data) throw new HttpError(409, "Someone else saved this setup. Reload to see their changes.");
  }
  return revision + 1;
}

/** Creates new sites and updates the ones that already exist, returning the list with database ids. */
async function saveSites(ctx: Context, profile: OnboardingProfile) {
  const db = dbOf(ctx);
  const environment = environmentFor(profile);
  const { data: existing, error } = await db.from("sites").select("id,code").eq("organization_id", ctx.organization.id);
  fail(error);
  const known = new Map<string, string>(((existing ?? []) as { id: string; code: string }[]).map((site) => [site.code, site.id]));
  for (const site of profile.sites.sites) {
    const code = site.code.trim().toUpperCase();
    const values = { name: site.name.trim(), code, client: site.client.trim(), address: [site.address.trim(), site.postcode.trim().toUpperCase()].filter(Boolean).join(", "), jurisdiction: site.jurisdiction, environment };
    const id = (site.id && [...known.values()].includes(site.id) ? site.id : known.get(code)) ?? null;
    if (id) {
      const { error: updateError } = await db.from("sites").update(values).eq("organization_id", ctx.organization.id).eq("id", id);
      fail(updateError, `The site ${values.name} could not be saved. Its code may already be in use.`);
      site.id = id;
    } else {
      const { data, error: insertError } = await db.from("sites").insert({ ...values, organization_id: ctx.organization.id, zones: ["General"] }).select("id").single();
      fail(insertError, `The site ${values.name} could not be added. Its code may already be in use.`);
      site.id = (data as { id: string }).id;
      await audit(ctx, "Site created", "site", site.id);
    }
    site.code = code;
  }
}

async function save(ctx: Context, raw: unknown) {
  const body = z.object({ revision: z.number().int().min(0), step: stepSchema, profile: z.record(z.string(), z.unknown()) }).parse(raw);
  if (JSON.stringify(body.profile).length > 200_000) throw new HttpError(413, "This setup is too large to save.");
  const row = await load(ctx);
  if ((row?.revision ?? 0) !== body.revision) throw new HttpError(409, "Someone else saved this setup. Reload to see their changes.");
  const stored = row ? (normaliseProfile(row.profile) as OnboardingProfile & { applied?: Applied }) : null;
  const profile = normaliseProfile(body.profile) as OnboardingProfile & { applied?: Applied };
  profile.applied = stored?.applied;
  const errors = body.step === "review" ? {} : validateOnboardingStep(body.step, profile, options(ctx));
  if (Object.keys(errors).length) throw new HttpError(400, "Check the highlighted fields.", { code: "ONBOARDING_INVALID", errors });
  if (body.step === "sites") await saveSites(ctx, profile);
  if (body.step === "company" && profile.company.tradingName.trim() !== ctx.organization.name) {
    const { error } = await dbOf(ctx).from("organizations").update({ name: profile.company.tradingName.trim() }).eq("id", ctx.organization.id);
    fail(error);
  }
  const completed = [...new Set([...(row?.completed_steps ?? []), body.step])].filter((step) => step !== "review");
  const next = onboardingSteps[Math.min(onboardingSteps.indexOf(body.step) + 1, onboardingSteps.length - 1)];
  const revision = await write(ctx, body.revision, { profile, onboarding_step: next, completed_steps: completed, onboarding_completed_at: row?.onboarding_completed_at ?? null });
  return { ...(await snapshot(ctx)), revision };
}

async function updateSettings(ctx: Context, profile: OnboardingProfile) {
  const current = await readSettings(ctx.organization.id);
  const chosen = new Set([...profile.modules.apps, "admin"]);
  const kept = current.settings.disabledApps.filter((item) => !item.startsWith("app:"));
  const settings = {
    ...current.settings,
    environment: environmentFor(profile) as typeof current.settings.environment,
    disabledApps: [...kept, ...appIds.filter((id) => !chosen.has(id)).map((id) => `app:${id}`)],
    security: { ...current.settings.security, requireMfa: profile.team.requireMfa && Boolean(ctx.user.twoFactorEnabled), sessionHours: profile.team.sessionHours },
  };
  const db = dbOf(ctx);
  const payload = { settings: settings as unknown as Json, revision: current.revision + 1, updated_by: ctx.user.id, updated_at: new Date().toISOString() };
  if (current.revision === 0) { const { error } = await db.from("organization_settings").insert({ organization_id: ctx.organization.id, ...payload }); fail(error); }
  else {
    const { data, error } = await db.from("organization_settings").update(payload).eq("organization_id", ctx.organization.id).eq("revision", current.revision).select("revision").maybeSingle();
    fail(error); if (!data) throw new HttpError(409, "Another administrator changed the settings. Try again.");
  }
}

/** Creates the starting records once. Safe to run again: anything already created is skipped. */
async function seedRecords(ctx: Context, profile: OnboardingProfile & { applied?: Applied }) {
  const applied: Applied = { clients: {}, shiftTemplates: {}, courses: {}, ...profile.applied };
  const on = new Set(profile.modules.apps);
  if (on.has("clients")) for (const client of profile.sites.clients) {
    const key = client.name.trim().toLowerCase();
    if (applied.clients![key]) continue;
    const row = await insertRecord(ctx, "clients", { employeeId: null, siteId: null, data: { name: client.name.trim(), industry: client.sector.trim() }, note: "Added during company setup" });
    applied.clients![key] = row.id;
  }
  if (on.has("workforce")) for (const pattern of profile.operations.shiftPatterns) {
    const key = pattern.name.trim().toLowerCase();
    if (applied.shiftTemplates![key]) continue;
    const row = await insertRecord(ctx, "shift-templates", { employeeId: null, siteId: null, data: { name: pattern.name.trim(), kind: pattern.kind, start: pattern.start, end: pattern.end, days: pattern.days, qualifications: [] }, note: `Added during company setup (${shiftHours(pattern.start, pattern.end)} hours)` });
    applied.shiftTemplates![key] = row.id;
  }
  if (on.has("compliance")) for (const course of profile.compliance.trainingCourses) {
    const key = course.toLowerCase();
    if (applied.courses![key]) continue;
    const row = await insertRecord(ctx, "training-courses", { employeeId: null, siteId: null, data: { title: course, delivery: "External", mandatory: true, validityMonths: course === "Annual refresher" ? 12 : 36 }, note: "Added during company setup" });
    applied.courses![key] = row.id;
  }
  if (on.has("payroll") && profile.operations.hourlyRate.trim() && !applied.payRate) {
    const row = await insertRecord(ctx, "pay-rates", { employeeId: null, siteId: null, data: { name: "Standard rate", scope: "Default", hourly: Number(profile.operations.hourlyRate), overtimeMultiplier: profile.operations.overtimeMultiplier, nightPremium: profile.operations.nightPremium.trim() ? Number(profile.operations.nightPremium) : null, from: new Date().toISOString().slice(0, 10) }, note: "Added during company setup" });
    applied.payRate = row.id;
  }
  profile.applied = applied;
}

async function complete(ctx: Context, raw: unknown) {
  const body = z.object({ revision: z.number().int().min(0) }).parse(raw);
  const row = await load(ctx);
  if (!row || row.revision !== body.revision) throw new HttpError(409, "Someone else saved this setup. Reload to see their changes.");
  const profile = normaliseProfile(row.profile) as OnboardingProfile & { applied?: Applied };
  profile.applied = (row.profile as { applied?: Applied }).applied;
  const missing = firstIncompleteStep(profile, options(ctx));
  if (missing) throw new HttpError(400, "Finish every section before launching.", { code: "ONBOARDING_INCOMPLETE", step: missing, errors: validateOnboardingStep(missing, profile, options(ctx)) });
  await updateSettings(ctx, profile);
  await seedRecords(ctx, profile);
  const completedAt = row.onboarding_completed_at ?? new Date().toISOString();
  const revision = await write(ctx, body.revision, { profile, onboarding_step: "review", completed_steps: onboardingSteps.filter((step) => step !== "review"), onboarding_completed_at: completedAt });
  await audit(ctx, "Company setup completed", "settings", ctx.organization.id);
  // Invitations are sent by the browser afterwards, so the administrator's PIN confirmation applies to them like any other invitation.
  const siteIds = new Map(profile.sites.sites.map((site) => [site.code.trim().toUpperCase(), site.id]));
  return { revision, completedAt, invites: profile.team.invites.map((invite) => ({ email: invite.email.trim().toLowerCase(), roleId: invite.roleId, siteIds: invite.siteCodes.map((code) => siteIds.get(code)).filter(Boolean) })) };
}

async function checklist(ctx: Context) {
  const db = dbOf(ctx);
  const row = await load(ctx).catch(() => null);
  const [{ count: members }, { count: invites }, settings, pin] = await Promise.all([
    db.from("organization_members").select("user_id", { count: "exact", head: true }).eq("organization_id", ctx.organization.id).eq("disabled", false),
    db.from("organization_invites").select("id", { count: "exact", head: true }).eq("organization_id", ctx.organization.id).is("accepted_at", null).is("revoked_at", null),
    readSettings(ctx.organization.id),
    getLocalAuth().then(({ database }) => database.get("SELECT 1 AS x FROM vardren_pins WHERE user_id=?", [ctx.user.id])).catch(() => undefined),
  ]);
  const status = {
    onboardingComplete: Boolean(row?.onboarding_completed_at), sites: ctx.sites.length, members: members ?? 0, invites: invites ?? 0, hasPin: Boolean(pin),
    twoFactor: Boolean(ctx.user.twoFactorEnabled), logo: Boolean(settings.settings.branding.logo), emailConfigured: emailConfigured(), requireMfa: settings.settings.security.requireMfa,
  };
  return { items: launchChecklist(status), progress: row ? row.completed_steps.length : 0, step: row?.onboarding_step ?? "company", started: Boolean(row) };
}

export async function onboardingAction(ctx: Context, action: string, input: unknown): Promise<unknown> {
  requireCapability(ctx, "admin");
  switch (action) {
    case "onboarding.get": return snapshot(ctx);
    case "onboarding.save": return save(ctx, input);
    case "onboarding.complete": return complete(ctx, input);
    case "onboarding.checklist": return checklist(ctx);
    default: throw new HttpError(400, "Unknown action.");
  }
}
