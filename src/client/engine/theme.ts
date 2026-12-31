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
  applyBrightnessToHex,
  extractCandidateSeedsFromRgba,
  interpolateHexColor,
  interpolateRgbTriplet,
  rgbToHex,
  solveMinimumSurfaceOpacity,
  type Md3TokenMap,
} from "../../shared/monet";
import { generateExtendedMd3Tokens } from "../../shared/color";
import { SPRING_PRESETS, SpringAnimator, globalScheduler } from "./spring";
import { triggerHaptic } from "./haptics";
import { renderRuntimeIconSvg as renderIconSvg } from "../../shared/icons/runtime-icons";

const STORAGE_KEY = "tp_theme_override";
const WP_SESSION_ID_KEY = "tp_wp_session_id";
const WP_SESSION_SEED_KEY = "tp_wp_session_seed";
const WP_CACHE_NAME = "tp-wallpaper-session-v1";
export const WALLPAPER_PROXY_FETCH_TIMEOUT_MS = 12_000;

function waitForPaintedFrames(count = 2): Promise<void> {
  if (typeof window === "undefined" || typeof window.requestAnimationFrame !== "function") {
    return Promise.resolve();
  }
  return new Promise((resolve) => {
    let remaining = Math.max(1, count);
    const step = () => {
      remaining -= 1;
      if (remaining <= 0) {
        resolve();
      } else {
        window.requestAnimationFrame(step);
      }
    };
    window.requestAnimationFrame(step);
  });
}

function isHardReloadNavigation(): boolean {
  try {
    const nav = performance.getEntriesByType?.("navigation")[0] as PerformanceNavigationTiming | undefined;
    return nav?.type === "reload";
  } catch {
    return false;
  }
}

function getOrCreateWallpaperSessionId(forceRotate = false): string {
  try {
    let id = forceRotate ? null : sessionStorage.getItem(WP_SESSION_ID_KEY);
    if (!id) {
      id = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
      sessionStorage.setItem(WP_SESSION_ID_KEY, id);
    }
    return id;
  } catch {
    return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
  }
}

interface WallpaperLumaProfile {
  avgLum: number;
  lumStdDev: number;
  darkBackdropHex: string;
  brightBackdropHex: string;
}

let lastWallpaperProfile: WallpaperLumaProfile | null = null;
let activeThemeConfig: ThemeConfig | null = null;

