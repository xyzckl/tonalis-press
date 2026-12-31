/**
 * Tonalis Press — Accessible MD3 Keyboard Shortcuts Helper Dialog
 * - Opens via `?` (outside text inputs / contenteditable) or `[data-shortcuts-open]` triggers
 * - Plain-Chinese keyboard reference with tactile `<kbd>` keycaps
 * - Full WCAG AA focus trap (Tab / Shift+Tab), non-destructive background `inert` lock,
 *   trigger focus restoration, screen-reader announcements, and reduced-motion safe springs
 */
import { SPRING_PRESETS, SpringAnimator, globalScheduler } from "../engine/spring";
import { triggerHaptic } from "../engine/haptics";
import {
  SR_LIVE_ASSERTIVE_ID,
  SR_LIVE_POLITE_ID,
  announceToScreenReader,
} from "../engine/a11y";
import { renderRuntimeIconSvg as renderIconSvg } from "../../shared/icons/runtime-icons";
import { getFocusableElements } from "./utils";

export const SHORTCUTS_MODAL_ID = "tp-shortcuts-modal";

export interface ShortcutKeyToken {
  readonly kind: "key" | "sep";
  readonly text: string;
}

export interface ShortcutEntry {
  readonly id: string;
  readonly tokens: readonly ShortcutKeyToken[];
  readonly label: string;
  readonly detail: string;
}

export const KEYBOARD_SHORTCUTS_LIST: readonly ShortcutEntry[] = [
  {
    id: "search",
    tokens: [
      { kind: "key", text: "Ctrl" },
      { kind: "sep", text: "/" },
      { kind: "key", text: "⌘" },
      { kind: "sep", text: "+" },
      { kind: "key", text: "K" },
    ],
    label: "打开站内搜索",
    detail: "随时呼出全站检索窗口，快速查找页面、文章与标签",
  },
  {
    id: "escape",
    tokens: [{ kind: "key", text: "Esc" }],
    label: "关闭当前浮层",
    detail: "退出搜索窗口、快捷键说明、图片预览或下拉菜单",
  },
  {
    id: "tab",
    tokens: [
      { kind: "key", text: "Tab" },
      { kind: "sep", text: "/" },
      { kind: "key", text: "Shift" },
      { kind: "sep", text: "+" },
      { kind: "key", text: "Tab" },
    ],
    label: "切换焦点",
    detail: "在按钮、链接、输入框与卡片之间顺序或反向移动焦点",
  },
  {
    id: "vertical",
    tokens: [
      { kind: "key", text: "↑" },
      { kind: "sep", text: "/" },
      { kind: "key", text: "↓" },
    ],
    label: "选择列表项",
    detail: "在搜索结果、下拉选项与分组列表中上下定位条目",
  },
  {
    id: "horizontal",
    tokens: [
      { kind: "key", text: "←" },
      { kind: "sep", text: "/" },
      { kind: "key", text: "→" },
    ],
    label: "切换选项卡与灯箱图片",
    detail: "在选项卡、分段控件、横向滚动区与大图预览中左右切换",
  },
  {
    id: "help",
    tokens: [{ kind: "key", text: "?" }],
    label: "查看快捷键说明",
    detail: "在非输入状态下按下问号键打开或关闭本说明窗口",
  },
] as const;

function isMotionInstant(): boolean {
  if (globalScheduler.isReducedMotion()) return true;
  if (typeof document !== "undefined") {
    return document.documentElement.dataset.motionPref === "off";
  }
  return false;
}

function isEditableTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  if (target.isContentEditable) return true;
  const tag = target.tagName;
  if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return true;
  return Boolean(
    target.closest(
      'input, textarea, select, [contenteditable=""], [contenteditable="true"], [contenteditable="plaintext-only"], [role="textbox"]',
    ),
  );
}

function hasOtherOpenModal(selfModal: HTMLElement): boolean {
  const openOverlays = document.querySelectorAll<HTMLElement>(
    '#tp-search-modal[data-open="true"], #tp-lightbox[data-open="true"], [data-tp-dialog][data-open="true"]',
  );
  for (const el of Array.from(openOverlays)) {
    if (el !== selfModal && !el.hidden) {
      return true;
    }
  }
  return false;
}

/**
 * Marks non-ancestor siblings of `modalEl` up to `document.body` as `inert`,
 * while preserving shared toast, snackbar, and ARIA live regions.
 */
