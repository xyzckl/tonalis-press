/**
 * Tonalis Press — Shared Edge SSR Helpers for Extended Content Block Renderers
 * Enforces strict HTML escaping, safe URL sanitization, MD3 tonal & material classes,
 * expressive polygon icons, and accessible empty-state fallbacks.
 */
import { isIconName, renderIconSvg, type IconName } from "../icons";
import { EXPRESSIVE_SHAPES, getNeighborShape, getShapePath } from "../shapes";
import type { ContainerMaterial, ContainerTone, CtaAction, ExpressiveShape } from "../types";
import { escapeHtml, sanitizeUrl } from "../validation";

const VALID_TONES: ReadonlySet<ContainerTone> = new Set([
  "surface",
  "primary",
  "secondary",
  "tertiary",
  "error",
]);

const VALID_MATERIALS: ReadonlySet<ContainerMaterial> = new Set([
  "inherit",
  "solid",
  "tonal",
  "raised",
  "glass",
  "emphasis",
]);

const VALID_SHAPES: ReadonlySet<ExpressiveShape> = new Set(EXPRESSIVE_SHAPES);

export function resolveTone(tone?: string, fallback: ContainerTone = "surface"): ContainerTone {
  return tone && VALID_TONES.has(tone as ContainerTone) ? (tone as ContainerTone) : fallback;
}

export function resolveMaterialClass(material?: ContainerMaterial | string): string {
  const safeMat: ContainerMaterial =
    material && VALID_MATERIALS.has(material as ContainerMaterial)
      ? (material as ContainerMaterial)
      : "inherit";
  return `tp-mat--${safeMat}`;
}

export function resolveExpressiveShape(
  shape?: string,
  fallback: ExpressiveShape = "cookie-8",
): ExpressiveShape {
  return shape && VALID_SHAPES.has(shape as ExpressiveShape)
    ? (shape as ExpressiveShape)
    : fallback;
}

export function safeId(raw: string | undefined, fallback = "blk"): string {
  const cleaned = (raw ?? "").replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 64);
  if (!cleaned) return fallback;
  return /^[a-zA-Z]/.test(cleaned) ? cleaned : `${fallback}-${cleaned}`;
}

export function renderBlockIcon(
  iconName: string | undefined,
  fallback: IconName = "sparkles",
  size = 20,
  className = "tp-svg-icon",
): string {
  const resolved: IconName = iconName && isIconName(iconName) ? iconName : fallback;
  return renderIconSvg(resolved, size, className);
}

export function renderPolygonSvg(
  shape: ExpressiveShape,
  options: { className?: string; morphTarget?: ExpressiveShape } = {},
): string {
  const safeShape = resolveExpressiveShape(shape, "cookie-8");
  const morphTarget = options.morphTarget ?? getNeighborShape(safeShape);
  const pathD = getShapePath(safeShape);
  const cls = ["tp-poly-svg", options.className ?? "tp-icon-tray-bg"].filter(Boolean).join(" ");
  return `<svg class="${cls}" viewBox="0 0 100 100" aria-hidden="true" focusable="false" data-poly-shape="${safeShape}" data-morph-target="${morphTarget}"><path class="tp-poly-path" d="${pathD}" /></svg>`;
}

export function renderActionBtn(
  action: CtaAction | undefined,
  options: {
    iconOverride?: IconName;
    size?: "md" | "sm";
    className?: string;
  } = {},
): string {
  if (!action) return "";
  const label = (action.label ?? "").trim();
  const href = sanitizeUrl(action.href ?? "", true);
  if (!label || !href) return "";

  const style =
    action.style === "tonal" || action.style === "outlined" ? action.style : "filled";
  const isExternal = Boolean(action.external || /^https?:\/\//i.test(href));
  const relAttr = isExternal ? ' target="_blank" rel="noopener noreferrer"' : "";
  const sizeClass = options.size === "sm" ? "tp-btn--sm" : "";
  const extraClass = options.className ?? "";

  const trailingIcon = options.iconOverride
    ? renderIconSvg(options.iconOverride, options.size === "sm" ? 15 : 17, "tp-btn-icon")
    : isExternal
      ? renderIconSvg("open_in_new", options.size === "sm" ? 14 : 16, "tp-btn-icon")
      : "";

  const cls = ["tp-btn", `tp-btn--${style}`, sizeClass, "tp-press-morph", "tp-ripple-host", extraClass]
    .filter(Boolean)
    .join(" ");

  return `<a class="${cls}" data-haptic="tap" href="${escapeHtml(href)}"${relAttr}><span>${escapeHtml(label)}</span>${trailingIcon}</a>`;
}

export function renderEmptyBlockState(
  title: string,
  description: string,
  options: {
    iconName?: IconName;
    material?: ContainerMaterial;
    tone?: ContainerTone;
  } = {},
): string {
  const tone = resolveTone(options.tone, "surface");
  const matClass = resolveMaterialClass(options.material);
  const icon = renderIconSvg(options.iconName ?? "info", 22, "tp-block-empty-svg");
  return [
    `<div class="tp-card tp-block-empty tp-tone--${tone} ${matClass}" role="status">`,
    `<span class="tp-block-empty-icon" aria-hidden="true">${icon}</span>`,
    `<div class="tp-block-empty-body">`,
    `<p class="tp-block-empty-title">${escapeHtml(title)}</p>`,
    `<p class="tp-block-empty-desc">${escapeHtml(description)}</p>`,
    `</div>`,
    `</div>`,
  ].join("");
}
