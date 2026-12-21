# Deploying Vardren on Railway

A step-by-step checklist. Everything here is done in the Railway and Supabase dashboards. No secrets go in the repository.

## Before you start

- *Update, 21 December 2026:* production is the Supabase project `nltzkjredsydkajckila`. The project named below, **Opero** (`evvohjojhiskocopejhv`, London), was the original target: as of 15 December 2026 it had every migration, the private `vardren-evidence` bucket and the retention jobs, but no organisations. Check which project you are pointing at before applying anything, and do not touch Opero without Kyle's go-ahead ([ADR 0005](architecture/adr/0005-database-migration-policy.md)).
- Railway builds from the `main` branch. Merge any pull request you want live before deploying.

## 1. Create the service

1. In Railway, choose **New Project → Deploy from GitHub repo** and pick `vardrentechukie/VardrenUKIE`.
2. Open the service, go to **Settings → Source** and check the branch is `main`.
3. Under **Settings → Build** leave the builder as **Railpack**. It reads `"node": "24.x"` from `package.json`, runs `npm ci` and `npm run build`. If the build command box is empty, Railpack uses `npm run build`.
4. Under **Settings → Deploy**:
   - **Start command:** `npm start` (Railpack uses it by default).
   - **Healthcheck path:** `/api/health`
   - **Restart policy:** On failure
5. Keep **one replica**. The lone-worker safety sweep runs inside the app server; more replicas are safe (the update is guarded), but they are not needed.

## 2. Find the values you need from Supabase

In Supabase, open the **Opero** project.

| Value | Where to find it |
| --- | --- |
| `DATABASE_URL` | **Connect** (top bar) → **Session pooler** → copy the URI (port 5432) and put your database password in it. Use the session pooler, not the direct connection: Railway needs the IPv4 pooler. |
| `SUPABASE_URL` | **Project Settings → Data API** → Project URL (`https://evvohjojhiskocopejhv.supabase.co`). |
| `SUPABASE_SERVICE_ROLE_KEY` | **Project Settings → API Keys** → the secret / `service_role` key. Server only. |
| `SUPABASE_PUBLISHABLE_KEY` | **Project Settings → API Keys** → the publishable (anon) key. |

## 3. Add the variables in Railway

Service → **Variables** → **Raw Editor**, then paste and fill in.

### Required: the app will not start or sign anyone in without these

| Variable | Value |
| --- | --- |
| `BETTER_AUTH_URL` | The public address, exactly, with `https://` and no trailing slash. Use the Railway domain from step 4 first; change it when your own domain is live. |
| `BETTER_AUTH_SECRET` | A random secret of at least 48 characters. Generate one on your own computer with `openssl rand -hex 32` (64 characters). Keep a copy somewhere safe: changing it signs everyone out and makes saved integration credentials unreadable. |
| `DATABASE_URL` | From step 2. |
| `SUPABASE_URL` | From step 2. |
| `SUPABASE_SERVICE_ROLE_KEY` | From step 2. |
| `SUPABASE_PUBLISHABLE_KEY` | From step 2. Needed for uploads over 3.5 MB. |
| `VARDREN_TRUST_RAILWAY_PROXY` | `1`, as long as the service is only reached through Railway's public domain (no TCP proxy). This gives each visitor their own rate limit. |

### Recommended

| Variable | Why |
| --- | --- |
| `NEXT_PUBLIC_VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT` | Push notifications, including lone-worker and emergency alerts to control. Generate a key pair on your own computer with `npx web-push generate-vapid-keys`. Set `VAPID_SUBJECT` to `mailto:` plus a support address. The public key is built into the app, so redeploy after setting it. |
| `PLATFORM_ADMIN_EMAILS` | Your own sign-in email, to reach the platform console at `/admin`. |
| `CHAT_SIGNAL_SECRET` | A random secret of at least 32 characters (`openssl rand -hex 24`) for instant chat updates. Without it, chat refreshes every 20 seconds. |

### Optional

| Variable | Why |
| --- | --- |
| `RESEND_API_KEY`, `EMAIL_FROM`, `EMAIL_REPLY_TO` | Email invitations and witness links through Resend. Without them, staff copy and share the private links. |
| `CRON_SECRET` | Only if you add an external scheduler as a backup for the lone-worker sweep. |

## 4. Domain

1. Service → **Settings → Networking → Generate Domain**. You get an address like `vardren-production.up.railway.app`.
2. Set `BETTER_AUTH_URL` to that address (with `https://`) and redeploy.
3. For your own domain: **Networking → Custom Domain**, enter it (for example `app.vardren.co.uk`), and add the DNS record Railway shows at your domain registrar. Once Railway shows it as active, change `BETTER_AUTH_URL` to the custom domain and redeploy. Sign-in cookies, invitation links, witness links and the sitemap all use this value. The `www` and bare versions of the domain both work. To keep the Railway address working too, add it to `BETTER_AUTH_TRUSTED_ORIGINS` (comma-separated).
4. Set `VARDREN_TRUST_RAILWAY_PROXY` to `1` so sign-in rate limits use each visitor's IP address.

## 5. Deploy and check

1. Click **Deploy**. The build takes a few minutes. The deploy is marked healthy when `/api/health` answers.
2. Open `https://<your domain>/api/health`. It should show `{"status":"ok"}`.
3. Open `https://<your domain>/` for the website and `/app` for the application.
4. Create the first account (password at least 12 characters). **Save the recovery codes shown once.** Then set up the organisation and its first site.
5. In Administration, turn on the authenticator app (TOTP) for your account.

## If something goes wrong

Open **Deployments → View Logs** and search for `[startup]` and `[auth]`. Each line names the variable, the problem and the fix, and never prints a secret. For example:

- `[startup] Sign-in configuration looks complete.` means the three sign-in variables are in place.
- `AUTH_SECRET_SHORT`: `BETTER_AUTH_SECRET` is under 48 characters. Generate a new one with `openssl rand -hex 32`.
- `DB_PASSWORD_PLACEHOLDER`, `DB_URL_INVALID`, `DB_PASSWORD_WRONG`, `DB_POOLER_USER`, `DB_DIRECT_IPV6`: fix `DATABASE_URL` as the line says. A password with `@ # / ? :` must be URL-encoded, or reset to letters and numbers.
- `Lone-worker sweep failed: Invalid API key` (or `permission denied`): `SUPABASE_SERVICE_ROLE_KEY` is wrong or is the publishable key.

- **"Authentication is not configured"** in the logs: `BETTER_AUTH_SECRET`, `BETTER_AUTH_URL` or `DATABASE_URL` is missing.
- **"Invalid origin"** or sign-in loops: the address in the browser is not `BETTER_AUTH_URL` (or its www/bare twin). Change `BETTER_AUTH_URL`, or add the address to `BETTER_AUTH_TRUSTED_ORIGINS`.
- **`Invalid path specified in request URL`** from the lone-worker sweep: `SUPABASE_URL` has a path on the end. It must be exactly `https://<project-ref>.supabase.co`.
- **Database connection errors:** use the session pooler URI (port 5432) and check the password in it.
- **Push not arriving:** the VAPID public key was added after the build. Redeploy.
