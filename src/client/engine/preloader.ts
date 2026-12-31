/**
 * Tonalis Press — Google Material 3 Expressive Color-Wrapped Portal Zoom Preloader
 *
 * Exact 3-Stage Choreography (Pixel-Locked to Exact Viewport Center vw/2, vh/2):
 * 1. Normal-Speed Expressive Loading (>= 850ms guaranteed even on cached/instant reload):
 *    Contained MD3 primary-container shell (112x112) wrapped in pulsing Monet aura with
 *    64-point Android 16 spring-morphing primary polygon dead-center at (50vw, 50vh).
 * 2. Tactile Anticipation Compress (0 -> 130ms):
 *    Subtle camera-focus squeeze (1.0 -> 0.88) while status pill dissolves cleanly.
 * 3. Color-Wrapped Stylized Container Expansion & Google Camera Pull-In (130ms -> 860ms):
 *    Using exact 1:1 CSS-pixel SVG userSpaceOnUse masks centered at (vw/2, vh/2):
 *    - Outer Monet halo shell (secondary-container -> primary-container) expands outward
 *    - Main sculpted Monet container shell (primary-container -> tertiary-container, cookie-12)
 *      expands outward around a concentric hollow stylized polygon gap (matching the live
 *      morphed loader path!) framed by a crisp primary inner accent edge
 *    - Live page underneath pulls smoothly toward the camera (scale 0.88 -> 1.00)
 *    - Completely unmounts preloader (display:none) & clears transforms on settle so
 *      position:sticky & Safari 26 Liquid Glass remain 100% pure!
 */
import { SpringAnimator, globalScheduler } from "./spring";

const FIRST_VISIT_PLAY_MS = 760;
const REPEAT_NAV_PLAY_MS = 340;
/**
 * Maximum time (20 seconds) the preloader waits for background wallpaper,
 * Monet dynamic color extraction, fonts, and above-the-fold images before
 * gracefully revealing the page so slow external resources never deadlock entry.
 */
export const PRELOADER_TIMEOUT_MS = 20_000;
const SINGLE_IMAGE_TIMEOUT_MS = 12_000;
const FONT_READY_TIMEOUT_MS = 2_500;
const SLOW_HINT_DELAY_MS = 3_500;
const VERY_SLOW_HINT_DELAY_MS = 10_000;
const PORTAL_PLAYED_KEY = "tp_portal_played_v1";

export interface PreloaderWaitResult {
  timedOut: boolean;
}

/**
 * Coordinates resource completion (including wallpaper load & Monet color extraction)
 * against minimum normal-speed playback duration and a strict 20s timeout ceiling.
 * Guarantees we NEVER finish before `resourcesReady` settles unless the full timeout elapses.
 */
export function createPreloaderWaitRace(options: {
  resourcesReady: Promise<void>;
  minPlayReady: Promise<void>;
  timeoutMs?: number;
  scheduleTimer?: (cb: () => void, ms: number) => unknown;
  clearTimer?: (handle: unknown) => void;
}): Promise<PreloaderWaitResult> {
  const timeoutMs = Math.max(1000, options.timeoutMs ?? PRELOADER_TIMEOUT_MS);
  const schedule = options.scheduleTimer ?? ((cb, ms) => globalThis.setTimeout(cb, ms));
  const cancel = options.clearTimer ?? ((id) => globalThis.clearTimeout(id as ReturnType<typeof setTimeout>));

  let timedOut = false;
  let timerHandle: unknown = null;

  const waitOrTimeout = new Promise<void>((resolve) => {
    let done = false;
    const finish = (isTimeout: boolean) => {
      if (done) return;
      done = true;
      timedOut = isTimeout;
      if (timerHandle !== null) {
        cancel(timerHandle);
        timerHandle = null;
      }
      resolve();
    };

    timerHandle = schedule(() => finish(true), timeoutMs);
    void options.resourcesReady.then(
      () => finish(false),
      () => finish(false),
    );
  });

  return Promise.all([waitOrTimeout, options.minPlayReady]).then(() => ({ timedOut }));
}

