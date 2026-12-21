import { betterAuth } from "better-auth";
import { APIError, createAuthMiddleware, getSessionFromCtx } from "better-auth/api";
import { twoFactor } from "better-auth/plugins";
import { getMigrations } from "better-auth/db/migration";
import { Pool, type QueryResultRow } from "pg";
import { trustedClientIpHeaders } from "./client-ip.ts";
import { describeAuthFailure } from "./diagnose.ts";
import { trustedOrigins } from "./origins.ts";
import { signupReservedForPlatform } from "./platform-admins.ts";
import { registrationClosedMessage, registrationRefused } from "./registration.ts";
import { breachCheckEnabled, breachCheckedPaths, isBreachedPassword } from "./breached-passwords.ts";
import { describeDevice, isNewDevice } from "./device.ts";

/**
 * Thin async wrapper around the Postgres pool so server code can run the same
 * kind of parameterised queries it used against the old local SQLite file.
 * Use `?` placeholders; they are converted to `$1, $2, ...`.
 */
export type AuthDatabase = {
  all<T extends QueryResultRow = QueryResultRow>(sql: string, params?: unknown[]): Promise<T[]>;
  get<T extends QueryResultRow = QueryResultRow>(sql: string, params?: unknown[]): Promise<T | undefined>;
  run(sql: string, params?: unknown[]): Promise<number>;
  transaction<T>(work: (tx: AuthDatabase) => Promise<T>): Promise<T>;
};

const numbered = (sql: string) => { let n = 0; return sql.replace(/\?/g, () => "$" + ++n); };

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Queryable = { query(text: string, values?: any[]): Promise<{ rows: any[]; rowCount: number | null }> };

function wrap(runner: Queryable, pool: Pool, inTransaction = false): AuthDatabase {
  const db: AuthDatabase = {
    async all(sql, params = []) { return (await runner.query(numbered(sql), params)).rows as never; },
    async get(sql, params = []) { return (await runner.query(numbered(sql), params)).rows[0] as never; },
    async run(sql, params = []) { return (await runner.query(numbered(sql), params)).rowCount ?? 0; },
    async transaction(work) {
      if (inTransaction) return work(db);
      const client = await pool.connect();
      try {
        await client.query("BEGIN");
        const result = await work(wrap(client, pool, true));
        await client.query("COMMIT");
        return result;
      } catch (error) {
        await client.query("ROLLBACK").catch(() => undefined);
        throw error;
      } finally {
        client.release();
      }
    },
  };
  return db;
}

/** Tables created by Better Auth plus Vardren's own server-only tables. */
const privateTables = ["user", "session", "account", "verification", "twoFactor", "rateLimit",
  "vardren_recovery", "vardren_limits", "vardren_devices", "vardren_pins", "vardren_session_locks", "vardren_stepups", "vardren_integration_secrets", "vardren_demo_requests", "vardren_temp_passwords"];

/**
 * TLS for the auth database. Password hashes and sessions travel on this connection, so the server's certificate should be
 * verified. Supabase signs its database certificates with its own CA, which is not in Node's default list: paste it
 * (Supabase > Project Settings > Database > SSL certificate) into DATABASE_CA_CERT and the connection is verified.
 * Without it the connection is still encrypted but not verified, and a warning is logged at start-up.
 */
export function databaseTls(caCert: string | undefined) {
  const ca = caCert?.trim().replace(/\\n/g, "\n");
  if (ca) {
    if (!ca.includes("-----BEGIN CERTIFICATE-----")) throw new Error("DATABASE_CA_CERT must be a PEM certificate (it starts with -----BEGIN CERTIFICATE-----).");
    return { ca, rejectUnauthorized: true };
  }
  return { rejectUnauthorized: false };
}

