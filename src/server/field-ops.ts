import "server-only";
import { z } from "zod";
import { can, type Context } from "./context";
import { HttpError } from "./auth-session";
import { dbOf, type Db } from "./chat";
import { entitledApps, insertRecord, loadRow, myEmployee, patchRecord, recordPayload, type EmployeeRow, type RecordRow } from "./suite";
import { notifyLeads } from "./notifications";
import { clockOutProblem, summariseAttendance } from "@/domain/attendance";
import { finishOutcome, matchScan, routeCheckpoints, scanLine, type Checkpoint, type Scan } from "@/domain/patrol";

/**
 * Frontline workflows that officers run from the mobile app: clocking in and out, patrol scanning and lone-worker safety.
 * Each action checks its own permissions and writes through the shared record engine, so every change keeps history and an audit entry.
 */

const uuid = z.uuid();
const position = z.object({ lat: z.number().min(-90).max(90), lng: z.number().min(-180).max(180), accuracy: z.number().min(0).max(100_000).optional() }).optional();
const nowIso = () => new Date().toISOString();

async function activeEmployee(ctx: Context): Promise<EmployeeRow> {
  const me = await myEmployee(ctx);
  if (!me) throw new HttpError(409, "Your account is not linked to an employee record. Ask HR to link it.");
  if (me.status !== "active") throw new HttpError(409, "Your employee record is not active yet. Ask HR to complete your onboarding.");
  return me;
}

function siteFor(ctx: Context, me: EmployeeRow, wanted: string | null | undefined) {
  if (!wanted) return null;
  if (!ctx.sites.some((site: { id: string }) => site.id === wanted)) throw new HttpError(403, "You do not have access to that site.");
  if (me.site_ids.length && !me.site_ids.includes(wanted)) throw new HttpError(403, "You are not authorised to work at that site.");
  return wanted;
}

async function mine(ctx: Context, collection: string, me: EmployeeRow, statuses: string[], limit = 20): Promise<RecordRow[]> {
  const { data, error } = await dbOf(ctx).from("suite_records").select("*").eq("organization_id", ctx.organization.id).eq("collection", collection).eq("employee_id", me.id).in("status", statuses).order("created_at", { ascending: false }).limit(limit);
  if (error) throw new HttpError(409, "Your records could not be loaded.");
  return (data ?? []) as RecordRow[];
}

async function ownRow(ctx: Context, id: string, collection: string, me: EmployeeRow) {
  const row = await loadRow(ctx, id);
  if (row.collection !== collection || row.employee_id !== me.id) throw new HttpError(404, "Not found.");
  return row;
}

// ------------------------------------------------------------------ time and attendance
async function attendanceMine(ctx: Context) {
  const me = await myEmployee(ctx);
  if (!me) return { linked: false, open: null, recent: [] };
  const recent = await mine(ctx, "attendance", me, ["clocked-in", "completed", "approved", "disputed"], 10);
  return { linked: true, active: me.status === "active", open: recent.find((row) => row.status === "clocked-in") ?? null, recent };
}

const clockInInput = z.object({ siteId: uuid.nullish(), shiftRef: z.string().trim().max(60).optional(), position });
async function clockIn(ctx: Context, raw: unknown) {
  const input = clockInInput.parse(raw);
  const me = await activeEmployee(ctx);
  if ((await mine(ctx, "attendance", me, ["clocked-in"], 1)).length) throw new HttpError(409, "You are already clocked in. Clock out first.");
  const siteId = siteFor(ctx, me, input.siteId);
  const at = nowIso();
  const data: Record<string, unknown> = { date: at.slice(0, 10), clockIn: at, breakMinutes: 0, method: input.position ? "Location" : "Self (app)", shiftRef: input.shiftRef || undefined };
  if (input.position) data.notes = `Clock-in location ${input.position.lat.toFixed(5)},${input.position.lng.toFixed(5)}${input.position.accuracy ? ` ±${Math.round(input.position.accuracy)}m` : ""}`;
  return recordPayload(await insertRecord(ctx, "attendance", { employeeId: me.id, siteId, data, note: "Clocked in" }));
}

