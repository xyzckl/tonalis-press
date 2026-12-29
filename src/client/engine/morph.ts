/**
 * Tonalis Press — Expressive Polygon Rotation & Continuous Shape Morphing
 * - Android 16 Expressive Loading Indicator:
 *   Viewport-gated, reduced-motion-safe pulsed rotation + bounded ambient drift + rhythmic shape morph
 * - Hero Avatar / Logo:
 *   Viewport-gated calm rotation (<= 45 deg/s), modulo-360 bounded angles, capped tap impulses
 * - Bento Icon Tray & Release Badge:
 *   Discrete event-driven hover/focus/press morph coordination with zero background loop subscriptions
 */
import type { ExpressiveShape } from "../../shared/types";
import {
  SYMMETRIC_LOADER_SEQUENCE,
  getNeighborShape,
  getShapePoints,
  interpolateShapePoints,
  pointsToSvgPath,
} from "../../shared/shapes";
import { SPRING_PRESETS, SpringAnimator, globalScheduler, wrapAngleDeg } from "./spring";
import { observeViewportLoop } from "./lifecycle";
import { triggerHaptic } from "./haptics";

const LOADER_SEQUENCE = SYMMETRIC_LOADER_SEQUENCE;
const LOADER_DRIFT_DEG_PER_SEC = 28;
const LOADER_PULSE_STEP_DEG = 64;
const MIN_MORPH_INTERVAL_SEC = 0.9;
const MAX_BREATH_IMPULSE = 0.45;

const HERO_IDLE_SPEED_DEG_PER_SEC = 6.5;
const HERO_HOVER_SPEED_DEG_PER_SEC = 14;
const HERO_MAX_SPEED_DEG_PER_SEC = 40;
const HERO_TAP_SCALE_IMPULSE = 1.1;
const MIN_HERO_TAP_INTERVAL_MS = 220;

