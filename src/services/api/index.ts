import type { VardrenServices, WorkspaceSession } from "../contracts";
import { requestStepUp } from "@/lib/step-up";
import { OrganizationSelectionRequired, SyncConflictError, MfaEnrollmentRequired, PasswordChangeRequired, TemporaryPasswordExpired } from "../contracts";
import { authClient } from "@/lib/local-auth/client";
import { clearSignedInBrand } from "@/lib/brand-store";
import { companyFromLocation } from "@/domain/tenant-address";
import { directUploadThreshold, stageFile } from "@/lib/staged-upload";

/** Sends a file as multipart when small, or via direct storage upload when too big for a function body. */
async function sendFile(url: string, file: File, metadata: Record<string, unknown>, organizationId: string | undefined, failure: string) {
  let response: Response;
  if (file.size > directUploadThreshold) {
    const staged = await stageFile(file, organizationId);
    response = await fetch(url, { method: "POST", credentials: "same-origin", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ metadata, staged }) });
  } else {
    const form = new FormData();
    form.set("file", file);
    form.set("metadata", JSON.stringify(metadata));
    response = await fetch(url, { method: "POST", credentials: "same-origin", body: form });
  }
  const body = await response.json();
  if (!response.ok) throw new Error(body.error ?? failure);
  return body.result;
}

const selectionKey = "vardren.selected-organization";
const selectedOrganization = () => typeof window === "undefined" ? undefined : sessionStorage.getItem(selectionKey) ?? undefined;

async function rpc<T>(action: string, input: unknown = null, scope?:string, retried = false): Promise<T> {
  const response = await fetch("/api/vardren", {
    method: "POST", credentials: "same-origin", headers: { "Content-Type": "application/json",...((action==="statements.approvalStatus"||action==="communications.snapshot"||action==="occurrences.recent"||action==="communications.markRead"||action==="chat.since"||action==="chat.channels"||action==="chat.read"||action==="chat.topic")?{"x-vardren-background":"1"}:{}) },
    body: JSON.stringify({ action, organizationId: scope?.split("/")[0]??selectedOrganization(), expectedUserId:scope?.split("/")[1], input }),
  });
  const body = await response.json();
  if (!response.ok) {
    if (body.details?.code === "ORGANIZATION_REQUIRED") throw new OrganizationSelectionRequired(body.details.organizations);
    if (body.details?.code === "SYNC_CONFLICT") throw new SyncConflictError(body.details.collection,body.details.reference,body.details.remote);
    if(body.details?.code==="MFA_ENROLLMENT_REQUIRED")throw new MfaEnrollmentRequired();
    if(body.details?.code==="PASSWORD_CHANGE_REQUIRED")throw new PasswordChangeRequired();
    if(body.details?.code==="TEMP_PASSWORD_EXPIRED")throw new TemporaryPasswordExpired(body.error);
    if(body.details?.code==="STEP_UP_REQUIRED"&&!retried&&typeof window!=="undefined"){await requestStepUp();return rpc<T>(action,input,scope,true);}
    if(body.details?.code==="STEP_UP_NO_PIN"&&typeof window!=="undefined")window.dispatchEvent(new Event("vardren:set-pin"));
    if(body.details?.code==="DEVICE_LOCKED"&&typeof window!=="undefined")window.dispatchEvent(new Event("vardren:locked"));
    if(response.status===401&&typeof window!=="undefined")window.dispatchEvent(new Event("vardren:session-expired"));
    throw Object.assign(new Error(body.error ?? "The operation could not be completed."), { details: body.details });
  }
  return body.result as T;
}

/** Secure Access calls (PIN lock/unlock). Exposed separately because they must work while the session is locked. */
export const accessCall = <T,>(action: "access.status" | "access.setPin" | "access.removePin" | "access.lock" | "access.unlock" | "access.stepUp", input: unknown = null) => rpc<T>(action, input);

