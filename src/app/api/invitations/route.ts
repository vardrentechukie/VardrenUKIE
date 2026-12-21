import {createHash} from "node:crypto";
import {z,ZodError} from "zod";
import {database} from "@/server/database";
import {HttpError,verifySameOrigin,requireLocalUser,provisionIdentity} from "@/server/auth-session";
import {readLimitedBody} from "@/server/http";
import {coarseRole} from "@/server/administration";
import {getLocalAuth} from "@/lib/local-auth/server";
import {clientIpForRateLimit} from "@/lib/local-auth/client-ip";
import {countAttempt} from "@/server/rate-limit";
import {APIError} from "better-auth/api";
export async function POST(request:Request){
  try{
    verifySameOrigin(request);
    const body=z.object({action:z.enum(["view","activate","accept"]),token:z.string().regex(/^[a-f0-9]{64}$/),name:z.string().trim().min(2).max(120).optional(),password:z.string().min(12).max(128).optional()}).parse(JSON.parse(new TextDecoder().decode(await readLimitedBody(request,4096))));
    const hash=createHash("sha256").update(body.token).digest("hex"),db=database();
    const {data:invite,error}=await db.from("organization_invites").select("*").eq("token_hash",hash).maybeSingle();
    if(error)throw new Error("Invitation lookup failed");
    if(!invite||invite.accepted_at||invite.revoked_at||Date.parse(invite.expires_at)<=Date.now())throw new HttpError(404,"This invitation has expired or is unavailable.");
    const {database:local,auth}=await getLocalAuth();
    const {data:org}=await db.from("organizations").select("name,suspended_at").eq("id",invite.organization_id).single();
    if(org?.suspended_at)throw new HttpError(403,"This company's workspace is suspended. Contact Vardren support.");
    const existing=await local.get('SELECT id FROM "user" WHERE lower(email)=?',[invite.email.toLowerCase()]);
    if(body.action==="view")return Response.json({result:{organization:org?.name??"Vardren",email:invite.email,role:invite.role_id,accountExists:!!existing}},{headers:{"Cache-Control":"no-store"}});
    if(body.action==="activate"){
      // The only way to create a Vardren account. The emailed single-use link proves the person controls the invited address.
      const ip=createHash("sha256").update(clientIpForRateLimit(request.headers)).digest("hex").slice(0,32);
      if(await countAttempt(local,"invite-activate:"+hash,3600_000)>8||await countAttempt(local,"invite-activate-ip:"+ip,3600_000)>20)throw new HttpError(429,"Too many attempts. Please try again later.");
      if(existing)throw new HttpError(409,"This email address already has a Vardren account. Sign in to accept the invitation.",{code:"ACCOUNT_EXISTS"});
      if(!body.name||!body.password)throw new HttpError(400,"Enter your name and choose a password of at least 12 characters.");
      try{
        const created=await auth.api.signUpEmail({body:{email:invite.email.toLowerCase(),password:body.password,name:body.name}});
        // Activation does not leave a signed-in session behind: the person signs in next, which is also where two-step sign-in is enforced.
        await local.run('DELETE FROM "session" WHERE "userId"=?',[String(created.user.id)]);
        await provisionIdentity({id:String(created.user.id),name:body.name});
        await db.from("audit_events").insert({organization_id:invite.organization_id,actor_id:created.user.id,action:"Account created from invitation",record_type:"member",record_id:created.user.id});
      }catch(error){
        if(error instanceof APIError)throw new HttpError(400,error.message||"The account could not be created.");
        throw error;
      }
      return Response.json({result:{created:true}},{headers:{"Cache-Control":"no-store"}});
    }
    const {user}=await requireLocalUser(request.headers);
    if(user.email.toLowerCase()!==invite.email.toLowerCase())throw new HttpError(403,"Sign in using the invited email address.");
    await provisionIdentity(user);
    const {data,error:acceptError}=await db.rpc("accept_organization_invite",{p_token_hash:hash,p_user_id:user.id,p_email:user.email,p_role:coarseRole(invite.role_id)});
    if(acceptError)throw new HttpError(409,"The invitation could not be accepted. Refresh and retry.");
    // The owner accepting is what activates the company; staff invitations never change it.
    if((invite as {kind?:string}).kind==="owner")await (db as unknown as {from(table:string):{update(values:object):{eq(column:string,value:string):{is(column:string,value:null):PromiseLike<unknown>}}}}).from("organization_accounts").update({owner_activated_at:new Date().toISOString()}).eq("organization_id",invite.organization_id).is("owner_activated_at",null);
    return Response.json({result:data},{headers:{"Cache-Control":"no-store"}});
  }catch(error){
    return Response.json({error:error instanceof HttpError?error.message:"The invitation could not be processed."},{status:error instanceof HttpError?error.status:error instanceof ZodError||error instanceof SyntaxError?400:500,headers:{"Cache-Control":"no-store"}});
  }
}
