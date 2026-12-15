import "server-only";
import { z } from "zod";
import { apps, appById } from "@/config/suite/apps";
import { collections, collectionById } from "@/config/suite/collections";
import type { Collection, Field } from "@/config/suite/types";
import type { Capability } from "@/config/roles";
import { can, audit, type Context } from "./context";
import { HttpError } from "./auth-session";
import { dbOf, type Db } from "./chat";
import { workingTimeRules } from "./company-profile";
import { readSettings } from "./settings";
import { appOrigin, emailConfigured, sendTemplate } from "./email";
import { emailBrandFor } from "./brand";
import type { TemplateData, TemplateId } from "./email-templates";
import { fieldAction } from "./field-ops";
import { accountStatus, createEmployeeAccount, resetEmployeePassword } from "./employee-accounts";
import type { Json } from "@/lib/supabase/database.types";

/**
 * The shared engine behind HR, Workforce, Compliance, Recruitment, Payroll, Clients, Assets and Patrols.
 * One employee record, one record store, one set of permission rules. Everything is scoped to the caller's own company.
 */
const fail = (error: { message: string } | null, message = "That could not be saved. Refresh and try again.") => { if (error) throw new HttpError(409, message); };
const uuid = z.uuid();
const anyCap = (ctx: Context, caps: readonly Capability[]) => caps.some((cap) => can(ctx, cap));

export type EmployeeRow = {
  id: string; organization_id: string; user_id: string | null; employee_number: string; first_name: string; last_name: string; preferred_name: string | null;
  email: string | null; phone: string | null; job_title: string | null; department: string | null; employment_type: string; contracted_hours: number | null;
  line_manager_id: string | null; site_ids: string[]; start_date: string | null; end_date: string | null; status: string; activated_at: string | null;
};
export type RecordRow = {
  id: string; organization_id: string; collection: string; reference: string; status: string; sensitivity: string; employee_id: string | null; site_id: string | null;
  owner_id: string | null; data: Record<string, unknown>; version: number; created_by: string | null; created_at: string; updated_at: string;
};

// ------------------------------------------------------------------ applications and entitlement
/** Which applications this company has: the plan's list, minus anything an administrator has switched off. */
export async function entitledApps(ctx: Context): Promise<Set<string>> {
  const db = dbOf(ctx);
  const { data } = await db.from("tenant_entitlements").select("apps").eq("organization_id", ctx.organization.id).maybeSingle();
  const granted: string[] | null = data?.apps ?? null;
  const off = new Set((ctx.settings.disabledApps ?? []).filter((item: string) => item.startsWith("app:")).map((item: string) => item.slice(4)));
  return new Set(apps.map((app) => app.id).filter((id) => (granted === null || granted.includes(id)) && !off.has(id)));
}

export const appVisible = (ctx: Context, appId: string, entitled: Set<string>) => {
  const app = appById(appId);
  if (!app || !entitled.has(app.id)) return false;
  if (app.id === "workplace") return true;
  return !app.needs.length || anyCap(ctx, app.needs);
};

export async function myEmployee(ctx: Context): Promise<EmployeeRow | null> {
  const { data } = await dbOf(ctx).from("employees").select("*").eq("organization_id", ctx.organization.id).eq("user_id", ctx.user.id).maybeSingle();
  return (data as EmployeeRow | null) ?? null;
}

// ------------------------------------------------------------------ access rules
const siteOk = (ctx: Context, siteId: string | null) => !siteId || ctx.officer.role === "admin" || ctx.sites.some((site: { id: string }) => site.id === siteId);

function readable(ctx: Context, col: Collection, row: Pick<RecordRow, "employee_id" | "site_id" | "owner_id" | "created_by">, me: EmployeeRow | null) {
  if (!siteOk(ctx, row.site_id)) return false;
  if (anyCap(ctx, col.read)) return true;
  if (col.self && me && row.employee_id === me.id) return true;
  if (col.selfCreate && row.created_by === ctx.user.id) return true;
  return false;
}
const writable = (ctx: Context, col: Collection) => anyCap(ctx, col.write);

function requireCollection(id: string, _ctx: Context, entitled: Set<string>) {
  const col = collectionById(id);
  if (!col || !entitled.has(col.app)) throw new HttpError(404, "Not found.");
  return col;
}

// ------------------------------------------------------------------ field validation
function clean(field: Field, value: unknown): unknown {
  if (value === undefined || value === null || value === "") {
    if (field.required) throw new HttpError(400, `${field.label} is required.`);
    return field.type === "boolean" ? false : field.type === "multiselect" ? [] : null;
  }
  switch (field.type) {
    case "text": case "email": case "phone": case "employee": case "site": {
      const text = z.string().trim().max(field.max ?? 300).parse(value);
      if (field.type === "email" && !z.email().safeParse(text).success) throw new HttpError(400, `${field.label} is not a valid email address.`);
      if (field.type === "employee" || field.type === "site") z.uuid().parse(text);
      return text;
    }
    case "longtext": return z.string().max(field.max ?? 8000).parse(value);
    case "number": case "money": return z.coerce.number().finite().min(0).max(100_000_000).parse(value);
    case "boolean": return z.coerce.boolean().parse(value);
    case "date": return z.string().regex(/^\d{4}-\d{2}-\d{2}$/, `${field.label} must be a date.`).parse(value);
    case "datetime": return z.string().max(40).refine((item) => !Number.isNaN(Date.parse(item)), `${field.label} must be a date and time.`).parse(value);
    case "time": return z.string().regex(/^\d{2}:\d{2}$/, `${field.label} must be a time.`).parse(value);
    case "select": { const item = z.string().max(120).parse(value); if (field.options && !field.options.includes(item)) throw new HttpError(400, `${field.label} has an unknown value.`); return item; }
    case "multiselect": { const items = z.array(z.string().max(120)).max(40).parse(value); if (field.options && items.some((item) => !field.options!.includes(item))) throw new HttpError(400, `${field.label} has an unknown value.`); return items; }
  }
}
export function cleanData(col: Collection, input: Record<string, unknown>) {
  const out: Record<string, unknown> = {};
  for (const field of col.fields) out[field.key] = clean(field, input[field.key]);
  return out;
}
export const titleOf = (col: Collection, data: Record<string, unknown>) => col.title.map((key) => data[key]).filter((item) => item !== null && item !== undefined && item !== "").join(" · ");

const payload = (col: Collection, row: RecordRow) => ({ ...row, collection: col.id, title: titleOf(col, row.data) || row.reference });

// ------------------------------------------------------------------ records
const listInput = z.object({ collection: z.string().max(60), status: z.array(z.string().max(40)).max(12).optional(), employeeId: uuid.optional(), siteId: uuid.optional(), q: z.string().max(100).optional(), limit: z.number().int().min(1).max(500).default(200) });
const createInput = z.object({ collection: z.string().max(60), data: z.record(z.string(), z.unknown()), employeeId: uuid.nullish(), siteId: uuid.nullish() });
const updateInput = z.object({ id: uuid, version: z.number().int().min(1), data: z.record(z.string(), z.unknown()), employeeId: uuid.nullish(), siteId: uuid.nullish() });
const transitionInput = z.object({ id: uuid, to: z.string().max(40), version: z.number().int().min(1).optional(), note: z.string().trim().max(2000).optional() });

export async function loadRow(ctx: Context, id: string): Promise<RecordRow> {
  const { data } = await dbOf(ctx).from("suite_records").select("*").eq("organization_id", ctx.organization.id).eq("id", id).maybeSingle();
  if (!data) throw new HttpError(404, "Not found.");
  return data as RecordRow;
}

async function assertEmployee(ctx: Context, id: string | null | undefined) {
  if (!id) return;
  const { data } = await dbOf(ctx).from("employees").select("id").eq("organization_id", ctx.organization.id).eq("id", id).maybeSingle();
  if (!data) throw new HttpError(400, "That employee is not in this company.");
}
async function assertSite(ctx: Context, id: string | null | undefined) {
  if (!id) return;
  if (!ctx.sites.some((site: { id: string }) => site.id === id) && ctx.officer.role !== "admin") throw new HttpError(403, "You do not have access to that site.");
  const { data } = await dbOf(ctx).from("sites").select("id").eq("organization_id", ctx.organization.id).eq("id", id).maybeSingle();
  if (!data) throw new HttpError(400, "That site is not in this company.");
}

async function snapshot(ctx: Context, row: RecordRow, note?: string) {
  const { error } = await dbOf(ctx).from("suite_record_history").insert({ organization_id: ctx.organization.id, record_id: row.id, version: row.version, status: row.status, data: row.data, changed_by: ctx.user.id, note: note ?? null });
  fail(error);
}

/**
 * Server-owned record writes for workflows that have their own permission checks (clocking, patrol scans, generated timesheets).
 * Callers must have already decided the caller may make this change.
 */
export async function insertRecord(ctx: Context, collectionId: string, input: { employeeId: string | null; siteId: string | null; data: Record<string, unknown>; status?: string; note?: string }) {
  const col = collectionById(collectionId);
  if (!col) throw new HttpError(500, "Unknown collection.");
  const db = dbOf(ctx);
  const { data: reference, error: referenceError } = await db.rpc("suite_next_reference", { p_organization_id: ctx.organization.id, p_collection: col.id, p_prefix: col.prefix });
  fail(referenceError);
  const { data: row, error } = await db.from("suite_records").insert({ organization_id: ctx.organization.id, collection: col.id, reference, status: input.status ?? col.initial, sensitivity: col.sensitivity, employee_id: input.employeeId, site_id: input.siteId, owner_id: ctx.user.id, created_by: ctx.user.id, data: input.data as Json }).select("*").single();
  fail(error);
  await snapshot(ctx, row as RecordRow, input.note ?? "Created");
  await audit(ctx, `${col.label} created`, `suite:${col.id}`, String(reference));
  return row as RecordRow;
}

/** Optimistically update a record's data and/or status, keeping history. Fails if someone else changed it first. */
export async function patchRecord(ctx: Context, row: RecordRow, change: { data?: Record<string, unknown>; status?: string; note: string }) {
  const col = collectionById(row.collection);
  if (!col) throw new HttpError(500, "Unknown collection.");
  const { data: next, error } = await dbOf(ctx).from("suite_records").update({ data: (change.data ?? row.data) as Json, status: change.status ?? row.status, version: row.version + 1, updated_at: new Date().toISOString() }).eq("organization_id", ctx.organization.id).eq("id", row.id).eq("version", row.version).select("*").single();
  fail(error, "Someone else changed this record. Reload it and try again.");
  await snapshot(ctx, next as RecordRow, change.note);
  await audit(ctx, `${col.label}: ${change.note}`, `suite:${col.id}`, row.reference);
  return next as RecordRow;
}

export const recordPayload = (row: RecordRow) => { const col = collectionById(row.collection); return col ? payload(col, row) : row; };

