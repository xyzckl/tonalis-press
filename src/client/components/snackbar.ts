/**
 * Tonalis Press — Queue-Based MD3 Snackbar & Rich Toast Manager
 * - Supports info / success / warning / error tones with paired semantic icon + clear text
 * - Uses role="status" (polite) for info/success and role="alert" (assertive) for warning/error
 * - Important error notifications persist until explicitly dismissed by the user
 * - Pauses auto-dismiss timer while hovered or keyboard-focused
 * - Reduced-motion aware Spatial + Effects spring transitions
 */
import { renderRuntimeIconSvg as renderIconSvg, type RuntimeIconName } from "../../shared/icons/runtime-icons";
import { SPRING_PRESETS, SpringAnimator, globalScheduler } from "../engine/spring";
import { triggerHaptic } from "../engine/haptics";

export type SnackbarTone = "info" | "success" | "warning" | "error";

export interface SnackbarOptions {
  message: string;
  tone?: SnackbarTone;
  actionLabel?: string;
  onAction?: () => void;
  durationMs?: number;
  persist?: boolean;
}

interface QueuedSnackbar {
  id: number;
  message: string;
  tone: SnackbarTone;
  actionLabel?: string;
  onAction?: () => void;
  durationMs: number;
  persist: boolean;
}

const TONE_ICON: Record<SnackbarTone, RuntimeIconName> = {
  info: "info",
  success: "check_circle",
  warning: "warning",
  error: "error",
};

const TONE_DEFAULT_DURATION: Record<SnackbarTone, number> = {
  info: 3200,
  success: 3000,
  warning: 4500,
  error: 0,
};

let snackbarSeq = 0;
const queue: QueuedSnackbar[] = [];
let activeItem: QueuedSnackbar | null = null;
let activeCard: HTMLElement | null = null;
let activeTimer: number | null = null;
let activeYSpring: SpringAnimator | null = null;
let activeOpSpring: SpringAnimator | null = null;
let remainingMs = 0;
let timerStartedAt = 0;
let isHoveredOrFocused = false;
let isClosing = false;

function ensureRegion(): HTMLElement | null {
  if (typeof document === "undefined" || !document.body) return null;
  const existing =
    document.getElementById("tp-snackbar-region") ??
    document.querySelector<HTMLElement>("[data-snackbar-region]");
  if (existing) return existing;

  const region = document.createElement("div");
  region.id = "tp-snackbar-region";
  region.className = "tp-snackbar-region";
  region.setAttribute("data-snackbar-region", "");
  document.body.appendChild(region);
  return region;
}

function clearDismissTimer(): void {
  if (activeTimer !== null) {
    window.clearTimeout(activeTimer);
    activeTimer = null;
  }
}

function scheduleAutoDismiss(ms: number): void {
  clearDismissTimer();
  if (ms <= 0) return;
  remainingMs = ms;
  timerStartedAt = performance.now();
  activeTimer = window.setTimeout(() => {
    activeTimer = null;
    dismissActiveSnackbar();
  }, ms);
}

function pauseAutoDismiss(): void {
  if (activeTimer === null) return;
  const elapsed = Math.max(0, performance.now() - timerStartedAt);
  remainingMs = Math.max(600, remainingMs - elapsed);
  clearDismissTimer();
}

function resumeAutoDismiss(): void {
  if (!activeItem || activeItem.persist || isClosing || isHoveredOrFocused) return;
  if (remainingMs > 0) {
    scheduleAutoDismiss(remainingMs);
  }
}

function teardownActiveCard(): void {
  clearDismissTimer();
  activeYSpring?.stop();
  activeOpSpring?.stop();
  activeYSpring = null;
  activeOpSpring = null;
  activeCard?.remove();
  activeCard = null;
  activeItem = null;
  isClosing = false;
  isHoveredOrFocused = false;
  remainingMs = 0;
}