function lockBackgroundInert(modalEl: HTMLElement): () => void {
  const changed: Array<{ el: HTMLElement; prevInert: boolean }> = [];
  let cursor: HTMLElement | null = modalEl;

  while (cursor && cursor.parentElement && cursor !== document.body) {
    const parent: HTMLElement = cursor.parentElement;
    for (const child of Array.from(parent.children)) {
      if (child === cursor || !(child instanceof HTMLElement)) continue;
      if (
        child.id === "tp-snackbar-region" ||
        child.id === "tp-toast" ||
        child.id === SR_LIVE_POLITE_ID ||
        child.id === SR_LIVE_ASSERTIVE_ID
      ) {
        continue;
      }
      changed.push({ el: child, prevInert: child.inert });
      child.inert = true;
    }
    cursor = parent;
  }

  return () => {
    for (const entry of changed) {
      entry.el.inert = entry.prevInert;
    }
  };
}

function buildShortcutsModalElement(): HTMLElement {
  const modal = document.createElement("div");
  modal.id = SHORTCUTS_MODAL_ID;
  modal.className = "tp-shortcuts-modal";
  modal.setAttribute("role", "dialog");
  modal.setAttribute("aria-modal", "true");
  modal.setAttribute("aria-labelledby", "tp-shortcuts-title");
  modal.setAttribute("aria-describedby", "tp-shortcuts-desc");
  modal.setAttribute("aria-hidden", "true");
  modal.dataset.open = "false";
  modal.hidden = true;

  const dialog = document.createElement("div");
  dialog.className = "tp-shortcuts-dialog";
  dialog.setAttribute("data-shortcuts-surface", "");

  const header = document.createElement("div");
  header.className = "tp-shortcuts-head";

  const lead = document.createElement("div");
  lead.className = "tp-shortcuts-lead";

  const iconWrap = document.createElement("span");
  iconWrap.className = "tp-shortcuts-icon";
  iconWrap.setAttribute("aria-hidden", "true");
  iconWrap.innerHTML = renderIconSvg("help_circle", 22);

  const titleWrap = document.createElement("div");
  titleWrap.className = "tp-shortcuts-title-wrap";

  const title = document.createElement("h2");
  title.id = "tp-shortcuts-title";
  title.className = "tp-shortcuts-title";
  title.textContent = "键盘快捷键说明";

  const desc = document.createElement("p");
  desc.id = "tp-shortcuts-desc";
  desc.className = "tp-shortcuts-desc";
  desc.textContent = "支持全程键盘浏览与焦点切换，无需鼠标也能顺畅操作。";

  titleWrap.appendChild(title);
  titleWrap.appendChild(desc);
  lead.appendChild(iconWrap);
  lead.appendChild(titleWrap);

  const closeIconBtn = document.createElement("button");
  closeIconBtn.type = "button";
  closeIconBtn.className = "tp-icon-btn tp-press-morph tp-ripple-host";
  closeIconBtn.setAttribute("data-shortcuts-close", "");
  closeIconBtn.setAttribute("data-shortcuts-autofocus", "");
  closeIconBtn.setAttribute("aria-label", "关闭快捷键说明");
  closeIconBtn.dataset.haptic = "tap";
  closeIconBtn.innerHTML = renderIconSvg("close", 20);

  header.appendChild(lead);
  header.appendChild(closeIconBtn);

  const body = document.createElement("div");
  body.className = "tp-shortcuts-body";

  const grid = document.createElement("ul");
  grid.className = "tp-shortcuts-grid";
  grid.setAttribute("aria-label", "常用键盘快捷键列表");

  for (const item of KEYBOARD_SHORTCUTS_LIST) {
    const li = document.createElement("li");
    li.className = "tp-shortcut-item";
    li.dataset.shortcutId = item.id;

    const keysRow = document.createElement("div");
    keysRow.className = "tp-shortcut-keys";

    for (const token of item.tokens) {
      if (token.kind === "key") {
        const kbd = document.createElement("kbd");
        kbd.className = "tp-kbd-key";
        kbd.textContent = token.text;
        keysRow.appendChild(kbd);
      } else {
        const sep = document.createElement("span");
        sep.className = "tp-kbd-sep";
        sep.setAttribute("aria-hidden", "true");
        sep.textContent = token.text;
        keysRow.appendChild(sep);
      }
    }

    const labelEl = document.createElement("strong");
    labelEl.className = "tp-shortcut-label";
    labelEl.textContent = item.label;

    const detailEl = document.createElement("span");
    detailEl.className = "tp-shortcut-detail";
    detailEl.textContent = item.detail;

    li.appendChild(keysRow);
    li.appendChild(labelEl);
    li.appendChild(detailEl);
    grid.appendChild(li);
  }

  body.appendChild(grid);

  const footer = document.createElement("div");
  footer.className = "tp-shortcuts-foot";

  const tip = document.createElement("span");
  tip.className = "tp-shortcuts-tip";
  tip.textContent = "在正文区域按下 ? 可随时再次打开本窗口";

  const doneBtn = document.createElement("button");
  doneBtn.type = "button";
  doneBtn.className = "tp-btn tp-btn--tonal tp-btn--sm tp-press-morph tp-ripple-host";
  doneBtn.setAttribute("data-shortcuts-close", "");
  doneBtn.dataset.haptic = "tap";
  doneBtn.textContent = "知道了";

  footer.appendChild(tip);
  footer.appendChild(doneBtn);

  dialog.appendChild(header);
  dialog.appendChild(body);
  dialog.appendChild(footer);
  modal.appendChild(dialog);

  return modal;
}