const clockOutInput = z.object({ breakMinutes: z.number().int().min(0).max(720).default(0), notes: z.string().trim().max(1000).optional(), position });
async function clockOut(ctx: Context, raw: unknown) {
  const input = clockOutInput.parse(raw);
  const me = await activeEmployee(ctx);
  const [open] = await mine(ctx, "attendance", me, ["clocked-in"], 1);
  if (!open) throw new HttpError(409, "You are not clocked in.");
  const at = nowIso();
  const problem = clockOutProblem(String(open.data.clockIn), at, input.breakMinutes);
  if (problem) throw new HttpError(409, problem);
  const lines = [open.data.notes, input.position ? `Clock-out location ${input.position.lat.toFixed(5)},${input.position.lng.toFixed(5)}${input.position.accuracy ? ` ±${Math.round(input.position.accuracy)}m` : ""}` : null, input.notes].filter(Boolean);
  return recordPayload(await patchRecord(ctx, open, { status: "completed", data: { ...open.data, clockOut: at, breakMinutes: input.breakMinutes, notes: lines.join("\n") || undefined }, note: "Clocked out" }));
}

const generateInput = z.object({ periodStart: z.string().regex(/^\d{4}-\d{2}-\d{2}$/), periodEnd: z.string().regex(/^\d{4}-\d{2}-\d{2}$/), employeeId: uuid.optional() });
/** Builds submitted timesheets from completed and approved attendance. People who already have a timesheet for the period are skipped. */
async function generateTimesheets(ctx: Context, raw: unknown) {
  const input = generateInput.parse(raw);
  if (!can(ctx, "workforce.manage") && !can(ctx, "payroll.manage")) throw new HttpError(403, "Your account does not have permission to create timesheets.");
  if (input.periodEnd < input.periodStart) throw new HttpError(400, "The period end cannot be before its start.");
  if ((Date.parse(input.periodEnd) - Date.parse(input.periodStart)) / 86_400_000 > 62) throw new HttpError(400, "A timesheet period can be at most two months.");
  const db = dbOf(ctx);
  let query = db.from("suite_records").select("*").eq("organization_id", ctx.organization.id).eq("collection", "attendance").in("status", ["completed", "approved"]).limit(5000);
  if (input.employeeId) query = query.eq("employee_id", input.employeeId);
  const { data: rows, error } = await query;
  if (error) throw new HttpError(409, "Attendance could not be loaded.");
  const byPerson = new Map<string, RecordRow[]>();
  for (const row of (rows ?? []) as RecordRow[]) {
    const day = String(row.data.date ?? "");
    if (!row.employee_id || day < input.periodStart || day > input.periodEnd) continue;
    byPerson.set(row.employee_id, [...(byPerson.get(row.employee_id) ?? []), row]);
  }
  const { data: existing } = await db.from("suite_records").select("employee_id, data, status").eq("organization_id", ctx.organization.id).eq("collection", "timesheets").in("status", ["submitted", "approved"]).limit(5000);
  const covered = new Set(((existing ?? []) as { employee_id: string; data: Record<string, unknown> }[]).filter((row) => row.data.periodStart === input.periodStart && row.data.periodEnd === input.periodEnd).map((row) => row.employee_id));
  const { data: people } = await db.from("employees").select("id, contracted_hours, first_name, last_name").eq("organization_id", ctx.organization.id).in("id", [...byPerson.keys()].length ? [...byPerson.keys()] : ["00000000-0000-0000-0000-000000000000"]);
  const contracted = new Map(((people ?? []) as { id: string; contracted_hours: number | null }[]).map((person) => [person.id, person.contracted_hours === null ? null : Number(person.contracted_hours)]));
  const created: string[] = [], skipped: string[] = [];
  let incomplete = 0;
  for (const [employeeId, entries] of byPerson) {
    if (covered.has(employeeId)) { skipped.push(employeeId); continue; }
    const summary = summariseAttendance(entries.map((row) => row.data), { contractedHoursPerWeek: contracted.get(employeeId) ?? null, periodStart: input.periodStart, periodEnd: input.periodEnd });
    incomplete += summary.skipped;
    if (!summary.entries) continue;
    const refs = entries.map((row) => row.reference).sort().join(", ");
    const row = await insertRecord(ctx, "timesheets", { employeeId, siteId: null, data: { periodStart: input.periodStart, periodEnd: input.periodEnd, hours: summary.hours, overtimeHours: summary.overtimeHours, notes: `Generated from ${summary.entries} attendance record${summary.entries === 1 ? "" : "s"}: ${refs}`.slice(0, 7900) }, note: "Generated from attendance" });
    created.push(row.reference);
  }
  return { created, skipped: skipped.length, incomplete };
}

