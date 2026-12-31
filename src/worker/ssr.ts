/**
 * Tonalis Press — Edge SSR HTML Renderer
 * Outputs full semantic HTML5 with:
 * - Zero-FOUC inline theme boot script (nonce-protected)
 * - Full Monet SSR light & dark tokens (zero flash before JS)
 * - Dynamic <meta>, canonical, Open Graph, Twitter Card, & JSON-LD
 * - Safari 26 full-bleed wallpaper & liquid glass bottom-bar compliance
 * - Visitor-side Apple-like restraint: ONLY the smart 2-state Light/Dark toggle
 */
import type {
  ContainerWidthMode,
  ErrorPageConfig,
  PageRecord,
  SidebarConfig,
  SidebarWidget,
  SiteSettings,
  SiteStatsSummary,
  Taxonomy,
} from "../shared/types";
import { DEFAULT_LAYOUT_CONFIG, DEFAULT_SITE_SETTINGS } from "../shared/types";
import { generateMd3Tokens, generateThemeCssBlock } from "../shared/monet";
import { generateExtendedMd3Tokens } from "../shared/color";
import {
  getNeighborShape,
  getShapeCssPolygon,
  getShapePath,
  renderExpressiveClipDefsSvg,
} from "../shared/shapes";
import { extractBlocksToc, renderDesignPreviewLabHtml, renderPageBlocks } from "../shared/render-blocks";
import { renderUnifiedStateCard } from "../shared/ui";
import { renderMarkdownContainerized, type TocEntry } from "../shared/markdown";
import { renderIconSvg } from "../shared/icons";
import { escapeHtml, sanitizeUrl, validateExternalHttpsUrl } from "../shared/validation";
import { resolveSiteOrigin } from "./seo";
import { PUBLIC_ASSET_VERSION } from "./cache";

export interface SsrRenderOptions {
  settings: SiteSettings;
  requestUrl: string;
  currentPath: string;
  cspNonce: string;
  page?: PageRecord;
  taxonomies?: Taxonomy[];
  publishedPages?: readonly PageRecord[];
  statsSummary?: SiteStatsSummary | null;
  customMainHtml?: string;
  titleOverride?: string;
  descriptionOverride?: string;
  noindex?: boolean;
  includeDesignPreviewLab?: boolean;
  ogSlug?: string;
}

export interface UnsupportedBrowserInfo {
  browser: string;
  requiredVersion: string;
  detectedVersion: string;
}

