import "server-only";
import type {Context} from "./context";
import {sendPush} from "./push";
import type {notificationEvents} from "@/domain/admin";
async function deliver(ctx:Context,event:typeof notificationEvents[number],reference:string){
 const rule=ctx.settings.notifications.find((item)=>item.event===event);
 if(!rule?.enabled)return;
 const {data:members,error}=await ctx.db.from("organization_members").select("user_id,role,role_id").eq("organization_id",ctx.organization.id).eq("disabled",false);
 if(error)throw new Error("Could not load notification recipients.");
 const recipients=(members??[]).filter((member)=>rule.audience==="all"||(rule.audience==="supervisors"&&["admin","supervisor"].includes(member.role))||(rule.audience==="controllers"&&["admin","controller"].includes(member.role))||(rule.audience==="clinical"&&member.role_id==="clinical-lead"));
 if(!recipients.length)return;
 const labels:Record<string,string>={"incident.critical":"Critical incident","emergency":"Emergency assistance","evidence.requested":"Evidence share requested","form.submitted":"Form submitted","intel.pending":"Intelligence awaiting approval","clinical.review":"Clinical review requested"};
 const {error:writeError}=await ctx.db.from("operational_records").insert(recipients.map((member)=>{const id=crypto.randomUUID();return {organization_id:ctx.organization.id,record_type:"notifications",reference:id,created_by:member.user_id,payload:{id,at:new Date().toISOString(),title:labels[event],body:"A record requires attention. Open the permitted workspace to review it.",tone:event==="emergency"?"critical":"info",read:false,reference}};}));
 if(writeError)throw new Error("Could not save in-app notifications.");
 await sendPush(ctx.db,ctx.organization.id,recipients.map((member)=>member.user_id),labels[event],event==="emergency"||event==="incident.critical");
}

const urgentLabels: Record<string, string> = { alert: "Emergency alert", critical: "Critical message", checkin: "Check-in awaiting response", broadcast: "Broadcast awaiting response", client: "Client request awaiting response" };
/** Pushes a generic alert to supervisors and controllers when a message that needs a response is sent. */
export async function pushUrgentMessage(ctx:Context,kind:string){
 try{
  const {data}=await ctx.db.from("organization_members").select("user_id,role").eq("organization_id",ctx.organization.id).eq("disabled",false);
  const ids=(data??[]).filter((member)=>["admin","supervisor","controller"].includes(member.role)&&member.user_id!==ctx.user.id).map((member)=>member.user_id);
  await sendPush(ctx.db,ctx.organization.id,ids,urgentLabels[kind]??"Message awaiting response",kind==="alert"||kind==="critical");
 }catch(error){console.error("Message push failed",error instanceof Error?error.message:"Unknown error");}
}

export async function notifyOrganization(...args:Parameters<typeof deliver>){try{await deliver(...args);}catch(error){console.error("In-app notification delivery failed",error instanceof Error?error.message:"Unknown error");}}

/**
 * Alerts the organisation's controllers and supervisors directly, with an in-app notification and push.
 * Used for officer safety events (overdue lone-worker timers, requests for a colleague). Works with or without a signed-in context.
 * The notification never carries record content: it names the event and the record reference.
 */
export async function notifyLeads(db:unknown,organizationId:string,input:{title:string;reference:string;urgent:boolean;exceptUserId?:string}){
 try{
  const loose=db as {from(table:string):any};// eslint-disable-line @typescript-eslint/no-explicit-any
  const {data,error}=await loose.from("organization_members").select("user_id,role").eq("organization_id",organizationId).eq("disabled",false);
  if(error)throw new Error("Could not load notification recipients.");
  const ids:string[]=((data??[]) as {user_id:string;role:string}[]).filter((member)=>["admin","supervisor","controller"].includes(member.role)&&member.user_id!==input.exceptUserId).map((member)=>member.user_id);
  if(!ids.length)return 0;
  const at=new Date().toISOString();
  const {error:writeError}=await loose.from("operational_records").insert(ids.map((userId)=>{const id=crypto.randomUUID();return {organization_id:organizationId,record_type:"notifications",reference:id,created_by:userId,payload:{id,at,title:input.title,body:`${input.reference} requires attention. Open Command to review it.`,tone:input.urgent?"critical":"info",read:false,reference:input.reference}};}));
  if(writeError)throw new Error("Could not save in-app notifications.");
  await sendPush(db,organizationId,ids,input.title,input.urgent);
  return ids.length;
 }catch(error){console.error("Lead notification failed",error instanceof Error?error.message:"Unknown error");return 0;}
}
