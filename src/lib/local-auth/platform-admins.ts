/**
 * Who may open the Vardren platform console. PLATFORM_ADMIN_USER_IDS (account IDs) is the strongest form: an ID cannot be
 * claimed by signing up. PLATFORM_ADMIN_EMAILS still works, and because sign-up does not prove someone owns an address,
 * new accounts can never be created for a listed email (see createLocalAuth), so only accounts that already exist qualify.
 */
const list = (value: string | undefined) => (value ?? "").split(",").map((item) => item.trim().toLowerCase()).filter(Boolean);

export const platformAdminEmails = (env: Record<string, string | undefined> = process.env) => list(env.PLATFORM_ADMIN_EMAILS);
export const platformAdminUserIds = (env: Record<string, string | undefined> = process.env) => list(env.PLATFORM_ADMIN_USER_IDS);

export function isPlatformAdmin(user: { id: string; email?: string | null }, env: Record<string, string | undefined> = process.env) {
  const ids = platformAdminUserIds(env);
  if (ids.length) return ids.includes(String(user.id).toLowerCase());
  const email = String(user.email ?? "").toLowerCase();
  return !!email && platformAdminEmails(env).includes(email);
}

/** True when a new account for this email must be refused, so nobody can claim a platform administrator address. */
export function signupReservedForPlatform(email: string, env: Record<string, string | undefined> = process.env) {
  if (env.VARDREN_ALLOW_PLATFORM_ADMIN_SIGNUP === "1") return false;
  return platformAdminEmails(env).includes(email.trim().toLowerCase());
}
