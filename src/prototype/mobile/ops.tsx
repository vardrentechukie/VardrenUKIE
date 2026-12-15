"use client";
import * as React from "react";
import {
  Check, Clock, ScanLine, CircleCheck, CircleDashed, TriangleAlert, Building2, FileText, Download, Phone, MapPin, KeyRound,
  Timer, HeartHandshake, Users, User, Radio, Plus, Minus, ArrowRightLeft, BookOpenText,
} from "lucide-react";
import { cn } from "@/lib/utils";
import {toCsv} from "@/lib/csv";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Ref, Timestamp } from "@/components/ui/ref";
import { PriorityBadge, StatusDot } from "@/components/ui/status";
import { Textarea } from "@/components/ui/input";
import { Field } from "@/components/ui/field";
import { SearchField } from "@/components/ui/search-field";
import { EmergencyAssist } from "@/components/patterns/emergency-button";
import { EmptyState } from "@/components/patterns/states";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { toast } from "@/components/ui/toast";
import { services, dataSource } from "@/services";
import { templates } from "@/config/forms/templates";
import { appById } from "@/config/catalogue";
import { Messaging } from "../chat/messaging";
import { SignaturePad } from "../forms/widgets";
import { useVardren, D, nextRef } from "../store";
import { Body, ScreenHeader, SectionTitle, Group, KV, ListRow, Chips } from "./kit";
import { LivePatrols, LiveSafety } from "./field";

const nowIso = () => new Date().toISOString();

/* ---------- Tasks ---------- */
export function Tasks() {
  const s = useVardren();
  const [f, setF] = React.useState<"open" | "done">("open");
  const list = s.tasks.filter((t) => (f === "open" ? !t.done : t.done));
  return (
    <>
      <ScreenHeader title="Tasks" subtitle={`${s.tasks.filter((t) => !t.done).length} open · ${s.site.name}`} />
      <Body>
        <Chips value={f} onChange={setF} options={[{ id: "open", label: "Open", count: s.tasks.filter((t) => !t.done).length }, { id: "done", label: "Completed", count: s.tasks.filter((t) => t.done).length }]} />
        <Group>
          {list.map((t) => (
            <div key={t.id} className="flex items-start gap-3 px-3.5 py-3">
              <button aria-label={t.done ? "Reopen task" : "Complete task"} onClick={() => { s.setTasks((x) => x.map((y) => (y.id === t.id ? { ...y, done: !y.done } : y))); s.log(t.done ? "Task reopened" : "Task completed", t.title); if (!t.done) toast({ tone: "success", title: "Task completed", description: t.title }); }}
                className={cn("mt-0.5 grid size-7 shrink-0 place-items-center rounded-full border-2", t.done ? "border-success bg-success text-white" : "border-border-strong")}>
                {t.done && <Check className="size-4" />}
              </button>
              <div className="min-w-0 flex-1">
                <p className={cn("text-sm font-medium", t.done && "text-fg-muted line-through")}>{t.title}</p>
                <p className="mt-0.5 flex flex-wrap items-center gap-2 text-xs text-fg-muted"><Clock className="size-3.5" /> Due <Timestamp iso={t.due} /> · from {t.from}</p>
                {t.action && !t.done && <Button size="sm" className="mt-2" onClick={() => s.nav.push(t.action!.screen, t.action!.params)}>{t.action.label}</Button>}
              </div>
              {t.priority !== "routine" && <PriorityBadge priority={t.priority} />}
            </div>
          ))}
          {list.length === 0 && <p className="p-6 text-center text-sm text-fg-muted">Nothing here.</p>}
        </Group>
      </Body>
    </>
  );
}

