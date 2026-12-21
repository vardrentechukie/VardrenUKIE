import "server-only";
import { appOrigin, emailBrandFor, sendTemplate } from "./email";
import {notifyOrganization} from "./notifications";
import { chatAction, dbOf } from "./chat";
import { randomBytes } from "node:crypto";
import { accessAction } from "./secure-access";
import { isDeepStrictEqual } from "node:util";
import { z } from "zod";
import type { Incident } from "@/services/mock/data/ops";
import type { Json } from "@/lib/supabase/database.types";
import { collectionKey } from "@/lib/collection-merge";
import { context, organizations, canReadRecord, assertWrite, requireCapability, requireApproval, can, audit, type Context } from "./context";
import { HttpError } from "./auth-session";
import { evidenceList } from "./evidence";
import { documentFileUnchanged } from "./document-integrity";
import { documentSchema } from "@/domain/document";
import { handoverEligibility } from "@/domain/handover";
import { workspacePreferences } from "@/domain/admin";
import { referencePrefixes, organisationCode, parseReference } from "@/domain/codes";
import { looseReferencePattern } from "@/domain/references";
import { kindById, registerProblem, type RegisterRecord } from "@/domain/registers";

const isSupervisorOrCommand = (ctx: Context) => can(ctx, "ops.supervise") || can(ctx, "command");
const object = z.record(z.string(), z.unknown());
const collectionInput = z.object({ collection: z.string().max(64), previous: z.array(object).max(5000), next: z.array(object).max(5000) });
const incidentInput = z.object({
  ref: z.string().min(2).max(160), siteId: z.uuid(), title: z.string().min(2).max(500),
  category: z.string().min(2).max(100), priority: z.enum(["routine", "urgent", "critical"]),
  summary: z.string().max(100000), zone: z.string().max(500), reportedAt: z.iso.datetime(),
}).passthrough();

/** The old messaging system (channels, messages and client links in operational_records), retired for the chat tables. */
const retiredRecordTypes=new Set(["channels","messages","clientLinks"]);

function check(error: { message: string } | null) {
  if (error) throw new HttpError(409, "The record could not be saved. Check the values and retry.");
}

async function conflict(ctx: Context, collection: string, reference: string): Promise<never> {
  let remote: unknown=null;
  if (collection==="incidents") {
    const {data}=await ctx.db.from("incidents").select("details,category,reported_by").eq("organization_id",ctx.organization.id).eq("reference",reference).maybeSingle();
    if (data && ctx.settings.restrictedCategories.includes(data.category) && data.reported_by!==ctx.user.id && !can(ctx,"ops.supervise")) throw new HttpError(403,"This incident is restricted.");
    remote=data?.details??null;
  } else {
    const {data}=await ctx.db.from("operational_records").select("payload,created_by").eq("organization_id",ctx.organization.id).eq("record_type",collection).eq("reference",reference).maybeSingle();
    if (data && !canReadRecord(ctx,collection,data.payload as Record<string,unknown>,data.created_by)) throw new HttpError(403,"This record is restricted.");
    remote=data?.payload??null;
  }
  throw new HttpError(409,"This record changed on the server.",{code:"SYNC_CONFLICT",collection,reference,remote});
}

export async function incidentList(ctx: Context) {
  if(ctx.settings.disabledApps.includes("incidents"))return [];
  const { data, error } = await ctx.db.from("incidents").select("details, category, reported_by, site_id").eq("organization_id", ctx.organization.id).order("created_at", { ascending: false }).limit(1000);
  check(error);
  return (data ?? []).filter((item)=>ctx.sites.some((site)=>site.id===item.site_id)).filter((item) => !ctx.settings.restrictedCategories.includes(item.category) || item.reported_by === ctx.user.id || can(ctx, "ops.supervise")).map((item) => item.details as Incident);
}

