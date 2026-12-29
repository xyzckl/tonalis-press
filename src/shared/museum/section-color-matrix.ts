/**
 * Tonalis Press — Museum Section 9: 5 Interface Color Roles, Harmonized Status Colors
 * & Live 20-Point Readability Audit Report
 */
import {
  AUDIT_CATEGORY_META,
  COLOR_ROLE_DOCS,
  ensureExtendedTokens,
  generateExtendedMd3Tokens,
  runFullReadabilityAudit,
  summarizeAuditCoverage,
  type AuditCategory,
  type ReadabilityAuditItem,
} from "../color";
import { MUSEUM_TONE_ITEMS } from "../copy/museum-copy";
import { renderIconSvg, type IconName } from "../icons";
import type { Md3TokenMap } from "../monet";
import { escapeHtml } from "../validation";
import { getMuseumSectionMeta, renderMuseumSectionShell } from "./catalog";

const EXTENDED_STATUS_META: readonly {
  readonly id: "success" | "info" | "warning";
  readonly icon: IconName;
  readonly sampleBadge: string;
}[] = [
  { id: "success", icon: "check_circle", sampleBadge: "保存成功" },
  { id: "info", icon: "info", sampleBadge: "更新提示" },
  { id: "warning", icon: "warning", sampleBadge: "需要留意" },
] as const;

const AUDIT_CATEGORY_ORDER: readonly AuditCategory[] = [
  "normal_text",
  "large_text",
  "non_text",
] as const;

function renderAuditRowHtml(item: ReadabilityAuditItem): string {
  const badgeClass = item.pass ? "tp-audit-badge--pass" : "tp-audit-badge--fail";
  const badgeIcon: IconName = item.pass ? "check_circle" : "error";
  const badgeText = item.pass ? "已达标" : "需优化";
  const swatchGlyph = item.category === "non_text" ? "框" : "文";

  return [
    `<tr class="tp-audit-row" data-readability-item="${escapeHtml(item.id)}" data-pass="${item.pass ? "true" : "false"}">`,
    `<td>`,
    `<div class="tp-audit-item-cell">`,
    `<span class="tp-audit-swatch" style="color:${escapeHtml(item.fgHex)};background-color:${escapeHtml(item.bgHex)};border-color:${escapeHtml(item.fgHex)}" aria-hidden="true">${swatchGlyph}</span>`,
    `<div class="tp-audit-item-text">`,
    `<strong class="tp-audit-item-name">${escapeHtml(item.label)}</strong>`,
    `<span class="tp-audit-item-desc">${escapeHtml(item.contextDesc)}</span>`,
    item.repairHint
      ? `<span class="tp-audit-repair-hint">${renderIconSvg("warning", 13)}<span>${escapeHtml(item.repairHint)}</span></span>`
      : "",
    `</div>`,
    `</div>`,
    `</td>`,
    `<td class="tp-mono tp-audit-ratio-cell" data-readability-ratio>${item.ratio.toFixed(1)}:1</td>`,
    `<td class="tp-mono tp-audit-threshold-cell">≥ ${item.threshold.toFixed(1)}:1</td>`,
    `<td><span class="tp-audit-badge ${badgeClass}" data-readability-badge>${renderIconSvg(badgeIcon, 14)}<span>${badgeText}</span></span></td>`,
    `</tr>`,
  ].join("");
}

