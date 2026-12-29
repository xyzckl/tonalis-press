/**
 * Tonalis Press — Museum Section 7: Avatars, Badges, Dividers, 5 Surface Materials & Media Cards
 * Uses MATERIAL_PRESETS from src/shared/color/materials.ts and pure-Monet inline illustrations.
 */
import { MATERIAL_PRESETS } from "../color/materials";
import { renderIconSvg } from "../icons";
import { getShapeCssPolygon, getShapePath } from "../shapes";
import { escapeHtml } from "../validation";
import { getMuseumSectionMeta, renderMuseumSectionShell } from "./catalog";

const AVATAR_MEMBERS = [
  { initials: "林", name: "林青", tone: "primary" },
  { initials: "周", name: "周明", tone: "secondary" },
  { initials: "陈", name: "陈禾", tone: "tertiary" },
  { initials: "许", name: "许安", tone: "surface" },
] as const;

function renderMonetEditorialArtworkSvg(): string {
  const burstPath = getShapePath("soft-burst");
  const cookiePath = getShapePath("cookie-8");
  return [
    `<svg class="tp-media-artwork-svg" viewBox="0 0 640 360" role="img" aria-label="跟随主题配色变化的柔和几何插画">`,
    `<rect width="640" height="360" class="tp-art-bg" />`,
    `<circle cx="520" cy="84" r="128" class="tp-art-orb-primary" />`,
    `<circle cx="136" cy="296" r="144" class="tp-art-orb-tertiary" />`,
    `<g transform="translate(88 64) scale(1.65)"><path d="${cookiePath}" class="tp-art-shape-secondary" /></g>`,
    `<g transform="translate(362 112) scale(1.45)"><path d="${burstPath}" class="tp-art-shape-primary" /></g>`,
    `<rect x="64" y="252" width="212" height="16" rx="8" class="tp-art-bar-strong" />`,
    `<rect x="64" y="280" width="144" height="12" rx="6" class="tp-art-bar-soft" />`,
    `</svg>`,
  ].join("");
}