async function list(ctx: Context, raw: unknown) {
  const input = listInput.parse(raw);
  const entitled = await entitledApps(ctx);
  const col = requireCollection(input.collection, ctx, entitled);
  const me = await myEmployee(ctx);
  const full = anyCap(ctx, col.read);
  if (!full && !(col.self && me) && !col.selfCreate) throw new HttpError(403, "Your account does not have permission to view these records.");
  let query = dbOf(ctx).from("suite_records").select("*").eq("organization_id", ctx.organization.id).eq("collection", col.id).order("created_at", { ascending: false }).limit(input.limit);
  if (input.status?.length) query = query.in("status", input.status);
  if (input.employeeId) query = query.eq("employee_id", input.employeeId);
  if (input.siteId) query = query.eq("site_id", input.siteId);
  if (!full) query = col.self && me ? query.or(`employee_id.eq.${me.id},created_by.eq.${ctx.user.id}`) : query.eq("created_by", ctx.user.id);
  const { data, error } = await query;
  fail(error, "Records could not be loaded.");
  const q = input.q?.toLowerCase();
  const rows = ((data ?? []) as RecordRow[]).filter((row) => readable(ctx, col, row, me) && (!q || JSON.stringify(row.data).toLowerCase().includes(q) || row.reference.toLowerCase().includes(q)));
  const people = await employeeNames(ctx, rows.map((row) => row.employee_id));
  return { collection: col.id, rows: rows.map((row) => ({ ...payload(col, row), employeeName: row.employee_id ? people.get(row.employee_id) ?? null : null, siteName: ctx.sites.find((site: { id: string; name: string }) => site.id === row.site_id)?.name ?? null })), canWrite: writable(ctx, col), canCreate: writable(ctx, col) || (!!col.selfCreate && !!me) };
}

async function employeeNames(ctx: Context, ids: (string | null)[]) {
  const wanted = [...new Set(ids.filter((id): id is string => !!id))];
  const names = new Map<string, string>();
  if (!wanted.length) return names;
  const { data } = await dbOf(ctx).from("employees").select("id, first_name, last_name").eq("organization_id", ctx.organization.id).in("id", wanted);
  for (const person of (data ?? []) as { id: string; first_name: string; last_name: string }[]) names.set(person.id, `${person.first_name} ${person.last_name}`);
  return names;
}

async function create(ctx: Context, raw: unknown) {
  const input = createInput.parse(raw);
  const entitled = await entitledApps(ctx);
  const col = requireCollection(input.collection, ctx, entitled);
  const me = await myEmployee(ctx);
  let employeeId = input.employeeId ?? null;
  const own = !writable(ctx, col);
  if (own) {
    if (!col.selfCreate || !me) throw new HttpError(403, "Your account does not have permission to create this record.");
    employeeId = me.id;
  }
  if (col.employee === "required" && !employeeId) throw new HttpError(400, "Choose the employee this record is about.");
  if (!col.employee) employeeId = null;
  const siteId = col.site ? input.siteId ?? null : null;
  if (col.site === "required" && !siteId) throw new HttpError(400, "Choose the site this record is for.");
  await assertEmployee(ctx, employeeId);
  await assertSite(ctx, siteId);
  const data = cleanData(col, input.data);
  await businessRules(ctx, col, null, data, employeeId, siteId);
  const db = dbOf(ctx);
  const { data: reference, error: referenceError } = await db.rpc("suite_next_reference", { p_organization_id: ctx.organization.id, p_collection: col.id, p_prefix: col.prefix });
  fail(referenceError);
  const { data: row, error } = await db.from("suite_records").insert({ organization_id: ctx.organization.id, collection: col.id, reference, status: col.initial, sensitivity: col.sensitivity, employee_id: employeeId, site_id: siteId, owner_id: ctx.user.id, created_by: ctx.user.id, data }).select("*").single();
  fail(error);
  await snapshot(ctx, row as RecordRow, "Created");
  await audit(ctx, `${col.label} created`, `suite:${col.id}`, String(reference));
  if (col.id === "shifts" && employeeId) await announceShift(ctx, row as RecordRow, employeeId, "assigned");
  if (col.id === "leave-requests" && employeeId) {
    const { data: asker } = await db.from("employees").select("first_name, last_name, line_manager_id").eq("organization_id", ctx.organization.id).eq("id", employeeId).maybeSingle();
    const who = asker as { first_name: string; last_name: string; line_manager_id: string | null } | null;
    if (who?.line_manager_id) await mail(ctx, who.line_manager_id, "leaveRequested", (manager, link) => ({ manager: manager.preferred_name ?? manager.first_name, employee: `${who.first_name} ${who.last_name}`, leaveType: String(data.leaveType ?? "Leave"), start: String(data.startDate), end: data.endDate ? String(data.endDate) : null, url: link("hr", "leave-requests") }));
  }
  return payload(col, row as RecordRow);
}

async function update(ctx: Context, raw: unknown) {
  const input = updateInput.parse(raw);
  const entitled = await entitledApps(ctx);
  const row = await loadRow(ctx, input.id);
  const col = requireCollection(row.collection, ctx, entitled);
  const me = await myEmployee(ctx);
  if (!readable(ctx, col, row, me)) throw new HttpError(404, "Not found.");
  if (!writable(ctx, col)) throw new HttpError(403, "Your account does not have permission to change this record.");
  if (col.locked?.includes(row.status)) throw new HttpError(409, "This record is locked. Create a new version or change its status instead.");
  if (row.version !== input.version) throw new HttpError(409, "Someone else changed this record. Reload it and try again.");
  const employeeId = col.employee ? (input.employeeId ?? row.employee_id) : null;
  const siteId = col.site ? (input.siteId ?? row.site_id) : null;
  await assertEmployee(ctx, employeeId);
  await assertSite(ctx, siteId);
  const data = cleanData(col, input.data);
  await businessRules(ctx, col, row, data, employeeId, siteId);
  const { data: next, error } = await dbOf(ctx).from("suite_records").update({ data, employee_id: employeeId, site_id: siteId, version: row.version + 1, updated_at: new Date().toISOString() }).eq("organization_id", ctx.organization.id).eq("id", row.id).eq("version", row.version).select("*").single();
  fail(error, "Someone else changed this record. Reload it and try again.");
  await snapshot(ctx, next as RecordRow, "Edited");
  await audit(ctx, `${col.label} edited`, `suite:${col.id}`, row.reference);
  return payload(col, next as RecordRow);
}

async function transition(ctx: Context, raw: unknown) {
  const input = transitionInput.parse(raw);
  const entitled = await entitledApps(ctx);
  const row = await loadRow(ctx, input.id);
  const col = requireCollection(row.collection, ctx, entitled);
  const me = await myEmployee(ctx);
  if (!readable(ctx, col, row, me)) throw new HttpError(404, "Not found.");
  const move = col.transitions?.find((item) => item.from.includes(row.status) && item.to === input.to);
  if (!move) throw new HttpError(409, "That change is not allowed from the current status.");
  const allowed = move.caps ? anyCap(ctx, move.caps) : writable(ctx, col);
  const ownCancel = input.to === "cancelled" && !!col.self && !!me && row.employee_id === me.id && row.status === "submitted";
  if (!allowed && !ownCancel) throw new HttpError(403, "Your account does not have permission to make this change.");
  // Nobody approves or signs off their own record.
  if (!ownCancel && me && row.employee_id === me.id && ["hr", "payroll", "case"].includes(col.sensitivity) && ctx.officer.role !== "admin") throw new HttpError(403, "You cannot make this change to your own record.");
  if (move.note && !input.note) throw new HttpError(400, "Add a reason for this change.");
  if (input.version && input.version !== row.version) throw new HttpError(409, "Someone else changed this record. Reload it and try again.");
  await transitionRules(ctx, col, row, input.to);
  const { data: next, error } = await dbOf(ctx).from("suite_records").update({ status: input.to, version: row.version + 1, updated_at: new Date().toISOString() }).eq("organization_id", ctx.organization.id).eq("id", row.id).eq("version", row.version).select("*").single();
  fail(error, "Someone else changed this record. Reload it and try again.");
  await snapshot(ctx, next as RecordRow, `${move.label}${input.note ? `: ${input.note}` : ""}`);
  await audit(ctx, `${col.label}: ${move.label}`, `suite:${col.id}`, row.reference, input.note);
  await afterTransition(ctx, col, next as RecordRow, input.note);
  return payload(col, next as RecordRow);
}

async function get(ctx: Context, raw: unknown) {
  const { id } = z.object({ id: uuid }).parse(raw);
  const entitled = await entitledApps(ctx);
  const row = await loadRow(ctx, id);
  const col = requireCollection(row.collection, ctx, entitled);
  const me = await myEmployee(ctx);
  if (!readable(ctx, col, row, me)) throw new HttpError(404, "Not found.");
  const { data: history } = await dbOf(ctx).from("suite_record_history").select("version, status, data, note, changed_at, changed_by").eq("organization_id", ctx.organization.id).eq("record_id", id).order("version", { ascending: false }).limit(100);
  const people = await employeeNames(ctx, [row.employee_id]);
  if (anyCap(ctx, col.read)) await audit(ctx, `${col.label} viewed`, `suite:${col.id}`, row.reference).catch(() => undefined);
  return { ...payload(col, row), employeeName: row.employee_id ? people.get(row.employee_id) ?? null : null, history: history ?? [], canWrite: writable(ctx, col) && !col.locked?.includes(row.status) };
}

// ------------------------------------------------------------------ business rules
const dayDiff = (from: string, to: string) => Math.round((Date.parse(to) - Date.parse(from)) / 86_400_000);

async function businessRules(ctx: Context, col: Collection, existing: RecordRow | null, data: Record<string, unknown>, employeeId: string | null, _siteId: string | null) {
  if (col.id === "leave-requests" || col.id === "absences") {
    const start = String(data.startDate ?? ""), end = String(data.endDate ?? data.startDate ?? "");
    if (start && end && dayDiff(start, end) < 0) throw new HttpError(400, "The last day cannot be before the first day.");
  }
  if (col.id === "contracts" && data.endDate && data.startDate && dayDiff(String(data.startDate), String(data.endDate)) < 0) throw new HttpError(400, "The end date cannot be before the start date.");
  if (col.id === "shifts") {
    if (data.start === data.end) throw new HttpError(400, "A shift needs a start and a different end time.");
    if (employeeId) await assertShiftAssignable(ctx, employeeId, data, existing?.id ?? null);
  }
  if (col.id === "licences" && typeof data.expiry === "string" && existing === null) {
    // Recording a licence is not the same as verifying it: it starts unchecked.
  }
}

async function transitionRules(ctx: Context, col: Collection, row: RecordRow, to: string) {
  if (col.id === "contracts" && to === "issued") {
    // Issuing needs an approved contract; the transition table already guarantees the status.
  }
  if (col.id === "shifts" && to === "confirmed" && row.employee_id) await assertShiftAssignable(ctx, row.employee_id, row.data, row.id);
  if (col.id === "applicants" && to === "hired") throw new HttpError(409, "Use Hire from the applicant record so the employee record is created.");
}

async function afterTransition(ctx: Context, col: Collection, row: RecordRow, note?: string) {
  if (col.id === "leave-requests" && (row.status === "approved" || row.status === "declined")) await mail(ctx, row.employee_id, "leaveDecision", (person, link) => ({ name: person.preferred_name ?? person.first_name, leaveType: String(row.data.leaveType ?? "Leave"), start: String(row.data.startDate), end: row.data.endDate ? String(row.data.endDate) : null, decision: row.status as "approved" | "declined", reason: note ?? null, url: link("workplace", "leave-requests") }));
  if (col.id === "timesheets" && (row.status === "approved" || row.status === "rejected")) await mail(ctx, row.employee_id, "timesheetDecision", (person, link) => ({ name: person.preferred_name ?? person.first_name, period: `${row.data.periodStart} to ${row.data.periodEnd}`, decision: row.status === "approved" ? "approved" : "returned", note: note ?? null, url: link("workplace", "timesheets") }));
  if (col.id === "shifts" && row.status === "cancelled") await announceShift(ctx, row, row.employee_id, "cancelled");
  if (col.id === "offboarding" && row.status === "completed" && row.employee_id) {
    const last = String(row.data.lastDay ?? "") || null;
    const { error } = await dbOf(ctx).from("employees").update({ status: "leaver", end_date: last, updated_at: new Date().toISOString() }).eq("organization_id", ctx.organization.id).eq("id", row.employee_id);
    fail(error);
    await audit(ctx, "Employee deactivated (leaver)", "employees", row.employee_id);
  }
  if (col.id === "leave-requests" || col.id === "absences" || col.id === "contracts") return;
}



