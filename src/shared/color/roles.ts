/**
 * Tonalis Press — Extended Material Design 3 Color Role Registry & Harmonized Semantic Tokens
 *
 * Extends Google's official @material/material-color-utilities dynamic scheme with
 * HCT-harmonized `success`, `info`, and `warning` semantic role families so status colors
 * stay perceptually coherent with any user wallpaper or seed color across light, dark,
 * and elevated-contrast modes.
 */
import {
  Blend,
  DislikeAnalyzer,
  Hct,
  TonalPalette,
  argbFromHex,
  blueFromArgb,
  greenFromArgb,
  hexFromArgb,
  redFromArgb,
} from "@material/material-color-utilities";
import {
  contrastRatioHex,
  generateMd3Tokens,
  relativeLuminanceHex,
  type Md3TokenMap,
} from "../monet";
import type { MonetVariant } from "../types";
import { isValidHexColor } from "../validation";

export type ExtendedSemanticRole = "success" | "info" | "warning";

export type CoreColorRoleId =
  | "surface"
  | "on-surface"
  | "on-surface-variant"
  | "primary"
  | "secondary"
  | "tertiary"
  | "error"
  | "success"
  | "info"
  | "warning"
  | "outline"
  | "outline-variant";

export type ColorRoleCategory = "surface" | "brand" | "status" | "border";

export interface ColorRoleDoc {
  id: CoreColorRoleId;
  name: string;
  category: ColorRoleCategory;
  categoryLabel: string;
  usage: string;
  pairingRule: string;
  bgVar: string;
  fgVar: string;
  containerBgVar?: string;
  containerFgVar?: string;
}

export interface SemanticRoleTokenSet {
  role: ExtendedSemanticRole;
  main: string;
  onMain: string;
  container: string;
  onContainer: string;
}

interface SemanticAnchorSpec {
  role: ExtendedSemanticRole;
  hue: number;
  chroma: number;
  tone: number;
}

const SEMANTIC_ANCHORS: readonly SemanticAnchorSpec[] = [
  { role: "success", hue: 145, chroma: 50, tone: 46 },
  { role: "info", hue: 232, chroma: 50, tone: 48 },
  { role: "warning", hue: 72, chroma: 60, tone: 56 },
] as const;

function rgbTripletFromHex(hex: string): string {
  const argb = argbFromHex(hex);
  return `${redFromArgb(argb)}, ${greenFromArgb(argb)}, ${blueFromArgb(argb)}`;
}

function chromaMultiplierForVariant(variant: MonetVariant): number {
  switch (variant) {
    case "monochrome":
      return 0.44;
    case "neutral":
      return 0.72;
    case "vibrant":
    case "expressive":
      return 1.08;
    case "fidelity":
    case "content":
    case "tonal_spot":
    default:
      return 1.0;
  }
}

/**
 * Adjusts a candidate HCT tone along the tonal palette until its rendered sRGB hex
 * meets `minRatio` against `referenceHex`, walking toward darker or lighter tones.
 */
function solveContrastingToneHex(
  palette: TonalPalette,
  startTone: number,
  referenceHex: string,
  direction: "darker" | "lighter",
  minRatio: number,
): string {
  const clampTone = (t: number) => Math.max(0, Math.min(100, Math.round(t)));
  let tone = clampTone(startTone);
  let bestHex = hexFromArgb(palette.tone(tone));
  let bestRatio = contrastRatioHex(bestHex, referenceHex);

  if (bestRatio >= minRatio) {
    return bestHex;
  }

  const step = direction === "darker" ? -2 : 2;
  while (tone > 0 && tone < 100) {
    tone = clampTone(tone + step);
    const candidateHex = hexFromArgb(palette.tone(tone));
    const ratio = contrastRatioHex(candidateHex, referenceHex);
    if (ratio > bestRatio) {
      bestRatio = ratio;
      bestHex = candidateHex;
    }
    if (ratio >= minRatio) {
      return candidateHex;
    }
    if (tone === 0 || tone === 100) break;
  }

  return bestHex;
}

