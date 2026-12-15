import "server-only";
import { trustedOrigins } from "@/lib/local-auth/origins";
import { getLocalAuth } from "@/lib/local-auth/server";
import { database } from "./database";
import { temporaryPasswordExpired } from "@/domain/temp-password";

export class HttpError extends Error {
  constructor(public status: number, message: string, public details?: unknown) { super(message); }
}

/**
 * The signed-in user. Someone still on a temporary password issued by HR is refused everywhere except the few places that
 * must work before they choose their own (changing it, the device PIN and the pending-records check), which pass
 * allowTemporaryPassword.
 */
export async function requireLocalUser(headers: Headers, options: { allowTemporaryPassword?: boolean } = {}) {
  const { auth, database: local } = await getLocalAuth();
  const session = await auth.api.getSession({ headers });
  if (!session) throw new HttpError(401, "Sign in to Vardren.");
  if (!options.allowTemporaryPassword) {
    const pending = await local.get<{ expires_at: string | number }>("SELECT expires_at FROM vardren_temp_passwords WHERE user_id=?", [String(session.user.id)]);
    if (pending) {
      if (temporaryPasswordExpired(Number(pending.expires_at))) throw new HttpError(403, "Your temporary password has expired. Ask HR to issue a new one.", { code: "TEMP_PASSWORD_EXPIRED" });
      throw new HttpError(403, "Choose your own password to continue.", { code: "PASSWORD_CHANGE_REQUIRED" });
    }
  }
  return session;
}

export async function provisionIdentity(user: { id: string; name: string }) {
  const db = database();
  const { error } = await db.from("app_users").upsert({ id: user.id }, { onConflict: "id", ignoreDuplicates: true });
  if (error) throw new Error(`Could not initialize the application identity: ${error.message}${/invalid path|api key|jwt|permission/i.test(error.message) ? " (check SUPABASE_URL is exactly https://<project-ref>.supabase.co and SUPABASE_SERVICE_ROLE_KEY is the secret key)" : ""}`);
  const { data: profile, error: lookupError } = await db.from("profiles").select("id").eq("id", user.id).maybeSingle();
  if (lookupError) throw new Error("Could not load the application profile.");
  if (!profile) {
    const { error: createError } = await db.from("profiles").insert({ id: user.id, full_name: user.name });
    if (createError) throw new Error("Could not initialize the application profile.");
  }
}

export function verifySameOrigin(request: Request) {
  const allowed = process.env.BETTER_AUTH_URL ? trustedOrigins(process.env.BETTER_AUTH_URL, process.env.BETTER_AUTH_TRUSTED_ORIGINS ?? "") : [new URL(request.url).origin];
  const origin = request.headers.get("origin");
  if (!origin || !allowed.includes(origin) || request.headers.get("sec-fetch-site") === "cross-site") {
    throw new HttpError(403, "This request must come from the Vardren application.");
  }
}
