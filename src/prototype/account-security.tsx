"use client";
import * as React from "react";
import { authClient } from "@/lib/local-auth/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Field } from "@/components/ui/field";
import { toast } from "@/components/ui/toast";
import { services } from "@/services";
import { describeDevice } from "@/lib/local-auth/device";

type DeviceSession = { token: string; userAgent?: string | null; ipAddress?: string | null; createdAt: string | Date };

/** Where this account is signed in, with a way to end any session. Shows the browser and system, the network address and when it started. */
function SignedInDevices({ currentToken }: { currentToken?: string }) {
  const [rows, setRows] = React.useState<DeviceSession[] | null>(null);
  const [failed, setFailed] = React.useState(false);
  const [ending, setEnding] = React.useState("");
  const load = React.useCallback(async () => {
    const { data, error } = await authClient.listSessions();
    if (error) { setFailed(true); return; }
    setFailed(false);
    setRows((data as DeviceSession[]).slice().sort((a, b) => +new Date(b.createdAt) - +new Date(a.createdAt)));
  }, []);
  // eslint-disable-next-line react-hooks/set-state-in-effect -- loads the list once when the panel opens
  React.useEffect(() => { void load(); }, [load]);
  const end = async (token: string) => {
    setEnding(token);
    const { error } = await authClient.revokeSession({ token });
    setEnding("");
    if (error) { toast({ tone: "critical", title: "Session not ended", description: error.message }); return; }
    toast({ title: "Session ended" });
    await load();
  };
  return (
    <div className="grid gap-2">
      <h3 className="text-sm font-semibold">Where you are signed in</h3>
      {failed ? <p role="alert" className="text-sm text-critical-text">Your sessions could not be loaded.</p> : !rows ? <p className="text-sm text-fg-muted">Loading…</p> : (
        <ul className="grid gap-2">{rows.map((row) => {
          const here = row.token === currentToken;
          return (
            <li key={row.token} className="flex items-center gap-3 rounded-2xl bg-surface-sunken/60 p-3">
              <span className="grid min-w-0 flex-1 gap-0.5">
                <span className="text-sm font-medium">{describeDevice(row.userAgent)}{here ? " (this device)" : ""}</span>
                <span className="text-xs text-fg-muted">{row.ipAddress ? `${row.ipAddress} · ` : ""}Signed in {new Date(row.createdAt).toLocaleString("en-GB", { dateStyle: "medium", timeStyle: "short" })}</span>
              </span>
              {!here && <Button size="sm" variant="secondary" loading={ending === row.token} onClick={() => void end(row.token)}>Sign out</Button>}
            </li>
          );
        })}</ul>)}
    </div>
  );
}

