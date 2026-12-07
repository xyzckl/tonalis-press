/**
 * Tonalis Press — Universal Expressive Page Preloader Controller
 * Waits for ALL critical & external resources (wallpaper + Monet extraction,
 * page images, web fonts, and window.load) before smoothly lifting the curtain.
 * Includes a strict upper safety timeout so an unreachable third-party host
 * can never permanently lock a visitor out of the page.
 */
import { SPRING_PRESETS, SpringAnimator, globalScheduler } from "./spring";

const MAX_PRELOADER_WAIT_MS = 6500;
const SINGLE_IMAGE_TIMEOUT_MS = 4500;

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
        // Promote lazy images to eager so the browser actively fetches them while preloading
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

export function coordinatePagePreloader(options: {
  wallpaperReady: Promise<void>;
  onRevealed?: () => void;
}): void {
  const preloader = document.getElementById("tp-page-preloader");
  if (!preloader || preloader.dataset.state === "hidden") {
    document.documentElement.dataset.pageReady = "true";
    options.onRevealed?.();
    return;
  }

  let revealed = false;

  const revealPage = () => {
    if (revealed) return;
    revealed = true;
    document.documentElement.dataset.pageReady = "true";
    preloader.setAttribute("aria-busy", "false");

    if (globalScheduler.isReducedMotion()) {
      preloader.dataset.state = "hidden";
      options.onRevealed?.();
      return;
    }

    // Smooth critically-damped Effects Spring fade-out with subtle zoom-out
    const fadeSpring = new SpringAnimator({
      initial: 1,
      config: SPRING_PRESETS.effectsDefault,
      onUpdate: (op) => {
        const clamped = Math.max(0, Math.min(1, op));
        preloader.style.opacity = clamped.toFixed(3);
        const sc = 1 + (1 - clamped) * 0.035;
        preloader.style.transform = `scale(${sc.toFixed(4)})`;
      },
      onRest: () => {
        preloader.dataset.state = "hidden";
        preloader.style.opacity = "";
        preloader.style.transform = "";
      },
    });
    fadeSpring.setTarget(0);
    options.onRevealed?.();
  };

  const allReady = Promise.all([
    waitForWindowLoad(),
    waitForFonts(),
    options.wallpaperReady,
    waitForAllPageImages(),
  ]).then(() => undefined);

  const safetyCap = new Promise<void>((resolve) => {
    window.setTimeout(resolve, MAX_PRELOADER_WAIT_MS);
  });

  void Promise.race([allReady, safetyCap]).then(() => {
    window.requestAnimationFrame(revealPage);
  });
}
