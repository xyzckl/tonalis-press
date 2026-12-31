/**
 * Edge SSR Renderer — Key Metrics Grid (`metrics_grid`)
 * Renders responsive 2/3/4-column stat cards with formatted value + unit,
 * accessible trend badge (icon + text, never color alone), and optional context note.
 */
import type { MetricItem, MetricsGridBlock } from "../types";
import { escapeHtml } from "../validation";
import { renderIconSvg } from "../icons";
import {
  renderBlockIcon,
  renderEmptyBlockState,
  resolveMaterialClass,
  resolveTone,
} from "./shared";

function renderTrendBadge(item: MetricItem): string {
  const trendText = (item.trend ?? "").trim();
  if (!trendText) return "";

  const dir =
    item.trendDirection === "up" || item.trendDirection === "down" || item.trendDirection === "flat"
      ? item.trendDirection
      : "flat";

  const srPrefix = dir === "up" ? "上升趋势：" : dir === "down" ? "下降趋势：" : "平稳趋势：";
  const iconSvg =
    dir === "up"
      ? renderIconSvg("arrow_up", 14, "tp-metric-trend-icon tp-metric-trend-icon--up")
      : dir === "down"
        ? renderIconSvg("arrow_down", 14, "tp-metric-trend-icon tp-metric-trend-icon--down")
        : renderIconSvg("arrow_forward", 14, "tp-metric-trend-icon tp-metric-trend-icon--flat");

  return [
    `<span class="tp-metric-trend tp-metric-trend--${dir}" aria-label="${escapeHtml(srPrefix + trendText)}">`,
    `<span class="tp-metric-trend-glyph" aria-hidden="true">${iconSvg}</span>`,
    `<span>${escapeHtml(trendText)}</span>`,
    `</span>`,
  ].join("");
}

export function renderMetricsGridBlock(block: MetricsGridBlock): string {
  const visibleItems = (Array.isArray(block.items) ? block.items : []).filter(
    (item) => item && item.visible !== false,
  );
  const matClass = resolveMaterialClass(block.material);

  if (visibleItems.length === 0) {
    return renderEmptyBlockState(
      "暂无可展示的数据指标",
      "在编辑区添加至少一条数据指标后，这里会自动展示数字卡片与变化趋势。",
      { iconName: "chart", material: block.material },
    );
  }

  const cols: 2 | 3 | 4 =
    block.columnsDesktop === 2 || block.columnsDesktop === 4 ? block.columnsDesktop : 3;

  const cards = visibleItems
    .map((item, idx) => {
      const tone = resolveTone(item.tone, "surface");
      const hasIcon = Boolean(item.iconName?.trim());
      const trendHtml = renderTrendBadge(item);
      const unitText = (item.unit ?? "").trim();
      const noteText = (item.note ?? "").trim();

      const headerRow =
        hasIcon || trendHtml
          ? [
              `<div class="tp-metric-head">`,
              hasIcon
                ? `<span class="tp-metric-icon" aria-hidden="true">${renderBlockIcon(item.iconName, "chart", 18)}</span>`
                : `<span></span>`,
              trendHtml,
              `</div>`,
            ].join("")
          : "";

      return [
        `<article class="tp-metric-card tp-tone--${tone} ${matClass} tp-glass-surface" data-stagger-item data-stagger-index="${idx}" data-sheen-host>`,
        headerRow,
        `<div class="tp-metric-value-row">`,
        `<span class="tp-metric-value tp-mono">${escapeHtml(item.value || "—")}</span>`,
        unitText ? `<span class="tp-metric-unit">${escapeHtml(unitText)}</span>` : "",
        `</div>`,
        `<h3 class="tp-metric-label">${escapeHtml(item.label || "未命名指标")}</h3>`,
        noteText ? `<p class="tp-metric-note">${escapeHtml(noteText)}</p>` : "",
        `</article>`,
      ].join("");
    })
    .join("");

  return `<div class="tp-metrics-grid tp-metrics-cols-${cols}">${cards}</div>`;
}
