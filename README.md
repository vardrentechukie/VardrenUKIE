# Vardren

**Your workforce. Your operations. One platform.**

Security workforce and operations management for security providers and in-house security teams across the UK and Ireland.

Vardren retains the existing Mobile, Command and portal design while using an application-owned authentication server and a private Supabase database/file backend.

## Run

Use Node.js 24. Vardren runs as a Next.js service on Railway or locally. Configure these variables in the Railway service’s **Variables** tab or in `.env.local` for local development.

| Variable | Purpose |
| --- | --- |
| `BETTER_AUTH_URL` | The app's exact public origin, for example `https://vardren.example.com` or `http://localhost:3018`. Its `www` or bare-domain twin is trusted automatically. |
| `BETTER_AUTH_TRUSTED_ORIGINS` | Optional. Extra addresses allowed to sign in, separated by commas, for example the `*.up.railway.app` domain. |
| `VARDREN_TRUST_RAILWAY_PROXY` | Set to `1` on Railway so rate limits use each visitor's real IP address. |
| `BETTER_AUTH_SECRET` | A persistent random secret of **at least 48 characters**, for example `openssl rand -hex 32`. Also encrypts integration credentials, so do not rotate it casually. |
| `DATABASE_URL` | The Supabase Postgres connection string. For the persistent Railway service, use the IPv4-compatible **session pooler** (port 5432). Server-only. |
| `DATABASE_CA_CERT` | Recommended. Supabase's SSL certificate (Project Settings > Database > SSL configuration), pasted as PEM text. With it the database connection is verified; without it the connection is encrypted but unverified and a start-up warning is logged. |
| `SUPABASE_URL` | The private backend project URL. |
| `SUPABASE_SERVICE_ROLE_KEY` | Server-only. Never give it a `NEXT_PUBLIC_` prefix. |
| `SUPABASE_PUBLISHABLE_KEY` | The publishable (anon) key. Used only so the browser can upload files over 3.5 MB straight to private storage with a short-lived signed URL. |
| `VARDREN_TRUST_RAILWAY_PROXY` | Set to `1` when all untrusted traffic comes through Railway’s HTTP proxy. Rate limiting uses Railway’s `X-Real-IP` header. Keep it off for local development or if untrusted callers can reach the service directly. |
| `CHAT_SIGNAL_SECRET` | Optional server-only secret of at least 32 characters for instant chat updates. |
| `PLATFORM_ADMIN_USER_IDS` | Optional comma-separated account IDs allowed into the platform console. When set, it replaces the email list. |
| `PLATFORM_ADMIN_EMAILS` | Optional comma-separated addresses allowed into the platform console. New accounts can never be created for these addresses, so each must already have an account. Set `VARDREN_ALLOW_PLATFORM_ADMIN_SIGNUP=1` briefly only to create one. |
| `NEXT_PUBLIC_VAPID_PUBLIC_KEY` | Optional public key for browser push notifications. Set before the build. |
| `VAPID_PRIVATE_KEY` | Optional server-only private key for browser push. Keep the existing key pair if push is already in use. |
| `VAPID_SUBJECT` | Optional contact URI for push, such as `mailto:support@example.com`. |
| `RESEND_API_KEY` | Optional. Sends invitation and witness approval emails through Resend. Without it, staff copy and share the private link. |
| `EMAIL_FROM` | Required with `RESEND_API_KEY`: a sender on a domain verified in Resend, for example `Vardren <no-reply@vardren.example.com>`. |
| `EMAIL_REPLY_TO` | Optional reply-to address for those emails. |
| `CRON_SECRET` | Optional secret (32+ characters) for `/api/cron/escalations`, a backup lone-worker sweep for an external scheduler. The app server already runs the sweep every minute. |

```bash
npm ci
PORT=3018 npm run dev
```

The public website is at `/`. The signed-in application is at `/app` (also reachable at `/prototype`). The first account can set up an organization and its first site. There is no default password or seeded administrator. Signup requires at least 12 password characters and displays private account recovery codes once.

## Deploying on Railway

1. Create a persistent service from the GitHub repository and select `main`. Railpack detects Node.js 24, builds with `npm run build`, and starts the app with `npm start`. Next.js binds to `0.0.0.0` and listens on Railway’s injected `PORT`.
2. Generate a Railway domain or connect your custom domain. Set `BETTER_AUTH_URL` to the chosen HTTPS origin before the production build so the sitemap and auth use the same domain. Add the other service variables above. For a cutover, reuse the existing Supabase project and `BETTER_AUTH_SECRET` to preserve accounts and encrypted integration credentials.
3. In the service’s **Deploy** settings, set **Healthcheck Path** to `/api/health`. It verifies that the HTTP server is ready to accept requests.
4. Ensure the SQL migrations in `supabase/migrations/` are applied to the backend. On first use the authentication server creates any missing private auth tables. Retention and chat maintenance use the schedules already defined in those migrations.

