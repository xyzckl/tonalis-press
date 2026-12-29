/**
 * Tonalis Press — Motion Lifecycle Diagnostics & Museum Controls
 * - Exposes window.__tpMotionDebug for automated tests and developer inspection
 * - Hydrates [data-motion-diagnostics] readouts in plain Chinese without adding RAF overhead
 * - Wires Pause / Resume / Replay controls for looping museum demonstrations
 */
import {
  type MotionDiagnosticsSnapshot,
  type MotionPauseReason,
  globalScheduler,
} from "./spring";
import {
  getManagedAnimations,
  isMuseumLoopsPaused,
  onManagedAnimationsChange,
  replayAllMuseumLoops,
  setAllMuseumLoopsPaused,
} from "./lifecycle";
import { triggerHaptic } from "./haptics";

export interface MotionDebugSnapshot extends MotionDiagnosticsSnapshot {
  managedLoops: number;
  activeManagedLoops: number;
  museumPaused: boolean;
}

export interface MotionDebugApi {
  getSnapshot: () => MotionDebugSnapshot;
  pauseLoops: () => void;
  resumeLoops: () => void;
  replayLoops: () => void;
}

declare global {
  interface Window {
    __tpMotionDebug?: MotionDebugApi;
  }
}

export function formatPauseReasonZh(reason: MotionPauseReason): string {
  switch (reason) {
    case "none":
      return "正常运行中";
    case "idle":
      return "空闲自动休眠";
    case "hidden":
      return "页面切换至后台已暂停";
    case "reduced_motion":
      return "已遵循减少动态效果设置";
    case "pagehide":
      return "页面离开已停止";
    case "manual":
      return "已手动暂停循环演示";
  }
}

export function getMotionDebugSnapshot(): MotionDebugSnapshot {
  const base = globalScheduler.getDiagnosticsSnapshot();
  const managed = getManagedAnimations();
  let activeManagedLoops = 0;
  for (const ctrl of managed) {
    if (ctrl.isActive()) activeManagedLoops += 1;
  }
  return {
    ...base,
    managedLoops: managed.length,
    activeManagedLoops,
    museumPaused: isMuseumLoopsPaused(),
  };
}

export function installMotionDebugApi(): MotionDebugApi {
  const api: MotionDebugApi = {
    getSnapshot: getMotionDebugSnapshot,
    pauseLoops: () => {
      setAllMuseumLoopsPaused(true);
    },
    resumeLoops: () => {
      setAllMuseumLoopsPaused(false);
    },
    replayLoops: () => {
      replayAllMuseumLoops();
    },
  };

  if (typeof window !== "undefined") {
    window.__tpMotionDebug = api;
  }
  return api;
}

function ensureDiagnosticsMarkup(panel: HTMLElement): void {
  const hasExistingSlots = Boolean(
    panel.querySelector("[data-diag-active], [data-motion-diag-active]"),
  );
  if (hasExistingSlots) return;

  const grid = document.createElement("div");
  grid.className = "tp-diag-grid";

  const metrics: Array<{ label: string; attr: string; initial: string }> = [
    { label: "当前活跃动画数", attr: "data-diag-active", initial: "0" },
    { label: "实时帧率", attr: "data-diag-fps", initial: "0 帧/秒" },
    { label: "离屏已暂停数", attr: "data-diag-offscreen", initial: "0" },
    { label: "当前暂停原因", attr: "data-diag-reason", initial: "空闲自动休眠" },
  ];

  for (const m of metrics) {
    const item = document.createElement("div");
    item.className = "tp-diag-item";

    const labelEl = document.createElement("span");
    labelEl.className = "tp-diag-label";
    labelEl.textContent = m.label;

    const valueEl = document.createElement("strong");
    valueEl.className = "tp-diag-value";
    valueEl.setAttribute(m.attr, "");
    valueEl.textContent = m.initial;

    item.appendChild(labelEl);
    item.appendChild(valueEl);
    grid.appendChild(item);
  }

  const actions = document.createElement("div");
  actions.className = "tp-diag-actions";

  const pauseBtn = document.createElement("button");
  pauseBtn.type = "button";
  pauseBtn.className = "tp-btn tp-btn--tonal tp-btn--sm tp-press-morph";
  pauseBtn.setAttribute("data-motion-pause-btn", "");
  pauseBtn.setAttribute("aria-pressed", "false");
  pauseBtn.textContent = "暂停循环演示";

  const replayBtn = document.createElement("button");
  replayBtn.type = "button";
  replayBtn.className = "tp-btn tp-btn--outlined tp-btn--sm tp-press-morph";
  replayBtn.setAttribute("data-motion-replay-btn", "");
  replayBtn.textContent = "重播一次";

  actions.appendChild(pauseBtn);
  actions.appendChild(replayBtn);
  panel.appendChild(grid);
  panel.appendChild(actions);
}

