import "server-only";
import { getLocalAuth } from "@/lib/local-auth/server";
import { temporaryPasswordExpired } from "@/domain/temp-password";
import { HttpError } from "./auth-session";

/** Blocks every workspace request until a temporary password has been replaced. */
export async function requirePermanentPassword(userId: string) {
  const { database: local } = await getLocalAuth();
  const pending = await local.get<{ expires_at: string | number }>("SELECT expires_at FROM vardren_temp_passwords WHERE user_id=?", [userId]);
  if (!pending) return;
  if (temporaryPasswordExpired(Number(pending.expires_at))) throw new HttpError(403, "Your temporary password has expired. Ask HR to issue a new one.", { code: "TEMP_PASSWORD_EXPIRED" });
  throw new HttpError(403, "Choose your own password to continue.", { code: "PASSWORD_CHANGE_REQUIRED" });
}