// ------------------------------------------------------------------ patrols
async function requirePatrols(ctx: Context) {
  if (!(await entitledApps(ctx)).has("patrols")) throw new HttpError(403, "Patrols is not enabled for this company.");
  if (!can(ctx, "ops.core")) throw new HttpError(403, "Your account does not have permission to run patrols.");
}

type CheckpointRow = RecordRow & { data: { name?: string; route?: string; order?: number; method?: string; code?: string; locationNotes?: string } };
const toCheckpoint = (row: CheckpointRow): Checkpoint => ({ id: row.id, name: String(row.data.name ?? row.reference), route: String(row.data.route ?? ""), order: Number(row.data.order ?? 0), method: String(row.data.method ?? "Manual entry"), code: row.data.code ? String(row.data.code) : null });

async function siteCheckpoints(ctx: Context, siteId: string): Promise<CheckpointRow[]> {
  const { data, error } = await dbOf(ctx).from("suite_records").select("*").eq("organization_id", ctx.organization.id).eq("collection", "checkpoints").eq("site_id", siteId).eq("status", "active").limit(1000);
  if (error) throw new HttpError(409, "Checkpoints could not be loaded.");
  return (data ?? []) as CheckpointRow[];
}

async function routeFor(ctx: Context, run: RecordRow) {
  const all = await siteCheckpoints(ctx, String(run.site_id));
  const checkpoints = all.map(toCheckpoint);
  const route = routeCheckpoints(checkpoints, { reference: String(run.data.routeRef ?? ""), name: String(run.data.route ?? "") });
  return { all: checkpoints, route, notes: new Map(all.map((row) => [row.id, String(row.data.locationNotes ?? "")])) };
}

const scansOf = (run: RecordRow): Scan[] => Array.isArray(run.data.scanLog) ? (run.data.scanLog as Scan[]) : [];

async function presentRun(ctx: Context, run: RecordRow) {
  const { route, notes } = await routeFor(ctx, run);
  const scans = scansOf(run);
  return { ...recordPayload(run), checkpoints: route.map((cp) => ({ id: cp.id, name: cp.name, order: cp.order, method: cp.method, hasCode: !!cp.code, where: notes.get(cp.id) || null, scannedAt: scans.find((scan) => scan.checkpointId === cp.id)?.at ?? null, scanMethod: scans.find((scan) => scan.checkpointId === cp.id)?.method ?? null })) };
}

async function patrolsAvailable(ctx: Context, raw: unknown) {
  await requirePatrols(ctx);
  const { siteId } = z.object({ siteId: uuid }).parse(raw);
  if (!ctx.sites.some((site: { id: string }) => site.id === siteId)) throw new HttpError(403, "You do not have access to that site.");
  const { data, error } = await dbOf(ctx).from("suite_records").select("*").eq("organization_id", ctx.organization.id).eq("collection", "patrol-routes").eq("site_id", siteId).eq("status", "active").limit(200);
  if (error) throw new HttpError(409, "Routes could not be loaded.");
  const checkpoints = (await siteCheckpoints(ctx, siteId)).map(toCheckpoint);
  const me = await myEmployee(ctx);
  const active = me ? (await mine(ctx, "patrol-runs", me, ["in-progress"], 5)) : [];
  return {
    routes: ((data ?? []) as RecordRow[]).map((row) => ({ id: row.id, reference: row.reference, name: String(row.data.name ?? row.reference), estimatedMinutes: row.data.estimatedMinutes ?? null, instructions: row.data.instructions ?? null, checkpoints: routeCheckpoints(checkpoints, { reference: row.reference, name: String(row.data.name ?? "") }).length })),
    active: await Promise.all(active.map((run) => presentRun(ctx, run))),
  };
}

