/**
 * Tonalis Press — Cloudflare Workers Main Entrypoint
 * Combines:
 * - Edge Access Control (silent custom 404 / 403 / redirect; /admin exempt)
 * - Dynamic Verification Files & 301 Redirects
 * - Edge SSR Public Portal + Cache API + Targeted Cache Invalidation
 * - Dynamic SEO (sitemap.xml / sitemap-index.xml, robots.txt, rss.xml, OG SVGs, IndexNow)
 * - Authenticated Admin API & 3-Step Setup Wizard
 * - Optional R2 Media Upload & Serving
 * - Workers Static Assets serving for /assets/* & /admin/* React 19 SPA
 */
import { Hono, type Context } from "hono";
import {
  CONFIGURABLE_ERROR_STATUS_CODES,
  DEFAULT_ERROR_PAGE_CONFIGS,
  DEFAULT_SITE_SETTINGS,
  DEFAULT_THEME_CONFIG,
  type AccessRule,
  type ConfigurableErrorStatus,
  type ErrorPageConfig,
  type PageBlock,
  type PageRecord,
  type SiteSettings,
} from "../shared/types";
import { getUnsupportedBrowser } from "../shared/browser-support";
import {
  createDefault404Blocks,
  createDesignPreviewBlocks,
  createExtendedStarterTemplates,
  createStarterTemplates,
} from "../shared/templates";
import { isExtendedBlockType, sanitizeExtendedBlock, type ExtendedPageBlock } from "../shared/blocks";
import {
  isValidHexColor,
  sanitizeUrl,
  validateExternalHttpsUrl,
  validateSlug,
  validateTagSlug,
  validateVerificationPath,
  escapeHtml,
} from "../shared/validation";
import {
  checkLoginRateLimit,
  clearLoginFailures,
  deleteAccessRule,
  deleteMediaAsset,
  deletePage,
  deleteRedirect,
  deleteTaxonomy,
  deleteVerificationFile,
  exportSiteBundle,
  findRedirectByPath,
  findVerificationFileByPath,
  getCustom404Page,
  getErrorPage,
  getHomePage,
  getPageById,
  getPageBySlug,
  getPagePasswordHash,
  getPublishedPagesByTagSlug,
  getSiteSettings,
  getSiteStatsSummary,
  importSiteBundle,
  listAccessRules,
  listErrorPages,
  listMediaAssets,
  listPageRevisions,
  listPages,
  listRedirects,
  listTaxonomies,
  listVerificationFiles,
  recordDailyPageView,
  recordLoginFailure,
  restorePageRevision,
  saveSiteSettings,
  searchPublishedContent,
  upsertAccessRule,
  upsertErrorPage,
  upsertMediaAsset,
  upsertPage,
  upsertRedirect,
  upsertTaxonomy,
  upsertVerificationFile,
} from "./db";
import {
  buildPageUnlockSetCookie,
  buildSecurityHeaders,
  buildSessionClearCookie,
  buildSessionSetCookie,
  createPageUnlockToken,
  createSessionToken,
  evaluateAccessRules,
  extractAccessContext,
  extractPageUnlockCookie,
  extractSessionCookie,
  generateNonce,
  hashClientIp,
  hashPagePassword,
  isWeakOrPlaceholderSecret,
  timingSafeStringEqual,
  verifyCsrfOrigin,
  verifyPageUnlockToken,
  verifySessionToken,
  verifyTurnstileToken,
} from "./security";
import {
  purgePageRelatedCaches,
  readEdgeCache,
  writeEdgeCache,
} from "./cache";
import {
  collectSitemapEntries,
  renderRobotsTxt,
  renderRssXml,
  renderSitemapIndexXml,
  renderSitemapXml,
  resolveSiteOrigin,
  shouldUseSitemapIndex,
  sliceSitemapPage,
  submitIndexNow,
} from "./seo";
import {
  REQUEST_GUARD_LIMITS,
  checkDeclaredContentLength,
  executeSafeBackupImport,
  hashAuditActorIp,
  inspectPathHygiene,
  isSafeRegexPattern,
  pruneAdminAuditLogs,
  recordAdminAudit,
  renderSafeMarkdownArchive,
  sanitizeExportBundle,
} from "./security/index";
import {
  handleHardenedMediaUpload,
  registerAllEnterpriseSecurityRoutes,
} from "./routes/index";
import { generateThemeCssBlock } from "../shared/monet";
import { generateExtendedMd3Tokens } from "../shared/color";
import { renderDynamicOgSvg } from "./og";
import {
  renderSsrDocument,
  renderHttpErrorHtml,
  renderPasswordGateHtml,
  renderSiteFaviconSvg,
  renderTagArchiveHtml,
  renderUnsupportedBrowserHtml,
  renderUninitializedLandingHtml,
  shortUrlHash,
} from "./ssr";

export type AppEnv = Env & {
  ADMIN_PASSWORD?: string;
  SESSION_SECRET?: string;
  TURNSTILE_SITE_KEY?: string;
  TURNSTILE_SECRET_KEY?: string;
  MEDIA?: R2Bucket;
};

type AppContext = Context<{ Bindings: AppEnv }>;

const app = new Hono<{ Bindings: AppEnv }>();
const BROWSER_OVERRIDE_COOKIE = "tp_browser_override=1";

function getSafeLocalReturnPath(rawPath: string | undefined, origin: string): string {
  if (
    !rawPath ||
    rawPath.length > 2048 ||
    !rawPath.startsWith("/") ||
    rawPath.startsWith("//") ||
    rawPath.includes("\\")
  ) {
    return "/";
  }

  try {
    const target = new URL(rawPath, origin);
    if (target.origin !== origin) return "/";
    return `${target.pathname}${target.search}${target.hash}`;
  } catch {
    return "/";
  }
}

app.use("*", async (c, next) => {
  const rawPathname = (() => {
    try {
      return new URL(c.req.url).pathname;
    } catch {
      return c.req.path;
    }
  })();
  const pathCheck = inspectPathHygiene(rawPathname);
  if (!pathCheck.safe) {
    return c.json({ error: pathCheck.reason || "请求路径不合法。" }, 400);
  }

  if (
    (c.req.method === "POST" || c.req.method === "PUT" || c.req.method === "PATCH") &&
    c.req.path.startsWith("/api/admin/") &&
    !c.req.path.startsWith("/api/admin/media")
  ) {
    const maxBytes =
      c.req.path.includes("/import") || c.req.path.includes("/backup/")
        ? REQUEST_GUARD_LIMITS.maxBackupJsonBytes
        : REQUEST_GUARD_LIMITS.maxAdminJsonBytes;
    const lenCheck = checkDeclaredContentLength(c.req.raw, maxBytes);
    if (!lenCheck.ok) {
      return c.json({ error: lenCheck.error }, lenCheck.status);
    }
  }

  const path = c.req.path;
  const accept = c.req.header("Accept") || "";
  const cookie = c.req.header("Cookie") || "";
  const isExcludedPath =
    path === "/unsupported-browser" ||
    path === "/unsupported-browser/continue" ||
    path.startsWith("/api/") ||
    path.startsWith("/assets/") ||
    path.startsWith("/media/");

  if (
    c.req.method !== "GET" ||
    isExcludedPath ||
    !accept.includes("text/html") ||
    cookie.split(";").some((part) => part.trim() === BROWSER_OVERRIDE_COOKIE)
  ) {
    await next();
    return;
  }

  const unsupported = getUnsupportedBrowser(c.req.header("User-Agent") || "");
  if (!unsupported) {
    await next();
    return;
  }

  const url = new URL(c.req.url);
  const returnPath = `${url.pathname}${url.search}`;
  c.header("Cache-Control", "no-store");
  c.header("X-Robots-Tag", "noindex, nofollow");
  return c.redirect(`/unsupported-browser?from=${encodeURIComponent(returnPath)}`, 302);
});

function getSessionSecret(env: AppEnv): string {
  return env.SESSION_SECRET || env.ADMIN_PASSWORD || "";
}

async function isAuthenticatedAdmin(c: AppContext): Promise<boolean> {
  const secret = getSessionSecret(c.env);
  if (!secret) return false;

  // Compatible with outer Cloudflare Access (Zero Trust) if configured & present
  const cfAccessJwt = c.req.header("Cf-Access-Jwt-Assertion");
  const cfAccessEmail = c.req.header("Cf-Access-Authenticated-User-Email");
  if (cfAccessJwt && cfAccessEmail) {
    return true;
  }

  const token = extractSessionCookie(c.req.raw);
  if (!token) return false;
  return verifySessionToken(token, secret);
}

async function renderCustom404Response(
  c: AppContext,
  settings: SiteSettings,
): Promise<Response> {
  const nonce = generateNonce();
  const custom404 = await getCustom404Page(c.env.DB);
  const page404: PageRecord = custom404 ?? {
    id: "builtin-404",
    slug: "error-404",
    pageType: "error_404",
    title: "404 · 页面未找到",
    excerpt: "页面不存在或已被移动。",
    coverUrl: "",
    blocks: createDefault404Blocks(),
    seoTitle: "404 · 页面未找到",
    seoDescription: "页面不存在或已被移动。",
    ogImage: "",
    noindex: true,
    status: "published",
    sortOrder: 999,
    publishedAt: null,
    updatedAt: new Date().toISOString(),
  };

  const html = renderSsrDocument({
    settings,
    requestUrl: c.req.url,
    currentPath: new URL(c.req.url).pathname,
    cspNonce: nonce,
    page: page404,
    noindex: true,
    ogSlug: "error-404",
  });

  const secHeaders = buildSecurityHeaders({
    requestUrl: c.req.url,
    cspNonce: nonce,
    analyticsDomain: settings.analyticsDomain,
  });

  return new Response(html, {
    status: 404,
    headers: {
      "Content-Type": "text/html; charset=utf-8",
      "X-Robots-Tag": "noindex, nofollow",
      "Cache-Control": "no-store",
      ...secHeaders,
    },
  });
}

async function renderConfiguredErrorResponse(
  c: AppContext,
  settings: SiteSettings,
  statusCode: ConfigurableErrorStatus,
): Promise<Response> {
  const config =
    (await getErrorPage(c.env.DB, statusCode)) ??
    DEFAULT_ERROR_PAGE_CONFIGS.find((item) => item.statusCode === statusCode);
  if (!config) {
    throw new Error(`Missing default configuration for HTTP ${statusCode}`);
  }

  const nonce = generateNonce();
  const html = renderSsrDocument({
    settings,
    requestUrl: c.req.url,
    currentPath: new URL(c.req.url).pathname,
    cspNonce: nonce,
    customMainHtml: renderHttpErrorHtml(config),
    titleOverride: `HTTP ${statusCode} · ${config.title}`,
    descriptionOverride: config.description,
    noindex: true,
    ogSlug: `error-${statusCode}`,
  });
  return new Response(html, {
    status: statusCode,
    headers: {
      "Content-Type": "text/html; charset=utf-8",
      "X-Robots-Tag": "noindex, nofollow",
      "Cache-Control": "no-store",
      ...buildSecurityHeaders({
        requestUrl: c.req.url,
        cspNonce: nonce,
        analyticsDomain: settings.analyticsDomain,
      }),
    },
  });
}

