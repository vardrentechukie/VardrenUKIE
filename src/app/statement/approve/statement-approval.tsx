"use client";
import * as React from "react";
import { Wordmark } from "@/components/brand/wordmark";
import { Button } from "@/components/ui/button";
import { Input, Textarea } from "@/components/ui/input";
import { Field } from "@/components/ui/field";
import { ErrorState, EmptyState } from "@/components/patterns/states";
import { SignaturePad } from "@/prototype/forms/widgets";

type Approval = { status:string; expires:string; text:string; witnessName:string; hash:string };
export function StatementApproval() {
  const [approval,setApproval]=React.useState<Approval>();
  const [error,setError]=React.useState("");
  const [name,setName]=React.useState("");
  const [reason,setReason]=React.useState("");
  const [accepted,setAccepted]=React.useState(false);
  const [signature,setSignature]=React.useState<{data:string;at:string;by:string}|null>(null);
  const [busy,setBusy]=React.useState(false);
  const token=React.useRef("");
  React.useEffect(() => {
    token.current=window.location.hash.slice(1);
    let active=true;
    void fetch("/api/statement-approval",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({action:"view",token:token.current})})
      .then(async(response)=>{const body=await response.json();if(!response.ok)throw new Error(body.error);return body as Approval;})
      .then((value)=>{if(active){setApproval(value);setName(value.witnessName);}})
      .catch((cause)=>{if(active)setError(cause instanceof Error?cause.message:"This link could not be opened.");});
    return()=>{active=false;};
  },[]);
  const respond=async(decision:"approve"|"reject")=>{
    setBusy(true);setError("");
    try{
      const response=await fetch("/api/statement-approval",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({action:"respond",token:token.current,decision,name,signature:signature?.data,reason})});
      const result=await response.json();if(!response.ok)throw new Error(result.error);
      if(!["submitted","returned"].includes(result.state))throw new Error("The server did not confirm your response.");
      setApproval((value)=>value?{...value,status:result.state==="submitted"?"approved":"rejected"}:value);
      window.history.replaceState(null,"",window.location.pathname);
    }catch(cause){setError(cause instanceof Error?cause.message:"Your response was not recorded.");}
    finally{setBusy(false);}
  };
  return <main className="mx-auto grid min-h-dvh max-w-3xl content-start gap-6 px-6 py-10">
    <Wordmark tone="auto" height={32}/>
    <h1 className="text-2xl font-semibold tracking-tight">Review your witness statement</h1>
    {!approval ? error ? <ErrorState title="Statement unavailable" body={error}/> : <EmptyState title="Loading statement…"/> : approval.status!=="pending" ?
      <EmptyState title={approval.status==="approved"?"Your signed response has been recorded":"Your request for correction has been recorded"} body="You can close this page. The officer can see your response in Vardren."/> :
      <>
        <p className="text-sm text-fg-secondary">Read the full statement before responding. Only approve it if it accurately records what you said.</p>
        <article className="whitespace-pre-wrap rounded-[22px] bg-surface-raised shadow-xs p-5 text-base leading-relaxed">{approval.text}</article>
        <Field label="Your full name" required><Input value={name} onChange={(event)=>setName(event.target.value)} autoComplete="name"/></Field>
        <label className="flex items-start gap-3 rounded-md border border-border bg-surface p-3 text-sm"><input type="checkbox" className="mt-1 size-4 accent-primary" checked={accepted} onChange={(event)=>setAccepted(event.target.checked)}/>I have read this statement and confirm that it accurately records what I said.</label>
        <SignaturePad value={signature} onChange={setSignature} signer={name}/>
        <Field label="If the statement needs correction" hint="Explain what the officer should change."><Textarea value={reason} onChange={(event)=>setReason(event.target.value)} maxLength={4000}/></Field>
        {error&&<p role="alert" className="text-sm text-critical-text">{error}</p>}
        <div className="flex flex-wrap gap-3">
          <Button size="lg" loading={busy} disabled={!accepted||!signature||name.trim().length<2} onClick={()=>respond("approve")}>Approve and sign</Button>
          <Button size="lg" variant="secondary" disabled={busy||reason.trim().length<10||name.trim().length<2} onClick={()=>respond("reject")}>Request correction</Button>
        </div>
        <p className="text-xs text-fg-muted">This link expires {new Date(approval.expires).toLocaleString("en-GB")}. Keep it private. Possession of this link permits a response; it is not an independent identity check.</p>
      </>}
  </main>;
}