function sampleWallpaperProfile(rgba: Uint8ClampedArray): WallpaperLumaProfile | null {
  const samples: Array<{ lum: number; r: number; g: number; b: number }> = [];
  let lumSum = 0;
  let lumSqSum = 0;
  for (let i = 0; i < rgba.length; i += 16) {
    const a = rgba[i + 3] ?? 255;
    if (a < 128) continue;
    const r = rgba[i] ?? 0;
    const g = rgba[i + 1] ?? 0;
    const b = rgba[i + 2] ?? 0;
    const lum = (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
    lumSum += lum;
    lumSqSum += lum * lum;
    samples.push({ lum, r, g, b });
  }
  if (samples.length === 0) return null;
  samples.sort((a, b) => a.lum - b.lum);
  const p15 = samples[Math.floor(samples.length * 0.15)] ?? samples[0]!;
  const p85 = samples[Math.min(samples.length - 1, Math.floor(samples.length * 0.85))] ?? samples[samples.length - 1]!;
  const avgLum = lumSum / samples.length;
  const lumStdDev = Math.sqrt(Math.max(0, lumSqSum / samples.length - avgLum * avgLum));
  return {
    avgLum,
    lumStdDev,
    darkBackdropHex: rgbToHex({ r: p15.r, g: p15.g, b: p15.b }),
    brightBackdropHex: rgbToHex({ r: p85.r, g: p85.g, b: p85.b }),
  };
}

function applyAdaptiveContrastGuardFromProfile(
  profile: WallpaperLumaProfile,
  theme: ThemeConfig,
  tokensOverride?: Md3TokenMap,
): void {
  if (theme.adaptiveContrastGuard === false) return;
  const isDark = getActiveTheme() === "dark";
  const tokens = tokensOverride ?? generateExtendedMd3Tokens(currentSeed, currentVariant, isDark, currentContrast);
  const surfaceHex = tokens["--md-sys-color-surface-container-low"] || tokens["--md-sys-color-surface"] || "#f6f6fa";
  const onSurfaceHex = tokens["--md-sys-color-on-surface"] || "#1a1b20";
  const onVariantHex = tokens["--md-sys-color-on-surface-variant"] || "#44474f";

  const baseSurfaceOp = Math.max(0.6, Math.min(0.98, Number.isFinite(theme.surfaceOpacity) ? theme.surfaceOpacity : 0.9));
  const rawBrightness = Math.max(0.25, 1 - (Number.isFinite(theme.wallpaperDim) ? theme.wallpaperDim : 0.14));
  let effectiveBrightness = isDark ? Math.max(0.22, rawBrightness - 0.14) : rawBrightness;

  // Gently soften dazzling wallpapers in dark mode before solving surface opacity
  if (isDark && profile.avgLum > 0.58) {
    effectiveBrightness = Math.min(effectiveBrightness, 0.68);
  }

  // Test the ACTUAL worst-case wallpaper region (darkest p15 and brightest p85 after brightness filter)
  const darkWp = applyBrightnessToHex(profile.darkBackdropHex, effectiveBrightness);
  const brightWp = applyBrightnessToHex(profile.brightBackdropHex, effectiveBrightness);
  const worstWp = isDark ? brightWp : darkWp;

  // Solve exact minimum surface opacity for WCAG 2.2 AA (4.5:1 body, 4.5:1 secondary copy)
  const neededForBody = solveMinimumSurfaceOpacity(onSurfaceHex, surfaceHex, worstWp, 4.5, baseSurfaceOp, 0.98);
  const neededForVariant = solveMinimumSurfaceOpacity(onVariantHex, surfaceHex, worstWp, 4.5, baseSurfaceOp, 0.98);
  const busyFloor = profile.lumStdDev > 0.24 ? Math.max(baseSurfaceOp, 0.92) : baseSurfaceOp;
  const resolvedOpacity = Math.min(0.98, Math.max(baseSurfaceOp, busyFloor, neededForBody, neededForVariant));

  document.documentElement.style.setProperty("--tp-surface-opacity", resolvedOpacity.toFixed(3));
  document.documentElement.style.setProperty("--tp-wallpaper-brightness", effectiveBrightness.toFixed(3));
}

function applyAdaptiveContrastGuard(rgba: Uint8ClampedArray, theme: ThemeConfig): void {
  const profile = sampleWallpaperProfile(rgba);
  if (!profile) return;
  lastWallpaperProfile = profile;
  activeThemeConfig = theme;
  applyAdaptiveContrastGuardFromProfile(profile, theme);
}

let currentSeed = "#4f639a";
let currentVariant: MonetVariant = "expressive";
let currentContrast = 0;
let activeTokenSpring: SpringAnimator | null = null;
const activeIconSprings = new WeakMap<HTMLElement, SpringAnimator>();
let extractedWallpaperSeed: string | null = null;

export function hasExtractedWallpaperSeed(): boolean {
  return Boolean(extractedWallpaperSeed);
}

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
        activeIconSprings.get(iconSpan)?.stop();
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
            activeIconSprings.delete(iconSpan);
          },
        });
        activeIconSprings.set(iconSpan, iconSpring);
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
  const nextTokens = generateExtendedMd3Tokens(seedHex, variant, isDark, contrastLevel);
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
    if (typeof window !== "undefined") {
      window.dispatchEvent(
        new CustomEvent("tp:theme-updated", {
          detail: { seed: currentSeed, variant: currentVariant, contrast: currentContrast, mode: getActiveTheme() },
        }),
      );
    }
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
      if (typeof window !== "undefined") {
        window.dispatchEvent(
          new CustomEvent("tp:theme-updated", {
            detail: { seed: currentSeed, variant: currentVariant, contrast: currentContrast, mode: getActiveTheme() },
          }),
        );
      }
    },
  });

  activeTokenSpring.setTarget(1);
}

function transitionToThemeMode(next: "light" | "dark", animateIcon: boolean): void {
  // Prefer View Transitions API for zero-recalc GPU crossfade (eliminating 99 CSS-var writes per frame)
  const docWithVt = document as Document & {
    startViewTransition?: (cb: () => void) => { finished?: Promise<void> };
  };
  const reduced =
    globalScheduler.isReducedMotion() || document.documentElement.dataset.motionPref === "off";
  if (!reduced && typeof docWithVt.startViewTransition === "function") {
    try {
      docWithVt.startViewTransition(() => {
        syncThemeMetaAndToggle(next, animateIcon);
        applyMonetTokensSmoothly(currentSeed, currentVariant, currentContrast, true);
        if (lastWallpaperProfile && activeThemeConfig) {
          applyAdaptiveContrastGuardFromProfile(lastWallpaperProfile, activeThemeConfig);
        }
      });
      return;
    } catch {
      // Fall through cleanly to Effects Spring interpolation
    }
  }

  // Capture LIVE computed tokens BEFORE flipping data-theme so Effects Spring smoothly crossfades!
  const sampleKeys = Object.keys(generateExtendedMd3Tokens(currentSeed, currentVariant, next === "dark", currentContrast));
  const beforeTokens = readCurrentTokens(sampleKeys);

  // Pin inline styles to beforeTokens so setting data-theme never causes a 1-frame snap
  for (const k of sampleKeys) {
    const val = beforeTokens[k];
    if (val) document.documentElement.style.setProperty(k, val);
  }

  syncThemeMetaAndToggle(next, animateIcon);
  applyMonetTokensSmoothly(currentSeed, currentVariant, currentContrast, false, beforeTokens);
  if (lastWallpaperProfile && activeThemeConfig) {
    applyAdaptiveContrastGuardFromProfile(lastWallpaperProfile, activeThemeConfig);
  }
}

