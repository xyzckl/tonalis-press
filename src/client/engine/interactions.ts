/**
 * Tonalis Press — Flagship Interruptible Micro-Interactions & Tactile Motion Suite
 * - Composable CSS-var transforms (--tp-enter-y, --tp-hover-y, --tp-press-scale) so springs NEVER conflict
 * - Press Corner Contraction (9999px -> 12px / 28px -> 16px via Spatial Fast Spring)
 * - Continuous Interruptible Card Hover Lift + Directional Material Arrow Glide
 * - 2D Spring Surface Specular Sheen (gentle Monet on-surface highlight, zero heavy shadows)
 * - Desktop Nav Bar Sliding Pill Indicator (Spatial Default Spring)
 * - Collapsible Mobile Navigation with 3-bar Hamburger -> X SVG Spring Morph + Push-Down + Content Fade
 * - FAQ & Mobile TOC Accordions with Synchronized Push-Down + Content Fade + Expand/Collapse All
 * - Authentic MD3 Switch (compact unchecked -> press swell -> velocity stretch -> elastic settle)
 * - Segmented Control sliding pill indicator + live Monet readout sync
 * - Sticky TOC Scrollspy with Sliding Active Indicator + Article Reading Progress Bar
 * - Interactive Dual-Spring Interruptibility Visualizer (for /design-preview Motion Lab)
 * - Animated Copy -> Check Material SVG Morph + Spring Toast (Safari 26 safe cleanup)
 */
import { SPRING_PRESETS, Spring2D, SpringAnimator, globalScheduler } from "./spring";
import { globalLayoutCache } from "./lifecycle";
import { applyMonetTokensSmoothly, getCurrentMonetState } from "./theme";
import { triggerHaptic } from "./haptics";
import { renderRuntimeIconSvg as renderIconSvg } from "../../shared/icons/runtime-icons";
import type { MonetVariant } from "../../shared/types";

let toastTimer: number | null = null;
let toastYSpring: SpringAnimator | null = null;
let toastOpSpring: SpringAnimator | null = null;
let toastOpen = false;

export function showToast(message: string): void {
  const el = document.getElementById("tp-toast");
  if (!el) return;
  el.textContent = message;
  toastOpen = true;
  el.dataset.visible = "true";

  if (!toastYSpring) {
    toastYSpring = new SpringAnimator({
      initial: 16,
      config: SPRING_PRESETS.spatialDefault,
      onUpdate: (y) => {
        el.style.setProperty("--tp-toast-y", `${y.toFixed(2)}px`);
      },
    });
  }
  if (!toastOpSpring) {
    toastOpSpring = new SpringAnimator({
      initial: 0,
      config: SPRING_PRESETS.effectsDefault,
      onUpdate: (op) => {
        el.style.opacity = op.toFixed(3);
      },
      onRest: (op) => {
        if (!toastOpen && op <= 0.01) {
          el.dataset.visible = "false";
          el.style.opacity = "";
        }
      },
    });
  }

  toastYSpring.setTarget(0);
  toastOpSpring.setTarget(1);

  if (toastTimer !== null) window.clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => {
    toastOpen = false;
    toastYSpring?.setTarget(14);
    toastOpSpring?.setTarget(0);
    toastTimer = null;
  }, 2100);
}

/**
 * Interactive Press Shape Morphing:
 * Contracts pill buttons (radius -> 12px) or 28px cards (-> 16px) on pointerdown
 * and compresses --tp-press-scale smoothly via Spatial Fast Spring with full velocity inheritance.
 */
export function mountPressMorph(root: ParentNode = document): Array<() => void> {
  const cleanups: Array<() => void> = [];
  const targets = Array.from(root.querySelectorAll<HTMLElement>(".tp-press-morph")).filter(
    (el) => el.dataset.surfaceEngine !== "true",
  );
  if (targets.length === 0) return cleanups;

  // Batch all style/layout reads upfront before mutating or attaching springs (zero layout thrashing)
  const measured = targets.map((el) => {
    const computedRadius = Number.parseFloat(getComputedStyle(el).borderRadius) || 28;
    const isPill = computedRadius > 100;
    const isSmall = el.classList.contains("tp-btn--sm");
    const baseRadius = isPill
      ? Math.min(28, Math.max(18, globalLayoutCache.getOffsetMetrics(el).offsetHeight / 2 || 22))
      : computedRadius;
    const pressedRadius = isPill
      ? isSmall
        ? 10
        : 12
      : Math.max(14, Math.min(18, baseRadius * 0.58));
    return { el, isPill, baseRadius, pressedRadius };
  });

  measured.forEach(({ el, isPill, baseRadius, pressedRadius }) => {

    const radiusSpring = new SpringAnimator({
      initial: baseRadius,
      config: { stiffness: 680, dampingRatio: 0.62, restDelta: 0.05, restSpeed: 0.2 },
      onUpdate: (r) => {
        el.style.borderRadius = `${Math.max(8, r).toFixed(2)}px`;
      },
      onRest: (r) => {
        if (Math.abs(r - baseRadius) < 0.2) {
          el.style.borderRadius = "";
        }
      },
    });

    const scaleSpring = new SpringAnimator({
      initial: 1,
      config: SPRING_PRESETS.spatialFast,
      onUpdate: (s) => {
        if (Math.abs(s - 1) < 0.0005) {
          el.style.removeProperty("--tp-press-scale");
        } else {
          el.style.setProperty("--tp-press-scale", s.toFixed(4));
        }
      },
      onRest: (s) => {
        if (Math.abs(s - 1) < 0.001) {
          el.style.removeProperty("--tp-press-scale");
        }
      },
    });

    let pendingTouchTimer: number | null = null;
    let touchStartX = 0;
    let touchStartY = 0;

    const triggerDown = () => {
      radiusSpring.setTarget(pressedRadius);
      scaleSpring.setTarget(isPill ? 0.945 : 0.976);
    };

    const clearPendingTouch = () => {
      if (pendingTouchTimer !== null) {
        window.clearTimeout(pendingTouchTimer);
        pendingTouchTimer = null;
      }
      window.removeEventListener("pointermove", onTouchMove);
    };

    const onTouchMove = (me: PointerEvent) => {
      if (Math.hypot(me.clientX - touchStartX, me.clientY - touchStartY) > 8) {
        clearPendingTouch();
        up();
      }
    };

    const down = (ev: PointerEvent) => {
      if (ev.pointerType === "mouse" && ev.button !== 0) return;
      if (ev.pointerType !== "touch") {
        triggerDown();
        return;
      }
      clearPendingTouch();
      touchStartX = ev.clientX;
      touchStartY = ev.clientY;
      window.addEventListener("pointermove", onTouchMove, { passive: true });
      pendingTouchTimer = window.setTimeout(() => {
        pendingTouchTimer = null;
        triggerDown();
      }, 55);
    };

    const up = () => {
      clearPendingTouch();
      radiusSpring.setTarget(baseRadius);
      scaleSpring.setTarget(1);
    };

    el.addEventListener("pointerdown", down, { passive: true });
    el.addEventListener("pointerup", up, { passive: true });
    el.addEventListener("pointercancel", up, { passive: true });
    el.addEventListener("pointerleave", up, { passive: true });

    cleanups.push(() => {
      clearPendingTouch();
      radiusSpring.stop();
      scaleSpring.stop();
      el.removeEventListener("pointerdown", down);
      el.removeEventListener("pointerup", up);
      el.removeEventListener("pointercancel", up);
      el.removeEventListener("pointerleave", up);
    });
  });

  return cleanups;
}

/**
 * Unified Pointer-Driven Interactive Material & Layered State Engine:
 * Single state compositor for EVERY card/surface across the portal & component museum.
 * Coordinates hover -> press -> focus -> idle with continuous velocity inheritance:
 * 1. Phase 1 (~100ms): pointer-tracked local specular sheen + directional border glow
 * 2. Phase 2 (~200ms): calm spring lift (2-4px), subtle scale (1.007-1.014), & Hero-only micro-tilt (<= 0.75deg)
 * 3. Phase 3 (~35-55ms lag): inner icon/arrow foreground depth parallax
 * 4. Press reverses straight from current hover velocity (zero reset jump!) + smooth corner contraction
 * 5. Keyboard focus-visible produces equivalent elevation/border state without cursor drift
 * 6. Card grids gently dim non-active siblings for clear single-card focus hierarchy
 */
