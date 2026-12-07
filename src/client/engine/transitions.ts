/**
 * Tonalis Press — View Transitions Container Transform, Lightbox & Staggered Entrance
 * - Race-condition guard on document.startViewTransition: safely skips stale in-flight transition
 * - Safari 26 compliance: hides lightbox with display:none (data-open="false") ONLY after close spring settles
 * - Staggered entrance capped tightly under 350ms (30ms step)
 */
import { SPRING_PRESETS, SpringAnimator, globalScheduler } from "./spring";
import { triggerHaptic } from "./haptics";

interface ViewTransitionLike {
  finished: Promise<void>;
  skipTransition?: () => void;
}

type DocWithVT = Document & {
  startViewTransition?: (update: () => void | Promise<void>) => ViewTransitionLike;
};

let activeTransition: ViewTransitionLike | null = null;

export function runSafeViewTransition(updateDom: () => void): void {
  const doc = document as DocWithVT;
  if (typeof doc.startViewTransition !== "function" || globalScheduler.isReducedMotion()) {
    updateDom();
    return;
  }

  // Prevent race conditions on rapid consecutive triggers
  if (activeTransition) {
    try {
      activeTransition.skipTransition?.();
    } catch {
      // ignore
    }
    activeTransition = null;
  }

  try {
    const vt = doc.startViewTransition(() => {
      updateDom();
    });
    activeTransition = vt;
    vt.finished.finally(() => {
      if (activeTransition === vt) {
        activeTransition = null;
      }
    });
  } catch {
    updateDom();
  }
}

export function mountLightbox(): () => void {
  const lightbox = document.getElementById("tp-lightbox");
  const imgEl = document.getElementById("tp-lightbox-img") as HTMLImageElement | null;
  const captionEl = document.getElementById("tp-lightbox-caption");
  const closeBtn = document.getElementById("tp-lightbox-close");
  const frameEl = lightbox?.querySelector<HTMLElement>(".tp-lightbox-frame") ?? null;

  if (!lightbox || !imgEl || !captionEl || !closeBtn || !frameEl) {
    return () => {};
  }

  let isOpen = false;
  let activeSourceImg: HTMLImageElement | null = null;
  let activeVtName = "";

  const scaleSpring = new SpringAnimator({
    initial: 0.92,
    config: SPRING_PRESETS.spatialSlow,
    onUpdate: (v) => {
      frameEl.style.transform = `scale(${v.toFixed(4)})`;
    },
  });

  const opacitySpring = new SpringAnimator({
    initial: 0,
    config: SPRING_PRESETS.effectsDefault,
    onUpdate: (op) => {
      lightbox.style.opacity = op.toFixed(3);
    },
    onRest: (op) => {
      // Safari 26 critical rule: unmount / display:none once settled closed
      if (!isOpen && op <= 0.01) {
        lightbox.dataset.open = "false";
        lightbox.setAttribute("aria-hidden", "true");
        imgEl.removeAttribute("src");
        imgEl.style.viewTransitionName = "";
        if (activeSourceImg && activeVtName) {
          activeSourceImg.style.viewTransitionName = activeVtName;
        }
        activeSourceImg = null;
        activeVtName = "";
      }
    },
  });

  const openLightbox = (trigger: HTMLElement) => {
    const src = trigger.dataset.lightboxSrc;
    if (!src) return;
    const alt = trigger.dataset.lightboxAlt || "";
    const vtName = trigger.dataset.vtName || "";
    const thumbImg = trigger.querySelector<HTMLImageElement>("img");

    isOpen = true;
    activeSourceImg = thumbImg;
    activeVtName = vtName;

    runSafeViewTransition(() => {
      if (thumbImg && vtName) {
        thumbImg.style.viewTransitionName = "";
        imgEl.style.viewTransitionName = vtName;
      }
      imgEl.src = src;
      imgEl.alt = alt;
      captionEl.textContent = alt || "图片预览";
      lightbox.dataset.open = "true";
      lightbox.setAttribute("aria-hidden", "false");
    });

    scaleSpring.setTarget(1);
    opacitySpring.setTarget(1);
    closeBtn.focus();
  };

  const closeLightbox = () => {
    if (!isOpen) return;
    isOpen = false;
    triggerHaptic("tap");

    if (typeof (document as DocWithVT).startViewTransition === "function" && activeSourceImg && activeVtName && !globalScheduler.isReducedMotion()) {
      const source = activeSourceImg;
      const vtName = activeVtName;
      runSafeViewTransition(() => {
        imgEl.style.viewTransitionName = "";
        source.style.viewTransitionName = vtName;
        lightbox.dataset.open = "false";
        lightbox.setAttribute("aria-hidden", "true");
        imgEl.removeAttribute("src");
      });
      scaleSpring.setImmediate(0.92);
      opacitySpring.setImmediate(0);
      activeSourceImg = null;
      activeVtName = "";
      return;
    }

    scaleSpring.setTarget(0.92);
    opacitySpring.setTarget(0);
  };

  const onDocumentClick = (ev: Event) => {
    const target = ev.target as HTMLElement | null;
    const trigger = target?.closest<HTMLElement>("[data-lightbox-src]");
    if (trigger) {
      ev.preventDefault();
      openLightbox(trigger);
      return;
    }
    if (isOpen && target === lightbox) {
      closeLightbox();
    }
  };

  const onKeyDown = (ev: KeyboardEvent) => {
    if (ev.key === "Escape" && isOpen) {
      closeLightbox();
    }
  };

  document.addEventListener("click", onDocumentClick);
  closeBtn.addEventListener("click", closeLightbox);
  window.addEventListener("keydown", onKeyDown);

  return () => {
    document.removeEventListener("click", onDocumentClick);
    closeBtn.removeEventListener("click", closeLightbox);
    window.removeEventListener("keydown", onKeyDown);
    scaleSpring.stop();
    opacitySpring.stop();
  };
}

