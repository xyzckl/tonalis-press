/**
 * Tonalis Press — Interruptible Micro-Interactions
 * - Press Corner Contraction (9999px / 28px -> 12px via Spatial Fast Spring)
 * - Collapsible Mobile Navigation with Synchronized Push-Down Compensation
 * - FAQ & Mobile TOC Accordions with Synchronized Push-Down Compensation
 * - MD3 Switch (horizontal stretch + elastic rebound + icon crossfade)
 * - Segmented Control (sliding pill indicator with continuous interruption)
 * - Copy-to-Clipboard buttons + Toast feedback
 */
import { SPRING_PRESETS, SpringAnimator } from "./spring";
import { applyMonetTokensSmoothly, getCurrentMonetState } from "./theme";
import type { MonetVariant } from "../../shared/types";

let toastTimer: number | null = null;

export function showToast(message: string): void {
  const el = document.getElementById("tp-toast");
  if (!el) return;
  el.textContent = message;
  el.dataset.visible = "true";
  if (toastTimer !== null) window.clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => {
    el.dataset.visible = "false";
    toastTimer = null;
  }, 2000);
}

/**
 * Interactive Press Shape Morphing:
 * Contracts pill buttons (radius ~half-height) or 28px cards down to 12px on press,
 * releasing smoothly with spatial overshoot and full velocity inheritance on rapid taps.
 */