export function mountCardHoverLift(root: ParentNode = document): Array<() => void> {
  const cleanups: Array<() => void> = [];
  const canHover =
    typeof window !== "undefined" && window.matchMedia
      ? window.matchMedia("(hover: hover) and (pointer: fine)").matches
      : false;

  const cards = Array.from(
    root.querySelectorAll<HTMLElement>(
      [
        ".tp-bento-card",
        ".tp-bookmark-card",
        ".tp-gallery-card",
        ".tp-lab-shape-card",
        ".tp-timeline-card",
        ".tp-lab-panel",
        ".tp-card--hero",
        ".tp-card--release",
        ".tp-card--split",
        ".tp-card--code",
        ".tp-two-col-card",
        ".tp-faq-item",
        ".tp-widget-card",
        ".tp-widget-stat",
        ".tp-md-link-card",
        ".tp-md-callout",
        ".tp-md-media",
        ".tp-toc-card",
        ".tp-metric-card",
        ".tp-feature-card",
        ".tp-step-card",
        ".tp-testimonial-card",
        ".tp-pricing-card",
        ".tp-showcase-card",
        ".tp-download-card",
        ".tp-cta-banner",
      ].join(", "),
    ),
  ).filter((card) => card.dataset.surfaceEngine !== "true");

  // Batch borderRadius reads before writing dataset.surfaceEngine (eliminates N interleaved read/writes)
  const initialRadii = cards.map((card) =>
    card.classList.contains("tp-press-morph")
      ? Number.parseFloat(getComputedStyle(card).borderRadius) || 28
      : 28,
  );

  cards.forEach((card, cardIndex) => {
    card.dataset.surfaceEngine = "true";

    const isCompact =
      card.classList.contains("tp-lab-shape-card") || card.classList.contains("tp-widget-stat");
    const isHero = card.classList.contains("tp-card--hero");
    const isGrand =
      isHero ||
      card.classList.contains("tp-cta-banner") ||
      card.classList.contains("tp-card--release") ||
      card.classList.contains("tp-card--split") ||
      card.classList.contains("tp-card--code") ||
      card.classList.contains("tp-lab-panel");
    const isSubtle =
      card.classList.contains("tp-timeline-card") ||
      card.classList.contains("tp-step-card") ||
      card.classList.contains("tp-faq-item") ||
      card.classList.contains("tp-md-callout") ||
      card.classList.contains("tp-md-media") ||
      card.classList.contains("tp-toc-card");
    const allowMicroTilt =
      canHover &&
      (isHero ||
        card.classList.contains("tp-bento-card--span2") ||
        card.classList.contains("tp-card--release"));
    const isPressMorphCard = card.classList.contains("tp-press-morph");
    const isInteractiveTarget =
      isPressMorphCard ||
      card.tagName === "A" ||
      card.tagName === "BUTTON" ||
      card.getAttribute("role") === "button";

    const targetY = isCompact ? -4.5 : isGrand ? -3 : isSubtle ? -2.5 : -4;
    const targetScale = isCompact ? 1.028 : isGrand ? 1.007 : isSubtle ? 1.008 : 1.013;
    const pressedY = 1.2;
    const pressedScale = isGrand ? 0.992 : 0.985;

    const arrow = card.querySelector<HTMLElement>(".tp-bento-arrow");
    const isDiagonal = arrow?.dataset.arrowDir === "external";
    const innerLayer = card.querySelector<HTMLElement>(
      ".tp-icon-tray, .tp-bookmark-icon-box, .tp-md-link-icon, .tp-metric-icon, .tp-download-icon-box",
    );
    const chevron = card.classList.contains("tp-faq-item")
      ? card.querySelector<HTMLElement>(".tp-accordion-chevron")
      : null;
    const groupGrid = card.closest<HTMLElement>(
      ".tp-bento-grid, .tp-bookmarks-grid, .tp-gallery-grid, .tp-metrics-grid, .tp-feature-grid, .tp-testimonials-grid, .tp-pricing-grid, .tp-showcase-grid, .tp-download-grid",
    );

    const baseRadius = initialRadii[cardIndex] ?? 28;
    const pressedRadius = Math.max(14, Math.min(18, baseRadius * 0.62));
    let cachedRect: DOMRectReadOnly | null = null;

    let hovered = false;
    let focused = false;
    let pressed = false;
    let lagTimer: number | null = null;
    let pendingTouchTimer: number | null = null;
    let touchStartX = 0;
    let touchStartY = 0;

    const ySpring = new SpringAnimator({
      initial: 0,
      config: SPRING_PRESETS.spatialDefault,
      onUpdate: (y) => {
        if (Math.abs(y) < 0.04) {
          card.style.removeProperty("--tp-hover-y");
        } else {
          card.style.setProperty("--tp-hover-y", `${y.toFixed(2)}px`);
        }
      },
      onRest: (y) => {
        if (Math.abs(y) < 0.05) card.style.removeProperty("--tp-hover-y");
      },
    });

    const scaleSpring = new SpringAnimator({
      initial: 1,
      config: isGrand ? SPRING_PRESETS.spatialDefault : SPRING_PRESETS.spatialFast,
      onUpdate: (s) => {
        if (Math.abs(s - 1) < 0.0004) {
          card.style.removeProperty("--tp-hover-scale");
        } else {
          card.style.setProperty("--tp-hover-scale", s.toFixed(4));
        }
      },
      onRest: (s) => {
        if (Math.abs(s - 1) < 0.0008) card.style.removeProperty("--tp-hover-scale");
      },
    });

    const radiusSpring = isPressMorphCard
      ? new SpringAnimator({
          initial: baseRadius,
          config: { stiffness: 680, dampingRatio: 0.66, restDelta: 0.05, restSpeed: 0.2 },
          onUpdate: (r) => {
            card.style.borderRadius = `${Math.max(12, r).toFixed(2)}px`;
          },
          onRest: (r) => {
            if (Math.abs(r - baseRadius) < 0.2) card.style.borderRadius = "";
          },
        })
      : null;

    const tiltSpring = allowMicroTilt
      ? new Spring2D({
          initialX: 0,
          initialY: 0,
          config: { stiffness: 260, dampingRatio: 0.82, restDelta: 0.01, restSpeed: 0.05 },
          onUpdate: (rx, ry) => {
            if (Math.abs(rx) < 0.01 && Math.abs(ry) < 0.01) {
              card.style.removeProperty("--tp-tilt-x");
              card.style.removeProperty("--tp-tilt-y");
            } else {
              card.style.setProperty("--tp-tilt-x", `${rx.toFixed(3)}deg`);
              card.style.setProperty("--tp-tilt-y", `${ry.toFixed(3)}deg`);
            }
          },
        })
      : null;

    const sheenPos = canHover
      ? new Spring2D({
          initialX: 50,
          initialY: 50,
          config: { stiffness: 310, dampingRatio: 0.84, restDelta: 0.1, restSpeed: 0.2 },
          onUpdate: (x, y) => {
            card.style.setProperty("--tp-sheen-x", `${x.toFixed(1)}%`);
            card.style.setProperty("--tp-sheen-y", `${y.toFixed(1)}%`);
            if (isHero) {
              card.style.setProperty("--tp-sheen-nx", ((x - 50) / 50).toFixed(3));
              card.style.setProperty("--tp-sheen-ny", ((y - 50) / 50).toFixed(3));
            }
          },
        })
      : null;

    const sheenOpSpring = canHover
      ? new SpringAnimator({
          initial: 0,
          config: { stiffness: 1200, dampingRatio: 1.0, restDelta: 0.005, restSpeed: 0.02 },
          onUpdate: (op) => {
            if (op <= 0.005) {
              card.style.removeProperty("--tp-sheen-opacity");
            } else {
              card.style.setProperty("--tp-sheen-opacity", Math.min(1, op).toFixed(3));
            }
          },
          onRest: (op) => {
            if (op <= 0.01 && !hovered) {
              delete card.dataset.sheen;
              card.style.removeProperty("--tp-sheen-opacity");
            }
          },
        })
      : null;

    const innerDepth = innerLayer
      ? new Spring2D({
          initialX: 0,
          initialY: 0,
          config: { stiffness: 240, dampingRatio: 0.74, restDelta: 0.02, restSpeed: 0.08 },
          onUpdate: (ix, iy) => {
            if (Math.abs(ix) < 0.03 && Math.abs(iy) < 0.03) {
              innerLayer.style.removeProperty("--tp-inner-x");
              innerLayer.style.removeProperty("--tp-inner-y");
            } else {
              innerLayer.style.setProperty("--tp-inner-x", `${ix.toFixed(2)}px`);
              innerLayer.style.setProperty("--tp-inner-y", `${iy.toFixed(2)}px`);
            }
          },
        })
      : null;

    const innerScaleSpring = innerLayer
      ? new SpringAnimator({
          initial: 1,
          config: { stiffness: 260, dampingRatio: 0.72, restDelta: 0.001, restSpeed: 0.01 },
          onUpdate: (sc) => {
            if (Math.abs(sc - 1) < 0.001) {
              innerLayer.style.removeProperty("--tp-inner-scale");
            } else {
              innerLayer.style.setProperty("--tp-inner-scale", sc.toFixed(4));
            }
          },
          onRest: (sc) => {
            if (Math.abs(sc - 1) < 0.002) innerLayer.style.removeProperty("--tp-inner-scale");
          },
        })
      : null;

    const arrowSpring = arrow
      ? new SpringAnimator({
          initial: 0,
          config: { stiffness: 320, dampingRatio: 0.68, restDelta: 0.002, restSpeed: 0.01 },
          onUpdate: (p) => {
            const sc = 1 + p * 0.08;
            if (isDiagonal) {
              arrow.style.transform = `translate(${(p * 3.2).toFixed(2)}px, ${(-p * 3.2).toFixed(2)}px) scale(${sc.toFixed(3)})`;
            } else {
              arrow.style.transform = `translateX(${(p * 4).toFixed(2)}px) scale(${sc.toFixed(3)})`;
            }
          },
          onRest: (p) => {
            if (Math.abs(p) < 0.01) arrow.style.transform = "";
          },
        })
      : null;

    const chevSpring = chevron
      ? new SpringAnimator({
          initial: 1,
          config: SPRING_PRESETS.spatialFast,
          onUpdate: (s) => {
            if (Math.abs(s - 1) < 0.002) {
              chevron.style.removeProperty("--tp-chev-scale");
            } else {
              chevron.style.setProperty("--tp-chev-scale", s.toFixed(3));
            }
          },
          onRest: (s) => {
            if (Math.abs(s - 1) < 0.003) chevron.style.removeProperty("--tp-chev-scale");
          },
        })
      : null;

    const syncGroupHierarchy = (active: boolean) => {
      if (!groupGrid) return;
      if (active) {
        card.dataset.cardActive = "true";
        groupGrid.dataset.hasActiveCard = "true";
      } else {
        delete card.dataset.cardActive;
        if (!groupGrid.querySelector('[data-card-active="true"]')) {
          delete groupGrid.dataset.hasActiveCard;
        }
      }
    };

    const clearLagTimer = () => {
      if (lagTimer !== null) {
        window.clearTimeout(lagTimer);
        lagTimer = null;
      }
    };

    const syncState = (immediateInner = false) => {
      const reduced = globalScheduler.isReducedMotion();
      const state = pressed ? "pressed" : hovered ? "hover" : focused ? "focus" : "idle";
      if (state === "idle") {
        delete card.dataset.cardState;
      } else {
        card.dataset.cardState = state;
      }
      syncGroupHierarchy(state !== "idle");

      if (reduced) {
        ySpring.setImmediate(0);
        scaleSpring.setImmediate(1);
        tiltSpring?.setImmediate(0, 0);
        innerDepth?.setImmediate(0, 0);
        innerScaleSpring?.setImmediate(1);
        arrowSpring?.setImmediate(0);
        return;
      }

      if (pressed && isInteractiveTarget) {
        clearLagTimer();
        ySpring.setTarget(pressedY);
        scaleSpring.setTarget(pressedScale);
        radiusSpring?.setTarget(pressedRadius);
        tiltSpring?.setTarget(0, 0);
        innerDepth?.setTarget(0, 0.8);
        innerScaleSpring?.setTarget(0.97);
        arrowSpring?.setTarget(0.35);
      } else if (hovered) {
        ySpring.setTarget(targetY);
        scaleSpring.setTarget(targetScale);
        radiusSpring?.setTarget(baseRadius);
        chevSpring?.setTarget(1.12);
        const engageInner = () => {
          if (!hovered || pressed) return;
          innerScaleSpring?.setTarget(1.045);
          arrowSpring?.setTarget(1);
        };
        if (immediateInner) {
          engageInner();
        } else {
          clearLagTimer();
          lagTimer = window.setTimeout(engageInner, 42);
        }
      } else if (focused) {
        clearLagTimer();
        ySpring.setTarget(-2);
        scaleSpring.setTarget(1.006);
        radiusSpring?.setTarget(baseRadius);
        tiltSpring?.setTarget(0, 0);
        innerDepth?.setTarget(0, -1);
        innerScaleSpring?.setTarget(1.03);
        arrowSpring?.setTarget(0.8);
        chevSpring?.setTarget(1.08);
      } else {
        clearLagTimer();
        ySpring.setTarget(0);
        scaleSpring.setTarget(1);
        radiusSpring?.setTarget(baseRadius);
        tiltSpring?.setTarget(0, 0);
        innerDepth?.setTarget(0, 0);
        innerScaleSpring?.setTarget(1);
        arrowSpring?.setTarget(0);
        chevSpring?.setTarget(1);
      }
    };

    const invalidateCachedRect = () => {
      cachedRect = null;
    };

    const onPointerEnter = (ev: PointerEvent) => {
      if (!canHover || ev.pointerType === "touch") return;
      hovered = true;
      cachedRect = card.getBoundingClientRect();
      window.addEventListener("scroll", invalidateCachedRect, { passive: true, once: true });
      if (!globalScheduler.isReducedMotion()) {
        card.dataset.sheen = "on";
        sheenOpSpring?.setTarget(1);
      }
      syncState(false);
    };

    const onPointerMove = (ev: PointerEvent) => {
      if (!canHover || ev.pointerType === "touch" || globalScheduler.isReducedMotion()) return;
      if (!cachedRect) {
        cachedRect = card.getBoundingClientRect();
      }
      const rect = cachedRect;
      if (rect.width <= 0 || rect.height <= 0) return;
      const px = Math.max(0, Math.min(100, ((ev.clientX - rect.left) / rect.width) * 100));
      const py = Math.max(0, Math.min(100, ((ev.clientY - rect.top) / rect.height) * 100));
      const nx = (px - 50) / 50; // -1 .. 1
      const ny = (py - 50) / 50; // -1 .. 1
      card.dataset.sheen = "on";
      sheenPos?.setTarget(px, py);
      sheenOpSpring?.setTarget(1);
      if (!pressed) {
        if (allowMicroTilt) {
          // Subtle 0.7deg perspective tilt aligned with unified top-left light source
          tiltSpring?.setTarget(-ny * 0.72, nx * 0.72);
        }
        innerDepth?.setTarget(nx * 2.4, ny * 2.0 - 1.2);
      }
    };

    const onPointerLeave = () => {
      hovered = false;
      pressed = false;
      cachedRect = null;
      window.removeEventListener("scroll", invalidateCachedRect);
      sheenOpSpring?.setTarget(0);
      if (isHero) sheenPos?.setTarget(50, 50);
      syncState(true);
    };

    const clearPendingTouch = () => {
      if (pendingTouchTimer !== null) {
        window.clearTimeout(pendingTouchTimer);
        pendingTouchTimer = null;
      }
      window.removeEventListener("pointermove", onTouchScrollCancel);
    };

    const onTouchScrollCancel = (me: PointerEvent) => {
      if (Math.hypot(me.clientX - touchStartX, me.clientY - touchStartY) > 8) {
        clearPendingTouch();
        if (pressed) {
          pressed = false;
          syncState(true);
        }
      }
    };

    const onPointerDown = (ev: PointerEvent) => {
      if (!isInteractiveTarget) return;
      if (ev.pointerType === "mouse" && ev.button !== 0) return;
      if (ev.pointerType !== "touch") {
        pressed = true;
        syncState(true);
        return;
      }
      clearPendingTouch();
      touchStartX = ev.clientX;
      touchStartY = ev.clientY;
      window.addEventListener("pointermove", onTouchScrollCancel, { passive: true });
      pendingTouchTimer = window.setTimeout(() => {
        pendingTouchTimer = null;
        pressed = true;
        syncState(true);
      }, 55);
    };

    const onPointerUp = () => {
      clearPendingTouch();
      if (!pressed) return;
      pressed = false;
      syncState(true);
    };

    const onFocusIn = () => {
      if (card.matches(":focus-visible") || card.querySelector(":focus-visible")) {
        focused = true;
        syncState(true);
      }
    };

    const onFocusOut = (ev: FocusEvent) => {
      const next = ev.relatedTarget as Node | null;
      if (next && card.contains(next)) return;
      focused = false;
      syncState(true);
    };

    card.addEventListener("pointerenter", onPointerEnter, { passive: true });
    card.addEventListener("pointermove", onPointerMove, { passive: true });
    card.addEventListener("pointerleave", onPointerLeave, { passive: true });
    card.addEventListener("pointerdown", onPointerDown, { passive: true });
    card.addEventListener("pointerup", onPointerUp, { passive: true });
    card.addEventListener("pointercancel", onPointerUp, { passive: true });
    card.addEventListener("focusin", onFocusIn);
    card.addEventListener("focusout", onFocusOut);

    cleanups.push(() => {
      clearLagTimer();
      clearPendingTouch();
      window.removeEventListener("scroll", invalidateCachedRect);
      ySpring.stop();
      scaleSpring.stop();
      radiusSpring?.stop();
      tiltSpring?.stop();
      sheenPos?.stop();
      sheenOpSpring?.stop();
      innerDepth?.stop();
      innerScaleSpring?.stop();
      arrowSpring?.stop();
      chevSpring?.stop();
      card.removeEventListener("pointerenter", onPointerEnter);
      card.removeEventListener("pointermove", onPointerMove);
      card.removeEventListener("pointerleave", onPointerLeave);
      card.removeEventListener("pointerdown", onPointerDown);
      card.removeEventListener("pointerup", onPointerUp);
      card.removeEventListener("pointercancel", onPointerUp);
      card.removeEventListener("focusin", onFocusIn);
      card.removeEventListener("focusout", onFocusOut);
    });
  });

  return cleanups;
}

/**
 * Backwards-compatible Surface Specular Sheen hook:
 * Surfaces owned by `mountCardHoverLift` already run the unified pointer-driven sheen & edge rim.
 * This hook only covers any standalone custom `[data-sheen-host]` elements outside the main card set.
 */
