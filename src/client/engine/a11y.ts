/**
 * Tonalis Press — Public Accessibility & Responsive Ergonomics Runtime
 * - Shared polite & assertive ARIA live regions for non-visual status feedback
 * - Accessible horizontal scroll-edge fade cues & keyboard arrow scrolling
 * - Smooth skip-link focus transfer without jarring scroll jumps
 * - Non-intrusive keyboard/pointer modality & touch/zoom/viewport hints
 */

export type AriaPoliteness = "polite" | "assertive";
export type InputModality = "keyboard" | "pointer";
export type ViewportClass = "ultra-narrow" | "compact" | "medium" | "expanded";

export const SR_LIVE_POLITE_ID = "tp-sr-live-polite";
export const SR_LIVE_ASSERTIVE_ID = "tp-sr-live-assertive";

export const HORIZONTAL_SCROLL_CUE_SELECTOR = [
  ".tp-table-container",
  ".tp-code-scroll",
  ".tp-sidebar-mobile-strip",
  ".tp-hstate-scroll",
  ".tp-hstate-wrap",
  ".tp-cmp-scroll",
  "[data-scroll-cue]",
].join(", ");

const SCROLL_EDGE_EPSILON_PX = 2;

let announcerMountCount = 0;
let politeRegionEl: HTMLElement | null = null;
let assertiveRegionEl: HTMLElement | null = null;
let politeTimer: number | null = null;
let assertiveTimer: number | null = null;

function isInstantScrollPreferred(): boolean {
  if (typeof document !== "undefined") {
    const pref = document.documentElement.dataset.motionPref;
    if (pref === "off" || pref === "reduced") return true;
  }
  if (typeof window !== "undefined" && typeof window.matchMedia === "function") {
    return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  }
  return false;
}

function createOrGetLiveRegion(
  id: string,
  politeness: AriaPoliteness,
): HTMLElement | null {
  if (typeof document === "undefined" || !document.body) return null;

  const existing = document.getElementById(id);
  if (existing) {
    existing.classList.add("tp-sr-only");
    existing.setAttribute("role", politeness === "assertive" ? "alert" : "status");
    existing.setAttribute("aria-live", politeness);
    existing.setAttribute("aria-atomic", "true");
    existing.setAttribute("aria-relevant", "additions text");
    return existing;
  }

  const region = document.createElement("div");
  region.id = id;
  region.className = "tp-sr-only";
  region.setAttribute("role", politeness === "assertive" ? "alert" : "status");
  region.setAttribute("aria-live", politeness);
  region.setAttribute("aria-atomic", "true");
  region.setAttribute("aria-relevant", "additions text");
  region.dataset.tpLiveRegion = politeness;
  document.body.appendChild(region);
  return region;
}

function ensureLiveRegions(): {
  polite: HTMLElement | null;
  assertive: HTMLElement | null;
} {
  if (!politeRegionEl || (typeof document !== "undefined" && !document.body.contains(politeRegionEl))) {
    politeRegionEl = createOrGetLiveRegion(SR_LIVE_POLITE_ID, "polite");
  }
  if (!assertiveRegionEl || (typeof document !== "undefined" && !document.body.contains(assertiveRegionEl))) {
    assertiveRegionEl = createOrGetLiveRegion(SR_LIVE_ASSERTIVE_ID, "assertive");
  }
  return { polite: politeRegionEl, assertive: assertiveRegionEl };
}

function clearAnnouncementTimer(politeness: AriaPoliteness): void {
  if (typeof window === "undefined") return;
  if (politeness === "assertive") {
    if (assertiveTimer !== null) {
      window.clearTimeout(assertiveTimer);
      assertiveTimer = null;
    }
    return;
  }
  if (politeTimer !== null) {
    window.clearTimeout(politeTimer);
    politeTimer = null;
  }
}

/**
 * Mounts shared polite (`#tp-sr-live-polite`) and assertive (`#tp-sr-live-assertive`)
 * screen-reader announcement regions. Safe to mount multiple times with ref-counted cleanup.
 */
