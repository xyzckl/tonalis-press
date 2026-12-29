/**
 * Tonalis Press — Viewport-Aware Animation Lifecycle & Layout Read Cache
 * - Guarantees looping animations ONLY run while visible in viewport
 * - Immediately pauses & unsubscribes offscreen loops and updates scheduler telemetry
 * - Strictly honors live prefers-reduced-motion changes (zero RAF when reduced motion is active)
 * - Central managed loop registry for Component Museum Pause / Resume / Replay controls
 * - ResizeObserver-backed LayoutReadCache eliminates per-frame layout thrashing
 */
import { FrameScheduler, globalScheduler } from "./spring";

export type LoopPauseReason =
  | "offscreen"
  | "reduced_motion"
  | "manual"
  | "destroyed"
  | "hidden";

export interface ViewportLoopCallbacks {
  onStart: () => void;
  onPause: (reason: LoopPauseReason) => void;
  onReducedMotion?: () => void;
  onReplay?: () => void;
}

export interface ViewportLoopOptions {
  id?: string;
  rootMargin?: string;
  threshold?: number | number[];
  scheduler?: FrameScheduler;
  registerManaged?: boolean;
}

export interface ManagedLoopController {
  readonly id: string;
  isActive(): boolean;
  isInViewport(): boolean;
  isManuallyPaused(): boolean;
  pause(reason?: LoopPauseReason): void;
  resume(): void;
  replay(): void;
  destroy(): void;
}

const managedAnimations = new Map<string, ManagedLoopController>();
const managedListeners = new Set<() => void>();
let museumLoopsPaused = false;
let autoLoopIdSeq = 0;

function notifyManagedListeners(): void {
  for (const listener of Array.from(managedListeners)) {
    listener();
  }
}

export function onManagedAnimationsChange(listener: () => void): () => void {
  managedListeners.add(listener);
  return () => {
    managedListeners.delete(listener);
  };
}

export function registerManagedAnimation(
  id: string,
  controller: ManagedLoopController,
): () => void {
  const existing = managedAnimations.get(id);
  if (existing && existing !== controller) {
    existing.destroy();
  }
  managedAnimations.set(id, controller);
  if (museumLoopsPaused) {
    controller.pause("manual");
  }
  notifyManagedListeners();
  return () => {
    if (managedAnimations.get(id) === controller) {
      managedAnimations.delete(id);
      notifyManagedListeners();
    }
  };
}

export function getManagedAnimations(): ManagedLoopController[] {
  return Array.from(managedAnimations.values());
}

export function isMuseumLoopsPaused(): boolean {
  return museumLoopsPaused;
}

export function setAllMuseumLoopsPaused(paused: boolean): void {
  museumLoopsPaused = paused;
  if (paused) {
    globalScheduler.setLastPauseReason("manual");
  }
  for (const controller of Array.from(managedAnimations.values())) {
    if (paused) {
      controller.pause("manual");
    } else {
      controller.resume();
    }
  }
  notifyManagedListeners();
}

export function replayAllMuseumLoops(): void {
  museumLoopsPaused = false;
  for (const controller of Array.from(managedAnimations.values())) {
    controller.replay();
  }
  notifyManagedListeners();
}

/**
 * Observes an element's viewport visibility and reduced-motion preference to safely gate
 * looping animations. Offscreen elements immediately pause & report telemetry.
 */
