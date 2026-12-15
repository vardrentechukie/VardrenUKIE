"use client";
import * as React from "react";
import { Plus } from "lucide-react";
import { roles } from "@/config/roles";
import { environments } from "@/config/environments";
import { jurisdictions } from "@/config/jurisdictions";
import { qualifications } from "@/domain/admin";
import { services } from "@/services";
import { useVardren } from "../../store";
import { Button } from "@/components/ui/button";
import { Input,Textarea } from "@/components/ui/input";
import { Field } from "@/components/ui/field";
import { Badge } from "@/components/ui/badge";
import { DataTable } from "@/components/ui/data-table";
import { Dialog,DialogContent,DialogHeader,DialogTitle,DialogFooter,DialogDescription } from "@/components/ui/dialog";
import { ErrorState,EmptyState } from "@/components/patterns/states";
import { toast } from "@/components/ui/toast";
import { useAdminResource,performAdmin,Card } from "./provider";

type Site={id?:string;name:string;code:string;region:string;address:string;client:string;environment:string;zones:string[];jurisdiction:string;active:boolean};
const blankSite:Site={name:"",code:"",region:"",address:"",client:"",environment:"retail",zones:["General"],jurisdiction:"scotland",active:true};
export function SitesSettings(){
  const s=useVardren(),resource=useAdminResource<Site>("admin.sites");
  const [edit,setEdit]=React.useState<Site>();
  const [zones,setZones]=React.useState("");
  const [busy,setBusy]=React.useState(false);
  const open=(site:Site)=>{setEdit({...site});setZones(site.zones.join("\n"));};
  if(resource.error)return <ErrorState body={resource.error} onRetry={resource.reload}/>;
  return <>
    <div className="flex justify-end"><Button onClick={()=>open(blankSite)}><Plus/>Add site</Button></div>
    <DataTable rows={resource.items.map((site)=>({...site,id:site.id!}))} onRowClick={open} columns={[
      {key:"name",header:"Site",cell:(site)=>site.name},{key:"code",header:"Code",cell:(site)=>site.code},
      {key:"environment",header:"Environment",cell:(site)=>environments.find((env)=>env.id===site.environment)?.name??site.environment},
      {key:"zones",header:"Zones",cell:(site)=>site.zones.length},{key:"active",header:"Status",cell:(site)=><Badge tone={site.active?"success":"neutral"}>{site.active?"Active":"Inactive"}</Badge>},
    ]}/>
    <Dialog open={!!edit} onOpenChange={(value)=>!value&&setEdit(undefined)}><DialogContent className="max-h-[90dvh] overflow-y-auto">
      <DialogHeader><DialogTitle>{edit?.id?"Edit site":"Add site"}</DialogTitle></DialogHeader>
      {edit&&<>
        <Field label="Name" required><Input value={edit.name} onChange={(event)=>setEdit({...edit,name:event.target.value})}/></Field>
        <Field label="Code" required hint="2–12 letters, numbers or hyphens"><Input value={edit.code} onChange={(event)=>setEdit({...edit,code:event.target.value.toUpperCase()})}/></Field>
        <Field label="Client"><Input value={edit.client} onChange={(event)=>setEdit({...edit,client:event.target.value})}/></Field>
        <Field label="Region"><Input value={edit.region} onChange={(event)=>setEdit({...edit,region:event.target.value})}/></Field>
        <Field label="Address"><Input value={edit.address} onChange={(event)=>setEdit({...edit,address:event.target.value})}/></Field>
        <Field label="Environment"><select className="h-10 rounded-md border border-border bg-surface px-2" value={edit.environment} onChange={(event)=>setEdit({...edit,environment:event.target.value})}>{environments.map((env)=><option key={env.id} value={env.id}>{env.name}</option>)}</select></Field>
        <Field label="Zones" required hint="One zone per line"><Textarea value={zones} onChange={(event)=>setZones(event.target.value)}/></Field>
        <Field label="Jurisdiction"><select className="h-10 rounded-md border border-border bg-surface px-2" value={edit.jurisdiction} onChange={(event)=>setEdit({...edit,jurisdiction:event.target.value})}>{Object.values(jurisdictions).map((jurisdiction)=><option key={jurisdiction.id} value={jurisdiction.id}>{jurisdiction.name}</option>)}</select></Field>
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={edit.active} onChange={(event)=>setEdit({...edit,active:event.target.checked})}/>Site is active</label>
      </>}
      <DialogFooter><Button variant="secondary" onClick={()=>setEdit(undefined)}>Cancel</Button><Button loading={busy} disabled={!edit?.name.trim()||!edit.code} onClick={async()=>{
        setBusy(true);try{await s.flushWrites();if(await performAdmin("admin.saveSite",{...edit,zones:zones.split("\n").map((zone)=>zone.trim()).filter(Boolean)},async()=>{resource.reload();await s.refreshPreferences();},"Site saved"))setEdit(undefined);}finally{setBusy(false);}
      }}>Save site</Button></DialogFooter>
    </DialogContent></Dialog>
  </>;
}

