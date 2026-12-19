import { costMicros, resolveTheoConfig, theoAvailability, type TheoConfig } from "@/domain/theo/config";
import { theoSystemPrompt } from "@/domain/theo/prompt";
import { cleanText, untrustedResult } from "@/domain/theo/sanitise";
import { HttpError } from "../auth-session";
import { audit, requireCapability, type Context } from "../context";
import type { Db } from "../chat";
import { suiteAction } from "../suite";
import { createGeminiModel, ProviderError, type ModelMessage, type TheoModel } from "./provider";
import { publicAction, type PublicAction } from "./actions";
import { theoSwitchedOn, addMessage, actionsFor, createAction, createConversation, ownConversation, recentMessages, recordToolCall, recordUsage, touchConversation, usageSince } from "./store";
import { declaration, hashArgs, runTool, toolsFor, type Runner, type ToolEnv } from "./tools";

export type TheoEvent =
  | { type: "conversation"; id: string; title: string }
  | { type: "delta"; text: string }
  | { type: "tool"; name: string; label: string; outcome: string }
  | { type: "proposal"; action: PublicAction }
  | { type: "done"; messageId: string; sources: string[] }
  | { type: "error"; message: string };

export type TurnDeps = { switchedOn?: boolean; model?: TheoModel; config?: TheoConfig; run?: Runner; now?: () => Date; signal?: AbortSignal };

const HISTORY_MESSAGES = 16;
const MAX_CALLS_PER_ROUND = 4;
const MAX_PENDING_PER_CONVERSATION = 10;
const labels: Record<string, string> = { get_roster: "Roster", find_cover: "Cover check", find_employee: "Staff directory", get_labour_costs: "Labour cost estimate", get_leave_balance: "Leave balance", propose_shift_assignment: "Proposed shift change", propose_publish_roster: "Proposed roster publication" };

/** Theo's status for this person. Checked on the server; hiding the bubble is not the control. */
export function theoStatusFor(ctx: Context, config: TheoConfig = resolveTheoConfig(), switchedOn = false) {
  requireCapability(ctx, "ai.theo");
  const availability = theoAvailability(config, ctx.organization.id, switchedOn);
  return availability.enabled ? { enabled: true as const, maxInputChars: availability.config.limits.maxInputChars } : { enabled: false as const, reason: availability.reason };
}

async function enforceLimits(db: Db, ctx: Context, config: Extract<TheoConfig, { ready: true }>, now: Date) {
  const day = new Date(now.getTime() - 86_400_000), hour = new Date(now.getTime() - 3_600_000);
  const [org, user, recent] = await Promise.all([usageSince(db, ctx.organization.id, day), usageSince(db, ctx.organization.id, day, ctx.user.id), usageSince(db, ctx.organization.id, hour, ctx.user.id)]);
  const limits = config.limits;
  if (org.capped || user.capped || recent.capped) throw new HttpError(429, "Theo is busy. Try again later.");
  if (recent.messages >= limits.messagesPerUserPerHour) throw new HttpError(429, "You have reached the hourly limit for Theo. Try again later.", { code: "THEO_RATE" });
  if (user.tokens >= limits.tokensPerUserPerDay) throw new HttpError(429, "You have reached your daily limit for Theo.", { code: "THEO_USER_LIMIT" });
  if (org.tokens >= limits.tokensPerOrgPerDay) throw new HttpError(429, "Your organisation has reached its daily limit for Theo.", { code: "THEO_ORG_LIMIT" });
  if (limits.costMicrosPerOrgPerDay > 0 && org.costMicros >= limits.costMicrosPerOrgPerDay) throw new HttpError(429, "Your organisation has reached its daily spending limit for Theo.", { code: "THEO_COST_LIMIT" });
}

/**
 * One conversational turn. Everything the model may do is bounded here: it sees only tools this person may use, each call runs with
 * this person's own permissions, its results are wrapped as untrusted data, and any change it wants becomes a proposal that waits for approval.
 * `emit` receives the streamed events; the function resolves when the turn is finished and saved.
 */