async function patrolStart(ctx: Context, raw: unknown) {
  await requirePatrols(ctx);
  const { routeId } = z.object({ routeId: uuid }).parse(raw);
  const me = await activeEmployee(ctx);
  const route = await loadRow(ctx, routeId);
  if (route.collection !== "patrol-routes" || route.status !== "active") throw new HttpError(404, "That route is not available.");
  const siteId = siteFor(ctx, me, route.site_id);
  if (!siteId) throw new HttpError(409, "This route has no site.");
  if ((await mine(ctx, "patrol-runs", me, ["in-progress"], 1)).length) throw new HttpError(409, "Finish or abort your current patrol first.");
  const name = String(route.data.name ?? route.reference);
  const checkpoints = routeCheckpoints((await siteCheckpoints(ctx, siteId)).map(toCheckpoint), { reference: route.reference, name });
  if (!checkpoints.length) throw new HttpError(409, "This route has no active checkpoints. Ask a supervisor to add them.");
  const run = await insertRecord(ctx, "patrol-runs", { employeeId: me.id, siteId, data: { route: name, routeRef: route.reference, startedAt: nowIso(), checkpointsDone: 0, missedCheckpoints: 0, scanLog: [] }, note: "Patrol started" });
  return presentRun(ctx, run);
}

const scanInput = z.object({ runId: uuid, code: z.string().trim().max(500).optional(), checkpointId: uuid.optional(), method: z.enum(["QR code", "NFC tag", "Manual entry"]), reason: z.string().trim().max(500).optional(), position });
async function patrolScan(ctx: Context, raw: unknown) {
  await requirePatrols(ctx);
  const input = scanInput.parse(raw);
  const me = await activeEmployee(ctx);
  const run = await ownRow(ctx, input.runId, "patrol-runs", me);
  if (run.status !== "in-progress") throw new HttpError(409, "This patrol has finished.");
  const { all, route } = await routeFor(ctx, run);
  const done = scansOf(run);
  let checkpoint: Checkpoint;
  if (input.method === "Manual entry") {
    // Manual confirmation is allowed only where the checkpoint is set up for it, or with a recorded reason (damaged or missing tag).
    const target = route.find((cp) => cp.id === input.checkpointId);
    if (!target) throw new HttpError(404, "That checkpoint is not on this route.");
    if (target.method !== "Manual entry" && !input.reason) throw new HttpError(400, "Say why the tag could not be scanned.");
    if (done.some((scan) => scan.checkpointId === target.id)) throw new HttpError(409, `${target.name} is already recorded.`);
    checkpoint = target;
  } else {
    const result = matchScan(input.code ?? "", route, all, done);
    if (!result.ok) throw new HttpError(409, result.reason === "duplicate" ? "That checkpoint is already recorded." : result.reason === "other-route" ? "That tag belongs to a different route." : "That tag is not recognised on this route.");
    checkpoint = result.checkpoint;
  }
  const scan: Scan = { checkpointId: checkpoint.id, checkpoint: checkpoint.name, method: input.method === "Manual entry" && input.reason ? `Manual entry (${input.reason})` : input.method, at: nowIso(), ...(input.position ? { lat: input.position.lat, lng: input.position.lng, accuracy: input.position.accuracy } : {}) };
  const scans = [...done, scan];
  const next = await patchRecord(ctx, run, { data: { ...run.data, scanLog: scans, scans: scans.map(scanLine).join("\n"), checkpointsDone: scans.length }, note: `Checkpoint ${checkpoint.name}` });
  return presentRun(ctx, next);
}

