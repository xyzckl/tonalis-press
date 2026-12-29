/**
 * Tonalis Press — Interactive File Upload Dropzone Demo Controller
 * - Supports drag-and-drop highlight, native file picker, and one-click sample upload simulation
 * - Client-side file type & size checks with plain-Chinese actionable error messages
 * - Smooth spring-animated progress bar (aria-valuenow), Cancel / Retry / Reset states
 * - Reduced-motion aware with zero leaked timers or listeners
 */
import { SPRING_PRESETS, SpringAnimator, globalScheduler } from "../engine/spring";
import { triggerHaptic } from "../engine/haptics";

type UploadState = "idle" | "uploading" | "success" | "error" | "cancelled";

interface UploadCandidate {
  name: string;
  sizeBytes: number;
  mimeType: string;
}

function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function matchesAcceptRule(file: UploadCandidate, acceptRaw: string): boolean {
  const rules = acceptRaw
    .split(",")
    .map((r) => r.trim().toLowerCase())
    .filter(Boolean);
  if (rules.length === 0) return true;

  const lowerName = file.name.toLowerCase();
  const lowerMime = file.mimeType.toLowerCase();

  for (const rule of rules) {
    if (rule === "*/*") return true;
    if (rule.startsWith(".") && lowerName.endsWith(rule)) return true;
    if (rule.endsWith("/*")) {
      const prefix = rule.slice(0, -1);
      if (lowerMime.startsWith(prefix)) return true;
    } else if (lowerMime === rule) {
      return true;
    }
  }
  return false;
}