export function mountThemeToggle(initialThemeConfig: ThemeConfig): () => void {
  activeThemeConfig = initialThemeConfig;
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
export interface WallpaperHydrateOptions {
  onSettled?: () => void;
  immediateMonet?: boolean;
}

export function hydrateWallpaperMonet(
  theme: ThemeConfig,
  options?: WallpaperHydrateOptions,
): (() => void) | void {
  // Always sync active variant & contrast immediately (critical for Admin SPA where
  // AdminWallpaperLayer mounts before parent effects or without mountThemeToggle!)
  activeThemeConfig = theme;
  currentVariant = theme.variant;
  currentContrast = theme.contrastLevel;
  if (!extractedWallpaperSeed && theme.seedColor) {
    currentSeed = theme.seedColor;
  }

  const img = document.getElementById("tp-wallpaper-img") as HTMLImageElement | null;
  let settled = false;
  let disposed = false;
  let fetchAbort: AbortController | null = null;
  let proxyStallTimer: number | null = null;
  const clearProxyStallTimer = () => {
    if (proxyStallTimer !== null) {
      window.clearTimeout(proxyStallTimer);
      proxyStallTimer = null;
    }
  };
  const markSettled = () => {
    clearProxyStallTimer();
    if (settled || disposed) return;
    settled = true;
    options?.onSettled?.();
  };

  if (!img || theme.wallpaperMode === "solid" || !theme.wallpaperUrl) {
    extractedWallpaperSeed = null;
    markSettled();
    return;
  }

  const isRandom = theme.wallpaperMode === "random_api" || img.dataset.wallpaperMode === "random_api";
  const persistSession = isRandom && theme.randomWallpaperPersistence !== "per_load";
  const directSrc = img.dataset.directSrc || theme.wallpaperUrl.trim();
  const proxySrc = img.dataset.proxySrc || "/api/wallpaper";
  const reloaded = isHardReloadNavigation();
  const visitNonce = persistSession
    ? getOrCreateWallpaperSessionId(reloaded)
    : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
  const cacheKey = `${location.origin}/__tp_wp_session__/${encodeURIComponent(visitNonce)}/${encodeURIComponent(directSrc)}`;
  let fellBackToDirect = false;
  let extracted = false;
  let objectUrlToRevoke: string | null = null;

  // Apply cached session seed immediately to prevent intra-site color flash
  const seedCacheKey = `${WP_SESSION_SEED_KEY}:${visitNonce}:${directSrc}`;
  if (persistSession && theme.dynamicExtractEnabled !== false) {
    try {
      const cachedSeed = sessionStorage.getItem(seedCacheKey);
      if (cachedSeed && /^#[0-9a-f]{6}$/i.test(cachedSeed)) {
        extractedWallpaperSeed = cachedSeed;
        applyMonetTokensSmoothly(cachedSeed, theme.variant, theme.contrastLevel, true);
      }
    } catch {
      // ignore
    }
  }

  const extractAndApplyMonet = () => {
    if (extracted) return;
    const shouldExtract = isRandom ? theme.dynamicExtractEnabled !== false : Boolean(theme.dynamicExtractEnabled);
    const shouldGuardContrast = theme.adaptiveContrastGuard !== false;
    if (!shouldExtract && !shouldGuardContrast) return;

    try {
      const canvas = document.createElement("canvas");
      const maxDim = 128;
      const ratio = Math.min(maxDim / (img.naturalWidth || maxDim), maxDim / (img.naturalHeight || maxDim), 1);
      canvas.width = Math.max(16, Math.round((img.naturalWidth || maxDim) * ratio));
      canvas.height = Math.max(16, Math.round((img.naturalHeight || maxDim) * ratio));
      const ctx = canvas.getContext("2d", { willReadFrequently: true });
      if (!ctx) return;

      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
      extracted = true;

      if (shouldExtract) {
        const candidates = extractCandidateSeedsFromRgba(
          imageData.data,
          4,
          theme.seedColor,
          canvas.width,
          canvas.height,
        );
        const bestSeed = candidates[0];
        if (bestSeed) {
          extractedWallpaperSeed = bestSeed;
          if (persistSession) {
            try {
              sessionStorage.setItem(seedCacheKey, bestSeed);
            } catch {
              // ignore
            }
          }
          // Always apply extracted Monet palette immediately before reveal so preloader & page match!
          applyMonetTokensSmoothly(
            bestSeed,
            theme.variant,
            theme.contrastLevel,
            Boolean(options?.immediateMonet),
          );
        }
      }

      if (shouldGuardContrast) {
        applyAdaptiveContrastGuard(imageData.data, theme);
      }
    } catch {
      // Cross-origin canvas taint fallback: wallpaper still displays cleanly.
    }
  };

  const handleLoaded = () => {
    clearProxyStallTimer();
    if (disposed) return;
    if (img.naturalWidth <= 0) {
      markSettled();
      return;
    }
    const finalize = () => {
      if (disposed) return;
      img.dataset.loaded = "true";
      extractAndApplyMonet();
      // Wait 2 painted frames so the decoded wallpaper bitmap AND updated Monet CSS tokens
      // are committed to the browser compositor BEFORE the preloader portal opens!
      void waitForPaintedFrames(2).then(markSettled);
    };
    if (typeof img.decode === "function") {
      img.decode().then(finalize, finalize);
    } else {
      finalize();
    }
  };

  const handleError = () => {
    clearProxyStallTimer();
    if (disposed) return;
    if (fellBackToDirect || !directSrc) {
      markSettled();
      return;
    }
    fellBackToDirect = true;
    img.removeAttribute("crossorigin");
    if (isRandom) {
      const sep = directSrc.includes("?") ? "&" : "?";
      img.src = `${directSrc}${sep}_tp=${visitNonce}`;
    } else {
      img.src = directSrc;
    }
  };

  const cleanup = () => {
    disposed = true;
    clearProxyStallTimer();
    if (fetchAbort) {
      fetchAbort.abort();
      fetchAbort = null;
    }
    img.removeEventListener("load", handleLoaded);
    img.removeEventListener("error", handleError);
    if (objectUrlToRevoke) {
      URL.revokeObjectURL(objectUrlToRevoke);
      objectUrlToRevoke = null;
    }
  };

  img.addEventListener("load", handleLoaded);
  img.addEventListener("error", handleError);

  const armProxyStallFallback = () => {
    if (fellBackToDirect || !directSrc || directSrc.startsWith("/")) return;
    clearProxyStallTimer();
    proxyStallTimer = window.setTimeout(() => {
      if (!settled && !disposed && img.naturalWidth <= 0) {
        handleError();
      }
    }, WALLPAPER_PROXY_FETCH_TIMEOUT_MS);
  };

  if (isRandom) {
    const sep = proxySrc.includes("?") ? "&" : "?";
    const fetchUrl = `${proxySrc}${sep}r=${visitNonce}`;

    if (persistSession && typeof window !== "undefined" && "caches" in window) {
      void (async () => {
        try {
          const cache = await caches.open(WP_CACHE_NAME);
          let cachedRes = await cache.match(cacheKey);
          if (!cachedRes) {
            fetchAbort = new AbortController();
            const abortTimer = window.setTimeout(() => fetchAbort?.abort(), WALLPAPER_PROXY_FETCH_TIMEOUT_MS);
            try {
              const fresh = await fetch(fetchUrl, { signal: fetchAbort.signal });
              if (!fresh.ok) throw new Error("proxy fetch failed");
              await cache.put(cacheKey, fresh.clone());
              cachedRes = fresh;
            } finally {
              window.clearTimeout(abortTimer);
              fetchAbort = null;
            }
          }
          if (disposed) return;
          const blob = await cachedRes.blob();
          if (disposed) return;
          objectUrlToRevoke = URL.createObjectURL(blob);
          img.src = objectUrlToRevoke;
        } catch {
          if (disposed) return;
          // If proxy timed out or errored, fall back directly to directSrc so we don't stall!
          handleError();
        }
      })();
      return cleanup;
    }

    armProxyStallFallback();
    img.src = fetchUrl;
    return cleanup;
  }

  // Static wallpaper: check if already finished loading or failed before JS hydrated
  if (img.complete) {
    if (img.naturalWidth > 0) {
      handleLoaded();
    } else {
      handleError();
    }
  } else {
    armProxyStallFallback();
  }
  return cleanup;
}

export function getCurrentMonetState(): { seed: string; variant: MonetVariant; contrast: number } {
  return { seed: currentSeed, variant: currentVariant, contrast: currentContrast };
}
