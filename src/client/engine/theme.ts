/**
 * Tonalis Press — Smart Two-State Light/Dark Theme & Live Monet Wallpaper Extractor
 * - Pure two-state toggle (Light <-> Dark), NEVER 3-state auto/light/dark cycle
 * - Captures LIVE color tokens BEFORE flipping data-theme so Light <-> Dark transitions
 *   interpolate smoothly via critically-damped Effects Spring (dampingRatio = 1.0, zero flash/snap!)
 * - Rapid clicks mid-transition seamlessly inherit current mid-flight RGB colors
 * - Spring-animated Sun <-> Moon icon twist + scale micro-interaction
 * - Syncs root data-theme, color-scheme, and <meta name="theme-color">
 * - Extracts wallpaper seed color via Google QuantizerCelebi + Score.score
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
import { renderIconSvg } from "../../shared/icons";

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

function syncThemeMetaAndToggle(theme: "light" | "dark", animateIcon = false): void {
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
      iconSpan.innerHTML = renderIconSvg(isDark ? "sun" : "moon", 20);
      if (animateIcon) {
        const iconSpring = new SpringAnimator({
          initial: 0,
          config: SPRING_PRESETS.spatialFast,
          onUpdate: (p) => {
            const rot = (1 - p) * (isDark ? -110 : 110);
            const scale = 0.55 + 0.45 * p;
            iconSpan.style.transform = `rotate(${rot.toFixed(1)}deg) scale(${scale.toFixed(3)})`;
          },
          onRest: () => {
            iconSpan.style.transform = "";
          },
        });
        iconSpring.setTarget(1);
      }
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
 * Accepts an optional pre-captured `fromTokensSnapshot` (essential when toggling data-theme!).
 */
export function applyMonetTokensSmoothly(
  seedHex: string,
  variant: MonetVariant,
  contrastLevel = 0,
  immediate = false,
  fromTokensSnapshot?: Md3TokenMap,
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
    syncThemeMetaAndToggle(isDark ? "dark" : "light", false);
    return;
  }

  const prevTokens = fromTokensSnapshot ?? readCurrentTokens(keys);
  const hexPairs: Array<{ key: string; from: string; to: string }> = [];
  const rgbPairs: Array<{ key: string; fromHex: string; toHex: string }> = [];

  for (const key of keys) {
    const toVal = nextTokens[key]!;
    if (key.endsWith("-rgb")) {
      const baseKey = key.slice(0, -4);
      const fromHex = prevTokens[baseKey];
      const toHex = nextTokens[baseKey];
      if (fromHex?.startsWith("#") && toHex?.startsWith("#") && fromHex !== toHex) {
        rgbPairs.push({ key, fromHex, toHex });
      } else {
        document.documentElement.style.setProperty(key, toVal);
      }
    } else if (toVal.startsWith("#")) {
      const fromVal = prevTokens[key];
      if (fromVal?.startsWith("#") && fromVal !== toVal) {
        hexPairs.push({ key, from: fromVal, to: toVal });
      } else {
        document.documentElement.style.setProperty(key, toVal);
      }
    }
  }

  if (hexPairs.length === 0 && rgbPairs.length === 0) {
    syncThemeMetaAndToggle(getActiveTheme(), false);
    return;
  }

  // Pin starting frame immediately before first RAF tick so zero snap occurs
  for (const p of hexPairs) {
    document.documentElement.style.setProperty(p.key, p.from);
  }
  for (const p of rgbPairs) {
    document.documentElement.style.setProperty(p.key, interpolateRgbTriplet(p.fromHex, p.toHex, 0));
  }

  activeTokenSpring = new SpringAnimator({
    initial: 0,
    config: { stiffness: 900, dampingRatio: 1.0, restDelta: 0.002, restSpeed: 0.02 },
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
      syncThemeMetaAndToggle(getActiveTheme(), false);
    },
  });

  activeTokenSpring.setTarget(1);
}

function transitionToThemeMode(next: "light" | "dark", animateIcon: boolean): void {
  // Capture LIVE computed tokens BEFORE flipping data-theme so Effects Spring smoothly crossfades!
  const sampleKeys = Object.keys(generateMd3Tokens(currentSeed, currentVariant, next === "dark", currentContrast));
  const beforeTokens = readCurrentTokens(sampleKeys);

  // Pin inline styles to beforeTokens so setting data-theme never causes a 1-frame snap
  for (const k of sampleKeys) {
    const val = beforeTokens[k];
    if (val) document.documentElement.style.setProperty(k, val);
  }

  syncThemeMetaAndToggle(next, animateIcon);
  applyMonetTokensSmoothly(currentSeed, currentVariant, currentContrast, false, beforeTokens);
}