/**
 * Harmonizes a single semantic role (`success` | `info` | `warning`) against the active
 * seed color in HCT space and generates contrast-verified main and container pairs.
 */
export function deriveHarmonizedSemanticRole(
  role: ExtendedSemanticRole,
  seedHex: string,
  variant: MonetVariant,
  isDark: boolean,
  contrastLevel = 0,
  surfaceReferenceHex?: string,
): SemanticRoleTokenSet {
  const anchor = SEMANTIC_ANCHORS.find((item) => item.role === role) ?? SEMANTIC_ANCHORS[0]!;
  const safeSeed = isValidHexColor(seedHex) ? seedHex : "#4f639a";
  const clampedContrast = Math.max(-1, Math.min(1, Number.isFinite(contrastLevel) ? contrastLevel : 0));
  const boost = Math.max(0, clampedContrast);

  const anchorArgb = Hct.from(anchor.hue, anchor.chroma, anchor.tone).toInt();
  const sourceArgb = argbFromHex(safeSeed);
  const harmonizedArgb = Blend.harmonize(anchorArgb, sourceArgb);
  const harmonizedHct = Hct.fromInt(harmonizedArgb);

  const scaledChroma = Math.max(16, Math.min(72, harmonizedHct.chroma * chromaMultiplierForVariant(variant)));
  const cleanedHct = DislikeAnalyzer.fixIfDisliked(
    Hct.from(harmonizedHct.hue, scaledChroma, harmonizedHct.tone),
  );
  const palette = TonalPalette.fromHueAndChroma(cleanedHct.hue, cleanedHct.chroma);

  const textTarget = boost >= 0.5 ? 7.0 : 4.8;
  const surfaceRef = surfaceReferenceHex || (isDark ? "#121318" : "#f7f8fc");

  if (!isDark) {
    // Light mode: dark accent for text/buttons, pale tinted container with deep ink
    const initialMainTone = Math.max(16, Math.round((role === "warning" ? 36 : 40) - boost * 14));
    const main = solveContrastingToneHex(palette, initialMainTone, surfaceRef, "darker", Math.min(textTarget, 5.2));
    const onMain = solveContrastingToneHex(palette, 99, main, "lighter", textTarget);
    const containerTone = Math.min(95, Math.round(91 + boost * 3));
    const container = hexFromArgb(palette.tone(containerTone));
    const initialOnContainerTone = Math.max(4, Math.round(14 - boost * 9));
    const onContainer = solveContrastingToneHex(palette, initialOnContainerTone, container, "darker", textTarget);

    return { role, main, onMain, container, onContainer };
  }

  // Dark mode: luminous accent for text/buttons, deep tinted container with bright ink
  const initialMainTone = Math.min(93, Math.round(80 + boost * 10));
  const main = solveContrastingToneHex(palette, initialMainTone, surfaceRef, "lighter", Math.min(textTarget, 5.5));
  const initialOnMainTone = Math.max(4, Math.round(18 - boost * 10));
  const onMain = solveContrastingToneHex(palette, initialOnMainTone, main, "darker", textTarget);
  const containerTone = Math.max(16, Math.round(28 - boost * 8));
  const container = hexFromArgb(palette.tone(containerTone));
  const initialOnContainerTone = Math.min(98, Math.round(90 + boost * 7));
  const onContainer = solveContrastingToneHex(palette, initialOnContainerTone, container, "lighter", textTarget);

  return { role, main, onMain, container, onContainer };
}

const EXTENDED_TOKEN_CACHE = new Map<string, Md3TokenMap>();
const MAX_EXTENDED_CACHE_ENTRIES = 64;

/**
 * Generates the full Material Design 3 token map PLUS HCT-harmonized `success`, `info`,
 * and `warning` semantic color roles and their `-rgb` triplets for translucent layers.
 */