// =========================================================================
// 1. Static Assets Passthrough (/assets/*)
// =========================================================================
app.get("/assets/*", async (c) => {
  // Strip cache-busting query params so ASSETS lookup always matches exact static path
  const cleanUrl = new URL(c.req.url);
  cleanUrl.search = "";
  const res = await c.env.ASSETS.fetch(new Request(cleanUrl.toString(), c.req.raw));
  const headers = new Headers(res.headers);
  headers.set("X-Content-Type-Options", "nosniff");
  if (!res.ok) {
    // NEVER allow browsers or edge proxies to cache transient 404/5xx asset responses!
    headers.set("Cache-Control", "no-store");
  } else if (c.req.path === "/assets/public.css" || c.req.path === "/assets/public.js") {
    const hasVersion = new URL(c.req.url).searchParams.has("v");
    headers.set(
      "Cache-Control",
      hasVersion ? "public, max-age=86400, must-revalidate" : "public, max-age=0, must-revalidate",
    );
  } else if (!headers.has("Cache-Control")) {
    headers.set("Cache-Control", "public, max-age=31536000, immutable");
  }
  return new Response(res.body, { status: res.status, headers });
});

// =========================================================================
// 2. Optional R2 Media Serving (/media/:key)
// =========================================================================
app.get("/media/:key{.+}", async (c) => {
  if (!c.env.MEDIA) {
    return c.text("Not Found", 404);
  }
  const key = c.req.param("key");
  if (!key || key.includes("..")) {
    return c.text("Bad Request", 400);
  }
  const obj = await c.env.MEDIA.get(key);
  if (!obj) {
    return c.text("Not Found", 404);
  }
  const headers = new Headers();
  obj.writeHttpMetadata(headers);
  headers.set("ETag", obj.httpEtag);
  headers.set("Cache-Control", "public, max-age=31536000, immutable");
  headers.set("X-Content-Type-Options", "nosniff");
  return new Response(obj.body, { headers });
});

// =========================================================================
// 2b. Public Same-Origin Wallpaper Proxy (/api/wallpaper)
// SSRF-safe: ONLY fetches the admin-configured wallpaperUrl stored in D1.
// Enables reliable display + visitor-side Canvas Monet extraction for BOTH
// fixed wallpapers (cached) and random wallpaper APIs (unique per visitor).
// =========================================================================
app.get("/api/wallpaper", async (c) => {
  const reqUrl = new URL(c.req.url);
  const cachePath = `${reqUrl.pathname}${reqUrl.search}`;
  const settings = await getSiteSettings(c.env.DB);
  const { wallpaperMode, wallpaperUrl } = settings.theme;
  if (wallpaperMode === "solid" || !wallpaperUrl) {
    return c.text("No wallpaper configured", 404);
  }

  const safeWp = sanitizeUrl(wallpaperUrl.trim(), true);
  if (!safeWp) {
    return c.text("Invalid wallpaper URL", 400);
  }

  if (wallpaperMode === "static_url") {
    const cached = await readEdgeCache(reqUrl.origin, cachePath);
    if (cached) return cached;
  }

  if (safeWp.startsWith("/media/") && c.env.MEDIA) {
    const key = safeWp.slice("/media/".length);
    const obj = await c.env.MEDIA.get(key);
    if (!obj) return c.text("Not Found", 404);
    const headers = new Headers();
    obj.writeHttpMetadata(headers);
    headers.set("Cache-Control", "public, max-age=3600, s-maxage=3600");
    headers.set("X-Content-Type-Options", "nosniff");
    const response = new Response(obj.body, { headers });
    if (wallpaperMode === "static_url") {
      c.executionCtx.waitUntil(writeEdgeCache(reqUrl.origin, cachePath, response, 3600));
    }
    return response;
  }

  const check = validateExternalHttpsUrl(safeWp);
  if (!check.valid || !check.url) {
    return c.text(check.reason || "Blocked wallpaper URL", 400);
  }

  try {
    const isRandom = wallpaperMode === "random_api";
    const upstream = await fetch(check.url.toString(), {
      redirect: "follow",
      headers: {
        Accept: "image/avif,image/webp,image/apng,image/*,*/*;q=0.8",
        "User-Agent": "Mozilla/5.0 (compatible; TonalisPress/1.0)",
        ...(isRandom ? { "Cache-Control": "no-cache" } : {}),
      },
      cf: isRandom
        ? { cacheTtl: 0, cacheEverything: false }
        : { cacheTtl: 3600, cacheEverything: true },
    } as RequestInit);

    if (!upstream.ok) {
      return c.text(`Upstream returned ${upstream.status}`, 502);
    }

    const contentType = (upstream.headers.get("Content-Type") || "").toLowerCase();
    if (!contentType.startsWith("image/")) {
      return c.text("Upstream URL did not return an image", 400);
    }

    const headers = new Headers();
    headers.set("Content-Type", contentType);
    headers.set("X-Content-Type-Options", "nosniff");
    headers.set(
      "Cache-Control",
      isRandom
        ? "no-store, no-cache, must-revalidate, private"
        : "public, max-age=3600, s-maxage=3600",
    );
    const response = new Response(upstream.body, { headers });
    if (!isRandom) {
      c.executionCtx.waitUntil(writeEdgeCache(reqUrl.origin, cachePath, response, 3600));
    }
    return response;
  } catch {
    return c.text("Failed to fetch wallpaper", 502);
  }
});

// =========================================================================
// 3. Admin SPA Shell (/admin & /admin/*) — Exempt from visitor access rules
// =========================================================================
app.get("/admin", async (c) => serveAdminSpa(c));
app.get("/admin/*", async (c) => serveAdminSpa(c));
app.get("/setup", (c) => c.redirect("/admin/setup", 302));

app.get("/unsupported-browser", async (c) => {
  let settings = DEFAULT_SITE_SETTINGS;
  try {
    settings = await getSiteSettings(c.env.DB);
  } catch (error) {
    console.error(
      JSON.stringify({
        message: "failed to load site settings for browser update page",
        error: error instanceof Error ? error.message : String(error),
      }),
    );
  }
  const nonce = generateNonce();
  const returnPath = getSafeLocalReturnPath(c.req.query("from"), new URL(c.req.url).origin);
  const browser = getUnsupportedBrowser(c.req.header("User-Agent") || "");
  const html = renderSsrDocument({
    settings,
    requestUrl: c.req.url,
    currentPath: "/unsupported-browser",
    cspNonce: nonce,
    customMainHtml: renderUnsupportedBrowserHtml(browser, returnPath),
    titleOverride: `浏览器版本过旧 · ${settings.siteName}`,
    descriptionOverride: "请更新浏览器以获得安全、完整且适配当前设备的浏览体验。",
    noindex: true,
    ogSlug: "browser-update",
  });
  return new Response(html, {
    status: 200,
    headers: {
      "Content-Type": "text/html; charset=utf-8",
      "X-Robots-Tag": "noindex, nofollow",
      "Cache-Control": "no-store",
      ...buildSecurityHeaders({ requestUrl: c.req.url, cspNonce: nonce }),
    },
  });
});

app.get("/favicon.svg", async (c) => {
  const reqUrl = new URL(c.req.url);
  if (!reqUrl.search) {
    const cached = await readEdgeCache(reqUrl.origin, "/favicon.svg");
    if (cached) return cached;
  }

  let settings = DEFAULT_SITE_SETTINGS;
  try {
    settings = await getSiteSettings(c.env.DB);
  } catch (error) {
    console.error(
      JSON.stringify({
        message: "failed to load site settings for favicon",
        error: error instanceof Error ? error.message : String(error),
      }),
    );
  }

  const response = new Response(renderSiteFaviconSvg(settings), {
    headers: {
      "Content-Type": "image/svg+xml; charset=utf-8",
      "Cache-Control": "public, max-age=300",
      "X-Content-Type-Options": "nosniff",
    },
  });
  if (!reqUrl.search) {
    c.executionCtx.waitUntil(writeEdgeCache(reqUrl.origin, "/favicon.svg", response, 300));
  }
  return response;
});

app.get("/unsupported-browser/continue", (c) => {
  const origin = new URL(c.req.url).origin;
  const returnPath = getSafeLocalReturnPath(c.req.query("from"), origin);
  const secure = new URL(c.req.url).protocol === "https:" ? "; Secure" : "";
  c.header(
    "Set-Cookie",
    `${BROWSER_OVERRIDE_COOKIE}; Path=/; Max-Age=86400; HttpOnly; SameSite=Lax${secure}`,
  );
  c.header("Cache-Control", "no-store");
  return c.redirect(returnPath, 302);
});