Website enquiries from `/contact` are saved to `vardren_demo_requests`. Larger evidence and document uploads go directly to private storage using `SUPABASE_PUBLISHABLE_KEY`.

## Local authentication

Better Auth manages salted password hashes, HTTP-only cookies, persistent server sessions and authenticator verification. Sessions have an absolute eight-hour lifetime. Sign-out, password changes and account recovery revoke sessions. Authentication requests have persistent rate limits and origin checks.

Accounts, password hashes, sessions and hashed recovery codes are stored in the project's Supabase Postgres database (`DATABASE_URL`), in tables that the public Supabase API roles cannot read. Sessions persist across application restarts.

Account security supports password changes, TOTP enrollment, replacing backup/recovery codes and signing out other devices. Account recovery uses a saved recovery code rather than an email provider. Successful recovery invalidates old recovery codes, revokes sessions and resets authenticator enrollment.

Supabase Auth is not used by the app. The browser does not receive database credentials or Supabase sessions. All workspace and evidence requests go through the local server, which validates the session, organization membership and capabilities. Direct application-table access by Supabase’s browser roles is revoked. Application user IDs reference `app_users`, not `auth.users`.

With proxy trust disabled, requests share rate-limit buckets. Enable per-client limits on Railway only when the web service uses public HTTP ingress, has no public TCP proxy, and trusts every service that can reach it over the private network.

## Database and evidence

Apply every migration in `supabase/migrations/` in order. The linked project is Vardren (`evvohjojhiskocopejhv`, London). Preserve historical migrations; the later migrations replace the earlier Supabase Auth identity boundary.

The backend stores organization data, sites, shifts, incidents, operational collections, form drafts, clinical reports, signatures, evidence and audit history. Locked notebook and clinical content is protected against rewriting. Sensitive medical, safeguarding and statement data is checked by server-owned permissions.

Evidence originals go into the private `vardren-evidence` bucket and receive a SHA-256 hash. Playback uses short-lived URLs; integrity verification downloads and rehashes the original. Approved external shares use the deployed `evidence-share` function and are revocable. A file URL already issued by that function can remain usable for up to 60 seconds after revocation.

A bearer share link does not independently verify the recipient’s identity or prevent a viewer from saving content.

## Offline records

Pending operational records are AES-GCM encrypted in IndexedDB with non-extractable, browser-stored keys, scoped to the account and organization. They survive page reloads and retry after reconnection. The Activity screen shows pending writes and real local/server conflicts. Resolving a conflict requires an explicit choice; a stale write cannot silently replace a newer server version.

Deleting browser site data also deletes unsynced records and their encryption keys. Offline queueing currently covers operational records; evidence file uploads require a connection. Opening the app after a browser restart still requires access to the running app server and a valid local session/sign-in.

## Witness approvals

The officer prepares a private link for a saved witness statement. The witness can read the frozen statement, sign it or request corrections. Tokens expire after seven days; only their hashes are stored. Responses are committed atomically with the statement state and audit record, and a token cannot be reused to submit another response.

Links are generated for the current app origin. To share with someone on another device, run the app at an origin reachable by that person and configure `BETTER_AUTH_URL` accordingly. If `RESEND_API_KEY` and `EMAIL_FROM` are set and the officer enters the witness's email, the link is also emailed. Otherwise no email is sent. There is no Supabase Auth callback to configure.

## Media redaction

Redaction in `api` mode requires a separate Python 3.12+ and FFmpeg worker. The Redact action is disabled in the web service and its endpoint returns 501. The processing code is in `src/server/media-process.ts` and `scripts/setup-redaction.sh`.

## Checks

CI (`.github/workflows/ci.yml`) runs all of these on every pull request, plus two-company isolation tests, the SQL regression files against a local database built from every migration, and the redaction tests with FFmpeg.

```bash
npm run typecheck
npm test                 # security, documents, workflows and isolation tests
npm run test:security
npm run test:redaction
npx tsc --noEmit
npx eslint src
npm run build
```

`tests/security-access.sql` verifies the database’s local-auth boundary without creating user data.

Device management (MDM wipe) and external police or ambulance integrations remain outside these completed integrations. Vardren does not call emergency services.

### Frontline workflows

- **Clocking in and out.** Officers clock in and out from the mobile home screen. Each clock-in creates a server-timestamped attendance record with the method and, if the officer allows it, their location. Managers create submitted timesheets for a period from completed attendance under Workforce → Timesheets; hours above contracted hours show as overtime. Approved timesheets flow into the payroll export.
- **Patrols.** Officers start a patrol from a route set up in Patrols & Response and record each checkpoint by scanning its QR code with the camera, tapping an NFC tag (Android Chrome), or typing the printed code. A tag that cannot be scanned can be recorded manually with a reason. Finishing with missed checkpoints requires a reason and is flagged for supervisors.
- **Lone working.** Lone-worker timers run on the server. When a timer passes its due time without a check-in, the app server marks it overdue within a minute and alerts controllers and supervisors in the app and by push, even if the officer's phone is off. Requests for a colleague create an assistance request in Command and alert control.
- **Exports.** Evidence chain-of-custody reports, statement copies and patient report handover copies download as branded PDFs and the export is recorded.