/** Earlier versions of an incident or notebook entry, newest first, for people who may read the record as it stands. */
export async function recordRevisions(ctx: Context, input: unknown) {
  const body=z.object({type:z.enum(["incident","notebook"]),reference:z.string().min(1).max(160)}).parse(input);
  if(body.type==="incident"){
    if(ctx.settings.disabledApps.includes("incidents"))throw new HttpError(403,"Incident management is disabled.");
    const {data:row,error}=await ctx.db.from("incidents").select("id,category,reported_by,site_id").eq("organization_id",ctx.organization.id).eq("reference",body.reference).maybeSingle();
    check(error);
    if(!row||!ctx.sites.some((site)=>site.id===row.site_id)||(ctx.settings.restrictedCategories.includes(row.category)&&row.reported_by!==ctx.user.id&&!can(ctx,"ops.supervise")))throw new HttpError(404,"Incident not found.");
  }else{
    const {data:row,error}=await ctx.db.from("operational_records").select("id,payload,created_by").eq("organization_id",ctx.organization.id).eq("record_type","notebook").eq("reference",body.reference).maybeSingle();
    check(error);
    if(!row||!canReadRecord(ctx,"notebook",row.payload as Record<string,unknown>,row.created_by)||(row.created_by!==ctx.user.id&&!isSupervisorOrCommand(ctx)))throw new HttpError(404,"Notebook entry not found.");
  }
  const {data:revisions,error:revisionError}=await dbOf(ctx).from("record_revisions").select("revision,changed_at,previous").eq("organization_id",ctx.organization.id).eq("record_type",body.type==="incident"?"incidents":"notebook").eq("reference",body.reference).order("revision",{ascending:false}).limit(200);
  check(revisionError);
  await audit(ctx,"Record history viewed",body.type,body.reference);
  return ((revisions??[]) as {revision:number;changed_at:string;previous:Record<string,unknown>}[]).map((item)=>({revision:item.revision,replacedAt:item.changed_at,previous:body.type==="incident"?item.previous.details:item.previous.payload}));
}

export async function bootstrap(headers: Headers, organizationId?: string) {
  const ctx = await context(headers, organizationId);
  const [incidents, evidence] = await Promise.all([incidentList(ctx), can(ctx, "evidence")&&!ctx.settings.disabledApps.includes("evidence") ? evidenceList(ctx) : []]);
  return { officer:ctx.officer,sites:ctx.sites,organizationName:ctx.organization.name,incidents,evidence,preferences:workspacePreferences(ctx.settings) };
}