export function AccountSecurity() {
  const {data:session,refetch}=authClient.useSession();
  const [password,setPassword]=React.useState("");
  const [newPassword,setNewPassword]=React.useState("");
  const [setup,setSetup]=React.useState<{key:string;backupCodes:string[]}>();
  const [code,setCode]=React.useState("");
  const [backupCodes,setBackupCodes]=React.useState<string[]>([]);
  const [recoveryCodes,setRecoveryCodes]=React.useState<string[]>([]);
  const [busy,setBusy]=React.useState(false);
  const run=async(action:()=>Promise<void>)=>{
    setBusy(true);
    try{await action();}catch(error){toast({tone:"critical",title:"Security setting not changed",description:error instanceof Error?error.message:"Try again."});}
    finally{setBusy(false);}
  };
  return <section className="grid gap-3 rounded-[22px] bg-surface-raised shadow-xs p-4">
    <h2 className="font-semibold">Account security</h2>
    <p className="text-sm text-fg-secondary">Passwords and revocable sessions are managed by this Vardren server.</p>
    <Field label="Current password"><Input type="password" value={password} onChange={(event)=>setPassword(event.target.value)} autoComplete="current-password"/></Field>
    <Field label="New password" hint="At least 12 characters"><Input type="password" value={newPassword} onChange={(event)=>setNewPassword(event.target.value)} autoComplete="new-password"/></Field>
    <Button variant="secondary" loading={busy} disabled={!password||newPassword.length<12} onClick={()=>run(async()=>{
      const {error}=await authClient.changePassword({currentPassword:password,newPassword,revokeOtherSessions:true});
      if(error)throw new Error(error.message);
      setPassword("");setNewPassword("");toast({tone:"success",title:"Password changed",description:"Other sessions have been revoked."});
    })}>Change password</Button>
    <p className="text-sm font-medium">Authenticator verification: {session?.user.twoFactorEnabled?"enabled":"not enabled"}</p>
    {!session?.user.twoFactorEnabled && !setup && <Button variant="secondary" disabled={!password||busy} onClick={()=>run(async()=>{
      const {data,error}=await authClient.twoFactor.enable({password,method:"totp"});
      if(error||!data)throw new Error(error?.message??"Could not start authenticator setup.");
      if(data.method!=="totp")throw new Error("Authenticator setup did not return a setup key.");
      setSetup({key:new URL(data.totpURI).searchParams.get("secret")??"",backupCodes:data.backupCodes});
    })}>Set up authenticator</Button>}
    {setup && <>
      <Field label="Authenticator setup key" hint="Add this key manually in your authenticator app. Keep it private."><Input readOnly value={setup.key} className="font-mono text-xs" onFocus={(event)=>event.target.select()}/></Field>
      <Field label="Six-digit authenticator code"><Input inputMode="numeric" maxLength={6} value={code} onChange={(event)=>setCode(event.target.value.replace(/\D/g,""))} autoComplete="one-time-code"/></Field>
      <Button disabled={code.length!==6||busy} onClick={()=>run(async()=>{
        const {error}=await authClient.twoFactor.verifyTotp({code,trustDevice:false});
        if(error)throw new Error(error.message);
        setBackupCodes(setup.backupCodes);setSetup(undefined);setCode("");setPassword("");await refetch();
        toast({tone:"success",title:"Authenticator enabled"});
      })}>Verify and enable</Button>
    </>}
    {session?.user.twoFactorEnabled && <Button variant="secondary" disabled={!password||busy} onClick={()=>run(async()=>{
      const {error}=await authClient.twoFactor.disable({password});
      if(error)throw new Error(error.message);
      setPassword("");await refetch();toast({title:"Authenticator disabled"});
    })}>Disable authenticator</Button>}
    {session?.user.twoFactorEnabled && <Button variant="secondary" disabled={!password||busy} onClick={()=>run(async()=>{
      const {data,error}=await authClient.twoFactor.generateBackupCodes({password});
      if(error||!data)throw new Error(error?.message??"Could not replace authenticator backup codes.");
      setBackupCodes(data.backupCodes);setPassword("");
    })}>Replace authenticator backup codes</Button>}
    {backupCodes.length>0 && <div className="grid gap-2 rounded-md border border-border bg-surface-sunken p-3">
      <p className="text-sm font-medium">Save your authenticator backup codes privately.</p>
      {backupCodes.map((value)=><code key={value} className="font-mono text-xs">{value}</code>)}
      <Button size="sm" variant="secondary" onClick={()=>setBackupCodes([])}>I have saved these codes</Button>
    </div>}
    <Button variant="secondary" disabled={!password||busy} onClick={()=>run(async()=>{
      setRecoveryCodes(await services.session.rotateRecoveryCodes(password));
      setPassword("");
    })}>Replace account recovery codes</Button>
    {recoveryCodes.length>0 && <div className="grid gap-2 rounded-md border border-border bg-surface-sunken p-3">
      <p className="text-sm font-medium">Save these new account recovery codes. Your previous codes no longer work.</p>
      {recoveryCodes.map((value)=><code key={value} className="font-mono text-xs">{value}</code>)}
      <Button size="sm" variant="secondary" onClick={()=>setRecoveryCodes([])}>I have saved these codes</Button>
    </div>}
    <SignedInDevices currentToken={session?.session.token} />
    <Button variant="secondary" disabled={busy} onClick={()=>run(async()=>{
      const {error}=await authClient.revokeOtherSessions();
      if(error)throw new Error(error.message);
      toast({title:"Other sessions revoked"});
    })}>Sign out other devices</Button>
  </section>;
}
