/**
 * Tonalis Press — Expressive Polygon Rotation & Continuous Shape Morphing
 * - Android 16 Expressive Loading Indicator:
 *   Bounded spring pulses + slow ambient drift + rhythmic shape morph + elastic breath.
 * - Hero Avatar / Logo calm rotation + interruptible hover morph + tap-to-cycle on touch devices.
 * - Bento Icon Tray & Release Badge restrained hover rotation + neighbor polygon morph + gentle scale pop.
 * - Topbar Brand Polygon subtle hover twist + morph
 */
import type { ExpressiveShape } from "../../shared/types";
import {
  SYMMETRIC_LOADER_SEQUENCE,
  getNeighborShape,
  getShapePoints,
  interpolateShapePoints,
  pointsToSvgPath,
} from "../../shared/shapes";
import { SPRING_PRESETS, SpringAnimator, globalScheduler } from "./spring";
import { triggerHaptic } from "./haptics";

const LOADER_SEQUENCE = SYMMETRIC_LOADER_SEQUENCE;

export function mountExpressiveLoaders(root: ParentNode = document): Array<() => void> {
  const cleanups: Array<() => void> = [];
  const loaders = root.querySelectorAll<HTMLElement>("[data-expressive-loader]");

  loaders.forEach((loaderEl) => {
    const svg = loaderEl.querySelector<SVGSVGElement>(".tp-loader-svg");
    const pathEl = loaderEl.querySelector<SVGPathElement>(".tp-loader-path");
    if (!svg || !pathEl) return;

    let shapeIdx = 0;
    let baseDriftDeg = 0;
    let pulseStepTarget = 0;
    let elapsedSinceSwitch = 0;
    let fromPoints = getShapePoints(LOADER_SEQUENCE[0]!);
    let toPoints = getShapePoints(LOADER_SEQUENCE[1]!);

    const preloaderHost = loaderEl.closest<HTMLElement>(".tp-page-preloader");
    if (preloaderHost) {
      preloaderHost.dataset.jsMorph = "true";
    }

    // Expressive Spatial Spring for shape morphing (gentle bounded overshoot, zero kink!)
    const morphSpring = new SpringAnimator({
      initial: 0,
      config: { stiffness: 420, dampingRatio: 0.66, restDelta: 0.001, restSpeed: 0.01 },
      onUpdate: (t) => {
        const clamped = Math.max(-0.08, Math.min(1.08, t));
        const blended = interpolateShapePoints(fromPoints, toPoints, clamped);
        pathEl.setAttribute("d", pointsToSvgPath(blended, 1));
      },
    });

    // Signature Android 16 pulsed rotational impulse matching Admin ExpressiveLoadingSpinner
    const pulseRotSpring = new SpringAnimator({
      initial: 0,
      config: { stiffness: 340, dampingRatio: 0.78, restDelta: 0.05, restSpeed: 0.1 },
    });

    // Subtle organic breathing scale pulse synchronized with morph
    const breathSpring = new SpringAnimator({
      initial: 1,
      config: SPRING_PRESETS.spatialFast,
    });

    const unsub = globalScheduler.subscribe((dt) => {
      if (globalScheduler.isReducedMotion()) {
        return;
      }
      if (preloaderHost && preloaderHost.dataset.state === "hidden") {
        unsub();
        morphSpring.stop();
        pulseRotSpring.stop();
        breathSpring.stop();
        return;
      }
      baseDriftDeg = (baseDriftDeg + dt * 30) % 360;
      const totalAngle = (baseDriftDeg + pulseRotSpring.position) % 360;
      const scale = breathSpring.position;
      svg.style.transform = `rotate(${totalAngle.toFixed(2)}deg) scale(${scale.toFixed(4)})`;

      elapsedSinceSwitch += dt;
      if (elapsedSinceSwitch >= 0.9) {
        elapsedSinceSwitch -= 0.9;
        const currentBlended = interpolateShapePoints(
          fromPoints,
          toPoints,
          Math.max(0, Math.min(1, morphSpring.position)),
        );
        shapeIdx = (shapeIdx + 1) % LOADER_SEQUENCE.length;
        fromPoints = currentBlended;
        toPoints = getShapePoints(LOADER_SEQUENCE[shapeIdx]!);

        morphSpring.position = 0;
        morphSpring.velocity = 0.6;
        morphSpring.setTarget(1);

        pulseStepTarget += 68;
        pulseRotSpring.setTarget(pulseStepTarget);

        // Quick joyful elastic breath pop
        breathSpring.setTarget(1, 0.55);
      }
    });

    cleanups.push(() => {
      unsub();
      morphSpring.stop();
      pulseRotSpring.stop();
      breathSpring.stop();
    });
  });

  return cleanups;
}

