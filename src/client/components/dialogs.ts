/**
 * Tonalis Press — MD3 Modal Dialog Controller (Confirm & Info Dialogs)
 * - WCAG AA Tab / Shift+Tab focus trap & non-destructive ancestor-sibling `inert` lock
 * - Escape & backdrop dismiss (configurable via data-dialog-dismissible)
 * - Trigger focus restoration and plain-Chinese confirm / cancel status readouts
 * - Reduced-motion safe Spatial + Effects spring reveal & Safari-safe exit hide
 */
import { SPRING_PRESETS, SpringAnimator, globalScheduler } from "../engine/spring";
import { triggerHaptic } from "../engine/haptics";
import { getFocusableElements, lockOutsideInert } from "./utils";

export type DialogOutcome = "confirm" | "cancel" | "dismiss";

interface DialogController {
  id: string;
  el: HTMLElement;
  isOpen: () => boolean;
  open: (trigger?: HTMLElement | null) => void;
  close: (outcome?: DialogOutcome) => void;
  destroy: () => void;
}

function findDialogKey(dialog: HTMLElement): string {
  return dialog.dataset.tpDialog || dialog.dataset.dialogId || dialog.id || "";
}

function findStatusTargets(root: ParentNode, dialog: HTMLElement, dialogKey: string): HTMLElement[] {
  const results = new Set<HTMLElement>();
  const statusId = dialog.dataset.statusTarget;
  if (statusId) {
    const byId = document.getElementById(statusId.replace(/^#/, ""));
    if (byId) results.add(byId);
  }
  if (dialogKey) {
    root
      .querySelectorAll<HTMLElement>(`[data-dialog-status="${CSS.escape(dialogKey)}"]`)
      .forEach((el) => results.add(el));
    const fallbackById = document.getElementById(`${dialogKey}-status`);
    if (fallbackById) results.add(fallbackById);
  }
  const siblingStatus = dialog.parentElement?.querySelector<HTMLElement>("[data-dialog-status]:not([data-dialog-status*='-'])");
  if (siblingStatus && !siblingStatus.dataset.dialogStatus) {
    results.add(siblingStatus);
  }
  return Array.from(results);
}

export function mountDialogs(root: ParentNode = document): () => void {
  const dialogEls = Array.from(root.querySelectorAll<HTMLElement>("[data-tp-dialog]"));
  if (dialogEls.length === 0) return () => {};

  const controllers = new Map<string, DialogController>();
  let activeDialog: DialogController | null = null;

  for (const dialogEl of dialogEls) {
    const key = findDialogKey(dialogEl);
    const surface =
      dialogEl.querySelector<HTMLElement>("[data-dialog-surface], .tp-dialog-surface, .tp-dialog-card") ??
      dialogEl;

    if (!dialogEl.getAttribute("role")) {
      dialogEl.setAttribute("role", dialogEl.dataset.dialogKind === "alert" ? "alertdialog" : "dialog");
    }
    dialogEl.setAttribute("aria-modal", "true");
    dialogEl.setAttribute("aria-hidden", "true");
    dialogEl.dataset.open = "false";
    dialogEl.hidden = true;

    let open = false;
    let lastFocused: HTMLElement | null = null;
    let unlockInert: (() => void) | null = null;

    const surfaceSpring = new SpringAnimator({
      initial: 0,
      config: SPRING_PRESETS.spatialDefault,
      onUpdate: (p) => {
        const y = (1 - p) * 18;
        const scale = 0.94 + 0.06 * p;
        surface.style.transform = `translate3d(0, ${y.toFixed(2)}px, 0) scale(${scale.toFixed(4)})`;
      },
      onRest: (p) => {
        if (open && p >= 0.99) {
          surface.style.transform = "";
        }
      },
    });

    const backdropSpring = new SpringAnimator({
      initial: 0,
      config: SPRING_PRESETS.effectsDefault,
      onUpdate: (op) => {
        dialogEl.style.opacity = Math.max(0, Math.min(1, op)).toFixed(3);
      },
      onRest: (op) => {
        if (!open && op <= 0.01) {
          dialogEl.hidden = true;
          dialogEl.dataset.open = "false";
          dialogEl.style.opacity = "";
          surface.style.transform = "";
          unlockInert?.();
          unlockInert = null;
          if (lastFocused && document.contains(lastFocused)) {
            lastFocused.focus();
          }
          lastFocused = null;
        } else if (open && op >= 0.99) {
          dialogEl.style.opacity = "1";
        }
      },
    });

    const updateStatus = (outcome: DialogOutcome) => {
      const targets = findStatusTargets(root, dialogEl, key);
      if (targets.length === 0) return;

      const msg =
        outcome === "confirm"
          ? dialogEl.dataset.confirmMessage || "已确认操作"
          : outcome === "cancel"
            ? dialogEl.dataset.cancelMessage || "已取消操作"
            : dialogEl.dataset.dismissMessage || "已关闭弹窗";

      for (const target of targets) {
        target.textContent = msg;
        target.dataset.outcome = outcome;
      }
    };

    const closeDialog = (outcome: DialogOutcome = "dismiss") => {
      if (!open) return;
      open = false;
      if (activeDialog?.el === dialogEl) {
        activeDialog = null;
      }
      dialogEl.setAttribute("aria-hidden", "true");
      triggerHaptic("tap");
      updateStatus(outcome);

      dialogEl.dispatchEvent(
        new CustomEvent("tp:dialog-close", {
          bubbles: true,
          detail: { id: key, outcome },
        }),
      );

      if (globalScheduler.isReducedMotion()) {
        surfaceSpring.setImmediate(0);
        backdropSpring.setImmediate(0);
        dialogEl.hidden = true;
        dialogEl.dataset.open = "false";
        dialogEl.style.opacity = "";
        surface.style.transform = "";
        unlockInert?.();
        unlockInert = null;
        if (lastFocused && document.contains(lastFocused)) {
          lastFocused.focus();
        }
        lastFocused = null;
      } else {
        surfaceSpring.setTarget(0);
        backdropSpring.setTarget(0);
      }
    };

    const openDialog = (trigger?: HTMLElement | null) => {
      if (open) return;
      if (activeDialog && activeDialog.el !== dialogEl) {
        activeDialog.close("dismiss");
      }

      lastFocused =
        trigger ?? (document.activeElement instanceof HTMLElement ? document.activeElement : null);
      open = true;
      activeDialog = ctrl;
      triggerHaptic("tap");

      dialogEl.hidden = false;
      dialogEl.dataset.open = "true";
      dialogEl.setAttribute("aria-hidden", "false");
      unlockInert = lockOutsideInert(dialogEl);

      if (globalScheduler.isReducedMotion()) {
        surfaceSpring.setImmediate(1);
        backdropSpring.setImmediate(1);
        dialogEl.style.opacity = "1";
        surface.style.transform = "";
      } else {
        surfaceSpring.setImmediate(0);
        backdropSpring.setImmediate(0);
        surfaceSpring.setTarget(1);
        backdropSpring.setTarget(1);
      }

      window.requestAnimationFrame(() => {
        if (!open) return;
        const autoFocus = dialogEl.querySelector<HTMLElement>("[data-dialog-autofocus]");
        if (autoFocus) {
          autoFocus.focus();
          return;
        }
        const focusables = getFocusableElements(dialogEl);
        if (focusables.length > 0) {
          focusables[0]?.focus();
        } else {
          if (!surface.hasAttribute("tabindex")) surface.tabIndex = -1;
          surface.focus();
        }
      });
    };

    const onDialogClick = (ev: MouseEvent) => {
      const target = ev.target as HTMLElement | null;
      if (!target) return;

      if (target === dialogEl && dialogEl.dataset.dialogDismissible !== "false") {
        closeDialog("dismiss");
        return;
      }

      if (target.closest("[data-dialog-confirm]")) {
        closeDialog("confirm");
        return;
      }
      if (target.closest("[data-dialog-cancel]")) {
        closeDialog("cancel");
        return;
      }
      if (target.closest("[data-dialog-close]")) {
        closeDialog("dismiss");
      }
    };

    dialogEl.addEventListener("click", onDialogClick);

    const ctrl: DialogController = {
      id: key,
      el: dialogEl,
      isOpen: () => open,
      open: openDialog,
      close: closeDialog,
      destroy: () => {
        surfaceSpring.stop();
        backdropSpring.stop();
        unlockInert?.();
        unlockInert = null;
        dialogEl.removeEventListener("click", onDialogClick);
      },
    };

    if (key) controllers.set(key, ctrl);
    if (dialogEl.id && dialogEl.id !== key) controllers.set(dialogEl.id, ctrl);
  }

  const openTriggers = Array.from(root.querySelectorAll<HTMLElement>("[data-dialog-open]"));
  const triggerCleanups: Array<() => void> = [];

  for (const btn of openTriggers) {
    const targetKey = btn.dataset.dialogOpen || btn.getAttribute("aria-controls") || "";
    const onTriggerClick = () => {
      const ctrl = controllers.get(targetKey);
      ctrl?.open(btn);
    };
    btn.addEventListener("click", onTriggerClick);
    triggerCleanups.push(() => btn.removeEventListener("click", onTriggerClick));
  }

  const onKeyDown = (ev: KeyboardEvent) => {
    if (!activeDialog || !activeDialog.isOpen()) return;
    const dialogEl = activeDialog.el;

    if (ev.key === "Escape") {
      if (dialogEl.dataset.dialogDismissible !== "false") {
        ev.preventDefault();
        activeDialog.close("dismiss");
      }
      return;
    }

    if (ev.key === "Tab") {
      const focusables = getFocusableElements(dialogEl);
      if (focusables.length === 0) {
        ev.preventDefault();
        return;
      }
      const first = focusables[0]!;
      const last = focusables[focusables.length - 1]!;
      const active = document.activeElement as HTMLElement | null;

      if (ev.shiftKey) {
        if (active === first || !dialogEl.contains(active)) {
          ev.preventDefault();
          last.focus();
        }
      } else if (active === last || !dialogEl.contains(active)) {
        ev.preventDefault();
        first.focus();
      }
    }
  };

  window.addEventListener("keydown", onKeyDown);

  return () => {
    window.removeEventListener("keydown", onKeyDown);
    for (const fn of triggerCleanups) fn();
    const seen = new Set<DialogController>();
    for (const ctrl of controllers.values()) {
      if (seen.has(ctrl)) continue;
      seen.add(ctrl);
      ctrl.destroy();
    }
  };
}
