import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { fakeDb } from "../support/fake-db.mjs";

/** The Cerebras adapter and the engine's behaviour when the provider fails. No network: the SDK client is replaced by a stand-in. */
const { resolveTheoConfig } = await import("../../src/domain/theo/config.ts");
const { createCerebrasModel, ProviderError } = await import("../../src/server/theo/provider.ts");
const { runTurn } = await import("../../src/server/theo/engine.ts");
const { adminSettingsSchema } = await import("../../src/domain/admin.ts");
const { roles } = await import("../../src/config/roles.ts");

const A = randomUUID(), user = randomUUID();
const config = (extra = {}) => resolveTheoConfig({ THEO_DATA_MODE: "synthetic", THEO_MODEL: "test-model", CEREBRAS_API_KEY: "k", THEO_ENABLED_ORGS: A, ...extra });
const request = (extra = {}) => ({ system: "SYS", contents: [{ role: "user", content: "hello" }], tools: [{ name: "get_roster", description: "d", parametersJsonSchema: { $schema: "x", type: "object", properties: {}, additionalProperties: false } }], maxOutputTokens: 512, ...extra });
const drain = async (model, req = request()) => { const events = []; for await (const event of model.stream(req)) events.push(event); return events; };
const chunks = (list) => ({ async *[Symbol.asyncIterator]() { for (const chunk of list) { if (chunk instanceof Error) throw chunk; yield chunk; } } });
const fake = (handler) => { const sent = []; return { sent, chat: { completions: { create: async (body, options) => { sent.push({ body: structuredClone(body), options }); return handler(body, sent.length); } } } }; };
const delta = (d, finish = null) => ({ choices: [{ delta: d, finish_reason: finish }] });

test("sends the documented parameters and streams text with usage; reasoning text is dropped", async () => {
  const api = fake(() => chunks([delta({ reasoning: "secret thoughts" }), delta({ content: "Hel" }), delta({ content: "lo" }, "stop"), { choices: [], usage: { prompt_tokens: 11, completion_tokens: 7 } }]));
  const events = await drain(createCerebrasModel(config({ THEO_REASONING_EFFORT: "medium" }), {}, api), request());
  assert.deepEqual(events.filter((e) => e.type === "text").map((e) => e.text), ["Hel", "lo"]);
  assert.deepEqual(events.at(-1), { type: "done", calls: [], inputTokens: 11, outputTokens: 7 });
  assert.doesNotMatch(JSON.stringify(events), /secret thoughts/);
  const body = api.sent[0].body;
  assert.equal(body.model, "test-model"); assert.equal(body.stream, true); assert.equal(body.max_completion_tokens, 512);
  assert.equal(body.temperature, 0.2); assert.equal(body.reasoning_effort, "medium"); assert.equal(body.tool_choice, "auto");
  assert.deepEqual(body.messages[0], { role: "system", content: "SYS" });
  assert.equal(body.tools[0].function.name, "get_roster");
  assert.ok(!("$schema" in body.tools[0].function.parameters));
});

test("omits reasoning_effort and tools when none are configured or offered", async () => {
  const api = fake(() => chunks([delta({ content: "x" })]));
  await drain(createCerebrasModel(config(), {}, api), request({ tools: [] }));
  assert.ok(!("reasoning_effort" in api.sent[0].body)); assert.ok(!("tools" in api.sent[0].body));
});

test("assembles streamed tool calls, in order, and treats malformed arguments as untrusted", async () => {
  const api = fake(() => chunks([
    delta({ tool_calls: [{ index: 0, id: "c1", function: { name: "get_roster", arguments: '{"from":"2026-1' } }] }),
    delta({ tool_calls: [{ index: 0, function: { arguments: '2-21"}' } }, { index: 1, id: "c2", function: { name: "find_employee", arguments: "not json" } }] }, "tool_calls"),
  ]));
  const done = (await drain(createCerebrasModel(config(), {}, api))).at(-1);
  assert.deepEqual(done.calls, [{ id: "c1", name: "get_roster", args: { from: "2026-12-21" } }, { id: "c2", name: "find_employee", args: null }]);
});

