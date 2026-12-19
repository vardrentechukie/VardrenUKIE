# Single-domain routing

Vardren uses one domain (vardren.co.uk) and path-based routing. There are no per-application subdomains. The target structure is in `src/config/routes.ts` (the central route registry); this page records how it was reconciled with what existed.

## What exists today

| Address | What it is |
| --- | --- |
| `/`, `/platform`, `/modules`, `/modules/[slug]`, `/pricing`, `/security`, `/contact` | Marketing site (route group `(marketing)`). |
| `/login` | Sign-in. Rewrites to the same application as `/prototype` and `/app`. |
| `/company` and `/company/<application>/<section>` | The signed-in company workspace. Deep-linkable, refresh-safe. The company comes from the signed-in session, not the address. |
| `/<company>/<application>/<section>` | The older company address, kept so existing links and branded sign-in still work. |
| `/client`, `/support`, `/invite`, `/statement/approve`, `/api/*` | Unchanged. |

`/prototype` and `/app` still work. After sign-in on `/login`, `/prototype` or `/app` the address moves to `/company`.

In `/company/<application>/<section>` the application is a path segment (`workspaceSegments`): HR is `people`, Analytics is `reports`, Administration is `settings`, My Workplace is `my-work`, Client Portal is `client-portal`, the rest keep their names. The section is the existing section id, so `/company/people/employees`, `/company/workforce/roster` and `/company/operations/incidents` work today.

## What is not built

Everything else in the registry is marked `planned`: `/launchpad`, `/officer`, `/command` as a separate workspace, the `/client/*` portal pages, `/careers`, `/candidate`, `/theo`, `/account`, `/help`, `/api/v1`, and the deeper `/company/...` paths that do not match an existing section (for example `/company/workforce/forecasting`). They have no pages and must not be linked to or given placeholder pages. The first segments are reserved so no company can take them.

## Rules in force

- Signed-in areas (`/company`, `/officer`, `/command`, `/theo`, `/admin`, `/account`, `/launchpad`, `/candidate`, `/login`, `/prototype`, `/app`) are sent with `Cache-Control: private, no-store`. The service worker already never caches API responses or signed-in navigations.
- A URL is navigation only. Authentication, membership, module entitlement, capabilities and record access are checked on the server for every action, as before.
- Existing company slugs that equal a reserved first segment (for example `careers`, `theo`, `officer`, `command`, `resources`) would stop resolving. Check the `organizations` table before deploying.

## Decisions waiting

1. **Company names in addresses.** The current design takes the company from the address alone, which scopes the sign-in page and refuses to fall back to another company. Removing `/<company>` addresses moves branding and the company check to the session and the organisation picker, and removes branded sign-in. Not done yet.
2. **Separate workspaces** (`/officer` PWA, `/command`, `/candidate`, `/theo`, `/admin`, `/account`) are each a build of their own, including the officer manifest (start URL `/officer`, scope `/officer/`) and scoped service worker.

## Platform console (`/admin`)

Live pages: `/admin`, `/admin/organisations`, `/admin/organisations/[id]`, `/admin/organisations/[id]/entitlements`, `/admin/support`, `/admin/audit` and `/admin/system/health`. `/console` redirects to `/admin`. The layout decides on the server (platform administrator, two-step sign-in, device unlocked) and shows an ordinary not-found page to everyone else; every API action checks again. Changes need a fresh PIN and are written to `platform_audit`.

`/admin/users` lists platform users and their roles (owner, support, read only). Administrators named in `PLATFORM_ADMIN_USER_IDS` / `PLATFORM_ADMIN_EMAILS` are always owners; everyone else needs an active row in `platform_admins` (migration `20261219020000_platform_admins.sql`, applied by hand).

`/admin/security` shows two-step sign-in and PIN coverage per company as counts, and lets an owner sign everyone in a company out after a suspected compromise (PIN, reason, audited). Support codes now require a reason of at least 10 characters.

`/admin/theo/usage` shows Theo messages, tokens and cost per company (counts only) and lets an owner set a company's daily token and cost limits (migration `20261219030000_theo_org_limits.sql`). A company limit can only tighten the server-wide limits.

`/admin/system/jobs` shows the app's recurring checks (lone-worker, book-on, retention, policy reminders) and the database's pg_cron jobs. The app records each run in `job_status` through `trackJob` (migration `20261219040000_job_status.sql`); recording is best-effort and never changes what a job does. A job is "late" after three missed gaps (at least two minutes).

`/admin/announcements` publishes notices that appear as a banner inside company workspaces (migration `20261219050000_announcements.sql`). Published notices cannot be edited, only withdrawn; critical ones cannot be dismissed by people. Feature flags were left out on purpose: nothing in the product reads a flag yet, so a flag screen would do nothing.