export function mountSurfaceSheen(root: ParentNode = document): Array<() => void> {
  const cleanups: Array<() => void> = [];
  if (
    globalScheduler.isReducedMotion() ||
    (typeof window !== "undefined" && window.matchMedia && !window.matchMedia("(hover: hover) and (pointer: fine)").matches)
  ) {
    return cleanups;
  }

  const hosts = root.querySelectorAll<HTMLElement>("[data-sheen-host]");
  hosts.forEach((host) => {
    if (host.dataset.surfaceEngine === "true") return;
    let cachedRect: DOMRectReadOnly | null = null;
    let hovered = false;

    const pos = new Spring2D({
      initialX: 50,
      initialY: 50,
      config: { stiffness: 300, dampingRatio: 0.84, restDelta: 0.1, restSpeed: 0.2 },
      onUpdate: (x, y) => {
        host.style.setProperty("--tp-sheen-x", `${x.toFixed(1)}%`);
        host.style.setProperty("--tp-sheen-y", `${y.toFixed(1)}%`);
      },
    });
    const opSpring = new SpringAnimator({
      initial: 0,
      config: { stiffness: 1200, dampingRatio: 1.0, restDelta: 0.005, restSpeed: 0.02 },
      onUpdate: (op) => {
        if (op <= 0.005) {
          host.style.removeProperty("--tp-sheen-opacity");
        } else {
          host.style.setProperty("--tp-sheen-opacity", Math.min(1, op).toFixed(3));
        }
      },
      onRest: (op) => {
        if (!hovered && op <= 0.01) {
          delete host.dataset.sheen;
          host.style.removeProperty("--tp-sheen-opacity");
        }
      },
    });
    const onEnter = (ev: PointerEvent) => {
      if (ev.pointerType === "touch") return;
      hovered = true;
      cachedRect = host.getBoundingClientRect();
      host.dataset.sheen = "on";
      opSpring.setTarget(1);
    };
    const onMove = (ev: PointerEvent) => {
      if (ev.pointerType === "touch" || globalScheduler.isReducedMotion()) return;
      if (!cachedRect) cachedRect = host.getBoundingClientRect();
      const rect = cachedRect;
      if (rect.width <= 0 || rect.height <= 0) return;
      host.dataset.sheen = "on";
      opSpring.setTarget(1);
      pos.setTarget(
        Math.max(0, Math.min(100, ((ev.clientX - rect.left) / rect.width) * 100)),
        Math.max(0, Math.min(100, ((ev.clientY - rect.top) / rect.height) * 100)),
      );
    };
    const onLeave = () => {
      hovered = false;
      cachedRect = null;
      opSpring.setTarget(0);
    };
    host.addEventListener("pointerenter", onEnter, { passive: true });
    host.addEventListener("pointermove", onMove, { passive: true });
    host.addEventListener("pointerleave", onLeave, { passive: true });
    cleanups.push(() => {
      pos.stop();
      opSpring.stop();
      host.removeEventListener("pointerenter", onEnter);
      host.removeEventListener("pointermove", onMove);
      host.removeEventListener("pointerleave", onLeave);
    });
  });

  return cleanups;
}

/**
 * Desktop Navigation Bar Sliding Hover/Active Pill Indicator (Spatial Default Spring).
 */
export function mountDesktopNavIndicator(): () => void {
  const nav = document.querySelector<HTMLElement>(".tp-nav-desktop");
  if (!nav) return () => {};
  const links = Array.from(nav.querySelectorAll<HTMLAnchorElement>(".tp-nav-link"));
  if (links.length === 0) return () => {};

  const pill = document.createElement("span");
  pill.className = "tp-nav-hover-pill";
  pill.setAttribute("aria-hidden", "true");
  nav.insertBefore(pill, nav.firstChild);

  const activeLink = links.find((l) => l.getAttribute("aria-current") === "page") ?? null;

  const xSpring = new SpringAnimator({
    initial: activeLink?.offsetLeft ?? 0,
    config: SPRING_PRESETS.spatialDefault,
    onUpdate: (x) => {
      pill.style.transform = `translateX(${x.toFixed(2)}px)`;
    },
  });

  const wSpring = new SpringAnimator({
    initial: activeLink?.offsetWidth ?? 0,
    config: SPRING_PRESETS.spatialDefault,
    onUpdate: (w) => {
      pill.style.width = `${Math.max(0, w).toFixed(2)}px`;
    },
  });

  const opSpring = new SpringAnimator({
    initial: 0,
    config: SPRING_PRESETS.effectsDefault,
    onUpdate: (op) => {
      pill.style.opacity = op.toFixed(3);
    },
  });

  let hovered = false;
  const moveTo = (el: HTMLElement) => {
    if (!hovered) {
      xSpring.setImmediate(el.offsetLeft);
      wSpring.setImmediate(el.offsetWidth);
    } else {
      xSpring.setTarget(el.offsetLeft);
      wSpring.setTarget(el.offsetWidth);
    }
    hovered = true;
    opSpring.setTarget(1);
  };

  const leaveNav = () => {
    hovered = false;
    opSpring.setTarget(0);
  };

  const handlers = links.map((link) => {
    const fn = () => moveTo(link);
    link.addEventListener("pointerenter", fn, { passive: true });
    link.addEventListener("focus", fn, { passive: true });
    return { link, fn };
  });

  const onFocusOut = (ev: FocusEvent) => {
    if (!nav.contains(ev.relatedTarget as Node | null)) leaveNav();
  };

  nav.addEventListener("pointerleave", leaveNav, { passive: true });
  nav.addEventListener("focusout", onFocusOut);

  return () => {
    xSpring.stop();
    wSpring.stop();
    opSpring.stop();
    nav.removeEventListener("pointerleave", leaveNav);
    nav.removeEventListener("focusout", onFocusOut);
    for (const { link, fn } of handlers) {
      link.removeEventListener("pointerenter", fn);
      link.removeEventListener("focus", fn);
    }
    pill.remove();
  };
}

/**
 * Collapsible Sticky Mobile Navigation with 3-bar Hamburger -> X SVG Spring Morph,
 * Synchronized Push-Down Compensation, and inner list opacity/slide coupling.
 */
export function mountMobileNav(): () => void {
  const toggleBtn = document.querySelector<HTMLButtonElement>("[data-mobile-menu-toggle]");
  const panel = document.querySelector<HTMLElement>("[data-mobile-menu-panel]");
  const list = panel?.querySelector<HTMLElement>(".tp-mobile-nav-list") ?? null;
  if (!toggleBtn || !panel || !list) return () => {};

  const topBar = toggleBtn.querySelector<SVGLineElement>(".tp-menu-bar--top");
  const midBar = toggleBtn.querySelector<SVGLineElement>(".tp-menu-bar--mid");
  const botBar = toggleBtn.querySelector<SVGLineElement>(".tp-menu-bar--bot");

  let open = false;
  let lastMeasuredTarget = 1;

  const applyHamburgerMorph = (p: number) => {
    const t = Math.max(0, Math.min(1.12, p));
    if (topBar) {
      topBar.style.transform = `translateY(${(t * 5).toFixed(2)}px) rotate(${(t * 45).toFixed(2)}deg)`;
    }
    if (midBar) {
      midBar.style.opacity = Math.max(0, 1 - t * 1.6).toFixed(3);
      midBar.style.transform = `scaleX(${Math.max(0, 1 - t).toFixed(3)})`;
    }
    if (botBar) {
      botBar.style.transform = `translateY(${(-t * 5).toFixed(2)}px) rotate(${(-t * 45).toFixed(2)}deg)`;
    }
  };

  const morphSpring = new SpringAnimator({
    initial: 0,
    config: SPRING_PRESETS.spatialFast,
    onUpdate: applyHamburgerMorph,
  });

  const heightSpring = new SpringAnimator({
    initial: 0,
    config: SPRING_PRESETS.spatialDefault,
    onUpdate: (h) => {
      const clampedH = Math.max(0, h);
      panel.style.height = `${clampedH.toFixed(2)}px`;
      const progress = Math.max(0, Math.min(1, clampedH / Math.max(1, lastMeasuredTarget)));
      list.style.opacity = (0.15 + 0.85 * progress).toFixed(3);
      list.style.transform = `translateY(${((1 - progress) * -6).toFixed(2)}px)`;
    },
    onRest: (h) => {
      if (open && h > 1) {
        panel.style.height = "auto";
        list.style.opacity = "";
        list.style.transform = "";
      } else if (!open) {
        panel.style.height = "0px";
        list.style.opacity = "";
        list.style.transform = "";
      }
    },
  });

  const toggle = () => {
    const currentH = panel.getBoundingClientRect().height;
    heightSpring.position = currentH;
    open = !open;
    toggleBtn.setAttribute("aria-expanded", String(open));
    lastMeasuredTarget = Math.max(1, list.scrollHeight);
    heightSpring.setTarget(open ? lastMeasuredTarget : 0);
    morphSpring.setTarget(open ? 1 : 0);
  };

  toggleBtn.addEventListener("click", toggle);
  return () => {
    toggleBtn.removeEventListener("click", toggle);
    heightSpring.stop();
    morphSpring.stop();
  };
}

/**
 * Interruptible FAQ & Mobile TOC Accordions with Synchronized Push-Down Compensation,
 * coupled inner content opacity + subtle Y glide, and Expand/Collapse All support.
 */
export function mountAccordions(root: ParentNode = document): Array<() => void> {
  const cleanups: Array<() => void> = [];
  const items = Array.from(root.querySelectorAll<HTMLElement>("[data-accordion-item]"));
  const controllers = new Map<HTMLElement, (nextOpen: boolean) => void>();

  items.forEach((item) => {
    const trigger = item.querySelector<HTMLButtonElement>("[data-accordion-trigger]");
    const panel = item.querySelector<HTMLElement>("[data-accordion-panel]");
    const content = panel?.querySelector<HTMLElement>(".tp-accordion-content") ?? null;
    const chevron = trigger?.querySelector<HTMLElement>(".tp-accordion-chevron") ?? null;
    if (!trigger || !panel || !content) return;

    let open = item.dataset.open === "true";
    let measuredH = Math.max(1, content.scrollHeight);

    if (open) {
      panel.style.height = "auto";
      if (chevron) chevron.style.setProperty("--tp-chev-rot", "180deg");
    } else {
      panel.style.height = "0px";
    }

    const heightSpring = new SpringAnimator({
      initial: open ? measuredH : 0,
      config: SPRING_PRESETS.spatialDefault,
      onUpdate: (h) => {
        const clampedH = Math.max(0, h);
        panel.style.height = `${clampedH.toFixed(2)}px`;
        const p = Math.max(0, Math.min(1, clampedH / Math.max(1, measuredH)));
        content.style.opacity = (0.12 + 0.88 * p).toFixed(3);
        content.style.transform = `translateY(${((1 - p) * -5).toFixed(2)}px)`;
      },
      onRest: () => {
        panel.style.height = open ? "auto" : "0px";
        content.style.opacity = "";
        content.style.transform = "";
      },
    });

    const rotSpring = new SpringAnimator({
      initial: open ? 180 : 0,
      config: SPRING_PRESETS.spatialDefault,
      onUpdate: (deg) => {
        if (chevron) chevron.style.setProperty("--tp-chev-rot", `${deg.toFixed(2)}deg`);
      },
    });

    const setOpen = (nextOpen: boolean) => {
      if (nextOpen === open) return;
      heightSpring.position = panel.getBoundingClientRect().height;
      measuredH = Math.max(1, content.scrollHeight);
      open = nextOpen;
      item.dataset.open = String(open);
      trigger.setAttribute("aria-expanded", String(open));
      heightSpring.setTarget(open ? measuredH : 0);
      rotSpring.setTarget(open ? 180 : 0);
    };

    controllers.set(item, setOpen);

    const onClick = () => setOpen(!open);
    trigger.addEventListener("click", onClick);
    cleanups.push(() => {
      trigger.removeEventListener("click", onClick);
      heightSpring.stop();
      rotSpring.stop();
    });
  });

  // Wire FAQ "Expand All / Collapse All" toolbar buttons if present
  const toggleAllBtns = root.querySelectorAll<HTMLButtonElement>("[data-faq-toggle-all]");
  toggleAllBtns.forEach((btn) => {
    const list = btn.closest(".tp-faq-wrap")?.querySelector(".tp-faq-list");
    if (!list) return;
    const handler = () => {
      const childItems = Array.from(list.querySelectorAll<HTMLElement>("[data-accordion-item]"));
      const allOpen = childItems.every((el) => el.dataset.open === "true");
      const target = !allOpen;
      childItems.forEach((el, idx) => {
        window.setTimeout(() => {
          controllers.get(el)?.(target);
        }, Math.min(120, idx * 24));
      });
      btn.textContent = target ? "全部收起" : "全部展开";
    };
    btn.addEventListener("click", handler);
    cleanups.push(() => btn.removeEventListener("click", handler));
  });

  return cleanups;
}

/**
 * MD3 Expressive Switch (Click + Real Continuous Pointer/Touch Drag Scrubbing):
 * Grabbing and dragging the thumb slides 1:1 with finger/mouse, stretches with velocity,
 * and snaps cleanly on release; tapping toggles immediately with spring elasticity.
 */
