/**
 * Tonalis Press — Official Monet Dynamic Color Engine
 * Built directly on Google's @material/material-color-utilities (Apache-2.0).
 * Never uses fixed palette snapping: computes continuous 360° HCT schemes
 * and full 45+ MD3 dynamic color roles for light & dark modes.
 */
import {
  Hct,
  MaterialDynamicColors,
  QuantizerCelebi,
  SchemeContent,
  SchemeExpressive,
  SchemeFidelity,
  SchemeMonochrome,
  SchemeNeutral,
  SchemeTonalSpot,
  SchemeVibrant,
  Score,
  argbFromHex,
  argbFromRgb,
  blueFromArgb,
  greenFromArgb,
  hexFromArgb,
  redFromArgb,
  type DynamicScheme,
} from "@material/material-color-utilities";
import type { MonetVariant, ThemeConfig } from "./types";
import { isValidHexColor } from "./validation";

const dynamicColors = new MaterialDynamicColors();

export interface Md3TokenMap {
  [cssVar: string]: string;
}

export function createDynamicScheme(
  seedHex: string,
  variant: MonetVariant,
  isDark: boolean,
  contrastLevel = 0,
): DynamicScheme {
  const safeHex = isValidHexColor(seedHex) ? seedHex : "#4f639a";
  const clampedContrast = Math.max(-1, Math.min(1, Number.isFinite(contrastLevel) ? contrastLevel : 0));
  const hct = Hct.fromInt(argbFromHex(safeHex));

  switch (variant) {
    case "expressive":
      return new SchemeExpressive(hct, isDark, clampedContrast);
    case "vibrant":
      return new SchemeVibrant(hct, isDark, clampedContrast);
    case "fidelity":
      return new SchemeFidelity(hct, isDark, clampedContrast);
    case "content":
      return new SchemeContent(hct, isDark, clampedContrast);
    case "neutral":
      return new SchemeNeutral(hct, isDark, clampedContrast);
    case "monochrome":
      return new SchemeMonochrome(hct, isDark, clampedContrast);
    case "tonal_spot":
    default:
      return new SchemeTonalSpot(hct, isDark, clampedContrast);
  }
}

function rgbTriplet(argb: number): string {
  return `${redFromArgb(argb)}, ${greenFromArgb(argb)}, ${blueFromArgb(argb)}`;
}

