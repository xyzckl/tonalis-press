/**
 * Tonalis Press — Interactive Component Museum Quick-Control Bar
 * Mounted exclusively on `/design-preview` pages (when `[data-museum-explorer]` exists).
 * Enables live theme seed switching, Monet style preview, surface opacity preview,
 * motion preference syncing, shareable preview URL copying, and live motion diagnostics.
 */
import type { MonetVariant } from "../../shared/types";
import { applyMonetTokensSmoothly, getActiveTheme, getCurrentMonetState } from "../engine/theme";
import { getMotionPreference, setMotionPreference, type MotionPreference } from "../engine/motion-prefs";
import { getMotionDebugSnapshot } from "../engine/diagnostics";
import { triggerHaptic } from "../engine/haptics";

interface QuickSeedPreset {
  id: string;
  label: string;
  seed: string;
  variant: MonetVariant;
}

const MUSEUM_SEED_PRESETS: readonly QuickSeedPreset[] = [
  { id: "cobalt", label: "晴空蓝", seed: "#4f639a", variant: "expressive" },
  { id: "sage", label: "松针绿", seed: "#3d7a5c", variant: "tonal_spot" },
  { id: "amber", label: "暖琥珀", seed: "#b06d2c", variant: "vibrant" },
  { id: "plum", label: "暮梅紫", seed: "#82558c", variant: "expressive" },
  { id: "coral", label: "珊瑚绯", seed: "#b84f5e", variant: "fidelity" },
  { id: "slate", label: "青石灰", seed: "#556878", variant: "neutral" },
];

const VARIANT_LABELS: ReadonlyArray<{ id: MonetVariant; label: string }> = [
  { id: "expressive", label: "灵动撞色" },
  { id: "tonal_spot", label: "均衡自然" },
  { id: "vibrant", label: "鲜明活力" },
  { id: "fidelity", label: "忠实原色" },
  { id: "neutral", label: "素雅中性" },
];

const MOTION_PREF_OPTIONS: ReadonlyArray<{ id: MotionPreference; label: string }> = [
  { id: "full", label: "完整动画" },
  { id: "reduced", label: "精简动效" },
  { id: "off", label: "关闭动效" },
];