/* ---------- Briefings ---------- */
export function Briefings() {
  const s = useVardren();
  const [open, setOpen] = React.useState<string | null>(null);
  const b = s.briefings.find((x) => x.id === open);
  return (
    <>
      <ScreenHeader title="Briefings" subtitle="Mandatory briefings need your acknowledgement" />
      <Body>
        {s.briefings.map((x) => (
          <button key={x.id} onClick={() => { setOpen(x.id); s.setBriefings((bs) => bs.map((y) => (y.id === x.id ? { ...y, read: true } : y))); }}
            className={cn("grid gap-1.5 rounded-lg border bg-surface p-3.5 text-left hover:border-border-strong", !x.read ? "border-primary" : "border-border")}>
            <span className="flex flex-wrap items-center gap-1.5">
              {x.mandatory && <Badge tone="warning">Mandatory</Badge>}
              {x.ack ? <Badge tone="success"><Check /> Acknowledged</Badge> : !x.read ? <Badge tone="info">New</Badge> : null}
              <Timestamp iso={x.at} className="ml-auto" />
            </span>
            <span className="font-semibold">{x.title}</span>
            <span className="line-clamp-2 text-sm text-fg-secondary">{x.body}</span>
            <span className="text-xs text-fg-muted">{x.from}</span>
          </button>
        ))}
      </Body>
      <Dialog open={!!b} onOpenChange={(o) => !o && setOpen(null)}>
        <DialogContent>
          {b && (<>
            <DialogHeader><DialogTitle>{b.title}</DialogTitle><DialogDescription>{b.from} · <Timestamp iso={b.at} withDate /></DialogDescription></DialogHeader>
            <p className="text-sm leading-relaxed">{b.body}</p>
            <DialogFooter>
              {b.mandatory && !b.ack ? (
                <Button block onClick={() => { s.setBriefings((bs) => bs.map((y) => (y.id === b.id ? { ...y, ack: true } : y))); s.log("Briefing acknowledged", b.title); toast({ tone: "success", title: "Acknowledged", description: "Your acknowledgement is recorded with the time." }); setOpen(null); }}>
                  <Check /> I have read and understood
                </Button>
              ) : <Button variant="secondary" block onClick={() => setOpen(null)}>Close</Button>}
            </DialogFooter>
          </>)}
        </DialogContent>
      </Dialog>
    </>
  );
}

