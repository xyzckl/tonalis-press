/**
 * Tonalis Press — Coordinate-Aware Overlapping MD3 Ripple Engine
 * Rapid clicks naturally layer and fade via Effects Spring without truncating prior waves.
 */
import { SPRING_PRESETS, SpringAnimator, globalScheduler } from "./spring";

export function mountRipples(root: ParentNode = document): () => void {
  const activeRipples = new Set<() => void>();

  const spawnRipple = (host: HTMLElement, clientX: number, clientY: number, fadeImmediately: boolean) => {
    const rect = host.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;

    const x = clientX - rect.left;
    const y = clientY - rect.top;
    const maxDist = Math.hypot(
      Math.max(x, rect.width - x),
      Math.max(y, rect.height - y),
    );
    const size = maxDist * 2.15;

    const wave = document.createElement("span");
    wave.className = "tp-ripple-wave";
    wave.setAttribute("aria-hidden", "true");
    wave.style.position = "absolute";
    wave.style.left = `${x}px`;
    wave.style.top = `${y}px`;
    wave.style.width = `${size}px`;
    wave.style.height = `${size}px`;
    host.appendChild(wave);

    let fading = false;
    let fadeTimer: number | null = null;
    let destroyed = false;

    const cleanupRipple = () => {
      if (destroyed) return;
      destroyed = true;
      if (fadeTimer !== null) {
        window.clearTimeout(fadeTimer);
        fadeTimer = null;
      }
      window.removeEventListener("pointerup", startFade);
      window.removeEventListener("pointercancel", startFade);
      host.removeEventListener("pointerleave", startFade);
      scaleSpring.stop();
      opacitySpring.stop();
      wave.remove();
      activeRipples.delete(cleanupRipple);
    };

    const scaleSpring = new SpringAnimator({
      initial: 0.08,
      config: { stiffness: 320, dampingRatio: 1.0, restDelta: 0.004, restSpeed: 0.02 },
      onUpdate: (s) => {
        if (!wave.isConnected) {
          cleanupRipple();
          return;
        }
        wave.style.transform = `translate(-50%, -50%) scale(${s.toFixed(4)})`;
      },
      onRest: () => {
        if (fading && !opacitySpring.isRunning()) {
          cleanupRipple();
        }
      },
    });

    const opacitySpring = new SpringAnimator({
      initial: 1,
      config: SPRING_PRESETS.effectsDefault,
      onUpdate: (op) => {
        if (!wave.isConnected) {
          cleanupRipple();
          return;
        }
        wave.style.opacity = op.toFixed(3);
      },
      onRest: () => {
        cleanupRipple();
      },
    });

    const startFade = () => {
      if (fading || destroyed) return;
      fading = true;
      if (fadeTimer !== null) {
        window.clearTimeout(fadeTimer);
        fadeTimer = null;
      }
      opacitySpring.setTarget(0);
      window.removeEventListener("pointerup", startFade);
      window.removeEventListener("pointercancel", startFade);
      host.removeEventListener("pointerleave", startFade);
    };

    activeRipples.add(cleanupRipple);
    scaleSpring.setTarget(1);

    if (fadeImmediately) {
      fadeTimer = window.setTimeout(startFade, 90);
      return;
    }

    window.addEventListener("pointerup", startFade, { once: true });
    window.addEventListener("pointercancel", startFade, { once: true });
    host.addEventListener("pointerleave", startFade, { once: true });

    fadeTimer = window.setTimeout(startFade, 420);
  };

  const onPointerDown = (ev: Event) => {
    const pe = ev as PointerEvent;
    if (pe.button !== 0 && pe.pointerType === "mouse") return;
    const target = pe.target as HTMLElement | null;
    const host = target?.closest<HTMLElement>(".tp-ripple-host");
    if (!host || globalScheduler.isReducedMotion()) return;

    if (pe.pointerType !== "touch") {
      spawnRipple(host, pe.clientX, pe.clientY, false);
      return;
    }

    // Touch scroll-intent guard: defer 55ms; cancel if finger moves > 8px (scrolling)
    const startX = pe.clientX;
    const startY = pe.clientY;
    let settled = false;

    const cleanupGuard = () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", onCancel);
    };

    const timer = window.setTimeout(() => {
      if (settled) return;
      settled = true;
      cleanupGuard();
      spawnRipple(host, startX, startY, false);
    }, 55);

    const onMove = (me: PointerEvent) => {
      if (Math.hypot(me.clientX - startX, me.clientY - startY) > 8) {
        settled = true;
        window.clearTimeout(timer);
        cleanupGuard();
      }
    };

    const onUp = () => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timer);
      cleanupGuard();
      spawnRipple(host, startX, startY, true);
    };

    const onCancel = () => {
      settled = true;
      window.clearTimeout(timer);
      cleanupGuard();
    };

    window.addEventListener("pointermove", onMove, { passive: true });
    window.addEventListener("pointerup", onUp, { once: true, passive: true });
    window.addEventListener("pointercancel", onCancel, { once: true, passive: true });
  };

  root.addEventListener("pointerdown", onPointerDown, { passive: true });
  return () => {
    root.removeEventListener("pointerdown", onPointerDown);
    for (const stop of Array.from(activeRipples)) stop();
  };
}
