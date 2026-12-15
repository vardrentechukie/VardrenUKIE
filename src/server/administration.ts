import "server-only";
import { appOrigin, sendLinkEmail } from "./email";
import { createHash,randomBytes,createCipheriv,createDecipheriv } from "node:crypto";
import { z } from "zod";
import { requireStepUp } from "./secure-access";
import { adminSettingsSchema,roleIds,qualifications,environmentIds } from "@/domain/admin";
import { getLocalAuth } from "@/lib/local-auth/server";
import { readSettings } from "./settings";
import { requireCapability,can,audit,type Context } from "./context";
import { HttpError } from "./auth-session";
import { catalogue } from "@/config/catalogue";
import { templates } from "@/config/forms/templates";
import type { Json } from "@/lib/supabase/database.types";

export const coarseRole=(role:string)=>role==="org-admin"?"admin":["supervisor","ops-manager","operations-director","regional-manager","site-manager","intelligence-reviewer","investigator"].includes(role)?"supervisor":["control-operator","dispatcher"].includes(role)?"controller":"officer";
const check=(error:{message:string}|null)=>{if(error)throw new HttpError(409,"This administrative change could not be saved. Refresh and retry.");};
const siteSchema=z.object({id:z.uuid().optional(),name:z.string().trim().min(2).max(200),code:z.string().regex(/^[A-Z0-9-]{2,12}$/),region:z.string().max(200).default(""),address:z.string().max(1000).default(""),client:z.string().max(200).default(""),environment:z.enum(environmentIds),zones:z.array(z.string().trim().min(1).max(100)).min(1).max(100),jurisdiction:z.enum(["scotland","england","wales","northern-ireland"]),active:z.boolean().default(true)});