export function mountMd3Switches(root: ParentNode = document): Array<() => void> {
  const cleanups: Array<() => void> = [];
  const switches = root.querySelectorAll<HTMLButtonElement>("[data-md3-switch]");

  switches.forEach((btn) => {
    const thumb = btn.querySelector<HTMLElement>(".tp-md3-switch-thumb");
    const icon = btn.querySelector<HTMLElement>(".tp-md3-switch-icon");
    if (!thumb) return;

    let checked = btn.getAttribute("aria-checked") === "true";
    let dragging = false;
    let movedDuringDrag = false;
    let suppressNextClick = false;
    let startClientX = 0;
    let startPos = checked ? 24 : 0;
    let lastClientX = 0;
    let lastMoveTime = 0;
    let dragVel = 0;
    const travelPx = 24;

    const renderThumb = (x: number, v: number, baseScale: number) => {
      const stretchX = Math.min(1.3, 1 + Math.abs(v) * 0.00058);
      const squashY = Math.max(0.84, 1 / Math.sqrt(stretchX));
      const sx = baseScale * stretchX;
      const sy = baseScale * squashY;
      thumb.style.transform = `translateX(${x.toFixed(2)}px) scale(${sx.toFixed(3)}, ${sy.toFixed(3)})`;
    };

    const sizeSpring = new SpringAnimator({
      initial: checked ? 1 : 0.82,
      config: SPRING_PRESETS.spatialFast,
      onUpdate: (s) => renderThumb(xSpring.position, xSpring.velocity, s),
    });

    const xSpring = new SpringAnimator({
      initial: checked ? travelPx : 0,
      config: SPRING_PRESETS.spatialFast,
      onUpdate: (x, v) => renderThumb(x, v, sizeSpring.position),
    });

    const iconSpring = new SpringAnimator({
      initial: 1,
      config: SPRING_PRESETS.spatialFast,
      onUpdate: (s) => {
        if (icon) icon.style.transform = `scale(${Math.max(0, s).toFixed(3)})`;
      },
    });

    const commitChecked = (next: boolean, velocityImpulse = 0) => {
      const changed = next !== checked;
      checked = next;
      btn.setAttribute("aria-checked", String(checked));
      if (icon) icon.innerHTML = renderIconSvg(checked ? "check" : "close", 14);
      xSpring.setTarget(checked ? travelPx : 0, velocityImpulse);
      sizeSpring.setTarget(checked ? 1 : 0.82);
      if (changed) {
        iconSpring.position = 0.35;
        iconSpring.setTarget(1);
        triggerHaptic("switch");
      }
    };

    renderThumb(checked ? travelPx : 0, 0, checked ? 1 : 0.82);
    btn.style.touchAction = "none";

    const onDown = (ev: PointerEvent) => {
      if (ev.pointerType === "mouse" && ev.button !== 0) return;
      dragging = true;
      movedDuringDrag = false;
      startClientX = ev.clientX;
      lastClientX = ev.clientX;
      lastMoveTime = performance.now();
      dragVel = 0;
      startPos = xSpring.position;
      btn.setPointerCapture?.(ev.pointerId);
      xSpring.stop();
      sizeSpring.setTarget(1.14);
    };

    const onMove = (ev: PointerEvent) => {
      if (!dragging) return;
      const dx = ev.clientX - startClientX;
      if (Math.abs(dx) > 4) {
        movedDuringDrag = true;
      }
      const now = performance.now();
      const dt = Math.max(1, now - lastMoveTime);
      dragVel = ((ev.clientX - lastClientX) / dt) * 1000;
      lastClientX = ev.clientX;
      lastMoveTime = now;

      const clampedX = Math.max(0, Math.min(travelPx, startPos + dx));
      xSpring.position = clampedX;
      xSpring.velocity = dragVel * 0.15;
      renderThumb(clampedX, dragVel * 0.4, sizeSpring.position);
      // Live preview checked state as thumb crosses midpoint
      const previewChecked = clampedX >= travelPx / 2;
      if (btn.getAttribute("aria-checked") !== String(previewChecked)) {
        btn.setAttribute("aria-checked", String(previewChecked));
        if (icon) icon.innerHTML = renderIconSvg(previewChecked ? "check" : "close", 14);
      }
    };

    const onUp = (ev: PointerEvent) => {
      if (!dragging) return;
      dragging = false;
      try {
        btn.releasePointerCapture?.(ev.pointerId);
      } catch {
        // ignore
      }
      if (movedDuringDrag) {
        suppressNextClick = true;
        window.setTimeout(() => {
          suppressNextClick = false;
        }, 120);
        const flickOn = dragVel > 240;
        const flickOff = dragVel < -240;
        const nextChecked = flickOn ? true : flickOff ? false : xSpring.position >= travelPx / 2;
        commitChecked(nextChecked, dragVel * 0.2);
      } else {
        sizeSpring.setTarget(checked ? 1 : 0.82);
      }
    };

    const onClick = () => {
      if (suppressNextClick) {
        suppressNextClick = false;
        return;
      }
      commitChecked(!checked);
    };

    btn.addEventListener("pointerdown", onDown);
    btn.addEventListener("pointermove", onMove);
    btn.addEventListener("pointerup", onUp);
    btn.addEventListener("pointercancel", onUp);
    btn.addEventListener("click", onClick);
    cleanups.push(() => {
      btn.removeEventListener("pointerdown", onDown);
      btn.removeEventListener("pointermove", onMove);
      btn.removeEventListener("pointerup", onUp);
      btn.removeEventListener("pointercancel", onUp);
      btn.removeEventListener("click", onClick);
      xSpring.stop();
      sizeSpring.stop();
      iconSpring.stop();
    });
  });

  return cleanups;
}

/**
 * MD3 Continuous Interactive Slider (Drag + Tap + Keyboard):
 * Smooth 1:1 finger scrubbing with spring-cushioned release and thumb press swell.
 */
export function mountMd3Sliders(root: ParentNode = document): Array<() => void> {
  const cleanups: Array<() => void> = [];
  const sliders = root.querySelectorAll<HTMLElement>("[data-md3-slider]");

  sliders.forEach((wrap) => {
    const track = wrap.querySelector<HTMLElement>("[data-md3-slider-track]");
    const fill = wrap.querySelector<HTMLElement>("[data-md3-slider-fill]");
    const thumb = wrap.querySelector<HTMLElement>("[data-md3-slider-thumb]");
    const valEl = wrap.querySelector<HTMLElement>("[data-md3-slider-val]");
    if (!track || !fill || !thumb) return;

    let value = Math.max(0, Math.min(100, Number(wrap.dataset.value) || 50));
    let dragging = false;

    const render = (pct: number, thumbScale: number) => {
      const clamped = Math.max(0, Math.min(100, pct));
      fill.style.width = `${clamped.toFixed(2)}%`;
      thumb.style.left = `${clamped.toFixed(2)}%`;
      thumb.style.transform = `translateX(-50%) scale(${thumbScale.toFixed(3)})`;
      const rounded = Math.round(clamped);
      track.setAttribute("aria-valuenow", String(rounded));
      if (valEl) valEl.textContent = `${rounded}%`;
    };

    const valSpring = new SpringAnimator({
      initial: value,
      config: SPRING_PRESETS.spatialFast,
      onUpdate: (v) => render(v, thumbSpring.position),
    });

    const thumbSpring = new SpringAnimator({
      initial: 1,
      config: SPRING_PRESETS.spatialFast,
      onUpdate: (s) => {
        render(valSpring.position, s);
        if (valEl) {
          const badgeScale = 1 + Math.max(0, s - 1) * 0.42;
          valEl.style.transform = Math.abs(badgeScale - 1) < 0.002 ? "" : `scale(${badgeScale.toFixed(3)})`;
        }
      },
      onRest: (s) => {
        if (valEl && Math.abs(s - 1) < 0.005) valEl.style.transform = "";
      },
    });

    render(value, 1);

    let dragRect: DOMRectReadOnly | null = null;
    const calcPct = (clientX: number) => {
      const rect = dragRect ?? track.getBoundingClientRect();
      if (rect.width <= 0) return value;
      return Math.max(0, Math.min(100, ((clientX - rect.left) / rect.width) * 100));
    };

    const onDown = (ev: PointerEvent) => {
      if (ev.pointerType === "mouse" && ev.button !== 0) return;
      dragging = true;
      dragRect = track.getBoundingClientRect();
      track.setPointerCapture?.(ev.pointerId);
      value = calcPct(ev.clientX);
      valSpring.setTarget(value);
      thumbSpring.setTarget(1.22);
      triggerHaptic("tap");
    };

    const onMove = (ev: PointerEvent) => {
      if (!dragging) return;
      value = calcPct(ev.clientX);
      valSpring.setImmediate(value);
    };

    const onUp = (ev: PointerEvent) => {
      if (!dragging) return;
      dragging = false;
      dragRect = null;
      try {
        track.releasePointerCapture?.(ev.pointerId);
      } catch {
        // ignore
      }
      thumbSpring.setTarget(1);
    };

    const onKeyDown = (ev: KeyboardEvent) => {
      if (ev.key === "ArrowLeft" || ev.key === "ArrowDown") {
        ev.preventDefault();
        value = Math.max(0, value - 5);
        valSpring.setTarget(value);
      } else if (ev.key === "ArrowRight" || ev.key === "ArrowUp") {
        ev.preventDefault();
        value = Math.min(100, value + 5);
        valSpring.setTarget(value);
      }
    };

    track.addEventListener("pointerdown", onDown);
    track.addEventListener("pointermove", onMove);
    track.addEventListener("pointerup", onUp);
    track.addEventListener("pointercancel", onUp);
    track.addEventListener("keydown", onKeyDown);

    cleanups.push(() => {
      track.removeEventListener("pointerdown", onDown);
      track.removeEventListener("pointermove", onMove);
      track.removeEventListener("pointerup", onUp);
      track.removeEventListener("pointercancel", onUp);
      track.removeEventListener("keydown", onKeyDown);
      valSpring.stop();
      thumbSpring.stop();
    });
  });

  return cleanups;
}

/**
 * MD3 Segmented Button with Continuous Interruptible Sliding Pill Indicator
 * + Live /design-preview Monet Seed Swatches & Readout sync.
 */
export function mountSegmentedControls(root: ParentNode = document): Array<() => void> {
  const cleanups: Array<() => void> = [];
  const controls = root.querySelectorAll<HTMLElement>("[data-segmented-control]");
  const readoutEl = root.querySelector<HTMLElement>("[data-preview-monet-readout]");

  const updateReadout = (seed: string, variant: MonetVariant) => {
    if (!readoutEl) return;
    readoutEl.textContent = `${variant.toUpperCase()} · ${seed.toUpperCase()}`;
  };

  controls.forEach((ctrl) => {
    const indicator = ctrl.querySelector<HTMLElement>("[data-segmented-indicator]");
    const buttons = Array.from(ctrl.querySelectorAll<HTMLButtonElement>(".tp-segmented-btn"));
    if (!indicator || buttons.length === 0) return;

    const getMetrics = (btn: HTMLElement) => ({
      left: btn.offsetLeft,
      width: btn.offsetWidth,
    });

    const initialBtn = buttons.find((b) => b.getAttribute("aria-checked") === "true") ?? buttons[0]!;
    const initM = getMetrics(initialBtn);

    const xSpring = new SpringAnimator({
      initial: initM.left,
      config: SPRING_PRESETS.spatialDefault,
      onUpdate: (x, v) => {
        const stretchX = Math.min(1.14, 1 + Math.abs(v) * 0.00014);
        const squashY = Math.max(0.92, 1 / Math.sqrt(stretchX));
        indicator.style.transform = `translateX(${x.toFixed(2)}px) scale(${stretchX.toFixed(3)}, ${squashY.toFixed(3)})`;
      },
      onRest: (x) => {
        indicator.style.transform = `translateX(${x.toFixed(2)}px)`;
      },
    });

    const wSpring = new SpringAnimator({
      initial: initM.width,
      config: SPRING_PRESETS.spatialDefault,
      onUpdate: (w) => {
        indicator.style.width = `${Math.max(24, w).toFixed(2)}px`;
      },
    });

    indicator.style.transform = `translateX(${initM.left}px)`;
    indicator.style.width = `${initM.width}px`;

    const selectButton = (btn: HTMLButtonElement) => {
      buttons.forEach((b) => b.setAttribute("aria-checked", String(b === btn)));
      const m = getMetrics(btn);
      xSpring.setTarget(m.left);
      wSpring.setTarget(m.width);

      if (ctrl.hasAttribute("data-preview-variant-picker")) {
        const variant = (btn.dataset.value as MonetVariant) || "expressive";
        const state = getCurrentMonetState();
        applyMonetTokensSmoothly(state.seed, variant, state.contrast, false);
        updateReadout(state.seed, variant);
      }
    };

    const handlers = buttons.map((btn) => {
      const handler = () => selectButton(btn);
      btn.addEventListener("click", handler);
      return { btn, handler };
    });

    const onResize = () => {
      const active = buttons.find((b) => b.getAttribute("aria-checked") === "true") ?? buttons[0]!;
      const m = getMetrics(active);
      if (m.width <= 0) return;
      xSpring.setImmediate(m.left);
      wSpring.setImmediate(m.width);
    };
    window.addEventListener("resize", onResize, { passive: true });
    let ro: ResizeObserver | null = null;
    if (typeof ResizeObserver !== "undefined") {
      ro = new ResizeObserver(() => onResize());
      ro.observe(ctrl);
    }
    if ("fonts" in document && document.fonts?.ready) {
      void document.fonts.ready.then(() => onResize());
    }

    cleanups.push(() => {
      xSpring.stop();
      wSpring.stop();
      ro?.disconnect();
      window.removeEventListener("resize", onResize);
      for (const { btn, handler } of handlers) {
        btn.removeEventListener("click", handler);
      }
    });
  });

  const seedSwatches = Array.from(
    root.querySelectorAll<HTMLButtonElement>("[data-preview-seed-picker] [data-seed]"),
  );
  seedSwatches.forEach((btn) => {
    const handler = () => {
      const seed = btn.dataset.seed;
      if (!seed) return;
      seedSwatches.forEach((s) => {
        s.dataset.active = String(s === btn);
      });
      const state = getCurrentMonetState();
      applyMonetTokensSmoothly(seed, state.variant, state.contrast, false);
      updateReadout(seed, state.variant);
    };
    btn.addEventListener("click", handler);
    cleanups.push(() => btn.removeEventListener("click", handler));
  });

  const initState = getCurrentMonetState();
  updateReadout(initState.seed, initState.variant);

  return cleanups;
}