export function mountUploadDropzones(root: ParentNode = document): () => void {
  const zones = Array.from(root.querySelectorAll<HTMLElement>("[data-upload-dropzone]"));
  if (zones.length === 0) return () => {};

  const cleanups: Array<() => void> = [];

  for (const zone of zones) {
    const fileInput = zone.querySelector<HTMLInputElement>('[data-upload-input], input[type="file"]');
    const pickBtn = zone.querySelector<HTMLButtonElement>("[data-upload-pick]");
    const simulateBtn = zone.querySelector<HTMLButtonElement>("[data-upload-simulate]");
    const cancelBtn = zone.querySelector<HTMLButtonElement>("[data-upload-cancel]");
    const retryBtn = zone.querySelector<HTMLButtonElement>("[data-upload-retry]");
    const resetBtn = zone.querySelector<HTMLButtonElement>("[data-upload-reset]");
    const progressEl = zone.querySelector<HTMLElement>("[data-upload-progress]");
    const progressFill = zone.querySelector<HTMLElement>("[data-upload-progress-fill]");
    const progressText = zone.querySelector<HTMLElement>("[data-upload-percent]");
    const statusEl = zone.querySelector<HTMLElement>("[data-upload-status]");
    const fileInfoEl = zone.querySelector<HTMLElement>("[data-upload-file-info]");

    const maxMbRaw = Number.parseFloat(zone.dataset.maxSizeMb || "5");
    const maxBytes = (Number.isFinite(maxMbRaw) && maxMbRaw > 0 ? maxMbRaw : 5) * 1024 * 1024;
    const acceptAttr = zone.dataset.accept || fileInput?.accept || "image/*,.pdf,.md,.txt,.json";

    let state: UploadState = "idle";
    let lastCandidate: UploadCandidate | null = null;
    let stepTimer: number | null = null;
    let targetProgress = 0;
    let dragDepth = 0;

    const progressSpring = new SpringAnimator({
      initial: 0,
      config: SPRING_PRESETS.effectsDefault,
      onUpdate: (pct) => {
        const clamped = Math.max(0, Math.min(100, pct));
        if (progressEl) {
          progressEl.setAttribute("aria-valuenow", String(Math.round(clamped)));
        }
        if (progressFill) {
          progressFill.style.width = `${clamped.toFixed(1)}%`;
        }
        if (progressText) {
          progressText.textContent = `${Math.round(clamped)}%`;
        }
      },
    });

    const clearTimer = () => {
      if (stepTimer !== null) {
        window.clearInterval(stepTimer);
        stepTimer = null;
      }
    };

    const syncControls = (nextState: UploadState, statusMsg: string) => {
      state = nextState;
      zone.dataset.uploadState = nextState;

      if (statusEl) {
        statusEl.textContent = statusMsg;
      }
      if (cancelBtn) {
        cancelBtn.hidden = nextState !== "uploading";
        cancelBtn.disabled = nextState !== "uploading";
      }
      if (retryBtn) {
        const canRetry = (nextState === "error" || nextState === "cancelled") && lastCandidate !== null;
        retryBtn.hidden = !canRetry;
        retryBtn.disabled = !canRetry;
      }
      if (resetBtn) {
        resetBtn.hidden = nextState === "idle" || nextState === "uploading";
      }
    };

    const setProgress = (pct: number, immediate = false) => {
      targetProgress = Math.max(0, Math.min(100, pct));
      if (immediate || globalScheduler.isReducedMotion()) {
        progressSpring.setImmediate(targetProgress);
      } else {
        progressSpring.setTarget(targetProgress);
      }
    };

    const startUpload = (candidate: UploadCandidate) => {
      clearTimer();
      lastCandidate = candidate;
      if (fileInfoEl) {
        fileInfoEl.textContent = `${candidate.name} · ${formatFileSize(candidate.sizeBytes)}`;
      }

      if (!matchesAcceptRule(candidate, acceptAttr)) {
        setProgress(0, true);
        syncControls("error", "暂不支持该文件格式，请选择图片、文档或配置文件后再试。");
        return;
      }

      if (candidate.sizeBytes > maxBytes) {
        setProgress(0, true);
        syncControls(
          "error",
          `文件体积超过 ${Math.round(maxBytes / (1024 * 1024))} MB 限制，请压缩文件后重新上传。`,
        );
        return;
      }

      setProgress(0, true);
      syncControls("uploading", `正在上传「${candidate.name}」…`);

      if (globalScheduler.isReducedMotion()) {
        setProgress(100, true);
        syncControls("success", `「${candidate.name}」已完成上传演示。`);
        return;
      }

      let currentStep = 0;
      const checkpoints = [22, 48, 74, 92, 100];
      stepTimer = window.setInterval(() => {
        if (state !== "uploading") {
          clearTimer();
          return;
        }
        const nextPct = checkpoints[currentStep] ?? 100;
        currentStep += 1;
        setProgress(nextPct, false);

        if (nextPct >= 100) {
          clearTimer();
          syncControls("success", `「${candidate.name}」已完成上传演示。`);
          triggerHaptic("switch");
          zone.dispatchEvent(
            new CustomEvent("tp:upload-complete", {
              bubbles: true,
              detail: { file: candidate },
            }),
          );
        }
      }, 240);
    };

    const onDragEnter = (ev: DragEvent) => {
      ev.preventDefault();
      dragDepth += 1;
      zone.dataset.dragover = "true";
    };

    const onDragOver = (ev: DragEvent) => {
      ev.preventDefault();
      if (ev.dataTransfer) {
        ev.dataTransfer.dropEffect = "copy";
      }
      zone.dataset.dragover = "true";
    };

    const onDragLeave = (ev: DragEvent) => {
      ev.preventDefault();
      dragDepth = Math.max(0, dragDepth - 1);
      if (dragDepth === 0) {
        zone.dataset.dragover = "false";
      }
    };

    const onDrop = (ev: DragEvent) => {
      ev.preventDefault();
      dragDepth = 0;
      zone.dataset.dragover = "false";
      const file = ev.dataTransfer?.files?.[0];
      if (!file) return;
      triggerHaptic("tap");
      startUpload({
        name: file.name,
        sizeBytes: file.size,
        mimeType: file.type,
      });
    };

    const onFileInputChange = () => {
      const file = fileInput?.files?.[0];
      if (!file) return;
      triggerHaptic("tap");
      startUpload({
        name: file.name,
        sizeBytes: file.size,
        mimeType: file.type,
      });
    };

    const onPickClick = () => {
      triggerHaptic("tap");
      fileInput?.click();
    };

    const onSimulateClick = () => {
      triggerHaptic("tap");
      startUpload({
        name: zone.dataset.sampleName || "cover-preview.webp",
        sizeBytes: Number.parseInt(zone.dataset.sampleBytes || "1428480", 10) || 1428480,
        mimeType: zone.dataset.sampleMime || "image/webp",
      });
    };

    const onCancelClick = () => {
      if (state !== "uploading") return;
      clearTimer();
      triggerHaptic("tap");
      syncControls("cancelled", "已取消当前上传，可随时点击重试。");
    };

    const onRetryClick = () => {
      if (!lastCandidate) return;
      triggerHaptic("tap");
      startUpload(lastCandidate);
    };

    const onResetClick = () => {
      clearTimer();
      triggerHaptic("tap");
      lastCandidate = null;
      if (fileInput) fileInput.value = "";
      if (fileInfoEl) fileInfoEl.textContent = "尚未选择文件";
      setProgress(0, true);
      syncControls("idle", "拖拽文件到此处，或点击下方按钮选择文件");
    };

    zone.dataset.dragover = "false";
    if (progressEl) {
      progressEl.setAttribute("aria-valuemin", "0");
      progressEl.setAttribute("aria-valuemax", "100");
      progressEl.setAttribute("aria-valuenow", "0");
    }
    syncControls("idle", statusEl?.textContent || "拖拽文件到此处，或点击下方按钮选择文件");

    zone.addEventListener("dragenter", onDragEnter);
    zone.addEventListener("dragover", onDragOver);
    zone.addEventListener("dragleave", onDragLeave);
    zone.addEventListener("drop", onDrop);
    fileInput?.addEventListener("change", onFileInputChange);
    pickBtn?.addEventListener("click", onPickClick);
    simulateBtn?.addEventListener("click", onSimulateClick);
    cancelBtn?.addEventListener("click", onCancelClick);
    retryBtn?.addEventListener("click", onRetryClick);
    resetBtn?.addEventListener("click", onResetClick);

    cleanups.push(() => {
      clearTimer();
      progressSpring.stop();
      zone.removeEventListener("dragenter", onDragEnter);
      zone.removeEventListener("dragover", onDragOver);
      zone.removeEventListener("dragleave", onDragLeave);
      zone.removeEventListener("drop", onDrop);
      fileInput?.removeEventListener("change", onFileInputChange);
      pickBtn?.removeEventListener("click", onPickClick);
      simulateBtn?.removeEventListener("click", onSimulateClick);
      cancelBtn?.removeEventListener("click", onCancelClick);
      retryBtn?.removeEventListener("click", onRetryClick);
      resetBtn?.removeEventListener("click", onResetClick);
    });
  }

  return () => {
    for (const fn of cleanups) fn();
  };
}
