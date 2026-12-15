# 4. Security risk register

Ratings: **Likelihood** and **Impact** are Low / Medium / High; **Rating** is the combined priority (Critical, High, Medium, Low). "Phase" is where the fix lands in the [migration plan](05-migration-plan.md). Every finding below was read in the code at `f3b6a1c`; none was exploited or tested against production.

## 4.1 Summary

| ID | Risk | Rating | Phase |
| --- | --- | --- | --- |
| S-01 | Tenant isolation depends only on application filters (service role bypasses RLS) | **High** | 3 |
| S-04 | No runtime multi-tenant tests | **High** | 1 |
| S-05 | Platform console granted by email allowlist on unverified emails | **High** | 1 |
| O-01 | No CI gate on pull requests | **High** | 1 |
| S-03 | Authorisation rules scattered across handlers | Medium | 2–3 |
| S-07 | Temporary passwords sent in plain text by email | Medium | 1 (decision), 4 |
| S-08 | Temporary password shown to HR when email fails | Medium | 1 |
| S-09 | Temporary-password gate not applied to every authenticated endpoint | Medium | 1 |
| S-11 | Database TLS certificate not verified (`rejectUnauthorized: false`) | Medium | 1 |
| S-12 | Auth schema created at runtime, outside migrations | Medium | 1 |
| S-13 | One service-role key for every request; secret rotation couples | Medium | 3 |
| S-14 | No HTTP security headers | Medium | 1 |
| S-15 | Legacy modules persist client-built JSON with partial validation | Medium | 4 |
| S-18 | Production schema state unknown (drift) | Medium | 0–1 |
| O-02 | Safety sweep runs inside the web process | Medium | 4 |
| O-03 | Email and push sent inline with no retry or dead-letter | Medium | 4 |
| O-04 | Backup and restore not documented or rehearsed | Medium | 1 |
| O-05 | No error tracking or alerting | Medium | 2 |
| S-02 | Stale Supabase Auth RLS policies remain | Low | 3 |
| S-10 | Account creation spans two databases without a transaction | Low | 3 |
| S-16 | No general API rate limit | Low | 2 |
| S-17 | Bearer links can be forwarded | Low (accepted) | — |

## 4.2 Tenant isolation and authorisation

**S-01 Tenant isolation depends only on application filters.** Likelihood Medium, Impact High.
All server queries use `createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY)` (`src/server/database.ts`). The service role bypasses row level security. Every tenant table has RLS on, no policies, and `anon`/`authenticated` revoked, which correctly blocks the public API, but inside the server a query that forgets `.eq("organization_id", …)` returns every company's rows. Mitigations today: disciplined filters in every handler, composite organisation foreign keys and cross-tenant triggers (`20261214020000_tenant_isolation.sql`) that stop cross-tenant *writes* on chat, documents and statements, and a static scan test (`tests/tenant-isolation.test.mjs`) that fails if a query on a listed table does not mention `organization_id` nearby. The scan is heuristic (it looks within 900 characters) and does not cover `suite_records` reads made through the loose `Db` type.
*Fix:* [ADR 0003](adr/0003-database-tenant-isolation.md). Introduce a non-bypass role, RLS policies keyed on `current_setting('app.organization_id')`, set per transaction by `@vardren/db`; roll out table by table, starting with `suite_records`, `employees`, `employee_private`, `evidence_*`. Keep the service role only for the worker's cross-tenant sweeps and migrations.

**S-03 Authorisation rules are scattered.** Likelihood Medium, Impact Medium.
Capability checks are correct where read, but live in `context.ts` (`canReadRecord`, `assertWrite`), in collection config (`read`/`write` lists), and inline in hundreds of handlers. Nothing enumerates every action with its required permission, so a new action can ship without a check.
*Fix:* `@vardren/permissions` with an action registry (`action → schema, capability, tenant scope`) that the dispatcher enforces before the handler runs; a test asserts every registered action declares a policy.

**S-04 No runtime multi-tenant tests.** Likelihood High (regressions are likely as the code grows), Impact High.
No test creates two organisations and proves company A cannot read, write, list, search, export or download company B's records. The SQL files in `tests/` are not run automatically.
*Fix:* Phase 1 integration harness on a disposable Postgres (Supabase CLI or plain Postgres with migrations applied), two-tenant fixtures, one test per server action family. Becomes a required CI job.

