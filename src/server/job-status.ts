import "server-only";

type Rpc = { rpc(name: string, args: Record<string, unknown>): PromiseLike<{ error: unknown }> };

/**
 * Runs a recurring job and records how it went, so the Platform Console can show a stalled or failing job.
 * Recording is best-effort and never changes what the job does: if it cannot be written (for instance the migration is not applied),
 * the job still runs and any error from the job itself is thrown to the caller exactly as before.
 */
export async function trackJob<T>(db: unknown, job: string, everySeconds: number, run: () => Promise<T>): Promise<T> {
  const started = Date.now();
  let failure: unknown = null; let result: T | undefined;
  try { result = await run(); } catch (error) { failure = error; }
  try {
    const message = failure instanceof Error ? failure.message : failure ? "Unknown error" : null;
    await (db as Rpc).rpc("record_job_run", { p_job: job, p_every: everySeconds, p_ok: failure === null, p_duration_ms: Math.min(Date.now() - started, 2_000_000_000), p_error: message });
  } catch { /* monitoring must never stop the job */ }
  if (failure !== null) throw failure;
  return result as T;
}