export function generateExtendedMd3Tokens(
  seedHex: string,
  variant: MonetVariant,
  isDark: boolean,
  contrastLevel = 0,
): Md3TokenMap {
  const clampedContrast = Math.max(-1, Math.min(1, Number.isFinite(contrastLevel) ? contrastLevel : 0));
  const cacheKey = `${seedHex.toLowerCase()}|${variant}|${isDark ? 1 : 0}|${clampedContrast.toFixed(2)}`;
  const cached = EXTENDED_TOKEN_CACHE.get(cacheKey);
  if (cached) {
    return { ...cached };
  }

  const baseTokens = generateMd3Tokens(seedHex, variant, isDark, clampedContrast);
  const surfaceRef = baseTokens["--md-sys-color-surface-container-low"] ?? baseTokens["--md-sys-color-surface"];

  const extended: Md3TokenMap = { ...baseTokens };
  for (const anchor of SEMANTIC_ANCHORS) {
    const derived = deriveHarmonizedSemanticRole(
      anchor.role,
      seedHex,
      variant,
      isDark,
      clampedContrast,
      surfaceRef,
    );
    const r = anchor.role;
    extended[`--md-sys-color-${r}`] = derived.main;
    extended[`--md-sys-color-on-${r}`] = derived.onMain;
    extended[`--md-sys-color-${r}-container`] = derived.container;
    extended[`--md-sys-color-on-${r}-container`] = derived.onContainer;

    extended[`--md-sys-color-${r}-rgb`] = rgbTripletFromHex(derived.main);
    extended[`--md-sys-color-on-${r}-rgb`] = rgbTripletFromHex(derived.onMain);
    extended[`--md-sys-color-${r}-container-rgb`] = rgbTripletFromHex(derived.container);
    extended[`--md-sys-color-on-${r}-container-rgb`] = rgbTripletFromHex(derived.onContainer);
  }

  if (EXTENDED_TOKEN_CACHE.size >= MAX_EXTENDED_CACHE_ENTRIES) {
    const oldest = EXTENDED_TOKEN_CACHE.keys().next().value;
    if (oldest) EXTENDED_TOKEN_CACHE.delete(oldest);
  }
  EXTENDED_TOKEN_CACHE.set(cacheKey, extended);

  return { ...extended };
}

/**
 * Guarantees that any `Md3TokenMap` passed to contrast audits, material previews, or
 * state matrices includes the harmonized `success`, `info`, and `warning` token families.
 */
export function ensureExtendedTokens(
  tokens: Md3TokenMap,
  options?: {
    seedHex?: string;
    variant?: MonetVariant;
    isDark?: boolean;
    contrastLevel?: number;
  },
): Md3TokenMap {
  if (
    tokens["--md-sys-color-success"] &&
    tokens["--md-sys-color-on-success-container"] &&
    tokens["--md-sys-color-info"] &&
    tokens["--md-sys-color-on-info-container"] &&
    tokens["--md-sys-color-warning"] &&
    tokens["--md-sys-color-on-warning-container"]
  ) {
    return tokens;
  }

  const surfaceHex = tokens["--md-sys-color-surface"] ?? "#f6f6fa";
  const inferredDark = options?.isDark ?? relativeLuminanceHex(surfaceHex) < 0.25;
  const seedHex =
    options?.seedHex && isValidHexColor(options.seedHex)
      ? options.seedHex
      : tokens["--md-sys-color-primary"] && isValidHexColor(tokens["--md-sys-color-primary"])
        ? tokens["--md-sys-color-primary"]
        : "#4f639a";
  const variant: MonetVariant = options?.variant ?? "tonal_spot";
  const contrastLevel = options?.contrastLevel ?? 0;

  const merged: Md3TokenMap = { ...tokens };
  for (const anchor of SEMANTIC_ANCHORS) {
    const derived = deriveHarmonizedSemanticRole(
      anchor.role,
      seedHex,
      variant,
      inferredDark,
      contrastLevel,
      tokens["--md-sys-color-surface-container-low"] ?? surfaceHex,
    );
    const r = anchor.role;
    merged[`--md-sys-color-${r}`] ??= derived.main;
    merged[`--md-sys-color-on-${r}`] ??= derived.onMain;
    merged[`--md-sys-color-${r}-container`] ??= derived.container;
    merged[`--md-sys-color-on-${r}-container`] ??= derived.onContainer;

    merged[`--md-sys-color-${r}-rgb`] ??= rgbTripletFromHex(derived.main);
    merged[`--md-sys-color-on-${r}-rgb`] ??= rgbTripletFromHex(derived.onMain);
    merged[`--md-sys-color-${r}-container-rgb`] ??= rgbTripletFromHex(derived.container);
    merged[`--md-sys-color-on-${r}-container-rgb`] ??= rgbTripletFromHex(derived.onContainer);
  }
  return merged;
}