**S-02 Stale Supabase Auth policies.** Likelihood Low, Impact Low.
The first migrations (`opero_core`, `harden_tenant_policies`, `enforce_authenticated_assurance`…) contain more than 80 `create policy` statements based on `auth.uid()` and Supabase Auth AAL. The app no longer uses Supabase Auth, and browser roles are revoked, so they never apply. They are misleading and would behave unpredictably if grants were ever restored.
*Fix:* Drop them in the same migration that introduces the new policies (ADR 0003), with a `down` script that recreates them.

**S-15 Legacy JSON writes.** Likelihood Medium, Impact Medium.
`operational.syncCollection` accepts whole JSON records built by the browser for incidents, statements, notebook, intelligence, medical, documents and legacy messages. The server checks permissions, site, locking and some shapes per type, but there is no full schema per record type. Bad or hostile data can be stored and later rendered or exported. React escapes output, and the only raw HTML is the static theme script in `app/layout.tsx`.
*Fix:* Zod schemas per record type in `packages/domain`, enforced on write; then move each type to its own module with typed actions (Phase 4).

## 4.3 Authentication, accounts and the temporary password flow

The flow (PR 9): HR with `hr.manage` and a fresh step-up PIN creates a sign-in for an active employee; Vardren generates a 16-character password (about 92 bits), stores only the hash, records a row in `vardren_temp_passwords` with a 72-hour expiry, emails the password through Resend, and blocks every workspace request until the employee replaces it (`password-gate.ts`). Reset is refused if the person belongs to another organisation or has a support grant, and only administrators can reset administrators. Changing the temporary password is rate-limited (5 a minute) and signs out other sessions. These are good controls. Remaining risks:

**S-07 Plain-text password in email.** Likelihood Medium, Impact Medium.
The password sits in the employee's mailbox (and any mailbox it is forwarded or auto-copied to) for up to 72 hours, and in mail logs at Resend.
*Fix (decision for Kyle):* [ADR 0006](adr/0006-account-activation-links.md), single-use activation link (hashed token, 72 h, one use) that opens a "choose your password" page. Nothing secret is emailed that still works after first use.

**S-08 Fallback shows the password to HR.** Likelihood Medium (whenever Resend fails), Impact Medium.
If the email fails, `createEmployeeAccount` and `resetEmployeePassword` return `temporaryPassword` to the HR user's screen. HR could then sign in as the employee until the employee changes it, and audit would show the employee as the actor. This also contradicts the code comment "HR never chooses or sees the password".
*Fix:* Phase 1: do not return the password; mark the account "not delivered" and let HR resend once email works. If Kyle wants an in-person handover option, require a second step-up and write a distinct audit event ("Temporary password revealed to <HR user>").

**S-09 Gate not applied everywhere.** Likelihood Low, Impact Medium.
`requirePermanentPassword` runs inside `organizations()`, so every `context()` call is gated. Endpoints that call only `requireLocalUser` are not gated: `session.recoveryCodes`, `session.rotateRecoveryCodes`, the platform console, support-code redemption and invitation acceptance. Better Auth's own endpoints (`/api/auth/change-password`, two-factor enrolment) are also reachable; a person who changes their password there keeps the temporary flag and stays blocked.
*Fix:* apply the gate inside `requireLocalUser` (with an explicit allow-list for sign-out and `session.changeTemporaryPassword`), and clear the flag in a Better Auth `after` hook on password change.

**S-05 Platform console access by email allowlist.** Likelihood Medium, Impact High.
`requirePlatformAdmin` admits any signed-in user whose email is in `PLATFORM_ADMIN_EMAILS` and who has two-factor on. Sign-up does not verify email ownership. If an allowlisted address has no Vardren account yet, anyone can register it, enrol their own authenticator and reach every tenant's suspension, plan and support-code controls.
*Fix (Phase 1, small):* bind the console to user IDs (`PLATFORM_ADMIN_USER_IDS`) or require `emailVerified`, and confirm today that every address in the variable already belongs to the right person's account. **Kyle should check this now on Railway.**

**S-10 Two-database account creation.** Likelihood Low, Impact Low.
Account creation writes Better Auth tables over `pg` and membership/employee rows over Supabase REST. A failure mid-way relies on best-effort compensation and can leave an orphaned login.
*Fix:* when `@vardren/db` moves to a single Postgres connection (ADR 0003), wrap the whole operation in one transaction.

