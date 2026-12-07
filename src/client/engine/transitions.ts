/**
 * Tonalis Press — View Transitions Container Transform, Interactive Drag-to-Dismiss Lightbox
 * & Non-Conflicting Staggered Entrance
 * - Race-condition guard on document.startViewTransition: safely skips stale in-flight transition
 * - Google Photos-style interactive drag-to-dismiss with Spring2D rubber-band & velocity dismiss
 * - Keyboard Left/Right gallery stepping inside Lightbox + index counter
 * - Safari 26 compliance: hides lightbox with display:none (data-open="false") ONLY after close spring settles
 * - Non-conflicting CSS-variable Staggered Entrance preserving above-the-fold LCP
 */
import { SPRING_PRESETS, Spring2D, SpringAnimator, globalScheduler } from "./spring";
import { triggerHaptic } from "./haptics";

interface ViewTransitionLike {
  finished: Promise<void>;
  skipTransition?: () => void;
}

type DocWithVT = Document & {
  startViewTransition?: (update: () => void | Promise<void>) => ViewTransitionLike;
};

let activeTransition: ViewTransitionLike | null = null;

export function runSafeViewTransition(updateDom: () => void): boolean {
  const doc = document as DocWithVT;
  if (typeof doc.startViewTransition !== "function" || globalScheduler.isReducedMotion()) {
    updateDom();
    return false;
  }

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
    return true;
  } catch {
    updateDom();
    return false;
  }
}

