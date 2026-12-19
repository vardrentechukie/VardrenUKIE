import type { Db } from "../chat";

/**
 * Persistence for Theo. Every query names the organisation, and conversations are private to the person who started them:
 * not even an administrator in the same company can read someone else's conversation through Theo.
 */
export type ConversationRow = { id: string; organization_id: string; user_id: string; title: string; created_at: string; updated_at: string; archived_at: string | null };
export type MessageRow = { id: string; seq: number; organization_id: string; conversation_id: string; role: "user" | "assistant"; content: string; sources: unknown; model: string | null; created_at: string };
export type ActionStatus = "pending" | "executing" | "executed" | "rejected" | "expired" | "failed";
export type ActionRow = { id: string; organization_id: string; conversation_id: string; proposed_by: string; tool: string; args: Record<string, unknown>; args_hash: string; summary: string; preview: Record<string, unknown>; status: ActionStatus; expires_at: string; decided_by: string | null; decided_at: string | null; result: unknown; failure: string | null; created_at: string };

const must = <T>(result: { data: T | null; error: { message: string } | null }, what: string): T => {
  if (result.error || result.data === null || result.data === undefined) throw new Error(`Theo could not ${what}.`);
  return result.data;
};

/**
 * Whether a platform administrator has switched Theo on for this company (Platform Console). Fails closed: if the setting cannot be
 * read, for instance because the migration has not been applied, Theo stays off. This is only one of two conditions; the server-wide
 * configuration (data mode, provider, confirmed terms) must also allow Theo.
 */
export async function theoSwitchedOn(db: Db, organizationId: string): Promise<boolean> {
  const { data, error } = await db.from("theo_org_settings").select("enabled").eq("organization_id", organizationId).maybeSingle();
  return !error && (data as { enabled: boolean } | null)?.enabled === true;
}

export async function createConversation(db: Db, organizationId: string, userId: string, title: string) {
  const result = await db.from("theo_conversations").insert({ organization_id: organizationId, user_id: userId, title: title.slice(0, 160) || "New conversation" }).select("*").single();
  return must(result as { data: ConversationRow | null; error: { message: string } | null }, "start a conversation");
}

export async function ownConversation(db: Db, organizationId: string, userId: string, id: string) {
  const { data } = await db.from("theo_conversations").select("*").eq("organization_id", organizationId).eq("user_id", userId).eq("id", id).is("archived_at", null).maybeSingle();
  return (data as ConversationRow | null) ?? null;
}

export async function listConversations(db: Db, organizationId: string, userId: string, limit = 30) {
  const { data } = await db.from("theo_conversations").select("id, title, updated_at").eq("organization_id", organizationId).eq("user_id", userId).is("archived_at", null).order("updated_at", { ascending: false }).limit(limit);
  return (data ?? []) as Pick<ConversationRow, "id" | "title" | "updated_at">[];
}

export async function touchConversation(db: Db, organizationId: string, id: string) {
  await db.from("theo_conversations").update({ updated_at: new Date().toISOString() }).eq("organization_id", organizationId).eq("id", id);
}

export async function archiveConversation(db: Db, organizationId: string, userId: string, id: string) {
  const { data } = await db.from("theo_conversations").update({ archived_at: new Date().toISOString() }).eq("organization_id", organizationId).eq("user_id", userId).eq("id", id).select("id");
  return ((data ?? []) as unknown[]).length > 0;
}

export async function addMessage(db: Db, organizationId: string, conversationId: string, message: { role: "user" | "assistant"; content: string; sources?: unknown[]; model?: string }) {
  const result = await db.from("theo_messages").insert({ organization_id: organizationId, conversation_id: conversationId, role: message.role, content: message.content.slice(0, 32000), sources: message.sources ?? [], model: message.model ?? null }).select("*").single();
  return must(result as { data: MessageRow | null; error: { message: string } | null }, "save the message");
}

export async function recentMessages(db: Db, organizationId: string, conversationId: string, limit: number) {
  const { data } = await db.from("theo_messages").select("*").eq("organization_id", organizationId).eq("conversation_id", conversationId).order("seq", { ascending: false }).limit(limit);
  return ((data ?? []) as MessageRow[]).reverse();
}