export function observeViewportLoop(
  element: Element,
  callbacks: ViewportLoopCallbacks,
  options: ViewportLoopOptions = {},
): ManagedLoopController {
  const scheduler = options.scheduler ?? globalScheduler;
  const id = options.id ?? `tp-loop-${++autoLoopIdSeq}`;
  const registerManaged = options.registerManaged ?? true;

  let destroyed = false;
  let active = false;
  let inViewport = false;
  let hasObservedVisibility = false;
  let manuallyPaused = registerManaged && museumLoopsPaused;
  let countedOffscreen = false;
  let observer: IntersectionObserver | null = null;
  let unregManaged: (() => void) | null = null;

  const setOffscreenCounted = (next: boolean) => {
    if (countedOffscreen === next) return;
    countedOffscreen = next;
    scheduler.reportOffscreenPaused(next ? 1 : -1);
  };

  const pauseInternal = (reason: LoopPauseReason) => {
    if (!active) return;
    active = false;
    callbacks.onPause(reason);
  };

  const syncState = (pauseReason: LoopPauseReason = "offscreen") => {
    if (destroyed) return;

    if (scheduler.isReducedMotion()) {
      setOffscreenCounted(false);
      pauseInternal("reduced_motion");
      callbacks.onReducedMotion?.();
      return;
    }

    if (manuallyPaused) {
      setOffscreenCounted(false);
      pauseInternal("manual");
      return;
    }

    if (!hasObservedVisibility) {
      return;
    }

    if (inViewport) {
      setOffscreenCounted(false);
      if (!active) {
        active = true;
        callbacks.onStart();
      }
    } else {
      pauseInternal(pauseReason);
      setOffscreenCounted(true);
    }
  };

  const unsubReduced = scheduler.onReducedMotionChange((reduced) => {
    if (destroyed) return;
    if (reduced) {
      setOffscreenCounted(false);
      pauseInternal("reduced_motion");
      callbacks.onReducedMotion?.();
    } else {
      syncState("offscreen");
    }
    notifyManagedListeners();
  });

  if (typeof IntersectionObserver !== "undefined") {
    observer = new IntersectionObserver(
      (entries) => {
        if (destroyed) return;
        const latest = entries[entries.length - 1];
        if (!latest) return;
        hasObservedVisibility = true;
        inViewport = latest.isIntersecting;
        syncState("offscreen");
        notifyManagedListeners();
      },
      {
        rootMargin: options.rootMargin ?? "48px 0px",
        threshold: options.threshold ?? 0,
      },
    );
    observer.observe(element);
  } else {
    hasObservedVisibility = true;
    inViewport = true;
  }

  // Handle initial reduced-motion state immediately without waiting for IO callback
  if (scheduler.isReducedMotion()) {
    callbacks.onReducedMotion?.();
  } else if (hasObservedVisibility) {
    syncState("offscreen");
  }

  const controller: ManagedLoopController = {
    id,
    isActive: () => active,
    isInViewport: () => inViewport,
    isManuallyPaused: () => manuallyPaused,
    pause: (reason: LoopPauseReason = "manual") => {
      if (destroyed) return;
      if (reason === "manual") {
        manuallyPaused = true;
        setOffscreenCounted(false);
        scheduler.setLastPauseReason("manual");
      }
      pauseInternal(reason);
      notifyManagedListeners();
    },
    resume: () => {
      if (destroyed) return;
      manuallyPaused = false;
      syncState("offscreen");
      notifyManagedListeners();
    },
    replay: () => {
      if (destroyed) return;
      manuallyPaused = false;
      if (scheduler.isReducedMotion()) {
        callbacks.onReducedMotion?.();
        callbacks.onReplay?.();
        notifyManagedListeners();
        return;
      }
      if (active) {
        pauseInternal("manual");
      }
      callbacks.onReplay?.();
      syncState("offscreen");
      notifyManagedListeners();
    },
    destroy: () => {
      if (destroyed) return;
      destroyed = true;
      observer?.disconnect();
      observer = null;
      unsubReduced();
      setOffscreenCounted(false);
      pauseInternal("destroyed");
      unregManaged?.();
      unregManaged = null;
    },
  };

  if (registerManaged) {
    unregManaged = registerManagedAnimation(id, controller);
  }

  return controller;
}

export interface ElementSizeMetrics {
  width: number;
  height: number;
}

export interface ElementOffsetMetrics {
  offsetLeft: number;
  offsetTop: number;
  offsetWidth: number;
  offsetHeight: number;
}

