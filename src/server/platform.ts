import "server-only";
import { z } from "zod";
import { createHash, randomBytes, randomInt } from "node:crypto";
import { database } from "./database";
import { HttpError, provisionIdentity, requireLocalUser } from "./auth-session";
import { isPlatformAdmin, platformAdminEmails, platformAdminUserIds } from "@/lib/local-auth/platform-admins";
import { requireStepUp } from "./secure-access";
import { isCompanyAddress } from "@/domain/tenant-address";
import { plans } from "@/domain/plans";
import { isSessionLocked } from "./secure-access";
import { resolveTheoConfig } from "@/domain/theo/config";
import { auditQuery, auditRange, likeTerm, AUDIT_PAGE_SIZE } from "@/domain/platform/audit-query";
import { actionPermission, guardAdminChange, mayRun, platformRoles, type PlatformRole } from "@/domain/platform/roles";
import { announcementSeverities, announcementStatus, cleanAnnouncementText } from "@/domain/platform/announcements";
import { jobHealth, knownJobs } from "@/domain/platform/jobs";
import { poundsToMicros } from "@/domain/theo/org-limits";
import { OWNER_INVITE_DAYS, companyDetailsSchema, companyNumberKey, createCompanySchema, displayName, duplicateMessages, nameKey, ownerInviteState, profileRow, type DuplicateField } from "@/domain/platform/company";
import { appOrigin, sendTemplate } from "./email";
import { validSupportReason } from "@/domain/platform/security";
import { normaliseEntitlements, grantedModules, sellableModules } from "@/domain/platform/entitlements";

/**
 * Platform Console: the only code that works across companies. It is deliberately narrow.
 *  - Only accounts listed in PLATFORM_ADMIN_USER_IDS (or, failing that, whose e-mail is in PLATFORM_ADMIN_EMAILS and existed before sign-up was blocked for it) can use it, and they need an authenticator (two-step sign-in) on.
 *  - To everyone else it answers "Not found", so its existence is not advertised.
 *  - It manages companies (create, plan, suspend, restore) and shows usage COUNTS. It never returns a company's records, messages, people or files.
 *  - Every change needs a fresh PIN confirmation and is written to an audit trail that cannot be edited.
 */
type Db = import("./chat").Db;
export type PlatformAdmin = { id: string; email: string; sessionId: string; role: PlatformRole; configured: boolean };


/** The platform role of a signed-in person: environment administrators are owners, everyone else needs an active row. Null when they have none. */
async function platformRoleFor(id: string, email: string): Promise<PlatformRole | null> {
  if (isPlatformAdmin({ id, email })) return "owner";
  const { data } = await (database() as unknown as Db).from("platform_admins").select("role,email").eq("user_id", id).is("disabled_at", null).maybeSingle();
  const row = data as { role: string; email: string } | null;
  // The table may not exist yet (migration not applied): that simply means nobody is listed there.
  return row && row.email === email && (platformRoles as readonly string[]).includes(row.role) ? (row.role as PlatformRole) : null;
}

/**
 * Whether the signed-in person is a platform administrator. Only used to show the menu entry; it never grants anything,
 * because /admin and every console action run `requirePlatformAdmin` again. Any failure counts as "no".
 */
export async function isPlatformAdminSession(headers: Headers): Promise<boolean> {
  try {
    const session = await requireLocalUser(headers);
    return (await platformRoleFor(String(session.user.id), String(session.user.email ?? "").toLowerCase())) !== null;
  } catch { return false; }
}

export async function requirePlatformAdmin(headers: Headers): Promise<PlatformAdmin> {
  const session = await requireLocalUser(headers);
  const id = String(session.user.id);
  const email = String(session.user.email ?? "").toLowerCase();
  // Administrators named in the server configuration are always owners (break-glass). Everyone else needs an active row with a role.
  const configured = isPlatformAdmin({ id, email });
  const role = await platformRoleFor(id, email);
  if (!role) throw new HttpError(404, "Not found.");
  if (await isSessionLocked(String(session.session.id))) throw new HttpError(423, "This device is locked. Enter your PIN.", { code: "DEVICE_LOCKED" });
  if (!session.user.twoFactorEnabled) throw new HttpError(403, "Turn on two-step sign-in before using the Platform Console.", { code: "MFA_ENROLLMENT_REQUIRED" });
  await provisionIdentity(session.user);
  return { id, email, sessionId: String(session.session.id), role, configured };
}

async function record(db: Db, admin: PlatformAdmin, action: string, organization: { id: string; name: string } | null, detail: Record<string, unknown> = {}) {
  const { error } = await db.from("platform_audit").insert({ actor_id: admin.id, actor_email: admin.email, action, organization_id: organization?.id ?? null, organization_name: organization?.name ?? null, detail });
  if (error) throw new Error("The action could not be recorded in the platform audit trail.");
}

/**
 * Theo's state for the console: the server-wide settings (names and states only, never a key) and which companies are switched on.
 * If the Theo migration has not been applied, says so rather than failing the whole overview.
 */
async function theoOverview(db: Db) {
  const config = resolveTheoConfig();
  const { data, error } = await db.from("theo_org_settings").select("organization_id,enabled");
  const rows = (data ?? []) as { organization_id: string; enabled: boolean }[];
  return {
    dataMode: config.dataMode,
    serverReady: config.ready,
    serverReason: config.ready ? null : config.reason,
    provider: config.ready ? config.provider : null,
    migrationApplied: !error,
    enabledCompanyIds: rows.filter((row) => row.enabled).map((row) => row.organization_id),
  };
}

