# 5. Incremental migration plan

Goal: move from one Next.js application to a pnpm and Turborepo modular monorepo with shared platform packages, database-level tenant isolation, a background worker and full test coverage, **without a rewrite, without losing working features, and without resetting or losing production data**.

Approach: strangler pattern. Every phase is a series of small pull requests. The app keeps working and deploying after each one. Nothing is split into separate network services except the background worker, which has a genuine reason to run on its own (ADR 0001).

## 5.1 Target structure

```text
apps/
  web/              company portal + officer views + public site (today's src/app and src/prototype)
  worker/           background jobs: safety sweeps, email/push delivery, reminders, retention, redaction
  client-portal/    (Phase 5) named client sign-in, reports, service performance
  careers/          (Phase 5) public job board and applications
  admin/            (Phase 5) Vardren platform console, split out of web
modules/            one package per business domain: server actions, schemas, policies, tests
  operations/ command/ intelligence/ communications/ evidence/ documents/ statements/
  hr/ workforce/ compliance/ recruitment/ payroll/ clients/ patrols/ assets/ admin/ platform/
packages/
  db/               single Postgres access layer, tenant-scoped transactions, generated types
  auth/             Better Auth set-up, sessions, step-up, account lifecycle, activation links
  permissions/      roles, capabilities, action registry, policy checks
  validation/       shared Zod schemas and field engine
  records/          the generic collection engine (today's suite engine)
  audit/            audit events and record history
  notifications/    email templates, Resend, Web Push, in-app, outbox
  storage/          private storage, signed URLs, hashing
  jobs/             job definitions, enqueue API, idempotency helpers
  domain/           pure rules (today's src/domain) and shared types
  ui/               design system and patterns (today's src/components)
  config/           tsconfig, eslint, tailwind presets
supabase/           migrations stay at the repo root (one database)
```

Dependency rule (enforced by lint, ADR 0002): `apps → modules → packages`; modules never import each other's internals, only their public `index.ts`; `packages/domain` imports nothing with I/O.

## 5.2 Gates that apply to every pull request in every phase

1. `pnpm turbo typecheck lint test build` passes in CI (until Phase 2: `npm` equivalents). Lint has **zero errors**.
2. Unit tests, integration tests (two-tenant isolation included from Phase 1) and, from Phase 5, Playwright end-to-end tests pass.
3. Any migration: applies cleanly to an empty database **and** to a database restored from the production schema; has a written `down` script or a documented forward fix; is expand/contract (add first, backfill, switch, remove later); never drops or rewrites customer data in the same release as the code change (ADR 0005).
4. No working feature is removed without a note in the PR saying why and what replaces it.
5. Production migrations are run by Kyle (SQL files in `/docs/architecture/sql` or `supabase/migrations`) until a deploy pipeline with a staging project is agreed.
6. The feature matrix is updated: a feature only moves to "Complete" when its server tests exist.

## 5.3 Phases

### Phase 0. Audit and plan (this PR)
Docs only. Exit: Kyle reviews these documents and decides the five items in the [README](README.md).

### Phase 1. Safety net (before or alongside launch, no structural change)
Small PRs, each reversible by revert:

| Step | Change | Risk addressed | Rollback |
| --- | --- | --- | --- |
| 1.1 | GitHub Actions: install, `tsc`, lint, all test scripts, build; Postgres service container for DB tests | O-01 | Delete workflow |
| 1.2 | Fix the 40 lint errors (React hooks), make lint a required check | O-01 | Revert |
| 1.3 | Integration harness: apply all migrations to a disposable Postgres, two-tenant fixtures, first isolation tests for `suite.*`, `employees.*`, `evidence.*`, `chat.*`; run the 9 existing SQL regression files in CI; run the skipped Better Auth tests | S-04 | Test-only |
| 1.4 | Security headers in `next.config.ts` | S-14 | Revert |
| 1.5 | Verify database TLS with the Supabase CA | S-11 | Env flag to fall back |
| 1.6 | Platform console bound to user IDs or verified email | S-05 | Revert |
| 1.7 | Temporary password: stop returning it to HR; apply the gate in `requireLocalUser`; clear flag on Better Auth password change | S-08, S-09 | Revert |
| 1.8 | Migration capturing Better Auth and `vardren_*` tables (`create … if not exists`, a no-op on production); runtime DDL kept behind a flag for one release | S-12 | Migration is additive; nothing to undo |
| 1.9 | Kyle runs the drift check on production; results stored (no secrets) in `docs/architecture/production-state.md` | S-18 | Read-only |
| 1.10 | Backup and restore runbook, rehearsed on a Supabase branch or copy | O-04 | Doc |

Exit: CI green and required on `main`; isolation tests cover every action family that reads tenant data; production state recorded.