// ------------------------------------------------------------------ my calendar
/** Everything on one person's calendar for a date range: their shifts, leave and booked training. Only their own, whoever asks. */
async function calendarMine(ctx: Context, raw: unknown) {
  const input = z.object({ from: z.string().regex(/^\d{4}-\d{2}-\d{2}$/), days: z.number().int().min(1).max(42).default(35) }).parse(raw);
  const me = await myEmployee(ctx);
  if (!me) return { from: input.from, to: input.from, events: [], linked: false };
  const to = new Date(Date.parse(input.from) + (input.days - 1) * 86_400_000).toISOString().slice(0, 10);
  const db = dbOf(ctx);
  const base = () => db.from("suite_records").select("id, reference, status, site_id, data").eq("organization_id", ctx.organization.id).eq("employee_id", me.id);
  const [shifts, leave, training] = await Promise.all([
    base().eq("collection", "shifts").in("status", ["assigned", "confirmed", "completed"]).gte("data->>date", input.from).lte("data->>date", to).limit(200),
    base().eq("collection", "leave-requests").in("status", ["submitted", "approved"]).lte("data->>startDate", to).gte("data->>endDate", input.from).limit(100),
    base().eq("collection", "training-records").eq("status", "booked").gte("data->>date", input.from).lte("data->>date", to).limit(100),
  ]);
  type R = { id: string; reference: string; status: string; site_id: string | null; data: Record<string, unknown> };
  const events = [
    ...((shifts.data ?? []) as R[]).map((row) => ({ id: row.id, kind: "shift", collection: "shifts", title: `${row.data.start}–${row.data.end}`, sub: [String(row.data.kind ?? "Shift"), siteName(ctx, row.site_id)].join(" · "), shiftKind: String(row.data.kind ?? "Day"), start: String(row.data.date), end: String(row.data.date), status: row.status })),
    ...((leave.data ?? []) as R[]).map((row) => ({ id: row.id, kind: "leave", collection: "leave-requests", title: String(row.data.leaveType ?? "Leave"), sub: row.status === "submitted" ? "Waiting for approval" : "Approved", shiftKind: "", start: String(row.data.startDate), end: String(row.data.endDate ?? row.data.startDate), status: row.status })),
    ...((training.data ?? []) as R[]).map((row) => ({ id: row.id, kind: "training", collection: "training-records", title: String(row.data.course ?? "Training"), sub: "Booked", shiftKind: "", start: String(row.data.date), end: String(row.data.date), status: row.status })),
  ];
  return { from: input.from, to, events, linked: true };
}

// ------------------------------------------------------------------ email
/** Tells an employee something by email. Best effort: it never blocks or fails the change that caused it, and never carries record content. */
async function mail<K extends TemplateId>(ctx: Context, employeeId: string | null | undefined, id: K, data: (person: EmployeeRow, link: (app: string, nav?: string) => string) => TemplateData<K>) {
  try {
    const origin = appOrigin();
    if (!employeeId || !origin || !emailConfigured()) return;
    const { data: person } = await dbOf(ctx).from("employees").select("*").eq("organization_id", ctx.organization.id).eq("id", employeeId).maybeSingle();
    const row = person as EmployeeRow | null;
    if (!row?.email || row.status === "leaver") return;
    const slug = (ctx.organization as { slug?: string }).slug;
    const base = slug ? `${origin}/${slug}` : origin;
    await sendTemplate(row.email, id, data(row, (app, target) => { const entry = target ? appById(app)?.nav.find((item) => item.id === target || (item.kind === "collection" && item.collection === target)) : null; return `${base}/${app}${entry ? `/${entry.id}` : ""}`; }), await emailBrandFor(ctx));
  } catch (error) { console.error("Notification email failed", error instanceof Error ? error.message : "Unknown error"); }
}
const siteName = (ctx: Context, id: string | null) => ctx.sites.find((site: { id: string; name: string }) => site.id === id)?.name ?? "your site";
async function announceShift(ctx: Context, row: RecordRow, employeeId: string | null, change: "assigned" | "changed" | "cancelled") {
  const d = row.data;
  await mail(ctx, employeeId, change === "assigned" ? "shiftAssigned" : "shiftChanged", (person, link) => (change === "assigned"
    ? { name: person.preferred_name ?? person.first_name, site: siteName(ctx, row.site_id), date: String(d.date), start: String(d.start), end: String(d.end), role: d.role ? String(d.role) : null, url: link("workplace", "shifts") }
    : { name: person.preferred_name ?? person.first_name, site: siteName(ctx, row.site_id), date: String(d.date), start: String(d.start), end: String(d.end), change: change as "changed" | "cancelled", url: link("workplace", "shifts") }) as never);
}

// ------------------------------------------------------------------ scheduling checks
const minutes = (clock: string) => Number(clock.slice(0, 2)) * 60 + Number(clock.slice(3, 5));
const span = (date: string, start: string, end: string) => {
  const from = Date.parse(`${date}T${start}:00Z`);
  let to = Date.parse(`${date}T${end}:00Z`);
  if (minutes(end) <= minutes(start)) to += 86_400_000;
  return [from, to] as const;
};
const shiftHours = (data: Record<string, unknown>) => { const [a, b] = span("2000-01-01", String(data.start ?? "00:00"), String(data.end ?? "00:00")); return Math.max(0, (b - a) / 3_600_000 - Number(data.breakMinutes ?? 0) / 60); };

export type Conflict = { rule: string; message: string; blocking: boolean };

/** Every reason a person should not be given this shift. Used for the warnings in the roster and to block the assignment. */
export async function shiftConflicts(ctx: Context, employeeId: string, shift: Record<string, unknown>, ignoreId: string | null, siteId?: string | null): Promise<Conflict[]> {
  const db = dbOf(ctx);
  const out: Conflict[] = [];
  const date = String(shift.date ?? "");
  if (!date) return out;
  const { data: person } = await db.from("employees").select("*").eq("organization_id", ctx.organization.id).eq("id", employeeId).maybeSingle();
  if (!person) return [{ rule: "employee", message: "That employee is not in this company.", blocking: true }];
  const emp = person as EmployeeRow;
  if (emp.status !== "active") out.push({ rule: "status", message: `${emp.first_name} is ${emp.status === "onboarding" ? "still being onboarded" : emp.status} and cannot be rostered yet.`, blocking: true });
  if (emp.start_date && date < emp.start_date) out.push({ rule: "start", message: "The shift is before this person's start date.", blocking: true });
  if (emp.end_date && date > emp.end_date) out.push({ rule: "end", message: "The shift is after this person's last working day.", blocking: true });
  if (siteId && emp.site_ids.length && !emp.site_ids.includes(siteId)) out.push({ rule: "site", message: "This person is not authorised for this site.", blocking: false });

  const [start, end] = [String(shift.start ?? "00:00"), String(shift.end ?? "00:00")];
  const [from, to] = span(date, start, end);
  const lo = new Date(from - 8 * 86_400_000).toISOString().slice(0, 10), hi = new Date(to + 2 * 86_400_000).toISOString().slice(0, 10);
  const { data: rows } = await db.from("suite_records").select("id, data").eq("organization_id", ctx.organization.id).eq("collection", "shifts").eq("employee_id", employeeId).in("status", ["assigned", "confirmed", "completed"]).gte("data->>date", lo).lte("data->>date", hi);
  const others = ((rows ?? []) as { id: string; data: Record<string, unknown> }[]).filter((row) => row.id !== ignoreId);
  const rules = await workingTimeRules(ctx);
  const restMs = rules.minRestHours * 3_600_000;
  let rest = false, overlap = false;
  for (const row of others) {
    const [a, b] = span(String(row.data.date), String(row.data.start), String(row.data.end));
    if (a < to && b > from) overlap = true;
    else if ((a >= to && a - to < restMs) || (b <= from && from - b < restMs)) rest = true;
  }
  if (overlap) out.push({ rule: "overlap", message: "This person already has a shift that overlaps.", blocking: true });
  if (rest) out.push({ rule: "rest", message: `Less than ${rules.minRestHours} hours' rest between shifts.`, blocking: false });
  // Weekly hours (rolling 7 days ending on the shift date).
  const weekStart = from - 6 * 86_400_000;
  const week = others.filter((row) => { const [a] = span(String(row.data.date), String(row.data.start), String(row.data.end)); return a >= weekStart && a <= to; }).reduce((sum, row) => sum + shiftHours(row.data), 0) + shiftHours(shift);
  if (week > rules.weeklyHoursLimit) out.push({ rule: "weekly-hours", message: `This takes the person to ${week.toFixed(1)} hours in 7 days, above your ${rules.weeklyHoursLimit}-hour limit unless they have opted out.`, blocking: false });

  const { data: leave } = await db.from("suite_records").select("data").eq("organization_id", ctx.organization.id).eq("collection", "leave-requests").eq("employee_id", employeeId).eq("status", "approved");
  if ((leave ?? []).some((row: { data: Record<string, unknown> }) => String(row.data.startDate) <= date && String(row.data.endDate ?? row.data.startDate) >= date)) out.push({ rule: "leave", message: "This person has approved leave on that day.", blocking: true });

  const needs = Array.isArray(shift.qualifications) ? (shift.qualifications as string[]) : [];
  if (needs.length) {
    const [{ data: licences }, { data: quals }] = await Promise.all([
      db.from("suite_records").select("data, status").eq("organization_id", ctx.organization.id).eq("collection", "licences").eq("employee_id", employeeId),
      db.from("suite_records").select("data, status").eq("organization_id", ctx.organization.id).eq("collection", "qualifications").eq("employee_id", employeeId),
    ]);
    const held = new Set<string>();
    for (const row of (licences ?? []) as { data: Record<string, unknown>; status: string }[]) if (["valid", "expiring"].includes(row.status) && String(row.data.expiry ?? "9999") >= date) held.add(`SIA ${row.data.licenceType}`);
    for (const row of (quals ?? []) as { data: Record<string, unknown>; status: string }[]) if (["valid", "expiring"].includes(row.status) && (!row.data.expiry || String(row.data.expiry) >= date)) held.add(String(row.data.name));
    for (const need of needs) if (!held.has(need)) out.push({ rule: "qualification", message: `No valid record of: ${need}.`, blocking: true });
  }
  return out;
}

async function assertShiftAssignable(ctx: Context, employeeId: string, data: Record<string, unknown>, ignoreId: string | null) {
  const blocking = (await shiftConflicts(ctx, employeeId, data, ignoreId)).filter((item) => item.blocking);
  if (blocking.length) throw new HttpError(409, blocking.map((item) => item.message).join(" "), { conflicts: blocking });
}

// ------------------------------------------------------------------ employees
const employeeInput = z.object({
  firstName: z.string().trim().min(1).max(80), lastName: z.string().trim().min(1).max(80), preferredName: z.string().trim().max(80).nullish(),
  email: z.email().max(254).nullish().or(z.literal("")), phone: z.string().trim().max(40).nullish(), jobTitle: z.string().trim().max(120).nullish(), department: z.string().trim().max(120).nullish(),
  employmentType: z.enum(["permanent", "fixed-term", "zero-hours", "part-time", "contractor", "agency"]).default("permanent"), contractedHours: z.coerce.number().min(0).max(168).nullish(),
  lineManagerId: uuid.nullish(), siteIds: z.array(uuid).max(200).default([]), startDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullish(), employeeNumber: z.string().trim().max(30).optional(),
});
const toRow = (input: z.infer<typeof employeeInput>) => ({ first_name: input.firstName, last_name: input.lastName, preferred_name: input.preferredName || null, email: input.email || null, phone: input.phone || null, job_title: input.jobTitle || null, department: input.department || null, employment_type: input.employmentType, contracted_hours: input.contractedHours ?? null, line_manager_id: input.lineManagerId ?? null, site_ids: input.siteIds, start_date: input.startDate ?? null });

