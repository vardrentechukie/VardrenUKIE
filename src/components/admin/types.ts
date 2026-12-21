export type Company = { id: string; name: string; slug: string; created_at: string; suspended_at: string | null; suspended_reason: string | null; plan: string; members: number; active_members: number; sites: number; incidents: number; messages: number; last_activity: string | null };
export type AuditRow = { id: string; at: string; actor_email: string; action: string; organization_id?: string | null; organization_name: string | null; detail: Record<string, unknown> };
export type SupportRow = { id: string; organization_id: string; created_at: string; redeem_before: string; session_minutes: number; note: string | null; redeemed_at: string | null; session_until: string | null; revoked_at: string | null };
export type TheoState = { dataMode: string; serverReady: boolean; serverReason: string | null; provider: string | null; migrationApplied: boolean; enabledCompanyIds: string[] };
export type Overview = { admin: { email: string; role: string }; companies: Company[]; audit: AuditRow[]; support: SupportRow[]; health: { databaseMs: number; chatSignalConfigured: boolean; platformAdmins: number; serverTime: string }; theo: TheoState };
export type CompanyDetail = { company: Company; modules: { available: { id: string; label: string; description: string }[]; granted: string[]; all: boolean }; audit: AuditRow[]; support: Omit<SupportRow, "organization_id">[]; theoEnabled: boolean; account: CompanyAccount | null; ownerInvite: OwnerInvite | null };
export type CompanyAccount = { registered_name: string; trading_name: string | null; company_number: string | null; address_line1: string; address_line2: string | null; city: string; postcode: string; country: string; phone: string; email: string; website: string | null; contact_name: string; contact_title: string; contact_email: string; contact_phone: string; billing_frequency: string; employee_allowance: number; subscription_starts_on: string; trial_ends_on: string | null; timezone: string; currency: string; jurisdiction: string; account_status: string; owner_activated_at: string | null };
export type OwnerInvite = { id: string; email: string; expires_at: string; accepted_at: string | null; revoked_at: string | null; created_at: string; last_sent_at: string | null; send_count: number; state: "pending" | "expired" | "accepted" | "revoked" };
export type AuditPage = { rows: AuditRow[]; total: number; page: number; pageSize: number };

export const supportStatus = (row: Pick<SupportRow, "redeem_before" | "redeemed_at" | "session_until" | "revoked_at">, now: number) => {
  if (row.revoked_at) return "Revoked" as const;
  if (row.redeemed_at) return (row.session_until && Date.parse(row.session_until) > now ? "In session" : "Ended") as "In session" | "Ended";
  return (Date.parse(row.redeem_before) > now ? "Waiting to be used" : "Expired") as "Waiting to be used" | "Expired";
};
export type AdminUser = { userId: string; email: string; role: "owner" | "support" | "read_only"; enabled: boolean; createdAt: string; addedBy: string | null };
export type AdminUsers = { me: { id: string; role: string }; configuredOwners: number; migrationApplied: boolean; admins: AdminUser[] };
export type SecurityRow = { id: string; name: string; slug: string; suspended_at: string | null; active: number; mfa: number; pin: number; pin_locked: number; signed_in: number };
export type TheoUsageRow = { id: string; name: string; slug: string; enabled: boolean; messages30d: number; tokens30d: number; cost30d: number; people30d: number; tokensToday: number; costToday: number; tokensPerDay: number | null; costMicrosPerDay: number | null };
export type TheoUsage = { usageAvailable: boolean; limitsAvailable: boolean; serverReady: boolean; serverLimits: { tokensPerOrgPerDay: number; costMicrosPerOrgPerDay: number } | null; companies: TheoUsageRow[] };
export type JobInfo = { job: string; label: string; safety: boolean; everySeconds: number; health: "ok" | "late" | "failing" | "never"; lastSuccessAt: string | null; lastFailureAt: string | null; lastError: string | null; lastDurationMs: number | null; runs: number; failures: number };
export type ScheduledJob = { jobname: string; schedule: string; active: boolean; last_run_at: string | null; last_status: string | null; last_message: string | null };
export type JobsData = { migrationApplied: boolean; jobs: JobInfo[]; scheduled: { available: boolean; rows: ScheduledJob[] } };
export type AnnouncementInfo = { id: string; title: string; body: string; severity: "info" | "warning" | "critical"; audience_all: boolean; organization_ids: string[]; starts_at: string; ends_at: string | null; created_at: string; withdrawn_at: string | null; status: "scheduled" | "live" | "ended" | "withdrawn" };
export type AnnouncementsData = { migrationApplied: boolean; announcements: AnnouncementInfo[] };
