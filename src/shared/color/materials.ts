/**
 * Tonalis Press — 5 Material Design 3 Surface Material Presets & Alpha-Composited Color Solver
 *
 * Keeps CSS material rules (src/styles/materials.css) and TypeScript contrast/preview
 * calculations 100% aligned for every `(material, tone)` combination.
 */
import {
  applyBrightnessToHex,
  compositeHexOverBackdrop,
  type Md3TokenMap,
} from "../monet";
import type { ContainerMaterial, ContainerTone } from "../types";
import { ensureExtendedTokens, type ExtendedSemanticRole } from "./roles";

export type ConcreteMaterial = Exclude<ContainerMaterial, "inherit">;
export type MaterialTone = ContainerTone | ExtendedSemanticRole;

export interface MaterialPresetSpec {
  id: ConcreteMaterial;
  label: string;
  shortDesc: string;
  bestFor: string;
  className: string;
  usesBackdropBlur: boolean;
  elevationLevel: 0 | 1 | 2 | 3;
}

export interface MaterialBackdropOptions {
  surfaceOpacity?: number;
  backdropHex?: string | null;
  wallpaperBrightness?: number;
  glassBlurPx?: number;
}

export interface ComputedMaterialColors {
  material: ConcreteMaterial;
  tone: MaterialTone;
  rawBackgroundHex: string;
  renderedBackgroundHex: string;
  effectiveBackdropHex: string;
  backgroundAlpha: number;
  foregroundHex: string;
  mutedHex: string;
  borderHex: string;
  accentHex: string;
  usesBackdropBlur: boolean;
  blurPx: number;
}

export const CORE_CONTAINER_TONES: readonly ContainerTone[] = [
  "surface",
  "primary",
  "secondary",
  "tertiary",
  "error",
] as const;

export const MATERIAL_TONE_LABELS: Record<MaterialTone, { label: string; shortDesc: string }> = {
  surface: { label: "常规中性", shortDesc: "适合长篇正文与多数内容区块" },
  primary: { label: "主强调", shortDesc: "用于重要入口与核心行动提示" },
  secondary: { label: "次级柔和", shortDesc: "用于补充信息与分类卡片" },
  tertiary: { label: "点睛彩韵", shortDesc: "用于精选推荐与特色板块点缀" },
  error: { label: "警示提醒", shortDesc: "用于重要风险与异常状态告知" },
  success: { label: "成功通过", shortDesc: "用于完成确认与正常状态提示" },
  info: { label: "信息通知", shortDesc: "用于公告说明与引导提示" },
  warning: { label: "留意提醒", shortDesc: "用于需要注意的非阻断提示" },
};

export const MATERIAL_PRESETS: readonly MaterialPresetSpec[] = [
  {
    id: "solid",
    label: "纯色平面",
    shortDesc: "实心不透明表面，轮廓克制清晰，不受壁纸复杂纹理干扰。",
    bestFor: "长篇阅读、表单编辑、参数表格",
    className: "tp-mat--solid",
    usesBackdropBlur: false,
    elevationLevel: 0,
  },
  {
    id: "tonal",
    label: "柔和色调面",
    shortDesc: "带有柔和主题色浸润的色块容器，不靠厚重阴影就能区分层次。",
    bestFor: "功能分区、说明摘要、辅助侧栏",
    className: "tp-mat--tonal",
    usesBackdropBlur: false,
    elevationLevel: 1,
  },
  {
    id: "raised",
    label: "轻浮层卡片",
    shortDesc: "高亮抬升的表面搭配顶部柔光边界，触感轻盈立体。",
    bestFor: "快捷入口、精选作品、交互卡片",
    className: "tp-mat--raised",
    usesBackdropBlur: false,
    elevationLevel: 2,
  },
  {
    id: "glass",
    label: "通透毛玻璃",
    shortDesc: "单层磨砂半透明材质，让壁纸色彩柔和透出并守住正文清晰度。",
    bestFor: "壁纸背景首页、顶部导航、概览卡片",
    className: "tp-mat--glass",
    usesBackdropBlur: true,
    elevationLevel: 2,
  },
  {
    id: "emphasis",
    label: "重点强调面",
    shortDesc: "饱满强调底色配高对比文字，第一时间聚焦访客视线。",
    bestFor: "首屏核心横幅、关键公告、行动号召",
    className: "tp-mat--emphasis",
    usesBackdropBlur: false,
    elevationLevel: 3,
  },
] as const;