async function finishSignIn(email: string, organizationId?: string): Promise<WorkspaceSession> {
  const organizations = await rpc<{ id: string; name: string; slug: string }[]>("session.organizations");
  let chosen = organizationId ?? (organizations.length === 1 ? organizations[0].id : undefined);
  // On a company address (/acme) the workspace is that company and nothing else: no picker, and no silent fallback to another company.
  const company = typeof window === "undefined" ? null : companyFromLocation(window.location.pathname, window.location.search);
  if (company && organizations.length) {
    const match = organizations.find((item) => item.slug === company);
    if (!match) throw new Error("This account does not have access to that company.");
    chosen = match.id;
  }
  const raw = localStorage.getItem("vardren.pending-organization-setup");
  if (!organizations.length && raw) {
    let setup: { email: string; name: string; slug: string; siteName: string; siteCode: string };
    try { setup = JSON.parse(raw); } catch { localStorage.removeItem("vardren.pending-organization-setup"); throw new Error("Please start organization setup again."); }
    if (setup.email === email.trim().toLowerCase()) {
      chosen = await rpc<string>("session.createOrganization", { name: setup.name, slug: setup.slug });
      if (sessionStorage.getItem(selectionKey) !== chosen) clearSignedInBrand();
      sessionStorage.setItem(selectionKey, chosen);
      await rpc("session.createSite", { name: setup.siteName, code: setup.siteCode });
      localStorage.removeItem("vardren.pending-organization-setup");
    }
  }
  if (!chosen && organizations.length > 1) throw new OrganizationSelectionRequired(organizations);
  if (chosen) { if (sessionStorage.getItem(selectionKey) !== chosen) clearSignedInBrand(); sessionStorage.setItem(selectionKey, chosen); }
  else sessionStorage.removeItem(selectionKey);
  return rpc<WorkspaceSession>("session.bootstrap");
}

/** Better Auth returns no message when the server itself fails; say so plainly instead of a bare "failed". */
const authErrorMessage = (error: { message?: string; status?: number }, fallback: string) =>
  error.message || (error.status && error.status >= 500 ? `${fallback} The server could not complete the request (error ${error.status}). Please try again shortly; if it keeps happening, your administrator can check the server logs.` : fallback);

