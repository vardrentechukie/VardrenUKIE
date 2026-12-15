import "server-only";
import { z } from "zod";
import { verifyPassword } from "better-auth/crypto";
import { getLocalAuth } from "@/lib/local-auth/server";
import { roles, type Capability, type RoleId } from "@/config/roles";
import { roleIds } from "@/domain/admin";
import { generateTemporaryPassword, temporaryPasswordExpired, TEMP_PASSWORD_HOURS } from "@/domain/temp-password";
import { HttpError, provisionIdentity, requireLocalUser } from "./auth-session";
import { can, audit, type Context } from "./context";
import { dbOf } from "./chat";
import { database } from "./database";
import { appOrigin, emailConfigured, sendTemplate } from "./email";
import { emailBrandFor } from "./brand";
import { coarseRole } from "./administration";
import { requireStepUp } from "./secure-access";
import { countAttempt } from "./rate-limit";

/**
 * Sign-in accounts for employees, created by HR from the employee record.
 * HR never chooses or sees the password: Vardren generates a temporary one, emails it to the employee, stores only its hash,
 * and the employee must replace it at first sign-in. A temporary password stops working after TEMP_PASSWORD_HOURS.
 */

type EmployeeRow = { id: string; user_id: string | null; first_name: string; last_name: string; preferred_name: string | null; email: string | null; status: string; site_ids: string[] };

/** Capabilities that only an administrator may hand out through a new account. */
const elevated: readonly Capability[] = ["admin", "hr.manage", "hr.sensitive", "hr.cases", "hr.health", "payroll.manage"];
const roleCaps = (ctx: Context, roleId: RoleId) => ctx.settings.roleCapabilities[roleId] ?? roles.find((role) => role.id === roleId)?.caps ?? [];
/** The roles this person may give a new account. Administrators may give any; HR may give any role without administrative or HR powers. */
export const grantableRoles = (ctx: Context): RoleId[] => can(ctx, "admin") ? [...roleIds] : roleIds.filter((id) => !roleCaps(ctx, id).some((cap) => elevated.includes(cap as Capability)));

async function loadEmployee(ctx: Context, id: string) {
  const { data } = await dbOf(ctx).from("employees").select("id, user_id, first_name, last_name, preferred_name, email, status, site_ids").eq("organization_id", ctx.organization.id).eq("id", id).maybeSingle();
  if (!data) throw new HttpError(404, "Employee not found.");
  return data as EmployeeRow;
}

function requireEmail() {
  const origin = appOrigin();
  if (!origin || !emailConfigured()) throw new HttpError(503, "Email is not set up, so the password cannot be sent. Ask your Vardren administrator to set RESEND_API_KEY, EMAIL_FROM and BETTER_AUTH_URL, then try again.", { code: "EMAIL_NOT_CONFIGURED" });
  return origin;
}

const signInUrl = (ctx: Context, origin: string) => { const slug = (ctx.organization as { slug?: string }).slug; return slug ? `${origin}/${slug}` : origin; };

async function sendCredentials(ctx: Context, person: EmployeeRow, email: string, password: string, expiresAt: number, reset: boolean, origin: string) {
  try {
    return await sendTemplate(email, "accountCredentials", { name: person.preferred_name ?? person.first_name, email, password, url: signInUrl(ctx, origin), expires: expiresAt, reset }, await emailBrandFor(ctx));
  } catch { return false; }
}

async function markTemporary(userId: string, ctx: Context, expiresAt: number) {
  const { database: local } = await getLocalAuth();
  await local.run("INSERT INTO vardren_temp_passwords(user_id,organization_id,issued_by,issued_at,expires_at) VALUES(?,?,?,?,?) ON CONFLICT(user_id) DO UPDATE SET organization_id=EXCLUDED.organization_id,issued_by=EXCLUDED.issued_by,issued_at=EXCLUDED.issued_at,expires_at=EXCLUDED.expires_at",
    [userId, ctx.organization.id, ctx.user.id, Date.now(), expiresAt]);
}

/** What HR sees about an employee's sign-in on their record. */
export async function accountStatus(ctx: Context, userId: string | null) {
  if (!can(ctx, "hr.manage")) return null;
  if (!userId) return { exists: false, email: null, mustChangePassword: false, temporaryExpired: false, temporaryExpiresAt: null, roles: grantableRoles(ctx), emailReady: emailConfigured() && !!appOrigin() };
  const { database: local } = await getLocalAuth();
  const [user, pending] = await Promise.all([
    local.get<{ email: string }>('SELECT email FROM "user" WHERE id::text=?', [userId]),
    local.get<{ expires_at: string | number }>("SELECT expires_at FROM vardren_temp_passwords WHERE user_id=?", [userId]),
  ]);
  const expiresAt = pending ? Number(pending.expires_at) : null;
  return { exists: !!user, email: user?.email ?? null, mustChangePassword: !!pending, temporaryExpired: expiresAt !== null && temporaryPasswordExpired(expiresAt), temporaryExpiresAt: expiresAt, roles: grantableRoles(ctx), emailReady: emailConfigured() && !!appOrigin() };
}

