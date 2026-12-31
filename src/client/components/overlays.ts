/**
 * Tonalis Press — MD3 Tooltip & Popover Controllers
 * - Tooltips: 180ms hover delay, immediate keyboard focus show, Escape dismiss,
 *   dynamic aria-describedby binding, and smart viewport edge flip
 * - Popovers: Toggle via [data-popover-trigger], outside-click & Escape dismiss,
 *   aria-expanded sync, directional spring reveal & reverse exit (reduced-motion safe)
 */
import { SPRING_PRESETS, SpringAnimator, globalScheduler } from "../engine/spring";
import { triggerHaptic } from "../engine/haptics";
import {
  type FloatingSide,
  nextUiId,
  parseSide,
  positionFloatingPanel,
  resolveLinkedElement,
} from "./utils";

const TOOLTIP_HOVER_DELAY_MS = 180;

export function mountTooltips(root: ParentNode = document): () => void {
  const triggers = Array.from(root.querySelectorAll<HTMLElement>("[data-tooltip-trigger]"));
  if (triggers.length === 0) return () => {};

  const cleanups: Array<() => void> = [];
  let floatingEl: HTMLElement | null = null;
  let activeTrigger: HTMLElement | null = null;
  let activePanel: HTMLElement | null = null;
  let prevDescribedBy: string | null = null;
  let showTimer: number | null = null;
  let visible = false;

  const ensureFloatingEl = (): HTMLElement => {
    if (floatingEl && document.body.contains(floatingEl)) return floatingEl;
    const el = document.createElement("div");
    el.id = nextUiId("tp-tooltip");
    el.className = "tp-tooltip";
    el.setAttribute("role", "tooltip");
    el.dataset.open = "false";
    el.hidden = true;
    el.style.position = "fixed";
    el.style.pointerEvents = "none";
    document.body.appendChild(el);
    floatingEl = el;
    return el;
  };

  let opSpring: SpringAnimator | null = null;
  let offsetSpring: SpringAnimator | null = null;
  let activeSide: FloatingSide = "top";

  const applyOffset = (px: number) => {
    if (!activePanel) return;
    if (activeSide === "left" || activeSide === "right") {
      const sign = activeSide === "left" ? 1 : -1;
      activePanel.style.transform = `translate3d(${(px * sign).toFixed(2)}px, 0, 0)`;
    } else {
      const sign = activeSide === "top" ? 1 : -1;
      activePanel.style.transform = `translate3d(0, ${(px * sign).toFixed(2)}px, 0)`;
    }
  };

  const clearShowTimer = () => {
    if (showTimer !== null) {
      window.clearTimeout(showTimer);
      showTimer = null;
    }
  };

  const restoreAria = () => {
    if (!activeTrigger) return;
    if (prevDescribedBy) {
      activeTrigger.setAttribute("aria-describedby", prevDescribedBy);
    } else {
      activeTrigger.removeAttribute("aria-describedby");
    }
    prevDescribedBy = null;
  };

  const finalizeHide = () => {
    if (activePanel) {
      activePanel.dataset.open = "false";
      activePanel.hidden = true;
      activePanel.style.opacity = "";
      activePanel.style.transform = "";
    }
    restoreAria();
    activeTrigger = null;
    activePanel = null;
  };

  const hide = (immediate = false) => {
    clearShowTimer();
    if (!visible && !activePanel) return;
    visible = false;

    if (immediate || globalScheduler.isReducedMotion()) {
      opSpring?.stop();
      offsetSpring?.stop();
      finalizeHide();
      return;
    }

    opSpring?.setTarget(0);
    offsetSpring?.setTarget(6);
  };

  const show = (trigger: HTMLElement) => {
    clearShowTimer();
    const linkedPanel = resolveLinkedElement(
      trigger,
      ["data-tooltip-target"],
      "[data-tooltip-panel]",
      "[data-tooltip-root]",
    );
    const text =
      trigger.dataset.tooltip ||
      trigger.dataset.tooltipText ||
      trigger.getAttribute("data-tooltip-trigger") ||
      "";

    if (!linkedPanel && !text.trim()) return;

    if (activeTrigger && activeTrigger !== trigger) {
      hide(true);
    }

    const panel = linkedPanel ?? ensureFloatingEl();
    if (!panel.id) panel.id = nextUiId("tp-tooltip");
    if (!panel.getAttribute("role")) panel.setAttribute("role", "tooltip");
    if (!linkedPanel) {
      panel.textContent = text;
    }

    activeTrigger = trigger;
    activePanel = panel;
    prevDescribedBy = trigger.getAttribute("aria-describedby");
    const ids = prevDescribedBy
      ? Array.from(new Set([...prevDescribedBy.split(/\s+/).filter(Boolean), panel.id])).join(" ")
      : panel.id;
    trigger.setAttribute("aria-describedby", ids);

    panel.hidden = false;
    panel.dataset.open = "true";
    const preferred = parseSide(trigger.dataset.tooltipPlacement, "top");
    if (!linkedPanel || window.getComputedStyle(panel).position === "fixed") {
      panel.style.position = "fixed";
      activeSide = positionFloatingPanel(trigger, panel, preferred, 8, 10);
    } else {
      activeSide = preferred;
      panel.dataset.placement = activeSide;
    }

    visible = true;
    if (globalScheduler.isReducedMotion()) {
      panel.style.opacity = "1";
      panel.style.transform = "";
      return;
    }

    opSpring?.stop();
    offsetSpring?.stop();

    opSpring = new SpringAnimator({
      initial: 0,
      config: SPRING_PRESETS.effectsDefault,
      onUpdate: (op) => {
        if (!activePanel) return;
        activePanel.style.opacity = Math.max(0, Math.min(1, op)).toFixed(3);
      },
      onRest: (op) => {
        if (!visible && op <= 0.01) {
          finalizeHide();
        }
      },
    });
    offsetSpring = new SpringAnimator({
      initial: 6,
      config: SPRING_PRESETS.spatialFast,
      onUpdate: (px) => applyOffset(px),
      onRest: (px) => {
        if (visible && Math.abs(px) < 0.05 && activePanel) {
          activePanel.style.transform = "";
        }
      },
    });

    opSpring.setTarget(1);
    offsetSpring.setTarget(0);
  };

  for (const trigger of triggers) {
    // Promote native title into data-tooltip so browser default popup does not overlap MD3 tooltip
    const nativeTitle = trigger.getAttribute("title");
    if (nativeTitle && !trigger.dataset.tooltip && !trigger.dataset.tooltipText) {
      trigger.dataset.tooltip = nativeTitle;
      trigger.removeAttribute("title");
    }

    const onPointerEnter = (ev: PointerEvent) => {
      if (ev.pointerType === "touch") return;
      clearShowTimer();
      showTimer = window.setTimeout(() => {
        showTimer = null;
        show(trigger);
      }, TOOLTIP_HOVER_DELAY_MS);
    };

    const onPointerLeave = () => {
      if (activeTrigger === trigger || showTimer !== null) {
        hide(false);
      }
    };

    const onPointerDown = () => {
      hide(true);
    };

    const onFocus = () => {
      show(trigger);
    };

    const onBlur = () => {
      if (activeTrigger === trigger) {
        hide(false);
      }
    };

    trigger.addEventListener("pointerenter", onPointerEnter, { passive: true });
    trigger.addEventListener("pointerleave", onPointerLeave, { passive: true });
    trigger.addEventListener("pointerdown", onPointerDown, { passive: true });
    trigger.addEventListener("focus", onFocus);
    trigger.addEventListener("blur", onBlur);

    cleanups.push(() => {
      trigger.removeEventListener("pointerenter", onPointerEnter);
      trigger.removeEventListener("pointerleave", onPointerLeave);
      trigger.removeEventListener("pointerdown", onPointerDown);
      trigger.removeEventListener("focus", onFocus);
      trigger.removeEventListener("blur", onBlur);
    });
  }

  const onKeyDown = (ev: KeyboardEvent) => {
    if (ev.key === "Escape" && (visible || showTimer !== null)) {
      hide(false);
    }
  };

  let viewportRafId: number | null = null;
  const onViewportChange = () => {
    if (!visible || !activeTrigger || !activePanel) return;
    if (viewportRafId !== null) return;
    viewportRafId = window.requestAnimationFrame(() => {
      viewportRafId = null;
      if (visible && activeTrigger && activePanel && window.getComputedStyle(activePanel).position === "fixed") {
        const preferred = parseSide(activeTrigger.dataset.tooltipPlacement, "top");
        activeSide = positionFloatingPanel(activeTrigger, activePanel, preferred, 8, 10);
      }
    });
  };

  window.addEventListener("keydown", onKeyDown);
  window.addEventListener("scroll", onViewportChange, { passive: true, capture: true });
  window.addEventListener("resize", onViewportChange, { passive: true });

  return () => {
    clearShowTimer();
    if (viewportRafId !== null) {
      window.cancelAnimationFrame(viewportRafId);
      viewportRafId = null;
    }
    opSpring?.stop();
    offsetSpring?.stop();
    finalizeHide();
    for (const fn of cleanups) fn();
    window.removeEventListener("keydown", onKeyDown);
    window.removeEventListener("scroll", onViewportChange, true);
    window.removeEventListener("resize", onViewportChange);
    floatingEl?.remove();
    floatingEl = null;
  };
}