export function mountScreenReaderAnnouncer(): () => void {
  if (typeof document === "undefined") return () => {};

  announcerMountCount += 1;
  ensureLiveRegions();

  let cleaned = false;
  return () => {
    if (cleaned) return;
    cleaned = true;
    announcerMountCount = Math.max(0, announcerMountCount - 1);
    if (announcerMountCount === 0) {
      clearAnnouncementTimer("polite");
      clearAnnouncementTimer("assertive");
      if (politeRegionEl?.dataset.tpLiveRegion === "polite") {
        politeRegionEl.textContent = "";
      }
      if (assertiveRegionEl?.dataset.tpLiveRegion === "assertive") {
        assertiveRegionEl.textContent = "";
      }
    }
  };
}

/**
 * Announces a plain-Chinese status message to assistive technologies.
 * Clears before re-populating so repeated identical updates are still read aloud reliably.
 */
export function announceToScreenReader(
  message: string,
  politeness: AriaPoliteness = "polite",
): void {
  const trimmed = message.trim();
  if (!trimmed || typeof document === "undefined") return;

  const { polite, assertive } = ensureLiveRegions();
  const target = politeness === "assertive" ? assertive : polite;
  if (!target) return;

  clearAnnouncementTimer(politeness);
  target.textContent = "";

  if (typeof window === "undefined") {
    target.textContent = trimmed;
    return;
  }

  const timerId = window.setTimeout(() => {
    target.textContent = trimmed;
    if (politeness === "assertive") {
      assertiveTimer = null;
    } else {
      politeTimer = null;
    }
  }, 24);

  if (politeness === "assertive") {
    assertiveTimer = timerId;
  } else {
    politeTimer = timerId;
  }
}

const activeScrollCueHosts = new WeakSet<HTMLElement>();

function inferScrollRegionLabel(el: HTMLElement): string {
  if (el.classList.contains("tp-code-scroll")) {
    return "代码内容区域，可使用左右方向键横向滚动";
  }
  if (el.classList.contains("tp-sidebar-mobile-strip")) {
    return "横向侧栏卡片，可使用左右方向键滚动浏览";
  }
  if (el.classList.contains("tp-hstate-scroll") || el.classList.contains("tp-hstate-wrap")) {
    return "交互状态对照表，可使用左右方向键横向滚动";
  }
  return "数据表格区域，可使用左右方向键横向滚动";
}

function isArrowKeyOwnedByDescendant(target: EventTarget | null, host: HTMLElement): boolean {
  if (!(target instanceof HTMLElement) || target === host) return false;
  if (target.isContentEditable) return true;
  const tag = target.tagName;
  if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return true;
  const role = target.getAttribute("role");
  if (
    role === "slider" ||
    role === "tab" ||
    role === "radio" ||
    role === "menuitem" ||
    role === "option" ||
    role === "textbox" ||
    role === "spinbutton"
  ) {
    return true;
  }
  return Boolean(target.closest('[role="tablist"], [role="radiogroup"], [contenteditable="true"]'));
}

/**
 * Attaches accessible horizontal scroll-edge gradient cues (`data-scroll-start`, `data-scroll-end`)
 * and keyboard Left/Right/Home/End scrolling to overflow containers.
 */