const finishInput = z.object({ runId: uuid, abort: z.boolean().default(false), note: z.string().trim().max(2000).optional() });
async function patrolFinish(ctx: Context, raw: unknown) {
  await requirePatrols(ctx);
  const input = finishInput.parse(raw);
  const me = await activeEmployee(ctx);
  const run = await ownRow(ctx, input.runId, "patrol-runs", me);
  if (run.status !== "in-progress") throw new HttpError(409, "This patrol has already finished.");
  const { route } = await routeFor(ctx, run);
  const outcome = finishOutcome(route, scansOf(run));
  if ((input.abort || outcome.status === "exceptions") && !input.note) throw new HttpError(400, input.abort ? "Say why the patrol was aborted." : "Say why checkpoints were missed.");
  const status = input.abort ? "aborted" : outcome.status;
  const observations = [run.data.observations, input.note, outcome.missed.length ? `Missed: ${outcome.missed.map((cp) => cp.name).join(", ")}` : null].filter(Boolean).join("\n");
  const next = await patchRecord(ctx, run, { status, data: { ...run.data, finishedAt: nowIso(), missedCheckpoints: outcome.missed.length, observations: observations || undefined }, note: input.abort ? "Patrol aborted" : outcome.missed.length ? "Finished with missed checkpoints" : "Patrol finished" });
  return presentRun(ctx, next);
}

// ------------------------------------------------------------------ lone worker and assistance
function requireSafety(ctx: Context) { if (!can(ctx, "safety") && !can(ctx, "ops.core")) throw new HttpError(403, "Your account does not have officer safety features."); }

async function safetyMine(ctx: Context) {
  requireSafety(ctx);
  const me = await myEmployee(ctx);
  if (!me) return { linked: false, timer: null, requests: [] };
  const [timer] = await mine(ctx, "lone-worker", me, ["active", "overdue"], 1);
  const requests = await mine(ctx, "assistance-requests", me, ["requested", "assigned"], 5);
  return { linked: true, timer: timer ? recordPayload(timer) : null, requests: requests.map(recordPayload) };
}

const timerInput = z.object({ minutes: z.number().int().min(5).max(240), location: z.string().trim().max(200).optional(), siteId: uuid.nullish() });
async function safetyStart(ctx: Context, raw: unknown) {
  requireSafety(ctx);
  const input = timerInput.parse(raw);
  const me = await activeEmployee(ctx);
  const siteId = siteFor(ctx, me, input.siteId);
  const [running] = await mine(ctx, "lone-worker", me, ["active", "overdue"], 1);
  const started = nowIso(), due = new Date(Date.now() + input.minutes * 60_000).toISOString();
  if (running) return recordPayload(await patchRecord(ctx, running, { status: "active", data: { ...running.data, dueAt: due }, note: `Timer extended by ${input.minutes} minutes` }));
  return recordPayload(await insertRecord(ctx, "lone-worker", { employeeId: me.id, siteId, data: { location: input.location || undefined, startedAt: started, dueAt: due }, note: `Timer started for ${input.minutes} minutes` }));
}

async function safetyCheckIn(ctx: Context) {
  requireSafety(ctx);
  const me = await activeEmployee(ctx);
  const [running] = await mine(ctx, "lone-worker", me, ["active", "overdue"], 1);
  if (!running) throw new HttpError(409, "You have no lone-worker timer running.");
  const next = await patchRecord(ctx, running, { status: "safe", data: { ...running.data, checkedInAt: nowIso() }, note: running.status === "overdue" ? "Checked in safe after the timer was overdue" : "Checked in safe" });
  if (running.status === "overdue") await notifyLeads(ctx.db, ctx.organization.id, { title: "Lone worker now safe", reference: running.reference, urgent: false, exceptUserId: ctx.user.id });
  return recordPayload(next);
}

