/**
 * Tonalis Press — Edge SSR HTML Renderer
 * Outputs full semantic HTML5 with:
 * - Zero-FOUC inline theme boot script (nonce-protected)
 * - Full Monet SSR light & dark tokens (zero flash before JS)
 * - Dynamic <meta>, canonical, Open Graph, Twitter Card, & JSON-LD
 * - Safari 26 full-bleed wallpaper & liquid glass bottom-bar compliance
 * - Visitor-side Apple-like restraint: ONLY the smart 2-state Light/Dark toggle
 */
import type { PageRecord, SiteSettings, Taxonomy } from "../shared/types";
import { generateMd3Tokens, generateThemeCssBlock } from "../shared/monet";
import { getNeighborShape, getShapePath, renderExpressiveClipDefsSvg } from "../shared/shapes";
import { renderDesignPreviewLabHtml, renderPageBlocks } from "../shared/render-blocks";
import { renderIconSvg } from "../shared/icons";
import { escapeHtml, sanitizeUrl, validateExternalHttpsUrl } from "../shared/validation";
import { resolveSiteOrigin } from "./seo";

export interface SsrRenderOptions {
  settings: SiteSettings;
  requestUrl: string;
  currentPath: string;
  cspNonce: string;
  page?: PageRecord;
  customMainHtml?: string;
  titleOverride?: string;
  descriptionOverride?: string;
  noindex?: boolean;
  includeDesignPreviewLab?: boolean;
  ogSlug?: string;
}

function safeJsonScript(data: unknown): string {
  return JSON.stringify(data).replace(/</g, "\\u003c").replace(/>/g, "\\u003e").replace(/&/g, "\\u0026");
}

function buildJsonLd(
  origin: string,
  settings: SiteSettings,
  currentPath: string,
  page?: PageRecord,
): string {
  const graph: Record<string, unknown>[] = [];
  const fullUrl = `${origin}${currentPath === "/" ? "/" : currentPath}`;

  if (!page || page.pageType === "home") {
    graph.push({
      "@type": "WebSite",
      "@id": `${origin}/#website`,
      url: `${origin}/`,
      name: settings.siteName,
      description: settings.defaultSeoDescription || settings.siteTagline,
    });
  } else if (page.pageType !== "error_404") {
    const hasRelease = page.blocks.some((b) => b.visible && b.type === "release_card");
    if (hasRelease) {
      graph.push({
        "@type": "SoftwareApplication",
        name: page.seoTitle || page.title,
        description: page.seoDescription || page.excerpt || settings.defaultSeoDescription,
        url: fullUrl,
        applicationCategory: "WebApplication",
        operatingSystem: "All",
      });
    } else {
      graph.push({
        "@type": "BlogPosting",
        headline: page.seoTitle || page.title,
        description: page.seoDescription || page.excerpt || settings.defaultSeoDescription,
        url: fullUrl,
        datePublished: page.publishedAt || page.updatedAt,
        dateModified: page.updatedAt,
        publisher: {
          "@type": "Organization",
          name: settings.siteName,
        },
      });
    }

    graph.push({
      "@type": "BreadcrumbList",
      itemListElement: [
        { "@type": "ListItem", position: 1, name: settings.siteName, item: `${origin}/` },
        { "@type": "ListItem", position: 2, name: page.title, item: fullUrl },
      ],
    });
  }

  if (graph.length === 0) return "";
  return `<script type="application/ld+json">${safeJsonScript({ "@context": "https://schema.org", "@graph": graph })}</script>`;
}