type Member={user_id:string;name:string;email:string;role:string;role_id:string|null;disabled:boolean;site_ids:string[];qualifications:string[];mfaEnabled:boolean;collarNumber:string};
type Invite={id:string;email:string;role_id:string;expires_at:string;accepted_at:string|null;revoked_at:string|null};
export function UsersSettings(){
  const [checkedAt]=React.useState(()=>Date.now());
  const s=useVardren(),members=useAdminResource<Member>("admin.members"),sites=useAdminResource<Site>("admin.sites"),invites=useAdminResource<Invite>("admin.invites");
  const [edit,setEdit]=React.useState<Member>();
  const [invite,setInvite]=React.useState(false);
  const [email,setEmail]=React.useState("");
  const [roleId,setRoleId]=React.useState("security-officer");
  const [siteIds,setSiteIds]=React.useState<string[]>([]);
  const [link,setLink]=React.useState("");
  const [busy,setBusy]=React.useState(false);
  if(members.error)return <ErrorState body={members.error} onRetry={members.reload}/>;
  return <>
    <div className="flex justify-end"><Button onClick={()=>setInvite(true)}><Plus/>Invite user</Button></div>
    <DataTable rows={members.items.map((member)=>({...member,id:member.user_id}))} onRowClick={(member)=>setEdit({...member,role_id:member.role_id??({admin:"org-admin",supervisor:"supervisor",controller:"control-operator",officer:"security-officer"}[member.role]??"security-officer")})} columns={[
      {key:"name",header:"Name",cell:(member)=>member.name},{key:"email",header:"Email",cell:(member)=>member.email},
      {key:"role",header:"Role",cell:(member)=>roles.find((role)=>role.id===member.role_id)?.name??member.role},
      {key:"mfa",header:"MFA",cell:(member)=><Badge tone={member.mfaEnabled?"success":"warning"}>{member.mfaEnabled?"Enabled":"Not enabled"}</Badge>},
      {key:"status",header:"Status",cell:(member)=>member.disabled?"Disabled":"Active"},
    ]}/>
    <Card title="Invitations" sub="Share private links yourself. No email is sent.">
      {invites.items.length?invites.items.map((item)=><div key={item.id} className="flex flex-wrap items-center gap-3 border-b border-border py-2 text-sm"><span className="flex-1">{item.email} · {roles.find((role)=>role.id===item.role_id)?.name}</span><Badge tone="outline">{item.accepted_at?"Accepted":item.revoked_at?"Revoked":Date.parse(item.expires_at)<checkedAt?"Expired":"Pending"}</Badge>{!item.accepted_at&&!item.revoked_at&&<Button size="sm" variant="ghost" onClick={()=>performAdmin("admin.revokeInvite",item.id,invites.reload,"Invitation revoked")}>Revoke</Button>}</div>):<p className="text-sm text-fg-muted">No invitations.</p>}
    </Card>
    <Dialog open={invite} onOpenChange={setInvite}><DialogContent><DialogHeader><DialogTitle>Invite a user</DialogTitle><DialogDescription>The recipient uses a private, seven-day link to join this organisation with their own local account.</DialogDescription></DialogHeader>
      <Field label="Email" required><Input type="email" value={email} onChange={(event)=>setEmail(event.target.value)}/></Field>
      <Field label="Role"><select className="h-10 rounded-md border border-border bg-surface px-2" value={roleId} onChange={(event)=>setRoleId(event.target.value)}>{roles.map((role)=><option key={role.id} value={role.id}>{role.name}</option>)}</select></Field>
      <SiteAssignments sites={sites.items} selected={siteIds} onChange={setSiteIds}/>
      <DialogFooter><Button variant="secondary" onClick={()=>setInvite(false)}>Cancel</Button><Button loading={busy} disabled={!email.trim()} onClick={async()=>{
        setBusy(true);try{const value=await services.admin.action<{token:string;emailed?:boolean}>("admin.invite",{email,roleId,siteIds});if(value.emailed)toast({tone:"success",title:"Invitation emailed",description:`${email.trim()} has been sent the private link.`});setLink(new URL("/invite#"+value.token,window.location.origin).toString());setInvite(false);setEmail("");invites.reload();}catch(error){toast({tone:"critical",title:"Invitation not created",description:error instanceof Error?error.message:"Retry."});}finally{setBusy(false);}
      }}>Create invitation link</Button></DialogFooter>
    </DialogContent></Dialog>
    <Dialog open={!!link} onOpenChange={(value)=>!value&&setLink("")}><DialogContent><DialogHeader><DialogTitle>Private invitation link</DialogTitle><DialogDescription>Share this link only with the invited person. They choose their own password.</DialogDescription></DialogHeader><Input readOnly value={link} onFocus={(event)=>event.target.select()}/><DialogFooter><Button onClick={()=>setLink("")}>Done</Button></DialogFooter></DialogContent></Dialog>
    <Dialog open={!!edit} onOpenChange={(value)=>!value&&setEdit(undefined)}><DialogContent className="max-h-[90dvh] overflow-y-auto"><DialogHeader><DialogTitle>Edit {edit?.name}</DialogTitle></DialogHeader>{edit&&<>
      <Field label="Role"><select className="h-10 rounded-md border border-border bg-surface px-2" value={edit.role_id??"security-officer"} onChange={(event)=>setEdit({...edit,role_id:event.target.value})}>{roles.map((role)=><option key={role.id} value={role.id}>{role.name}</option>)}</select></Field>
      <SiteAssignments sites={sites.items} selected={edit.site_ids} onChange={(value)=>setEdit({...edit,site_ids:value})}/>
      <fieldset className="grid gap-2"><legend className="mb-2 text-sm font-semibold">Verified qualifications</legend>{qualifications.filter((qualification)=>qualification!=="None").map((qualification)=><label key={qualification} className="flex items-center gap-2 text-sm"><input type="checkbox" checked={edit.qualifications.includes(qualification)} onChange={(event)=>setEdit({...edit,qualifications:event.target.checked?[...edit.qualifications,qualification]:edit.qualifications.filter((value)=>value!==qualification)})}/>{qualification}</label>)}</fieldset>
      <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={!edit.disabled} onChange={(event)=>setEdit({...edit,disabled:!event.target.checked})}/>Membership is active</label>
    </>}<DialogFooter><Button variant="secondary" onClick={()=>setEdit(undefined)}>Cancel</Button><Button loading={busy} onClick={async()=>{
      if(!edit)return;setBusy(true);try{await s.flushWrites();if(await performAdmin("admin.saveMember",{userId:edit.user_id,roleId:edit.role_id,disabled:edit.disabled,siteIds:edit.site_ids,qualifications:edit.qualifications},async()=>{members.reload();if(edit.user_id===s.backendIdentity?.split("/")[1])await s.refreshPreferences();},"Membership saved"))setEdit(undefined);}finally{setBusy(false);}
    }}>Save membership</Button></DialogFooter></DialogContent></Dialog>
  </>;
}
function SiteAssignments({sites,selected,onChange}:{sites:Site[];selected:string[];onChange:(value:string[])=>void}){
  return <fieldset className="grid gap-2"><legend className="mb-1 text-sm font-semibold">Site access</legend><p className="text-xs text-fg-muted">No selection means all active sites. Administrators retain organisation-wide access.</p>{sites.filter((site)=>site.active).map((site)=><label key={site.id} className="flex items-center gap-2 text-sm"><input type="checkbox" checked={selected.includes(site.id!)} onChange={(event)=>onChange(event.target.checked?[...selected,site.id!]:selected.filter((id)=>id!==site.id))}/>{site.name}</label>)}</fieldset>;
}