test("history with tool calls and results is sent in the provider's format", async () => {
  const api = fake(() => chunks([delta({ content: "ok" })]));
  await drain(createCerebrasModel(config(), {}, api), request({ contents: [
    { role: "user", content: "q" },
    { role: "assistant", content: "", calls: [{ id: "c1", name: "get_roster", args: { from: "2026-12-21" } }] },
    { role: "tool", callId: "c1", name: "get_roster", content: "{\"x\":1}" },
  ] }));
  const [, , assistant, tool] = api.sent[0].body.messages;
  assert.equal(assistant.tool_calls[0].function.arguments, '{"from":"2026-12-21"}');
  assert.deepEqual(tool, { role: "tool", tool_call_id: "c1", name: "get_roster", content: "{\"x\":1}" });
});

test("provider failures are classified without leaking provider detail or the key", async () => {
  const cases = [[429, "unavailable"], [500, "unavailable"], [503, "unavailable"], [0, "unavailable"], [400, "rejected"], [422, "rejected"], [401, "misconfigured"], [403, "misconfigured"]];
  for (const [status, kind] of cases) {
    const api = fake(() => { throw Object.assign(new Error("upstream said key sk-secret-123 is bad"), { status }); });
    const error = await drain(createCerebrasModel(config(), {}, api)).catch((e) => e);
    assert.ok(error instanceof ProviderError, String(status)); assert.equal(error.kind, kind, String(status));
    assert.doesNotMatch(error.message, /sk-secret|upstream/);
  }
});

test("a failure part-way through the stream is a provider error, not a half answer", async () => {
  const api = fake(() => chunks([delta({ content: "Partial" }), Object.assign(new Error("connection reset"), { status: 0 })]));
  const error = await drain(createCerebrasModel(config(), {}, api)).catch((e) => e);
  assert.ok(error instanceof ProviderError); assert.equal(error.kind, "unavailable");
});

test("a missing key refuses to build the client", () => {
  assert.throws(() => createCerebrasModel(config(), {}), (e) => e instanceof ProviderError && e.kind === "misconfigured");
});

test("the abort signal is passed to the provider", async () => {
  const api = fake(() => chunks([delta({ content: "x" })]));
  const controller = new AbortController();
  await drain(createCerebrasModel(config(), {}, api), request({ signal: controller.signal }));
  assert.equal(api.sent[0].options.signal, controller.signal);
});

test("a provider outage ends the turn plainly through the real adapter: no invented reply, usage still counted, nothing proposed", async () => {
  const caps = [...roles.find((r) => r.id === "org-admin").caps];
  const db = fakeDb({ theo_usage: [] });
  let seq = 0; const from = db.from;
  db.from = (t) => { const q = from(t); if (t === "theo_messages") { const ins = q.insert.bind(q); q.insert = (v) => ins({ ...v, seq: ++seq }); } return q; };
  const ctx = { db, user: { id: user, name: "T", email: "t@example.invalid" }, organization: { id: A, name: "C", slug: "c" }, officer: { id: user, name: "T", collarNumber: "", siaLicence: "", organisationId: A, role: "admin", capabilities: caps, roleId: "org-admin", qualifications: [] }, support: null, sites: [], capabilities: caps, settings: adminSettingsSchema.parse({}), roleId: "org-admin", sessionId: randomUUID() };
  const model = createCerebrasModel(config(), {}, fake(() => { throw Object.assign(new Error("boom"), { status: 503 }); }));
  const events = []; const result = await runTurn(ctx, { message: "hi" }, (e) => events.push(e), { config: config(), model, run: async () => { throw new Error("no tool should run"); } });
  assert.equal(result.ok, false);
  assert.deepEqual(events.at(-1), { type: "error", message: "Theo is temporarily unavailable." });
  assert.equal((db.store.tables.theo_usage ?? []).length, 1);
  assert.deepEqual((db.store.tables.theo_messages ?? []).map((r) => r.role), ["user"]);
  assert.equal((db.store.tables.theo_actions ?? []).length, 0);
});
