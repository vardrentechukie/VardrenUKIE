/**
 * Turns an authentication start-up or database error into a reason that is safe to log and specific enough to fix.
 * Never includes the secret, the database password or the connection string. Pure, so it is unit tested.
 */
export type AuthDiagnosis = { code: string; reason: string; fix: string; warning?: boolean };

type Env = Record<string, string | undefined>;

/** Checks the three variables authentication needs before anything connects. Returns null when they look right. */
export function checkAuthEnv(env: Env): AuthDiagnosis | null {
  const warnings: AuthDiagnosis[] = [];
  const missing = (["BETTER_AUTH_SECRET", "BETTER_AUTH_URL", "DATABASE_URL"] as const).filter((key) => !env[key]?.trim());
  if (missing.length) return { code: "AUTH_ENV_MISSING", reason: `Missing variable(s): ${missing.join(", ")}.`, fix: "Add them in Railway > Variables and redeploy." };
  const secret = env.BETTER_AUTH_SECRET!.trim();
  if (secret.length < 48) return { code: "AUTH_SECRET_SHORT", reason: `BETTER_AUTH_SECRET is ${secret.length} characters; at least 48 are required.`, fix: "Generate one with `openssl rand -hex 32` (64 characters) and redeploy." };
  if (env.BETTER_AUTH_SECRET !== secret) return { code: "AUTH_SECRET_SPACES", reason: "BETTER_AUTH_SECRET has spaces or a line break at the start or end.", fix: "Paste it again without surrounding spaces or quotes." };
  let site: URL;
  try { site = new URL(env.BETTER_AUTH_URL!.trim()); } catch { return { code: "AUTH_URL_INVALID", reason: "BETTER_AUTH_URL is not a full web address.", fix: "Use the exact public address with https://, for example https://your-app.up.railway.app (no trailing slash)." }; }
  if (!["http:", "https:"].includes(site.protocol)) return { code: "AUTH_URL_INVALID", reason: "BETTER_AUTH_URL must start with https://.", fix: "Use the exact public address with https://." };
  if (site.pathname !== "/" || env.BETTER_AUTH_URL!.trim().endsWith("/")) warnings.push({ code: "AUTH_URL_PATH", reason: "BETTER_AUTH_URL has a path or trailing slash.", fix: "Use only the address, for example https://your-app.up.railway.app.", warning: true });
  const raw = env.DATABASE_URL!.trim();
  if (/^["']|["']$/.test(raw)) return { code: "DB_URL_QUOTED", reason: "DATABASE_URL is wrapped in quotes.", fix: "Remove the quotes in Railway > Variables." };
  if (/\[YOUR-PASSWORD\]|YOUR[-_]PASSWORD/i.test(raw)) return { code: "DB_PASSWORD_PLACEHOLDER", reason: "DATABASE_URL still contains the [YOUR-PASSWORD] placeholder.", fix: "Replace it with your database password (Supabase > Project Settings > Database to reset it)." };
  let db: URL;
  try { db = new URL(raw); } catch { return { code: "DB_URL_INVALID", reason: "DATABASE_URL cannot be read as a connection address. This usually means the password contains characters such as @ # / ? : that are not URL-encoded.", fix: "Reset the database password to letters and numbers only, or URL-encode it, then update DATABASE_URL." }; }
  if (db.hash || (raw.match(/@/g)?.length ?? 0) > 1) return { code: "DB_URL_INVALID", reason: "DATABASE_URL is read wrongly because the password contains characters such as @ # / ? : that are not URL-encoded.", fix: "Reset the database password to letters and numbers only, or URL-encode it, then update DATABASE_URL." };
  if (!/^postgres(ql)?:$/.test(db.protocol)) return { code: "DB_URL_INVALID", reason: "DATABASE_URL must start with postgresql://.", fix: "Copy the Session pooler URI from Supabase > Connect." };
  if (/^db\.[a-z0-9]+\.supabase\.co$/.test(db.hostname)) warnings.push({ code: "DB_DIRECT_IPV6", reason: "DATABASE_URL uses Supabase's direct connection (db.<project>.supabase.co), which is IPv6-only and not reachable from Railway.", fix: "Use the Session pooler URI from Supabase > Connect (host ends in pooler.supabase.com, port 5432).", warning: true });
  if (/pooler\.supabase\.com$/.test(db.hostname) && !db.username.includes(".")) warnings.push({ code: "DB_POOLER_USER", reason: "The pooler user name must include the project, like postgres.<project-ref>.", fix: "Copy the Session pooler URI from Supabase > Connect exactly as shown.", warning: true });
  return warnings[0] ?? null;
}

/** Explains an error thrown while connecting or querying. */
export function describeAuthFailure(error: unknown): AuthDiagnosis {
  const e = (error ?? {}) as { code?: string; message?: string; errno?: string; diagnosis?: AuthDiagnosis };
  if (e.diagnosis) return e.diagnosis;
  const message = String(e.message ?? "");
  const code = String(e.code ?? e.errno ?? "");
  if (/Authentication is not configured/.test(message)) return { code: "AUTH_ENV_MISSING", reason: "BETTER_AUTH_SECRET, BETTER_AUTH_URL or DATABASE_URL is missing.", fix: "Add them in Railway > Variables and redeploy." };
  if (/strong, persistent server secret/.test(message)) return { code: "AUTH_SECRET_SHORT", reason: "BETTER_AUTH_SECRET is shorter than 48 characters.", fix: "Generate one with `openssl rand -hex 32` and redeploy." };
  if (code === "28P01" || /password authentication failed/i.test(message)) return { code: "DB_PASSWORD_WRONG", reason: "The database rejected the password in DATABASE_URL.", fix: "Reset the database password in Supabase > Project Settings > Database and update DATABASE_URL." };
  if (/Tenant or user not found/i.test(message)) return { code: "DB_POOLER_USER", reason: "The Supabase pooler did not recognise the user in DATABASE_URL.", fix: "Copy the Session pooler URI from Supabase > Connect exactly; the user looks like postgres.<project-ref>." };
  if (code === "ENOTFOUND" || code === "EAI_AGAIN") return { code: "DB_HOST_NOT_FOUND", reason: "The database host in DATABASE_URL could not be found.", fix: "Copy the Session pooler URI from Supabase > Connect." };
  if (code === "ENETUNREACH" || code === "EHOSTUNREACH") return { code: "DB_DIRECT_IPV6", reason: "The database address is not reachable from this server (often the IPv6-only direct connection).", fix: "Use the Session pooler URI (host ends in pooler.supabase.com, port 5432)." };
  if (code === "ECONNREFUSED" || code === "ETIMEDOUT" || /timeout/i.test(message)) return { code: "DB_UNREACHABLE", reason: "The database did not answer in time.", fix: "Check the Supabase project is not paused and that DATABASE_URL uses the Session pooler on port 5432." };
  if (code === "3D000") return { code: "DB_NAME_WRONG", reason: "The database name in DATABASE_URL does not exist.", fix: "The name at the end of the URI should be postgres." };
  if (code === "42P01") return { code: "DB_TABLE_MISSING", reason: "A required table is missing.", fix: "Apply every migration in supabase/migrations, or set VARDREN_RUN_MIGRATIONS=1 once and redeploy." };
  if (code === "42501") return { code: "DB_PERMISSION", reason: "The database user lacks permission on an authentication table.", fix: "Use the postgres user from the Session pooler URI." };
  if (code === "23505") return { code: "DB_DUPLICATE", reason: "A record with this value already exists.", fix: "The email may already be registered: try signing in or resetting the password." };
  if (/Invalid URL/i.test(message)) return { code: "DB_URL_INVALID", reason: "A connection address could not be read (often a password with unencoded special characters).", fix: "Reset the database password to letters and numbers, then update DATABASE_URL." };
  return { code: code ? `ERR_${code}` : "AUTH_UNKNOWN", reason: (message.replace(/postgres(ql)?:\/\/\S+/gi, "[connection string]").slice(0, 200) || "Unknown error."), fix: "Check the Railway logs above this line and the variables in docs/deploy-railway.md." };
}

export const userFacingAuthError = "Sign-in is not available right now because the server is not set up correctly. Your administrator can find the reason in the server logs.";

/**
 * Sign-in accounts live in DATABASE_URL and everything else goes through SUPABASE_URL. They must be the same Supabase project,
 * otherwise accounts are created in one database and the company in another.
 */
export function checkSameProject(env: Env): AuthDiagnosis | null {
  const raw = env.SUPABASE_URL?.trim();
  if (!raw) return null;
  let api: URL;
  try { api = new URL(raw); } catch { return { code: "SUPABASE_URL_INVALID", reason: "SUPABASE_URL is not a web address.", fix: "Use https://<project-ref>.supabase.co from Supabase > Project Settings > Data API." }; }
  if (api.pathname !== "/" || api.search) return { code: "SUPABASE_URL_PATH", reason: `SUPABASE_URL has "${api.pathname}" on the end.`, fix: "Use only https://<project-ref>.supabase.co, with nothing after .co." };
  const ref = /^([a-z0-9]+)\.supabase\.co$/.exec(api.hostname)?.[1];
  let db: URL;
  try { db = new URL(env.DATABASE_URL?.trim() ?? ""); } catch { return null; }
  const dbRef = /^postgres\.([a-z0-9]+)$/.exec(decodeURIComponent(db.username))?.[1] ?? /^db\.([a-z0-9]+)\.supabase\.co$/.exec(db.hostname)?.[1] ?? null;
  if (!/supabase\.(co|com)$/.test(db.hostname)) return { code: "DB_NOT_SUPABASE", reason: `DATABASE_URL points at ${db.hostname}, not your Supabase project. Accounts would be created in a different database from your company data.`, fix: "Set DATABASE_URL to the Session pooler URI of the same Supabase project as SUPABASE_URL (and remove any Railway Postgres reference)." };
  if (ref && dbRef && ref !== dbRef) return { code: "DB_PROJECT_MISMATCH", reason: `DATABASE_URL is Supabase project ${dbRef} but SUPABASE_URL is project ${ref}.`, fix: "Use the Session pooler URI and API URL from the same Supabase project." };
  return null;
}