export function mountPressMorph(root: ParentNode = document): Array<() => void> {
  const cleanups: Array<() => void> = [];
  const targets = root.querySelectorAll<HTMLElement>(".tp-press-morph");

  targets.forEach((el) => {
    const computedRadius = Number.parseFloat(getComputedStyle(el).borderRadius) || 28;
    const isPill = computedRadius > 100;
    const baseRadius = isPill ? Math.min(28, Math.max(20, el.offsetHeight / 2 || 24)) : computedRadius;
    const pressedRadius = Math.max(10, Math.min(14, baseRadius * 0.48));

    const radiusSpring = new SpringAnimator({
      initial: baseRadius,
      config: SPRING_PRESETS.spatialFast,
      onUpdate: (r) => {
        el.style.borderRadius = `${Math.max(8, r).toFixed(2)}px`;
      },
      onRest: (r) => {
        if (Math.abs(r - baseRadius) < 0.1) {
          el.style.borderRadius = "";
        }
      },
    });

    const scaleSpring = new SpringAnimator({
      initial: 1,
      config: SPRING_PRESETS.spatialFast,
      onUpdate: (s) => {
        el.style.transform = Math.abs(s - 1) < 0.0005 ? "" : `scale(${s.toFixed(4)})`;
      },
      onRest: (s) => {
        if (Math.abs(s - 1) < 0.001) {
          el.style.transform = "";
        }
      },
    });

    const down = () => {
      radiusSpring.setTarget(pressedRadius);
      scaleSpring.setTarget(0.985);
    };
    const up = () => {
      radiusSpring.setTarget(baseRadius);
      scaleSpring.setTarget(1);
    };

    el.addEventListener("pointerdown", down, { passive: true });
    el.addEventListener("pointerup", up, { passive: true });
    el.addEventListener("pointercancel", up, { passive: true });
    el.addEventListener("pointerleave", up, { passive: true });

    cleanups.push(() => {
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
 * Collapsible Sticky Mobile Navigation with Synchronized Push-Down Compensation:
 * Animates the real height of the sticky bar's drawer panel via Spatial Default Spring,
 * pushing page content down seamlessly with zero overlap and 100% interruptibility.
 */
export function mountMobileNav(): () => void {
  const toggleBtn = document.querySelector<HTMLButtonElement>("[data-mobile-menu-toggle]");
  const panel = document.querySelector<HTMLElement>("[data-mobile-menu-panel]");
  const list = panel?.querySelector<HTMLElement>(".tp-mobile-nav-list") ?? null;
  if (!toggleBtn || !panel || !list) return () => {};

  let open = false;
  const heightSpring = new SpringAnimator({
    initial: 0,
    config: SPRING_PRESETS.spatialDefault,
    onUpdate: (h) => {
      panel.style.height = `${Math.max(0, h).toFixed(2)}px`;
    },
    onRest: (h) => {
      if (open && h > 1) {
        panel.style.height = "auto";
      } else if (!open) {
        panel.style.height = "0px";
      }
    },
  });

  const toggle = () => {
    // Capture live height before transitioning out of "auto"
    const currentH = panel.getBoundingClientRect().height;
    heightSpring.position = currentH;
    open = !open;
    toggleBtn.setAttribute("aria-expanded", String(open));
    const targetH = open ? list.scrollHeight : 0;
    heightSpring.setTarget(targetH);
  };

  toggleBtn.addEventListener("click", toggle);
  return () => {
    toggleBtn.removeEventListener("click", toggle);
    heightSpring.stop();
  };
}

/**
 * Interruptible FAQ & Mobile TOC Accordions with Synchronized Push-Down Compensation.
 */
export function mountAccordions(root: ParentNode = document): Array<() => void> {
  const cleanups: Array<() => void> = [];
  const items = root.querySelectorAll<HTMLElement>("[data-accordion-item]");

  items.forEach((item) => {
    const trigger = item.querySelector<HTMLButtonElement>("[data-accordion-trigger]");
    const panel = item.querySelector<HTMLElement>("[data-accordion-panel]");
    const content = panel?.querySelector<HTMLElement>(".tp-accordion-content") ?? null;
    const chevron = trigger?.querySelector<HTMLElement>(".tp-accordion-chevron") ?? null;
    if (!trigger || !panel || !content) return;

    let open = item.dataset.open === "true";
    if (open) {
      panel.style.height = "auto";
      if (chevron) chevron.style.transform = "rotate(180deg)";
    } else {
      panel.style.height = "0px";
    }

    const heightSpring = new SpringAnimator({
      initial: open ? content.scrollHeight : 0,
      config: SPRING_PRESETS.spatialDefault,
      onUpdate: (h) => {
        panel.style.height = `${Math.max(0, h).toFixed(2)}px`;
      },
      onRest: () => {
        panel.style.height = open ? "auto" : "0px";
      },
    });

    const rotSpring = new SpringAnimator({
      initial: open ? 180 : 0,
      config: SPRING_PRESETS.spatialDefault,
      onUpdate: (deg) => {
        if (chevron) chevron.style.transform = `rotate(${deg.toFixed(2)}deg)`;
      },
    });

    const onClick = () => {
      heightSpring.position = panel.getBoundingClientRect().height;
      open = !open;
      item.dataset.open = String(open);
      trigger.setAttribute("aria-expanded", String(open));
      heightSpring.setTarget(open ? content.scrollHeight : 0);
      rotSpring.setTarget(open ? 180 : 0);
    };

    trigger.addEventListener("click", onClick);
    cleanups.push(() => {
      trigger.removeEventListener("click", onClick);
      heightSpring.stop();
      rotSpring.stop();
    });
  });

  return cleanups;
}

/**
 * MD3 Expressive Switch with Elastic Horizontal Stretch & Interruptible Rebound.
 */
export function mountMd3Switches(root: ParentNode = document): Array<() => void> {
  const cleanups: Array<() => void> = [];
  const switches = root.querySelectorAll<HTMLButtonElement>("[data-md3-switch]");

  switches.forEach((btn) => {
    const thumb = btn.querySelector<HTMLElement>(".tp-md3-switch-thumb");
    const icon = btn.querySelector<HTMLElement>(".tp-md3-switch-icon");
    if (!thumb) return;

    let checked = btn.getAttribute("aria-checked") === "true";
    const travelPx = 24;

    const xSpring = new SpringAnimator({
      initial: checked ? travelPx : 0,
      config: SPRING_PRESETS.spatialFast,
      onUpdate: (x, v) => {
        // Horizontal elastic stretch proportional to instantaneous velocity
        const stretchX = Math.min(1.28, 1 + Math.abs(v) * 0.00055);
        const squashY = Math.max(0.86, 1 / Math.sqrt(stretchX));
        thumb.style.transform = `translateX(${x.toFixed(2)}px) scale(${stretchX.toFixed(3)}, ${squashY.toFixed(3)})`;
      },
    });

    thumb.style.transform = `translateX(${checked ? travelPx : 0}px)`;

    const onClick = () => {
      checked = !checked;
      btn.setAttribute("aria-checked", String(checked));
      if (icon) icon.textContent = checked ? "✓" : "×";
      xSpring.setTarget(checked ? travelPx : 0);
    };

    btn.addEventListener("click", onClick);
    cleanups.push(() => {
      btn.removeEventListener("click", onClick);
      xSpring.stop();
    });
  });

  return cleanups;
}

/**
 * MD3 Segmented Button with Continuous Interruptible Sliding Pill Indicator.
 */
export function mountSegmentedControls(root: ParentNode = document): Array<() => void> {
  const cleanups: Array<() => void> = [];
  const controls = root.querySelectorAll<HTMLElement>("[data-segmented-control]");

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

      // If this is the /design-preview Monet variant selector, live-update tokens!
      if (ctrl.hasAttribute("data-preview-variant-picker")) {
        const variant = (btn.dataset.value as MonetVariant) || "expressive";
        const state = getCurrentMonetState();
        applyMonetTokensSmoothly(state.seed, variant, state.contrast, false);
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

  // Also wire /design-preview seed swatch buttons (only exist on /design-preview)
  const seedSwatches = root.querySelectorAll<HTMLButtonElement>("[data-preview-seed-picker] [data-seed]");
  seedSwatches.forEach((btn) => {
    const handler = () => {
      const seed = btn.dataset.seed;
      if (!seed) return;
      const state = getCurrentMonetState();
      applyMonetTokensSmoothly(seed, state.variant, state.contrast, false);
    };
    btn.addEventListener("click", handler);
    cleanups.push(() => btn.removeEventListener("click", handler));
  });

  return cleanups;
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
      const original = btn.textContent;
      btn.textContent = "已复制 ✓";
      showToast("已复制到剪贴板");
      window.setTimeout(() => {
        if (original) btn.textContent = original;
      }, 1600);
    } catch {
      showToast("复制失败，请手动选择复制");
    }
  };

  root.addEventListener("click", onClick);
  return () => root.removeEventListener("click", onClick);
}
