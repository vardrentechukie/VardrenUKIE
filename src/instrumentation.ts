/**
 * Runs once when the Next.js server starts. On the persistent Node server (Railway or local) it checks lone-worker
 * timers every minute, so an officer who stops responding is escalated to control even if their phone is off.
 */
export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs" || !process.env.SUPABASE_URL || !process.env.SUPABASE_SERVICE_ROLE_KEY) return;
  if (process.env.VARDREN_DISABLE_SAFETY_SWEEP === "1") return;
  const { database } = await import("./server/database");
  const { sweepLoneWorkers } = await import("./server/field-ops");
  let running = false;
  const tick = async () => {
    if (running) return;
    running = true;
    try { await sweepLoneWorkers(database()); }
    catch (error) { console.error("Lone-worker sweep failed", error instanceof Error ? error.message : "Unknown error"); }
    finally { running = false; }
  };
  setInterval(tick, 60_000).unref?.();
}