export const MATERIAL_PRESET_MAP: Record<ConcreteMaterial, MaterialPresetSpec> = {
  solid: MATERIAL_PRESETS[0]!,
  tonal: MATERIAL_PRESETS[1]!,
  raised: MATERIAL_PRESETS[2]!,
  glass: MATERIAL_PRESETS[3]!,
  emphasis: MATERIAL_PRESETS[4]!,
};

export function resolveMaterialPreset(
  material: ContainerMaterial | undefined,
  hasWallpaperBackdrop = false,
): ConcreteMaterial {
  if (!material || material === "inherit") {
    return hasWallpaperBackdrop ? "glass" : "solid";
  }
  return material;
}

function getToken(tokens: Md3TokenMap, key: string, fallback: string): string {
  return tokens[key] ?? fallback;
}

interface TonePalettePair {
  containerBg: string;
  onContainerFg: string;
  emphasisBg: string;
  onEmphasisFg: string;
  accent: string;
}

function resolveTonePair(tokens: Md3TokenMap, tone: MaterialTone): TonePalettePair {
  if (tone === "surface") {
    return {
      containerBg: getToken(tokens, "--md-sys-color-surface-container-low", "#f6f6fa"),
      onContainerFg: getToken(tokens, "--md-sys-color-on-surface", "#1a1b20"),
      emphasisBg: getToken(tokens, "--md-sys-color-surface-container-highest", "#e4e6ef"),
      onEmphasisFg: getToken(tokens, "--md-sys-color-on-surface", "#1a1b20"),
      accent: getToken(tokens, "--md-sys-color-primary", "#4f639a"),
    };
  }

  return {
    containerBg: getToken(tokens, `--md-sys-color-${tone}-container`, "#dbe1ff"),
    onContainerFg: getToken(tokens, `--md-sys-color-on-${tone}-container`, "#0d1c47"),
    emphasisBg: getToken(tokens, `--md-sys-color-${tone}`, "#4f639a"),
    onEmphasisFg: getToken(tokens, `--md-sys-color-on-${tone}`, "#ffffff"),
    accent: getToken(tokens, `--md-sys-color-${tone}`, "#4f639a"),
  };
}

/**
 * Computes the exact rendered background hex (alpha-composited over the darkened backdrop
 * whenever translucent), foreground hex, muted text hex, and border hex for any
 * `(material, tone)` combination.
 */
