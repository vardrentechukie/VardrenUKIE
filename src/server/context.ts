import "server-only";
import { registerKinds, registerReadable } from "@/domain/registers";
import { mayReadChannel,siteAllowed } from "@/domain/channel-access";
import { documentVisible } from "@/domain/document";
import type { Officer } from "@/domain/types";
import { database } from "./database";
import { HttpError, provisionIdentity, requireLocalUser } from "./auth-session";
import { roles, type RoleId } from "@/config/roles";
import { readSettings } from "./settings";
import { getLocalAuth } from "@/lib/local-auth/server";
import { isSessionLocked } from "./secure-access";

const defaults: Record<string, string[]> = {
  officer: ["ops.core", "security.ops", "safety"],
  supervisor: ["ops.core", "security.ops", "safety", "ops.supervise", "intel.read", "intel.write", "intel.approve", "records.persons", "evidence", "reports"],
  controller: ["ops.core", "safety", "command", "reports"],
  admin: ["ops.core", "security.ops", "safety", "admin", "ops.supervise", "intel.read", "intel.write", "intel.approve", "records.persons", "evidence", "reports", "command"],
};

export async function organizations(headers: Headers) {
  const { user } = await requireLocalUser(headers);
  await provisionIdentity(user);
  const db = database();
  const { data: allMembers, error } = await db.from("organization_members").select("organization_id, support_until").eq("user_id", user.id).eq("disabled",false);
  if (error) throw new Error("Could not load your organizations.");
  // A support session that has run out is gone, even before anyone tidies the row up.
  const members = (allMembers ?? []).filter((member) => !member.support_until || Date.parse(member.support_until) > Date.now());
  if (!members.length) return [];
  const { data, error: organizationError } = await db.from("organizations").select("id, name, slug, suspended_at").in("id", members.map((member) => member.organization_id)).order("name");
  if (organizationError) throw new Error("Could not load your organizations.");
  return data ?? [];
}