export function mountHorizontalScrollCues(root: ParentNode = document): () => void {
  if (typeof document === "undefined") return () => {};

  const hosts = Array.from(root.querySelectorAll<HTMLElement>(HORIZONTAL_SCROLL_CUE_SELECTOR));
  if (hosts.length === 0) return () => {};

  const cleanups: Array<() => void> = [];

  for (const el of hosts) {
    if (activeScrollCueHosts.has(el)) continue;
    activeScrollCueHosts.add(el);

    const addedTabIndex = !el.hasAttribute("tabindex");
    const addedRole = !el.hasAttribute("role");
    const addedAriaLabel = !el.hasAttribute("aria-label") && !el.hasAttribute("aria-labelledby");
    let rafId: number | null = null;

    el.classList.add("tp-scroll-cue-host");

    const syncMetrics = () => {
      rafId = null;
      const maxScroll = Math.max(0, el.scrollWidth - el.clientWidth);
      const hasOverflow = maxScroll > SCROLL_EDGE_EPSILON_PX;
      const clampedLeft = hasOverflow
        ? Math.max(0, Math.min(maxScroll, el.scrollLeft))
        : 0;

      const atStart = !hasOverflow || clampedLeft <= SCROLL_EDGE_EPSILON_PX;
      const atEnd = !hasOverflow || clampedLeft >= maxScroll - SCROLL_EDGE_EPSILON_PX;

      el.dataset.scrollOverflow = hasOverflow ? "true" : "false";
      el.dataset.scrollStart = atStart ? "true" : "false";
      el.dataset.scrollEnd = atEnd ? "true" : "false";
      el.style.setProperty("--tp-scroll-x", `${Math.round(clampedLeft)}px`);

      if (hasOverflow) {
        if (addedTabIndex) el.tabIndex = 0;
        if (addedRole) el.setAttribute("role", "region");
        if (addedAriaLabel) el.setAttribute("aria-label", inferScrollRegionLabel(el));
      } else {
        if (addedTabIndex) el.removeAttribute("tabindex");
        if (addedRole) el.removeAttribute("role");
        if (addedAriaLabel) el.removeAttribute("aria-label");
      }
    };

    const scheduleSync = () => {
      if (rafId !== null) return;
      if (typeof window !== "undefined" && typeof window.requestAnimationFrame === "function") {
        rafId = window.requestAnimationFrame(syncMetrics);
      } else {
        syncMetrics();
      }
    };

    const scrollByStep = (deltaX: number) => {
      const behavior: ScrollBehavior = isInstantScrollPreferred() ? "auto" : "smooth";
      if (typeof el.scrollBy === "function") {
        el.scrollBy({ left: deltaX, behavior });
      } else {
        el.scrollLeft += deltaX;
      }
    };

    const scrollToEdge = (left: number) => {
      const behavior: ScrollBehavior = isInstantScrollPreferred() ? "auto" : "smooth";
      if (typeof el.scrollTo === "function") {
        el.scrollTo({ left, behavior });
      } else {
        el.scrollLeft = left;
      }
    };

    const onKeyDown = (ev: KeyboardEvent) => {
      if (ev.altKey || ev.ctrlKey || ev.metaKey) return;
      if (el.dataset.scrollOverflow !== "true") return;
      if (isArrowKeyOwnedByDescendant(ev.target, el)) return;

      const step = Math.max(72, Math.round(el.clientWidth * 0.65));

      if (ev.key === "ArrowRight") {
        if (el.dataset.scrollEnd === "false") {
          ev.preventDefault();
          scrollByStep(step);
        }
      } else if (ev.key === "ArrowLeft") {
        if (el.dataset.scrollStart === "false") {
          ev.preventDefault();
          scrollByStep(-step);
        }
      } else if (ev.key === "Home" && ev.target === el) {
        if (el.dataset.scrollStart === "false") {
          ev.preventDefault();
          scrollToEdge(0);
        }
      } else if (ev.key === "End" && ev.target === el) {
        if (el.dataset.scrollEnd === "false") {
          ev.preventDefault();
          scrollToEdge(el.scrollWidth);
        }
      }
    };

    el.addEventListener("scroll", scheduleSync, { passive: true });
    el.addEventListener("keydown", onKeyDown);

    let resizeObserver: ResizeObserver | null = null;
    if (typeof ResizeObserver !== "undefined") {
      resizeObserver = new ResizeObserver(scheduleSync);
      resizeObserver.observe(el);
      if (el.firstElementChild) {
        resizeObserver.observe(el.firstElementChild);
      }
    }

    const onWindowResize = () => scheduleSync();
    if (typeof window !== "undefined") {
      window.addEventListener("resize", onWindowResize, { passive: true });
    }

    syncMetrics();

    cleanups.push(() => {
      activeScrollCueHosts.delete(el);
      if (rafId !== null && typeof window !== "undefined" && typeof window.cancelAnimationFrame === "function") {
        window.cancelAnimationFrame(rafId);
        rafId = null;
      }
      el.removeEventListener("scroll", scheduleSync);
      el.removeEventListener("keydown", onKeyDown);
      resizeObserver?.disconnect();
      resizeObserver = null;
      if (typeof window !== "undefined") {
        window.removeEventListener("resize", onWindowResize);
      }
      el.style.removeProperty("--tp-scroll-x");
      if (addedTabIndex) el.removeAttribute("tabindex");
      if (addedRole) el.removeAttribute("role");
      if (addedAriaLabel) el.removeAttribute("aria-label");
    });
  }

  return () => {
    for (const cleanup of cleanups) {
      cleanup();
    }
  };
}

/**
 * Ensures activating `.tp-skip-link` reliably moves keyboard focus to `#tp-main-content`
 * (or the link's hash target) without unexpectedly jumping or breaking scroll position.
 */