type AdminRecord = { userId: string; email: string; role: PlatformRole; enabled: boolean; createdAt: string; addedBy: string | null };
async function dbAdmins(db: Db): Promise<AdminRecord[]> {
  const { data, error } = await db.from("platform_admins").select("user_id,email,role,created_at,added_by,disabled_at").order("created_at");
  if (error) return [];
  return ((data ?? []) as { user_id: string; email: string; role: PlatformRole; created_at: string; added_by: string | null; disabled_at: string | null }[])
    .map((row) => ({ userId: row.user_id, email: row.email, role: row.role, enabled: !row.disabled_at, createdAt: row.created_at, addedBy: row.added_by }));
}
const configuredOwnerCount = () => platformAdminUserIds().length || platformAdminEmails().length;

const company = z.object({ id: z.uuid() });
const planSchema = z.enum(plans as unknown as [string, ...string[]]);

/** Which existing company a new or edited one would duplicate, if any. Checked up front for a clear message; the database's unique indexes are the real guarantee. */
async function duplicateOf(db: Db, input: { slug?: string; companyNumber?: string; registeredName: string }, exceptId?: string): Promise<{ field: DuplicateField; id: string } | null> {
  if (input.slug) {
    const { data } = await db.from("organizations").select("id").eq("slug", input.slug).maybeSingle();
    if (data && (data as { id: string }).id !== exceptId) return { field: "slug", id: (data as { id: string }).id };
  }
  const { data: rows } = await db.from("organization_accounts").select("organization_id,registered_name,company_number").limit(5000);
  for (const row of (rows ?? []) as { organization_id: string; registered_name: string; company_number: string | null }[]) {
    if (row.organization_id === exceptId) continue;
    if (input.companyNumber && row.company_number && companyNumberKey(row.company_number) === companyNumberKey(input.companyNumber)) return { field: "companyNumber", id: row.organization_id };
    if (nameKey(row.registered_name) === nameKey(input.registeredName)) return { field: "registeredName", id: row.organization_id };
  }
  return null;
}

/**
 * Emails the owner's activation link. With no email provider set up it cannot, so the link comes back once for the administrator to pass on
 * themselves, and the console says plainly that nothing was sent. The link is never stored, only its hash.
 */
async function deliverOwnerInvite(db: Db, input: { company: { id: string; name: string }; email: string; name?: string | null; token: string; expires: string; reminder?: boolean }) {
  const origin = appOrigin();
  const path = `/invite#${input.token}`;
  const emailed = origin ? await sendTemplate(input.email, "ownerInvitation", { name: input.name, company: input.company.name, url: `${origin}${path}`, expires: input.expires, reminder: input.reminder }, { organizationName: "Vardren", platform: true }) : false;
  if (emailed) await db.from("organization_invites").update({ last_sent_at: new Date().toISOString(), send_count: 1 }).eq("token_hash", createHash("sha256").update(input.token).digest("hex"));
  return { email: input.email, expires: input.expires, emailed, path: emailed ? undefined : path };
}