function showNext(): void {
  if (activeItem || queue.length === 0) return;
  const region = ensureRegion();
  if (!region) return;

  const next = queue.shift();
  if (!next) return;

  activeItem = next;
  isClosing = false;
  isHoveredOrFocused = false;

  const card = document.createElement("div");
  card.className = `tp-snackbar tp-snackbar--${next.tone}`;
  card.dataset.tone = next.tone;
  card.dataset.visible = "true";
  const isUrgent = next.tone === "error" || next.tone === "warning";
  card.setAttribute("role", isUrgent ? "alert" : "status");
  card.setAttribute("aria-live", isUrgent ? "assertive" : "polite");
  card.setAttribute("aria-atomic", "true");

  const iconWrap = document.createElement("span");
  iconWrap.className = "tp-snackbar-icon";
  iconWrap.setAttribute("aria-hidden", "true");
  iconWrap.innerHTML = renderIconSvg(TONE_ICON[next.tone], 18);

  const messageEl = document.createElement("span");
  messageEl.className = "tp-snackbar-message";
  messageEl.textContent = next.message;

  const actionsWrap = document.createElement("div");
  actionsWrap.className = "tp-snackbar-actions";

  if (next.actionLabel) {
    const actionBtn = document.createElement("button");
    actionBtn.type = "button";
    actionBtn.className = "tp-snackbar-action";
    actionBtn.textContent = next.actionLabel;
    actionBtn.addEventListener("click", () => {
      triggerHaptic("tap");
      next.onAction?.();
      dismissActiveSnackbar();
    });
    actionsWrap.appendChild(actionBtn);
  }

  const closeBtn = document.createElement("button");
  closeBtn.type = "button";
  closeBtn.className = "tp-snackbar-close";
  closeBtn.setAttribute("aria-label", "关闭提示");
  closeBtn.innerHTML = renderIconSvg("close", 16);
  closeBtn.addEventListener("click", () => {
    triggerHaptic("tap");
    dismissActiveSnackbar();
  });
  actionsWrap.appendChild(closeBtn);

  card.appendChild(iconWrap);
  card.appendChild(messageEl);
  card.appendChild(actionsWrap);

  card.addEventListener("pointerenter", () => {
    isHoveredOrFocused = true;
    pauseAutoDismiss();
  });
  card.addEventListener("pointerleave", () => {
    isHoveredOrFocused = false;
    resumeAutoDismiss();
  });
  card.addEventListener("focusin", () => {
    isHoveredOrFocused = true;
    pauseAutoDismiss();
  });
  card.addEventListener("focusout", (ev) => {
    const related = ev.relatedTarget as Node | null;
    if (!related || !card.contains(related)) {
      isHoveredOrFocused = false;
      resumeAutoDismiss();
    }
  });

  region.replaceChildren(card);
  activeCard = card;

  if (globalScheduler.isReducedMotion()) {
    card.style.opacity = "1";
    card.style.transform = "";
  } else {
    activeYSpring = new SpringAnimator({
      initial: 20,
      config: SPRING_PRESETS.spatialDefault,
      onUpdate: (y) => {
        card.style.transform = `translate3d(0, ${y.toFixed(2)}px, 0)`;
      },
      onRest: (y) => {
        if (!isClosing && Math.abs(y) < 0.05) {
          card.style.transform = "";
        }
      },
    });
    activeOpSpring = new SpringAnimator({
      initial: 0,
      config: SPRING_PRESETS.effectsDefault,
      onUpdate: (op) => {
        card.style.opacity = Math.max(0, Math.min(1, op)).toFixed(3);
      },
      onRest: (op) => {
        if (isClosing && op <= 0.01) {
          teardownActiveCard();
          showNext();
        }
      },
    });
    activeYSpring.setTarget(0);
    activeOpSpring.setTarget(1);
  }

  if (!next.persist && next.durationMs > 0) {
    scheduleAutoDismiss(next.durationMs);
  }
}

export function dismissActiveSnackbar(): void {
  if (!activeItem || !activeCard || isClosing) return;
  clearDismissTimer();
  isClosing = true;
  activeCard.dataset.visible = "false";

  if (globalScheduler.isReducedMotion() || !activeOpSpring || !activeYSpring) {
    teardownActiveCard();
    showNext();
    return;
  }

  activeYSpring.setTarget(16);
  activeOpSpring.setTarget(0);
}

export function clearSnackbarQueue(): void {
  queue.length = 0;
  teardownActiveCard();
}

export function enqueueSnackbar(options: SnackbarOptions): () => void {
  const tone: SnackbarTone = options.tone ?? "info";
  const persist = options.persist ?? tone === "error";
  const durationMs =
    typeof options.durationMs === "number"
      ? options.durationMs
      : TONE_DEFAULT_DURATION[tone];

  const entry: QueuedSnackbar = {
    id: ++snackbarSeq,
    message: options.message,
    tone,
    actionLabel: options.actionLabel,
    onAction: options.onAction,
    durationMs,
    persist,
  };

  queue.push(entry);
  if (!activeItem) {
    showNext();
  }

  return () => {
    if (activeItem?.id === entry.id) {
      dismissActiveSnackbar();
      return;
    }
    const idx = queue.findIndex((item) => item.id === entry.id);
    if (idx >= 0) queue.splice(idx, 1);
  };
}

function parseTone(raw: string | undefined): SnackbarTone {
  if (raw === "success" || raw === "warning" || raw === "error" || raw === "info") {
    return raw;
  }
  return "info";
}

export function mountSnackbars(root: ParentNode = document): () => void {
  ensureRegion();
  const triggers = Array.from(root.querySelectorAll<HTMLElement>("[data-snackbar-trigger]"));
  if (triggers.length === 0) return () => {};

  const cleanups: Array<() => void> = [];

  for (const trigger of triggers) {
    const onClick = () => {
      triggerHaptic("tap");
      const tone = parseTone(trigger.dataset.snackbarTone);
      const defaultMsg: Record<SnackbarTone, string> = {
        info: "内容状态已同步更新。",
        success: "更改已保存并立即生效。",
        warning: "部分内容尚未发布，离开前请确认保存。",
        error: "操作未完成，请检查必填项或网络连接后重试。",
      };
      const message = trigger.dataset.snackbarMessage || defaultMsg[tone];
      const actionLabel = trigger.dataset.snackbarAction || undefined;
      const persistAttr = trigger.dataset.snackbarPersist;
      const persist =
        persistAttr === "true" ? true : persistAttr === "false" ? false : undefined;
      const parsedDuration = trigger.dataset.snackbarDuration
        ? Number.parseInt(trigger.dataset.snackbarDuration, 10)
        : undefined;
      const statusEl = trigger.dataset.snackbarStatusTarget
        ? document.getElementById(trigger.dataset.snackbarStatusTarget.replace(/^#/, ""))
        : null;

      enqueueSnackbar({
        message,
        tone,
        actionLabel,
        persist,
        durationMs: Number.isFinite(parsedDuration) ? parsedDuration : undefined,
        onAction: () => {
          if (statusEl) {
            statusEl.textContent = `已执行提示栏操作：${actionLabel ?? "确认"}`;
          }
          trigger.dispatchEvent(
            new CustomEvent("tp:snackbar-action", {
              bubbles: true,
              detail: { tone, message, actionLabel },
            }),
          );
        },
      });
    };

    trigger.addEventListener("click", onClick);
    cleanups.push(() => trigger.removeEventListener("click", onClick));
  }

  return () => {
    for (const fn of cleanups) fn();
  };
}