declare global {
  interface Window {
    __tpBootAt?: number;
  }
}

function getPreferredPlayDurationMs(): number {
  try {
    const nav = performance.getEntriesByType?.("navigation")[0] as PerformanceNavigationTiming | undefined;
    const isReload = nav?.type === "reload";
    const alreadyPlayed = sessionStorage.getItem(PORTAL_PLAYED_KEY) === "1";
    sessionStorage.setItem(PORTAL_PLAYED_KEY, "1");
    // Play full expressive brand reveal on first visit or explicit reload;
    // keep normal intra-site navigation fast and snappy so content arrives early!
    if (alreadyPlayed && !isReload) {
      return REPEAT_NAV_PLAY_MS;
    }
  } catch {
    // ignore storage restrictions
  }
  return FIRST_VISIT_PLAY_MS;
}

function waitForWindowLoad(): Promise<void> {
  if (document.readyState === "complete") {
    return Promise.resolve();
  }
  return new Promise((resolve) => {
    window.addEventListener("load", () => resolve(), { once: true });
  });
}

function waitForFonts(): Promise<void> {
  if (!("fonts" in document) || !document.fonts?.ready) {
    return Promise.resolve();
  }
  return Promise.race([
    document.fonts.ready.then(
      () => undefined,
      () => undefined,
    ),
    new Promise<void>((resolve) => window.setTimeout(resolve, FONT_READY_TIMEOUT_MS)),
  ]);
}

function waitForAboveFoldImages(): Promise<void> {
  const vh = Math.max(480, window.innerHeight || 900);
  // Only wait for above-the-fold images; keep off-screen images lazy so they never delay page reveal!
  const images = Array.from(document.querySelectorAll<HTMLImageElement>("img")).filter((img) => {
    if (img.id === "tp-wallpaper-img" || !img.getAttribute("src")) return false;
    if (img.loading === "lazy") {
      const rect = img.getBoundingClientRect();
      return rect.top < vh * 1.15 && rect.bottom > -40;
    }
    const rect = img.getBoundingClientRect();
    return rect.top < vh * 1.25;
  });
  if (images.length === 0) return Promise.resolve();

  const tasks = images.map(
    (img) =>
      new Promise<void>((resolve) => {
        const finish = () => {
          window.clearTimeout(timer);
          resolve();
        };
        const timer = window.setTimeout(finish, SINGLE_IMAGE_TIMEOUT_MS);

        if (img.complete) {
          if (img.naturalWidth > 0 && typeof img.decode === "function") {
            img.decode().then(finish, finish);
          } else {
            finish();
          }
          return;
        }
        img.addEventListener(
          "load",
          () => {
            if (typeof img.decode === "function") {
              img.decode().then(finish, finish);
            } else {
              finish();
            }
          },
          { once: true },
        );
        img.addEventListener("error", finish, { once: true });
      }),
  );

  return Promise.all(tasks).then(() => undefined);
}

function waitForMinNormalPlay(): Promise<void> {
  if (globalScheduler.isReducedMotion()) return Promise.resolve();
  const minMs = getPreferredPlayDurationMs();
  const startedAt = typeof window.__tpBootAt === "number" ? window.__tpBootAt : performance.now();
  const elapsed = Math.max(0, performance.now() - startedAt);
  const remaining = Math.max(0, minMs - elapsed);
  if (remaining <= 0) return Promise.resolve();
  return new Promise((resolve) => {
    window.setTimeout(resolve, remaining);
  });
}

function buildCenteredSvgTransform(cx: number, cy: number, scalePx100: number, deg: number): string {
  const s = Math.max(0, scalePx100);
  return `translate(${cx.toFixed(2)} ${cy.toFixed(2)}) rotate(${deg.toFixed(2)}) scale(${s.toFixed(4)}) translate(-50 -50)`;
}