export function mountExpressiveLoaders(root: ParentNode = document): Array<() => void> {
  const cleanups: Array<() => void> = [];
  const loaders = root.querySelectorAll<HTMLElement>("[data-expressive-loader]");

  loaders.forEach((loaderEl, idx) => {
    const svg = loaderEl.querySelector<SVGSVGElement>(".tp-loader-svg");
    const pathEl = loaderEl.querySelector<SVGPathElement>(".tp-loader-path");
    if (!svg || !pathEl) return;

    const preloaderHost = loaderEl.closest<HTMLElement>(".tp-page-preloader");
    if (preloaderHost) {
      preloaderHost.dataset.jsMorph = "true";
      if (preloaderHost.dataset.state === "hidden") return;
    }

    let shapeIdx = 0;
    let baseDriftDeg = 0;
    let elapsedSinceSwitch = 0;
    let unsubFrame: (() => void) | null = null;
    let fromPoints = getShapePoints(LOADER_SEQUENCE[0]!);
    let toPoints = getShapePoints(LOADER_SEQUENCE[1]!);

    const morphSpring = new SpringAnimator({
      initial: 0,
      config: { stiffness: 420, dampingRatio: 0.66, restDelta: 0.001, restSpeed: 0.01 },
      onUpdate: (t) => {
        const clamped = Math.max(-0.08, Math.min(1.08, t));
        const blended = interpolateShapePoints(fromPoints, toPoints, clamped);
        pathEl.setAttribute("d", pointsToSvgPath(blended, 1));
      },
    });

    const pulseRotSpring = new SpringAnimator({
      initial: 0,
      config: { stiffness: 340, dampingRatio: 0.78, restDelta: 0.05, restSpeed: 0.1 },
    });

    const breathSpring = new SpringAnimator({
      initial: 1,
      config: SPRING_PRESETS.spatialFast,
    });

    const stopAll = () => {
      if (unsubFrame) {
        unsubFrame();
        unsubFrame = null;
      }
      morphSpring.stop();
      pulseRotSpring.stop();
      breathSpring.stop();
      elapsedSinceSwitch = 0;
    };

    const renderStaticShape = () => {
      stopAll();
      shapeIdx = 0;
      baseDriftDeg = 0;
      fromPoints = getShapePoints(LOADER_SEQUENCE[0]!);
      toPoints = getShapePoints(LOADER_SEQUENCE[1]!);
      morphSpring.setImmediate(0);
      pulseRotSpring.setImmediate(0);
      breathSpring.setImmediate(1);
      pathEl.setAttribute("d", pointsToSvgPath(fromPoints, 1));
      svg.style.transform = "";
    };

    const triggerMorphStep = () => {
      const currentBlended = interpolateShapePoints(
        fromPoints,
        toPoints,
        Math.max(0, Math.min(1, morphSpring.position)),
      );
      shapeIdx = (shapeIdx + 1) % LOADER_SEQUENCE.length;
      fromPoints = currentBlended;
      toPoints = getShapePoints(LOADER_SEQUENCE[shapeIdx]!);

      morphSpring.position = 0;
      morphSpring.velocity = 0.5;
      morphSpring.setTarget(1);

      // Re-anchor pulse angle modulo 360 so position/target never grow unboundedly over hours
      const wrappedPulsePos = wrapAngleDeg(pulseRotSpring.position);
      pulseRotSpring.position = wrappedPulsePos;
      pulseRotSpring.target = wrappedPulsePos;
      pulseRotSpring.setTarget(wrappedPulsePos + LOADER_PULSE_STEP_DEG);

      breathSpring.velocity = 0;
      breathSpring.setTarget(1, MAX_BREATH_IMPULSE);
    };

    const tick = (dt: number) => {
      if (preloaderHost && preloaderHost.dataset.state === "hidden") {
        loopController.destroy();
        return;
      }

      baseDriftDeg = wrapAngleDeg(baseDriftDeg + dt * LOADER_DRIFT_DEG_PER_SEC);
      const totalAngle = wrapAngleDeg(baseDriftDeg + pulseRotSpring.position);
      const scale = Math.max(0.88, Math.min(1.12, breathSpring.position));
      svg.style.transform = `rotate(${totalAngle.toFixed(2)}deg) scale(${scale.toFixed(4)})`;

      elapsedSinceSwitch += dt;
      if (elapsedSinceSwitch >= MIN_MORPH_INTERVAL_SEC) {
        elapsedSinceSwitch = 0;
        triggerMorphStep();
      }
    };

    const loopController = observeViewportLoop(
      loaderEl,
      {
        onStart: () => {
          if (preloaderHost && preloaderHost.dataset.state === "hidden") {
            loopController.destroy();
            return;
          }
          if (unsubFrame || globalScheduler.isReducedMotion()) return;
          elapsedSinceSwitch = 0;
          unsubFrame = globalScheduler.subscribe(tick);
        },
        onPause: () => {
          stopAll();
        },
        onReducedMotion: () => {
          renderStaticShape();
        },
        onReplay: () => {
          renderStaticShape();
          if (!globalScheduler.isReducedMotion()) {
            triggerMorphStep();
          }
        },
      },
      {
        id: `tp-loader-${idx}-${loaderEl.id || "auto"}`,
        registerManaged: !preloaderHost,
      },
    );

    cleanups.push(() => {
      loopController.destroy();
      stopAll();
    });
  });

  return cleanups;
}

