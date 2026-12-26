/**
 * Tonalis Press — Zero-Flash FLIP Spring Lightbox & Crisp Staggered Entrance
 * - Smooth GPU FLIP open & close from exact source thumbnail rect -> centered stage -> back
 *   (NEVER clears img src mid-close, NEVER snaps or flashes via conflicting View Transitions!)
 * - Google Photos-style drag-to-dismiss with Spring2D rubber-band & velocity inheritance
 * - Keyboard Left/Right gallery stepping inside Lightbox + counter
 * - Safari 26 compliance: hides lightbox with display:none (data-open="false") ONLY after close settles
 * - Crisp non-lagging Staggered Entrance preserving above-the-fold LCP
 */
import { SPRING_PRESETS, Spring2D, SpringAnimator, globalScheduler } from "./spring";
import { triggerHaptic } from "./haptics";

export function mountLightbox(): () => void {
  const lightbox = document.getElementById("tp-lightbox");
  const imgEl = document.getElementById("tp-lightbox-img") as HTMLImageElement | null;
  const captionEl = document.getElementById("tp-lightbox-caption");
  const counterEl = document.getElementById("tp-lightbox-counter");
  const prevBtn = document.getElementById("tp-lightbox-prev") as HTMLButtonElement | null;
  const nextBtn = document.getElementById("tp-lightbox-next") as HTMLButtonElement | null;
  const closeBtn = document.getElementById("tp-lightbox-close");
  const frameEl = lightbox?.querySelector<HTMLElement>(".tp-lightbox-frame") ?? null;
  const shellEl = document.querySelector<HTMLElement>(".tp-page-shell");

  if (!lightbox || !imgEl || !captionEl || !closeBtn || !frameEl) {
    return () => {};
  }

  let isOpen = false;
  let activeSourceImg: HTMLImageElement | null = null;
  let lastTriggerEl: HTMLElement | null = null;
  let galleryTriggers: HTMLElement[] = [];
  let galleryIndex = -1;

  // FLIP open/close geometry anchor
  let flipFromX = 0;
  let flipFromY = 18;
  let flipFromScale = 0.88;
  let flipActive = false;

  // Interactive drag-to-dismiss state
  let dragging = false;
  let dragStartX = 0;
  let dragStartY = 0;
  let lastDragY = 0;
  let lastDragTime = 0;
  let dragVelocityY = 0;

  const computeFlipOffsetToSource = (): { dx: number; dy: number; scale: number } => {
    const fallback = { dx: 0, dy: 20, scale: 0.9 };
    if (!activeSourceImg || !document.body.contains(activeSourceImg)) return fallback;
    const srcRect = activeSourceImg.getBoundingClientRect();
    const dstRect = frameEl.getBoundingClientRect();
    if (srcRect.width < 12 || srcRect.height < 12 || dstRect.width < 12 || dstRect.height < 12) {
      return fallback;
    }
    // Check if source thumbnail is reasonably within viewport
    const vw = window.innerWidth || 1000;
    const vh = window.innerHeight || 800;
    if (srcRect.bottom < -40 || srcRect.top > vh + 40 || srcRect.right < -40 || srcRect.left > vw + 40) {
      return fallback;
    }
    const srcCx = srcRect.left + srcRect.width / 2;
    const srcCy = srcRect.top + srcRect.height / 2;
    const dstCx = dstRect.left + dstRect.width / 2;
    const dstCy = dstRect.top + dstRect.height / 2;
    const scale = Math.max(0.32, Math.min(0.95, Math.min(srcRect.width / dstRect.width, srcRect.height / dstRect.height)));
    return {
      dx: srcCx - dstCx,
      dy: srcCy - dstCy,
      scale,
    };
  };

  const applyFlipFrame = (progress: number) => {
    const p = Math.max(0, Math.min(1.06, progress));
    const inv = 1 - p;
    const tx = flipFromX * inv;
    const ty = flipFromY * inv;
    const sc = flipFromScale + (1 - flipFromScale) * p;
    frameEl.style.transform = `translate3d(${tx.toFixed(1)}px, ${ty.toFixed(1)}px, 0) scale(${sc.toFixed(4)})`;
    lightbox.style.opacity = Math.max(0, Math.min(1, p)).toFixed(3);
  };

  const flipSpring = new SpringAnimator({
    initial: 0,
    config: { stiffness: 560, dampingRatio: 0.94, restDelta: 0.002, restSpeed: 0.02 },
    onUpdate: (p) => {
      if (flipActive) {
        applyFlipFrame(p);
      }
    },
    onRest: (p) => {
      if (isOpen && p >= 0.99) {
        flipActive = false;
        frameEl.style.transform = "";
        lightbox.style.opacity = "1";
      } else if (!isOpen && p <= 0.01) {
        // Safari 26 critical rule: hide & clear src strictly AFTER close animation finishes!
        flipActive = false;
        lightbox.dataset.open = "false";
        lightbox.setAttribute("aria-hidden", "true");
        lightbox.style.opacity = "";
        frameEl.style.transform = "";
        imgEl.removeAttribute("src");
        activeSourceImg = null;
        if (shellEl) shellEl.inert = false;
        if (lastTriggerEl && document.contains(lastTriggerEl)) {
          lastTriggerEl.focus();
        }
        lastTriggerEl = null;
      }
    },
  });

  const dragSpring = new Spring2D({
    initialX: 0,
    initialY: 0,
    config: SPRING_PRESETS.spatialDefault,
    onUpdate: (dx, dy) => {
      if (flipActive) return;
      const dist = Math.hypot(dx, dy);
      const shrink = Math.max(0.84, 1 - dist / 1100);
      frameEl.style.transform = `translate3d(${dx.toFixed(1)}px, ${dy.toFixed(1)}px, 0) scale(${shrink.toFixed(4)})`;
      if (isOpen) {
        const bgAlpha = Math.max(0.32, 1 - dist / 420);
        lightbox.style.opacity = bgAlpha.toFixed(3);
      }
    },
    onRest: (dx, dy) => {
      if (isOpen && !flipActive && Math.abs(dx) < 0.5 && Math.abs(dy) < 0.5) {
        frameEl.style.transform = "";
        lightbox.style.opacity = "1";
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

  const showTriggerAt = (idx: number, animateOpen: boolean) => {
    const trigger = galleryTriggers[idx];
    if (!trigger) return;
    const src = trigger.dataset.lightboxSrc;
    if (!src) return;
    const alt = trigger.dataset.lightboxAlt || "";
    const thumbImg = trigger.querySelector<HTMLImageElement>("img");

    galleryIndex = idx;
    activeSourceImg = thumbImg;
    syncGalleryNav();

    imgEl.src = src;
    imgEl.alt = alt;
    captionEl.textContent = alt || "图片预览";
    lightbox.dataset.open = "true";
    lightbox.setAttribute("aria-hidden", "false");

    if (animateOpen) {
      dragSpring.stop();
      dragSpring.setImmediate(0, 0);
      frameEl.style.transform = "";
      // Measure target frame cleanly while transparent, then launch FLIP spring from thumbnail!
      const geom = computeFlipOffsetToSource();
      flipFromX = geom.dx;
      flipFromY = geom.dy;
      flipFromScale = geom.scale;
      flipActive = true;
      flipSpring.setImmediate(0);
      flipSpring.setTarget(1);
    } else {
      flipActive = false;
      lightbox.style.opacity = "1";
    }
  };

  const openLightbox = (trigger: HTMLElement) => {
    galleryTriggers = Array.from(document.querySelectorAll<HTMLElement>("[data-lightbox-src]"));
    const idx = Math.max(0, galleryTriggers.indexOf(trigger));
    const wasOpen = isOpen;
    if (!wasOpen) {
      lastTriggerEl = trigger;
      if (shellEl) shellEl.inert = true;
    }
    isOpen = true;
    showTriggerAt(idx, !wasOpen);
    closeBtn.focus();
  };

  const imgFadeSpring = new SpringAnimator({
    initial: 1,
    config: SPRING_PRESETS.effectsDefault,
    onUpdate: (op) => {
      imgEl.style.opacity = Math.max(0, Math.min(1, op)).toFixed(3);
    },
    onRest: (op) => {
      if (op >= 0.99) imgEl.style.opacity = "";
    },
  });

  const stepGallery = (delta: -1 | 1) => {
    if (!isOpen || galleryTriggers.length <= 1) return;
    triggerHaptic("tap");
    const nextIdx = (galleryIndex + delta + galleryTriggers.length) % galleryTriggers.length;
    showTriggerAt(nextIdx, false);
    dragSpring.setImmediate(delta * 38, 0);
    dragSpring.setTarget(0, 0);
    imgFadeSpring.setImmediate(0.35);
    imgFadeSpring.setTarget(1);
  };

  const closeLightbox = () => {
    if (!isOpen) return;
    isOpen = false;
    dragging = false;
    triggerHaptic("tap");

    const dragDx = dragSpring.x.position;
    const dragDy = dragSpring.y.position;
    dragSpring.stop();

    // Measure destination thumbnail BEFORE resetting transform
    frameEl.style.transform = "";
    const geom = computeFlipOffsetToSource();
    flipFromX = geom.dx;
    flipFromY = geom.dy;
    flipFromScale = geom.scale;
    flipActive = true;

    // Start close spring smoothly from current position (including any drag offset!)
    if (Math.abs(dragDx) > 2 || Math.abs(dragDy) > 2) {
      const dist = Math.hypot(dragDx, dragDy);
      const currentProgress = Math.max(0.35, 1 - dist / 460);
      flipFromX = dragDx * 1.4;
      flipFromY = dragDy + (dragDy >= 0 ? 90 : -90);
      flipFromScale = 0.82;
      flipSpring.setImmediate(currentProgress);
      flipSpring.setTarget(0);
    } else {
      flipSpring.setImmediate(1);
      flipSpring.setTarget(0);
    }
  };

  // Drag-to-dismiss gesture on the lightbox image
  const onImgPointerDown = (ev: PointerEvent) => {
    if (!isOpen || (ev.pointerType === "mouse" && ev.button !== 0)) return;
    flipActive = false;
    flipSpring.stop();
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
    const dy = (ev.clientY - dragStartY) * 0.88;
    dragSpring.setImmediate(dx, dy);
  };

  const onImgPointerEnd = () => {
    if (!dragging || !isOpen) return;
    dragging = false;
    const dy = dragSpring.y.position;
    if (Math.abs(dy) > 95 || Math.abs(dragVelocityY) > 720) {
      closeLightbox();
    } else {
      dragSpring.setTarget(0, 0, 0, dragVelocityY * 0.18);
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
    if (ev.key === "Escape") {
      closeLightbox();
    } else if (ev.key === "ArrowLeft") {
      stepGallery(-1);
    } else if (ev.key === "ArrowRight") {
      stepGallery(1);
    } else if (ev.key === "Tab") {
      const focusable = Array.from(
        lightbox.querySelectorAll<HTMLElement>("button:not([hidden]):not([disabled])"),
      );
      if (focusable.length === 0) return;
      const first = focusable[0]!;
      const last = focusable[focusable.length - 1]!;
      const active = document.activeElement as HTMLElement | null;
      if (ev.shiftKey && (active === first || !lightbox.contains(active))) {
        ev.preventDefault();
        last.focus();
      } else if (!ev.shiftKey && (active === last || !lightbox.contains(active))) {
        ev.preventDefault();
        first.focus();
      }
    }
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
    flipSpring.stop();
    dragSpring.stop();
    imgFadeSpring.stop();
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
    if (rect.top > vh * 0.96) {
      el.dataset.staggerPending = "true";
      el.style.opacity = "0";
      el.style.setProperty("--tp-enter-y", "14px");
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

        const delayMs = Math.min(84, batchOrder * 20);
        batchOrder++;

        window.setTimeout(() => {
          const ySpring = new SpringAnimator({
            initial: 14,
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
    { threshold: 0.01, rootMargin: "0px 0px 90px 0px" },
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
