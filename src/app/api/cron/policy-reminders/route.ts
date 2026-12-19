import { timingSafeEqual } from "node:crypto";
import { database } from "@/server/database";
import { trackJob } from "@/server/job-status";
import { sweepPolicyReminders } from "@/server/policy-reminders";

function authorised(request: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || secret.length < 32) return false;
  const given = Buffer.from(request.headers.get("authorization") ?? "");
  const wanted = Buffer.from(`Bearer ${secret}`);
  return given.length === wanted.length && timingSafeEqual(given, wanted);
}

async function handle(request: Request) {
  if (!authorised(request)) return Response.json({ error: "Not authorised." }, { status: 401 });
  // Hourly backup for the sweep the app server runs itself (see instrumentation.ts). Safe to call more often: reminders are claimed once.
  try { return Response.json(await trackJob(database(), "policy-reminders", 3600, () => sweepPolicyReminders(database()))); }
  catch (error) { console.error("Policy reminder sweep failed", error instanceof Error ? error.message : "Unknown error"); return Response.json({ error: "The sweep could not run." }, { status: 500 }); }
}
export const GET = handle;
export const POST = handle;