/**
 * Mounts the site-wide Keyboard Shortcuts Dialog helper (`?` hotkey + `[data-shortcuts-open]` buttons).
 * Returns a complete cleanup function with zero lingering listeners or DOM leaks.
 */
export function mountKeyboardShortcutsHelper(root: ParentNode = document): () => void {
  if (typeof document === "undefined" || typeof window === "undefined") {
    return () => {};
  }

  let modalEl = document.getElementById(SHORTCUTS_MODAL_ID);
  let createdByHelper = false;

  if (!modalEl) {
    if (!document.body) return () => {};
    modalEl = buildShortcutsModalElement();
    document.body.appendChild(modalEl);
    createdByHelper = true;
  } else {
    if (!modalEl.getAttribute("role")) modalEl.setAttribute("role", "dialog");
    modalEl.setAttribute("aria-modal", "true");
    modalEl.setAttribute("aria-hidden", "true");
    modalEl.dataset.open = "false";
    modalEl.hidden = true;
  }

  const modal = modalEl;
  const surface =
    modal.querySelector<HTMLElement>("[data-shortcuts-surface], .tp-shortcuts-dialog") ?? modal;

  let isOpen = false;
  let lastFocused: HTMLElement | null = null;
  let unlockInert: (() => void) | null = null;
  let focusRafId: number | null = null;

  const restoreAfterClose = () => {
    modal.hidden = true;
    modal.dataset.open = "false";
    modal.style.opacity = "";
    surface.style.transform = "";
    unlockInert?.();
    unlockInert = null;
    if (lastFocused && document.contains(lastFocused)) {
      lastFocused.focus();
    }
    lastFocused = null;
  };

  const surfaceSpring = new SpringAnimator({
    initial: 0,
    config: SPRING_PRESETS.spatialFast,
    onUpdate: (p) => {
      const y = (1 - p) * 16;
      const scale = 0.94 + 0.06 * p;
      surface.style.transform = `translate3d(0, ${y.toFixed(2)}px, 0) scale(${scale.toFixed(4)})`;
    },
    onRest: (p) => {
      if (isOpen && p >= 0.99) {
        surface.style.transform = "";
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
      if (!isOpen && op <= 0.01) {
        restoreAfterClose();
      } else if (isOpen && op >= 0.99) {
        modal.style.opacity = "1";
      }
    },
  });

  const openModal = (trigger?: HTMLElement | null) => {
    if (isOpen) return;
    isOpen = true;
    lastFocused =
      trigger ?? (document.activeElement instanceof HTMLElement ? document.activeElement : null);

    triggerHaptic("tap");
    modal.hidden = false;
    modal.dataset.open = "true";
    modal.setAttribute("aria-hidden", "false");
    unlockInert = lockBackgroundInert(modal);

    if (isMotionInstant()) {
      surfaceSpring.setImmediate(1);
      backdropSpring.setImmediate(1);
      modal.style.opacity = "1";
      surface.style.transform = "";
    } else {
      surfaceSpring.setImmediate(0);
      backdropSpring.setImmediate(0);
      surfaceSpring.setTarget(1);
      backdropSpring.setTarget(1);
    }

    announceToScreenReader("已打开键盘快捷键说明窗口，按取消键可关闭", "polite");

    const focusTarget = () => {
      focusRafId = null;
      if (!isOpen) return;
      const preferred = modal.querySelector<HTMLElement>("[data-shortcuts-autofocus]");
      if (preferred) {
        preferred.focus();
        return;
      }
      const focusables = getFocusableElements(modal);
      const first = focusables[0];
      if (first) {
        first.focus();
      } else {
        if (!surface.hasAttribute("tabindex")) surface.tabIndex = -1;
        surface.focus();
      }
    };

    if (typeof window.requestAnimationFrame === "function") {
      focusRafId = window.requestAnimationFrame(focusTarget);
    } else {
      focusTarget();
    }
  };

  const closeModal = () => {
    if (!isOpen) return;
    isOpen = false;
    if (focusRafId !== null && typeof window.cancelAnimationFrame === "function") {
      window.cancelAnimationFrame(focusRafId);
      focusRafId = null;
    }

    triggerHaptic("tap");
    modal.setAttribute("aria-hidden", "true");
    announceToScreenReader("已关闭键盘快捷键说明窗口", "polite");

    if (isMotionInstant()) {
      surfaceSpring.setImmediate(0);
      backdropSpring.setImmediate(0);
      restoreAfterClose();
    } else {
      surfaceSpring.setTarget(0);
      backdropSpring.setTarget(0);
    }
  };

  const onModalClick = (ev: MouseEvent) => {
    const target = ev.target as HTMLElement | null;
    if (!target) return;
    if (target === modal || target.closest("[data-shortcuts-close]")) {
      closeModal();
    }
  };

  const onRootClick = (ev: MouseEvent) => {
    const target = ev.target as HTMLElement | null;
    const trigger = target?.closest<HTMLElement>("[data-shortcuts-open]");
    if (!trigger) return;
    ev.preventDefault();
    openModal(trigger);
  };

  const onKeyDown = (ev: KeyboardEvent) => {
    if (ev.isComposing) return;

    if (isOpen) {
      if (ev.key === "Escape") {
        ev.preventDefault();
        ev.stopPropagation();
        closeModal();
        return;
      }

      if (ev.key === "Tab") {
        const focusables = getFocusableElements(modal);
        const first = focusables[0];
        const last = focusables[focusables.length - 1];
        if (!first || !last) {
          ev.preventDefault();
          return;
        }
        const active = document.activeElement as HTMLElement | null;

        if (ev.shiftKey) {
          if (active === first || !modal.contains(active)) {
            ev.preventDefault();
            last.focus();
          }
        } else if (active === last || !modal.contains(active)) {
          ev.preventDefault();
          first.focus();
        }
        return;
      }

      if (
        !ev.ctrlKey &&
        !ev.metaKey &&
        !ev.altKey &&
        (ev.key === "?" || ev.key === "？") &&
        !isEditableTarget(ev.target)
      ) {
        ev.preventDefault();
        closeModal();
      }
      return;
    }

    if (ev.ctrlKey || ev.metaKey || ev.altKey) return;
    if (ev.key !== "?" && ev.key !== "？") return;
    if (isEditableTarget(ev.target)) return;
    if (hasOtherOpenModal(modal)) return;

    ev.preventDefault();
    openModal(document.activeElement instanceof HTMLElement ? document.activeElement : null);
  };

  modal.addEventListener("click", onModalClick);
  root.addEventListener("click", onRootClick as EventListener);
  window.addEventListener("keydown", onKeyDown, true);

  return () => {
    if (focusRafId !== null && typeof window.cancelAnimationFrame === "function") {
      window.cancelAnimationFrame(focusRafId);
      focusRafId = null;
    }
    surfaceSpring.stop();
    backdropSpring.stop();
    unlockInert?.();
    unlockInert = null;
    modal.removeEventListener("click", onModalClick);
    root.removeEventListener("click", onRootClick as EventListener);
    window.removeEventListener("keydown", onKeyDown, true);
    if (createdByHelper) {
      modal.remove();
    } else {
      modal.hidden = true;
      modal.dataset.open = "false";
      modal.setAttribute("aria-hidden", "true");
    }
  };
}