export async function runTurn(ctx: Context, input: { conversationId?: string; message: string }, emit: (event: TheoEvent) => void, deps: TurnDeps = {}) {
  requireCapability(ctx, "ai.theo");
  const config = deps.config ?? resolveTheoConfig();
  const availability = theoAvailability(config, ctx.organization.id, deps.switchedOn ?? (config.ready ? await theoSwitchedOn(ctx.db as unknown as Db, ctx.organization.id) : false));
  if (!availability.enabled) throw new HttpError(503, availability.reason, { code: "THEO_OFF" });
  const ready = availability.config;
  const message = input.message.replace(/\u0000/g, "").trim();
  if (!message) throw new HttpError(400, "Write a message for Theo.");
  if (message.length > ready.limits.maxInputChars) throw new HttpError(400, `Keep your message under ${ready.limits.maxInputChars} characters.`);
  const db = ctx.db as unknown as Db;
  const now = deps.now ?? (() => new Date());
  await enforceLimits(db, ctx, ready, now());

  let conversation = input.conversationId ? await ownConversation(db, ctx.organization.id, ctx.user.id, input.conversationId) : null;
  if (input.conversationId && !conversation) throw new HttpError(404, "Not found.");
  if (!conversation) conversation = await createConversation(db, ctx.organization.id, ctx.user.id, cleanText(message, 60));
  emit({ type: "conversation", id: conversation.id, title: conversation.title });
  const history = await recentMessages(db, ctx.organization.id, conversation.id, HISTORY_MESSAGES);
  await addMessage(db, ctx.organization.id, conversation.id, { role: "user", content: message });

  const contents: ModelMessage[] = [...history.map((row) => ({ role: row.role === "user" ? "user" : "model", parts: [{ text: row.content }] })), { role: "user", parts: [{ text: message }] }];
  const run: Runner = deps.run ?? ((action, args) => suiteAction(ctx, action, args));
  const tools = toolsFor(ctx.capabilities);
  const conversationId = conversation.id;
  const env: ToolEnv = {
    capabilities: ctx.capabilities, run,
    propose: async (proposal) => {
      const pending = (await actionsFor(db, ctx.organization.id, conversationId)).filter((row) => row.status === "pending").length;
      if (pending >= MAX_PENDING_PER_CONVERSATION) throw new Error("There are already too many proposals waiting for approval.");
      const expiresAt = new Date(now().getTime() + ready.actionTtlMinutes * 60_000).toISOString();
      const row = await createAction(db, { organizationId: ctx.organization.id, conversationId, userId: ctx.user.id, tool: proposal.tool, args: proposal.args, argsHash: hashArgs(proposal.args), summary: proposal.summary, preview: proposal.preview, expiresAt });
      await audit(ctx, "Theo proposed a change", "theo_action", row.id, cleanText(proposal.summary, 200));
      emit({ type: "proposal", action: publicAction(row) });
      return { id: row.id, expiresAt };
    },
  };

  const system = theoSystemPrompt({ today: now().toLocaleDateString("en-CA", { timeZone: "Europe/London" }), toolNames: tools.map((spec) => spec.name) });
  const declarations = tools.map(declaration);
  const model = deps.model ?? createGeminiModel(ready);
  const sources = new Set<string>();
  let reply = "", inputTokens = 0, outputTokens = 0, failed: string | null = null, finished = false;

  try {
    for (let round = 0; round < ready.limits.maxToolRounds && !finished; round += 1) {
      let calls: { name: string; args: unknown }[] = [];
      let parts: ModelMessage["parts"] = [];
      for await (const event of model.stream({ system, contents, tools: declarations, maxOutputTokens: ready.limits.maxOutputTokens, signal: deps.signal })) {
        if (event.type === "text") { reply += event.text; emit({ type: "delta", text: event.text }); }
        else { calls = event.calls; parts = event.parts; inputTokens += event.inputTokens; outputTokens += event.outputTokens; }
      }
      if (!calls.length) { finished = true; break; }
      contents.push({ role: "model", parts });
      const responses: NonNullable<ModelMessage["parts"]> = [];
      for (const call of calls.slice(0, MAX_CALLS_PER_ROUND)) {
        const started = Date.now();
        const outcome = await runTool(env, call.name, call.args);
        await recordToolCall(db, { organizationId: ctx.organization.id, conversationId, userId: ctx.user.id, tool: call.name, argsHash: outcome.argsHash, outcome: outcome.outcome, durationMs: Date.now() - started });
        if (outcome.outcome === "ok") sources.add(labels[call.name] ?? call.name);
        emit({ type: "tool", name: call.name, label: labels[call.name] ?? "Records", outcome: outcome.outcome });
        responses.push({ functionResponse: { name: call.name, response: untrustedResult(call.name, outcome.result) as Record<string, unknown> } });
      }
      // Calls beyond the per-round cap are answered with a refusal so the model's turn stays well-formed.
      for (const call of calls.slice(MAX_CALLS_PER_ROUND)) responses.push({ functionResponse: { name: call.name, response: { error: "Too many tool calls at once. Ask for fewer." } } });
      contents.push({ role: "user", parts: responses });
    }
    if (!finished) { const note = "\n\nI could not finish that in one go. Please ask a narrower question."; reply += note; emit({ type: "delta", text: note }); }
  } catch (error) {
    failed = error instanceof ProviderError ? error.message : "Theo could not complete that. Nothing was changed.";
    if (!(error instanceof ProviderError)) console.error("Theo turn failed", error instanceof Error ? error.message : "Unknown error");
  }

  // One usage row per person message, written whether or not the turn succeeded, so limits and cost control see every request.
  await recordUsage(db, { organizationId: ctx.organization.id, userId: ctx.user.id, conversationId, model: ready.model, inputTokens, outputTokens, costMicros: costMicros(ready.limits, inputTokens, outputTokens) });
  if (failed) { emit({ type: "error", message: failed }); return { conversationId, ok: false as const }; }
  const saved = await addMessage(db, ctx.organization.id, conversationId, { role: "assistant", content: reply.trim() || "I have nothing to add.", sources: [...sources], model: ready.model });
  await touchConversation(db, ctx.organization.id, conversationId);
  emit({ type: "done", messageId: saved.id, sources: [...sources] });
  return { conversationId, ok: true as const };
}

export async function conversationView(ctx: Context, id: string) {
  requireCapability(ctx, "ai.theo");
  const db = ctx.db as unknown as Db;
  const conversation = await ownConversation(db, ctx.organization.id, ctx.user.id, id);
  if (!conversation) throw new HttpError(404, "Not found.");
  const [messages, actions] = await Promise.all([recentMessages(db, ctx.organization.id, id, 100), actionsFor(db, ctx.organization.id, id)]);
  return { id: conversation.id, title: conversation.title, messages: messages.map((row) => ({ id: row.id, role: row.role, content: row.content, sources: Array.isArray(row.sources) ? row.sources : [], createdAt: row.created_at })), actions: actions.map(publicAction) };
}