export async function recordToolCall(db: Db, call: { organizationId: string; conversationId: string; userId: string; tool: string; argsHash: string; outcome: string; durationMs: number }) {
  await db.from("theo_tool_calls").insert({ organization_id: call.organizationId, conversation_id: call.conversationId, user_id: call.userId, tool: call.tool.slice(0, 80), args_hash: call.argsHash, outcome: call.outcome, duration_ms: call.durationMs });
}

export async function createAction(db: Db, action: { organizationId: string; conversationId: string; userId: string; tool: string; args: Record<string, unknown>; argsHash: string; summary: string; preview: Record<string, unknown>; expiresAt: string }) {
  const result = await db.from("theo_actions").insert({ organization_id: action.organizationId, conversation_id: action.conversationId, proposed_by: action.userId, tool: action.tool, args: action.args, args_hash: action.argsHash, summary: action.summary.slice(0, 500), preview: action.preview, status: "pending", expires_at: action.expiresAt }).select("*").single();
  return must(result as { data: ActionRow | null; error: { message: string } | null }, "record the proposal");
}

export async function actionsFor(db: Db, organizationId: string, conversationId: string) {
  const { data } = await db.from("theo_actions").select("*").eq("organization_id", organizationId).eq("conversation_id", conversationId).order("created_at", { ascending: true }).limit(50);
  return (data ?? []) as ActionRow[];
}

export async function loadAction(db: Db, organizationId: string, id: string) {
  const { data } = await db.from("theo_actions").select("*").eq("organization_id", organizationId).eq("id", id).maybeSingle();
  return (data as ActionRow | null) ?? null;
}

/** Claims a pending proposal for execution, exactly once. Returns false if it was no longer pending (someone else got there first). */
export async function claimAction(db: Db, organizationId: string, id: string, userId: string) {
  const { data } = await db.from("theo_actions").update({ status: "executing", decided_by: userId, decided_at: new Date().toISOString() }).eq("organization_id", organizationId).eq("id", id).eq("status", "pending").select("id");
  return ((data ?? []) as unknown[]).length === 1;
}

/** Ends a claimed proposal as executed or failed. */
export async function finishAction(db: Db, organizationId: string, id: string, outcome: { status: "executed" | "failed"; result?: unknown; failure?: string }) {
  await db.from("theo_actions").update({ status: outcome.status, result: outcome.result ?? null, failure: outcome.failure?.slice(0, 500) ?? null }).eq("organization_id", organizationId).eq("id", id).eq("status", "executing");
}

/** Rejects or expires a proposal that is still pending. */
export async function closeAction(db: Db, organizationId: string, id: string, status: "rejected" | "expired", userId: string) {
  const { data } = await db.from("theo_actions").update({ status, decided_by: userId, decided_at: new Date().toISOString() }).eq("organization_id", organizationId).eq("id", id).eq("status", "pending").select("id");
  return ((data ?? []) as unknown[]).length === 1;
}

export type Usage = { messages: number; tokens: number; costMicros: number; capped: boolean };
const USAGE_ROW_CAP = 10_000;

export async function recordUsage(db: Db, usage: { organizationId: string; userId: string; conversationId: string | null; model: string; inputTokens: number; outputTokens: number; costMicros: number }) {
  await db.from("theo_usage").insert({ organization_id: usage.organizationId, user_id: usage.userId, conversation_id: usage.conversationId, model: usage.model, input_tokens: usage.inputTokens, output_tokens: usage.outputTokens, cost_micros: usage.costMicros });
}

/** Totals since a time, for a company or one person in it. If the window holds more rows than the cap, it reports `capped` so the caller fails closed. */
export async function usageSince(db: Db, organizationId: string, since: Date, userId?: string): Promise<Usage> {
  let query = db.from("theo_usage").select("input_tokens, output_tokens, cost_micros").eq("organization_id", organizationId).gte("created_at", since.toISOString()).limit(USAGE_ROW_CAP);
  if (userId) query = query.eq("user_id", userId);
  const { data } = await query;
  const rows = (data ?? []) as { input_tokens: number; output_tokens: number; cost_micros: number | string }[];
  return { messages: rows.length, tokens: rows.reduce((total, row) => total + row.input_tokens + row.output_tokens, 0), costMicros: rows.reduce((total, row) => total + Number(row.cost_micros), 0), capped: rows.length >= USAGE_ROW_CAP };
}