export const onboardingSteps = [
  { step: "Personal information", mandatory: true }, { step: "Right to work", mandatory: true }, { step: "Vetting", mandatory: true }, { step: "Licensing", mandatory: true },
  { step: "Employment contract", mandatory: true }, { step: "Payroll information", mandatory: true }, { step: "Induction", mandatory: true }, { step: "Equipment", mandatory: false }, { step: "Activation", mandatory: true },
] as const;

/** Directory fields: everyone with directory access sees these. Pay, bank and health live in employee_private. */
const directory = (row: EmployeeRow) => ({ id: row.id, userId: row.user_id, number: row.employee_number, firstName: row.first_name, lastName: row.last_name, preferredName: row.preferred_name, name: `${row.first_name} ${row.last_name}`, email: row.email, phone: row.phone, jobTitle: row.job_title, department: row.department, employmentType: row.employment_type, contractedHours: row.contracted_hours, lineManagerId: row.line_manager_id, siteIds: row.site_ids, startDate: row.start_date, endDate: row.end_date, status: row.status, activatedAt: row.activated_at });

async function employeesList(ctx: Context, raw: unknown) {
  const input = z.object({ status: z.array(z.string().max(20)).max(5).optional(), q: z.string().max(80).optional(), siteId: uuid.optional(), pickerOnly: z.boolean().optional() }).parse(raw ?? {});
  if (!anyCap(ctx, ["hr.directory", "hr.manage", "workforce.read", "workforce.manage", "recruitment", "payroll.manage", "compliance.read"])) throw new HttpError(403, "Your account does not have permission to view the employee directory.");
  let query = dbOf(ctx).from("employees").select("*").eq("organization_id", ctx.organization.id).order("last_name").limit(1000);
  if (input.status?.length) query = query.in("status", input.status);
  const { data, error } = await query;
  fail(error, "Employees could not be loaded.");
  const q = input.q?.toLowerCase();
  return ((data ?? []) as EmployeeRow[]).filter((row) => (!q || `${row.first_name} ${row.last_name} ${row.employee_number} ${row.job_title ?? ""}`.toLowerCase().includes(q)) && (!input.siteId || row.site_ids.includes(input.siteId) || !row.site_ids.length)).map(directory);
}

async function employeeGet(ctx: Context, raw: unknown) {
  const { id } = z.object({ id: uuid }).parse(raw);
  const me = await myEmployee(ctx);
  const own = me?.id === id;
  if (!own && !anyCap(ctx, ["hr.directory", "hr.manage", "workforce.read", "workforce.manage", "recruitment", "payroll.manage", "compliance.read"])) throw new HttpError(403, "Your account does not have permission to view this employee.");
  const { data } = await dbOf(ctx).from("employees").select("*").eq("organization_id", ctx.organization.id).eq("id", id).maybeSingle();
  if (!data) throw new HttpError(404, "Not found.");
  const row = data as EmployeeRow;
  const sensitive = can(ctx, "hr.sensitive") || own;
  let privateData: Record<string, unknown> | null = null;
  if (sensitive) {
    const { data: priv } = await dbOf(ctx).from("employee_private").select("data").eq("organization_id", ctx.organization.id).eq("employee_id", id).maybeSingle();
    privateData = (priv?.data as Record<string, unknown> | undefined) ?? {};
    if (!own) await audit(ctx, "Employee sensitive details viewed", "employees", id);
  }
  return { ...directory(row), private: privateData, canEdit: can(ctx, "hr.manage"), canEditSensitive: can(ctx, "hr.sensitive"), isMe: own, account: own ? null : await accountStatus(ctx, row.user_id) };
}

async function nextEmployeeNumber(ctx: Context) {
  const { data, error } = await dbOf(ctx).rpc("suite_next_reference", { p_organization_id: ctx.organization.id, p_collection: "employees", p_prefix: "EMP" });
  fail(error);
  return String(data);
}

async function employeeCreate(ctx: Context, raw: unknown, linkedUserId: string | null = null) {
  if (!can(ctx, "hr.manage")) throw new HttpError(403, "Your account does not have permission to add employees.");
  const input = employeeInput.parse(raw);
  await assertManager(ctx, input.lineManagerId ?? null, null);
  const number = input.employeeNumber || await nextEmployeeNumber(ctx);
  const { data, error } = await dbOf(ctx).from("employees").insert({ organization_id: ctx.organization.id, user_id: linkedUserId, employee_number: number, ...toRow(input), status: "onboarding", created_by: ctx.user.id }).select("*").single();
  fail(error, "That employee could not be created. Check the employee number is unique.");
  await audit(ctx, "Employee created", "employees", (data as EmployeeRow).id);
  await startOnboarding(ctx, (data as EmployeeRow).id);
  return directory(data as EmployeeRow);
}

async function assertManager(ctx: Context, managerId: string | null, selfId: string | null) {
  if (!managerId) return;
  if (managerId === selfId) throw new HttpError(400, "A person cannot be their own manager.");
  await assertEmployee(ctx, managerId);
  // No loops: walk up from the proposed manager.
  let cursor: string | null = managerId;
  for (let depth = 0; cursor && depth < 30; depth += 1) {
    if (cursor === selfId) throw new HttpError(400, "That would make the reporting line loop back on itself.");
    const { data: parent }: { data: { line_manager_id: string | null } | null } = await dbOf(ctx).from("employees").select("line_manager_id").eq("organization_id", ctx.organization.id).eq("id", cursor).maybeSingle();
    cursor = parent?.line_manager_id ?? null;
  }
}

async function employeeUpdate(ctx: Context, raw: unknown) {
  if (!can(ctx, "hr.manage")) throw new HttpError(403, "Your account does not have permission to change employees.");
  const input = employeeInput.extend({ id: uuid, status: z.enum(["onboarding", "active", "suspended"]).optional() }).parse(raw);
  await assertManager(ctx, input.lineManagerId ?? null, input.id);
  const patch: Record<string, unknown> = { ...toRow(input), updated_at: new Date().toISOString() };
  if (input.employeeNumber) patch.employee_number = input.employeeNumber;
  if (input.status === "active") await assertActivatable(ctx, input.id);
  if (input.status) patch.status = input.status;
  if (input.status === "active") patch.activated_at = new Date().toISOString();
  const { data, error } = await dbOf(ctx).from("employees").update(patch).eq("organization_id", ctx.organization.id).eq("id", input.id).neq("status", "leaver").select("*").single();
  fail(error, "That employee could not be saved.");
  await audit(ctx, "Employee changed", "employees", input.id);
  return directory(data as EmployeeRow);
}

async function employeePrivateSet(ctx: Context, raw: unknown) {
  if (!can(ctx, "hr.sensitive")) throw new HttpError(403, "Your account does not have permission to change sensitive employee details.");
  const input = z.object({ id: uuid, data: z.record(z.string().max(60), z.union([z.string().max(500), z.number(), z.boolean(), z.null()])) }).parse(raw);
  await assertEmployee(ctx, input.id);
  const { error } = await dbOf(ctx).from("employee_private").upsert({ organization_id: ctx.organization.id, employee_id: input.id, data: input.data, updated_by: ctx.user.id, updated_at: new Date().toISOString() }, { onConflict: "organization_id,employee_id" });
  fail(error);
  await audit(ctx, "Employee sensitive details changed", "employees", input.id);
  return { saved: true };
}

/** The onboarding records an employee must complete. Every mandatory one must be done before activation. */
async function startOnboarding(ctx: Context, employeeId: string) {
  const col = collectionById("onboarding-tasks")!;
  const db = dbOf(ctx);
  const { data: existing } = await db.from("suite_records").select("id").eq("organization_id", ctx.organization.id).eq("collection", col.id).eq("employee_id", employeeId).limit(1);
  if (existing?.length) return { started: false };
  let order = 0;
  for (const item of onboardingSteps) {
    order += 1;
    const { data: reference, error: referenceError } = await db.rpc("suite_next_reference", { p_organization_id: ctx.organization.id, p_collection: col.id, p_prefix: col.prefix });
    fail(referenceError);
    const data = { order, step: item.step, mandatory: item.mandatory, owner: null, dueDate: null, notes: null };
    const { data: row, error } = await db.from("suite_records").insert({ organization_id: ctx.organization.id, collection: col.id, reference, status: "pending", sensitivity: col.sensitivity, employee_id: employeeId, created_by: ctx.user.id, owner_id: ctx.user.id, data }).select("*").single();
    fail(error);
    await snapshot(ctx, row as RecordRow, "Created");
  }
  return { started: true };
}

export async function activationBlockers(ctx: Context, employeeId: string) {
  const { data } = await dbOf(ctx).from("suite_records").select("status, data").eq("organization_id", ctx.organization.id).eq("collection", "onboarding-tasks").eq("employee_id", employeeId);
  return ((data ?? []) as { status: string; data: Record<string, unknown> }[]).filter((row) => row.data.mandatory && row.status !== "done" && row.data.step !== "Activation").map((row) => String(row.data.step));
}
async function assertActivatable(ctx: Context, employeeId: string) {
  const blockers = await activationBlockers(ctx, employeeId);
  if (blockers.length) throw new HttpError(409, `Complete these onboarding steps before activating: ${blockers.join(", ")}.`, { blockers });
}

async function employeeActivate(ctx: Context, raw: unknown) {
  const { id } = z.object({ id: uuid }).parse(raw);
  if (!can(ctx, "hr.manage")) throw new HttpError(403, "Your account does not have permission to activate employees.");
  await assertActivatable(ctx, id);
  const { data, error } = await dbOf(ctx).from("employees").update({ status: "active", activated_at: new Date().toISOString(), updated_at: new Date().toISOString() }).eq("organization_id", ctx.organization.id).eq("id", id).in("status", ["onboarding", "suspended"]).select("*").single();
  fail(error, "That employee could not be activated.");
  const { data: task } = await dbOf(ctx).from("suite_records").select("id, version, data").eq("organization_id", ctx.organization.id).eq("collection", "onboarding-tasks").eq("employee_id", id).eq("data->>step", "Activation").maybeSingle();
  if (task) await dbOf(ctx).from("suite_records").update({ status: "done", version: task.version + 1 }).eq("organization_id", ctx.organization.id).eq("id", task.id);
  await audit(ctx, "Employee activated", "employees", id);
  if ((data as EmployeeRow).user_id) await mail(ctx, id, "accountReady", (person, link) => ({ name: person.preferred_name ?? person.first_name, url: link("workplace") }));
  return directory(data as EmployeeRow);
}

/** First sign-in for an administrator or any member without an employee record: create their own, linked to their login. */
async function bootstrap(ctx: Context) {
  const existing = await myEmployee(ctx);
  if (existing) return directory(existing);
  if (!anyCap(ctx, ["admin", "hr.manage"])) throw new HttpError(403, "Ask HR to create your employee record.");
  const name = (ctx.officer.name || "").trim().split(/\s+/);
  const first = name[0] || "Employee", last = name.slice(1).join(" ") || "—";
  const number = await nextEmployeeNumber(ctx);
  const { data, error } = await dbOf(ctx).from("employees").insert({ organization_id: ctx.organization.id, user_id: ctx.user.id, employee_number: number, first_name: first, last_name: last, email: ctx.user.email ?? null, status: "active", activated_at: new Date().toISOString(), start_date: new Date().toISOString().slice(0, 10), employment_type: "permanent", created_by: ctx.user.id }).select("*").single();
  fail(error);
  await audit(ctx, "Employee record created for member", "employees", (data as EmployeeRow).id);
  return directory(data as EmployeeRow);
}

