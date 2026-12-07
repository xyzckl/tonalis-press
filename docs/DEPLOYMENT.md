# Tonalis Press — Deployment & Operations Guide

[English](./DEPLOYMENT.md) | [简体中文](./DEPLOYMENT.zh-CN.md) · [Back to README](../README.md)

This guide covers every way to deploy **Tonalis Press** to Cloudflare Workers + D1, from zero-CLI one-click deployment to custom domains, optional R2 media storage, Cloudflare Turnstile, and Cloudflare Access (Zero Trust).

---

## Method 1: One-Click Deploy to Cloudflare Workers (Zero CLI)

[![Deploy to Cloudflare](https://deploy.workers.cloudflare.com/button)](https://deploy.workers.cloudflare.com/?url=https://github.com/xyzckl/tonalis-press)

### Step 1 — Authorize & Provision
1. Click **Deploy to Cloudflare** (make sure the URL points to your own public or forked GitHub repository).
2. Sign in to Cloudflare and connect your GitHub/GitLab account.
3. Cloudflare reads [`wrangler.jsonc`](../wrangler.jsonc) automatically:
   - Clones the repository to your account.
   - Provisions a brand-new **Cloudflare D1** database bound to `DB`.
   - Runs the `deploy` script from [`package.json`](../package.json):
     ```bash
     npm run build:client && npm run db:migrate:remote && wrangler deploy
     ```
     which builds both the public MD3 runtime and React 19 Admin SPA, applies all D1 migrations to your new database via the `DB` binding, and deploys the Worker.

### Step 2 — Enter Your Own Strong Secrets (Never Pre-Filled)
> **Zero Default Credentials**: `.dev.vars.example` intentionally leaves `ADMIN_PASSWORD=` and `SESSION_SECRET=` **blank**, so the Cloudflare One-Click Deploy form never pre-fills insecure placeholder secrets. In addition, the Worker runtime actively refuses empty, short (< 8 chars), or known placeholder values with HTTP `503`.

Fill in both secret fields during the One-Click Deploy wizard (or later under **Cloudflare Dashboard → Workers & Pages → `tonalis-press` → Settings → Variables and Secrets**):

| Secret Name | Required | Description |
| :--- | :---: | :--- |
| `ADMIN_PASSWORD` | **Yes** | Strong administrator login password (at least 8 characters; 16+ recommended; compared using constant-time SHA-256 + `timingSafeEqual`). |
| `SESSION_SECRET` | **Yes** | Random 64-character hex string used for HMAC-SHA256 session cookie signing. |
| `TURNSTILE_SITE_KEY` | Optional | Cloudflare Turnstile site key for login bot protection. |
| `TURNSTILE_SECRET_KEY` | Optional | Cloudflare Turnstile secret key verified server-side. |

Generate a strong `SESSION_SECRET` locally:
```bash
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

### Step 3 — Complete the Authenticated 3-Step Setup Wizard
1. Open `https://<your-worker>.workers.dev/` — you will see a clean neutral **"Tonalis Press Ready to Initialize"** card (with `noindex` automatically enabled).
2. Open `https://<your-worker>.workers.dev/admin` and log in with `ADMIN_PASSWORD`.
3. Complete the 3-step Setup Wizard:
   - **Step 1**: Enter your site name, domain (`siteUrl`), optional logo & expressive polygon frame, initial Monet seed color, and algorithm variant.
   - **Step 2**: Choose a starter template for your Home Page (automatically creates an editable MD3 Custom 404 page as well).
   - **Step 3**: Confirm and launch — the Setup Wizard permanently locks and `noindex` is lifted from your published Home Page.

### Supported browsers

The minimum supported versions are Chrome/Chromium and Edge 121+, Firefox 122+, and Safari/iOS Safari 17.4+. Older identifiable browser versions are redirected to `/unsupported-browser`, where visitors can update or explicitly continue for the current browser session. Unknown user agents are not blocked.

---

## Method 2: Manual Deployment via Wrangler CLI

### Prerequisites
- Node.js 20+ (Node 22 recommended)
- A Cloudflare account (Free tier is sufficient for Workers + D1)

### Commands

```bash
# 1. Clone and install dependencies
git clone https://github.com/xyzckl/tonalis-press.git
cd tonalis-press
npm install

# 2. Authenticate Wrangler with Cloudflare
npx wrangler login

# 3. Create your D1 database
npx wrangler d1 create tonalis-press-db
```

Copy the returned `database_id` into a gitignored local override file (`cp wrangler.jsonc wrangler.local.jsonc`) so your personal IDs and custom routes never pollute Git commits or cause merge conflicts on upstream pulls:

```jsonc
"d1_databases": [
  {
    "binding": "DB",
    "database_name": "tonalis-press-db",
    "database_id": "<PASTE-YOUR-D1-DATABASE-ID>",
    "migrations_dir": "migrations"
  }
]
```

> Tip: `wrangler.local.jsonc` is listed in `.gitignore`. Deploy with `npx wrangler d1 migrations apply DB --remote -c wrangler.local.jsonc && npm run build:client && npx wrangler deploy -c wrangler.local.jsonc` (or edit `wrangler.jsonc` directly on a private fork — `npm test` accepts valid real D1 UUIDs locally and only enforces the template placeholder under `CI=true`).

Then configure secrets, migrate D1, and deploy:

```bash
# 4. Set production secrets
npx wrangler secret put ADMIN_PASSWORD
npx wrangler secret put SESSION_SECRET

# 5. Build client assets, apply D1 migrations, and deploy
# (`npm run build` automatically runs `wrangler types` before `tsc --noEmit` on fresh clones)
npm run deploy
```

### Reproducible Deployment Checklist (When Moving to a New Machine)
If you redeploy from a fresh clone on another machine, only **4 environment-specific items** differ from the upstream template:
1. **D1 `database_id`**: Point `d1_databases[0].database_id` to your Cloudflare D1 UUID.
2. **Custom Domain / `routes`**: Bind your domain in Cloudflare Dashboard or configure `routes` in `wrangler.local.jsonc`.
3. **Secrets (`ADMIN_PASSWORD` & `SESSION_SECRET`)**: Stored encrypted in Cloudflare (never in Git); re-apply only when creating a new Worker.
4. **Optional Bindings**: Uncomment `r2_buckets` (`MEDIA`) if using R2 uploads, or set `"workers_dev": true` if you want `*.workers.dev` active alongside a custom domain.

---

## Optional Enhancements

### 1. Enable Cloudflare R2 Media Storage (Uploads in Admin)
By default, Tonalis Press runs with **zero R2 requirement** so one-click deployment works even on accounts without R2 enabled. To enable direct image uploads inside the Admin Block Editor:

1. Create an R2 bucket:
   ```bash
   npx wrangler r2 bucket create tonalis-press-media
   ```
2. Uncomment the `r2_buckets` block in [`wrangler.jsonc`](../wrangler.jsonc) (or `wrangler.local.jsonc`):
   ```jsonc
   "r2_buckets": [
     {
       "binding": "MEDIA",
       "bucket_name": "tonalis-press-media"
     }
   ]
   ```
3. Redeploy (`npm run deploy`). Uploaded images will automatically be served at `/media/<year-month>/<uuid>.<ext>` with immutable long-term caching.

### 2. Custom Domain & `workers.dev` Behavior
In **Cloudflare Dashboard → Workers & Pages → `tonalis-press` → Settings → Domains & Routes**, click **Add → Custom Domain** and enter your domain (e.g., `portal.example.com`). Then update **Main Domain (`siteUrl`)** inside `/admin` → **SEO & Backup** so `canonical`, `sitemap.xml`, `robots.txt`, `rss.xml`, and `IndexNow` use your custom domain.

> **Why did `*.workers.dev` return 404 after binding a custom domain?** When custom domains or `routes` are configured, Wrangler disables the default `*.workers.dev` endpoint automatically. This is expected Cloudflare behavior. If you still want `*.workers.dev` accessible alongside your custom domain, explicitly set `"workers_dev": true` in `wrangler.jsonc` (or `wrangler.local.jsonc`) and redeploy.

### 3. Rotating Admin Password & Session Secret
Tonalis Press stores credentials exclusively in Cloudflare Workers Secrets (never in D1):
- **Change Password**: Update `ADMIN_PASSWORD` in **Cloudflare Dashboard → Settings → Variables and Secrets** or run `npx wrangler secret put ADMIN_PASSWORD`. The old password stops working immediately.
- **Force-Logout All Sessions**: Rotate `SESSION_SECRET` (`npx wrangler secret put SESSION_SECRET`) to immediately invalidate every active admin cookie.

### 4. Cloudflare Access (Zero Trust) for `/admin`
Tonalis Press natively detects `Cf-Access-Jwt-Assertion` + `Cf-Access-Authenticated-User-Email` headers. You can protect `/admin/*` and `/api/admin/*` behind Cloudflare Zero Trust Access for SSO / Passkey / GitHub / Google login on top of password authentication.

### 5. Backups, Migrations & Upgrades
- **Full Site Backup**: Open `/admin` → **SEO & Backup** → click **Export Full JSON Backup** or **Export Markdown Archive**.
- **Upgrading**: Pull the latest upstream code and run `npm run deploy` (or push to your connected GitHub branch for automatic Cloudflare Workers Builds deployment).