export function mountThemeToggle(initialThemeConfig: ThemeConfig): () => void {
  currentSeed = initialThemeConfig.seedColor;
  currentVariant = initialThemeConfig.variant;
  currentContrast = initialThemeConfig.contrastLevel;

  syncThemeMetaAndToggle(getActiveTheme(), false);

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

    transitionToThemeMode(next, true);
  };

  const buttons = Array.from(document.querySelectorAll<HTMLButtonElement>("[data-theme-toggle]"));
  buttons.forEach((btn) => btn.addEventListener("click", onToggleClick));

  // If OS switches theme later, silently clear manual override and follow OS smoothly
  const mq = window.matchMedia?.("(prefers-color-scheme: dark)");
  const onOsChange = (ev: MediaQueryListEvent) => {
    try {
      sessionStorage.removeItem(STORAGE_KEY);
    } catch {
      // ignore
    }
    transitionToThemeMode(ev.matches ? "dark" : "light", true);
  };
  mq?.addEventListener("change", onOsChange);

  return () => {
    buttons.forEach((btn) => btn.removeEventListener("click", onToggleClick));
    mq?.removeEventListener("change", onOsChange);
  };
}

/**
 * Loads the wallpaper image (static_url or random_api), marks it loaded smoothly,
 * falls back automatically to direct URL if same-origin edge proxy fails, and runs
 * visitor-side QuantizerCelebi + Score.score in browser to smoothly crossfade Monet tokens.
 * In `random_api` mode, every visitor fetches their own unique random wallpaper and
 * extracts a personalized Monet palette directly in their browser.
 */
export function hydrateWallpaperMonet(theme: ThemeConfig): void {
  const img = document.getElementById("tp-wallpaper-img") as HTMLImageElement | null;
  if (!img || theme.wallpaperMode === "solid" || !theme.wallpaperUrl) {
    return;
  }

  const isRandom = theme.wallpaperMode === "random_api" || img.dataset.wallpaperMode === "random_api";
  const directSrc = img.dataset.directSrc || theme.wallpaperUrl.trim();
  const proxySrc = img.dataset.proxySrc || "/api/wallpaper";
  const visitNonce = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
  let fellBackToDirect = false;
  let extracted = false;

  const extractAndApplyMonet = () => {
    if (extracted) return;
    // Random wallpaper ALWAYS extracts per-visitor palette unless explicitly disabled;
    // static wallpaper extracts when dynamicExtractEnabled is true.
    const shouldExtract = isRandom ? theme.dynamicExtractEnabled !== false : Boolean(theme.dynamicExtractEnabled);
    if (!shouldExtract) return;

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
      extracted = true;
      if (bestSeed && bestSeed.toLowerCase() !== currentSeed.toLowerCase()) {
        applyMonetTokensSmoothly(bestSeed, currentVariant, currentContrast, false);
      }
    } catch {
      // Cross-origin canvas taint fallback (only possible if proxy failed and direct URL lacked CORS):
      // wallpaper still displays cleanly while retaining SSR Monet fallback tokens.
    }
  };

  const handleLoaded = () => {
    if (img.naturalWidth <= 0) return;
    img.dataset.loaded = "true";
    extractAndApplyMonet();
  };

  const handleError = () => {
    if (fellBackToDirect || !directSrc) return;
    fellBackToDirect = true;
    // Remove crossorigin if any, and load direct wallpaper URL so image ALWAYS displays
    img.removeAttribute("crossorigin");
    if (isRandom) {
      const sep = directSrc.includes("?") ? "&" : "?";
      img.src = `${directSrc}${sep}_tp=${visitNonce}`;
    } else {
      img.src = directSrc;
    }
  };

  img.addEventListener("load", handleLoaded);
  img.addEventListener("error", handleError);

  if (isRandom) {
    // Trigger per-visitor unique random image fetch via same-origin proxy (Canvas-safe!)
    const sep = proxySrc.includes("?") ? "&" : "?";
    img.src = `${proxySrc}${sep}r=${visitNonce}`;
    return;
  }

  // Static wallpaper: check if already finished loading or failed before JS hydrated
  if (img.complete) {
    if (img.naturalWidth > 0) {
      handleLoaded();
    } else {
      handleError();
    }
  }
}

export function getCurrentMonetState(): { seed: string; variant: MonetVariant; contrast: number } {
  return { seed: currentSeed, variant: currentVariant, contrast: currentContrast };
}