export function ChannelsSettings(){
  type Channel={id:string;name:string;kind:string;restricted:boolean;incident?:string;participantIds?:string[];siteId?:string};
  const s=useVardren(),resource=useAdminResource<Channel>("admin.channels"),members=useAdminResource<Member>("admin.members"),sites=useAdminResource<Site>("admin.sites");
  const [edit,setEdit]=React.useState<Partial<Channel>>();
  const [busy,setBusy]=React.useState(false);
  if(resource.error)return <ErrorState body={resource.error} onRetry={resource.reload}/>;
  return <><div className="flex justify-end"><Button onClick={()=>setEdit({name:"",kind:"group",restricted:false})}><Plus/>Add channel</Button></div>
    <DataTable rows={resource.items} onRowClick={setEdit} columns={[{key:"name",header:"Channel",cell:(channel)=>channel.name},{key:"kind",header:"Type",cell:(channel)=>channel.kind},{key:"restricted",header:"Access",cell:(channel)=>(channel.kind==="direct"||!!channel.participantIds?.length)?"Selected participants":channel.kind==="site"&&!channel.siteId?"Legacy · organisation-wide":channel.kind==="site"?"Assigned site":channel.restricted?"Supervisors":"Organisation"}]}/>
    <Dialog open={!!edit} onOpenChange={(value)=>!value&&setEdit(undefined)}><DialogContent><DialogHeader><DialogTitle>{edit?.id?"Edit channel":"Add channel"}</DialogTitle></DialogHeader>{edit&&<>
      <Field label="Name" required><Input value={edit.name??""} onChange={(event)=>setEdit({...edit,name:event.target.value})}/></Field>
      <Field label="Type"><select className="h-10 rounded-md border border-border bg-surface px-2" disabled={!!edit.id&&(edit.kind==="direct"||edit.kind==="site")} value={edit.kind} onChange={(event)=>setEdit({...edit,kind:event.target.value,participantIds:[],siteId:undefined})}>{["site","regional","group","announcement","direct"].map((kind)=><option key={kind} disabled={!!edit.id&&((kind==="direct"&&edit.kind!=="direct")||(kind==="site"&&edit.kind!=="site"))}>{kind}</option>)}</select></Field>
      {edit.kind === "site" && (edit.id&&!edit.siteId?<p className="text-xs text-warning-text">This older channel is organisation-wide. Create a new site channel to restrict messages to a site.</p>:<Field label="Site" required><select className="h-10 w-full rounded-md border border-border bg-surface px-2" disabled={!!edit.id} value={edit.siteId??""} onChange={(event)=>setEdit({...edit,siteId:event.target.value||undefined})}><option value="">Choose a site</option>{sites.items.filter((site)=>site.active).map((site)=><option key={site.id} value={site.id}>{site.name}</option>)}</select></Field>)}
      {(edit.kind === "direct" || (edit.kind === "group" && !!edit.participantIds?.length)) ? <fieldset className="grid max-h-60 gap-2 overflow-y-auto"><legend className="text-sm font-semibold">Participants</legend><p className="text-xs text-fg-muted">Direct messages use two active members. Private-group participants cannot be changed after creation. Administrators can see the channel’s membership, but only its participants can read its messages.</p>{members.error&&<p role="alert" className="text-sm text-critical-text">{members.error}</p>}{members.items.filter((member)=>!member.disabled).map((member)=><label key={member.user_id} className="flex items-center gap-2 text-sm"><input type="checkbox" disabled={!!edit.id||(!edit.participantIds?.includes(member.user_id)&&(edit.participantIds?.length??0)>=2)} checked={edit.participantIds?.includes(member.user_id)??false} onChange={(event)=>setEdit({...edit,participantIds:event.target.checked?[...(edit.participantIds??[]),member.user_id]:(edit.participantIds??[]).filter((id)=>id!==member.user_id)})}/>{member.name} <span className="text-xs text-fg-muted">{member.email}</span></label>)}</fieldset> : <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={edit.restricted??false} onChange={(event)=>setEdit({...edit,restricted:event.target.checked})}/>Restrict to supervisors and control</label>}
    </>}<DialogFooter><Button variant="secondary" onClick={()=>setEdit(undefined)}>Cancel</Button><Button loading={busy} disabled={!edit?.name?.trim()||(edit.kind==="direct"&&edit.participantIds?.length!==2)||(edit.kind==="site"&&!edit.id&&!edit.siteId)} onClick={async()=>{
      setBusy(true);try{await s.flushWrites();if(await performAdmin("admin.saveChannel",edit,()=>{resource.reload();s.retryRecords();},"Channel saved"))setEdit(undefined);}finally{setBusy(false);}
    }}>Save channel</Button></DialogFooter></DialogContent></Dialog>
  </>;
}