/** "Create user account": a sign-in for an active employee who does not have one yet. */
export async function createEmployeeAccount(ctx: Context, raw: unknown) {
  if (!can(ctx, "hr.manage")) throw new HttpError(403, "Your account does not have permission to create sign-in accounts.");
  const input = z.object({ id: z.uuid(), roleId: z.enum(roleIds).default("security-officer") }).parse(raw);
  if (!grantableRoles(ctx).includes(input.roleId)) throw new HttpError(403, "Only an administrator can give a new account that role.");
  const person = await loadEmployee(ctx, input.id);
  if (person.status !== "active") throw new HttpError(409, "Activate the employee before creating their sign-in account.");
  if (person.user_id) throw new HttpError(409, "This employee already has a sign-in account. Use Reset password instead.");
  const email = person.email?.trim().toLowerCase();
  if (!email) throw new HttpError(400, "Add the employee's email address to their record first. Their sign-in details are sent there.");
  const origin = requireEmail();
  await requireStepUp(ctx.user.id, ctx.sessionId);

  const { auth, database: local } = await getLocalAuth();
  const existing = await local.get<{ id: string }>('SELECT id::text AS id FROM "user" WHERE lower(email)=lower(?)', [email]);
  if (existing) {
    // Someone who already signs in to this company (for example, invited earlier) is linked rather than given a second account.
    const { data: member } = await dbOf(ctx).from("organization_members").select("user_id").eq("organization_id", ctx.organization.id).eq("user_id", existing.id).maybeSingle();
    if (!member) throw new HttpError(409, "That email address already has a Vardren account. Invite them from Administration instead, then link the account here.");
    const { data: linked, error } = await dbOf(ctx).from("employees").update({ user_id: existing.id, updated_at: new Date().toISOString() }).eq("organization_id", ctx.organization.id).eq("id", person.id).is("user_id", null).select("id").maybeSingle();
    if (error || !linked) throw new HttpError(409, "That account is already linked to another employee.");
    await audit(ctx, "Employee linked to existing account", "employees", person.id);
    return { created: false, linked: true, emailed: false };
  }

  const name = `${person.first_name} ${person.last_name}`.trim();
  const password = generateTemporaryPassword();
  const expiresAt = Date.now() + TEMP_PASSWORD_HOURS * 3_600_000;
  const authContext = await auth.$context;
  const user = await authContext.internalAdapter.createUser({ email, name, emailVerified: true }, { method: "admin" });
  try {
    await authContext.internalAdapter.linkAccount({ userId: user.id, providerId: "credential", accountId: user.id, password: await authContext.password.hash(password) });
    await markTemporary(user.id, ctx, expiresAt);
    await provisionIdentity({ id: user.id, name });
    const { error: memberError } = await dbOf(ctx).from("organization_members").insert({ organization_id: ctx.organization.id, user_id: user.id, role: coarseRole(input.roleId), role_id: input.roleId, site_ids: person.site_ids ?? [] });
    if (memberError) throw new HttpError(409, "The account could not be added to this company. Refresh and try again.");
    const { data: linked } = await dbOf(ctx).from("employees").update({ user_id: user.id, updated_at: new Date().toISOString() }).eq("organization_id", ctx.organization.id).eq("id", person.id).is("user_id", null).select("id").maybeSingle();
    if (!linked) throw new HttpError(409, "Someone else linked an account to this employee at the same time. Refresh and check.");
  } catch (error) {
    // Leave nothing half made: no orphaned login, membership or temporary-password row.
    await dbOf(ctx).from("organization_members").delete().eq("organization_id", ctx.organization.id).eq("user_id", user.id).then(() => undefined, () => undefined);
    await local.run("DELETE FROM vardren_temp_passwords WHERE user_id=?", [user.id]).catch(() => undefined);
    await authContext.internalAdapter.deleteUser(user.id).catch(() => undefined);
    throw error;
  }
  await audit(ctx, "Sign-in account created", "employees", person.id);
  const emailed = await sendCredentials(ctx, person, email, password, expiresAt, false, origin);
  await audit(ctx, emailed ? "Sign-in details emailed" : "Sign-in details email failed", "employees", person.id);
  // If the email did not go, HR gets the temporary password once so they can hand it over privately. It is never stored or logged.
  return { created: true, linked: true, emailed, email, expiresAt, ...(emailed ? {} : { temporaryPassword: password }) };
}