## Structure

- `src/lib/local-auth/`: local account and session configuration.
- `src/server/`: authenticated permissions, workspace operations, evidence, recovery and media processing.
- `src/app/api/`: same-origin API routes and token-authenticated witness responses.
- `src/lib/offline-outbox.ts`: encrypted durable pending writes.
- `src/prototype/`: the existing screens, connected through service contracts.
- `supabase/`: database migrations and public bearer-link functions.
- `scripts/redaction/`: deterministic media processing and pinned Python dependencies.

### Organisation administration

Open **Administration** from the desktop portal or mobile Profile. Organisation settings, module availability, terminology, role permissions, forms, incident categories, approval assignments, link expiry, retention review periods, legal holds, branding and session policy are saved with revision checks. Users, site assignments, qualifications, sites, communications channels and session revocation use real organisation records. Invitations generate private seven-day links for local accounts; no invitation email is sent. Members can start direct channels with another active member. Only the participants can access the messages; administrators can see channel membership, and participants cannot be changed after creation.

In-app notification rules apply to new events; failed delivery is logged and does not roll back the underlying record. Deputy roster data can be previewed by an administrator using a configured Deputy installation and encrypted access token. The preview is read-only and does not import shifts. CCTV and body-worn video can also be imported from a direct HTTPS video link when the source allows browser cross-origin downloads; automatic vendor synchronisation and other provider adapters still require implementation. The retention review list calculates due records when refreshed. A daily 02:00 UTC review also records aggregate counts; it does not destroy records. Clinical and person review periods are not included. Devices lists server sessions and supports revocation; it does not perform an MDM wipe.

Regression SQL uses rolled-back fixtures: `tests/administration-access.sql` checks membership controls, `tests/document-history.sql` checks history capture, `tests/document-upload.sql` checks atomic upload and audit, and `tests/retention-review.sql` checks review counts and legal holds. `tests/security-access.sql` checks browser roles cannot directly access server-owned data. Run `npm run test:documents`, `npm run test:workflows` and `npm run test:security` for local checks.

Shift handovers can be accepted by another authorised officer assigned to the site. Acceptance is recorded with the account and server time. This acknowledgement does not close a shift.

### Operational documents

Open Documents on mobile to browse published documents for the current site. Supervisors and control staff can create site-specific drafts from the built-in assignment instructions, operating procedure, risk assessment, emergency plan, briefing and blank templates. Administrators can also publish organisation-wide documents. Drafts are restricted to document managers. Open a document to read or download a PDF or text copy; templates can also be downloaded as PDFs from the template chooser. PDF pages include the organisation name, the logo configured in Admin → Branding, and a confidential footer; prior versions are preserved when a document changes. Saving a published document as a draft removes it from the published library until it is republished. The templates provide headings for local authors to complete; they are not approved operational procedures. Supervisors can upload PDF, UTF-8 text, PNG or JPEG files up to 10 MB; signed-in users with access can download the original. PDF notes create a new draft copy with an appended page, leaving the original unchanged; editing existing PDF page text is not implemented. The PDF font supports Latin text; for unsupported characters the app offers a text download.

### Security operations and communications

The live workspace defaults to security operations. Specialist clinical and event apps are hidden from the launcher unless enabled in Administration; hiding apps does not remove their records or change their permissions. The live overview and CSV reports use records available to the signed-in account.

The daily occurrence book creates server-timestamped, site-scoped entries with the authenticated author and an atomic audit record. Entries cannot be edited or deleted; add a correction as a new entry. Recording requires a connection. Previously created entries without a site remain labelled as legacy, and only their author, supervisors or control can see them. The view and export contain up to the latest 1,000 accessible entries.

Team members can start one-to-one direct messages with active colleagues. Only the two participants can read their conversation. They can also create a private group by choosing a name (2–120 characters) and 1–29 active colleagues; the creator is added automatically, only the members can read the group, and its members cannot be changed afterwards. Retrying a group submission reuses its request ID, so a dropped response does not create a duplicate. In both cases, administrators can see channel membership but do not automatically gain access to its messages. New site channels are restricted to their assigned site; older site channels without a site assignment remain organisation-wide. Channel scope and direct participants cannot be changed after creation. Messages refresh while communications is open, without replacing unsent local changes. Per-user unread counts cover the latest 1,000 loaded messages. File attachments support PDF, UTF-8 text, PNG and JPEG up to 10 MB and require a connection.