async function serveAdminSpa(c: AppContext): Promise<Response> {
  const url = new URL(c.req.url);
  const assetReq = new Request(`${url.origin}/admin.html`, { method: "GET" });
  const assetRes = await c.env.ASSETS.fetch(assetReq);
  if (!assetRes.ok) {
    return c.text("Admin UI bundle not found. Run npm run build:client.", 500);
  }

  let settings = DEFAULT_SITE_SETTINGS;
  try {
    settings = await getSiteSettings(c.env.DB);
  } catch (error) {
    console.error(
      JSON.stringify({
        message: "failed to load site settings for admin shell",
        error: error instanceof Error ? error.message : String(error),
      }),
    );
  }

  const siteName = settings.siteName || DEFAULT_SITE_SETTINGS.siteName;
  const logoUrl = settings.logoUrl ? sanitizeUrl(settings.logoUrl, true) : "";
  const faviconHref =
    logoUrl || `/favicon.svg?v=${encodeURIComponent(settings.updatedAt || siteName)}`;
  const adminSettingsMeta = `<meta name="tp-admin-settings" content="${escapeHtml(
    JSON.stringify({
      siteName,
      logoUrl,
      theme: settings.theme,
      updatedAt: settings.updatedAt,
    }),
  )}" />`;
  const adminTitle = `<title>${escapeHtml(`${siteName} · 管理后台`)}</title>`;
  const adminLightTokens = generateExtendedMd3Tokens(
    settings.theme.seedColor,
    settings.theme.variant,
    false,
    settings.theme.contrastLevel,
  );
  const adminDarkTokens = generateExtendedMd3Tokens(
    settings.theme.seedColor,
    settings.theme.variant,
    true,
    settings.theme.contrastLevel,
  );
  const adminMonetCss = `<style id="tp-monet-tokens">${generateThemeCssBlock(settings.theme, {
    lightTokens: adminLightTokens,
    darkTokens: adminDarkTokens,
  })}</style>`;
  const adminHeadExtras = [
    adminSettingsMeta,
    adminMonetCss,
    `<link rel="icon"${logoUrl ? "" : ' type="image/svg+xml"'} href="${escapeHtml(faviconHref)}" />`,
  ].join("\n  ");
  let html = await assetRes.text();
  html = html.replace(/<title>[\s\S]*?<\/title>/i, adminTitle);
  html = html.replace(/<link\b[^>]*\brel=["']icon["'][^>]*>/gi, "");
  html = html.replace(/<\/head>/i, `  ${adminHeadExtras.replace(/\n/g, "\n  ")}\n</head>`);

  const secHeaders = buildSecurityHeaders({
    requestUrl: c.req.url,
    isAdmin: true,
  });
  const headers = new Headers(assetRes.headers);
  headers.set("Content-Type", "text/html; charset=utf-8");
  headers.set("X-Robots-Tag", "noindex, nofollow");
  headers.set("Cache-Control", "no-store");
  headers.delete("Content-Length");
  headers.delete("Content-Encoding");
  headers.delete("ETag");
  for (const [k, v] of Object.entries(secHeaders)) {
    headers.set(k, v);
  }
  return new Response(html, { status: 200, headers });
}

// =========================================================================
// 4. Auth & Admin API (/api/*) — Exempt from visitor access rules
// =========================================================================
app.use("/api/*", async (c, next) => {
  if (!verifyCsrfOrigin(c.req.raw)) {
    return c.json({ error: "CSRF origin check failed" }, 403);
  }
  await next();
  c.header("Cache-Control", "no-store");
  c.header("X-Content-Type-Options", "nosniff");
  c.header("X-Frame-Options", "DENY");
});

app.get("/api/auth/status", async (c) => {
  const [authenticated, settings] = await Promise.all([
    isAuthenticatedAdmin(c),
    getSiteSettings(c.env.DB),
  ]);
  const passwordWeak = isWeakOrPlaceholderSecret(c.env.ADMIN_PASSWORD);
  const sessionSecretWeak =
    Boolean(c.env.SESSION_SECRET) && isWeakOrPlaceholderSecret(c.env.SESSION_SECRET);
  return c.json({
    authenticated,
    initialized: settings.initialized,
    passwordConfigured: Boolean(c.env.ADMIN_PASSWORD?.trim()),
    weakSecretBlocked: Boolean(c.env.ADMIN_PASSWORD?.trim()) && (passwordWeak || sessionSecretWeak),
    turnstileSiteKey: c.env.TURNSTILE_SITE_KEY || "",
    r2Enabled: Boolean(c.env.MEDIA),
  });
});

function sanitizePageBlocksForStorage(blocks: unknown): PageBlock[] {
  if (!Array.isArray(blocks)) return [];
  const out: PageBlock[] = [];
  for (const item of blocks) {
    if (!item || typeof item !== "object" || typeof (item as { type?: unknown }).type !== "string") {
      continue;
    }
    const blk = item as PageBlock;
    if (isExtendedBlockType(blk.type)) {
      out.push(sanitizeExtendedBlock(blk as ExtendedPageBlock));
    } else {
      out.push(blk);
    }
  }
  return out;
}

app.post("/api/auth/login", async (c) => {
  const expectedPassword = c.env.ADMIN_PASSWORD;
  const auditIpHash = await hashAuditActorIp(c.req.raw, getSessionSecret(c.env));
  if (!expectedPassword?.trim()) {
    return c.json(
      { error: "管理员密码尚未在服务端配置，请在部署平台的环境变量设置中完成后重试。" },
      503,
    );
  }
  if (
    isWeakOrPlaceholderSecret(expectedPassword) ||
    (c.env.SESSION_SECRET && isWeakOrPlaceholderSecret(c.env.SESSION_SECRET))
  ) {
    c.executionCtx.waitUntil(
      recordAdminAudit(c.env.DB, {
        action: "auth.login_blocked",
        category: "auth",
        outcome: "blocked",
        actorIpHash: auditIpHash,
        summary: "检测到弱口令或默认占位密钥，已阻止登录",
      }),
    );
    return c.json(
      {
        error:
          "管理员密码或会话密钥强度不足，系统已暂停登录。请在 Cloudflare 控制台中更新为高强度随机密钥后再试。",
      },
      503,
    );
  }

  const ipHash = await hashClientIp(c.req.raw);
  const rateCheck = await checkLoginRateLimit(c.env.DB, ipHash);
  if (!rateCheck.allowed) {
    c.executionCtx.waitUntil(
      recordAdminAudit(c.env.DB, {
        action: "auth.login_blocked",
        category: "auth",
        outcome: "blocked",
        actorIpHash: auditIpHash,
        summary: `登录尝试过于频繁，已触发冷却限制（剩余 ${rateCheck.retryAfterSec} 秒）`,
      }),
    );
    return c.json(
      { error: `登录失败次数过多，请在 ${rateCheck.retryAfterSec} 秒后重试。`, retryAfterSec: rateCheck.retryAfterSec },
      429,
    );
  }

  let body: { password?: string; turnstileToken?: string };
  try {
    body = await c.req.json();
  } catch {
    return c.json({ error: "请求数据格式不正确，请刷新页面后重试。" }, 400);
  }

  if (c.env.TURNSTILE_SECRET_KEY) {
    const okTurnstile = await verifyTurnstileToken(
      body.turnstileToken || "",
      c.env.TURNSTILE_SECRET_KEY,
      c.req.header("CF-Connecting-IP"),
    );
    if (!okTurnstile) {
      await recordLoginFailure(c.env.DB, ipHash);
      c.executionCtx.waitUntil(
        recordAdminAudit(c.env.DB, {
          action: "auth.login_failure",
          category: "auth",
          outcome: "failure",
          actorIpHash: auditIpHash,
          summary: "人机验证未通过",
        }),
      );
      return c.json({ error: "人机验证未通过，请重试。" }, 403);
    }
  }

  const provided = typeof body.password === "string" ? body.password : "";
  const matched = await timingSafeStringEqual(provided, expectedPassword);
  if (!matched) {
    const lockoutSec = await recordLoginFailure(c.env.DB, ipHash);
    c.executionCtx.waitUntil(
      recordAdminAudit(c.env.DB, {
        action: "auth.login_failure",
        category: "auth",
        outcome: "failure",
        actorIpHash: auditIpHash,
        summary: lockoutSec > 0 ? `密码校验失败并触发 ${lockoutSec} 秒冷却` : "密码校验失败",
      }),
    );
    return c.json(
      {
        error: lockoutSec > 0 ? `密码错误，已触发 ${lockoutSec} 秒冷却限制。` : "密码不正确，请核对后重试。",
      },
      401,
    );
  }

  await clearLoginFailures(c.env.DB, ipHash);
  const token = await createSessionToken(getSessionSecret(c.env));
  c.header("Set-Cookie", buildSessionSetCookie(token, c.req.url));
  c.executionCtx.waitUntil(
    Promise.all([
      recordAdminAudit(c.env.DB, {
        action: "auth.login_success",
        category: "auth",
        outcome: "success",
        actorIpHash: auditIpHash,
        summary: "管理员验证通过并建立安全会话",
      }),
      pruneAdminAuditLogs(c.env.DB),
    ]),
  );
  return c.json({ ok: true });
});

app.post("/api/auth/logout", async (c) => {
  const auditIpHash = await hashAuditActorIp(c.req.raw, getSessionSecret(c.env));
  c.executionCtx.waitUntil(
    recordAdminAudit(c.env.DB, {
      action: "auth.logout",
      category: "auth",
      outcome: "success",
      actorIpHash: auditIpHash,
      summary: "管理员已安全退出登录",
    }),
  );
  c.header("Set-Cookie", buildSessionClearCookie(c.req.url));
  return c.json({ ok: true });
});

// Public Site-Wide Search (/api/search?q=...)
app.get("/api/search", async (c) => {
  const q = (c.req.query("q") || "").trim();
  const hits = await searchPublishedContent(c.env.DB, q);
  return c.json({ hits });
});

// Public Password-Protected Page Unlock (/api/page-unlock/:slug)
app.post("/api/page-unlock/:slug", async (c) => {
  const slug = decodeURIComponent(c.req.param("slug") || "").replace(/^\/+|\/+$/g, "");
  const page = await getPageBySlug(c.env.DB, slug, true);
  if (!page || page.pageType === "error_404") {
    return c.json({ error: "Page not found" }, 404);
  }
  const expectedHash = await getPagePasswordHash(c.env.DB, page.id);
  const contentType = c.req.header("Content-Type") || "";
  const wantsJson =
    contentType.includes("application/json") ||
    (c.req.header("Accept") || "").includes("application/json");
  let password = "";
  if (contentType.includes("application/json")) {
    try {
      const body = (await c.req.json()) as { password?: string };
      password = typeof body.password === "string" ? body.password : "";
    } catch {
      password = "";
    }
  } else {
    try {
      const form = await c.req.formData();
      const raw = form.get("password");
      password = typeof raw === "string" ? raw : "";
    } catch {
      password = "";
    }
  }

  if (!expectedHash) {
    return wantsJson ? c.json({ ok: true }) : c.redirect(`/${page.slug}`, 303);
  }

  const providedHash = await hashPagePassword(password, page.id);
  const ok = await timingSafeStringEqual(providedHash, expectedHash);
  if (!ok) {
    if (wantsJson) {
      return c.json({ error: "密码不正确" }, 401);
    }
    return c.redirect(`/${page.slug}?pw_error=1`, 303);
  }

  const secret = getSessionSecret(c.env) || expectedHash;
  const token = await createPageUnlockToken(page.id, secret);
  c.header("Set-Cookie", buildPageUnlockSetCookie(page.id, token, c.req.url));
  return wantsJson ? c.json({ ok: true }) : c.redirect(`/${page.slug}`, 303);
});

// Protect all /api/admin/* endpoints
app.use("/api/admin/*", async (c, next) => {
  const ok = await isAuthenticatedAdmin(c);
  if (!ok) {
    return c.json({ error: "Unauthorized" }, 401);
  }
  await next();
});

// Mount Enterprise Security Posture, Audit Logs, DB Integrity, Content Safety Scanner,
// Backup Dry-Run & Hardened Media Integrity Admin API routes
registerAllEnterpriseSecurityRoutes(app, {
  getSessionSecret,
  purgeCaches: purgePageRelatedCaches,
  mountPrimaryUploadRoute: false,
});

app.get("/api/admin/bootstrap", async (c) => {
  const [settings, pages, taxonomies, redirects, verificationFiles, accessRules, errorPages, stats, media] =
    await Promise.all([
      getSiteSettings(c.env.DB),
      listPages(c.env.DB),
      listTaxonomies(c.env.DB),
      listRedirects(c.env.DB),
      listVerificationFiles(c.env.DB),
      listAccessRules(c.env.DB),
      listErrorPages(c.env.DB),
      getSiteStatsSummary(c.env.DB),
      listMediaAssets(c.env.DB),
    ]);
  return c.json({
    settings,
    pages,
    taxonomies,
    redirects,
    verificationFiles,
    accessRules,
    errorPages,
    stats,
    media,
    starterTemplates: createExtendedStarterTemplates(),
    r2Enabled: Boolean(c.env.MEDIA),
  });
});

app.get("/api/admin/stats", async (c) => {
  const stats = await getSiteStatsSummary(c.env.DB);
  return c.json({ stats });
});

app.post("/api/admin/preview-html", async (c) => {
  const body = (await c.req.json()) as {
    page?: Partial<PageRecord>;
    settings?: Partial<SiteSettings>;
  };
  const [baseSettings, taxonomies, publishedPages, statsSummary] = await Promise.all([
    getSiteSettings(c.env.DB),
    listTaxonomies(c.env.DB),
    listPages(c.env.DB, { publishedOnly: true, include404: false, includeBlocks: false }),
    getSiteStatsSummary(c.env.DB),
  ]);
  const previewSettings: SiteSettings = {
    ...baseSettings,
    ...(body.settings ?? {}),
    theme: { ...baseSettings.theme, ...(body.settings?.theme ?? {}) },
    layout: body.settings?.layout ? { ...baseSettings.layout, ...body.settings.layout } : baseSettings.layout,
  };
  const draftPage: PageRecord = {
    id: body.page?.id || "preview-draft",
    slug: body.page?.slug || "preview",
    pageType: body.page?.pageType || "page",
    title: body.page?.title || "实时预览",
    excerpt: body.page?.excerpt || "",
    coverUrl: body.page?.coverUrl || "",
    blocks: Array.isArray(body.page?.blocks) ? (body.page.blocks as PageBlock[]) : [],
    seoTitle: body.page?.seoTitle || "",
    seoDescription: body.page?.seoDescription || "",
    ogImage: body.page?.ogImage || "",
    noindex: true,
    status: body.page?.status || "draft",
    sortOrder: body.page?.sortOrder ?? 0,
    publishedAt: body.page?.publishedAt ?? null,
    updatedAt: new Date().toISOString(),
    layoutOverride: body.page?.layoutOverride ?? "inherit",
    pinned: Boolean(body.page?.pinned),
    scheduledAt: body.page?.scheduledAt ?? null,
    passwordProtected: Boolean(body.page?.passwordProtected),
    tags: body.page?.tags,
  };
  const nonce = generateNonce();
  const html = renderSsrDocument({
    settings: previewSettings,
    requestUrl: c.req.url,
    currentPath: draftPage.pageType === "home" ? "/" : `/${draftPage.slug}`,
    cspNonce: nonce,
    page: draftPage,
    taxonomies,
    publishedPages,
    statsSummary,
    noindex: true,
  });
  return c.json({ html });
});

app.put("/api/admin/error-pages/:statusCode", async (c) => {
  const statusCode = CONFIGURABLE_ERROR_STATUS_CODES.find(
    (code) => code === Number(c.req.param("statusCode")),
  );
  if (!statusCode) {
    return c.json({ error: "Unsupported error status code" }, 400);
  }

  const body = (await c.req.json()) as Partial<ErrorPageConfig>;
  const title = typeof body.title === "string" ? body.title.trim() : "";
  const description = typeof body.description === "string" ? body.description.trim() : "";
  const actionLabel = typeof body.actionLabel === "string" ? body.actionLabel.trim() : "";
  const rawHref = typeof body.actionHref === "string" ? body.actionHref.trim() : "";
  const safeHref = sanitizeUrl(rawHref, true);
  let actionUrl: URL | null = null;
  try {
    actionUrl = new URL(safeHref, c.req.url);
  } catch {
    actionUrl = null;
  }

  if (
    title.length === 0 ||
    title.length > 100 ||
    description.length === 0 ||
    description.length > 400 ||
    actionLabel.length === 0 ||
    actionLabel.length > 40 ||
    !rawHref.startsWith("/") ||
    rawHref.startsWith("//") ||
    rawHref.includes("\\") ||
    !actionUrl ||
    actionUrl.origin !== new URL(c.req.url).origin
  ) {
    return c.json({ error: "Invalid error page content or internal destination" }, 400);
  }

  const errorPage = await upsertErrorPage(c.env.DB, {
    statusCode,
    title,
    description,
    actionLabel,
    actionHref: `${actionUrl.pathname}${actionUrl.search}${actionUrl.hash}`,
  });
  c.executionCtx.waitUntil(purgePageRelatedCaches(new URL(c.req.url).origin));
  return c.json({ errorPage });
});

// Authenticated 3-Step Setup Wizard completion
app.post("/api/admin/setup", async (c) => {
  const current = await getSiteSettings(c.env.DB);
  if (current.initialized) {
    return c.json({ error: "Site is already initialized" }, 409);
  }

  const body = (await c.req.json()) as {
    siteName?: string;
    siteTagline?: string;
    siteUrl?: string;
    logoUrl?: string;
    logoShape?: SiteSettings["logoShape"];
    seedColor?: string;
    variant?: SiteSettings["theme"]["variant"];
    templateId?: string;
  };

  const templates = createStarterTemplates();
  const chosenTemplate =
    templates.find((t) => t.id === body.templateId) ??
    templates.find((t) => t.id === "portal-home") ??
    templates[0]!;

  const siteName = (body.siteName || "Tonalis Press").trim().slice(0, 80);
  const nextSettings: SiteSettings = {
    ...current,
    siteName,
    siteTagline: (body.siteTagline || "").trim().slice(0, 160),
    siteUrl: (body.siteUrl || "").trim().replace(/\/+$/, ""),
    logoUrl: sanitizeUrl(body.logoUrl || "", true),
    logoShape: body.logoShape || "cookie-8",
    defaultSeoTitle: siteName,
    defaultSeoDescription: (body.siteTagline || `${siteName} — Material Design 3 Portal`).trim(),
    navItems: [
      { id: crypto.randomUUID(), label: "首页", href: "/", visible: true },
      { id: crypto.randomUUID(), label: "组件预览", href: "/design-preview", visible: true },
    ],
    footerText: `© ${new Date().getFullYear()} ${siteName} · Powered by Tonalis Press`,
    theme: {
      ...current.theme,
      seedColor: isValidHexColor(body.seedColor || "") ? body.seedColor! : DEFAULT_THEME_CONFIG.seedColor,
      variant: body.variant || "expressive",
    },
    initialized: true,
  };

  const savedSettings = await saveSiteSettings(c.env.DB, nextSettings);

  // Create initial Home page if none exists — hydrate Hero with user's actual siteName/logo/tagline!
  const existingHome = await getHomePage(c.env.DB, false);
  if (!existingHome) {
    const hydratedBlocks: PageBlock[] = structuredClone(chosenTemplate.blocks).map((blk, idx) => {
      if (idx === 0 && blk.type === "hero") {
        return {
          ...blk,
          title: siteName,
          subtitle: savedSettings.siteTagline || blk.subtitle,
          avatarUrl: savedSettings.logoUrl || blk.avatarUrl,
          avatarText: siteName.slice(0, 2).toUpperCase(),
          avatarShape: savedSettings.logoShape || blk.avatarShape,
        };
      }
      return blk;
    });
    await upsertPage(
      c.env.DB,
      {
        slug: "home",
        pageType: "home",
        title: siteName,
        excerpt: savedSettings.siteTagline,
        coverUrl: "",
        blocks: hydratedBlocks,
        seoTitle: siteName,
        seoDescription: savedSettings.defaultSeoDescription,
        ogImage: "",
        noindex: false,
        status: "published",
        sortOrder: 0,
        publishedAt: new Date().toISOString(),
      },
      true,
    );
  }

  // Create editable Custom 404 page if none exists
  const existing404 = await getCustom404Page(c.env.DB);
  if (!existing404) {
    await upsertPage(
      c.env.DB,
      {
        slug: "error-404",
        pageType: "error_404",
        title: "404 · 页面未找到",
        excerpt: "页面不存在或已被移动。",
        coverUrl: "",
        blocks: createDefault404Blocks(),
        seoTitle: "404 · 页面未找到",
        seoDescription: "页面不存在或已被移动。",
        ogImage: "",
        noindex: true,
        status: "published",
        sortOrder: 999,
        publishedAt: new Date().toISOString(),
      },
      true,
    );
  }

  const origin = new URL(c.req.url).origin;
  const auditIpHash = await hashAuditActorIp(c.req.raw, getSessionSecret(c.env));
  c.executionCtx.waitUntil(
    Promise.all([
      purgePageRelatedCaches(origin, ["home", "error-404"]),
      recordAdminAudit(c.env.DB, {
        action: "settings.setup_complete",
        category: "settings",
        outcome: "success",
        actorIpHash: auditIpHash,
        targetType: "site",
        targetId: "default",
        summary: `完成站点初始化：${siteName}`,
      }),
    ]),
  );
  return c.json({ ok: true, settings: savedSettings });
});

app.put("/api/admin/settings", async (c) => {
  const current = await getSiteSettings(c.env.DB);
  const patch = (await c.req.json()) as Partial<SiteSettings> & { syncHomeHero?: boolean };

  const nextTheme = {
    ...current.theme,
    ...(patch.theme ?? {}),
  };
  if (patch.theme?.wallpaperUrl !== undefined) {
    nextTheme.wallpaperUrl = sanitizeUrl(patch.theme.wallpaperUrl.trim(), true);
  }
  if (!isValidHexColor(nextTheme.seedColor)) {
    nextTheme.seedColor = current.theme.seedColor;
  }

  const nextLayout = patch.layout
    ? {
        ...current.layout,
        ...patch.layout,
        header: {
          ...current.layout.header,
          ...(patch.layout.header ?? {}),
          ctaHref:
            patch.layout.header?.ctaHref !== undefined
              ? sanitizeUrl(patch.layout.header.ctaHref, true)
              : current.layout.header.ctaHref,
        },
        footer: {
          ...current.layout.footer,
          ...(patch.layout.footer ?? {}),
          columns: Array.isArray(patch.layout.footer?.columns)
            ? patch.layout.footer.columns
            : current.layout.footer.columns,
        },
        leftSidebar: {
          ...current.layout.leftSidebar,
          ...(patch.layout.leftSidebar ?? {}),
          widgets: Array.isArray(patch.layout.leftSidebar?.widgets)
            ? patch.layout.leftSidebar.widgets
            : current.layout.leftSidebar.widgets,
        },
        rightSidebar: {
          ...current.layout.rightSidebar,
          ...(patch.layout.rightSidebar ?? {}),
          widgets: Array.isArray(patch.layout.rightSidebar?.widgets)
            ? patch.layout.rightSidebar.widgets
            : current.layout.rightSidebar.widgets,
        },
      }
    : current.layout;

  const trimmedSiteName =
    patch.siteName !== undefined ? patch.siteName.trim().slice(0, 80) || current.siteName : current.siteName;
  const nextLogoUrl = patch.logoUrl !== undefined ? sanitizeUrl(patch.logoUrl.trim(), true) : current.logoUrl;
  const nextLogoShape = patch.logoShape ?? current.logoShape;

  const next: SiteSettings = {
    ...current,
    ...patch,
    id: "default",
    siteName: trimmedSiteName,
    defaultSeoTitle:
      patch.defaultSeoTitle !== undefined
        ? patch.defaultSeoTitle.trim().slice(0, 160)
        : trimmedSiteName !== current.siteName &&
            (!current.defaultSeoTitle ||
              current.defaultSeoTitle === current.siteName ||
              current.defaultSeoTitle === DEFAULT_SITE_SETTINGS.defaultSeoTitle)
          ? trimmedSiteName
          : current.defaultSeoTitle,
    siteTagline: patch.siteTagline !== undefined ? patch.siteTagline.trim().slice(0, 160) : current.siteTagline,
    siteUrl: patch.siteUrl !== undefined ? patch.siteUrl.trim().replace(/\/+$/, "") : current.siteUrl,
    logoUrl: nextLogoUrl,
    logoShape: nextLogoShape,
    designPreviewPublic:
      typeof patch.designPreviewPublic === "boolean"
        ? patch.designPreviewPublic
        : current.designPreviewPublic,
    defaultOgImage:
      patch.defaultOgImage !== undefined ? sanitizeUrl(patch.defaultOgImage, true) : current.defaultOgImage,
    theme: nextTheme,
    layout: nextLayout,
    initialized: current.initialized || Boolean(patch.initialized),
  };

  const saved = await saveSiteSettings(c.env.DB, next);

  // Keep Home Page Hero brand identity in sync when requested or when Hero still mirrors old siteName/default
  const brandChanged =
    patch.syncHomeHero === true ||
    saved.siteName !== current.siteName ||
    saved.logoUrl !== current.logoUrl ||
    saved.logoShape !== current.logoShape;
  if (brandChanged) {
    const home = await getHomePage(c.env.DB, false);
    if (home && home.blocks[0]?.type === "hero") {
      const hero = home.blocks[0];
      const heroTitleMatchesOldBrand =
        patch.syncHomeHero === true ||
        hero.title === current.siteName ||
        hero.title === "Tonalis Press" ||
        hero.title.startsWith("Tonalis Press");
      const heroAvatarMatchesOldBrand =
        patch.syncHomeHero === true ||
        !hero.avatarUrl ||
        hero.avatarUrl === current.logoUrl;
      if (heroTitleMatchesOldBrand || heroAvatarMatchesOldBrand || saved.logoShape !== current.logoShape) {
        const updatedBlocks = [...home.blocks];
        updatedBlocks[0] = {
          ...hero,
          title: heroTitleMatchesOldBrand ? saved.siteName : hero.title,
          avatarUrl: heroAvatarMatchesOldBrand ? saved.logoUrl : hero.avatarUrl,
          avatarText: heroTitleMatchesOldBrand ? saved.siteName.slice(0, 2).toUpperCase() : hero.avatarText,
          avatarShape: saved.logoShape,
        };
        await upsertPage(
          c.env.DB,
          {
            ...home,
            title: home.title === current.siteName ? saved.siteName : home.title,
            blocks: updatedBlocks,
          },
          false,
        );
      }
    }
  }

  const allPages = await listPages(c.env.DB, { includeBlocks: saved.siteName !== current.siteName });
  if (saved.siteName !== current.siteName) {
    const previousNames = [
      ...new Set([
        current.siteName,
        current.defaultSeoTitle,
        DEFAULT_SITE_SETTINGS.siteName,
        DEFAULT_SITE_SETTINGS.defaultSeoTitle,
      ]),
    ].filter(Boolean);

    for (const page of allPages) {
      if (!page.seoTitle) continue;
      let seoTitle = page.seoTitle;

      for (const previousName of previousNames) {
        if (seoTitle === previousName) {
          seoTitle = saved.siteName;
          break;
        }
        if (seoTitle.startsWith(`${previousName} · `)) {
          seoTitle = `${saved.siteName}${seoTitle.slice(previousName.length)}`;
          break;
        }
        if (seoTitle.endsWith(` · ${previousName}`)) {
          seoTitle = `${seoTitle.slice(0, -previousName.length)}${saved.siteName}`;
          break;
        }
      }

      if (seoTitle !== page.seoTitle) {
        await upsertPage(c.env.DB, { ...page, seoTitle }, false);
      }
    }
  }

  const origin = new URL(c.req.url).origin;
  const extraPurgePaths: string[] = [];
  for (const wpRaw of [current.theme.wallpaperUrl, saved.theme.wallpaperUrl]) {
    const safeWp = wpRaw ? sanitizeUrl(wpRaw.trim(), true) : "";
    if (safeWp && !safeWp.startsWith("/")) {
      extraPurgePaths.push(`/api/wallpaper?v=${shortUrlHash(safeWp)}`);
    }
  }
  const auditIpHash = await hashAuditActorIp(c.req.raw, getSessionSecret(c.env));
  c.executionCtx.waitUntil(
    Promise.all([
      purgePageRelatedCaches(
        origin,
        allPages.map((p) => p.slug),
        [],
        extraPurgePaths,
      ),
      recordAdminAudit(c.env.DB, {
        action: "settings.update",
        category: "settings",
        outcome: "success",
        actorIpHash: auditIpHash,
        targetType: "settings",
        targetId: "default",
        summary: "更新了站点配置、外观或布局参数",
        details: { updatedKeys: Object.keys(patch) },
      }),
    ]),
  );

  return c.json({ settings: saved });
});

// Pages CRUD, Duplicate, Revisions & Rollback
app.get("/api/admin/pages", async (c) => {
  const pages = await listPages(c.env.DB);
  return c.json({ pages });
});

app.post("/api/admin/pages", async (c) => {
  const body = (await c.req.json()) as Partial<PageRecord> & {
    tagIds?: string[];
    accessPassword?: string;
    clearPassword?: boolean;
  };
  const pageType = body.pageType || "page";
  const allowSpecial = pageType === "home" || pageType === "error_404";
  const slugCheck = validateSlug(body.slug || "", { allowSpecial });
  if (!slugCheck.valid) {
    return c.json({ error: slugCheck.reason || "Invalid slug" }, 400);
  }

  try {
    const pageId = crypto.randomUUID();
    const passwordHash =
      typeof body.accessPassword === "string" && body.accessPassword.trim().length > 0
        ? await hashPagePassword(body.accessPassword.trim(), pageId)
        : undefined;
    const saved = await upsertPage(
      c.env.DB,
      {
        id: pageId,
        slug: slugCheck.normalized,
        pageType,
        title: (body.title || "未命名页面").trim(),
        excerpt: (body.excerpt || "").trim(),
        coverUrl: sanitizeUrl(body.coverUrl || "", true),
        blocks: sanitizePageBlocksForStorage(body.blocks),
        seoTitle: (body.seoTitle || "").trim(),
        seoDescription: (body.seoDescription || "").trim(),
        ogImage: sanitizeUrl(body.ogImage || "", true),
        noindex: pageType === "error_404" ? true : Boolean(body.noindex),
        status: body.status || "draft",
        sortOrder: Number.isFinite(body.sortOrder) ? Number(body.sortOrder) : 10,
        publishedAt: body.publishedAt ?? null,
        tagIds: body.tagIds,
        layoutOverride: body.layoutOverride ?? "inherit",
        pinned: Boolean(body.pinned),
        scheduledAt: body.scheduledAt ?? null,
        passwordHash,
      },
      true,
    );

    const origin = new URL(c.req.url).origin;
    const settings = await getSiteSettings(c.env.DB);
    const siteOrigin = resolveSiteOrigin(settings, c.req.url);
    c.executionCtx.waitUntil(
      purgePageRelatedCaches(
        origin,
        [saved.slug],
        saved.tags?.map((t) => t.slug) ?? [],
      ),
    );
    if (saved.status === "published" && !saved.noindex && saved.pageType !== "error_404" && settings.indexNowKey) {
      const targetUrl = saved.pageType === "home" ? `${siteOrigin}/` : `${siteOrigin}/${saved.slug}`;
      c.executionCtx.waitUntil(submitIndexNow(siteOrigin, settings.indexNowKey, [targetUrl]));
    }
    const auditIpHash = await hashAuditActorIp(c.req.raw, getSessionSecret(c.env));
    c.executionCtx.waitUntil(
      recordAdminAudit(c.env.DB, {
        action: saved.status === "published" ? "page.publish" : "page.create",
        category: "page",
        outcome: "success",
        actorIpHash: auditIpHash,
        targetType: "page",
        targetId: saved.id,
        summary: `创建页面「${saved.title}」（/${saved.slug}）`,
        details: { status: saved.status, blockCount: saved.blocks.length },
      }),
    );
    return c.json({ page: saved }, 201);
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Failed to create page";
    return c.json({ error: msg }, 400);
  }
});

app.put("/api/admin/pages/:id", async (c) => {
  const id = c.req.param("id");
  const existing = await getPageById(c.env.DB, id);
  if (!existing) {
    return c.json({ error: "Page not found" }, 404);
  }

  const body = (await c.req.json()) as Partial<PageRecord> & {
    tagIds?: string[];
    accessPassword?: string;
    clearPassword?: boolean;
  };
  const pageType = body.pageType ?? existing.pageType;
  const allowSpecial = pageType === "home" || pageType === "error_404";
  const slugCheck = validateSlug(body.slug ?? existing.slug, { allowSpecial });
  if (!slugCheck.valid) {
    return c.json({ error: slugCheck.reason || "Invalid slug" }, 400);
  }

  try {
    let passwordHash: string | undefined;
    let clearPassword = false;
    if (body.clearPassword) {
      clearPassword = true;
    } else if (typeof body.accessPassword === "string" && body.accessPassword.trim().length > 0) {
      passwordHash = await hashPagePassword(body.accessPassword.trim(), id);
    }
    const saved = await upsertPage(
      c.env.DB,
      {
        id,
        slug: slugCheck.normalized,
        pageType,
        title: (body.title ?? existing.title).trim(),
        excerpt: (body.excerpt ?? existing.excerpt).trim(),
        coverUrl: body.coverUrl !== undefined ? sanitizeUrl(body.coverUrl, true) : existing.coverUrl,
        blocks: Array.isArray(body.blocks) ? sanitizePageBlocksForStorage(body.blocks) : existing.blocks,
        seoTitle: (body.seoTitle ?? existing.seoTitle).trim(),
        seoDescription: (body.seoDescription ?? existing.seoDescription).trim(),
        ogImage: body.ogImage !== undefined ? sanitizeUrl(body.ogImage, true) : existing.ogImage,
        noindex: pageType === "error_404" ? true : (body.noindex ?? existing.noindex),
        status: body.status ?? existing.status,
        sortOrder: body.sortOrder ?? existing.sortOrder,
        publishedAt: body.publishedAt !== undefined ? body.publishedAt : existing.publishedAt,
        tagIds: body.tagIds,
        layoutOverride: body.layoutOverride ?? existing.layoutOverride ?? "inherit",
        pinned: body.pinned !== undefined ? Boolean(body.pinned) : Boolean(existing.pinned),
        scheduledAt: body.scheduledAt !== undefined ? body.scheduledAt : (existing.scheduledAt ?? null),
        passwordHash,
        clearPassword,
      },
      true,
    );

    const origin = new URL(c.req.url).origin;
    const settings = await getSiteSettings(c.env.DB);
    const siteOrigin = resolveSiteOrigin(settings, c.req.url);
    c.executionCtx.waitUntil(
      purgePageRelatedCaches(
        origin,
        [existing.slug, saved.slug],
        [...(existing.tags?.map((t) => t.slug) ?? []), ...(saved.tags?.map((t) => t.slug) ?? [])],
      ),
    );
    if (saved.status === "published" && !saved.noindex && saved.pageType !== "error_404" && settings.indexNowKey) {
      const targetUrl = saved.pageType === "home" ? `${siteOrigin}/` : `${siteOrigin}/${saved.slug}`;
      c.executionCtx.waitUntil(submitIndexNow(siteOrigin, settings.indexNowKey, [targetUrl]));
    }
    const auditIpHash = await hashAuditActorIp(c.req.raw, getSessionSecret(c.env));
    const pageAction =
      saved.status === "published" && existing.status !== "published"
        ? "page.publish"
        : saved.status !== "published" && existing.status === "published"
          ? "page.unpublish"
          : "page.update";
    c.executionCtx.waitUntil(
      recordAdminAudit(c.env.DB, {
        action: pageAction,
        category: "page",
        outcome: "success",
        actorIpHash: auditIpHash,
        targetType: "page",
        targetId: saved.id,
        summary: `更新页面「${saved.title}」（状态：${saved.status}）`,
        details: { slug: saved.slug, status: saved.status, blockCount: saved.blocks.length },
      }),
    );
    return c.json({ page: saved });
  } catch (err) {
    return c.json({ error: err instanceof Error ? err.message : "Failed to save page" }, 400);
  }
});

app.post("/api/admin/pages/:id/duplicate", async (c) => {
  const source = await getPageById(c.env.DB, c.req.param("id"));
  if (!source) return c.json({ error: "Page not found" }, 404);

  const baseSlug = source.slug === "home" || source.slug === "error-404" ? "page" : source.slug;
  const suffix = Math.random().toString(36).slice(2, 6);
  const newSlug = `${baseSlug}-copy-${suffix}`;

  const cloned = await upsertPage(
    c.env.DB,
    {
      ...source,
      id: undefined,
      slug: newSlug,
      pageType: source.pageType === "home" || source.pageType === "error_404" ? "page" : source.pageType,
      title: `${source.title} (副本)`,
      status: "draft",
      publishedAt: null,
      tagIds: source.tags?.map((t) => t.id),
    },
    true,
  );
  return c.json({ page: cloned }, 201);
});

app.delete("/api/admin/pages/:id", async (c) => {
  const existing = await getPageById(c.env.DB, c.req.param("id"));
  if (!existing) return c.json({ error: "Page not found" }, 404);
  if (existing.pageType === "home" || existing.pageType === "error_404") {
    return c.json({ error: "Cannot delete built-in home or 404 page" }, 400);
  }
  await deletePage(c.env.DB, existing.id);
  const origin = new URL(c.req.url).origin;
  const auditIpHash = await hashAuditActorIp(c.req.raw, getSessionSecret(c.env));
  c.executionCtx.waitUntil(
    Promise.all([
      purgePageRelatedCaches(origin, [existing.slug]),
      recordAdminAudit(c.env.DB, {
        action: "page.delete",
        category: "page",
        outcome: "success",
        actorIpHash: auditIpHash,
        targetType: "page",
        targetId: existing.id,
        summary: `删除页面「${existing.title}」（/${existing.slug}）`,
      }),
    ]),
  );
  return c.json({ ok: true });
});

app.get("/api/admin/pages/:id/revisions", async (c) => {
  const revisions = await listPageRevisions(c.env.DB, c.req.param("id"));
  return c.json({ revisions });
});

app.post("/api/admin/pages/:id/revisions/:revId/restore", async (c) => {
  const restored = await restorePageRevision(c.env.DB, c.req.param("id"), c.req.param("revId"));
  if (!restored) return c.json({ error: "Revision not found" }, 404);
  const origin = new URL(c.req.url).origin;
  const auditIpHash = await hashAuditActorIp(c.req.raw, getSessionSecret(c.env));
  c.executionCtx.waitUntil(
    Promise.all([
      purgePageRelatedCaches(origin, [restored.slug]),
      recordAdminAudit(c.env.DB, {
        action: "page.restore",
        category: "page",
        outcome: "success",
        actorIpHash: auditIpHash,
        targetType: "page",
        targetId: restored.id,
        summary: `将页面「${restored.title}」回滚至历史版本`,
      }),
    ]),
  );
  return c.json({ page: restored });
});

// Taxonomies CRUD
app.post("/api/admin/taxonomies", async (c) => {
  const body = (await c.req.json()) as { id?: string; slug?: string; name?: string; description?: string };
  const slug = (body.slug || "").trim().toLowerCase();
  if (!validateTagSlug(slug) || !body.name?.trim()) {
    return c.json({ error: "Invalid tag name or slug" }, 400);
  }
  const saved = await upsertTaxonomy(c.env.DB, {
    id: body.id,
    slug,
    name: body.name.trim(),
    description: (body.description || "").trim(),
  });
  c.executionCtx.waitUntil(purgePageRelatedCaches(new URL(c.req.url).origin, [], [saved.slug]));
  return c.json({ taxonomy: saved });
});

app.delete("/api/admin/taxonomies/:id", async (c) => {
  await deleteTaxonomy(c.env.DB, c.req.param("id"));
  c.executionCtx.waitUntil(purgePageRelatedCaches(new URL(c.req.url).origin));
  return c.json({ ok: true });
});

// Redirects CRUD
app.post("/api/admin/redirects", async (c) => {
  const body = (await c.req.json()) as {
    id?: string;
    fromPath?: string;
    toPath?: string;
    statusCode?: 301 | 302;
    enabled?: boolean;
  };
  const fromPath = (body.fromPath || "").trim();
  const toPath = sanitizeUrl(body.toPath || "", true);
  if (!fromPath.startsWith("/") || !toPath) {
    return c.json({ error: "Invalid redirect paths" }, 400);
  }
  const saved = await upsertRedirect(c.env.DB, {
    id: body.id,
    fromPath,
    toPath,
    statusCode: body.statusCode === 302 ? 302 : 301,
    enabled: body.enabled !== false,
  });
  c.executionCtx.waitUntil(purgePageRelatedCaches(new URL(c.req.url).origin, [], [], [saved.fromPath]));
  return c.json({ redirect: saved });
});

app.delete("/api/admin/redirects/:id", async (c) => {
  await deleteRedirect(c.env.DB, c.req.param("id"));
  c.executionCtx.waitUntil(purgePageRelatedCaches(new URL(c.req.url).origin));
  return c.json({ ok: true });
});

// Verification Files CRUD
app.post("/api/admin/verification-files", async (c) => {
  const body = (await c.req.json()) as {
    id?: string;
    path?: string;
    content?: string;
    contentType?: string;
    enabled?: boolean;
  };
  const path = (body.path || "").trim();
  if (!validateVerificationPath(path)) {
    return c.json({ error: "Invalid or reserved verification file path" }, 400);
  }
  const saved = await upsertVerificationFile(c.env.DB, {
    id: body.id,
    path,
    content: body.content ?? "",
    contentType: body.contentType || "text/plain; charset=utf-8",
    enabled: body.enabled !== false,
  });
  c.executionCtx.waitUntil(purgePageRelatedCaches(new URL(c.req.url).origin, [], [], [saved.path]));
  return c.json({ verificationFile: saved });
});

app.delete("/api/admin/verification-files/:id", async (c) => {
  await deleteVerificationFile(c.env.DB, c.req.param("id"));
  c.executionCtx.waitUntil(purgePageRelatedCaches(new URL(c.req.url).origin));
  return c.json({ ok: true });
});

// Access Control Rules CRUD + Live UA/Rule Match Tester
app.post("/api/admin/access-rules", async (c) => {
  const body = (await c.req.json()) as Partial<AccessRule>;
  if (!body.name?.trim() || !body.pattern?.trim()) {
    return c.json({ error: "Rule name and pattern are required" }, 400);
  }
  if (body.matchMode === "regex") {
    const regexCheck = isSafeRegexPattern(body.pattern);
    if (!regexCheck.safe) {
      return c.json({ error: regexCheck.reason || "正则表达式存在安全风险，请简化规则后重试" }, 400);
    }
  }
  const saved = await upsertAccessRule(c.env.DB, {
    id: body.id,
    name: body.name.trim(),
    enabled: body.enabled !== false,
    matchTarget: body.matchTarget || "user_agent",
    matchMode: body.matchMode || "contains",
    pattern: body.pattern.trim(),
    action: body.action || "custom_404",
    actionValue: body.action === "redirect" ? sanitizeUrl(body.actionValue || "", true) : "",
    priority: Number.isFinite(body.priority) ? Number(body.priority) : 100,
  });
  const auditIpHash = await hashAuditActorIp(c.req.raw, getSessionSecret(c.env));
  c.executionCtx.waitUntil(
    Promise.all([
      purgePageRelatedCaches(new URL(c.req.url).origin),
      recordAdminAudit(c.env.DB, {
        action: "security.rule_save",
        category: "security",
        outcome: "success",
        actorIpHash: auditIpHash,
        targetType: "access_rule",
        targetId: saved.id,
        summary: `保存访问控制规则「${saved.name}」`,
        details: { matchTarget: saved.matchTarget, matchMode: saved.matchMode, action: saved.action, enabled: saved.enabled },
      }),
    ]),
  );
  return c.json({ accessRule: saved });
});

app.delete("/api/admin/access-rules/:id", async (c) => {
  const id = c.req.param("id");
  await deleteAccessRule(c.env.DB, id);
  const auditIpHash = await hashAuditActorIp(c.req.raw, getSessionSecret(c.env));
  c.executionCtx.waitUntil(
    Promise.all([
      purgePageRelatedCaches(new URL(c.req.url).origin),
      recordAdminAudit(c.env.DB, {
        action: "security.rule_delete",
        category: "security",
        outcome: "success",
        actorIpHash: auditIpHash,
        targetType: "access_rule",
        targetId: id,
        summary: "删除了一条访问控制规则",
      }),
    ]),
  );
  return c.json({ ok: true });
});

app.post("/api/admin/access-rules/test", async (c) => {
  const body = (await c.req.json()) as {
    userAgent?: string;
    clientHints?: string;
    country?: string;
    asn?: string;
  };
  const rules = await listAccessRules(c.env.DB, true);
  const matched = evaluateAccessRules(rules, {
    userAgent: body.userAgent ?? "",
    clientHints: body.clientHints ?? "",
    country: (body.country ?? "").toUpperCase(),
    asn: body.asn ?? "",
  });
  return c.json({ matched });
});

// Safe SSRF-guarded Wallpaper Proxy for Admin Live Monet Pixel Extraction
app.get("/api/admin/wallpaper-proxy", async (c) => {
  const rawUrl = c.req.query("url") || "";
  const check = validateExternalHttpsUrl(rawUrl);
  if (!check.valid || !check.url) {
    return c.json({ error: check.reason || "Blocked URL" }, 400);
  }
  try {
    const upstream = await fetch(check.url.toString(), {
      redirect: "follow",
      headers: { Accept: "image/*" },
    });
    if (!upstream.ok) {
      return c.json({ error: `Upstream returned ${upstream.status}` }, 502);
    }
    const contentType = upstream.headers.get("Content-Type") || "";
    if (!contentType.startsWith("image/")) {
      return c.json({ error: "Target URL did not return an image" }, 400);
    }
    const headers = new Headers();
    headers.set("Content-Type", contentType);
    headers.set("Cache-Control", "private, max-age=300");
    return new Response(upstream.body, { headers });
  } catch {
    return c.json({ error: "Failed to fetch external image" }, 502);
  }
});

// Media Library CRUD (R2 Upload + External Image URL Bookmarks)
app.get("/api/admin/media", async (c) => {
  const media = await listMediaAssets(c.env.DB);
  return c.json({ media, r2Enabled: Boolean(c.env.MEDIA) });
});

app.post("/api/admin/media", async (c) => {
  return handleHardenedMediaUpload(c, { getSessionSecret });
});

app.delete("/api/admin/media/:id", async (c) => {
  const id = c.req.param("id");
  const deleted = await deleteMediaAsset(c.env.DB, id);
  if (!deleted) return c.json({ error: "未找到对应的媒体文件" }, 404);
  if (deleted.source === "r2" && deleted.url.startsWith("/media/") && c.env.MEDIA) {
    const key = deleted.url.slice("/media/".length);
    await c.env.MEDIA.delete(key).catch(() => {});
  }
  const auditIpHash = await hashAuditActorIp(c.req.raw, getSessionSecret(c.env));
  c.executionCtx.waitUntil(
    recordAdminAudit(c.env.DB, {
      action: "media.delete",
      category: "media",
      outcome: "success",
      actorIpHash: auditIpHash,
      targetType: "media",
      targetId: deleted.id,
      summary: `移除媒体文件「${deleted.name}」`,
    }),
  );
  return c.json({ ok: true });
});

// Full Site Backup Import & Restore (validated, transactional with snapshot rollback + audit)
app.post("/api/admin/import", async (c) => {
  let payload: {
    mode?: "merge" | "replace";
    bundle?: Parameters<typeof importSiteBundle>[1];
  };
  try {
    payload = await c.req.json();
  } catch {
    return c.json({ error: "备份文件不是有效的 JSON 格式" }, 400);
  }
  const mode = payload.mode === "replace" ? "replace" : "merge";
  const bundle = payload.bundle ?? (payload as unknown as Parameters<typeof importSiteBundle>[1]);
  if (!bundle || typeof bundle !== "object" || (!bundle.settings && !Array.isArray(bundle.pages))) {
    return c.json({ error: "无效的备份文件结构" }, 400);
  }
  const result = await executeSafeBackupImport(c.env.DB, bundle, mode);
  const auditIpHash = await hashAuditActorIp(c.req.raw, getSessionSecret(c.env));
  if (!result.applied) {
    c.executionCtx.waitUntil(
      recordAdminAudit(c.env.DB, {
        action: "backup.import",
        category: "backup",
        outcome: "blocked",
        actorIpHash: auditIpHash,
        summary: `备份导入被校验拦截（${result.report.issues.filter((i) => i.severity === "error").length} 项错误）`,
      }),
    );
    return c.json(
      { error: result.error || "备份校验未通过，未对现有数据做任何修改", report: result.report },
      400,
    );
  }
  const allPages = await listPages(c.env.DB, { includeBlocks: false });
  const origin = new URL(c.req.url).origin;
  const appliedCounts = result.applied ?? {
    pages: 0,
    taxonomies: 0,
    redirects: 0,
    verificationFiles: 0,
    accessRules: 0,
    errorPages: 0,
  };
  c.executionCtx.waitUntil(
    Promise.all([
      purgePageRelatedCaches(
        origin,
        allPages.map((p) => p.slug),
      ),
      recordAdminAudit(c.env.DB, {
        action: "backup.import",
        category: "backup",
        outcome: "success",
        actorIpHash: auditIpHash,
        summary: `已通过${mode === "replace" ? "完整覆盖" : "合并"}模式恢复站点备份`,
        details: { mode, counts: appliedCounts },
      }),
    ]),
  );
  return c.json({ ok: true, mode, counts: appliedCounts, report: result.report });
});

// Full Site Backup Export (Sanitized JSON or Markdown Archive with SHA-256 fingerprint + audit)
app.get("/api/admin/export", async (c) => {
  const format = c.req.query("format") || "json";
  const rawBundle = await exportSiteBundle(c.env.DB);
  const auditIpHash = await hashAuditActorIp(c.req.raw, getSessionSecret(c.env));

  if (format === "markdown") {
    const mdResult = await renderSafeMarkdownArchive(rawBundle);
    c.executionCtx.waitUntil(
      recordAdminAudit(c.env.DB, {
        action: "backup.export",
        category: "backup",
        outcome: "success",
        actorIpHash: auditIpHash,
        summary: `导出了 Markdown 站点文档归档（${mdResult.pageCount} 个页面）`,
      }),
    );
    return new Response(mdResult.markdown, {
      headers: {
        "Content-Type": "text/markdown; charset=utf-8",
        "Content-Disposition": `attachment; filename="tonalis-press-export-${new Date().toISOString().slice(0, 10)}.md"`,
        "X-Backup-SHA256": mdResult.sha256Hex,
      },
    });
  }

  const sanitized = await sanitizeExportBundle(rawBundle);
  c.executionCtx.waitUntil(
    recordAdminAudit(c.env.DB, {
      action: "backup.export",
      category: "backup",
      outcome: "success",
      actorIpHash: auditIpHash,
      summary: `导出了完整 JSON 站点备份（${sanitized.bundle.pages.length} 个页面）`,
      details: {
        redactedUrlCount: sanitized.redactedUrlCount,
        strippedSensitiveFields: sanitized.strippedSensitiveFields,
      },
    }),
  );
  return new Response(JSON.stringify(sanitized.bundle, null, 2), {
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Content-Disposition": `attachment; filename="tonalis-press-backup-${new Date().toISOString().slice(0, 10)}.json"`,
      "X-Backup-SHA256": sanitized.sha256Hex,
    },
  });
});

// =========================================================================
// 5. Public Dynamic OG Image Route (/og/:slug.svg)
// =========================================================================
app.get("/og/:name", async (c) => {
  const name = c.req.param("name");
  if (!name.endsWith(".svg")) return c.text("Not Found", 404);
  const reqUrl = new URL(c.req.url);
  const cached = await readEdgeCache(reqUrl.origin, reqUrl.pathname);
  if (cached) return cached;

  const slug = decodeURIComponent(name.slice(0, -4));
  const settings = await getSiteSettings(c.env.DB);

  let title = settings.siteName;
  let subtitle = settings.siteTagline;

  if (slug === "design-preview") {
    if (!settings.designPreviewPublic) return c.text("Not Found", 404);
    title = "Material Design 3 Expressive";
    subtitle = "Tonalis Press Component Museum & Motion Physics";
  } else if (slug !== "home") {
    const page = await getPageBySlug(c.env.DB, slug, true);
    if (page) {
      title = page.title;
      subtitle = page.excerpt || page.seoDescription || settings.siteTagline;
    }
  }

  const svg = renderDynamicOgSvg({
    title,
    subtitle,
    siteName: settings.siteName,
    settings,
  });

  const response = new Response(svg, {
    headers: {
      "Content-Type": "image/svg+xml; charset=utf-8",
      "Cache-Control": "public, max-age=3600",
      "X-Content-Type-Options": "nosniff",
    },
  });
  c.executionCtx.waitUntil(writeEdgeCache(reqUrl.origin, reqUrl.pathname, response, 3600));
  return response;
});

// =========================================================================
// 6. SEO Endpoints (/sitemap.xml, /sitemap-:n.xml, /robots.txt, /rss.xml)
// =========================================================================
app.get("/robots.txt", async (c) => {
  const reqUrl = new URL(c.req.url);
  const cached = await readEdgeCache(reqUrl.origin, "/robots.txt");
  if (cached) return cached;

  const settings = await getSiteSettings(c.env.DB);
  const origin = resolveSiteOrigin(settings, c.req.url);
  const response = new Response(renderRobotsTxt(origin, settings.initialized), {
    headers: {
      "Content-Type": "text/plain; charset=utf-8",
      "Cache-Control": "public, max-age=300",
    },
  });
  c.executionCtx.waitUntil(writeEdgeCache(reqUrl.origin, "/robots.txt", response, 300));
  return response;
});

app.get("/sitemap.xml", async (c) => {
  const reqUrl = new URL(c.req.url);
  const cached = await readEdgeCache(reqUrl.origin, "/sitemap.xml");
  if (cached) return cached;

  const [settings, pages, taxonomies] = await Promise.all([
    getSiteSettings(c.env.DB),
    listPages(c.env.DB, { publishedOnly: true, include404: false, includeBlocks: false }),
    listTaxonomies(c.env.DB),
  ]);
  const origin = resolveSiteOrigin(settings, c.req.url);
  const entries = collectSitemapEntries(origin, pages, taxonomies);
  const xml = shouldUseSitemapIndex(entries.length)
    ? renderSitemapIndexXml(origin, entries.length)
    : renderSitemapXml(entries);
  const response = new Response(xml, {
    headers: {
      "Content-Type": "application/xml; charset=utf-8",
      "Cache-Control": "public, max-age=300",
    },
  });
  c.executionCtx.waitUntil(writeEdgeCache(reqUrl.origin, "/sitemap.xml", response, 300));
  return response;
});

app.get("/sitemap-index.xml", async (c) => {
  const reqUrl = new URL(c.req.url);
  const cached = await readEdgeCache(reqUrl.origin, "/sitemap-index.xml");
  if (cached) return cached;

  const [settings, pages, taxonomies] = await Promise.all([
    getSiteSettings(c.env.DB),
    listPages(c.env.DB, { publishedOnly: true, include404: false, includeBlocks: false }),
    listTaxonomies(c.env.DB),
  ]);
  const origin = resolveSiteOrigin(settings, c.req.url);
  const entries = collectSitemapEntries(origin, pages, taxonomies);
  const response = new Response(renderSitemapIndexXml(origin, entries.length), {
    headers: {
      "Content-Type": "application/xml; charset=utf-8",
      "Cache-Control": "public, max-age=300",
    },
  });
  c.executionCtx.waitUntil(writeEdgeCache(reqUrl.origin, "/sitemap-index.xml", response, 300));
  return response;
});

app.get("/sitemap-:page{^[0-9]+\\.xml$}", async (c) => {
  const reqUrl = new URL(c.req.url);
  const cached = await readEdgeCache(reqUrl.origin, reqUrl.pathname);
  if (cached) return cached;

  const raw = c.req.param("page") ?? "1.xml";
  const pageNum = Number.parseInt(raw.replace(".xml", ""), 10) || 1;
  const [settings, pages, taxonomies] = await Promise.all([
    getSiteSettings(c.env.DB),
    listPages(c.env.DB, { publishedOnly: true, include404: false, includeBlocks: false }),
    listTaxonomies(c.env.DB),
  ]);
  const origin = resolveSiteOrigin(settings, c.req.url);
  const entries = collectSitemapEntries(origin, pages, taxonomies);
  const slice = sliceSitemapPage(entries, pageNum);
  const response = new Response(renderSitemapXml(slice), {
    headers: {
      "Content-Type": "application/xml; charset=utf-8",
      "Cache-Control": "public, max-age=300",
    },
  });
  c.executionCtx.waitUntil(writeEdgeCache(reqUrl.origin, reqUrl.pathname, response, 300));
  return response;
});

app.get("/rss.xml", async (c) => {
  const reqUrl = new URL(c.req.url);
  const cached = await readEdgeCache(reqUrl.origin, "/rss.xml");
  if (cached) return cached;

  const [settings, pages] = await Promise.all([
    getSiteSettings(c.env.DB),
    listPages(c.env.DB, { publishedOnly: true, include404: false, includeBlocks: false }),
  ]);
  const origin = resolveSiteOrigin(settings, c.req.url);
  const response = new Response(renderRssXml(origin, settings, pages), {
    headers: {
      "Content-Type": "application/rss+xml; charset=utf-8",
      "Cache-Control": "public, max-age=300",
    },
  });
  c.executionCtx.waitUntil(writeEdgeCache(reqUrl.origin, "/rss.xml", response, 300));
  return response;
});

// =========================================================================
// 7. /design-preview Component Museum (Phase 1 Verification Showcase)
// =========================================================================
app.get("/design-preview", async (c) => {
  const reqUrl = new URL(c.req.url);
  const settings = await getSiteSettings(c.env.DB);
  const wantsPreview = reqUrl.searchParams.get("preview") === "1";
  const isAdminPreview = wantsPreview && (await isAuthenticatedAdmin(c));
  if (!settings.designPreviewPublic && !isAdminPreview) {
    return renderCustom404Response(c, settings);
  }
  if (settings.designPreviewPublic && !isAdminPreview && !reqUrl.search) {
    const cached = await readEdgeCache(reqUrl.origin, "/design-preview");
    if (cached) return cached;
  }
  const nonce = generateNonce();
  const previewSettings: SiteSettings = {
    ...settings,
    navItems:
      settings.navItems.length > 0
        ? settings.navItems
        : [
            { id: "n1", label: "首页", href: "/", visible: true },
            { id: "n2", label: "组件博物馆", href: "/design-preview", visible: true },
            { id: "n3", label: "管理后台", href: "/admin", visible: true },
          ],
  };

  const previewPage: PageRecord = {
    id: "design-preview",
    slug: "design-preview",
    pageType: "page",
    title: "Tonalis Press · MD3 组件博物馆",
    excerpt: "Material Design 3 Expressive 视觉地基、双弹簧物理与 10 类标准容器全量验收页",
    coverUrl: "",
    blocks: createDesignPreviewBlocks(),
    seoTitle: "Tonalis Press · Material Design 3 Component Museum",
    seoDescription: "Material Design 3 Expressive 视觉地基、双弹簧物理与 10 类标准容器验收页",
    ogImage: "",
    noindex: true,
    status: "published",
    sortOrder: 0,
    publishedAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };

  const taxonomies = await listTaxonomies(c.env.DB);
  const html = renderSsrDocument({
    settings: previewSettings,
    requestUrl: c.req.url,
    currentPath: "/design-preview",
    cspNonce: nonce,
    page: previewPage,
    taxonomies,
    noindex: true,
    includeDesignPreviewLab: true,
    ogSlug: "design-preview",
  });

  const secHeaders = buildSecurityHeaders({
    requestUrl: c.req.url,
    cspNonce: nonce,
  });

  const response = new Response(html, {
    status: 200,
    headers: {
      "Content-Type": "text/html; charset=utf-8",
      "X-Robots-Tag": "noindex, nofollow",
      "Cache-Control": isAdminPreview ? "no-store" : "public, max-age=0, must-revalidate, s-maxage=300",
      ...secHeaders,
    },
  });
  if (settings.designPreviewPublic && !isAdminPreview && !reqUrl.search) {
    c.executionCtx.waitUntil(writeEdgeCache(reqUrl.origin, "/design-preview", response, 300));
  }
  return response;
});

// =========================================================================
// 8. Public SSR Pipeline (Verification -> IndexNow Key -> Access Rules -> Redirects -> SSR)
// =========================================================================
app.get("*", async (c) => {
  const url = new URL(c.req.url);
  const pathname = url.pathname;
  const [settings, verFile, activeRules, redirectRule] = await Promise.all([
    getSiteSettings(c.env.DB),
    findVerificationFileByPath(c.env.DB, pathname),
    listAccessRules(c.env.DB, true),
    findRedirectByPath(c.env.DB, pathname),
  ]);

  // 8a. IndexNow dynamic verification key file (/<indexNowKey>.txt)
  if (settings.indexNowKey && pathname === `/${settings.indexNowKey}.txt`) {
    return new Response(settings.indexNowKey, {
      headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "public, max-age=3600" },
    });
  }

  // 8b. Custom Webmaster Verification Files from D1
  if (verFile) {
    return new Response(verFile.content, {
      headers: {
        "Content-Type": verFile.contentType || "text/plain; charset=utf-8",
        "X-Content-Type-Options": "nosniff",
        "Cache-Control": "public, max-age=600",
      },
    });
  }

  // 8c. Edge Access Control Rules (silent interception, zero hint headers)
  if (activeRules.length > 0) {
    const matchedRule = evaluateAccessRules(activeRules, extractAccessContext(c.req.raw));
    if (matchedRule) {
      if (matchedRule.action === "status_403") {
        return renderConfiguredErrorResponse(c, settings, 403);
      }
      if (matchedRule.action === "redirect" && matchedRule.actionValue) {
        return c.redirect(matchedRule.actionValue, 302);
      }
      // Default: silent custom 404 page with real HTTP 404
      return renderCustom404Response(c, settings);
    }
  }

  // 8d. Dynamic 301/302 Redirects from D1
  if (redirectRule) {
    return c.redirect(redirectRule.toPath, redirectRule.statusCode);
  }

  // 8e. Uninitialized neutral onboarding card on root
  if (!settings.initialized) {
    if (pathname === "/") {
      const nonce = generateNonce();
      const html = renderSsrDocument({
        settings: { ...DEFAULT_SITE_SETTINGS, theme: settings.theme },
        requestUrl: c.req.url,
        currentPath: "/",
        cspNonce: nonce,
        customMainHtml: renderUninitializedLandingHtml(),
        titleOverride: "Tonalis Press · 站点待初始化",
        noindex: true,
        ogSlug: "home",
      });
      return new Response(html, {
        status: 200,
        headers: {
          "Content-Type": "text/html; charset=utf-8",
          "X-Robots-Tag": "noindex, nofollow",
          ...buildSecurityHeaders({ requestUrl: c.req.url, cspNonce: nonce }),
        },
      });
    }
    return renderCustom404Response(c, settings);
  }

  // Check Admin preview mode (?preview=1 requires valid admin session)
  const wantsPreview = url.searchParams.get("preview") === "1";
  const isAdminPreview = wantsPreview && (await isAuthenticatedAdmin(c));

  // Check Cloudflare Edge Cache for non-preview public GETs
  if (!isAdminPreview && !url.search) {
    const cached = await readEdgeCache(url.origin, pathname);
    if (cached) return cached;
  }

  // 8f. Tag Aggregation Page (/tags/:slug)
  if (pathname.startsWith("/tags/")) {
    const tagSlug = decodeURIComponent(pathname.slice(6)).replace(/\/+$/, "");
    if (!validateTagSlug(tagSlug)) {
      return renderCustom404Response(c, settings);
    }
    const { taxonomy, pages } = await getPublishedPagesByTagSlug(c.env.DB, tagSlug);
    if (!taxonomy) {
      return renderCustom404Response(c, settings);
    }
    const nonce = generateNonce();
    const html = renderSsrDocument({
      settings,
      requestUrl: c.req.url,
      currentPath: `/tags/${taxonomy.slug}`,
      cspNonce: nonce,
      customMainHtml: renderTagArchiveHtml(taxonomy, pages),
      titleOverride: `#${taxonomy.name} · ${settings.siteName}`,
      descriptionOverride: taxonomy.description || `${taxonomy.name} 分类下的全部内容`,
      ogSlug: "home",
    });
    const response = new Response(html, {
      status: 200,
      headers: {
        "Content-Type": "text/html; charset=utf-8",
        ...buildSecurityHeaders({
          requestUrl: c.req.url,
          cspNonce: nonce,
          analyticsDomain: settings.analyticsDomain,
        }),
      },
    });
    c.executionCtx.waitUntil(writeEdgeCache(url.origin, pathname, response, 300));
    return response;
  }

  // 8g. Home Page (/) or Custom Flat Slug (/:slug)
  let page: PageRecord | null = null;
  if (pathname === "/") {
    page = await getHomePage(c.env.DB, !isAdminPreview);
  } else {
    const cleanSlug = pathname.replace(/^\/+|\/+$/g, "");
    if (cleanSlug === "home" || cleanSlug === "error-404") {
      return renderCustom404Response(c, settings);
    }
    page = await getPageBySlug(c.env.DB, cleanSlug, !isAdminPreview);
    if (!page && !isAdminPreview) {
      const archivedPage = await getPageBySlug(c.env.DB, cleanSlug);
      if (archivedPage?.status === "archived" && archivedPage.pageType !== "error_404") {
        return renderConfiguredErrorResponse(c, settings, 410);
      }
    }
  }

  if (!page || page.pageType === "error_404") {
    return renderCustom404Response(c, settings);
  }

  const customFontCssUrl =
    settings.theme.fontMode === "custom" ? settings.theme.customFontCssUrl : undefined;

  // Password-protected page verification gate
  if (page.passwordProtected && !isAdminPreview) {
    const expectedHash = await getPagePasswordHash(c.env.DB, page.id);
    const unlockCookie = extractPageUnlockCookie(c.req.raw, page.id);
    const secret = getSessionSecret(c.env) || expectedHash || "";
    const unlocked =
      !expectedHash ||
      (Boolean(unlockCookie) && Boolean(secret) && (await verifyPageUnlockToken(unlockCookie!, page.id, secret)));

    if (!unlocked) {
      const nonce = generateNonce();
      const errorMessage = url.searchParams.get("pw_error") ? "访问密码不正确，请重新输入。" : undefined;
      const gateHtml = renderSsrDocument({
        settings,
        requestUrl: c.req.url,
        currentPath: pathname === "/" ? "/" : `/${page.slug}`,
        cspNonce: nonce,
        customMainHtml: renderPasswordGateHtml(page, errorMessage),
        titleOverride: `${page.title} · 访问验证`,
        descriptionOverride: "此页面受访问密码保护",
        noindex: true,
        ogSlug: "home",
      });
      return new Response(gateHtml, {
        status: 200,
        headers: {
          "Content-Type": "text/html; charset=utf-8",
          "X-Robots-Tag": "noindex, nofollow",
          "Cache-Control": "no-store",
          ...buildSecurityHeaders({
            requestUrl: c.req.url,
            cspNonce: nonce,
            analyticsDomain: settings.analyticsDomain,
            customFontCssUrl,
          }),
        },
      });
    }
  }

  const needsStatsWidget = [
    ...(settings.layout?.leftSidebar?.widgets ?? []),
    ...(settings.layout?.rightSidebar?.widgets ?? []),
  ].some((w) => w.visible && w.type === "stats");

  const [taxonomies, publishedPages, statsSummary] = await Promise.all([
    listTaxonomies(c.env.DB),
    listPages(c.env.DB, { publishedOnly: true, include404: false, includeBlocks: false }),
    needsStatsWidget ? getSiteStatsSummary(c.env.DB) : Promise.resolve(null),
  ]);
  const nonce = generateNonce();
  const html = renderSsrDocument({
    settings,
    requestUrl: c.req.url,
    currentPath: pathname === "/" ? "/" : `/${page.slug}`,
    cspNonce: nonce,
    page,
    taxonomies,
    publishedPages,
    statsSummary,
    noindex: page.noindex || isAdminPreview || Boolean(page.passwordProtected),
  });

  const secHeaders = buildSecurityHeaders({
    requestUrl: c.req.url,
    cspNonce: nonce,
    analyticsDomain: settings.analyticsDomain,
    customFontCssUrl,
  });

  const response = new Response(html, {
    status: 200,
    headers: {
      "Content-Type": "text/html; charset=utf-8",
      ...(page.noindex || isAdminPreview || page.passwordProtected
        ? { "X-Robots-Tag": "noindex, nofollow" }
        : {}),
      "Cache-Control":
        page.passwordProtected || isAdminPreview
          ? "no-store"
          : "public, max-age=0, must-revalidate, s-maxage=300",
      ...secHeaders,
    },
  });

  if (!isAdminPreview) {
    c.executionCtx.waitUntil(recordDailyPageView(c.env.DB, pathname));
  }

  if (!isAdminPreview && !url.search && !page.passwordProtected) {
    c.executionCtx.waitUntil(writeEdgeCache(url.origin, pathname, response, 300));
  }

  return response;
});