export function mountLightbox(): () => void {
  const lightbox = document.getElementById("tp-lightbox");
  const imgEl = document.getElementById("tp-lightbox-img") as HTMLImageElement | null;
  const captionEl = document.getElementById("tp-lightbox-caption");
  const counterEl = document.getElementById("tp-lightbox-counter");
  const prevBtn = document.getElementById("tp-lightbox-prev") as HTMLButtonElement | null;
  const nextBtn = document.getElementById("tp-lightbox-next") as HTMLButtonElement | null;
  const closeBtn = document.getElementById("tp-lightbox-close");
  const frameEl = lightbox?.querySelector<HTMLElement>(".tp-lightbox-frame") ?? null;

  if (!lightbox || !imgEl || !captionEl || !closeBtn || !frameEl) {
    return () => {};
  }

  let isOpen = false;
  let activeSourceImg: HTMLImageElement | null = null;
  let activeVtName = "";
  let galleryTriggers: HTMLElement[] = [];
  let galleryIndex = -1;

  // Interactive drag-to-dismiss state
  let dragging = false;
  let dragStartX = 0;
  let dragStartY = 0;
  let lastDragY = 0;
  let lastDragTime = 0;
  let dragVelocityY = 0;

  const dragSpring = new Spring2D({
    initialX: 0,
    initialY: 0,
    config: SPRING_PRESETS.spatialDefault,
    onUpdate: (dx, dy) => {
      const dist = Math.hypot(dx, dy);
      const shrink = Math.max(0.84, 1 - dist / 1100);
      frameEl.style.transform = `translate3d(${dx.toFixed(1)}px, ${dy.toFixed(1)}px, 0) scale(${shrink.toFixed(4)})`;
      if (isOpen) {
        const bgAlpha = Math.max(0.35, 1 - dist / 460);
        lightbox.style.opacity = bgAlpha.toFixed(3);
      }
    },
    onRest: (dx, dy) => {
      if (isOpen && Math.abs(dx) < 0.5 && Math.abs(dy) < 0.5) {
        frameEl.style.transform = "";
        lightbox.style.opacity = "1";
      }
    },
  });

  const scaleSpring = new SpringAnimator({
    initial: 0.92,
    config: SPRING_PRESETS.spatialSlow,
    onUpdate: (v) => {
      frameEl.style.transform = `scale(${v.toFixed(4)})`;
    },
    onRest: (v) => {
      if (isOpen && Math.abs(v - 1) < 0.002) {
        frameEl.style.transform = "";
      }
    },
  });

  const opacitySpring = new SpringAnimator({
    initial: 0,
    config: SPRING_PRESETS.effectsDefault,
    onUpdate: (op) => {
      lightbox.style.opacity = op.toFixed(3);
    },
    onRest: (op) => {
      // Safari 26 critical rule: display:none strictly once close animation settles to zero
      if (!isOpen && op <= 0.01) {
        lightbox.dataset.open = "false";
        lightbox.setAttribute("aria-hidden", "true");
        lightbox.style.opacity = "";
        frameEl.style.transform = "";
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

  const syncGalleryNav = () => {
    const hasMultiple = galleryTriggers.length > 1;
    if (prevBtn) prevBtn.hidden = !hasMultiple;
    if (nextBtn) nextBtn.hidden = !hasMultiple;
    if (counterEl) {
      counterEl.textContent = hasMultiple ? `${galleryIndex + 1} / ${galleryTriggers.length}` : "";
    }
  };

  const showTriggerAt = (idx: number, useViewTransition: boolean) => {
    const trigger = galleryTriggers[idx];
    if (!trigger) return;
    const src = trigger.dataset.lightboxSrc;
    if (!src) return;
    const alt = trigger.dataset.lightboxAlt || "";
    const vtName = trigger.dataset.vtName || "";
    const thumbImg = trigger.querySelector<HTMLImageElement>("img");

    // Restore previous thumbnail's vtName if stepping inside gallery
    if (activeSourceImg && activeVtName && activeSourceImg !== thumbImg) {
      activeSourceImg.style.viewTransitionName = activeVtName;
    }

    galleryIndex = idx;
    activeSourceImg = thumbImg;
    activeVtName = vtName;
    syncGalleryNav();

    const applyDom = () => {
      if (thumbImg && vtName) {
        thumbImg.style.viewTransitionName = "";
        imgEl.style.viewTransitionName = vtName;
      }
      imgEl.src = src;
      imgEl.alt = alt;
      captionEl.textContent = alt || "图片预览";
      lightbox.style.opacity = "1";
      frameEl.style.transform = "";
      lightbox.dataset.open = "true";
      lightbox.setAttribute("aria-hidden", "false");
    };

    const usedVt = useViewTransition ? runSafeViewTransition(applyDom) : (applyDom(), false);
    if (usedVt) {
      scaleSpring.setImmediate(1);
      opacitySpring.setImmediate(1);
      dragSpring.setImmediate(0, 0);
    } else if (!isOpen) {
      scaleSpring.setImmediate(0.92);
      opacitySpring.setImmediate(0);
      dragSpring.setImmediate(0, 0);
      scaleSpring.setTarget(1);
      opacitySpring.setTarget(1);
    }
  };

  const openLightbox = (trigger: HTMLElement) => {
    galleryTriggers = Array.from(document.querySelectorAll<HTMLElement>("[data-lightbox-src]"));
    const idx = Math.max(0, galleryTriggers.indexOf(trigger));
    const wasOpen = isOpen;
    isOpen = true;
    showTriggerAt(idx, !wasOpen);
    closeBtn.focus();
  };

  const stepGallery = (delta: -1 | 1) => {
    if (!isOpen || galleryTriggers.length <= 1) return;
    triggerHaptic("tap");
    const nextIdx = (galleryIndex + delta + galleryTriggers.length) % galleryTriggers.length;
    showTriggerAt(nextIdx, false);
    // Subtle horizontal spring nudge on gallery step
    dragSpring.setImmediate(delta * 26, 0);
    dragSpring.setTarget(0, 0);
  };

  const closeLightbox = () => {
    if (!isOpen) return;
    isOpen = false;
    dragging = false;
    triggerHaptic("tap");
    dragSpring.stop();

    if (
      typeof (document as DocWithVT).startViewTransition === "function" &&
      activeSourceImg &&
      activeVtName &&
      !globalScheduler.isReducedMotion()
    ) {
      const source = activeSourceImg;
      const vtName = activeVtName;
      runSafeViewTransition(() => {
        imgEl.style.viewTransitionName = "";
        source.style.viewTransitionName = vtName;
        lightbox.dataset.open = "false";
        lightbox.setAttribute("aria-hidden", "true");
        lightbox.style.opacity = "";
        frameEl.style.transform = "";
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

  // Drag-to-dismiss gesture on the lightbox image
  const onImgPointerDown = (ev: PointerEvent) => {
    if (!isOpen || (ev.pointerType === "mouse" && ev.button !== 0)) return;
    dragging = true;
    dragStartX = ev.clientX;
    dragStartY = ev.clientY;
    lastDragY = ev.clientY;
    lastDragTime = performance.now();
    dragVelocityY = 0;
    imgEl.setPointerCapture?.(ev.pointerId);
    dragSpring.stop();
  };

  const onImgPointerMove = (ev: PointerEvent) => {
    if (!dragging || !isOpen) return;
    const now = performance.now();
    const dt = Math.max(1, now - lastDragTime);
    dragVelocityY = ((ev.clientY - lastDragY) / dt) * 1000;
    lastDragY = ev.clientY;
    lastDragTime = now;

    const dx = (ev.clientX - dragStartX) * 0.45;
    const dy = (ev.clientY - dragStartY) * 0.85;
    dragSpring.setImmediate(dx, dy);
  };

  const onImgPointerEnd = () => {
    if (!dragging || !isOpen) return;
    dragging = false;
    const dy = dragSpring.y.position;
    if (Math.abs(dy) > 105 || Math.abs(dragVelocityY) > 780) {
      closeLightbox();
    } else {
      dragSpring.setTarget(0, 0, 0, dragVelocityY * 0.2);
    }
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
    if (!isOpen) return;
    if (ev.key === "Escape") closeLightbox();
    if (ev.key === "ArrowLeft") stepGallery(-1);
    if (ev.key === "ArrowRight") stepGallery(1);
  };

  const onPrev = () => stepGallery(-1);
  const onNext = () => stepGallery(1);

  document.addEventListener("click", onDocumentClick);
  closeBtn.addEventListener("click", closeLightbox);
  prevBtn?.addEventListener("click", onPrev);
  nextBtn?.addEventListener("click", onNext);
  imgEl.addEventListener("pointerdown", onImgPointerDown);
  imgEl.addEventListener("pointermove", onImgPointerMove);
  imgEl.addEventListener("pointerup", onImgPointerEnd);
  imgEl.addEventListener("pointercancel", onImgPointerEnd);
  window.addEventListener("keydown", onKeyDown);

  return () => {
    document.removeEventListener("click", onDocumentClick);
    closeBtn.removeEventListener("click", closeLightbox);
    prevBtn?.removeEventListener("click", onPrev);
    nextBtn?.removeEventListener("click", onNext);
    imgEl.removeEventListener("pointerdown", onImgPointerDown);
    imgEl.removeEventListener("pointermove", onImgPointerMove);
    imgEl.removeEventListener("pointerup", onImgPointerEnd);
    imgEl.removeEventListener("pointercancel", onImgPointerEnd);
    window.removeEventListener("keydown", onKeyDown);
    scaleSpring.stop();
    opacitySpring.stop();
    dragSpring.stop();
  };
}

export function mountStaggeredEntrance(root: ParentNode = document): () => void {
  if (globalScheduler.isReducedMotion() || typeof IntersectionObserver === "undefined") {
    return () => {};
  }

  const items = Array.from(root.querySelectorAll<HTMLElement>("[data-stagger-item]"));
  if (items.length === 0) return () => {};

  const animators: SpringAnimator[] = [];
  const vh = window.innerHeight || 900;

  for (const el of items) {
    const rect = el.getBoundingClientRect();
    if (rect.top > vh * 0.92) {
      el.dataset.staggerPending = "true";
      el.style.opacity = "0";
      el.style.setProperty("--tp-enter-y", "22px");
    }
  }

  const io = new IntersectionObserver(
    (entries) => {
      let batchOrder = 0;
      for (const entry of entries) {
        if (!entry.isIntersecting) continue;
        const el = entry.target as HTMLElement;
        io.unobserve(el);

        if (el.dataset.staggerPending !== "true") {
          continue;
        }
        delete el.dataset.staggerPending;

        const delayMs = Math.min(180, batchOrder * 28);
        batchOrder++;

        window.setTimeout(() => {
          const ySpring = new SpringAnimator({
            initial: 22,
            config: SPRING_PRESETS.spatialDefault,
            onUpdate: (y) => {
              el.style.setProperty("--tp-enter-y", `${y.toFixed(2)}px`);
            },
            onRest: () => {
              el.style.removeProperty("--tp-enter-y");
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
    { threshold: 0.04, rootMargin: "0px 0px -12px 0px" },
  );

  for (const el of items) {
    if (el.dataset.staggerPending === "true") {
      io.observe(el);
    }
  }

  return () => {
    io.disconnect();
    for (const a of animators) a.stop();
  };
}
