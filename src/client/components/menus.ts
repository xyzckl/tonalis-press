/**
 * Tonalis Press — MD3 Dropdown Menu & Context Menu Controllers
 * - Dropdown Menus: role="menu" / role="menuitem", ArrowUp/ArrowDown/Home/End roving focus,
 *   Enter/Space selection, Escape close & focus restore, outside-click dismiss
 * - Context Menus: Right-click, Shift+F10 / ContextMenu keyboard trigger, and touch long-press
 *   fallback opening a viewport-clamped MD3 menu with full keyboard navigation
 */
import { SPRING_PRESETS, SpringAnimator, globalScheduler } from "../engine/spring";
import { triggerHaptic } from "../engine/haptics";
import {
  clampPositionToViewport,
  nextUiId,
  parseSide,
  positionFloatingPanel,
  resolveLinkedElement,
} from "./utils";

const MENU_ITEM_SELECTOR =
  '[role="menuitem"], [role="menuitemcheckbox"], [role="menuitemradio"], [data-menu-item]';

function getEnabledMenuItems(panel: HTMLElement): HTMLElement[] {
  return Array.from(panel.querySelectorAll<HTMLElement>(MENU_ITEM_SELECTOR)).filter((el) => {
    if (el.hidden) return false;
    if ((el as HTMLButtonElement).disabled) return false;
    if (el.getAttribute("aria-disabled") === "true") return false;
    return true;
  });
}

function normalizeMenuItemRoles(panel: HTMLElement): void {
  if (!panel.getAttribute("role")) {
    panel.setAttribute("role", "menu");
  }
  const items = panel.querySelectorAll<HTMLElement>(MENU_ITEM_SELECTOR);
  items.forEach((item) => {
    if (!item.getAttribute("role")) {
      item.setAttribute("role", "menuitem");
    }
    item.tabIndex = -1;
  });
}

interface MenuInstance {
  trigger: HTMLElement;
  panel: HTMLElement;
  isOpen: () => boolean;
  openMenu: (focusEdge?: "first" | "last") => void;
  closeMenu: (restoreFocus?: boolean) => void;
  destroy: () => void;
}