/* ---------- Shift handover ---------- */
export function Handover() {
  const s = useVardren();
  const openInc = s.incidents.filter((i) => i.siteId === s.site.id && i.status !== "closed");
  const openTasks = s.tasks.filter((t) => !t.done);
  const [handoverRef] = React.useState(() => nextRef("HND-" + s.site.code));
  const [selectedHandover,setSelectedHandover] = React.useState<string | null>(null);
  const [accepting,setAccepting] = React.useState(false);
  const incoming = s.submissions.filter((item) => item.templateId === "shift-handover" && item.values.siteId === s.site.id && (item.state === "submitted" || item.state === "handed-over"));
  const selected = incoming.find((item) => item.ref === selectedHandover);
  const [notes, setNotes] = React.useState(dataSource === "mock" ? "Lift 3 back in service after engineer visit. Fire door checks on corridor B still outstanding. Unit 14 manager statement not yet taken." : "");
  const [equip, setEquip] = React.useState<string[]>(dataSource === "mock" ? ["Radio R-14", "BWV C-03", "Keys set 2"] : []);
  const [sig, setSig] = React.useState<{ data: string; at: string; by: string } | null>(null);
  const [done, setDone] = React.useState<string | null>(null);
  if (done) return (
    <>
      <ScreenHeader title="Shift handover" />
      <Body><div className="grid justify-items-center gap-3 rounded-lg border border-border bg-surface p-6 text-center"><CircleCheck className="size-10 text-success" /><p className="font-semibold">Handover {s.online ? "submitted" : "saved on this device"}</p><Ref>{done}</Ref><p className="text-sm text-fg-muted">The handover is available in saved forms.</p><Button variant="secondary" onClick={() => s.nav.pop()}>Done</Button></div></Body>
    </>
  );
  return (
    <>
      <ScreenHeader title="Shift handover" subtitle={`${s.site.name} · outgoing ${D.me.name}`} />
      <Body>
        <SectionTitle>Incoming handovers</SectionTitle>
        {incoming.length ? <Group>{incoming.map((item) => <ListRow key={item.ref} title={item.title} meta={<><Ref>{item.ref}</Ref> · <Timestamp iso={item.at} withDate /></>} right={<Badge tone={item.state === "handed-over" ? "success" : "warning"}>{item.state === "handed-over" ? "Accepted" : "Awaiting acceptance"}</Badge>} onClick={() => setSelectedHandover(item.ref)}/>)}</Group> : <p className="text-sm text-fg-muted">No handovers for this site yet.</p>}
        <SectionTitle>Open {s.terms.incidents.toLowerCase()} ({openInc.length})</SectionTitle>
        <Group>{openInc.map((i) => <ListRow key={i.id} title={i.title} meta={<Ref>{i.ref}</Ref>} right={<PriorityBadge priority={i.priority} />} onClick={() => s.nav.push("incident", { id: i.id })} />)}{openInc.length === 0 && <p className="p-4 text-sm text-fg-muted">None open.</p>}</Group>
        <SectionTitle>Outstanding tasks ({openTasks.length})</SectionTitle>
        <Group>{openTasks.map((t) => <ListRow key={t.id} title={t.title} meta={<>Due <Timestamp iso={t.due} /></>} />)}</Group>
        <SectionTitle>Equipment handed over</SectionTitle>
        {dataSource === "api" ? <Field label="Equipment details" hint="Enter each item handed over on a new line."><Textarea value={equip.join("\n")} onChange={(event) => setEquip(event.target.value.split("\n"))}/></Field> : <Group>{["Radio R-14", "BWV C-03", "Keys set 2", "Defibrillator check"].map((e) => (
          <label key={e} className="flex min-h-12 items-center gap-3 px-3.5 text-sm"><input type="checkbox" className="size-5 accent-[var(--primary)]" checked={equip.includes(e)} onChange={() => setEquip((x) => (x.includes(e) ? x.filter((y) => y !== e) : [...x, e]))} />{e}</label>
        ))}</Group>}
        <Field label="Handover notes" hint="Anything the incoming team needs to know."><Textarea rows={4} value={notes} onChange={(e) => setNotes(e.target.value)} /></Field>
        <Field label="Outgoing signature" required><SignaturePad value={sig} onChange={setSig} signer={`${D.me.name} · ${D.me.collar}`} /></Field>
        <Button block size="lg" disabled={!sig} onClick={async () => {
          const ref = handoverRef;
          try {
            s.setSubmissions((items) => [{ id: ref, ref, templateId: "shift-handover", title: `Shift handover from ${D.me.name}`, at: nowIso(), siteId:s.site.id, values: { siteId:s.site.id, outgoingUserId:D.me.id, notes, equip, signature: sig, incidentRefs: openInc.map((i) => i.ref), taskIds: openTasks.map((t) => t.id) }, state: "submitted" }, ...items.filter((item)=>item.ref!==ref)]);
            await s.commit(ref, "Shift handover"); s.log("Handover submitted", ref); setDone(ref);
          } catch (error) { toast({ tone: "critical", title: "Handover not submitted", description: error instanceof Error ? error.message : "Retry sync." }); }
        }}><ArrowRightLeft /> Submit handover</Button>
      </Body>
      <Dialog open={!!selected} onOpenChange={(open)=>{if(!open)setSelectedHandover(null);}}><DialogContent><DialogHeader><DialogTitle>Incoming handover</DialogTitle><DialogDescription>{selected?.ref} · {selected?.title}</DialogDescription></DialogHeader>
        {selected && <div className="grid gap-3 text-sm"><div><b>Notes</b><p className="whitespace-pre-wrap">{String(selected.values.notes || "No notes provided.")}</p></div><div><b>Equipment</b><p className="whitespace-pre-wrap">{Array.isArray(selected.values.equip) ? selected.values.equip.filter(Boolean).join("\n") || "None recorded" : "None recorded"}</p></div><p>{selected.state === "handed-over" ? `Accepted by ${(selected.values.acceptance as {name?:string})?.name ?? "an officer"}.` : "Confirm that you have reviewed this handover."}</p>
          {selected.state === "submitted" && selected.values.outgoingUserId !== D.me.id && <Button loading={accepting} onClick={async()=>{setAccepting(true);try{await s.flushWrites();if(dataSource === "api"){await services.handovers.accept(selected.ref);s.retryRecords();}else{s.setSubmissions((items)=>items.map((item)=>item.ref===selected.ref?{...item,state:"handed-over",values:{...item.values,acceptance:{name:D.me.name,at:nowIso()}}}:item));}setSelectedHandover(null);toast({tone:"success",title:"Handover accepted"});}catch(error){toast({tone:"critical",title:"Handover not accepted",description:error instanceof Error?error.message:"Retry when connected."});}finally{setAccepting(false);}}}>Accept handover</Button>}
          {selected.state === "submitted" && selected.values.outgoingUserId === D.me.id && <p className="text-fg-muted">Another officer must accept your handover.</p>}
        </div>}
      </DialogContent></Dialog>
    </>
  );
}

