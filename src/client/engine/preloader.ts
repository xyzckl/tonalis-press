/**
 * Tonalis Press — Google-Style Stylized Portal Zoom-Through Preloader Controller
 *
 * Choreography:
 * 1. Waits for ALL page resources (wallpaper + Monet extraction, fonts, images, window.load).
 * 2. Enforces a natural minimum morph duration (MIN_NORMAL_PLAY_MS = 780ms) so even cached or
 *    instant refreshes play through smoothly at normal cadence without an abrupt flicker.
 * 3. On Ready: copies the live morphed polygon path into the SVG inverted aperture mask,
 *    opens a crisp stylized polygon gap right in the center framed by an expanding Monet
 *    tonal container rim, and zooms outward toward the camera while pulling `.tp-page-shell`
 *    smoothly forward (`scale 0.92 -> 1.0`).
 * 4. On Settle: unmounts `#tp-page-preloader` (`display: none`) and clears inline transforms
 *    on `.tp-page-shell` so native `position: sticky` & Safari 26 Liquid Glass stay 100% pure.
 */
import { SpringAnimator, globalScheduler } from "./spring";

const MIN_NORMAL_PLAY_MS = 780;
const MAX_PRELOADER_WAIT_MS = 6500;
const SINGLE_IMAGE_TIMEOUT_MS = 4500;

declare global {
  interface Window {
    __tpBootAt?: number;
  }
}

function waitForWindowLoad(): Promise<void> {
  if (document.readyState === "complete") return Promise.resolve();
  return new Promise((resolve) => {
    window.addEventListener("load", () => resolve(), { once: true });
  });
}

function waitForFonts(): Promise<void> {
  if (!("fonts" in document) || !document.fonts?.ready) {
    return Promise.resolve();
  }
  return document.fonts.ready.then(
    () => undefined,
    () => undefined,
  );
}