/**
 * Sticky Right & Sidebar TOC Scrollspy with Spatial-Spring Sliding Active Pill Indicator.
 * - Measures exact coordinates relative to `.tp-toc-list` (never `link.offsetTop` inside relative `<li>`!)
 * - Supports both inline `.tp-toc-aside` and sidebar-fused `.tp-widget-card--toc`
 * - Accurate scroll-position resolver (handles fast scroll, reverse scroll, short sections & page bottom)
 * - Immediate Q-bounce pill glide on TOC click + mobile TOC auto-collapse after jumping to heading
 */
export function mountTocScrollspy(root: ParentNode = document): () => void {
  const lists = Array.from(
    root.querySelectorAll<HTMLElement>(".tp-toc-aside .tp-toc-list, .tp-widget-card--toc .tp-toc-list"),
  );
  const cleanups: Array<() => void> = [];

  for (const listEl of lists) {
    const tocLinks = Array.from(listEl.querySelectorAll<HTMLAnchorElement>(".tp-toc-link"));
    if (tocLinks.length === 0) continue;

    const headingPairs = tocLinks
      .map((link) => {
        const rawId = link.getAttribute("href")?.replace(/^#/, "") ?? "";
        let id = rawId;
        try {
          id = decodeURIComponent(rawId);
        } catch {
          // keep rawId
        }
        const heading = id ? document.getElementById(id) : null;
        const item = link.closest<HTMLElement>(".tp-toc-item") ?? link;
        return heading ? { link, item, heading } : null;
      })
      .filter((p): p is { link: HTMLAnchorElement; item: HTMLElement; heading: HTMLElement } => p !== null);

    if (headingPairs.length === 0) continue;

    const pill = document.createElement("span");
    pill.className = "tp-toc-active-pill";
    pill.setAttribute("aria-hidden", "true");
    listEl.insertBefore(pill, listEl.firstChild);

    // Compute exact offset relative to listEl, immune to relative <li> offsetParent and CSS scale()
    const measureLinkGeometry = (pair: { link: HTMLAnchorElement; item: HTMLElement }) => {
      const top = pair.item.offsetTop + (pair.link !== pair.item ? pair.link.offsetTop : 0);
      const height = Math.max(24, pair.link.offsetHeight || pair.item.offsetHeight);
      return { top, height };
    };

    const initGeom = measureLinkGeometry(headingPairs[0]!);
    let activeHeading: HTMLElement = headingPairs[0]!.heading;
    let clickLockUntil = 0;

    const ySpring = new SpringAnimator({
      initial: initGeom.top,
      config: SPRING_PRESETS.spatialDefault,
      onUpdate: (y) => {
        pill.style.transform = `translate3d(0, ${y.toFixed(1)}px, 0)`;
      },
    });

    const hSpring = new SpringAnimator({
      initial: initGeom.height,
      config: SPRING_PRESETS.spatialDefault,
      onUpdate: (h) => {
        pill.style.height = `${Math.max(24, h).toFixed(1)}px`;
      },
    });

    const setActive = (nextHeading: HTMLElement, immediate = false) => {
      if (!immediate && nextHeading === activeHeading) return;
      activeHeading = nextHeading;
      for (const pair of headingPairs) {
        if (pair.heading === nextHeading) {
          pair.link.setAttribute("aria-current", "location");
          const geom = measureLinkGeometry(pair);
          if (immediate) {
            ySpring.setImmediate(geom.top);
            hSpring.setImmediate(geom.height);
          } else {
            ySpring.setTarget(geom.top);
            hSpring.setTarget(geom.height);
          }
        } else {
          pair.link.removeAttribute("aria-current");
        }
      }
    };

    const resolveActiveFromScroll = (immediate = false) => {
      if (!immediate && performance.now() < clickLockUntil) return;
      const anchorLine = 132;
      const scrollBottom = window.scrollY + window.innerHeight;
      const docHeight = document.documentElement.scrollHeight;

      // Check if we're scrolled near the very bottom and last heading is visible in viewport
      if (docHeight - scrollBottom <= 16) {
        const last = headingPairs[headingPairs.length - 1]!;
        if (last.heading.getBoundingClientRect().top < window.innerHeight) {
          setActive(last.heading, immediate);
          return;
        }
      }

      let chosen = headingPairs[0]!.heading;
      for (const pair of headingPairs) {
        const rect = pair.heading.getBoundingClientRect();
        if (rect.top <= anchorLine) {
          chosen = pair.heading;
        } else {
          break;
        }
      }
      setActive(chosen, immediate);
    };

    let rafPending = false;
    const onScroll = () => {
      if (rafPending) return;
      rafPending = true;
      window.requestAnimationFrame(() => {
        rafPending = false;
        resolveActiveFromScroll(false);
      });
    };

    const onResize = () => {
      const currentPair = headingPairs.find((p) => p.heading === activeHeading) ?? headingPairs[0]!;
      const geom = measureLinkGeometry(currentPair);
      if (geom.height <= 0) return;
      ySpring.setImmediate(geom.top);
      hSpring.setImmediate(geom.height);
    };

    const linkHandlers = headingPairs.map((pair) => {
      const handler = () => {
        triggerHaptic("tap");
        clickLockUntil = performance.now() + 550;
        setActive(pair.heading, false);
      };
      pair.link.addEventListener("click", handler);
      return { link: pair.link, handler };
    });

    // Initial pin + automatic re-sync when fonts load or container resizes (e.g. mobile -> desktop)
    setActive(headingPairs[0]!.heading, true);
    resolveActiveFromScroll(true);
    window.requestAnimationFrame(() => onResize());

    let ro: ResizeObserver | null = null;
    if (typeof ResizeObserver !== "undefined") {
      ro = new ResizeObserver(() => onResize());
      ro.observe(listEl);
    }
    if ("fonts" in document && document.fonts?.ready) {
      void document.fonts.ready.then(() => onResize());
    }

    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onResize, { passive: true });

    cleanups.push(() => {
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onResize);
      ro?.disconnect();
      for (const { link, handler } of linkHandlers) {
        link.removeEventListener("click", handler);
      }
      ySpring.stop();
      hSpring.stop();
      pill.remove();
    });
  }

  // Mobile TOC: auto-collapse drawer cleanly after tapping a heading link
  const mobileTocBoxes = Array.from(root.querySelectorAll<HTMLElement>(".tp-toc-mobile"));
  for (const box of mobileTocBoxes) {
    const trigger = box.querySelector<HTMLButtonElement>("[data-accordion-trigger]");
    const onLinkClick = (ev: Event) => {
      const link = (ev.target as HTMLElement | null)?.closest<HTMLAnchorElement>(".tp-toc-link");
      if (!link || !trigger) return;
      if (box.dataset.open === "true") {
        window.setTimeout(() => trigger.click(), 120);
      }
    };
    box.addEventListener("click", onLinkClick);
    cleanups.push(() => box.removeEventListener("click", onLinkClick));
  }

  return () => cleanups.forEach((fn) => fn());
}

/**
 * Article Reading Progress Bar (auto-mounts strictly when a long Markdown article exists).
 */
export function mountReadingProgress(): () => void {
  const article = document.querySelector<HTMLElement>(".tp-card--markdown");
  const bar = document.getElementById("tp-reading-progress");
  if (!article || !bar) return () => {};

  bar.dataset.enabled = "true";
  let rafPending = false;

  const update = () => {
    rafPending = false;
    const rect = article.getBoundingClientRect();
    const total = Math.max(1, article.offsetHeight - window.innerHeight * 0.65);
    const passed = Math.max(0, -rect.top + window.innerHeight * 0.15);
    const ratio = Math.max(0, Math.min(1, passed / total));
    bar.style.transform = `scaleX(${ratio.toFixed(4)})`;
  };

  const onScroll = () => {
    if (!rafPending) {
      rafPending = true;
      requestAnimationFrame(update);
    }
  };

  update();
  window.addEventListener("scroll", onScroll, { passive: true });
  window.addEventListener("resize", onScroll, { passive: true });
  return () => {
    window.removeEventListener("scroll", onScroll);
    window.removeEventListener("resize", onScroll);
  };
}

/**
 * Topbar Scrolled Glass Elevation State.
 */
export function mountTopbarScrollState(): () => void {
  const topbar = document.querySelector<HTMLElement>(".tp-topbar");
  if (!topbar) return () => {};

  let scrolled = false;
  let rafPending = false;
  const sync = () => {
    rafPending = false;
    const next = window.scrollY > 12;
    if (next !== scrolled) {
      scrolled = next;
      topbar.dataset.scrolled = String(next);
    }
  };
  const onScroll = () => {
    if (rafPending) return;
    rafPending = true;
    window.requestAnimationFrame(sync);
  };

  sync();
  window.addEventListener("scroll", onScroll, { passive: true });
  return () => window.removeEventListener("scroll", onScroll);
}

/**
 * Interactive Dual-Spring Interruptibility Lab (mounted exclusively on /design-preview).
 * Supports BOTH tapping AND continuous finger/mouse dragging along the track!
 */
export function mountSpringPhaseLab(root: ParentNode = document): () => void {
  const track = root.querySelector<HTMLElement>("[data-spring-lab-track]");
  const spatialPuck = root.querySelector<HTMLElement>("[data-spring-lab-spatial]");
  const effectsPuck = root.querySelector<HTMLElement>("[data-spring-lab-effects]");
  const statsEl = root.querySelector<HTMLElement>("[data-spring-lab-stats]");
  if (!track || !spatialPuck || !effectsPuck) return () => {};

  let targetPct = 15;
  let dragging = false;
  track.style.touchAction = "none";

  const spatial = new SpringAnimator({
    initial: 15,
    config: { stiffness: 520, dampingRatio: 0.72, restDelta: 0.05, restSpeed: 0.1 },
    onUpdate: (x, v) => {
      spatialPuck.style.left = `${x.toFixed(2)}%`;
      if (statsEl) {
        statsEl.textContent = `Spatial x=${x.toFixed(1)}% v=${v.toFixed(0)} · Effects x=${effects.position.toFixed(1)}% (zero overshoot)`;
      }
    },
  });

  const effects = new SpringAnimator({
    initial: 15,
    config: { stiffness: 520, dampingRatio: 1.0, restDelta: 0.05, restSpeed: 0.1 },
    onUpdate: (x) => {
      effectsPuck.style.left = `${x.toFixed(2)}%`;
    },
  });

  spatialPuck.style.left = "15%";
  effectsPuck.style.left = "15%";

  let dragRect: DOMRectReadOnly | null = null;
  const updateTarget = (clientX: number) => {
    const rect = dragRect ?? track.getBoundingClientRect();
    if (rect.width <= 0) return;
    const rawPct = ((clientX - rect.left) / rect.width) * 100;
    targetPct = Math.max(8, Math.min(92, rawPct));
    spatial.setTarget(targetPct);
    effects.setTarget(targetPct);
  };

  const onDown = (ev: PointerEvent) => {
    if (ev.pointerType === "mouse" && ev.button !== 0) return;
    dragging = true;
    dragRect = track.getBoundingClientRect();
    track.setPointerCapture?.(ev.pointerId);
    updateTarget(ev.clientX);
  };
  const onMove = (ev: PointerEvent) => {
    if (!dragging) return;
    updateTarget(ev.clientX);
  };
  const onUp = (ev: PointerEvent) => {
    if (!dragging) return;
    dragging = false;
    dragRect = null;
    try {
      track.releasePointerCapture?.(ev.pointerId);
    } catch {
      // ignore
    }
  };

  track.addEventListener("pointerdown", onDown);
  track.addEventListener("pointermove", onMove);
  track.addEventListener("pointerup", onUp);
  track.addEventListener("pointercancel", onUp);
  return () => {
    track.removeEventListener("pointerdown", onDown);
    track.removeEventListener("pointermove", onMove);
    track.removeEventListener("pointerup", onUp);
    track.removeEventListener("pointercancel", onUp);
    spatial.stop();
    effects.stop();
  };
}

/**
 * Unified Tactile Button, Icon-Button, Utility Pill, Filter Chip, Seed Dot & Widget-Link Springs.
 * - Dynamically resolves live SVG icons so innerHTML swaps (theme toggle / copy feedback) never sever springs
 * - Honors declarative `data-icon-motion` ("nudge" | "rotate" | "pop" | "pulse" | "static")
 * - Leading-icon safe: never crashes leading icons right into adjacent label text!
 * - Preserves hover state on pointerup while cursor remains over button & ignores touch hover leaks
 * - Keyboard focus-visible parity + extended coverage across footer shortcuts, explorer chips & sort buttons
 */