export async function createLocalAuth(connectionString: string, secret: string, baseURL: string) {
  if (secret.length < 48) throw new Error(`Local authentication requires a strong, persistent server secret: BETTER_AUTH_SECRET is ${secret.length} characters and needs at least 48.`);
  // Supabase's pooler presents a certificate that is not in Node's default roots.
  const url = new URL(connectionString);
  url.searchParams.delete("sslmode");
  const local = ["localhost", "127.0.0.1", "::1"].includes(url.hostname);
  const pool = new Pool({
    connectionString: url.toString(),
    max: 3,
    idleTimeoutMillis: 10_000,
    connectionTimeoutMillis: 10_000,
    ssl: local ? false : databaseTls(process.env.DATABASE_CA_CERT),
  });
  const secure = new URL(baseURL).protocol === "https:";
  const auth = betterAuth({
    appName: "Vardren",
    baseURL,
    secret,
    database: pool,
    trustedOrigins: trustedOrigins(baseURL, process.env.BETTER_AUTH_TRUSTED_ORIGINS ?? ""),
    emailAndPassword: { enabled: true, minPasswordLength: 12, maxPasswordLength: 128, revokeSessionsOnPasswordReset: true },
    session: { expiresIn: 8 * 60 * 60, disableSessionRefresh: true, freshAge: 15 * 60, cookieCache: { enabled: false } },
    rateLimit: {
      enabled: true, storage: "database", window: 60, max: 60,
      customRules: {
        "/sign-in/email": { window: 60, max: 5 },
        "/two-factor/*": { window: 60, max: 5 },
      },
    },
    advanced: {
      database: { generateId: "uuid" },
      cookiePrefix: "vardren",
      useSecureCookies: secure,
      defaultCookieAttributes: { httpOnly: true, sameSite: "lax", path: "/" },
      ipAddress: { ipAddressHeaders: trustedClientIpHeaders() },
    },
    plugins: [twoFactor({ issuer: "Vardren" })],
    databaseHooks: {
      session: { create: { async after(session) {
        // Tell the person when their account is signed in to from a browser and system they have not used before. Never blocks or fails the sign-in.
        void (async () => {
          try {
            const userId = String(session.userId);
            const [{ rows: earlier }, { rows: people }] = await Promise.all([
              pool.query("SELECT \"userAgent\" FROM \"session\" WHERE \"userId\"=$1 AND id<>$2 ORDER BY \"createdAt\" DESC LIMIT 50", [userId, String(session.id)]),
              pool.query("SELECT email, name FROM \"user\" WHERE id=$1", [userId]),
            ]);
            const person = people[0];
            const agent = (session.userAgent as string | null | undefined) ?? null;
            if (!person?.email || !isNewDevice(earlier.map((row) => row.userAgent as string | null), agent)) return;
            const { sendTemplate, appOrigin } = await import("@/server/email");
            await sendTemplate(String(person.email), "newDevice", { name: person.name as string | null, device: describeDevice(agent), when: Date.now(), url: `${appOrigin() ?? ""}/login` }, "Vardren");
          } catch (error) { console.warn(`[auth] New sign-in alert not sent: ${error instanceof Error ? error.message : "unknown error"}`); }
        })();
      } } },
      user: { create: { async before(user) {
        // Sign-up does not prove the person owns the address, so a platform administrator's email can never be claimed by a new account.
        if (signupReservedForPlatform(String(user.email ?? ""))) throw new APIError("FORBIDDEN", { message: "This email address cannot be used to create an account." });
      } } },
    },
    hooks: {
      before: createAuthMiddleware(async (ctx) => {
        // No public registration. A request that arrived over HTTP (ctx.request is set) may never create an account; only Vardren's own
        // invitation activation, which calls the API from the server after checking the invitation, gets through.
        if (registrationRefused(ctx.path, Boolean(ctx.request))) throw new APIError("FORBIDDEN", { message: registrationClosedMessage });
        if ((breachCheckedPaths as readonly string[]).includes(ctx.path) && breachCheckEnabled()) {
          const body = (ctx.body ?? {}) as { password?: unknown; newPassword?: unknown };
          const chosen = typeof body.newPassword === "string" ? body.newPassword : typeof body.password === "string" ? body.password : "";
          if (chosen && await isBreachedPassword(chosen)) throw new APIError("BAD_REQUEST", { message: "That password has appeared in a public data breach. Choose a different one that you do not use anywhere else." });
        }
        if (ctx.path !== "/change-password") return;
        // Someone on a temporary password from HR changes it through Vardren's own step, which also checks the expiry.
        const session = await getSessionFromCtx(ctx);
        if (!session) return;
        const pending = await pool.query("SELECT 1 FROM vardren_temp_passwords WHERE user_id=$1", [String(session.user.id)]).catch(() => ({ rowCount: 0 }));
        if (pending.rowCount) throw new APIError("FORBIDDEN", { message: "Choose your own password on the sign-in screen to replace your temporary password." });
      }),
    },
    onAPIError: { onError(error) { const found = describeAuthFailure(error); if (!/^(AUTH_UNKNOWN|DB_DUPLICATE)$/.test(found.code)) console.error(`[auth] ${found.code}: ${found.reason} Fix: ${found.fix}`); } },
  });
  // Every cold start used to re-run all migrations and DDL, which made the first sign-in slow.
  // One cheap query tells us the schema is already in place. Set VARDREN_RUN_MIGRATIONS=1 to force a full run after an upgrade.
  const found = await pool.query<{ count: string }>(
    "SELECT count(*)::text AS count FROM information_schema.tables WHERE table_schema = 'public' AND table_name = ANY($1)", [privateTables]);
  const ready = Number(found.rows[0]?.count) >= privateTables.length && process.env.VARDREN_RUN_MIGRATIONS !== "1";
  const database = wrap(pool, pool);
  if (!ready) {
    const migrations = await getMigrations(auth.options);
    if (migrations.toBeCreated.length || migrations.toBeAdded.length) await migrations.runMigrations();

    await database.run(`CREATE TABLE IF NOT EXISTS vardren_recovery (
      id TEXT PRIMARY KEY, user_id TEXT NOT NULL, token_hash TEXT NOT NULL UNIQUE, used_at BIGINT)`);
    await database.run(`CREATE INDEX IF NOT EXISTS vardren_recovery_user_idx ON vardren_recovery(user_id)`);
    await database.run(`CREATE TABLE IF NOT EXISTS vardren_limits (
      id TEXT PRIMARY KEY, attempts INTEGER NOT NULL, expires_at BIGINT NOT NULL)`);
    await database.run(`CREATE TABLE IF NOT EXISTS vardren_devices (
      id TEXT NOT NULL, organization_id TEXT NOT NULL, user_id TEXT NOT NULL, label TEXT NOT NULL,
      seen_at BIGINT NOT NULL, revoked_at BIGINT, PRIMARY KEY (id, organization_id))`);
    await database.run(`CREATE TABLE IF NOT EXISTS vardren_pins (
      user_id TEXT PRIMARY KEY, hash TEXT NOT NULL, salt TEXT NOT NULL, failed INTEGER NOT NULL DEFAULT 0,
      locked_until BIGINT, updated_at BIGINT NOT NULL)`);
    await database.run(`CREATE TABLE IF NOT EXISTS vardren_session_locks (
      session_id TEXT PRIMARY KEY, user_id TEXT NOT NULL, locked_at BIGINT NOT NULL)`);
    await database.run(`CREATE TABLE IF NOT EXISTS vardren_stepups (
      session_id TEXT PRIMARY KEY, user_id TEXT NOT NULL, expires_at BIGINT NOT NULL)`);
    await database.run(`CREATE TABLE IF NOT EXISTS vardren_integration_secrets (
      organization_id TEXT NOT NULL, integration TEXT NOT NULL, sealed BYTEA NOT NULL,
      PRIMARY KEY (organization_id, integration))`);
    await database.run(`CREATE TABLE IF NOT EXISTS vardren_demo_requests (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(), created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
      name TEXT NOT NULL, email TEXT NOT NULL, company TEXT NOT NULL, role TEXT, company_size TEXT,
      message TEXT, status TEXT NOT NULL DEFAULT 'new')`);
    // Added with the website redesign: where the company operates and which modules they asked about.
    await database.run(`ALTER TABLE vardren_demo_requests ADD COLUMN IF NOT EXISTS country TEXT, ADD COLUMN IF NOT EXISTS interests TEXT`);
    // A row here means the person signed in with a temporary password issued by HR and must choose their own before using the app.
    await database.run(`CREATE TABLE IF NOT EXISTS vardren_temp_passwords (
      user_id TEXT PRIMARY KEY, organization_id TEXT NOT NULL, issued_by TEXT NOT NULL,
      issued_at BIGINT NOT NULL, expires_at BIGINT NOT NULL)`);
    // These tables hold password hashes and sessions: keep them away from the
    // public Supabase API roles. The server connects as a role that bypasses RLS.
    await database.run(`DO $$ DECLARE t text; BEGIN
      FOREACH t IN ARRAY ARRAY[${privateTables.map((name) => `'${name}'`).join(",")}] LOOP
        IF to_regclass(format('public.%I', t)) IS NOT NULL THEN
          EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', t);
          IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN EXECUTE format('REVOKE ALL ON public.%I FROM anon', t); END IF;
          IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN EXECUTE format('REVOKE ALL ON public.%I FROM authenticated', t); END IF;
        END IF;
      END LOOP; END $$`);
  }
  return { auth, database };
}
