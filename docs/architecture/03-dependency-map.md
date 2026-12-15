# 3. Dependency map

Generated from the import graph of `src/` (script logic: every `import`/`export from`/`import()` with `@/` or relative paths, grouped by top-level folder). Counts are number of import statements.

## 3.1 Layers today

```mermaid
flowchart TD
  pages["app/pages (routes)"] --> proto["prototype/* (all signed-in screens)"]
  pages --> components
  api["app/api (20 route handlers)"] -->|72| server["server/* (logic + data access)"]
  api --> domain
  api --> lib
  proto -->|~350| components["components (ui, patterns, shell)"]
  proto --> services["services (API client + contracts)"]
  proto --> domain["domain (pure rules)"]
  proto --> config["config (roles, apps, collections, forms)"]
  proto -. "type only" .-> server
  services --> domain
  services --> config
  server -->|30| domain
  server -->|11| config
  server -->|18| lib["lib (auth, outbox, helpers, db types)"]
  server -. "types" .-> mock["services/mock/data (types only)"]
  domain -. "types" .-> mock
  domain --> config
  components --> lib
```

### Rule check

| Rule | Status |
| --- | --- |
| `domain` must not import `server`, `app` or UI | Holds. Two `domain` files import types from `services/mock/data` (`admin.ts`, `message-thread.ts`) |
| `server` must not import UI | Holds |
| UI must not import `server` at runtime | Holds. `prototype/store.tsx` and `lib/brand-store.ts` import the `PublicBrand` **type** from `server/brand-types.ts` |
| Feature UI folders should not import each other freely | **Does not hold.** `prototype/mobile` imports from 12 other feature folders; `prototype/portal` from 9. The UI is one tightly connected graph, which is why it should move as one app first and be split later |

## 3.2 Server modules and what they own

| Server module | Actions | Tables | External services | Future package |
| --- | --- | --- | --- | --- |
| `context.ts`, `auth-session.ts`, `password-gate.ts`, `secure-access.ts` | session, permission context, step-up PIN, device lock | `organization_members`, `profiles`, `sites`, `organization_settings`; Better Auth `session`, `vardren_devices`, `vardren_pins`, `vardren_session_locks`, `vardren_stepups`, `vardren_temp_passwords` | — | `@vardren/auth`, `@vardren/permissions` |
| `lib/local-auth/*` | Better Auth instance, start-up DDL | Better Auth tables + `vardren_*` | Postgres via `pg` (`DATABASE_URL`) | `@vardren/auth` |
| `database.ts` | service-role client | all | Supabase REST (`SUPABASE_URL`, service role) | `@vardren/db` |
| `suite.ts` | `suite.*`, `employees.*`, `workforce.*`, `hr.*`, `compliance.*`, `recruitment.*`, `payroll.*`, `home.*`, `calendar.*` | `suite_records`, `suite_record_history`, `suite_counters`, `employees`, `employee_private`, `tenant_entitlements` | Resend | split: `@vardren/records` (engine) + `modules/hr`, `modules/workforce`, `modules/compliance`, `modules/recruitment`, `modules/payroll` |
| `field-ops.ts` | `attendance.*`, `timesheets.generate`, `patrols.*`, `safety.*` | `suite_records` | Web Push | `modules/workforce`, `modules/patrols`, `modules/command` |
| `workspace.ts` | `session.*`, `operational.*`, `incidents.*`, `occurrences.*`, `communications.*` (legacy), `documents.*`, `statements.*`, `handovers.*`, `emergency.*`, `push.*`, `references.*`, `clientLinks.*`, `links.*` | `operational_records`, `incidents`, `communication_reads`, `document_versions`, `statement_approvals`, `push_subscriptions`, `record_links`, `reference_sequences`, `emergency_alerts`, `organizations`, `sites` | Resend, Web Push | split: `modules/operations`, `modules/documents`, `modules/statements`, tenancy in `@vardren/tenancy` |
| `chat.ts`, `chat-signal.ts`, `message-integrity.ts` | `chat.*` | `chat_*` | Chat signal (optional), Web Push | `modules/communications` |
| `evidence.ts`, `media-process.ts`, `redaction.ts`, `staged-upload.ts` | `evidence.*`, uploads | `evidence_items`, `evidence_custody_events`, `evidence_shares`; bucket `vardren-evidence` | Supabase Storage, edge function `evidence-share` | `modules/evidence`, `@vardren/storage`, worker job for redaction |
| `administration.ts`, `settings.ts` | `admin.*` | `organization_settings`, `organization_members`, `organization_invites`, `sites`, `audit_events` | Deputy API (preview) | `modules/admin` |
| `onboarding.ts`, `company-profile.ts` | `onboarding.*` | `organization_profiles` | — | `modules/admin` |
| `employee-accounts.ts` | create account, reset, change temporary password | Better Auth `user`, `account`, `session`; `vardren_temp_passwords`; `employees`, `organization_members` | Resend | `@vardren/auth` (account lifecycle) + `modules/hr` (trigger) |
| `platform.ts` | `/api/platform`, support codes | `organizations`, `tenant_entitlements`, `support_codes`, `platform_audit` | — | `apps/admin` + `modules/platform` |
| `brand.ts` | branding, entitlements, reference formats | `tenant_brand_*`, `tenant_reference_formats` | Storage | `modules/branding` |
| `email.ts`, `email-templates.ts` | email sending | — | Resend | `@vardren/notifications` |
| `push.ts`, `notifications.ts` | push, in-app notifications | `push_subscriptions`, `operational_records` (notifications) | Web Push | `@vardren/notifications` |
| `recovery.ts`, `rate-limit.ts` | recovery codes, attempt counting | `vardren_recovery`, `vardren_limits` | — | `@vardren/auth` |