export async function context(headers: Headers, organizationId?: string) {
  // organizations() below repeats the check that includes the temporary-password gate.
  const session=await requireLocalUser(headers,{allowTemporaryPassword:true});
  const {user}=session;
  if (await isSessionLocked(String(session.session.id))) throw new HttpError(423, "This device is locked. Enter your PIN.", { code: "DEVICE_LOCKED" });
  const available = await organizations(headers);
  if (!available.length) throw new HttpError(403, "Set up your organization or ask an administrator to add your account.", { code: "NO_ORGANIZATION" });
  if (!organizationId && available.length > 1) throw new HttpError(409, "Choose your organization.", { code: "ORGANIZATION_REQUIRED", organizations: available });
  const organization = available.find((item) => item.id === organizationId) ?? (!organizationId ? available[0] : undefined);
  if (!organization) throw new HttpError(403, "You do not belong to this organization.");
  if (organization.suspended_at) throw new HttpError(403, "This company's workspace is suspended. Contact Vardren support.", { code: "ORG_SUSPENDED" });
  const db = database();
  const [{ data: member, error: memberError }, { data: profile, error: profileError }, { data: sites, error: siteError }] = await Promise.all([
    db.from("organization_members").select("*").eq("organization_id", organization.id).eq("user_id", user.id).single(),
    db.from("profiles").select("full_name, collar_number, sia_licence").eq("id", user.id).single(),
    db.from("sites").select("*").eq("organization_id", organization.id).eq("active", true).order("name"),
  ]);
  if (memberError || profileError || siteError || !member || !profile) throw new Error("Could not load the workspace.");
  if(member.disabled)throw new HttpError(403,"Your membership in this organization is disabled.");
  if(member.support_until&&Date.parse(member.support_until)<=Date.now())throw new HttpError(403,"This support session has ended.",{code:"SUPPORT_ENDED"});
  const {settings}=await readSettings(organization.id);
  const roleId=(member.role_id??({admin:"org-admin",supervisor:"supervisor",controller:"control-operator",officer:"security-officer"}[member.role])) as RoleId;
  let capabilities=[...new Set([...(settings.roleCapabilities[roleId]??roles.find((role)=>role.id===roleId)?.caps??defaults[member.role]??[]),...member.capabilities])];
  if(member.role==="admin")capabilities=[...new Set([...capabilities,"admin","ops.core"])];
  const qualified=member.qualifications;
  const firstAid=qualified.some((item)=>["First Aid at Work","FREC 3","FREC 4","Registered Paramedic","Registered Nurse"].includes(item));
  const clinical=qualified.some((item)=>["FREC 4","Registered Paramedic","Registered Nurse"].includes(item));
  const registered=qualified.some((item)=>["Registered Paramedic","Registered Nurse"].includes(item));
  capabilities=capabilities.filter((cap)=>!cap.startsWith("medical.")||(cap==="medical.firstaid"?firstAid:cap==="medical.clinical"?clinical:registered));
  if(settings.security.requireMfa&&!user.twoFactorEnabled)throw new HttpError(403,"Set up an authenticator before accessing this organization.",{code:"MFA_ENROLLMENT_REQUIRED"});
  const {database:local}=await getLocalAuth();
  const deviceRow=await local.get<{seen_at:string|number;revoked_at:string|number|null}>("SELECT seen_at,revoked_at FROM vardren_devices WHERE id=? AND organization_id=?",[session.session.id,organization.id]);
  const device=deviceRow?{seen_at:Number(deviceRow.seen_at),revoked_at:deviceRow.revoked_at==null?null:Number(deviceRow.revoked_at)}:undefined;
  const now=Date.now();
  if((user.twoFactorEnabled&&new Date(user.updatedAt).getTime()>new Date(session.session.createdAt).getTime())||device?.revoked_at||now-new Date(session.session.createdAt).getTime()>settings.security.sessionHours*3600000){
    await local.run('DELETE FROM "session" WHERE id::text=?',[session.session.id]);
    throw new HttpError(401,"Your session has expired or was revoked. Sign in again.");
  }
  // Idle: a person with a PIN is locked, not signed out, so the app is exactly where they left it after the PIN. Anyone without a PIN is signed out as before.
  if(device&&now-device.seen_at>settings.security.idleMinutes*60000){
    const pin=await local.get("SELECT 1 AS x FROM vardren_pins WHERE user_id=?",[user.id]);
    if(!pin){
      await local.run('DELETE FROM "session" WHERE id::text=?',[session.session.id]);
      throw new HttpError(401,"Your session has expired or was revoked. Sign in again.");
    }
    await local.run("INSERT INTO vardren_session_locks(session_id,user_id,locked_at) VALUES(?,?,?) ON CONFLICT(session_id) DO NOTHING",[session.session.id,user.id,now]);
  }
  if(!device||headers.get("x-vardren-background")!=="1")await local.run("INSERT INTO vardren_devices(id,organization_id,user_id,label,seen_at) VALUES(?,?,?,?,?) ON CONFLICT(id,organization_id) DO UPDATE SET seen_at=EXCLUDED.seen_at",[session.session.id,organization.id,user.id,headers.get("user-agent")?.slice(0,300)??"Browser",now]);
  const officer: Officer = {
    id: user.id, name: profile.full_name || user.name, collarNumber: profile.collar_number ?? "",
    siaLicence: profile.sia_licence ?? "", organisationId: organization.id,
    role: member.role as Officer["role"], capabilities,
    roleId,qualifications:qualified,
  };
  return { db,user,organization,officer,support:member.support_grant_id?{grantId:member.support_grant_id,until:member.support_until}:null,sites:(sites??[]).filter((site)=>member.role==="admin"||!member.site_ids.length||member.site_ids.includes(site.id)),capabilities,settings,roleId,sessionId:session.session.id };
}
export type Context = Awaited<ReturnType<typeof context>>;
export const can = (ctx: Context, capability: string) => ctx.capabilities.includes(capability);
export const requireCapability = (ctx: Context, capability: string) => {
  if (!can(ctx, capability)) throw new HttpError(403, "Your account does not have permission for this operation.");
};
export const isSupervisor = (ctx: Context) => can(ctx, "ops.supervise");
export const canApprove=(ctx:Context,workflow:"incident"|"intelligence"|"exclusion"|"clinical"|"evidence")=>(ctx.settings.approvals[workflow].includes(ctx.roleId)||(ctx.officer.role==="admin"&&workflow!=="clinical"))&&(workflow!=="clinical"||can(ctx,"medical.review"));
export const requireApproval=(ctx:Context,workflow:Parameters<typeof canApprove>[1])=>{if(!canApprove(ctx,workflow))throw new HttpError(403,"Your role is not assigned to this approval workflow.");};

