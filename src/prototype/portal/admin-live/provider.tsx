"use client";
import * as React from "react";
import { services } from "@/services";
import type { AdminSnapshot,AdminSettings } from "@/domain/admin";
import { useVardren } from "../../store";
import { Button } from "@/components/ui/button";
import { ErrorState,EmptyState } from "@/components/patterns/states";
import { toast } from "@/components/ui/toast";

type State={snapshot:AdminSnapshot;update:(change:(settings:AdminSettings)=>AdminSettings)=>void;setName:(value:string)=>void;dirty:boolean};
const Context=React.createContext<State|null>(null);
export function useAdministration(){const value=React.useContext(Context);if(!value)throw new Error("Administration provider missing");return value;}
export function AdminProvider({children}:{children:React.ReactNode}){
  const s=useVardren();
  const [snapshot,setSnapshot]=React.useState<AdminSnapshot>();
  const [error,setError]=React.useState("");
  const [attempt,reload]=React.useReducer((n:number)=>n+1,0);
  const [dirty,setDirty]=React.useState(false);
  const [saving,setSaving]=React.useState(false);
  React.useEffect(()=>{
    let active=true;
    void services.admin.get().then((value)=>{if(active){setSnapshot(value);setDirty(false);setError("");}}).catch((cause)=>{if(active)setError(cause instanceof Error?cause.message:"Administration could not load.");});
    return()=>{active=false;};
  },[attempt]);
  const update=(change:(settings:AdminSettings)=>AdminSettings)=>{setSnapshot((value)=>value?{...value,settings:change(value.settings)}:value);setDirty(true);};
  const setName=(name:string)=>{setSnapshot((value)=>value?{...value,organization:{...value.organization,name}}:value);setDirty(true);};
  if(!snapshot)return error?<ErrorState title="Administration unavailable" body={error} onRetry={reload}/>:<EmptyState title="Loading organisation settings…"/>;
  return <Context.Provider value={{snapshot,update,setName,dirty}}>
    {dirty&&<div className="sticky top-0 z-10 px-4 pt-3 sm:px-6"><div role="region" aria-label="Unsaved changes" className="flex flex-wrap items-center gap-3 rounded-xl bg-surface-raised p-3 shadow-overlay">
      <p className="flex-1 text-sm font-medium">Unsaved changes</p>
      <Button size="sm" variant="secondary" disabled={saving} onClick={()=>{if(window.confirm("Discard unsaved administration changes and reload?"))reload();}}>Discard</Button>
      <Button size="sm" loading={saving} disabled={!dirty} onClick={async()=>{
        setSaving(true);
        try{
          await s.flushWrites();
          const value=await services.admin.save({revision:snapshot.revision,settings:snapshot.settings,name:snapshot.organization.name});
          setSnapshot(value);setDirty(false);await s.refreshPreferences();
          toast({tone:"success",title:"Organisation settings saved",description:"The backend enforces the new settings. Other workspaces receive them on their next sync."});
        }catch(cause){toast({tone:"critical",title:"Settings not saved",description:cause instanceof Error?cause.message:"Retry."});}
        finally{setSaving(false);}
      }}>Save changes</Button>
    </div></div>}
    <fieldset disabled={saving} className="min-w-0 border-0 p-0">{children}</fieldset>
  </Context.Provider>;
}

export function Card({title,sub,children,action}:{title?:string;sub?:string;children:React.ReactNode;action?:React.ReactNode}){
  return <section className="grid gap-3 rounded-xl bg-surface-raised p-4 shadow-xs sm:p-5">{title&&<div className="flex items-start justify-between gap-3"><div><h2 className="text-sm font-semibold">{title}</h2>{sub&&<p className="text-xs text-fg-muted">{sub}</p>}</div>{action}</div>}{children}</section>;
}

export function useAdminResource<T>(action:string){
  const [items,setItems]=React.useState<T[]>([]);
  const [error,setError]=React.useState("");
  const [loading,setLoading]=React.useState(true);
  const [version,reload]=React.useReducer((n:number)=>n+1,0);
  React.useEffect(()=>{let active=true;void services.admin.action<T[]>(action).then((value)=>{if(active){setItems(value);setError("");setLoading(false);}}).catch((cause)=>{if(active){setError(cause instanceof Error?cause.message:"Could not load this list.");setLoading(false);}});return()=>{active=false;};},[action,version]);
  return{items,error,loading,reload};
}

export async function performAdmin(action:string,input:unknown,after:()=>void|Promise<void>,title="Change saved"){
  try{await services.admin.action(action,input);await after();toast({tone:"success",title});return true;}
  catch(error){toast({tone:"critical",title:"Change not saved",description:error instanceof Error?error.message:"Retry."});return false;}
}
