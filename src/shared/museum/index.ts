/**
 * Tonalis Press — Expanded Material Design 3 Component Museum Entrypoint
 * Composes the searchable/filterable Museum Explorer header with all 9 modular sections,
 * cleanly distinguishing real UI components, interactive demos, and color/state references.
 */
import { MUSEUM_COPY } from "../copy/museum-copy";
import { renderIconSvg } from "../icons";
import type { Md3TokenMap } from "../monet";
import { escapeHtml } from "../validation";
import {
  MUSEUM_CATEGORY_OPTIONS,
  MUSEUM_KIND_META,
  MUSEUM_SECTIONS,
  type MuseumKind,
} from "./catalog";
import { renderColorAndContrastSectionHtml } from "./section-color-matrix";
import { renderDataDisplaySectionHtml } from "./section-data";
import { renderDialogsAndFeedbackSectionHtml } from "./section-dialogs";
import { renderFormsSectionHtml } from "./section-forms";
import { renderMotionAndThemeDeckHtml } from "./section-motion-deck";
import { renderNavigationSectionHtml } from "./section-navigation";
import { renderOverlaysSectionHtml } from "./section-overlays";
import { renderHorizontalStateMatrixSectionHtml } from "./section-state-matrix";
import { renderSurfacesAndMediaSectionHtml } from "./section-surfaces";

export * from "./catalog";
export { renderMotionAndThemeDeckHtml } from "./section-motion-deck";
export { renderOverlaysSectionHtml } from "./section-overlays";
export { renderDialogsAndFeedbackSectionHtml } from "./section-dialogs";
export { renderNavigationSectionHtml } from "./section-navigation";
export { renderFormsSectionHtml } from "./section-forms";
export { renderDataDisplaySectionHtml } from "./section-data";
export { renderSurfacesAndMediaSectionHtml } from "./section-surfaces";
export { renderHorizontalStateMatrixSectionHtml } from "./section-state-matrix";
export { renderColorAndContrastSectionHtml } from "./section-color-matrix";

export interface DesignMuseumRenderOptions {
  tokens?: Md3TokenMap;
}

const KIND_FILTER_OPTIONS: readonly { readonly id: "all" | MuseumKind; readonly label: string }[] = [
  { id: "all", label: "全部内容" },
  { id: "component", label: MUSEUM_KIND_META.component.label },
  { id: "demo", label: MUSEUM_KIND_META.demo.label },
  { id: "color", label: MUSEUM_KIND_META.color.label },
] as const;

