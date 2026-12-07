/**
 * Tonalis Press — Expressive Polygon Rotation & Continuous Shape Morphing
 * - Android 16 Expressive Loading Indicator:
 *   Signature pulsed spring angular kicks + continuous organic drift + rhythmic shape morph + elastic breath!
 * - Hero Avatar / Logo ambient slow rotation + interruptible hover speedup/morph + tap-to-cycle on touch devices!
 * - Bento Icon Tray & Release Badge hover micro-rotation (16 deg) + neighbor polygon morph + gentle scale pop
 * - Topbar Brand Polygon subtle hover twist + morph
 */
import type { ExpressiveShape } from "../../shared/types";
import {
  EXPRESSIVE_SHAPES,
  getNeighborShape,
  getShapePoints,
  interpolateShapePoints,
  pointsToSvgPath,
} from "../../shared/shapes";
import { SPRING_PRESETS, SpringAnimator, globalScheduler } from "./spring";
import { triggerHaptic } from "./haptics";

const LOADER_SEQUENCE: ExpressiveShape[] = [
  "soft-burst",
  "cookie-8",
  "cookie-12",
  "rounded-diamond",
  "arch",
  "squircle",
];

export function mountExpressiveLoaders(root: ParentNode = document): Array<() => void> {
  const cleanups: Array<() => void> = [];
  const loaders = root.querySelectorAll<HTMLElement>("[data-expressive-loader]");

  loaders.forEach((loaderEl) => {
    const svg = loaderEl.querySelector<SVGSVGElement>(".tp-loader-svg");
    const pathEl = loaderEl.querySelector<SVGPathElement>(".tp-loader-path");
    if (!svg || !pathEl) return;

    let shapeIdx = 0;
    let baseDriftDeg = 0;
    let stepAngleTarget = 0;
    let elapsedSinceSwitch = 0;
    let fromPoints = getShapePoints(LOADER_SEQUENCE[0]!);
    let toPoints = getShapePoints(LOADER_SEQUENCE[1]!);

    // Expressive Spatial Spring for shape morphing (slight elastic overshoot!)
    const morphSpring = new SpringAnimator({
      initial: 0,
      config: { stiffness: 520, dampingRatio: 0.72, restDelta: 0.001, restSpeed: 0.01 },
      onUpdate: (t) => {
        const clamped = Math.max(-0.18, Math.min(1.18, t));
        const blended = interpolateShapePoints(fromPoints, toPoints, clamped);
        pathEl.setAttribute("d", pointsToSvgPath(blended, 1));
      },
    });

    // Signature Android 16 pulsed rotational impulse on every morph step
    const pulseAngleSpring = new SpringAnimator({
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
      baseDriftDeg += dt * 28;
      const totalAngle = (baseDriftDeg + pulseAngleSpring.position) % 360;
      const scale = breathSpring.position;
      svg.style.transform = `rotate(${totalAngle.toFixed(2)}deg) scale(${scale.toFixed(4)})`;

      elapsedSinceSwitch += dt;
      if (elapsedSinceSwitch >= 0.92) {
        elapsedSinceSwitch = 0;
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

        stepAngleTarget += 68;
        pulseAngleSpring.setTarget(stepAngleTarget);

        // Quick joyful elastic breath pop
        breathSpring.setTarget(1, 2.2);
      }
    });

    cleanups.push(() => {
      unsub();
      morphSpring.stop();
      pulseAngleSpring.stop();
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
    let baseIdx = Math.max(0, EXPRESSIVE_SHAPES.indexOf(initialShape));
    let fromPoints = getShapePoints(EXPRESSIVE_SHAPES[baseIdx]!);
    let toPoints = getShapePoints(getNeighborShape(EXPRESSIVE_SHAPES[baseIdx]!));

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
      config: { stiffness: 580, dampingRatio: 0.78, restDelta: 0.001, restSpeed: 0.01 },
      onUpdate: (t) => {
        const blended = interpolateShapePoints(fromPoints, toPoints, t);
        pathEl.setAttribute("d", pointsToSvgPath(blended, 1));
      },
    });

    const unsub = globalScheduler.subscribe((dt) => {
      if (globalScheduler.isReducedMotion()) return;
      angleDeg = (angleDeg + speedSpring.position * dt) % 360;
      svg.style.transform = `rotate(${angleDeg.toFixed(2)}deg) scale(${scaleSpring.position.toFixed(4)})`;
    });

    const onEnter = () => {
      speedSpring.setTarget(42);
      scaleSpring.setTarget(1.055);
      morphSpring.setTarget(1);
    };
    const onLeave = () => {
      speedSpring.setTarget(6.5);
      scaleSpring.setTarget(1);
      morphSpring.setTarget(0);
    };
    // Playful tap-to-cycle shape on mobile/desktop click with rotational velocity kick
    const onClick = () => {
      triggerHaptic("tap");
      const snapshot = interpolateShapePoints(
        fromPoints,
        toPoints,
        Math.max(0, Math.min(1, morphSpring.position)),
      );
      baseIdx = (baseIdx + 1) % EXPRESSIVE_SHAPES.length;
      fromPoints = snapshot;
      toPoints = getShapePoints(EXPRESSIVE_SHAPES[baseIdx]!);
      morphSpring.position = 0;
      morphSpring.setTarget(1);
      speedSpring.velocity += 95;
      scaleSpring.setTarget(1, -2.4);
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
      config: SPRING_PRESETS.spatialFast,
      onUpdate: (deg) => {
        const scale = 1 + Math.abs(deg) * 0.0042;
        svg.style.transform = `rotate(${deg.toFixed(2)}deg) scale(${scale.toFixed(4)})`;
      },
    });

    const morphSpring = new SpringAnimator({
      initial: 0,
      config: { stiffness: 900, dampingRatio: 0.8, restDelta: 0.001, restSpeed: 0.01 },
      onUpdate: (t) => {
        const blended = interpolateShapePoints(basePoints, targetPoints, t);
        pathEl.setAttribute("d", pointsToSvgPath(blended, 1));
      },
    });

    const activate = () => {
      rotateSpring.setTarget(16);
      morphSpring.setTarget(1);
    };
    const deactivate = () => {
      rotateSpring.setTarget(0);
      morphSpring.setTarget(0);
    };

    cardHost.addEventListener("pointerenter", activate);
    cardHost.addEventListener("pointerleave", deactivate);
    cardHost.addEventListener("focusin", activate);
    cardHost.addEventListener("focusout", deactivate);

    cleanups.push(() => {
      rotateSpring.stop();
      morphSpring.stop();
      cardHost.removeEventListener("pointerenter", activate);
      cardHost.removeEventListener("pointerleave", deactivate);
      cardHost.removeEventListener("focusin", activate);
      cardHost.removeEventListener("focusout", deactivate);
    });
  });

  return cleanups;
}