function syncPortalSvgViewport(preloader: HTMLElement): { vw: number; vh: number; cx: number; cy: number; diag: number } {
  const vw = Math.max(320, window.innerWidth || 1000);
  const vh = Math.max(320, window.innerHeight || 1000);
  const svg = preloader.querySelector<SVGSVGElement>("[data-preloader-svg]");
  if (svg) {
    svg.setAttribute("viewBox", `0 0 ${vw} ${vh}`);
    const masks = svg.querySelectorAll<SVGMaskElement>("mask");
    masks.forEach((m) => {
      m.setAttribute("width", String(vw));
      m.setAttribute("height", String(vh));
    });
    const fullRects = svg.querySelectorAll<SVGRectElement>("[data-preloader-fullrect]");
    fullRects.forEach((r) => {
      r.setAttribute("width", String(vw));
      r.setAttribute("height", String(vh));
    });
  }
  return { vw, vh, cx: vw / 2, cy: vh / 2, diag: Math.hypot(vw, vh) };
}

/**
 * Plays the pixel-centered, Monet color-wrapped stylized aperture zoom-through reveal.
 */
export function runStylizedPortalReveal(
  preloader: HTMLElement,
  shellEl: HTMLElement | null,
  onRevealed?: () => void,
): void {
  if (preloader.dataset.state === "hidden" || preloader.dataset.state === "expanding") {
    return;
  }

  preloader.dataset.state = "expanding";
  preloader.setAttribute("aria-busy", "false");

  if (globalScheduler.isReducedMotion()) {
    document.documentElement.dataset.pageReady = "true";
    preloader.dataset.state = "hidden";
    if (shellEl) {
      shellEl.style.transform = "";
      shellEl.style.transformOrigin = "";
    }
    onRevealed?.();
    return;
  }

  const vp = syncPortalSvgViewport(preloader);

  // Copy live morphed polygon path so the opening stylized gap matches the active shape seamlessly
  const liveLoaderPath = preloader.querySelector<SVGPathElement>(".tp-loader-path");
  const currentD = liveLoaderPath?.getAttribute("d");
  if (currentD) {
    preloader.querySelectorAll<SVGElement>(".tp-preloader-cutout-path, .tp-preloader-rim-path").forEach((el) => {
      if (el.tagName.toLowerCase() === "path") {
        el.setAttribute("d", currentD);
      }
    });
  }

  const cutoutG = preloader.querySelector<SVGGElement>("[data-preloader-cutout]");
  const shellOuterMaskG = preloader.querySelector<SVGGElement>("[data-preloader-shell-outer-mask]");
  const ringHoleMaskG = preloader.querySelector<SVGGElement>("[data-preloader-ring-hole-mask]");
  const haloOuterMaskG = preloader.querySelector<SVGGElement>("[data-preloader-halo-outer-mask]");
  const haloHoleMaskG = preloader.querySelector<SVGGElement>("[data-preloader-halo-hole-mask]");
  const rimG = preloader.querySelector<SVGGElement>("[data-preloader-rim]");

  const shellOuterRect = preloader.querySelector<SVGRectElement>("[data-preloader-shell-outer]");
  const shellMainRect = preloader.querySelector<SVGRectElement>("[data-preloader-shell-main]");
  const rimPath = preloader.querySelector<SVGElement>(".tp-preloader-rim-path");
  const auraEl = preloader.querySelector<HTMLElement>("[data-preloader-aura]");
  const containerEl = preloader.querySelector<HTMLElement>("[data-preloader-container]");
  const labelEl = preloader.querySelector<HTMLElement>("[data-preloader-label]");

  // Stage 2: Quick tactile anticipation squeeze (120ms) before the camera pull-in explosion
  if (labelEl) {
    labelEl.style.transition = "opacity 0.16s ease, transform 0.18s ease";
    labelEl.style.opacity = "0";
    labelEl.style.transform = "translate(-50%, 10px)";
  }

  const squeezeSpring = new SpringAnimator({
    initial: 1,
    config: { stiffness: 720, dampingRatio: 0.85, restDelta: 0.005, restSpeed: 0.05 },
    onUpdate: (s) => {
      if (containerEl) {
        containerEl.style.transform = `translate(-50%, -50%) scale(${s.toFixed(4)})`;
      }
    },
  });
  squeezeSpring.setTarget(0.86);

  // Stage 3: Start lush Google camera zoom-through after brief 115ms anticipation beat
  window.setTimeout(() => {
    squeezeSpring.stop();
    let triggeredContentEntrance = false;
    let activeVp = syncPortalSvgViewport(preloader);

    const onResizeDuringReveal = () => {
      activeVp = syncPortalSvgViewport(preloader);
    };
    window.addEventListener("resize", onResizeDuringReveal, { passive: true });

    // Seamless handoff scale matching the squeezed 112px * 0.86 (~96px) squircle container
    const baseOuterScale = 1.02;

    const portalSpring = new SpringAnimator({
      initial: 0,
      config: { stiffness: 128, dampingRatio: 0.94, restDelta: 0.0012, restSpeed: 0.005 },
      onUpdate: (rawP) => {
        const p = Math.max(0, Math.min(1, rawP));
        // Inner gap MUST completely clear all 4 viewport corners even across scalloped valleys
        const maxGapScale = (activeVp.diag * 1.48) / 80;

        // 1. Inner stylized aperture gap opens deliberately so the hollow center is crystal clear
        const gapScale = Math.pow(p, 1.92) * maxGapScale;
        const gapRot = p * 34;

        // 2. Sculpted Monet primary-container shell WRAPS the stylized gap with generous lush thickness!
        const mainShellScale = baseOuterScale + Math.pow(p, 1.46) * (maxGapScale * 1.46);
        const mainShellRot = -p * 18;

        // 3. Outermost secondary-container Monet halo ring wraps outside mainShell for Google Labs depth
        const haloOuterScale = mainShellScale * (1.24 + (1 - p) * 0.16);

        const gapTf = buildCenteredSvgTransform(activeVp.cx, activeVp.cy, gapScale, gapRot);
        const mainTf = buildCenteredSvgTransform(activeVp.cx, activeVp.cy, mainShellScale, mainShellRot);
        const haloTf = buildCenteredSvgTransform(activeVp.cx, activeVp.cy, haloOuterScale, mainShellRot * 0.6);

        cutoutG?.setAttribute("transform", gapTf);
        ringHoleMaskG?.setAttribute("transform", gapTf);
        rimG?.setAttribute("transform", gapTf);

        shellOuterMaskG?.setAttribute("transform", mainTf);
        haloHoleMaskG?.setAttribute("transform", mainTf);
        haloOuterMaskG?.setAttribute("transform", haloTf);

        // Reveal the layered Monet color-wrapped rings seamlessly as the HTML squircle hands off
        const ringFadeIn = Math.min(1, p / 0.065);
        const ringFadeOut = p > 0.78 ? Math.max(0, 1 - (p - 0.78) / 0.22) : 1;
        const ringAlpha = ringFadeIn * ringFadeOut;

        if (shellMainRect) shellMainRect.style.opacity = ringAlpha.toFixed(3);
        if (shellOuterRect) shellOuterRect.style.opacity = (ringAlpha * 0.74).toFixed(3);
        if (rimPath) {
          rimPath.style.opacity = (ringAlpha * 0.86).toFixed(3);
          rimPath.style.strokeWidth = `${Math.max(1.5, 3.5 - p * 1.5).toFixed(2)}`;
        }

        // Seamless handoff: HTML squircle tracks the SVG outer shell scale while crossfading out
        if (containerEl) {
          const handoffOp = Math.max(0, 1 - p * 8.5);
          const handoffScale = 0.86 + p * 1.35;
          containerEl.style.opacity = handoffOp.toFixed(3);
          containerEl.style.transform = `translate(-50%, -50%) scale(${handoffScale.toFixed(4)})`;
        }
        if (auraEl) {
          auraEl.style.opacity = Math.max(0, 0.75 - p * 2.4).toFixed(3);
        }

        // Live page pulls smoothly toward the viewer (Google camera zoom-in: 0.88 -> 1.00)
        if (shellEl) {
          const pageEase = 1 - Math.pow(1 - p, 2.6);
          const pageScale = 0.88 + 0.12 * pageEase;
          shellEl.style.transform = `scale(${pageScale.toFixed(4)})`;
          shellEl.style.transformOrigin = "50% 50vh";
        }

        // Clean final fade of any remaining corner curtain once aperture clears viewport
        if (p > 0.82) {
          preloader.style.opacity = Math.max(0, 1 - (p - 0.82) / 0.18).toFixed(3);
        }

        if (!triggeredContentEntrance && p >= 0.45) {
          triggeredContentEntrance = true;
          onRevealed?.();
        }
      },
      onRest: () => {
        window.removeEventListener("resize", onResizeDuringReveal);
        document.documentElement.dataset.pageReady = "true";
        preloader.dataset.state = "hidden";
        preloader.style.opacity = "";
        if (containerEl) {
          containerEl.style.opacity = "";
          containerEl.style.transform = "";
        }
        if (auraEl) {
          auraEl.style.opacity = "";
        }
        if (shellEl) {
          // Clear transform completely so native position:sticky works cleanly!
          shellEl.style.transform = "";
          shellEl.style.transformOrigin = "";
        }
        if (!triggeredContentEntrance) {
          triggeredContentEntrance = true;
          onRevealed?.();
        }
      },
    });

    portalSpring.setTarget(1);
  }, 115);
}