function renderTopbar(settings: SiteSettings, currentPath: string): string {
  const visibleNav = settings.navItems.filter((n) => n.visible !== false);
  const logoSafe = settings.logoUrl ? sanitizeUrl(settings.logoUrl, true) : "";
  const logoShape = settings.logoShape || "cookie-8";
  const logoShapePath = getShapePath(logoShape);
  const logoNeighbor = getNeighborShape(logoShape);

  const desktopLinks = visibleNav
    .map((item) => {
      const href = sanitizeUrl(item.href, true);
      if (!href) return "";
      const isActive = href === currentPath || (href !== "/" && currentPath.startsWith(`${href}/`));
      const rel = item.external || /^https?:\/\//i.test(href) ? ' target="_blank" rel="noopener noreferrer"' : "";
      return `<a class="tp-nav-link tp-press-morph tp-ripple-host" href="${escapeHtml(href)}"${isActive ? ' aria-current="page"' : ""}${rel} data-haptic="tap">${escapeHtml(item.label)}</a>`;
    })
    .join("");

  const mobileLinks = visibleNav
    .map((item) => {
      const href = sanitizeUrl(item.href, true);
      if (!href) return "";
      const isActive = href === currentPath;
      const rel = item.external || /^https?:\/\//i.test(href) ? ' target="_blank" rel="noopener noreferrer"' : "";
      return `<a class="tp-mobile-nav-link tp-press-morph tp-ripple-host" href="${escapeHtml(href)}"${isActive ? ' aria-current="page"' : ""}${rel} data-haptic="tap"><span>${escapeHtml(item.label)}</span><span class="tp-mobile-nav-arrow" aria-hidden="true">${renderIconSvg(item.external ? "open_in_new" : "arrow_forward", 16)}</span></a>`;
    })
    .join("");

  const brandLogoInner = logoSafe
    ? `<img src="${escapeHtml(logoSafe)}" alt="" style="clip-path:url(#tp-clip-${logoShape})" />`
    : escapeHtml((settings.siteName || "TP").slice(0, 2).toUpperCase());

  return [
    `<div class="tp-topbar-wrap">`,
    `<header class="tp-topbar">`,
    `<div class="tp-topbar-glass" aria-hidden="true"></div>`,
    `<div class="tp-topbar-bar">`,
    `<a class="tp-brand" href="/">`,
    `<span class="tp-brand-logo-wrap" data-icon-tray data-poly-shape="${logoShape}" data-morph-target="${logoNeighbor}" aria-hidden="true">`,
    `<svg class="tp-poly-svg tp-brand-poly" viewBox="0 0 100 100"><path class="tp-poly-path" d="${logoShapePath}" /></svg>`,
    `<span class="tp-brand-logo-fg">${brandLogoInner}</span>`,
    `</span>`,
    `<span class="tp-brand-name">${escapeHtml(settings.siteName || "Tonalis Press")}</span>`,
    `</a>`,
    desktopLinks ? `<nav class="tp-nav-desktop" aria-label="主导航">${desktopLinks}</nav>` : "",
    `<div class="tp-topbar-actions">`,
    `<button type="button" class="tp-icon-btn tp-press-morph tp-ripple-host" data-theme-toggle aria-label="切换明暗模式" title="切换明暗模式"><span class="tp-theme-icon-slot" data-theme-icon aria-hidden="true">${renderIconSvg("moon", 20)}</span></button>`,
    mobileLinks
      ? `<button type="button" class="tp-icon-btn tp-menu-toggle tp-press-morph tp-ripple-host" data-mobile-menu-toggle data-haptic="tap" aria-expanded="false" aria-label="展开导航菜单">${renderIconSvg("menu_morph", 20)}</button>`
      : "",
    `</div>`,
    `</div>`,
    mobileLinks
      ? `<nav class="tp-mobile-nav-panel" data-mobile-menu-panel aria-label="移动端导航"><div class="tp-mobile-nav-list">${mobileLinks}</div></nav>`
      : "",
    `<div id="tp-reading-progress" class="tp-reading-progress" aria-hidden="true"></div>`,
    `</header>`,
    `</div>`,
  ].join("");
}

function shortUrlHash(input: string): string {
  let h = 2166136261;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0).toString(36);
}