/* ---------- Patrols ---------- */
export function Patrols() { return dataSource === "api" ? <LivePatrols /> : <DemoPatrols />; }

function DemoPatrols() {
  const s = useVardren();
  const [active, setActive] = React.useState<string | null>(null);
  const [issueFor, setIssueFor] = React.useState<string | null>(null);
  const [issue, setIssue] = React.useState("");
  const p = s.patrols.find((x) => x.id === active);
  const mark = (cpId: string, extra?: { issue?: string }) => {
    s.setPatrols((ps) => ps.map((x) => (x.id !== active ? x : { ...x, checkpoints: x.checkpoints.map((c) => (c.id === cpId ? { ...c, done: nowIso(), ...extra } : c)) })));
  };
  if (p) {
    const done = p.checkpoints.filter((c) => c.done).length;
    const next = p.checkpoints.find((c) => !c.done);
    return (
      <>
        <ScreenHeader title={p.name} subtitle={`${done} of ${p.checkpoints.length} checkpoints · due `} />
        <Body>
          <div className="h-2 overflow-hidden rounded-full bg-neutral-subtle"><div className="h-full bg-primary transition-all" style={{ width: `${(done / p.checkpoints.length) * 100}%` }} /></div>
          {next ? (
            <button onClick={() => { mark(next.id); toast({ tone: "success", title: "Checkpoint recorded", description: `${next.name} at ${new Date().toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" })}${s.online ? "" : " (saved on device)"}` }); }}
              className="grid justify-items-center gap-2 rounded-xl border-2 border-dashed border-primary bg-primary-subtle/40 p-6 text-center">
              <ScanLine className="size-10 text-primary" />
              <span className="text-md font-semibold">Scan {next.name}</span>
              <span className="text-xs text-fg-muted">Tap to simulate NFC or QR scan. Time and location are recorded automatically.</span>
            </button>
          ) : (
            <div className="grid justify-items-center gap-2 rounded-lg border border-border bg-surface p-6 text-center"><CircleCheck className="size-10 text-success" /><p className="font-semibold">Patrol complete</p><Button variant="secondary" onClick={() => { s.log("Patrol completed", p.name); setActive(null); }}>Close patrol</Button></div>
          )}
          <Group>
            {p.checkpoints.map((c) => (
              <div key={c.id} className="flex min-h-14 items-center gap-3 px-3.5 py-2">
                {c.done ? <CircleCheck className={cn("size-5", c.issue ? "text-warning" : "text-success")} /> : <CircleDashed className="size-5 text-fg-muted" />}
                <div className="min-w-0 flex-1"><p className="text-sm font-medium">{c.name}</p>{c.done && <p className="text-xs text-fg-muted">Scanned <Timestamp iso={c.done} />{c.issue && <> · Issue: {c.issue}</>}</p>}</div>
                {!c.done && <Button size="sm" variant="ghost" onClick={() => setIssueFor(c.id)}><TriangleAlert /> Issue</Button>}
              </div>
            ))}
          </Group>
        </Body>
        <Dialog open={!!issueFor} onOpenChange={(o) => !o && setIssueFor(null)}>
          <DialogContent>
            <DialogHeader><DialogTitle>Report a checkpoint issue</DialogTitle><DialogDescription>The checkpoint is marked as visited with an issue. Create a {s.terms.incident.toLowerCase()} if action is needed.</DialogDescription></DialogHeader>
            <Textarea rows={3} value={issue} onChange={(e) => setIssue(e.target.value)} placeholder="e.g. Fire door wedged open" />
            <DialogFooter><Button variant="secondary" onClick={() => setIssueFor(null)}>Cancel</Button><Button disabled={!issue} onClick={() => { mark(issueFor!, { issue }); setIssue(""); setIssueFor(null); toast({ tone: "warning", title: "Issue recorded", description: "Your supervisor has been notified." }); }}>Record issue</Button></DialogFooter>
          </DialogContent>
        </Dialog>
      </>
    );
  }
  return (
    <>
      <ScreenHeader title="Patrols" subtitle={s.site.name} />
      <Body>
        {s.patrols.map((x) => {
          const d = x.checkpoints.filter((c) => c.done).length;
          return (
            <button key={x.id} onClick={() => setActive(x.id)} className="grid gap-2 rounded-lg border border-border bg-surface p-3.5 text-left hover:border-border-strong">
              <span className="flex items-center justify-between"><span className="font-semibold">{x.name}</span><span className="text-xs text-fg-muted">Due <Timestamp iso={x.due} /></span></span>
              <span className="h-1.5 overflow-hidden rounded-full bg-neutral-subtle"><span className="block h-full bg-primary" style={{ width: `${(d / x.checkpoints.length) * 100}%` }} /></span>
              <span className="text-xs text-fg-muted">{d} of {x.checkpoints.length} checkpoints{d > 0 && d < x.checkpoints.length && " · in progress"}</span>
            </button>
          );
        })}
      </Body>
    </>
  );
}

