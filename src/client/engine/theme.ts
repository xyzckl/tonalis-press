/**
 * Tonalis Press — Smart Two-State Light/Dark Theme & Live Monet Wallpaper Extractor
 * - Pure two-state toggle (Light <-> Dark), NEVER 3-state auto/light/dark cycle
 * - Follows prefers-color-scheme automatically; clears manual override silently when
 *   visitor switches back to match OS or when OS theme changes
 * - Syncs root data-theme, color-scheme, and <meta name="theme-color">
 * - Extracts wallpaper seed color via Google QuantizerCelebi + Score.score and
 *   transitions MD3 tokens via critical-damping Effects Spring (dampingRatio = 1.0)
 */
import type { MonetVariant, ThemeConfig } from "../../shared/types";
import {
  extractCandidateSeedsFromRgba,
  generateMd3Tokens,
  interpolateHexColor,
  interpolateRgbTriplet,
  type Md3TokenMap,
} from "../../shared/monet";
import { SPRING_PRESETS, SpringAnimator } from "./spring";
import { triggerHaptic } from "./haptics";

const STORAGE_KEY = "tp_theme_override";

let currentSeed = "#4f639a";
let currentVariant: MonetVariant = "expressive";
let currentContrast = 0;
let activeTokenSpring: SpringAnimator | null = null;

function getSystemTheme(): "light" | "dark" {
  if (typeof window === "undefined" || !window.matchMedia) return "light";
  return window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
}

export function getActiveTheme(): "light" | "dark" {
  const attr = document.documentElement.dataset.theme;
  if (attr === "light" || attr === "dark") return attr;
  return getSystemTheme();
}

function syncThemeMetaAndToggle(theme: "light" | "dark"): void {
  document.documentElement.dataset.theme = theme;
  document.documentElement.style.colorScheme = theme;

  const surfaceColor = getComputedStyle(document.documentElement)
    .getPropertyValue("--md-sys-color-surface")
    .trim();
  if (surfaceColor) {
    let meta = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]');
    if (!meta) {
      meta = document.createElement("meta");
      meta.name = "theme-color";
      document.head.appendChild(meta);
    }
    meta.content = surfaceColor;
  }

  const buttons = document.querySelectorAll<HTMLButtonElement>("[data-theme-toggle]");
  buttons.forEach((btn) => {
    const isDark = theme === "dark";
    btn.setAttribute("aria-label", isDark ? "切换至浅色模式" : "切换至深色模式");
    btn.setAttribute("title", isDark ? "切换至浅色模式" : "切换至深色模式");
    const iconSpan = btn.querySelector<HTMLElement>("[data-theme-icon]");
    if (iconSpan) {
      iconSpan.textContent = isDark ? "☀" : "☾";
    }
  });
}

function readCurrentTokens(targetKeys: string[]): Md3TokenMap {
  const computed = getComputedStyle(document.documentElement);
  const map: Md3TokenMap = {};
  for (const k of targetKeys) {
    map[k] = computed.getPropertyValue(k).trim();
  }
  return map;
}

/**
 * Transitions root CSS variables from current Monet palette to next Monet palette
 * using critically-damped Effects Spring (dampingRatio = 1.0, strictly zero overshoot).
 */
export function applyMonetTokensSmoothly(
  seedHex: string,
  variant: MonetVariant,
  contrastLevel = 0,
  immediate = false,
): void {
  currentSeed = seedHex;
  currentVariant = variant;
  currentContrast = contrastLevel;

  const isDark = getActiveTheme() === "dark";
  const nextTokens = generateMd3Tokens(seedHex, variant, isDark, contrastLevel);
  const keys = Object.keys(nextTokens);

  if (activeTokenSpring) {
    activeTokenSpring.stop();
    activeTokenSpring = null;
  }

  if (immediate) {
    for (const key of keys) {
      const val = nextTokens[key];
      if (val) document.documentElement.style.setProperty(key, val);
    }
    syncThemeMetaAndToggle(isDark ? "dark" : "light");
    return;
  }

  const prevTokens = readCurrentTokens(keys);
  const hexPairs: Array<{ key: string; from: string; to: string }> = [];
  const rgbPairs: Array<{ key: string; fromHex: string; toHex: string }> = [];

  for (const key of keys) {
    const toVal = nextTokens[key]!;
    if (key.endsWith("-rgb")) {
      const baseKey = key.slice(0, -4);
      const fromHex = prevTokens[baseKey];
      const toHex = nextTokens[baseKey];
      if (fromHex?.startsWith("#") && toHex?.startsWith("#")) {
        rgbPairs.push({ key, fromHex, toHex });
      } else {
        document.documentElement.style.setProperty(key, toVal);
      }
    } else if (toVal.startsWith("#")) {
      const fromVal = prevTokens[key];
      if (fromVal?.startsWith("#")) {
        hexPairs.push({ key, from: fromVal, to: toVal });
      } else {
        document.documentElement.style.setProperty(key, toVal);
      }
    }
  }

  activeTokenSpring = new SpringAnimator({
    initial: 0,
    config: SPRING_PRESETS.effectsDefault,
    onUpdate: (t) => {
      for (const p of hexPairs) {
        document.documentElement.style.setProperty(p.key, interpolateHexColor(p.from, p.to, t));
      }
      for (const p of rgbPairs) {
        document.documentElement.style.setProperty(p.key, interpolateRgbTriplet(p.fromHex, p.toHex, t));
      }
    },
    onRest: () => {
      for (const key of keys) {
        const val = nextTokens[key];
        if (val) document.documentElement.style.setProperty(key, val);
      }
      syncThemeMetaAndToggle(getActiveTheme());
    },
  });

  activeTokenSpring.setTarget(1);
}

