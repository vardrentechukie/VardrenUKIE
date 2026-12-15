import "server-only";
import { appOrigin, sendLinkEmail } from "./email";
import { isCompanyAddress } from "@/domain/tenant-address";
import {notifyOrganization,pushUrgentMessage} from "./notifications";
import { chatAction } from "./chat";
import { brandAction } from "./brand";
import {escalationKind} from "@/domain/escalation";
import { randomBytes, createHash } from "node:crypto";
import { accessAction } from "./secure-access";
import { isDeepStrictEqual } from "node:util";
import { roles, type RoleId } from "@/config/roles";
import { z } from "zod";
import type { Incident } from "@/services/mock/data/ops";
import type { Json } from "@/lib/supabase/database.types";
import { collectionKey } from "@/lib/collection-merge";
import { context, organizations, canReadRecord, assertWrite, requireCapability, requireApproval, can, audit, type Context } from "./context";
import { requireLocalUser, provisionIdentity, HttpError } from "./auth-session";
import { database } from "./database";
import { evidenceList } from "./evidence";
import { channelReadState } from "@/domain/channel-access";
import { directChannelReference } from "./direct-channel";
import { messageUpdateAllowed } from "./message-integrity";
import { eventProblem, isEventKind } from "@/domain/message-thread";
import { documentFileUnchanged } from "./document-integrity";
import { documentSchema } from "@/domain/document";
import { handoverEligibility } from "@/domain/handover";
import { workspacePreferences } from "@/domain/admin";
import { referencePrefixes, organisationCode, parseReference } from "@/domain/codes";
import { looseReferencePattern } from "@/domain/brand";
import { kindById, registerProblem, type RegisterRecord } from "@/domain/registers";

const isSupervisorOrCommand = (ctx: Context) => can(ctx, "ops.supervise") || can(ctx, "command");
const object = z.record(z.string(), z.unknown());
const collectionInput = z.object({ collection: z.string().max(64), previous: z.array(object).max(5000), next: z.array(object).max(5000) });
const incidentInput = z.object({
  ref: z.string().min(2).max(160), siteId: z.uuid(), title: z.string().min(2).max(500),
  category: z.string().min(2).max(100), priority: z.enum(["routine", "urgent", "critical"]),
  summary: z.string().max(100000), zone: z.string().max(500), reportedAt: z.iso.datetime(),
}).passthrough();

function check(error: { message: string } | null) {
  if (error) throw new HttpError(409, "The record could not be saved. Check the values and retry.");
}