export function mountHeroPolygons(root: ParentNode = document): Array<() => void> {
  const cleanups: Array<() => void> = [];
  const hosts = root.querySelectorAll<HTMLElement>("[data-hero-polygon-host]");

  hosts.forEach((host) => {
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
    const speedSpring = new SpringAnimator({
      initial: 6.5, // ultra-calm ambient rotation (deg/sec)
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
        const blended = interpolateShapePoints(fromPoints, toPoints, Math.max(-0.08, Math.min(1.08, t)));
        pathEl.setAttribute("d", pointsToSvgPath(blended, 1));
      },
    });

    const unsub = globalScheduler.subscribe((dt) => {
      if (globalScheduler.isReducedMotion()) return;
      angleDeg = (angleDeg + speedSpring.position * dt) % 360;
      svg.style.transform = `rotate(${angleDeg.toFixed(2)}deg) scale(${scaleSpring.position.toFixed(4)})`;
    });

    const onEnter = () => {
      speedSpring.setTarget(14);
      scaleSpring.setTarget(1.075);
      morphSpring.setTarget(1);
    };
    const onLeave = () => {
      speedSpring.setTarget(6.5);
      scaleSpring.setTarget(1);
      morphSpring.setTarget(0);
    };
    // Playful tap-to-cycle strictly through 4-fold symmetric shapes (zero lopsided wobble!)
    const onClick = () => {
      triggerHaptic("tap");
      const snapshot = interpolateShapePoints(
        fromPoints,
        toPoints,
        Math.max(0, Math.min(1, morphSpring.position)),
      );
      baseIdx = (baseIdx + 1) % heroCycle.length;
      fromPoints = snapshot;
      toPoints = getShapePoints(heroCycle[baseIdx]!);
      morphSpring.position = 0;
      morphSpring.setTarget(1);
      speedSpring.setTarget(9);
      scaleSpring.setTarget(1.04, 1.4);
    };

    host.style.cursor = "pointer";
    host.addEventListener("pointerenter", onEnter);
    host.addEventListener("pointerleave", onLeave);
    host.addEventListener("click", onClick);

    cleanups.push(() => {
      unsub();
      speedSpring.stop();
      scaleSpring.stop();
      morphSpring.stop();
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
        const scale = 1 + Math.min(0.14, Math.abs(deg) * 0.0062);
        svg.style.transform = `rotate(${deg.toFixed(2)}deg) scale(${scale.toFixed(4)})`;
      },
    });

    const morphSpring = new SpringAnimator({
      initial: 0,
      config: { stiffness: 340, dampingRatio: 0.64, restDelta: 0.001, restSpeed: 0.01 },
      onUpdate: (t) => {
        const blended = interpolateShapePoints(basePoints, targetPoints, Math.max(-0.08, Math.min(1.08, t)));
        pathEl.setAttribute("d", pointsToSvgPath(blended, 1));
      },
    });

    const isLabShapeCard = tray.classList.contains("tp-lab-shape-card");
    let enterLagTimer: number | null = null;
    let isHovered = false;
    let isFocused = false;
    let isPressed = false;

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
      triggerHaptic("tap");
      // Joyful continuous elastic spin & morph toggle on tap (works smoothly on mobile & desktop!)
      const nextTarget = morphSpring.target > 0.5 ? 0 : 1;
      rotateSpring.setTarget(nextTarget > 0.5 ? 20 : 0, 420);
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