export function mountHeroPolygons(root: ParentNode = document): Array<() => void> {
  const cleanups: Array<() => void> = [];
  const hosts = root.querySelectorAll<HTMLElement>("[data-hero-polygon-host]");

  hosts.forEach((host, idx) => {
    const svg = host.querySelector<SVGSVGElement>(".tp-poly-svg");
    const pathEl = host.querySelector<SVGPathElement>(".tp-poly-path");
    if (!svg || !pathEl) return;

    const initialShape = (host.dataset.polyShape as ExpressiveShape) || "cookie-8";
    const heroCycle: ExpressiveShape[] = SYMMETRIC_LOADER_SEQUENCE.includes(initialShape)
      ? [...SYMMETRIC_LOADER_SEQUENCE]
      : [initialShape, ...SYMMETRIC_LOADER_SEQUENCE];
    let baseIdx = Math.max(0, heroCycle.indexOf(initialShape));
    let fromPoints = getShapePoints(heroCycle[baseIdx]!);
    let toPoints = getShapePoints(getNeighborShape(heroCycle[baseIdx]!));

    let angleDeg = 0;
    let isHovered = false;
    let lastTapMs = 0;
    let unsubFrame: (() => void) | null = null;

    const speedSpring = new SpringAnimator({
      initial: HERO_IDLE_SPEED_DEG_PER_SEC,
      config: SPRING_PRESETS.spatialSlow,
    });

    const scaleSpring = new SpringAnimator({
      initial: 1,
      config: SPRING_PRESETS.spatialFast,
    });

    const morphSpring = new SpringAnimator({
      initial: 0,
      config: { stiffness: 360, dampingRatio: 0.64, restDelta: 0.001, restSpeed: 0.01 },
      onUpdate: (t) => {
        const blended = interpolateShapePoints(
          fromPoints,
          toPoints,
          Math.max(-0.08, Math.min(1.08, t)),
        );
        pathEl.setAttribute("d", pointsToSvgPath(blended, 1));
      },
    });

    const stopAll = () => {
      if (unsubFrame) {
        unsubFrame();
        unsubFrame = null;
      }
      speedSpring.stop();
      scaleSpring.stop();
      morphSpring.stop();
    };

    const renderStatic = () => {
      stopAll();
      angleDeg = 0;
      const pts = getShapePoints(heroCycle[baseIdx]!);
      fromPoints = pts;
      toPoints = getShapePoints(getNeighborShape(heroCycle[baseIdx]!));
      speedSpring.setImmediate(HERO_IDLE_SPEED_DEG_PER_SEC);
      scaleSpring.setImmediate(1);
      morphSpring.setImmediate(0);
      pathEl.setAttribute("d", pointsToSvgPath(pts, 1));
      svg.style.transform = "";
    };

    const tick = (dt: number) => {
      const clampedSpeed = Math.max(
        -HERO_MAX_SPEED_DEG_PER_SEC,
        Math.min(HERO_MAX_SPEED_DEG_PER_SEC, speedSpring.position),
      );
      angleDeg = wrapAngleDeg(angleDeg + clampedSpeed * dt);
      const boundedScale = Math.max(0.9, Math.min(1.16, scaleSpring.position));
      svg.style.transform = `rotate(${angleDeg.toFixed(2)}deg) scale(${boundedScale.toFixed(4)})`;
    };

    const loopController = observeViewportLoop(
      host,
      {
        onStart: () => {
          if (unsubFrame || globalScheduler.isReducedMotion()) return;
          speedSpring.setTarget(
            isHovered ? HERO_HOVER_SPEED_DEG_PER_SEC : HERO_IDLE_SPEED_DEG_PER_SEC,
          );
          unsubFrame = globalScheduler.subscribe(tick);
        },
        onPause: () => {
          stopAll();
        },
        onReducedMotion: () => {
          renderStatic();
        },
        onReplay: () => {
          angleDeg = 0;
          speedSpring.setImmediate(HERO_IDLE_SPEED_DEG_PER_SEC);
          scaleSpring.setImmediate(1);
          const nextIdx = (baseIdx + 1) % heroCycle.length;
          baseIdx = nextIdx;
          const nextPts = getShapePoints(heroCycle[baseIdx]!);
          if (globalScheduler.isReducedMotion()) {
            fromPoints = nextPts;
            toPoints = getShapePoints(getNeighborShape(heroCycle[baseIdx]!));
            pathEl.setAttribute("d", pointsToSvgPath(nextPts, 1));
            svg.style.transform = "";
          } else {
            toPoints = nextPts;
            morphSpring.position = 0;
            morphSpring.velocity = 0;
            morphSpring.setTarget(1);
            scaleSpring.setTarget(1.03, 0.8);
          }
        },
      },
      {
        id: `tp-hero-poly-${idx}-${host.id || "auto"}`,
        registerManaged: true,
      },
    );

    const onEnter = () => {
      isHovered = true;
      if (!loopController.isActive() || globalScheduler.isReducedMotion()) return;
      speedSpring.setTarget(HERO_HOVER_SPEED_DEG_PER_SEC);
      scaleSpring.setTarget(1.075);
      morphSpring.setTarget(1);
    };

    const onLeave = () => {
      isHovered = false;
      if (!loopController.isActive() || globalScheduler.isReducedMotion()) return;
      speedSpring.setTarget(HERO_IDLE_SPEED_DEG_PER_SEC);
      scaleSpring.setTarget(1);
      morphSpring.setTarget(0);
    };

    const onClick = () => {
      const now = typeof performance !== "undefined" ? performance.now() : Date.now();
      if (now - lastTapMs < MIN_HERO_TAP_INTERVAL_MS) return;
      lastTapMs = now;

      triggerHaptic("tap");
      const snapshot = interpolateShapePoints(
        fromPoints,
        toPoints,
        Math.max(0, Math.min(1, morphSpring.position)),
      );
      baseIdx = (baseIdx + 1) % heroCycle.length;
      const nextPts = getShapePoints(heroCycle[baseIdx]!);

      if (globalScheduler.isReducedMotion() || !loopController.isActive()) {
        fromPoints = nextPts;
        toPoints = getShapePoints(getNeighborShape(heroCycle[baseIdx]!));
        morphSpring.setImmediate(0);
        pathEl.setAttribute("d", pointsToSvgPath(nextPts, 1));
        return;
      }

      fromPoints = snapshot;
      toPoints = nextPts;
      morphSpring.position = 0;
      morphSpring.velocity = 0;
      morphSpring.setTarget(1);
      speedSpring.setTarget(
        isHovered ? HERO_HOVER_SPEED_DEG_PER_SEC : HERO_IDLE_SPEED_DEG_PER_SEC,
      );
      scaleSpring.velocity = Math.max(-2, Math.min(2, scaleSpring.velocity));
      scaleSpring.setTarget(1.04, HERO_TAP_SCALE_IMPULSE);
    };

    host.style.cursor = "pointer";
    host.addEventListener("pointerenter", onEnter);
    host.addEventListener("pointerleave", onLeave);
    host.addEventListener("click", onClick);

    cleanups.push(() => {
      loopController.destroy();
      stopAll();
      host.removeEventListener("pointerenter", onEnter);
      host.removeEventListener("pointerleave", onLeave);
      host.removeEventListener("click", onClick);
    });
  });

  return cleanups;
}