/* ---------- Site information ---------- */
export function SiteInfo() {
  const s = useVardren();
  return (
    <>
      <ScreenHeader title={s.site.name} subtitle={`${s.terms.site} information · ${s.site.client}`} />
      <Body>
        <Group>
          <KV k="Address" v={s.site.address} />
          <KV k="Site code" v={s.site.code} mono />
          <KV k="Client" v={s.site.client} />
          <KV k={s.terms.zone + "s"} v={s.site.zones.join(", ")} />
        </Group>
        <Button variant="secondary" onClick={() => s.nav.push("documents")}><FileText /> Assignment instructions and procedures</Button>
      </Body>
    </>
  );
}

/* The document library lives in ../documents/library. */

/* ---------- Smart forms library ---------- */
export function FormsLibrary() {
  const s = useVardren();
  const [q, setQ] = React.useState("");
  const allowed = templates.filter((t) => { const app = appById(t.id); return (!app || s.apps.some((a) => a.id === app.id)) && t.name.toLowerCase().includes(q.toLowerCase()); });
  const cats = [...new Set(allowed.map((t) => t.category))];
  return (
    <>
      <ScreenHeader title="Smart forms" subtitle={`${allowed.length} forms available to your role`} />
      <Body>
        <SearchField value={q} onValueChange={setQ} placeholder="Search forms" />
        {cats.map((c) => (
          <React.Fragment key={c}>
            <SectionTitle>{c}</SectionTitle>
            <Group>
              {allowed.filter((t) => t.category === c).map((t) => {
                const app = appById(t.id);
                return <ListRow key={t.id} icon={app?.Icon ?? FileText} title={t.name} meta={<>v{t.version}{t.confidential && " · confidential"}{t.approval && t.approval !== "none" && ` · ${t.approval} approval`}</>} onClick={() => s.nav.push("app", { appId: t.id, mode: "new" })} />;
              })}
            </Group>
          </React.Fragment>
        ))}
      </Body>
    </>
  );
}

