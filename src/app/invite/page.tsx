"use client";
import * as React from "react";
import {authClient} from "@/lib/local-auth/client";
import {Button} from "@/components/ui/button";
import {Input} from "@/components/ui/input";
import {Field} from "@/components/ui/field";
export default function InvitationPage(){
 const [invite,setInvite]=React.useState<{organization:string;email:string;role:string;accountExists:boolean}|null>(null);
 const [error,setError]=React.useState(""),[busy,setBusy]=React.useState(false),[create,setCreate]=React.useState(false),[name,setName]=React.useState(""),[password,setPassword]=React.useState(""),[mfa,setMfa]=React.useState(false),[code,setCode]=React.useState("");
 const token=React.useRef("");
 async function request(action:string,extra:Record<string,string>={}){const response=await fetch("/api/invitations",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({action,token:token.current,...extra})});const body=await response.json();if(!response.ok)throw new Error(body.error);return body.result;}
 React.useEffect(()=>{token.current=window.location.hash.slice(1);void request("view").then((result)=>{setInvite(result);setCreate(!result.accountExists);}).catch((error)=>setError(error.message));},[]);
 async function accept(){setBusy(true);setError("");try{
   if(mfa){const result=await authClient.twoFactor.verifyTotp({code});if(result.error)throw new Error(result.error.message??"Invalid verification code.");}
   else {if(create)await request("activate",{name,password});const result=await authClient.signIn.email({email:invite!.email,password});if(result.error)throw new Error(result.error.message??"Sign-in failed.");if(result.data&&"twoFactorRedirect" in result.data&&result.data.twoFactorRedirect){setMfa(true);return;}}
   const organizationId=await request("accept");sessionStorage.setItem("vardren.selected-organization",organizationId);window.location.replace("/login");
 }catch(error){setError(error instanceof Error?error.message:"Please retry.");}finally{setBusy(false);}}
 return <main className="flex min-h-dvh items-center justify-center bg-background p-6"><section className="grid w-full max-w-md gap-4 rounded-xl border border-border bg-surface p-6"><h1 className="text-xl font-semibold">Join {invite?.organization??"Vardren"}</h1>{error&&<p role="alert" className="text-sm text-critical-text">{error}</p>}{invite&&<><p className="text-sm text-fg-secondary">Invitation for {invite.email} · {invite.role}</p>{mfa?<Field label="Authenticator code"><Input inputMode="numeric" maxLength={6} value={code} onChange={(event)=>setCode(event.target.value)}/></Field>:<>{create&&<Field label="Full name"><Input autoComplete="name" value={name} onChange={(event)=>setName(event.target.value)}/></Field>}<Field label="Password" hint={create?"At least 12 characters":"Your existing Vardren password"}><Input type="password" autoComplete={create?"new-password":"current-password"} value={password} onChange={(event)=>setPassword(event.target.value)}/></Field>{invite.accountExists?<p className="text-sm text-fg-secondary">You already have a Vardren account. Sign in to join.</p>:<p className="text-sm text-fg-secondary">Choose a password to activate your account. You will set up two-step sign-in next.</p>}</>}<Button loading={busy} disabled={mfa?code.length!==6:!password||(create&&(password.length<12||!name.trim()))} onClick={accept}>Accept invitation</Button></>}</section></main>;
}