async function linkUser(ctx: Context, raw: unknown) {
  if (!can(ctx, "hr.manage")) throw new HttpError(403, "Your account does not have permission to link accounts.");
  const input = z.object({ id: uuid, userId: uuid.nullable() }).parse(raw);
  if (input.userId) {
    const { data: member } = await dbOf(ctx).from("organization_members").select("user_id").eq("organization_id", ctx.organization.id).eq("user_id", input.userId).maybeSingle();
    if (!member) throw new HttpError(400, "That account does not belong to this company.");
  }
  const { error } = await dbOf(ctx).from("employees").update({ user_id: input.userId, updated_at: new Date().toISOString() }).eq("organization_id", ctx.organization.id).eq("id", input.id);
  fail(error, "That account is already linked to another employee.");
  await audit(ctx, "Employee linked to account", "employees", input.id);
  return { saved: true };
}

// ------------------------------------------------------------------ recruitment
async function hire(ctx: Context, raw: unknown) {
  const { id } = z.object({ id: uuid }).parse(raw);
  if (!can(ctx, "recruitment") || !can(ctx, "hr.manage")) throw new HttpError(403, "Hiring needs both recruitment and HR permissions.");
  const row = await loadRow(ctx, id);
  if (row.collection !== "applicants" || row.status !== "vetting") throw new HttpError(409, "Only an applicant in vetting can be hired.");
  const d = row.data as { firstName?: string; lastName?: string; email?: string; phone?: string };
  const { data: dup } = await dbOf(ctx).from("employees").select("id").eq("organization_id", ctx.organization.id).eq("email", d.email ?? "").limit(1);
  if (dup?.length) throw new HttpError(409, "An employee with that email already exists.");
  const employee = await employeeCreate(ctx, { firstName: d.firstName, lastName: d.lastName, email: d.email, phone: d.phone, employmentType: "permanent", siteIds: [] });
  const { error } = await dbOf(ctx).from("suite_records").update({ status: "hired", employee_id: employee.id, version: row.version + 1, updated_at: new Date().toISOString() }).eq("organization_id", ctx.organization.id).eq("id", id);
  fail(error);
  await snapshot(ctx, { ...row, status: "hired", version: row.version + 1 }, "Hired: employee record created");
  await audit(ctx, "Applicant hired", "suite:applicants", row.reference);
  return employee;
}

// ------------------------------------------------------------------ views: dashboards, matrix, roster, search
const today = () => new Date().toISOString().slice(0, 10);
const inDays = (n: number) => new Date(Date.now() + n * 86_400_000).toISOString().slice(0, 10);

async function counts(ctx: Context, collection: string, statuses?: string[]) {
  let query = dbOf(ctx).from("suite_records").select("id", { count: "exact", head: true }).eq("organization_id", ctx.organization.id).eq("collection", collection);
  if (statuses) query = query.in("status", statuses);
  const { count } = await query;
  return count ?? 0;
}

type Tile = { label: string; value: number | string; tone?: "neutral" | "warning" | "critical" | "success"; to?: { collection?: string; view?: string; statuses?: string[] } };

async function dashboard(ctx: Context, raw: unknown) {
  const { app } = z.object({ app: z.string().max(30) }).parse(raw);
  const entitled = await entitledApps(ctx);
  if (!appVisible(ctx, app, entitled)) throw new HttpError(404, "Not found.");
  const tiles: Tile[] = [];
  const can_ = (...caps: Capability[]) => anyCap(ctx, caps);
  const db = dbOf(ctx);
  const emp = async (statuses?: string[]) => { let q = db.from("employees").select("id", { count: "exact", head: true }).eq("organization_id", ctx.organization.id); if (statuses) q = q.in("status", statuses); return (await q).count ?? 0; };
  switch (app) {
    case "hr":
      tiles.push({ label: "Active employees", value: await emp(["active"]), tone: "success", to: { view: "employees" } }, { label: "Onboarding", value: await emp(["onboarding"]), to: { collection: "onboarding-tasks", statuses: ["pending", "in-progress", "blocked"] } },
        { label: "Leave to approve", value: await counts(ctx, "leave-requests", ["submitted"]), tone: "warning", to: { collection: "leave-requests", statuses: ["submitted"] } }, { label: "Open absences", value: await counts(ctx, "absences", ["reported", "certified", "return-pending"]), to: { collection: "absences" } },
        { label: "Contracts awaiting approval", value: await counts(ctx, "contracts", ["pending-approval"]), tone: "warning", to: { collection: "contracts", statuses: ["pending-approval"] } }, { label: "Open HR requests", value: await counts(ctx, "hr-requests", ["open", "in-progress"]), to: { collection: "hr-requests" } });
      if (can(ctx, "hr.cases")) tiles.push({ label: "Open employee cases", value: await counts(ctx, "employee-cases", ["opened", "investigating", "hearing", "decision", "appeal"]), tone: "warning", to: { collection: "employee-cases" } });
      break;
    case "workforce": {
      const soon = inDays(7);
      const { data: shifts } = await db.from("suite_records").select("status, data").eq("organization_id", ctx.organization.id).eq("collection", "shifts").gte("data->>date", today()).lte("data->>date", soon).limit(2000);
      const list = (shifts ?? []) as { status: string }[];
      tiles.push({ label: "Shifts in next 7 days", value: list.length, to: { collection: "shifts" } }, { label: "Open shifts", value: list.filter((row) => row.status === "open").length, tone: list.some((row) => row.status === "open") ? "warning" : "success", to: { collection: "shifts", statuses: ["open"] } },
        { label: "Awaiting confirmation", value: list.filter((row) => row.status === "assigned").length, to: { collection: "shifts", statuses: ["assigned"] } }, { label: "Timesheets to approve", value: await counts(ctx, "timesheets", ["submitted"]), tone: "warning", to: { collection: "timesheets", statuses: ["submitted"] } },
        { label: "Swap requests", value: await counts(ctx, "shift-swaps", ["requested", "agreed"]), to: { collection: "shift-swaps" } }, { label: "Overtime requests", value: await counts(ctx, "overtime", ["requested"]), to: { collection: "overtime", statuses: ["requested"] } });
      break;
    }
    case "compliance": {
      const matrix = await complianceMatrix(ctx);
      const gaps = matrix.rows.reduce((sum, row) => sum + row.cells.filter((cell) => cell.state === "missing" || cell.state === "expired").length, 0);
      const expiring = matrix.rows.reduce((sum, row) => sum + row.cells.filter((cell) => cell.state === "expiring").length, 0);
      tiles.push({ label: "Staff checked", value: matrix.rows.length }, { label: "Gaps and expired", value: gaps, tone: gaps ? "critical" : "success", to: { view: "compliance-matrix" } }, { label: "Expiring in 60 days", value: expiring, tone: expiring ? "warning" : "success", to: { view: "compliance-matrix" } },
        { label: "Vetting in progress", value: await counts(ctx, "vetting", ["requested", "in-progress", "referred"]), to: { collection: "vetting" } }, { label: "Licences unverified", value: await counts(ctx, "licences", ["unchecked"]), tone: "warning", to: { collection: "licences", statuses: ["unchecked"] } });
      break;
    }
    case "recruitment":
      tiles.push({ label: "Open vacancies", value: await counts(ctx, "vacancies", ["published", "approved"]), to: { collection: "vacancies" } }, { label: "New applicants", value: await counts(ctx, "applicants", ["applied"]), tone: "warning", to: { collection: "applicants", statuses: ["applied"] } },
        { label: "In interview", value: await counts(ctx, "applicants", ["interview"]), to: { collection: "applicants", statuses: ["interview"] } }, { label: "Offers out", value: await counts(ctx, "offers", ["sent"]), to: { collection: "offers" } }, { label: "In vetting", value: await counts(ctx, "applicants", ["vetting"]), to: { collection: "applicants", statuses: ["vetting"] } });
      break;
    case "payroll":
      tiles.push({ label: "Open pay periods", value: await counts(ctx, "pay-periods", ["open", "review"]), to: { collection: "pay-periods" } }, { label: "Timesheets to approve", value: await counts(ctx, "timesheets", ["submitted"]), tone: "warning", to: { collection: "timesheets", statuses: ["submitted"] } },
        { label: "Expenses to approve", value: await counts(ctx, "expenses", ["submitted"]), tone: "warning", to: { collection: "expenses", statuses: ["submitted"] } }, { label: "Overtime to approve", value: await counts(ctx, "overtime", ["requested"]), to: { collection: "overtime", statuses: ["requested"] } });
      break;
    case "clients":
      tiles.push({ label: "Active clients", value: await counts(ctx, "clients", ["active"]), to: { collection: "clients" } }, { label: "Contracts due for renewal", value: await counts(ctx, "client-contracts", ["renewal"]), tone: "warning", to: { collection: "client-contracts", statuses: ["renewal"] } },
        { label: "Sites", value: ctx.sites.length, to: { view: "sites" } }, { label: "Instructions in draft", value: await counts(ctx, "assignment-instructions", ["draft"]), to: { collection: "assignment-instructions", statuses: ["draft"] } }, { label: "Risk assessments due", value: await counts(ctx, "risk-assessments", ["review-due"]), tone: "warning", to: { collection: "risk-assessments", statuses: ["review-due"] } });
      break;
    case "assets":
      tiles.push({ label: "Assets", value: await counts(ctx, "assets"), to: { collection: "assets" } }, { label: "Issued", value: await counts(ctx, "assets", ["issued"]), to: { collection: "assets", statuses: ["issued"] } }, { label: "In maintenance", value: await counts(ctx, "assets", ["maintenance"]), tone: "warning", to: { collection: "assets", statuses: ["maintenance"] } },
        { label: "Lost or damaged", value: await counts(ctx, "assets", ["lost", "damaged"]), tone: "critical", to: { collection: "assets", statuses: ["lost", "damaged"] } });
      break;
    case "patrols":
      tiles.push({ label: "Patrols in progress", value: await counts(ctx, "patrol-runs", ["in-progress"]), to: { collection: "patrol-runs", statuses: ["in-progress"] } }, { label: "Missed or incomplete", value: await counts(ctx, "patrol-runs", ["exceptions", "missed", "aborted"]), tone: "warning", to: { collection: "patrol-runs", statuses: ["exceptions", "missed", "aborted"] } },
        { label: "Response jobs open", value: await counts(ctx, "response-jobs", ["received", "dispatched", "on-scene"]), to: { collection: "response-jobs" } }, { label: "Keys signed out", value: await counts(ctx, "keyholding", ["signed-out", "missing"]), tone: "warning", to: { collection: "keyholding" } });
      break;
    case "command":
      tiles.push({ label: "Open escalations", value: await counts(ctx, "escalations", ["raised", "acknowledged"]), tone: "warning", to: { collection: "escalations" } }, { label: "Major incidents", value: await counts(ctx, "major-incidents", ["declared", "contained"]), tone: "critical", to: { collection: "major-incidents" } });
      break;
    case "intelligence":
      tiles.push({ label: "Active persons", value: can_("records.persons") ? await counts(ctx, "persons", ["active", "review"]) : 0, to: { collection: "persons" } }, { label: "Warning markers", value: await counts(ctx, "warning-markers", ["active"]), tone: "warning", to: { collection: "warning-markers" } }, { label: "Awaiting approval", value: await counts(ctx, "warning-markers", ["proposed"]), to: { collection: "warning-markers", statuses: ["proposed"] } });
      break;
    case "operations":
      tiles.push({ label: "Safeguarding open", value: can_("ops.supervise") ? await counts(ctx, "safeguarding", ["reported", "lead-reviewing", "referred"]) : 0, tone: "warning", to: { collection: "safeguarding" } }, { label: "Property held", value: await counts(ctx, "property", ["logged", "police"]), to: { collection: "property" } });
      break;
    case "portal":
      tiles.push({ label: "Reports visible to clients", value: await counts(ctx, "portal-reports", ["published"]), to: { collection: "portal-reports" } }, { label: "Awaiting approval", value: await counts(ctx, "portal-reports", ["draft", "approved"]), to: { collection: "portal-reports" } });
      break;
    case "workplace": {
      const me = await myEmployee(ctx);
      if (me) {
        const mine = async (collection: string, statuses?: string[]) => { let q = db.from("suite_records").select("id", { count: "exact", head: true }).eq("organization_id", ctx.organization.id).eq("collection", collection).eq("employee_id", me.id); if (statuses) q = q.in("status", statuses); return (await q).count ?? 0; };
        const { data: next } = await db.from("suite_records").select("reference, data").eq("organization_id", ctx.organization.id).eq("collection", "shifts").eq("employee_id", me.id).in("status", ["assigned", "confirmed"]).gte("data->>date", today()).order("data->>date", { ascending: true }).limit(1);
        tiles.push({ label: "Next shift", value: next?.[0] ? `${next[0].data.date} ${next[0].data.start}` : "None rostered", to: { collection: "shifts" } }, { label: "Shifts to confirm", value: await mine("shifts", ["assigned"]), tone: "warning", to: { collection: "shifts", statuses: ["assigned"] } },
          { label: "Leave awaiting approval", value: await mine("leave-requests", ["submitted"]), to: { collection: "leave-requests" } }, { label: "Training booked", value: await mine("training-records", ["booked"]), to: { collection: "training-records" } });
      }
      break;
    }
  }
  return { app, tiles };
}