/* ---------- Officer safety ---------- */
export function Safety() {
  const s = useVardren();
  const [timer, setTimer] = React.useState<number | null>(null);
  const [left, setLeft] = React.useState(0);
  React.useEffect(() => {
    if (timer === null) return;
    const id = setInterval(() => setLeft(Math.max(0, Math.round((timer - Date.now()) / 1000))), 1000);
    return () => clearInterval(id);
  }, [timer]);
  // eslint-disable-next-line react-hooks/purity -- event handler, not render
  const start = (mins: number) => { setTimer(Date.now() + mins * 60000); setLeft(mins * 60); s.log("Lone worker timer started", `${mins} min`); toast({ title: "Lone worker timer started", description: dataSource === "api" ? "This device provides a local reminder. It does not automatically contact control." : `${s.terms.control} is alerted if you don't check in within ${mins} minutes.` }); };
  return (
    <>
      <ScreenHeader title="Officer safety" subtitle="Lone working, welfare and emergency assistance" />
      <Body>
        <EmergencyAssist send={async()=>{if(!s.online)throw new Error("offline");return services.emergency.raiseAlert({officerId:D.me.id,siteId:s.siteId});}}/>
        {dataSource === "api" ? <LiveSafety /> : <>
        <SectionTitle>Lone worker timer</SectionTitle>
        {timer ? (
          <div className="grid gap-3 rounded-lg border border-border bg-surface p-4">
            <div className="flex items-center gap-3"><Timer className="size-8 text-primary" /><div><p className="font-mono text-2xl font-semibold tabular">{String(Math.floor(left / 60)).padStart(2, "0")}:{String(left % 60).padStart(2, "0")}</p><p className="text-xs text-fg-muted">{`until ${s.terms.control.toLowerCase()} is alerted`}</p></div></div>
            <div className="grid grid-cols-2 gap-2"><Button onClick={() => { setTimer(null); toast({ tone: "success", title: "Checked in", description: "Timer stopped. Your check-in is recorded." }); }}><Check /> I&apos;m safe</Button><Button variant="secondary" onClick={() => setTimer((t) => (t ?? Date.now()) + 15 * 60000)}>Extend 15 min</Button></div>
          </div>
        ) : (
          <div className="grid grid-cols-3 gap-2">{[15, 30, 60].map((m) => <Button key={m} variant="secondary" onClick={() => start(m)}>{m} min</Button>)}</div>
        )}
        </>}
        <SectionTitle>Welfare</SectionTitle>
        <Group>
          <ListRow icon={HeartHandshake} title="Welfare check-in" meta="Let your supervisor know how you are" onClick={() => s.nav.push("app", { appId: "welfare-check", mode: "new" })} />
          {dataSource !== "api" && <ListRow icon={Users} title="Request a colleague" meta="Ask for a second officer to attend" onClick={() => toast({ title: "Request sent", description: `${s.terms.control} has been asked to send a colleague.` })} />}
        </Group>
        <p className="text-xs text-fg-muted">{dataSource === "api" ? "Emergency assistance records an alert in Vardren. It does not call emergency services. Use your radio or call 999 if there is immediate danger." : "Prototype: Emergency Assist sends a simulated alert only."}</p>
      </Body>
    </>
  );
}

/* ---------- Communications ---------- */
export function Comms() {
  return <Messaging compact />;
}

export function Chat() {
  const s = useVardren();
  return <Messaging compact initialId={s.screen.params?.id} initialIncident={s.screen.params?.incident} onExit={() => s.nav.pop()} />;
}

