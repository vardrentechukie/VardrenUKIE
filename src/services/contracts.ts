/**
 * Service contracts. The UI depends ONLY on these interfaces.
 * - services/mock/data: shared types and empty working lists (no sample data).
 * - services/api/*: server-backed workspace operations.
 * The API is the only data source.
 */
import type { EmergencyAlertReceipt, Officer, Shift, Site } from "@/domain/types";
import type { Evidence } from "./mock/data/ops";
import type { Incident } from "./mock/data/ops";
import type { AdminSnapshot, AdminSettings, WorkspacePreferences } from "@/domain/admin";

export type WorkspaceSession = { officer: Officer; sites: Site[]; organizationName: string; incidents: Incident[]; evidence: Evidence[];preferences?:WorkspacePreferences };
export type SignInResult = WorkspaceSession | { requiresMfa: true };

export type ClientLinkSummary={id:string;label:string;expires:string;revoked:boolean;createdBy:string;createdAt:string};
export interface SessionService {
  currentOfficer(): Promise<Officer>;
  currentSite(): Promise<Site>;
  currentShift(): Promise<Shift>;
  sites(): Promise<Site[]>;
  signIn(input: { email: string; password: string; organizationId?: string;rememberMe?:boolean }): Promise<SignInResult>;
  currentWorkspace(organizationId?: string): Promise<WorkspaceSession>;
  loadOperationalData(): Promise<{ incidents: Incident[]; evidence: Evidence[] }>;
  signUp(input: { email: string; password: string; fullName: string }): Promise<{ needsEmailConfirmation: boolean; recoveryCodes?: string[]; recoveryWarning?: string }>;
  createOrganization(input: { name: string; slug: string }): Promise<string>;
  createSite(input: { name: string; code: string; region?: string; address?: string }): Promise<Site>;
  verifyMfa(input: { factorId: string; code: string }): Promise<void>;
  signOut(): Promise<void>;
  resetPassword(email: string, recovery?: { code: string; password: string }): Promise<void>;
  updatePassword(password: string): Promise<void>;
  rotateRecoveryCodes(password: string): Promise<string[]>;
  /** First sign-in with a temporary password issued by HR: replace it with the person's own. */
  changeTemporaryPassword(input: { currentPassword: string; newPassword: string }): Promise<void>;
}

export class OrganizationSelectionRequired extends Error {
  constructor(public organizations: { id: string; name: string; slug: string }[]) {
    super("Choose the organization you want to work in.");
  }
}

export class SyncConflictError extends Error {
  constructor(public collection: string, public reference: string, public remote: unknown) {
    super("This record changed on the server. Compare both versions in Sync.");
  }
}
/** The person signed in with a temporary password from HR and must choose their own before anything else. */
export class PasswordChangeRequired extends Error {
  constructor(){super("Choose your own password to continue.");}
}
/** The temporary password from HR has run out. HR must issue a new one. */
export class TemporaryPasswordExpired extends Error {
  constructor(message="Your temporary password has expired. Ask HR to issue a new one."){super(message);}
}
export class MfaEnrollmentRequired extends Error {
  constructor(){super("Set up an authenticator before opening this organization.");}
}

export interface EmergencyService {
  /** Resolves only once the server confirms receipt. Rejects if not delivered. */
  raiseAlert(input: { officerId: string; siteId: string; location?: string }): Promise<EmergencyAlertReceipt>;
}

export interface IncidentService {
  recent(): Promise<Incident[]>;
  create(incident: Incident): Promise<Incident>;
}

export interface OperationalStateService {
  loadAll(): Promise<Record<string, unknown[]>>;
  communications(scope:string):Promise<{channels:import("@/services/mock/data/ops").Channel[];messages:import("@/services/mock/data/ops").Message[]}>;
  syncCollection(collection: string, previous: unknown[], next: unknown[], scope?:string): Promise<void>;
}

/**
 * Vardren Evidence: Vardren's own digital evidence store. Originals are hashed on upload and never
 * changed; redaction creates working copies; every action is added to the chain of custody.
 */