## 3.3 External services and configuration

| Service | Used for | Variables | Failure behaviour today |
| --- | --- | --- | --- |
| Supabase Postgres (REST) | All app data | `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY` | Requests fail with 500; start-up logs warn |
| Postgres (direct, `pg`) | Better Auth and private auth tables | `DATABASE_URL` | Sign-in fails; start-up diagnostics |
| Supabase Storage | Evidence, documents, brand assets, chat files | same as REST, plus `SUPABASE_PUBLISHABLE_KEY` for signed uploads | Upload fails |
| Supabase Edge Functions | Evidence share, statement approval | deployed separately | — |
| `pg_cron` | Retention review (02:00 UTC), chat retention | in migrations | Silent if extension missing |
| Resend | Invitations, witness links, temporary passwords, demo notifications | `RESEND_API_KEY`, `EMAIL_FROM`, `EMAIL_REPLY_TO` | Logged, not retried; temporary password falls back to screen |
| Web Push | Alerts | `NEXT_PUBLIC_VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT` | In-app only |
| Deputy | Roster preview | per-company encrypted token | Error shown |
| Railway | Hosting, proxy, healthcheck | `VARDREN_TRUST_RAILWAY_PROXY`, `PORT` | — |

## 3.4 npm dependencies (runtime)

`next 16.5.0`, `react 19.3.1`, `better-auth 1.7.30`, `@supabase/supabase-js 2.120.0`, `pg 8`, `zod 4`, `react-hook-form 7`, `radix-ui`, `lucide-react`, `recharts 3`, `pdf-lib` + `@pdf-lib/fontkit`, `web-push`, `@noble/hashes`, `class-variance-authority`, `clsx`, `tailwind-merge`, fonts. Small and mainstream; nothing to replace. No job queue, no test framework beyond `node:test`, no Playwright.

## 3.5 What must move together

- `config/roles.ts` + `context.ts` capability building + `config/suite/collections.ts` read/write lists form one permission model. They move together into `@vardren/permissions`.
- `config/suite/*` + the engine parts of `suite.ts` (`clean`, `readable`, `writable`, transitions, history) move together into `@vardren/records`.
- `services/contracts.ts` and `services/api` are the client side of every server action. They move with the UI app, and their types should come from the module packages so client and server cannot drift.
- `lib/supabase/database.types.ts` is generated; it belongs in `@vardren/db` and should be regenerated in CI from migrations.
