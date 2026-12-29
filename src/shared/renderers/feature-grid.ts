/**
 * Edge SSR Renderer — Feature Grid (`feature_grid`)
 * Renders 2/3-column cards with morph-ready MD3 expressive polygon icon trays,
 * optional status badge, and clickable or static card variants.
 */
import { renderIconSvg } from "../icons";
import { getNeighborShape } from "../shapes";
import type { FeatureGridBlock } from "../types";
import { escapeHtml, extractDomain, sanitizeUrl } from "../validation";
import {
  renderBlockIcon,
  renderEmptyBlockState,
  renderPolygonSvg,
  resolveExpressiveShape,
  resolveMaterialClass,
  resolveTone,
} from "./shared";

export function renderFeatureGridBlock(block: FeatureGridBlock): string {
  const visibleItems = (Array.isArray(block.items) ? block.items : []).filter(
    (item) => item && item.visible !== false,
  );
  const matClass = resolveMaterialClass(block.material);

  if (visibleItems.length === 0) {
    return renderEmptyBlockState(
      "暂无功能亮点卡片",
      "添加产品优势或特色功能卡片后，这里会按整齐的多栏网格展示。",
      { iconName: "layers", material: block.material },
    );
  }

  const cols: 2 | 3 = block.columnsDesktop === 2 ? 2 : 3;

  const cards = visibleItems
    .map((item, idx) => {
      const tone = resolveTone(item.tone, "surface");
      const shape = resolveExpressiveShape(item.iconShape, "cookie-8");
      const neighbor = getNeighborShape(shape);
      const safeHref = item.href ? sanitizeUrl(item.href, true) : "";
      const isLink = Boolean(safeHref);
      const isExternal = Boolean(item.external || /^https?:\/\//i.test(safeHref));
      const tag = isLink ? "a" : "article";
      const hrefAttr = isLink ? ` href="${escapeHtml(safeHref)}"` : "";
      const relAttr = isLink && isExternal ? ' target="_blank" rel="noopener noreferrer"' : "";
      const interactiveClasses = isLink
        ? "tp-feature-card--link tp-press-morph tp-ripple-host"
        : "";
      const chipClass = tone === "tertiary" ? "tp-chip--surface" : "tp-chip--tertiary";
      const linkHint = isExternal ? extractDomain(safeHref) || "查看外部链接" : "了解详情";

      const footerHtml = isLink
        ? [
            `<div class="tp-feature-footer">`,
            `<span class="tp-feature-link-label">${escapeHtml(linkHint)}</span>`,
            `<span class="tp-bento-arrow" data-arrow-dir="${isExternal ? "external" : "internal"}" aria-hidden="true">${renderIconSvg(isExternal ? "open_in_new" : "arrow_forward", 16)}</span>`,
            `</div>`,
          ].join("")
        : "";

      return [
        `<${tag} class="tp-feature-card tp-tone--${tone} ${matClass} tp-glass-surface ${interactiveClasses}" data-stagger-item data-stagger-index="${idx}" data-sheen-host${isLink ? ' data-haptic="tap"' : ""}${hrefAttr}${relAttr}>`,
        `<div class="tp-feature-top">`,
        `<div class="tp-icon-tray tp-feature-tray" data-icon-tray data-poly-shape="${shape}" data-morph-target="${neighbor}">`,
        renderPolygonSvg(shape, { className: "tp-icon-tray-bg", morphTarget: neighbor }),
        `<div class="tp-icon-tray-fg">${renderBlockIcon(item.iconName, "sparkles", 22, "tp-icon-tray-svg")}</div>`,
        `</div>`,
        item.badge?.trim()
          ? `<span class="tp-chip ${chipClass}">${escapeHtml(item.badge.trim())}</span>`
          : "",
        `</div>`,
        `<div class="tp-feature-body">`,
        `<h3 class="tp-card-title">${escapeHtml(item.title || "未命名亮点")}</h3>`,
        item.description?.trim()
          ? `<p class="tp-card-desc">${escapeHtml(item.description.trim())}</p>`
          : "",
        `</div>`,
        footerHtml,
        `</${tag}>`,
      ].join("");
    })
    .join("");

  return `<div class="tp-feature-grid tp-feature-cols-${cols}">${cards}</div>`;
}
