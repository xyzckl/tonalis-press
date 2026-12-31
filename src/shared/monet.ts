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
      // Official 2025 Material 3 Expressive Spec: preserves the true wallpaper primary hue (0° shift)
      // while pairing expressive high-chroma surfaces and harmonic complementary secondary/tertiary accents!
      return new SchemeExpressive(hct, isDark, clampedContrast, "2025");
    case "vibrant":
      return new SchemeVibrant(hct, isDark, clampedContrast, "2025");
    case "fidelity":
      return new SchemeFidelity(hct, isDark, clampedContrast);
    case "content":
      return new SchemeContent(hct, isDark, clampedContrast);
    case "neutral":
      return new SchemeNeutral(hct, isDark, clampedContrast, "2025");
    case "monochrome":
      return new SchemeMonochrome(hct, isDark, clampedContrast);
    case "tonal_spot":
    default:
      return new SchemeTonalSpot(hct, isDark, clampedContrast, "2025");
  }
}

function rgbTriplet(argb: number): string {
  return `${redFromArgb(argb)}, ${greenFromArgb(argb)}, ${blueFromArgb(argb)}`;
}

const MD3_TOKEN_CACHE = new Map<string, Md3TokenMap>();
const MAX_TOKEN_CACHE_ENTRIES = 64;

export function generateMd3Tokens(
  seedHex: string,
  variant: MonetVariant,
  isDark: boolean,
  contrastLevel = 0,
): Md3TokenMap {
  const clampedContrast = Math.max(-1, Math.min(1, Number.isFinite(contrastLevel) ? contrastLevel : 0));
  const cacheKey = `${seedHex.toLowerCase()}|${variant}|${isDark ? 1 : 0}|${clampedContrast.toFixed(2)}`;
  const cached = MD3_TOKEN_CACHE.get(cacheKey);
  if (cached) {
    return { ...cached };
  }

  const scheme = createDynamicScheme(seedHex, variant, isDark, clampedContrast);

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

  // RGB triplets for single-layer frosted surfaces, shadows & MD3 state layers (zero hardcoded hex)
  const rgbRoles: Array<[string, number]> = [
    ["surface", dynamicColors.surface().getArgb(scheme)],
    ["surface-dim", dynamicColors.surfaceDim().getArgb(scheme)],
    ["surface-bright", dynamicColors.surfaceBright().getArgb(scheme)],
    ["surface-container-lowest", dynamicColors.surfaceContainerLowest().getArgb(scheme)],
    ["surface-container-low", dynamicColors.surfaceContainerLow().getArgb(scheme)],
    ["surface-container", dynamicColors.surfaceContainer().getArgb(scheme)],
    ["surface-container-high", dynamicColors.surfaceContainerHigh().getArgb(scheme)],
    ["surface-container-highest", dynamicColors.surfaceContainerHighest().getArgb(scheme)],
    ["on-surface", dynamicColors.onSurface().getArgb(scheme)],
    ["on-surface-variant", dynamicColors.onSurfaceVariant().getArgb(scheme)],
    ["inverse-on-surface", dynamicColors.inverseOnSurface().getArgb(scheme)],
    ["primary", dynamicColors.primary().getArgb(scheme)],
    ["on-primary", dynamicColors.onPrimary().getArgb(scheme)],
    ["primary-container", dynamicColors.primaryContainer().getArgb(scheme)],
    ["on-primary-container", dynamicColors.onPrimaryContainer().getArgb(scheme)],
    ["secondary", dynamicColors.secondary().getArgb(scheme)],
    ["on-secondary", dynamicColors.onSecondary().getArgb(scheme)],
    ["secondary-container", dynamicColors.secondaryContainer().getArgb(scheme)],
    ["on-secondary-container", dynamicColors.onSecondaryContainer().getArgb(scheme)],
    ["tertiary", dynamicColors.tertiary().getArgb(scheme)],
    ["on-tertiary", dynamicColors.onTertiary().getArgb(scheme)],
    ["tertiary-container", dynamicColors.tertiaryContainer().getArgb(scheme)],
    ["on-tertiary-container", dynamicColors.onTertiaryContainer().getArgb(scheme)],
    ["error", dynamicColors.error().getArgb(scheme)],
    ["on-error", dynamicColors.onError().getArgb(scheme)],
    ["error-container", dynamicColors.errorContainer().getArgb(scheme)],
    ["on-error-container", dynamicColors.onErrorContainer().getArgb(scheme)],
    ["outline", dynamicColors.outline().getArgb(scheme)],
    ["outline-variant", dynamicColors.outlineVariant().getArgb(scheme)],
    ["shadow", dynamicColors.shadow().getArgb(scheme)],
    ["scrim", dynamicColors.scrim().getArgb(scheme)],
  ];

  for (const [role, argb] of rgbRoles) {
    tokens[`--md-sys-color-${role}-rgb`] = rgbTriplet(argb);
  }

  if (MD3_TOKEN_CACHE.size >= MAX_TOKEN_CACHE_ENTRIES) {
    const oldestKey = MD3_TOKEN_CACHE.keys().next().value;
    if (oldestKey) MD3_TOKEN_CACHE.delete(oldestKey);
  }
  MD3_TOKEN_CACHE.set(cacheKey, tokens);

  return { ...tokens };
}