export function mountDropdownMenus(root: ParentNode = document): () => void {
  const triggers = Array.from(root.querySelectorAll<HTMLElement>("[data-menu-trigger]"));
  if (triggers.length === 0) return () => {};

  const instances: MenuInstance[] = [];

  for (const trigger of triggers) {
    const panel = resolveLinkedElement(
      trigger,
      ["data-menu-target", "aria-controls"],
      "[data-menu-panel]",
      "[data-menu-root]",
    );
    if (!panel) continue;

    if (!panel.id) panel.id = nextUiId("tp-menu");
    trigger.setAttribute("aria-haspopup", "menu");
    trigger.setAttribute("aria-controls", panel.id);
    trigger.setAttribute("aria-expanded", "false");
    normalizeMenuItemRoles(panel);

    const statusEl = resolveLinkedElement(
      trigger,
      ["data-menu-status-target"],
      "[data-menu-status]",
      "[data-menu-root]",
    );

    let open = false;
    let activeIdx = -1;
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

    const motionSpring = new SpringAnimator({
      initial: 0,
      config: SPRING_PRESETS.spatialFast,
      onUpdate: (p) => {
        const y = (1 - p) * -8;
        const scale = 0.96 + 0.04 * p;
        panel.style.transform = `translate3d(0, ${y.toFixed(2)}px, 0) scale(${scale.toFixed(4)})`;
      },
      onRest: (p) => {
        if (open && p >= 0.99) panel.style.transform = "";
      },
    });

    const opacitySpring = new SpringAnimator({
      initial: 0,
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

    const focusItemAt = (index: number) => {
      const items = getEnabledMenuItems(panel);
      if (items.length === 0) return;
      const safeIdx = ((index % items.length) + items.length) % items.length;
      activeIdx = safeIdx;
      items.forEach((item, i) => {
        item.tabIndex = i === safeIdx ? 0 : -1;
      });
      items[safeIdx]?.focus();
    };

    const closeMenu = (restoreFocus = false) => {
      if (!open) return;
      open = false;
      activeIdx = -1;
      trigger.setAttribute("aria-expanded", "false");
      trigger.dataset.active = "false";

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
    };

    const openMenu = (focusEdge: "first" | "last" = "first") => {
      for (const other of instances) {
        if (other.panel !== panel && other.isOpen()) {
          other.closeMenu(false);
        }
      }

      open = true;
      trigger.setAttribute("aria-expanded", "true");
      trigger.dataset.active = "true";
      panel.hidden = false;
      panel.dataset.open = "true";

      if (
        panel.dataset.menuFloating !== "false" ||
        window.getComputedStyle(panel).position === "fixed"
      ) {
        mountToBody();
        panel.style.position = "fixed";
        const preferred = parseSide(trigger.dataset.menuPlacement, "bottom");
        positionFloatingPanel(trigger, panel, preferred, 6, 10);
      }

      if (globalScheduler.isReducedMotion()) {
        motionSpring.setImmediate(1);
        opacitySpring.setImmediate(1);
        panel.style.opacity = "";
        panel.style.transform = "";
      } else {
        if (opacitySpring.position <= 0.01) {
          motionSpring.setImmediate(0);
          opacitySpring.setImmediate(0);
        }
        motionSpring.setTarget(1);
        opacitySpring.setTarget(1);
      }

      const items = getEnabledMenuItems(panel);
      if (items.length > 0) {
        const targetIndex = focusEdge === "last" ? items.length - 1 : 0;
        window.requestAnimationFrame(() => {
          if (open) focusItemAt(targetIndex);
        });
      }
    };

    const selectItem = (item: HTMLElement) => {
      triggerHaptic("tap");
      const label = (item.dataset.menuLabel || item.textContent || "").trim();
      const value = item.dataset.menuValue || label;

      if (item.getAttribute("role") === "menuitemcheckbox") {
        const nextChecked = item.getAttribute("aria-checked") !== "true";
        item.setAttribute("aria-checked", String(nextChecked));
        item.dataset.checked = String(nextChecked);
      } else if (item.getAttribute("role") === "menuitemradio") {
        panel.querySelectorAll<HTMLElement>('[role="menuitemradio"]').forEach((r) => {
          r.setAttribute("aria-checked", String(r === item));
          r.dataset.checked = String(r === item);
        });
      }

      if (statusEl && label) {
        statusEl.textContent = `已选择：${label}`;
      }

      panel.dispatchEvent(
        new CustomEvent("tp:menu-select", {
          bubbles: true,
          detail: { value, label, item },
        }),
      );
      closeMenu(true);
    };

    const onTriggerClick = (ev: MouseEvent) => {
      ev.stopPropagation();
      triggerHaptic("tap");
      if (open) {
        closeMenu(false);
      } else {
        openMenu("first");
      }
    };

    const onTriggerKeyDown = (ev: KeyboardEvent) => {
      if (ev.key === "ArrowDown" || ev.key === "Enter" || ev.key === " ") {
        ev.preventDefault();
        if (!open) {
          openMenu("first");
        } else {
          focusItemAt(0);
        }
      } else if (ev.key === "ArrowUp") {
        ev.preventDefault();
        openMenu("last");
      } else if (ev.key === "Escape" && open) {
        ev.preventDefault();
        closeMenu(true);
      }
    };

    const onPanelKeyDown = (ev: KeyboardEvent) => {
      const items = getEnabledMenuItems(panel);
      if (items.length === 0) return;

      const currentFocus = document.activeElement as HTMLElement | null;
      const focusedIndex = currentFocus ? items.indexOf(currentFocus) : activeIdx;

      if (ev.key === "ArrowDown") {
        ev.preventDefault();
        focusItemAt(focusedIndex < 0 ? 0 : focusedIndex + 1);
      } else if (ev.key === "ArrowUp") {
        ev.preventDefault();
        focusItemAt(focusedIndex < 0 ? items.length - 1 : focusedIndex - 1);
      } else if (ev.key === "Home") {
        ev.preventDefault();
        focusItemAt(0);
      } else if (ev.key === "End") {
        ev.preventDefault();
        focusItemAt(items.length - 1);
      } else if (ev.key === "Escape") {
        ev.preventDefault();
        closeMenu(true);
      } else if (ev.key === "Tab") {
        closeMenu(false);
      } else if (ev.key === "Enter" || ev.key === " ") {
        const activeItem = focusedIndex >= 0 ? items[focusedIndex] : undefined;
        if (activeItem) {
          if (activeItem.tagName !== "A") {
            ev.preventDefault();
          }
          selectItem(activeItem);
        }
      }
    };

    const onPanelClick = (ev: MouseEvent) => {
      const item = (ev.target as HTMLElement | null)?.closest<HTMLElement>(MENU_ITEM_SELECTOR);
      if (!item || !panel.contains(item)) return;
      if ((item as HTMLButtonElement).disabled || item.getAttribute("aria-disabled") === "true") {
        return;
      }
      selectItem(item);
    };

    panel.hidden = true;
    panel.dataset.open = "false";

    trigger.addEventListener("click", onTriggerClick);
    trigger.addEventListener("keydown", onTriggerKeyDown);
    panel.addEventListener("keydown", onPanelKeyDown);
    panel.addEventListener("click", onPanelClick);

    instances.push({
      trigger,
      panel,
      isOpen: () => open,
      openMenu,
      closeMenu,
      destroy: () => {
        motionSpring.stop();
        opacitySpring.stop();
        restoreFromBody();
        trigger.removeEventListener("click", onTriggerClick);
        trigger.removeEventListener("keydown", onTriggerKeyDown);
        panel.removeEventListener("keydown", onPanelKeyDown);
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
      inst.closeMenu(false);
    }
  };

  let viewportRafId: number | null = null;
  const onViewportChange = () => {
    if (viewportRafId !== null) return;
    viewportRafId = window.requestAnimationFrame(() => {
      viewportRafId = null;
      for (const inst of instances) {
        if (!inst.isOpen()) continue;
        if (inst.panel.style.position === "fixed") {
          const preferred = parseSide(inst.trigger.dataset.menuPlacement, "bottom");
          positionFloatingPanel(inst.trigger, inst.panel, preferred, 6, 10);
        }
      }
    });
  };

  document.addEventListener("pointerdown", onDocumentPointerDown);
  window.addEventListener("scroll", onViewportChange, { passive: true, capture: true });
  window.addEventListener("resize", onViewportChange, { passive: true });

  return () => {
    if (viewportRafId !== null) {
      window.cancelAnimationFrame(viewportRafId);
      viewportRafId = null;
    }
    for (const inst of instances) inst.destroy();
    document.removeEventListener("pointerdown", onDocumentPointerDown);
    window.removeEventListener("scroll", onViewportChange, true);
    window.removeEventListener("resize", onViewportChange);
  };
}

export function mountContextMenus(root: ParentNode = document): () => void {
  const zones = Array.from(root.querySelectorAll<HTMLElement>("[data-context-zone]"));
  if (zones.length === 0) return () => {};

  const cleanups: Array<() => void> = [];
  let activeClose: ((restoreFocus?: boolean) => void) | null = null;
  let activePanel: HTMLElement | null = null;

  for (const zone of zones) {
    const panel = resolveLinkedElement(
      zone,
      ["data-context-target"],
      "[data-context-panel]",
      "[data-context-root]",
    );
    if (!panel) continue;

    if (!panel.id) panel.id = nextUiId("tp-context-menu");
    normalizeMenuItemRoles(panel);
    panel.hidden = true;
    panel.dataset.open = "false";
    panel.style.position = "fixed";

    const statusEl =
      zone.querySelector<HTMLElement>("[data-context-status]") ??
      zone.parentElement?.querySelector<HTMLElement>("[data-context-status]") ??
      null;

    if (!zone.hasAttribute("tabindex")) {
      zone.tabIndex = 0;
    }

    let open = false;
    let activeIdx = -1;
    let lastFocused: HTMLElement | null = null;
    let longPressTimer: number | null = null;
    let pressStartX = 0;
    let pressStartY = 0;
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

    const scaleSpring = new SpringAnimator({
      initial: 0,
      config: SPRING_PRESETS.spatialFast,
      onUpdate: (p) => {
        const s = 0.94 + 0.06 * p;
        panel.style.transform = `scale(${s.toFixed(4)})`;
      },
      onRest: (p) => {
        if (open && p >= 0.99) panel.style.transform = "";
      },
    });

    const opacitySpring = new SpringAnimator({
      initial: 0,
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

    const clearLongPress = () => {
      if (longPressTimer !== null) {
        window.clearTimeout(longPressTimer);
        longPressTimer = null;
      }
    };

    const focusItemAt = (index: number) => {
      const items = getEnabledMenuItems(panel);
      if (items.length === 0) return;
      const safeIdx = ((index % items.length) + items.length) % items.length;
      activeIdx = safeIdx;
      items.forEach((item, i) => {
        item.tabIndex = i === safeIdx ? 0 : -1;
      });
      items[safeIdx]?.focus();
    };

    const close = (restoreFocus = false) => {
      if (!open) return;
      open = false;
      activeIdx = -1;
      if (activePanel === panel) {
        activePanel = null;
        activeClose = null;
      }

      if (globalScheduler.isReducedMotion()) {
        scaleSpring.setImmediate(0);
        opacitySpring.setImmediate(0);
        panel.hidden = true;
        panel.dataset.open = "false";
        panel.style.opacity = "";
        panel.style.transform = "";
        restoreFromBody();
      } else {
        scaleSpring.setTarget(0);
        opacitySpring.setTarget(0);
      }

      if (restoreFocus && lastFocused && document.contains(lastFocused)) {
        lastFocused.focus();
      }
      lastFocused = null;
    };

    const openAt = (clientX: number, clientY: number) => {
      if (activeClose && activePanel !== panel) {
        activeClose(false);
      }
      lastFocused = document.activeElement instanceof HTMLElement ? document.activeElement : zone;
      open = true;
      activePanel = panel;
      activeClose = close;
      triggerHaptic("tap");

      mountToBody();
      panel.style.position = "fixed";
      panel.hidden = false;
      panel.dataset.open = "true";
      panel.style.transformOrigin = "top left";

      const rect = panel.getBoundingClientRect();
      const clamped = clampPositionToViewport(
        clientX,
        clientY,
        rect.width || panel.offsetWidth || 200,
        rect.height || panel.offsetHeight || 180,
        12,
      );
      panel.style.left = `${Math.round(clamped.x)}px`;
      panel.style.top = `${Math.round(clamped.y)}px`;

      if (globalScheduler.isReducedMotion()) {
        scaleSpring.setImmediate(1);
        opacitySpring.setImmediate(1);
        panel.style.opacity = "";
        panel.style.transform = "";
      } else {
        scaleSpring.setImmediate(0);
        opacitySpring.setImmediate(0);
        scaleSpring.setTarget(1);
        opacitySpring.setTarget(1);
      }

      window.requestAnimationFrame(() => {
        if (open) focusItemAt(0);
      });
    };

    const onContextMenu = (ev: MouseEvent) => {
      ev.preventDefault();
      openAt(ev.clientX, ev.clientY);
    };

    const onZoneKeyDown = (ev: KeyboardEvent) => {
      if ((ev.shiftKey && ev.key === "F10") || ev.key === "ContextMenu") {
        ev.preventDefault();
        const rect = zone.getBoundingClientRect();
        openAt(rect.left + Math.min(48, rect.width / 2), rect.top + Math.min(48, rect.height / 2));
      }
    };

    const onPointerDown = (ev: PointerEvent) => {
      if (ev.pointerType !== "touch") return;
      clearLongPress();
      pressStartX = ev.clientX;
      pressStartY = ev.clientY;
      longPressTimer = window.setTimeout(() => {
        longPressTimer = null;
        openAt(pressStartX, pressStartY);
      }, 520);
    };

    const onPointerMove = (ev: PointerEvent) => {
      if (longPressTimer === null) return;
      if (Math.hypot(ev.clientX - pressStartX, ev.clientY - pressStartY) > 10) {
        clearLongPress();
      }
    };

    const onPointerUp = () => {
      clearLongPress();
    };

    const selectContextItem = (item: HTMLElement) => {
      triggerHaptic("tap");
      const label = (item.dataset.menuLabel || item.textContent || "").trim();
      const action = item.dataset.contextAction || item.dataset.menuValue || label;
      if (statusEl && label) {
        statusEl.textContent = `已执行操作：${label}`;
      }
      zone.dispatchEvent(
        new CustomEvent("tp:context-action", {
          bubbles: true,
          detail: { action, label, item },
        }),
      );
      close(true);
    };

    const onPanelClick = (ev: MouseEvent) => {
      const item = (ev.target as HTMLElement | null)?.closest<HTMLElement>(MENU_ITEM_SELECTOR);
      if (!item || !panel.contains(item)) return;
      if ((item as HTMLButtonElement).disabled || item.getAttribute("aria-disabled") === "true") {
        return;
      }
      selectContextItem(item);
    };

    const onPanelKeyDown = (ev: KeyboardEvent) => {
      const items = getEnabledMenuItems(panel);
      if (items.length === 0) return;
      const focusedIndex = document.activeElement instanceof HTMLElement
        ? items.indexOf(document.activeElement)
        : activeIdx;

      if (ev.key === "ArrowDown") {
        ev.preventDefault();
        focusItemAt(focusedIndex < 0 ? 0 : focusedIndex + 1);
      } else if (ev.key === "ArrowUp") {
        ev.preventDefault();
        focusItemAt(focusedIndex < 0 ? items.length - 1 : focusedIndex - 1);
      } else if (ev.key === "Home") {
        ev.preventDefault();
        focusItemAt(0);
      } else if (ev.key === "End") {
        ev.preventDefault();
        focusItemAt(items.length - 1);
      } else if (ev.key === "Escape") {
        ev.preventDefault();
        close(true);
      } else if (ev.key === "Tab") {
        close(false);
      } else if (ev.key === "Enter" || ev.key === " ") {
        const activeItem = focusedIndex >= 0 ? items[focusedIndex] : undefined;
        if (activeItem) {
          ev.preventDefault();
          selectContextItem(activeItem);
        }
      }
    };

    zone.addEventListener("contextmenu", onContextMenu);
    zone.addEventListener("keydown", onZoneKeyDown);
    zone.addEventListener("pointerdown", onPointerDown, { passive: true });
    zone.addEventListener("pointermove", onPointerMove, { passive: true });
    zone.addEventListener("pointerup", onPointerUp, { passive: true });
    zone.addEventListener("pointercancel", onPointerUp, { passive: true });
    panel.addEventListener("click", onPanelClick);
    panel.addEventListener("keydown", onPanelKeyDown);

    cleanups.push(() => {
      clearLongPress();
      scaleSpring.stop();
      opacitySpring.stop();
      restoreFromBody();
      zone.removeEventListener("contextmenu", onContextMenu);
      zone.removeEventListener("keydown", onZoneKeyDown);
      zone.removeEventListener("pointerdown", onPointerDown);
      zone.removeEventListener("pointermove", onPointerMove);
      zone.removeEventListener("pointerup", onPointerUp);
      zone.removeEventListener("pointercancel", onPointerUp);
      panel.removeEventListener("click", onPanelClick);
      panel.removeEventListener("keydown", onPanelKeyDown);
    });
  }

  const onDocumentPointerDown = (ev: PointerEvent) => {
    const target = ev.target as Node | null;
    if (!target || !activePanel || !activeClose) return;
    if (activePanel.contains(target)) return;
    activeClose(false);
  };

  const onViewportDismiss = () => {
    activeClose?.(false);
  };

  document.addEventListener("pointerdown", onDocumentPointerDown);
  window.addEventListener("scroll", onViewportDismiss, { passive: true, capture: true });
  window.addEventListener("resize", onViewportDismiss, { passive: true });

  return () => {
    activeClose?.(false);
    for (const fn of cleanups) fn();
    document.removeEventListener("pointerdown", onDocumentPointerDown);
    window.removeEventListener("scroll", onViewportDismiss, true);
    window.removeEventListener("resize", onViewportDismiss);
  };
}
