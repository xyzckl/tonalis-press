/**
 * Tonalis Press — Expressive Polygon Rotation & Continuous Shape Morphing
 * - Android 16 Expressive Loading Indicator (continuous rotation + multi-shape morph)
 * - Hero Avatar / Logo ambient slow rotation + interruptible hover speedup & morph
 * - Bento Icon Tray hover micro-rotation (15 deg) + neighbor polygon morph
 */
import type { ExpressiveShape } from "../../shared/types";
import {
  getNeighborShape,
  getShapePoints,
  interpolateShapePoints,
  pointsToSvgPath,
} from "../../shared/shapes";
import { SPRING_PRESETS, SpringAnimator, globalScheduler } from "./spring";

const LOADER_SEQUENCE: ExpressiveShape[] = [
  "soft-burst",
  "cookie-8",
  "cookie-12",
  "rounded-diamond",
];

export function mountExpressiveLoaders(root: ParentNode = document): Array<() => void> {
  const cleanups: Array<() => void> = [];
  const loaders = root.querySelectorAll<HTMLElement>("[data-expressive-loader]");

  loaders.forEach((loaderEl) => {
    const svg = loaderEl.querySelector<SVGSVGElement>(".tp-loader-svg");
    const pathEl = loaderEl.querySelector<SVGPathElement>(".tp-loader-path");
    if (!svg || !pathEl) return;

    let shapeIdx = 0;
    let angleDeg = 0;
    let elapsedSinceSwitch = 0;
    let fromPoints = getShapePoints(LOADER_SEQUENCE[0]!);
    let toPoints = getShapePoints(LOADER_SEQUENCE[1]!);

    const morphSpring = new SpringAnimator({
      initial: 0,
      config: SPRING_PRESETS.spatialDefault,
      onUpdate: (t) => {
        const clamped = Math.max(-0.15, Math.min(1.15, t));
        const blended = interpolateShapePoints(fromPoints, toPoints, clamped);
        pathEl.setAttribute("d", pointsToSvgPath(blended, 1));
      },
    });

    const unsub = globalScheduler.subscribe((dt) => {
      if (globalScheduler.isReducedMotion()) {
        return;
      }
      angleDeg = (angleDeg + dt * 52) % 360;
      svg.style.transform = `rotate(${angleDeg.toFixed(2)}deg)`;

      elapsedSinceSwitch += dt;
      if (elapsedSinceSwitch >= 1.15) {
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
        morphSpring.setTarget(1);
      }
    });

    cleanups.push(() => {
      unsub();
      morphSpring.stop();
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

    const baseShape = (host.dataset.polyShape as ExpressiveShape) || "cookie-8";
    const targetShape = (host.dataset.morphTarget as ExpressiveShape) || getNeighborShape(baseShape);
    const basePoints = getShapePoints(baseShape);
    const targetPoints = getShapePoints(targetShape);

    let angleDeg = 0;
    const speedSpring = new SpringAnimator({
      initial: 6.5, // ultra-calm ambient rotation (deg/sec)
      config: SPRING_PRESETS.spatialSlow,
    });

    const morphSpring = new SpringAnimator({
      initial: 0,
      config: SPRING_PRESETS.spatialDefault,
      onUpdate: (t) => {
        const blended = interpolateShapePoints(basePoints, targetPoints, t);
        pathEl.setAttribute("d", pointsToSvgPath(blended, 1));
      },
    });

    const unsub = globalScheduler.subscribe((dt) => {
      if (globalScheduler.isReducedMotion()) return;
      angleDeg = (angleDeg + speedSpring.position * dt) % 360;
      svg.style.transform = `rotate(${angleDeg.toFixed(2)}deg)`;
    });

    const onEnter = () => {
      speedSpring.setTarget(36);
      morphSpring.setTarget(1);
    };
    const onLeave = () => {
      speedSpring.setTarget(6.5);
      morphSpring.setTarget(0);
    };

    host.addEventListener("pointerenter", onEnter);
    host.addEventListener("pointerleave", onLeave);

    cleanups.push(() => {
      unsub();
      speedSpring.stop();
      morphSpring.stop();
      host.removeEventListener("pointerenter", onEnter);
      host.removeEventListener("pointerleave", onLeave);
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

    const cardHost = tray.closest<HTMLElement>("[data-bento-card]") ?? tray;

    const rotateSpring = new SpringAnimator({
      initial: 0,
      config: SPRING_PRESETS.spatialFast,
      onUpdate: (deg) => {
        svg.style.transform = `rotate(${deg.toFixed(2)}deg) scale(${(1 + Math.abs(deg) * 0.0025).toFixed(4)})`;
      },
    });

    const morphSpring = new SpringAnimator({
      initial: 0,
      config: SPRING_PRESETS.spatialFast,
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