async function requireMessageChannel(ctx:Context,payload:Record<string,unknown>){
  const channelRef=z.string().min(1).max(160).parse(payload.channel);
  const {data,error}=await ctx.db.from("operational_records").select("payload,created_by").eq("organization_id",ctx.organization.id).eq("record_type","channels").eq("reference",channelRef).maybeSingle();
  check(error);
  if(!data||!canReadRecord(ctx,"channels",data.payload as Record<string,unknown>,data.created_by))throw new HttpError(403,"This channel is restricted.");
  return data.payload as Record<string,unknown>;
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
    if(data&&collection==="messages")await requireMessageChannel(ctx,data.payload as Record<string,unknown>);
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

export async function bootstrap(headers: Headers, organizationId?: string) {
  const ctx = await context(headers, organizationId);
  const [incidents, evidence] = await Promise.all([incidentList(ctx), can(ctx, "evidence")&&!ctx.settings.disabledApps.includes("evidence") ? evidenceList(ctx) : []]);
  return { officer:ctx.officer,sites:ctx.sites,organizationName:ctx.organization.name,incidents,evidence,preferences:workspacePreferences(ctx.settings) };
}

async function syncCollection(ctx: Context, raw: unknown) {
  const { collection, previous, next } = collectionInput.parse(raw);
  if(collection==="channels")throw new HttpError(403,"Channels are managed through administration.");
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
    if(collection==="messages"){
      const channel=await requireMessageChannel(ctx,payload);
      if(original){
        await requireMessageChannel(ctx,original.payload as Record<string,unknown>);
        if(!isDeepStrictEqual(original.payload,base.get(reference))&&!isDeepStrictEqual(original.payload,payload))await conflict(ctx,collection,reference);
      }
      if(channel.kind==="announcement"&&!can(ctx,"ops.supervise")&&!can(ctx,"command"))throw new HttpError(403,"Only control or supervisors can post announcements.");
      const message=z.object({id:z.string().min(1).max(160),channel:z.string().min(1).max(160),from:z.string().min(1).max(200),at:z.iso.datetime(),text:z.string().trim().min(1).max(10000),ack:z.object({required:z.boolean(),by:z.array(z.string().min(1).max(200)).max(500),at:z.record(z.string().max(200),z.string().max(40)).optional()}).optional(),priority:z.enum(["normal","urgent","critical"]).optional(),kind:z.enum(["message","broadcast","checkin","alert","status","reaction","edit","withdraw","pin","share","client"]).optional(),replyTo:z.string().min(1).max(160).optional(),mentions:z.array(z.string().min(1).max(200)).max(50).optional(),targetId:z.string().min(1).max(160).optional(),emoji:z.string().min(1).max(16).optional(),op:z.enum(["add","remove"]).optional()}).passthrough().parse(payload);
      if(!original){
        (payload as Record<string,unknown>).fromId=ctx.user.id;
        if((message.kind==="broadcast"||message.kind==="checkin")&&!can(ctx,"ops.supervise")&&!can(ctx,"command"))throw new HttpError(403,"Only supervisors or control can send broadcasts and check-in requests.");
        if((message.priority==="critical"||message.kind==="broadcast"||message.kind==="checkin"||message.kind==="alert")&&message.ack?.required!==true)throw new HttpError(400,"Critical messages, broadcasts, check-ins and alerts must require acknowledgement.");
      }
      if(!original){
        const lookup=async(id:string)=>{const {data,error}=await ctx.db.from("operational_records").select("payload").eq("organization_id",ctx.organization.id).eq("record_type","messages").eq("reference",id).maybeSingle();check(error);return data?(data.payload as Record<string,unknown>):null;};
        if(isEventKind(message.kind)){
          if(!message.targetId)throw new HttpError(400,"This action needs a message to act on.");
          if(payload.file!==undefined||(message.priority!==undefined&&message.priority!=="normal")||message.replyTo||message.mentions?.length)throw new HttpError(400,"Invalid message action.");
          const canPin=can(ctx,"ops.supervise")||can(ctx,"command")||channel.kind==="direct"||channel.kind==="group";
          const problem=eventProblem({kind:message.kind,from:message.from,channel:message.channel,emoji:message.emoji,op:message.op,text:message.text,ack:message.ack},await lookup(message.targetId),canPin,can(ctx,"ops.supervise")||can(ctx,"command"));
          if(problem)throw new HttpError(403,problem);
        }else{
          if(message.kind==="client")throw new HttpError(403,"Client requests can only arrive through a client link.");
          if(message.targetId||message.emoji||message.op)throw new HttpError(400,"Invalid message fields.");
          if(message.replyTo){const quoted=await lookup(message.replyTo);if(!quoted||quoted.channel!==message.channel||isEventKind(quoted.kind))throw new HttpError(400,"The message you replied to is not in this conversation.");}
        }
      }
      if(message.id!==reference)throw new HttpError(400,"Message reference cannot be changed.");
      if(!original&&payload.file!==undefined)throw new HttpError(403,"Files must be sent through the attachment workflow.");
      if(!original&&(message.from!==ctx.officer.name||message.ack?.by.length))throw new HttpError(400,"Messages must identify their sender and start with no acknowledgements.");
      if(original&&!messageUpdateAllowed(original.payload as Record<string,unknown>,payload,ctx.user.id))throw new HttpError(403,"Sent messages cannot be edited or acknowledged on another person’s behalf.");
    }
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
    if(!original&&collection==="messages"){const urgent=escalationKind(payload as Parameters<typeof escalationKind>[0]);if(urgent)await pushUrgentMessage(ctx,urgent);}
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
    if (collection === "messages")throw new HttpError(403,"Sent messages cannot be deleted.");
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
  if (action === "session.createOrganization") {
    const body = z.object({ name: z.string().trim().min(2).max(120), slug: z.string().regex(/^[a-z0-9]+(-[a-z0-9]+)*$/).max(120) }).parse(input);
    if (!isCompanyAddress(body.slug)) throw new HttpError(400, "That company name is reserved or not a valid web address. Use 2 to 63 letters, numbers and hyphens.");
    const { user } = await requireLocalUser(headers);
    await provisionIdentity(user);
    const db = database();
    const { data: existing, error: lookupError } = await db.from("organizations").select("id, created_by").eq("slug", body.slug).maybeSingle();
    check(lookupError);
    if (existing && existing.created_by !== user.id) throw new HttpError(409, "This organization code is already in use.");
    const id = existing?.id ?? crypto.randomUUID();
    if (!existing) { const { error } = await db.from("organizations").insert({ id, ...body, created_by: user.id }); check(error); }
    const { error } = await db.from("organization_members").upsert({ organization_id: id, user_id: user.id, role: "admin" }, { onConflict: "organization_id,user_id", ignoreDuplicates: true });
    check(error);
    return id;
  }
  if (action === "session.bootstrap") return bootstrap(headers, organizationId);
  const ctx = await context(headers, organizationId);
  if (action.startsWith("chat.")) return chatAction(ctx, action, input);
  if (action.startsWith("brand.")) return brandAction(ctx, action, input);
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
    case "communications.markRead": {
      const body=z.object({channelId:z.string().min(1).max(160),through:z.iso.datetime({offset:true})}).parse(input);
      await requireMessageChannel(ctx,{channel:body.channelId});
      const {data,error}=await ctx.db.rpc("mark_communication_read",{p_organization_id:ctx.organization.id,p_user_id:ctx.user.id,p_channel_reference:body.channelId,p_through:body.through,p_allow_restricted:can(ctx,"ops.supervise")||can(ctx,"command")});check(error);return data;
    }
    case "communications.fileUrl": {
      const request=z.union([z.string().min(1).max(160),z.object({reference:z.string().min(1).max(160),purpose:z.enum(["download","preview","thumbnail"]).default("download")})]).parse(input);
      const reference=typeof request==="string"?request:request.reference,purpose=typeof request==="string"?"download":request.purpose;
      const {data:row,error}=await ctx.db.from("operational_records").select("payload,created_by").eq("organization_id",ctx.organization.id).eq("record_type","messages").eq("reference",reference).maybeSingle();check(error);
      if(!row||!canReadRecord(ctx,"messages",row.payload as Record<string,unknown>,row.created_by))throw new HttpError(404,"Message not found.");
      const payload=row.payload as Record<string,unknown>;await requireMessageChannel(ctx,payload);
      const file=z.object({path:z.string().max(500),name:z.string().min(1).max(160)}).safeParse(payload.file);
      if(!file.success||!file.data.path.startsWith(ctx.organization.id+"/messages/"))throw new HttpError(404,"Attachment not found.");
      // Previews are served inline so images and PDFs render in the chat; downloads keep their file name.
      const {data,error:signError}=await ctx.db.storage.from("vardren-evidence").createSignedUrl(file.data.path,purpose==="download"?60:300,purpose==="download"?{download:file.data.name}:undefined);
      if(signError||!data)throw new HttpError(500,"Could not prepare the attachment.");
      if(purpose!=="thumbnail")await audit(ctx,purpose==="preview"?"Message attachment previewed":"Message attachment downloaded","message",reference);
      return {url:data.signedUrl};
    }
    case "clientLinks.issue": {
      requireCapability(ctx,"ops.core");
      if(!can(ctx,"ops.supervise")&&!can(ctx,"command"))throw new HttpError(403,"Only supervisors and control can create client links.");
      const body=z.object({channelId:z.string().min(1).max(160),label:z.string().trim().min(2).max(120),days:z.number().int().min(1).max(90)}).parse(input);
      const channel=await requireMessageChannel(ctx,{channel:body.channelId});
      if(channel.kind==="direct"||(channel.kind==="group"&&Array.isArray(channel.participantIds)))throw new HttpError(403,"Client links cannot be created for private conversations.");
      const token=randomBytes(32).toString("hex"),id="CL-"+randomBytes(6).toString("hex"),expires=new Date(Date.now()+body.days*864e5).toISOString();
      const payload={id,channel:body.channelId,channelName:String(channel.name??""),label:body.label,tokenHash:createHash("sha256").update(token).digest("hex"),expires,createdBy:ctx.officer.name,createdAt:new Date().toISOString()};
      const {error}=await ctx.db.from("operational_records").insert({organization_id:ctx.organization.id,record_type:"clientLinks",reference:id,payload:payload as NonNullable<Json>,created_by:ctx.user.id});check(error);
      await audit(ctx,"Client link created","clientLink",id,body.label);
      return {token,id,expires};
    }
    case "clientLinks.list": {
      requireCapability(ctx,"ops.core");
      if(!can(ctx,"ops.supervise")&&!can(ctx,"command"))throw new HttpError(403,"Only supervisors and control can manage client links.");
      const body=z.object({channelId:z.string().min(1).max(160)}).parse(input);
      await requireMessageChannel(ctx,{channel:body.channelId});
      const {data,error}=await ctx.db.from("operational_records").select("payload").eq("organization_id",ctx.organization.id).eq("record_type","clientLinks").eq("payload->>channel",body.channelId).order("created_at",{ascending:false}).limit(50);check(error);
      return (data??[]).map((row)=>{const p=row.payload as Record<string,unknown>;return {id:p.id,label:p.label,expires:p.expires,revoked:Boolean(p.revoked),createdBy:p.createdBy,createdAt:p.createdAt};});
    }
    case "clientLinks.revoke": {
      requireCapability(ctx,"ops.core");
      if(!can(ctx,"ops.supervise")&&!can(ctx,"command"))throw new HttpError(403,"Only supervisors and control can manage client links.");
      const id=z.string().regex(/^CL-[a-f0-9]{12}$/).parse(input);
      const {data:row,error}=await ctx.db.from("operational_records").select("id,payload").eq("organization_id",ctx.organization.id).eq("record_type","clientLinks").eq("reference",id).maybeSingle();check(error);
      if(!row)throw new HttpError(404,"Client link not found.");
      await requireMessageChannel(ctx,{channel:String((row.payload as Record<string,unknown>).channel)});
      const {error:updateError}=await ctx.db.from("operational_records").update({payload:{...(row.payload as Record<string,unknown>),revoked:true,revokedBy:ctx.officer.name} as NonNullable<Json>}).eq("id",row.id).eq("organization_id",ctx.organization.id);check(updateError);
      await audit(ctx,"Client link revoked","clientLink",id);return null;
    }
    case "communications.people": {
      requireCapability(ctx,"ops.core");
      if(ctx.settings.disabledApps.includes("comms"))throw new HttpError(403,"Communications are disabled.");
      const {data:members,error}=await ctx.db.from("organization_members").select("user_id,role,role_id,site_ids").eq("organization_id",ctx.organization.id).eq("disabled",false).limit(1000);check(error);
      const ids=(members??[]).map((member)=>member.user_id).filter((id)=>id!==ctx.user.id);
      const visible=new Set(ctx.sites.map((site)=>site.id));
      const info=new Map((members??[]).map((member)=>{const roleId=(member.role_id??({admin:"org-admin",supervisor:"supervisor",controller:"control-operator",officer:"security-officer"} as Record<string,string>)[member.role]) as RoleId;return [member.user_id,{role:roles.find((item)=>item.id===roleId)?.name??"Team member",siteIds:(member.site_ids??[]).filter((id:string)=>visible.has(id))}];}));
      if(!ids.length)return [];
      const {data:profiles,error:profileError}=await ctx.db.from("profiles").select("id,full_name").in("id",ids).order("full_name");check(profileError);
      return (profiles??[]).map((profile)=>({id:profile.id,name:profile.full_name||"Vardren user",role:info.get(profile.id)?.role,siteIds:info.get(profile.id)?.siteIds??[]}));
    }
    case "communications.startGroup": {
      requireCapability(ctx,"ops.core");if(ctx.settings.disabledApps.includes("comms"))throw new HttpError(403,"Communications are disabled.");
      const body=z.object({requestId:z.uuid(),name:z.string().trim().min(2).max(120),participants:z.array(z.uuid()).min(1).max(29)}).parse(input);
      const participants=[ctx.user.id,...body.participants].sort();
      if(new Set(participants).size!==participants.length)throw new HttpError(400,"Choose different colleagues and do not select your own account.");
      const {data:members,error}=await ctx.db.from("organization_members").select("user_id").eq("organization_id",ctx.organization.id).eq("disabled",false).in("user_id",participants);check(error);
      if(members?.length!==participants.length)throw new HttpError(400,"Every participant must be an active member of this organisation.");
      const id=`grp-${body.requestId}`,payload={id,name:body.name,kind:"group",participantIds:participants,restricted:false,unread:0};
      const {data:inserted,error:insertError}=await ctx.db.from("operational_records").insert({organization_id:ctx.organization.id,record_type:"channels",reference:id,payload,created_by:ctx.user.id}).select("payload").maybeSingle();
      if(insertError&&insertError.code!=="23505")check(insertError);
      if(inserted){await audit(ctx,"Private group created","channel",id);return inserted.payload;}
      const {data:existing,error:lookupError}=await ctx.db.from("operational_records").select("payload,created_by").eq("organization_id",ctx.organization.id).eq("record_type","channels").eq("reference",id).maybeSingle();check(lookupError);
      if(!existing||existing.created_by!==ctx.user.id||!canReadRecord(ctx,"channels",existing.payload as Record<string,unknown>,existing.created_by))throw new HttpError(409,"The group could not be opened.");
      const saved=existing.payload as Record<string,unknown>;
      if(saved.kind!=="group"||saved.name!==body.name||!isDeepStrictEqual(saved.participantIds,participants))throw new HttpError(409,"This group request conflicts with an existing channel.");
      return saved;
    }
    case "communications.startDirect": {
      requireCapability(ctx,"ops.core");
      if(ctx.settings.disabledApps.includes("comms"))throw new HttpError(403,"Communications are disabled.");
      const peerId=z.uuid().parse(input);if(peerId===ctx.user.id)throw new HttpError(400,"Choose another person.");
      const [{data:member,error:memberError},{data:profile,error:profileError}]=await Promise.all([
        ctx.db.from("organization_members").select("user_id").eq("organization_id",ctx.organization.id).eq("user_id",peerId).eq("disabled",false).maybeSingle(),
        ctx.db.from("profiles").select("full_name").eq("id",peerId).maybeSingle(),
      ]);check(memberError);check(profileError);
      if(!member||!profile)throw new HttpError(404,"That person is not available in this organisation.");
      const id=directChannelReference(ctx.organization.id,ctx.user.id,peerId);
      const payload={id,name:`${ctx.officer.name} · ${profile.full_name||"Vardren user"}`,kind:"direct",participantIds:[ctx.user.id,peerId].sort(),restricted:false,unread:0};
      const {data:inserted,error:insertError}=await ctx.db.from("operational_records").insert({organization_id:ctx.organization.id,record_type:"channels",reference:id,payload,created_by:ctx.user.id}).select("payload").maybeSingle();
      if(insertError&&insertError.code!=="23505")check(insertError);
      if(inserted){await audit(ctx,"Direct channel created","channel",id);return inserted.payload;}
      const {data:existing,error:lookupError}=await ctx.db.from("operational_records").select("payload,created_by").eq("organization_id",ctx.organization.id).eq("record_type","channels").eq("reference",id).maybeSingle();check(lookupError);
      if(!existing||!canReadRecord(ctx,"channels",existing.payload as Record<string,unknown>,existing.created_by))throw new HttpError(409,"The direct channel could not be opened.");
      const saved=existing.payload as Record<string,unknown>;
      if(saved.kind!=="direct"||!isDeepStrictEqual(saved.participantIds,payload.participantIds))throw new HttpError(409,"The direct channel could not be opened.");
      return saved;
    }
    case "communications.snapshot": {
      const {data:rows,error}=await ctx.db.from("operational_records").select("payload,created_by").eq("organization_id",ctx.organization.id).eq("record_type","channels").order("created_at").limit(1000);check(error);
      const channels=(rows??[]).filter((row)=>canReadRecord(ctx,"channels",row.payload as Record<string,unknown>,row.created_by)).map((row)=>row.payload);
      const ids=channels.flatMap((value)=>{const id=(value as Record<string,unknown>).id;return typeof id==="string"?[id]:[];});
      if(!ids.length||ctx.settings.disabledApps.includes("comms"))return {channels,messages:[]};
      const chunks:Array<string[]>=[];for(let index=0;index<ids.length;index+=100)chunks.push(ids.slice(index,index+100));
      const [batches,readResult]=await Promise.all([
        Promise.all(chunks.map((chunk)=>ctx.db.from("operational_records").select("payload,created_by,created_at").eq("organization_id",ctx.organization.id).eq("record_type","messages").in("payload->>channel",chunk).order("created_at",{ascending:false}).limit(1000))),
        ctx.db.from("communication_reads").select("channel_reference,read_through").eq("organization_id",ctx.organization.id).eq("user_id",ctx.user.id),
      ]);
      for(const batch of batches)check(batch.error);check(readResult.error);
      const records=batches.flatMap((batch)=>batch.data??[]).filter((row)=>canReadRecord(ctx,"messages",row.payload as Record<string,unknown>,row.created_by)).sort((a,b)=>a.created_at<b.created_at?-1:a.created_at>b.created_at?1:0).slice(-1000);
      const readPositions=new Map((readResult.data??[]).map((row)=>[row.channel_reference,row.read_through]));
      const byChannel=new Map<string,{createdAt:string;authorId:string}[]>();
      for(const row of records){if(isEventKind((row.payload as Record<string,unknown>).kind))continue;const id=String((row.payload as Record<string,unknown>).channel);const group=byChannel.get(id)??[];group.push({createdAt:row.created_at,authorId:row.created_by});byChannel.set(id,group);}
      const channelsWithUnread=channels.map((value)=>{const channel=value as Record<string,unknown>,id=String(channel.id);return {...channel,...channelReadState(byChannel.get(id)??[],ctx.user.id,readPositions.get(id))};});
      return {channels:channelsWithUnread,messages:records.map((row)=>row.payload)};
    }
    case "operational.loadAll": {
      const collections: Record<string, unknown[]> = {};
      for (let offset = 0; ; offset += 500) {
        const { data, error } = await ctx.db.from("operational_records").select("record_type,payload,created_by").eq("organization_id", ctx.organization.id).order("created_at",{ascending:false}).order("id").range(offset, offset + 499);
        check(error);
        for (const record of data ?? []) {
          if (!canReadRecord(ctx, record.record_type, record.payload as Record<string, unknown>, record.created_by)) continue;
          (collections[record.record_type] ??= []).push(record.payload);
        }
        if (!data || data.length < 500) break;
      }
      const allowedChannels=new Set((collections.channels??[]).map((channel)=>String((channel as Record<string,unknown>).id)));
      collections.messages=(collections.messages??[]).filter((message)=>allowedChannels.has(String((message as Record<string,unknown>).channel)));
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
      const emailed = request.email && origin ? await sendLinkEmail({ to: request.email, subject: `Please review your statement (${reference})`, intro: `${request.name ? `${request.name}, you` : "You"} gave a statement to ${ctx.organization.name}. Please read it carefully. If it is accurate, sign it. If anything is wrong, request a correction.`, action: "Review your statement", url: `${origin}/statement/approve#${token}`, footer: `This private link expires on ${new Date(expires).toLocaleDateString("en-GB", { dateStyle: "long" })}. Do not forward it.`, organizationName: ctx.organization.name }) : false;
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
