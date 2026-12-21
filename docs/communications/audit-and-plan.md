# Vardren communications rebuild: audit and phased plan

Status: proposal. No code written, no PR opened. Audited main at fefeed3 (21 Dec 2026), by reading code, migrations and docs. Nothing was run against the live database, and the test suite was not run for this audit.

## 1. What exists today (reuse it)

The December messaging rebuild is sound underneath. Keep and extend:

| Area | State | Where |
| --- | --- | --- |
| Data model | `chat_channels` (kinds: direct, group, site, regional, announcement, incident, client), `chat_members`, `chat_messages` (gapless `seq`, hash chain, idempotency key `client_msg_id`), revisions, reactions, pins, `chat_reads` (read_seq), `chat_clients`, `chat_settings` (retention) | `supabase/migrations/20261213*`, `20261217030000_chat_search.sql` |
| Single write path | `chat_post` locks the channel, enforces membership, restricted and supervisor-only posting, dedupes retries | migration 20261213030000 |
| Immutability | trigger blocks edits and deletes; edits and withdrawals go to append-only revisions; purge only by retention function, never for legal hold or incident channels | `chat_guard`, `chat_purge_expired` |
| Server API | about 25 actions (send, since, search, read, react, edit, withdraw, pin, share, notify, export, verify, hold, retention, clients) | `src/server/chat.ts` |
| Permission rules | pure functions shared by server and tests | `src/domain/chat.ts` |
| Live signal | Supabase Realtime broadcast with HMAC topics, content-free payload, 20s poll fallback | `chat-signal.ts`, `use-chat-signal.ts` |
| Offline outbox | localStorage queue, retry with same `client_msg_id` | `use-chat.ts` |
| Push | web-push (VAPID), generic wording with no content, per-channel notify setting | `push.ts`, `public/sw.js` |
| Clients | per-client revocable expiring link, sees only `shared` messages, staff shown as "Security team" | `/api/client-chat`, `/client` |
| Files | 10 MB, PDF/txt/PNG/JPEG only, magic-byte check, private `vardren-evidence` bucket, signed URLs | `/api/chat/attachment`, `domain/file-signature.ts` |
| Tests | chat-behaviour, chat-clients, chat-rules, chat-migration, direct-channel, message-thread, offline-outbox, isolation tests (node) | `tests/` |
| Background work | in-process minute sweep (`instrumentation.ts`), `/api/cron/*` with `CRON_SECRET`, `trackJob` job status | `src/server/job-status.ts` |

The legacy messaging system was already retired on 16 Dec (1 legacy channel, 0 messages), so there is little historical data to migrate. All new work is additive; existing `chat_*` rows are preserved as they are.

## 2. Gaps against the brief

Working but thin: one screen (`ChatApp`, about 1,000 lines across `src/prototype/chat/`) with a list, a thread and a composer. It is in the pre-redesign style and has no details panel, categories, filters, pin or archive per person, drafts, or dedicated mobile layout.

| Brief item | Status |
| --- | --- |
| Categories (Unread, DMs, Teams, Sites, Control, Incidents, Announcements, Support), filters, pin or archive or mute per person | Missing (only channel kind exists; pins are per message) |
| Contextual details panel (members, files, linked records, settings) | Missing |
| Threads panel and reply counts | Reply link only; no thread view |
| Typing indicators, online presence | Missing |
| Delivery status (queued, sent, delivered, read) and per-message read receipts | Queued, sent and failed exist on device; delivered and read-by do not (only a per-channel read position) |
| Mentions | Person mentions only; no @OnDuty, @SiteOfficers, @Supervisors, @Control, @MobileResponse, @Management |
| Dynamic groups and membership sync on join, move, role change, leave | Missing; membership is static rows. Disabled users are excluded at read time via `organization_members.disabled` |
| Historical access setting for new members | Missing (new members of site and organisation channels see all history) |
| Scheduled messages and announcements, drafts | Missing. Platform announcements are a different system (platform to company) |
| Images, video, voice notes | Missing. Camera capture only through file picker |
| Malware scanning | Missing; no scanner anywhere in the repo. Blocker, see section 5 |
| Control room workspace | Missing. Emergency alert is just a message with kind `alert`; no status, assignment, acknowledgement or fallback |
| Operational cards (incident, OB entry, task, patrol, shift, welfare, medical, briefing, maintenance, evidence, HR ticket) | Only incident-linked channels |
| Message to evidence snapshot | Missing (hash chain and export exist) |
| Mandatory-acknowledgement briefings, readership, reminders, versions | Missing; acknowledgement was deliberately removed from chat on 13 Dec |
| Theo in chat | Missing. Theo exists separately (Cerebras, live data off) |
| Retention | Per-org days exist; no per-channel policy |
| Exceptional access to private messages | Missing (right now nobody but members can read DMs and groups, which is the safe default) |
| Lock-screen content | Already generic ("Open Vardren to review") |
| Push on iOS and Android | Code exists; never verified on real devices |
| Calling | Not built; stays out of scope |

Defects and risks found:
1. Edits, reactions and pins reload the whole open thread (known, from PR 26 notes).
2. `chat_members.notify` is written as `true` in `openMembersChannel` but the column check expects `all|mentions|urgent|none`. Direct and group creation may fail or relies on a later migration; I will verify this against the live schema before building on it.
3. `chat_post` still carries a `p_may_post_restricted` flag set from the browser-independent server role, which is fine, but the function is `security invoker` and relies on service-role only access. Keep as is; add tests.
4. Client links have no MFA (open decision from 17 Dec).
5. Migration 20261217030000 (search) was "to apply" on 17 Dec; I will confirm with a read-only verify script before relying on search.
6. `chat_reads` and `chat_reactions` rows carry `organization_id` only via the later tenant-isolation migration. I will re-check constraints in the verify script.

