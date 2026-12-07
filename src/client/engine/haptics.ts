/**
 * Tonalis Press — Cross-Platform Subtle Haptic Feedback
 * - Respects admin-configured global `hapticsEnabled` and independent `iosHapticsEnabled`
 * - iOS Safari (17.4 / 18 / 26+): Mounts a full-layout-size native `<input type="checkbox" switch>`
 *   inside an off-screen `.tp-ios-haptic-host` (NO display:none, NO clip-path/1px) so WebKit
 *   synchronously fires Taptic Engine on `label.click()` inside user gestures.
 * - Android Chrome: Crisp 15–20ms `navigator.vibrate()` pulse inside user gestures.
 * - Silently no-ops on unsupported desktop/browsers, with 45ms deduplication.
 */

export interface HapticsConfig {
  enabled: boolean;
  iosEnabled: boolean;
}

let config: HapticsConfig = {
  enabled: true,
  iosEnabled: true,
};

let iosSwitchLabel: HTMLLabelElement | null = null;
let cachedIsIos: boolean | null = null;
let lastTriggerMs = 0;

function isIosDevice(): boolean {
  if (cachedIsIos !== null) return cachedIsIos;
  if (typeof navigator === "undefined") return false;
  const ua = navigator.userAgent || "";
  const isTouchMac = navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1;
  cachedIsIos = /iPhone|iPad|iPod/i.test(ua) || isTouchMac;
  return cachedIsIos;
}

function ensureIosSwitchNode(): HTMLLabelElement | null {
  if (typeof document === "undefined" || !document.body) return null;
  if (iosSwitchLabel && document.body.contains(iosSwitchLabel)) {
    return iosSwitchLabel;
  }

  const existing = document.getElementById("tp-ios-haptic-label") as HTMLLabelElement | null;
  if (existing) {
    iosSwitchLabel = existing;
    return existing;
  }

  // Keep native WebKit switch dimensions intact off-screen (NO clip-path or 1x1 clipping!)
  const host = document.createElement("div");
  host.id = "tp-ios-haptic-host";
  host.className = "tp-ios-haptic-host";
  host.setAttribute("aria-hidden", "true");

  const input = document.createElement("input");
  input.type = "checkbox";
  input.id = "tp-ios-haptic-input";
  input.setAttribute("switch", "");
  input.setAttribute("aria-hidden", "true");
  input.tabIndex = -1;

  const label = document.createElement("label");
  label.id = "tp-ios-haptic-label";
  label.htmlFor = input.id;
  label.setAttribute("aria-hidden", "true");
  label.appendChild(input);

  host.appendChild(label);
  document.body.appendChild(host);
  iosSwitchLabel = label;
  return label;
}

export function configureHaptics(next: Partial<HapticsConfig>): void {
  if (typeof next.enabled === "boolean") config.enabled = next.enabled;
  if (typeof next.iosEnabled === "boolean") config.iosEnabled = next.iosEnabled;
  if (config.enabled && config.iosEnabled && isIosDevice()) {
    ensureIosSwitchNode();
  }
}

export function triggerHaptic(kind: "tap" | "switch" | "toggle" = "tap"): void {
  if (!config.enabled) return;

  const now = typeof performance !== "undefined" ? performance.now() : Date.now();
  if (now - lastTriggerMs < 45) return;
  lastTriggerMs = now;

  try {
    if (isIosDevice()) {
      if (!config.iosEnabled) return;
      const label = ensureIosSwitchNode();
      label?.click();
      return;
    }

    if (typeof navigator !== "undefined" && typeof navigator.vibrate === "function") {
      const duration = kind === "switch" ? 20 : kind === "toggle" ? 18 : 15;
      navigator.vibrate(duration);
    }
  } catch {
    // Silently ignore unsupported environments
  }
}

const HAPTIC_TARGET_SELECTOR = [
  "[data-haptic]",
  "button",
  "a.tp-btn",
  "a.tp-nav-link",
  "a.tp-mobile-nav-link",
  "a.tp-bento-card",
  "a.tp-bookmark-card",
  '[role="switch"]',
].join(", ");

export function bindHapticTriggers(root: ParentNode = document): () => void {
  if (config.enabled && config.iosEnabled && isIosDevice()) {
    ensureIosSwitchNode();
  }

  const onClick = (ev: Event) => {
    const target = ev.target as HTMLElement | null;
    if (!target) return;
    // Never recurse on our own synthetic iOS haptic switch click
    if (target.closest("#tp-ios-haptic-host")) return;

    const host = target.closest<HTMLElement>(HAPTIC_TARGET_SELECTOR);
    if (!host) return;
    if ((host as HTMLButtonElement).disabled || host.getAttribute("aria-disabled") === "true") {
      return;
    }

    const explicit = host.dataset.haptic as "tap" | "switch" | "toggle" | undefined;
    const kind = explicit || (host.getAttribute("role") === "switch" ? "switch" : "tap");
    triggerHaptic(kind);
  };

  root.addEventListener("click", onClick, true);
  return () => root.removeEventListener("click", onClick, true);
}
