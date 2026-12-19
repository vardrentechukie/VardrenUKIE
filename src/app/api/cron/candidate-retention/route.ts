import { timingSafeEqual } from "node:crypto";
import { database } from "@/server/database";
import { trackJob } from "@/server/job-status";
import { sweepCandidateRetention } from "@/server/candidate-retention";

function authorised(request: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || secret.length < 32) return false;
  const given = Buffer.from(request.headers.get("authorization") ?? "");
  const wanted = Buffer.from(`Bearer ${secret}`);
  return given.length === wanted.length && timingSafeEqual(given, wanted);
}

async function handle(request: Request) {
  if (!authorised(request)) return Response.json({ error: "Not authorised." }, { status: 401 });
  // Hourly backup for the sweep the app server runs itself (see instrumentation.ts). Safe to repeat.
  try { return Response.json(await trackJob(database(), "candidate-retention", 3600, () => sweepCandidateRetention(database()))); }
  catch (error) { console.error("Candidate retention sweep failed", error instanceof Error ? error.message : "Unknown error"); return Response.json({ error: "The sweep could not run." }, { status: 500 }); }
}
export const GET = handle;
export const POST = handle;