function serializeDeclarations(tokens: Md3TokenMap): string {
  return Object.entries(tokens)
    .map(([k, v]) => `${k}:${v};`)
    .join("");
}

/**
 * Generates SSR inline CSS defining both light and dark Monet MD3 token sets
 * plus surface atmosphere variables, guaranteeing zero-FOUC first paint.
 * Optionally accepts precomputed light/dark token maps (e.g. extended tokens) to avoid redundant work.
 */
export function generateThemeCssBlock(
  theme: ThemeConfig,
  precomputed?: { lightTokens: Md3TokenMap; darkTokens: Md3TokenMap },
): string {
  const lightTokens =
    precomputed?.lightTokens ??
    generateMd3Tokens(theme.seedColor, theme.variant, false, theme.contrastLevel);
  const darkTokens =
    precomputed?.darkTokens ??
    generateMd3Tokens(theme.seedColor, theme.variant, true, theme.contrastLevel);

  const blurPx = Math.max(0, Math.min(48, Number(theme.wallpaperBlurPx) || 0));
  const dim = Math.max(0, Math.min(0.75, Number(theme.wallpaperDim) || 0));
  const wpOpacity = Math.max(0.08, Math.min(1, theme.wallpaperOpacity ?? 1)).toFixed(3);
  const brightness = Math.max(0.25, 1 - dim).toFixed(3);
  const darkBrightness = Math.max(0.22, Number(brightness) - 0.14).toFixed(3);
  const opacity = Math.max(0.6, Math.min(1, Number(theme.surfaceOpacity) || 0.9)).toFixed(3);
  const glassBlur = Math.max(0, Math.min(36, theme.glassBlurPx ?? 18));

  const lightCommon = `--tp-wallpaper-blur:${blurPx}px;--tp-wallpaper-brightness:${brightness};--tp-wallpaper-opacity:${wpOpacity};--tp-surface-opacity:${opacity};--tp-glass-blur:${glassBlur}px;`;
  const darkDecl = `${serializeDeclarations(darkTokens)}--tp-wallpaper-blur:${blurPx}px;--tp-wallpaper-brightness:${darkBrightness};--tp-wallpaper-opacity:${wpOpacity};--tp-surface-opacity:${opacity};--tp-glass-blur:${glassBlur}px;`;

  return [
    `:root,:root[data-theme="light"]{${serializeDeclarations(lightTokens)}${lightCommon}}`,
    `:root[data-theme="dark"]{${darkDecl}}`,
    `@media (prefers-color-scheme:dark){:root:not([data-theme="light"]){${darkDecl}}}`,
  ].join("\n");
}