async function syncCollection(ctx: Context, raw: unknown) {
  const { collection, previous, next } = collectionInput.parse(raw);
  if(retiredRecordTypes.has(collection))throw new HttpError(410,"The old messaging system has been retired. Use Messaging.");
  if(collection==="occurrences")throw new HttpError(403,"Occurrence entries must be recorded through the daily occurrence book. Existing unsent entries need manual review.");
  const base = new Map(previous.map((item) => [collectionKey(item), item]));
  const latest = new Map(next.map((item) => [collectionKey(item), item]));
  if (latest.size !== next.length) throw new HttpError(400, "Each record must have a unique reference.");
  for (const [reference, payload] of latest) {
    if (isDeepStrictEqual(base.get(reference),payload)) continue;
    if (collection === "incidents") {
      if(ctx.settings.disabledApps.includes("incidents"))throw new HttpError(403,"Incident management is disabled.");
      const incident = incidentInput.parse(payload);
      if(!ctx.sites.some((site)=>site.id===incident.siteId))throw new HttpError(403,"This site is restricted.");
      const { data: original, error } = await ctx.db.from("incidents").select("id, details, reported_by, category, site_id").eq("organization_id", ctx.organization.id).eq("reference", reference).single();
      check(error);
      if (!original || (original.reported_by !== ctx.user.id && !can(ctx, "ops.supervise") && !can(ctx, "command"))) throw new HttpError(403, "You cannot update this incident.");
      if (original.category!==incident.category || original.site_id!==incident.siteId || incident.ref!==reference) throw new HttpError(400,"An incident’s category, site and reference cannot be changed.");
      if(payload.status==="closed"&&(original.details as Record<string,unknown>).status!=="closed")requireApproval(ctx,"incident");
      const { data: updated, error: updateError } = await ctx.db.from("incidents").update({
        title: incident.title, priority: incident.priority, status: payload.status === "closed" ? "closed" : "open",
        description: incident.summary, location: incident.zone, details: payload as NonNullable<Json>,
      }).eq("id", original.id).eq("organization_id", ctx.organization.id).eq("details", JSON.stringify(base.get(reference) ?? original.details)).select("id").maybeSingle();
      check(updateError);
      if (!updated) await conflict(ctx,collection,reference);
      await audit(ctx, "Incident updated", "incident", reference);
      continue;
    }
    const { data: original, error } = await ctx.db.from("operational_records").select("id, payload, created_by").eq("organization_id", ctx.organization.id).eq("record_type", collection).eq("reference", reference).maybeSingle();
    check(error);
    assertWrite(ctx, collection, payload, original?.created_by ?? ctx.user.id);
    if (original && !canReadRecord(ctx, collection, original.payload as Record<string, unknown>, original.created_by)) throw new HttpError(403, "This record is restricted.");
    if (collection === "registers") {
      const next = payload as unknown as RegisterRecord;
      const kind = kindById(String(next.kind));
      if (!kind) throw new HttpError(400, "Unknown record kind.");
      if (next.ref !== reference) throw new HttpError(400, "A record's reference cannot be changed.");
      if (kind.supervisorWrites && !isSupervisorOrCommand(ctx)) throw new HttpError(403, `Only supervisors or control can manage ${kind.plural.toLowerCase()}.`);
      const problem = registerProblem(original ? (original.payload as unknown as RegisterRecord) : null, next);
      if (problem) throw new HttpError(400, problem);
      if (next.history.at(-1)?.by !== ctx.officer.name) throw new HttpError(400, "History entries must be made by the signed-in account.");
      if (!original) {
        if (next.createdBy !== ctx.user.id) throw new HttpError(400, "The author must be the signed-in account.");
        const loose = ctx.db as unknown as { from(table: string): { select(cols: string): { eq(col: string, value: string): { eq(col: string, value: string): { maybeSingle(): Promise<{ data: { allocated_by: string } | null }> } } } } };
        const { data: registered } = await loose.from("record_registry").select("allocated_by").eq("organization_id", ctx.organization.id).eq("reference", reference).maybeSingle();
        if (!registered || registered.allocated_by !== ctx.user.id) throw new HttpError(400, "Allocate a reference from the server before saving this record.");
      }
    }
    if(collection === "documents"){
      const doc=documentSchema.parse(payload);
      if(!documentFileUnchanged(original ? original.payload as Record<string,unknown> : null,doc))throw new HttpError(403,"Files must be added through the document upload workflow.");
      if(doc.ref!==reference)throw new HttpError(400,"Document reference cannot be changed.");
      if((!doc.siteId || (original && !(original.payload as Record<string,unknown>).siteId))&&!can(ctx,"admin"))throw new HttpError(403,"Only administrators can manage organisation-wide documents.");
      if(doc.updatedBy!==ctx.officer.name)throw new HttpError(400,"Document author must match the signed-in account.");
    }
    if(collection === "submissions" && (payload.templateId === "shift-handover" || (original?.payload as Record<string,unknown> | undefined)?.templateId === "shift-handover")){
      if(original)throw new HttpError(403,"Submitted handovers can only be accepted through the handover workflow.");
      const values=z.object({signature:z.object({data:z.string().min(1).max(300000),at:z.string(),by:z.string()}),siteId:z.uuid(),outgoingUserId:z.uuid()}).passthrough().parse(payload.values);
      if(payload.state!=="submitted"||values.outgoingUserId!==ctx.user.id||payload.siteId!==values.siteId||!ctx.sites.some((site)=>site.id===values.siteId)||"acceptance" in values)throw new HttpError(403,"Invalid handover details.");
    }
    if (collection === "submissions" && original) {
      const originalPayload=original.payload as Record<string,unknown>;
      if (["witness-statement","officer-statement"].includes(String(originalPayload.templateId)) && ["submitted","awaiting-approval","handed-over"].includes(String(originalPayload.state))) {
        if (!isDeepStrictEqual(originalPayload.values,payload.values) || originalPayload.state!==payload.state) throw new HttpError(403,"This statement is locked. Create a continuation statement or use its approval workflow.");
      }
    }
    if (payload.siteId && !ctx.sites.some((site) => site.id === payload.siteId)) throw new HttpError(403, "This site is not in your organization.");
    if(collection==="records"&&payload.kind==="exclusion"&&payload.status==="active")requireApproval(ctx,"exclusion");
    if(collection==="clinicalReports"){
      const report=z.object({state:z.string().min(1)}).passthrough().parse(payload.report);
      const old=original?(original.payload as Record<string,unknown>).report as Record<string,unknown>:null;
      if(report.state!=="draft"&&report.state!=="awaiting-review")requireApproval(ctx,"clinical");
      if(old&&old.state!=="draft"&&!isDeepStrictEqual(old,report))requireApproval(ctx,"clinical");
    }
    if (original) {
      if (isDeepStrictEqual(original.payload,payload)) continue;
      const { data: updated, error: updateError } = await ctx.db.from("operational_records").update({ payload: payload as NonNullable<Json> })
        .eq("id", original.id).eq("organization_id", ctx.organization.id).eq("payload", JSON.stringify(base.get(reference) ?? {})).select("id").maybeSingle();
      check(updateError);
      if (!updated) await conflict(ctx,collection,reference);
    } else {
      if (base.has(reference)) await conflict(ctx,collection,reference);
      const { error: insertError } = await ctx.db.from("operational_records").insert({
        organization_id: ctx.organization.id, record_type: collection, reference,
        payload: payload as NonNullable<Json>, created_by: ctx.user.id,
        site_id: typeof payload.siteId === "string" ? payload.siteId : null,
      });
      if (insertError?.code==="23505") await conflict(ctx,collection,reference);
      check(insertError);
    }
    if(collection==="submissions"&&payload.state!=="draft"&&(!original||(original.payload as Record<string,unknown>).state==="draft"))await notifyOrganization(ctx,"form.submitted",reference);
    if(!original&&collection==="registers"&&payload.kind==="emergency")await notifyOrganization(ctx,"emergency",reference);
    if(!original&&collection==="intel"&&payload.status==="pending")await notifyOrganization(ctx,"intel.pending",reference);
    if(collection==="clinicalReports"&&(payload.report as {state?:string})?.state==="awaiting-review"&&(!original||((original.payload as Record<string,unknown>).report as {state?:string})?.state!=="awaiting-review"))await notifyOrganization(ctx,"clinical.review",reference);
    await audit(ctx, original ? "Record updated" : "Record created", collection, reference);
  }
  for (const reference of base.keys()) {
    if (latest.has(reference)) continue;
    if (collection === "incidents") throw new HttpError(403, "Incidents are closed rather than deleted.");
    if (collection === "documents") throw new HttpError(403, "Documents and their history cannot be deleted here.");
    const { data: original, error } = await ctx.db.from("operational_records").select("id, payload, created_by").eq("organization_id", ctx.organization.id).eq("record_type", collection).eq("reference", reference).maybeSingle();
    check(error);
    if (!original) continue;
    const payload = original.payload as Record<string, unknown>;
    assertWrite(ctx, collection, payload, original.created_by);
    if(ctx.settings.legalHolds.some((hold)=>hold.reference===reference||hold.reference===payload.ref||hold.reference===payload.incidentRef))throw new HttpError(403,"A legal hold prevents deleting this record.");
    if (collection === "clinicalReports" || (collection === "notebook" && payload.state === "finalised") || (collection === "submissions" && payload.state !== "draft")) throw new HttpError(403, "Locked records cannot be deleted.");
    const { data: deleted, error: deleteError } = await ctx.db.from("operational_records").delete().eq("id", original.id).eq("organization_id", ctx.organization.id).eq("payload", JSON.stringify(base.get(reference))).select("id").maybeSingle();
    check(deleteError);
    if (!deleted) await conflict(ctx,collection,reference);
    await audit(ctx, "Record deleted", collection, reference);
  }
}