**S-16 No general API rate limit.** Likelihood Low, Impact Low. Better Auth limits sign-in, sign-up and two-factor; a few actions use `countAttempt`. Other actions are unlimited per user. *Fix:* per-user and per-IP limits in the dispatcher.

**S-17 Bearer links.** Client chat links, witness approval links and evidence shares are bearer tokens (hashed at rest, expiring, revocable). A forwarded link works for whoever holds it. Documented in the README; accepted for now. A named client portal sign-in (Phase 5) reduces reliance on them.

## 4.4 Secrets and infrastructure

**S-11 Database TLS not verified.** Likelihood Low–Medium, Impact High (password hashes and sessions travel on this connection).
`lib/local-auth/core.ts` connects with `ssl: { rejectUnauthorized: false }` because the Supabase pooler certificate is not in Node's default store. Traffic is encrypted but the server is not authenticated.
*Fix:* ship Supabase's CA certificate and set `ssl.ca`; fail closed in production.

**S-12 Runtime DDL.** Likelihood Medium, Impact Medium.
`createLocalAuth()` creates Better Auth's tables and eleven `vardren_*` tables when they are missing, and runs Better Auth's migrator. The app therefore needs DDL rights, and these tables are not described in `supabase/migrations`, so environments drift.
*Fix:* capture the current definitions in a migration (`create table if not exists`, so it is a no-op on production), then remove runtime DDL behind a flag.

**S-13 Service-role blast radius and secret coupling.** Likelihood Low, Impact High.
One key reads and writes every tenant's data and storage. `BETTER_AUTH_SECRET` also seals integration credentials (`vardren_integration_secrets`), so rotating it breaks Deputy tokens.
*Fix:* least-privilege role for request traffic (ADR 0003); separate `INTEGRATION_ENCRYPTION_KEY` with key IDs so it can rotate; document a rotation runbook.

**S-14 No security headers.** Likelihood Medium, Impact Medium. No HSTS, CSP, `frame-ancestors`, `X-Content-Type-Options` or `Referrer-Policy`. *Fix:* set them in `next.config.ts` headers (CSP with a hash for the theme script).

**S-18 Production drift.** Likelihood Medium, Impact Medium.
The live project is `nltzkjredsydkajckila`; the README and Supabase link still name `evvohjojhiskocopejhv` ("Opero"), which has every migration but no users. It is not known which migrations production has, and earlier fixes were applied by hand (`fix-nltz-database.sql`).
*Fix:* run [`sql/phase0-production-drift-check.sql`](sql/phase0-production-drift-check.sql) (read-only) on production and record the output before any schema phase. Do not touch Opero without Kyle's go-ahead.

**Secrets inventory.** `BETTER_AUTH_SECRET`, `SUPABASE_SERVICE_ROLE_KEY`, `DATABASE_URL` (contains the database password), `RESEND_API_KEY`, `VAPID_PRIVATE_KEY`, `CHAT_SIGNAL_SECRET`, `CRON_SECRET`, per-company Deputy tokens (sealed in the database). None are committed to the repository (checked with a pattern search). `SUPABASE_PUBLISHABLE_KEY` is sent to the browser for signed uploads, which is intended.

## 4.5 Operational risks

**O-01 No CI.** Nothing blocks a broken build, failing test or isolation regression from reaching `main` and Railway. *Fix:* Phase 1.

**O-02 Sweep in the web process.** The lone-worker sweep is a `setInterval` in `instrumentation.ts`. It stops if the web service is down, and runs on every instance. This is a safety feature for lone workers, so it must not depend on web traffic. *Fix:* dedicated worker ([ADR 0004](adr/0004-background-worker.md)); keep `/api/cron/escalations` as a backup.

**O-03 Inline email and push.** Failures are logged and lost. *Fix:* outbox table written in the same transaction as the business change; worker delivers with retries, idempotency keys and a dead-letter view.

**O-04 Backup and restore.** Not documented in the repository. Supabase backups and point-in-time recovery depend on the plan. *Fix:* confirm the plan's backup level, write a restore runbook and rehearse it on a branch project before the first schema phase.

**O-05 Observability.** Only console logs. *Fix:* error tracking (for example Sentry) and an uptime check on `/api/health`, plus a worker heartbeat.