export interface EvidenceService {
  redact(ref:string,options:{faces:boolean;plates:boolean;mute:boolean;start:number;end?:number;regions:{x:number;y:number;width:number;height:number}[]}):Promise<Evidence>;
  previewUrl(ref: string): Promise<string>;
  verifyIntegrity(ref: string): Promise<void>;
  recordAction(ref: string, action: string): Promise<void>;
  /** Recent items recorded or uploaded by this officer, plus public uploads for their incidents. */
  recent(input: { owner: string }): Promise<Evidence[]>;
  /** Find one item by its Vardren evidence reference (EVD-…). */
  get(ref: string): Promise<Evidence | null>;
  /** Tag an item to an incident with categories (sets retention). */
  tag(ref: string, input: { incident: string; categories: string[] }): Promise<Evidence>;
  /** Issue a time-limited secure share link to a police officer. */
  share(ref: string, input: { to: string; force: string; policeRef?: string; days: number; download: boolean; approved?: boolean; reviewed?:boolean }): Promise<{ shareId: string; expires: string; url?: string }>;
  approveShare(ref: string, shareId: string,reviewed?:boolean): Promise<{ url?: string }>;
  revokeShare(ref: string, shareId: string): Promise<void>;
  create(input: { file: File; title: string; kind: Evidence["kind"]; siteId: string; incident?: string; categories: string[]; source?:"external-link" }): Promise<Evidence>;
}

export interface VardrenServices {
  admin: {
    get():Promise<AdminSnapshot>;
    save(input:{revision:number;settings:AdminSettings;name:string}):Promise<AdminSnapshot>;
    preferences():Promise<{preferences:WorkspacePreferences;officer:Officer;sites:Site[];organizationName:string}>;
    action<T=unknown>(action:string,input?:unknown):Promise<T>;
  };
  documents: { history(reference:string):Promise<{id:string;archivedAt:string;snapshot:import("@/prototype/documents/templates").OperationalDocument}[]>; fileUrl(reference:string):Promise<{url:string}>; upload(file:File,siteId:string,title:string,sourceRef?:string):Promise<{ref:string}> };
  occurrences: { recent(scope:string):Promise<import("@/services/mock/data/ops").Occurrence[]>; create(input:{requestId:string;siteId:string;type:string;text:string},scope:string):Promise<import("@/services/mock/data/ops").Occurrence> };
  communications: { markRead(channelId:string,through:string,scope:string):Promise<void>; people():Promise<{id:string;name:string;role?:string;siteIds?:string[]}[]>; startDirect(userId:string):Promise<import("@/services/mock/data/ops").Channel>; startGroup(input:{requestId:string;name:string;participants:string[]}):Promise<import("@/services/mock/data/ops").Channel>; uploadFile(file:File,channelId:string,requestId:string,scope:string):Promise<import("@/services/mock/data/ops").Message>; fileUrl(reference:string,purpose?:"download"|"preview"|"thumbnail"):Promise<{url:string}>; issueClientLink(channelId:string,label:string,days:number):Promise<{url:string;expires:string}>; clientLinks(channelId:string):Promise<ClientLinkSummary[]>; revokeClientLink(id:string):Promise<void> };
  handovers: { accept(reference: string): Promise<void> };
  push: { subscribe(subscription: { endpoint: string; keys: { p256dh: string; auth: string } }): Promise<void>; unsubscribe(endpoint: string): Promise<void> };
  references: { allocate(type: string, siteId?: string): Promise<string>; link(from: string, to: string, relation?: string): Promise<void>; links(reference: string): Promise<{ from_reference: string; to_reference: string; relation: string }[]> };
  statements: {
    issueApproval(reference: string, recipient?: { email?: string; name?: string }): Promise<{ url: string; expires: string; emailed?: boolean }>;
    approvalStatus(reference: string): Promise<Record<string, unknown>>;
  };
  session: SessionService;
  emergency: EmergencyService;
  incidents: IncidentService;
  operational: OperationalStateService;
  evidence: EvidenceService;
}
