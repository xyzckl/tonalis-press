/**
 * Tonalis Press — Shared DOM & Accessibility Utilities for Interactive MD3 Components
 * - WCAG focusable element discovery and focus trap helpers
 * - Non-destructive ancestor-sibling `inert` modal locking
 * - Smart viewport-clamped & edge-flipping floating panel positioning
 */

const FOCUSABLE_SELECTOR = [
  "a[href]",
  "area[href]",
  "button:not([disabled])",
  'input:not([disabled]):not([type="hidden"])',
  "select:not([disabled])",
  "textarea:not([disabled])",
  '[tabindex]:not([tabindex="-1"])',
  "summary",
  '[contenteditable="true"]',
].join(", ");

let uidCounter = 0;

export function nextUiId(prefix: string): string {
  uidCounter += 1;
  return `${prefix}-${uidCounter}`;
}

export function isElementVisible(el: HTMLElement): boolean {
  if (el.hidden) return false;
  if (el.closest("[hidden], [inert]")) return false;
  const style = window.getComputedStyle(el);
  return style.display !== "none" && style.visibility !== "hidden";
}

export function getFocusableElements(container: HTMLElement): HTMLElement[] {
  const candidates = Array.from(container.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR));
  return candidates.filter((el) => isElementVisible(el) && el.tabIndex >= 0);
}

/**
 * Safely marks all non-ancestor siblings of `activeElement` up to `document.body` as `inert`
 * so modal focus stays strictly inside `activeElement` even when rendered inside `.tp-page-shell`.
 * Returns a cleanup callback restoring the exact prior `inert` state.
 */
export function lockOutsideInert(activeElement: HTMLElement): () => void {
  const changed: Array<{ el: HTMLElement; prevInert: boolean }> = [];
  let cursor: HTMLElement | null = activeElement;

  while (cursor && cursor.parentElement && cursor !== document.body) {
    const parent: HTMLElement = cursor.parentElement;
    for (const child of Array.from(parent.children)) {
      if (child === cursor || !(child instanceof HTMLElement)) continue;
      if (child.id === "tp-snackbar-region" || child.id === "tp-toast") continue;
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

export type FloatingSide = "top" | "bottom" | "left" | "right";

export function clampPositionToViewport(
  x: number,
  y: number,
  width: number,
  height: number,
  margin = 12,
): { x: number; y: number } {
  const vw = Math.max(320, window.innerWidth || 1024);
  const vh = Math.max(240, window.innerHeight || 768);
  const maxX = Math.max(margin, vw - width - margin);
  const maxY = Math.max(margin, vh - height - margin);
  return {
    x: Math.max(margin, Math.min(maxX, x)),
    y: Math.max(margin, Math.min(maxY, y)),
  };
}

/**
 * Positions a `position: fixed` floating element relative to an anchor element
 * with automatic edge flip when viewport space is insufficient.
 */
export function positionFloatingPanel(
  anchor: HTMLElement,
  panel: HTMLElement,
  preferred: FloatingSide = "bottom",
  gap = 8,
  margin = 10,
): FloatingSide {
  const anchorRect = anchor.getBoundingClientRect();
  const panelRect = panel.getBoundingClientRect();
  const pw = panelRect.width || panel.offsetWidth || 180;
  const ph = panelRect.height || panel.offsetHeight || 40;
  const vw = Math.max(320, window.innerWidth || 1024);
  const vh = Math.max(240, window.innerHeight || 768);

  let side: FloatingSide = preferred;
  if (preferred === "top" && anchorRect.top - ph - gap < margin && anchorRect.bottom + ph + gap <= vh - margin) {
    side = "bottom";
  } else if (preferred === "bottom" && anchorRect.bottom + ph + gap > vh - margin && anchorRect.top - ph - gap >= margin) {
    side = "top";
  } else if (preferred === "left" && anchorRect.left - pw - gap < margin && anchorRect.right + pw + gap <= vw - margin) {
    side = "right";
  } else if (preferred === "right" && anchorRect.right + pw + gap > vw - margin && anchorRect.left - pw - gap >= margin) {
    side = "left";
  }

  let left = anchorRect.left + (anchorRect.width - pw) / 2;
  let top = anchorRect.bottom + gap;

  if (side === "top") {
    top = anchorRect.top - ph - gap;
  } else if (side === "bottom") {
    top = anchorRect.bottom + gap;
  } else if (side === "left") {
    left = anchorRect.left - pw - gap;
    top = anchorRect.top + (anchorRect.height - ph) / 2;
  } else if (side === "right") {
    left = anchorRect.right + gap;
    top = anchorRect.top + (anchorRect.height - ph) / 2;
  }

  const clamped = clampPositionToViewport(left, top, pw, ph, margin);
  panel.style.left = `${Math.round(clamped.x)}px`;
  panel.style.top = `${Math.round(clamped.y)}px`;
  panel.dataset.placement = side;
  return side;
}

export function resolveLinkedElement(
  trigger: HTMLElement,
  attrNames: readonly string[],
  fallbackSelector: string,
  containerSelector?: string,
): HTMLElement | null {
  for (const attr of attrNames) {
    const id = trigger.getAttribute(attr);
    if (id) {
      const cleanId = id.startsWith("#") ? id.slice(1) : id;
      const byId = document.getElementById(cleanId);
      if (byId) return byId;
    }
  }
  const container = containerSelector
    ? trigger.closest<HTMLElement>(containerSelector)
    : trigger.parentElement;
  if (container) {
    const found = container.querySelector<HTMLElement>(fallbackSelector);
    if (found) return found;
  }
  const sibling = trigger.nextElementSibling;
  if (sibling instanceof HTMLElement && sibling.matches(fallbackSelector)) {
    return sibling;
  }
  return null;
}

export function parseSide(raw: string | undefined, fallback: FloatingSide): FloatingSide {
  if (raw === "top" || raw === "bottom" || raw === "left" || raw === "right") {
    return raw;
  }
  return fallback;
}