export function mountIconButtonMotion(root: ParentNode = document): Array<() => void> {
  const cleanups: Array<() => void> = [];
  const hasHover =
    typeof window !== "undefined" && window.matchMedia ? window.matchMedia("(hover: hover)").matches : true;

  const controls = root.querySelectorAll<HTMLElement>(
    [
      ".tp-btn",
      ".tp-icon-btn",
      ".tp-footer-pill",
      ".tp-footer-shortcuts-btn",
      ".tp-feed-filter-chip",
      ".tp-explorer-chip",
      ".tp-mobile-nav-link",
      ".tp-sort-btn",
      ".tp-seed-dot",
      ".tp-widget-link",
    ].join(", "),
  );

  const resolveActiveIcon = (btn: HTMLElement): { el: HTMLElement | SVGElement; isLeading: boolean; motion: string; name: string } | null => {
    const icons = Array.from(
      btn.querySelectorAll<HTMLElement | SVGElement>(".tp-bento-arrow, .tp-btn-icon, svg"),
    );
    if (icons.length === 0) return null;
    // Prefer trailing directional icon (.tp-bento-arrow or last .tp-btn-icon), otherwise first live svg
    const target =
      icons.find((el) => el.classList.contains("tp-bento-arrow")) ??
      icons.filter((el) => el.classList.contains("tp-btn-icon")).pop() ??
      icons[0]!;
    const svg = target.tagName.toLowerCase() === "svg" ? target : target.querySelector("svg");
    const motion = (svg?.getAttribute("data-icon-motion") || target.getAttribute("data-icon-motion") || "").toLowerCase();
    const name = (
      svg?.getAttribute("data-icon-name") ||
      svg?.getAttribute("data-icon") ||
      target.getAttribute("data-icon-name") ||
      target.getAttribute("data-icon") ||
      ""
    ).toLowerCase();

    // Detect if icon precedes a text label node inside the button (leading icon)
    let isLeading = false;
    const labelSpan = btn.querySelector("span:not([data-theme-icon]):not(.tp-ripple-wave):not(.tp-bento-arrow)");
    if (labelSpan && labelSpan !== target && !target.contains(labelSpan)) {
      const pos = target.compareDocumentPosition(labelSpan);
      if (pos & Node.DOCUMENT_POSITION_FOLLOWING) {
        isLeading = true;
      }
    }
    return { el: target, isLeading, motion, name };
  };

  controls.forEach((btn) => {
    const isIconBtn = btn.classList.contains("tp-icon-btn");
    const isSeedDot = btn.classList.contains("tp-seed-dot");
    const isWidgetLink =
      btn.classList.contains("tp-widget-link") || btn.classList.contains("tp-mobile-nav-link");
    const isBtn = btn.classList.contains("tp-btn");

    const hoverScaleTarget = isSeedDot ? 1.12 : isIconBtn ? 1.09 : isWidgetLink ? 1.015 : isBtn ? 1.035 : 1.045;
    const hoverYTarget = isWidgetLink ? 0 : -2;
    const hoverXTarget = isWidgetLink ? 4 : 0;

    let hovered = false;
    let focused = false;

    const hoverScaleSpring = new SpringAnimator({
      initial: 1,
      config: SPRING_PRESETS.spatialFast,
      onUpdate: (s) => {
        if (Math.abs(s - 1) < 0.0005) {
          btn.style.removeProperty("--tp-hover-scale");
        } else {
          btn.style.setProperty("--tp-hover-scale", s.toFixed(4));
        }
      },
      onRest: (s) => {
        if (Math.abs(s - 1) < 0.001) btn.style.removeProperty("--tp-hover-scale");
      },
    });

    const hoverOffsetSpring = new SpringAnimator({
      initial: 0,
      config: SPRING_PRESETS.spatialDefault,
      onUpdate: (v) => {
        if (isWidgetLink) {
          if (Math.abs(v) < 0.04) btn.style.removeProperty("--tp-hover-x");
          else btn.style.setProperty("--tp-hover-x", `${v.toFixed(2)}px`);
        } else {
          if (Math.abs(v) < 0.04) btn.style.removeProperty("--tp-hover-y");
          else btn.style.setProperty("--tp-hover-y", `${v.toFixed(2)}px`);
        }
      },
      onRest: (v) => {
        if (Math.abs(v) < 0.05) {
          btn.style.removeProperty(isWidgetLink ? "--tp-hover-x" : "--tp-hover-y");
        }
      },
    });

    const iconSpring = !isSeedDot
      ? new SpringAnimator({
          initial: 0,
          config: SPRING_PRESETS.spatialFast,
          onUpdate: (p) => {
            const info = resolveActiveIcon(btn);
            if (!info) return;
            const { el, isLeading, motion, name } = info;
            if (motion === "static" || Math.abs(p) < 0.003) {
              el.style.transform = "";
              return;
            }
            if (motion === "rotate") {
              const deg = name === "moon" ? p * -16 : p * 22;
              el.style.transform = `rotate(${deg.toFixed(2)}deg) scale(${(1 + p * 0.08).toFixed(3)})`;
            } else if (motion === "pop" || motion === "pulse") {
              el.style.transform = `scale(${(1 + p * 0.14).toFixed(3)})`;
            } else if (motion === "nudge" || isBtn || isWidgetLink) {
              if (name === "arrow_back" || name === "chevron_left") {
                el.style.transform = `translateX(${(-p * 3.2).toFixed(2)}px) scale(${(1 + p * 0.06).toFixed(3)})`;
              } else if (name === "open_in_new") {
                el.style.transform = `translate(${(p * 2.4).toFixed(2)}px, ${(-p * 2.4).toFixed(2)}px) scale(${(1 + p * 0.07).toFixed(3)})`;
              } else if (name === "arrow_up" || name === "chevron_up") {
                el.style.transform = `translateY(${(-p * 3.0).toFixed(2)}px) scale(${(1 + p * 0.06).toFixed(3)})`;
              } else if (name === "arrow_down" || name === "chevron_down" || name === "download") {
                el.style.transform = `translateY(${(p * 2.4).toFixed(2)}px) scale(${(1 + p * 0.06).toFixed(3)})`;
              } else if (isLeading) {
                // Never push a leading icon rightward into the adjacent button text
                el.style.transform = `scale(${(1 + p * 0.11).toFixed(3)})`;
              } else {
                el.style.transform = `translateX(${(p * 3.5).toFixed(2)}px) scale(${(1 + p * 0.08).toFixed(3)})`;
              }
            } else {
              el.style.transform = `scale(${(1 + p * 0.12).toFixed(3)})`;
            }
          },
          onRest: (p) => {
            if (Math.abs(p) < 0.005) {
              const info = resolveActiveIcon(btn);
              if (info) info.el.style.transform = "";
            }
          },
        })
      : null;

    const syncIdleOrActive = (impulse = 0) => {
      const engaged = hovered || focused;
      if (engaged) {
        hoverScaleSpring.setTarget(hoverScaleTarget, impulse);
        hoverOffsetSpring.setTarget(isWidgetLink ? hoverXTarget : hoverYTarget);
        iconSpring?.setTarget(1, impulse);
      } else {
        hoverScaleSpring.setTarget(1, impulse);
        hoverOffsetSpring.setTarget(0);
        iconSpring?.setTarget(0, impulse);
      }
    };

    const onEnter = (ev: PointerEvent) => {
      if (!hasHover || ev.pointerType === "touch") return;
      hovered = true;
      syncIdleOrActive();
    };
    const onLeave = (ev: PointerEvent) => {
      if (ev.pointerType === "touch") return;
      hovered = false;
      syncIdleOrActive();
    };
    const onFocusIn = () => {
      if (btn.matches(":focus-visible")) {
        focused = true;
        syncIdleOrActive();
      }
    };
    const onFocusOut = () => {
      if (!focused) return;
      focused = false;
      syncIdleOrActive();
    };
    const onDown = (ev: PointerEvent) => {
      if (ev.pointerType === "mouse" && ev.button !== 0) return;
      if (isSeedDot) {
        hoverScaleSpring.setTarget(0.92);
      } else {
        iconSpring?.setTarget(-0.65);
      }
    };
    const onUp = () => {
      syncIdleOrActive(isSeedDot ? 2.2 : 2.4);
    };

    if (hasHover) {
      btn.addEventListener("pointerenter", onEnter, { passive: true });
      btn.addEventListener("pointerleave", onLeave, { passive: true });
    }
    btn.addEventListener("focusin", onFocusIn);
    btn.addEventListener("focusout", onFocusOut);
    btn.addEventListener("pointerdown", onDown, { passive: true });
    btn.addEventListener("pointerup", onUp, { passive: true });
    btn.addEventListener("pointercancel", onUp, { passive: true });

    cleanups.push(() => {
      hoverScaleSpring.stop();
      hoverOffsetSpring.stop();
      iconSpring?.stop();
      if (hasHover) {
        btn.removeEventListener("pointerenter", onEnter);
        btn.removeEventListener("pointerleave", onLeave);
      }
      btn.removeEventListener("focusin", onFocusIn);
      btn.removeEventListener("focusout", onFocusOut);
      btn.removeEventListener("pointerdown", onDown);
      btn.removeEventListener("pointerup", onUp);
      btn.removeEventListener("pointercancel", onUp);
    });
  });

  const backTopBtns = root.querySelectorAll<HTMLButtonElement>("[data-back-to-top]");
  backTopBtns.forEach((btn) => {
    const onClick = () => {
      window.scrollTo({ top: 0, behavior: globalScheduler.isReducedMotion() ? "auto" : "smooth" });
    };
    btn.addEventListener("click", onClick);
    cleanups.push(() => btn.removeEventListener("click", onClick));
  });

  return cleanups;
}

/**
 * Changelog Timeline Interactive Hover, Beacon Pop & Click/Keyboard Selection Springs.
 * Mounts immediately on page boot so hovering or selecting any timeline item responds
 * with smooth horizontal Spatial glide, elastic beacon scaling, and active state tracking.
 */
export function mountTimelineInteractions(root: ParentNode = document): () => void {
  const timelines = Array.from(root.querySelectorAll<HTMLElement>("[data-timeline]"));
  if (timelines.length === 0) return () => {};

  const cleanups: Array<() => void> = [];

  for (const timeline of timelines) {
    const entries = Array.from(timeline.querySelectorAll<HTMLElement>("[data-timeline-entry]"));
    const controllers = new Map<HTMLElement, { sync: (impulse?: number) => void }>();

    for (const entry of entries) {
      const card = entry.querySelector<HTMLElement>("[data-timeline-card]");
      const dot = entry.querySelector<HTMLElement>("[data-timeline-dot]");
      if (!card) continue;

      let hovered = false;
      let focused = false;

      const xSpring = new SpringAnimator({
        initial: 0,
        config: SPRING_PRESETS.spatialDefault,
        onUpdate: (x) => {
          if (Math.abs(x) < 0.04) {
            card.style.removeProperty("--tp-hover-x");
          } else {
            card.style.setProperty("--tp-hover-x", `${x.toFixed(2)}px`);
          }
        },
        onRest: (x) => {
          if (Math.abs(x) < 0.05) card.style.removeProperty("--tp-hover-x");
        },
      });

      const dotSpring = dot
        ? new SpringAnimator({
            initial: 1,
            config: { stiffness: 520, dampingRatio: 0.54, restDelta: 0.002, restSpeed: 0.02 },
            onUpdate: (s) => {
              if (Math.abs(s - 1) < 0.002) {
                dot.style.removeProperty("--tp-dot-hover-scale");
              } else {
                dot.style.setProperty("--tp-dot-hover-scale", s.toFixed(3));
              }
            },
            onRest: (s) => {
              if (Math.abs(s - 1) < 0.003) dot.style.removeProperty("--tp-dot-hover-scale");
            },
          })
        : null;

      const sync = (dotImpulse = 0) => {
        const selected = entry.dataset.selected === "true";
        const active = hovered || focused;
        entry.dataset.hovered = String(active);
        const targetX = selected ? (active ? 7 : 5) : active ? 5 : 0;
        const targetDot = selected ? (active ? 1.38 : 1.28) : active ? 1.28 : 1;
        xSpring.setTarget(targetX);
        dotSpring?.setTarget(targetDot, dotImpulse);
      };

      controllers.set(entry, { sync });

      const onEnter = () => {
        hovered = true;
        sync(1.2);
      };
      const onLeave = () => {
        hovered = false;
        sync();
      };
      const onFocus = () => {
        focused = true;
        sync(0.8);
      };
      const onBlur = () => {
        focused = false;
        sync();
      };
      const toggleSelect = () => {
        const wasSelected = entry.dataset.selected === "true";
        triggerHaptic("tap");
        for (const other of entries) {
          if (other !== entry && other.dataset.selected === "true") {
            delete other.dataset.selected;
            controllers.get(other)?.sync();
          }
        }
        if (wasSelected) {
          delete entry.dataset.selected;
          sync(-1.2);
        } else {
          entry.dataset.selected = "true";
          sync(3.4);
        }
      };
      const onKeyDown = (ev: KeyboardEvent) => {
        if (ev.key === "Enter" || ev.key === " ") {
          ev.preventDefault();
          toggleSelect();
        }
      };

      entry.addEventListener("pointerenter", onEnter, { passive: true });
      entry.addEventListener("pointerleave", onLeave, { passive: true });
      card.addEventListener("focus", onFocus, { passive: true });
      card.addEventListener("blur", onBlur, { passive: true });
      card.addEventListener("click", toggleSelect);
      card.addEventListener("keydown", onKeyDown);

      cleanups.push(() => {
        xSpring.stop();
        dotSpring?.stop();
        entry.removeEventListener("pointerenter", onEnter);
        entry.removeEventListener("pointerleave", onLeave);
        card.removeEventListener("focus", onFocus);
        card.removeEventListener("blur", onBlur);
        card.removeEventListener("click", toggleSelect);
        card.removeEventListener("keydown", onKeyDown);
      });
    }
  }

  return () => cleanups.forEach((fn) => fn());
}

/**
 * Changelog Timeline Progressive Rail Draw-In, Elastic Beacon Pop & Card Glide.
 */
