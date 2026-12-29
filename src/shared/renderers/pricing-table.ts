/**
 * Edge SSR Renderer — Pricing Table (`pricing_table`)
 * Renders interactive monthly/yearly billing toggle (`data-pricing-block`, `data-billing-toggle`,
 * `data-price-monthly`, `data-price-yearly`), savings pill, highlighted recommended plan card,
 * check-circle feature list, and plan CTA button.
 */
import { renderIconSvg } from "../icons";
import type { PricingTableBlock } from "../types";
import { escapeHtml } from "../validation";
import {
  renderActionBtn,
  renderEmptyBlockState,
  resolveMaterialClass,
  resolveTone,
} from "./shared";

export function renderPricingTableBlock(block: PricingTableBlock): string {
  const visiblePlans = (Array.isArray(block.plans) ? block.plans : []).filter(
    (plan) => plan && plan.visible !== false,
  );
  const matClass = resolveMaterialClass(block.material);

  if (visiblePlans.length === 0) {
    return renderEmptyBlockState(
      "暂无可展示的套餐方案",
      "添加至少一个方案后，这里将展示价格对比、权益清单和行动按钮。",
      { iconName: "tag", material: block.material },
    );
  }

  const cols: 2 | 3 = block.columnsDesktop === 2 ? 2 : 3;
  const monthlyLabel = (block.monthlyLabel ?? "").trim() || "按月付费";
  const yearlyLabel = (block.yearlyLabel ?? "").trim() || "按年付费";
  const savingsNote = (block.yearlySavingsNote ?? "").trim();

  const toggleBar = block.enableBillingToggle
    ? [
        `<div class="tp-pricing-toggle-bar">`,
        `<div class="tp-pricing-toggle" role="group" aria-label="计费周期切换" data-billing-toggle>`,
        `<button type="button" class="tp-pricing-cycle-btn tp-press-morph tp-ripple-host" data-cycle="monthly" data-active="true" aria-pressed="true" data-haptic="tap">${escapeHtml(monthlyLabel)}</button>`,
        `<button type="button" class="tp-pricing-cycle-btn tp-press-morph tp-ripple-host" data-cycle="yearly" data-active="false" aria-pressed="false" data-haptic="tap">`,
        `<span>${escapeHtml(yearlyLabel)}</span>`,
        savingsNote ? `<span class="tp-pricing-savings-pill">${escapeHtml(savingsNote)}</span>` : "",
        `</button>`,
        `</div>`,
        `</div>`,
      ].join("")
    : "";

  const planCards = visiblePlans
    .map((plan, idx) => {
      const tone = resolveTone(plan.tone, plan.highlighted ? "primary" : "surface");
      const highlighted = Boolean(plan.highlighted);
      const badgeText = (plan.badge ?? "").trim() || (highlighted ? "推荐方案" : "");
      const monthlyPrice = (plan.priceMonthly ?? "").trim() || "—";
      const yearlyPrice = (plan.priceYearly ?? "").trim() || monthlyPrice;
      const periodText = (plan.periodLabel ?? "").trim();
      const features = (Array.isArray(plan.features) ? plan.features : []).filter(
        (f) => typeof f === "string" && f.trim().length > 0,
      );

      const featureListHtml =
        features.length > 0
          ? `<ul class="tp-check-list tp-pricing-features">${features
              .map(
                (feat) =>
                  `<li class="tp-check-item"><span class="tp-check-bullet" aria-hidden="true">${renderIconSvg("check_circle", 17)}</span><span>${escapeHtml(feat.trim())}</span></li>`,
              )
              .join("")}</ul>`
          : "";

      const ctaHtml = plan.cta
        ? `<div class="tp-pricing-cta-wrap">${renderActionBtn(plan.cta, {
            iconOverride: !plan.cta.external ? "arrow_forward" : undefined,
            className: "tp-pricing-cta",
          })}</div>`
        : "";

      const chipTone = tone === "primary" ? "tp-chip--surface" : "tp-chip--primary";

      return [
        `<article class="tp-pricing-card tp-tone--${tone} ${matClass} tp-glass-surface ${highlighted ? "tp-pricing-card--highlighted" : ""}" data-stagger-item data-stagger-index="${idx}" data-sheen-host>`,
        `<div class="tp-pricing-head">`,
        `<h3 class="tp-pricing-name">${escapeHtml(plan.name || `方案 ${idx + 1}`)}</h3>`,
        badgeText ? `<span class="tp-chip ${chipTone}">${escapeHtml(badgeText)}</span>` : "",
        `</div>`,
        `<div class="tp-pricing-price-row">`,
        `<span class="tp-pricing-amount tp-mono" data-price-display data-price-monthly="${escapeHtml(monthlyPrice)}" data-price-yearly="${escapeHtml(yearlyPrice)}">${escapeHtml(monthlyPrice)}</span>`,
        periodText ? `<span class="tp-pricing-period">${escapeHtml(periodText)}</span>` : "",
        `</div>`,
        plan.description?.trim()
          ? `<p class="tp-card-desc tp-pricing-desc">${escapeHtml(plan.description.trim())}</p>`
          : "",
        featureListHtml,
        ctaHtml,
        `</article>`,
      ].join("");
    })
    .join("");

  return [
    `<div class="tp-pricing-block" data-pricing-block data-billing-cycle="monthly">`,
    toggleBar,
    `<div class="tp-pricing-grid tp-pricing-cols-${cols}">${planCards}</div>`,
    `</div>`,
  ].join("");
}
