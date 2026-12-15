"use client";
/**
 * Prototype state: session (role, environment, site, connectivity), navigation and a
 * mutable copy of the demo data so prototype records appear throughout the workspace.
 * Supabase mode hydrates and persists operational collections through the service layer.
 */
import type { RegisterRecord } from "@/domain/registers";
import * as React from "react";
import { FileText } from "lucide-react";
import * as D from "@/services/mock/data/ops";
import * as R from "@/services/mock/data/records";
import type { Eprf } from "./medical/medical";
import type { Evidence } from "@/services/mock/data/ops";
import { roleById, type RoleId, type Capability } from "@/config/roles";
import { envById, termsFor, type EnvironmentId, type TermKey } from "@/config/environments";
import { catalogue, type AppDef } from "@/config/catalogue";
import { jurisdictions, type JurisdictionId } from "@/config/jurisdictions";
import { toast } from "@/components/ui/toast";
import { services, dataSource } from "@/services";
import type { WorkspacePreferences } from "@/domain/admin";
import type { OperationalDocument } from "./documents/templates";
import { applyRuntimePreferences } from "./preferences";
import { setBrand, useBrand } from "@/lib/brand-store";
import { chatCall } from "@/services/api";
import type { PublicBrand } from "@/server/brand-types";
import { useOperationalCollection, flushOperationalWrites, persistOperationalWrites, restoreOperationalWrites, usePendingWrites, resolveOperationalConflict } from "./operational-collection";

export type Surface = "hub" | "auth" | "onboarding" | "mobile" | "command" | "portal" | "manage";
export type PortalSection = "Overview" | "Incidents" | "Intelligence" | "Communications" | "Daily occurrence" | "Control" | "Records" | "Insights" | "Codes" | "Administration";
export type Screen = { name: string; params?: Record<string, string> };
export type Submission = { id: string; ref: string; templateId: string; title: string; at: string; values: Record<string, unknown>; state: "draft" | "queued" | "submitted" | "awaiting-approval" | "returned" | "handed-over"; siteId?: string; incidentRef?: string; note?: string };
/** A link from a notebook entry or statement to an item in Vardren Evidence. Incidents link by tagging. */
export type EvidenceLink = { ref: string; recordRef: string; recordType: "Notebook entry" | "Statement"; at: string; by: string; exhibit?: string };
export type SyncItem = { id: string; ref: string; label: string; state: "queued" | "syncing" | "failed" | "conflict" };

const now = () => new Date().toISOString();
let seq = 100;
export const nextRef = (prefix: string) => dataSource === "api" ? `${prefix}-${crypto.randomUUID().slice(0, 12).toUpperCase()}` : `${prefix}-${String(++seq).padStart(4, "0")}`;

