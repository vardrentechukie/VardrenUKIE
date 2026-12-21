# Vardren

**Your workforce. Your operations. One platform.**

Vardren is a multi-tenant workforce management and security operations platform for security providers and in-house security teams in the United Kingdom. It covers workforce and rostering, HR, recruitment and vetting, compliance, operations and incidents, command and control, intelligence, communications, client management, payroll and analytics, with an integrated AI colleague called Theo.

## Technology

Next.js (App Router) and React with strict TypeScript and Tailwind CSS. Supabase Postgres and private Storage for data, Better Auth for sign-in (application-owned, not Supabase Auth), Railway for hosting, Cerebras for Theo. Node.js 24.

## Quick start

```bash
npm ci
cp .env.example .env.local     # then fill in the values
PORT=3018 npm run dev
```

Every setting, and how to deploy on Railway, is in [docs/configuration.md](docs/configuration.md). There is no default password and no seeded administrator. To work with realistic screens without touching a hosted project, build the disposable local database with invented data: [docs/development-environment.md](docs/development-environment.md).

## Checks

```bash
npm run typecheck
npx eslint .
npm test              # security, documents, workflow and two-company isolation tests
npm run build
```

CI (`.github/workflows/ci.yml`) runs all of this on every pull request, plus the SQL regression tests against a database built from every migration, and the redaction tests. The full list of test groups is in [docs/testing.md](docs/testing.md).

## Repository map

| Path | What is in it |
| --- | --- |
| `src/app/` | Next.js routes: marketing site, `/login`, the signed-in `/company` workspace, `/admin` platform console, `/api/*`. |
| `src/prototype/` | The signed-in application screens (historic folder name, not a prototype). |
| `src/components/` | Shared UI: shell, patterns, marketing, admin console. |
| `src/domain/` | Pure business rules with no I/O. Most unit tests target this layer. |
| `src/server/` | Authenticated server logic: permissions, workspace operations, evidence, payroll, Theo. |
| `src/config/` | Brand, roles, route registry, application and collection definitions. |
| `supabase/` | Version-controlled migrations (`migrations/`), down scripts and edge functions. |
| `sql/` | SQL applied by hand with care (tenant isolation role, messaging retirement), each with a down script. |
| `scripts/` | Local database, redaction worker and SQL test runners. |
| `tests/` | Node test files, SQL regression files and two-company isolation tests. |
| `docs/` | Everything written down: start at [docs/README.md](docs/README.md). |

A longer guide to each folder and the rules between layers is in [docs/architecture/folder-map.md](docs/architecture/folder-map.md).

## Documentation

[docs/README.md](docs/README.md) is the index. The most useful starting points:

- [Architecture overview](docs/architecture/README.md) and [decision records](docs/architecture/adr/README.md)
- [Folder map](docs/architecture/folder-map.md)
- [Single-domain routing](docs/routing.md)
- [Configuration and deployment](docs/configuration.md)
- [Product and platform notes](docs/product-notes.md): authentication, evidence, offline records, workflows

## Working rules

- Tenant isolation is mandatory. Never trust an organisation id, role or permission sent by the browser.
- Database changes are new migrations in `supabase/migrations/`; applied migrations are never edited. See [ADR 0005](docs/architecture/adr/0005-database-migration-policy.md).
- Never run tests or scripts against a hosted Vardren project.
- User-facing text is in British English.