### Phase 2. Monorepo skeleton (after launch is stable)
1. Switch to pnpm workspaces and Turborepo; generate `pnpm-lock.yaml` from the current `package-lock.json` with the same versions.
2. Move the whole app unchanged into `apps/web` (`git mv`, history kept). Update Railway: root directory `apps/web` or a root build command `pnpm turbo build --filter=web`. Healthcheck unchanged.
3. Extract leaf packages with no behaviour change: `packages/config`, `packages/ui` (from `src/components`), `packages/domain` (from `src/domain` plus the types in `services/mock/data`).
4. Remove the dead `dataSource === "mock"` branches and orphaned legacy messaging UI files.
5. Error tracking and uptime check (O-05); per-user API rate limit in the dispatchers (S-16).

Rollback: each step is one PR; Railway settings are noted before each change so they can be restored. Exit: same build output, same tests, Railway deploys from the monorepo.

### Phase 3. Platform packages and database isolation
1. `packages/db`: one Postgres connection (session pooler) used by both Better Auth and app queries, with `withTenant(orgId, tx => …)` that runs `set local app.organization_id` and `set local role vardren_app`. The Supabase REST client stays available during the move; handlers migrate file by file.
2. `packages/permissions`: action registry (`name, input schema, capability, tenant scope, audit label`). The `/api/vardren` and `/api/suite` dispatchers look up the registry and enforce it before calling the handler. A test fails if any action lacks a policy.
3. `packages/auth`, `packages/audit`, `packages/validation`, `packages/records` extracted from `context.ts`, `suite.ts` and `lib/local-auth`.
4. RLS rollout (ADR 0003), one migration per table group: create role `vardren_app` (no `bypassrls`), add `organization_id = current_setting('app.organization_id')::uuid` policies, switch that group's handlers to `withTenant`, verify with isolation tests, then move on. Order: `suite_records` and history, `employees`/`employee_private`, `evidence_*`, `chat_*`, `operational_records`/`incidents`, the rest. Drop the stale `auth.uid()` policies (S-02) with a `down` that restores them.
5. Separate integration-secret encryption key with key IDs (S-13).

Rollback: each table group can be switched back to the service-role path by a flag without schema changes; policies are additive until the old path is removed. Exit: every tenant table is protected by RLS for request traffic; service role used only by the worker's cross-tenant jobs and migrations.

### Phase 4. Background worker, notifications and legacy data hardening
1. `apps/worker` on Railway as a second service, using pg-boss on the same Postgres (ADR 0004). Same image, different start command.
2. `packages/jobs`: typed job definitions, idempotency keys (`singletonKey`), retries with backoff, dead-letter queue, a failures view in the platform console, worker heartbeat.
3. Move the lone-worker sweep to a one-minute cron job in the worker; keep the web-process sweep behind `VARDREN_DISABLE_SAFETY_SWEEP` for one release as a fallback, then remove.
4. Notification outbox: business changes insert an outbox row in the same transaction; the worker sends email and push. Temporary password delivery moves to activation links (ADR 0006).
5. New scheduled jobs: licence, vetting and right-to-work expiry reminders; missed scheduled patrols; retention review (moved from `pg_cron` or kept there, decided by drift check).
6. Redaction worker image with Python 3.12 and FFmpeg, enabling the 501 endpoint.
7. Zod schemas for every legacy `operational_records` type, enforced on write (S-15).

Exit: no background work in the web process; every job is retried, idempotent and visible when it fails.

### Phase 5. Modules, duplicates and missing features
1. Extract `modules/*` one domain at a time, moving handlers out of `suite.ts`, `workspace.ts`, `field-ops.ts`, `chat.ts`. Each module ships its server tests and two-tenant tests. Suggested order: communications, evidence, workforce, hr, compliance, recruitment, operations, command, intelligence, the rest.
2. Retire legacy messaging (`communications.*` on `operational_records`) after confirming production has no unmigrated legacy channels. Expand/contract: read-only first, then remove routes, keep the rows.
3. Reconcile intelligence persons and vehicles (legacy JSON and suite collections) with a reversible copy migration that keeps the source rows.
4. Complete partial features in the priority Kyle sets (feature matrix 2.1).
5. New surfaces: `apps/client-portal` (named client accounts, published reports, service levels), `apps/careers` (public vacancies feeding Recruitment), `apps/admin` (platform console), officer PWA packaging. Commercial administration (quotes, invoices, subscriptions) designed in its own ADR first.
6. Playwright end-to-end suite for the critical journeys of each surface.

Each item is its own set of PRs with the gates in 5.2.

## 5.4 Sequencing and launch

Phase 1 is safe to run before launch because it changes no user flow, apart from small security fixes. Phases 2 to 5 should start once launch is stable; moving folders and database roles during a launch week adds risk with no customer benefit. This is the main timing decision for Kyle.
