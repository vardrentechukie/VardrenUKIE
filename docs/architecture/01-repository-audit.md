# 1. Repository audit

Audited: `main` at `f3b6a1c` (15 December 2026). Method: read the module configuration, every server module's action list, the API routes, all 40 migrations and the test suite; ran the type check, lint, every npm test script and a production build in a clean container; generated an import graph between layers (see [dependency map](03-dependency-map.md)).

## 1.1 Shape of the code base

| Item | Today |
| --- | --- |
| Packaging | One npm package (`package-lock.json`), Node 24, no workspaces |
| Framework | Next.js 16.5 (App Router, Turbopack), React 19.3, TypeScript 5, Tailwind 4 |
| Auth | Better Auth 1.7 (email and password, TOTP two-factor), tables in the same Postgres, `pg` pool |
| Data | Supabase Postgres through `@supabase/supabase-js` with the **service-role key**; private storage bucket `vardren-evidence` |
| Hosting | Railway, one web service, healthcheck `/api/health`; live at www.vardren.co.uk |
| Email | Resend over HTTPS (optional) |
| Push | Web Push with VAPID keys (optional) |
| Scheduled work | `setInterval` in `src/instrumentation.ts` (lone-worker sweep every minute); `pg_cron` jobs for retention review and chat retention |
| Edge functions | `supabase/functions/evidence-share`, `statement-approval` (bearer-link endpoints, service role) |
| Source size | ~280 files under `src/`, ~2.2 MB of TS/TSX. Lines are long, so line counts understate size. |
| Database | 40 migrations, 49 tables in `public` (plus Better Auth and `vardren_*` tables created by the app at start-up) |
| Tests | 37 `node:test` files, 9 SQL regression files, 6 ad-hoc Puppeteer scripts in `tests/e2e` |
| CI | **None.** No `.github/` directory. |

## 1.2 Folder layout and responsibilities

| Folder | Role | Notes |
| --- | --- | --- |
| `src/app/(marketing)` | Public website | Static pages, contact form writes to `vardren_demo_requests` |
| `src/app/[org]/[[...app]]`, `src/app/prototype` | The signed-in application, served at `/app` and `/<org-slug>` | One client-side shell for desktop portal and mobile officer views |
| `src/app/client`, `statement/approve`, `invite`, `support`, `console` | Client guest chat, witness approval, invitation acceptance, support-code entry, Vardren platform console | |
| `src/app/api/*` | 20 route handlers | Three are RPC-style dispatchers: `/api/vardren` (workspace, admin, onboarding, evidence, session), `/api/suite` (suite engine), `/api/platform` |
| `src/server/*` | All business logic and data access (40 files) | `suite.ts` (95 KB), `workspace.ts` (53 KB), `chat.ts` (38 KB) are the hot spots |
| `src/domain/*` | Pure rules (attendance, patrol, chat, onboarding, registers, codes, brand…) | Well tested, no I/O. Two files import types from `services/mock` |
| `src/config/*` | Roles and capabilities, suite apps (14) and collections (77), form templates, jurisdictions, terminology | `collections.ts` is the schema for most of the suite |
| `src/services/*` | Client-side service contracts and the API client (`services/api`) | `services/mock` now only holds shared types and empty lists; the "mock" data source is fixed to `api` |
| `src/prototype/*` | Every signed-in screen (mobile, portal, command, suite, chat, records, statements, medical, evidence…) | Name is historical. It is the production UI |
| `src/components/*` | Design system (`ui/`), patterns, shell, brand, marketing | Candidate for `packages/ui` |
| `src/lib/*` | Better Auth set-up, offline outbox (AES-GCM IndexedDB), helpers, generated Supabase types | |
| `supabase/` | Migrations, edge functions, local config | Migration history starts as "Opero" and is renamed in `20261214050000_vardren_rename.sql` |
| `scripts/redaction` | Python 3.12 + FFmpeg media redaction | Not deployed; the endpoint returns 501 on the web service |

## 1.3 Request path (how every signed-in action works)

1. Browser calls `POST /api/vardren` or `/api/suite` with `{ action, organizationId, input }`.
2. `verifySameOrigin` rejects cross-site requests; body size is capped.
3. `context()` (`src/server/context.ts`) loads the Better Auth session, enforces device lock, temporary-password gate, organisation membership, suspension, MFA policy, absolute and idle session lifetime and device revocation, then builds the caller's capability list from role, organisation overrides and qualifications.
4. The action handler checks capabilities (`can`, `requireCapability`, collection `read`/`write` lists, approval workflows) and queries Supabase with the service-role client, filtering by `organization_id`.
5. Writes call `audit()` into `audit_events`; suite records also write `suite_record_history` through a trigger.

This is a sound pattern. Its weakness is that steps 4 and 5 are hand-written in every handler and the database does not enforce them (see the [risk register](04-security-risk-register.md)).

## 1.4 Data models in use