export function renderSurfacesAndMediaSectionHtml(): string {
  const meta = getMuseumSectionMeta("museum-surfaces");

  const overlapAvatarsHtml = AVATAR_MEMBERS.map(
    (m) =>
      `<span class="tp-avatar tp-avatar--${m.tone}" title="${escapeHtml(m.name)}" aria-label="${escapeHtml(m.name)}">${escapeHtml(m.initials)}</span>`,
  ).join("");

  const polyAvatarsHtml = [
    { shape: "cookie-8" as const, initials: "主", tone: "primary", label: "站点主编" },
    { shape: "clover-4" as const, initials: "设", tone: "tertiary", label: "视觉设计师" },
    { shape: "squircle" as const, initials: "研", tone: "secondary", label: "工程开发" },
  ]
    .map(
      (item) =>
        `<span class="tp-avatar-poly tp-avatar-poly--${item.tone}" style="clip-path:${getShapeCssPolygon(item.shape)}" aria-label="${escapeHtml(item.label)}" title="${escapeHtml(item.label)}">${escapeHtml(item.initials)}</span>`,
    )
    .join("");

  const materialCardsHtml = MATERIAL_PRESETS.map((preset) => {
    const toneClass = preset.id === "emphasis" ? "tp-tone--primary" : "tp-tone--surface";
    return [
      `<article class="tp-mat-sample-card ${preset.className} ${toneClass}">`,
      `<div class="tp-mat-sample-head">`,
      `<strong class="tp-mat-sample-title">${escapeHtml(preset.label)}</strong>`,
      `<span class="tp-mat-level-pill">层级 ${preset.elevationLevel}</span>`,
      `</div>`,
      `<p class="tp-mat-sample-desc">${escapeHtml(preset.shortDesc)}</p>`,
      `<div class="tp-mat-sample-foot">`,
      `<span class="tp-mat-sample-use">适用：${escapeHtml(preset.bestFor)}</span>`,
      `</div>`,
      `</article>`,
    ].join("");
  }).join("");

  const bodyHtml = [
    `<div class="tp-surfaces-stack">`,

    // Top row: Avatars & Badges + Dividers
    `<div class="tp-museum-grid tp-museum-grid--2">`,

    // 1. Avatar group & badges
    `<div class="tp-card tp-tone--surface tp-museum-card">`,
    `<div class="tp-museum-card-head">`,
    `<h3 class="tp-card-title">头像组与数值角标</h3>`,
    `<span class="tp-chip tp-chip--secondary">圆形与几何裁切</span>`,
    `</div>`,
    `<div class="tp-avatar-demo-stack">`,
    `<div class="tp-avatar-row">`,
    `<span class="tp-surface-sub-label">重叠头像组</span>`,
    `<div class="tp-avatar-group" aria-label="协作成员头像组">`,
    overlapAvatarsHtml,
    `<span class="tp-avatar tp-avatar--more tp-mono" aria-label="另外还有 5 位成员">+5</span>`,
    `</div>`,
    `</div>`,

    `<div class="tp-avatar-row">`,
    `<span class="tp-surface-sub-label">几何徽标头像</span>`,
    `<div class="tp-avatar-poly-row">${polyAvatarsHtml}</div>`,
    `</div>`,

    `<div class="tp-badge-demo-row">`,
    `<span class="tp-badge-anchor">`,
    `<button type="button" class="tp-icon-btn tp-press-morph" aria-label="未读消息 9 条以上">${renderIconSvg("bell", 19)}</button>`,
    `<span class="tp-badge-count tp-mono" aria-hidden="true">9+</span>`,
    `</span>`,
    `<span class="tp-badge-anchor">`,
    `<button type="button" class="tp-icon-btn tp-press-morph" aria-label="有新的留言动态">${renderIconSvg("message", 19)}</button>`,
    `<span class="tp-badge-dot" aria-hidden="true"></span>`,
    `</span>`,
    `<span class="tp-badge-inline-item"><span>待审核评论</span><span class="tp-badge-pill tp-mono">3</span></span>`,
    `<span class="tp-badge-inline-item"><span>在线状态</span><span class="tp-chip tp-chip--success">${renderIconSvg("check_circle", 13)}<span>正常在线</span></span></span>`,
    `</div>`,
    `</div>`,
    `</div>`,

    // 2. Dividers + Media display card
    `<div class="tp-card tp-tone--surface tp-museum-card">`,
    `<div class="tp-museum-card-head">`,
    `<h3 class="tp-card-title">分隔线与媒体展示卡片</h3>`,
    `<span class="tp-chip tp-chip--secondary">同心圆角与快捷菜单</span>`,
    `</div>`,
    `<div class="tp-divider-demo-stack">`,
    `<hr class="tp-divider" />`,
    `<div class="tp-divider-titled" role="separator"><span>章节分组标题</span></div>`,
    `<hr class="tp-divider tp-divider--dashed" />`,
    `</div>`,

    // Media display card with concentric corners + hover zoom badge + action menu
    `<article class="tp-media-display-card">`,
    `<div class="tp-media-display-frame">`,
    renderMonetEditorialArtworkSvg(),
    `<span class="tp-media-corner-tag">${renderIconSvg("palette", 13)}<span>实时随主题换色</span></span>`,
    `<span class="tp-media-zoom-pill" aria-hidden="true">${renderIconSvg("zoom_in", 16)}</span>`,
    `</div>`,
    `<div class="tp-media-display-foot">`,
    `<div class="tp-media-display-meta">`,
    `<strong>几何材质封面示例</strong>`,
    `<span>外框与内图保持同心圆角比例，边缘干净不突兀</span>`,
    `</div>`,
    `<div class="tp-menu-anchor" data-menu-root>`,
    `<button type="button" class="tp-icon-btn tp-icon-btn--sm tp-press-morph" data-menu-trigger aria-haspopup="menu" aria-expanded="false" aria-label="媒体卡片快捷操作">${renderIconSvg("more_vert", 17)}</button>`,
    `<div class="tp-menu-panel" data-menu-panel data-menu-floating="true" role="menu" aria-label="媒体卡片操作" hidden>`,
    `<button type="button" class="tp-menu-item" role="menuitem" data-menu-label="设为文章封面">${renderIconSvg("image", 15)}<span>设为文章封面</span></button>`,
    `<button type="button" class="tp-menu-item" role="menuitem" data-menu-label="复制图片链接">${renderIconSvg("link", 15)}<span>复制图片链接</span></button>`,
    `<button type="button" class="tp-menu-item tp-menu-item--danger" role="menuitem" data-menu-label="移出媒体库">${renderIconSvg("trash", 15)}<span>移出媒体库</span></button>`,
    `</div>`,
    `</div>`,
    `</div>`,
    `</article>`,
    `</div>`,

    `</div>`,

    // Bottom full-width showcase: 5 Material Surface Presets over a Monet patterned stage
    `<div class="tp-card tp-tone--surface tp-museum-card">`,
    `<div class="tp-museum-card-head">`,
    `<h3 class="tp-card-title">五种表面材质对照</h3>`,
    `<span class="tp-chip tp-chip--primary">单层磨砂与清晰层次</span>`,
    `</div>`,
    `<p class="tp-card-desc">在带有柔和底纹的画布上同时对比五种容器材质：纯色平面最稳重，柔和色调面轻盈分区，轻浮层卡片有立体触感，通透毛玻璃可柔和透出底纹，重点强调面第一时间突出核心内容。</p>`,
    `<div class="tp-mat-showcase-stage">`,
    `<div class="tp-mat-showcase-grid">${materialCardsHtml}</div>`,
    `</div>`,
    `</div>`,

    `</div>`,
  ].join("");

  return renderMuseumSectionShell(meta, bodyHtml, [
    "媒体展示卡片遵循同心圆角规则（内圆角等于外圆角减去内边距），在任意卡片尺寸下保持视觉顺滑。",
    "通透毛玻璃严格采用单层磨砂策略：若容器内部再次嵌套子块，子块自动回退为实心表面，避免多重模糊拖慢性能与降低可读性。",
  ]);
}