export function mountMotionDiagnostics(root: ParentNode = document): () => void {
  installMotionDebugApi();

  const panels = Array.from(root.querySelectorAll<HTMLElement>("[data-motion-diagnostics]"));
  const cleanups: Array<() => void> = [];

  for (const panel of panels) {
    ensureDiagnosticsMarkup(panel);
  }

  const pauseButtons = Array.from(root.querySelectorAll<HTMLButtonElement>("[data-motion-pause-btn]"));
  const resumeButtons = Array.from(root.querySelectorAll<HTMLButtonElement>("[data-motion-resume-btn]"));
  const replayButtons = Array.from(root.querySelectorAll<HTMLButtonElement>("[data-motion-replay-btn]"));

  if (panels.length === 0 && pauseButtons.length === 0 && resumeButtons.length === 0 && replayButtons.length === 0) {
    return () => {};
  }

  const renderAll = () => {
    const snap = getMotionDebugSnapshot();
    const paused = snap.museumPaused;
    const reasonText =
      paused && snap.activeSubscribers === 0
        ? "已手动暂停循环演示"
        : formatPauseReasonZh(snap.lastPauseReason);
    const fpsText =
      snap.activeSubscribers > 0 && snap.measuredFps > 0
        ? `${Math.round(snap.measuredFps)} 帧/秒`
        : "0 帧/秒（已休眠）";

    for (const panel of panels) {
      const activeEl = panel.querySelector<HTMLElement>("[data-diag-active], [data-motion-diag-active]");
      const fpsEl = panel.querySelector<HTMLElement>("[data-diag-fps], [data-motion-diag-fps]");
      const offscreenEl = panel.querySelector<HTMLElement>(
        "[data-diag-offscreen], [data-motion-diag-offscreen]",
      );
      const reasonEl = panel.querySelector<HTMLElement>("[data-diag-reason], [data-motion-diag-reason]");
      const framesEl = panel.querySelector<HTMLElement>("[data-diag-frames], [data-motion-diag-frames]");

      if (activeEl) activeEl.textContent = `${snap.activeSubscribers} 个`;
      if (fpsEl) fpsEl.textContent = fpsText;
      if (offscreenEl) offscreenEl.textContent = `${snap.offscreenPausedCount} 个`;
      if (reasonEl) reasonEl.textContent = reasonText;
      if (framesEl) framesEl.textContent = String(snap.totalFrames);

      panel.dataset.motionState = snap.activeSubscribers > 0 ? "active" : "idle";
      panel.dataset.museumPaused = String(paused);
    }

    for (const btn of pauseButtons) {
      btn.setAttribute("aria-pressed", String(paused));
      btn.dataset.paused = String(paused);
      btn.textContent = paused ? "恢复播放" : "暂停循环演示";
    }
  };

  const onPauseClick = () => {
    triggerHaptic("switch");
    setAllMuseumLoopsPaused(!isMuseumLoopsPaused());
    renderAll();
  };

  const onResumeClick = () => {
    triggerHaptic("tap");
    setAllMuseumLoopsPaused(false);
    renderAll();
  };

  const onReplayClick = () => {
    triggerHaptic("tap");
    replayAllMuseumLoops();
    renderAll();
  };

  for (const btn of pauseButtons) {
    btn.addEventListener("click", onPauseClick);
  }
  for (const btn of resumeButtons) {
    btn.addEventListener("click", onResumeClick);
  }
  for (const btn of replayButtons) {
    btn.addEventListener("click", onReplayClick);
  }

  cleanups.push(() => {
    for (const btn of pauseButtons) btn.removeEventListener("click", onPauseClick);
    for (const btn of resumeButtons) btn.removeEventListener("click", onResumeClick);
    for (const btn of replayButtons) btn.removeEventListener("click", onReplayClick);
  });

  const unsubManaged = onManagedAnimationsChange(renderAll);
  const unsubReduced = globalScheduler.onReducedMotionChange(renderAll);
  cleanups.push(unsubManaged, unsubReduced);

  const onVisibility = () => renderAll();
  if (typeof document !== "undefined") {
    document.addEventListener("visibilitychange", onVisibility);
    cleanups.push(() => document.removeEventListener("visibilitychange", onVisibility));
  }

  // Only poll gently when at least one diagnostics panel is visible in viewport (never holds RAF open)
  let pollTimer: number | null = null;
  const visiblePanels = new Set<Element>();

  const syncPolling = () => {
    const shouldPoll = visiblePanels.size > 0 && (typeof document === "undefined" || !document.hidden);
    if (shouldPoll && pollTimer === null && typeof window !== "undefined") {
      renderAll();
      pollTimer = window.setInterval(renderAll, 400);
    } else if (!shouldPoll && pollTimer !== null && typeof window !== "undefined") {
      window.clearInterval(pollTimer);
      pollTimer = null;
    }
  };

  if (panels.length > 0 && typeof IntersectionObserver !== "undefined") {
    const io = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            visiblePanels.add(entry.target);
          } else {
            visiblePanels.delete(entry.target);
          }
        }
        syncPolling();
      },
      { rootMargin: "48px 0px", threshold: 0 },
    );
    for (const panel of panels) io.observe(panel);
    cleanups.push(() => {
      io.disconnect();
      if (pollTimer !== null && typeof window !== "undefined") {
        window.clearInterval(pollTimer);
        pollTimer = null;
      }
    });
  } else if (panels.length > 0 && typeof window !== "undefined") {
    pollTimer = window.setInterval(renderAll, 500);
    cleanups.push(() => {
      if (pollTimer !== null) {
        window.clearInterval(pollTimer);
        pollTimer = null;
      }
    });
  }

  renderAll();

  return () => {
    for (const fn of cleanups) fn();
  };
}
