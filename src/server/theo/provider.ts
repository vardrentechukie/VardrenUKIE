import "server-only";
import Cerebras from "@cerebras/cerebras_cloud_sdk";
import type { TheoConfig } from "@/domain/theo/config";

/**
 * The model provider boundary. The engine only knows the neutral types below, so a provider can be replaced by writing one more
 * adapter that returns a TheoModel; nothing else in Theo changes. Today the only adapter is Cerebras (official SDK, chat completions).
 * No search, file, caching or other provider-side features are used. The API key is read from the server environment and never leaves it.
 */
export type ModelCall = { id: string; name: string; args: unknown };
export type ModelMessage =
  | { role: "user"; content: string }
  | { role: "assistant"; content: string; calls?: ModelCall[] }
  | { role: "tool"; callId: string; name: string; content: string };
export type ModelRequest = {
  system: string;
  contents: ModelMessage[];
  tools: { name: string; description: string; parametersJsonSchema: unknown }[];
  maxOutputTokens: number;
  signal?: AbortSignal;
};
export type ModelEvent =
  | { type: "text"; text: string }
  | { type: "done"; calls: ModelCall[]; inputTokens: number; outputTokens: number };
export interface TheoModel { stream(request: ModelRequest): AsyncGenerator<ModelEvent>; }

export class ProviderError extends Error {
  constructor(readonly kind: "unavailable" | "rejected" | "misconfigured", message: string) { super(message); }
}

type Ready = Extract<TheoConfig, { ready: true }>;
/** The part of the SDK client used here, so tests can supply a stand-in. */
export type CerebrasLike = { chat: { completions: { create(body: Record<string, unknown>, options?: { signal?: AbortSignal }): Promise<AsyncIterable<CerebrasChunk>> } } };
export type CerebrasChunk = {
  choices?: { delta?: { content?: string | null; reasoning?: string | null; tool_calls?: { index?: number | null; id?: string | null; function?: { name?: string | null; arguments?: string | null } }[] | null } | null; finish_reason?: string | null }[];
  usage?: { prompt_tokens?: number; completion_tokens?: number } | null;
};

const CEREBRAS_BASE_URL = "https://api.cerebras.ai"; // fixed on purpose: an environment variable must not redirect company data elsewhere.

function client(env: Record<string, string | undefined>): CerebrasLike {
  const apiKey = env.CEREBRAS_API_KEY;
  if (!apiKey) throw new ProviderError("misconfigured", "Theo is not configured correctly.");
  return new Cerebras({ apiKey, baseURL: CEREBRAS_BASE_URL, timeout: 60_000, maxRetries: 1 }) as unknown as CerebrasLike;
}

function toWire(request: ModelRequest) {
  const messages: Record<string, unknown>[] = [{ role: "system", content: request.system }];
  for (const message of request.contents) {
    if (message.role === "user") messages.push({ role: "user", content: message.content });
    else if (message.role === "tool") messages.push({ role: "tool", tool_call_id: message.callId, name: message.name, content: message.content });
    else messages.push({ role: "assistant", content: message.content, ...(message.calls?.length ? { tool_calls: message.calls.map((call) => ({ id: call.id, type: "function", function: { name: call.name, arguments: JSON.stringify(call.args ?? {}) } })) } : {}) });
  }
  return messages;
}

export function createCerebrasModel(config: Ready, env: Record<string, string | undefined> = process.env, injected?: CerebrasLike): TheoModel {
  const api = injected ?? client(env);
  return {
    async *stream(request) {
      let response: AsyncIterable<CerebrasChunk>;
      try {
        const tools = request.tools.map((spec) => {
          const parameters = { ...((spec.parametersJsonSchema ?? {}) as Record<string, unknown>) };
          delete parameters.$schema;
          return { type: "function", function: { name: spec.name, description: spec.description, parameters } };
        });
        response = await api.chat.completions.create({
          model: config.model,
          messages: toWire(request),
          stream: true,
          stream_options: { include_usage: true },
          temperature: 0.2,
          top_p: 1,
          max_completion_tokens: request.maxOutputTokens,
          ...(config.reasoningEffort ? { reasoning_effort: config.reasoningEffort } : {}),
          ...(tools.length ? { tools, tool_choice: "auto" } : {}),
        }, { signal: request.signal });
      } catch (error) { throw classify(error); }
      const pending = new Map<number, { id: string; name: string; args: string }>();
      let inputTokens = 0, outputTokens = 0;
      try {
        for await (const chunk of response) {
          if (chunk.usage) { inputTokens = chunk.usage.prompt_tokens ?? inputTokens; outputTokens = chunk.usage.completion_tokens ?? outputTokens; }
          const delta = chunk.choices?.[0]?.delta;
          if (!delta) continue;
          // Reasoning text is never shown or stored; only the answer and tool calls are used.
          if (delta.content) yield { type: "text", text: delta.content };
          for (const piece of delta.tool_calls ?? []) {
            const index = piece.index ?? 0;
            const entry = pending.get(index) ?? { id: "", name: "", args: "" };
            if (piece.id) entry.id = piece.id;
            if (piece.function?.name) entry.name += piece.function.name;
            if (piece.function?.arguments) entry.args += piece.function.arguments;
            pending.set(index, entry);
          }
        }
      } catch (error) { throw classify(error); }
      const calls = [...pending.entries()].sort((a, b) => a[0] - b[0]).map(([index, entry]) => ({ id: entry.id || `call_${index}`, name: entry.name, args: parseArgs(entry.args) })).filter((call) => call.name);
      yield { type: "done", calls, inputTokens, outputTokens };
    },
  };
}

/** Arguments are untrusted model output. Anything that is not a JSON object becomes null, which the tool's schema then refuses. */
function parseArgs(raw: string): unknown {
  if (!raw.trim()) return {};
  try { const value = JSON.parse(raw); return value && typeof value === "object" && !Array.isArray(value) ? value : null; } catch { return null; }
}

function classify(error: unknown) {
  if (error instanceof ProviderError) return error;
  const status = typeof (error as { status?: unknown })?.status === "number" ? (error as { status: number }).status : 0;
  if (status === 401 || status === 403) { console.error("Theo provider refused the server credential (status", status, ")"); return new ProviderError("misconfigured", "Theo is temporarily unavailable."); }
  if (status === 400 || status === 404 || status === 422) return new ProviderError("rejected", "Theo could not answer that request.");
  return new ProviderError("unavailable", "Theo is temporarily unavailable.");
}