export function computeMaterialSurfaceColors(
  rawTokens: Md3TokenMap,
  material: ContainerMaterial,
  tone: MaterialTone,
  backdropOptions?: MaterialBackdropOptions,
): ComputedMaterialColors {
  const tokens = ensureExtendedTokens(rawTokens);
  const rawBackdrop = backdropOptions?.backdropHex ?? null;
  const resolvedMaterial = resolveMaterialPreset(material, Boolean(rawBackdrop));
  const surfaceOpacity = Math.max(0.55, Math.min(1, backdropOptions?.surfaceOpacity ?? 0.9));
  const wallpaperBrightness = Math.max(0.2, Math.min(1.2, backdropOptions?.wallpaperBrightness ?? 1));
  const blurPx = resolvedMaterial === "glass" ? Math.max(0, Math.min(36, backdropOptions?.glassBlurPx ?? 18)) : 0;

  const pageSurface = getToken(tokens, "--md-sys-color-surface", "#f6f6fa");
  const effectiveBackdropHex = rawBackdrop
    ? applyBrightnessToHex(rawBackdrop, wallpaperBrightness)
    : pageSurface;

  const pair = resolveTonePair(tokens, tone);
  const onSurfaceVariant = getToken(tokens, "--md-sys-color-on-surface-variant", "#44474f");
  const outlineVariant = getToken(tokens, "--md-sys-color-outline-variant", "#c4c6d0");
  const surfaceContainer = getToken(tokens, "--md-sys-color-surface-container", "#efeff6");
  const surfaceBright = getToken(tokens, "--md-sys-color-surface-bright", "#faf9fe");

  let rawBackgroundHex = pair.containerBg;
  let backgroundAlpha = 1;
  let foregroundHex = pair.onContainerFg;
  let mutedHex = tone === "surface" ? onSurfaceVariant : pair.onContainerFg;
  let borderHex = outlineVariant;

  switch (resolvedMaterial) {
    case "solid": {
      rawBackgroundHex = pair.containerBg;
      backgroundAlpha = 1;
      foregroundHex = pair.onContainerFg;
      mutedHex = tone === "surface" ? onSurfaceVariant : pair.onContainerFg;
      borderHex = tone === "surface" ? outlineVariant : compositeHexOverBackdrop(pair.accent, 0.28, pair.containerBg);
      break;
    }
    case "tonal": {
      rawBackgroundHex = tone === "surface" ? surfaceContainer : pair.containerBg;
      backgroundAlpha = 1;
      foregroundHex = pair.onContainerFg;
      mutedHex = tone === "surface" ? onSurfaceVariant : pair.onContainerFg;
      borderHex = compositeHexOverBackdrop(pair.accent, tone === "surface" ? 0.16 : 0.34, rawBackgroundHex);
      break;
    }
    case "raised": {
      rawBackgroundHex = tone === "surface" ? surfaceBright : pair.containerBg;
      backgroundAlpha = 1;
      foregroundHex = pair.onContainerFg;
      mutedHex = tone === "surface" ? onSurfaceVariant : pair.onContainerFg;
      borderHex = tone === "surface"
        ? compositeHexOverBackdrop(outlineVariant, 0.72, surfaceBright)
        : compositeHexOverBackdrop(pair.accent, 0.38, pair.containerBg);
      break;
    }
    case "glass": {
      rawBackgroundHex = pair.containerBg;
      backgroundAlpha = tone === "surface" ? surfaceOpacity : Math.min(0.97, surfaceOpacity + 0.03);
      foregroundHex = pair.onContainerFg;
      mutedHex = tone === "surface" ? onSurfaceVariant : pair.onContainerFg;
      borderHex = tone === "surface"
        ? compositeHexOverBackdrop(outlineVariant, 0.65, effectiveBackdropHex)
        : compositeHexOverBackdrop(pair.accent, 0.42, pair.containerBg);
      break;
    }
    case "emphasis": {
      rawBackgroundHex = pair.emphasisBg;
      backgroundAlpha = 1;
      foregroundHex = pair.onEmphasisFg;
      mutedHex = tone === "surface" ? onSurfaceVariant : pair.onEmphasisFg;
      borderHex = pair.accent;
      break;
    }
  }

  const renderedBackgroundHex =
    backgroundAlpha < 1
      ? compositeHexOverBackdrop(rawBackgroundHex, backgroundAlpha, effectiveBackdropHex)
      : rawBackgroundHex;

  return {
    material: resolvedMaterial,
    tone,
    rawBackgroundHex,
    renderedBackgroundHex,
    effectiveBackdropHex,
    backgroundAlpha,
    foregroundHex,
    mutedHex,
    borderHex,
    accentHex: pair.accent,
    usesBackdropBlur: resolvedMaterial === "glass",
    blurPx,
  };
}