export function mountTimelineMotion(root: ParentNode = document): () => void {
  if (globalScheduler.isReducedMotion() || typeof IntersectionObserver === "undefined") {
    return () => {};
  }
  const entries = Array.from(root.querySelectorAll<HTMLElement>("[data-timeline-entry]"));
  if (entries.length === 0) return () => {};

  const springs: SpringAnimator[] = [];

  for (const entry of entries) {
    const line = entry.querySelector<HTMLElement>("[data-timeline-line]");
    const dot = entry.querySelector<HTMLElement>("[data-timeline-dot]");
    const card = entry.querySelector<HTMLElement>("[data-timeline-card]");
    entry.dataset.timelinePending = "true";
    if (line) line.style.transform = "scaleY(0)";
    if (dot) dot.style.setProperty("--tp-dot-enter-scale", "0.35");
    if (card) {
      card.style.opacity = "0";
      card.style.setProperty("--tp-enter-x", "-14px");
    }
  }

  const io = new IntersectionObserver(
    (ioEntries) => {
      let order = 0;
      for (const e of ioEntries) {
        if (!e.isIntersecting) continue;
        const entry = e.target as HTMLElement;
        io.unobserve(entry);
        if (entry.dataset.timelinePending !== "true") continue;
        delete entry.dataset.timelinePending;

        const line = entry.querySelector<HTMLElement>("[data-timeline-line]");
        const dot = entry.querySelector<HTMLElement>("[data-timeline-dot]");
        const card = entry.querySelector<HTMLElement>("[data-timeline-card]");
        const delayMs = Math.min(180, order * 55);
        order++;

        window.setTimeout(() => {
          if (dot) {
            const dotSpring = new SpringAnimator({
              initial: 0.35,
              config: { stiffness: 760, dampingRatio: 0.68, restDelta: 0.002, restSpeed: 0.02 },
              onUpdate: (s) => {
                dot.style.setProperty("--tp-dot-enter-scale", s.toFixed(3));
              },
              onRest: () => {
                dot.style.removeProperty("--tp-dot-enter-scale");
              },
            });
            springs.push(dotSpring);
            dotSpring.setTarget(1);
          }
          if (line) {
            const lineSpring = new SpringAnimator({
              initial: 0,
              config: { stiffness: 420, dampingRatio: 0.92, restDelta: 0.002, restSpeed: 0.02 },
              onUpdate: (s) => {
                line.style.transform = `scaleY(${Math.max(0, Math.min(1, s)).toFixed(3)})`;
              },
              onRest: () => {
                line.style.transform = "";
              },
            });
            springs.push(lineSpring);
            lineSpring.setTarget(1);
          }
          if (card) {
            const xSpring = new SpringAnimator({
              initial: -14,
              config: SPRING_PRESETS.spatialDefault,
              onUpdate: (x) => {
                card.style.setProperty("--tp-enter-x", `${x.toFixed(2)}px`);
              },
              onRest: () => {
                card.style.removeProperty("--tp-enter-x");
              },
            });
            const opSpring = new SpringAnimator({
              initial: 0,
              config: SPRING_PRESETS.effectsDefault,
              onUpdate: (op) => {
                card.style.opacity = op.toFixed(3);
              },
              onRest: () => {
                card.style.opacity = "";
              },
            });
            springs.push(xSpring, opSpring);
            xSpring.setTarget(0);
            opSpring.setTarget(1);
          }
        }, delayMs);
      }
    },
    { threshold: 0.04, rootMargin: "0px 0px 60px 0px" },
  );

  for (const entry of entries) {
    io.observe(entry);
  }

  return () => {
    io.disconnect();
    for (const s of springs) s.stop();
  };
}

/**
 * Announcement & Callout Accent Bar Sweep + Icon Spring Pop.
 */
export function mountAnnouncementMotion(root: ParentNode = document): () => void {
  if (globalScheduler.isReducedMotion() || typeof IntersectionObserver === "undefined") {
    return () => {};
  }
  const boxes = Array.from(root.querySelectorAll<HTMLElement>("[data-announcement]"));
  if (boxes.length === 0) return () => {};

  const springs: SpringAnimator[] = [];

  for (const box of boxes) {
    const bar = box.querySelector<HTMLElement>(".tp-announcement-accent");
    const icon = box.querySelector<HTMLElement>(".tp-announcement-icon");
    box.dataset.annPending = "true";
    if (bar) bar.style.transform = "scaleY(0)";
    if (icon) icon.style.transform = "scale(0.55) rotate(-14deg)";
  }

  const io = new IntersectionObserver(
    (entries) => {
      for (const e of entries) {
        if (!e.isIntersecting) continue;
        const box = e.target as HTMLElement;
        io.unobserve(box);
        if (box.dataset.annPending !== "true") continue;
        delete box.dataset.annPending;

        const bar = box.querySelector<HTMLElement>(".tp-announcement-accent");
        const icon = box.querySelector<HTMLElement>(".tp-announcement-icon");
        if (bar) {
          const barSpring = new SpringAnimator({
            initial: 0,
            config: { stiffness: 520, dampingRatio: 0.9, restDelta: 0.002, restSpeed: 0.02 },
            onUpdate: (s) => {
              bar.style.transform = `scaleY(${Math.max(0, Math.min(1, s)).toFixed(3)})`;
            },
            onRest: () => {
              bar.style.transform = "";
            },
          });
          springs.push(barSpring);
          barSpring.setTarget(1);
        }
        if (icon) {
          const iconSpring = new SpringAnimator({
            initial: 0,
            config: { stiffness: 760, dampingRatio: 0.7, restDelta: 0.002, restSpeed: 0.02 },
            onUpdate: (p) => {
              const sc = 0.55 + 0.45 * p;
              const rot = (1 - p) * -14;
              icon.style.transform = `scale(${sc.toFixed(3)}) rotate(${rot.toFixed(1)}deg)`;
            },
            onRest: () => {
              icon.style.transform = "";
            },
          });
          springs.push(iconSpring);
          iconSpring.setTarget(1);
        }
      }
    },
    { threshold: 0.04, rootMargin: "0px 0px 60px 0px" },
  );

  for (const box of boxes) {
    io.observe(box);
  }

  return () => {
    io.disconnect();
    for (const s of springs) s.stop();
  };
}

export function mountCopyButtons(root: ParentNode = document): () => void {
  const timers = new WeakMap<HTMLButtonElement, number>();

  const onClick = async (ev: Event) => {
    const target = ev.target as HTMLElement | null;
    const btn = target?.closest<HTMLButtonElement>("[data-copy-code]");
    if (!btn) return;
    const text = btn.dataset.copyCode ?? "";
    if (!text) return;

    try {
      await navigator.clipboard.writeText(text);
      if (!btn.dataset.origHtml) {
        btn.dataset.origHtml = btn.innerHTML;
      }
      const prevTimer = timers.get(btn);
      if (prevTimer !== undefined) {
        window.clearTimeout(prevTimer);
      }
      btn.innerHTML = `${renderIconSvg("check", 15)}<span>已复制</span>`;
      btn.dataset.copied = "true";
      showToast("已复制到剪贴板");
      const timerId = window.setTimeout(() => {
        timers.delete(btn);
        if (btn.dataset.origHtml !== undefined) {
          btn.innerHTML = btn.dataset.origHtml;
        }
        delete btn.dataset.copied;
      }, 1600);
      timers.set(btn, timerId);
    } catch {
      showToast("复制失败，请手动选择复制");
    }
  };

  root.addEventListener("click", onClick);
  return () => root.removeEventListener("click", onClick);
}

/**
 * Floating Back-to-Top MD3 Expressive FAB (Dual-Spring Entrance/Exit + Hover Arrow Lift).
 */
export function mountFloatingBackToTop(): () => void {
  const fab = document.querySelector<HTMLButtonElement>("[data-floating-top]");
  if (!fab) return () => {};

  const iconSvg = fab.querySelector<SVGElement>("svg");
  let visible = false;

  const ySpring = new SpringAnimator({
    initial: 22,
    config: SPRING_PRESETS.spatialDefault,
    onUpdate: (y) => {
      fab.style.setProperty("--tp-fab-y", `${y.toFixed(2)}px`);
    },
  });

  const scaleSpring = new SpringAnimator({
    initial: 0.78,
    config: SPRING_PRESETS.spatialDefault,
    onUpdate: (s) => {
      fab.style.setProperty("--tp-fab-scale", s.toFixed(4));
    },
  });

  const opSpring = new SpringAnimator({
    initial: 0,
    config: SPRING_PRESETS.effectsDefault,
    onUpdate: (op) => {
      fab.style.opacity = Math.max(0, Math.min(1, op)).toFixed(3);
    },
    onRest: (op) => {
      if (!visible && op <= 0.01) {
        fab.style.opacity = "0";
      }
    },
  });

  const arrowSpring = iconSvg
    ? new SpringAnimator({
        initial: 0,
        config: SPRING_PRESETS.spatialFast,
        onUpdate: (dy) => {
          iconSvg.style.transform = Math.abs(dy) < 0.05 ? "" : `translateY(${dy.toFixed(2)}px)`;
        },
        onRest: (dy) => {
          if (Math.abs(dy) < 0.05) iconSvg.style.transform = "";
        },
      })
    : null;

  const setFabVisible = (next: boolean, immediate = false) => {
    if (next === visible && !immediate) return;
    visible = next;
    fab.dataset.visible = String(next);
    if (immediate) {
      ySpring.setImmediate(next ? 0 : 22);
      scaleSpring.setImmediate(next ? 1 : 0.78);
      opSpring.setImmediate(next ? 1 : 0);
    } else {
      ySpring.setTarget(next ? 0 : 22);
      scaleSpring.setTarget(next ? 1 : 0.78);
      opSpring.setTarget(next ? 1 : 0);
    }
  };

  let scrollRafPending = false;
  const update = () => {
    scrollRafPending = false;
    const threshold = Math.max(360, window.innerHeight * 0.85);
    setFabVisible(window.scrollY > threshold, false);
  };
  const onScroll = () => {
    if (scrollRafPending) return;
    scrollRafPending = true;
    window.requestAnimationFrame(update);
  };

  const onEnter = () => {
    scaleSpring.setTarget(1.08);
    arrowSpring?.setTarget(-3.5);
  };
  const onLeave = () => {
    scaleSpring.setTarget(visible ? 1 : 0.78);
    arrowSpring?.setTarget(0);
  };

  const onClick = () => {
    triggerHaptic("tap");
    arrowSpring?.setTarget(-4, -35);
    window.scrollTo({ top: 0, behavior: globalScheduler.isReducedMotion() ? "auto" : "smooth" });
  };

  setFabVisible(window.scrollY > Math.max(360, window.innerHeight * 0.85), true);
  window.addEventListener("scroll", onScroll, { passive: true });
  fab.addEventListener("pointerenter", onEnter, { passive: true });
  fab.addEventListener("pointerleave", onLeave, { passive: true });
  fab.addEventListener("click", onClick);
  return () => {
    window.removeEventListener("scroll", onScroll);
    fab.removeEventListener("pointerenter", onEnter);
    fab.removeEventListener("pointerleave", onLeave);
    fab.removeEventListener("click", onClick);
    ySpring.stop();
    scaleSpring.stop();
    opSpring.stop();
    arrowSpring?.stop();
  };
}

/**
 * Site-Wide Command Palette Search Modal (Ctrl/Cmd + K & Header Search Button).
 * - Dual-Spring open/close choreography (Spatial dialog scale/Y + Effects backdrop opacity)
 * - Safari 26 compliance (display:none strictly after close settles)
 * - Full WCAG AA focus trap (Tab/Shift+Tab cycle, background `inert`, focus restoration)
 * - Race-safe AbortController + request sequence guard + explicit loading / error / retry / count states
 */
