# Configuration and deployment

Every setting is an environment variable. Set them in the Railway service's **Variables** tab, or in `.env.local` for local development. [`.env.example`](../.env.example) is the complete list, including the Theo variables, which are explained in [architecture/theo.md](architecture/theo.md) and [architecture/theo-go-live.md](architecture/theo-go-live.md). No secret is ever committed.

## Environment variables

Use Node.js 24. Configure these variables in the Railway service’s **Variables** tab or in `.env.local` for local development.

| Variable | Purpose |
| --- | --- |
| `BETTER_AUTH_URL` | The app's exact public origin, for example `https://vardren.example.com` or `http://localhost:3018`. Its `www` or bare-domain twin is trusted automatically. |
| `BETTER_AUTH_TRUSTED_ORIGINS` | Optional. Extra addresses allowed to sign in, separated by commas, for example the `*.up.railway.app` domain. |
| `VARDREN_TRUST_RAILWAY_PROXY` | Set to `1` on Railway so rate limits use each visitor's real IP address. |
| `BETTER_AUTH_SECRET` | A persistent random secret of **at least 48 characters**, for example `openssl rand -hex 32`. Also encrypts integration credentials, so do not rotate it casually. |
| `DATABASE_URL` | The Supabase Postgres connection string. For the persistent Railway service, use the IPv4-compatible **session pooler** (port 5432). Server-only. |
| `DATABASE_CA_CERT` | Recommended. Supabase's SSL certificate (Project Settings > Database > SSL configuration), pasted as PEM text. With it the database connection is verified; without it the connection is encrypted but unverified and a start-up warning is logged. |
| `VARDREN_DB_ISOLATION` | Optional. Database-level company isolation. `suite` runs the suite and employee tables and `evidence` runs the evidence tables (comma-separate to enable both) as the restricted `vardren_app` role, so the database itself refuses another company's rows. Run `sql/tenant-isolation-suite.sql` on the database first. Leave unset to keep the previous behaviour. |
| `VARDREN_ISOLATION_POOL_SIZE` | Optional. Connections for isolated queries (default 5). |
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
| `DEMO_NOTIFY_EMAILS` | Who is emailed for each website contact or demo request. Falls back to `PLATFORM_ADMIN_EMAILS`. Requests are saved in `vardren_demo_requests` whether or not email is configured. |
| `EMAIL_FROM` | Required with `RESEND_API_KEY`: a sender on a domain verified in Resend, for example `Vardren <no-reply@vardren.example.com>`. |
| `EMAIL_REPLY_TO` | Optional reply-to address for those emails. |
| `CRON_SECRET` | Optional secret (32+ characters) for `/api/cron/escalations`, a backup lone-worker sweep for an external scheduler. The app server already runs the sweep every minute. |

The Theo (`THEO_*`, `CEREBRAS_API_KEY`) variables are not repeated in the table above; see `.env.example`.

## Deploying on Railway (summary)

1. Create a persistent service from the GitHub repository and select `main`. Railpack detects Node.js 24, builds with `npm run build`, and starts the app with `npm start`. Next.js binds to `0.0.0.0` and listens on Railway’s injected `PORT`.
2. Generate a Railway domain or connect your custom domain. Set `BETTER_AUTH_URL` to the chosen HTTPS origin before the production build so the sitemap and auth use the same domain. Add the other service variables above. For a cutover, reuse the existing Supabase project and `BETTER_AUTH_SECRET` to preserve accounts and encrypted integration credentials.
3. In the service’s **Deploy** settings, set **Healthcheck Path** to `/api/health`. It verifies that the HTTP server is ready to accept requests.
4. Ensure the SQL migrations in `supabase/migrations/` are applied to the backend. On first use the authentication server creates any missing private auth tables. Retention and chat maintenance use the schedules already defined in those migrations.

Website enquiries from `/contact` are saved to `vardren_demo_requests`. Larger evidence and document uploads go directly to private storage using `SUPABASE_PUBLISHABLE_KEY`.

The full checklist, including the Supabase dashboard steps, is in [deploy-railway.md](deploy-railway.md).