| Model | Tables | Used by | Assessment |
| --- | --- | --- | --- |
| Legacy operational JSON | `operational_records` (`record_type` + `payload` JSON), `incidents`, `form_submissions`, `notebook_entries` | Incidents, statements, medical/clinical, notebook, intelligence reports, persons/vehicles/exclusions (legacy), briefings, documents, legacy messages and channels | Client builds the whole JSON record and `operational.syncCollection` writes it with per-type checks and optimistic concurrency on the payload. Validation is partial and per type. Hardest area to test and evolve. |
| Suite engine | `suite_records`, `suite_record_history`, `suite_counters`, `employees`, `employee_private` | HR, Workforce, Compliance, Recruitment, Payroll, Clients & Sites, Assets, Patrols, Intelligence (new collections), Command (lone worker, escalations, control log), Analytics, Client reports | Config-driven: field types validated on the server, status transitions with permission and reason rules, version numbers, history. Good base. Domain-specific behaviour is limited to roster conflicts, costs, leave balance, compliance matrix, hire, payroll export, attendance, patrols and lone worker. |
| Dedicated tables | `chat_*`, `evidence_*`, `organization_*`, `sites`, `shifts`, `tenant_*`, `support_codes`, `platform_audit` | Messaging, evidence, administration, branding, platform console | Best structured: composite organisation foreign keys and triggers. |

## 1.5 Build and quality baseline (measured 15 December 2026)

| Check | Command | Result |
| --- | --- | --- |
| Type check | `npx tsc --noEmit` | Pass (12 s) |
| Lint | `npx eslint .` | **Fail: 40 errors, 196 warnings.** Errors are React hooks rules (`set-state-in-effect` 27, `purity` 9, `refs` 1, `immutability` 1) plus 2 Next.js rules. Warnings are mostly unused variables (167). Earlier notes said 39; one more has appeared. |
| Security tests | `npm run test:security` | 4 pass, **3 skipped** (need `TEST_DATABASE_URL`, so the Better Auth hashing, lockout and MFA tests do not run by default) |
| Redaction tests | `npm run test:redaction` | **3 fail** without the Python/FFmpeg environment (`npm run setup:redaction`). Environment-dependent, not a code fault. |
| Document tests | `npm run test:documents` | 11 pass |
| Workflow tests | `npm run test:workflows` | 185 pass |
| SQL regression | `tests/*.sql` | Not run: needs a database. No runner script exists. |
| E2E | `tests/e2e/*.js` | Ad-hoc Puppeteer scripts with a hard-coded Chrome path. Not runnable as a suite, no assertions framework. |
| Build | `npm run build` | Pass (37 s) |

## 1.6 Structural findings

1. **No CI gate.** Nothing stops a pull request that breaks the build, tests or tenant isolation. This is the first thing to fix.
2. **Large multi-purpose server modules.** `suite.ts` mixes entitlement, access rules, field validation, HR, workforce, recruitment, payroll and dashboards. `workspace.ts` mixes session bootstrap, organisation creation, legacy sync, messaging, documents, statements and push. These are the natural seams for the future packages.
3. **Authorisation is correct but not central.** Capability checks are spread through handlers. There is no single "policy" module that a test can exercise for every action.
4. **Two database clients with different credentials.** Better Auth uses `DATABASE_URL` through `pg`; everything else uses `SUPABASE_URL` + service-role key over HTTP. They can point at different projects (this happened on Railway) and cannot share a transaction, so account creation uses best-effort compensation instead of a transaction.
5. **Schema created outside migrations.** Better Auth tables and eleven `vardren_*` tables are created by `createLocalAuth()` at start-up. Their structure is not in `supabase/migrations`, so a fresh environment and production can drift silently.
6. **Duplicated messaging.** The new chat system (`chat_*` tables, `src/server/chat.ts`, `src/prototype/chat`) runs alongside the legacy path (`communications.*` actions on `operational_records`, `src/prototype/communications`). Several legacy UI files (`broadcast-dialog`, `conversation-list`, `direct-dialog`, `group-dialog`, `attachments`) are no longer imported anywhere.
7. **Dead "mock" mode.** `dataSource` is hard-coded to `"api"`, but 35 branches for `"mock"` remain, mostly in `auth.tsx`. `services/mock/data` still provides shared types to `server/workspace.ts`, `server/evidence.ts` and `domain/*`.
8. **Background work inside the web process.** The lone-worker sweep runs on every web instance's timer. With more than one instance it runs twice (it is idempotent through version checks, so safe but wasteful); if the web service restarts or is scaled to zero it stops. Email and push are sent inline in the request; a failure is logged and not retried.
9. **No security headers.** `next.config.ts` sets none (no HSTS, CSP, `frame-ancestors`, `X-Content-Type-Options`).
10. **Historical naming.** "Opero" (migrations, cron job names, a Supabase project) and "prototype" (folders, the `/prototype` route) are left over. Harmless, but confusing for new contributors.

## 1.7 What is good and must be kept

- Server-side permission checks on every action, step-up PIN for sensitive actions, audit log on writes, history on suite records.
- Composite organisation foreign keys and cross-tenant triggers on chat, documents and statements (`20261214020000_tenant_isolation.sql`).
- Browser roles revoked from every application table; no Supabase session reaches the browser.
- Evidence hashing, chain of custody and revocable shares; append-only occurrence book; locked statements.
- Encrypted offline outbox with explicit conflict resolution.
- Strong, well-tested domain rules in `src/domain`.
- The suite's config-driven collection engine, which is the right foundation for the modular packages.
