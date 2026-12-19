# Local development environment with synthetic data

Signed-in screens need Postgres, Better Auth sessions and data. This environment builds a **disposable local** copy from the repository's own migrations and fills it with **invented** data, so every workspace can be rendered, tested and screenshotted without touching a hosted project or any customer record. Authentication and tenant isolation are not bypassed: accounts are created through Better Auth's real sign-up and two-factor enrolment, and sign-in uses the real password and TOTP endpoints.

## What it contains

| Piece | File | Notes |
| --- | --- | --- |
| Supabase stand-ins | `scripts/dev-db/00-supabase-shim.sql` | Roles `anon`, `authenticated`, `service_role`, minimal `auth` and `storage` schemas, a `cron` stub. Only for a plain local Postgres. |
| Migrations | `scripts/dev-db/migrate.sh` | Drops and recreates `vardren_dev`, applies every file in `supabase/migrations/` in order. Refuses any host that is not local. |
| API gateway | `scripts/dev-db/gateway.mjs` | Maps `/rest/v1/*` to a local PostgREST so `supabase-js` works unchanged. Storage and realtime are not provided. |
| Seed | `scripts/dev-db/seed.mjs` | Two organisations, 12 accounts, sites, employees, shifts, incidents, licences, training, leave, absence, vacancies, applicants, clients, chat. |
| Sign-in helper | `scripts/dev-db/login.mjs` | Password then TOTP; used by Playwright scripts. |
| Screenshots | `scripts/dev-db/screens.mjs` | Desktop, tablet and mobile captures, light or dark. |
| Reset | `scripts/dev-db/reset.sh` | Stops the app, rebuilds the database, restarts PostgREST, the gateway and `next dev`, then seeds. |

## One-time prerequisites

- PostgreSQL 16 (`initdb`, `pg_ctl`) and a running cluster on port 5439 with a `postgres` superuser that trusts local connections.
- A PostgREST binary (v12) at `/opt/postgrest/postgrest`, configured by `/tmp/pgrst.conf` (`db-schemas = "public"`, `db-anon-role = "anon"`, `jwt-secret`, `server-port = 3040`). Override with `POSTGREST_BIN` and `POSTGREST_CONF`.
- `.env.local` (git-ignored) with: `BETTER_AUTH_URL=http://localhost:3055`, a 48+ character `BETTER_AUTH_SECRET`, `DATABASE_URL=postgres://postgres@localhost:5439/vardren_dev?host=/tmp`, `SUPABASE_URL=http://127.0.0.1:3041`, `SUPABASE_SERVICE_ROLE_KEY` (a HS256 JWT with `{"role":"service_role"}` signed with the PostgREST secret), `PLATFORM_ADMIN_EMAILS=platform@example.test`, `VARDREN_ALLOW_PLATFORM_ADMIN_SIGNUP=1` (local only, so the synthetic platform administrator can register), `VARDREN_DISABLE_SAFETY_SWEEP=1`.

## Everyday use

```bash
npm run dev:db:reset                       # rebuild, restart services, seed
npm run dev:screens -- .dev/shots light    # screenshots into .dev/shots
```

Accounts, passwords and TOTP secrets are written to `.dev/accounts.json` (git-ignored). All use the password in `seed.mjs` and exist only in the local database. Sign in at `http://localhost:3055/login` with, for example, `admin@northgate-security.example.test`; the second factor is the TOTP for that account's secret.

## Organisations

- **Northgate Security (synthetic):** six sites, about 34 people, accounts for administrator, scheduler, HR manager, supervisor, controller, two officers and payroll.
- **Harbour Guarding (synthetic):** three sites, administrator, scheduler and an officer. It exists to check that nothing from Northgate is visible, and the reverse.
- A synthetic platform administrator (`platform@example.test`) for the console.

## Limits

- Storage uploads (evidence, documents) and realtime chat signals are not provided by the gateway, so those flows cannot be exercised here.
- No production data is read or written. The scripts refuse non-local databases; never point `DATABASE_URL` at a hosted project.
- Cerebras is not configured (`THEO_DATA_MODE` stays `off`).