function waitForAllPageImages(): Promise<void> {
  const images = Array.from(document.querySelectorAll<HTMLImageElement>("img")).filter(
    (img) => img.id !== "tp-wallpaper-img" && Boolean(img.getAttribute("src")),
  );
  if (images.length === 0) return Promise.resolve();

  const tasks = images.map(
    (img) =>
      new Promise<void>((resolve) => {
        if (img.loading === "lazy") {
          img.loading = "eager";
        }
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
  const startedAt = typeof window.__tpBootAt === "number" ? window.__tpBootAt : performance.now();
  const elapsed = Math.max(0, performance.now() - startedAt);
  const remaining = Math.max(0, MIN_NORMAL_PLAY_MS - elapsed);
  if (remaining <= 0) return Promise.resolve();
  return new Promise((resolve) => {
    window.setTimeout(resolve, remaining);
  });
}

/**
 * Plays the Google-style stylized aperture zoom-through reveal on any preloader element
 * that follows the `#tp-page-preloader` DOM structure.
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

  // Sync the stylized aperture shape with the loader's live morphed polygon path
  const liveLoaderPath = preloader.querySelector<SVGPathElement>(".tp-loader-path");
  const cutoutGroup = preloader.querySelector<SVGGElement>("[data-preloader-cutout]");
  const cutoutPath = preloader.querySelector<SVGPathElement>(".tp-preloader-cutout-path");
  const rimGroup = preloader.querySelector<SVGGElement>("[data-preloader-rim]");
  const rimPath = preloader.querySelector<SVGPathElement>(".tp-preloader-rim-path");
  const containerEl = preloader.querySelector<HTMLElement>("[data-preloader-container]");
  const labelEl = preloader.querySelector<HTMLElement>("[data-preloader-label]");
  const loaderEl = preloader.querySelector<HTMLElement>("[data-expressive-loader]");

  const currentD = liveLoaderPath?.getAttribute("d");
  if (currentD) {
    cutoutPath?.setAttribute("d", currentD);
    rimPath?.setAttribute("d", currentD);
  }

  let triggeredContentEntrance = false;

  // Critically-damped smooth authoritative pull-in spring (zero jitter, lush Google camera zoom)
  const portalSpring = new SpringAnimator({
    initial: 0,
    config: { stiffness: 170, dampingRatio: 0.96, restDelta: 0.0015, restSpeed: 0.006 },
    onUpdate: (rawP) => {
      const p = Math.max(0, Math.min(1, rawP));
      // Smooth exponential zoom curve: starts deliberately so the stylized central gap is
      // unmistakably visible inside the expanding container, then accelerates through the camera!
      const apertureScale = 0.08 + Math.pow(p, 2.05) * 3.35;
      const apertureRot = p * 26;
      const apertureTransform = `translate(50 50) rotate(${apertureRot.toFixed(2)}) scale(${apertureScale.toFixed(4)}) translate(-50 -50)`;

      cutoutGroup?.setAttribute("transform", apertureTransform);
      rimGroup?.setAttribute("transform", apertureTransform);

      if (rimPath) {
        // Rim glows visibly while the stylized container gap opens & expands past the screen
        const rimAlpha = p < 0.14 ? p / 0.14 : Math.max(0, 1 - Math.max(0, p - 0.55) / 0.4);
        const rimStroke = Math.max(1.4, 9.5 * (1 - p * 0.72));
        rimPath.style.opacity = rimAlpha.toFixed(3);
        rimPath.style.strokeWidth = rimStroke.toFixed(2);
      }

      // Outer tonal container expands smoothly alongside the opening stylized gap, then dissolves
      if (containerEl) {
        const cScale = 1 + Math.pow(p, 1.5) * 2.4;
        const cOpacity = Math.max(0, 1 - p * 3.1);
        containerEl.style.transform = `scale(${cScale.toFixed(4)})`;
        containerEl.style.opacity = cOpacity.toFixed(3);
        containerEl.style.borderRadius = `${Math.round(34 + p * 36)}px`;
      }

      // Inner solid polygon quickly yields to the hollow stylized window in the center
      if (loaderEl) {
        const lOpacity = Math.max(0, 1 - p * 5.2);
        const lScale = 1 - Math.min(0.28, p * 1.1);
        loaderEl.style.opacity = lOpacity.toFixed(3);
        loaderEl.style.transform = `scale(${lScale.toFixed(3)})`;
      }

      if (labelEl) {
        const lblOp = Math.max(0, 1 - p * 5.5);
        labelEl.style.opacity = lblOp.toFixed(3);
        labelEl.style.transform = `translate3d(0, ${(p * 18).toFixed(1)}px, 0)`;
      }

      // Live page pulls smoothly forward toward the camera (0.92 -> 1.00)
      if (shellEl) {
        const pageScale = 0.92 + 0.08 * (1 - Math.pow(1 - p, 2.2));
        shellEl.style.transform = `scale(${pageScale.toFixed(4)})`;
        shellEl.style.transformOrigin = "center 42vh";
      }

      // Fade remaining curtain edge once aperture clears viewport corners
      if (p > 0.74) {
        const curtainOp = Math.max(0, 1 - (p - 0.74) / 0.24);
        preloader.style.opacity = curtainOp.toFixed(3);
      }

      // Kick off subtle card entrance cascade right as the stylized portal opens wide
      if (!triggeredContentEntrance && p >= 0.42) {
        triggeredContentEntrance = true;
        onRevealed?.();
      }
    },
    onRest: () => {
      document.documentElement.dataset.pageReady = "true";
      preloader.dataset.state = "hidden";
      preloader.style.opacity = "";
      if (shellEl) {
        // MUST clear transform completely so native position:sticky works without clipping!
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
}

export function coordinatePagePreloader(options: {
  wallpaperReady: Promise<void>;
  onRevealed?: () => void;
}): void {
  const preloader = document.getElementById("tp-page-preloader");
  const shellEl = document.querySelector<HTMLElement>(".tp-page-shell");

  if (!preloader || preloader.dataset.state === "hidden") {
    document.documentElement.dataset.pageReady = "true";
    options.onRevealed?.();
    return;
  }

  const resourcesReady = Promise.all([
    waitForWindowLoad(),
    waitForFonts(),
    options.wallpaperReady,
    waitForAllPageImages(),
  ]).then(() => undefined);

  const safetyCap = new Promise<void>((resolve) => {
    window.setTimeout(resolve, MAX_PRELOADER_WAIT_MS);
  });

  // Always wait for BOTH (resources OR safetyCap) AND minimum normal-speed animation cadence!
  void Promise.all([
    Promise.race([resourcesReady, safetyCap]),
    waitForMinNormalPlay(),
  ]).then(() => {
    window.requestAnimationFrame(() => {
      runStylizedPortalReveal(preloader, shellEl, options.onRevealed);
    });
  });
}
