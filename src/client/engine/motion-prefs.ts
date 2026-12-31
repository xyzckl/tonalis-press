/**
 * Tonalis Press — User-Controllable Motion Preference System
 * - Three plain-Chinese levels: 完整动画 (full) / 精简动效 (reduced) / 关闭动效 (off)
 * - Persists user choice in localStorage (`tp_motion_pref_v1`) with restricted-storage fallback
 * - Always resolves effective level as the MORE conservative of user choice and OS prefers-reduced-motion
 * - Stamps `document.documentElement.dataset.motionPref`, pauses/resumes continuous managed loops,
 *   and adjusts global FrameScheduler max FPS cleanly without leaking listeners
 */
import type { MaxFpsSetting } from "../../shared/types";
import { globalScheduler } from "./spring";
import { setAllMuseumLoopsPaused } from "./lifecycle";
import { triggerHaptic } from "./haptics";
import { announceToScreenReader } from "./a11y";

export type MotionPreference = "full" | "reduced" | "off";

export const MOTION_PREF_STORAGE_KEY = "tp_motion_pref_v1";

export const MOTION_PREFERENCE_ORDER: readonly MotionPreference[] = [
  "full",
  "reduced",
  "off",
] as const;

export const MOTION_PREFERENCE_LABELS: Readonly<Record<MotionPreference, string>> = {
  full: "完整动画",
  reduced: "精简动效",
  off: "关闭动效",
};

export const MOTION_PREFERENCE_DESCRIPTIONS: Readonly<Record<MotionPreference, string>> = {
  full: "保留弹性过渡、形状变形与卡片微反馈",
  reduced: "暂停循环装饰动画，保留柔和简洁的状态切换",
  off: "停止动态过渡与循环动画，所有状态即时切换",
};

export interface MotionPreferenceState {
  /** Stored user choice (`full` | `reduced` | `off`). */
  preference: MotionPreference;
  /** Effective runtime level after combining user choice with OS reduced-motion setting. */
  effective: MotionPreference;
  /** Whether the operating system currently requests reduced motion. */
  osReducedMotion: boolean;
  /** True when OS reduced-motion overrides a less conservative user preference (`full`). */
  constrainedByOs: boolean;
}

export type MotionPreferenceListener = (state: MotionPreferenceState) => void;

const CONSERVATISM_RANK: Readonly<Record<MotionPreference, number>> = {
  full: 0,
  reduced: 1,
  off: 2,
};

const listeners = new Set<MotionPreferenceListener>();

let memoryUserPreference: MotionPreference = "full";
let baselineMaxFps: MaxFpsSetting = globalScheduler.getMaxFps();
let fpsDowngradedByMotionPref = false;
let loopsPausedByMotionPref = false;
let lastNotifiedKey = "";
let globalWatchRefCount = 0;
let unsubGlobalWatchers: (() => void) | null = null;

export function isMotionPreference(value: unknown): value is MotionPreference {
  return value === "full" || value === "reduced" || value === "off";
}

/**
 * Pure resolution rule: always chooses the more conservative level between
 * the user's explicit preference and OS `prefers-reduced-motion: reduce`.
 */
export function computeEffectiveMotionLevel(
  userPref: MotionPreference,
  osReducedMotion: boolean,
): MotionPreference {
  if (!osReducedMotion) {
    return userPref;
  }
  return CONSERVATISM_RANK[userPref] >= CONSERVATISM_RANK.reduced ? userPref : "reduced";
}

function readStoredPreference(): MotionPreference | null | undefined {
  if (typeof window === "undefined") return undefined;
  try {
    const raw = window.localStorage.getItem(MOTION_PREF_STORAGE_KEY);
    if (raw === null) return null;
    return isMotionPreference(raw) ? raw : null;
  } catch {
    return undefined;
  }
}

function writeStoredPreference(pref: MotionPreference): void {
  memoryUserPreference = pref;
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(MOTION_PREF_STORAGE_KEY, pref);
  } catch {
    // Ignore storage quota or private-mode restrictions; in-memory state stays authoritative
  }
}

export function getMotionPreference(): MotionPreference {
  const stored = readStoredPreference();
  if (stored === undefined) {
    return memoryUserPreference;
  }
  const resolved = stored ?? "full";
  memoryUserPreference = resolved;
  return resolved;
}