export async function administration(ctx:Context,action:string,input:unknown):Promise<unknown>{
  requireCapability(ctx,"admin");
  switch(action){
    case "admin.get":{
      const config=await readSettings(ctx.organization.id);
      return{...config,organization:ctx.organization};
    }
    case "admin.save":{
      const body=z.object({revision:z.number().int().min(0),settings:adminSettingsSchema,name:z.string().trim().min(2).max(120)}).parse(input);
      if(body.settings.security.requireMfa&&!ctx.user.twoFactorEnabled)throw new HttpError(400,"Enable your own authenticator in Account security before requiring it for everyone.");
      const adminCaps=body.settings.roleCapabilities["org-admin"]??[];
      if(!adminCaps.includes("admin")||!adminCaps.includes("ops.core"))throw new HttpError(400,"The administrator role must retain Administration and Core operations.");
      if(body.settings.customForms.some((form,index,all)=>all.findIndex((item)=>item.id===form.id)!==index))throw new HttpError(400,"Custom form IDs must be unique.");
      if(body.settings.customForms.some((form)=>catalogue.some((app)=>app.id===form.id)||templates.some((template)=>template.id===form.id)))throw new HttpError(400,"Custom forms must use a unique ID outside the built-in library.");
      if(["Security","Medical","Safeguarding"].some((category)=>!body.settings.categories[category]))throw new HttpError(400,"Keep the Security, Medical and Safeguarding categories.");
      const existing=await readSettings(ctx.organization.id);
      body.settings.legalHolds=body.settings.legalHolds.map((hold)=>existing.settings.legalHolds.find((item)=>item.id===hold.id)??{...hold,createdBy:ctx.user.id,createdAt:new Date().toISOString()});
      const payload={settings:body.settings as unknown as NonNullable<Json>,revision:body.revision+1,updated_by:ctx.user.id,updated_at:new Date().toISOString()};
      if(body.revision===0){
        const {error}=await ctx.db.from("organization_settings").insert({organization_id:ctx.organization.id,...payload});check(error);
      }else{
        const {data,error}=await ctx.db.from("organization_settings").update(payload).eq("organization_id",ctx.organization.id).eq("revision",body.revision).select("revision").maybeSingle();
        check(error);if(!data)throw new HttpError(409,"Another administrator changed these settings. Reload before saving.");
      }
      const {error}=await ctx.db.from("organizations").update({name:body.name}).eq("id",ctx.organization.id);check(error);
      await audit(ctx,"Organization settings saved","settings",String(payload.revision));
      return{settings:body.settings,revision:payload.revision,organization:{...ctx.organization,name:body.name}};
    }
    case "admin.sites":{
      const {data,error}=await ctx.db.from("sites").select("*").eq("organization_id",ctx.organization.id).order("name");check(error);return data??[];
    }
    case "admin.saveSite":{
      const body=siteSchema.parse(input);
      const {id,...values}=body;
      if(id&&!body.active){
        const {data:members,error:memberError}=await ctx.db.from("organization_members").select("site_ids").eq("organization_id",ctx.organization.id).eq("disabled",false);check(memberError);
        const remaining=ctx.sites.filter((site)=>site.id!==id);
        if(!remaining.length||members?.some((member)=>member.site_ids.length&&member.site_ids.includes(id)&&!remaining.some((site)=>member.site_ids.includes(site.id))))throw new HttpError(400,"Keep an active site available for every member before deactivating this site.");
      }
      if(id){
        const {data,error}=await ctx.db.from("sites").update(values).eq("organization_id",ctx.organization.id).eq("id",id).select("*").single();
        check(error);if(!data)throw new HttpError(404,"Site not found.");await audit(ctx,"Site updated","site",id);return data;
      }
      const {data,error}=await ctx.db.from("sites").insert({...values,organization_id:ctx.organization.id}).select("*").single();
      check(error);await audit(ctx,"Site created","site",data!.id);return data;
    }
    case "admin.members":{
      const {data:members,error}=await ctx.db.from("organization_members").select("*").eq("organization_id",ctx.organization.id);check(error);
      if(!members?.length)return[];
      const {data:profiles,error:profileError}=await ctx.db.from("profiles").select("id,full_name,collar_number,sia_licence").in("id",members.map((member)=>member.user_id));check(profileError);
      const {database}=await getLocalAuth();
      const localRows=await database.all<{id:string;email:string;twoFactorEnabled:boolean|null}>('SELECT id::text AS id,email,"twoFactorEnabled" FROM "user" WHERE id::text=ANY(?::text[])',[members.map((member)=>member.user_id)]);
      const locals=new Map(localRows.map((row)=>[row.id,row]));
      return members.map((member)=>{
        const profile=profiles?.find((item)=>item.id===member.user_id);
        const local=locals.get(member.user_id);
        return{...member,name:profile?.full_name??"Vardren user",email:local?.email??"",mfaEnabled:Boolean(local?.twoFactorEnabled),collarNumber:profile?.collar_number??""};
      });
    }
    case "admin.saveMember":{
      await requireStepUp(ctx.user.id,ctx.sessionId);
      const body=z.object({userId:z.uuid(),roleId:z.enum(roleIds),disabled:z.boolean(),siteIds:z.array(z.uuid()).max(100),qualifications:z.array(z.enum(qualifications)).max(20)}).parse(input);
      const {error}=await ctx.db.rpc("update_organization_member",{p_organization_id:ctx.organization.id,p_actor:ctx.user.id,p_user_id:body.userId,p_role:coarseRole(body.roleId),p_role_id:body.roleId,p_disabled:body.disabled,p_site_ids:body.siteIds,p_qualifications:body.qualifications});check(error);
      return null;
    }
    case "admin.invites":{
      const {data,error}=await ctx.db.from("organization_invites").select("id,email,role_id,site_ids,expires_at,accepted_at,revoked_at,created_at").eq("organization_id",ctx.organization.id).order("created_at",{ascending:false});check(error);return data??[];
    }
    case "admin.invite":{
      await requireStepUp(ctx.user.id,ctx.sessionId);
      const body=z.object({email:z.email().max(254),roleId:z.enum(roleIds),siteIds:z.array(z.uuid()).max(100)}).parse(input);
      if(body.siteIds.some((id)=>!ctx.sites.some((site)=>site.id===id)))throw new HttpError(400,"Choose active sites in this organization.");
      const token=randomBytes(32).toString("hex");
      const expires=new Date(Date.now()+7*864e5).toISOString();
      const {error}=await ctx.db.from("organization_invites").insert({organization_id:ctx.organization.id,email:body.email.trim().toLowerCase(),role_id:body.roleId,site_ids:body.siteIds,token_hash:createHash("sha256").update(token).digest("hex"),requested_by:ctx.user.id,expires_at:expires});check(error);
      await audit(ctx,"Private invitation created","invite",body.email);
      const origin=appOrigin();
      const emailed=origin?await sendLinkEmail({to:body.email.trim().toLowerCase(),subject:`You have been invited to ${ctx.organization.name}`,intro:`You have been invited to join ${ctx.organization.name} on Vardren. Use the link below to set up your account and choose your own password.`,action:"Accept invitation",url:`${origin}/invite#${token}`,footer:`This private link expires on ${new Date(expires).toLocaleDateString("en-GB",{dateStyle:"long"})}. If you were not expecting it, ignore this email.`,organizationName:ctx.organization.name}):false;
      if(emailed)await audit(ctx,"Invitation emailed","invite",body.email);
      return{token,expires,emailed};
    }
    case "admin.revokeInvite":{
      await requireStepUp(ctx.user.id,ctx.sessionId);
      const id=z.uuid().parse(input);const {data,error}=await ctx.db.from("organization_invites").update({revoked_at:new Date().toISOString()}).eq("organization_id",ctx.organization.id).eq("id",id).is("accepted_at",null).select("id").maybeSingle();check(error);
      if(!data)throw new HttpError(404,"Pending invitation not found.");await audit(ctx,"Invitation revoked","invite",id);return null;
    }
    case "admin.devices":{
      const {database}=await getLocalAuth();
      const rows=await database.all<{id:string;user_id:string;label:string;seen_at:string;revoked_at:string|null;name:string;createdAt:Date|string|null;expiresAt:Date|string|null}>('SELECT d.id,d.user_id,d.label,d.seen_at,d.revoked_at,u.name,s."createdAt",s."expiresAt" FROM vardren_devices d JOIN "user" u ON u.id::text=d.user_id LEFT JOIN "session" s ON s.id::text=d.id WHERE d.organization_id=? ORDER BY d.seen_at DESC',[ctx.organization.id]);
      return rows.map((row)=>({...row,seen_at:Number(row.seen_at),revoked_at:row.revoked_at==null?null:Number(row.revoked_at),createdAt:row.createdAt==null?null:new Date(row.createdAt).getTime(),expiresAt:row.expiresAt==null?null:new Date(row.expiresAt).getTime(),current:row.id===ctx.sessionId}));
    }
    case "admin.revokeDevice":{
      await requireStepUp(ctx.user.id,ctx.sessionId);
      const id=z.string().min(1).max(160).parse(input);
      if(id===ctx.sessionId)throw new HttpError(400,"Use Sign out to end your current session.");
      const {database}=await getLocalAuth();
      const changed=await database.run("UPDATE vardren_devices SET revoked_at=? WHERE organization_id=? AND id=?",[Date.now(),ctx.organization.id,id]);
      if(!changed)throw new HttpError(404,"Session not found.");
      await database.run('DELETE FROM "session" WHERE id::text=?',[id]);
      await audit(ctx,"Session revoked","device",id);return null;
    }
    case "admin.retentionStatus": {
      const {data,error}=await ctx.db.from("retention_review_runs").select("reviewed_at").eq("organization_id",ctx.organization.id).maybeSingle();check(error);
      return data?[data]:[];
    }
    case "admin.retentionDue": {
      const now=Date.now(),retention=ctx.settings.retention;
      const cutoff=(days:number)=>new Date(now-days*86400000).toISOString();
      const [incidents, notebook, messages, evidence] = await Promise.all([
        ctx.db.from("incidents").select("reference,created_at").eq("organization_id",ctx.organization.id).lte("created_at",cutoff(retention.incidentDays)).order("created_at").limit(100),
        ctx.db.from("operational_records").select("reference,created_at,payload").eq("organization_id",ctx.organization.id).eq("record_type","notebook").lte("created_at",cutoff(retention.notebookDays)).order("created_at").limit(100),
        ctx.db.from("operational_records").select("reference,created_at,payload").eq("organization_id",ctx.organization.id).eq("record_type","messages").lte("created_at",cutoff(retention.communicationsDays)).order("created_at").limit(100),
        ctx.db.from("evidence_items").select("reference,created_at,categories,metadata").eq("organization_id",ctx.organization.id).lte("created_at",cutoff(Math.min(retention.taggedEvidenceDays,retention.untaggedEvidenceDays))).order("created_at").limit(500),
      ]);
      for(const result of [incidents,notebook,messages,evidence])check(result.error);
      const holds=new Set(ctx.settings.legalHolds.map((item)=>item.reference));
      const entry=(reference:string,createdAt:string,days:number,type:string,related?:string)=>({reference,type,createdAt,dueAt:new Date(Date.parse(createdAt)+days*86400000).toISOString(),held:holds.has(reference)||!!related&&holds.has(related)});
      return [
        ...(incidents.data??[]).map((item)=>entry(item.reference,item.created_at,retention.incidentDays,"Incident")),
        ...(notebook.data??[]).map((item)=>entry(item.reference,item.created_at,retention.notebookDays,"Notebook",String((item.payload as Record<string,unknown>).incidentRef??""))),
        ...(messages.data??[]).map((item)=>entry(item.reference,item.created_at,retention.communicationsDays,"Message",String((item.payload as Record<string,unknown>).incident??""))),
        ...(evidence.data??[]).filter((item)=>(!item.categories.includes("Medical")||can(ctx,"medical.firstaid")||can(ctx,"medical.clinical"))&&now-Date.parse(item.created_at)>=(item.categories.length?retention.taggedEvidenceDays:retention.untaggedEvidenceDays)*86400000).map((item)=>entry(item.reference,item.created_at,item.categories.length?retention.taggedEvidenceDays:retention.untaggedEvidenceDays,"Evidence",String((item.metadata as Record<string,unknown>).incident_ref??""))),
      ].sort((a,b)=>a.dueAt.localeCompare(b.dueAt));
    }
    case "admin.audit":{
      const body=z.object({query:z.string().max(200).default(""),limit:z.number().int().min(1).max(1000).default(200)}).parse(input??{});
      const {data,error}=await ctx.db.from("audit_events").select("*").eq("organization_id",ctx.organization.id).order("occurred_at",{ascending:false}).limit(body.limit);check(error);
      const filter=body.query.toLowerCase();return(data??[]).filter((row)=>!filter||[row.action,row.record_id,row.record_type,row.reason??""].join(" ").toLowerCase().includes(filter));
    }
    case "admin.channels":{
      const {data,error}=await ctx.db.from("operational_records").select("payload").eq("organization_id",ctx.organization.id).eq("record_type","channels").order("created_at");check(error);return(data??[]).map((row)=>row.payload);
    }
    case "admin.saveChannel":{
      const body=z.object({id:z.string().min(1).max(160).optional(),name:z.string().trim().min(2).max(120),kind:z.enum(["site","regional","group","announcement","direct"]),restricted:z.boolean(),incident:z.string().max(160).optional(),participantIds:z.array(z.uuid()).max(30).optional(),siteId:z.uuid().optional()}).parse(input);
      const id=body.id??crypto.randomUUID();
      const {data:existing,error:lookupError}=await ctx.db.from("operational_records").select("id,payload").eq("organization_id",ctx.organization.id).eq("record_type","channels").eq("reference",id).maybeSingle();check(lookupError);
      if(body.id&&!existing)throw new HttpError(404,"Channel not found.");
      const previous=existing?.payload as Record<string,unknown> | undefined;
      const wasPrivate=previous?.kind==="direct"||(previous?.kind==="group"&&Object.hasOwn(previous,"participantIds"));
      const isPrivate=body.kind==="direct"||(body.kind==="group"&&(body.participantIds?.length??0)>0);
      if(existing&&(wasPrivate||isPrivate)){
        const prior=previous?.participantIds;
        if(previous?.kind!==body.kind||!Array.isArray(prior)||!body.participantIds||prior.length!==body.participantIds.length||prior.some((value)=>typeof value!=="string"||!body.participantIds!.includes(value)))throw new HttpError(400,"Private-channel participants cannot be changed. Create a new channel instead.");
      }
      if(body.kind==="site"){
        if(!existing&&!body.siteId)throw new HttpError(400,"Choose a site for this channel.");
        if(body.siteId&&!ctx.sites.some((site)=>site.id===body.siteId))throw new HttpError(400,"Choose an active site in this organisation.");
      } else if(body.siteId)throw new HttpError(400,"Only site channels may have an assigned site.");
      if(existing&&(previous?.kind==="site"||body.kind==="site")&&(previous?.kind!==body.kind||previous?.siteId!==body.siteId))throw new HttpError(400,"A channel’s site cannot be changed. Create a new channel instead.");
      if(isPrivate){
        const participants=body.participantIds??[];
        if(participants.length<(body.kind==="direct"?2:2)||participants.length>(body.kind==="direct"?2:30)||new Set(participants).size!==participants.length)throw new HttpError(400,"Choose different active participants.");
        const {data:members,error:membersError}=await ctx.db.from("organization_members").select("user_id").eq("organization_id",ctx.organization.id).eq("disabled",false).in("user_id",participants);check(membersError);
        if(members?.length!==participants.length)throw new HttpError(400,"All participants must be active members of this organisation.");
      } else if(body.participantIds?.length)throw new HttpError(400,"Participants are only supported for private channels.");
      const payload={id,name:body.name,kind:body.kind,restricted:isPrivate?false:body.restricted,unread:typeof previous?.unread==="number"?previous.unread:0,...(body.incident?{incident:body.incident}:{}),...(body.siteId?{siteId:body.siteId}:{}),...(isPrivate?{participantIds:body.participantIds!}:{})};
      if(existing){
        const {data,error}=await ctx.db.from("operational_records").update({payload}).eq("organization_id",ctx.organization.id).eq("id",existing.id).eq("payload",JSON.stringify(existing.payload)).select("id").maybeSingle();check(error);
        if(!data)throw new HttpError(409,"This channel changed. Refresh and try again.");
      } else {const {error}=await ctx.db.from("operational_records").insert({organization_id:ctx.organization.id,record_type:"channels",reference:id,payload,created_by:ctx.user.id});check(error);}
      await audit(ctx,"Channel saved","channel",id);return payload;
    }
    case "admin.previewDeputyRoster": {
      const {date}=z.object({date:z.iso.date()}).parse(input);
      const config=ctx.settings.integrations.rostering;
      if(!config?.enabled||!config.endpoint)throw new HttpError(400,"Enable and save the Deputy rostering configuration first.");
      let url:URL;try{url=new URL(config.endpoint);}catch{throw new HttpError(400,"Enter your Deputy installation URL.");}
      if(url.protocol!=="https:"||url.port||url.username||url.password||!/^([a-z0-9-]+)\.([a-z0-9-]+)\.deputy\.com$/i.test(url.hostname))throw new HttpError(400,"Use your HTTPS Deputy installation URL.");
      const {database}=await getLocalAuth();
      const record=await database.get<{sealed:Uint8Array}>("SELECT sealed FROM vardren_integration_secrets WHERE organization_id=? AND integration='rostering'",[ctx.organization.id]);
      if(!record)throw new HttpError(400,"Store a Deputy access token first.");
      const sealed=Buffer.from(record.sealed), key=createHash("sha256").update(process.env.BETTER_AUTH_SECRET!).digest();
      const decipher=createDecipheriv("aes-256-gcm",key,sealed.subarray(0,12));decipher.setAAD(Buffer.from(ctx.organization.id+":rostering"));decipher.setAuthTag(sealed.subarray(-16));
      const token=Buffer.concat([decipher.update(sealed.subarray(12,-16)),decipher.final()]).toString("utf8");
      let response:Response;
      try{response=await fetch(new URL("/api/v1/resource/Roster/QUERY",url.origin),{method:"POST",headers:{"Authorization":"Bearer "+token,"Content-Type":"application/json"},body:JSON.stringify({search:{s1:{field:"Date",data:date,type:"eq"}}}),redirect:"error",signal:AbortSignal.timeout(10000),cache:"no-store"});}catch{throw new HttpError(502,"Could not reach Deputy. Check the saved installation URL.");}
      if(!response.ok)throw new HttpError(502,"Deputy did not accept the request. Check the saved token and its permissions.");
      if(Number(response.headers.get("content-length"))>2000000)throw new HttpError(502,"Deputy returned too much data.");
      if(!response.body)throw new HttpError(502,"Deputy returned an empty response.");
      const reader=response.body.getReader(),chunks:Uint8Array[]=[];let bytes=0;
      try{while(true){const part=await reader.read();if(part.done)break;bytes+=part.value.length;if(bytes>2000000){await reader.cancel();throw new HttpError(502,"Deputy returned too much data.");}chunks.push(part.value);}}finally{reader.releaseLock();}
      const raw=new TextDecoder().decode(Buffer.concat(chunks));
      let parsed:unknown;try{parsed=JSON.parse(raw);}catch{throw new HttpError(502,"Deputy returned an invalid response.");}
      const shifts=z.array(z.object({Id:z.number(),StartTime:z.number(),EndTime:z.number(),Employee:z.number().nullable().optional(),OperationalUnit:z.number().nullable().optional()}).passthrough()).max(500).safeParse(parsed);
      if(!shifts.success)throw new HttpError(502,"Deputy returned an unexpected roster format.");
      await audit(ctx,"Deputy roster previewed","integration","rostering");
      return shifts.data.map((shift)=>({id:shift.Id,start:shift.StartTime,end:shift.EndTime,employee:shift.Employee??null,unit:shift.OperationalUnit??null}));
    }
    case "admin.integrationSecrets":{
      const {database}=await getLocalAuth();
      return (await database.all<{integration:string}>("SELECT integration FROM vardren_integration_secrets WHERE organization_id=?",[ctx.organization.id])).map((row)=>String(row.integration));
    }
    case "admin.saveIntegrationSecret":{
      await requireStepUp(ctx.user.id,ctx.sessionId);
      const body=z.object({integration:z.enum(["entra","cctv","bwv","rostering","police","webhooks"]),secret:z.string().max(8000)}).parse(input);
      const {database}=await getLocalAuth();
      if(!body.secret)await database.run("DELETE FROM vardren_integration_secrets WHERE organization_id=? AND integration=?",[ctx.organization.id,body.integration]);
      else{
        const key=createHash("sha256").update(process.env.BETTER_AUTH_SECRET!).digest(),iv=randomBytes(12);
        const cipher=createCipheriv("aes-256-gcm",key,iv);cipher.setAAD(Buffer.from(ctx.organization.id+":"+body.integration));
        const sealed=Buffer.concat([iv,cipher.update(body.secret,"utf8"),cipher.final(),cipher.getAuthTag()]);
        await database.run("INSERT INTO vardren_integration_secrets(organization_id,integration,sealed) VALUES(?,?,?) ON CONFLICT(organization_id,integration) DO UPDATE SET sealed=EXCLUDED.sealed",[ctx.organization.id,body.integration,sealed]);
      }
      await audit(ctx,"Integration credential changed","integration",body.integration);return null;
    }
    default:throw new HttpError(404,"Unknown administrative action.");
  }
}