export function mountSkipLinkFocusFix(root: ParentNode = document): () => void {
  if (typeof document === "undefined") return () => {};

  const skipLinks = Array.from(root.querySelectorAll<HTMLAnchorElement>(".tp-skip-link"));
  if (skipLinks.length === 0) return () => {};

  const cleanups: Array<() => void> = [];

  for (const link of skipLinks) {
    const onClick = (ev: MouseEvent) => {
      const href = link.getAttribute("href") || "";
      const hashId = href.startsWith("#") ? href.slice(1).trim() : "";
      const target =
        (hashId ? document.getElementById(hashId) : null) ??
        document.getElementById("tp-main-content") ??
        document.querySelector<HTMLElement>("main");

      if (!target) return;

      ev.preventDefault();

      if (!target.hasAttribute("tabindex")) {
        target.tabIndex = -1;
      }

      // Focus without triggering native abrupt scroll jump
      try {
        target.focus({ preventScroll: true });
      } catch {
        target.focus();
      }

      // Only adjust viewport scroll when target is out of comfortable view or behind sticky topbar
      if (typeof window !== "undefined") {
        const rect = target.getBoundingClientRect();
        const stickyBar = document.querySelector<HTMLElement>(".tp-topbar-wrap--sticky");
        const topClearance = (stickyBar ? stickyBar.getBoundingClientRect().height : 0) + 12;
        const viewportHeight = window.innerHeight || 720;

        const isCoveredByTopbar = rect.top < topClearance && window.scrollY > 0;
        const isBelowFold = rect.top > viewportHeight * 0.45;
        const isAboveViewport = rect.bottom < topClearance;

        if (isCoveredByTopbar || isBelowFold || isAboveViewport) {
          const desiredTop = Math.max(0, window.scrollY + rect.top - topClearance);
          const behavior: ScrollBehavior = isInstantScrollPreferred() ? "auto" : "smooth";
          if (typeof window.scrollTo === "function") {
            window.scrollTo({ top: desiredTop, behavior });
          }
        }

        if (target.id && typeof window.history?.replaceState === "function") {
          try {
            window.history.replaceState(null, "", `#${target.id}`);
          } catch {
            // Ignore restricted history contexts
          }
        }
      }

      announceToScreenReader("已定位到页面正文区域", "polite");
    };

    link.addEventListener("click", onClick);
    cleanups.push(() => link.removeEventListener("click", onClick));
  }

  return () => {
    for (const cleanup of cleanups) {
      cleanup();
    }
  };
}

const KEYBOARD_NAV_KEYS = new Set([
  "Tab",
  "ArrowUp",
  "ArrowDown",
  "ArrowLeft",
  "ArrowRight",
  "Home",
  "End",
  "PageUp",
  "PageDown",
  "Enter",
  " ",
  "Escape",
]);

function classifyViewport(width: number): ViewportClass {
  if (width <= 390) return "ultra-narrow";
  if (width < 600) return "compact";
  if (width < 840) return "medium";
  return "expanded";
}

function detectElevatedZoom(vw: number): boolean {
  if (typeof window === "undefined") return false;

  const visualScale = window.visualViewport?.scale ?? 1;
  if (Number.isFinite(visualScale) && visualScale >= 1.75) {
    return true;
  }

  if (typeof document !== "undefined" && typeof window.getComputedStyle === "function") {
    const rootFontPx = Number.parseFloat(window.getComputedStyle(document.documentElement).fontSize);
    if (Number.isFinite(rootFontPx) && rootFontPx >= 24) {
      return true;
    }
  }

  // Desktop 200% page zoom heuristic: wide outer window with heavily shrunk layout viewport
  if (
    typeof window.outerWidth === "number" &&
    window.outerWidth >= 1024 &&
    vw > 0 &&
    vw <= window.outerWidth * 0.56
  ) {
    return true;
  }

  return false;
}

/**
 * Monitors input modality (`data-input-mode="keyboard" | "pointer"`),
 * coarse touch pointers, 200% zoom, narrow viewports, and landscape phone heights.
 */