function renderWallpaperLayer(settings: SiteSettings): string {
  const { wallpaperMode, wallpaperUrl } = settings.theme;
  const safeWp = wallpaperUrl ? sanitizeUrl(wallpaperUrl.trim(), true) : "";
  if (wallpaperMode === "solid" || !safeWp) {
    return `<div class="tp-wallpaper-layer" aria-hidden="true"><div class="tp-wallpaper-ambient"></div></div>`;
  }

  const isLocal = safeWp.startsWith("/");
  if (wallpaperMode === "random_api") {
    // Random wallpaper: every visitor fetches a fresh unique image via same-origin /api/wallpaper?r=<nonce>
    // (hydrated client-side so cached SSR HTML never pins all visitors to the same image)
    const proxySrc = isLocal ? safeWp : "/api/wallpaper";
    return `<div class="tp-wallpaper-layer" aria-hidden="true"><div class="tp-wallpaper-ambient"></div><img id="tp-wallpaper-img" class="tp-wallpaper-img" data-wallpaper-mode="random_api" data-proxy-src="${escapeHtml(proxySrc)}" data-direct-src="${escapeHtml(safeWp)}" alt="" decoding="async" fetchpriority="low" /></div>`;
  }

  // Static wallpaper: served via same-origin /api/wallpaper?v=<hash> (zero CORS failures, enables Canvas Monet)
  // with automatic direct-src fallback if upstream blocks Worker fetch.
  const imgSrc = isLocal ? safeWp : `/api/wallpaper?v=${shortUrlHash(safeWp)}`;
  return `<div class="tp-wallpaper-layer" aria-hidden="true"><div class="tp-wallpaper-ambient"></div><img id="tp-wallpaper-img" class="tp-wallpaper-img" src="${escapeHtml(imgSrc)}" data-wallpaper-mode="static_url" data-direct-src="${escapeHtml(safeWp)}" alt="" decoding="async" fetchpriority="low" /></div>`;
}

export function renderSsrDocument(options: SsrRenderOptions): string {
  const { settings, requestUrl, currentPath, cspNonce, page } = options;
  const origin = resolveSiteOrigin(settings, requestUrl);

  const pageTitle =
    options.titleOverride ||
    page?.seoTitle ||
    (page?.title ? `${page.title} · ${settings.siteName}` : settings.defaultSeoTitle || settings.siteName);
  const description =
    options.descriptionOverride ||
    page?.seoDescription ||
    page?.excerpt ||
    settings.defaultSeoDescription ||
    settings.siteTagline;

  const isNoindex = Boolean(options.noindex || page?.noindex || page?.pageType === "error_404");
  const canonicalUrl = `${origin}${currentPath === "/" ? "/" : currentPath}`;

  const ogSlug = options.ogSlug || page?.slug || "home";
  const customOg = page?.ogImage || page?.coverUrl || settings.defaultOgImage;
  const ogImage = customOg
    ? sanitizeUrl(customOg, true).startsWith("/")
      ? `${origin}${sanitizeUrl(customOg, true)}`
      : sanitizeUrl(customOg, true)
    : `${origin}/og/${encodeURIComponent(ogSlug)}.svg`;

  const monetCss = generateThemeCssBlock(settings.theme);
  const lightSurface = generateMd3Tokens(
    settings.theme.seedColor,
    settings.theme.variant,
    false,
    settings.theme.contrastLevel,
  )["--md-sys-color-surface"]!;

  const jsonLd = buildJsonLd(origin, settings, currentPath, page);

  // Structured analytics snippet (strictly validated domain + siteId, NEVER arbitrary raw HTML)
  let analyticsTag = "";
  if (settings.analyticsDomain && settings.analyticsSiteId) {
    const check = validateExternalHttpsUrl(`https://${settings.analyticsDomain}`);
    if (check.valid && check.url) {
      analyticsTag = `<script defer data-domain="${escapeHtml(settings.analyticsSiteId)}" src="${escapeHtml(`${check.url.origin}/js/script.js`)}"></script>`;
    }
  }

  const mainContent = options.customMainHtml
    ? options.customMainHtml
    : [
        options.includeDesignPreviewLab ? renderDesignPreviewLabHtml() : "",
        page ? renderPageBlocks(page.blocks) : "",
        page?.tags && page.tags.length > 0
          ? `<section class="tp-section tp-section--standard"><div class="tp-card tp-tone--surface"><div class="tp-hero-actions">${page.tags
              .map(
                (t) =>
                  `<a class="tp-chip tp-chip--secondary tp-ripple-host" href="/tags/${escapeHtml(t.slug)}"># ${escapeHtml(t.name)}</a>`,
              )
              .join("")}</div></div></section>`
          : "",
      ].join("\n");

  const antiFoucScript = `(function(){try{var s=sessionStorage.getItem("tp_theme_override");var d=window.matchMedia&&window.matchMedia("(prefers-color-scheme: dark)").matches;var t=s==="light"||s==="dark"?s:(d?"dark":"light");var r=document.documentElement;r.dataset.theme=t;r.style.colorScheme=t;}catch(e){}})();`;
  const hasWallpaper =
    settings.theme.wallpaperMode !== "solid" && Boolean(sanitizeUrl(settings.theme.wallpaperUrl?.trim() || "", true));

  return `<!doctype html>
