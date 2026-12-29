/**
 * Edge SSR Renderer — Testimonials (`testimonials`)
 * Renders quote cards with decorative quote mark, accessible star rating with text,
 * expressive polygon avatar or monogram, author identity, and highlight pill.
 */
import { getShapeCssPolygon, getShapePath } from "../shapes";
import type { TestimonialsBlock } from "../types";
import { escapeHtml, sanitizeUrl } from "../validation";
import { renderEmptyBlockState, resolveMaterialClass, resolveTone } from "./shared";

function renderQuoteMarkSvg(): string {
  return `<svg class="tp-quote-mark" width="36" height="36" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path fill="currentColor" d="M9.6 7.2c-2.6 1.5-4.1 3.7-4.1 6.7 0 2.1 1.4 3.6 3.3 3.6 1.8 0 3.1-1.3 3.1-3 0-1.6-1.1-2.8-2.6-2.9.3-1.4 1.1-2.4 2.4-3.2L9.6 7.2Zm8.8 0c-2.6 1.5-4.1 3.7-4.1 6.7 0 2.1 1.4 3.6 3.3 3.6 1.8 0 3.1-1.3 3.1-3 0-1.6-1.1-2.8-2.6-2.9.3-1.4 1.1-2.4 2.4-3.2l-2.1-1.2Z"/></svg>`;
}

function renderStarSvg(filled: boolean): string {
  const cls = filled ? "tp-star tp-star--filled" : "tp-star tp-star--empty";
  return `<svg class="${cls}" width="16" height="16" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M12 3.6 14.5 8.8l5.7.8-4.1 4 1 5.7L12 16.6 6.9 19.3l1-5.7-4.1-4 5.7-.8L12 3.6Z" ${filled ? 'fill="currentColor"' : 'fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"'} /></svg>`;
}

function renderRating(rating: number | undefined): string {
  if (typeof rating !== "number" || !Number.isFinite(rating)) return "";
  const clamped = Math.max(1, Math.min(5, Math.round(rating)));
  const stars = Array.from({ length: 5 }, (_, i) => renderStarSvg(i < clamped)).join("");
  return [
    `<div class="tp-testimonial-rating" aria-label="${clamped} 星推荐">`,
    `<span class="tp-testimonial-stars" aria-hidden="true">${stars}</span>`,
    `<span class="tp-testimonial-rating-text">${clamped} 星推荐</span>`,
    `</div>`,
  ].join("");
}

export function renderTestimonialsBlock(block: TestimonialsBlock): string {
  const visibleItems = (Array.isArray(block.items) ? block.items : []).filter(
    (item) => item && item.visible !== false,
  );
  const matClass = resolveMaterialClass(block.material);

  if (visibleItems.length === 0) {
    return renderEmptyBlockState(
      "暂无用户评价",
      "添加来自用户、客户或社区成员的真实反馈后，这里将展示引语卡片与推荐星级。",
      { iconName: "lightbulb", material: block.material },
    );
  }

  const cols: 1 | 2 | 3 =
    block.columnsDesktop === 1 || block.columnsDesktop === 3 ? block.columnsDesktop : 2;
  const squircleClip = getShapeCssPolygon("squircle");
  const squirclePath = getShapePath("squircle");

  const cards = visibleItems
    .map((item, idx) => {
      const tone = resolveTone(item.tone, "surface");
      const safeAvatar = item.avatarUrl ? sanitizeUrl(item.avatarUrl, true) : "";
      const monogram = (item.avatarText?.trim() || item.authorName?.trim().slice(0, 2) || "评").toUpperCase();
      const ratingHtml = renderRating(item.rating);
      const highlightText = (item.highlight ?? "").trim();
      const roleOrgParts = [item.authorRole?.trim(), item.authorOrg?.trim()].filter(Boolean);
      const roleOrg = roleOrgParts.join(" · ");

      const avatarHtml = safeAvatar
        ? `<img class="tp-testimonial-avatar-img" src="${escapeHtml(safeAvatar)}" alt="${escapeHtml(`${item.authorName || "评价人"}的头像`)}" loading="lazy" decoding="async" style="clip-path:${squircleClip}" />`
        : [
            `<svg class="tp-testimonial-avatar-poly" viewBox="0 0 100 100" aria-hidden="true" focusable="false"><path d="${squirclePath}" /></svg>`,
            `<span class="tp-testimonial-avatar-text" aria-hidden="true">${escapeHtml(monogram)}</span>`,
          ].join("");

      const metaTop =
        ratingHtml || highlightText
          ? [
              `<div class="tp-testimonial-top">`,
              ratingHtml,
              highlightText
                ? `<span class="tp-chip ${tone === "tertiary" ? "tp-chip--surface" : "tp-chip--tertiary"}">${escapeHtml(highlightText)}</span>`
                : "",
              `</div>`,
            ].join("")
          : "";

      return [
        `<figure class="tp-testimonial-card tp-tone--${tone} ${matClass} tp-glass-surface" data-stagger-item data-stagger-index="${idx}" data-sheen-host>`,
        renderQuoteMarkSvg(),
        metaTop,
        `<blockquote class="tp-testimonial-quote"><p>${escapeHtml(item.quote || "")}</p></blockquote>`,
        `<figcaption class="tp-testimonial-author">`,
        `<div class="tp-testimonial-avatar">${avatarHtml}</div>`,
        `<div class="tp-testimonial-author-info">`,
        `<strong class="tp-testimonial-name">${escapeHtml(item.authorName || "匿名用户")}</strong>`,
        roleOrg ? `<span class="tp-testimonial-role">${escapeHtml(roleOrg)}</span>` : "",
        `</div>`,
        `</figcaption>`,
        `</figure>`,
      ].join("");
    })
    .join("");

  return `<div class="tp-testimonials-grid tp-testimonials-cols-${cols}">${cards}</div>`;
}
