# Vardren architecture: Phase 0

See also the [folder map](folder-map.md) for where code lives today.

Status: Phase 0 complete (audit and plan only). Written 15 December 2026 against `main` at `f3b6a1c`.
No application code, schema or production data was changed in this phase.

## Documents

| # | Document | What it answers |
| --- | --- | --- |
| 1 | [Repository audit](01-repository-audit.md) | What the code base is today, how it is built, deployed and checked, and where the structural debt is. |
| 2 | [Feature implementation matrix](02-feature-matrix.md) | For each product area: complete, partial, mocked, duplicated or missing, and whether it is tested. |
| 3 | [Dependency map](03-dependency-map.md) | How the layers and modules depend on each other, external services, and what has to move together. |
| 4 | [Security risk register](04-security-risk-register.md) | Tenant isolation, server-side authorisation, database-level isolation, secrets, the temporary password flow and more, each with a rating and a fix. |
| 5 | [Incremental migration plan](05-migration-plan.md) | The phases from today to a pnpm and Turborepo modular monorepo, each with entry and exit gates. |
| — | [Architecture decision records](adr/) | The key decisions, with options and consequences. |
| — | [Production drift check](sql/phase0-production-drift-check.sql) | Read-only SQL for the live database, so the plan starts from what production really has. |

## Summary

Vardren is a single Next.js 16 application (about 280 source files, 2.2 MB of TypeScript) on Railway, with Better Auth for sign-in and Supabase Postgres plus private storage for data. It is further along than most products at this stage: every one of the ten product areas has screens and a server path, the server checks permissions on every action, and there are 37 automated test files.

The main structural facts that shape the plan:

1. **Isolation is enforced by the application, not the database.** The server reaches Supabase with the service-role key, which bypasses row level security. Every tenant table has RLS switched on with no policies and browser roles revoked, so the public API cannot read anything, but a single missing `organization_id` filter in server code would expose another company's data. A static test (`tests/tenant-isolation.test.mjs`) guards this today. Database-level isolation is the largest security item in the plan.
2. **Three data models live side by side.** Legacy modules (incidents, statements, notebook, intelligence reports, medical, legacy messages) store client-built JSON in `operational_records`. The newer suite (HR, workforce, compliance, recruitment, payroll, clients, assets, patrols and more: 77 collections) uses a generic, config-driven `suite_records` engine. Some areas have dedicated tables (`employees`, `chat_*`, `evidence_*`, `incidents`). Business logic is spread across a few very large server files (`suite.ts` 95 KB, `workspace.ts` 53 KB, `chat.ts` 38 KB).
3. **There was no CI, no background worker and no runtime multi-tenant test.** *(Update, 21 December 2026: CI and two-company isolation tests now exist; see `.github/workflows/ci.yml` and [testing](../testing.md). There is still no background worker.)* Checks run by hand. The lone-worker sweep runs on a `setInterval` inside the web server. Unit tests cover domain rules well; server actions, HR, workforce, payroll and recruitment have no automated tests.
4. **Production state is not fully known.** The live database (`nltzkjredsydkajckila`) is not reachable from here, and some auth tables are created by the app at start-up instead of by migrations. The drift-check SQL should be run before any schema work.

## Proposed Phase 1 (smallest safe step)

Phase 1 changes no user-facing behaviour. It builds the safety net every later phase depends on:

- GitHub Actions CI that runs type check, lint, all test suites and a production build on every pull request.
- Clear the 40 existing lint errors (React hooks rules) so lint can be a hard gate.
- Security headers (HSTS, frame-ancestors, content type, referrer policy) and verified TLS on the auth database connection.
- Close the platform-console sign-up gap (risk S-05) and stop showing temporary passwords on screen when email fails (risk S-08).
- Run the drift check on production and record the result; move the start-up DDL for auth tables into a migration.
- Integration tests for the server permission layer against a disposable Postgres, starting with two-tenant isolation tests.

Details, gates and rollback for every phase are in the [migration plan](05-migration-plan.md).

## Phase 1 progress

Kyle asked for the issues to be fixed first. Done on this branch: CI on every pull request (O-01), lint errors cleared, two-company isolation tests for the suite's server actions and the skipped Better Auth tests now running (S-04), security headers (S-14), verified database TLS once `DATABASE_CA_CERT` is set (S-11), platform console sign-up gap closed (S-05), temporary passwords never shown to HR (S-08), the temporary-password gate on every authenticated endpoint and on Better Auth's own password change (S-09), and a migration for the auth tables created at start-up (S-12). Still open in Phase 1: Kyle runs the drift check (S-18) and the backup runbook (O-04).

## Decisions Kyle needs to make

1. **Monorepo timing.** Recommended: launch on the current single app, do Phase 1 now, and start the monorepo move (Phase 2) after launch traffic is stable. Moving folders before launch adds risk without user value.
2. **Database-level isolation approach** ([ADR 0003](adr/0003-database-tenant-isolation.md)). Recommended: a dedicated non-bypass Postgres role with RLS policies keyed on a per-transaction organisation setting, rolled out table by table.
3. **Background worker hosting** ([ADR 0004](adr/0004-background-worker.md)). Recommended: a second Railway service running a Postgres-backed job queue. This adds one Railway service to the bill.
4. **Temporary passwords** ([ADR 0006](adr/0006-account-activation-links.md)). Recommended: replace emailed passwords with single-use "set your password" links.
5. **Retire the legacy messaging path** in `operational_records` once production is confirmed to use only the new chat tables.
