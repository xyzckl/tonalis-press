/**
 * Edge SSR renderer for all 10 Tonalis Press Material Design 3 content container presets.
 * Strict HTML escaping, strict URL sanitization, Section-First Vertical Stack,
 * 70/25/5 color blocking, 80/20 squircle-vs-polygon balance, concentric corners,
 * and zero-JS baseline semantic HTML with data-* progressive enhancement hooks.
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
  ReleaseCardBlock,
  SplitFeatureBlock,
} from "./types";
import { EXPRESSIVE_SHAPES, SHAPE_LABELS, getNeighborShape, getShapePath } from "./shapes";
import { highlightCodeSafe, renderMarkdownContainerized } from "./markdown";
import { escapeHtml, extractDomain, sanitizeUrl } from "./validation";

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

function renderActionButton(action: CtaAction): string {
  const href = sanitizeUrl(action.href, true);
  if (!href) return "";
  const style = action.style ?? "filled";
  const isExternal = Boolean(action.external || /^https?:\/\//i.test(href));
  const relAttr = isExternal ? ' target="_blank" rel="noopener noreferrer"' : "";
  return `<a class="tp-btn tp-btn--${style} tp-press-morph tp-ripple-host" data-haptic="tap" href="${escapeHtml(href)}"${relAttr}>${escapeHtml(action.label)}</a>`;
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
    ? `<img class="tp-hero-avatar-img" src="${escapeHtml(safeAvatar)}" alt="${escapeHtml(block.title)}" style="clip-path:url(#tp-clip-${block.avatarShape})" />`
    : `<span class="tp-hero-avatar-text">${escapeHtml(block.avatarText || block.title.slice(0, 2).toUpperCase())}</span>`;

  const actionsHtml = block.actions
    .map(renderActionButton)
    .filter(Boolean)
    .join("");

  return [
    `<div class="tp-card tp-card--hero tp-tone--${block.tone} tp-glass-surface" data-stagger-item>`,
    `<div class="tp-hero-layout">`,
    `<div class="tp-hero-avatar-wrap" data-hero-polygon-host data-poly-shape="${block.avatarShape}" data-morph-target="${neighbor}">`,
    renderPolygonBadgeSvg(block.avatarShape, {
      className: "tp-hero-poly-bg",
      morphTarget: neighbor,
      ambientRotate: true,
    }),
    `<div class="tp-hero-avatar-foreground">${avatarInner}</div>`,
    `</div>`,
    `<div class="tp-hero-content">`,
    block.eyebrow ? `<span class="tp-eyebrow">${escapeHtml(block.eyebrow)}</span>` : "",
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

      const iconInner = item.iconUrl
        ? `<img class="tp-icon-tray-img" src="${escapeHtml(sanitizeUrl(item.iconUrl, true))}" alt="" loading="lazy" />`
        : `<span class="tp-icon-tray-glyph" aria-hidden="true">${escapeHtml(item.iconText || "✦")}</span>`;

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
        item.badge ? `<span class="tp-chip tp-chip--tertiary">${escapeHtml(item.badge)}</span>` : "",
        `</div>`,
        `<div class="tp-bento-body">`,
        `<h3 class="tp-card-title">${escapeHtml(item.title)}</h3>`,
        `<p class="tp-card-desc">${escapeHtml(item.description)}</p>`,
        `</div>`,
        `<div class="tp-bento-footer">`,
        `<span class="tp-bento-arrow" aria-hidden="true">${isExternal ? "↗" : "→"}</span>`,
        `</div>`,
        `</div>`,
        `</${tag}>`,
      ].join("");
    })
    .join("");

  return `<div class="tp-bento-grid tp-cols-${cols} ${tailClass}">${cards}</div>`;
}

function renderMarkdownBlock(block: MarkdownBlock): string {
  const { html, toc } = renderMarkdownContainerized(block.content);
  const hasToc = block.showToc && toc.length > 0;

  const tocLinks = toc
    .map(
      (h) =>
        `<li class="tp-toc-item tp-toc-level-${h.level}"><a class="tp-toc-link" href="#${escapeHtml(h.id)}">${escapeHtml(h.text)}</a></li>`,
    )
    .join("");

  const mobileToc = hasToc
    ? [
        `<div class="tp-toc-mobile" data-accordion-item>`,
        `<button type="button" class="tp-toc-mobile-trigger tp-press-morph tp-ripple-host" data-accordion-trigger data-haptic="tap" aria-expanded="false">`,
        `<span>文章目录 (${toc.length})</span>`,
        `<span class="tp-accordion-chevron" aria-hidden="true">▾</span>`,
        `</button>`,
        `<div class="tp-accordion-panel" data-accordion-panel>`,
        `<div class="tp-accordion-content"><ul class="tp-toc-list">${tocLinks}</ul></div>`,
        `</div>`,
        `</div>`,
      ].join("")
    : "";

  const desktopToc = hasToc
    ? `<aside class="tp-toc-aside" aria-label="文章目录"><div class="tp-toc-card"><p class="tp-toc-title">目录导航</p><ul class="tp-toc-list">${tocLinks}</ul></div></aside>`
    : "";

  return [
    `<div class="tp-article-shell ${hasToc ? "tp-article-shell--with-toc" : ""}">`,
    `<article class="tp-card tp-card--markdown tp-tone--surface tp-glass-surface" data-stagger-item>`,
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
        `<span class="tp-bento-arrow" aria-hidden="true">↗</span>`,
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
      const vtName = `gal-${block.id}-${item.id}`.replace(/[^a-zA-Z0-9_-]/g, "");
      const aspectClass = item.aspect && item.aspect !== "auto" ? `tp-aspect--${item.aspect.replace("/", "-")}` : "";
      const isPolygon = item.shape && item.shape !== "concentric";
      const clipStyle = isPolygon ? `clip-path:url(#tp-clip-${item.shape});` : "";

      return [
        `<figure class="tp-gallery-card" data-stagger-item data-stagger-index="${idx}">`,
        `<button type="button" class="tp-gallery-trigger tp-press-morph tp-ripple-host ${aspectClass}" data-lightbox-src="${escapeHtml(safeSrc)}" data-lightbox-alt="${escapeHtml(item.alt)}" data-vt-name="${vtName}" data-haptic="tap" aria-label="放大查看：${escapeHtml(item.alt)}">`,
        `<img class="tp-gallery-img ${isPolygon ? "tp-gallery-img--poly" : ""}" src="${escapeHtml(safeSrc)}" alt="${escapeHtml(item.alt)}" loading="lazy" decoding="async" style="${clipStyle}view-transition-name:${vtName}" />`,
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
    .map((h) => `<li>${escapeHtml(h)}</li>`)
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
    block.releaseDate ? `<span class="tp-chip tp-chip--secondary tp-mono">${escapeHtml(block.releaseDate)}</span>` : "",
    `<h3 class="tp-headline-title">${escapeHtml(block.title)}</h3>`,
    `<p class="tp-card-desc">${escapeHtml(block.summary)}</p>`,
    `</div>`,
    `</div>`,
    highlights ? `<ul class="tp-release-highlights">${highlights}</ul>` : "",
    block.checksum
      ? [
          `<div class="tp-checksum-row">`,
          `<span class="tp-chip tp-chip--secondary tp-mono">${escapeHtml(block.checksumLabel || "SHA-256")}</span>`,
          `<code class="tp-checksum-val tp-mono">${escapeHtml(block.checksum)}</code>`,
          `<button type="button" class="tp-btn tp-btn--tonal tp-btn--sm tp-press-morph tp-ripple-host" data-copy-code="${escapeHtml(block.checksum)}" data-haptic="tap">复制校验值</button>`,
          `</div>`,
        ].join("")
      : "",
    `<div class="tp-release-actions">`,
    block.primaryCta ? renderActionButton(block.primaryCta) : "",
    block.secondaryCta ? renderActionButton(block.secondaryCta) : "",
    `</div>`,
    `</div>`,
  ].join("");
}

function renderCodeCardBlock(block: CodeCardBlock): string {
  const highlighted = highlightCodeSafe(block.code, block.language);
  return [
    `<div class="tp-card tp-card--code tp-tone--surface" data-stagger-item>`,
    `<div class="tp-code-container tp-code-container--standalone">`,
    `<div class="tp-code-header">`,
    `<div class="tp-code-header-left">`,
    block.title ? `<span class="tp-code-title">${escapeHtml(block.title)}</span>` : "",
    `<span class="tp-chip tp-chip--secondary tp-mono">${escapeHtml(block.language || "text")}</span>`,
    `</div>`,
    `<button type="button" class="tp-btn tp-btn--tonal tp-btn--sm tp-press-morph tp-ripple-host" data-copy-code="${escapeHtml(block.code)}" data-haptic="tap">一键复制</button>`,
    `</div>`,
    `<div class="tp-code-scroll"><pre class="tp-code-pre"><code class="tp-mono">${highlighted}</code></pre></div>`,
    `</div>`,
    block.caption ? `<p class="tp-code-caption">${escapeHtml(block.caption)}</p>` : "",
    `</div>`,
  ].join("");
}

function renderChangelogBlock(block: ChangelogBlock): string {
  const visibleItems = block.items.filter((i) => i.visible !== false);
  if (visibleItems.length === 0) return "";

  const entries = visibleItems
    .map((item, idx) => {
      return [
        `<li class="tp-timeline-item" data-stagger-item data-stagger-index="${idx}">`,
        `<div class="tp-timeline-rail" aria-hidden="true"><span class="tp-timeline-dot tp-dot--${item.level}"></span></div>`,
        `<div class="tp-timeline-card tp-tone--${item.level}">`,
        `<div class="tp-timeline-meta">`,
        `<time class="tp-timeline-date tp-mono">${escapeHtml(item.date)}</time>`,
        item.badge ? `<span class="tp-chip tp-chip--${item.level}">${escapeHtml(item.badge)}</span>` : "",
        `</div>`,
        `<h3 class="tp-card-title">${escapeHtml(item.title)}</h3>`,
        `<p class="tp-card-desc">${escapeHtml(item.summary)}</p>`,
        `</div>`,
        `</li>`,
      ].join("");
    })
    .join("");

  return `<ol class="tp-timeline">${entries}</ol>`;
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
        `<span class="tp-accordion-chevron" aria-hidden="true">▾</span>`,
        `</button>`,
        `<div class="tp-accordion-panel" data-accordion-panel>`,
        `<div class="tp-accordion-content"><p class="tp-faq-answer">${escapeHtml(item.answer)}</p></div>`,
        `</div>`,
        `</div>`,
      ].join("");
    })
    .join("");

  return `<div class="tp-faq-list">${rows}</div>`;
}

function renderSplitFeatureBlock(block: SplitFeatureBlock): string {
  const safeUrl = sanitizeUrl(block.mediaUrl, true);
  const vtName = `split-${block.id}`.replace(/[^a-zA-Z0-9_-]/g, "");
  const isPoly = block.mediaShape && block.mediaShape !== "concentric";
  const clipStyle = isPoly ? `clip-path:url(#tp-clip-${block.mediaShape});` : "";
  const reverseClass = block.mediaPosition === "right" ? "tp-split--media-right" : "";

  const bullets = block.bullets
    .filter((b) => b.trim().length > 0)
    .map((b) => `<li>${escapeHtml(b)}</li>`)
    .join("");

  return [
    `<div class="tp-card tp-card--split tp-tone--${block.tone} tp-glass-surface ${reverseClass}" data-stagger-item>`,
    `<div class="tp-split-media-col">`,
    safeUrl
      ? `<button type="button" class="tp-split-media-btn tp-press-morph tp-ripple-host" data-lightbox-src="${escapeHtml(safeUrl)}" data-lightbox-alt="${escapeHtml(block.mediaAlt)}" data-vt-name="${vtName}" data-haptic="tap" aria-label="放大查看：${escapeHtml(block.mediaAlt)}"><img class="tp-split-img" src="${escapeHtml(safeUrl)}" alt="${escapeHtml(block.mediaAlt)}" loading="lazy" decoding="async" style="${clipStyle}view-transition-name:${vtName}" /></button>`
      : `<div class="tp-split-placeholder">MD3 MEDIA</div>`,
    `</div>`,
    `<div class="tp-split-text-col">`,
    block.eyebrow ? `<span class="tp-eyebrow">${escapeHtml(block.eyebrow)}</span>` : "",
    `<h3 class="tp-headline-title">${escapeHtml(block.title)}</h3>`,
    `<p class="tp-card-desc">${escapeHtml(block.description)}</p>`,
    bullets ? `<ul class="tp-split-bullets">${bullets}</ul>` : "",
    block.cta ? `<div class="tp-split-cta">${renderActionButton(block.cta)}</div>` : "",
    `</div>`,
    `</div>`,
  ].join("");
}

export function renderBlock(block: PageBlock): string {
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
      inner = renderMarkdownBlock(block);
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
  }

  if (!inner) return "";

  const width = block.width ?? "standard";
  const safeId = block.id.replace(/[^a-zA-Z0-9_-]/g, "");
  return `<section id="${escapeHtml(safeId)}" class="tp-section tp-section--${width}" data-block-type="${block.type}">${renderSectionHeader(block)}${inner}</section>`;
}

export function renderPageBlocks(blocks: readonly PageBlock[]): string {
  return blocks.map(renderBlock).filter(Boolean).join("\n");
}

/**
 * Renders the Expressive Motion & Shape Laboratory section exclusively for /design-preview.
 * Public visitor pages NEVER render these developer preview sliders/pickers.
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
    `<h2 class="tp-section-title">0. Expressive 动效物理实验室（仅 /design-preview 可见）</h2>`,
    `<p class="tp-section-sub">体验 Android 16 连续形变加载器、7 款钝角多边形库、可打断 MD3 Switch 与分段滑块，以及实时 Monet 算法切换</p>`,
    `</header>`,
    `<div class="tp-lab-grid">`,
    `<div class="tp-card tp-tone--surface tp-lab-panel">`,
    `<h3 class="tp-card-title">Android 16 钝角形变加载器</h3>`,
    `<p class="tp-card-desc">在四叶软星 → 八瓣饼干 → 十二瓣钝角 → 圆角菱形间连续旋转并执行弹性路径插值。</p>`,
    `<div class="tp-loader-stage">`,
    `<div class="tp-expressive-loader" data-expressive-loader role="status" aria-label="Expressive Loading">`,
    `<svg class="tp-loader-svg" viewBox="0 0 100 100"><path class="tp-loader-path" d="${getShapePath("soft-burst")}" /></svg>`,
    `</div>`,
    `</div>`,
    `</div>`,
    `<div class="tp-card tp-tone--surface tp-lab-panel">`,
    `<h3 class="tp-card-title">可打断控件微动效</h3>`,
    `<p class="tp-card-desc">快速连续点击 Switch 与分段按钮，观察横向弹性拉伸与速度继承无缝转向。</p>`,
    `<div class="tp-lab-controls-stack">`,
    `<label class="tp-switch-row">`,
    `<span>MD3 Expressive Switch</span>`,
    `<button type="button" role="switch" aria-checked="true" class="tp-md3-switch" data-md3-switch data-haptic="switch"><span class="tp-md3-switch-track"><span class="tp-md3-switch-thumb"><span class="tp-md3-switch-icon" aria-hidden="true">✓</span></span></span></button>`,
    `</label>`,
    `<div class="tp-segmented" role="radiogroup" aria-label="Monet 算法预览" data-segmented-control data-preview-variant-picker>`,
    `<div class="tp-segmented-indicator" data-segmented-indicator aria-hidden="true"></div>`,
    `<button type="button" class="tp-segmented-btn" role="radio" aria-checked="true" data-value="expressive" data-haptic="tap">Expressive</button>`,
    `<button type="button" class="tp-segmented-btn" role="radio" aria-checked="false" data-value="tonal_spot" data-haptic="tap">Tonal Spot</button>`,
    `<button type="button" class="tp-segmented-btn" role="radio" aria-checked="false" data-value="vibrant" data-haptic="tap">Vibrant</button>`,
    `<button type="button" class="tp-segmented-btn" role="radio" aria-checked="false" data-value="fidelity" data-haptic="tap">Fidelity</button>`,
    `</div>`,
    `<div class="tp-seed-swatches" data-preview-seed-picker aria-label="候选种子色测试">`,
    `<button type="button" class="tp-seed-dot" data-seed="#4f639a" style="background-color:hsl(224 32% 46%)" aria-label="Seed Indigo" data-haptic="tap"></button>`,
    `<button type="button" class="tp-seed-dot" data-seed="#2e6b52" style="background-color:hsl(155 40% 30%)" aria-label="Seed Forest" data-haptic="tap"></button>`,
    `<button type="button" class="tp-seed-dot" data-seed="#9a4528" style="background-color:hsl(15 59% 38%)" aria-label="Seed Terracotta" data-haptic="tap"></button>`,
    `<button type="button" class="tp-seed-dot" data-seed="#8b4172" style="background-color:hsl(320 36% 40%)" aria-label="Seed Plum" data-haptic="tap"></button>`,
    `</div>`,
    `</div>`,
    `</div>`,
    `</div>`,
    `<div class="tp-lab-shapes-row">${shapeCards}</div>`,
    `</section>`,
  ].join("");
}
