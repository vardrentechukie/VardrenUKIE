# Testing

CI (`.github/workflows/ci.yml`) has three jobs: **checks** (type check, lint, tests, build), **database** (every migration applied from zero, SQL regression tests, database-level isolation tests) and **redaction** (media redaction with FFmpeg). Strategy and rationale: [ADR 0007](architecture/adr/0007-testing-strategy.md).

| Command | What it runs |
| --- | --- |
| `npm run typecheck` | `tsc --noEmit`. |
| `npx eslint .` | Lint. Errors fail CI. |
| `npm test` | `test:security`, `test:documents`, `test:workflows` and `test:isolation` together. |
| `npm run test:security` | Better Auth hashing, lockout, MFA, offline outbox, database TLS, platform admins. |
| `npm run test:documents` | Document files, integrity, PDF output. |
| `npm run test:workflows` | Domain rules and structure guards (routes, navigation, access matrix, chat, HR, payroll and more). The file list is in `package.json`. |
| `npm run test:isolation` | Two-company tests for server actions against test doubles in `tests/support/`. With `TENANT_TEST_DATABASE_URL` set to a disposable database they also run against real Postgres. |
| `npm run test:sql` | `tests/*.sql` regression files. Needs `SQL_TEST_DATABASE_URL` (a disposable database with every migration applied). Each file rolls back its own fixtures. The script refuses hosted Vardren projects. |
| `npm run test:redaction` | Media redaction. Needs `npm run setup:redaction`, Python 3.12 and FFmpeg. |
| `npm run test:e2e` / `npm run test:visual` | Playwright end-to-end and component visual baselines (`tests/e2e`, `tests/visual`). |

## Adding a test

A new `tests/*.test.mjs` file runs only when it is listed in the `test:workflows` (or another) script in `package.json`. Add it there, or CI will not run it.

## Never

- Point a test at production or any hosted Vardren project.
- Use real customer data in fixtures. Local development data is synthetic ([development-environment.md](development-environment.md)).
- Disable a failing test to get a green build.
