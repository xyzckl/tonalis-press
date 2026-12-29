/**
 * Edge SSR Renderer — Comparison Table (`comparison_table`)
 * Renders an accessible horizontally scrollable specification matrix (`role="region"`, `tabindex="0"`),
 * highlighted recommended column, category group rows, semantic check/cross/partial/text cells
 * (always icon + text, never color alone), and optional footnote.
 */
import { renderIconSvg } from "../icons";
import type { ComparisonTableBlock } from "../types";
import { escapeHtml } from "../validation";
import { renderEmptyBlockState, resolveMaterialClass, resolveTone } from "./shared";

function renderComparisonCellValue(raw: string): string {
  const trimmed = raw.trim();
  const normalized = trimmed.toLowerCase();

  if (
    normalized === "yes" ||
    normalized === "true" ||
    trimmed === "支持" ||
    trimmed === "✓" ||
    trimmed === "✔"
  ) {
    return `<span class="tp-cmp-badge tp-cmp-badge--yes">${renderIconSvg("check_circle", 16)}<span>支持</span></span>`;
  }

  if (
    normalized === "no" ||
    normalized === "false" ||
    trimmed === "不支持" ||
    trimmed === "✗" ||
    trimmed === "✘" ||
    trimmed === "×" ||
    trimmed === "-"
  ) {
    return `<span class="tp-cmp-badge tp-cmp-badge--no">${renderIconSvg("close", 15)}<span>不支持</span></span>`;
  }

  if (normalized === "partial" || trimmed === "部分支持") {
    return `<span class="tp-cmp-badge tp-cmp-badge--partial">${renderIconSvg("info", 15)}<span>部分支持</span></span>`;
  }

  return `<span class="tp-cmp-cell-text">${escapeHtml(trimmed || "—")}</span>`;
}

export function renderComparisonTableBlock(block: ComparisonTableBlock): string {
  const columns = (Array.isArray(block.columns) ? block.columns : []).map((col) =>
    typeof col === "string" ? col.trim() : "",
  );
  const visibleRows = (Array.isArray(block.rows) ? block.rows : []).filter(
    (row) => row && row.visible !== false,
  );
  const tone = resolveTone(block.tone, "surface");
  const matClass = resolveMaterialClass(block.material);

  if (columns.length === 0 || visibleRows.length === 0) {
    return renderEmptyBlockState(
      "暂无规格对比内容",
      "设置对比列标题并添加指标行后，这里会生成清晰可滚动的规格参数对比表。",
      { iconName: "columns", material: block.material, tone },
    );
  }

  const highlightIdx =
    typeof block.highlightColumnIndex === "number" &&
    Number.isInteger(block.highlightColumnIndex) &&
    block.highlightColumnIndex >= 0 &&
    block.highlightColumnIndex < columns.length
      ? block.highlightColumnIndex
      : -1;

  const headerCells = columns
    .map((col, idx) => {
      const isHighlight = idx === highlightIdx;
      const colLabel = col || `方案 ${idx + 1}`;
      return [
        `<th scope="col" class="tp-cmp-col-head ${isHighlight ? "tp-cmp-col--highlight" : ""}">`,
        `<div class="tp-cmp-col-head-inner">`,
        `<span>${escapeHtml(colLabel)}</span>`,
        isHighlight ? `<span class="tp-chip tp-chip--primary tp-cmp-rec-chip">推荐</span>` : "",
        `</div>`,
        `</th>`,
      ].join("");
    })
    .join("");

  let lastCategory = "";
  const bodyRows: string[] = [];

  for (const row of visibleRows) {
    const cat = (row.category ?? "").trim();
    if (cat && cat !== lastCategory) {
      lastCategory = cat;
      bodyRows.push(
        `<tr class="tp-cmp-group-row"><th scope="colgroup" colspan="${columns.length + 1}">${escapeHtml(cat)}</th></tr>`,
      );
    }

    const rowValues = Array.isArray(row.values) ? row.values : [];
    const valueCells = columns
      .map((_, colIdx) => {
        const val = typeof rowValues[colIdx] === "string" ? rowValues[colIdx]! : "";
        const isHighlight = colIdx === highlightIdx;
        return `<td class="tp-cmp-cell ${isHighlight ? "tp-cmp-col--highlight" : ""}">${renderComparisonCellValue(val)}</td>`;
      })
      .join("");

    const featureTitle = (row.feature ?? "").trim() || "未命名指标";
    const rowNote = (row.note ?? "").trim();

    bodyRows.push(
      [
        `<tr class="tp-cmp-row">`,
        `<th scope="row" class="tp-cmp-feature-cell">`,
        `<span class="tp-cmp-feature-name">${escapeHtml(featureTitle)}</span>`,
        rowNote ? `<span class="tp-cmp-feature-note">${escapeHtml(rowNote)}</span>` : "",
        `</th>`,
        valueCells,
        `</tr>`,
      ].join(""),
    );
  }

  const regionLabel = (block.sectionTitle ?? "").trim() || "规格参数对比表";
  const footnote = (block.footnote ?? "").trim();

  return [
    `<div class="tp-card tp-cmp-card tp-tone--${tone} ${matClass} tp-glass-surface" data-stagger-item>`,
    `<div class="tp-cmp-scroll" role="region" aria-label="${escapeHtml(regionLabel)}" tabindex="0">`,
    `<table class="tp-cmp-table">`,
    `<thead><tr><th scope="col" class="tp-cmp-feature-col">对比项目</th>${headerCells}</tr></thead>`,
    `<tbody>${bodyRows.join("")}</tbody>`,
    `</table>`,
    `</div>`,
    footnote
      ? `<p class="tp-cmp-footnote">${renderIconSvg("info", 15)}<span>${escapeHtml(footnote)}</span></p>`
      : "",
    `</div>`,
  ].join("");
}
