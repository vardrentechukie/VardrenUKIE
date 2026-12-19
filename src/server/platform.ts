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

/**
 * Platform Console: the only code that works across companies. It is deliberately narrow.
 *  - Only accounts listed in PLATFORM_ADMIN_USER_IDS (or, failing that, whose e-mail is in PLATFORM_ADMIN_EMAILS and existed before sign-up was blocked for it) can use it, and they need an authenticator (two-step sign-in) on.
 *  - To everyone else it answers "Not found", so its existence is not advertised.
 *  - It manages companies (create, plan, suspend, restore) and shows usage COUNTS. It never returns a company's records, messages, people or files.
 *  - Every change needs a fresh PIN confirmation and is written to an audit trail that cannot be edited.
 */
type Db = import("./chat").Db;
export type PlatformAdmin = { id: string; email: string; sessionId: string };


export async function requirePlatformAdmin(headers: Headers): Promise<PlatformAdmin> {
  const session = await requireLocalUser(headers);
  const email = String(session.user.email ?? "").toLowerCase();
  if (!isPlatformAdmin({ id: String(session.user.id), email })) throw new HttpError(404, "Not found.");
  if (await isSessionLocked(String(session.session.id))) throw new HttpError(423, "This device is locked. Enter your PIN.", { code: "DEVICE_LOCKED" });
  if (!session.user.twoFactorEnabled) throw new HttpError(403, "Turn on two-step sign-in before using the Platform Console.", { code: "MFA_ENROLLMENT_REQUIRED" });
  await provisionIdentity(session.user);
  return { id: session.user.id, email, sessionId: String(session.session.id) };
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

const company = z.object({ id: z.uuid() });
const planSchema = z.enum(plans as unknown as [string, ...string[]]);

export async function platformAction(headers: Headers, action: string, input: unknown): Promise<unknown> {
  const admin = await requirePlatformAdmin(headers);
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
      const health = { databaseMs: Date.now() - started, chatSignalConfigured: (process.env.CHAT_SIGNAL_SECRET ?? "").length >= 32, platformAdmins: platformAdminUserIds().length || platformAdminEmails().length, serverTime: new Date().toISOString() };
      return { admin: { email: admin.email }, companies: companies ?? [], audit: audit ?? [], support: support ?? [], health, theo: await theoOverview(db) };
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
    case "platform.createCompany": {
      await write();
      const body = z.object({ name: z.string().trim().min(2).max(120), slug: z.string().trim().toLowerCase(), plan: planSchema.default("standard"), adminEmail: z.email().max(254).optional() }).parse(input);
      if (!isCompanyAddress(body.slug)) throw new HttpError(400, "That company address is reserved or not valid. Use 2 to 63 letters, numbers and hyphens.");
      const { data: created, error } = await db.from("organizations").insert({ name: body.name, slug: body.slug, created_by: admin.id }).select("id,name,slug").single();
      if (error || !created) throw new HttpError(409, "A company with that address already exists.");
      const row = created as { id: string; name: string; slug: string };
      const { error: planError } = await db.from("tenant_entitlements").upsert({ organization_id: row.id, plan: body.plan, updated_by: admin.id }, { onConflict: "organization_id" });
      if (planError) throw new Error("The plan could not be set.");
      let invite: { path: string; expires: string } | null = null;
      if (body.adminEmail) {
        const token = randomBytes(32).toString("hex");
        const expires = new Date(Date.now() + 7 * 864e5).toISOString();
        const { error: inviteError } = await db.from("organization_invites").insert({ organization_id: row.id, email: body.adminEmail.trim().toLowerCase(), role_id: "org-admin", site_ids: [], token_hash: createHash("sha256").update(token).digest("hex"), requested_by: admin.id, expires_at: expires });
        if (inviteError) throw new Error("The first administrator invitation could not be created.");
        invite = { path: `/invite#${token}`, expires };
      }
      await record(db, admin, "Company created", row, { plan: body.plan, firstAdminInvited: Boolean(body.adminEmail) });
      return { company: row, invite };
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
      const body = company.extend({ minutes: z.number().int().min(15).max(240).default(60), note: z.string().trim().max(200).optional() }).parse(input);
      const target = await load(body.id);
      if (target.suspended_at) throw new HttpError(409, "Restore this company before giving support access.");
      // 16 characters from an alphabet without look-alikes: about 80 bits, shown once and never stored.
      const alphabet = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
      const raw = Array.from({ length: 16 }, () => alphabet[randomInt(alphabet.length)]).join("");
      const { error } = await db.from("support_codes").insert({ organization_id: target.id, code_hash: createHash("sha256").update(raw).digest("hex"), created_by: admin.id, redeem_before: new Date(Date.now() + 60 * 60_000).toISOString(), session_minutes: body.minutes, note: body.note ?? null });
      if (error) throw new Error("The support code could not be created.");
      await record(db, admin, "Support code created", target, { sessionMinutes: body.minutes, note: body.note ?? "" });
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
