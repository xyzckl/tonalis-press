/**
 * Edge SSR Renderer — Media Showcase (`media_showcase`)
 * Renders spotlight or grid gallery cards with concentric media mats,
 * screenshot / video cover (play badge + duration chip) / diagram kinds,
 * lightbox zoom triggers (`data-lightbox-src`), and optional action links.
 */
import { renderIconSvg } from "../icons";
import type { MediaShowcaseBlock, MediaShowcaseItem } from "../types";
import { escapeHtml, sanitizeUrl } from "../validation";
import { renderEmptyBlockState, resolveMaterialClass, resolveTone } from "./shared";

function renderPlayTriangleSvg(size = 18): string {
  return `<svg class="tp-svg-icon" width="${size}" height="${size}" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path fill="currentColor" d="M8.5 6.4c0-1.1 1.2-1.8 2.2-1.2l8.5 5.6c.9.6.9 1.8 0 2.4l-8.5 5.6c-1 .6-2.2-.1-2.2-1.2V6.4Z"/></svg>`;
}

function renderKindChip(kind: MediaShowcaseItem["kind"], tone: string): string {
  const chipTone = tone === "tertiary" ? "tp-chip--surface" : "tp-chip--secondary";
  switch (kind) {
    case "video_cover":
      return `<span class="tp-chip ${chipTone}">${renderPlayTriangleSvg(13)}<span>视频预览</span></span>`;
    case "diagram":
      return `<span class="tp-chip ${chipTone}">${renderIconSvg("layers", 13)}<span>结构示意</span></span>`;
    case "screenshot":
    default:
      return `<span class="tp-chip ${chipTone}">${renderIconSvg("image", 13)}<span>界面截图</span></span>`;
  }
}

function getAspectClass(aspect: MediaShowcaseItem["aspect"]): string {
  switch (aspect) {
    case "16/9":
      return "tp-showcase-stage--16-9";
    case "4/3":
      return "tp-showcase-stage--4-3";
    case "1/1":
      return "tp-showcase-stage--1-1";
    case "auto":
    default:
      return "tp-showcase-stage--auto";
  }
}

export function renderMediaShowcaseBlock(block: MediaShowcaseBlock): string {
  const visibleItems = (Array.isArray(block.items) ? block.items : []).filter(
    (item) => item && item.visible !== false,
  );
  const matClass = resolveMaterialClass(block.material);
  const tone = resolveTone(block.tone, "surface");

  if (visibleItems.length === 0) {
    return renderEmptyBlockState(
      "暂无媒体展示内容",
      "添加界面截图、视频封面或结构示意图后，这里会自动以清晰画幅展示。",
      { iconName: "image", material: block.material, tone },
    );
  }

  const layout: "spotlight" | "grid" = block.layout === "grid" ? "grid" : "spotlight";

  const cards = visibleItems
    .map((item, idx) => {
      const safeMediaUrl = sanitizeUrl(item.mediaUrl ?? "", true);
      const safeActionUrl = item.actionUrl ? sanitizeUrl(item.actionUrl, true) : "";
      const isExternalAction = Boolean(safeActionUrl && /^https?:\/\//i.test(safeActionUrl));
      const altText = (item.mediaAlt ?? "").trim() || (item.title ?? "").trim() || "媒体展示预览图";
      const durationText = (item.durationLabel ?? "").trim();
      const isLead = layout === "spotlight" && idx === 0 && visibleItems.length > 1;
      const aspectClass = getAspectClass(item.aspect);

      const mediaFrameHtml = safeMediaUrl
        ? [
            `<button type="button" class="tp-showcase-trigger tp-media-mat tp-press-morph tp-ripple-host" data-lightbox-src="${escapeHtml(safeMediaUrl)}" data-lightbox-alt="${escapeHtml(altText)}" data-haptic="tap" aria-label="放大查看：${escapeHtml(altText)}">`,
            `<span class="tp-media-stage tp-showcase-stage ${aspectClass}">`,
            `<img class="tp-showcase-img" src="${escapeHtml(safeMediaUrl)}" alt="${escapeHtml(altText)}" loading="lazy" decoding="async" />`,
            `</span>`,
            item.kind === "video_cover"
              ? `<span class="tp-showcase-play-badge" aria-hidden="true">${renderPlayTriangleSvg(22)}</span>`
              : "",
            item.kind === "video_cover" && durationText
              ? `<span class="tp-showcase-duration tp-mono">${escapeHtml(durationText)}</span>`
              : "",
            `<span class="tp-media-zoom-badge" aria-hidden="true">${renderIconSvg("zoom_in", 16)}</span>`,
            `</button>`,
          ].join("")
        : `<div class="tp-showcase-placeholder" role="img" aria-label="${escapeHtml(altText)}">${renderIconSvg("image", 24)}<span>暂未设置展示图片</span></div>`;

      const actionLinkHtml = safeActionUrl
        ? `<a class="tp-btn tp-btn--tonal tp-btn--sm tp-press-morph tp-ripple-host" data-haptic="tap" href="${escapeHtml(safeActionUrl)}"${isExternalAction ? ' target="_blank" rel="noopener noreferrer"' : ""}><span>${item.kind === "video_cover" ? "前往观看" : "查看详情"}</span>${renderIconSvg(isExternalAction ? "open_in_new" : "arrow_forward", 14, "tp-btn-icon")}</a>`
        : "";

      return [
        `<figure class="tp-showcase-card tp-tone--${tone} ${matClass} tp-glass-surface ${isLead ? "tp-showcase-card--lead" : ""}" data-stagger-item data-stagger-index="${idx}" data-sheen-host>`,
        mediaFrameHtml,
        `<figcaption class="tp-showcase-meta">`,
        `<div class="tp-showcase-meta-head">`,
        `<div class="tp-showcase-tags">`,
        renderKindChip(item.kind, tone),
        item.kind !== "video_cover" && durationText
          ? `<span class="tp-chip tp-chip--surface tp-mono">${escapeHtml(durationText)}</span>`
          : "",
        `</div>`,
        actionLinkHtml,
        `</div>`,
        item.title?.trim() ? `<h3 class="tp-card-title">${escapeHtml(item.title.trim())}</h3>` : "",
        item.caption?.trim() ? `<p class="tp-card-desc">${escapeHtml(item.caption.trim())}</p>` : "",
        `</figcaption>`,
        `</figure>`,
      ].join("");
    })
    .join("");

  return `<div class="tp-showcase-grid tp-showcase--${layout}">${cards}</div>`;
}