export function mountTouchAndViewportHints(): () => void {
  if (typeof document === "undefined" || typeof window === "undefined") {
    return () => {};
  }

  const rootEl = document.documentElement;
  let rafId: number | null = null;
  let pointerQuery: MediaQueryList | null = null;

  const setInputMode = (mode: InputModality) => {
    if (rootEl.dataset.inputMode !== mode) {
      rootEl.dataset.inputMode = mode;
    }
  };

  if (!rootEl.dataset.inputMode) {
    rootEl.dataset.inputMode = "pointer";
  }

  const onKeyDown = (ev: KeyboardEvent) => {
    if (ev.metaKey || ev.ctrlKey || ev.altKey) return;
    if (KEYBOARD_NAV_KEYS.has(ev.key)) {
      setInputMode("keyboard");
    }
  };

  const onPointerDown = (ev: PointerEvent) => {
    // Ignore synthetic keyboard-dispatched events where pointerType is empty
    if (!ev.pointerType) return;
    setInputMode("pointer");
  };

  const onMouseDown = () => {
    setInputMode("pointer");
  };

  const onTouchStart = () => {
    setInputMode("pointer");
  };

  const syncViewportState = () => {
    rafId = null;
    const vw = window.innerWidth || rootEl.clientWidth || 1024;
    const vh = window.innerHeight || rootEl.clientHeight || 768;

    rootEl.dataset.viewportClass = classifyViewport(vw);
    rootEl.dataset.landscapeCompact = vh <= 500 && vw > vh ? "true" : "false";
    rootEl.dataset.zoomElevated = detectElevatedZoom(vw) ? "true" : "false";

    if (pointerQuery) {
      rootEl.dataset.pointerType = pointerQuery.matches ? "coarse" : "fine";
    } else if (typeof window.matchMedia === "function") {
      rootEl.dataset.pointerType = window.matchMedia("(pointer: coarse)").matches
        ? "coarse"
        : "fine";
    } else {
      rootEl.dataset.pointerType = "fine";
    }
  };

  const scheduleSync = () => {
    if (rafId !== null) return;
    if (typeof window.requestAnimationFrame === "function") {
      rafId = window.requestAnimationFrame(syncViewportState);
    } else {
      syncViewportState();
    }
  };

  window.addEventListener("keydown", onKeyDown, true);
  window.addEventListener("pointerdown", onPointerDown, { capture: true, passive: true });
  window.addEventListener("mousedown", onMouseDown, { capture: true, passive: true });
  window.addEventListener("touchstart", onTouchStart, { capture: true, passive: true });
  window.addEventListener("resize", scheduleSync, { passive: true });

  const vv = window.visualViewport;
  vv?.addEventListener("resize", scheduleSync);

  const onPointerQueryChange = () => scheduleSync();
  if (typeof window.matchMedia === "function") {
    pointerQuery = window.matchMedia("(pointer: coarse)");
    if (typeof pointerQuery.addEventListener === "function") {
      pointerQuery.addEventListener("change", onPointerQueryChange);
    } else if (typeof pointerQuery.addListener === "function") {
      pointerQuery.addListener(onPointerQueryChange);
    }
  }

  syncViewportState();

  return () => {
    if (rafId !== null && typeof window.cancelAnimationFrame === "function") {
      window.cancelAnimationFrame(rafId);
      rafId = null;
    }
    window.removeEventListener("keydown", onKeyDown, true);
    window.removeEventListener("pointerdown", onPointerDown, true);
    window.removeEventListener("mousedown", onMouseDown, true);
    window.removeEventListener("touchstart", onTouchStart, true);
    window.removeEventListener("resize", scheduleSync);
    vv?.removeEventListener("resize", scheduleSync);

    if (pointerQuery) {
      if (typeof pointerQuery.removeEventListener === "function") {
        pointerQuery.removeEventListener("change", onPointerQueryChange);
      } else if (typeof pointerQuery.removeListener === "function") {
        pointerQuery.removeListener(onPointerQueryChange);
      }
      pointerQuery = null;
    }
  };
}

/**
 * Convenience composite mounter wiring all public accessibility & responsive ergonomics helpers.
 */
export function mountAccessibilitySuite(root: ParentNode = document): () => void {
  const cleanups: Array<() => void> = [
    mountScreenReaderAnnouncer(),
    mountHorizontalScrollCues(root),
    mountSkipLinkFocusFix(root),
    mountTouchAndViewportHints(),
  ];

  return () => {
    for (const cleanup of cleanups) {
      cleanup();
    }
  };
}