function renderMuseumExplorerToolbarHtml(): string {
  const totalSections = MUSEUM_SECTIONS.length;
  const componentCount = MUSEUM_SECTIONS.filter((s) => s.kind === "component").length;
  const demoCount = MUSEUM_SECTIONS.filter((s) => s.kind === "demo").length;
  const colorCount = MUSEUM_SECTIONS.filter((s) => s.kind === "color").length;

  const kindChipsHtml = KIND_FILTER_OPTIONS.map((opt, idx) => {
    const countLabel =
      opt.id === "all"
        ? totalSections
        : opt.id === "component"
          ? componentCount
          : opt.id === "demo"
            ? demoCount
            : colorCount;
    return `<button type="button" class="tp-explorer-chip tp-press-morph" data-explorer-kind="${opt.id}" data-museum-kind="${opt.id}" data-active="${idx === 0 ? "true" : "false"}" aria-pressed="${idx === 0 ? "true" : "false"}"><span>${escapeHtml(opt.label)}</span><span class="tp-explorer-chip-count tp-mono">${countLabel}</span></button>`;
  }).join("");

  const categoryChipsHtml = MUSEUM_CATEGORY_OPTIONS.map(
    (cat, idx) =>
      `<button type="button" class="tp-explorer-chip tp-explorer-chip--cat tp-press-morph" data-explorer-cat="${cat.id}" data-museum-cat="${cat.id}" data-active="${idx === 0 ? "true" : "false"}" aria-pressed="${idx === 0 ? "true" : "false"}">${renderIconSvg(cat.icon, 14)}<span>${escapeHtml(cat.label)}</span></button>`,
  ).join("");

  return [
    `<section id="museum-explorer" class="tp-section tp-section--wide tp-museum-explorer-head">`,
    `<div class="tp-card tp-tone--surface tp-explorer-panel">`,
    `<div class="tp-explorer-top">`,
    `<div class="tp-explorer-intro">`,
    `<span class="tp-eyebrow"><span class="tp-eyebrow-dot" aria-hidden="true"></span>${escapeHtml(MUSEUM_COPY.page.eyebrow)}</span>`,
    `<h2 class="tp-headline-title">界面组件与配色速查栏</h2>`,
    `<p class="tp-card-desc">按关键词搜索或按类型与分类筛选展区，清晰区分可复用的真实组件、交互演示以及配色状态样例。</p>`,
    `</div>`,
    `<div class="tp-explorer-meta">`,
    `<span class="tp-chip tp-chip--secondary tp-mono" data-explorer-count aria-live="polite">已显示 ${totalSections} / ${totalSections} 个展区</span>`,
    `<button type="button" class="tp-btn tp-btn--outlined tp-btn--sm tp-press-morph" data-explorer-reset hidden>${renderIconSvg("refresh", 14)}<span>清空筛选</span></button>`,
    `</div>`,
    `</div>`,

    `<div class="tp-explorer-controls">`,
    `<div class="tp-explorer-search-row">`,
    `<div class="tp-search-box tp-explorer-search-box">`,
    `<span class="tp-search-box-icon" aria-hidden="true">${renderIconSvg("search", 18)}</span>`,
    `<input type="search" class="tp-search-box-input" data-explorer-search data-museum-search placeholder="搜索组件、交互或配色，例如：对话框、日期、表格、毛玻璃、对比度…" aria-label="搜索组件博物馆展区" autocomplete="off" />`,
    `</div>`,
    `<div class="tp-explorer-kind-group" role="group" aria-label="按展区类型筛选">${kindChipsHtml}</div>`,
    `</div>`,
    `<div class="tp-explorer-cat-row" role="group" aria-label="按组件分类筛选">${categoryChipsHtml}</div>`,
    `</div>`,

    `<div class="tp-explorer-empty" data-explorer-empty role="status" hidden>`,
    `<span class="tp-explorer-empty-icon" aria-hidden="true">${renderIconSvg("search", 20)}</span>`,
    `<div class="tp-explorer-empty-copy">`,
    `<strong>没有找到符合条件的展区</strong>`,
    `<span>请尝试更换搜索关键词，或点击“清空筛选”重新浏览全部组件与配色样例。</span>`,
    `</div>`,
    `<button type="button" class="tp-btn tp-btn--tonal tp-btn--sm tp-press-morph" data-explorer-reset>恢复全部展区</button>`,
    `</div>`,
    `</div>`,
    `</section>`,
  ].join("");
}

/**
 * Renders the complete, searchable, filterable Material Design 3 Component Museum
 * for `/design-preview` with 9 interactive Edge SSR sections.
 */
export function renderCompleteDesignMuseumHtml(options?: DesignMuseumRenderOptions): string {
  const sectionsHtml = [
    renderMotionAndThemeDeckHtml(),
    renderOverlaysSectionHtml(),
    renderDialogsAndFeedbackSectionHtml(),
    renderNavigationSectionHtml(),
    renderFormsSectionHtml(),
    renderDataDisplaySectionHtml(),
    renderSurfacesAndMediaSectionHtml(),
    renderHorizontalStateMatrixSectionHtml(),
    renderColorAndContrastSectionHtml(options?.tokens),
  ].join("\n");

  return [
    `<div class="tp-museum-root" data-museum-explorer data-preview-state="default">`,
    renderMuseumExplorerToolbarHtml(),
    `<div class="tp-museum-sections-stack">`,
    sectionsHtml,
    `</div>`,
    `</div>`,
  ].join("\n");
}