export function renderColorAndContrastSectionHtml(tokens?: Md3TokenMap): string {
  const meta = getMuseumSectionMeta("museum-color-matrix");

  const resolvedTokens: Md3TokenMap = tokens
    ? ensureExtendedTokens(tokens)
    : generateExtendedMd3Tokens("#4f639a", "expressive", false, 0);

  const audit = runFullReadabilityAudit(resolvedTokens);
  const coverage = summarizeAuditCoverage(audit);

  // 1. Five Core Interface Color Cards
  const coreToneCardsHtml = MUSEUM_TONE_ITEMS.map((tone) => {
    const sampleChip =
      tone.id === "surface"
        ? "默认正文底面"
        : tone.id === "primary"
          ? "核心视觉焦点"
          : tone.id === "secondary"
            ? "柔和信息分区"
            : tone.id === "tertiary"
              ? "精选亮点点缀"
              : "高风险提醒";

    return [
      `<article class="tp-color-role-card tp-tone--${tone.id}">`,
      `<div class="tp-color-role-head">`,
      `<strong class="tp-color-role-name">${escapeHtml(tone.name)}</strong>`,
      `<span class="tp-color-role-pill">${escapeHtml(sampleChip)}</span>`,
      `</div>`,
      `<p class="tp-color-role-usage">${escapeHtml(tone.usage)}</p>`,
      `</article>`,
    ].join("");
  }).join("");

  // 2. Harmonized Extended Semantic Roles (Success / Info / Warning)
  const statusRoleCardsHtml = EXTENDED_STATUS_META.map((spec) => {
    const doc = COLOR_ROLE_DOCS.find((d) => d.id === spec.id);
    const title = doc?.name ?? spec.sampleBadge;
    const usage = doc?.usage ?? "";
    const pairing = doc?.pairingRule ?? "";

    return [
      `<article class="tp-color-role-card tp-tone--${spec.id}">`,
      `<div class="tp-color-role-head">`,
      `<strong class="tp-color-role-name">${renderIconSvg(spec.icon, 17)}<span>${escapeHtml(title)}</span></strong>`,
      `<span class="tp-color-role-pill">${escapeHtml(spec.sampleBadge)}</span>`,
      `</div>`,
      `<p class="tp-color-role-usage">${escapeHtml(usage)}</p>`,
      pairing ? `<p class="tp-color-role-pairing">${escapeHtml(pairing)}</p>` : "",
      `</article>`,
    ].join("");
  }).join("");

  // 3. Grouped Live Readability Audit Tables
  const auditGroupsHtml = AUDIT_CATEGORY_ORDER.map((catKey) => {
    const catMeta = AUDIT_CATEGORY_META[catKey];
    const items = audit.byCategory[catKey];
    const catPassed = items.filter((item) => item.pass).length;
    const rowsHtml = items.map(renderAuditRowHtml).join("");

    return [
      `<div class="tp-audit-group">`,
      `<div class="tp-audit-group-head">`,
      `<div class="tp-audit-group-title-wrap">`,
      `<h4 class="tp-audit-group-title">${escapeHtml(catMeta.label)}</h4>`,
      `<span class="tp-audit-group-desc">${escapeHtml(catMeta.description)}</span>`,
      `</div>`,
      `<div class="tp-audit-group-meta">`,
      `<span class="tp-chip tp-chip--surface tp-mono">${escapeHtml(catMeta.thresholdLabel)}</span>`,
      `<span class="tp-chip ${catPassed === items.length ? "tp-chip--success" : "tp-chip--error"} tp-mono">${catPassed} / ${items.length} 达标</span>`,
      `</div>`,
      `</div>`,
      `<div class="tp-table-container">`,
      `<table class="tp-table tp-audit-table">`,
      `<thead>`,
      `<tr>`,
      `<th scope="col">检测组合与位置</th>`,
      `<th scope="col">实测对比</th>`,
      `<th scope="col">达标基准</th>`,
      `<th scope="col">检查结果</th>`,
      `</tr>`,
      `</thead>`,
      `<tbody>${rowsHtml}</tbody>`,
      `</table>`,
      `</div>`,
      `</div>`,
    ].join("");
  }).join("");

  // 4. Separate Informational Disabled Reference
  const disabledRef = audit.disabledCheck;
  const disabledCardHtml = [
    `<div class="tp-audit-disabled-card">`,
    `<div class="tp-audit-disabled-head">`,
    `<strong>${renderIconSvg("info", 16)}<span>${escapeHtml(disabledRef.label)}</span></strong>`,
    `<span class="tp-chip tp-chip--info">参考项（不计入强制总数）</span>`,
    `</div>`,
    `<p class="tp-audit-disabled-note">${escapeHtml(disabledRef.note)}</p>`,
    `<div class="tp-audit-disabled-metrics">`,
    `<span class="tp-audit-disabled-preview" style="color:${escapeHtml(disabledRef.disabledTextHex)};background-color:${escapeHtml(disabledRef.disabledSurfaceHex)}">不可用控件示例</span>`,
    `<span class="tp-mono">文字对比：${disabledRef.textToDisabledSurfaceRatio.toFixed(2)}:1</span>`,
    `<span class="tp-mono">轮廓对比：${disabledRef.borderToParentRatio.toFixed(2)}:1</span>`,
    `</div>`,
    `</div>`,
  ].join("");

  const summaryBannerTone = audit.allTestedPass ? "success" : "warning";
  const summaryBannerIcon: IconName = audit.allTestedPass ? "check_circle" : "warning";

  const bodyHtml = [
    `<div class="tp-color-audit-stack">`,

    // Part A: 5 Core Interface Colors + 3 Harmonized Status Roles
    `<div class="tp-card tp-tone--surface tp-museum-card">`,
    `<div class="tp-museum-card-head">`,
    `<h3 class="tp-card-title">五种界面颜色及用途</h3>`,
    `<span class="tp-chip tp-chip--secondary">随主题基础颜色自动协调</span>`,
    `</div>`,
    `<p class="tp-card-desc">站点界面按职责划分为五种核心颜色，并基于当前主题自动调和出成功、提示与留意三种状态色，让整站始终柔和统一。</p>`,
    `<div class="tp-color-roles-grid">${coreToneCardsHtml}</div>`,
    `<div class="tp-color-subhead"><strong>调和状态反馈色</strong><span>自动融合当前主题色相，不显突兀</span></div>`,
    `<div class="tp-color-roles-grid tp-color-roles-grid--3">${statusRoleCardsHtml}</div>`,
    `</div>`,

    // Part B: Readability & Contrast Audit
    `<div class="tp-card tp-tone--surface tp-museum-card" data-museum-readability-host>`,
    `<div class="tp-museum-card-head">`,
    `<h3 class="tp-card-title">文字和控件可读性检查</h3>`,
    `<span class="tp-chip ${audit.allTestedPass ? "tp-chip--success" : "tp-chip--warning"} tp-mono">${renderIconSvg(summaryBannerIcon, 14)}<span>${audit.passedCount} / ${audit.testedCount} 项达标</span></span>`,
    `</div>`,
    `<div class="tp-feedback-banner tp-feedback-banner--${summaryBannerTone}" role="status">`,
    `<span class="tp-feedback-banner-icon" aria-hidden="true">${renderIconSvg(summaryBannerIcon, 20)}</span>`,
    `<div class="tp-feedback-banner-body">`,
    `<strong data-readability-summary>${escapeHtml(coverage.headline)}</strong>`,
    audit.recommendedFix
      ? `<span>${escapeHtml(audit.recommendedFix.summary)}</span>`
      : `<span>所有常规文字、大字标题与控件边界均已通过当前主题配色下的清晰度核验。</span>`,
    `</div>`,
    `</div>`,
    auditGroupsHtml,
    disabledCardHtml,
    `</div>`,

    `</div>`,
  ].join("");

  const techNotes: string[] = [
    `本次实测范围：${coverage.testedScope.join("；")}。`,
    `尚未覆盖范围：${coverage.untestedScope.join("；")}。`,
    "当页面启用背景壁纸与半透明卡片时，系统会先计算表面不透明度与底图叠加后的实际呈现色，再进行可读性对比检查。",
  ];

  return renderMuseumSectionShell(meta, bodyHtml, techNotes);
}
