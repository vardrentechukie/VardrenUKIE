import { createHash } from "node:crypto";

/**
 * Rejects passwords that appear in public breach lists, using the Have I Been Pwned range API.
 * Only the first five characters of the password's SHA-1 hash leave the server, never the password or the full hash.
 * If the service cannot be reached the check is skipped and logged, so an outage never stops people signing up or changing a password.
 */
export const breachCheckedPaths = ["/sign-up/email", "/change-password", "/reset-password"] as const;
const endpoint = "https://api.pwnedpasswords.com/range/";

export async function isBreachedPassword(password: string, fetchImpl: typeof fetch = fetch): Promise<boolean> {
  const hash = createHash("sha1").update(password).digest("hex").toUpperCase();
  const prefix = hash.slice(0, 5);
  const suffix = hash.slice(5);
  try {
    const response = await fetchImpl(endpoint + prefix, { headers: { "Add-Padding": "true", "User-Agent": "Vardren password check" }, signal: AbortSignal.timeout(3000) });
    if (!response.ok) { console.warn(`[auth] Breached password check skipped: service answered ${response.status}.`); return false; }
    const text = await response.text();
    return text.split(/\r?\n/).some((line) => {
      const [found, count] = line.trim().split(":");
      return found?.toUpperCase() === suffix && Number(count) > 0;
    });
  } catch (error) {
    console.warn(`[auth] Breached password check skipped: ${error instanceof Error ? error.message : "service unreachable"}.`);
    return false;
  }
}

export const breachCheckEnabled = (env: Record<string, string | undefined> = process.env) => env.PASSWORD_BREACH_CHECK !== "off";