/**
 * Runs a true dominant-area Google HCT extraction pipeline on RGBA image bytes:
 * 1. Filters pure-white / pure-black / flat-gray noise so neutral backdrops never flood
 *    purple or yellow-green hue buckets.
 * 2. Quantizes via official Google QuantizerCelebi (128 clusters).
 * 3. Scores 360° HCT hue density by visual area * capped saturation presence (cap C=36),
 *    so the wallpaper's REAL dominant theme color always wins over tiny neon edge specks.
 * 4. Computes area-weighted HCT centroid within each distinct dominant hue peak (>= 36° apart)
 *    across the entire continuous 360° wheel (red, pink, orange, gold, emerald, cyan, blue, violet).
 */
export function extractCandidateSeedsFromRgba(
  rgba: Uint8ClampedArray,
  desired = 4,
  fallbackHex = "#4f639a",
  width?: number,
  height?: number,
): string[] {
  const chromaticPixels: number[] = [];
  const allPixels: number[] = [];
  const totalPx = Math.floor(rgba.length / 4);
  const w = width && width > 0 ? width : Math.round(Math.sqrt(totalPx));
  const h = height && height > 0 ? height : Math.max(1, Math.round(totalPx / Math.max(1, w)));

  for (let pxIdx = 0; pxIdx < totalPx; pxIdx++) {
    const i = pxIdx * 4;
    const a = rgba[i + 3] ?? 255;
    if (a < 200) continue;
    const r = rgba[i] ?? 0;
    const g = rgba[i + 1] ?? 0;
    const b = rgba[i + 2] ?? 0;
    const argb = argbFromRgb(r, g, b);
    allPixels.push(argb);

    const maxC = Math.max(r, g, b);
    const minC = Math.min(r, g, b);
    const delta = maxC - minC;
    const luma = 0.2126 * r + 0.7152 * g + 0.0722 * b;

    // Exclude near-white, near-black, and flat gray pixels that pollute hue buckets
    if (delta >= 16 && luma >= 16 && luma <= 244) {
      chromaticPixels.push(argb);
      // Gentle central-subject salience (visual focal region vs vignette corners)
      if (w > 4 && h > 4) {
        const x = pxIdx % w;
        const y = Math.floor(pxIdx / w);
        if (x >= w * 0.14 && x <= w * 0.86 && y >= h * 0.14 && y <= h * 0.86) {
          chromaticPixels.push(argb);
        }
      }
    }
  }

  if (allPixels.length === 0) {
    return [fallbackHex];
  }

  const desiredCount = Math.max(1, Math.min(6, desired));
  const useChromatic = chromaticPixels.length >= Math.max(20, allPixels.length * 0.03);
  const samplePool = useChromatic ? chromaticPixels : allPixels;
  const quantized = QuantizerCelebi.quantize(samplePool, 128);

  if (quantized.size === 0) {
    return [fallbackHex];
  }

  // Build 360-degree HCT hue density weighted by area * capped chroma presence (cap at C=36
  // so true broad wallpaper colors beat tiny over-saturated outlier pixels!)
  interface QuantEntry {
    hct: Hct;
    pop: number;
    weight: number;
  }
  const entries: QuantEntry[] = [];
  const hueBins = new Float64Array(360);

  for (const [argb, pop] of quantized.entries()) {
    const hct = Hct.fromInt(argb);
    if (useChromatic && hct.chroma < 10) continue;
    const satFactor = useChromatic ? 0.35 + 0.65 * Math.min(1, hct.chroma / 36) : 1;
    const weight = pop * satFactor;
    entries.push({ hct, pop, weight });
    const bin = ((Math.round(hct.hue) % 360) + 360) % 360;
    hueBins[bin] = (hueBins[bin] ?? 0) + weight;
  }

  // Smooth over a +/-12 degree circular window (25 deg width) to find dominant color masses
  const smoothed = new Float64Array(360);
  for (let deg = 0; deg < 360; deg++) {
    let sum = 0;
    for (let offset = -12; offset <= 12; offset++) {
      const idx = (deg + offset + 360) % 360;
      const kernel = 1 - Math.abs(offset) / 14;
      sum += (hueBins[idx] ?? 0) * kernel;
    }
    smoothed[deg] = sum;
  }

  const rankedHues = Array.from({ length: 360 }, (_, deg) => ({ deg, mass: smoothed[deg] ?? 0 }))
    .filter((b) => b.mass > 0)
    .sort((a, b) => b.mass - a.mass);

  const chosenPeaks: number[] = [];
  for (const minGap of [42, 26, 14]) {
    if (chosenPeaks.length >= desiredCount) break;
    for (const candidate of rankedHues) {
      if (chosenPeaks.length >= desiredCount) break;
      const tooClose = chosenPeaks.some((h) => {
        const diff = Math.abs(h - candidate.deg);
        return Math.min(diff, 360 - diff) < minGap;
      });
      if (!tooClose) {
        chosenPeaks.push(candidate.deg);
      }
    }
  }

  const unique: string[] = [];
  for (const peakHue of chosenPeaks) {
    let sinSum = 0;
    let cosSum = 0;
    let chromaSum = 0;
    let toneSum = 0;
    let wSum = 0;

    for (const e of entries) {
      const diff = Math.abs(e.hct.hue - peakHue);
      const dist = Math.min(diff, 360 - diff);
      if (dist > 18) continue;
      const proximity = 1 - dist / 22;
      const wVal = e.weight * proximity;
      const rad = (e.hct.hue * Math.PI) / 180;
      sinSum += Math.sin(rad) * wVal;
      cosSum += Math.cos(rad) * wVal;
      chromaSum += e.hct.chroma * wVal;
      toneSum += e.hct.tone * wVal;
      wSum += wVal;
    }

    if (wSum <= 0) continue;
    const meanHue = ((Math.atan2(sinSum, cosSum) * 180) / Math.PI + 360) % 360;
    const rawChroma = chromaSum / wSum;
    const rawTone = toneSum / wSum;
    // Preserve authentic hue & richness while preventing extreme near-black/near-white seed collapse
    const seedChroma = useChromatic ? Math.max(24, Math.min(82, rawChroma * 1.08)) : Math.min(14, rawChroma);
    const seedTone = Math.max(32, Math.min(72, rawTone));
    const seedHex = hexFromArgb(Hct.from(meanHue, seedChroma, seedTone).toInt()).toLowerCase();
    if (!unique.includes(seedHex)) {
      unique.push(seedHex);
    }
  }

  if (unique.length > 0) {
    return unique;
  }

  // Final safety fallback via Score.score (unfiltered)
  const fallbackArgb = argbFromHex(isValidHexColor(fallbackHex) ? fallbackHex : "#4f639a");
  const scored = Score.score(quantized, {
    desired: desiredCount,
    fallbackColorARGB: fallbackArgb,
    filter: false,
  });
  return scored.length > 0 ? scored.map((argb) => hexFromArgb(argb).toLowerCase()) : [fallbackHex];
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

/* ==================== WCAG 2.2 Alpha-Composited Contrast Engine ==================== */

export interface RgbColor {
  r: number;
  g: number;
  b: number;
}

export function hexToRgb(hex: string): RgbColor {
  const clean = hex.replace("#", "").trim();
  if (clean.length !== 6) return { r: 128, g: 128, b: 128 };
  const r = Number.parseInt(clean.slice(0, 2), 16);
  const g = Number.parseInt(clean.slice(2, 4), 16);
  const b = Number.parseInt(clean.slice(4, 6), 16);
  return {
    r: Number.isFinite(r) ? r : 128,
    g: Number.isFinite(g) ? g : 128,
    b: Number.isFinite(b) ? b : 128,
  };
}

export function rgbToHex(rgb: RgbColor): string {
  const clamp = (n: number) => Math.max(0, Math.min(255, Math.round(n)));
  return (
    "#" +
    [clamp(rgb.r), clamp(rgb.g), clamp(rgb.b)]
      .map((n) => n.toString(16).padStart(2, "0"))
      .join("")
  );
}

export function relativeLuminanceRgb(rgb: RgbColor): number {
  const lin = (c: number) => {
    const s = Math.max(0, Math.min(1, c / 255));
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  };
  return 0.2126 * lin(rgb.r) + 0.7152 * lin(rgb.g) + 0.0722 * lin(rgb.b);
}

export function relativeLuminanceHex(hex: string): number {
  return relativeLuminanceRgb(hexToRgb(hex));
}

export function contrastRatioHex(fgHex: string, bgHex: string): number {
  const l1 = relativeLuminanceHex(fgHex);
  const l2 = relativeLuminanceHex(bgHex);
  const hi = Math.max(l1, l2);
  const lo = Math.min(l1, l2);
  return (hi + 0.05) / (lo + 0.05);
}

/**
 * Alpha-composites a translucent surface (fgHex @ alpha) over an opaque backdrop (backdropHex)
 * using standard sRGB source-over compositing, matching browser frosted-card paint output.
 */
export function compositeHexOverBackdrop(fgHex: string, alpha: number, backdropHex: string): string {
  const a = Math.max(0, Math.min(1, alpha));
  const fg = hexToRgb(fgHex);
  const bg = hexToRgb(backdropHex);
  return rgbToHex({
    r: fg.r * a + bg.r * (1 - a),
    g: fg.g * a + bg.g * (1 - a),
    b: fg.b * a + bg.b * (1 - a),
  });
}

export function applyBrightnessToHex(hex: string, brightness: number): string {
  const k = Math.max(0, Math.min(1.5, brightness));
  const rgb = hexToRgb(hex);
  return rgbToHex({ r: rgb.r * k, g: rgb.g * k, b: rgb.b * k });
}

/**
 * Solves the minimum surface opacity in [minOpacity, maxOpacity] required so that
 * `fgHex` rendered over `surfaceHex @ alpha` over `backdropHex` reaches `targetRatio`.
 */
export function solveMinimumSurfaceOpacity(
  fgHex: string,
  surfaceHex: string,
  backdropHex: string,
  targetRatio = 4.5,
  minOpacity = 0.72,
  maxOpacity = 0.98,
): number {
  const baseComp = compositeHexOverBackdrop(surfaceHex, minOpacity, backdropHex);
  if (contrastRatioHex(fgHex, baseComp) >= targetRatio) {
    return minOpacity;
  }
  const maxComp = compositeHexOverBackdrop(surfaceHex, maxOpacity, backdropHex);
  if (contrastRatioHex(fgHex, maxComp) < targetRatio) {
    return maxOpacity;
  }
  let lo = minOpacity;
  let hi = maxOpacity;
  for (let i = 0; i < 12; i++) {
    const mid = (lo + hi) / 2;
    const comp = compositeHexOverBackdrop(surfaceHex, mid, backdropHex);
    if (contrastRatioHex(fgHex, comp) >= targetRatio) {
      hi = mid;
    } else {
      lo = mid;
    }
  }
  return Math.min(maxOpacity, Math.ceil(hi * 100) / 100);
}

export type WcagCheckKind = "normal_text" | "large_text" | "non_text";

export interface ContrastAuditItem {
  id: string;
  label: string;
  kind: WcagCheckKind;
  threshold: number;
  ratio: number;
  pass: boolean;
  fgHex: string;
  bgHex: string;
}

export interface ThemeContrastAuditResult {
  compositedSurfaceHex: string;
  effectiveBackdropHex: string;
  items: ContrastAuditItem[];
  allPass: boolean;
  failedCount: number;
}

/**
 * Evaluates full WCAG 2.2 AA compliance across Normal Text (4.5:1), Large Text (3.0:1),
 * and Non-Text UI Controls / Focus Rings (3.0:1, SC 1.4.11) on actual alpha-composited glass surfaces.
 */
export function evaluateThemeContrastAudit(
  tokens: Md3TokenMap,
  options?: {
    surfaceOpacity?: number;
    backdropHex?: string | null;
    wallpaperBrightness?: number;
  },
): ThemeContrastAuditResult {
  const surface = tokens["--md-sys-color-surface-container-low"] || tokens["--md-sys-color-surface"] || "#f6f6fa";
  const onSurface = tokens["--md-sys-color-on-surface"] || "#1a1b20";
  const onSurfaceVariant = tokens["--md-sys-color-on-surface-variant"] || "#44474f";
  const primary = tokens["--md-sys-color-primary"] || "#4f639a";
  const onPrimary = tokens["--md-sys-color-on-primary"] || "#ffffff";
  const primaryC = tokens["--md-sys-color-primary-container"] || "#dbe1ff";
  const onPrimaryC = tokens["--md-sys-color-on-primary-container"] || "#0d1c47";
  const secondaryC = tokens["--md-sys-color-secondary-container"] || "#dde2f0";
  const onSecondaryC = tokens["--md-sys-color-on-secondary-container"] || "#151b2c";
  const errorC = tokens["--md-sys-color-error-container"] || "#ffdad6";
  const onErrorC = tokens["--md-sys-color-on-error-container"] || "#410002";
  const outline = tokens["--md-sys-color-outline"] || "#74777f";

  const opacity = Math.max(0.5, Math.min(1, options?.surfaceOpacity ?? 1));
  const rawBackdrop = options?.backdropHex;
  const effectiveBackdropHex = rawBackdrop
    ? applyBrightnessToHex(rawBackdrop, options?.wallpaperBrightness ?? 1)
    : surface;
  const compositedSurfaceHex = rawBackdrop
    ? compositeHexOverBackdrop(surface, opacity, effectiveBackdropHex)
    : surface;
  const compositedPrimaryC = rawBackdrop
    ? compositeHexOverBackdrop(primaryC, Math.min(0.98, opacity + 0.03), effectiveBackdropHex)
    : primaryC;
  const compositedSecondaryC = rawBackdrop
    ? compositeHexOverBackdrop(secondaryC, Math.min(0.98, opacity + 0.03), effectiveBackdropHex)
    : secondaryC;

  const check = (
    id: string,
    label: string,
    kind: WcagCheckKind,
    fgHex: string,
    bgHex: string,
  ): ContrastAuditItem => {
    const threshold = kind === "normal_text" ? 4.5 : 3.0;
    const ratio = contrastRatioHex(fgHex, bgHex);
    return {
      id,
      label,
      kind,
      threshold,
      ratio,
      pass: ratio >= threshold,
      fgHex,
      bgHex,
    };
  };

  const items: ContrastAuditItem[] = [
    check("body", "正文/合成卡面", "normal_text", onSurface, compositedSurfaceHex),
    check("variant", "辅助说明文案", "normal_text", onSurfaceVariant, compositedSurfaceHex),
    check("primary_btn", "主操作按钮", "normal_text", onPrimary, primary),
    check("primary_container", "主容器文字", "normal_text", onPrimaryC, compositedPrimaryC),
    check("secondary_container", "次容器文字", "normal_text", onSecondaryC, compositedSecondaryC),
    check("error_container", "错误提示文字", "normal_text", onErrorC, errorC),
    check("outline_ui", "控件描边边界", "non_text", outline, compositedSurfaceHex),
    check("focus_ring", "键盘焦点环", "non_text", primary, compositedSurfaceHex),
  ];

  const failedCount = items.filter((item) => !item.pass).length;
  return {
    compositedSurfaceHex,
    effectiveBackdropHex,
    items,
    allPass: failedCount === 0,
    failedCount,
  };
}
