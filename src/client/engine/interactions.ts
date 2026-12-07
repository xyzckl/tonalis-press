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
import { applyMonetTokensSmoothly, getCurrentMonetState } from "./theme";
import { triggerHaptic } from "./haptics";
import { renderIconSvg } from "../../shared/icons";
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
  const targets = root.querySelectorAll<HTMLElement>(".tp-press-morph");

  targets.forEach((el) => {
    const computedRadius = Number.parseFloat(getComputedStyle(el).borderRadius) || 28;
    const isPill = computedRadius > 100;
    const isSmall = el.classList.contains("tp-btn--sm");
    const baseRadius = isPill
      ? Math.min(28, Math.max(18, el.offsetHeight / 2 || 22))
      : computedRadius;
    const pressedRadius = isPill
      ? isSmall
        ? 10
        : 12
      : Math.max(14, Math.min(18, baseRadius * 0.58));

    const radiusSpring = new SpringAnimator({
      initial: baseRadius,
      config: { stiffness: 1500, dampingRatio: 0.85, restDelta: 0.05, restSpeed: 0.2 },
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
      scaleSpring.setTarget(isPill ? 0.965 : 0.986);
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
 * Continuous Interruptible Card Hover Float + Directional Arrow Glide.
 */
export function mountCardHoverLift(root: ParentNode = document): Array<() => void> {
  const cleanups: Array<() => void> = [];
  if (typeof window !== "undefined" && window.matchMedia && !window.matchMedia("(hover: hover)").matches) {
    return cleanups;
  }

  const cards = root.querySelectorAll<HTMLElement>(
    ".tp-bento-card, .tp-bookmark-card, .tp-gallery-card, .tp-lab-shape-card, .tp-timeline-card",
  );

  cards.forEach((card) => {
    const arrow = card.querySelector<HTMLElement>(".tp-bento-arrow");
    const isDiagonal = arrow?.dataset.arrowDir === "external";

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
        if (Math.abs(y) < 0.05) {
          card.style.removeProperty("--tp-hover-y");
        }
      },
    });

    const arrowSpring = arrow
      ? new SpringAnimator({
          initial: 0,
          config: SPRING_PRESETS.spatialFast,
          onUpdate: (p) => {
            if (isDiagonal) {
              arrow.style.transform = `translate(${(p * 2.5).toFixed(2)}px, ${(-p * 2.5).toFixed(2)}px)`;
            } else {
              arrow.style.transform = `translateX(${(p * 3.5).toFixed(2)}px)`;
            }
          },
          onRest: (p) => {
            if (Math.abs(p) < 0.01) arrow.style.transform = "";
          },
        })
      : null;

    const enter = () => {
      ySpring.setTarget(-4);
      arrowSpring?.setTarget(1);
    };
    const leave = () => {
      ySpring.setTarget(0);
      arrowSpring?.setTarget(0);
    };

    card.addEventListener("pointerenter", enter, { passive: true });
    card.addEventListener("pointerleave", leave, { passive: true });

    cleanups.push(() => {
      ySpring.stop();
      arrowSpring?.stop();
      card.removeEventListener("pointerenter", enter);
      card.removeEventListener("pointerleave", leave);
    });
  });

  return cleanups;
}

/**
 * 2D Spring Surface Specular Sheen:
 * Subtle Monet radial tonal light that smoothly follows pointer across desktop cards.
 */
export function mountSurfaceSheen(root: ParentNode = document): Array<() => void> {
  const cleanups: Array<() => void> = [];
  if (
    globalScheduler.isReducedMotion() ||
    (typeof window !== "undefined" && window.matchMedia && !window.matchMedia("(hover: hover)").matches)
  ) {
    return cleanups;
  }

  const hosts = root.querySelectorAll<HTMLElement>(
    ".tp-bento-card, .tp-card--hero, .tp-card--release, .tp-bookmark-card",
  );

  hosts.forEach((host) => {
    const pos = new Spring2D({
      initialX: 50,
      initialY: 50,
      config: { stiffness: 260, dampingRatio: 0.92, restDelta: 0.1, restSpeed: 0.2 },
      onUpdate: (x, y) => {
        host.style.setProperty("--tp-sheen-x", `${x.toFixed(1)}%`);
        host.style.setProperty("--tp-sheen-y", `${y.toFixed(1)}%`);
      },
    });

    const onMove = (ev: PointerEvent) => {
      const rect = host.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;
      const px = Math.max(0, Math.min(100, ((ev.clientX - rect.left) / rect.width) * 100));
      const py = Math.max(0, Math.min(100, ((ev.clientY - rect.top) / rect.height) * 100));
      host.dataset.sheen = "on";
      pos.setTarget(px, py);
    };

    const onLeave = () => {
      delete host.dataset.sheen;
    };

    host.addEventListener("pointermove", onMove, { passive: true });
    host.addEventListener("pointerleave", onLeave, { passive: true });

    cleanups.push(() => {
      pos.stop();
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

  nav.addEventListener("pointerleave", leaveNav, { passive: true });
  nav.addEventListener("focusout", (ev) => {
    if (!nav.contains(ev.relatedTarget as Node | null)) leaveNav();
  });

  return () => {
    xSpring.stop();
    wSpring.stop();
    opSpring.stop();
    nav.removeEventListener("pointerleave", leaveNav);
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
      if (chevron) chevron.style.transform = "rotate(180deg)";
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
        if (chevron) chevron.style.transform = `rotate(${deg.toFixed(2)}deg)`;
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
      onUpdate: (s) => render(valSpring.position, s),
    });

    render(value, 1);

    const calcPct = (clientX: number) => {
      const rect = track.getBoundingClientRect();
      if (rect.width <= 0) return value;
      return Math.max(0, Math.min(100, ((clientX - rect.left) / rect.width) * 100));
    };

    const onDown = (ev: PointerEvent) => {
      if (ev.pointerType === "mouse" && ev.button !== 0) return;
      dragging = true;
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
      onUpdate: (x) => {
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
      xSpring.setImmediate(m.left);
      wSpring.setImmediate(m.width);
    };
    window.addEventListener("resize", onResize);

    cleanups.push(() => {
      xSpring.stop();
      wSpring.stop();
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
 * Sticky Right TOC Scrollspy with Spatial-Spring Sliding Active Pill Indicator.
 */
export function mountTocScrollspy(root: ParentNode = document): () => void {
  if (typeof IntersectionObserver === "undefined") return () => {};
  const listEl = root.querySelector<HTMLElement>(".tp-toc-aside .tp-toc-list");
  if (!listEl) return () => {};
  const tocLinks = Array.from(listEl.querySelectorAll<HTMLAnchorElement>(".tp-toc-link"));
  if (tocLinks.length === 0) return () => {};

  const pill = document.createElement("span");
  pill.className = "tp-toc-active-pill";
  pill.setAttribute("aria-hidden", "true");
  listEl.insertBefore(pill, listEl.firstChild);

  const headingPairs = tocLinks
    .map((link) => {
      const id = link.getAttribute("href")?.replace(/^#/, "");
      const heading = id ? document.getElementById(id) : null;
      return heading ? { link, heading } : null;
    })
    .filter((p): p is { link: HTMLAnchorElement; heading: HTMLElement } => p !== null);

  if (headingPairs.length === 0) return () => {};

  const ySpring = new SpringAnimator({
    initial: headingPairs[0]!.link.offsetTop,
    config: SPRING_PRESETS.spatialDefault,
    onUpdate: (y) => {
      pill.style.transform = `translateY(${y.toFixed(1)}px)`;
    },
  });

  const hSpring = new SpringAnimator({
    initial: headingPairs[0]!.link.offsetHeight,
    config: SPRING_PRESETS.spatialDefault,
    onUpdate: (h) => {
      pill.style.height = `${Math.max(24, h).toFixed(1)}px`;
    },
  });

  const setActive = (activeHeading: HTMLElement, immediate = false) => {
    for (const { link, heading } of headingPairs) {
      if (heading === activeHeading) {
        link.setAttribute("aria-current", "location");
        if (immediate) {
          ySpring.setImmediate(link.offsetTop);
          hSpring.setImmediate(link.offsetHeight);
        } else {
          ySpring.setTarget(link.offsetTop);
          hSpring.setTarget(link.offsetHeight);
        }
      } else {
        link.removeAttribute("aria-current");
      }
    }
  };

  setActive(headingPairs[0]!.heading, true);

  const io = new IntersectionObserver(
    (entries) => {
      const visible = entries
        .filter((e) => e.isIntersecting)
        .sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top);
      if (visible[0]?.target instanceof HTMLElement) {
        setActive(visible[0].target);
      }
    },
    { rootMargin: "-90px 0px -65% 0px", threshold: 0 },
  );

  for (const { heading } of headingPairs) {
    io.observe(heading);
  }

  return () => {
    io.disconnect();
    ySpring.stop();
    hSpring.stop();
    pill.remove();
  };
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
  return () => window.removeEventListener("scroll", onScroll);
}

/**
 * Topbar Scrolled Glass Elevation State.
 */
export function mountTopbarScrollState(): () => void {
  const topbar = document.querySelector<HTMLElement>(".tp-topbar");
  if (!topbar) return () => {};

  let scrolled = false;
  const onScroll = () => {
    const next = window.scrollY > 12;
    if (next !== scrolled) {
      scrolled = next;
      topbar.dataset.scrolled = String(next);
    }
  };

  onScroll();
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

  const updateTarget = (clientX: number) => {
    const rect = track.getBoundingClientRect();
    if (rect.width <= 0) return;
    const rawPct = ((clientX - rect.left) / rect.width) * 100;
    targetPct = Math.max(8, Math.min(92, rawPct));
    spatial.setTarget(targetPct);
    effects.setTarget(targetPct);
  };

  const onDown = (ev: PointerEvent) => {
    if (ev.pointerType === "mouse" && ev.button !== 0) return;
    dragging = true;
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
 * Icon Button & Utility Pill Tactile Spring Micro-Motion + Smooth Back-to-Top.
 * Ensures EVERY icon button (theme, menu, lightbox nav, footer pills, copy, etc.) responds crisply.
 */
export function mountIconButtonMotion(root: ParentNode = document): Array<() => void> {
  const cleanups: Array<() => void> = [];
  const buttons = root.querySelectorAll<HTMLElement>(".tp-icon-btn, .tp-footer-pill");

  buttons.forEach((btn) => {
    const icon = btn.querySelector<SVGElement>("svg");
    if (!icon) return;

    const iconSpring = new SpringAnimator({
      initial: 1,
      config: SPRING_PRESETS.spatialFast,
      onUpdate: (s) => {
        if (Math.abs(s - 1) < 0.002) {
          icon.style.transform = "";
        } else {
          icon.style.transform = `scale(${s.toFixed(3)})`;
        }
      },
      onRest: () => {
        icon.style.transform = "";
      },
    });

    const onDown = () => iconSpring.setTarget(0.84);
    const onUp = () => iconSpring.setTarget(1, 2.2);

    btn.addEventListener("pointerdown", onDown, { passive: true });
    btn.addEventListener("pointerup", onUp, { passive: true });
    btn.addEventListener("pointercancel", onUp, { passive: true });
    btn.addEventListener("pointerleave", onUp, { passive: true });

    cleanups.push(() => {
      iconSpring.stop();
      btn.removeEventListener("pointerdown", onDown);
      btn.removeEventListener("pointerup", onUp);
      btn.removeEventListener("pointercancel", onUp);
      btn.removeEventListener("pointerleave", onUp);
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
    if (dot) dot.style.transform = "scale(0.35)";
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
                dot.style.transform = `scale(${s.toFixed(3)})`;
              },
              onRest: () => {
                dot.style.transform = "";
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
  const onClick = async (ev: Event) => {
    const target = ev.target as HTMLElement | null;
    const btn = target?.closest<HTMLButtonElement>("[data-copy-code]");
    if (!btn) return;
    const text = btn.dataset.copyCode ?? "";
    if (!text) return;

    try {
      await navigator.clipboard.writeText(text);
      const prevHtml = btn.innerHTML;
      btn.innerHTML = `${renderIconSvg("check", 15)}<span>已复制</span>`;
      btn.dataset.copied = "true";
      showToast("已复制到剪贴板");
      window.setTimeout(() => {
        btn.innerHTML = prevHtml;
        delete btn.dataset.copied;
      }, 1600);
    } catch {
      showToast("复制失败，请手动选择复制");
    }
  };

  root.addEventListener("click", onClick);
  return () => root.removeEventListener("click", onClick);
}

/**
 * Floating Back-to-Top MD3 Expressive FAB.
 */
export function mountFloatingBackToTop(): () => void {
  const fab = document.querySelector<HTMLButtonElement>("[data-floating-top]");
  if (!fab) return () => {};

  const update = () => {
    const threshold = Math.max(360, window.innerHeight * 0.85);
    fab.dataset.visible = window.scrollY > threshold ? "true" : "false";
  };

  const onClick = () => {
    window.scrollTo({ top: 0, behavior: globalScheduler.isReducedMotion() ? "auto" : "smooth" });
  };

  update();
  window.addEventListener("scroll", update, { passive: true });
  fab.addEventListener("click", onClick);
  return () => {
    window.removeEventListener("scroll", update);
    fab.removeEventListener("click", onClick);
  };
}

/**
 * Site-Wide Command Palette Search Modal (Ctrl/Cmd + K & Header Search Button).
 */
export function mountSearchModal(): () => void {
  const modal = document.getElementById("tp-search-modal");
  const input = document.getElementById("tp-search-input") as HTMLInputElement | null;
  const resultsEl = document.getElementById("tp-search-results");
  const closeBtn = document.getElementById("tp-search-close");
  if (!modal || !input || !resultsEl) return () => {};

  let open = false;
  let selectedIdx = 0;
  let debounceTimer: number | null = null;
  let currentHits: Array<{ type: string; title: string; subtitle: string; href: string; badge?: string }> = [];

  const renderHits = () => {
    if (currentHits.length === 0) {
      resultsEl.innerHTML = `<p class="tp-search-empty">${input.value.trim() ? "未找到匹配的内容" : "输入关键词以检索全站内容"}</p>`;
      return;
    }
    selectedIdx = Math.max(0, Math.min(selectedIdx, currentHits.length - 1));
    resultsEl.innerHTML = currentHits
      .map((hit, idx) => {
        const badge = hit.badge ? `<span class="tp-chip tp-chip--secondary">${escapeSearchText(hit.badge)}</span>` : "";
        return `<a class="tp-search-hit" role="option" data-selected="${idx === selectedIdx}" href="${escapeSearchText(hit.href)}"><span class="tp-search-hit-body"><span class="tp-search-hit-title">${escapeSearchText(hit.title)}</span>${hit.subtitle ? `<span class="tp-search-hit-sub">${escapeSearchText(hit.subtitle)}</span>` : ""}</span>${badge}</a>`;
      })
      .join("");
  };

  const escapeSearchText = (s: string) =>
    s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

  const runSearch = async (query: string) => {
    try {
      const res = await fetch(`/api/search?q=${encodeURIComponent(query)}`);
      if (!res.ok) return;
      const data = (await res.json()) as {
        hits?: Array<{ type: string; title: string; subtitle: string; href: string; badge?: string }>;
      };
      currentHits = Array.isArray(data.hits) ? data.hits : [];
      selectedIdx = 0;
      renderHits();
    } catch {
      // ignore offline error
    }
  };

  const setOpen = (next: boolean) => {
    open = next;
    modal.dataset.open = String(open);
    modal.setAttribute("aria-hidden", String(!open));
    if (open) {
      window.requestAnimationFrame(() => {
        input.focus();
        input.select();
      });
      void runSearch(input.value.trim());
    }
  };

  const openTriggers = Array.from(document.querySelectorAll<HTMLElement>("[data-search-open]"));
  const onTriggerClick = () => setOpen(true);
  openTriggers.forEach((btn) => btn.addEventListener("click", onTriggerClick));

  const onCloseClick = () => setOpen(false);
  closeBtn?.addEventListener("click", onCloseClick);

  const onBackdropClick = (ev: MouseEvent) => {
    if (ev.target === modal) setOpen(false);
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
    } else if (ev.key === "ArrowDown" && currentHits.length > 0) {
      ev.preventDefault();
      selectedIdx = (selectedIdx + 1) % currentHits.length;
      renderHits();
    } else if (ev.key === "ArrowUp" && currentHits.length > 0) {
      ev.preventDefault();
      selectedIdx = (selectedIdx - 1 + currentHits.length) % currentHits.length;
      renderHits();
    } else if (ev.key === "Enter" && currentHits[selectedIdx]) {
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
 * Dynamic Posts Feed Frontend Tag Filter Chips.
 */
export function mountPostsFeedFilters(root: ParentNode = document): () => void {
  const feeds = Array.from(root.querySelectorAll<HTMLElement>("[data-posts-feed]"));
  const cleanups: Array<() => void> = [];

  for (const feed of feeds) {
    const buttons = Array.from(feed.querySelectorAll<HTMLButtonElement>("[data-feed-filter]"));
    const cards = Array.from(feed.querySelectorAll<HTMLElement>("[data-feed-card]"));
    if (buttons.length === 0) continue;

    const onClick = (ev: Event) => {
      const btn = (ev.target as HTMLElement | null)?.closest<HTMLButtonElement>("[data-feed-filter]");
      if (!btn || !feed.contains(btn)) return;
      const targetTag = btn.dataset.feedFilter || "all";
      buttons.forEach((b) => {
        b.dataset.active = String(b === btn);
      });
      cards.forEach((card) => {
        const tags = (card.dataset.feedTags || "").split(",").filter(Boolean);
        const match = targetTag === "all" || tags.includes(targetTag);
        card.dataset.feedHidden = match ? "false" : "true";
      });
    };

    feed.addEventListener("click", onClick);
    cleanups.push(() => feed.removeEventListener("click", onClick));
  }

  return () => cleanups.forEach((fn) => fn());
}