/* ---------- Occurrence book / event control log ---------- */
const localDateKey=(date:Date)=>`${date.getFullYear()}-${String(date.getMonth()+1).padStart(2,"0")}-${String(date.getDate()).padStart(2,"0")}`;
export function Occurrence({portal=false}:{portal?:boolean}) {
  const s=useVardren();
  const [text,setText]=React.useState(""),[type,setType]=React.useState("General"),[date,setDate]=React.useState(()=>localDateKey(new Date())),[query,setQuery]=React.useState(""),[typeFilter,setTypeFilter]=React.useState("all"),[busy,setBusy]=React.useState(false);
  const requestId=React.useRef<string | null>(null);
  const entries=s.occurrences.filter((entry)=>(typeFilter==="all"||entry.type===typeFilter)&&(!entry.siteId||entry.siteId===s.siteId)&&(!date||localDateKey(new Date(entry.at))===date)&&`${entry.text} ${entry.by} ${entry.type} ${entry.ref??entry.id}`.toLowerCase().includes(query.trim().toLowerCase())).sort((a,b)=>b.at.localeCompare(a.at));
  const add=async()=>{
    if(!text.trim()||busy)return;
    if(dataSource==="api"&&(!s.online||!s.backendIdentity)){toast({tone:"warning",title:"Connection required",description:"Connect to record a new occurrence."});return;}
    const expected=dataSource==="api"?s.beginOccurrenceRefresh():null;
    if(dataSource==="api"&&!expected){toast({tone:"warning",title:"Occurrence sync needs attention",description:"Resolve pending occurrence entries before adding a new one."});return;}
    const id=requestId.current??crypto.randomUUID();requestId.current=id;setBusy(true);
    try{
      const entry=await services.occurrences.create({requestId:id,siteId:s.siteId,type,text:text.trim()},s.backendIdentity??"");
      if(dataSource==="api"&&expected){
        if(!s.finishOccurrenceRefresh(expected,[...expected.filter((item)=>item.id!==entry.id),entry])){
          const next=s.beginOccurrenceRefresh();if(next){try{const rows=await services.occurrences.recent(s.backendIdentity!);s.finishOccurrenceRefresh(next,rows);}catch{/* The entry is already recorded; the next refresh can retrieve it. */}}
        }
      }else s.setOccurrences((items)=>[...items.filter((item)=>item.id!==entry.id),entry]);
      requestId.current=null;setText("");toast({tone:"success",title:"Occurrence recorded",description:entry.ref??entry.id});
    }catch(error){toast({tone:"critical",title:"Occurrence not confirmed",description:error instanceof Error?error.message:"Retry with the same entry."});}
    finally{setBusy(false);}
  };
  const exportCsv=()=>{
    const rows=[["Reference","Recorded at","Site","Author","Category","Entry"],...entries.map((entry)=>[entry.ref??entry.id,entry.at,entry.siteId?s.site.name:"Unassigned legacy entry",entry.by,entry.type,entry.text])];
    const url=URL.createObjectURL(new Blob([toCsv(rows)],{type:"text/csv;charset=utf-8"}));const link=document.createElement("a");link.href=url;link.download=`occurrences-${s.site.code}-${date||"all"}.csv`;link.click();URL.revokeObjectURL(url);
  };
  return <>
    {portal?<div className="px-4 pt-5"><h1 className="text-2xl font-semibold">Daily occurrence book</h1><p className="text-sm text-fg-muted">{s.site.name} · entries are recorded online and cannot be edited or deleted</p></div>:<ScreenHeader title="Daily occurrence book" subtitle={`${s.site.name} · recorded online`} />}
    <Body>
      <fieldset disabled={busy} className="grid gap-2 rounded-lg border border-border bg-surface p-3">
        <Chips value={type} onChange={(value)=>{setType(value);requestId.current=null;}} options={["General","Shift","Operational","Incident","Health and safety","Visitor"].map((value)=>({id:value,label:value}))}/>
        <Textarea rows={3} maxLength={10000} value={text} onChange={(event)=>{setText(event.target.value);requestId.current=null;}} placeholder="Record what happened" aria-label="Occurrence entry" />
        <Button loading={busy} disabled={!text.trim()||!s.online} onClick={add}><Plus/> Record entry</Button>
        {!s.online&&<p className="text-xs text-warning-text">Connect to record a new entry.</p>}
      </fieldset>
      <div className="grid gap-2 sm:grid-cols-[1fr_1fr_auto]"><Field label="Date"><input className="h-10 rounded-md border border-border bg-surface px-3 text-sm" type="date" value={date} onChange={(event)=>setDate(event.target.value)}/></Field><Field label="Search"><SearchField value={query} onValueChange={setQuery} placeholder="Reference, author or text"/></Field><Button variant="secondary" className="self-end" onClick={exportCsv}><Download/> Export CSV</Button></div>
      <Chips value={typeFilter} onChange={setTypeFilter} options={[{id:"all",label:"All types"},...["General","Shift","Operational","Incident","Health and safety","Visitor"].map((value)=>({id:value,label:value}))]}/>
      <p className="text-xs text-fg-muted">Showing {entries.length} matching entries from the latest 1,000 available to your account. Times use this device’s time zone. Corrections are added as new entries.</p>
      {entries.length?<ol className="grid rounded-lg border border-border bg-surface">{entries.map((entry)=><li key={entry.id} className="grid gap-1 border-b border-border px-3.5 py-3 last:border-0"><div className="flex flex-wrap items-center gap-2 text-xs text-fg-muted"><Timestamp iso={entry.at} withDate/><span>· {entry.by}</span><Badge tone="outline">{entry.type}</Badge>{!entry.siteId&&<Badge tone="warning">Legacy · site unassigned</Badge>}</div><p className="whitespace-pre-wrap text-sm">{entry.text}</p><div className="flex items-center justify-between gap-3"><Ref>{entry.ref??entry.id}</Ref>{entry.siteId===s.siteId&&<Button size="sm" variant="ghost" onClick={()=>{setType("General");setText(`Correction to ${entry.ref??entry.id}: `);requestId.current=null;}}>Add correction</Button>}</div></li>)}</ol>:<p className="text-sm text-fg-muted">No entries match this date and search.</p>}
    </Body>
  </>;
}