export function mountThemeToggle(initialThemeConfig: ThemeConfig): () => void {
  currentSeed = initialThemeConfig.seedColor;
  currentVariant = initialThemeConfig.variant;
  currentContrast = initialThemeConfig.contrastLevel;

  syncThemeMetaAndToggle(getActiveTheme());

  const onToggleClick = () => {
    triggerHaptic("toggle");
    const current = getActiveTheme();
    const next: "light" | "dark" = current === "dark" ? "light" : "dark";
    const sys = getSystemTheme();

    try {
      // Silently resume following OS if user switches back to match system mode
      if (next === sys) {
        sessionStorage.removeItem(STORAGE_KEY);
      } else {
        sessionStorage.setItem(STORAGE_KEY, next);
      }
    } catch {
      // ignore private mode storage restriction
    }

    syncThemeMetaAndToggle(next);
    // Smoothly transition dynamic Monet palette for the new brightness mode
    applyMonetTokensSmoothly(currentSeed, currentVariant, currentContrast, false);
  };

  const buttons = Array.from(document.querySelectorAll<HTMLButtonElement>("[data-theme-toggle]"));
  buttons.forEach((btn) => btn.addEventListener("click", onToggleClick));

  // If OS switches theme later, silently clear manual override and follow OS
  const mq = window.matchMedia?.("(prefers-color-scheme: dark)");
  const onOsChange = (ev: MediaQueryListEvent) => {
    try {
      sessionStorage.removeItem(STORAGE_KEY);
    } catch {
      // ignore
    }
    const next: "light" | "dark" = ev.matches ? "dark" : "light";
    syncThemeMetaAndToggle(next);
    applyMonetTokensSmoothly(currentSeed, currentVariant, currentContrast, false);
  };
  mq?.addEventListener("change", onOsChange);

  return () => {
    buttons.forEach((btn) => btn.removeEventListener("click", onToggleClick));
    mq?.removeEventListener("change", onOsChange);
  };
}

/**
 * Loads the wallpaper image (if static_url or random_api), marks it loaded smoothly,
 * and if dynamicExtractEnabled is true, runs QuantizerCelebi + Score.score in browser
 * to smoothly apply real Monet tokens from the wallpaper.
 */
export function hydrateWallpaperMonet(theme: ThemeConfig): void {
  const img = document.getElementById("tp-wallpaper-img") as HTMLImageElement | null;
  if (!img || theme.wallpaperMode === "solid" || !theme.wallpaperUrl) {
    return;
  }

  const handleLoaded = () => {
    img.dataset.loaded = "true";
    if (!theme.dynamicExtractEnabled) return;

    try {
      const canvas = document.createElement("canvas");
      const maxDim = 96;
      const ratio = Math.min(maxDim / (img.naturalWidth || maxDim), maxDim / (img.naturalHeight || maxDim), 1);
      canvas.width = Math.max(16, Math.round((img.naturalWidth || maxDim) * ratio));
      canvas.height = Math.max(16, Math.round((img.naturalHeight || maxDim) * ratio));
      const ctx = canvas.getContext("2d", { willReadFrequently: true });
      if (!ctx) return;

      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
      const candidates = extractCandidateSeedsFromRgba(imageData.data, 4, theme.seedColor);
      const bestSeed = candidates[0];
      if (bestSeed && bestSeed.toLowerCase() !== currentSeed.toLowerCase()) {
        applyMonetTokensSmoothly(bestSeed, currentVariant, currentContrast, false);
      }
    } catch {
      // Cross-origin canvas taint fallback: keep SSR Monet fallback tokens cleanly
    }
  };

  if (img.complete && img.naturalWidth > 0) {
    handleLoaded();
  } else {
    img.addEventListener("load", handleLoaded, { once: true });
  }
}

export function getCurrentMonetState(): { seed: string; variant: MonetVariant; contrast: number } {
  return { seed: currentSeed, variant: currentVariant, contrast: currentContrast };
}