// Compliance matrix: for each active employee, the state of each compliance requirement.
type Cell = { key: string; label: string; state: "ok" | "expiring" | "expired" | "missing" | "pending"; detail?: string };
export async function complianceMatrix(ctx: Context) {
  const db = dbOf(ctx);
  const [{ data: people }, { data: rows }] = await Promise.all([
    db.from("employees").select("*").eq("organization_id", ctx.organization.id).in("status", ["active", "onboarding"]).order("last_name").limit(1000),
    db.from("suite_records").select("collection, status, employee_id, data").eq("organization_id", ctx.organization.id).in("collection", ["licences", "vetting", "right-to-work", "qualifications", "site-inductions", "training-records"]).not("employee_id", "is", null).limit(20000),
  ]);
  const soon = inDays(60), now = today();
  const by = new Map<string, { collection: string; status: string; data: Record<string, unknown> }[]>();
  for (const row of (rows ?? []) as { collection: string; status: string; employee_id: string; data: Record<string, unknown> }[]) { const list = by.get(row.employee_id) ?? []; list.push(row); by.set(row.employee_id, list); }
  const expiryState = (expiry: unknown): Cell["state"] => { const value = typeof expiry === "string" ? expiry : ""; if (!value) return "ok"; return value < now ? "expired" : value <= soon ? "expiring" : "ok"; };
  const matrixRows = ((people ?? []) as EmployeeRow[]).map((person) => {
    const mine = by.get(person.id) ?? [];
    const cells: Cell[] = [];
    const licences = mine.filter((row) => row.collection === "licences");
    const licence = licences.find((row) => row.status === "valid" || row.status === "expiring") ?? licences[0];
    cells.push(!licence ? { key: "sia", label: "SIA licence", state: "missing" } : licence.status === "revoked" ? { key: "sia", label: "SIA licence", state: "expired", detail: "Revoked or suspended" } : licence.status === "unchecked" ? { key: "sia", label: "SIA licence", state: "pending", detail: "Not yet verified" } : { key: "sia", label: "SIA licence", state: expiryState(licence.data.expiry), detail: String(licence.data.expiry ?? "") });
    const rtw = mine.find((row) => row.collection === "right-to-work" && row.status !== "lapsed");
    cells.push(!rtw ? { key: "rtw", label: "Right to work", state: "missing" } : rtw.status === "follow-up" ? { key: "rtw", label: "Right to work", state: "expiring", detail: "Follow-up due" } : { key: "rtw", label: "Right to work", state: "ok" });
    const vets = mine.filter((row) => row.collection === "vetting");
    cells.push(!vets.length ? { key: "vet", label: "Vetting", state: "missing" } : vets.some((row) => row.status === "failed") ? { key: "vet", label: "Vetting", state: "expired", detail: "A check failed" } : vets.every((row) => row.status === "passed") ? { key: "vet", label: "Vetting", state: "ok" } : { key: "vet", label: "Vetting", state: "pending", detail: "In progress" });
    const quals = mine.filter((row) => row.collection === "qualifications");
    const worst = quals.map((row) => (row.status === "expired" ? "expired" : expiryState(row.data.expiry))).sort().includes("expired") ? "expired" : quals.some((row) => expiryState(row.data.expiry) === "expiring") ? "expiring" : "ok";
    cells.push(!quals.length ? { key: "qual", label: "Qualifications", state: "missing" } : { key: "qual", label: "Qualifications", state: worst as Cell["state"] });
    const training = mine.filter((row) => row.collection === "training-records");
    cells.push(!training.length ? { key: "train", label: "Training", state: "missing" } : training.some((row) => row.status === "expired" || expiryState(row.data.expiry) === "expired") ? { key: "train", label: "Training", state: "expired" } : training.some((row) => expiryState(row.data.expiry) === "expiring") ? { key: "train", label: "Training", state: "expiring" } : { key: "train", label: "Training", state: "ok" });
    const inductions = mine.filter((row) => row.collection === "site-inductions");
    cells.push(!inductions.length ? { key: "ind", label: "Site induction", state: person.site_ids.length ? "missing" : "ok" } : inductions.some((row) => row.status === "outdated") ? { key: "ind", label: "Site induction", state: "expiring", detail: "Instructions changed" } : { key: "ind", label: "Site induction", state: "ok" });
    return { employeeId: person.id, name: `${person.first_name} ${person.last_name}`, number: person.employee_number, status: person.status, cells };
  });
  return { generatedAt: new Date().toISOString(), columns: ["SIA licence", "Right to work", "Vetting", "Qualifications", "Training", "Site induction"], rows: matrixRows };
}

async function matrix(ctx: Context) {
  if (!anyCap(ctx, ["compliance.read", "hr.manage"])) throw new HttpError(403, "Your account does not have permission to view compliance.");
  return complianceMatrix(ctx);
}

async function roster(ctx: Context, raw: unknown) {
  const input = z.object({ from: z.string().regex(/^\d{4}-\d{2}-\d{2}$/), days: z.number().int().min(1).max(42).default(7), siteId: uuid.optional() }).parse(raw);
  if (!anyCap(ctx, ["workforce.read", "workforce.manage"])) throw new HttpError(403, "Your account does not have permission to view the roster.");
  const to = new Date(Date.parse(input.from) + (input.days - 1) * 86_400_000).toISOString().slice(0, 10);
  let query = dbOf(ctx).from("suite_records").select("*").eq("organization_id", ctx.organization.id).eq("collection", "shifts").gte("data->>date", input.from).lte("data->>date", to).limit(3000);
  if (input.siteId) query = query.eq("site_id", input.siteId);
  const [{ data: shifts }, people, { data: cover }] = await Promise.all([query, employeesList(ctx, { status: ["active"] }), dbOf(ctx).from("suite_records").select("site_id, data").eq("organization_id", ctx.organization.id).eq("collection", "coverage").eq("status", "active")]);
  const rows = ((shifts ?? []) as RecordRow[]).filter((row) => siteOk(ctx, row.site_id));
  return { from: input.from, to, shifts: rows.map((row) => ({ id: row.id, reference: row.reference, status: row.status, version: row.version, employeeId: row.employee_id, siteId: row.site_id, ...row.data })), employees: people, coverage: ((cover ?? []) as { site_id: string | null; data: Record<string, unknown> }[]).map((row) => ({ siteId: row.site_id, ...row.data })), sites: ctx.sites.map((site: { id: string; name: string }) => ({ id: site.id, name: site.name })), canManage: can(ctx, "workforce.manage") };
}

async function assign(ctx: Context, raw: unknown) {
  const input = z.object({ id: uuid, employeeId: uuid.nullable(), version: z.number().int().min(1), force: z.boolean().optional() }).parse(raw);
  if (!can(ctx, "workforce.manage")) throw new HttpError(403, "Your account does not have permission to roster staff.");
  const row = await loadRow(ctx, input.id);
  if (row.collection !== "shifts" || !siteOk(ctx, row.site_id)) throw new HttpError(404, "Not found.");
  if (row.version !== input.version) throw new HttpError(409, "Someone else changed this shift. Reload it and try again.");
  if (!["open", "assigned"].includes(row.status)) throw new HttpError(409, "Only an open or assigned shift can be reassigned.");
  let warnings: Conflict[] = [];
  if (input.employeeId) {
    const conflicts = await shiftConflicts(ctx, input.employeeId, row.data, row.id, row.site_id);
    const blocking = conflicts.filter((item) => item.blocking);
    if (blocking.length) throw new HttpError(409, blocking.map((item) => item.message).join(" "), { conflicts });
    warnings = conflicts;
    if (warnings.length && !input.force) throw new HttpError(409, warnings.map((item) => item.message).join(" "), { conflicts: warnings, needsConfirmation: true });
    if (warnings.length) await dbOf(ctx).from("suite_records").insert({ organization_id: ctx.organization.id, collection: "working-time-exceptions", reference: await referenceFor(ctx, "working-time-exceptions"), status: "recorded", sensitivity: "hr", employee_id: input.employeeId, created_by: ctx.user.id, owner_id: ctx.user.id, data: { rule: warnings[0].rule === "rest" ? "Daily rest (11 hours)" : warnings[0].rule === "weekly-hours" ? "Weekly working time" : "Other", date: String(row.data.date), reason: `Rostered by manager despite: ${warnings.map((item) => item.message).join(" ")}` } });
  }
  const { data, error } = await dbOf(ctx).from("suite_records").update({ employee_id: input.employeeId, status: input.employeeId ? "assigned" : "open", version: row.version + 1, updated_at: new Date().toISOString() }).eq("organization_id", ctx.organization.id).eq("id", row.id).eq("version", row.version).select("*").single();
  fail(error, "Someone else changed this shift. Reload it and try again.");
  await snapshot(ctx, data as RecordRow, input.employeeId ? "Assigned" : "Unassigned");
  await audit(ctx, input.employeeId ? "Shift assigned" : "Shift unassigned", "suite:shifts", row.reference);
  if (input.employeeId && input.employeeId !== row.employee_id) await announceShift(ctx, data as RecordRow, input.employeeId, "assigned");
  else if (!input.employeeId && row.employee_id) await announceShift(ctx, row, row.employee_id, "cancelled");
  return { shift: { id: row.id, status: (data as RecordRow).status, version: (data as RecordRow).version, employeeId: input.employeeId }, warnings };
}
async function referenceFor(ctx: Context, collection: string) {
  const col = collectionById(collection)!;
  const { data, error } = await dbOf(ctx).rpc("suite_next_reference", { p_organization_id: ctx.organization.id, p_collection: col.id, p_prefix: col.prefix });
  fail(error);
  return String(data);
}