/* ---------- Crowd, capacity and zones ---------- */
export function Crowd() {
  const s = useVardren();
  const rva = D.sites.find((x) => x.id === "s-rva")!;
  const [zones, setZones] = React.useState(rva.zones.map((z, i) => ({ z, count: [1820, 2240, 960, 6100, 2900, 1500, 14][i] ?? 500, cap: [2500, 2500, 1500, 7000, 3000, 2500, 30][i] ?? 1000, status: (["ok", "busy", "ok", "busy", "high", "ok", "ok"] as const)[i] ?? "ok" })));
  const total = zones.reduce((a, b) => a + b.count, 0);
  const cap = 15000;
  const pct = Math.round((total / cap) * 100);
  const adj = (i: number, d: number) => setZones((zs) => zs.map((x, j) => (j === i ? { ...x, count: Math.max(0, x.count + d) } : x)));
  return (
    <>
      <ScreenHeader title="Crowd and capacity" subtitle={`${rva.name} · Winter Series night 3`} />
      <Body>
        <div className="grid gap-2 rounded-lg border border-border bg-surface p-4">
          <div className="flex items-end justify-between"><div><p className="text-xs text-fg-muted">Venue occupancy</p><p className="font-mono text-3xl font-semibold tabular">{total.toLocaleString("en-GB")}</p></div><p className="text-sm text-fg-muted">of {cap.toLocaleString("en-GB")} licensed</p></div>
          <div className="h-3 overflow-hidden rounded-full bg-neutral-subtle"><div className={cn("h-full", pct > 95 ? "bg-critical" : pct > 85 ? "bg-warning" : "bg-primary")} style={{ width: `${Math.min(100, pct)}%` }} /></div>
          <p className="text-xs text-fg-muted">{pct}% · ingress paused at Gate B (event control 21:30)</p>
        </div>
        <SectionTitle>{s.terms.zone}s</SectionTitle>
        <Group>
          {zones.map((z, i) => {
            const p = Math.round((z.count / z.cap) * 100);
            return (
              <div key={z.z} className="grid gap-1.5 px-3.5 py-3">
                <div className="flex items-center gap-2"><StatusDot tone={p > 95 ? "critical" : p > 85 ? "warning" : "success"} label={p > 95 ? "At capacity" : p > 85 ? "Busy" : "Normal"} /><span className="flex-1 text-sm font-medium">{z.z}</span>
                  <Button size="icon-sm" variant="ghost" aria-label="Decrease" onClick={() => adj(i, -10)}><Minus /></Button><span className="w-16 text-center font-mono text-sm tabular">{z.count}</span><Button size="icon-sm" variant="ghost" aria-label="Increase" onClick={() => adj(i, 10)}><Plus /></Button></div>
                <div className="h-1.5 overflow-hidden rounded-full bg-neutral-subtle"><div className={cn("h-full", p > 95 ? "bg-critical" : p > 85 ? "bg-warning" : "bg-primary")} style={{ width: `${Math.min(100, p)}%` }} /></div>
              </div>
            );
          })}
        </Group>
        <Button variant="secondary" onClick={() => s.nav.push("app", { appId: "event-safety-report", mode: "new" })}><Users /> Report a crowd concern</Button>
        <Button variant="ghost" onClick={() => s.nav.push("occurrence", { appId: "event-log" })}><BookOpenText /> Event control log</Button>
      </Body>
    </>
  );
}