<html lang="zh-CN">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no, viewport-fit=cover" />
  <script nonce="${escapeHtml(cspNonce)}">${antiFoucScript}</script>
  <title>${escapeHtml(pageTitle)}</title>
  <meta name="description" content="${escapeHtml(description)}" />
  <meta name="theme-color" content="${escapeHtml(lightSurface)}" />
  ${isNoindex ? '<meta name="robots" content="noindex, nofollow" />' : `<link rel="canonical" href="${escapeHtml(canonicalUrl)}" />`}
  <meta property="og:type" content="${page?.pageType === "post" ? "article" : "website"}" />
  <meta property="og:site_name" content="${escapeHtml(settings.siteName)}" />
  <meta property="og:title" content="${escapeHtml(pageTitle)}" />
  <meta property="og:description" content="${escapeHtml(description)}" />
  <meta property="og:url" content="${escapeHtml(canonicalUrl)}" />
  <meta property="og:image" content="${escapeHtml(ogImage)}" />
  <meta name="twitter:card" content="summary_large_image" />
  <meta name="twitter:title" content="${escapeHtml(pageTitle)}" />
  <meta name="twitter:description" content="${escapeHtml(description)}" />
  <meta name="twitter:image" content="${escapeHtml(ogImage)}" />
  <link rel="alternate" type="application/rss+xml" title="${escapeHtml(settings.siteName)} RSS" href="/rss.xml" />
  <link rel="preconnect" href="https://fonts.googleapis.com" />
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
  <link href="https://fonts.googleapis.com/css2?family=JetBrains+Mono:wght@400;500;600&family=Noto+Sans+SC:wght@400;500;600;700&family=Roboto+Flex:opsz,wght@8..144,400..800&display=swap" rel="stylesheet" />
  <style id="tp-monet-tokens">${monetCss}</style>
  <link rel="stylesheet" href="/assets/public.css" />
  ${jsonLd}
  ${analyticsTag}
</head>
<body data-wallpaper-active="${hasWallpaper ? "true" : "false"}">
  ${renderExpressiveClipDefsSvg()}
  ${renderWallpaperLayer(settings)}
  <div class="tp-page-shell">
    ${renderTopbar(settings, currentPath)}
    <main class="tp-main">
      ${mainContent}
    </main>
    <footer class="tp-footer">
      <div class="tp-footer-inner">
        <span>${escapeHtml(settings.footerText || `Powered by ${settings.siteName}`)}</span>
        <div class="tp-footer-links">
          <a class="tp-footer-pill" href="/rss.xml">${renderIconSvg("rss", 14)}<span>RSS</span></a>
          <a class="tp-footer-pill" href="/sitemap.xml">${renderIconSvg("sitemap", 14)}<span>Sitemap</span></a>
        </div>
      </div>
    </footer>
  </div>
  <div id="tp-lightbox" class="tp-lightbox" data-open="false" aria-hidden="true" role="dialog" aria-modal="true" aria-label="图片放大预览">
    <div class="tp-lightbox-frame">
      <div class="tp-lightbox-stage">
        <img id="tp-lightbox-img" class="tp-lightbox-img" alt="" draggable="false" />
      </div>
      <div class="tp-lightbox-bar">
        <div class="tp-lightbox-meta">
          <span id="tp-lightbox-counter" class="tp-chip tp-chip--secondary tp-mono"></span>
          <p id="tp-lightbox-caption" class="tp-lightbox-caption"></p>
        </div>
        <div class="tp-lightbox-controls">
          <button id="tp-lightbox-prev" type="button" class="tp-icon-btn tp-icon-btn--sm tp-press-morph tp-ripple-host" aria-label="上一张" hidden>${renderIconSvg("chevron_left", 18)}</button>
          <button id="tp-lightbox-next" type="button" class="tp-icon-btn tp-icon-btn--sm tp-press-morph tp-ripple-host" aria-label="下一张" hidden>${renderIconSvg("chevron_right", 18)}</button>
          <button id="tp-lightbox-close" type="button" class="tp-btn tp-btn--tonal tp-btn--sm tp-press-morph tp-ripple-host">${renderIconSvg("close", 16)}<span>关闭</span></button>
        </div>
      </div>
    </div>
  </div>
  <div id="tp-toast" class="tp-toast" role="status" aria-live="polite" data-visible="false"></div>
  <script id="tp-boot-config" type="application/json">${safeJsonScript(settings.theme)}</script>
  <script type="module" src="/assets/public.js"></script>