/**
 * Batched layout measurement cache backed by ResizeObserver + viewport resize invalidation.
 * Prevents per-frame getBoundingClientRect / offsetWidth layout thrashing during animations.
 */
export class LayoutReadCache {
  private sizeCache = new WeakMap<Element, ElementSizeMetrics>();
  private rectCache = new WeakMap<Element, DOMRectReadOnly>();
  private offsetCache = new WeakMap<HTMLElement, ElementOffsetMetrics>();
  private observed = new Set<Element>();
  private resizeObserver: ResizeObserver | null = null;
  private onWindowResize: (() => void) | null = null;

  constructor() {
    if (typeof ResizeObserver !== "undefined") {
      this.resizeObserver = new ResizeObserver((entries) => {
        for (const entry of entries) {
          const target = entry.target;
          const borderBox = entry.borderBoxSize?.[0];
          const width = borderBox ? borderBox.inlineSize : entry.contentRect.width;
          const height = borderBox ? borderBox.blockSize : entry.contentRect.height;
          this.sizeCache.set(target, { width, height });
          this.rectCache.delete(target);
          if (target instanceof HTMLElement) {
            this.offsetCache.delete(target);
          }
        }
      });
    }

    if (typeof window !== "undefined") {
      this.onWindowResize = () => {
        this.invalidate();
      };
      window.addEventListener("resize", this.onWindowResize, { passive: true });
    }
  }

  observe(element: Element): () => void {
    if (!this.observed.has(element)) {
      this.observed.add(element);
      this.resizeObserver?.observe(element);
    }
    return () => {
      this.observed.delete(element);
      this.resizeObserver?.unobserve(element);
      this.sizeCache.delete(element);
      this.rectCache.delete(element);
      if (element instanceof HTMLElement) {
        this.offsetCache.delete(element);
      }
    };
  }

  getSize(element: Element): ElementSizeMetrics {
    const cached = this.sizeCache.get(element);
    if (cached) return cached;
    const rect = element.getBoundingClientRect();
    const measured: ElementSizeMetrics = { width: rect.width, height: rect.height };
    this.sizeCache.set(element, measured);
    this.rectCache.set(element, rect);
    return measured;
  }

  getRect(element: Element): DOMRectReadOnly {
    const cached = this.rectCache.get(element);
    if (cached) return cached;
    const rect = element.getBoundingClientRect();
    this.rectCache.set(element, rect);
    this.sizeCache.set(element, { width: rect.width, height: rect.height });
    return rect;
  }

  getOffsetMetrics(element: HTMLElement): ElementOffsetMetrics {
    const cached = this.offsetCache.get(element);
    if (cached) return cached;
    const metrics: ElementOffsetMetrics = {
      offsetLeft: element.offsetLeft,
      offsetTop: element.offsetTop,
      offsetWidth: element.offsetWidth,
      offsetHeight: element.offsetHeight,
    };
    this.offsetCache.set(element, metrics);
    return metrics;
  }

  invalidate(element?: Element): void {
    if (element) {
      this.sizeCache.delete(element);
      this.rectCache.delete(element);
      if (element instanceof HTMLElement) {
        this.offsetCache.delete(element);
      }
      return;
    }
    this.sizeCache = new WeakMap<Element, ElementSizeMetrics>();
    this.rectCache = new WeakMap<Element, DOMRectReadOnly>();
    this.offsetCache = new WeakMap<HTMLElement, ElementOffsetMetrics>();
  }

  destroy(): void {
    this.resizeObserver?.disconnect();
    this.resizeObserver = null;
    this.observed.clear();
    if (typeof window !== "undefined" && this.onWindowResize) {
      window.removeEventListener("resize", this.onWindowResize);
      this.onWindowResize = null;
    }
    this.invalidate();
  }
}

export const globalLayoutCache = new LayoutReadCache();