export const apiServices: VardrenServices = {
  admin:{
    get:()=>rpc("admin.get"),
    save:(input)=>rpc("admin.save",input),
    preferences:()=>rpc("settings.preferences"),
    action:(action,input=null)=>rpc(action,input),
  },
  session: {
    rotateRecoveryCodes: (password) => rpc("session.rotateRecoveryCodes",{password}),
    async changeTemporaryPassword(input) { await rpc("session.changeTemporaryPassword", input); },
    async signIn({ email, password, organizationId,rememberMe=false }) {
      const { data, error } = await authClient.signIn.email({ email: email.trim(), password, rememberMe });
      if (error) throw new Error(authErrorMessage(error, "Sign-in failed."));
      if (data && "twoFactorRedirect" in data && data.twoFactorRedirect) return { requiresMfa: true };
      return finishSignIn(email, organizationId);
    },
    async currentWorkspace(organizationId) {
      const current = await authClient.getSession();
      if (!current.data) throw new Error("Sign in to Vardren.");
      return finishSignIn(current.data.user.email,organizationId??selectedOrganization());
    },
    async signUp({ email, password, fullName }) {
      const { error } = await authClient.signUp.email({ email: email.trim(), password, name: fullName.trim() });
      if (error) throw new Error(authErrorMessage(error, "Account setup failed."));
      try {
        const recoveryCodes = await rpc<string[]>("session.recoveryCodes");
        return { needsEmailConfirmation: false, recoveryCodes };
      } catch {
        return { needsEmailConfirmation:false, recoveryWarning:"Your account was created. Generate recovery codes from Account security after signing in." };
      }
    },
    async verifyMfa({ code }) {
      const { error } = await authClient.twoFactor.verifyTotp({ code, trustDevice: false });
      if (error) throw new Error(error.message ?? "Verification failed.");
    },
    async signOut() {
      const { error } = await authClient.signOut();
      if (error) throw new Error(error.message ?? "Sign-out failed.");
      sessionStorage.removeItem(selectionKey);
      clearSignedInBrand();
    },
    async resetPassword(email, recovery) {
      if (!recovery) throw new Error("Use one of your saved account recovery codes.");
      await rpc("session.recover", { email, code: recovery.code, password: recovery.password });
    },
    async updatePassword() { throw new Error("Change your password from account security, using your current password."); },
    currentOfficer: () => rpc("session.currentOfficer"),
    currentSite: () => rpc("session.currentSite"),
    currentShift: () => rpc("session.currentShift"),
    sites: () => rpc("session.sites"),
    createOrganization: (input) => rpc("session.createOrganization", input),
    createSite: (input) => rpc("session.createSite", input),
    async loadOperationalData() { const session = await rpc<WorkspaceSession>("session.bootstrap"); return { incidents: session.incidents, evidence: session.evidence }; },
  },
  operational: {
    loadAll: () => rpc("operational.loadAll"),
    communications:(scope)=>rpc("communications.snapshot",null,scope),
    syncCollection: (collection, previous, next,scope) => rpc("operational.syncCollection", { collection, previous, next },scope),
  },
  incidents: { recent: () => rpc("incidents.recent"), create: (incident) => rpc("incidents.create", incident) },
  emergency: { raiseAlert: (input) => rpc("emergency.raiseAlert", input) },
  documents: {
    history:(reference)=>rpc("documents.history",reference),fileUrl:(reference)=>rpc("documents.fileUrl",reference),
    async upload(file,siteId,title,sourceRef){return sendFile("/api/documents/upload",file,{organizationId:selectedOrganization(),siteId,title,sourceRef},selectedOrganization(),"Document upload failed.");},
  },
  occurrences: { recent:(scope)=>rpc("occurrences.recent",null,scope),create:(input,scope)=>rpc("occurrences.create",input,scope) },
  communications: { async markRead(channelId,through,scope){await rpc("communications.markRead",{channelId,through},scope);}, people:()=>rpc("communications.people"), startDirect:(userId)=>rpc("communications.startDirect",userId),startGroup:(input)=>rpc("communications.startGroup",input),fileUrl:(reference,purpose="download")=>rpc("communications.fileUrl",{reference,purpose}),
    async issueClientLink(channelId,label,days){const result=await rpc<{token:string;expires:string}>("clientLinks.issue",{channelId,label,days});return {url:new URL("/client#"+result.token,window.location.origin).toString(),expires:result.expires};},clientLinks:(channelId)=>rpc("clientLinks.list",{channelId}),async revokeClientLink(id){await rpc("clientLinks.revoke",id);},
    async uploadFile(file,channelId,requestId,scope){return sendFile("/api/communications/attachment",file,{organizationId:scope.split("/")[0],expectedUserId:scope.split("/")[1],channelId,requestId},scope.split("/")[0],"File could not be sent.");}
  },
  handovers: { accept: (reference) => rpc("handovers.accept",reference) },
  push: { async subscribe(subscription){await rpc("push.subscribe",subscription);}, async unsubscribe(endpoint){await rpc("push.unsubscribe",{endpoint});} },
  references: { allocate: (type, siteId) => rpc("references.allocate",{type,siteId}), async link(from,to,relation="related"){await rpc("links.add",{from,to,relation});}, links: (reference) => rpc("links.list",{reference}) },
  statements: {
    approvalStatus: (reference) => rpc("statements.approvalStatus", reference),
    async issueApproval(reference, recipient) {
      const result = await rpc<{ token: string; expires: string; emailed?: boolean }>("statements.issueApproval", recipient?.email ? { reference, email: recipient.email, name: recipient.name } : reference);
      return { url: new URL("/statement/approve#" + result.token, window.location.origin).toString(), expires: result.expires, emailed: result.emailed };
    },
  },
  evidence: {
    async redact(ref,options){
      const response=await fetch("/api/evidence/redact",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({ref,options,organizationId:selectedOrganization()})});
      const body=await response.json();
      if(!response.ok)throw new Error(body.error??"Could not create the working copy.");
      return body.result;
    },
    recent: () => rpc("evidence.recent"),
    get: (ref) => rpc("evidence.get", { ref }),
    tag: (ref, input) => rpc("evidence.tag", { ref, ...input }),
    share: (ref, input) => rpc("evidence.share", { ref, ...input }),
    approveShare: (ref, shareId,reviewed) => rpc("evidence.approveShare", { ref, shareId,reviewed }),
    revokeShare: (ref, shareId) => rpc("evidence.revokeShare", { ref, shareId }),
    previewUrl: (ref) => rpc("evidence.previewUrl", { ref }),
    verifyIntegrity: (ref) => rpc("evidence.verifyIntegrity", { ref }),
    recordAction: (ref, action) => rpc("evidence.recordAction", { ref, action }),
    async create({ file, ...metadata }) {
      return sendFile("/api/evidence/upload", file, { ...metadata, organizationId: selectedOrganization() }, selectedOrganization(), "The file could not be saved.");
    },
  },
};

/** Messaging calls. The same permission-checked API the rest of the app uses; polling calls are marked as background so they do not count as activity. */
export const chatCall = <T,>(action: string, input: unknown = null) => rpc<T>(action, input);
export const chatUpload = (file: File, metadata: { channelId: string; requestId: string; visibility?: "internal" | "shared" }, identity: string) =>
  sendFile("/api/chat/attachment", file, { organizationId: identity.split("/")[0], expectedUserId: identity.split("/")[1], ...metadata }, identity.split("/")[0], "File could not be sent.");

/** Logo upload for the Brand & Experience centre. Administrators only; the server checks the image bytes. */
export const brandUpload = (file: File, kind: "logo-light" | "logo-dark" | "icon" | "favicon" | "client-logo") =>
  sendFile("/api/brand/asset", file, { organizationId: selectedOrganization(), kind }, selectedOrganization(), "The logo could not be uploaded.") as Promise<{ id: string; url: string; width: number; height: number }>;