</body>
</html>`;
}

export function renderUninitializedLandingHtml(): string {
  return [
    `<section class="tp-section tp-section--narrow">`,
    `<div class="tp-card tp-card--hero tp-tone--primary tp-glass-surface" data-stagger-item>`,
    `<div class="tp-hero-layout">`,
    `<div class="tp-hero-avatar-wrap" data-hero-polygon-host data-poly-shape="cookie-8" data-morph-target="soft-burst">`,
    `<svg class="tp-poly-svg tp-hero-poly-bg" viewBox="0 0 100 100" aria-hidden="true"><path class="tp-poly-path" d="${getShapePath("cookie-8")}" /></svg>`,
    `<div class="tp-hero-avatar-foreground"><span class="tp-hero-avatar-text">TP</span></div>`,
    `</div>`,
    `<div class="tp-hero-content">`,
    `<span class="tp-eyebrow">TONALIS PRESS · READY TO INITIALIZE</span>`,
    `<h1 class="tp-display-title">Tonalis Press 站点待初始化</h1>`,
    `<p class="tp-hero-subtitle">当前站点尚未完成首次部署向导，已自动启用 noindex 防止空壳被搜索引擎收录。</p>`,
    `<p class="tp-hero-desc">请管理员使用环境变量 <code>ADMIN_PASSWORD</code> 登录鉴权后，完成三步引导即可上线。</p>`,
    `<div class="tp-hero-actions">`,
    `<a class="tp-btn tp-btn--filled tp-press-morph tp-ripple-host" data-haptic="tap" href="/admin/setup">进入鉴权初始化向导</a>`,
    `<a class="tp-btn tp-btn--tonal tp-press-morph tp-ripple-host" data-haptic="tap" href="/design-preview">预览 MD3 组件博物馆</a>`,
    `</div>`,
    `</div>`,
    `</div>`,
    `</div>`,
    `</section>`,
  ].join("");
}

export function renderTagArchiveHtml(taxonomy: Taxonomy, pages: readonly PageRecord[]): string {
  const cards = pages
    .map((p, idx) => {
      const href = p.pageType === "home" || p.slug === "home" ? "/" : `/${p.slug}`;
      return [
        `<a class="tp-bento-card tp-tone--surface tp-press-morph tp-ripple-host" data-stagger-item data-stagger-index="${idx}" data-haptic="tap" href="${escapeHtml(href)}">`,
        `<div class="tp-bento-card-inner">`,
        `<div class="tp-bento-body">`,
        `<span class="tp-chip tp-chip--secondary tp-mono">${escapeHtml((p.publishedAt || p.updatedAt).slice(0, 10))}</span>`,
        `<h2 class="tp-card-title">${escapeHtml(p.title)}</h2>`,
        p.excerpt ? `<p class="tp-card-desc">${escapeHtml(p.excerpt)}</p>` : "",
        `</div>`,
        `<div class="tp-bento-footer"><span class="tp-bento-arrow" aria-hidden="true">→</span></div>`,
        `</div>`,
        `</a>`,
      ].join("");
    })
    .join("");

  return [
    `<section class="tp-section tp-section--wide">`,
    `<div class="tp-card tp-tone--secondary tp-glass-surface">`,
    `<span class="tp-eyebrow">TAG ARCHIVE</span>`,
    `<h1 class="tp-display-title"># ${escapeHtml(taxonomy.name)}</h1>`,
    taxonomy.description ? `<p class="tp-hero-subtitle">${escapeHtml(taxonomy.description)}</p>` : "",
    `</div>`,
    `</section>`,
    `<section class="tp-section tp-section--wide">`,
    cards
      ? `<div class="tp-bento-grid tp-cols-3">${cards}</div>`
      : `<div class="tp-card tp-tone--surface"><p class="tp-card-desc">该标签下暂无已发布内容。</p></div>`,
    `</section>`,
  ].join("");
}