## 3. Decisions I need to reconcile (they conflict with the brief)

1. **Acknowledgements.** Kyle removed acknowledgement and response timers from chat on 13 Dec. The new brief requires acknowledgement tracking for control-room alerts and mandatory-acknowledgement announcements. Proposal: do not put them back on ordinary messages. Build a separate `comms_alerts` object (monitored operational alert) and an `announcement` object, each with its own acknowledgement table. Ordinary chat stays ack-free.
2. **UK and Ireland.** The brief says UK and Ireland; Kyle's 17 Dec decision is UK only for v1. I will keep UK-only wording and make no jurisdiction assumptions in code.
3. **Theo for officers.** Brief: Theo answers questions about "their own shifts". Decision on 17 Dec: Theo for admin roles only. I will build Theo-in-chat for admin roles and leave the officer features off behind a flag.
4. **Gemini.** Theo now runs on Cerebras, live data off until terms are checked. All Theo chat features use the existing provider and stay off for real data.
5. **Colour.** Brief palette (yellow #FAF101, black, white, lavender and so on) with Messages in Soft Lilac per the module colours already on main. I will follow the tokens on main, which already carry this.

## 4. Phases (one PR per phase, no merges without your word)

Each phase is behind an organisation flag, ships additive migrations with apply and verify scripts in /mnt/project-files/migrations/, and is not called done until you paste the verify rows.

- **Phase 1: workspace shell and conversation management.** New desktop three-pane layout and dedicated mobile layout (new Vardren design system, light and dark). Categories and filters, unread, pin, archive, mute per person, global search UI, details panel (members, files, settings), notification settings, server-side drafts plus local offline drafts, connection and delivery status. Migration: `chat_members` gains pinned_at, archived_at, muted_until; `chat_drafts`.
- **Phase 2: message features.** Thread panel with reply counts, edit history view, delivered and read-by (`chat_deliveries`), typing and presence (ephemeral realtime, no storage), incremental updates for edits and reactions, scheduled messages (durable job).
- **Phase 3: dynamic groups and role mentions.** Rule-based groups from site, contract, role, shift assignment and duty status, computed on the server from real data; membership sync job for joiners, movers and leavers; the six role mentions with permission checks; historical access setting per channel. Migration: `chat_groups`, `chat_group_rules`, membership source column.
- **Phase 4: media.** Photo capture, video, voice notes with recorder, signed access, size limits. Malware scanning gate: uploads are quarantined and not served until scanned. Blocked on a scanner decision (section 5).
- **Phase 5: control room and operational alerts.** Alert object with statuses Pending transmission, Received, Acknowledged, Assigned, In progress, Resolved, set only on confirmed backend or controller action; controller assignment, escalation queue, handover, unanswered view, duty status panel, configurable fallback contact instructions, durable escalation worker. Explicit on-screen statement that Vardren is not a replacement for emergency services or radio. No lone-worker accreditation claim.
- **Phase 6: operational cards and evidence snapshots.** Structured cards that link to the original record and recheck permission on open; create incident, task, OB entry, welfare check and others from a message; evidence snapshot with original metadata and hash, access-logged.
- **Phase 7: announcements and briefings.** Audience targeting, scheduled publish, pin, attachments, expiry, versions, mandatory acknowledgement, readership report, reminders (durable job). Separate from critical alerts.
- **Phase 8: Theo in chat.** Summarise, handover summary, policy lookup, announcement draft, incident draft from selected messages, action extraction. Through the existing Theo tool registry and approvals; drafts only; human review required; admin roles only; live data off.
- **Phase 9: data security and exports.** Per-channel retention, controlled exports with approval, break-glass access (purpose, time limit, second approver, audit), immediate revocation tests, lock-screen privacy check.
- **Phase 10: acceptance and device testing.** The end-to-end workflows from section 13 of the brief, run automated where possible and recorded honestly where I cannot test on a real iOS or Android device.
- **Later:** audio and video calling. Not built, not shown as available.

## 5. Blockers and things I cannot verify from here

- **Malware scanning** needs a scanner (for example ClamAV on Railway, which is extra paid infrastructure, or a third-party API). Needs your approval. Until then, media uploads would stay limited to the current validated types and I will not label anything as scanned.
- **Push on iOS and Android and offline behaviour on real devices** cannot be tested in this environment. Automated tests can cover the logic; device results need you or a tester.
- **Realtime public channels** must be enabled on the Supabase project (existing assumption).
- **Encryption at rest** is the provider's; I will not claim more than that.
- **SQL**: you run all of it; I will not claim anything applied without your verify rows.

## 6. Migration plan summary

All additive: new tables and columns only, no change to `chat_post`'s existing contract (new behaviour goes in new functions or optional arguments). Existing conversations, messages, hash chains and `legacy_ref` values untouched. Rollback for each phase is a documented drop script that does not touch `chat_messages`. Phase 0 check before anything: a read-only preflight confirming migrations through 20261217030000 are applied and the `notify` column accepts what the server writes.

## 7. Proposed first step

Write the read-only preflight script, then build phase 1 (shell, categories, details panel, mobile layout) on a branch and open one PR for your review, with screenshots from the dev environment.