export function generateMd3Tokens(
  seedHex: string,
  variant: MonetVariant,
  isDark: boolean,
  contrastLevel = 0,
): Md3TokenMap {
  const scheme = createDynamicScheme(seedHex, variant, isDark, contrastLevel);

  const roleEntries: Array<[string, number]> = [
    ["background", dynamicColors.background().getArgb(scheme)],
    ["on-background", dynamicColors.onBackground().getArgb(scheme)],
    ["surface", dynamicColors.surface().getArgb(scheme)],
    ["surface-dim", dynamicColors.surfaceDim().getArgb(scheme)],
    ["surface-bright", dynamicColors.surfaceBright().getArgb(scheme)],
    ["surface-container-lowest", dynamicColors.surfaceContainerLowest().getArgb(scheme)],
    ["surface-container-low", dynamicColors.surfaceContainerLow().getArgb(scheme)],
    ["surface-container", dynamicColors.surfaceContainer().getArgb(scheme)],
    ["surface-container-high", dynamicColors.surfaceContainerHigh().getArgb(scheme)],
    ["surface-container-highest", dynamicColors.surfaceContainerHighest().getArgb(scheme)],
    ["on-surface", dynamicColors.onSurface().getArgb(scheme)],
    ["surface-variant", dynamicColors.surfaceVariant().getArgb(scheme)],
    ["on-surface-variant", dynamicColors.onSurfaceVariant().getArgb(scheme)],
    ["outline", dynamicColors.outline().getArgb(scheme)],
    ["outline-variant", dynamicColors.outlineVariant().getArgb(scheme)],
    ["inverse-surface", dynamicColors.inverseSurface().getArgb(scheme)],
    ["inverse-on-surface", dynamicColors.inverseOnSurface().getArgb(scheme)],
    ["shadow", dynamicColors.shadow().getArgb(scheme)],
    ["scrim", dynamicColors.scrim().getArgb(scheme)],
    ["surface-tint", dynamicColors.surfaceTint().getArgb(scheme)],
    ["primary", dynamicColors.primary().getArgb(scheme)],
    ["on-primary", dynamicColors.onPrimary().getArgb(scheme)],
    ["primary-container", dynamicColors.primaryContainer().getArgb(scheme)],
    ["on-primary-container", dynamicColors.onPrimaryContainer().getArgb(scheme)],
    ["inverse-primary", dynamicColors.inversePrimary().getArgb(scheme)],
    ["primary-fixed", dynamicColors.primaryFixed().getArgb(scheme)],
    ["primary-fixed-dim", dynamicColors.primaryFixedDim().getArgb(scheme)],
    ["on-primary-fixed", dynamicColors.onPrimaryFixed().getArgb(scheme)],
    ["on-primary-fixed-variant", dynamicColors.onPrimaryFixedVariant().getArgb(scheme)],
    ["secondary", dynamicColors.secondary().getArgb(scheme)],
    ["on-secondary", dynamicColors.onSecondary().getArgb(scheme)],
    ["secondary-container", dynamicColors.secondaryContainer().getArgb(scheme)],
    ["on-secondary-container", dynamicColors.onSecondaryContainer().getArgb(scheme)],
    ["secondary-fixed", dynamicColors.secondaryFixed().getArgb(scheme)],
    ["secondary-fixed-dim", dynamicColors.secondaryFixedDim().getArgb(scheme)],
    ["on-secondary-fixed", dynamicColors.onSecondaryFixed().getArgb(scheme)],
    ["on-secondary-fixed-variant", dynamicColors.onSecondaryFixedVariant().getArgb(scheme)],
    ["tertiary", dynamicColors.tertiary().getArgb(scheme)],
    ["on-tertiary", dynamicColors.onTertiary().getArgb(scheme)],
    ["tertiary-container", dynamicColors.tertiaryContainer().getArgb(scheme)],
    ["on-tertiary-container", dynamicColors.onTertiaryContainer().getArgb(scheme)],
    ["tertiary-fixed", dynamicColors.tertiaryFixed().getArgb(scheme)],
    ["tertiary-fixed-dim", dynamicColors.tertiaryFixedDim().getArgb(scheme)],
    ["on-tertiary-fixed", dynamicColors.onTertiaryFixed().getArgb(scheme)],
    ["on-tertiary-fixed-variant", dynamicColors.onTertiaryFixedVariant().getArgb(scheme)],
    ["error", dynamicColors.error().getArgb(scheme)],
    ["on-error", dynamicColors.onError().getArgb(scheme)],
    ["error-container", dynamicColors.errorContainer().getArgb(scheme)],
    ["on-error-container", dynamicColors.onErrorContainer().getArgb(scheme)],
  ];

  const tokens: Md3TokenMap = {};
  for (const [role, argb] of roleEntries) {
    tokens[`--md-sys-color-${role}`] = hexFromArgb(argb);
  }

  // RGB triplets for single-layer frosted surfaces & MD3 state layers (zero hardcoded hex)
  const rgbRoles: Array<[string, number]> = [
    ["surface", dynamicColors.surface().getArgb(scheme)],
    ["surface-dim", dynamicColors.surfaceDim().getArgb(scheme)],
    ["surface-container-low", dynamicColors.surfaceContainerLow().getArgb(scheme)],
    ["surface-container", dynamicColors.surfaceContainer().getArgb(scheme)],
    ["surface-container-high", dynamicColors.surfaceContainerHigh().getArgb(scheme)],
    ["on-surface", dynamicColors.onSurface().getArgb(scheme)],
    ["primary", dynamicColors.primary().getArgb(scheme)],
    ["on-primary", dynamicColors.onPrimary().getArgb(scheme)],
    ["primary-container", dynamicColors.primaryContainer().getArgb(scheme)],
    ["on-primary-container", dynamicColors.onPrimaryContainer().getArgb(scheme)],
    ["secondary", dynamicColors.secondary().getArgb(scheme)],
    ["secondary-container", dynamicColors.secondaryContainer().getArgb(scheme)],
    ["on-secondary-container", dynamicColors.onSecondaryContainer().getArgb(scheme)],
    ["tertiary", dynamicColors.tertiary().getArgb(scheme)],
    ["tertiary-container", dynamicColors.tertiaryContainer().getArgb(scheme)],
    ["on-tertiary-container", dynamicColors.onTertiaryContainer().getArgb(scheme)],
    ["outline", dynamicColors.outline().getArgb(scheme)],
    ["outline-variant", dynamicColors.outlineVariant().getArgb(scheme)],
    ["scrim", dynamicColors.scrim().getArgb(scheme)],
  ];

  for (const [role, argb] of rgbRoles) {
    tokens[`--md-sys-color-${role}-rgb`] = rgbTriplet(argb);
  }

  return tokens;
}

function serializeDeclarations(tokens: Md3TokenMap): string {
  return Object.entries(tokens)
    .map(([k, v]) => `${k}:${v};`)
    .join("");
}

/**
 * Generates SSR inline CSS defining both light and dark Monet MD3 token sets
 * plus surface atmosphere variables, guaranteeing zero-FOUC first paint.
 */
