/**
 * Tonalis Press — Coordinate-Aware Overlapping MD3 Ripple Engine
 * Rapid clicks naturally layer and fade via Effects Spring without truncating prior waves.
 */
import { SPRING_PRESETS, SpringAnimator, globalScheduler } from "./spring";

export function mountRipples(root: ParentNode = document): () => void {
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
    const scaleSpring = new SpringAnimator({
      initial: 0.08,
      config: { stiffness: 320, dampingRatio: 1.0, restDelta: 0.004, restSpeed: 0.02 },
      onUpdate: (s) => {
        wave.style.transform = `translate(-50%, -50%) scale(${s.toFixed(4)})`;
      },
      onRest: () => {
        if (fading && !opacitySpring.isRunning()) {
          wave.remove();
        }
      },
    });

    const opacitySpring = new SpringAnimator({
      initial: 1,
      config: SPRING_PRESETS.effectsDefault,
      onUpdate: (op) => {
        wave.style.opacity = op.toFixed(3);
      },
      onRest: () => {
        wave.remove();
      },
    });

    scaleSpring.setTarget(1);

    const startFade = () => {
      if (fading) return;
      fading = true;
      opacitySpring.setTarget(0);
      window.removeEventListener("pointerup", startFade);
      window.removeEventListener("pointercancel", startFade);
      host.removeEventListener("pointerleave", startFade);
    };

    if (fadeImmediately) {
      window.setTimeout(startFade, 90);
      return;
    }

    window.addEventListener("pointerup", startFade, { once: true });
    window.addEventListener("pointercancel", startFade, { once: true });
    host.addEventListener("pointerleave", startFade, { once: true });

    window.setTimeout(startFade, 420);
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
  return () => root.removeEventListener("pointerdown", onPointerDown);
}
