/**
 * Tonalis Press — Museum Section 1: Motion & Live Dynamic Theme Deck
 * Features shape-morph loader with pause/replay controls, elastic vs smooth track,
 * zero-overhead motion diagnostics bar, tactile controls, live palette & seed pickers,
 * and the 12-shape geometric badge gallery.
 */
import { MUSEUM_COPY, MUSEUM_SEED_SWATCH_LABELS, MUSEUM_TECHNICAL_NOTES } from "../copy/museum-copy";
import { renderIconSvg } from "../icons";
import { EXPRESSIVE_SHAPES, SHAPE_LABELS, getNeighborShape, getShapePath } from "../shapes";
import { escapeHtml } from "../validation";
import { getMuseumSectionMeta, renderMuseumSectionShell } from "./catalog";

const PALETTE_VARIANT_OPTIONS = [
  { value: "expressive", label: "灵动配色" },
  { value: "tonal_spot", label: "平衡配色" },
  { value: "vibrant", label: "鲜明配色" },
  { value: "fidelity", label: "原色忠实" },
] as const;

const SEED_SWATCH_OPTIONS = [
  {
    seed: "#4f639a",
    label: MUSEUM_SEED_SWATCH_LABELS.indigo,
    previewBg: "hsl(224 32% 46%)",
    active: true,
  },
  {
    seed: "#2e6b52",
    label: MUSEUM_SEED_SWATCH_LABELS.forest,
    previewBg: "hsl(155 40% 30%)",
    active: false,
  },
  {
    seed: "#9a4528",
    label: MUSEUM_SEED_SWATCH_LABELS.terracotta,
    previewBg: "hsl(15 59% 38%)",
    active: false,
  },
  {
    seed: "#8b4172",
    label: MUSEUM_SEED_SWATCH_LABELS.plum,
    previewBg: "hsl(320 36% 40%)",
    active: false,
  },
  {
    seed: "#0f6c8d",
    label: MUSEUM_SEED_SWATCH_LABELS.cerulean,
    previewBg: "hsl(196 81% 31%)",
    active: false,
  },
] as const;

