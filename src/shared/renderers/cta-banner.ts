/**
 * Edge SSR Renderer — Call-to-Action Banner (`cta_banner`)
 * Renders left or center aligned focused banner with icon badge, eyebrow,
 * display headline, concise description, and primary + secondary action buttons.
 */
import { isIconName } from "../icons";
import { getShapePath } from "../shapes";
import type { CtaBannerBlock } from "../types";
import { escapeHtml } from "../validation";
import {
  renderActionBtn,
  renderBlockIcon,
  renderEmptyBlockState,
  resolveMaterialClass,
  resolveTone,
} from "./shared";

export function renderCtaBannerBlock(block: CtaBannerBlock): string {
  const title = (block.title ?? "").trim();
  const description = (block.description ?? "").trim();
  const eyebrow = (block.eyebrow ?? "").trim();
  const tone = resolveTone(block.tone, "primary");
  const matClass = resolveMaterialClass(block.material);
  const align: "left" | "center" = block.align === "left" ? "left" : "center";

  const primaryHtml = renderActionBtn(block.primaryCta, {
    iconOverride: !block.primaryCta?.external ? "arrow_forward" : undefined,
  });
  const secondaryHtml = renderActionBtn(block.secondaryCta);

  if (!title && !description && !primaryHtml && !secondaryHtml) {
    return renderEmptyBlockState(
      "行动引导横幅尚未填写内容",
      "请补充主标题、简短说明与主要按钮链接，方便访客直接采取下一步操作。",
      { iconName: "rocket", material: block.material, tone },
    );
  }

  const iconHtml =
    block.iconName && isIconName(block.iconName)
      ? `<span class="tp-cta-banner-icon" aria-hidden="true">${renderBlockIcon(block.iconName, "rocket", 24)}</span>`
      : "";

  const watermark = `<svg class="tp-cta-banner-watermark" viewBox="0 0 100 100" aria-hidden="true" focusable="false"><path d="${getShapePath("soft-burst")}" /></svg>`;

  const actionsHtml =
    primaryHtml || secondaryHtml
      ? `<div class="tp-cta-banner-actions">${primaryHtml}${secondaryHtml}</div>`
      : "";

  return [
    `<div class="tp-card tp-cta-banner tp-cta-banner--${align} tp-tone--${tone} ${matClass} tp-glass-surface" data-stagger-item data-sheen-host>`,
    watermark,
    `<div class="tp-cta-banner-inner">`,
    `<div class="tp-cta-banner-main">`,
    iconHtml,
    `<div class="tp-cta-banner-copy">`,
    eyebrow
      ? `<span class="tp-eyebrow"><span class="tp-eyebrow-dot" aria-hidden="true"></span>${escapeHtml(eyebrow)}</span>`
      : "",
    title ? `<h2 class="tp-cta-banner-title">${escapeHtml(title)}</h2>` : "",
    description ? `<p class="tp-cta-banner-desc">${escapeHtml(description)}</p>` : "",
    `</div>`,
    `</div>`,
    actionsHtml,
    `</div>`,
    `</div>`,
  ].join("");
}