/** "Reset password": a new temporary password for an employee who already has a sign-in. Signs them out everywhere. */
export async function resetEmployeePassword(ctx: Context, raw: unknown) {
  if (!can(ctx, "hr.manage")) throw new HttpError(403, "Your account does not have permission to reset passwords.");
  const { id } = z.object({ id: z.uuid() }).parse(raw);
  const person = await loadEmployee(ctx, id);
  if (!person.user_id) throw new HttpError(409, "This employee does not have a sign-in account yet.");
  if (person.status !== "active") throw new HttpError(409, "Only active employees can be issued a new password.");
  if (person.user_id === ctx.user.id) throw new HttpError(400, "Change your own password from Account security.");
  const userId = person.user_id;
  const { data: memberships } = await dbOf(ctx).from("organization_members").select("organization_id, role, support_grant_id").eq("user_id", userId);
  const rows = (memberships ?? []) as { organization_id: string; role: string; support_grant_id: string | null }[];
  const mine = rows.find((row) => row.organization_id === ctx.organization.id);
  if (!mine) throw new HttpError(409, "That sign-in no longer belongs to this company.");
  // One company must not be able to take over a sign-in that another company also relies on.
  if (rows.some((row) => row.organization_id !== ctx.organization.id || row.support_grant_id)) throw new HttpError(409, "This person's sign-in is also used with another organisation, so it cannot be reset here. They can use their recovery codes instead.");
  if (mine.role === "admin" && !can(ctx, "admin")) throw new HttpError(403, "Only an administrator can reset an administrator's password.");
  const origin = requireEmail();
  await requireStepUp(ctx.user.id, ctx.sessionId);

  const { auth, database: local } = await getLocalAuth();
  const user = await local.get<{ email: string }>('SELECT email FROM "user" WHERE id::text=?', [userId]);
  if (!user) throw new HttpError(404, "That sign-in account could not be found.");
  const password = generateTemporaryPassword();
  const expiresAt = Date.now() + TEMP_PASSWORD_HOURS * 3_600_000;
  const authContext = await auth.$context;
  const hash = await authContext.password.hash(password);
  await local.transaction(async (tx) => {
    const changed = await tx.run(`UPDATE "account" SET password=?, "updatedAt"=now() WHERE "userId"::text=? AND "providerId"='credential'`, [hash, userId]);
    if (!changed) await tx.run(`INSERT INTO "account"(id,"accountId","providerId","userId",password,"createdAt","updatedAt") VALUES(gen_random_uuid(),?,'credential',?::uuid,?,now(),now())`, [userId, userId, hash]);
    await tx.run(`DELETE FROM "session" WHERE "userId"::text=?`, [userId]);
    await tx.run("INSERT INTO vardren_temp_passwords(user_id,organization_id,issued_by,issued_at,expires_at) VALUES(?,?,?,?,?) ON CONFLICT(user_id) DO UPDATE SET organization_id=EXCLUDED.organization_id,issued_by=EXCLUDED.issued_by,issued_at=EXCLUDED.issued_at,expires_at=EXCLUDED.expires_at",
      [userId, ctx.organization.id, ctx.user.id, Date.now(), expiresAt]);
  });
  await audit(ctx, "Temporary password issued", "employees", person.id);
  const emailed = await sendCredentials(ctx, person, user.email, password, expiresAt, true, origin);
  await audit(ctx, emailed ? "Sign-in details emailed" : "Sign-in details email failed", "employees", person.id);
  return { emailed, email: user.email, expiresAt, ...(emailed ? {} : { temporaryPassword: password }) };
}

/** First sign-in: replace the temporary password with one the employee chooses. Other sessions are signed out. */
export async function changeTemporaryPassword(headers: Headers, raw: unknown) {
  const input = z.object({ currentPassword: z.string().min(1).max(128), newPassword: z.string().min(12, "Use at least 12 characters.").max(128) }).parse(raw);
  const session = await requireLocalUser(headers);
  const userId = String(session.user.id);
  const { database: local } = await getLocalAuth();
  if (await countAttempt(local, "temp-password:" + userId, 60_000) > 5) throw new HttpError(429, "Too many attempts. Try again in a minute.");
  const pending = await local.get<{ organization_id: string; expires_at: string | number }>("SELECT organization_id, expires_at FROM vardren_temp_passwords WHERE user_id=?", [userId]);
  if (!pending) throw new HttpError(409, "There is no temporary password to change.");
  if (temporaryPasswordExpired(Number(pending.expires_at))) throw new HttpError(403, "Your temporary password has expired. Ask HR to issue a new one.", { code: "TEMP_PASSWORD_EXPIRED" });
  const account = await local.get<{ password: string }>(`SELECT password FROM "account" WHERE "userId"::text=? AND "providerId"='credential'`, [userId]);
  if (!account || !await verifyPassword({ password: input.currentPassword, hash: account.password })) throw new HttpError(403, "The temporary password is not correct.");
  if (input.newPassword === input.currentPassword || await verifyPassword({ password: input.newPassword, hash: account.password })) throw new HttpError(400, "Choose a new password that is different from the temporary one.");
  const { auth } = await getLocalAuth();
  const hash = await (await auth.$context).password.hash(input.newPassword);
  await local.transaction(async (tx) => {
    await tx.run(`UPDATE "account" SET password=?, "updatedAt"=now() WHERE "userId"::text=? AND "providerId"='credential'`, [hash, userId]);
    await tx.run(`DELETE FROM "session" WHERE "userId"::text=? AND id::text<>?`, [userId, String(session.session.id)]);
    await tx.run("DELETE FROM vardren_temp_passwords WHERE user_id=?", [userId]);
  });
  await database().from("audit_events").insert({ organization_id: pending.organization_id, actor_id: userId, action: "Temporary password replaced", record_type: "member", record_id: userId });
  return null;
}