export function coordinatePagePreloader(options: {
  wallpaperReady: Promise<void>;
  hasWallpaper?: boolean;
  timeoutMs?: number;
  onRevealed?: () => void;
  onTimeout?: () => void;
}): void {
  const preloader = document.getElementById("tp-page-preloader");
  const shellEl = document.querySelector<HTMLElement>(".tp-page-shell");

  if (!preloader || preloader.dataset.state === "hidden") {
    document.documentElement.dataset.pageReady = "true";
    options.onRevealed?.();
    return;
  }

  // Sync pixel viewBox immediately on boot so gradients & center math match viewport 1:1
  syncPortalSvgViewport(preloader);

  const labelEl = preloader.querySelector<HTMLElement>("[data-preloader-label]");
  const slowHintTimer = window.setTimeout(() => {
    if (labelEl && preloader.dataset.state !== "expanding" && preloader.dataset.state !== "hidden") {
      labelEl.textContent = options.hasWallpaper
        ? "正在加载背景壁纸与动态取色..."
        : "正在准备页面资源...";
    }
  }, SLOW_HINT_DELAY_MS);
  const verySlowHintTimer = window.setTimeout(() => {
    if (labelEl && preloader.dataset.state !== "expanding" && preloader.dataset.state !== "hidden") {
      labelEl.textContent = options.hasWallpaper
        ? "外部壁纸响应较慢，继续等待取色完成（最多 20 秒）..."
        : "网络较慢，正在继续加载页面资源（最多 20 秒）...";
    }
  }, VERY_SLOW_HINT_DELAY_MS);

  const resourcesReady = Promise.all([
    waitForWindowLoad(),
    waitForFonts(),
    options.wallpaperReady,
    waitForAboveFoldImages(),
  ]).then(() => undefined);

  // Always honor BOTH resource completion (wallpaper + Monet extraction + page assets)
  // AND minimum normal-speed playback cadence, capped cleanly at 20 seconds!
  void createPreloaderWaitRace({
    resourcesReady,
    minPlayReady: waitForMinNormalPlay(),
    timeoutMs: options.timeoutMs ?? PRELOADER_TIMEOUT_MS,
  }).then(({ timedOut }) => {
    window.clearTimeout(slowHintTimer);
    window.clearTimeout(verySlowHintTimer);
    if (timedOut) {
      console.warn("[Tonalis Press] 预加载等待超时（20秒），已自动进入页面。");
      options.onTimeout?.();
    }
    window.requestAnimationFrame(() => {
      runStylizedPortalReveal(preloader, shellEl, options.onRevealed);
    });
  });
}