async function conflictsFor(ctx: Context, raw: unknown) {
  const input = z.object({ employeeId: uuid, data: z.record(z.string(), z.unknown()), siteId: uuid.nullish(), shiftId: uuid.optional() }).parse(raw);
  if (!anyCap(ctx, ["workforce.read", "workforce.manage"])) throw new HttpError(403, "Your account does not have permission to view the roster.");
  return shiftConflicts(ctx, input.employeeId, input.data, input.shiftId ?? null, input.siteId ?? null);
}

async function leaveBalance(ctx: Context, raw: unknown) {
  const input = z.object({ employeeId: uuid.optional() }).parse(raw ?? {});
  const me = await myEmployee(ctx);
  const target = input.employeeId ?? me?.id;
  if (!target) throw new HttpError(404, "No employee record is linked to your account.");
  if (target !== me?.id && !anyCap(ctx, ["hr.manage", "workforce.manage"])) throw new HttpError(403, "Your account does not have permission to view this balance.");
  const { data: person } = await dbOf(ctx).from("employees").select("contracted_hours").eq("organization_id", ctx.organization.id).eq("id", target).maybeSingle();
  const year = new Date().getUTCFullYear();
  const { data } = await dbOf(ctx).from("suite_records").select("status, data").eq("organization_id", ctx.organization.id).eq("collection", "leave-requests").eq("employee_id", target).eq("data->>leaveType", "Annual leave").gte("data->>startDate", `${year}-01-01`).lte("data->>startDate", `${year}-12-31`);
  const rows = (data ?? []) as { status: string; data: Record<string, unknown> }[];
  const sum = (status: string) => rows.filter((row) => row.status === status).reduce((total, row) => total + Number(row.data.hours ?? 0), 0);
  // Statutory minimum: 5.6 weeks of the contracted week. This is an indicator, not the employer's contractual entitlement.
  const weekly = Number(person?.contracted_hours ?? 40);
  const statutory = Math.round(weekly * 5.6 * 10) / 10;
  return { year, entitlementHours: statutory, approvedHours: sum("approved"), pendingHours: sum("submitted"), remainingHours: Math.round((statutory - sum("approved") - sum("submitted")) * 10) / 10, note: "Based on the statutory minimum for your contracted hours. Your contract may give more." };
}

async function labourCosts(ctx: Context, raw: unknown) {
  const input = z.object({ from: z.string().regex(/^\d{4}-\d{2}-\d{2}$/), to: z.string().regex(/^\d{4}-\d{2}-\d{2}$/) }).parse(raw);
  if (!anyCap(ctx, ["payroll.manage", "workforce.manage"])) throw new HttpError(403, "Your account does not have permission to view labour costs.");
  const db = dbOf(ctx);
  const [{ data: shifts }, { data: rates }] = await Promise.all([
    db.from("suite_records").select("employee_id, site_id, data, status").eq("organization_id", ctx.organization.id).eq("collection", "shifts").in("status", ["assigned", "confirmed", "completed"]).gte("data->>date", input.from).lte("data->>date", input.to).limit(5000),
    db.from("suite_records").select("employee_id, site_id, data").eq("organization_id", ctx.organization.id).eq("collection", "pay-rates").eq("status", "active"),
  ]);
  const rateFor = (employeeId: string | null, siteId: string | null) => {
    const list = (rates ?? []) as { employee_id: string | null; site_id: string | null; data: Record<string, unknown> }[];
    const pick = list.find((row) => row.employee_id && row.employee_id === employeeId) ?? list.find((row) => row.site_id && row.site_id === siteId) ?? list.find((row) => row.data.scope === "Default");
    return pick ? { hourly: Number(pick.data.hourly ?? 0), overtime: Number(pick.data.overtimeMultiplier ?? 1) } : null;
  };
  const bySite = new Map<string, { hours: number; cost: number; unrated: number }>();
  for (const row of (shifts ?? []) as { employee_id: string | null; site_id: string | null; data: Record<string, unknown> }[]) {
    const key = row.site_id ?? "none";
    const entry = bySite.get(key) ?? { hours: 0, cost: 0, unrated: 0 };
    const hours = shiftHours(row.data);
    const rate = rateFor(row.employee_id, row.site_id);
    entry.hours += hours;
    if (rate) entry.cost += hours * rate.hourly * (row.data.overtime ? rate.overtime : 1); else entry.unrated += hours;
    bySite.set(key, entry);
  }
  return { from: input.from, to: input.to, rows: [...bySite.entries()].map(([siteId, value]) => ({ siteId: siteId === "none" ? null : siteId, siteName: ctx.sites.find((site: { id: string; name: string }) => site.id === siteId)?.name ?? "No site", hours: Math.round(value.hours * 10) / 10, cost: Math.round(value.cost * 100) / 100, unratedHours: Math.round(value.unrated * 10) / 10 })), note: "Estimated from rostered shifts and the pay rates you have entered. Hours with no matching rate are shown separately." };
}

async function exportPayroll(ctx: Context, raw: unknown) {
  const input = z.object({ periodId: uuid }).parse(raw);
  if (!can(ctx, "payroll.manage")) throw new HttpError(403, "Your account does not have permission to export payroll.");
  const period = await loadRow(ctx, input.periodId);
  if (period.collection !== "pay-periods" || !["approved", "exported"].includes(period.status)) throw new HttpError(409, "Approve the pay period before exporting it.");
  const start = String(period.data.start), end = String(period.data.end);
  const db = dbOf(ctx);
  const { data: sheets } = await db.from("suite_records").select("employee_id, data").eq("organization_id", ctx.organization.id).eq("collection", "timesheets").eq("status", "approved").gte("data->>periodStart", start).lte("data->>periodEnd", end);
  const { data: expenses } = await db.from("suite_records").select("employee_id, data").eq("organization_id", ctx.organization.id).eq("collection", "expenses").eq("status", "approved").gte("data->>date", start).lte("data->>date", end);
  const people = await employeeNames(ctx, [...(sheets ?? []), ...(expenses ?? [])].map((row: { employee_id: string | null }) => row.employee_id));
  const totals = new Map<string, { hours: number; overtime: number; expenses: number }>();
  for (const row of (sheets ?? []) as { employee_id: string; data: Record<string, unknown> }[]) { const t = totals.get(row.employee_id) ?? { hours: 0, overtime: 0, expenses: 0 }; t.hours += Number(row.data.hours ?? 0); t.overtime += Number(row.data.overtimeHours ?? 0); totals.set(row.employee_id, t); }
  for (const row of (expenses ?? []) as { employee_id: string; data: Record<string, unknown> }[]) { const t = totals.get(row.employee_id) ?? { hours: 0, overtime: 0, expenses: 0 }; t.expenses += Number(row.data.amount ?? 0); totals.set(row.employee_id, t); }
  const { data: emps } = await db.from("employees").select("id, employee_number").eq("organization_id", ctx.organization.id).in("id", [...totals.keys()]);
  const numbers = new Map(((emps ?? []) as { id: string; employee_number: string }[]).map((row) => [row.id, row.employee_number]));
  const csv = (value: string) => `"${value.replaceAll('"', '""').replace(/^[=+\-@\t\r]/, "'$&")}"`;
  const lines = ["Employee number,Name,Regular hours,Overtime hours,Approved expenses"];
  for (const [id, t] of totals) lines.push([csv(numbers.get(id) ?? ""), csv(people.get(id) ?? ""), (t.hours - t.overtime).toFixed(2), t.overtime.toFixed(2), t.expenses.toFixed(2)].join(","));
  await audit(ctx, "Payroll export generated", "suite:pay-periods", period.reference);
  return { filename: `payroll-${String(period.data.name ?? period.reference).replace(/[^A-Za-z0-9._-]+/g, "-")}.csv`, rows: totals.size, csv: lines.join("\r\n") + "\r\n", note: "Hours and approved expenses only. Pay, tax and pensions are calculated in your payroll provider." };
}

async function search(ctx: Context, raw: unknown) {
  const { q } = z.object({ q: z.string().trim().min(2).max(80) }).parse(raw);
  const entitled = await entitledApps(ctx);
  const me = await myEmployee(ctx);
  const results: { kind: string; id: string; title: string; subtitle: string; app: string; collection?: string }[] = [];
  const needle = q.toLowerCase();
  if (anyCap(ctx, ["hr.directory", "hr.manage", "workforce.read"])) {
    for (const person of (await employeesList(ctx, { q })).slice(0, 8)) results.push({ kind: "Employee", id: person.id, title: person.name, subtitle: `${person.number} · ${person.jobTitle ?? "No job title"}`, app: "hr" });
  }
  for (const app of apps) if (appVisible(ctx, app.id, entitled) && app.name.toLowerCase().includes(needle)) results.push({ kind: "Application", id: app.id, title: app.name, subtitle: app.description, app: app.id });
  const cols = collections.filter((col) => (anyCap(ctx, col.read) || (col.self && me)) && entitled.has(col.app) && col.sensitivity === "standard");
  if (cols.length) {
    const { data } = await dbOf(ctx).from("suite_records").select("id, collection, reference, data, status, employee_id, site_id, created_by, owner_id").eq("organization_id", ctx.organization.id).in("collection", cols.map((col) => col.id)).or(`reference.ilike.%${q.replace(/[%,()]/g, "")}%`).limit(12);
    for (const row of (data ?? []) as RecordRow[]) { const col = collectionById(row.collection)!; if (readable(ctx, col, row, me)) results.push({ kind: col.label, id: row.id, title: titleOf(col, row.data) || row.reference, subtitle: row.reference, app: col.app, collection: col.id }); }
  }
  return results.slice(0, 25);
}

async function appsList(ctx: Context) {
  const entitled = await entitledApps(ctx);
  const me = await myEmployee(ctx);
  const visible = apps.filter((app) => appVisible(ctx, app.id, entitled)).map((app) => ({
    ...app,
    nav: app.nav.filter((item) => {
      if (item.needs && !anyCap(ctx, item.needs)) return false;
      if (item.kind === "collection") { const col = collectionById(item.collection); return !!col && (anyCap(ctx, col.read) || (!!col.self && !!me) || (!!col.selfCreate && !!me)); }
      return true;
    }),
  })).filter((app) => app.nav.length > 0);
  return { apps: visible, employee: me ? directory(me) : null, organization: { id: ctx.organization.id, name: ctx.organization.name, slug: (ctx.organization as { slug?: string }).slug ?? null }, user: { id: ctx.user.id, name: ctx.officer.name, role: ctx.officer.roleId }, sites: ctx.sites.map((site: { id: string; name: string }) => ({ id: site.id, name: site.name })) };
}

