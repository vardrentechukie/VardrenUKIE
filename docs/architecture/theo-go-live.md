# Theo go-live checklist

Companion to [theo.md](theo.md). Nothing here contains a secret: set every value in the hosting provider's variable settings, never in the repository.

## What has been verified (development, synthetic data only)

- `tests/isolation/theo.test.mjs` (40 tests: prompt injection, unauthorised and invented tools, approval bypass, tenant isolation, limits) passes with a scripted model. Type check and lint of the Theo code pass.
- Migration `20261218050000_theo_core.sql` applies cleanly after all earlier migrations on a disposable local Postgres 16, its down script reverses it, and it re-applies. All five `theo_*` tables have row level security on; `anon` and `authenticated` are refused.
- Not yet verified: a live call to Cerebras (adapter tested against a stand-in for the SDK client only). That needs provider credentials, which are deliberately not in the repository or the development environment.

## Access and interface (as decided)

- Only people holding `ai.theo` can see or use Theo: organisation administrators, plus the scheduler and payroll officer roles (`theoRoleIds` in `src/config/roles.ts`). Derived on the server; a saved role or per-person grant cannot widen it. Remove roles from `theoRoleIds` to narrow it to administrators only.
- Theo is a floating bubble at bottom right (`Ctrl/Cmd+J` toggles, `Esc` closes), drawn only when the server session says `user.theo`. With Theo off, the bubble reports it is unavailable and the rest of Vardren is unaffected.

## Environment variables (all in `.env.example`)

| Variable | Purpose |
| --- | --- |
| `THEO_DATA_MODE` | `off` (default), `synthetic`, `live` |
| `THEO_PROVIDER` | `cerebras` (the only provider) |
| `THEO_MODEL` | Cerebras model id. `qwen-3.8-27b` is listed in the Cerebras model catalogue (checked 19 Dec 2026: 64k / 128k context free / paid, supports tools, streaming, reasoning) |
| `CEREBRAS_API_KEY` | **Secret. Set in Railway variables only.** Theo stays off ("not configured") until it is set |
| `THEO_REASONING_EFFORT` | Optional. For Qwen 3.8 27B: none, minimal, low, medium, high (model default), xhigh, max. Reasoning tokens count towards the output token limit and your usage |
| `THEO_ENABLED_ORGS` | Optional fixed list of organisation ids (`*` allowed in synthetic only). Companies can instead be switched on one by one in the Platform Console |
| `THEO_TERMS_CONFIRMED` | Must stay unset/false until Kyle has checked Cerebras's terms (see below) |
| `THEO_MESSAGES_PER_USER_PER_HOUR`, `THEO_TOKENS_PER_USER_PER_DAY`, `THEO_TOKENS_PER_ORG_PER_DAY` | Usage limits |
| `THEO_COST_MICROS_PER_ORG_PER_DAY`, `THEO_INPUT_MICROS_PER_MILLION`, `THEO_OUTPUT_MICROS_PER_MILLION` | Optional cost cap and prices |
| `THEO_ACTION_TTL_MINUTES` | How long a proposal can be approved |
| `THEO_MAX_INPUT_CHARS`, `THEO_MAX_TOOL_ROUNDS`, `THEO_MAX_OUTPUT_TOKENS` | Per-turn size limits |

## Per-company switch (Platform Console)

Platform administrators switch Theo on or off for each company in **Platform Console > Companies** (the Theo column). It needs a fresh PIN, is written to the platform audit trail ("Theo switched on/off") and is stored in `theo_org_settings` (service role only). A company has Theo only when its switch is on (or it is in `THEO_ENABLED_ORGS`) **and** the server-wide settings allow it: `THEO_DATA_MODE` not `off`, provider and model configured, and for live data the confirmed terms. If the migration `20261219010000_theo_org_settings.sql` is not applied the console says so and the switches are disabled; Theo stays off.

## Steps

1. **Database.** Back up, then apply `supabase/migrations/20261218050000_theo_core.sql` and then `20261219010000_theo_org_settings.sql` (rollback: `supabase/migrations-down/20261219010000_theo_org_settings.down.sql`) to each environment through the normal migration process (staging first). The earlier unapplied migrations listed in the project notes must be applied first, in order. Rollback: `supabase/migrations-down/20261218050000_theo_core.down.sql` (drops Theo history only).
2. **Staging, synthetic first.** Set `THEO_DATA_MODE=synthetic`, `THEO_PROVIDER=cerebras`, `THEO_MODEL`, `CEREBRAS_API_KEY` and `THEO_ENABLED_ORGS` to a test organisation id only. Never use customer data here. Redeploy.
3. **Smoke test as an administrator:** the bubble appears; ask a question; ask for a change and confirm a proposal card appears and nothing changes until approved; approve and confirm the action ran; sign in as an ordinary officer and confirm there is no bubble and `/api/theo/*` returns 403; set `THEO_DATA_MODE=off` and confirm Theo reports unavailable while the app works.
4. **Live data** is a separate decision. Before it, get written answers to the questions below, then list companies one by one in `THEO_ENABLED_ORGS` (or switch them on in the Platform Console) and only then set `THEO_TERMS_CONFIRMED=true` and `THEO_DATA_MODE=live`. `THEO_TERMS_CONFIRMED` stays unset until Kyle confirms.
5. **Credentials.** Keep the Cerebras key in Railway's secret variables only. If any key has been pasted into a chat or document, treat it as exposed and rotate it.

## Cerebras questions to close before live data

The Gemini memo does not apply. None of this has been verified; it needs Cerebras's contract documents or a written answer.

1. Where are prompts and outputs processed and stored (country, cloud region)? Is UK or EU processing available, or is it US only? If outside the UK, what transfer mechanism applies (UK IDR agreement / addendum, adequacy, SCCs)?
2. Is there a Data Processing Agreement on offer, and is Cerebras a processor? Who are its sub-processors?
3. Is customer data used for training or evaluation on the API, on the free, paid and enterprise tiers? Is there a contractual commitment?
4. How long are prompts and responses retained, including abuse and safety logs? Is zero data retention available and how is it enabled?
5. Does prompt caching retain prompt content, for how long, and can it be switched off per account? (Theo does not request caching, but confirm what is automatic.)
6. Who at Cerebras or a subprocessor can access the data, and under what controls? Security attestations (SOC 2, ISO 27001) and breach notification terms?
7. Are the models served by Cerebras itself or by a third party? Is the model licence acceptable for commercial use?
8. Rate limits and availability commitments (SLA) for a paid tier, and regional outage behaviour.
9. A DPIA for Theo with the answers above, and an update to Vardren's privacy notice and sub-processor list.

## Still missing in the product

Retrieval and document indexing, voice, memory, scheduled automations, and a retention job for Theo history (period to be agreed).