export function renderMotionAndThemeDeckHtml(): string {
  const meta = getMuseumSectionMeta("museum-motion-deck");

  const variantButtonsHtml = PALETTE_VARIANT_OPTIONS.map(
    (opt, idx) =>
      `<button type="button" class="tp-segmented-btn" role="radio" aria-checked="${idx === 0 ? "true" : "false"}" data-value="${opt.value}" data-haptic="tap">${escapeHtml(opt.label)}</button>`,
  ).join("");

  const seedSwatchesHtml = SEED_SWATCH_OPTIONS.map(
    (item) =>
      `<button type="button" class="tp-seed-dot" data-seed="${escapeHtml(item.seed)}" data-active="${item.active ? "true" : "false"}" style="background-color:${item.previewBg}" aria-label="${escapeHtml(`切换主题基础颜色为${item.label}`)}" data-tooltip-trigger data-tooltip="${escapeHtml(item.label)}" data-haptic="tap">${renderIconSvg("check", 16)}</button>`,
  ).join("");

  const shapeCardsHtml = EXPRESSIVE_SHAPES.map((shape) => {
    const neighbor = getNeighborShape(shape);
    const label = SHAPE_LABELS[shape];
    return [
      `<button type="button" class="tp-lab-shape-card tp-press-morph" data-icon-tray data-poly-shape="${shape}" data-morph-target="${neighbor}" data-haptic="tap" aria-label="${escapeHtml(`体验${label}变形效果`)}">`,
      `<svg class="tp-poly-svg tp-lab-poly" viewBox="0 0 100 100" aria-hidden="true" focusable="false" data-poly-shape="${shape}" data-morph-target="${neighbor}"><path class="tp-poly-path" d="${getShapePath(shape)}" /></svg>`,
      `<span class="tp-lab-shape-name">${escapeHtml(label)}</span>`,
      `</button>`,
    ].join("");
  }).join("");

  const bodyHtml = [
    `<div class="tp-lab-grid">`,
    // Left card: Morph loader + playback controls + spring compare track
    `<div class="tp-card tp-tone--surface tp-lab-panel">`,
    `<div class="tp-lab-panel-head">`,
    `<h3 class="tp-card-title">${escapeHtml(MUSEUM_COPY.lab.shapeMorphTitle)}</h3>`,
    `<span class="tp-chip tp-chip--tertiary">${renderIconSvg("sparkles", 14)}<span>${escapeHtml(MUSEUM_COPY.lab.shapeMorphBadge)}</span></span>`,
    `</div>`,
    `<p class="tp-card-desc">${escapeHtml(MUSEUM_COPY.lab.shapeMorphDescription)}</p>`,
    `<div class="tp-loader-stage tp-loader-stage--deck">`,
    `<div class="tp-expressive-loader" data-expressive-loader role="status" aria-label="${escapeHtml(MUSEUM_COPY.lab.shapeMorphAriaLabel)}">`,
    `<svg class="tp-loader-svg" viewBox="0 0 100 100" aria-hidden="true" focusable="false"><path class="tp-loader-path" d="${getShapePath("soft-burst")}" /></svg>`,
    `</div>`,
    `<div class="tp-loader-controls" role="group" aria-label="加载动画播放控制">`,
    `<button type="button" class="tp-btn tp-btn--tonal tp-btn--sm tp-press-morph tp-ripple-host" data-motion-pause-btn aria-pressed="false" data-haptic="switch">${renderIconSvg("pause", 15)}<span>暂停循环演示</span></button>`,
    `<button type="button" class="tp-btn tp-btn--outlined tp-btn--sm tp-press-morph tp-ripple-host" data-motion-replay-btn data-haptic="tap">${renderIconSvg("replay", 15)}<span>重播一次</span></button>`,
    `</div>`,
    `</div>`,
    `<div class="tp-spring-lab-box">`,
    `<div class="tp-spring-lab-head">`,
    `<strong>${escapeHtml(MUSEUM_COPY.lab.springCompareTitle)}</strong>`,
    `<span class="tp-spring-lab-legend"><span class="tp-legend-dot tp-legend-dot--spatial"></span>${escapeHtml(MUSEUM_COPY.lab.springLegendElastic)}<span class="tp-legend-dot tp-legend-dot--effects"></span>${escapeHtml(MUSEUM_COPY.lab.springLegendSmooth)}</span>`,
    `</div>`,
    `<div class="tp-spring-lab-track" data-spring-lab-track data-haptic="tap" role="button" tabindex="0" aria-label="${escapeHtml(MUSEUM_COPY.lab.springTrackAriaLabel)}">`,
    `<span class="tp-spring-puck tp-spring-puck--effects" data-spring-lab-effects aria-hidden="true"></span>`,
    `<span class="tp-spring-puck tp-spring-puck--spatial" data-spring-lab-spatial aria-hidden="true"></span>`,
    `</div>`,
    `<div class="tp-spring-lab-stats" data-spring-lab-stats>${escapeHtml(MUSEUM_COPY.lab.springTrackHint)}</div>`,
    `</div>`,
    `</div>`,

    // Right card: Interactive controls + live theme & seed picker
    `<div class="tp-card tp-tone--surface tp-lab-panel">`,
    `<div class="tp-lab-panel-head">`,
    `<h3 class="tp-card-title">${escapeHtml(MUSEUM_COPY.lab.dynamicThemeTitle)}</h3>`,
    `<span class="tp-chip tp-chip--primary tp-mono" data-preview-monet-readout>灵动配色</span>`,
    `</div>`,
    `<p class="tp-card-desc">${escapeHtml(MUSEUM_COPY.lab.dynamicThemeDescription)}</p>`,
    `<div class="tp-lab-controls-stack">`,
    `<div class="tp-switch-row">`,
    `<span>${escapeHtml(MUSEUM_COPY.lab.switchLabel)}</span>`,
    `<button type="button" role="switch" aria-checked="true" aria-label="${escapeHtml(MUSEUM_COPY.lab.switchLabel)}" class="tp-md3-switch" data-md3-switch data-haptic="switch"><span class="tp-md3-switch-track"><span class="tp-md3-switch-thumb"><span class="tp-md3-switch-icon" aria-hidden="true">${renderIconSvg("check", 14)}</span></span></span></button>`,
    `</div>`,
    `<div class="tp-slider-row" data-md3-slider data-value="64">`,
    `<div class="tp-slider-head"><span>${escapeHtml(MUSEUM_COPY.lab.sliderLabel)}</span><span class="tp-chip tp-chip--secondary tp-mono" data-md3-slider-val>64%</span></div>`,
    `<div class="tp-md3-slider-track" data-md3-slider-track role="slider" tabindex="0" aria-label="${escapeHtml(MUSEUM_COPY.lab.sliderLabel)}" aria-valuemin="0" aria-valuemax="100" aria-valuenow="64">`,
    `<div class="tp-md3-slider-fill" data-md3-slider-fill></div>`,
    `<span class="tp-md3-slider-thumb" data-md3-slider-thumb></span>`,
    `</div>`,
    `</div>`,
    `<div class="tp-deck-field">`,
    `<span class="tp-deck-field-label">${escapeHtml(MUSEUM_COPY.lab.paletteStyleGroupLabel)}</span>`,
    `<div class="tp-segmented" role="radiogroup" aria-label="${escapeHtml(MUSEUM_COPY.lab.paletteStyleGroupLabel)}" data-segmented-control data-preview-variant-picker>`,
    `<div class="tp-segmented-indicator" data-segmented-indicator aria-hidden="true"></div>`,
    variantButtonsHtml,
    `</div>`,
    `</div>`,
    `<div class="tp-deck-field">`,
    `<span class="tp-deck-field-label">主题基础颜色</span>`,
    `<div class="tp-seed-swatches" data-preview-seed-picker role="group" aria-label="${escapeHtml(MUSEUM_COPY.lab.seedPickerGroupLabel)}">`,
    seedSwatchesHtml,
    `</div>`,
    `</div>`,
    `</div>`,
    `</div>`,
    `</div>`,

    // Real-time motion diagnostics bar (populated by mountMotionDiagnostics without keeping RAF alive)
    `<div class="tp-motion-diag-bar" data-motion-diagnostics aria-label="实时动画运行状态">`,
    `<div class="tp-diag-head">`,
    `<span class="tp-diag-head-title">${renderIconSvg("gauge", 16)}<span>实时动画运行监控</span></span>`,
    `<span class="tp-diag-head-hint">离开屏幕或切换标签页时自动休眠，不额外耗电</span>`,
    `</div>`,
    `<div class="tp-diag-grid">`,
    `<div class="tp-diag-item"><span class="tp-diag-label">当前活跃动画数</span><strong class="tp-diag-value tp-mono" data-diag-active>0 个</strong></div>`,
    `<div class="tp-diag-item"><span class="tp-diag-label">实时帧率</span><strong class="tp-diag-value tp-mono" data-diag-fps>0 帧/秒（已休眠）</strong></div>`,
    `<div class="tp-diag-item"><span class="tp-diag-label">离屏已暂停数</span><strong class="tp-diag-value tp-mono" data-diag-offscreen>0 个</strong></div>`,
    `<div class="tp-diag-item"><span class="tp-diag-label">当前运行状态</span><strong class="tp-diag-value" data-diag-reason>空闲自动休眠</strong></div>`,
    `</div>`,
    `</div>`,

    // 12 Base Geometric Shapes Gallery
    `<div class="tp-deck-shapes-block">`,
    `<div class="tp-deck-shapes-head">`,
    `<h3 class="tp-card-title">${escapeHtml(MUSEUM_COPY.lab.shapesGalleryTitle)}</h3>`,
    `<span class="tp-deck-shapes-hint">${escapeHtml(MUSEUM_COPY.lab.shapesGalleryHint)}</span>`,
    `</div>`,
    `<div class="tp-lab-shapes-row">${shapeCardsHtml}</div>`,
    `</div>`,
  ].join("");

  return renderMuseumSectionShell(meta, bodyHtml, [
    MUSEUM_TECHNICAL_NOTES.items.shapeMorph,
    MUSEUM_TECHNICAL_NOTES.items.springMotion,
    MUSEUM_TECHNICAL_NOTES.items.dynamicColor,
    "循环演示内置视口可见性监听与页面休眠检测；开启系统减少动态效果后自动切换为静态呈现。",
  ]);
}