export function mountIconTrays(root: ParentNode = document): Array<() => void> {
  const cleanups: Array<() => void> = [];
  const trays = root.querySelectorAll<HTMLElement>("[data-icon-tray]");

  trays.forEach((tray) => {
    const svg = tray.querySelector<SVGSVGElement>(".tp-poly-svg");
    const pathEl = tray.querySelector<SVGPathElement>(".tp-poly-path");
    if (!svg || !pathEl) return;

    const baseShape = (tray.dataset.polyShape as ExpressiveShape) || "cookie-8";
    const targetShape = (tray.dataset.morphTarget as ExpressiveShape) || getNeighborShape(baseShape);
    const basePoints = getShapePoints(baseShape);
    const targetPoints = getShapePoints(targetShape);

    const cardHost =
      tray.closest<HTMLElement>("[data-bento-card], .tp-card--release, .tp-brand") ?? tray;

    const rotateSpring = new SpringAnimator({
      initial: 0,
      config: { stiffness: 320, dampingRatio: 0.58, restDelta: 0.01, restSpeed: 0.05 },
      onUpdate: (deg) => {
        const clampedDeg = Math.max(-45, Math.min(45, deg));
        const scale = 1 + Math.min(0.14, Math.abs(clampedDeg) * 0.0062);
        svg.style.transform = `rotate(${clampedDeg.toFixed(2)}deg) scale(${scale.toFixed(4)})`;
      },
    });

    const morphSpring = new SpringAnimator({
      initial: 0,
      config: { stiffness: 340, dampingRatio: 0.64, restDelta: 0.001, restSpeed: 0.01 },
      onUpdate: (t) => {
        const blended = interpolateShapePoints(
          basePoints,
          targetPoints,
          Math.max(-0.08, Math.min(1.08, t)),
        );
        pathEl.setAttribute("d", pointsToSvgPath(blended, 1));
      },
    });

    const isLabShapeCard = tray.classList.contains("tp-lab-shape-card");
    let enterLagTimer: number | null = null;
    let isHovered = false;
    let isFocused = false;
    let isPressed = false;
    let lastLabTapMs = 0;

    const clearEnterLag = () => {
      if (enterLagTimer !== null) {
        window.clearTimeout(enterLagTimer);
        enterLagTimer = null;
      }
    };

    const syncTray = (withEntranceLag: boolean) => {
      if (isPressed) {
        clearEnterLag();
        rotateSpring.setTarget(8);
        morphSpring.setTarget(0.65);
      } else if (isHovered || isFocused) {
        const run = () => {
          if (!isHovered && !isFocused) return;
          rotateSpring.setTarget(14);
          morphSpring.setTarget(1);
        };
        if (withEntranceLag) {
          clearEnterLag();
          enterLagTimer = window.setTimeout(run, 36);
        } else {
          run();
        }
      } else {
        clearEnterLag();
        rotateSpring.setTarget(0);
        morphSpring.setTarget(0);
      }
    };

    const onEnter = (ev: PointerEvent) => {
      if (ev.pointerType === "touch") return;
      isHovered = true;
      syncTray(true);
    };
    const onLeave = () => {
      isHovered = false;
      isPressed = false;
      syncTray(false);
    };
    const onDown = (ev: PointerEvent) => {
      if (ev.pointerType === "mouse" && ev.button !== 0) return;
      isPressed = true;
      syncTray(false);
    };
    const onUp = () => {
      if (!isPressed) return;
      isPressed = false;
      syncTray(false);
    };
    const onFocusIn = () => {
      isFocused = true;
      syncTray(false);
    };
    const onFocusOut = () => {
      isFocused = false;
      syncTray(false);
    };
    const onLabTap = () => {
      if (!isLabShapeCard) return;
      const now = typeof performance !== "undefined" ? performance.now() : Date.now();
      if (now - lastLabTapMs < 180) return;
      lastLabTapMs = now;
      triggerHaptic("tap");
      const nextTarget = morphSpring.target > 0.5 ? 0 : 1;
      rotateSpring.velocity = Math.max(-180, Math.min(180, rotateSpring.velocity));
      rotateSpring.setTarget(nextTarget > 0.5 ? 20 : 0, 260);
      morphSpring.setTarget(nextTarget);
    };

    cardHost.addEventListener("pointerenter", onEnter, { passive: true });
    cardHost.addEventListener("pointerleave", onLeave, { passive: true });
    cardHost.addEventListener("pointerdown", onDown, { passive: true });
    cardHost.addEventListener("pointerup", onUp, { passive: true });
    cardHost.addEventListener("pointercancel", onUp, { passive: true });
    cardHost.addEventListener("focusin", onFocusIn);
    cardHost.addEventListener("focusout", onFocusOut);
    if (isLabShapeCard) {
      cardHost.addEventListener("click", onLabTap);
    }

    cleanups.push(() => {
      clearEnterLag();
      rotateSpring.stop();
      morphSpring.stop();
      cardHost.removeEventListener("pointerenter", onEnter);
      cardHost.removeEventListener("pointerleave", onLeave);
      cardHost.removeEventListener("pointerdown", onDown);
      cardHost.removeEventListener("pointerup", onUp);
      cardHost.removeEventListener("pointercancel", onUp);
      cardHost.removeEventListener("focusin", onFocusIn);
      cardHost.removeEventListener("focusout", onFocusOut);
      if (isLabShapeCard) {
        cardHost.removeEventListener("click", onLabTap);
      }
    });
  });

  return cleanups;
}