export function getEffectiveMotionLevel(): MotionPreference {
  const userPref = getMotionPreference();
  const osReduced = globalScheduler.isOsReducedMotion();
  return computeEffectiveMotionLevel(userPref, osReduced);
}

export function getMotionPreferenceState(): MotionPreferenceState {
  const preference = getMotionPreference();
  const osReducedMotion = globalScheduler.isOsReducedMotion();
  const effective = computeEffectiveMotionLevel(preference, osReducedMotion);
  return {
    preference,
    effective,
    osReducedMotion,
    constrainedByOs: osReducedMotion && effective !== preference,
  };
}

function applyStateToRuntime(state: MotionPreferenceState, emitNotifications: boolean): void {
  if (typeof document !== "undefined" && document.documentElement) {
    document.documentElement.dataset.motionPref = state.effective;
    document.documentElement.dataset.motionUserPref = state.preference;
  }

  // Synchronize explicit user motion mode with FrameScheduler so "off" settles all springs immediately (0 RAF)
  globalScheduler.setUserReducedMotion(state.effective);

  if (state.effective === "full") {
    if (fpsDowngradedByMotionPref) {
      globalScheduler.setMaxFps(baselineMaxFps);
      fpsDowngradedByMotionPref = false;
    }
    if (loopsPausedByMotionPref) {
      loopsPausedByMotionPref = false;
      setAllMuseumLoopsPaused(false);
    }
  } else if (state.effective === "reduced") {
    if (!fpsDowngradedByMotionPref) {
      baselineMaxFps = globalScheduler.getMaxFps();
      fpsDowngradedByMotionPref = true;
    }
    globalScheduler.setMaxFps(30);
    setAllMuseumLoopsPaused(true);
    loopsPausedByMotionPref = true;
  } else {
    // "off": pause all continuous loops & stamp instant state-change mode
    if (!fpsDowngradedByMotionPref) {
      baselineMaxFps = globalScheduler.getMaxFps();
      fpsDowngradedByMotionPref = true;
    }
    globalScheduler.setMaxFps(30);
    setAllMuseumLoopsPaused(true);
    loopsPausedByMotionPref = true;
    globalScheduler.setLastPauseReason("reduced_motion");
  }

  const key = `${state.preference}|${state.effective}|${state.osReducedMotion ? "1" : "0"}`;
  if (emitNotifications && key !== lastNotifiedKey) {
    lastNotifiedKey = key;
    for (const listener of Array.from(listeners)) {
      listener(state);
    }
    if (typeof window !== "undefined") {
      window.dispatchEvent(new CustomEvent("tp:motion-pref-changed", { detail: state }));
    }
  } else if (!emitNotifications) {
    lastNotifiedKey = key;
  }
}

/**
 * Records the site's configured baseline FPS cap (e.g. from ThemeConfig)
 * so restoring `full` motion returns to the configured frame rate cleanly.
 */
export function setBaselineMaxFps(fps: MaxFpsSetting): void {
  baselineMaxFps = fps;
  if (getEffectiveMotionLevel() === "full") {
    fpsDowngradedByMotionPref = false;
    globalScheduler.setMaxFps(fps);
  }
}

/**
 * Updates and persists the user's motion preference, immediately applying
 * the conservative effective motion level to DOM, scheduler, and managed loops.
 */
export function setMotionPreference(pref: MotionPreference): MotionPreferenceState {
  if (!isMotionPreference(pref)) {
    return getMotionPreferenceState();
  }
  writeStoredPreference(pref);
  const state = getMotionPreferenceState();
  applyStateToRuntime(state, true);
  return state;
}

/**
 * Subscribes to changes in user preference or effective motion level (including OS changes).
 */
export function onMotionPreferenceChange(cb: MotionPreferenceListener): () => void {
  const releaseWatchers = retainGlobalWatchers();
  listeners.add(cb);
  let unsubscribed = false;
  return () => {
    if (unsubscribed) return;
    unsubscribed = true;
    listeners.delete(cb);
    releaseWatchers();
  };
}