function isValidHex6(raw: string | null): raw is string {
  return Boolean(raw && /^#[0-9a-fA-F]{6}$/.test(raw));
}

function isValidVariant(raw: string | null): raw is MonetVariant {
  return Boolean(raw && VARIANT_LABELS.some((v) => v.id === raw));
}

function applyUrlPreviewOverrides(): void {
  if (typeof window === "undefined") return;
  try {
    const params = new URLSearchParams(window.location.search);
    const seedParam = params.get("seed");
    const variantParam = params.get("variant");
    const modeParam = params.get("mode");
    const contrastParam = params.get("contrast");

    if (modeParam === "dark" || modeParam === "light") {
      document.documentElement.dataset.theme = modeParam;
      document.documentElement.style.colorScheme = modeParam;
    }

    const current = getCurrentMonetState();
    const nextSeed = isValidHex6(seedParam) ? seedParam : current.seed;
    const nextVariant = isValidVariant(variantParam) ? variantParam : current.variant;
    const parsedContrast = contrastParam !== null ? Number.parseFloat(contrastParam) : current.contrast;
    const nextContrast =
      Number.isFinite(parsedContrast) && parsedContrast >= -1 && parsedContrast <= 1
        ? parsedContrast
        : current.contrast;

    if (seedParam || variantParam || contrastParam || modeParam) {
      applyMonetTokensSmoothly(nextSeed, nextVariant, nextContrast, true);
    }
  } catch {
    // Ignore malformed URL query parameters gracefully
  }
}

function buildShareablePreviewUrl(): string {
  const url = new URL(window.location.href);
  const state = getCurrentMonetState();
  const mode = getActiveTheme();
  url.searchParams.set("seed", state.seed);
  url.searchParams.set("variant", state.variant);
  url.searchParams.set("mode", mode);
  if (Math.abs(state.contrast) > 0.01) {
    url.searchParams.set("contrast", state.contrast.toFixed(1));
  } else {
    url.searchParams.delete("contrast");
  }
  return url.toString();
}

function createToolbarElement(): HTMLElement {
  const bar = document.createElement("aside");
  bar.className = "tp-museum-livebar";
  bar.setAttribute("data-museum-livebar", "true");
  bar.setAttribute("aria-label", "组件博物馆实时外观试色栏");

  const current = getCurrentMonetState();
  const currentPref = getMotionPreference();

  const swatchesHtml = MUSEUM_SEED_PRESETS.map(
    (p) =>
      `<button type="button" class="tp-museum-swatch" data-live-seed="${p.seed}" data-live-variant="${p.variant}" title="${p.label}（${p.seed}）" aria-label="试色：${p.label}" style="--tp-swatch-preview:${p.seed}"><span>${p.label}</span></button>`,
  ).join("");

  const variantOptionsHtml = VARIANT_LABELS.map(
    (v) =>
      `<option value="${v.id}"${v.id === current.variant ? " selected" : ""}>${v.label}</option>`,
  ).join("");

  const motionButtonsHtml = MOTION_PREF_OPTIONS.map(
    (opt) =>
      `<button type="button" class="tp-chip tp-chip--surface" data-live-motion="${opt.id}" aria-pressed="${opt.id === currentPref ? "true" : "false"}">${opt.label}</button>`,
  ).join("");

  bar.innerHTML = `
    <div class="tp-museum-livebar-head">
      <div class="tp-museum-livebar-title">
        <strong>实时外观试色栏</strong>
        <span class="tp-museum-livebar-hint" data-live-status>点击色块即时切换全页动态取色</span>
      </div>
      <div class="tp-museum-livebar-actions">
        <button type="button" class="tp-btn tp-btn--tonal tp-btn--sm" data-live-copy-url>复制当前配色链接</button>
        <button type="button" class="tp-btn tp-btn--outlined tp-btn--sm" data-live-toggle-collapse aria-expanded="true">收起</button>
      </div>
    </div>
    <div class="tp-museum-livebar-body" data-live-body>
      <div class="tp-museum-livebar-group">
        <span class="tp-museum-livebar-label">快捷试色</span>
        <div class="tp-museum-swatches" role="group" aria-label="快捷主题试色">${swatchesHtml}</div>
      </div>
      <div class="tp-museum-livebar-group">
        <label class="tp-museum-livebar-label" for="tp-live-variant-sel">配色风格</label>
        <select id="tp-live-variant-sel" class="tp-input tp-museum-livebar-select" data-live-variant-select>${variantOptionsHtml}</select>
        <label class="tp-museum-livebar-label" for="tp-live-opacity-range">卡片不透明度 <span class="tp-mono" data-live-opacity-val>94%</span></label>
        <input id="tp-live-opacity-range" type="range" min="0.72" max="1" step="0.02" value="0.94" data-live-opacity-range />
      </div>
      <div class="tp-museum-livebar-group">
        <span class="tp-museum-livebar-label">动效强度</span>
        <div class="tp-museum-motion-group" role="group" aria-label="动效偏好">${motionButtonsHtml}</div>
        <span class="tp-chip tp-chip--secondary tp-mono" data-live-diag>活跃循环 0 · 0 fps</span>
      </div>
    </div>
  `;

  return bar;
}

/**
 * Mounts the Component Museum interactive live toolbar when `/design-preview` is rendered.
 * Returns a cleanup function that detaches listeners and stops diagnostic polling.
 */
export function mountMuseumLiveToolbar(root: Document = document): () => void {
  const explorerHost = root.querySelector<HTMLElement>("[data-museum-explorer]");
  if (!explorerHost) return () => {};
  if (root.querySelector("[data-museum-livebar]")) return () => {};

  applyUrlPreviewOverrides();

  const bar = createToolbarElement();
  explorerHost.parentElement?.insertBefore(bar, explorerHost);

  const statusEl = bar.querySelector("[data-live-status]") as HTMLElement | null;
  const bodyEl = bar.querySelector("[data-live-body]") as HTMLElement | null;
  const variantSelect = bar.querySelector("[data-live-variant-select]") as HTMLSelectElement | null;
  const opacityRange = bar.querySelector("[data-live-opacity-range]") as HTMLInputElement | null;
  const opacityValEl = bar.querySelector("[data-live-opacity-val]") as HTMLElement | null;
  const diagEl = bar.querySelector("[data-live-diag]") as HTMLElement | null;

  const announceStatus = (msg: string) => {
    if (statusEl) statusEl.textContent = msg;
  };

  const syncActiveSwatches = () => {
    const state = getCurrentMonetState();
    bar.querySelectorAll<HTMLButtonElement>("[data-live-seed]").forEach((btn) => {
      const match = btn.dataset.liveSeed?.toLowerCase() === state.seed.toLowerCase();
      btn.setAttribute("aria-pressed", match ? "true" : "false");
    });
    if (variantSelect && variantSelect.value !== state.variant) {
      variantSelect.value = state.variant;
    }
  };

  const syncMotionButtons = () => {
    const pref = getMotionPreference();
    bar.querySelectorAll<HTMLButtonElement>("[data-live-motion]").forEach((btn) => {
      btn.setAttribute("aria-pressed", btn.dataset.liveMotion === pref ? "true" : "false");
    });
  };

  const onBarClick = async (ev: Event) => {
    const target = ev.target as HTMLElement | null;
    if (!target) return;

    const swatchBtn = target.closest<HTMLButtonElement>("[data-live-seed]");
    if (swatchBtn) {
      triggerHaptic("tap");
      const seed = swatchBtn.dataset.liveSeed || "#4f639a";
      const variant = (swatchBtn.dataset.liveVariant as MonetVariant) || getCurrentMonetState().variant;
      const state = getCurrentMonetState();
      applyMonetTokensSmoothly(seed, variant, state.contrast, false);
      syncActiveSwatches();
      announceStatus(`已切换主题试色：${swatchBtn.textContent?.trim() || seed}`);
      return;
    }

    const motionBtn = target.closest<HTMLButtonElement>("[data-live-motion]");
    if (motionBtn) {
      triggerHaptic("toggle");
      const pref = motionBtn.dataset.liveMotion as MotionPreference;
      setMotionPreference(pref);
      syncMotionButtons();
      announceStatus(`已切换动效偏好：${motionBtn.textContent?.trim()}`);
      return;
    }

    const copyBtn = target.closest<HTMLButtonElement>("[data-live-copy-url]");
    if (copyBtn) {
      triggerHaptic("tap");
      const shareUrl = buildShareablePreviewUrl();
      try {
        await navigator.clipboard.writeText(shareUrl);
        announceStatus("已复制带当前配色的预览链接");
      } catch {
        announceStatus("当前环境不支持自动复制，请直接复制地址栏链接");
      }
      return;
    }

    const toggleBtn = target.closest<HTMLButtonElement>("[data-live-toggle-collapse]");
    if (toggleBtn && bodyEl) {
      const expanded = toggleBtn.getAttribute("aria-expanded") !== "false";
      const nextExpanded = !expanded;
      toggleBtn.setAttribute("aria-expanded", nextExpanded ? "true" : "false");
      toggleBtn.textContent = nextExpanded ? "收起" : "展开试色";
      bodyEl.hidden = !nextExpanded;
    }
  };

  const onVariantChange = () => {
    if (!variantSelect) return;
    const state = getCurrentMonetState();
    applyMonetTokensSmoothly(state.seed, variantSelect.value as MonetVariant, state.contrast, false);
    syncActiveSwatches();
    announceStatus(`已切换配色风格：${variantSelect.options[variantSelect.selectedIndex]?.text || ""}`);
  };

  const onOpacityInput = () => {
    if (!opacityRange) return;
    const num = Number.parseFloat(opacityRange.value);
    if (!Number.isFinite(num)) return;
    document.documentElement.style.setProperty("--tp-surface-opacity", num.toFixed(2));
    if (opacityValEl) opacityValEl.textContent = `${Math.round(num * 100)}%`;
  };

  const updateDiagnostics = () => {
    if (!diagEl || document.hidden) return;
    const snap = getMotionDebugSnapshot();
    const loops = snap.activeManagedLoops;
    const fps = typeof snap.maxFps === "number" ? snap.maxFps : 60;
    diagEl.textContent = snap.pausedByReducedMotion
      ? "精简模式 · 0 后台循环"
      : `活跃循环 ${loops} · 上限 ${fps} fps`;
  };

  bar.addEventListener("click", onBarClick);
  variantSelect?.addEventListener("change", onVariantChange);
  opacityRange?.addEventListener("input", onOpacityInput);
  window.addEventListener("tp:theme-updated", syncActiveSwatches);
  window.addEventListener("tp:motion-pref-changed", syncMotionButtons);

  syncActiveSwatches();
  syncMotionButtons();
  updateDiagnostics();

  const timerId = window.setInterval(updateDiagnostics, 2000);

  return () => {
    window.clearInterval(timerId);
    bar.removeEventListener("click", onBarClick);
    variantSelect?.removeEventListener("change", onVariantChange);
    opacityRange?.removeEventListener("input", onOpacityInput);
    window.removeEventListener("tp:theme-updated", syncActiveSwatches);
    window.removeEventListener("tp:motion-pref-changed", syncMotionButtons);
    bar.remove();
  };
}