export function mountSearchModal(): () => void {
  const modal = document.getElementById("tp-search-modal");
  const dialog = modal?.querySelector<HTMLElement>(".tp-search-dialog") ?? null;
  const input = document.getElementById("tp-search-input") as HTMLInputElement | null;
  const resultsEl = document.getElementById("tp-search-results");
  const countEl = document.getElementById("tp-search-count");
  const closeBtn = document.getElementById("tp-search-close");
  const shellEl = document.querySelector<HTMLElement>(".tp-page-shell");
  if (!modal || !input || !resultsEl) return () => {};

  let open = false;
  let selectedIdx = 0;
  let debounceTimer: number | null = null;
  let requestSeq = 0;
  let activeAbort: AbortController | null = null;
  let lastFocusedEl: HTMLElement | null = null;
  let currentHits: Array<{ type: string; title: string; subtitle: string; href: string; badge?: string }> = [];

  const getFocusable = (): HTMLElement[] =>
    Array.from(
      modal.querySelectorAll<HTMLElement>(
        'a[href], button:not([disabled]), input:not([disabled]), [tabindex]:not([tabindex="-1"])',
      ),
    ).filter((el) => el.offsetParent !== null);

  const dialogSpring = new SpringAnimator({
    initial: 0,
    config: SPRING_PRESETS.spatialFast,
    onUpdate: (p) => {
      if (!dialog) return;
      const sc = 0.93 + 0.07 * p;
      const ty = (1 - p) * -14;
      dialog.style.transform = `translate3d(0, ${ty.toFixed(2)}px, 0) scale(${sc.toFixed(4)})`;
    },
    onRest: (p) => {
      if (dialog && open && Math.abs(p - 1) < 0.005) {
        dialog.style.transform = "";
      }
    },
  });

  const backdropSpring = new SpringAnimator({
    initial: 0,
    config: SPRING_PRESETS.effectsDefault,
    onUpdate: (op) => {
      modal.style.opacity = Math.max(0, Math.min(1, op)).toFixed(3);
    },
    onRest: (op) => {
      if (!open && op <= 0.01) {
        // Safari 26 rule: switch back to display:none strictly after close animation settles
        modal.dataset.open = "false";
        modal.setAttribute("aria-hidden", "true");
        modal.style.opacity = "";
        if (dialog) dialog.style.transform = "";
        if (shellEl) shellEl.inert = false;
        if (lastFocusedEl && document.contains(lastFocusedEl)) {
          lastFocusedEl.focus();
        }
        lastFocusedEl = null;
      } else if (open && op >= 0.99) {
        modal.style.opacity = "1";
      }
    },
  });

  const escapeSearchText = (s: string) =>
    s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

  const updateCount = (label: string) => {
    if (countEl) countEl.textContent = label;
  };

  const renderHits = (scrollActive = false) => {
    if (currentHits.length === 0) {
      input.removeAttribute("aria-activedescendant");
      const trimmed = input.value.trim();
      resultsEl.innerHTML = `<p class="tp-search-empty">${trimmed ? `未找到与「${escapeSearchText(trimmed)}」匹配的内容` : "输入关键词以检索全站内容"}</p>`;
      updateCount(trimmed ? "0 条结果" : "等待输入");
      return;
    }
    selectedIdx = Math.max(0, Math.min(selectedIdx, currentHits.length - 1));
    const activeOptId = `tp-search-opt-${selectedIdx}`;
    input.setAttribute("aria-activedescendant", activeOptId);
    updateCount(`共 ${currentHits.length} 条结果`);
    resultsEl.innerHTML = currentHits
      .map((hit, idx) => {
        const badge = hit.badge ? `<span class="tp-chip tp-chip--secondary">${escapeSearchText(hit.badge)}</span>` : "";
        return `<a id="tp-search-opt-${idx}" class="tp-search-hit" role="option" aria-selected="${idx === selectedIdx}" data-selected="${idx === selectedIdx}" href="${escapeSearchText(hit.href)}"><span class="tp-search-hit-body"><span class="tp-search-hit-title">${escapeSearchText(hit.title)}</span>${hit.subtitle ? `<span class="tp-search-hit-sub">${escapeSearchText(hit.subtitle)}</span>` : ""}</span>${badge}</a>`;
      })
      .join("");
    if (scrollActive) {
      const activeEl = resultsEl.querySelector<HTMLElement>('[data-selected="true"]');
      activeEl?.scrollIntoView({ block: "nearest" });
    }
  };

  const renderLoading = () => {
    input.removeAttribute("aria-activedescendant");
    resultsEl.innerHTML = `<div class="tp-search-status-row" role="status"><span>正在检索全站内容…</span></div>`;
    updateCount("检索中…");
  };

  const renderError = () => {
    currentHits = [];
    input.removeAttribute("aria-activedescendant");
    resultsEl.innerHTML = `<div class="tp-search-status-row" role="alert"><span>检索请求暂时失败，请检查网络连接。</span><button type="button" class="tp-btn tp-btn--tonal tp-btn--sm" data-search-retry>重新检索</button></div>`;
    updateCount("请求失败");
  };

  const runSearch = async (query: string) => {
    const seq = ++requestSeq;
    if (activeAbort) {
      activeAbort.abort();
      activeAbort = null;
    }
    const controller = new AbortController();
    activeAbort = controller;
    renderLoading();

    try {
      const res = await fetch(`/api/search?q=${encodeURIComponent(query)}`, {
        signal: controller.signal,
      });
      if (seq !== requestSeq) return;
      if (!res.ok) {
        renderError();
        return;
      }
      const data = (await res.json()) as {
        hits?: Array<{ type: string; title: string; subtitle: string; href: string; badge?: string }>;
      };
      if (seq !== requestSeq) return;
      currentHits = Array.isArray(data.hits) ? data.hits : [];
      selectedIdx = 0;
      renderHits();
    } catch (err) {
      if (err instanceof DOMException && err.name === "AbortError") return;
      if (seq !== requestSeq) return;
      renderError();
    }
  };

  const setOpen = (next: boolean) => {
    if (next === open) return;
    open = next;
    triggerHaptic("tap");
    if (open) {
      lastFocusedEl = document.activeElement instanceof HTMLElement ? document.activeElement : null;
      if (shellEl) shellEl.inert = true;
      modal.dataset.open = "true";
      modal.setAttribute("aria-hidden", "false");
      if (backdropSpring.position <= 0.01) {
        backdropSpring.setImmediate(0);
        dialogSpring.setImmediate(0);
      }
      backdropSpring.setTarget(1);
      dialogSpring.setTarget(1);
      window.requestAnimationFrame(() => {
        input.focus();
        input.select();
      });
      void runSearch(input.value.trim());
    } else {
      if (activeAbort) {
        activeAbort.abort();
        activeAbort = null;
      }
      modal.setAttribute("aria-hidden", "true");
      if (shellEl) shellEl.inert = false;
      backdropSpring.setTarget(0);
      dialogSpring.setTarget(0);
    }
  };

  const openTriggers = Array.from(document.querySelectorAll<HTMLElement>("[data-search-open]"));
  const onTriggerClick = () => setOpen(true);
  openTriggers.forEach((btn) => btn.addEventListener("click", onTriggerClick));

  const onCloseClick = () => setOpen(false);
  closeBtn?.addEventListener("click", onCloseClick);

  const onBackdropClick = (ev: MouseEvent) => {
    if (ev.target === modal) {
      setOpen(false);
      return;
    }
    const retryBtn = (ev.target as HTMLElement | null)?.closest<HTMLButtonElement>("[data-search-retry]");
    if (retryBtn) {
      void runSearch(input.value.trim());
    }
  };
  modal.addEventListener("click", onBackdropClick);

  const onInput = () => {
    if (debounceTimer !== null) window.clearTimeout(debounceTimer);
    debounceTimer = window.setTimeout(() => {
      void runSearch(input.value.trim());
    }, 150);
  };
  input.addEventListener("input", onInput);

  const onKeyDown = (ev: KeyboardEvent) => {
    const isMetaK = (ev.metaKey || ev.ctrlKey) && ev.key.toLowerCase() === "k";
    if (isMetaK) {
      ev.preventDefault();
      setOpen(!open);
      return;
    }
    if (!open) return;
    if (ev.key === "Escape") {
      ev.preventDefault();
      setOpen(false);
    } else if (ev.key === "Tab") {
      const focusable = getFocusable();
      if (focusable.length === 0) return;
      const first = focusable[0]!;
      const last = focusable[focusable.length - 1]!;
      const active = document.activeElement as HTMLElement | null;
      if (ev.shiftKey && (active === first || !modal.contains(active))) {
        ev.preventDefault();
        last.focus();
      } else if (!ev.shiftKey && (active === last || !modal.contains(active))) {
        ev.preventDefault();
        first.focus();
      }
    } else if (ev.key === "ArrowDown" && currentHits.length > 0) {
      ev.preventDefault();
      selectedIdx = (selectedIdx + 1) % currentHits.length;
      renderHits(true);
    } else if (ev.key === "ArrowUp" && currentHits.length > 0) {
      ev.preventDefault();
      selectedIdx = (selectedIdx - 1 + currentHits.length) % currentHits.length;
      renderHits(true);
    } else if (ev.key === "Enter" && currentHits[selectedIdx] && document.activeElement === input) {
      ev.preventDefault();
      window.location.href = currentHits[selectedIdx]!.href;
    }
  };
  window.addEventListener("keydown", onKeyDown);

  return () => {
    openTriggers.forEach((btn) => btn.removeEventListener("click", onTriggerClick));
    closeBtn?.removeEventListener("click", onCloseClick);
    modal.removeEventListener("click", onBackdropClick);
    input.removeEventListener("input", onInput);
    window.removeEventListener("keydown", onKeyDown);
    if (debounceTimer !== null) window.clearTimeout(debounceTimer);
    activeAbort?.abort();
    if (shellEl) shellEl.inert = false;
    dialogSpring.stop();
    backdropSpring.stop();
  };
}

/**
 * Media Loading Shimmer Skeletons (clears smoothly on image decode).
 */
export function mountMediaSkeletons(root: ParentNode = document): () => void {
  const stages = Array.from(root.querySelectorAll<HTMLElement>(".tp-media-stage"));
  const cleanups: Array<() => void> = [];
  for (const stage of stages) {
    const img = stage.querySelector<HTMLImageElement>("img");
    if (!img) continue;
    if (img.complete && img.naturalWidth > 0) {
      stage.dataset.imgLoading = "false";
      continue;
    }
    stage.dataset.imgLoading = "true";
    const done = () => {
      stage.dataset.imgLoading = "false";
    };
    img.addEventListener("load", done, { once: true });
    img.addEventListener("error", done, { once: true });
    cleanups.push(() => {
      img.removeEventListener("load", done);
      img.removeEventListener("error", done);
    });
  }
  return () => cleanups.forEach((fn) => fn());
}

/**
 * Dynamic Posts Feed Frontend Tag Filter Chips with Staggered Spring Reveal.
 */
export function mountPostsFeedFilters(root: ParentNode = document): () => void {
  const feeds = Array.from(root.querySelectorAll<HTMLElement>("[data-posts-feed]"));
  const cleanups: Array<() => void> = [];

  for (const feed of feeds) {
    const buttons = Array.from(feed.querySelectorAll<HTMLButtonElement>("[data-feed-filter]"));
    const cards = Array.from(feed.querySelectorAll<HTMLElement>("[data-feed-card]"));
    if (buttons.length === 0) continue;

    const activeSprings: SpringAnimator[] = [];
    const activeTimers: number[] = [];
    const clearPending = () => {
      while (activeTimers.length > 0) {
        const id = activeTimers.pop();
        if (id !== undefined) window.clearTimeout(id);
      }
      while (activeSprings.length > 0) activeSprings.pop()?.stop();
    };

    const onClick = (ev: Event) => {
      const btn = (ev.target as HTMLElement | null)?.closest<HTMLButtonElement>("[data-feed-filter]");
      if (!btn || !feed.contains(btn)) return;
      const targetTag = btn.dataset.feedFilter || "all";
      buttons.forEach((b) => {
        b.dataset.active = String(b === btn);
      });
      clearPending();

      let visibleOrder = 0;
      cards.forEach((card) => {
        const tags = (card.dataset.feedTags || "").split(",").filter(Boolean);
        const match = targetTag === "all" || tags.includes(targetTag);
        card.dataset.feedHidden = match ? "false" : "true";
        if (match && !globalScheduler.isReducedMotion()) {
          const delayMs = Math.min(96, visibleOrder * 24);
          visibleOrder++;
          card.style.opacity = "0";
          card.style.setProperty("--tp-enter-y", "10px");
          const timerId = window.setTimeout(() => {
            const ySpring = new SpringAnimator({
              initial: 10,
              config: SPRING_PRESETS.spatialFast,
              onUpdate: (y) => card.style.setProperty("--tp-enter-y", `${y.toFixed(2)}px`),
              onRest: () => card.style.removeProperty("--tp-enter-y"),
            });
            const opSpring = new SpringAnimator({
              initial: 0,
              config: SPRING_PRESETS.effectsDefault,
              onUpdate: (op) => {
                card.style.opacity = Math.max(0, Math.min(1, op)).toFixed(3);
              },
              onRest: () => {
                card.style.opacity = "";
              },
            });
            activeSprings.push(ySpring, opSpring);
            ySpring.setTarget(0);
            opSpring.setTarget(1);
          }, delayMs);
          activeTimers.push(timerId);
        } else if (!match) {
          card.style.opacity = "";
          card.style.removeProperty("--tp-enter-y");
        }
      });
    };

    feed.addEventListener("click", onClick);
    cleanups.push(() => {
      clearPending();
      feed.removeEventListener("click", onClick);
    });
  }

  return () => cleanups.forEach((fn) => fn());
}

/**
 * Interactive Component Acceptance Workbench (/design-preview §25-29):
 * Wires category filter chips and live Default/Hover/Focus/Pressed/Selected/Disabled/Error/Success switcher.
 */
export function mountDesignWorkbench(root: ParentNode = document): () => void {
  const workbenches = Array.from(root.querySelectorAll<HTMLElement>("[data-design-workbench]"));
  if (workbenches.length === 0) return () => {};
  const cleanups: Array<() => void> = [];

  for (const wb of workbenches) {
    const stateBtns = Array.from(wb.querySelectorAll<HTMLButtonElement>("[data-wb-state-btn]"));
    const catBtns = Array.from(wb.querySelectorAll<HTMLButtonElement>("[data-wb-cat-btn]"));
    const panels = Array.from(wb.querySelectorAll<HTMLElement>("[data-wb-panel]"));
    const readout = wb.querySelector<HTMLElement>("[data-wb-state-readout]");

    const onClick = (ev: Event) => {
      const target = ev.target as HTMLElement | null;
      const stateBtn = target?.closest<HTMLButtonElement>("[data-wb-state-btn]");
      if (stateBtn && wb.contains(stateBtn)) {
        const nextState = stateBtn.dataset.wbStateBtn || "default";
        wb.dataset.wbState = nextState;
        stateBtns.forEach((b) => {
          b.dataset.active = String(b === stateBtn);
          b.setAttribute("aria-pressed", String(b === stateBtn));
        });
        if (readout) readout.textContent = nextState.toUpperCase();
        triggerHaptic("tap");
        return;
      }

      const catBtn = target?.closest<HTMLButtonElement>("[data-wb-cat-btn]");
      if (catBtn && wb.contains(catBtn)) {
        const nextCat = catBtn.dataset.wbCatBtn || "all";
        catBtns.forEach((b) => {
          b.dataset.active = String(b === catBtn);
          b.setAttribute("aria-pressed", String(b === catBtn));
        });
        panels.forEach((panel) => {
          const cat = panel.dataset.wbPanel || "";
          panel.dataset.wbHidden = nextCat === "all" || cat === nextCat ? "false" : "true";
        });
        triggerHaptic("tap");
      }
    };

    wb.addEventListener("click", onClick);
    cleanups.push(() => wb.removeEventListener("click", onClick));
  }

  return () => cleanups.forEach((fn) => fn());
}