function retainGlobalWatchers(): () => void {
  globalWatchRefCount += 1;
  if (globalWatchRefCount === 1) {
    const syncNow = () => {
      applyStateToRuntime(getMotionPreferenceState(), true);
    };

    const unsubReduced = globalScheduler.onReducedMotionChange(() => {
      syncNow();
    });

    const onStorage = (ev: StorageEvent) => {
      if (ev.key !== null && ev.key !== MOTION_PREF_STORAGE_KEY) return;
      syncNow();
    };

    if (typeof window !== "undefined") {
      window.addEventListener("storage", onStorage);
    }

    unsubGlobalWatchers = () => {
      unsubReduced();
      if (typeof window !== "undefined") {
        window.removeEventListener("storage", onStorage);
      }
    };
  }

  let released = false;
  return () => {
    if (released) return;
    released = true;
    globalWatchRefCount = Math.max(0, globalWatchRefCount - 1);
    if (globalWatchRefCount === 0 && unsubGlobalWatchers) {
      unsubGlobalWatchers();
      unsubGlobalWatchers = null;
    }
  };
}

/**
 * Initializes the motion preference runtime, stamps `data-motion-pref` on `<html>`,
 * and binds live OS reduced-motion and cross-tab storage listeners.
 */
export function initMotionPreferences(options?: {
  baselineMaxFps?: MaxFpsSetting;
}): () => void {
  if (options?.baselineMaxFps !== undefined) {
    baselineMaxFps = options.baselineMaxFps;
  } else if (!fpsDowngradedByMotionPref) {
    baselineMaxFps = globalScheduler.getMaxFps();
  }

  const releaseWatchers = retainGlobalWatchers();
  applyStateToRuntime(getMotionPreferenceState(), false);
  return releaseWatchers;
}

function readButtonPreference(btn: HTMLButtonElement): MotionPreference | null {
  const raw = btn.dataset.motionPrefOption || btn.dataset.motionPref || btn.dataset.value;
  return isMotionPreference(raw) ? raw : null;
}

function ensureGroupButtons(group: HTMLElement): HTMLButtonElement[] {
  const existing = Array.from(
    group.querySelectorAll<HTMLButtonElement>(
      "[data-motion-pref-option], button[data-motion-pref], button[data-value]",
    ),
  ).filter((btn) => readButtonPreference(btn) !== null);

  if (existing.length > 0) {
    return existing;
  }

  const created: HTMLButtonElement[] = [];
  for (const pref of MOTION_PREFERENCE_ORDER) {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "tp-motion-pref-btn tp-press-morph";
    btn.dataset.motionPrefOption = pref;
    btn.dataset.motionPref = pref;
    btn.dataset.haptic = "switch";
    btn.setAttribute("role", "radio");
    btn.setAttribute("aria-checked", "false");
    btn.textContent = MOTION_PREFERENCE_LABELS[pref];
    btn.title = MOTION_PREFERENCE_DESCRIPTIONS[pref];
    group.appendChild(btn);
    created.push(btn);
  }
  return created;
}

function formatStatusSummary(state: MotionPreferenceState): string {
  if (state.constrainedByOs) {
    return `已选择${MOTION_PREFERENCE_LABELS[state.preference]}，因系统开启减少动态效果，当前按${MOTION_PREFERENCE_LABELS[state.effective]}运行`;
  }
  return `当前为${MOTION_PREFERENCE_LABELS[state.effective]}：${MOTION_PREFERENCE_DESCRIPTIONS[state.effective]}`;
}

/**
 * Hydrates all `[data-motion-pref-group]` motion switchers within `root`
 * (e.g., on `/design-preview`, footer bar, or settings panels) with accessible
 * radiogroup keyboard support, haptics, and screen-reader announcements.
 */