interface PopoverInstance {
  trigger: HTMLElement;
  panel: HTMLElement;
  isOpen: () => boolean;
  setOpen: (next: boolean, restoreFocus?: boolean) => void;
  reposition: () => void;
  destroy: () => void;
}

export function mountPopovers(root: ParentNode = document): () => void {
  const triggers = Array.from(root.querySelectorAll<HTMLElement>("[data-popover-trigger]"));
  if (triggers.length === 0) return () => {};

  const instances: PopoverInstance[] = [];

  for (const trigger of triggers) {
    const panel = resolveLinkedElement(
      trigger,
      ["data-popover-target", "aria-controls"],
      "[data-popover-panel]",
      "[data-popover-root]",
    );
    if (!panel) continue;

    if (!panel.id) panel.id = nextUiId("tp-popover");
    trigger.setAttribute("aria-controls", panel.id);
    if (!trigger.hasAttribute("aria-expanded")) {
      trigger.setAttribute("aria-expanded", "false");
    }

    let open = panel.dataset.open === "true" && !panel.hidden;
    let placedSide: FloatingSide = parseSide(
      trigger.dataset.popoverPlacement ?? panel.dataset.popoverPlacement,
      "bottom",
    );
    const originalParent = panel.parentNode;
    const originalNextSibling = panel.nextSibling;
    let portaled = false;

    const mountToBody = () => {
      if (portaled || !document.body || panel.parentNode === document.body) return;
      document.body.appendChild(panel);
      portaled = true;
    };

    const restoreFromBody = () => {
      if (!portaled) return;
      portaled = false;
      if (originalParent && document.contains(originalParent)) {
        if (originalNextSibling && originalNextSibling.parentNode === originalParent) {
          originalParent.insertBefore(panel, originalNextSibling);
        } else {
          originalParent.appendChild(panel);
        }
      }
    };

    const applyTransform = (progress: number) => {
      const travel = (1 - progress) * 10;
      const scale = 0.96 + 0.04 * progress;
      let tx = 0;
      let ty = 0;
      if (placedSide === "top") ty = travel;
      else if (placedSide === "bottom") ty = -travel;
      else if (placedSide === "left") tx = travel;
      else tx = -travel;
      panel.style.transform = `translate3d(${tx.toFixed(2)}px, ${ty.toFixed(2)}px, 0) scale(${scale.toFixed(4)})`;
    };

    const motionSpring = new SpringAnimator({
      initial: open ? 1 : 0,
      config: SPRING_PRESETS.spatialFast,
      onUpdate: (p) => {
        applyTransform(p);
      },
      onRest: (p) => {
        if (open && p >= 0.99) {
          panel.style.transform = "";
        }
      },
    });

    const opacitySpring = new SpringAnimator({
      initial: open ? 1 : 0,
      config: SPRING_PRESETS.effectsDefault,
      onUpdate: (op) => {
        panel.style.opacity = Math.max(0, Math.min(1, op)).toFixed(3);
      },
      onRest: (op) => {
        if (!open && op <= 0.01) {
          panel.hidden = true;
          panel.dataset.open = "false";
          panel.style.opacity = "";
          panel.style.transform = "";
          restoreFromBody();
        } else if (open && op >= 0.99) {
          panel.style.opacity = "";
        }
      },
    });

    const reposition = () => {
      if (!open) return;
      const preferred = parseSide(
        trigger.dataset.popoverPlacement ?? panel.dataset.popoverPlacement,
        "bottom",
      );
      const isFixed =
        panel.dataset.popoverFloating !== "false" ||
        window.getComputedStyle(panel).position === "fixed";
      if (isFixed) {
        mountToBody();
        panel.style.position = "fixed";
        placedSide = positionFloatingPanel(trigger, panel, preferred, 8, 12);
      } else {
        const anchorRect = trigger.getBoundingClientRect();
        const vh = Math.max(240, window.innerHeight || 768);
        const ph = panel.offsetHeight || 160;
        if (preferred === "bottom" && anchorRect.bottom + ph + 16 > vh && anchorRect.top > ph + 16) {
          placedSide = "top";
        } else if (preferred === "top" && anchorRect.top < ph + 16 && anchorRect.bottom + ph + 16 < vh) {
          placedSide = "bottom";
        } else {
          placedSide = preferred;
        }
        panel.dataset.placement = placedSide;
      }
    };

    const setOpen = (next: boolean, restoreFocus = false) => {
      if (next === open) return;
      if (next) {
        for (const other of instances) {
          if (other.panel !== panel && other.isOpen()) {
            other.setOpen(false, false);
          }
        }
      }

      open = next;
      trigger.setAttribute("aria-expanded", String(open));
      trigger.dataset.active = String(open);
      triggerHaptic("tap");

      if (open) {
        panel.hidden = false;
        panel.dataset.open = "true";
        reposition();

        if (globalScheduler.isReducedMotion()) {
          motionSpring.setImmediate(1);
          opacitySpring.setImmediate(1);
          panel.style.opacity = "";
          panel.style.transform = "";
          return;
        }

        if (opacitySpring.position <= 0.01) {
          motionSpring.setImmediate(0);
          opacitySpring.setImmediate(0);
        }
        motionSpring.setTarget(1);
        opacitySpring.setTarget(1);
      } else {
        if (globalScheduler.isReducedMotion()) {
          motionSpring.setImmediate(0);
          opacitySpring.setImmediate(0);
          panel.hidden = true;
          panel.dataset.open = "false";
          panel.style.opacity = "";
          panel.style.transform = "";
          restoreFromBody();
        } else {
          motionSpring.setTarget(0);
          opacitySpring.setTarget(0);
        }
        if (restoreFocus && document.contains(trigger)) {
          trigger.focus();
        }
      }
    };

    const onTriggerClick = (ev: MouseEvent) => {
      ev.stopPropagation();
      setOpen(!open, false);
    };

    const onPanelClick = (ev: MouseEvent) => {
      const closeBtn = (ev.target as HTMLElement | null)?.closest<HTMLElement>("[data-popover-close]");
      if (closeBtn && panel.contains(closeBtn)) {
        setOpen(false, true);
      }
    };

    trigger.addEventListener("click", onTriggerClick);
    panel.addEventListener("click", onPanelClick);

    if (!open) {
      panel.hidden = true;
      panel.dataset.open = "false";
    }

    instances.push({
      trigger,
      panel,
      isOpen: () => open,
      setOpen,
      reposition,
      destroy: () => {
        motionSpring.stop();
        opacitySpring.stop();
        restoreFromBody();
        trigger.removeEventListener("click", onTriggerClick);
        panel.removeEventListener("click", onPanelClick);
      },
    });
  }

  if (instances.length === 0) return () => {};

  const onDocumentPointerDown = (ev: PointerEvent) => {
    const target = ev.target as Node | null;
    if (!target) return;
    for (const inst of instances) {
      if (!inst.isOpen()) continue;
      if (inst.trigger.contains(target) || inst.panel.contains(target)) continue;
      inst.setOpen(false, false);
    }
  };

  const onKeyDown = (ev: KeyboardEvent) => {
    if (ev.key !== "Escape") return;
    for (const inst of instances) {
      if (inst.isOpen()) {
        ev.preventDefault();
        inst.setOpen(false, true);
      }
    }
  };

  let viewportRafId: number | null = null;
  const onViewportChange = () => {
    if (viewportRafId !== null) return;
    viewportRafId = window.requestAnimationFrame(() => {
      viewportRafId = null;
      for (const inst of instances) {
        if (inst.isOpen()) inst.reposition();
      }
    });
  };

  document.addEventListener("pointerdown", onDocumentPointerDown);
  window.addEventListener("keydown", onKeyDown);
  window.addEventListener("resize", onViewportChange, { passive: true });
  window.addEventListener("scroll", onViewportChange, { passive: true, capture: true });

  return () => {
    if (viewportRafId !== null) {
      window.cancelAnimationFrame(viewportRafId);
      viewportRafId = null;
    }
    for (const inst of instances) inst.destroy();
    document.removeEventListener("pointerdown", onDocumentPointerDown);
    window.removeEventListener("keydown", onKeyDown);
    window.removeEventListener("resize", onViewportChange);
    window.removeEventListener("scroll", onViewportChange, true);
  };
}