app.onError((err, c) => {
  console.error(
    JSON.stringify({
      message: "unhandled worker error",
      path: new URL(c.req.url).pathname,
      error: err instanceof Error ? err.message : String(err),
    }),
  );
  if (new URL(c.req.url).pathname.startsWith("/api/")) {
    return c.json({ error: "Internal Server Error" }, 500);
  }
  return getSiteSettings(c.env.DB)
    .then((settings) => renderConfiguredErrorResponse(c, settings, 500))
    .catch((renderError: unknown) => {
      console.error(
        JSON.stringify({
          message: "failed to render configured HTTP 500 page",
          error: renderError instanceof Error ? renderError.message : String(renderError),
        }),
      );
      const nonce = generateNonce();
      const fallback = DEFAULT_ERROR_PAGE_CONFIGS.find((item) => item.statusCode === 500)!;
      const html = renderSsrDocument({
        settings: DEFAULT_SITE_SETTINGS,
        requestUrl: c.req.url,
        currentPath: new URL(c.req.url).pathname,
        cspNonce: nonce,
        customMainHtml: renderHttpErrorHtml(fallback),
        titleOverride: "HTTP 500 · 暂时遇到问题",
        descriptionOverride: fallback.description,
        noindex: true,
        ogSlug: "error-500",
      });
      return new Response(html, {
        status: 500,
        headers: {
          "Content-Type": "text/html; charset=utf-8",
          "X-Robots-Tag": "noindex, nofollow",
          "Cache-Control": "no-store",
          ...buildSecurityHeaders({ requestUrl: c.req.url, cspNonce: nonce }),
        },
      });
    });
});

export default app satisfies ExportedHandler<AppEnv>;