export function generateThemeCssBlock(theme: ThemeConfig): string {
  const lightTokens = generateMd3Tokens(theme.seedColor, theme.variant, false, theme.contrastLevel);
  const darkTokens = generateMd3Tokens(theme.seedColor, theme.variant, true, theme.contrastLevel);

  const blurPx = Math.max(0, Math.min(48, Number(theme.wallpaperBlurPx) || 0));
  const dim = Math.max(0, Math.min(0.75, Number(theme.wallpaperDim) || 0));
  const wpOpacity = Math.max(0.08, Math.min(1, theme.wallpaperOpacity ?? 1)).toFixed(3);
  const brightness = Math.max(0.25, 1 - dim).toFixed(3);
  const opacity = Math.max(0.6, Math.min(1, Number(theme.surfaceOpacity) || 0.9)).toFixed(3);
  const glassBlur = Math.max(0, Math.min(36, theme.glassBlurPx ?? 18));

  return [
    `:root,:root[data-theme="light"]{${serializeDeclarations(lightTokens)}--tp-wallpaper-blur:${blurPx}px;--tp-wallpaper-brightness:${brightness};--tp-wallpaper-opacity:${wpOpacity};--tp-surface-opacity:${opacity};--tp-glass-blur:${glassBlur}px;}`,
    `:root[data-theme="dark"]{${serializeDeclarations(darkTokens)}--tp-wallpaper-blur:${blurPx}px;--tp-wallpaper-brightness:${Math.max(0.22, Number(brightness) - 0.14).toFixed(3)};--tp-wallpaper-opacity:${wpOpacity};--tp-surface-opacity:${opacity};--tp-glass-blur:${glassBlur}px;}`,
    `@media (prefers-color-scheme:dark){:root:not([data-theme="light"]){${serializeDeclarations(darkTokens)}}}`,
  ].join("\n");
}

/**
 * Runs the full official Google Monet extraction pipeline on RGBA image bytes:
 * RGBA pixels -> QuantizerCelebi (128 clusters) -> Score.score (top 3-4 distinct seeds).
 */
export function extractCandidateSeedsFromRgba(
  rgba: Uint8ClampedArray,
  desired = 4,
  fallbackHex = "#4f639a",
): string[] {
  const pixels: number[] = [];
  for (let i = 0; i < rgba.length; i += 4) {
    const a = rgba[i + 3] ?? 255;
    if (a < 200) continue;
    const r = rgba[i] ?? 0;
    const g = rgba[i + 1] ?? 0;
    const b = rgba[i + 2] ?? 0;
    pixels.push(argbFromRgb(r, g, b));
  }

  if (pixels.length === 0) {
    return [fallbackHex];
  }

  const quantized = QuantizerCelebi.quantize(pixels, 128);
  const fallbackArgb = argbFromHex(isValidHexColor(fallbackHex) ? fallbackHex : "#4f639a");
  const ranked = Score.score(quantized, {
    desired: Math.max(1, Math.min(6, desired)),
    fallbackColorARGB: fallbackArgb,
    filter: true,
  });

  const unique: string[] = [];
  for (const argb of ranked) {
    const hex = hexFromArgb(argb).toLowerCase();
    if (!unique.includes(hex)) {
      unique.push(hex);
    }
  }

  return unique.length > 0 ? unique : [fallbackHex];
}

export function interpolateHexColor(fromHex: string, toHex: string, t: number): string {
  const clamped = Math.max(0, Math.min(1, t));
  if (clamped <= 0) return fromHex;
  if (clamped >= 1) return toHex;
  // Perceptual HCT-space interpolation (prevents muddy desaturated midpoints between vivid hues)
  const fromHct = Hct.fromInt(argbFromHex(fromHex));
  const toHct = Hct.fromInt(argbFromHex(toHex));

  // Shortest angular arc along the 360-degree hue wheel (skip hue swing for near-achromatic colors)
  let hue: number;
  if (fromHct.chroma < 4) {
    hue = toHct.hue;
  } else if (toHct.chroma < 4) {
    hue = fromHct.hue;
  } else {
    let delta = ((toHct.hue - fromHct.hue + 540) % 360) - 180;
    hue = (fromHct.hue + delta * clamped + 360) % 360;
  }

  const chroma = fromHct.chroma + (toHct.chroma - fromHct.chroma) * clamped;
  const tone = fromHct.tone + (toHct.tone - fromHct.tone) * clamped;
  return hexFromArgb(Hct.from(hue, Math.max(0, chroma), Math.max(0, Math.min(100, tone))).toInt());
}

export function interpolateRgbTriplet(fromHex: string, toHex: string, t: number): string {
  const hex = interpolateHexColor(fromHex, toHex, t);
  const argb = argbFromHex(hex);
  return `${redFromArgb(argb)}, ${greenFromArgb(argb)}, ${blueFromArgb(argb)}`;
}

export const MONET_VARIANTS: Array<{ id: MonetVariant; label: string; description: string }> = [
  { id: "tonal_spot", label: "Tonal Spot", description: "Pixel 经典平衡，低对比舒适色阶" },
  { id: "expressive", label: "Expressive", description: "Material 3 Expressive 大胆撞色表现力" },
  { id: "vibrant", label: "Vibrant", description: "高饱和活力色阶，鲜明张力" },
  { id: "fidelity", label: "Fidelity", description: "高度忠实于壁纸/种子原色" },
  { id: "content", label: "Content", description: "围绕媒体内容自然展开的柔和色阶" },
  { id: "neutral", label: "Neutral", description: "极简低饱和中性优雅风格" },
  { id: "monochrome", label: "Monochrome", description: "纯粹单色灰度高雅对比" },
];