async function tasks(ctx: Context) {
  const me = await myEmployee(ctx);
  const out: { id: string; collection: string; label: string; title: string; status: string; app: string }[] = [];
  const watch: [string, string[]][] = [["leave-requests", ["submitted"]], ["contracts", ["pending-approval"]], ["timesheets", ["submitted"]], ["expenses", ["submitted"]], ["overtime", ["requested"]], ["shift-swaps", ["requested", "agreed"]], ["vacancies", ["pending-approval"]], ["offers", ["draft"]], ["onboarding-tasks", ["pending"]]];
  for (const [id, statuses] of watch) {
    const col = collectionById(id)!;
    const move = col.transitions?.find((item) => statuses.some((s) => item.from.includes(s)));
    const may = move?.caps ? anyCap(ctx, move.caps) : writable(ctx, col);
    if (!may || !anyCap(ctx, col.read)) continue;
    const { data } = await dbOf(ctx).from("suite_records").select("id, status, reference, data, employee_id").eq("organization_id", ctx.organization.id).eq("collection", id).in("status", statuses).order("created_at").limit(10);
    for (const row of (data ?? []) as RecordRow[]) if (!me || row.employee_id !== me.id) out.push({ id: row.id, collection: id, label: col.label, title: titleOf(col, row.data) || row.reference, status: row.status, app: col.app });
  }
  if (me) {
    const { data } = await dbOf(ctx).from("suite_records").select("id, status, reference, data").eq("organization_id", ctx.organization.id).eq("collection", "shifts").eq("employee_id", me.id).eq("status", "assigned").limit(10);
    for (const row of (data ?? []) as RecordRow[]) out.push({ id: row.id, collection: "shifts", label: "Shift to confirm", title: `${row.data.date} ${row.data.start}`, status: row.status, app: "workplace" });
  }
  return out.slice(0, 40);
}

// ------------------------------------------------------------------ home dashboard
async function homeOverview(ctx: Context, raw: unknown) {
  const input = z.object({ from: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(), days: z.number().int().min(7).max(28).default(21) }).parse(raw ?? {});
  const db = dbOf(ctx);
  const me = await myEmployee(ctx);
  const from = input.from ?? today();
  const to = new Date(Date.parse(from) + (input.days - 1) * 86_400_000).toISOString().slice(0, 10);
  const manager = anyCap(ctx, ["hr.manage", "workforce.manage"]);
  type Item = { kind: "leave" | "absence"; label: string; start: string; end: string; status: string };
  const byPerson = new Map<string, { employeeId: string; name: string; jobTitle: string | null; items: Item[] }>();
  const collect = (rows: { employee_id: string | null; status: string; data: Record<string, unknown> }[], kind: Item["kind"], label: (data: Record<string, unknown>) => string) => {
    for (const row of rows) if (row.employee_id) {
      const entry = byPerson.get(row.employee_id) ?? { employeeId: row.employee_id, name: "", jobTitle: null, items: [] };
      entry.items.push({ kind, label: label(row.data), start: String(row.data.startDate), end: String(row.data.endDate ?? row.data.startDate), status: row.status });
      byPerson.set(row.employee_id, entry);
    }
  };
  if (manager || me) {
    let leave = db.from("suite_records").select("employee_id, status, data").eq("organization_id", ctx.organization.id).eq("collection", "leave-requests").in("status", ["submitted", "approved"]).lte("data->>startDate", to).gte("data->>endDate", from).limit(500);
    let away = db.from("suite_records").select("employee_id, status, data").eq("organization_id", ctx.organization.id).eq("collection", "absences").neq("status", "closed").lte("data->>startDate", to).limit(500);
    if (!manager && me) { leave = leave.eq("employee_id", me.id); away = away.eq("employee_id", me.id); }
    const [{ data: leaveRows }, { data: absenceRows }] = await Promise.all([leave, away]);
    collect((leaveRows ?? []) as never, "leave", (data) => String(data.leaveType ?? "Leave"));
    // Reasons for absence stay private to HR: the timeline only says "Absence".
    collect(((absenceRows ?? []) as { employee_id: string | null; status: string; data: Record<string, unknown> }[]).filter((row) => String(row.data.endDate ?? to) >= from) as never, "absence", () => "Absence");
  }
  const names = await db.from("employees").select("id, first_name, last_name, job_title").eq("organization_id", ctx.organization.id).in("id", [...byPerson.keys()]);
  for (const person of (names.data ?? []) as { id: string; first_name: string; last_name: string; job_title: string | null }[]) { const entry = byPerson.get(person.id); if (entry) { entry.name = `${person.first_name} ${person.last_name}`; entry.jobTitle = person.job_title; } }

  const onboarding: { employeeId: string; name: string; jobTitle: string | null; done: number; total: number }[] = [];
  if (anyCap(ctx, ["hr.manage", "compliance.manage"])) {
    const { data: newStarters } = await db.from("employees").select("id, first_name, last_name, job_title").eq("organization_id", ctx.organization.id).eq("status", "onboarding").order("created_at", { ascending: false }).limit(6);
    const ids = ((newStarters ?? []) as { id: string }[]).map((row) => row.id);
    const { data: tasks } = ids.length ? await db.from("suite_records").select("employee_id, status").eq("organization_id", ctx.organization.id).eq("collection", "onboarding-tasks").in("employee_id", ids) : { data: [] };
    for (const person of (newStarters ?? []) as { id: string; first_name: string; last_name: string; job_title: string | null }[]) {
      const mine = ((tasks ?? []) as { employee_id: string; status: string }[]).filter((row) => row.employee_id === person.id);
      onboarding.push({ employeeId: person.id, name: `${person.first_name} ${person.last_name}`, jobTitle: person.job_title, done: mine.filter((row) => row.status === "done").length, total: mine.length });
    }
  }

  const upcoming: { id: string; kind: string; title: string; sub: string; when: string; app: string; collection: string; tone: "info" | "warning" }[] = [];
  if (me) {
    const { data: shifts } = await db.from("suite_records").select("id, status, data").eq("organization_id", ctx.organization.id).eq("collection", "shifts").eq("employee_id", me.id).in("status", ["assigned", "confirmed"]).gte("data->>date", today()).order("data->>date", { ascending: true }).limit(4);
    for (const row of (shifts ?? []) as { id: string; status: string; data: Record<string, unknown> }[]) upcoming.push({ id: row.id, kind: "Shift", title: `${row.data.kind ?? "Shift"} shift${row.data.role ? ` · ${row.data.role}` : ""}`, sub: row.status === "assigned" ? "Needs your confirmation" : "Confirmed", when: `${row.data.date} ${row.data.start}`, app: "workplace", collection: "shifts", tone: row.status === "assigned" ? "warning" : "info" });
    const { data: training } = await db.from("suite_records").select("id, data").eq("organization_id", ctx.organization.id).eq("collection", "training-records").eq("employee_id", me.id).eq("status", "booked").order("data->>date", { ascending: true }).limit(2);
    for (const row of (training ?? []) as { id: string; data: Record<string, unknown> }[]) upcoming.push({ id: row.id, kind: "Training", title: String(row.data.course ?? "Training"), sub: "Booked", when: String(row.data.date ?? ""), app: "workplace", collection: "training-records", tone: "info" });
  }
  if (can(ctx, "workforce.manage")) {
    const { count } = await db.from("suite_records").select("id", { count: "exact", head: true }).eq("organization_id", ctx.organization.id).eq("collection", "shifts").eq("status", "open").gte("data->>date", today()).lte("data->>date", inDays(7));
    if (count) upcoming.unshift({ id: "open-shifts", kind: "Roster", title: `${count} open shift${count === 1 ? "" : "s"} this week`, sub: "Assign people in rostering", when: "Next 7 days", app: "workforce", collection: "roster", tone: "warning" });
  }
  return { from, to, absences: [...byPerson.values()].filter((entry) => entry.name).sort((a, b) => a.name.localeCompare(b.name)), onboarding, upcoming, viewingAll: manager };
}

// ------------------------------------------------------------------ administration of applications
async function catalogue(ctx: Context) {
  if (!can(ctx, "admin")) throw new HttpError(403, "Your account does not have permission to manage applications.");
  const entitled = await entitledApps(ctx);
  const { data } = await dbOf(ctx).from("tenant_entitlements").select("apps").eq("organization_id", ctx.organization.id).maybeSingle();
  const granted: string[] | null = data?.apps ?? null;
  const off = new Set((ctx.settings.disabledApps ?? []).filter((item: string) => item.startsWith("app:")).map((item: string) => item.slice(4)));
  return apps.map((app) => ({ id: app.id, name: app.name, group: app.group, description: app.description, includedInPlan: granted === null || granted.includes(app.id), switchedOff: off.has(app.id), available: entitled.has(app.id), locked: app.id === "admin" }));
}

async function setApp(ctx: Context, raw: unknown) {
  if (!can(ctx, "admin")) throw new HttpError(403, "Your account does not have permission to manage applications.");
  const input = z.object({ app: z.string().max(30), enabled: z.boolean() }).parse(raw);
  if (!appById(input.app)) throw new HttpError(404, "Not found.");
  if (input.app === "admin" && !input.enabled) throw new HttpError(400, "Administration cannot be switched off.");
  const current = await readSettings(ctx.organization.id);
  const rest = current.settings.disabledApps.filter((item) => item !== `app:${input.app}`);
  const disabledApps = input.enabled ? rest : [...rest, `app:${input.app}`];
  const settings = { ...current.settings, disabledApps };
  const payload = { settings: settings as unknown as NonNullable<Json>, revision: current.revision + 1, updated_by: ctx.user.id, updated_at: new Date().toISOString() };
  const db = dbOf(ctx);
  if (current.revision === 0) { const { error } = await db.from("organization_settings").insert({ organization_id: ctx.organization.id, ...payload }); fail(error); }
  else { const { data, error } = await db.from("organization_settings").update(payload).eq("organization_id", ctx.organization.id).eq("revision", current.revision).select("revision").maybeSingle(); fail(error); if (!data) throw new HttpError(409, "Another administrator changed the settings. Reload and try again."); }
  await audit(ctx, input.enabled ? "Application switched on" : "Application switched off", "settings", input.app);
  return catalogue(ctx);
}

// ------------------------------------------------------------------ dispatcher
export async function suiteAction(ctx: Context, action: string, input: unknown): Promise<unknown> {
  switch (action) {
    case "suite.apps": return appsList(ctx);
    case "suite.dashboard": return dashboard(ctx, input);
    case "suite.list": return list(ctx, input);
    case "suite.get": return get(ctx, input);
    case "suite.create": return create(ctx, input);
    case "suite.update": return update(ctx, input);
    case "suite.transition": return transition(ctx, input);
    case "suite.search": return search(ctx, input);
    case "suite.tasks": return tasks(ctx);
    case "home.overview": return homeOverview(ctx, input);
    case "calendar.mine": return calendarMine(ctx, input);
    case "suite.catalogue": return catalogue(ctx);
    case "suite.setApp": return setApp(ctx, input);
    case "suite.bootstrap": return bootstrap(ctx);
    case "employees.list": return employeesList(ctx, input);
    case "employees.get": return employeeGet(ctx, input);
    case "employees.create": return employeeCreate(ctx, input);
    case "employees.update": return employeeUpdate(ctx, input);
    case "employees.private": return employeePrivateSet(ctx, input);
    case "employees.activate": return employeeActivate(ctx, input);
    case "employees.link": return linkUser(ctx, input);
    case "employees.createAccount": return createEmployeeAccount(ctx, input);
    case "employees.resetPassword": return resetEmployeePassword(ctx, input);
    case "employees.onboarding": { const { id } = z.object({ id: uuid }).parse(input); if (!can(ctx, "hr.manage")) throw new HttpError(403, "Your account does not have permission to start onboarding."); await assertEmployee(ctx, id); return startOnboarding(ctx, id); }
    case "workforce.roster": return roster(ctx, input);
    case "workforce.assign": return assign(ctx, input);
    case "workforce.conflicts": return conflictsFor(ctx, input);
    case "workforce.costs": return labourCosts(ctx, input);
    case "hr.leaveBalance": return leaveBalance(ctx, input);
    case "compliance.matrix": return matrix(ctx);
    case "recruitment.hire": return hire(ctx, input);
    case "payroll.export": return exportPayroll(ctx, input);
    default: { const handled = await fieldAction(ctx, action, input); if (handled !== undefined) return handled; throw new HttpError(404, "Unknown action."); }
  }
}
export type { Db };
