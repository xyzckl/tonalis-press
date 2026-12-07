/**
 * Tonalis Press — Coordinate-Aware Overlapping MD3 Ripple Engine
 * Rapid clicks naturally layer and fade via Effects Spring without truncating prior waves.
 */
import { SPRING_PRESETS, SpringAnimator, globalScheduler } from "./spring";

export function mountRipples(root: ParentNode = document): () => void {
  const onPointerDown = (ev: Event) => {
    const pe = ev as PointerEvent;
    if (pe.button !== 0 && pe.pointerType === "mouse") return;
    const target = pe.target as HTMLElement | null;
    const host = target?.closest<HTMLElement>(".tp-ripple-host");
    if (!host || globalScheduler.isReducedMotion()) return;

    const rect = host.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;

    const x = pe.clientX - rect.left;
    const y = pe.clientY - rect.top;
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

    window.addEventListener("pointerup", startFade, { once: true });
    window.addEventListener("pointercancel", startFade, { once: true });
    host.addEventListener("pointerleave", startFade, { once: true });

    // Safety fade after 420ms if held
    window.setTimeout(startFade, 420);
  };

  root.addEventListener("pointerdown", onPointerDown, { passive: true });
  return () => root.removeEventListener("pointerdown", onPointerDown);
}