export async function platformAction(headers: Headers, action: string, input: unknown): Promise<unknown> {
  const admin = await requirePlatformAdmin(headers);
  if (!(action in actionPermission)) throw new HttpError(404, "Not found.");
  if (!mayRun(admin.role, action)) throw new HttpError(403, "Your platform role does not allow that.", { code: "ROLE_FORBIDDEN" });
  const db = database() as unknown as Db;
  const write = async () => requireStepUp(admin.id, admin.sessionId);
  const load = async (id: string) => {
    const { data } = await db.from("organizations").select("id,name,slug,suspended_at").eq("id", id).maybeSingle();
    if (!data) throw new HttpError(404, "Company not found.");
    return data as { id: string; name: string; slug: string; suspended_at: string | null };
  };
  switch (action) {
    case "platform.overview": {
      const started = Date.now();
      const [{ data: companies, error }, { data: audit, error: auditError }, { data: support }] = await Promise.all([
        db.rpc("platform_company_overview", {}) as PromiseLike<{ data: unknown[] | null; error: unknown }>,
        db.from("platform_audit").select("id,at,actor_email,action,organization_name,detail").order("at", { ascending: false }).limit(40),
        db.from("support_codes").select("id,organization_id,created_at,redeem_before,session_minutes,note,redeemed_by,redeemed_at,session_until,revoked_at").order("created_at", { ascending: false }).limit(30),
      ]);
      if (error || auditError) throw new Error("The overview could not be loaded.");
      // Health is limited to facts about the platform itself: no company data.
      const health = { databaseMs: Date.now() - started, chatSignalConfigured: (process.env.CHAT_SIGNAL_SECRET ?? "").length >= 32, platformAdmins: (platformAdminUserIds().length || platformAdminEmails().length) + (await dbAdmins(db)).filter((row) => row.enabled).length, serverTime: new Date().toISOString() };
      return { admin: { email: admin.email, role: admin.role }, companies: companies ?? [], audit: audit ?? [], support: support ?? [], health, theo: await theoOverview(db) };
    }
    case "platform.setTheo": {
      await write();
      const body = company.extend({ enabled: z.boolean() }).parse(input);
      const target = await load(body.id);
      const { error } = await db.from("theo_org_settings").upsert({ organization_id: target.id, enabled: body.enabled, updated_by: admin.id, updated_at: new Date().toISOString() }, { onConflict: "organization_id" });
      if (error) throw new HttpError(503, "Theo's settings are not available yet. The Theo database migration has not been applied to this environment.", { code: "THEO_MIGRATION_MISSING" });
      await record(db, admin, body.enabled ? "Theo switched on" : "Theo switched off", target, { enabled: body.enabled });
      return null;
    }
    case "platform.admins": {
      const { error } = await db.from("platform_admins").select("user_id").limit(1);
      return { me: { id: admin.id, role: admin.role }, configuredOwners: configuredOwnerCount(), migrationApplied: !error, admins: await dbAdmins(db) };
    }
    case "platform.addAdmin": {
      await write();
      const body = z.object({ email: z.email().max(254), role: z.enum(platformRoles) }).parse(input);
      const email = body.email.trim().toLowerCase();
      const { getLocalAuth } = await import("@/lib/local-auth/server");
      const { database: local } = await getLocalAuth();
      const person = await local.get<{ id: string; name: string | null; email: string }>('SELECT id::text AS id,name,email FROM "user" WHERE lower(email)=?', [email]);
      if (!person) throw new HttpError(404, "That person has no Vardren account yet. Ask them to sign up and turn on two-step sign-in first.");
      await provisionIdentity({ id: person.id, name: person.name ?? "Vardren user" });
      const existing = (await dbAdmins(db)).find((row) => row.userId === person.id);
      if (existing?.enabled) throw new HttpError(409, "That person is already a platform administrator.");
      const now = new Date().toISOString();
      const { error } = await db.from("platform_admins").upsert({ user_id: person.id, email, role: body.role, added_by: admin.id, created_at: now, updated_at: now, disabled_at: null, disabled_by: null }, { onConflict: "user_id" });
      if (error) throw new HttpError(503, "Platform roles are not available yet. The platform administrators database migration has not been applied to this environment.", { code: "ADMINS_MIGRATION_MISSING" });
      await record(db, admin, "Platform administrator added", null, { email, role: body.role });
      return null;
    }
    case "platform.setAdminRole":
    case "platform.removeAdmin": {
      await write();
      const body = z.object({ userId: z.uuid(), role: z.enum(platformRoles).optional() }).parse(input);
      const admins = await dbAdmins(db);
      const remove = action === "platform.removeAdmin";
      if (!remove && !body.role) throw new HttpError(400, "Choose a role.");
      const refusal = guardAdminChange(admin.id, remove ? { kind: "remove", targetId: body.userId } : { kind: "setRole", targetId: body.userId, role: body.role! }, admins, configuredOwnerCount());
      if (refusal) throw new HttpError(409, refusal);
      const target = admins.find((row) => row.userId === body.userId)!;
      const now = new Date().toISOString();
      const patch = remove ? { disabled_at: now, disabled_by: admin.id, updated_at: now } : { role: body.role, updated_at: now };
      const { error } = await db.from("platform_admins").update(patch).eq("user_id", body.userId).is("disabled_at", null);
      if (error) throw new Error("The change could not be saved.");
      await record(db, admin, remove ? "Platform administrator removed" : "Platform administrator role changed", null, remove ? { email: target.email, role: target.role } : { email: target.email, from: target.role, to: body.role });
      return null;
    }
    case "platform.security": {
      // Counts per company from the sign-in tables. Never names, e-mail addresses or sessions.
      const { getLocalAuth } = await import("@/lib/local-auth/server");
      const { database: local } = await getLocalAuth();
      const rows = await local.all<{ organization_id: string; active: number; mfa: number; pin: number; pin_locked: number; signed_in: number }>(
        `SELECT m.organization_id::text AS organization_id, count(*)::int AS active,
           count(*) FILTER (WHERE u."twoFactorEnabled" IS TRUE)::int AS mfa,
           count(*) FILTER (WHERE EXISTS (SELECT 1 FROM vardren_pins p WHERE p.user_id = u.id::text))::int AS pin,
           count(*) FILTER (WHERE EXISTS (SELECT 1 FROM vardren_pins p WHERE p.user_id = u.id::text AND p.locked_until > ?))::int AS pin_locked,
           count(*) FILTER (WHERE EXISTS (SELECT 1 FROM session s WHERE s."userId" = u.id AND s."expiresAt" > now()))::int AS signed_in
         FROM organization_members m JOIN "user" u ON u.id = m.user_id WHERE NOT m.disabled GROUP BY m.organization_id`, [Date.now()]);
      const { data: orgs } = await db.from("organizations").select("id,name,slug,suspended_at").order("name");
      const byOrg = new Map(rows.map((row) => [row.organization_id, row]));
      return { companies: ((orgs ?? []) as { id: string; name: string; slug: string; suspended_at: string | null }[]).map((org) => ({ ...org, active: 0, mfa: 0, pin: 0, pin_locked: 0, signed_in: 0, ...byOrg.get(org.id) })) };
    }
    case "platform.signOutCompany": {
      await write();
      const body = company.extend({ reason: z.string().trim().min(5).max(300) }).parse(input);
      const target = await load(body.id);
      const { getLocalAuth } = await import("@/lib/local-auth/server");
      const { database: local } = await getLocalAuth();
      // Everyone who belongs to the company except the administrator doing this. Their sign-in credentials are left as they are: they sign in again.
      const people = `SELECT user_id::text FROM organization_members WHERE organization_id = ? AND user_id::text <> ?`;
      await local.run(`DELETE FROM vardren_session_locks WHERE user_id IN (${people})`, [target.id, admin.id]);
      await local.run(`DELETE FROM vardren_stepups WHERE user_id IN (${people})`, [target.id, admin.id]);
      const ended = await local.run(`DELETE FROM session WHERE "userId"::text IN (${people})`, [target.id, admin.id]);
      await record(db, admin, "Everyone signed out", target, { reason: body.reason, sessionsEnded: ended });
      return `${ended} sign-in${ended === 1 ? "" : "s"} ended. People must sign in again.`;
    }
    case "platform.theoUsage": {
      // Totals per company from Theo's usage log: counts and cost only, never conversations or message text.
      const { getLocalAuth } = await import("@/lib/local-auth/server");
      const { database: local } = await getLocalAuth();
      const usage = await local.all<{ organization_id: string; messages_30d: number; tokens_30d: number; cost_30d: string; people_30d: number; tokens_today: number; cost_today: string }>(
        `SELECT organization_id::text AS organization_id, count(*)::int AS messages_30d, coalesce(sum(input_tokens + output_tokens),0)::bigint AS tokens_30d,
           coalesce(sum(cost_micros),0)::text AS cost_30d, count(DISTINCT user_id)::int AS people_30d,
           coalesce(sum(input_tokens + output_tokens) FILTER (WHERE created_at > now() - interval '24 hours'),0)::bigint AS tokens_today,
           coalesce(sum(cost_micros) FILTER (WHERE created_at > now() - interval '24 hours'),0)::text AS cost_today
         FROM theo_usage WHERE created_at > now() - interval '30 days' GROUP BY organization_id`).catch(() => null);
      const limits = await db.from("theo_org_settings").select("organization_id,enabled,tokens_per_day,cost_micros_per_day");
      const limitsAvailable = !limits.error;
      const settings = new Map(((limits.data ?? (await db.from("theo_org_settings").select("organization_id,enabled")).data ?? []) as { organization_id: string; enabled: boolean; tokens_per_day?: number | null; cost_micros_per_day?: number | string | null }[]).map((row) => [row.organization_id, row]));
      const byOrg = new Map((usage ?? []).map((row) => [row.organization_id, row]));
      const { data: orgs } = await db.from("organizations").select("id,name,slug").order("name");
      const config = resolveTheoConfig();
      return {
        usageAvailable: usage !== null, limitsAvailable, serverReady: config.ready, serverLimits: config.ready ? { tokensPerOrgPerDay: config.limits.tokensPerOrgPerDay, costMicrosPerOrgPerDay: config.limits.costMicrosPerOrgPerDay } : null,
        companies: ((orgs ?? []) as { id: string; name: string; slug: string }[]).map((org) => { const use = byOrg.get(org.id); const set = settings.get(org.id);
          return { ...org, enabled: Boolean(set?.enabled), messages30d: use?.messages_30d ?? 0, tokens30d: Number(use?.tokens_30d ?? 0), cost30d: Number(use?.cost_30d ?? 0), people30d: use?.people_30d ?? 0, tokensToday: Number(use?.tokens_today ?? 0), costToday: Number(use?.cost_today ?? 0),
            tokensPerDay: set?.tokens_per_day ?? null, costMicrosPerDay: set?.cost_micros_per_day == null ? null : Number(set.cost_micros_per_day) }; }),
      };
    }
    case "platform.setTheoLimits": {
      await write();
      const body = company.extend({ tokensPerDay: z.number().int().min(1000).max(1_000_000_000).nullable(), cost: z.string().max(12).nullable() }).parse(input);
      const target = await load(body.id);
      let costMicros: number | null = null;
      if (body.cost !== null && body.cost.trim() !== "") { costMicros = poundsToMicros(body.cost); if (costMicros === null || costMicros < 1) throw new HttpError(400, "Enter the daily cost limit in pounds, for example 25 or 12.50."); }
      const { error } = await db.from("theo_org_settings").upsert({ organization_id: target.id, tokens_per_day: body.tokensPerDay, cost_micros_per_day: costMicros, updated_by: admin.id, updated_at: new Date().toISOString() }, { onConflict: "organization_id" });
      if (error) throw new HttpError(503, "Company limits are not available yet. The Theo limits database migration has not been applied to this environment.", { code: "THEO_LIMITS_MIGRATION_MISSING" });
      await record(db, admin, "Theo limits changed", target, { tokensPerDay: body.tokensPerDay, costMicrosPerDay: costMicros });
      return null;
    }
    case "platform.jobs": {
      // Background job health: names, times and short error text only. Never company data.
      const now = Date.now();
      const { data, error } = await db.from("job_status").select("job,expected_every_seconds,last_started_at,last_success_at,last_failure_at,last_error,last_duration_ms,runs,failures");
      const rows = (error ? [] : (data ?? [])) as { job: string; expected_every_seconds: number; last_started_at: string | null; last_success_at: string | null; last_failure_at: string | null; last_error: string | null; last_duration_ms: number | null; runs: number | string; failures: number | string }[];
      const jobs = knownJobs.map((known) => { const row = rows.find((item) => item.job === known.job) ?? null;
        return { job: known.job, label: known.label, safety: known.safety, everySeconds: known.everySeconds, health: jobHealth(row, now), lastSuccessAt: row?.last_success_at ?? null, lastFailureAt: row?.last_failure_at ?? null, lastError: row?.last_error ?? null, lastDurationMs: row?.last_duration_ms ?? null, runs: Number(row?.runs ?? 0), failures: Number(row?.failures ?? 0) }; });
      const scheduled = await db.rpc("platform_scheduled_jobs", {}) as { data: { jobname: string; schedule: string; active: boolean; last_run_at: string | null; last_status: string | null; last_message: string | null }[] | null; error: unknown };
      return { migrationApplied: !error, jobs, scheduled: { available: !scheduled.error, rows: scheduled.error ? [] : scheduled.data ?? [] } };
    }
    case "platform.announcements": {
      const { data, error } = await db.from("platform_announcements").select("id,title,body,severity,audience_all,organization_ids,starts_at,ends_at,created_at,withdrawn_at").order("created_at", { ascending: false }).limit(50);
      const now = Date.now();
      const rows = (error ? [] : data ?? []) as { id: string; title: string; body: string; severity: string; audience_all: boolean; organization_ids: string[]; starts_at: string; ends_at: string | null; created_at: string; withdrawn_at: string | null }[];
      return { migrationApplied: !error, announcements: rows.map((row) => ({ ...row, status: announcementStatus(row, now) })) };
    }
    case "platform.createAnnouncement": {
      await write();
      const body = z.object({
        title: z.string().trim().min(3).max(120), body: z.string().trim().min(1).max(1000), severity: z.enum(announcementSeverities),
        organizationIds: z.array(z.uuid()).max(200).nullable(), startsAt: z.iso.datetime().optional(), endsAt: z.iso.datetime().nullable().optional(),
      }).parse(input);
      const startsAt = body.startsAt ? new Date(body.startsAt) : new Date();
      const endsAt = body.endsAt ? new Date(body.endsAt) : null;
      if (endsAt && endsAt.getTime() <= startsAt.getTime()) throw new HttpError(400, "The end time must be after the start time.");
      if (endsAt && endsAt.getTime() <= Date.now()) throw new HttpError(400, "The end time has already passed.");
      const targets = body.organizationIds === null ? null : [...new Set(body.organizationIds)];
      if (targets && !targets.length) throw new HttpError(400, "Choose at least one company, or send it to every company.");
      if (targets) { const { data: found } = await db.from("organizations").select("id").in("id", targets); if (((found ?? []) as unknown[]).length !== targets.length) throw new HttpError(400, "One of those companies does not exist."); }
      const title = cleanAnnouncementText(body.title), text = cleanAnnouncementText(body.body);
      const { data: created, error } = await db.from("platform_announcements").insert({ title, body: text, severity: body.severity, audience_all: targets === null, organization_ids: targets ?? [], starts_at: startsAt.toISOString(), ends_at: endsAt?.toISOString() ?? null, created_by: admin.id }).select("id").single();
      if (error || !created) throw new HttpError(503, "Announcements are not available yet. The announcements database migration has not been applied to this environment.", { code: "ANNOUNCEMENTS_MIGRATION_MISSING" });
      await record(db, admin, "Announcement published", null, { announcementId: (created as { id: string }).id, title, severity: body.severity, audience: targets === null ? "all companies" : `${targets.length} compan${targets.length === 1 ? "y" : "ies"}`, startsAt: startsAt.toISOString(), endsAt: endsAt?.toISOString() ?? null });
      return null;
    }
    case "platform.withdrawAnnouncement": {
      await write();
      const body = company.parse(input); // the announcement's id
      const { data: row } = await db.from("platform_announcements").select("id,title,withdrawn_at").eq("id", body.id).maybeSingle();
      const found = row as { id: string; title: string; withdrawn_at: string | null } | null;
      if (!found) throw new HttpError(404, "Announcement not found.");
      if (found.withdrawn_at) throw new HttpError(409, "That announcement is already withdrawn.");
      const { error } = await db.from("platform_announcements").update({ withdrawn_at: new Date().toISOString(), withdrawn_by: admin.id }).eq("id", found.id).is("withdrawn_at", null);
      if (error) throw new Error("The announcement could not be withdrawn.");
      await record(db, admin, "Announcement withdrawn", null, { announcementId: found.id, title: found.title });
      return null;
    }
    case "platform.company": {
      // Facts about one company: its plan, modules, state, counts and the platform actions taken on it. Never its records, messages or people.
      const body = company.parse(input);
      const target = await load(body.id);
      const [{ data: rows, error }, { data: entitlement }, { data: audit }, { data: support }, { data: theoRow }, { data: account }, { data: ownerInvite }] = await Promise.all([
        db.rpc("platform_company_overview", {}) as PromiseLike<{ data: { id: string }[] | null; error: unknown }>,
        db.from("tenant_entitlements").select("plan,apps,updated_at").eq("organization_id", target.id).maybeSingle(),
        db.from("platform_audit").select("id,at,actor_email,action,detail").eq("organization_id", target.id).order("at", { ascending: false }).limit(20),
        db.from("support_codes").select("id,created_at,redeem_before,session_minutes,note,redeemed_at,session_until,revoked_at").eq("organization_id", target.id).order("created_at", { ascending: false }).limit(10),
        db.from("theo_org_settings").select("enabled").eq("organization_id", target.id).maybeSingle(),
        db.from("organization_accounts").select("*").eq("organization_id", target.id).maybeSingle(),
        db.from("organization_invites").select("id,email,expires_at,accepted_at,revoked_at,created_at,last_sent_at,send_count").eq("organization_id", target.id).eq("kind", "owner").order("created_at", { ascending: false }).limit(1).maybeSingle(),
      ]);
      const overview = (rows ?? []).find((row) => row.id === target.id);
      if (error || !overview) throw new Error("The company could not be loaded.");
      const stored = ((entitlement as { apps: string[] | null } | null)?.apps ?? null);
      return { company: overview, modules: { available: sellableModules, granted: grantedModules(stored), all: stored === null }, audit: audit ?? [], support: support ?? [], theoEnabled: Boolean((theoRow as { enabled: boolean } | null)?.enabled), account: account ?? null, ownerInvite: ownerInvite ? { ...(ownerInvite as object), state: ownerInviteState(ownerInvite as { accepted_at: string | null; revoked_at: string | null; expires_at: string }, Date.now()) } : null };
    }
    case "platform.setModules": {
      await write();
      const body = company.extend({ modules: z.array(z.string().max(40)).max(40).nullable() }).parse(input);
      const target = await load(body.id);
      const result = normaliseEntitlements(body.modules);
      if (!result.ok) throw new HttpError(400, result.reason);
      const { data: before } = await db.from("tenant_entitlements").select("apps").eq("organization_id", target.id).maybeSingle();
      const { error } = await db.from("tenant_entitlements").upsert({ organization_id: target.id, apps: result.apps, updated_by: admin.id, updated_at: new Date().toISOString() }, { onConflict: "organization_id" });
      if (error) throw new Error("The modules could not be changed.");
      await record(db, admin, "Modules changed", target, { before: (before as { apps: string[] | null } | null)?.apps ?? null, after: result.apps });
      return null;
    }
    case "platform.auditLog": {
      const query = auditQuery.safeParse(input ?? {});
      if (!query.success) throw new HttpError(400, query.error.issues[0]?.message ?? "Check the filters.");
      const filter = query.data;
      const { start, end } = auditRange(filter);
      let request = db.from("platform_audit").select("id,at,actor_email,action,organization_id,organization_name,detail", { count: "exact" }).order("at", { ascending: false }).order("id", { ascending: false });
      if (filter.organizationId) request = request.eq("organization_id", filter.organizationId);
      if (filter.actor) request = request.ilike("actor_email", `%${likeTerm(filter.actor)}%`);
      if (filter.action) request = request.ilike("action", `%${likeTerm(filter.action)}%`);
      if (start) request = request.gte("at", start);
      if (end) request = request.lt("at", end);
      const offset = (filter.page - 1) * AUDIT_PAGE_SIZE;
      const { data, error, count } = await request.range(offset, offset + AUDIT_PAGE_SIZE - 1);
      if (error) throw new Error("The audit trail could not be loaded.");
      return { rows: data ?? [], total: count ?? 0, page: filter.page, pageSize: AUDIT_PAGE_SIZE };
    }
    case "platform.createCompany": {
      await write();
      const body = createCompanySchema.parse(input);
      if (!isCompanyAddress(body.slug)) throw new HttpError(400, "That company address is reserved or not valid. Use 2 to 63 letters, numbers and hyphens.");
      const details = body.details;
      const clash = await duplicateOf(db, { slug: body.slug, companyNumber: details.companyNumber, registeredName: details.registeredName });
      if (clash) throw new HttpError(409, duplicateMessages[clash.field], { code: "DUPLICATE_COMPANY", field: clash.field, companyId: clash.id });
      const token = body.ownerEmail ? randomBytes(32).toString("hex") : null;
      const expires = new Date(Date.now() + OWNER_INVITE_DAYS * 864e5).toISOString();
      const { data: id, error } = await db.rpc("platform_create_company", {
        p_actor: admin.id, p_actor_email: admin.email, p_name: displayName(details), p_slug: body.slug, p_plan: body.plan, p_profile: profileRow(details),
        p_owner_email: body.ownerEmail ?? null, p_token_hash: token ? createHash("sha256").update(token).digest("hex") : null, p_expires: token ? expires : null,
      }) as { data: string | null; error: { code?: string } | null };
      // Two people creating the same company at once: the database's unique indexes stop the second one.
      if (error?.code === "23505") throw new HttpError(409, "That company already exists.", { code: "DUPLICATE_COMPANY" });
      if (error || !id) throw new Error("The company could not be created.");
      const created = { id, name: displayName(details), slug: body.slug };
      const invite = token && body.ownerEmail ? await deliverOwnerInvite(db, { company: created, email: body.ownerEmail, name: details.contactName, token, expires }) : null;
      return { company: created, invite };
    }
    case "platform.updateCompany": {
      await write();
      const body = z.object({ id: z.uuid(), details: companyDetailsSchema }).parse(input);
      const target = await load(body.id);
      const clash = await duplicateOf(db, { companyNumber: body.details.companyNumber, registeredName: body.details.registeredName }, target.id);
      if (clash) throw new HttpError(409, duplicateMessages[clash.field], { code: "DUPLICATE_COMPANY", field: clash.field, companyId: clash.id });
      const row = { ...profileRow(body.details), updated_by: admin.id, updated_at: new Date().toISOString() };
      const clean = Object.fromEntries(Object.entries(row).map(([key, value]) => [key, value === "" ? null : value]));
      const { error } = await db.from("organization_accounts").upsert({ organization_id: target.id, created_by: admin.id, ...clean }, { onConflict: "organization_id" });
      if (error) throw error.code === "23505" ? new HttpError(409, "That company already exists.", { code: "DUPLICATE_COMPANY" }) : new Error("The company could not be updated.");
      const { error: nameError } = await db.from("organizations").update({ name: displayName(body.details) }).eq("id", target.id);
      if (nameError) throw new Error("The company name could not be updated.");
      await record(db, admin, "Company details changed", { id: target.id, name: displayName(body.details) }, { fields: "company, contact and subscription details" });
      return null;
    }
    case "platform.inviteOwner": {
      // First invitation, resend, correction of the address, or a replacement owner. Any earlier open invitation is revoked, so only the newest link works.
      await write();
      const body = company.extend({ email: z.email().max(254).transform((value) => value.trim().toLowerCase()).optional() }).parse(input);
      const target = await load(body.id);
      if (target.suspended_at) throw new HttpError(409, "Restore the company before inviting its owner.");
      const { data: previous } = await db.from("organization_invites").select("id,email,accepted_at,revoked_at,expires_at").eq("organization_id", target.id).eq("kind", "owner").order("created_at", { ascending: false }).limit(1).maybeSingle();
      const last = previous as { id: string; email: string; accepted_at: string | null; revoked_at: string | null; expires_at: string } | null;
      const email = body.email ?? last?.email;
      if (!email) throw new HttpError(400, "Enter the owner's email address.");
      if (last && ownerInviteState(last, Date.now()) === "accepted" && !body.email) throw new HttpError(409, "The owner has already activated this company. Enter a new address to invite a replacement.");
      await db.from("organization_invites").update({ revoked_at: new Date().toISOString() }).eq("organization_id", target.id).eq("kind", "owner").is("accepted_at", null).is("revoked_at", null);
      const token = randomBytes(32).toString("hex");
      const expires = new Date(Date.now() + OWNER_INVITE_DAYS * 864e5).toISOString();
      const { error } = await db.from("organization_invites").insert({ organization_id: target.id, email, role_id: "org-admin", site_ids: [], token_hash: createHash("sha256").update(token).digest("hex"), requested_by: admin.id, expires_at: expires, kind: "owner" });
      if (error) throw new Error("The invitation could not be created.");
      const { data: account } = await db.from("organization_accounts").select("contact_name").eq("organization_id", target.id).maybeSingle();
      const result = await deliverOwnerInvite(db, { company: target, email, name: (account as { contact_name: string } | null)?.contact_name, token, expires, reminder: Boolean(last && !last.accepted_at) });
      await record(db, admin, last && !last.accepted_at ? "Owner invitation resent" : "Owner invited", target, { email, emailed: result.emailed });
      return result;
    }
    case "platform.revokeOwnerInvite": {
      await write();
      const body = company.parse(input);
      const target = await load(body.id);
      const { data, error } = await db.from("organization_invites").update({ revoked_at: new Date().toISOString() }).eq("organization_id", target.id).eq("kind", "owner").is("accepted_at", null).is("revoked_at", null).select("id,email").maybeSingle();
      if (error) throw new Error("The invitation could not be revoked.");
      if (!data) throw new HttpError(404, "There is no open owner invitation.");
      await record(db, admin, "Owner invitation revoked", target, { email: (data as { email: string }).email });
      return null;
    }
    case "platform.setPlan": {
      await write();
      const body = company.extend({ plan: planSchema }).parse(input);
      const target = await load(body.id);
      const { error } = await db.from("tenant_entitlements").upsert({ organization_id: target.id, plan: body.plan, updated_by: admin.id, updated_at: new Date().toISOString() }, { onConflict: "organization_id" });
      if (error) throw new Error("The plan could not be changed.");
      await record(db, admin, "Plan changed", target, { plan: body.plan });
      return null;
    }
    case "platform.suspend": {
      await write();
      const body = company.extend({ reason: z.string().trim().min(5).max(300) }).parse(input);
      const target = await load(body.id);
      if (target.suspended_at) throw new HttpError(409, "This company is already suspended.");
      const { error } = await db.from("organizations").update({ suspended_at: new Date().toISOString(), suspended_reason: body.reason, suspended_by: admin.id }).eq("id", target.id);
      if (error) throw new Error("The company could not be suspended.");
      await record(db, admin, "Company suspended", target, { reason: body.reason });
      return null;
    }
    case "platform.restore": {
      await write();
      const body = company.parse(input);
      const target = await load(body.id);
      if (!target.suspended_at) throw new HttpError(409, "This company is not suspended.");
      const { error } = await db.from("organizations").update({ suspended_at: null, suspended_reason: null, suspended_by: null }).eq("id", target.id);
      if (error) throw new Error("The company could not be restored.");
      await record(db, admin, "Company restored", target);
      return null;
    }
    case "platform.createSupportCode": {
      await write();
      const body = company.extend({ minutes: z.number().int().min(15).max(240).default(60), note: z.string().trim().max(200) })
        .refine((value) => validSupportReason(value.note), { message: "Say why support access is needed (at least 10 characters, for example a ticket number and the problem).", path: ["note"] }).parse(input);
      const target = await load(body.id);
      if (target.suspended_at) throw new HttpError(409, "Restore this company before giving support access.");
      // 16 characters from an alphabet without look-alikes: about 80 bits, shown once and never stored.
      const alphabet = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
      const raw = Array.from({ length: 16 }, () => alphabet[randomInt(alphabet.length)]).join("");
      const { error } = await db.from("support_codes").insert({ organization_id: target.id, code_hash: createHash("sha256").update(raw).digest("hex"), created_by: admin.id, redeem_before: new Date(Date.now() + 60 * 60_000).toISOString(), session_minutes: body.minutes, note: body.note });
      if (error) throw new Error("The support code could not be created.");
      await record(db, admin, "Support code created", target, { sessionMinutes: body.minutes, note: body.note });
      return { code: raw.match(/.{4}/g)!.join("-"), redeemWithinMinutes: 60, sessionMinutes: body.minutes };
    }
    case "platform.revokeSupport": {
      await write();
      const body = company.parse(input); // the support code's id
      const { data: code } = await db.from("support_codes").select("id,organization_id").eq("id", body.id).maybeSingle();
      if (!code) throw new HttpError(404, "Support code not found.");
      const row = code as { id: string; organization_id: string };
      const target = await load(row.organization_id);
      const now = new Date().toISOString();
      await db.from("support_codes").update({ revoked_at: now }).eq("id", row.id);
      await db.from("organization_members").update({ disabled: true, support_until: now }).eq("organization_id", row.organization_id).eq("support_grant_id", row.id);
      await record(db, admin, "Support access revoked", target, { code: row.id });
      return null;
    }
    default: throw new HttpError(404, "Not found.");
  }
}

