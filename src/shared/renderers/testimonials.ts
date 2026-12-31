/**
 * Edge SSR Renderer — Testimonials (`testimonials`)
 * Renders quote cards with decorative quote mark, accessible star rating with text,
 * expressive polygon avatar or monogram, author identity, and highlight pill.
 */
import { renderIconSvg } from "../icons";
import { getShapeCssPolygon, getShapePath } from "../shapes";
import type { TestimonialsBlock } from "../types";
import { escapeHtml, sanitizeUrl } from "../validation";
import { renderEmptyBlockState, resolveMaterialClass, resolveTone } from "./shared";

function renderQuoteMarkSvg(): string {
  return renderIconSvg("quote", 36, "tp-quote-mark");
}

function renderStarSvg(filled: boolean): string {
  if (!filled) {
    return renderIconSvg("star", 16, "tp-star tp-star--empty");
  }
  return `<svg class="tp-star tp-star--filled" width="16" height="16" viewBox="0 0 24 24" aria-hidden="true" focusable="false" data-icon-name="star" data-icon-motion="pop"><path d="m12 3.8 2.5 5.1 5.6.8-4.1 4 1 5.6L12 16.6l-5 2.7 1-5.6-4.1-4 5.6-.8L12 3.8Z" fill="currentColor" stroke="currentColor" stroke-width="1.2" stroke-linejoin="round"/></svg>`;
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
