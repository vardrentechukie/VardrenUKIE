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
  if (process.env.VARDREN_DB_ISOLATION) {
    const { checkIsolation } = await import("./server/tenant-db");
    const isolation = await checkIsolation();
    if (isolation.enabled) console.log(`[startup] Database-level company isolation is on for: ${isolation.groups.join(", ")}.`);
    else console.error(`[startup] VARDREN_DB_ISOLATION is set but isolation cannot run${"problem" in isolation ? ` (${isolation.problem})` : ""}. Requests to those tables will fail until this is fixed. Apply supabase/migrations/20261216020000_tenant_isolation_suite.sql, or unset VARDREN_DB_ISOLATION to go back to the previous behaviour.`);
  }
  if (process.env.VARDREN_DISABLE_SAFETY_SWEEP === "1") return;
  const { database } = await import("./server/database");
  const { sweepLoneWorkers } = await import("./server/field-ops");
  const { sweepDuty } = await import("./server/duty");
  const { trackJob } = await import("./server/job-status");
  let running = false;
  const tick = async () => {
    if (running) return;
    running = true;
    try { await trackJob(database(), "lone-worker-sweep", 60, () => sweepLoneWorkers(database())); }
    catch (error) { console.error("Lone-worker sweep failed:", error instanceof Error ? error.message : "Unknown error"); }
    try { await trackJob(database(), "duty-sweep", 60, () => sweepDuty(database())); }
    catch (error) { console.error("Book-on and check-call sweep failed:", error instanceof Error ? error.message : "Unknown error"); }
    finally { running = false; }
  };
  setInterval(tick, 60_000).unref?.();
  // Candidate retention is not safety-critical: check hourly, on its own timer so it never delays the safety checks.
  const { sweepCandidateRetention } = await import("./server/candidate-retention");
  let retaining = false;
  const retain = async () => {
    if (retaining) return;
    retaining = true;
    try { await trackJob(database(), "candidate-retention", 3600, () => sweepCandidateRetention(database())); }
    catch (error) { console.error("Candidate retention sweep failed:", error instanceof Error ? error.message : "Unknown error"); }
    finally { retaining = false; }
  };
  setInterval(retain, 3_600_000).unref?.();
  // Policy reminders are not safety-critical: check hourly, on their own timer so a slow sweep never delays the safety checks.
  const { sweepPolicyReminders } = await import("./server/policy-reminders");
  let reminding = false;
  const remind = async () => {
    if (reminding) return;
    reminding = true;
    try { await trackJob(database(), "policy-reminders", 3600, () => sweepPolicyReminders(database())); }
    catch (error) { console.error("Policy reminder sweep failed:", error instanceof Error ? error.message : "Unknown error"); }
    finally { reminding = false; }
  };
  setInterval(remind, 3_600_000).unref?.();
}
