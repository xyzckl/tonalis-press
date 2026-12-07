<div align="center">

# Tonalis Press

**Serverless Material Design 3 Expressive Web Portal & Launch-Page CMS on Cloudflare Workers + D1**

[English](./README.md) | [简体中文](./README.zh-CN.md) · [Deployment Guide (EN)](./docs/DEPLOYMENT.md) | [部署文档 (中文)](./docs/DEPLOYMENT.zh-CN.md)

[![Deploy to Cloudflare](https://deploy.workers.cloudflare.com/button)](https://deploy.workers.cloudflare.com/?url=https://github.com/xyzckl/tonalis-press)

[![License: Apache-2.0](https://img.shields.io/badge/License-Apache%202.0-blue.svg)](./LICENSE)
[![Cloudflare Workers](https://img.shields.io/badge/Cloudflare-Workers%20%2B%20D1-F38020?logo=cloudflare&logoColor=white)](https://developers.cloudflare.com/workers/)
[![Material Design 3](https://img.shields.io/badge/Design-Material%20Design%203%20Expressive-6750A4)](https://m3.material.io/)

</div>

---

## Visual Showcase

| Expressive Portal Home (Dark · Monet Expressive) | Component Museum & Motion Lab (Light) |
| :---: | :---: |
| ![Portal Home Dark](./docs/screenshots/portal-home-dark.png) | ![Component Museum Light](./docs/screenshots/design-preview-light.png) |

| Mobile-First Admin Block Editor (`/admin`) | Visual, Monet & Engine Studio (`/admin`) |
| :---: | :---: |
| ![Admin Block Editor](./docs/screenshots/admin-block-editor.png) | ![Admin Monet Studio](./docs/screenshots/admin-monet-studio.png) |

| Custom MD3 404 Page (`HTTP 404`) | Extreme 320px Mobile Adaptation (Zero Overflow) |
| :---: | :---: |
| ![Custom 404 Page](./docs/screenshots/custom-404-md3.png) | <img src="./docs/screenshots/mobile-320px-dark.png" alt="Mobile 320px View" width="240" /> |

---

## Why Tonalis Press?

**Tonalis Press** is a fully standalone, open-source-first serverless CMS engineered for dynamic web portals, project hubs, and launch pages — pairing **Edge SSR SEO** with a detailed, Pixel-inspired **Material Design 3 (Material You + Material 3 Expressive)** web design system.

### Key Capabilities

- **True Official Google Monet Dynamic Color (Zero Fixed Palettes)**:
  - Bundles Google's official [`@material/material-color-utilities`](https://github.com/material-foundation/material-color-utilities) (Apache-2.0, zero external CDN dependency).
  - Runs `QuantizerCelebi` + `Score.score` directly on wallpaper pixels to extract **3–4 distinct Pixel-style candidate seed colors** and derive 45+ WCAG-compliant MD3 color roles across 360° HCT space.
  - Supports native Monet algorithms: `Tonal Spot`, `Expressive`, `Vibrant`, `Fidelity`, `Content`, `Neutral`, and `Monochrome`.
  - **Zero hardcoded `#hex` colors** and **zero heavy drop shadows** across all stylesheets.
- **Continuous Interruptible Dual-Spring Physics & Expressive Shapes**:
  - Stateful `(x, v)` 1D & 2D sub-stepped spring engine: **Spatial Springs** (mild overshoot for press corner contraction, hover float, 3-bar hamburger-to-`×` morph, desktop nav sliding pill, switches, segmented pills, FAQ push-down, and hover polygon morphing) and **Effects Springs** (critical damping `1.0`, strictly zero overshoot for **perceptual HCT-space** Light ⇄ Dark & Monet color crossfades).
  - Never zeroes velocity or jumps when interrupted mid-flight; includes a live **Interactive Dual-Spring Phase Track** on `/design-preview`.
  - **12 parameterized 64-point Bezier polygons** (`soft-burst`, `cookie-4`, `cookie-7`, `cookie-8`, `cookie-9`, `cookie-12`, `clover-4`, `rounded-diamond`, `squircle`, `arch`, `slanted`, `pill`) powering a calmly paced Android 16 expressive loader, tap-to-morph Hero badges, and visual anchors, paired with a zero-CDN **Material Symbols Rounded SVG** icon system.
  - Browser titles inherit the configured site name when using starter defaults; the favicon uses the configured logo or a themed site monogram.
  - Google Photos-style **drag-to-dismiss & keyboard-stepped View Transitions Lightbox**, sticky TOC sliding pill scrollspy, reading progress bar, 2D spring surface specular sheen, admin-configurable **Max FPS** (`30 / 60 / 90 / 120 / Unlimited`), `Page Visibility API` auto-sleep, `prefers-reduced-motion`, and independent **iOS Safari `<input type="checkbox" switch>` Taptic Engine** haptics.
- **"Everything is a Container" (10 MD3 Presets + Auto-Containerized Markdown)**:
  - Presets: **Hero**, **Bento Grid** (strict DOM order, equal-height stretch, zero `dense`/masonry), **Markdown + Sticky TOC**, **Bookmarks**, **Gallery + View Transitions Lightbox**, **Release / Download Card**, **Code / Command Card**, **Changelog Timeline**, **FAQ Accordion**, and **Split Feature**.
  - Markdown images, standalone links, callouts (`[!NOTE]`–`[!CAUTION]`), code blocks, and tables automatically upgrade into concentric-corner MD3 containers.
- **Modern Browser Baseline (2024+)**: Chrome/Chromium and Edge 121+, Firefox 122+, Safari and iOS Safari 17.4+. Older identifiable browser versions see a dedicated update page with an explicit continue option; browser zoom remains available.
- **Safari Liquid Glass & Extreme Viewport Adaptation**:
  - Full-bleed `top: -60px; height: calc(100lvh + 180px)` wallpaper layer, dynamic Monet `html`/`body` root canvas, single-layer `backdrop-filter` discipline, landscape safe-area `max()` merging, `@container` card scaling, and responsive layouts down to `320px`.
- **Edge SSR + Mobile-First React 19 Admin (`/admin`)**:
  - Public routes render full semantic HTML at the edge with a 300-second Cloudflare Cache API TTL; writes invalidate keys in the current data center, while other regions may serve cached content until expiry.
  - Visitors see a restrained experience with only a smart **two-state Light ⇄ Dark toggle** (auto-follows OS, zero FOUC).
  - Single-hand mobile-friendly Admin SPA with vertical collapsible block cards, per-block & per-card quick visibility toggles, starter templates, page duplication, live draft preview, **last 10 revision snapshots with one-click rollback**, full-block 404 editor plus configurable 403/410/500 guidance pages, dynamic Edge Access Control rules with live UA tester, and **one-click JSON / Markdown full-site backup export**.
  - Admin pages inherit the configured site name, logo, wallpaper, and Monet dynamic colors. The Component Museum at `/design-preview` has its own public visibility setting; when disabled, visitor URLs and its OG image return 404 while authenticated admins can still preview with `?preview=1`.
- **Complete SEO & Security Redlines**:
  - Dynamic `/sitemap.xml` (auto-switches to `sitemap-index.xml` above 1,000 URLs), `/robots.txt`, `/rss.xml`, automatic `JSON-LD` (`WebSite`, `BlogPosting`, `SoftwareApplication`, `BreadcrumbList`), dynamic 1200×630 MD3 SVG OG images (`/og/:slug.svg`), async **IndexNow** push, 301 redirects, and D1-backed root verification files.
  - 100% parameterized D1 SQL, constant-time password verification, HMAC-SHA256 `HttpOnly; Secure; SameSite=Strict` sessions, IP exponential-backoff login rate limiting, CSRF origin checks, per-request CSP `nonce`, SSRF guards, strict XSS sanitization, and clean open-source isolation (zero personal data or preset rules in Git).

---

## Architecture

```mermaid
flowchart LR
  Visitor["Visitor / Crawler"] --> Edge["Cloudflare Worker (Hono)"]
  Edge --> Rules["Verification Files · Access Rules · 301 Redirects"]
  Rules --> Cache["Cloudflare Cache API"]
  Cache --> SSR["Edge SSR Renderer (HTML + JSON-LD + Monet Fallback)"]
  SSR --> D1["Cloudflare D1 (SQLite)"]
  SSR --> PublicRT["Public MD3 Runtime (Monet + Springs + Morph + Haptics)"]
  AdminUser["Admin (Mobile / Desktop)"] --> AdminSPA["React 19 Admin SPA (/admin/*)"]
  AdminSPA --> AdminAPI["Authenticated Admin API (/api/admin/*)"]
  AdminAPI --> D1
  AdminAPI --> R2["Cloudflare R2 (Optional Media)"]
  AdminAPI --> Purge["Targeted Cache Purge + IndexNow"]
```

---

## Quick Deployment

### Option 1: One-Click Deploy to Cloudflare Workers (Recommended)

[![Deploy to Cloudflare](https://deploy.workers.cloudflare.com/button)](https://deploy.workers.cloudflare.com/?url=https://github.com/xyzckl/tonalis-press)

1. Click **Deploy to Cloudflare** above. Cloudflare clones this repo to your GitHub/GitLab account, provisions a new **D1** database automatically, builds the client assets, applies all D1 migrations, and deploys the Worker.
2. Enter your own high-entropy **Secrets** directly in the deploy form (intentionally blank by design — never pre-filled with placeholders; the Worker also refuses weak/placeholder secrets at runtime) or under **Settings → Variables and Secrets**:
   - `ADMIN_PASSWORD` — strong administrator password (at least 8 characters, recommended 16+).
   - `SESSION_SECRET` — random 64-character hex string for HMAC-SHA256 session signing (`openssl rand -hex 32`).
3. Visit `https://<your-worker-url>/admin` to authenticate and complete the **3-Step Setup Wizard**.

For full instructions (CLI deploy, optional R2 media storage, Turnstile, Cloudflare Access, custom domains, and upgrades), see the **[Deployment Guide](./docs/DEPLOYMENT.md)**.

### Option 2: Local Development

```bash
# 1. Install dependencies
npm install

# 2. Configure local secrets (.dev.vars is gitignored; values in .dev.vars.example are blank by design)
cp .dev.vars.example .dev.vars
# Edit .dev.vars and fill in ADMIN_PASSWORD (>= 8 chars) and SESSION_SECRET (`openssl rand -hex 32`)

# 3. Apply D1 schema locally
npm run db:migrate:local

# 4. Build client bundles & launch local Workers dev server
npm run dev
```

Local URLs:
- Public Portal: `http://127.0.0.1:8787/`
- Component Museum & Motion Lab: `http://127.0.0.1:8787/design-preview`
- Admin SPA & Setup Wizard: `http://127.0.0.1:8787/admin`

Run quality checks anytime:
```bash
npm run build   # Build Admin + Public bundles & run strict TypeScript check
npm test        # Run unit, security, CSS compliance & real SQLite E2E Worker tests
```

---

## Documentation & Community

- [简体中文介绍 (Chinese README)](./README.zh-CN.md)
- [Deployment Guide (English)](./docs/DEPLOYMENT.md)
- [部署与运维文档 (中文)](./docs/DEPLOYMENT.zh-CN.md)
- [Contributing Guide](./CONTRIBUTING.md)
- [Security Policy](./SECURITY.md)
- [Third-Party Licenses](./THIRD_PARTY_LICENSES.md)

## License

Released under the [Apache License 2.0](./LICENSE). Bundled `@material/material-color-utilities` is also licensed under Apache-2.0 (Copyright Google LLC); see [THIRD_PARTY_LICENSES.md](./THIRD_PARTY_LICENSES.md).