/** Moves every expired lone-worker timer to overdue and alerts control. Called by the officer's own device and by the scheduled sweep. */
export async function sweepLoneWorkers(db: unknown, organizationId?: string) {
  const loose = db as Db;
  let query = loose.from("suite_records").select("*").eq("collection", "lone-worker").eq("status", "active").lte("data->>dueAt", nowIso()).limit(200);
  if (organizationId) query = query.eq("organization_id", organizationId);
  const { data, error } = await query;
  // Supabase's message (for example "Invalid API key" or "permission denied") is safe to log and says what to fix.
  if (error) throw new Error(`Lone-worker timers could not be checked: ${error.message ?? "unknown database error"}${/api key|jwt|permission denied|row-level/i.test(error.message ?? "") ? ". Check SUPABASE_SERVICE_ROLE_KEY is the secret (service_role) key, not the publishable key." : ""}`);
  let alerted = 0;
  for (const row of (data ?? []) as RecordRow[]) {
    const at = nowIso();
    const { data: moved } = await loose.from("suite_records").update({ status: "overdue", data: { ...row.data, alertedAt: at }, version: row.version + 1, updated_at: at }).eq("organization_id", row.organization_id).eq("id", row.id).eq("version", row.version).select("*").maybeSingle();
    if (!moved) continue; // someone checked in or another sweep got there first
    await loose.from("suite_record_history").insert({ organization_id: row.organization_id, record_id: row.id, version: row.version + 1, status: "overdue", data: { ...row.data, alertedAt: at }, changed_by: null, note: "Check-in overdue: control alerted" });
    await loose.from("audit_events").insert({ organization_id: row.organization_id, actor_id: null, action: "Lone worker check overdue", record_type: "suite:lone-worker", record_id: row.reference });
    await notifyLeads(db, row.organization_id, { title: "Lone worker check-in overdue", reference: row.reference, urgent: true });
    alerted += 1;
  }
  return alerted;
}

async function safetyOverdue(ctx: Context) {
  requireSafety(ctx);
  return { alerted: await sweepLoneWorkers(ctx.db, ctx.organization.id) };
}

const assistInput = z.object({ reason: z.string().trim().min(2).max(300), location: z.string().trim().max(200).optional(), siteId: uuid.nullish() });
async function safetyAssist(ctx: Context, raw: unknown) {
  requireSafety(ctx);
  const input = assistInput.parse(raw);
  const me = await activeEmployee(ctx);
  const siteId = siteFor(ctx, me, input.siteId);
  const row = await insertRecord(ctx, "assistance-requests", { employeeId: me.id, siteId, data: { reason: input.reason, location: input.location || undefined, requestedAt: nowIso() }, note: "Colleague requested" });
  await notifyLeads(ctx.db, ctx.organization.id, { title: "Officer requests a colleague", reference: row.reference, urgent: false, exceptUserId: ctx.user.id });
  return recordPayload(row);
}

/** Returns undefined for actions this module does not handle. */
export async function fieldAction(ctx: Context, action: string, input: unknown): Promise<unknown> {
  switch (action) {
    case "attendance.mine": return attendanceMine(ctx);
    case "attendance.clockIn": return clockIn(ctx, input);
    case "attendance.clockOut": return clockOut(ctx, input);
    case "timesheets.generate": return generateTimesheets(ctx, input);
    case "patrols.available": return patrolsAvailable(ctx, input);
    case "patrols.start": return patrolStart(ctx, input);
    case "patrols.scan": return patrolScan(ctx, input);
    case "patrols.finish": return patrolFinish(ctx, input);
    case "safety.mine": return safetyMine(ctx);
    case "safety.start": return safetyStart(ctx, input);
    case "safety.checkIn": return safetyCheckIn(ctx);
    case "safety.overdue": return safetyOverdue(ctx);
    case "safety.assist": return safetyAssist(ctx, input);
    default: return undefined;
  }
}
