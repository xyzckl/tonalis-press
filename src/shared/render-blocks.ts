/**
 * Edge SSR renderer for all 10 Tonalis Press Material Design 3 content container presets.
 * - Material Symbols Rounded SVG icons throughout (zero rough Unicode arrows/glyphs)
 * - Context-aware MD3 tonal contrast pairing (Hero polygons, Bento trays & chips never blend into cards)
 * - Decorative subtle Monet polygon watermarks in Hero containers
 * - Strict HTML escaping, URL sanitization, concentric corners, and 70/25/5 color blocking
 */
import type {
  BentoGridBlock,
  BookmarksBlock,
  ChangelogBlock,
  CodeCardBlock,
  CtaAction,
  ExpressiveShape,
  FaqBlock,
  GalleryBlock,
  HeroBlock,
  MarkdownBlock,
  PageBlock,
  PageRecord,
  PostsFeedBlock,
  ReleaseCardBlock,
  SplitFeatureBlock,
  Taxonomy,
  TwoColumnBlock,
  TwoColumnSlot,
} from "./types";
import { EXPRESSIVE_SHAPES, SHAPE_LABELS, getNeighborShape, getShapeCssPolygon, getShapePath } from "./shapes";
import { highlightCodeSafe, renderMarkdownContainerized, renderNumberedCodeLines, type TocEntry } from "./markdown";
import { isIconName, renderIconSvg, type IconName } from "./icons";
import { escapeHtml, extractDomain, sanitizeUrl } from "./validation";

export interface RenderBlocksContext {
  publishedPages?: readonly PageRecord[];
  taxonomies?: readonly Taxonomy[];
  suppressInlineToc?: boolean;
  suppressMobileToc?: boolean;
}

export function extractBlocksToc(blocks: readonly PageBlock[]): TocEntry[] {
  const entries: TocEntry[] = [];
  for (const block of blocks) {
    if (block.visible === false || block.type !== "markdown" || !block.showToc) continue;
    const { toc } = renderMarkdownContainerized(block.content);
    entries.push(...toc);
  }
  return entries;
}

function renderPolygonBadgeSvg(
  shape: ExpressiveShape,
  options: {
    className?: string;
    morphTarget?: ExpressiveShape;
    ambientRotate?: boolean;
    toneClass?: string;
  } = {},
): string {
  const pathD = getShapePath(shape);
  const morphAttr = options.morphTarget ? ` data-morph-target="${options.morphTarget}"` : "";
  const ambientAttr = options.ambientRotate ? ` data-ambient-rotate="true"` : "";
  const cls = ["tp-poly-svg", options.className ?? "", options.toneClass ?? ""].filter(Boolean).join(" ");
  return `<svg class="${cls}" viewBox="0 0 100 100" aria-hidden="true" focusable="false" data-poly-shape="${shape}"${morphAttr}${ambientAttr}><path class="tp-poly-path" d="${pathD}" /></svg>`;
}

/**
 * Maps common symbolic iconText shorthand ("✦", "⌘", "⚙", etc.) to crisp Material Symbols Rounded SVG,
 * while preserving short text monograms ("TP", "v1", "M3") verbatim.
 */
function renderBentoIconGlyph(iconName?: string, iconText?: string): string {
  if (iconName && isIconName(iconName)) {
    return renderIconSvg(iconName, 24, "tp-icon-tray-svg");
  }
  const map: Record<string, IconName> = {
    "✦": "sparkles",
    "⌘": "terminal",
    "◈": "layers",
    "◎": "history",
    "⚙": "settings",
    "❖": "grid",
    "∿": "bolt",
    "◐": "palette",
    "¶": "book",
  };
  const trimmed = (iconText || "✦").trim();
  const mapped = map[trimmed];
  if (mapped) {
    return renderIconSvg(mapped, 24, "tp-icon-tray-svg");
  }
  return `<span class="tp-icon-tray-glyph" aria-hidden="true">${escapeHtml(trimmed)}</span>`;
}