function widthModeToPx(mode: ContainerWidthMode): string {
  switch (mode) {
    case "compact":
      return "780px";
    case "comfort":
      return "960px";
    case "wide":
      return "1240px";
    case "full":
      return "100%";
  }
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

function visibleNavItems(settings: SiteSettings): SiteSettings["navItems"] {
  return settings.navItems.filter((item) => {
    if (item.visible === false) return false;
    return settings.designPreviewPublic || sanitizeUrl(item.href, true) !== "/design-preview";
  });
}

function renderTopbar(settings: SiteSettings, currentPath: string): string {
  const layout = settings.layout ?? DEFAULT_LAYOUT_CONFIG;
  const header = layout.header ?? DEFAULT_LAYOUT_CONFIG.header;
  const visibleNav = visibleNavItems(settings);
  const logoSafe = settings.logoUrl ? sanitizeUrl(settings.logoUrl, true) : "";
  const logoShape = settings.logoShape || "cookie-8";
  const logoShapePath = getShapePath(logoShape);
  const logoPolyClip = getShapeCssPolygon(logoShape);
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
    ? `<img class="tp-brand-logo-img" src="${escapeHtml(logoSafe)}" alt="${escapeHtml(settings.siteName || "Logo")}" style="clip-path:${logoPolyClip}" />`
    : escapeHtml((settings.siteName || "TP").slice(0, 2).toUpperCase());

  const ctaHref = header.ctaHref ? sanitizeUrl(header.ctaHref, true) : "";
  const ctaHtml =
    header.ctaLabel?.trim() && ctaHref
      ? `<a class="tp-btn tp-btn--filled tp-btn--sm tp-press-morph tp-ripple-host tp-topbar-cta" href="${escapeHtml(ctaHref)}"${header.ctaExternal || /^https?:\/\//i.test(ctaHref) ? ' target="_blank" rel="noopener noreferrer"' : ""} data-haptic="tap"><span>${escapeHtml(header.ctaLabel.trim())}</span></a>`
      : "";

  const wrapCls = [
    "tp-topbar-wrap",
    `tp-topbar-wrap--${header.style}`,
    header.sticky ? "tp-topbar-wrap--sticky" : "tp-topbar-wrap--static",
  ].join(" ");
  const headerMaxW = header.style === "full" ? "100%" : widthModeToPx(header.maxWidth);

  return [
    `<div class="${wrapCls}" style="--tp-header-max:${headerMaxW}">`,
    `<header class="tp-topbar tp-topbar--${header.style}">`,
    `<div class="tp-topbar-glass" aria-hidden="true"></div>`,
    `<div class="tp-topbar-bar">`,
    `<a class="tp-brand" href="/">`,
    header.showLogo
      ? `<span class="tp-brand-logo-wrap" data-icon-tray data-poly-shape="${logoShape}" data-morph-target="${logoNeighbor}" aria-hidden="true"><svg class="tp-poly-svg tp-brand-poly" viewBox="0 0 100 100"><path class="tp-poly-path" d="${logoShapePath}" /></svg><span class="tp-brand-logo-fg">${brandLogoInner}</span></span>`
      : "",
    header.showSiteName || (header.showTagline && settings.siteTagline)
      ? `<span class="tp-brand-text">${header.showSiteName ? `<span class="tp-brand-name" title="${escapeHtml(settings.siteName || "Tonalis Press")}">${escapeHtml(settings.siteName || "Tonalis Press")}</span>` : ""}${header.showTagline && settings.siteTagline ? `<span class="tp-brand-tagline">${escapeHtml(settings.siteTagline)}</span>` : ""}</span>`
      : "",
    `</a>`,
    desktopLinks ? `<nav class="tp-nav-desktop" aria-label="主导航">${desktopLinks}</nav>` : "",
    `<div class="tp-topbar-actions">`,
    ctaHtml,
    header.showSearch !== false
      ? `<button type="button" class="tp-icon-btn tp-press-morph tp-ripple-host" data-search-open data-haptic="tap" aria-label="站内搜索" title="站内搜索 (Ctrl/⌘K)">${renderIconSvg("search", 20)}</button>`
      : "",
    header.showThemeToggle
      ? `<button type="button" class="tp-icon-btn tp-press-morph tp-ripple-host" data-theme-toggle aria-label="切换明暗模式" title="切换明暗模式"><span class="tp-theme-icon-slot" data-theme-icon aria-hidden="true">${renderIconSvg("moon", 20)}</span></button>`
      : "",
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

interface SidebarRenderData {
  taxonomies: readonly Taxonomy[];
  publishedPages: readonly PageRecord[];
  articleToc: readonly TocEntry[];
  statsSummary?: SiteStatsSummary | null;
}

function renderTocWidgetCard(toc: readonly TocEntry[], title = "目录导航", tone = "surface"): string {
  if (toc.length === 0) return "";
  const tocLinks = toc
    .map(
      (h) =>
        `<li class="tp-toc-item tp-toc-level-${h.level}"><a class="tp-toc-link" href="#${escapeHtml(h.id)}">${escapeHtml(h.text)}</a></li>`,
    )
    .join("");
  return [
    `<div class="tp-widget-card tp-widget-card--toc tp-tone--${tone} tp-glass-surface" data-stagger-item>`,
    `<p class="tp-toc-title">${renderIconSvg("book", 14)}<span>${escapeHtml(title)}</span></p>`,
    `<ul class="tp-toc-list">${tocLinks}</ul>`,
    `</div>`,
  ].join("");
}

function renderSidebarWidget(
  widget: SidebarWidget,
  settings: SiteSettings,
  currentPath: string,
  data: SidebarRenderData,
): string {
  if (!widget.visible) return "";
  const tone = widget.tone ?? "surface";
  const { taxonomies, publishedPages, articleToc, statsSummary } = data;

  if (widget.type === "toc") {
    return renderTocWidgetCard(articleToc, widget.title || "目录导航", tone);
  }

  if (widget.type === "recent_posts") {
    const items = publishedPages
      .filter((p) => p.pageType !== "error_404" && p.pageType !== "home")
      .slice(0, 6);
    if (items.length === 0) return "";
    const linksHtml = items
      .map((p) => {
        const href = `/${p.slug}`;
        const active = href === currentPath;
        return `<a class="tp-widget-link tp-press-morph tp-ripple-host" href="${escapeHtml(href)}"${active ? ' aria-current="page"' : ""} data-haptic="tap"><span>${escapeHtml(p.title)}</span><span class="tp-bento-arrow" aria-hidden="true">${renderIconSvg("arrow_forward", 15)}</span></a>`;
      })
      .join("");
    return [
      `<div class="tp-widget-card tp-tone--${tone} tp-glass-surface" data-stagger-item>`,
      widget.title ? `<strong class="tp-widget-title">${escapeHtml(widget.title)}</strong>` : "",
      `<div class="tp-widget-links">${linksHtml}</div>`,
      `</div>`,
    ].join("");
  }

  if (widget.type === "stats") {
    const publishedCount = publishedPages.filter((p) => p.pageType !== "error_404").length;
    const views30 = statsSummary?.totalViews30d ?? 0;
    return [
      `<div class="tp-widget-card tp-tone--${tone} tp-glass-surface" data-stagger-item>`,
      widget.title ? `<strong class="tp-widget-title">${escapeHtml(widget.title)}</strong>` : "",
      `<div class="tp-widget-stats-grid">`,
      `<div class="tp-widget-stat"><span class="tp-widget-stat-val tp-mono">${publishedCount}</span><span class="tp-widget-stat-label">公开内容</span></div>`,
      taxonomies.length > 0
        ? `<div class="tp-widget-stat"><span class="tp-widget-stat-val tp-mono">${taxonomies.length}</span><span class="tp-widget-stat-label">分类标签</span></div>`
        : "",
      views30 > 0
        ? `<div class="tp-widget-stat" title="近 30 日无 Cookie 聚合统计的公开页面访问次数"><span class="tp-widget-stat-val tp-mono">${views30}</span><span class="tp-widget-stat-label">近 30 日访问</span></div>`
        : "",
      `</div>`,
      `</div>`,
    ].join("");
  }

  if (widget.type === "profile") {
    const logoSafe = settings.logoUrl ? sanitizeUrl(settings.logoUrl, true) : "";
    const logoShape = settings.logoShape || "cookie-8";
    const avatarInner = logoSafe
      ? `<img class="tp-brand-logo-img" src="${escapeHtml(logoSafe)}" alt="${escapeHtml(settings.siteName)}" style="clip-path:${getShapeCssPolygon(logoShape)}" />`
      : `<span>${escapeHtml((settings.siteName || "TP").slice(0, 2).toUpperCase())}</span>`;
    return [
      `<div class="tp-widget-card tp-tone--${tone} tp-glass-surface" data-stagger-item>`,
      `<div class="tp-widget-profile-head">`,
      `<span class="tp-widget-avatar" data-icon-tray data-poly-shape="${logoShape}" data-morph-target="${getNeighborShape(logoShape)}">`,
      `<svg class="tp-poly-svg tp-brand-poly" viewBox="0 0 100 100" aria-hidden="true"><path class="tp-poly-path" d="${getShapePath(logoShape)}" /></svg>`,
      `<span class="tp-brand-logo-fg">${avatarInner}</span>`,
      `</span>`,
      `<div class="tp-widget-profile-meta">`,
      `<strong class="tp-widget-title">${escapeHtml(widget.title || settings.siteName)}</strong>`,
      settings.siteTagline ? `<p class="tp-widget-sub">${escapeHtml(settings.siteTagline)}</p>` : "",
      `</div>`,
      `</div>`,
      widget.content ? `<p class="tp-widget-text">${escapeHtml(widget.content)}</p>` : "",
      `</div>`,
    ].join("");
  }

  if (widget.type === "announcement") {
    return [
      `<div class="tp-widget-card tp-widget-card--announcement tp-tone--${tone} tp-glass-surface" data-announcement data-stagger-item>`,
      `<span class="tp-announcement-accent" aria-hidden="true"></span>`,
      `<div class="tp-widget-head">`,
      `<span class="tp-widget-title-row"><span class="tp-announcement-icon" aria-hidden="true">${renderIconSvg("sparkles", 16)}</span><strong class="tp-widget-title">${escapeHtml(widget.title || "站点公告")}</strong></span>`,
      widget.badge ? `<span class="tp-chip tp-chip--surface tp-mono">${escapeHtml(widget.badge)}</span>` : "",
      `</div>`,
      widget.content ? `<p class="tp-widget-text">${escapeHtml(widget.content)}</p>` : "",
      `</div>`,
    ].join("");
  }

  if (widget.type === "nav") {
    const navItems = visibleNavItems(settings);
    if (navItems.length === 0) return "";
    const linksHtml = navItems
      .map((item) => {
        const href = sanitizeUrl(item.href, true);
        if (!href) return "";
        const active = href === currentPath;
        const rel = item.external || /^https?:\/\//i.test(href) ? ' target="_blank" rel="noopener noreferrer"' : "";
        return `<a class="tp-widget-link tp-press-morph tp-ripple-host" href="${escapeHtml(href)}"${active ? ' aria-current="page"' : ""}${rel} data-haptic="tap"><span>${escapeHtml(item.label)}</span><span class="tp-bento-arrow" aria-hidden="true">${renderIconSvg(item.external ? "open_in_new" : "arrow_forward", 15)}</span></a>`;
      })
      .join("");
    return [
      `<div class="tp-widget-card tp-tone--${tone} tp-glass-surface" data-stagger-item>`,
      widget.title ? `<strong class="tp-widget-title">${escapeHtml(widget.title)}</strong>` : "",
      `<nav class="tp-widget-links" aria-label="${escapeHtml(widget.title || "侧栏导航")}">${linksHtml}</nav>`,
      `</div>`,
    ].join("");
  }

  if (widget.type === "links") {
    const items = (widget.links ?? []).filter((l) => l.label.trim() && sanitizeUrl(l.href, true));
    if (items.length === 0) return "";
    const linksHtml = items
      .map((item) => {
        const href = sanitizeUrl(item.href, true);
        const ext = Boolean(item.external || /^https?:\/\//i.test(href));
        const rel = ext ? ' target="_blank" rel="noopener noreferrer"' : "";
        return `<a class="tp-widget-link tp-press-morph tp-ripple-host" href="${escapeHtml(href)}"${rel} data-haptic="tap"><span>${escapeHtml(item.label)}</span><span class="tp-bento-arrow" aria-hidden="true">${renderIconSvg(ext ? "open_in_new" : "arrow_forward", 15)}</span></a>`;
      })
      .join("");
    return [
      `<div class="tp-widget-card tp-tone--${tone} tp-glass-surface" data-stagger-item>`,
      widget.title ? `<strong class="tp-widget-title">${escapeHtml(widget.title)}</strong>` : "",
      `<div class="tp-widget-links">${linksHtml}</div>`,
      `</div>`,
    ].join("");
  }

  if (widget.type === "tags") {
    if (taxonomies.length === 0) return "";
    const chips = taxonomies
      .map(
        (t) =>
          `<a class="tp-chip tp-chip--secondary tp-press-morph tp-ripple-host" href="/tags/${escapeHtml(t.slug)}" data-haptic="tap"># ${escapeHtml(t.name)}</a>`,
      )
      .join("");
    return [
      `<div class="tp-widget-card tp-tone--${tone} tp-glass-surface" data-stagger-item>`,
      widget.title ? `<strong class="tp-widget-title">${escapeHtml(widget.title)}</strong>` : "",
      `<div class="tp-widget-tags">${chips}</div>`,
      `</div>`,
    ].join("");
  }

  // markdown widget
  const md = renderMarkdownContainerized(widget.content || "");
  return [
    `<div class="tp-widget-card tp-tone--${tone} tp-glass-surface" data-stagger-item>`,
    widget.title ? `<strong class="tp-widget-title">${escapeHtml(widget.title)}</strong>` : "",
    `<div class="tp-prose tp-prose--compact">${md.html}</div>`,
    `</div>`,
  ].join("");
}

function renderSidebar(
  side: "left" | "right",
  sidebar: SidebarConfig,
  settings: SiteSettings,
  currentPath: string,
  data: SidebarRenderData,
  forceEnabled: boolean | null,
  autoInjectToc: boolean,
): string {
  const isEnabled = forceEnabled === null ? sidebar.enabled : forceEnabled;
  if (!isEnabled) return "";

  const hasExplicitToc = sidebar.widgets.some((w) => w.visible && w.type === "toc");
  const injectedTocHtml =
    autoInjectToc && !hasExplicitToc && data.articleToc.length > 0
      ? renderTocWidgetCard(data.articleToc, "目录导航", "surface")
      : "";

  const cardsHtml = [
    injectedTocHtml,
    ...sidebar.widgets.map((w) => renderSidebarWidget(w, settings, currentPath, data)),
  ]
    .filter(Boolean)
    .join("");
  if (!cardsHtml) return "";

  const label = sidebar.title || (side === "left" ? "左侧边栏" : "右侧边栏");
  const isCollapse = sidebar.mobileMode === "collapse";
  const isStrip = sidebar.mobileMode === "strip";
  const asideCls = [
    "tp-sidebar",
    `tp-sidebar--${side}`,
    sidebar.sticky ? "tp-sidebar--sticky" : "",
    `tp-sidebar--mobile-${sidebar.mobileMode}`,
  ]
    .filter(Boolean)
    .join(" ");

  if (isCollapse) {
    const widgetCount =
      (injectedTocHtml ? 1 : 0) + sidebar.widgets.filter((w) => w.visible).length;
    return [
      `<aside class="${asideCls}" aria-label="${escapeHtml(label)}">`,
      `<div class="tp-sidebar-mobile-drawer" data-accordion-item data-open="false">`,
      `<button type="button" class="tp-sidebar-collapse-trigger tp-press-morph tp-ripple-host" data-accordion-trigger data-haptic="tap" aria-expanded="false">`,
      `<span class="tp-toc-trigger-label">${renderIconSvg("layers", 17)}<span>${escapeHtml(label)} (${widgetCount})</span></span>`,
      `<span class="tp-accordion-chevron" aria-hidden="true">${renderIconSvg("chevron_down", 17)}</span>`,
      `</button>`,
      `<div class="tp-accordion-panel tp-sidebar-collapse-panel" data-accordion-panel>`,
      `<div class="tp-accordion-content"><div class="tp-sidebar-stack">${cardsHtml}</div></div>`,
      `</div>`,
      `</div>`,
      `<div class="tp-sidebar-desktop-stack tp-sidebar-stack">${cardsHtml}</div>`,
      `</aside>`,
    ].join("");
  }

  if (isStrip) {
    return [
      `<aside class="${asideCls}" aria-label="${escapeHtml(label)}">`,
      `<div class="tp-sidebar-mobile-strip">${cardsHtml}</div>`,
      `<div class="tp-sidebar-desktop-stack tp-sidebar-stack">${cardsHtml}</div>`,
      `</aside>`,
    ].join("");
  }

  return `<aside class="${asideCls}" aria-label="${escapeHtml(label)}"><div class="tp-sidebar-stack">${cardsHtml}</div></aside>`;
}

function renderFooter(settings: SiteSettings): string {
  const layout = settings.layout ?? DEFAULT_LAYOUT_CONFIG;
  const footer = layout.footer ?? DEFAULT_LAYOUT_CONFIG.footer;
  const copyright = footer.copyrightText?.trim() || settings.footerText || `Powered by ${settings.siteName}`;
  const footerMaxW = widthModeToPx(footer.maxWidth);

  const columnsHtml =
    footer.style !== "simple" && footer.columns.length > 0
      ? `<div class="tp-footer-columns">${footer.columns
          .map((col) => {
            const links = col.links
              .filter((l) => l.label.trim() && sanitizeUrl(l.href, true))
              .map((l) => {
                const href = sanitizeUrl(l.href, true);
                const ext = Boolean(l.external || /^https?:\/\//i.test(href));
                const rel = ext ? ' target="_blank" rel="noopener noreferrer"' : "";
                return `<a class="tp-footer-col-link" href="${escapeHtml(href)}"${rel}>${escapeHtml(l.label)}</a>`;
              })
              .join("");
            if (!links) return "";
            return `<div class="tp-footer-col"><strong class="tp-footer-col-title">${escapeHtml(col.title)}</strong><div class="tp-footer-col-list">${links}</div></div>`;
          })
          .filter(Boolean)
          .join("")}</div>`
      : "";

  const brandBlock =
    footer.style === "editorial" && footer.showBrandSummary
      ? `<div class="tp-footer-brand"><strong class="tp-footer-brand-name">${escapeHtml(settings.siteName)}</strong>${settings.siteTagline ? `<p class="tp-footer-brand-desc">${escapeHtml(settings.siteTagline)}</p>` : ""}</div>`
      : "";

  const topBody =
    brandBlock || columnsHtml ? `<div class="tp-footer-top">${brandBlock}${columnsHtml}</div>` : "";

  const utilityPills = [
    footer.showRss
      ? `<a class="tp-footer-pill tp-press-morph tp-ripple-host" href="/rss.xml" data-haptic="tap">${renderIconSvg("rss", 14)}<span>RSS</span></a>`
      : "",
    footer.showSitemap
      ? `<a class="tp-footer-pill tp-press-morph tp-ripple-host" href="/sitemap.xml" data-haptic="tap">${renderIconSvg("sitemap", 14)}<span>Sitemap</span></a>`
      : "",
    footer.showBackToTop
      ? `<button type="button" class="tp-footer-pill tp-press-morph tp-ripple-host" data-back-to-top data-haptic="tap" aria-label="返回顶部">${renderIconSvg("arrow_up", 14)}<span>顶部</span></button>`
      : "",
  ]
    .filter(Boolean)
    .join("");

  return [
    `<footer class="tp-footer tp-footer--${footer.style}" style="--tp-footer-max:${footerMaxW}">`,
    `<div class="tp-footer-inner tp-glass-surface">`,
    topBody,
    `<div class="tp-footer-bottom">`,
    `<div class="tp-footer-copy"><span>${escapeHtml(copyright)}</span>${footer.extraNote?.trim() ? `<span class="tp-footer-note">${escapeHtml(footer.extraNote.trim())}</span>` : ""}</div>`,
    utilityPills ? `<div class="tp-footer-links">${utilityPills}</div>` : "",
    `</div>`,
    `</div>`,
    `</footer>`,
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
    return `<div class="tp-wallpaper-layer" aria-hidden="true"><div class="tp-wallpaper-ambient"></div><img id="tp-wallpaper-img" class="tp-wallpaper-img" data-wallpaper-mode="random_api" data-proxy-src="${escapeHtml(proxySrc)}" data-direct-src="${escapeHtml(safeWp)}" alt="" decoding="async" fetchpriority="high" /></div>`;
  }

  // Static wallpaper: served via same-origin /api/wallpaper?v=<hash> (zero CORS failures, enables Canvas Monet)
  // with automatic direct-src fallback if upstream blocks Worker fetch.
  const imgSrc = isLocal ? safeWp : `/api/wallpaper?v=${shortUrlHash(safeWp)}`;
  return `<div class="tp-wallpaper-layer" aria-hidden="true"><div class="tp-wallpaper-ambient"></div><img id="tp-wallpaper-img" class="tp-wallpaper-img" src="${escapeHtml(imgSrc)}" data-wallpaper-mode="static_url" data-direct-src="${escapeHtml(safeWp)}" alt="" decoding="async" fetchpriority="high" /></div>`;
}

export function renderSiteFaviconSvg(settings: SiteSettings): string {
  const tokens = generateMd3Tokens(
    settings.theme.seedColor,
    settings.theme.variant,
    false,
    settings.theme.contrastLevel,
  );
  const brandName = settings.siteName.trim() || "TP";
  const words = brandName.split(/\s+/).filter(Boolean);
  const initials =
    words.length > 1
      ? words.slice(0, 2).map((word) => Array.from(word)[0]!).join("")
      : Array.from(brandName).slice(0, 2).join("");
  const shape = getShapePath(settings.logoShape || "cookie-8");

  return [
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100">`,
    `<path d="${shape}" fill="${tokens["--md-sys-color-primary"]}" />`,
    `<text x="50" y="53" text-anchor="middle" dominant-baseline="middle" font-family="Arial,sans-serif" font-size="38" font-weight="700" fill="${tokens["--md-sys-color-on-primary"]}">${escapeHtml(initials)}</text>`,
    `</svg>`,
  ].join("");
}

function rebrandDefaultSeoTitle(title: string, siteName: string): string {
  const defaultName = DEFAULT_SITE_SETTINGS.siteName;
  if (!title || !siteName || siteName === defaultName) return title;
  if (title === defaultName) return siteName;
  if (title.startsWith(`${defaultName} · `)) return `${siteName}${title.slice(defaultName.length)}`;
  if (title.endsWith(` · ${defaultName}`)) return `${title.slice(0, -defaultName.length)}${siteName}`;
  return title;
}

export function renderSsrDocument(options: SsrRenderOptions): string {
  const { settings, requestUrl, currentPath, cspNonce, page } = options;
  const origin = resolveSiteOrigin(settings, requestUrl);

  const pageSeoTitle = page?.seoTitle?.trim()
    ? rebrandDefaultSeoTitle(page.seoTitle.trim(), settings.siteName)
    : "";
  const defaultSeoTitle = rebrandDefaultSeoTitle(
    settings.defaultSeoTitle || settings.siteName,
    settings.siteName,
  );
  const pageTitle =
    options.titleOverride ||
    pageSeoTitle ||
    (page?.title ? `${page.title} · ${settings.siteName}` : defaultSeoTitle);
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
  const logoFavicon = settings.logoUrl ? sanitizeUrl(settings.logoUrl, true) : "";
  const faviconHref =
    logoFavicon || `/favicon.svg?v=${encodeURIComponent(settings.updatedAt || settings.siteName)}`;
  const faviconType = logoFavicon ? "" : ' type="image/svg+xml"';

  const lightTokens = generateExtendedMd3Tokens(
    settings.theme.seedColor,
    settings.theme.variant,
    false,
    settings.theme.contrastLevel,
  );
  const darkTokens = generateExtendedMd3Tokens(
    settings.theme.seedColor,
    settings.theme.variant,
    true,
    settings.theme.contrastLevel,
  );
  const serializeExtra = (t: Record<string, string>) =>
    Object.entries(t)
      .filter(([k]) => k.includes("-success") || k.includes("-info") || k.includes("-warning"))
      .map(([k, v]) => `${k}:${v};`)
      .join("");
  const extendedCss = [
    `:root,:root[data-theme="light"]{${serializeExtra(lightTokens)}}`,
    `:root[data-theme="dark"]{${serializeExtra(darkTokens)}}`,
    `@media (prefers-color-scheme:dark){:root:not([data-theme="light"]){${serializeExtra(darkTokens)}}}`,
  ].join("\n");
  const monetCss = `${generateThemeCssBlock(settings.theme)}\n${extendedCss}`;
  const lightSurface = lightTokens["--md-sys-color-surface"]!;

  const jsonLd = buildJsonLd(origin, settings, currentPath, page);

  // Structured analytics snippet (strictly validated domain + siteId, NEVER arbitrary raw HTML)
  let analyticsTag = "";
  if (settings.analyticsDomain && settings.analyticsSiteId) {
    const check = validateExternalHttpsUrl(`https://${settings.analyticsDomain}`);
    if (check.valid && check.url) {
      analyticsTag = `<script defer data-domain="${escapeHtml(settings.analyticsSiteId)}" src="${escapeHtml(`${check.url.origin}/js/script.js`)}"></script>`;
    }
  }

  const layout = settings.layout ?? DEFAULT_LAYOUT_CONFIG;
  const taxonomies = options.taxonomies ?? [];
  const publishedPages = options.publishedPages ?? [];
  const articleToc = page && !options.customMainHtml ? extractBlocksToc(page.blocks) : [];

  const override = page?.layoutOverride ?? "inherit";
  const forceLeft =
    override === "no_sidebar" || override === "right_only"
      ? false
      : override === "left_only" || override === "dual"
        ? true
        : null;
  const forceRight =
    override === "no_sidebar" || override === "left_only"
      ? false
      : override === "right_only" || override === "dual"
        ? true
        : null;

  const sidebarData: SidebarRenderData = {
    taxonomies,
    publishedPages,
    articleToc,
    statsSummary: options.statsSummary,
  };

  const leftSidebarHtml = renderSidebar(
    "left",
    layout.leftSidebar,
    settings,
    currentPath,
    sidebarData,
    forceLeft,
    false,
  );
  const rightSidebarHtml = renderSidebar(
    "right",
    layout.rightSidebar,
    settings,
    currentPath,
    sidebarData,
    forceRight,
    true,
  );
  const hasLeft = Boolean(leftSidebarHtml);
  const hasRight = Boolean(rightSidebarHtml);

  const mainContent = options.customMainHtml
    ? options.customMainHtml
    : [
        options.includeDesignPreviewLab ? renderDesignPreviewLabHtml(lightTokens) : "",
        options.includeDesignPreviewLab
          ? `<section class="tp-section tp-section--wide"><div class="tp-museum-utility-strip"><div class="tp-motion-pref-bar"><div class="tp-motion-pref-meta"><span class="tp-motion-pref-title">动效偏好</span><p class="tp-motion-pref-status" data-motion-pref-status></p></div><div data-motion-pref-group></div></div><button type="button" class="tp-footer-shortcuts-btn tp-press-morph" data-shortcuts-open>${renderIconSvg("help_circle", 16)}<span>键盘快捷键</span></button></div></section>`
          : "",
        page
          ? renderPageBlocks(page.blocks, {
              publishedPages,
              taxonomies,
              suppressInlineToc: hasRight,
              suppressMobileToc: hasRight && layout.rightSidebar.mobileMode !== "hidden",
            })
          : "",
        page?.tags && page.tags.length > 0
          ? `<section class="tp-section tp-section--standard"><div class="tp-card tp-tone--surface"><div class="tp-hero-actions">${page.tags
              .map(
                (t) =>
                  `<a class="tp-chip tp-chip--secondary tp-ripple-host" href="/tags/${escapeHtml(t.slug)}"># ${escapeHtml(t.name)}</a>`,
              )
              .join("")}</div></div></section>`
          : "",
      ].join("\n");

  const antiFoucScript = `(function(){try{window.__tpBootAt=performance.now();var s=sessionStorage.getItem("tp_theme_override");var d=window.matchMedia&&window.matchMedia("(prefers-color-scheme: dark)").matches;var t=s==="light"||s==="dark"?s:(d?"dark":"light");var r=document.documentElement;r.dataset.theme=t;r.style.colorScheme=t;r.dataset.pageReady="false";window.setTimeout(function(){if(r.dataset.pageReady!=="true"){r.dataset.pageReady="true";var p=document.getElementById("tp-page-preloader");if(p)p.dataset.state="hidden";}},22000);}catch(e){}})();`;
  const initialLoaderPath = getShapePath("soft-burst");
  const outerShellPath = getShapePath("cookie-12");
  const criticalPreloaderCss = `html[data-page-ready="false"] .tp-page-shell{transform:scale(0.88);transform-origin:50% 50vh}#tp-page-preloader{position:fixed;inset:0;z-index:200;overflow:hidden}#tp-page-preloader[data-state="hidden"]{display:none}#tp-page-preloader .tp-preloader-portal-svg{position:absolute;inset:0;width:100%;height:100%;display:block}#tp-page-preloader .tp-preloader-curtain-rect{fill:var(--md-sys-color-surface-container-low)}#tp-page-preloader .tp-preloader-container{position:fixed;left:50%;top:50%;z-index:2;width:112px;height:112px;border-radius:36px;transform:translate(-50%,-50%);background-color:var(--md-sys-color-primary-container);display:grid;place-items:center}#tp-page-preloader .tp-expressive-loader{width:64px;height:64px;display:grid;place-items:center}#tp-page-preloader .tp-loader-svg{width:100%;height:100%;fill:var(--md-sys-color-on-primary-container)}#tp-page-preloader .tp-page-preloader-label{position:fixed;left:50%;top:calc(50% + 92px);z-index:2;margin:0;transform:translateX(-50%)}`;
  const preloaderHtml = [
    `<div id="tp-page-preloader" class="tp-page-preloader" role="status" aria-live="polite" aria-busy="true" aria-label="页面加载中">`,
    `<svg class="tp-preloader-portal-svg" data-preloader-svg viewBox="0 0 1000 1000" preserveAspectRatio="none" aria-hidden="true" focusable="false">`,
    `<defs>`,
    `<linearGradient id="tp-preloader-bg-grad" x1="0%" y1="0%" x2="100%" y2="100%">`,
    `<stop offset="0%" class="tp-grad-bg-a" />`,
    `<stop offset="100%" class="tp-grad-bg-b" />`,
    `</linearGradient>`,
    `<radialGradient id="tp-preloader-ambient-grad" cx="50%" cy="50%" r="58%">`,
    `<stop offset="0%" class="tp-grad-ring-a" stop-opacity="0.55" />`,
    `<stop offset="55%" class="tp-grad-ring-b" stop-opacity="0.22" />`,
    `<stop offset="100%" class="tp-grad-bg-b" stop-opacity="0" />`,
    `</radialGradient>`,
    `<linearGradient id="tp-preloader-ring-grad" x1="0%" y1="0%" x2="100%" y2="100%">`,
    `<stop offset="0%" class="tp-grad-ring-a" />`,
    `<stop offset="100%" class="tp-grad-ring-b" />`,
    `</linearGradient>`,
    `<linearGradient id="tp-preloader-halo-grad" x1="100%" y1="0%" x2="0%" y2="100%">`,
    `<stop offset="0%" class="tp-grad-halo-a" />`,
    `<stop offset="100%" class="tp-grad-halo-b" />`,
    `</linearGradient>`,
    `<mask id="tp-preloader-aperture-mask" maskUnits="userSpaceOnUse" maskContentUnits="userSpaceOnUse" x="0" y="0" width="1000" height="1000">`,
    `<rect data-preloader-fullrect x="0" y="0" width="1000" height="1000" fill="white" />`,
    `<g data-preloader-cutout transform="translate(500 500) scale(0) translate(-50 -50)">`,
    `<path class="tp-preloader-cutout-path" d="${initialLoaderPath}" fill="black" />`,
    `</g>`,
    `</mask>`,
    `<mask id="tp-preloader-ring-mask" maskUnits="userSpaceOnUse" maskContentUnits="userSpaceOnUse" x="0" y="0" width="1000" height="1000">`,
    `<rect data-preloader-fullrect x="0" y="0" width="1000" height="1000" fill="black" />`,
    `<g data-preloader-shell-outer-mask transform="translate(500 500) scale(0) translate(-50 -50)">`,
    `<path class="tp-preloader-outer-path" d="${outerShellPath}" fill="white" />`,
    `</g>`,
    `<g data-preloader-ring-hole-mask transform="translate(500 500) scale(0) translate(-50 -50)">`,
    `<path class="tp-preloader-cutout-path" d="${initialLoaderPath}" fill="black" />`,
    `</g>`,
    `</mask>`,
    `<mask id="tp-preloader-halo-mask" maskUnits="userSpaceOnUse" maskContentUnits="userSpaceOnUse" x="0" y="0" width="1000" height="1000">`,
    `<rect data-preloader-fullrect x="0" y="0" width="1000" height="1000" fill="black" />`,
    `<g data-preloader-halo-outer-mask transform="translate(500 500) scale(0) translate(-50 -50)">`,
    `<path class="tp-preloader-outer-path" d="${outerShellPath}" fill="white" />`,
    `</g>`,
    `<g data-preloader-halo-hole-mask transform="translate(500 500) scale(0) translate(-50 -50)">`,
    `<path class="tp-preloader-outer-path" d="${outerShellPath}" fill="black" />`,
    `</g>`,
    `</mask>`,
    `</defs>`,
    `<g mask="url(#tp-preloader-aperture-mask)">`,
    `<rect data-preloader-fullrect x="0" y="0" width="1000" height="1000" class="tp-preloader-curtain-rect" />`,
    `<rect data-preloader-fullrect x="0" y="0" width="1000" height="1000" class="tp-preloader-curtain-glow" />`,
    `</g>`,
    `<rect data-preloader-fullrect x="0" y="0" width="1000" height="1000" class="tp-preloader-shell-outer" data-preloader-shell-outer mask="url(#tp-preloader-halo-mask)" />`,
    `<rect data-preloader-fullrect x="0" y="0" width="1000" height="1000" class="tp-preloader-shell-main" data-preloader-shell-main mask="url(#tp-preloader-ring-mask)" />`,
    `<g data-preloader-rim transform="translate(500 500) scale(0) translate(-50 -50)">`,
    `<path class="tp-preloader-rim-path" d="${initialLoaderPath}" vector-effect="non-scaling-stroke" />`,
    `</g>`,
    `</svg>`,
    `<div class="tp-preloader-aura" data-preloader-aura aria-hidden="true"></div>`,
    `<div class="tp-preloader-container" data-preloader-container>`,
    `<div class="tp-expressive-loader" data-expressive-loader>`,
    `<svg class="tp-loader-svg" viewBox="0 0 100 100" aria-hidden="true" focusable="false"><path class="tp-loader-path" d="${initialLoaderPath}" /></svg>`,
    `</div>`,
    `</div>`,
    `<p class="tp-page-preloader-label" data-preloader-label>正在加载 ${escapeHtml(settings.siteName || "Tonalis Press")}...</p>`,
    `</div>`,
  ].join("");
  const hasWallpaper =
    settings.theme.wallpaperMode !== "solid" && Boolean(sanitizeUrl(settings.theme.wallpaperUrl?.trim() || "", true));

  const presetComfortWidth =
    layout.noSidebarPreset === "editorial"
      ? 780
      : layout.noSidebarPreset === "showcase"
        ? 1120
        : 940;
  const configuredMainWidth = Math.max(
    640,
    Math.min(1200, Number(layout.contentMaxWidth) || presetComfortWidth),
  );
  // Keep center content inside an optical comfort zone when flanked by sidebars
  const effectiveMainMax = hasLeft && hasRight ? Math.min(configuredMainWidth, 840) : configuredMainWidth;
  const leftW = Math.max(210, Math.min(310, Number(layout.leftSidebar.widthPx) || 252));
  const rightW = Math.max(210, Math.min(310, Number(layout.rightSidebar.widthPx) || 264));

  const fontMode = settings.theme.fontMode ?? "system";
  let fontHeadLinks = "";
  if (fontMode === "google") {
    fontHeadLinks = [
      `<link rel="preconnect" href="https://fonts.googleapis.com" />`,
      `<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />`,
      `<link href="https://fonts.googleapis.com/css2?family=JetBrains+Mono:wght@400;500;600&family=Noto+Sans+SC:wght@400;500;600;700&family=Roboto+Flex:opsz,wght@8..144,400..800&display=swap" rel="stylesheet" />`,
    ].join("\n  ");
  } else if (fontMode === "custom" && settings.theme.customFontCssUrl) {
    const check = validateExternalHttpsUrl(settings.theme.customFontCssUrl);
    if (check.valid && check.url) {
      fontHeadLinks = `<link rel="stylesheet" href="${escapeHtml(check.url.toString())}" />`;
    }
  }
  const density = settings.theme.density ?? "standard";
  const showSearch = layout.header.showSearch !== false;

  const searchModalHtml = showSearch
    ? [
        `<div id="tp-search-modal" class="tp-search-modal" data-open="false" aria-hidden="true" role="dialog" aria-modal="true" aria-label="站内搜索">`,
        `<div class="tp-search-dialog tp-glass-surface">`,
        `<div class="tp-search-input-row">`,
        `<span class="tp-search-icon" aria-hidden="true">${renderIconSvg("search", 20)}</span>`,
        `<input id="tp-search-input" class="tp-search-input" type="search" role="combobox" aria-expanded="true" aria-controls="tp-search-results" aria-autocomplete="list" placeholder="搜索页面、文章或标签..." autocomplete="off" spellcheck="false" />`,
        `<kbd class="tp-search-kbd tp-mono">ESC</kbd>`,
        `<button id="tp-search-close" type="button" class="tp-icon-btn tp-icon-btn--sm tp-press-morph tp-ripple-host" aria-label="关闭搜索">${renderIconSvg("close", 18)}</button>`,
        `</div>`,
        `<div id="tp-search-results" class="tp-search-results" role="listbox" aria-label="搜索结果"><p class="tp-search-empty">输入关键词以检索全站内容</p></div>`,
        `<div class="tp-search-footer"><span id="tp-search-count" aria-live="polite">等待输入</span><span class="tp-search-hints"><span>↑↓ 选择</span><span>Enter 打开</span><span>Esc 关闭</span></span></div>`,
        `</div>`,
        `</div>`,
      ].join("")
    : "";

  const floatingTopHtml = `<button id="tp-fab-top" type="button" class="tp-fab-top tp-press-morph tp-ripple-host" data-floating-top data-visible="false" data-haptic="tap" aria-label="返回顶部" title="返回顶部">${renderIconSvg("arrow_up", 20)}</button>`;

  return `<!doctype html>
<html lang="zh-CN" data-density="${escapeHtml(density)}">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover" />
  <link rel="icon"${faviconType} href="${escapeHtml(faviconHref)}" />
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
  ${fontHeadLinks}
  <style id="tp-monet-tokens">${monetCss}${criticalPreloaderCss}</style>
  <noscript><style>#tp-page-preloader{display:none!important}.tp-page-shell{opacity:1!important;transform:none!important}</style></noscript>
  <link rel="stylesheet" href="/assets/public.css?v=${PUBLIC_ASSET_VERSION}" />
  ${jsonLd}
  ${analyticsTag}
</head>
<body data-wallpaper-active="${hasWallpaper ? "true" : "false"}">
  <a class="tp-skip-link" href="#tp-main-content">跳至主要内容</a>
  ${preloaderHtml}
  ${renderExpressiveClipDefsSvg()}
  ${renderWallpaperLayer(settings)}
  <div class="tp-page-shell">
    ${renderTopbar(settings, currentPath)}
    <div class="tp-workspace" data-has-left="${hasLeft}" data-has-right="${hasRight}" data-no-sidebar-preset="${layout.noSidebarPreset}" style="--tp-main-max:${effectiveMainMax}px;--tp-left-w:${leftW}px;--tp-right-w:${rightW}px;">
      ${leftSidebarHtml}
      <main id="tp-main-content" class="tp-main tp-main-column" tabindex="-1">
        ${mainContent}
      </main>
      ${rightSidebarHtml}
    </div>
    ${renderFooter(settings)}
  </div>
  ${floatingTopHtml}
  ${searchModalHtml}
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
  <script type="module" src="/assets/public.js?v=${PUBLIC_ASSET_VERSION}"></script>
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
    `<span class="tp-eyebrow">站点初始化准备</span>`,
    `<h1 class="tp-display-title">站点尚未完成首次设置</h1>`,
    `<p class="tp-hero-subtitle">完成初始化前，首页会自动暂停搜索引擎收录，避免展示空白内容。</p>`,
    `<p class="tp-hero-desc">请使用管理员密码完成身份验证，按三步引导填写站点名称、选择主题颜色和首页模板后即可正式公开访问。</p>`,
    `<div class="tp-hero-actions">`,
    `<a class="tp-btn tp-btn--filled tp-press-morph tp-ripple-host" data-haptic="tap" href="/admin/setup">开始三步初始化</a>`,
    `<a class="tp-btn tp-btn--tonal tp-press-morph tp-ripple-host" data-haptic="tap" href="/design-preview">查看组件展示</a>`,
    `</div>`,
    `</div>`,
    `</div>`,
    `</div>`,
    `</section>`,
  ].join("");
}

export function renderHttpErrorHtml(
  config: Pick<ErrorPageConfig, "statusCode" | "title" | "description" | "actionLabel" | "actionHref">,
): string {
  const preset =
    config.statusCode === 403
      ? "403"
      : config.statusCode === 410
        ? "410"
        : "500";
  return renderUnifiedStateCard({
    preset,
    statusCode: config.statusCode,
    title: config.title,
    description: config.description,
    actions: [
      { label: config.actionLabel, href: config.actionHref, style: "filled", iconName: "home" },
      ...(config.statusCode === 500
        ? [{ label: "重新加载", style: "tonal" as const, iconName: "refresh" as const, actionKind: "retry" as const }]
        : [{ label: "返回上一页", style: "tonal" as const, iconName: "arrow_back" as const, actionKind: "back" as const }]),
    ],
  });
}

export function renderUnsupportedBrowserHtml(
  browser: UnsupportedBrowserInfo | null,
  returnPath: string,
): string {
  const detectedBrowser = browser
    ? browser.browser === "Opera"
      ? `Opera（内核版本 ${escapeHtml(browser.detectedVersion)}）`
      : `${escapeHtml(browser.browser)} ${escapeHtml(browser.detectedVersion)}`
    : "当前浏览器版本";
  const requiredVersion = browser
    ? browser.browser === "Opera"
      ? `Opera（内核版本 ${escapeHtml(browser.requiredVersion)} 或更新版本）`
      : `${escapeHtml(browser.browser)} ${escapeHtml(browser.requiredVersion)} 或更新版本`
    : "2024 年及之后发布的主流浏览器版本";
  const explanation = browser
    ? `${detectedBrowser} 版本较低。为保证页面安全、排版与交互体验正常，建议升级到 ${requiredVersion}。`
    : `本站支持 ${requiredVersion}。如果你已在使用较新版本，可选择“仍要继续访问”。`;

  return [
    `<section class="tp-section tp-section--narrow">`,
    `<div class="tp-card tp-card--hero tp-tone--surface tp-glass-surface">`,
    `<span class="tp-eyebrow">浏览器版本提示</span>`,
    `<h1 class="tp-display-title">建议更新浏览器后继续</h1>`,
    `<p class="tp-hero-subtitle">${explanation}</p>`,
    `<div class="tp-hero-actions">`,
    `<a class="tp-btn tp-btn--tonal" href="https://www.google.com/chrome/" target="_blank" rel="noopener noreferrer">下载 Chrome</a>`,
    `<a class="tp-btn tp-btn--tonal" href="https://www.microsoft.com/edge/download" target="_blank" rel="noopener noreferrer">下载 Edge</a>`,
    `<a class="tp-btn tp-btn--tonal" href="https://www.mozilla.org/firefox/new/" target="_blank" rel="noopener noreferrer">下载 Firefox</a>`,
    `<a class="tp-btn tp-btn--tonal" href="https://support.apple.com/downloads/safari" target="_blank" rel="noopener noreferrer">了解 Safari</a>`,
    `</div>`,
    `<form class="tp-hero-actions" action="/unsupported-browser/continue" method="get">`,
    `<input type="hidden" name="from" value="${escapeHtml(returnPath)}" />`,
    `<button class="tp-btn tp-btn--outlined" type="submit">仍要继续访问</button>`,
    `</form>`,
    `</div>`,
    `</section>`,
  ].join("");
}

export function renderPasswordGateHtml(page: PageRecord, errorMessage?: string): string {
  return [
    `<section class="tp-section tp-section--narrow">`,
    `<div class="tp-card tp-card--hero tp-tone--surface tp-glass-surface tp-password-gate" data-stagger-item>`,
    `<span class="tp-chip tp-chip--tertiary">${renderIconSvg("lock", 15)}<span>受密码保护</span></span>`,
    `<h1 class="tp-display-title">${escapeHtml(page.title)}</h1>`,
    `<p class="tp-hero-subtitle">此页面已开启访问密码保护，请输入密码继续查看。</p>`,
    errorMessage ? `<p class="tp-password-gate-error" role="alert">${escapeHtml(errorMessage)}</p>` : "",
    `<form class="tp-password-gate-form" method="post" action="/api/page-unlock/${encodeURIComponent(page.slug)}">`,
    `<input class="tp-password-gate-input" type="password" name="password" placeholder="输入访问密码" required autocomplete="off" />`,
    `<button type="submit" class="tp-btn tp-btn--filled tp-press-morph tp-ripple-host" data-haptic="tap">${renderIconSvg("unlock", 16)}<span>解锁查看</span></button>`,
    `</form>`,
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
        `<div class="tp-bento-footer"><span class="tp-bento-arrow" aria-hidden="true">${renderIconSvg("arrow_forward", 16)}</span></div>`,
        `</div>`,
        `</a>`,
      ].join("");
    })
    .join("");

  return [
    `<section class="tp-section tp-section--wide">`,
    `<div class="tp-card tp-tone--secondary tp-glass-surface">`,
    `<span class="tp-eyebrow">分类浏览</span>`,
    `<h1 class="tp-display-title"># ${escapeHtml(taxonomy.name)}</h1>`,
    taxonomy.description ? `<p class="tp-hero-subtitle">${escapeHtml(taxonomy.description)}</p>` : "",
    `</div>`,
    `</section>`,
    `<section class="tp-section tp-section--wide">`,
    cards
      ? `<div class="tp-bento-grid tp-cols-3">${cards}</div>`
      : renderUnifiedStateCard({
          preset: "empty_list",
          title: "该分类下暂无公开内容",
          description: "管理员尚未在这个分类下发布页面或文章。",
          wrapSection: false,
          compact: true,
        }),
    `</section>`,
  ].join("");
}