export function DevicesSettings(){
  type Device={id:string;name:string;label:string;seen_at:number;revoked_at:number|null;expiresAt:number|null;current:boolean};
  const resource=useAdminResource<Device>("admin.devices");
  if(resource.error)return <ErrorState body={resource.error} onRetry={resource.reload}/>;
  if(resource.loading)return <EmptyState title="Loading sessions…"/>;
  return <Card title="Sessions and devices" sub="These are real local-auth sessions. Revocation ends server access; browser data cannot be remotely wiped without device-management software.">
    <DataTable rows={resource.items} columns={[{key:"user",header:"User",cell:(device)=>device.name},{key:"browser",header:"Client",cell:(device)=><span className="line-clamp-2 text-xs">{device.label}</span>},{key:"seen",header:"Last active",cell:(device)=>new Date(device.seen_at).toLocaleString("en-GB")},{key:"status",header:"Status",cell:(device)=>device.revoked_at?"Revoked":device.current?"This session":!device.expiresAt||device.expiresAt<Date.now()?"Expired":"Active"},{key:"action",header:"",cell:(device)=><Button size="sm" variant="secondary" disabled={device.current||!!device.revoked_at||!device.expiresAt} onClick={()=>performAdmin("admin.revokeDevice",device.id,resource.reload,"Session revoked")}>Revoke</Button>}]}/>
  </Card>;
}