function renderActionButton(action: CtaAction, iconOverride?: IconName): string {
  const href = sanitizeUrl(action.href, true);
  if (!href) return "";
  const style = action.style ?? "filled";
  const isExternal = Boolean(action.external || /^https?:\/\//i.test(href));
  const relAttr = isExternal ? ' target="_blank" rel="noopener noreferrer"' : "";
  const trailingIcon = iconOverride
    ? renderIconSvg(iconOverride, 17, "tp-btn-icon")
    : isExternal
      ? renderIconSvg("open_in_new", 16, "tp-btn-icon")
      : "";
  return `<a class="tp-btn tp-btn--${style} tp-press-morph tp-ripple-host" data-haptic="tap" href="${escapeHtml(href)}"${relAttr}><span>${escapeHtml(action.label)}</span>${trailingIcon}</a>`;
}

function renderSectionHeader(block: PageBlock): string {
  if (!block.sectionTitle && !block.sectionSubtitle) return "";
  return [
    `<header class="tp-section-head">`,
    block.sectionTitle ? `<h2 class="tp-section-title">${escapeHtml(block.sectionTitle)}</h2>` : "",
    block.sectionSubtitle ? `<p class="tp-section-sub">${escapeHtml(block.sectionSubtitle)}</p>` : "",
    `</header>`,
  ].join("");
}

function renderHeroBlock(block: HeroBlock): string {
  const safeAvatar = block.avatarUrl ? sanitizeUrl(block.avatarUrl, true) : "";
  const neighbor = getNeighborShape(block.avatarShape);
  const avatarInner = safeAvatar
    ? `<img class="tp-hero-avatar-img" src="${escapeHtml(safeAvatar)}" alt="${escapeHtml(block.title)}" style="clip-path:${getShapeCssPolygon(block.avatarShape)}" />`
    : `<span class="tp-hero-avatar-text">${escapeHtml(block.avatarText || block.title.slice(0, 2).toUpperCase())}</span>`;

  const actionsHtml = block.actions
    .map((act, idx) => renderActionButton(act, idx === 0 && !act.external ? "arrow_forward" : undefined))
    .filter(Boolean)
    .join("");

  // Subtle decorative corner expressive watermark strictly in Monet currentColor at low opacity
  const watermarkSvg = `<svg class="tp-hero-watermark" viewBox="0 0 100 100" aria-hidden="true" focusable="false"><path d="${getShapePath(neighbor)}" /></svg>`;

  return [
    `<div class="tp-card tp-card--hero tp-tone--${block.tone} tp-glass-surface" data-stagger-item>`,
    watermarkSvg,
    `<div class="tp-hero-layout">`,
    `<div class="tp-hero-avatar-wrap" data-hero-polygon-host data-poly-shape="${block.avatarShape}" data-morph-target="${neighbor}" title="点击切换钝角形态">`,
    renderPolygonBadgeSvg(block.avatarShape, {
      className: "tp-hero-poly-bg",
      morphTarget: neighbor,
      ambientRotate: true,
    }),
    `<div class="tp-hero-avatar-foreground">${avatarInner}</div>`,
    `</div>`,
    `<div class="tp-hero-content">`,
    block.eyebrow ? `<span class="tp-eyebrow"><span class="tp-eyebrow-dot" aria-hidden="true"></span>${escapeHtml(block.eyebrow)}</span>` : "",
    `<h1 class="tp-display-title">${escapeHtml(block.title)}</h1>`,
    block.subtitle ? `<p class="tp-hero-subtitle">${escapeHtml(block.subtitle)}</p>` : "",
    block.description ? `<p class="tp-hero-desc">${escapeHtml(block.description)}</p>` : "",
    actionsHtml ? `<div class="tp-hero-actions">${actionsHtml}</div>` : "",
    `</div>`,
    `</div>`,
    `</div>`,
  ].join("");
}

function renderBentoGridBlock(block: BentoGridBlock): string {
  const visibleItems = block.items.filter((i) => i.visible !== false);
  if (visibleItems.length === 0) return "";

  const cols = block.columnsDesktop === 1 || block.columnsDesktop === 2 ? block.columnsDesktop : 3;
  const tailClass = block.tailBehavior === "expand-last" ? "tp-bento--expand-last" : "tp-bento--align-left";

  const cards = visibleItems
    .map((item, idx) => {
      const href = sanitizeUrl(item.href, true);
      const isExternal = Boolean(item.external || /^https?:\/\//i.test(href));
      const tag = href ? "a" : "article";
      const hrefAttr = href ? ` href="${escapeHtml(href)}"` : "";
      const relAttr = href && isExternal ? ' target="_blank" rel="noopener noreferrer"' : "";
      const neighbor = getNeighborShape(item.iconShape);
      const spanClass = item.span === 2 && cols >= 2 ? "tp-bento-card--span2" : "";
      const vtName = `bento-${block.id}-${item.id}`.replace(/[^a-zA-Z0-9_-]/g, "");
      const chipToneClass = item.tone === "tertiary" ? "tp-chip--surface" : "tp-chip--tertiary";
      const domainLabel = isExternal ? extractDomain(href) : href && href.startsWith("/") ? href : "";

      const iconInner = item.iconUrl
        ? `<img class="tp-icon-tray-img" src="${escapeHtml(sanitizeUrl(item.iconUrl, true))}" alt="" loading="lazy" />`
        : renderBentoIconGlyph(item.iconName, item.iconText);

      return [
        `<${tag} class="tp-bento-card tp-tone--${item.tone} ${spanClass} tp-press-morph tp-ripple-host" data-stagger-item data-stagger-index="${idx}" data-haptic="tap" data-bento-card data-vt-card="${vtName}" style="view-transition-name:${vtName}"${hrefAttr}${relAttr}>`,
        `<div class="tp-bento-card-inner">`,
        `<div class="tp-bento-top">`,
        `<div class="tp-icon-tray" data-icon-tray data-poly-shape="${item.iconShape}" data-morph-target="${neighbor}">`,
        renderPolygonBadgeSvg(item.iconShape, {
          className: "tp-icon-tray-bg",
          morphTarget: neighbor,
        }),
        `<div class="tp-icon-tray-fg">${iconInner}</div>`,
        `</div>`,
        item.badge ? `<span class="tp-chip ${chipToneClass}">${escapeHtml(item.badge)}</span>` : "",
        `</div>`,
        `<div class="tp-bento-body">`,
        `<h3 class="tp-card-title">${escapeHtml(item.title)}</h3>`,
        `<p class="tp-card-desc">${escapeHtml(item.description)}</p>`,
        `</div>`,
        `<div class="tp-bento-footer">`,
        domainLabel ? `<span class="tp-bento-meta tp-mono">${escapeHtml(domainLabel)}</span>` : `<span></span>`,
        `<span class="tp-bento-arrow" data-arrow-dir="${isExternal ? "external" : "internal"}" aria-hidden="true">${renderIconSvg(isExternal ? "open_in_new" : "arrow_forward", 16)}</span>`,
        `</div>`,
        `</div>`,
        `</${tag}>`,
      ].join("");
    })
    .join("");

  return `<div class="tp-bento-grid tp-cols-${cols} ${tailClass}">${cards}</div>`;
}

function renderMarkdownBlock(block: MarkdownBlock, ctx?: RenderBlocksContext): string {
  const { html, toc, wordCount, readingMinutes } = renderMarkdownContainerized(block.content);
  const hasToc = block.showToc && toc.length > 0;
  const showDesktopToc = hasToc && !ctx?.suppressInlineToc;
  const showMobileToc = hasToc && !ctx?.suppressMobileToc;

  const tocLinks = toc
    .map(
      (h) =>
        `<li class="tp-toc-item tp-toc-level-${h.level}"><a class="tp-toc-link" href="#${escapeHtml(h.id)}">${escapeHtml(h.text)}</a></li>`,
    )
    .join("");

  const metaBar =
    wordCount > 30
      ? `<div class="tp-article-meta"><span class="tp-chip tp-chip--secondary">${renderIconSvg("clock", 14)}<span>约 ${readingMinutes} 分钟阅读</span></span><span class="tp-chip tp-chip--surface tp-mono">${wordCount} 字</span></div>`
      : "";

  const mobileToc = showMobileToc
    ? [
        `<div class="tp-toc-mobile" data-accordion-item>`,
        `<button type="button" class="tp-toc-mobile-trigger tp-press-morph tp-ripple-host" data-accordion-trigger data-haptic="tap" aria-expanded="false">`,
        `<span class="tp-toc-trigger-label">${renderIconSvg("book", 17)}<span>文章目录 (${toc.length})</span></span>`,
        `<span class="tp-accordion-chevron" aria-hidden="true">${renderIconSvg("chevron_down", 17)}</span>`,
        `</button>`,
        `<div class="tp-accordion-panel" data-accordion-panel>`,
        `<div class="tp-accordion-content"><ul class="tp-toc-list">${tocLinks}</ul></div>`,
        `</div>`,
        `</div>`,
      ].join("")
    : "";

  const desktopToc = showDesktopToc
    ? `<aside class="tp-toc-aside" aria-label="文章目录"><div class="tp-toc-card"><p class="tp-toc-title">${renderIconSvg("book", 14)}<span>目录导航</span></p><ul class="tp-toc-list">${tocLinks}</ul></div></aside>`
    : "";

  return [
    `<div class="tp-article-shell ${showDesktopToc ? "tp-article-shell--with-toc" : ""}">`,
    `<article class="tp-card tp-card--markdown tp-tone--surface tp-glass-surface" data-stagger-item>`,
    metaBar,
    mobileToc,
    `<div class="tp-prose">${html}</div>`,
    `</article>`,
    desktopToc,
    `</div>`,
  ].join("");
}

function renderBookmarksBlock(block: BookmarksBlock): string {
  const visibleItems = block.items.filter((i) => i.visible !== false);
  if (visibleItems.length === 0) return "";
  const cols = block.columnsDesktop === 1 || block.columnsDesktop === 2 ? block.columnsDesktop : 3;

  const cards = visibleItems
    .map((item, idx) => {
      const safeUrl = sanitizeUrl(item.url, true);
      const domain = item.domain?.trim() || extractDomain(safeUrl);
      const iconSafe = item.iconUrl ? sanitizeUrl(item.iconUrl, true) : "";
      const iconEl = iconSafe
        ? `<img class="tp-bookmark-favicon" src="${escapeHtml(iconSafe)}" alt="" loading="lazy" />`
        : item.iconName && isIconName(item.iconName)
          ? renderIconSvg(item.iconName, 20, "tp-bookmark-icon-svg")
          : `<span class="tp-bookmark-monogram">${escapeHtml((item.iconText || item.title.slice(0, 2)).toUpperCase())}</span>`;

      return [
        `<a class="tp-bookmark-card tp-press-morph tp-ripple-host" data-stagger-item data-stagger-index="${idx}" data-haptic="tap" href="${escapeHtml(safeUrl || "#")}" target="_blank" rel="noopener noreferrer">`,
        `<div class="tp-bookmark-head">`,
        `<span class="tp-bookmark-icon-box" aria-hidden="true">${iconEl}</span>`,
        `<div class="tp-bookmark-meta">`,
        `<h3 class="tp-card-title">${escapeHtml(item.title)}</h3>`,
        domain ? `<span class="tp-chip tp-chip--secondary tp-mono">${escapeHtml(domain)}</span>` : "",
        `</div>`,
        `</div>`,
        `<p class="tp-card-desc">${escapeHtml(item.description)}</p>`,
        `<div class="tp-bookmark-foot">`,
        item.badge ? `<span class="tp-chip tp-chip--tertiary">${escapeHtml(item.badge)}</span>` : `<span></span>`,
        `<span class="tp-bento-arrow" data-arrow-dir="external" aria-hidden="true">${renderIconSvg("open_in_new", 16)}</span>`,
        `</div>`,
        `</a>`,
      ].join("");
    })
    .join("");

  return `<div class="tp-bookmarks-grid tp-cols-${cols}">${cards}</div>`;
}

function renderGalleryBlock(block: GalleryBlock): string {
  const visibleItems = block.items.filter((i) => i.visible !== false);
  if (visibleItems.length === 0) return "";
  const cols = block.columnsDesktop === 1 || block.columnsDesktop === 2 ? block.columnsDesktop : 3;

  const cards = visibleItems
    .map((item, idx) => {
      const safeSrc = sanitizeUrl(item.src, true);
      if (!safeSrc) return "";
      const isPolygon = item.shape && item.shape !== "concentric";
      const clipStyle = isPolygon ? `clip-path:${getShapeCssPolygon(item.shape as ExpressiveShape)};` : "";

      return [
        `<figure class="tp-gallery-card" data-stagger-item data-stagger-index="${idx}">`,
        `<button type="button" class="tp-gallery-trigger tp-media-mat tp-press-morph tp-ripple-host" data-lightbox-src="${escapeHtml(safeSrc)}" data-lightbox-alt="${escapeHtml(item.alt)}" data-haptic="tap" aria-label="放大查看：${escapeHtml(item.alt)}">`,
        `<span class="tp-media-stage ${isPolygon ? "tp-media-stage--poly" : ""}">`,
        `<img class="tp-gallery-img ${isPolygon ? "tp-gallery-img--poly" : ""}" src="${escapeHtml(safeSrc)}" alt="${escapeHtml(item.alt)}" loading="lazy" decoding="async" style="${clipStyle}" />`,
        `</span>`,
        `<span class="tp-media-zoom-badge" aria-hidden="true">${renderIconSvg("zoom_in", 16)}</span>`,
        `</button>`,
        item.caption ? `<figcaption class="tp-gallery-caption">${escapeHtml(item.caption)}</figcaption>` : "",
        `</figure>`,
      ].join("");
    })
    .join("");

  return `<div class="tp-gallery-grid tp-cols-${cols}">${cards}</div>`;
}

function renderReleaseCardBlock(block: ReleaseCardBlock): string {
  const neighbor = getNeighborShape(block.versionShape);
  const highlights = block.highlights
    .filter((h) => h.trim().length > 0)
    .map(
      (h) =>
        `<li class="tp-check-item"><span class="tp-check-bullet" aria-hidden="true">${renderIconSvg("check_circle", 17)}</span><span>${escapeHtml(h)}</span></li>`,
    )
    .join("");

  return [
    `<div class="tp-card tp-card--release tp-tone--${block.tone} tp-glass-surface" data-stagger-item>`,
    `<div class="tp-release-top">`,
    `<div class="tp-release-badge-wrap" data-icon-tray data-poly-shape="${block.versionShape}" data-morph-target="${neighbor}">`,
    renderPolygonBadgeSvg(block.versionShape, {
      className: "tp-release-poly",
      morphTarget: neighbor,
    }),
    `<span class="tp-release-version tp-mono">${escapeHtml(block.version)}</span>`,
    `</div>`,
    `<div class="tp-release-head-text">`,
    block.releaseDate
      ? `<span class="tp-chip tp-chip--surface tp-mono">${renderIconSvg("rocket", 14)}<span>${escapeHtml(block.releaseDate)}</span></span>`
      : "",
    `<h3 class="tp-headline-title">${escapeHtml(block.title)}</h3>`,
    `<p class="tp-card-desc">${escapeHtml(block.summary)}</p>`,
    `</div>`,
    `</div>`,
    highlights ? `<ul class="tp-check-list">${highlights}</ul>` : "",
    block.checksum
      ? [
          `<div class="tp-checksum-row">`,
          `<span class="tp-chip tp-chip--secondary tp-mono">${escapeHtml(block.checksumLabel || "SHA-256")}</span>`,
          `<code class="tp-checksum-val tp-mono">${escapeHtml(block.checksum)}</code>`,
          `<button type="button" class="tp-btn tp-btn--tonal tp-btn--sm tp-press-morph tp-ripple-host" data-copy-code="${escapeHtml(block.checksum)}" data-haptic="tap">${renderIconSvg("copy", 15)}<span>复制校验值</span></button>`,
          `</div>`,
        ].join("")
      : "",
    `<div class="tp-release-actions">`,
    block.primaryCta ? renderActionButton(block.primaryCta, "download") : "",
    block.secondaryCta ? renderActionButton(block.secondaryCta) : "",
    `</div>`,
    `</div>`,
  ].join("");
}

function renderCodeCardBlock(block: CodeCardBlock): string {
  const highlighted = renderNumberedCodeLines(highlightCodeSafe(block.code, block.language));
  return [
    `<div class="tp-card tp-card--code tp-tone--surface" data-stagger-item>`,
    `<div class="tp-code-container tp-code-container--standalone">`,
    `<div class="tp-code-header">`,
    `<div class="tp-code-header-left">`,
    `<span class="tp-code-lang-icon" aria-hidden="true">${renderIconSvg("terminal", 16)}</span>`,
    block.title ? `<span class="tp-code-title">${escapeHtml(block.title)}</span>` : "",
    `<span class="tp-chip tp-chip--secondary tp-mono">${escapeHtml(block.language || "text")}</span>`,
    `</div>`,
    `<button type="button" class="tp-btn tp-btn--tonal tp-btn--sm tp-press-morph tp-ripple-host" data-copy-code="${escapeHtml(block.code)}" data-haptic="tap">${renderIconSvg("copy", 15)}<span>一键复制</span></button>`,
    `</div>`,
    `<div class="tp-code-scroll"><pre class="tp-code-pre"><code class="tp-mono">${highlighted}</code></pre></div>`,
    `</div>`,
    block.caption ? `<p class="tp-code-caption">${escapeHtml(block.caption)}</p>` : "",
    `</div>`,
  ].join("");
}

function renderChangelogBlock(block: ChangelogBlock): string {
  const visibleItems = block.items
    .filter((i) => i.visible !== false)
    .sort((a, b) => b.date.localeCompare(a.date));
  if (visibleItems.length === 0) return "";

  const entries = visibleItems
    .map((item, idx) => {
      const chipClass = item.level === "tertiary" ? "tp-chip--surface" : `tp-chip--${item.level}`;
      return [
        `<li class="tp-timeline-item" data-timeline-entry data-timeline-index="${idx}">`,
        `<div class="tp-timeline-rail" aria-hidden="true"><span class="tp-timeline-line" data-timeline-line></span><span class="tp-timeline-dot tp-dot--${item.level}" data-timeline-dot></span></div>`,
        `<div class="tp-timeline-card tp-tone--${item.level} tp-press-morph tp-ripple-host" data-timeline-card tabindex="0" data-haptic="tap">`,
        `<span class="tp-timeline-active-bar" aria-hidden="true"></span>`,
        `<div class="tp-timeline-meta">`,
        `<time class="tp-timeline-date tp-mono" datetime="${escapeHtml(item.date)}">${escapeHtml(item.date)}</time>`,
        item.badge ? `<span class="tp-chip ${chipClass}">${escapeHtml(item.badge)}</span>` : "",
        `</div>`,
        `<h3 class="tp-card-title">${escapeHtml(item.title)}</h3>`,
        `<p class="tp-card-desc">${escapeHtml(item.summary)}</p>`,
        `</div>`,
        `</li>`,
      ].join("");
    })
    .join("");

  return `<ol class="tp-timeline" data-timeline>${entries}</ol>`;
}

function renderFaqBlock(block: FaqBlock): string {
  const visibleItems = block.items.filter((i) => i.visible !== false);
  if (visibleItems.length === 0) return "";

  const rows = visibleItems
    .map((item, idx) => {
      const open = Boolean(item.defaultOpen);
      return [
        `<div class="tp-faq-item" data-accordion-item data-open="${open ? "true" : "false"}" data-stagger-item data-stagger-index="${idx}">`,
        `<button type="button" class="tp-faq-trigger tp-ripple-host" data-accordion-trigger data-haptic="tap" aria-expanded="${open ? "true" : "false"}">`,
        `<span class="tp-faq-question">${escapeHtml(item.question)}</span>`,
        `<span class="tp-accordion-chevron" aria-hidden="true">${renderIconSvg("chevron_down", 18)}</span>`,
        `</button>`,
        `<div class="tp-accordion-panel" data-accordion-panel>`,
        `<div class="tp-accordion-content"><p class="tp-faq-answer">${escapeHtml(item.answer)}</p></div>`,
        `</div>`,
        `</div>`,
      ].join("");
    })
    .join("");

  const toolbar =
    visibleItems.length >= 3
      ? `<div class="tp-faq-toolbar"><button type="button" class="tp-btn tp-btn--tonal tp-btn--sm tp-press-morph tp-ripple-host" data-faq-toggle-all data-haptic="tap">全部展开</button></div>`
      : "";

  return `<div class="tp-faq-wrap">${toolbar}<div class="tp-faq-list">${rows}</div></div>`;
}

function renderSplitFeatureBlock(block: SplitFeatureBlock): string {
  const safeUrl = sanitizeUrl(block.mediaUrl, true);
  const isPoly = block.mediaShape && block.mediaShape !== "concentric";
  const clipStyle = isPoly ? `clip-path:${getShapeCssPolygon(block.mediaShape as ExpressiveShape)};` : "";
  const reverseClass = block.mediaPosition === "right" ? "tp-split--media-right" : "";

  const bullets = block.bullets
    .filter((b) => b.trim().length > 0)
    .map(
      (b) =>
        `<li class="tp-check-item"><span class="tp-check-bullet" aria-hidden="true">${renderIconSvg("check_circle", 17)}</span><span>${escapeHtml(b)}</span></li>`,
    )
    .join("");

  return [
    `<div class="tp-card tp-card--split tp-tone--${block.tone} tp-glass-surface ${reverseClass}" data-stagger-item>`,
    `<div class="tp-split-media-col">`,
    safeUrl
      ? `<button type="button" class="tp-split-media-btn tp-media-mat tp-press-morph tp-ripple-host" data-lightbox-src="${escapeHtml(safeUrl)}" data-lightbox-alt="${escapeHtml(block.mediaAlt)}" data-haptic="tap" aria-label="放大查看：${escapeHtml(block.mediaAlt)}"><span class="tp-media-stage ${isPoly ? "tp-media-stage--poly" : ""}"><img class="tp-split-img ${isPoly ? "tp-gallery-img--poly" : ""}" src="${escapeHtml(safeUrl)}" alt="${escapeHtml(block.mediaAlt)}" loading="lazy" decoding="async" style="${clipStyle}" /></span><span class="tp-media-zoom-badge" aria-hidden="true">${renderIconSvg("zoom_in", 16)}</span></button>`
      : `<div class="tp-split-placeholder">MD3 MEDIA</div>`,
    `</div>`,
    `<div class="tp-split-text-col">`,
    block.eyebrow ? `<span class="tp-eyebrow"><span class="tp-eyebrow-dot" aria-hidden="true"></span>${escapeHtml(block.eyebrow)}</span>` : "",
    `<h3 class="tp-headline-title">${escapeHtml(block.title)}</h3>`,
    `<p class="tp-card-desc">${escapeHtml(block.description)}</p>`,
    bullets ? `<ul class="tp-check-list">${bullets}</ul>` : "",
    block.cta ? `<div class="tp-split-cta">${renderActionButton(block.cta, "arrow_forward")}</div>` : "",
    `</div>`,
    `</div>`,
  ].join("");
}

function renderPostsFeedBlock(block: PostsFeedBlock, ctx?: RenderBlocksContext): string {
  const sourcePages = (ctx?.publishedPages ?? []).filter((p) => {
    if (p.pageType === "error_404" || p.pageType === "home") return false;
    if (block.filterType === "post" && p.pageType !== "post") return false;
    if (block.filterType === "page" && p.pageType !== "page") return false;
    if (block.tagSlug) {
      return Boolean(p.tags?.some((t) => t.slug === block.tagSlug));
    }
    return true;
  });

  const sorted = [...sourcePages].sort((a, b) => {
    const pinDiff = (b.pinned ? 1 : 0) - (a.pinned ? 1 : 0);
    if (pinDiff !== 0) return pinDiff;
    return (b.publishedAt || b.updatedAt).localeCompare(a.publishedAt || a.updatedAt);
  });

  const limit = Math.max(1, Math.min(36, Number(block.limit) || 6));
  const items = sorted.slice(0, limit);
  const cols = block.columnsDesktop === 1 || block.columnsDesktop === 2 ? block.columnsDesktop : 3;

  if (items.length === 0) {
    return `<div class="tp-card tp-tone--surface tp-glass-surface"><p class="tp-card-desc">暂无已发布的匹配内容。</p></div>`;
  }

  const tagMap = new Map<string, string>();
  for (const item of items) {
    for (const tag of item.tags ?? []) {
      tagMap.set(tag.slug, tag.name);
    }
  }

  const filterBar =
    block.showFilterChips && tagMap.size > 0
      ? [
          `<div class="tp-feed-filters" role="group" aria-label="按标签筛选">`,
          `<button type="button" class="tp-feed-filter-chip tp-press-morph tp-ripple-host" data-feed-filter="all" data-active="true" data-haptic="tap">全部 (${items.length})</button>`,
          ...[...tagMap.entries()].map(
            ([slug, name]) =>
              `<button type="button" class="tp-feed-filter-chip tp-press-morph tp-ripple-host" data-feed-filter="${escapeHtml(slug)}" data-active="false" data-haptic="tap"># ${escapeHtml(name)}</button>`,
          ),
          `</div>`,
        ].join("")
      : "";

  const cards = items
    .map((p, idx) => {
      const href = `/${p.slug}`;
      const tagSlugs = (p.tags ?? []).map((t) => t.slug).join(",");
      const dateStr = (p.publishedAt || p.updatedAt).slice(0, 10);
      const coverSafe = p.coverUrl ? sanitizeUrl(p.coverUrl, true) : "";
      const metaChips = [
        p.pinned ? `<span class="tp-chip tp-chip--primary">${renderIconSvg("pin", 13)}<span>置顶</span></span>` : "",
        p.passwordProtected ? `<span class="tp-chip tp-chip--tertiary">${renderIconSvg("lock", 13)}<span>加密</span></span>` : "",
        block.showDate ? `<span class="tp-chip tp-chip--secondary tp-mono">${escapeHtml(dateStr)}</span>` : "",
      ]
        .filter(Boolean)
        .join("");

      const tagPills = (p.tags ?? [])
        .slice(0, 3)
        .map((t) => `<span class="tp-feed-tag tp-mono">#${escapeHtml(t.name)}</span>`)
        .join("");

      return [
        `<a class="tp-feed-card tp-bento-card tp-tone--surface tp-press-morph tp-ripple-host" data-stagger-item data-stagger-index="${idx}" data-feed-card data-feed-tags="${escapeHtml(tagSlugs)}" data-haptic="tap" href="${escapeHtml(href)}">`,
        coverSafe
          ? `<div class="tp-feed-cover tp-media-stage"><img class="tp-feed-cover-img" src="${escapeHtml(coverSafe)}" alt="${escapeHtml(p.title)}" loading="lazy" decoding="async" /></div>`
          : "",
        `<div class="tp-bento-card-inner">`,
        metaChips ? `<div class="tp-feed-meta">${metaChips}</div>` : "",
        `<div class="tp-bento-body">`,
        `<h3 class="tp-card-title">${escapeHtml(p.title)}</h3>`,
        block.showExcerpt && p.excerpt ? `<p class="tp-card-desc">${escapeHtml(p.excerpt)}</p>` : "",
        `</div>`,
        `<div class="tp-bento-footer">`,
        `<div class="tp-feed-tags">${tagPills}</div>`,
        `<span class="tp-bento-arrow" data-arrow-dir="internal" aria-hidden="true">${renderIconSvg("arrow_forward", 16)}</span>`,
        `</div>`,
        `</div>`,
        `</a>`,
      ].join("");
    })
    .join("");

  return `<div class="tp-posts-feed" data-posts-feed>${filterBar}<div class="tp-bento-grid tp-cols-${cols}">${cards}</div></div>`;
}

function renderTwoColumnSlot(slot: TwoColumnSlot, idx: number): string {
  const md = renderMarkdownContainerized(slot.body || "");
  return [
    `<div class="tp-card tp-two-col-card tp-tone--${slot.tone || "surface"} tp-glass-surface" data-stagger-item data-stagger-index="${idx}">`,
    slot.eyebrow ? `<span class="tp-eyebrow"><span class="tp-eyebrow-dot" aria-hidden="true"></span>${escapeHtml(slot.eyebrow)}</span>` : "",
    slot.title ? `<h3 class="tp-headline-title">${escapeHtml(slot.title)}</h3>` : "",
    slot.body ? `<div class="tp-prose tp-prose--compact">${md.html}</div>` : "",
    slot.cta ? `<div class="tp-split-cta">${renderActionButton(slot.cta, "arrow_forward")}</div>` : "",
    `</div>`,
  ].join("");
}

function renderTwoColumnBlock(block: TwoColumnBlock): string {
  const ratioKey = block.ratio === "2:1" ? "2-1" : block.ratio === "1:2" ? "1-2" : "1-1";
  return `<div class="tp-two-col-grid tp-two-col--${ratioKey}">${renderTwoColumnSlot(block.left, 0)}${renderTwoColumnSlot(block.right, 1)}</div>`;
}

export function renderBlock(block: PageBlock, ctx?: RenderBlocksContext): string {
  if (block.visible === false) return "";

  let inner = "";
  switch (block.type) {
    case "hero":
      inner = renderHeroBlock(block);
      break;
    case "bento_grid":
      inner = renderBentoGridBlock(block);
      break;
    case "markdown":
      inner = renderMarkdownBlock(block, ctx);
      break;
    case "bookmarks":
      inner = renderBookmarksBlock(block);
      break;
    case "gallery":
      inner = renderGalleryBlock(block);
      break;
    case "release_card":
      inner = renderReleaseCardBlock(block);
      break;
    case "code_card":
      inner = renderCodeCardBlock(block);
      break;
    case "changelog":
      inner = renderChangelogBlock(block);
      break;
    case "faq":
      inner = renderFaqBlock(block);
      break;
    case "split_feature":
      inner = renderSplitFeatureBlock(block);
      break;
    case "posts_feed":
      inner = renderPostsFeedBlock(block, ctx);
      break;
    case "two_column":
      inner = renderTwoColumnBlock(block);
      break;
  }

  if (!inner) return "";

  const width = block.width ?? "standard";
  const safeId = block.id.replace(/[^a-zA-Z0-9_-]/g, "");
  return `<section id="${escapeHtml(safeId)}" class="tp-section tp-section--${width}" data-block-type="${block.type}">${renderSectionHeader(block)}${inner}</section>`;
}

export function renderPageBlocks(blocks: readonly PageBlock[], ctx?: RenderBlocksContext): string {
  return blocks
    .map((b) => renderBlock(b, ctx))
    .filter(Boolean)
    .join("\n");
}

/**
 * Renders the Expressive Motion & Shape Laboratory section exclusively for /design-preview.
 * Showcases all 12 Expressive polygons, pulsed Android 16 Loader, Interactive Dual-Spring
 * Interruptibility Track (Spatial vs Effects), MD3 Switch, and live HCT Monet switching.
 */
export function renderDesignPreviewLabHtml(): string {
  const shapeCards = EXPRESSIVE_SHAPES.map((shape) => {
    const neighbor = getNeighborShape(shape);
    return [
      `<div class="tp-lab-shape-card tp-press-morph" data-icon-tray data-poly-shape="${shape}" data-morph-target="${neighbor}" data-haptic="tap">`,
      renderPolygonBadgeSvg(shape, { className: "tp-lab-poly", morphTarget: neighbor }),
      `<span class="tp-lab-shape-name">${escapeHtml(SHAPE_LABELS[shape])}</span>`,
      `</div>`,
    ].join("");
  }).join("");

  return [
    `<section class="tp-section tp-section--wide" id="museum-lab">`,
    `<header class="tp-section-head">`,
    `<h2 class="tp-section-title">0. Expressive 动效物理实验室</h2>`,
    `<p class="tp-section-sub">体验 Android 16 脉冲形变加载器、12 款钝角多边形库、可打断双弹簧对比轨道与 HCT 感知空间实时取色</p>`,
    `</header>`,
    `<div class="tp-lab-grid">`,
    `<div class="tp-card tp-tone--surface tp-lab-panel">`,
    `<div class="tp-lab-panel-head">`,
    `<h3 class="tp-card-title">Android 16 脉冲形变加载器</h3>`,
    `<span class="tp-chip tp-chip--tertiary tp-mono">64-PT BEZIER</span>`,
    `</div>`,
    `<p class="tp-card-desc">在 6 款钝角几何间执行受限角度轻脉冲、轻柔缩放呼吸与连续样条路径插值。</p>`,
    `<div class="tp-loader-stage">`,
    `<div class="tp-expressive-loader" data-expressive-loader role="status" aria-label="Expressive Loading">`,
    `<svg class="tp-loader-svg" viewBox="0 0 100 100"><path class="tp-loader-path" d="${getShapePath("soft-burst")}" /></svg>`,
    `</div>`,
    `</div>`,
    `<div class="tp-spring-lab-box">`,
    `<div class="tp-spring-lab-head">`,
    `<strong>可打断双弹簧对比</strong>`,
    `<span class="tp-spring-lab-legend"><span class="tp-legend-dot tp-legend-dot--spatial"></span>Spatial 轻过冲 <span class="tp-legend-dot tp-legend-dot--effects"></span>Effects 临界 1.0</span>`,
    `</div>`,
    `<div class="tp-spring-lab-track" data-spring-lab-track data-haptic="tap" role="button" tabindex="0" aria-label="点击触发可打断弹簧测试">`,
    `<span class="tp-spring-puck tp-spring-puck--effects" data-spring-lab-effects aria-hidden="true"></span>`,
    `<span class="tp-spring-puck tp-spring-puck--spatial" data-spring-lab-spatial aria-hidden="true"></span>`,
    `</div>`,
    `<div class="tp-spring-lab-stats tp-mono" data-spring-lab-stats>点击轨道观察速度继承与零跳变转向</div>`,
    `</div>`,
    `</div>`,
    `<div class="tp-card tp-tone--surface tp-lab-panel">`,
    `<div class="tp-lab-panel-head">`,
    `<h3 class="tp-card-title">可打断控件与 HCT 动态取色</h3>`,
    `<span class="tp-chip tp-chip--primary tp-mono" data-preview-monet-readout>EXPRESSIVE</span>`,
    `</div>`,
    `<p class="tp-card-desc">快速连续点击 Switch、分段滑块或色块，体验按压胀大、速度拉伸与 HCT 色彩空间无灰段平滑过渡。</p>`,
    `<div class="tp-lab-controls-stack">`,
    `<label class="tp-switch-row">`,
    `<span>MD3 Expressive Switch</span>`,
    `<button type="button" role="switch" aria-checked="true" class="tp-md3-switch" data-md3-switch data-haptic="switch"><span class="tp-md3-switch-track"><span class="tp-md3-switch-thumb"><span class="tp-md3-switch-icon" aria-hidden="true">${renderIconSvg("check", 14)}</span></span></span></button>`,
    `</label>`,
    `<div class="tp-slider-row" data-md3-slider data-value="64">`,
    `<div class="tp-slider-head"><span>MD3 连续物理滑块</span><span class="tp-chip tp-chip--secondary tp-mono" data-md3-slider-val>64%</span></div>`,
    `<div class="tp-md3-slider-track" data-md3-slider-track role="slider" tabindex="0" aria-label="MD3 连续物理滑块" aria-valuemin="0" aria-valuemax="100" aria-valuenow="64">`,
    `<div class="tp-md3-slider-fill" data-md3-slider-fill></div>`,
    `<span class="tp-md3-slider-thumb" data-md3-slider-thumb></span>`,
    `</div>`,
    `</div>`,
    `<div class="tp-segmented" role="radiogroup" aria-label="Monet 算法预览" data-segmented-control data-preview-variant-picker>`,
    `<div class="tp-segmented-indicator" data-segmented-indicator aria-hidden="true"></div>`,
    `<button type="button" class="tp-segmented-btn" role="radio" aria-checked="true" data-value="expressive" data-haptic="tap">Expressive</button>`,
    `<button type="button" class="tp-segmented-btn" role="radio" aria-checked="false" data-value="tonal_spot" data-haptic="tap">Tonal Spot</button>`,
    `<button type="button" class="tp-segmented-btn" role="radio" aria-checked="false" data-value="vibrant" data-haptic="tap">Vibrant</button>`,
    `<button type="button" class="tp-segmented-btn" role="radio" aria-checked="false" data-value="fidelity" data-haptic="tap">Fidelity</button>`,
    `</div>`,
    `<div class="tp-seed-swatches" data-preview-seed-picker aria-label="候选种子色测试">`,
    `<button type="button" class="tp-seed-dot" data-seed="#4f639a" data-active="true" style="background-color:hsl(224 32% 46%)" aria-label="Seed Indigo" data-haptic="tap">${renderIconSvg("check", 16)}</button>`,
    `<button type="button" class="tp-seed-dot" data-seed="#2e6b52" style="background-color:hsl(155 40% 30%)" aria-label="Seed Forest" data-haptic="tap">${renderIconSvg("check", 16)}</button>`,
    `<button type="button" class="tp-seed-dot" data-seed="#9a4528" style="background-color:hsl(15 59% 38%)" aria-label="Seed Terracotta" data-haptic="tap">${renderIconSvg("check", 16)}</button>`,
    `<button type="button" class="tp-seed-dot" data-seed="#8b4172" style="background-color:hsl(320 36% 40%)" aria-label="Seed Plum" data-haptic="tap">${renderIconSvg("check", 16)}</button>`,
    `<button type="button" class="tp-seed-dot" data-seed="#0f6c8d" style="background-color:hsl(196 81% 31%)" aria-label="Seed Cerulean" data-haptic="tap">${renderIconSvg("check", 16)}</button>`,
    `</div>`,
    `</div>`,
    `</div>`,
    `</div>`,
    `<div class="tp-lab-shapes-row">${shapeCards}</div>`,
    `</section>`,
    `<section class="tp-section tp-section--wide" id="museum-workbench">`,
    `<header class="tp-section-head">`,
    `<h2 class="tp-section-title">0.5 组件状态矩阵与配色验收台</h2>`,
    `<p class="tp-section-sub">在同一画板中切换 Default / Hover / Focus / Pressed / Selected / Disabled / Error / Success 状态，并验证 5 类语义容器色调映射</p>`,
    `</header>`,
    `<div class="tp-workbench" data-design-workbench data-wb-state="default">`,
    `<div class="tp-wb-toolbar">`,
    `<div class="tp-wb-chip-group" role="group" aria-label="组件分类筛选">`,
    `<button type="button" class="tp-feed-filter-chip tp-press-morph" data-wb-cat-btn="all" data-active="true" aria-pressed="true">全部组件</button>`,
    `<button type="button" class="tp-feed-filter-chip tp-press-morph" data-wb-cat-btn="actions" data-active="false" aria-pressed="false">操作按钮</button>`,
    `<button type="button" class="tp-feed-filter-chip tp-press-morph" data-wb-cat-btn="forms" data-active="false" aria-pressed="false">表单输入</button>`,
    `<button type="button" class="tp-feed-filter-chip tp-press-morph" data-wb-cat-btn="nav" data-active="false" aria-pressed="false">导航筛选</button>`,
    `<button type="button" class="tp-feed-filter-chip tp-press-morph" data-wb-cat-btn="feedback" data-active="false" aria-pressed="false">提示反馈</button>`,
    `<button type="button" class="tp-feed-filter-chip tp-press-morph" data-wb-cat-btn="tones" data-active="false" aria-pressed="false">5 色调矩阵</button>`,
    `</div>`,
    `<div class="tp-wb-chip-group" role="group" aria-label="交互状态切换">`,
    `<span class="tp-chip tp-chip--primary tp-mono" data-wb-state-readout>DEFAULT</span>`,
    `<button type="button" class="tp-feed-filter-chip" data-wb-state-btn="default" data-active="true" aria-pressed="true">Default</button>`,
    `<button type="button" class="tp-feed-filter-chip" data-wb-state-btn="hover" data-active="false" aria-pressed="false">Hover</button>`,
    `<button type="button" class="tp-feed-filter-chip" data-wb-state-btn="focus" data-active="false" aria-pressed="false">Focus</button>`,
    `<button type="button" class="tp-feed-filter-chip" data-wb-state-btn="pressed" data-active="false" aria-pressed="false">Pressed</button>`,
    `<button type="button" class="tp-feed-filter-chip" data-wb-state-btn="selected" data-active="false" aria-pressed="false">Selected</button>`,
    `<button type="button" class="tp-feed-filter-chip" data-wb-state-btn="disabled" data-active="false" aria-pressed="false">Disabled</button>`,
    `<button type="button" class="tp-feed-filter-chip" data-wb-state-btn="error" data-active="false" aria-pressed="false">Error</button>`,
    `<button type="button" class="tp-feed-filter-chip" data-wb-state-btn="success" data-active="false" aria-pressed="false">Success</button>`,
    `</div>`,
    `</div>`,
    `<div class="tp-wb-grid">`,
    `<div class="tp-card tp-tone--surface tp-wb-panel" data-wb-panel="actions">`,
    `<h3 class="tp-card-title">操作按钮体系（Actions）</h3>`,
    `<p class="tp-card-desc">主操作、次操作、描边、文字与危险操作共享统一控件高度（--tp-ctrl-md）与状态层。</p>`,
    `<div class="tp-wb-row">`,
    `<button type="button" class="tp-btn tp-btn--filled tp-press-morph tp-ripple-host tp-wb-sim-btn">主操作 Filled</button>`,
    `<button type="button" class="tp-btn tp-btn--tonal tp-press-morph tp-ripple-host tp-wb-sim-btn">次操作 Tonal</button>`,
    `<button type="button" class="tp-btn tp-btn--outlined tp-press-morph tp-ripple-host tp-wb-sim-btn">描边 Outlined</button>`,
    `<button type="button" class="tp-btn tp-btn--text tp-press-morph tp-ripple-host tp-wb-sim-btn">文字 Text</button>`,
    `<button type="button" class="tp-btn tp-btn--destructive tp-press-morph tp-ripple-host tp-wb-sim-btn">危险操作</button>`,
    `<button type="button" class="tp-icon-btn tp-press-morph tp-ripple-host tp-wb-sim-btn" aria-label="图标操作">${renderIconSvg("sparkles", 18)}</button>`,
    `</div>`,
    `</div>`,
    `<div class="tp-card tp-tone--surface tp-wb-panel" data-wb-panel="forms">`,
    `<h3 class="tp-card-title">表单输入与校验状态（Forms）</h3>`,
    `<div class="tp-wb-row">`,
    `<label class="tp-wb-field"><span class="tp-wb-label">站点路由 / 关键词</span><input class="tp-wb-input" type="text" value="tonalis-press" aria-label="示例输入框" /><span class="tp-wb-helper">切换 Focus / Error / Success 查看描边、焦点环与提示文案同步变化</span></label>`,
    `<label class="tp-wb-field"><span class="tp-wb-label">容器表面密度</span><select class="tp-wb-input" aria-label="示例下拉框"><option>标准密度 (Standard)</option><option>紧凑模式 (Compact)</option><option>舒展阅读 (Relaxed)</option></select><span class="tp-wb-helper">控件最小高度 44px（触控友好）</span></label>`,
    `</div>`,
    `</div>`,
    `<div class="tp-card tp-tone--surface tp-wb-panel" data-wb-panel="nav">`,
    `<h3 class="tp-card-title">导航、面包屑与筛选（Navigation）</h3>`,
    `<nav class="tp-wb-breadcrumb" aria-label="示例面包屑"><span>首页</span><span>/</span><span>设计系统</span><span>/</span><strong>组件验收台</strong></nav>`,
    `<div class="tp-wb-row">`,
    `<span class="tp-feed-filter-chip tp-wb-sim-selectable" data-active="true">当前分类</span>`,
    `<span class="tp-feed-filter-chip tp-wb-sim-selectable">开源项目</span>`,
    `<span class="tp-feed-filter-chip tp-wb-sim-selectable">在线服务</span>`,
    `<span class="tp-chip tp-chip--secondary tp-mono">1 / 4 页</span>`,
    `</div>`,
    `</div>`,
    `<div class="tp-card tp-tone--surface tp-wb-panel" data-wb-panel="feedback">`,
    `<h3 class="tp-card-title">反馈横幅、骨架屏与进度（Feedback）</h3>`,
    `<div class="tp-wb-banner tp-wb-banner--info"><span>状态提示：内容已与边缘缓存同步完成。</span><span class="tp-chip tp-chip--surface tp-mono">INFO</span></div>`,
    `<div class="tp-wb-banner tp-wb-banner--error"><span>错误提示：请补充图片替代文本后再发布。</span><span class="tp-chip tp-chip--error tp-mono">ERROR</span></div>`,
    `<div class="tp-wb-progress" role="progressbar" aria-valuenow="68" aria-valuemin="0" aria-valuemax="100" aria-label="上传进度示例"><div class="tp-wb-progress-fill"></div></div>`,
    `<div class="tp-wb-skeleton-bar" aria-hidden="true"></div>`,
    `</div>`,
    `<div class="tp-card tp-tone--surface tp-wb-panel tp-wb-panel--full" data-wb-panel="tones">`,
    `<h3 class="tp-card-title">5 类语义容器色调矩阵 & 数据表（Tone Matrix）</h3>`,
    `<div class="tp-wb-tone-matrix">`,
    `<div class="tp-wb-tone-tile tp-tone--surface"><strong class="tp-mono">surface</strong><span>正文与通用容器基准面</span></div>`,
    `<div class="tp-wb-tone-tile tp-tone--primary"><strong class="tp-mono">primary</strong><span>单屏主视觉焦点与 Hero</span></div>`,
    `<div class="tp-wb-tone-tile tp-tone--secondary"><strong class="tp-mono">secondary</strong><span>辅助信息块与次级强调</span></div>`,
    `<div class="tp-wb-tone-tile tp-tone--tertiary"><strong class="tp-mono">tertiary</strong><span>发布卡片与点睛徽标</span></div>`,
    `<div class="tp-wb-tone-tile tp-tone--error"><strong class="tp-mono">error</strong><span>风险警告与阻断提示</span></div>`,
    `</div>`,
    `<div class="tp-table-container"><table class="tp-table"><thead><tr><th>角色 Token</th><th>适用场景</th><th>WCAG 2.2 基准</th><th>状态</th></tr></thead><tbody><tr><td class="tp-mono">on-surface</td><td>主正文与卡片标题</td><td class="tp-mono">≥ 4.5:1</td><td><span class="tp-chip tp-chip--primary">AA 必检</span></td></tr><tr><td class="tp-mono">on-surface-variant</td><td>辅助说明、日期、来源域名</td><td class="tp-mono">≥ 4.5:1</td><td><span class="tp-chip tp-chip--secondary">AA 必检</span></td></tr><tr><td class="tp-mono">outline / primary</td><td>控件边框、键盘焦点环</td><td class="tp-mono">≥ 3.0:1</td><td><span class="tp-chip tp-chip--tertiary">非文本 AA</span></td></tr></tbody></table></div>`,
    `</div>`,
    `</div>`,
    `</div>`,
    `</section>`,
  ].join("");
}