const ordinary = new Set(["notebook", "tasks", "briefings", "patrols", "occurrences", "messages", "notifications", "submissions", "sync", "evidenceLinks", "problems", "documents", "channels", "staff"]);
export function canReadRecord(ctx: Context, type: string, payload: Record<string, unknown>, author: string) {
  const modules:Record<string,string>={clinicalReports:"eprf",medical:"medical",records:"records",persons:"persons",vehicles:"vehicles",exclusions:"exclusions",intel:"intel",notebook:"notebook",tasks:"tasks",briefings:"briefings",patrols:"patrols",occurrences:"occurrence-book",messages:"comms",channels:"comms",documents:"documents",evidenceLinks:"evidence"};
  if(modules[type]&&ctx.settings.disabledApps.includes(modules[type]))return false;
  if(type==="submissions"&&(ctx.settings.forms[String(payload.templateId)]?.enabled===false||ctx.settings.disabledApps.includes(String(payload.templateId))))return false;
  if(!siteAllowed(payload.siteId,ctx.sites.map((site)=>site.id)))return false;
  if(type==="documents"&&!documentVisible(payload.status,isSupervisor(ctx)||can(ctx,"command")||can(ctx,"admin")))return false;
  if((type==="channels"||type==="messages")&&!can(ctx,"ops.core"))return false;
  if(type==="channels"&&!mayReadChannel(payload,ctx.user.id,isSupervisor(ctx),can(ctx,"command")))return false;
  if(type==="submissions"&&ctx.settings.customForms.some((form)=>form.id===payload.templateId&&form.confidential)&&author!==ctx.user.id&&!isSupervisor(ctx))return false;
  if (type === "registers") {
    const kind = registerKinds.find((item) => item.id === payload.kind);
    if (!kind) return false;
    return registerReadable(kind, ctx.capabilities, author === ctx.user.id);
  }
  if (type === "clinicalReports") return can(ctx, "medical.clinical");
  if (type === "medical") return can(ctx, "medical.firstaid") || can(ctx, "medical.clinical");
  if (["records", "persons", "vehicles", "exclusions"].includes(type)) return can(ctx, "records.persons");
  if (type === "reviews") return isSupervisor(ctx);
  if (type === "intel") return can(ctx, "intel.read") && (!payload.restricted || isSupervisor(ctx)) && (payload.status === "approved" || author === ctx.user.id || can(ctx, "intel.approve"));
  if (type === "submissions") {
    const template = String(payload.templateId ?? "");
    if (template.startsWith("med-") || ["first-aid", "medical-handover", "patient-refusal"].includes(template)) return can(ctx, "medical.firstaid") || can(ctx, "medical.clinical");
    if (["safeguarding", "missing-person", "welfare-check", "mental-health", "witness-statement", "officer-statement"].includes(template)) return author === ctx.user.id || isSupervisor(ctx);
  }
  if(type==="occurrences"&&typeof payload.siteId!=="string"&&author!==ctx.user.id&&!isSupervisor(ctx)&&!can(ctx,"command"))return false;
  if (type === "notebook" || type === "notifications") return author === ctx.user.id || isSupervisor(ctx);
  return ordinary.has(type);
}

export function assertWrite(ctx: Context, type: string, payload: Record<string, unknown>, author: string) {
  if (!canReadRecord(ctx, type, payload, author)) throw new HttpError(403, "This record is restricted.");
  if (["staff", "documents", "channels", "reviews"].includes(type) && !isSupervisor(ctx) && !can(ctx, "command") && !can(ctx,"admin")) throw new HttpError(403, "A supervisor must manage these records.");
  if (type === "intel") {
    requireCapability(ctx, "intel.write");
    if (payload.status !== "pending") requireCapability(ctx, "intel.approve");
    if(payload.status==="approved"||payload.status==="rejected")requireApproval(ctx,"intelligence");
  }
}

export async function audit(ctx: Context, action: string, type: string, reference: string, reason?: string) {
  // Anything done in a remote support session is labelled, so the company can always tell it apart from its own staff.
  const labelled = ctx.support ? "[Vardren support] " + action : action;
  const { error } = await ctx.db.from("audit_events").insert({
    organization_id: ctx.organization.id, actor_id: ctx.user.id, action: labelled, record_type: type, record_id: reference, reason,
  });
  if (error) throw new Error("The action could not be recorded in the audit log.");
}
