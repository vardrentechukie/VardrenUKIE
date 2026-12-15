/**
 * Runs once when the Next.js server starts. On the persistent Node server (Railway or local) it checks lone-worker
 * timers every minute, so an officer who stops responding is escalated to control even if their phone is off.
 */
export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  // Check the sign-in configuration at start-up so a bad variable shows in the deploy logs straight away, not at the first signup.
  const { checkAuthEnv, checkSameProject } = await import("./lib/local-auth/diagnose");
  const projectProblem = checkSameProject(process.env);
  if (projectProblem) console.error(`[startup] Database settings disagree. ${projectProblem.code}: ${projectProblem.reason} Fix: ${projectProblem.fix}`);
  const authProblem = checkAuthEnv(process.env);
  if (authProblem) console.error(`[startup] ${authProblem.warning ? "Warning" : "Sign-in will not work"}. ${authProblem.code}: ${authProblem.reason} Fix: ${authProblem.fix}`);
  else console.log("[startup] Sign-in configuration looks complete.");
  if (process.env.DATABASE_URL && !/@(localhost|127\.0\.0\.1|\[::1\])[:/]/.test(process.env.DATABASE_URL) && !process.env.DATABASE_CA_CERT) console.warn("[startup] Warning: DATABASE_CA_CERT is not set, so the sign-in database's certificate is not verified. Paste Supabase's SSL certificate (Project Settings > Database) into DATABASE_CA_CERT.");
  const missing = ["SUPABASE_URL", "SUPABASE_SERVICE_ROLE_KEY"].filter((key) => !process.env[key]);
  if (missing.length) { console.error(`[startup] Missing variable(s): ${missing.join(", ")}. Records, uploads and the lone-worker sweep will not work.`); return; }
  if (!/^https:\/\/[a-z0-9]+\.supabase\.co\/?$/.test(process.env.SUPABASE_URL!.trim())) console.error("[startup] Warning: SUPABASE_URL should look like https://<project-ref>.supabase.co (Supabase > Project Settings > Data API).");
  if (process.env.VARDREN_DISABLE_SAFETY_SWEEP === "1") return;
  const { database } = await import("./server/database");
  const { sweepLoneWorkers } = await import("./server/field-ops");
  let running = false;
  const tick = async () => {
    if (running) return;
    running = true;
    try { await sweepLoneWorkers(database()); }
    catch (error) { console.error("Lone-worker sweep failed:", error instanceof Error ? error.message : "Unknown error"); }
    finally { running = false; }
  };
  setInterval(tick, 60_000).unref?.();
}