function useStoreState() {
  const [surface, setSurface] = React.useState<Surface>(dataSource === "api" ? "auth" : "hub");
  const [recordsReady, setRecordsReady] = React.useState(dataSource !== "api");
  const [loadError, setLoadError] = React.useState<string | null>(null);
  const [loadAttempt, retryLoad] = React.useReducer((n: number) => n + 1, 0);
  const retryRecords=React.useCallback(()=>{setRecordsReady(false);setLoadError(null);retryLoad();},[]);
  const [backendIdentity, setBackendIdentityState] = React.useState<string | null>(null);
  const activeIdentity=React.useRef<string | null>(null);
  const setBackendIdentity=React.useCallback((identity:string | null)=>{activeIdentity.current=identity;setBackendIdentityState(identity);},[]);
  const prepareWorkspace=React.useCallback(()=>{setRecordsReady(false);setLoadError(null);D.channels.splice(0,D.channels.length);},[]);
  const pendingWrites = usePendingWrites();
  const [backendUser, setBackendUser] = React.useState<string | null>(null);
  const [portalSection, setPortalSection] = React.useState<PortalSection>("Overview");
  const [roleId, setAuthenticatedRoleId] = React.useState<RoleId>("security-officer");
  const setRoleId = (value: RoleId) => { if (dataSource === "mock") setAuthenticatedRoleId(value); };
  const [grantedCapabilities, setGrantedCapabilities] = React.useState<string[]>([]);
  const [envId, setEnvIdRaw] = React.useState<EnvironmentId>("retail");
  const [siteId, setSiteId] = React.useState(D.siteForEnv("retail").id);
  const [online, setOnline] = React.useState(true);
  React.useEffect(() => {
    if (dataSource !== "api") return;
    const update = () => setOnline(navigator.onLine);
    queueMicrotask(update);
    window.addEventListener("online", update);
    window.addEventListener("offline", update);
    return () => { window.removeEventListener("online", update); window.removeEventListener("offline", update); };
  }, []);
  const [duty, setDuty] = React.useState<"on-duty" | "on-break" | "off-duty" | "assisting">("on-duty");
  const [locked, setLocked] = React.useState(false);
  const [disabledApps, setDisabledApps] = React.useState<Set<string>>(new Set());
  const [preferences,setPreferences]=React.useState<WorkspacePreferences>();
  const [termOverrides, setTermOverrides] = React.useState<Partial<Record<TermKey, string>>>({});
  const [favourites, setFavourites] = React.useState<string[] | null>(null);
  const [stack, setStack] = React.useState<Screen[]>([{ name: "home" }]);
  const channelEpoch=React.useRef(0),readRequests=React.useRef(new Set<string>());
  const [,refreshChannels]=React.useReducer((value:number)=>value+1,0);
  const addChannel=React.useCallback((channel:typeof D.channels[number])=>{channelEpoch.current++;const index=D.channels.findIndex((item)=>item.id===channel.id);if(index>=0)D.channels[index]=channel;else D.channels.push(channel);refreshChannels();},[]);
  const markChannelRead=React.useCallback(async(channel:typeof D.channels[number])=>{
    if(!backendIdentity||!channel.readThrough||!channel.unread)return;
    const cursor=channel.readThrough,key=channel.id+":"+cursor;if(readRequests.current.has(key))return;readRequests.current.add(key);
    try{await services.communications.markRead(channel.id,cursor,backendIdentity);if(activeIdentity.current!==backendIdentity)return;const current=D.channels.find((item)=>item.id===channel.id);if(current?.readThrough===cursor)addChannel({...current,unread:0});}catch{/* A later refresh retries the read marker. */}finally{readRequests.current.delete(key);}
  },[backendIdentity,addChannel]);
  const applyPreferences=React.useCallback((value:WorkspacePreferences)=>{
    setPreferences(value);setEnvIdRaw(value.environment as EnvironmentId);
    setDisabledApps(new Set([...value.disabledApps,...Object.entries(value.forms).filter(([,form])=>!form.enabled).map(([id])=>id)]));
    setTermOverrides(value.terminology);applyRuntimePreferences(value);
  },[]);
  const refreshPreferences=React.useCallback(async()=>{
    const value=await services.admin.preferences();
    if(dataSource==="api")void chatCall<{slug:string;brand:PublicBrand|null}>("brand.get").then((result)=>setBrand(result.brand,result.slug)).catch(()=>undefined);
    applyPreferences(value.preferences);setGrantedCapabilities(value.officer.capabilities??[]);
    if(value.officer.roleId)setAuthenticatedRoleId(value.officer.roleId);
    D.ORG.name=value.organizationName;
    D.sites.splice(0,D.sites.length,...value.sites.map((site)=>({...site,env:(site.environment??value.preferences.environment) as EnvironmentId,client:site.client??value.organizationName,zones:site.zones?.length?site.zones:["General"],jurisdiction:(site.jurisdiction??"scotland") as JurisdictionId,town:site.region})));
  },[applyPreferences]);
  const publishedBrand=useBrand();
  React.useEffect(()=>{
    // A published brand supplies its own colours (with derived hover and contrast text). The older single accent applies only when there is none.
    if(!preferences||publishedBrand)return;
    document.documentElement.style.setProperty("--primary",preferences.branding.accent);
    return()=>{document.documentElement.style.removeProperty("--primary");};
  },[preferences,publishedBrand]);
  const [jurisdictionBySite, setJurisdictionBySite] = React.useState<Record<string, JurisdictionId>>(() => Object.fromEntries(D.sites.map((x) => [x.id, x.jurisdiction])));
  const [evidence, setEvidence] = React.useState<Evidence[]>(() => dataSource === "api" ? [] : D.evidence.map((x) => ({ ...x, custody: [...x.custody], categories: [...(x.categories ?? [])], shares: [...(x.shares ?? [])] })));
  const [evidenceLinks, setEvidenceLinks, replaceEvidenceLinks] = useOperationalCollection<EvidenceLink>("evidenceLinks", [], dataSource === "api" ? backendIdentity : null);
  /** Append to an item's chain of custody. */
  const custody = (ref: string, action: string, who = D.me.name) => {
    if (dataSource === "api") void services.evidence.recordAction(ref, action).catch((error) => toast({ tone: "critical", title: "Custody event not saved", description: error instanceof Error ? error.message : "Try again." }));
    setEvidence((xs) => xs.map((x) => (x.ref === ref ? { ...x, custody: [...x.custody, { at: now(), who, action }] } : x)));
  };
  // Vardren Records (people, vehicles, locations, organisations, property), problems and supervisor reviews
  const [records, setRecords, replaceRecords] = useOperationalCollection<R.MasterRecord>("records", R.records.map((r) => ({ ...r, flags: [...r.flags], involvements: [...r.involvements], associates: [...r.associates], property: r.property && { ...r.property, txns: [...r.property.txns] } })), dataSource === "api" ? backendIdentity : null);
  const [problems, setProblems, replaceProblems] = useOperationalCollection("problems", R.problems, dataSource === "api" ? backendIdentity : null);
  const [reviews, setReviews, replaceReviews] = useOperationalCollection("reviews", R.reviews, dataSource === "api" ? backendIdentity : null);
  const recordBy = (ref: string) => records.find((r) => r.ref === ref);
  /** Records involved in an event, with their role. */
  const involvedIn = (eventRef: string) => records.filter((r) => !r.mergedInto).flatMap((r) => r.involvements.filter((i) => i.recordRef === eventRef).map((i) => ({ record: r, role: i.role })));
  const [lastSync, setLastSync] = React.useState("14:31");
  const [justified, setJustified] = React.useState<Set<string>>(new Set());

  // Data
  const [incidents, setIncidents, replaceIncidents] = useOperationalCollection("incidents", D.incidents, dataSource === "api" ? backendIdentity : null);
  const [notebook, setNotebook, replaceNotebook] = useOperationalCollection("notebook", D.notebook, dataSource === "api" ? backendIdentity : null);
  const [tasks, setTasks, replaceTasks] = useOperationalCollection("tasks", D.tasks, dataSource === "api" ? backendIdentity : null);
  const [briefings, setBriefings, replaceBriefings] = useOperationalCollection("briefings", D.briefings, dataSource === "api" ? backendIdentity : null);
  const [patrols, setPatrols, replacePatrols] = useOperationalCollection("patrols", D.patrols, dataSource === "api" ? backendIdentity : null);
  const [occurrences, setOccurrences, replaceOccurrences, beginOccurrenceRefresh, finishOccurrenceRefresh] = useOperationalCollection("occurrences", D.occurrences, dataSource === "api" ? backendIdentity : null);
  const [messages, setMessages, replaceMessages, beginMessageRefresh, finishMessageRefresh] = useOperationalCollection("messages", D.messages, dataSource === "api" ? backendIdentity : null);
  const [clinicalReports, setClinicalReports, replaceClinicalReports] = useOperationalCollection<{ id: string; ref: string; report: Eprf }>("clinicalReports", [], dataSource === "api" ? backendIdentity : null);
  const [medical, setMedical, replaceMedical] = useOperationalCollection("medical", D.medical, dataSource === "api" ? backendIdentity : null);
  const [staff, setStaff, replaceStaff] = useOperationalCollection("staff", D.staff, dataSource === "api" ? backendIdentity : null);
  const [documents, setDocuments, replaceDocuments] = useOperationalCollection<OperationalDocument>("documents", D.documents.map((item) => ({id:item.id,ref:item.id,title:item.title,kind:item.kind,content:"",status:"published" as const,siteId:item.site === "all" ? undefined : item.site,templateId:"blank",updatedAt:item.updated,updatedBy:""})), dataSource === "api" ? backendIdentity : null);
  const [registers, setRegisters, replaceRegisters] = useOperationalCollection<RegisterRecord>("registers", [], dataSource === "api" ? backendIdentity : null);
  const [intel, setIntel, replaceIntel] = useOperationalCollection("intel", D.intel, dataSource === "api" ? backendIdentity : null);
  const [notifications, setNotifications, replaceNotifications] = useOperationalCollection("notifications", D.notifications, dataSource === "api" ? backendIdentity : null);
  const [audit, setAudit] = React.useState(dataSource === "api" ? [] : D.audit);
  const [submissions, setSubmissions, replaceSubmissions] = useOperationalCollection<Submission>("submissions", [
    { id: "sub1", ref: "PI-RVA-0019", templateId: "physical-intervention", title: "Physical intervention report", at: "2026-12-05T21:58:00Z", values: {}, state: "submitted", incidentRef: "INC-RVA-2026-00412" },
    { id: "sub2", ref: "VIS-HPO-0311", templateId: "visitors", title: "Visitor sign-in: BrightCo contractors", at: "2026-12-05T08:02:00Z", values: {}, state: "submitted" },
    { id: "sub3", ref: "HAZ-QGT-0040", templateId: "hazard", title: "Hazard: loose floor tile, food court", at: "2026-12-05T11:30:00Z", values: {}, state: "submitted" },
    // This shift's unfinished and waiting documents (Shift folder)
    { id: "sub4", ref: "HAZ-QGT-0041", templateId: "hazard", title: "Hazard: wet floor, east mall toilets", at: "2026-12-05T13:20:00Z", values: {}, state: "draft", note: "Started 13:20. Location and photograph still needed." },
    { id: "sub5", ref: "INC-QGT-2026-04701", templateId: "incident", title: "Theft report: Unit 9 (phone accessories)", at: "2026-12-05T09:40:00Z", values: {}, state: "returned", note: "Returned by P. Sandhu at 14:58: add the property value and the CCTV reference." },
    { id: "sub6", ref: "STM-QGT-0219", templateId: "witness-statement", title: "Statement of Bilal AHMED (by telephone)", at: "2026-12-05T12:05:00Z", values: {}, state: "awaiting-approval", incidentRef: "INC-QGT-2026-04821", note: "Approval link sent to the witness by email at 12:31. They can sign or reject it." },
  ], dataSource === "api" ? backendIdentity : null);
  const [sync, setSync, replaceSync] = useOperationalCollection<SyncItem>("sync", [
    { id: "q1", ref: "NB-4417-0097", label: "Notebook entry", state: "queued" },
    { id: "q2", ref: "STM-QGT-0221", label: "Witness statement draft", state: "conflict" },
  ], dataSource === "api" ? backendIdentity : null);

  React.useEffect(() => {
    if (dataSource !== "api" || !backendUser) return;
    let current = true;
    void services.operational.loadAll().then(async (collections) => {
      if (!current) return;
      replaceEvidenceLinks((collections.evidenceLinks ?? []) as EvidenceLink[]);
      replaceRecords((collections.records ?? []) as R.MasterRecord[]);
      R.records.splice(0, R.records.length, ...(collections.records ?? []) as R.MasterRecord[]);
      replaceProblems((collections.problems ?? []) as R.Problem[]);
      replaceReviews((collections.reviews ?? []) as R.Review[]);
      replaceNotebook((collections.notebook ?? []) as typeof D.notebook);
      replaceTasks((collections.tasks ?? []) as typeof D.tasks);
      replaceBriefings((collections.briefings ?? []) as typeof D.briefings);
      replacePatrols((collections.patrols ?? []) as typeof D.patrols);
      replaceOccurrences((collections.occurrences ?? []) as typeof D.occurrences);
      replaceMessages(((collections.messages ?? []) as typeof D.messages).slice().sort((a,b)=>a.at.localeCompare(b.at)));
      replaceMedical((collections.medical ?? []) as typeof D.medical);
      replaceClinicalReports((collections.clinicalReports ?? []) as { id: string; ref: string; report: Eprf }[]);
      replaceStaff((collections.staff ?? []) as typeof D.staff);
      replaceNotifications((collections.notifications ?? []) as typeof D.notifications);
      replaceSubmissions((collections.submissions ?? []) as Submission[]);
      replaceSync((collections.sync ?? []) as SyncItem[]);
      D.notebook.splice(0, D.notebook.length, ...(collections.notebook ?? []) as typeof D.notebook);
      D.tasks.splice(0, D.tasks.length, ...(collections.tasks ?? []) as typeof D.tasks);
      D.briefings.splice(0, D.briefings.length, ...(collections.briefings ?? []) as typeof D.briefings);
      D.patrols.splice(0, D.patrols.length, ...(collections.patrols ?? []) as typeof D.patrols);
      D.occurrences.splice(0, D.occurrences.length, ...(collections.occurrences ?? []) as typeof D.occurrences);
      D.messages.splice(0, D.messages.length, ...(collections.messages ?? []) as typeof D.messages);
      D.medical.splice(0, D.medical.length, ...(collections.medical ?? []) as typeof D.medical);
      D.staff.splice(0, D.staff.length, ...(collections.staff ?? []) as typeof D.staff);
      D.notifications.splice(0, D.notifications.length, ...(collections.notifications ?? []) as typeof D.notifications);
      D.persons.splice(0, D.persons.length, ...(collections.persons ?? []) as typeof D.persons);
      D.vehicles.splice(0, D.vehicles.length, ...(collections.vehicles ?? []) as typeof D.vehicles);
      replaceIntel((collections.intel ?? []) as typeof D.intel);
      replaceRegisters((collections.registers ?? []) as RegisterRecord[]);
      D.exclusions.splice(0, D.exclusions.length, ...(collections.exclusions ?? []) as typeof D.exclusions);
      replaceDocuments((collections.documents ?? []) as OperationalDocument[]);
      D.channels.splice(0, D.channels.length, ...(collections.channels ?? []) as typeof D.channels);
      await restoreOperationalWrites();
      if (!current) return;
      setRecordsReady(true);
      setLoadError(null);
    }).catch((error) => { if (current) setLoadError(error instanceof Error ? error.message : "Reconnect and try again."); });
    return () => { current = false; };
  }, [backendUser, backendIdentity, loadAttempt, replaceDocuments, replaceClinicalReports, replaceBriefings, replaceEvidenceLinks, replaceMedical, replaceMessages, replaceNotebook, replaceNotifications, replaceIntel, replaceRegisters, replaceOccurrences, replacePatrols, replaceProblems, replaceRecords, replaceReviews, replaceStaff, replaceSubmissions, replaceSync, replaceTasks]);

  /* Messaging refreshes itself (src/prototype/chat), so the old 20 second message poll is gone. */

  React.useEffect(()=>{
    const screenName=stack[stack.length-1]?.name;
    const active=(surface==="mobile"&&screenName==="occurrence")||(surface==="portal"&&portalSection==="Daily occurrence");
    if(dataSource!=="api"||!backendIdentity||!backendUser||!recordsReady||!online||!active)return;
    let cancelled=false,running=false;
    const refresh=async()=>{
      if(cancelled||running||document.hidden)return;
      const expected=beginOccurrenceRefresh();if(!expected)return;
      running=true;try{const rows=await services.occurrences.recent(backendIdentity);if(!cancelled)finishOccurrenceRefresh(expected,rows);}catch{/* Keep existing entries visible on a failed refresh. */}finally{running=false;}
    };
    void refresh();const timer=window.setInterval(()=>void refresh(),20000);
    return()=>{cancelled=true;window.clearInterval(timer);};
  },[backendIdentity,backendUser,recordsReady,online,surface,portalSection,stack,loadAttempt,beginOccurrenceRefresh,finishOccurrenceRefresh]);

  const role = roleById(roleId);
  const env = envById(envId);
  const terms = termsFor(env, termOverrides);
  const site = D.sites.find((s) => s.id === siteId) ?? D.sites[0] ?? D.emptySite;
  const jurisdictionFor = (siteId: string) => jurisdictions[jurisdictionBySite[siteId] ?? "scotland"];
  const jurisdiction = jurisdictionFor(siteId);
  const can = React.useCallback((c?: Capability) => !c || (dataSource === "api"
    ? grantedCapabilities.includes(c)
    : role.caps.includes(c)), [role, roleId, grantedCapabilities]);

  const setEnvId = (e: EnvironmentId) => { setEnvIdRaw(e); setSiteId(D.siteForEnv(e).id); };

  /** Apps the current user can see: enabled for the org AND permitted by capability. */
  const availableApps: AppDef[] = [...catalogue, ...(preferences?.customForms ?? []).map((form): AppDef => ({id:form.id,name:form.name,group:"core",Icon:FileText,requires:"ops.core",screen:`form:${form.id}`,confidential:form.confidential}))];
  const specialistIds=new Set(["medical","eprf","observations","medical-handover","patient-refusal"]);
  const apps: AppDef[] = availableApps.filter((a) => !disabledApps.has(a.id) && can(a.requires) && (dataSource!=="api"||preferences?.showSpecialistApps||!(a.group==="events"||specialistIds.has(a.id))));
  const hiddenCount = catalogue.filter((a) => !disabledApps.has(a.id)).length - apps.length;
  const defaultFavs = React.useMemo(() => {
    const prefs: Record<string, string[]> = {
      medical: ["medical", "eprf", "first-aid", "medical-handover", "notebook", "incidents", "welfare-check", "safeguarding", "comms", "briefings", "tasks", "officer-safety"],
      events: ["notebook", "event-incidents", "event-log", "crowd", "medical-coordination", "accreditation", "event-briefings", "comms", "tasks", "welfare-check", "lost-found", "officer-safety"],
      security: ["occurrence-book", "comms", "incidents", "notebook", "tasks", "patrols", "briefings", "records", "intel", "persons", "vehicles", "exclusions", "evidence", "witness-statement", "documents", "officer-safety"],
    };
    const key = role.caps.includes("medical.clinical") ? "medical" : env.id === "events" ? "events" : "security";
    const ids = prefs[key].filter((id) => apps.some((a) => a.id === id));
    for (const a of apps) if (ids.length < 16 && !ids.includes(a.id)) ids.push(a.id);
    return ids.slice(0, 16);
  }, [apps, role, env]);
  const favs = (favourites ?? defaultFavs).filter((id) => apps.some((a) => a.id === id));

  const log = (action: string, record: string, reason?: string) => setAudit((a) => [{ at: now(), who: D.me.name, action, record, reason }, ...a]);

  /** Queue or "send" a record depending on connectivity. Never claims delivery when offline. */
  const commit = async (ref: string, label: string) => {
    if (dataSource === "api") {
      if (!online) {
        await persistOperationalWrites();
        toast({ tone: "warning", title: "Saved on this device", description: ref + " is queued and has not been received by Vardren." });
        return "queued" as const;
      }
      await flushOperationalWrites();
      toast({ tone: "success", title: `${label} submitted`, description: `${ref} received by Vardren.` });
      return "submitted" as const;
    }
    if (online) {
      toast({ tone: "success", title: `${label} submitted`, description: `${ref} received by Vardren.` });
      return "submitted" as const;
    }
    setSync((s) => [{ id: ref, ref, label, state: "queued" }, ...s]);
    toast({ tone: "warning", title: "Saved on this device", description: `${ref} will submit when you reconnect. It has not been received yet.` });
    return "queued" as const;
  };

  const flushSync = async () => {
    if (dataSource === "api") {
      try {
        if (!online) throw new Error("Reconnect before syncing.");
        await flushOperationalWrites();
        await refreshPreferences();
        setLastSync(new Date().toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" }));
        toast({ tone: "success", title: "Synced", description: "The server has acknowledged all pending changes." });
      } catch (error) { toast({ tone: "critical", title: "Sync failed", description: error instanceof Error ? error.message : "Changes remain in this session." }); }
      return;
    }
    if (!online) { toast({ tone: "warning", title: "Still offline", description: "Items remain saved on this device." }); return; }
    setSync((s) => s.map((x) => (x.state === "conflict" ? x : { ...x, state: "syncing" as const })));
    setTimeout(() => {
      setSync((s) => s.filter((x) => x.state === "conflict"));
      setNotebook((n) => n.map((e) => (e.sync === "queued" ? { ...e, sync: "synced" } : e)));
      setSubmissions((xs) => xs.map((x) => (x.state === "queued" ? { ...x, state: "submitted" } : x)));
      setIncidents((xs) => xs.map((x) => (x.sync === "queued" ? { ...x, sync: "synced" } : x)));
      setLastSync(new Date().toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" }));
      toast({ tone: "success", title: "Synced", description: "Queued records were received by Vardren." });
    }, 1200);
  };

  /** Documents from this shift that still need the officer (drafts and returned forms). */
  const unfinished = submissions.filter((x) => x.state === "draft" || x.state === "returned");
  const notify = (title: string, body: string, tone: "info" | "warning" = "info") => setNotifications((n) => [{ id: `nt-${Date.now()}`, at: now(), title, body, tone, read: false }, ...n]);

  const nav = {
    push: (name: string, params?: Record<string, string>) => setStack((s) => [...s, { name, params }]),
    pop: () => setStack((s) => (s.length > 1 ? s.slice(0, -1) : s)),
    reset: (name: string, params?: Record<string, string>) => setStack([{ name, params }]),
    replace: (name: string, params?: Record<string, string>) => setStack((s) => [...s.slice(0, -1), { name, params }]),
  };
  const openApp = (app: AppDef) => {
    if (app.screen.startsWith("form:")) nav.push("app", { appId: app.id });
    else nav.push(app.screen, { appId: app.id });
  };

  return {
    backendIdentity, recordsReady, loadError, retryRecords, prepareWorkspace, flushWrites: flushOperationalWrites, setGrantedCapabilities, setAuthenticatedRoleId, setBackendIdentity,
    preferences,applyPreferences,refreshPreferences,
    pendingWrites, resolveConflict: resolveOperationalConflict,
    surface, setSurface, backendUser, setBackendUser, portalSection, setPortalSection, roleId, setRoleId, role, envId, setEnvId, env, terms, siteId, setSiteId, site, online, setOnline, duty, setDuty, locked, setLocked,
    disabledApps, setDisabledApps, termOverrides, setTermOverrides, favs, setFavourites, apps, hiddenCount, can, justified, setJustified, jurisdictionBySite, setJurisdictionBySite, jurisdictionFor, jurisdiction,
    stack, screen: stack[stack.length - 1], nav, openApp, addChannel, markChannelRead,
    incidents, setIncidents, replaceIncidents, registers, setRegisters, intel, setIntel, notebook, setNotebook, tasks, setTasks, briefings, setBriefings, patrols, setPatrols, occurrences, setOccurrences, beginOccurrenceRefresh, finishOccurrenceRefresh,
    clinicalReports, setClinicalReports, messages, setMessages, beginMessageRefresh, finishMessageRefresh, medical, setMedical, staff, setStaff, notifications, setNotifications, audit, setAudit, log, submissions, setSubmissions,
    sync: dataSource === "api" ? pendingWrites.map((item) => ({ id: item.collection, ref: item.conflicts[0]?.reference ?? item.collection, label: item.collection, state: item.state === "saving" ? "syncing" as const : item.state === "conflict" ? "conflict" as const : item.state === "failed" ? "failed" as const : "queued" as const })) : sync, setSync, commit, flushSync, lastSync, unfinished, notify, evidence, setEvidence, evidenceLinks, setEvidenceLinks, custody,
    documents, setDocuments, records, setRecords, recordBy, involvedIn, problems, setProblems, reviews, setReviews,
  };
}

export type Store = ReturnType<typeof useStoreState>;
const Ctx = React.createContext<Store | null>(null);
export function VardrenStore({ children }: { children: React.ReactNode }) {
  const s = useStoreState();
  return <Ctx.Provider value={s}>{children}</Ctx.Provider>;
}
export function useVardren() {
  const c = React.useContext(Ctx);
  if (!c) throw new Error("useVardren outside VardrenStore");
  return c;
}
export { D, R };
