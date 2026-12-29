/**
 * Edge SSR Renderer — Ordered Steps Flow (`steps_flow`)
 * Renders semantic <ol> step progression with numbered nodes, connecting rails,
 * duration chips, and horizontal / vertical layout options.
 */
import { renderIconSvg } from "../icons";
import type { StepsFlowBlock } from "../types";
import { escapeHtml } from "../validation";
import {
  renderBlockIcon,
  renderEmptyBlockState,
  resolveMaterialClass,
  resolveTone,
} from "./shared";

export function renderStepsFlowBlock(block: StepsFlowBlock): string {
  const visibleItems = (Array.isArray(block.items) ? block.items : []).filter(
    (item) => item && item.visible !== false,
  );
  const matClass = resolveMaterialClass(block.material);
  const blockTone = resolveTone(block.tone, "surface");

  if (visibleItems.length === 0) {
    return renderEmptyBlockState(
      "暂无流程步骤",
      "添加有序步骤后，访客可按编号顺序快速理解操作方法或服务阶段。",
      { iconName: "bolt", material: block.material, tone: blockTone },
    );
  }

  const layout: "horizontal" | "vertical" =
    block.layout === "vertical" ? "vertical" : "horizontal";

  const itemsHtml = visibleItems
    .map((item, idx) => {
      const itemTone = resolveTone(item.tone, blockTone);
      const stepNum = (item.stepNumber ?? "").trim() || String(idx + 1).padStart(2, "0");
      const duration = (item.durationHint ?? "").trim();
      const hasIcon = Boolean(item.iconName?.trim());

      return [
        `<li class="tp-step-item" data-stagger-item data-stagger-index="${idx}">`,
        `<div class="tp-step-rail" aria-hidden="true">`,
        `<span class="tp-step-node tp-mono">${escapeHtml(stepNum)}</span>`,
        `<span class="tp-step-connector"></span>`,
        `</div>`,
        `<div class="tp-step-card tp-tone--${itemTone} ${matClass} tp-glass-surface" data-sheen-host>`,
        `<div class="tp-step-card-head">`,
        `<div class="tp-step-title-group">`,
        hasIcon
          ? `<span class="tp-step-icon" aria-hidden="true">${renderBlockIcon(item.iconName, "bolt", 18)}</span>`
          : "",
        `<h3 class="tp-card-title">${escapeHtml(item.title || `第 ${idx + 1} 步`)}</h3>`,
        `</div>`,
        duration
          ? `<span class="tp-chip tp-chip--secondary tp-step-duration">${renderIconSvg("clock", 13)}<span>${escapeHtml(duration)}</span></span>`
          : "",
        `</div>`,
        item.description?.trim()
          ? `<p class="tp-card-desc">${escapeHtml(item.description.trim())}</p>`
          : "",
        `</div>`,
        `</li>`,
      ].join("");
    })
    .join("");

  return `<div class="tp-steps-shell tp-steps-shell--${layout}"><ol class="tp-steps-list tp-steps--${layout}">${itemsHtml}</ol></div>`;
}