/**
 * Plain-Chinese semantic color role documentation for site owners and editors.
 * Covers core surface, typography, brand hierarchy, harmonized status roles, and borders.
 */
export const COLOR_ROLE_DOCS: readonly ColorRoleDoc[] = [
  {
    id: "surface",
    name: "页面画布背景",
    category: "surface",
    categoryLabel: "表面与文字",
    usage: "构成整站背景与基础卡片底面，承担大部分视觉留白，让内容阅读更轻松。",
    pairingRule: "搭配主要正文文字和辅助说明文字使用；多层嵌套时逐级切换浅中深表面层级。",
    bgVar: "--md-sys-color-surface",
    fgVar: "--md-sys-color-on-surface",
    containerBgVar: "--md-sys-color-surface-container-low",
    containerFgVar: "--md-sys-color-on-surface",
  },
  {
    id: "on-surface",
    name: "主要正文文字",
    category: "surface",
    categoryLabel: "表面与文字",
    usage: "用于标题、正文段落、核心数值与主要图标，保证在常规表面上始终清晰锐利。",
    pairingRule: "优先放置在页面画布与常规卡片底面上，避免直接叠放在深饱和强调色上。",
    bgVar: "--md-sys-color-surface-container-low",
    fgVar: "--md-sys-color-on-surface",
  },
  {
    id: "on-surface-variant",
    name: "辅助说明文字",
    category: "surface",
    categoryLabel: "表面与文字",
    usage: "用于发布时间、次要说明、表单提示语与辅助图标，帮助拉开信息主次。",
    pairingRule: "仅放置在常规表面层上；叠加毛玻璃壁纸时需保证足够不透明度以维持清晰度。",
    bgVar: "--md-sys-color-surface-container-low",
    fgVar: "--md-sys-color-on-surface-variant",
  },
  {
    id: "primary",
    name: "主强调色",
    category: "brand",
    categoryLabel: "品牌与层次",
    usage: "用于全站最重要的操作按钮、当前激活导航、焦点环与首屏核心行动号召。",
    pairingRule: "主按钮使用主强调底色配亮白前景，大面积重点卡片优先改用柔和主强调容器色。",
    bgVar: "--md-sys-color-primary",
    fgVar: "--md-sys-color-on-primary",
    containerBgVar: "--md-sys-color-primary-container",
    containerFgVar: "--md-sys-color-on-primary-container",
  },
  {
    id: "secondary",
    name: "次级支撑色",
    category: "brand",
    categoryLabel: "品牌与层次",
    usage: "用于次要操作按钮、筛选标签、分类徽章与温和的功能分区，不抢占主按钮视线。",
    pairingRule: "常用次级容器底色搭配次级容器前景文字，在页面中可适当多处复用。",
    bgVar: "--md-sys-color-secondary",
    fgVar: "--md-sys-color-on-secondary",
    containerBgVar: "--md-sys-color-secondary-container",
    containerFgVar: "--md-sys-color-on-secondary-container",
  },
  {
    id: "tertiary",
    name: "点睛强调色",
    category: "brand",
    categoryLabel: "品牌与层次",
    usage: "用于精选推荐角标、特色图形徽章或创意板块点缀，为页面带来生动对比与呼吸感。",
    pairingRule: "保持小面积克制使用，大区块请使用点睛容器底色并严格搭配点睛容器文字。",
    bgVar: "--md-sys-color-tertiary",
    fgVar: "--md-sys-color-on-tertiary",
    containerBgVar: "--md-sys-color-tertiary-container",
    containerFgVar: "--md-sys-color-on-tertiary-container",
  },
  {
    id: "error",
    name: "错误与警示色",
    category: "status",
    categoryLabel: "状态反馈",
    usage: "用于表单填写报错、危险删除确认、访问异常提示与对比度不达标提醒。",
    pairingRule: "错误提示块使用错误容器底色配错误容器文字，同时必须配清楚的文字说明，不能只靠颜色。",
    bgVar: "--md-sys-color-error",
    fgVar: "--md-sys-color-on-error",
    containerBgVar: "--md-sys-color-error-container",
    containerFgVar: "--md-sys-color-on-error-container",
  },
  {
    id: "success",
    name: "成功与通过色",
    category: "status",
    categoryLabel: "状态反馈",
    usage: "由当前主题色自然调和生成，用于保存成功、校验通过、运行正常与达标徽章。",
    pairingRule: "提示条与标签使用成功容器底色配成功容器文字，主色用于勾选图标与强调边线。",
    bgVar: "--md-sys-color-success",
    fgVar: "--md-sys-color-on-success",
    containerBgVar: "--md-sys-color-success-container",
    containerFgVar: "--md-sys-color-on-success-container",
  },
  {
    id: "info",
    name: "提示与通知色",
    category: "status",
    categoryLabel: "状态反馈",
    usage: "由当前主题色自然调和生成，用于帮助说明、新功能引导与中性通知横幅。",
    pairingRule: "公告横幅使用信息容器底色配信息容器文字，在任何壁纸配色下都能与全站融为一体。",
    bgVar: "--md-sys-color-info",
    fgVar: "--md-sys-color-on-info",
    containerBgVar: "--md-sys-color-info-container",
    containerFgVar: "--md-sys-color-on-info-container",
  },
  {
    id: "warning",
    name: "留意与提醒色",
    category: "status",
    categoryLabel: "状态反馈",
    usage: "由当前主题色自然调和生成，用于待完善事项、即将过期提醒与需留意的非阻断提示。",
    pairingRule: "卡片提示使用提醒容器底色配深色或高对比提醒文字，避免浅黄文字直接叠放浅底。",
    bgVar: "--md-sys-color-warning",
    fgVar: "--md-sys-color-on-warning",
    containerBgVar: "--md-sys-color-warning-container",
    containerFgVar: "--md-sys-color-on-warning-container",
  },
  {
    id: "outline",
    name: "控件交互边框",
    category: "border",
    categoryLabel: "线条与边界",
    usage: "用于文本输入框外框、描边按钮边框、开关轨道与需要清晰识别点击范围的交互边界。",
    pairingRule: "相对所处卡片底面需保持清晰辨识度，聚焦或报错时切换为主强调色或错误警示色。",
    bgVar: "--md-sys-color-outline",
    fgVar: "--md-sys-color-surface",
    containerBgVar: "--md-sys-color-surface-container-low",
    containerFgVar: "--md-sys-color-outline",
  },
  {
    id: "outline-variant",
    name: "柔和分隔线条",
    category: "border",
    categoryLabel: "线条与边界",
    usage: "用于卡片外轮廓、表格横线、侧栏分界与装饰性分割线，保持结构整洁但不刺眼。",
    pairingRule: "适合装饰与区块划分，不应用于代替输入框等关键交互控件的清晰边界。",
    bgVar: "--md-sys-color-outline-variant",
    fgVar: "--md-sys-color-on-surface",
    containerBgVar: "--md-sys-color-surface-container-low",
    containerFgVar: "--md-sys-color-outline-variant",
  },
] as const;
