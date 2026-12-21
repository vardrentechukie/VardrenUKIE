# Folder map

Where things live and which direction dependencies may point. The longer rationale is in [ADR 0002](adr/0002-layering-and-module-boundaries.md); the staged plan for a modular monorepo is in [05-migration-plan.md](05-migration-plan.md). **The structure below is today's, not the target.**

## Layers

Dependencies point downwards only.

```text
src/app (routes, API handlers)
  -> src/prototype, src/components (screens and UI)
     -> src/services (contracts the screens call)  ->  src/app/api  ->  src/server
        src/server (permissions, workspace, evidence, payroll, Theo)
           -> src/domain (pure rules)  ->  src/lib, src/config
```

Route handlers authenticate, validate, authorise and call a server function. Business rules belong in `src/domain` (no I/O, easy to test), not in route handlers or React components.

## `src/`

| Folder | Contents |
| --- | --- |
| `app/(marketing)` | Public website: `/`, `/platform`, `/modules`, `/pricing`, `/security`, `/contact`. |
| `app/company` | Signed-in company workspace, `/company/<application>/<section>`. |
| `app/[org]` | Older company address kept for existing links ([routing.md](../routing.md)). |
| `app/admin`, `app/console` | Platform console for Vardren staff. |
| `app/api` | Same-origin API: `auth`, `chat`, `documents`, `evidence`, `suite`, `theo`, `platform`, `cron`, `health` and others. |
| `app/client`, `app/invite`, `app/statement`, `app/support` | Client portal entry, invitations, witness approvals, support. |
| `prototype/` | Signed-in screens. The name is historic; `suite/` holds the HR, workforce and compliance screens, `mobile/` the officer screens. |
| `components/` | Shared shell, UI patterns, marketing and admin components, brand marks. |
| `domain/` | Pure business rules: pay calculation, leave, absence, attendance, patrols, retention, recruitment, Theo prompt and limits. |
| `server/` | Authenticated operations. `tenant-db.ts` and `database.ts` are the data access boundary; `workspace.ts` and `suite.ts` hold the generic record engines; `theo/` is the AI backend. |
| `services/` | `contracts.ts` (what screens may call) and `api/` (HTTP implementation). |
| `config/` | `brand.ts`, `roles.ts`, `routes.ts` (route registry), `suite/` (applications and collections), `forms/`. |
| `lib/` | Framework-free helpers: CSV, offline outbox, local auth configuration. |
| `styles/`, `stories/` | Design tokens and Storybook stories. |

## Elsewhere

| Path | Contents |
| --- | --- |
| `supabase/migrations/` | Ordered, timestamped migrations. Applied ones are never edited ([ADR 0005](adr/0005-database-migration-policy.md)). |
| `supabase/migrations-down/` | Down scripts for risky migrations. |
| `supabase/functions/` | Edge functions for public bearer links (`evidence-share`, `statement-approval`). |
| `sql/` | Reviewed SQL applied by hand, each with a `.down.sql` (tenant isolation role, messaging retirement). |
| `scripts/dev-db/` | Disposable local Postgres with synthetic data. Refuses non-local hosts. |
| `scripts/redaction/` | Python media redaction worker. |
| `public/` | Static assets, manifest, service worker (`sw.js`), offline page. |
| `tests/` | `*.test.mjs` (Node), `*.sql` (database), `isolation/` (two-company), `e2e/`, `support/` (doubles). See [testing.md](../testing.md). |
| `.github/workflows/` | CI. |

## Structure guards

These tests fail if structure drifts, so change them deliberately: `tests/company-routes.test.mjs`, `tests/routing.test.mjs`, `tests/tenant-isolation.test.mjs` (reserved top-level routes and organisation filters), `tests/nav-redirects.test.mjs`, `tests/brand.test.mjs`, `tests/design-tokens.test.mjs`.