/** A signed-in person with two-step sign-in turns a one-time code into a temporary admin membership of one company. */
export async function redeemSupportCode(headers: Headers, rawCode: string): Promise<{ slug: string; until: string }> {
  const session = await requireLocalUser(headers);
  if (!session.user.twoFactorEnabled) throw new HttpError(403, "Turn on two-step sign-in before using a support code.", { code: "MFA_ENROLLMENT_REQUIRED" });
  const { getLocalAuth } = await import("@/lib/local-auth/server");
  const { countAttempt } = await import("./rate-limit");
  const { database: limits } = await getLocalAuth();
  if (await countAttempt(limits, "support-code:" + session.user.id, 15 * 60_000) > 6) throw new HttpError(429, "Too many attempts. Wait a few minutes.");
  const normalised = rawCode.toUpperCase().replace(/[^A-Z0-9]/g, "");
  const refuse = () => new HttpError(400, "That code is not valid, has expired or was already used.");
  if (normalised.length !== 16) throw refuse();
  await provisionIdentity(session.user);
  const db = database() as unknown as Db;
  const hash = createHash("sha256").update(normalised).digest("hex");
  const { data } = await db.from("support_codes").select("id,organization_id,redeem_before,session_minutes,redeemed_at,revoked_at").eq("code_hash", hash).maybeSingle();
  const code = data as { id: string; organization_id: string; redeem_before: string; session_minutes: number; redeemed_at: string | null; revoked_at: string | null } | null;
  if (!code || code.redeemed_at || code.revoked_at || Date.parse(code.redeem_before) < Date.now()) throw refuse();
  const { data: org } = await db.from("organizations").select("id,slug,suspended_at").eq("id", code.organization_id).maybeSingle();
  const company = org as { id: string; slug: string; suspended_at: string | null } | null;
  if (!company || company.suspended_at) throw refuse();
  const { data: existing } = await db.from("organization_members").select("user_id,support_grant_id").eq("organization_id", company.id).eq("user_id", session.user.id).maybeSingle();
  if (existing) throw new HttpError(409, "This account already belongs to that company. Use your normal sign-in.");
  const until = new Date(Date.now() + code.session_minutes * 60_000).toISOString();
  // Claim the code first (single use); only the request that wins the claim gets a membership.
  const { data: claimed } = await db.from("support_codes").update({ redeemed_by: session.user.id, redeemed_at: new Date().toISOString(), session_until: until }).eq("id", code.id).is("redeemed_at", null).is("revoked_at", null).select("id");
  if (!claimed?.length) throw refuse();
  const { error } = await db.from("organization_members").insert({ organization_id: company.id, user_id: session.user.id, role: "admin", role_id: "org-admin", site_ids: [], capabilities: [], qualifications: [], disabled: false, support_grant_id: code.id, support_until: until });
  if (error) throw new Error("The support session could not be started.");
  await db.from("platform_audit").insert({ actor_id: session.user.id, actor_email: String(session.user.email ?? "").toLowerCase(), action: "Support session started", organization_id: company.id, organization_name: null, detail: { until, code: code.id } });
  return { slug: company.slug, until };
}