export function mountMotionPreferenceControls(root: ParentNode = document): () => void {
  const releaseInit = initMotionPreferences();
  if (typeof document === "undefined") {
    return releaseInit;
  }

  const groups = Array.from(root.querySelectorAll<HTMLElement>("[data-motion-pref-group]"));
  if (groups.length === 0) {
    return releaseInit;
  }

  const cleanups: Array<() => void> = [releaseInit];
  const groupRecords: Array<{
    group: HTMLElement;
    buttons: HTMLButtonElement[];
    statusEls: HTMLElement[];
  }> = [];

  for (const group of groups) {
    group.classList.add("tp-motion-pref-group");
    if (!group.getAttribute("role")) {
      group.setAttribute("role", "radiogroup");
    }
    if (!group.getAttribute("aria-label") && !group.getAttribute("aria-labelledby")) {
      group.setAttribute("aria-label", "动效偏好设置");
    }

    const buttons = ensureGroupButtons(group);
    const barHost = group.closest<HTMLElement>(".tp-motion-pref-bar") ?? group.parentElement;
    const statusEls = barHost
      ? Array.from(barHost.querySelectorAll<HTMLElement>("[data-motion-pref-status], [data-motion-pref-readout]"))
      : [];

    const selectPreference = (pref: MotionPreference) => {
      triggerHaptic("switch");
      const next = setMotionPreference(pref);
      if (next.constrainedByOs) {
        announceToScreenReader(
          `已选择${MOTION_PREFERENCE_LABELS[next.preference]}，因系统开启减少动态效果，当前仍按${MOTION_PREFERENCE_LABELS[next.effective]}运行`,
          "polite",
        );
      } else {
        announceToScreenReader(
          `动效偏好已切换为${MOTION_PREFERENCE_LABELS[next.effective]}`,
          "polite",
        );
      }
    };

    const onClick = (ev: MouseEvent) => {
      const target = ev.target as HTMLElement | null;
      const btn = target?.closest<HTMLButtonElement>("button");
      if (!btn || !group.contains(btn)) return;
      const pref = readButtonPreference(btn);
      if (!pref) return;
      selectPreference(pref);
    };

    const onKeyDown = (ev: KeyboardEvent) => {
      const activeIdx = buttons.findIndex((btn) => btn === document.activeElement);
      if (activeIdx < 0) return;

      let nextIdx = -1;
      if (ev.key === "ArrowRight" || ev.key === "ArrowDown") {
        nextIdx = (activeIdx + 1) % buttons.length;
      } else if (ev.key === "ArrowLeft" || ev.key === "ArrowUp") {
        nextIdx = (activeIdx - 1 + buttons.length) % buttons.length;
      } else if (ev.key === "Home") {
        nextIdx = 0;
      } else if (ev.key === "End") {
        nextIdx = buttons.length - 1;
      } else if (ev.key === " " || ev.key === "Enter") {
        const currentBtn = buttons[activeIdx];
        const pref = currentBtn ? readButtonPreference(currentBtn) : null;
        if (pref) {
          ev.preventDefault();
          selectPreference(pref);
        }
        return;
      }

      if (nextIdx >= 0) {
        const nextBtn = buttons[nextIdx];
        const nextPref = nextBtn ? readButtonPreference(nextBtn) : null;
        if (nextBtn && nextPref) {
          ev.preventDefault();
          nextBtn.focus();
          selectPreference(nextPref);
        }
      }
    };

    group.addEventListener("click", onClick);
    group.addEventListener("keydown", onKeyDown);

    cleanups.push(() => {
      group.removeEventListener("click", onClick);
      group.removeEventListener("keydown", onKeyDown);
    });

    groupRecords.push({ group, buttons, statusEls });
  }

  const syncUi = (state: MotionPreferenceState) => {
    const summaryText = formatStatusSummary(state);

    for (const record of groupRecords) {
      record.group.dataset.motionEffective = state.effective;
      record.group.dataset.motionConstrained = state.constrainedByOs ? "true" : "false";

      for (const btn of record.buttons) {
        const pref = readButtonPreference(btn);
        if (!pref) continue;
        const isSelected = pref === state.preference;
        const isEffective = pref === state.effective;

        btn.setAttribute("role", "radio");
        btn.setAttribute("aria-checked", isSelected ? "true" : "false");
        btn.dataset.active = isSelected ? "true" : "false";
        btn.dataset.effective = isEffective ? "true" : "false";
        btn.tabIndex = isSelected ? 0 : -1;
      }

      for (const statusEl of record.statusEls) {
        statusEl.textContent = summaryText;
        statusEl.dataset.constrained = state.constrainedByOs ? "true" : "false";
      }
    }
  };

  syncUi(getMotionPreferenceState());
  const unsubChange = onMotionPreferenceChange(syncUi);
  cleanups.push(unsubChange);

  return () => {
    for (const cleanup of cleanups) {
      cleanup();
    }
  };
}
