/**
 * Tonalis Press — Cross-Platform Subtle Haptic Feedback
 * - Respects admin-configured global `hapticsEnabled` and independent `iosHapticsEnabled`
 * - iOS Safari (17.4 / 18+): Uses visually hidden (sr-only, NEVER display:none)
 *   native `<input type="checkbox" switch>` + `<label>` invoked synchronously inside user gesture
 * - Android Chrome: Subtle 10ms `navigator.vibrate(10)`
 * - Silently no-ops on unsupported desktop/browsers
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

function isIosDevice(): boolean {
  if (cachedIsIos !== null) return cachedIsIos;
  if (typeof navigator === "undefined") return false;
  const ua = navigator.userAgent || "";
  const isTouchMac = navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1;
  cachedIsIos = /iPhone|iPad|iPod/i.test(ua) || isTouchMac;
  return cachedIsIos;
}

function ensureIosSwitchNode(): HTMLLabelElement | null {
  if (typeof document === "undefined") return null;
  if (iosSwitchLabel && document.body.contains(iosSwitchLabel)) {
    return iosSwitchLabel;
  }

  const existing = document.getElementById("tp-ios-haptic-label") as HTMLLabelElement | null;
  if (existing) {
    iosSwitchLabel = existing;
    return existing;
  }

  const input = document.createElement("input");
  input.type = "checkbox";
  input.id = "tp-ios-haptic-input";
  input.setAttribute("switch", "");
  input.setAttribute("aria-hidden", "true");
  input.tabIndex = -1;
  input.className = "tp-sr-only";

  const label = document.createElement("label");
  label.id = "tp-ios-haptic-label";
  label.htmlFor = input.id;
  label.setAttribute("aria-hidden", "true");
  label.className = "tp-sr-only";

  document.body.appendChild(input);
  document.body.appendChild(label);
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

  try {
    if (isIosDevice()) {
      if (!config.iosEnabled) return;
      const label = ensureIosSwitchNode();
      label?.click();
      return;
    }

    if (typeof navigator !== "undefined" && typeof navigator.vibrate === "function") {
      const duration = kind === "switch" ? 12 : 10;
      navigator.vibrate(duration);
    }
  } catch {
    // Silently ignore unsupported environments
  }
}

export function bindHapticTriggers(root: ParentNode = document): () => void {
  const onClick = (ev: Event) => {
    const target = ev.target as HTMLElement | null;
    const host = target?.closest<HTMLElement>("[data-haptic]");
    if (!host) return;
    const kind = (host.dataset.haptic as "tap" | "switch" | "toggle") || "tap";
    triggerHaptic(kind);
  };

  root.addEventListener("click", onClick);
  return () => root.removeEventListener("click", onClick);
}
