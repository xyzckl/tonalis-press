import { describe, expect, it } from "vitest";
import { readdirSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
// @ts-expect-error Node 22 built-in experimental sqlite module
import { DatabaseSync } from "node:sqlite";
import worker, { type AppEnv } from "../src/worker/index";

/**
 * Lightweight D1Database adapter backed by Node 22's real native SQLite engine (`node:sqlite`),
 * applying the repository migrations for end-to-end Worker and D1 testing.
 */
function createSqliteD1(): D1Database {
  const sqlite = new DatabaseSync(":memory:");
  const migrationsDir = resolve(process.cwd(), "migrations");
  const migrationFiles = readdirSync(migrationsDir)
    .filter((file) => file.endsWith(".sql"))
    .sort();
  for (const migrationFile of migrationFiles) {
    sqlite.exec(readFileSync(join(migrationsDir, migrationFile), "utf8"));
  }

  const makeStmt = (sql: string, params: unknown[] = []): D1PreparedStatement => ({
    bind(...values: unknown[]) {
      return makeStmt(sql, values);
    },
    async first<T = Record<string, unknown>>(colName?: string): Promise<T | null> {
      const stmt = sqlite.prepare(sql);
      const row = stmt.get(...(params as never[])) as Record<string, unknown> | undefined;
      if (!row) return null;
      if (colName) return (row[colName] as T) ?? null;
      return row as T;
    },
    async all<T = Record<string, unknown>>(): Promise<D1Result<T>> {
      const stmt = sqlite.prepare(sql);
      const results = stmt.all(...(params as never[])) as T[];
      return {
        results,
        success: true,
        meta: {
          duration: 0,
          size_after: 0,
          rows_read: results.length,
          rows_written: 0,
          last_row_id: 0,
          changed_db: false,
          changes: 0,
        },
      };
    },
    async run<T = Record<string, unknown>>(): Promise<D1Result<T>> {
      const stmt = sqlite.prepare(sql);
      const info = stmt.run(...(params as never[]));
      return {
        results: [] as T[],
        success: true,
        meta: {
          duration: 0,
          size_after: 0,
          rows_read: 0,
          rows_written: Number(info.changes ?? 0),
          last_row_id: Number(info.lastInsertRowid ?? 0),
          changed_db: Number(info.changes ?? 0) > 0,
          changes: Number(info.changes ?? 0),
        },
      };
    },
    raw: (async <T = unknown[]>(): Promise<T[]> => {
      const stmt = sqlite.prepare(sql);
      const rows = stmt.all(...(params as never[])) as Record<string, unknown>[];
      return rows.map((r) => Object.values(r)) as T[];
    }) as D1PreparedStatement["raw"],
  });

  return {
    prepare(query: string) {
      return makeStmt(query);
    },
    async exec(query: string) {
      sqlite.exec(query);
      return { count: 1, duration: 0 };
    },
    async batch<T = unknown>(statements: D1PreparedStatement[]): Promise<D1Result<T>[]> {
      const out: D1Result<T>[] = [];
      for (const s of statements) {
        out.push(await s.all<T>());
      }
      return out;
    },
    withSession() {
      throw new Error("not implemented in test stub");
    },
    async dump() {
      return new ArrayBuffer(0);
    },
  } as unknown as D1Database;
}

function createTestEnv(): AppEnv {
  const db = createSqliteD1();
  const assets = {
    async fetch(input: RequestInfo | URL): Promise<Response> {
      const url = new URL(typeof input === "string" ? input : input instanceof URL ? input.toString() : input.url);
      if (url.pathname === "/admin.html") {
        return new Response(
          "<!doctype html><html><head><title>Tonalis Press Admin</title></head><body><div id='admin-root'></div></body></html>",
          {
            status: 200,
            headers: { "Content-Type": "text/html; charset=utf-8" },
          },
        );
      }
      if (url.pathname === "/assets/public.css") {
        return new Response("/* public css */", { status: 200, headers: { "Content-Type": "text/css" } });
      }
      return new Response("Not Found", { status: 404 });
    },
  } as unknown as Fetcher;

  return {
    DB: db,
    ASSETS: assets,
    ADMIN_PASSWORD: "e2e-strong-password",
    SESSION_SECRET: "e2e-session-signing-secret-64-chars",
  };
}

function createMockCtx(): ExecutionContext {
  const pending: Promise<unknown>[] = [];
  return {
    waitUntil(p: Promise<unknown>) {
      pending.push(p);
    },
    passThroughOnException() {},
    props: {},
  } as unknown as ExecutionContext;
}

describe("Tonalis Press Full End-to-End Worker + D1 Integration", () => {
  const ORIGIN = "https://portal.example";

  it("executes complete lifecycle: uninitialized -> auth/rate-limit/CSRF -> 3-step setup -> CRUD/revisions -> SEO -> redirects/verification -> silent access rules -> backup export", async () => {
    const env = createTestEnv();
    const ctx = createMockCtx();
    const call = (path: string, init?: RequestInit) =>
      worker.fetch(new Request(`${ORIGIN}${path}`, init), env, ctx);

    // 1. Uninitialized state
    const landingRes = await call("/");
    expect(landingRes.status).toBe(200);
    expect(landingRes.headers.get("X-Robots-Tag")).toBe("noindex, nofollow");
    expect(landingRes.headers.get("Content-Security-Policy")).toContain("nonce-");
    expect(landingRes.headers.get("Strict-Transport-Security")).toContain("max-age=31536000");
    const landingHtml = await landingRes.text();
    expect(landingHtml).toContain("viewport-fit=cover");
    expect(landingHtml).toContain("Tonalis Press 站点待初始化");
    expect(landingHtml).toContain("--md-sys-color-primary:");
    expect(landingHtml).toContain('type="image/svg+xml" href="/favicon.svg?v=');

    const faviconRes = await call("/favicon.svg");
    expect(faviconRes.status).toBe(200);
    expect(faviconRes.headers.get("Content-Type")).toContain("image/svg+xml");
    expect(await faviconRes.text()).toContain(">TP</text>");

    const publicCssRes = await call("/assets/public.css?v=bust123");
    expect(publicCssRes.status).toBe(200);
    expect(publicCssRes.headers.get("Cache-Control")).toContain("must-revalidate");

    const missingAssetRes = await call("/assets/nonexistent.css");
    expect(missingAssetRes.status).toBe(404);
    expect(missingAssetRes.headers.get("Cache-Control")).toBe("no-store");

    const robotsPre = await call("/robots.txt");
    expect(await robotsPre.text()).toContain("Disallow: /");

    // /design-preview & dynamic SVG OG
    const museumRes = await call("/design-preview");
    expect(museumRes.status).toBe(200);
    const museumHtml = await museumRes.text();
    expect(museumHtml).toContain("tp-expressive-loader");
    expect(museumHtml).toContain("tp-bento-grid");
    expect(museumHtml).toContain("tp-faq-list");
    expect(museumHtml).toContain('data-open="false"');

    const ogRes = await call("/og/design-preview.svg");
    expect(ogRes.status).toBe(200);
    expect(ogRes.headers.get("Content-Type")).toContain("image/svg+xml");
    expect(await ogRes.text()).toContain("1200");

    // 2. Security: unauthenticated setup blocked, CSRF rejected, rate limit exponential backoff
    const unauthSetup = await call("/api/admin/setup", {
      method: "POST",
      headers: { Origin: ORIGIN, "Content-Type": "application/json" },
      body: JSON.stringify({ siteName: "Hijack" }),
    });
    expect(unauthSetup.status).toBe(401);

    const csrfBad = await call("/api/auth/login", {
      method: "POST",
      headers: { Origin: "https://evil.example", "Content-Type": "application/json" },
      body: JSON.stringify({ password: "e2e-strong-password" }),
    });
    expect(csrfBad.status).toBe(403);

    // 3 failed logins from IP A trigger exponential lockout on 4th
    for (let i = 0; i < 3; i++) {
      const fail = await call("/api/auth/login", {
        method: "POST",
        headers: {
          Origin: ORIGIN,
          "Content-Type": "application/json",
          "CF-Connecting-IP": "203.0.113.10",
        },
        body: JSON.stringify({ password: "wrong-password" }),
      });
      expect(fail.status).toBe(401);
    }
    const locked = await call("/api/auth/login", {
      method: "POST",
      headers: {
        Origin: ORIGIN,
        "Content-Type": "application/json",
        "CF-Connecting-IP": "203.0.113.10",
      },
      body: JSON.stringify({ password: "e2e-strong-password" }),
    });
    expect(locked.status).toBe(429);

    // Valid login from IP B
    const loginRes = await call("/api/auth/login", {
      method: "POST",
      headers: {
        Origin: ORIGIN,
        "Content-Type": "application/json",
        "CF-Connecting-IP": "203.0.113.20",
      },
      body: JSON.stringify({ password: "e2e-strong-password" }),
    });
    expect(loginRes.status).toBe(200);
    const setCookie = loginRes.headers.get("Set-Cookie") ?? "";
    expect(setCookie).toContain("tp_admin_session=");
    expect(setCookie).toContain("HttpOnly");
    expect(setCookie).toContain("SameSite=Strict");
    expect(setCookie).toContain("Secure");
    const cookieHeader = setCookie.split(";")[0]!;

    const adminHeaders = {
      Origin: ORIGIN,
      Cookie: cookieHeader,
      "Content-Type": "application/json",
    };

    // 3. Complete Authenticated 3-Step Setup Wizard
    const setupRes = await call("/api/admin/setup", {
      method: "POST",
      headers: adminHeaders,
      body: JSON.stringify({
        siteName: "Tonalis Studio",
        siteTagline: "Expressive MD3 Portal",
        siteUrl: ORIGIN,
        seedColor: "#3d6657",
        variant: "expressive",
        templateId: "portal-home",
      }),
    });
    expect(setupRes.status).toBe(200);

    const errorPageBootstrap = await call("/api/admin/bootstrap", {
      headers: { Cookie: cookieHeader },
    });
    const errorPageData = (await errorPageBootstrap.json()) as {
      errorPages: Array<{ statusCode: number }>;
    };
    expect(errorPageData.errorPages.map((page) => page.statusCode)).toEqual([403, 410, 500]);

    const save403 = await call("/api/admin/error-pages/403", {
      method: "PUT",
      headers: adminHeaders,
      body: JSON.stringify({
        statusCode: 403,
        title: "此区域需要权限",
        description: "请联系管理员获取访问权限。",
        actionLabel: "查看帮助",
        actionHref: "/help",
      }),
    });
    expect(save403.status).toBe(200);
    const rejectExternalErrorLink = await call("/api/admin/error-pages/403", {
      method: "PUT",
      headers: adminHeaders,
      body: JSON.stringify({
        title: "此区域需要权限",
        description: "请联系管理员获取访问权限。",
        actionLabel: "离开站点",
        actionHref: "https://example.com",
      }),
    });
    expect(rejectExternalErrorLink.status).toBe(400);

    // Setup permanently locked after first completion
    const setupAgain = await call("/api/admin/setup", {
      method: "POST",
      headers: adminHeaders,
      body: JSON.stringify({ siteName: "Again" }),
    });
    expect(setupAgain.status).toBe(409);

    // Public home now renders initialized SSR with JSON-LD WebSite
    const homeRes = await call("/");
    expect(homeRes.status).toBe(200);
    expect(homeRes.headers.get("X-Robots-Tag")).toBeNull();
    const homeHtml = await homeRes.text();
    expect(homeHtml).toContain("Tonalis Studio");
    expect(homeHtml).toContain("<title>Tonalis Studio</title>");
    expect(homeHtml).toContain('"@type":"WebSite"');
    expect(homeHtml).toContain(`<link rel="canonical" href="${ORIGIN}/" />`);

    const updateBrand = await call("/api/admin/settings", {
      method: "PUT",
      headers: adminHeaders,
      body: JSON.stringify({ siteName: "XYZCKL", logoUrl: "/brand.svg" }),
    });
    expect(updateBrand.status).toBe(200);
    const rebrandedHome = await call("/");
    const rebrandedHomeHtml = await rebrandedHome.text();
    expect(rebrandedHomeHtml).toContain("<title>XYZCKL</title>");
    expect(rebrandedHomeHtml).toContain('<link rel="icon" href="/brand.svg" />');

    const brandedAdminShell = await call("/admin");
    const brandedAdminHtml = await brandedAdminShell.text();
    expect(brandedAdminHtml).toContain("<title>XYZCKL · 管理后台</title>");
    expect(brandedAdminHtml).toContain('name="tp-admin-settings"');
    expect(brandedAdminHtml).toContain('<link rel="icon" href="/brand.svg" />');

    const privatePreviewSetting = await call("/api/admin/settings", {
      method: "PUT",
      headers: adminHeaders,
      body: JSON.stringify({ designPreviewPublic: false }),
    });
    expect(privatePreviewSetting.status).toBe(200);
    const privatePreviewBootstrap = await call("/api/admin/bootstrap", {
      headers: { Cookie: cookieHeader },
    });
    const privatePreviewData = (await privatePreviewBootstrap.json()) as {
      settings: { designPreviewPublic: boolean };
    };
    expect(privatePreviewData.settings.designPreviewPublic).toBe(false);
    const hiddenMuseum = await call("/design-preview");
    expect(hiddenMuseum.status).toBe(404);
    const unauthorizedMuseumPreview = await call("/design-preview?preview=1");
    expect(unauthorizedMuseumPreview.status).toBe(404);
    const adminMuseumPreview = await call("/design-preview?preview=1", {
      headers: { Cookie: cookieHeader },
    });
    expect(adminMuseumPreview.status).toBe(200);
    expect(await adminMuseumPreview.text()).toContain("tp-expressive-loader");
    const hiddenMuseumOg = await call("/og/design-preview.svg");
    expect(hiddenMuseumOg.status).toBe(404);
    const privateMuseumHome = await call("/");
    expect(await privateMuseumHome.text()).not.toMatch(/class="tp-nav-link[^"]*" href="\/design-preview"/);

    // 4. Create Tag + Page + Reserved Slug Guard + Revision Rollback
    const badSlugRes = await call("/api/admin/pages", {
      method: "POST",
      headers: adminHeaders,
      body: JSON.stringify({ slug: "admin", title: "Illegal" }),
    });
    expect(badSlugRes.status).toBe(400);

    const tagRes = await call("/api/admin/taxonomies", {
      method: "POST",
      headers: adminHeaders,
      body: JSON.stringify({ name: "Releases", slug: "releases", description: "All launches" }),
    });
    expect(tagRes.status).toBe(200);
    const { taxonomy } = (await tagRes.json()) as { taxonomy: { id: string } };

    const createPageRes = await call("/api/admin/pages", {
      method: "POST",
      headers: adminHeaders,
      body: JSON.stringify({
        slug: "launch-v2",
        pageType: "post",
        title: "Launch v2.0",
        excerpt: "Initial release notes",
        status: "published",
        tagIds: [taxonomy.id],
        blocks: [
          {
            id: "b1",
            type: "release_card",
            visible: true,
            version: "v2.0.0",
            versionShape: "cookie-8",
            releaseDate: "2026-12-07",
            title: "Launch v2.0",
            summary: "Ready for production",
            highlights: ["Fast", "Secure"],
            tone: "tertiary",
          },
        ],
      }),
    });
    expect(createPageRes.status).toBe(201);
    const { page: createdPage } = (await createPageRes.json()) as { page: { id: string } };

    // Verify SSR page & SoftwareApplication + BreadcrumbList JSON-LD
    const postRes = await call("/launch-v2");
    expect(postRes.status).toBe(200);
    const postHtml = await postRes.text();
    expect(postHtml).toContain("Launch v2.0");
    expect(postHtml).toContain('"@type":"SoftwareApplication"');
    expect(postHtml).toContain('"@type":"BreadcrumbList"');

    const archivedPage = await call("/api/admin/pages", {
      method: "POST",
      headers: adminHeaders,
      body: JSON.stringify({
        slug: "archived-guide",
        pageType: "page",
        title: "Archived guide",
        status: "published",
      }),
    });
    const { page: archived } = (await archivedPage.json()) as { page: { id: string } };
    await call(`/api/admin/pages/${archived.id}`, {
      method: "PUT",
      headers: adminHeaders,
      body: JSON.stringify({ status: "archived" }),
    });
    const goneRes = await call("/archived-guide");
    expect(goneRes.status).toBe(410);
    expect(await goneRes.text()).toContain("HTTP 410");

    // Verify Tag Archive page
    const tagPageRes = await call("/tags/releases");
    expect(tagPageRes.status).toBe(200);
    expect(await tagPageRes.text()).toContain("Launch v2.0");

    // Update page & restore previous revision
    await call(`/api/admin/pages/${createdPage.id}`, {
      method: "PUT",
      headers: adminHeaders,
      body: JSON.stringify({ title: "Launch v2.0 Edited" }),
    });
    const revListRes = await call(`/api/admin/pages/${createdPage.id}/revisions`, {
      headers: { Cookie: cookieHeader },
    });
    const { revisions } = (await revListRes.json()) as { revisions: Array<{ id: string; title: string }> };
    expect(revisions.length).toBeGreaterThanOrEqual(2);
    const oldestRev = revisions[revisions.length - 1]!;
    const restoreRes = await call(
      `/api/admin/pages/${createdPage.id}/revisions/${oldestRev.id}/restore`,
      { method: "POST", headers: adminHeaders },
    );
    expect(restoreRes.status).toBe(200);
    const { page: restored } = (await restoreRes.json()) as { page: { title: string } };
    expect(restored.title).toBe("Launch v2.0");

    // 5. Dynamic SEO endpoints: sitemap.xml, robots.txt, rss.xml
    const sitemapRes = await call("/sitemap.xml");
    const sitemapText = await sitemapRes.text();
    expect(sitemapText).toContain(`${ORIGIN}/`);
    expect(sitemapText).toContain(`${ORIGIN}/launch-v2`);
    expect(sitemapText).toContain(`${ORIGIN}/tags/releases`);
    expect(sitemapText).not.toContain("error-404");

    const robotsPost = await call("/robots.txt");
    const robotsText = await robotsPost.text();
    expect(robotsText).toContain("Allow: /");
    expect(robotsText).toContain("Disallow: /admin");
    expect(robotsText).toContain(`Sitemap: ${ORIGIN}/sitemap.xml`);

    const rssRes = await call("/rss.xml");
    expect(await rssRes.text()).toContain("Launch v2.0");

    const unpublishRes = await call(`/api/admin/pages/${createdPage.id}`, {
      method: "PUT",
      headers: adminHeaders,
      body: JSON.stringify({ status: "draft" }),
    });
    expect(unpublishRes.status).toBe(200);
    const hiddenPublishedLink = await call("/launch-v2");
    expect(hiddenPublishedLink.status).toBe(404);
    const adminDraftPreview = await call("/launch-v2?preview=1", {
      headers: { Cookie: cookieHeader },
    });
    expect(adminDraftPreview.status).toBe(200);

    // 6. 301 Redirect & Root Verification File
    await call("/api/admin/redirects", {
      method: "POST",
      headers: adminHeaders,
      body: JSON.stringify({ fromPath: "/old-launch", toPath: "/launch-v2", statusCode: 301 }),
    });
    const redirRes = await call("/old-launch");
    expect(redirRes.status).toBe(301);
    expect(redirRes.headers.get("Location")).toBe("/launch-v2");

    await call("/api/admin/verification-files", {
      method: "POST",
      headers: adminHeaders,
      body: JSON.stringify({
        path: "/BingSiteAuth.xml",
        content: "<users><user>ABC123</user></users>",
        contentType: "application/xml; charset=utf-8",
      }),
    });
    const verRes = await call("/BingSiteAuth.xml");
    expect(verRes.status).toBe(200);
    expect(await verRes.text()).toContain("ABC123");

    // 7. Silent Edge Access Control & /admin Exemption
    await call("/api/admin/access-rules", {
      method: "POST",
      headers: adminHeaders,
      body: JSON.stringify({
        name: "Silent Scraper Trap",
        enabled: true,
        matchTarget: "user_agent",
        matchMode: "contains",
        pattern: "BadScraperBot",
        action: "custom_404",
        priority: 10,
      }),
    });

    const blockedVisitor = await call("/", {
      headers: { "User-Agent": "BadScraperBot/2.0" },
    });
    expect(blockedVisitor.status).toBe(404);
    expect(blockedVisitor.headers.get("X-Robots-Tag")).toBe("noindex, nofollow");
    const blockedBody = await blockedVisitor.text();
    expect(blockedBody).toContain("404");
    expect(blockedBody.toLowerCase()).not.toContain("access denied");
    expect(blockedBody.toLowerCase()).not.toContain("rule matched");

    await call("/api/admin/access-rules", {
      method: "POST",
      headers: adminHeaders,
      body: JSON.stringify({
        name: "Configured 403",
        enabled: true,
        matchTarget: "user_agent",
        matchMode: "contains",
        pattern: "ForbiddenBot",
        action: "status_403",
        priority: 20,
      }),
    });
    const forbiddenVisitor = await call("/", {
      headers: { "User-Agent": "ForbiddenBot/1.0" },
    });
    expect(forbiddenVisitor.status).toBe(403);
    expect(forbiddenVisitor.headers.get("X-Robots-Tag")).toBe("noindex, nofollow");
    const forbiddenHtml = await forbiddenVisitor.text();
    expect(forbiddenHtml).toContain("此区域需要权限");
    expect(forbiddenHtml).toContain('href="/help"');

    // /admin MUST remain exempt from visitor access rules
    const adminNotLocked = await call("/admin", {
      headers: { "User-Agent": "BadScraperBot/2.0" },
    });
    expect(adminNotLocked.status).toBe(200);

    // Normal 404 route
    const notFoundRes = await call("/definitely-missing-page");
    expect(notFoundRes.status).toBe(404);
    expect(notFoundRes.headers.get("X-Robots-Tag")).toBe("noindex, nofollow");

    const oldBrowserHeaders = {
      Accept: "text/html",
      "User-Agent":
        "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
    };
    const oldBrowserRedirect = await call("/", { headers: oldBrowserHeaders });
    expect(oldBrowserRedirect.status).toBe(302);
    expect(oldBrowserRedirect.headers.get("Location")).toContain("/unsupported-browser?from=%2F");
    const browserHelp = await call(
      oldBrowserRedirect.headers.get("Location") || "/unsupported-browser",
      { headers: oldBrowserHeaders },
    );
    expect(browserHelp.status).toBe(200);
    expect(browserHelp.headers.get("X-Robots-Tag")).toBe("noindex, nofollow");
    expect(await browserHelp.text()).toContain("Chrome 120.0.0.0");
    const browserContinue = await call("/unsupported-browser/continue?from=%2F", {
      headers: oldBrowserHeaders,
    });
    expect(browserContinue.status).toBe(302);
    expect(browserContinue.headers.get("Set-Cookie")).toContain("tp_browser_override=1");
    const optedInHome = await call("/", {
      headers: {
        ...oldBrowserHeaders,
        Cookie: browserContinue.headers.get("Set-Cookie")?.split(";")[0] || "",
      },
    });
    expect(optedInHome.status).toBe(200);

    // 8. One-Click Full Site Backup Export (JSON + Markdown)
    const exportJsonRes = await call("/api/admin/export?format=json", {
      headers: { Cookie: cookieHeader },
    });
    expect(exportJsonRes.status).toBe(200);
    const bundle = (await exportJsonRes.json()) as {
      engine: string;
      pages: unknown[];
      redirects: unknown[];
      verificationFiles: unknown[];
      accessRules: unknown[];
      errorPages: unknown[];
    };
    expect(bundle.engine).toBe("Tonalis Press");
    expect(bundle.pages.length).toBeGreaterThanOrEqual(3);
    expect(bundle.redirects.length).toBe(1);
    expect(bundle.verificationFiles.length).toBe(1);
    expect(bundle.accessRules.length).toBe(2);
    expect(bundle.errorPages).toHaveLength(3);

    const exportMdRes = await call("/api/admin/export?format=markdown", {
      headers: { Cookie: cookieHeader },
    });
    expect(exportMdRes.status).toBe(200);
    expect(await exportMdRes.text()).toContain("slug: launch-v2");

    // 9. P1/P2 CMS Platform E2E: Search, Media Library, Live Preview, Stats, Scheduled & Password Gate, Backup Import
    const protectedRes = await call("/api/admin/pages", {
      method: "POST",
      headers: adminHeaders,
      body: JSON.stringify({
        slug: "secret-notes",
        pageType: "post",
        title: "Secret Roadmap",
        excerpt: "Internal milestone plan",
        status: "published",
        pinned: true,
        layoutOverride: "no_sidebar",
        accessPassword: "vault-pass-2026",
        blocks: [
          {
            id: "sm1",
            type: "markdown",
            visible: true,
            showToc: false,
            content: "## Secret Content\n\nUnlocked body visible.",
          },
        ],
      }),
    });
    expect(protectedRes.status).toBe(201);

    // Locked visitor sees password gate instead of content
    const lockedPageRes = await call("/secret-notes");
    expect(lockedPageRes.status).toBe(200);
    const lockedHtml = await lockedPageRes.text();
    expect(lockedHtml).toContain("受密码保护");
    expect(lockedHtml).not.toContain("Unlocked body visible.");

    // Wrong password rejected
    const wrongUnlock = await call("/api/page-unlock/secret-notes", {
      method: "POST",
      headers: { Origin: ORIGIN, "Content-Type": "application/json" },
      body: JSON.stringify({ password: "nope" }),
    });
    expect(wrongUnlock.status).toBe(401);

    // Correct password unlocks with signed cookie
    const okUnlock = await call("/api/page-unlock/secret-notes", {
      method: "POST",
      headers: { Origin: ORIGIN, "Content-Type": "application/json" },
      body: JSON.stringify({ password: "vault-pass-2026" }),
    });
    expect(okUnlock.status).toBe(200);
    const unlockCookie = (okUnlock.headers.get("Set-Cookie") ?? "").split(";")[0]!;
    expect(unlockCookie).toContain("tp_unlock_");

    const unlockedPageRes = await call("/secret-notes", {
      headers: { Cookie: unlockCookie },
    });
    expect(unlockedPageRes.status).toBe(200);
    expect(await unlockedPageRes.text()).toContain("Unlocked body visible.");

    // Scheduled future page hidden from public but visible to admin preview
    const futureIso = new Date(Date.now() + 86_400_000 * 7).toISOString();
    const schedRes = await call("/api/admin/pages", {
      method: "POST",
      headers: adminHeaders,
      body: JSON.stringify({
        slug: "future-post",
        pageType: "post",
        title: "Future Launch",
        status: "published",
        scheduledAt: futureIso,
        blocks: [],
      }),
    });
    expect(schedRes.status).toBe(201);
    expect((await call("/future-post")).status).toBe(404);
    expect((await call("/future-post?preview=1", { headers: { Cookie: cookieHeader } })).status).toBe(200);

    // Public Search API finds published content & never leaks password-protected or future scheduled pages
    const pubGuideRes = await call("/api/admin/pages", {
      method: "POST",
      headers: adminHeaders,
      body: JSON.stringify({
        slug: "public-guide",
        pageType: "post",
        title: "Searchable Guide",
        excerpt: "Public documentation",
        status: "published",
        blocks: [],
      }),
    });
    expect(pubGuideRes.status).toBe(201);

    const searchRes = await call("/api/search?q=Searchable");
    expect(searchRes.status).toBe(200);
    const searchData = (await searchRes.json()) as { hits: Array<{ href: string }> };
    expect(searchData.hits.some((h) => h.href === "/public-guide")).toBe(true);

    const secretSearchRes = await call("/api/search?q=Secret");
    const secretSearchData = (await secretSearchRes.json()) as { hits: Array<{ href: string }> };
    expect(secretSearchData.hits.some((h) => h.href === "/secret-notes")).toBe(false);

    const futureSearchRes = await call("/api/search?q=Future");
    const futureSearchData = (await futureSearchRes.json()) as { hits: Array<{ href: string }> };
    expect(futureSearchData.hits.some((h) => h.href === "/future-post")).toBe(false);

    // Media Library External Bookmark CRUD
    const mediaAddRes = await call("/api/admin/media", {
      method: "POST",
      headers: adminHeaders,
      body: JSON.stringify({ url: "https://cdn.example.com/hero.webp", name: "Hero Banner" }),
    });
    expect(mediaAddRes.status).toBe(201);
    const { asset } = (await mediaAddRes.json()) as { asset: { id: string } };
    const mediaListRes = await call("/api/admin/media", { headers: { Cookie: cookieHeader } });
    const mediaList = (await mediaListRes.json()) as { media: Array<{ id: string }> };
    expect(mediaList.media.some((m) => m.id === asset.id)).toBe(true);
    const mediaDelRes = await call(`/api/admin/media/${asset.id}`, {
      method: "DELETE",
      headers: adminHeaders,
    });
    expect(mediaDelRes.status).toBe(200);

    // Live Split Preview HTML Endpoint
    const previewRes = await call("/api/admin/preview-html", {
      method: "POST",
      headers: adminHeaders,
      body: JSON.stringify({
        page: {
          title: "Live Draft Preview",
          slug: "live-draft",
          blocks: [
            { id: "p1", type: "markdown", visible: true, showToc: false, content: "Hello **Preview**" },
          ],
        },
      }),
    });
    expect(previewRes.status).toBe(200);
    const previewData = (await previewRes.json()) as { html: string };
    expect(previewData.html).toContain("<strong>Preview</strong>");

    // Stats API & Backup Import Restore
    const statsRes = await call("/api/admin/stats", { headers: { Cookie: cookieHeader } });
    expect(statsRes.status).toBe(200);
    const importRes = await call("/api/admin/import", {
      method: "POST",
      headers: adminHeaders,
      body: JSON.stringify({ mode: "merge", bundle }),
    });
    expect(importRes.status).toBe(200);
    const importData = (await importRes.json()) as { ok: boolean; counts: { pages: number } };
    expect(importData.ok).toBe(true);
    expect(importData.counts.pages).toBeGreaterThanOrEqual(3);
  });

  it("renders a safe built-in HTTP 500 page when the database is unavailable", async () => {
    const env = createTestEnv();
    env.DB = {
      prepare() {
        throw new Error("database unavailable");
      },
    } as unknown as D1Database;
    const response = await worker.fetch(
      new Request(`${ORIGIN}/`, { headers: { Accept: "text/html" } }),
      env,
      createMockCtx(),
    );
    expect(response.status).toBe(500);
    expect(response.headers.get("X-Robots-Tag")).toBe("noindex, nofollow");
    expect(await response.text()).toContain("暂时遇到问题");

    const browserUpdateResponse = await worker.fetch(
      new Request(`${ORIGIN}/unsupported-browser?from=%2F`, {
        headers: {
          Accept: "text/html",
          "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:121.0) Gecko/20100101 Firefox/121.0",
        },
      }),
      env,
      createMockCtx(),
    );
    expect(browserUpdateResponse.status).toBe(200);
    expect(await browserUpdateResponse.text()).toContain("请更新浏览器后继续");
  });
});