export function mountStaggeredEntrance(root: ParentNode = document): () => void {
  if (globalScheduler.isReducedMotion() || typeof IntersectionObserver === "undefined") {
    return () => {};
  }

  const items = Array.from(root.querySelectorAll<HTMLElement>("[data-stagger-item]"));
  if (items.length === 0) return () => {};

  const animators: SpringAnimator[] = [];
  const io = new IntersectionObserver(
    (entries) => {
      let batchIdx = 0;
      for (const entry of entries) {
        if (!entry.isIntersecting) continue;
        const el = entry.target as HTMLElement;
        io.unobserve(el);

        const idxAttr = Number(el.dataset.staggerIndex ?? batchIdx);
        // Tight 30ms stagger, strictly capped under 240ms delay so total stays < 350ms
        const delayMs = Math.min(240, Math.max(0, idxAttr) * 30);
        batchIdx++;

        el.style.opacity = "0";
        el.style.transform = "translateY(16px)";

        window.setTimeout(() => {
          const ySpring = new SpringAnimator({
            initial: 16,
            config: SPRING_PRESETS.spatialDefault,
            onUpdate: (y) => {
              el.style.transform = `translateY(${y.toFixed(2)}px)`;
            },
            onRest: () => {
              el.style.transform = "";
            },
          });

          const opSpring = new SpringAnimator({
            initial: 0,
            config: SPRING_PRESETS.effectsDefault,
            onUpdate: (op) => {
              el.style.opacity = op.toFixed(3);
            },
            onRest: () => {
              el.style.opacity = "";
            },
          });

          animators.push(ySpring, opSpring);
          ySpring.setTarget(0);
          opSpring.setTarget(1);
        }, delayMs);
      }
    },
    { threshold: 0.06, rootMargin: "0px 0px -16px 0px" },
  );

  for (const el of items) {
    io.observe(el);
  }

  return () => {
    io.disconnect();
    for (const a of animators) a.stop();
  };
}