export async function workspaceAction(headers: Headers, action: string, input: unknown, organizationId?: string): Promise<unknown> {
  if (action.startsWith("access.")) return accessAction(headers, action, input);
  if (action === "session.organizations") return organizations(headers);
  // Companies are created only by Vardren platform administrators (see platform.createCompany). Nobody creates one for themselves.
  if (action === "session.createOrganization") throw new HttpError(403, "Companies are created by Vardren. Contact your administrator if you require access.", { code: "REGISTRATION_CLOSED" });
  if (action === "session.bootstrap") return bootstrap(headers, organizationId);
  const ctx = await context(headers, organizationId);
  if (action.startsWith("chat.")) return chatAction(ctx, action, input);
  switch (action) {
    case "settings.preferences":return {preferences:workspacePreferences(ctx.settings),officer:ctx.officer,sites:ctx.sites,organizationName:ctx.organization.name};
    case "session.currentOfficer": return ctx.officer;
    case "session.sites": return ctx.sites;
    case "session.currentSite": return ctx.sites[0] ?? null;
    case "session.createSite": {
      requireCapability(ctx, "admin");
      const body = z.object({ name: z.string().trim().min(2).max(200), code: z.string().regex(/^[A-Z0-9-]{2,12}$/), region: z.string().max(200).default(""), address: z.string().max(1000).default("") }).parse(input);
      const { data, error } = await ctx.db.from("sites").insert({ ...body, organization_id: ctx.organization.id }).select("id,name,code,region,address").single();
      check(error); return data;
    }
    case "session.currentShift": {
      const { data, error } = await ctx.db.from("shifts").select("*").eq("organization_id", ctx.organization.id).eq("officer_id", ctx.user.id).in("status", ["scheduled","active"]).order("starts_at").limit(1).maybeSingle();
      check(error);
      if (!data) throw new HttpError(404, "No active or scheduled shift was found.");
      return { id: data.id, officerId: data.officer_id, siteId: data.site_id, start: data.starts_at, end: data.ends_at, status: data.status };
    }
    case "incidents.recent": return incidentList(ctx);
    case "incidents.create": {
      if(ctx.settings.disabledApps.includes("incidents"))throw new HttpError(403,"Incident management is disabled.");
      const incident = incidentInput.parse(input);
      if(!ctx.settings.categories[incident.category])throw new HttpError(400,"Choose a configured incident category.");
      if (!ctx.sites.some((site) => site.id === incident.siteId)) throw new HttpError(403, "Choose a site in your organization.");
      {
        const loose = ctx.db as unknown as { from(table: string): { select(cols: string): { eq(col: string, value: string): { eq(col: string, value: string): { maybeSingle(): Promise<{ data: { allocated_by: string } | null }> } } } } };
        const { data: registered } = await loose.from("record_registry").select("allocated_by").eq("organization_id", ctx.organization.id).eq("reference", incident.ref).maybeSingle();
        if ((registered || parseReference(incident.ref)) && (!registered || registered.allocated_by !== ctx.user.id)) throw new HttpError(400, "This reference was not issued to you. Create the incident again.");
      }
      const value = { ...incident, reportedBy: ctx.officer.name, sync: "synced" };
      const { error } = await ctx.db.from("incidents").insert({
        organization_id: ctx.organization.id, site_id: incident.siteId, reference: incident.ref,
        title: incident.title, category: incident.category, priority: incident.priority, reported_by: ctx.user.id,
        description: incident.summary, location: incident.zone, occurred_at: incident.reportedAt, details: value as NonNullable<Json>,
      });
      check(error); await audit(ctx, "Incident created", "incident", incident.ref); if(incident.priority==="critical")await notifyOrganization(ctx,"incident.critical",incident.ref); return value;
    }
    case "occurrences.recent": {
      requireCapability(ctx,"ops.core");if(ctx.settings.disabledApps.includes("occurrence-book"))throw new HttpError(403,"The occurrence book is disabled.");
      const {data,error}=await ctx.db.from("operational_records").select("payload,created_by").eq("organization_id",ctx.organization.id).eq("record_type","occurrences").order("created_at",{ascending:false}).limit(1000);check(error);
      return (data??[]).filter((row)=>canReadRecord(ctx,"occurrences",row.payload as Record<string,unknown>,row.created_by)).map((row)=>row.payload).reverse();
    }
    case "occurrences.create": {
      requireCapability(ctx,"ops.core");if(ctx.settings.disabledApps.includes("occurrence-book"))throw new HttpError(403,"The occurrence book is disabled.");
      const entry=z.object({requestId:z.uuid(),siteId:z.uuid(),type:z.enum(["General","Shift","Operational","Incident","Health and safety","Visitor"]),text:z.string().trim().min(1).max(10000)}).parse(input);
      if(!ctx.sites.some((site)=>site.id===entry.siteId))throw new HttpError(403,"This site is not available to your account.");
      const {data,error}=await ctx.db.rpc("create_occurrence_entry",{p_organization_id:ctx.organization.id,p_site_id:entry.siteId,p_actor_id:ctx.user.id,p_request_id:entry.requestId,p_type:entry.type,p_text:entry.text});check(error);return data;
    }
    case "push.subscribe": {
      const body = z.object({ endpoint: z.url().max(1000), keys: z.object({ p256dh: z.string().max(200), auth: z.string().max(100) }) }).parse(input);
      const loose = ctx.db as unknown as { from(table: string): { upsert(row: Record<string, unknown>, options: { onConflict: string }): Promise<{ error: { message: string } | null }> } };
      const { error } = await loose.from("push_subscriptions").upsert({ endpoint: body.endpoint, organization_id: ctx.organization.id, user_id: ctx.user.id, p256dh: body.keys.p256dh, auth: body.keys.auth }, { onConflict: "endpoint" });
      if (error) throw new HttpError(500, "Alerts could not be turned on for this device.");
      return null;
    }
    case "push.unsubscribe": {
      const body = z.object({ endpoint: z.url().max(1000) }).parse(input);
      const loose = ctx.db as unknown as { from(table: string): { delete(): { eq(col: string, value: string): { eq(col: string, value: string): Promise<unknown> } } } };
      await loose.from("push_subscriptions").delete().eq("endpoint", body.endpoint).eq("user_id", ctx.user.id);
      return null;
    }
    case "references.allocate": {
      requireCapability(ctx,"ops.core");
      const body=z.object({type:z.string().length(3),siteId:z.uuid().optional()}).parse(input);
      if(!referencePrefixes.some((prefix)=>prefix.code===body.type))throw new HttpError(400,"Choose a supported record type.");
      const refSite=body.siteId?ctx.sites.find((site)=>site.id===body.siteId):ctx.sites[0];
      if(body.siteId&&!refSite)throw new HttpError(403,"Choose a site in your organization.");
      const loose=ctx.db as unknown as {rpc(name:string,args:Record<string,unknown>):Promise<{data:unknown;error:{message:string}|null}>};
      const {data,error}=await loose.rpc("allocate_reference_v2",{p_organization_id:ctx.organization.id,p_actor_id:ctx.user.id,p_type:body.type,p_default_org_code:organisationCode(ctx.organization.slug),p_year:new Date().getUTCFullYear(),p_site_code:refSite?.code??null});
      if(error||typeof data!=="string")throw new HttpError(409,"A reference could not be allocated. Retry.");
      await audit(ctx,"Reference allocated",body.type,data);
      return data;
    }
    case "links.add": {
      requireCapability(ctx,"ops.core");
      const body=z.object({from:z.string().max(60),to:z.string().max(60),relation:z.string().regex(/^[a-z-]{2,40}$/).default("related")}).parse(input);
      if(!looseReferencePattern.test(body.from)||!looseReferencePattern.test(body.to))throw new HttpError(400,"Both records need a valid Vardren reference.");
      const registry=ctx.db as unknown as {from(table:string):{select(cols:string):{eq(col:string,value:string):{in(col:string,values:string[]):Promise<{data:{reference:string}[]|null}>}}}};
      const {data:known}=await registry.from("record_registry").select("reference").eq("organization_id",ctx.organization.id).in("reference",[body.from,body.to]);
      if(![body.from,body.to].every((reference)=>known?.some((row)=>row.reference===reference)))throw new HttpError(400,"Both references must be Vardren references issued to your organization.");
      const loose=ctx.db as unknown as {from(table:string):{insert(row:Record<string,unknown>):Promise<{error:{code?:string;message:string}|null}>}};
      const {error}=await loose.from("record_links").insert({organization_id:ctx.organization.id,from_reference:body.from,to_reference:body.to,relation:body.relation,created_by:ctx.user.id});
      if(error&&error.code!=="23505")throw new HttpError(409,"The link could not be saved.");
      await audit(ctx,"Records linked","link",`${body.from} > ${body.to}`);
      return {ok:true};
    }
    case "links.list": {
      requireCapability(ctx,"ops.core");
      const body=z.object({reference:z.string().max(60)}).parse(input);
      if(!looseReferencePattern.test(body.reference))throw new HttpError(400,"Enter a valid Vardren reference.");
      const loose=ctx.db as unknown as {from(table:string):{select(cols:string):{eq(col:string,value:string):{or(filter:string):{limit(count:number):Promise<{data:Record<string,string>[]|null;error:{message:string}|null}>}}}}};
      const {data,error}=await loose.from("record_links").select("from_reference,to_reference,relation,created_at").eq("organization_id",ctx.organization.id).or(`from_reference.eq.${body.reference},to_reference.eq.${body.reference}`).limit(200);
      if(error)throw new HttpError(409,"Links could not be loaded.");
      return data??[];
    }
    case "operational.loadAll": {
      const collections: Record<string, unknown[]> = {};
      for (let offset = 0; ; offset += 500) {
        const { data, error } = await ctx.db.from("operational_records").select("record_type,payload,created_by").eq("organization_id", ctx.organization.id).order("created_at",{ascending:false}).order("id").range(offset, offset + 499);
        check(error);
        for (const record of data ?? []) {
          if (retiredRecordTypes.has(record.record_type)) continue;
          if (!canReadRecord(ctx, record.record_type, record.payload as Record<string, unknown>, record.created_by)) continue;
          (collections[record.record_type] ??= []).push(record.payload);
        }
        if (!data || data.length < 500) break;
      }
      return collections;
    }
    case "operational.syncCollection": await syncCollection(ctx, input); return null;
    case "emergency.raiseAlert": {
      const body = z.object({ siteId: z.uuid(), location: z.string().max(2000).optional() }).parse(input);
      if (!ctx.sites.some((site) => site.id === body.siteId)) throw new HttpError(403, "Choose a site in your organization.");
      const { data, error } = await ctx.db.from("emergency_alerts").insert({ organization_id: ctx.organization.id, site_id: body.siteId, officer_id: ctx.user.id, location: body.location }).select("id,delivered_at").single();
      check(error); await notifyOrganization(ctx,"emergency",data!.id); return { alertId: data!.id, deliveredAt: data!.delivered_at };
    }
    case "documents.fileUrl": {
      const reference=z.string().min(1).max(160).parse(input);
      const {data:row,error}=await ctx.db.from("operational_records").select("payload,created_by").eq("organization_id",ctx.organization.id).eq("record_type","documents").eq("reference",reference).maybeSingle();check(error);
      if(!row||!canReadRecord(ctx,"documents",row.payload as Record<string,unknown>,row.created_by))throw new HttpError(404,"Document not found.");
      const doc=documentSchema.safeParse(row.payload);if(!doc.success||!doc.data.attachment||!doc.data.attachment.path.startsWith(ctx.organization.id+"/documents/"))throw new HttpError(404,"Document file not found.");
      const {data,error:signError}=await ctx.db.storage.from("vardren-evidence").createSignedUrl(doc.data.attachment.path,60,{download:doc.data.attachment.name});
      if(signError||!data)throw new HttpError(500,"Could not prepare the download.");
      await audit(ctx,"Document file downloaded","document",reference);return {url:data.signedUrl};
    }
    case "documents.history": {
      if(!can(ctx,"ops.supervise")&&!can(ctx,"command")&&!can(ctx,"admin"))throw new HttpError(403,"Document management permission is required.");
      const reference=z.string().min(1).max(160).parse(input);
      const {data:doc,error}=await ctx.db.from("operational_records").select("id,payload,created_by").eq("organization_id",ctx.organization.id).eq("record_type","documents").eq("reference",reference).maybeSingle();
      check(error);
      if(!doc||!canReadRecord(ctx,"documents",doc.payload as Record<string,unknown>,doc.created_by))throw new HttpError(404,"Document not found.");
      const {data:versions,error:versionError}=await ctx.db.from("document_versions").select("id,snapshot,archived_at").eq("organization_id",ctx.organization.id).eq("document_id",doc.id).order("archived_at",{ascending:false}).limit(100);
      check(versionError);
      return (versions??[]).flatMap((version)=>{
        const parsed=documentSchema.safeParse(version.snapshot);
        if(!parsed.success||!canReadRecord(ctx,"documents",parsed.data,doc.created_by)||(!parsed.data.siteId&&!can(ctx,"admin")))return [];
        return [{id:version.id,archivedAt:version.archived_at,snapshot:parsed.data}];
      });
    }
    case "records.revisions": return recordRevisions(ctx, input);
    case "handovers.accept": {
      requireCapability(ctx,"ops.core");
      const reference=z.string().min(2).max(160).parse(input);
      const {data:row,error}=await ctx.db.from("operational_records").select("id,payload,created_by").eq("organization_id",ctx.organization.id).eq("record_type","submissions").eq("reference",reference).maybeSingle();
      check(error);
      if(!row)throw new HttpError(404,"Handover not found.");
      const original=row.payload as Record<string,unknown>;
      const values=original.values as Record<string,unknown> | null;
      const eligibility=handoverEligibility({templateId:original.templateId,state:original.state,siteId:values?.siteId,assignedSites:ctx.sites.map((site)=>site.id),outgoingUserId:row.created_by,incomingUserId:ctx.user.id,accepted:!!values?.acceptance,canRead:canReadRecord(ctx,"submissions",original,row.created_by)});
      if(eligibility==="accepted")throw new HttpError(409,"This handover has already been accepted.");
      if(eligibility==="own")throw new HttpError(403,"Another officer must accept the handover.");
      if(eligibility||!values)throw new HttpError(403,"This handover is unavailable for your site.");
      const updated={...original,state:"handed-over",values:{...values,acceptance:{userId:ctx.user.id,name:ctx.officer.name,at:new Date().toISOString()}}};
      const {data:result,error:updateError}=await ctx.db.from("operational_records").update({payload:updated as NonNullable<Json>}).eq("id",row.id).eq("organization_id",ctx.organization.id).eq("payload",JSON.stringify(row.payload)).select("id").maybeSingle();
      check(updateError);if(!result)throw new HttpError(409,"This handover changed. Refresh and try again.");
      await audit(ctx,"Handover accepted","handover",reference);return null;
    }
    case "statements.issueApproval": {
      const request = z.union([z.string().min(2).max(160).transform((reference) => ({ reference, email: undefined as string | undefined, name: undefined as string | undefined })), z.object({ reference: z.string().min(2).max(160), email: z.email().max(254).optional(), name: z.string().trim().max(160).optional() })]).parse(input);
      const reference = request.reference;
      const { data: submission, error: lookup } = await ctx.db.from("operational_records").select("created_by").eq("organization_id",ctx.organization.id).eq("record_type","submissions").eq("reference",reference).single();
      check(lookup);
      if (!submission || (submission.created_by !== ctx.user.id && !can(ctx,"ops.supervise"))) throw new HttpError(403,"This statement is restricted.");
      const token = randomBytes(32).toString("hex");
      const { createHash } = await import("node:crypto");
      const expires = new Date(Date.now()+ctx.settings.approvals.witnessExpiryDays*864e5).toISOString();
      const { error } = await ctx.db.rpc("issue_statement_approval",{p_organization_id:ctx.organization.id,p_reference:reference,p_actor:ctx.user.id,p_token_hash:createHash("sha256").update(token).digest("hex"),p_expires_at:expires});
      check(error);
      const origin = appOrigin();
      const emailed = request.email && origin ? await sendTemplate(request.email, "statementReview", { name: request.name, reference, url: `${origin}/statement/approve#${token}`, expires }, emailBrandFor(ctx)) : false;
      if (emailed) await audit(ctx, "Witness approval link emailed", "submissions", reference);
      return { token, expires, emailed };
    }
    case "statements.approvalStatus": {
      const reference = z.string().min(2).max(160).parse(input);
      const {data,error} = await ctx.db.from("operational_records").select("payload,created_by").eq("organization_id",ctx.organization.id).eq("record_type","submissions").eq("reference",reference).single();
      check(error);
      if (!data || !canReadRecord(ctx,"submissions",data.payload as Record<string,unknown>,data.created_by)) throw new HttpError(403,"This statement is restricted.");
      return data.payload;
    }
    default: throw new HttpError(404, "Unknown operation.");
  }
}
