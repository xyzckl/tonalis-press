import React, { useDeferredValue, useEffect, useMemo, useState } from "react";
import type {
  FontSourceMode,
  MaxFpsSetting,
  MonetVariant,
  RandomWallpaperPersistence,
  SiteSettings,
  ThemeConfig,
  ThemePresetSlot,
  TypographyDensity,
  WallpaperMode,
} from "../../shared/types";
import {
  MONET_VARIANTS,
  evaluateThemeContrastAudit,
  extractCandidateSeedsFromRgba,
} from "../../shared/monet";
import { generateExtendedMd3Tokens } from "../../shared/color";
import { applyMonetTokensSmoothly } from "../../client/engine/theme";
import { globalScheduler } from "../../client/engine/spring";
import { configureHaptics } from "../../client/engine/haptics";
import { adminApi } from "../api";
import { Md3Switch } from "./Md3Controls";
import {
  ColorRoleInspector,
  ContrastAuditMatrix,
  HorizontalStateMatrix,
  MaterialPreviewGrid,
} from "./visual";

type PreviewUiState = "default" | "hover" | "focus" | "pressed" | "selected" | "disabled" | "error" | "success";
type BackdropSimMode = "solid" | "light_wp" | "dark_wp" | "vivid_wp";

const PREVIEW_STATES: Array<{ id: PreviewUiState; label: string }> = [
  { id: "default", label: "默认" },
  { id: "hover", label: "悬停" },
  { id: "focus", label: "焦点" },
  { id: "pressed", label: "按压" },
  { id: "selected", label: "选中" },
  { id: "disabled", label: "禁用" },
  { id: "error", label: "错误" },
  { id: "success", label: "成功" },
];

const BACKDROP_MODES: Array<{ id: BackdropSimMode; label: string; hex: string | null; cssBg: string }> = [
  { id: "solid", label: "纯色表面", hex: null, cssBg: "transparent" },
  {
    id: "light_wp",
    label: "亮色壁纸合成",
    hex: "#edf2f9",
    cssBg: "linear-gradient(135deg, #f5f8fc 0%, #dce6f5 52%, #e9eef7 100%)",
  },
  {
    id: "dark_wp",
    label: "暗色壁纸合成",
    hex: "#141923",
    cssBg: "linear-gradient(135deg, #0f131b 0%, #1d2638 55%, #111622 100%)",
  },
  {
    id: "vivid_wp",
    label: "高对比花纹合成",
    hex: "#2a4b8d",
    cssBg: "radial-gradient(circle at 20% 20%, #f0b86e 0%, transparent 45%), radial-gradient(circle at 80% 75%, #2a4b8d 0%, #172033 70%)",
  },
];

const FPS_OPTIONS: Array<{ value: MaxFpsSetting; label: string }> = [
  { value: 30, label: "30 fps" },
  { value: 60, label: "60 fps" },
  { value: 90, label: "90 fps" },
  { value: 120, label: "120 fps" },
  { value: "unlimited", label: "原生刷新率" },
];

export function VisualStudio({
  settings,
  onSaved,
  onOpenMediaPicker,
  onToast,
}: {
  settings: SiteSettings;
  onSaved: (next: SiteSettings) => void;
  onOpenMediaPicker?: (onSelect: (url: string) => void) => void;
  onToast: (msg: string) => void;
}) {
  const [theme, setTheme] = useState<ThemeConfig>({ ...settings.theme });
  const deferredTheme = useDeferredValue(theme);
  const [presetName, setPresetName] = useState("");
  const [extracting, setExtracting] = useState(false);
  const [saving, setSaving] = useState(false);
  const [previewState, setPreviewState] = useState<PreviewUiState>("default");
  const [inspectDark, setInspectDark] = useState(false);
  const [backdropMode, setBackdropMode] = useState<BackdropSimMode>(() =>
    settings.theme.wallpaperMode === "solid" ? "solid" : "light_wp",
  );

  const activeBackdrop = useMemo(
    () => BACKDROP_MODES.find((m) => m.id === backdropMode) ?? BACKDROP_MODES[0]!,
    [backdropMode],
  );

  const previewModes = useMemo(() => {
    const safeSeed = /^#[0-9a-fA-F]{6}$/.test(deferredTheme.seedColor) ? deferredTheme.seedColor : "#4f639a";
    const baseBrightness = Math.max(0.25, 1 - (Number.isFinite(deferredTheme.wallpaperDim) ? deferredTheme.wallpaperDim : 0.14));
    const effectiveSurfaceOp = Math.min(0.97, (Number.isFinite(deferredTheme.surfaceOpacity) ? deferredTheme.surfaceOpacity : 0.9) + 0.03);
    return ([false, true] as const).map((isDark) => {
      const t = generateExtendedMd3Tokens(safeSeed, deferredTheme.variant, isDark, deferredTheme.contrastLevel);
      const wpBrightness = isDark ? Math.max(0.22, baseBrightness - 0.14) : baseBrightness;
      const audit = evaluateThemeContrastAudit(t, {
        surfaceOpacity: effectiveSurfaceOp,
        backdropHex: activeBackdrop.hex,
        wallpaperBrightness: wpBrightness,
      });
      return {
        isDark,
        label: isDark ? "深色模式预览" : "浅色模式预览",
        wpBrightness,
        tokens: t,
        audit,
        tones: [
          {
            id: "surface",
            label: "常规表面",
            bg: audit.compositedSurfaceHex,
            fg: t["--md-sys-color-on-surface"]!,
            muted: t["--md-sys-color-on-surface-variant"]!,
          },
          {
            id: "primary",
            label: "重点主色",
            bg: t["--md-sys-color-primary-container"]!,
            fg: t["--md-sys-color-on-primary-container"]!,
            muted: t["--md-sys-color-on-primary-container"]!,
          },
          {
            id: "secondary",
            label: "柔和次色",
            bg: t["--md-sys-color-secondary-container"]!,
            fg: t["--md-sys-color-on-secondary-container"]!,
            muted: t["--md-sys-color-on-secondary-container"]!,
          },
          {
            id: "tertiary",
            label: "点睛强调",
            bg: t["--md-sys-color-tertiary-container"]!,
            fg: t["--md-sys-color-on-tertiary-container"]!,
            muted: t["--md-sys-color-on-tertiary-container"]!,
          },
          {
            id: "error",
            label: "警示提醒",
            bg: t["--md-sys-color-error-container"]!,
            fg: t["--md-sys-color-on-error-container"]!,
            muted: t["--md-sys-color-on-error-container"]!,
          },
        ],
      };
    });
  }, [
    deferredTheme.seedColor,
    deferredTheme.variant,
    deferredTheme.contrastLevel,
    deferredTheme.surfaceOpacity,
    deferredTheme.wallpaperDim,
    activeBackdrop,
  ]);

  const activeInspectMode = inspectDark ? previewModes[1]! : previewModes[0]!;

  useEffect(() => {
    setTheme({ ...settings.theme });
  }, [settings.theme]);

  const patchTheme = (partial: Partial<ThemeConfig>) => {
    const next = { ...theme, ...partial };
    setTheme(next);
    if (
      partial.seedColor !== undefined ||
      partial.variant !== undefined ||
      partial.contrastLevel !== undefined
    ) {
      applyMonetTokensSmoothly(next.seedColor, next.variant, next.contrastLevel, false);
    }
    if (partial.maxFps !== undefined) {
      globalScheduler.setMaxFps(next.maxFps);
    }
    if (partial.hapticsEnabled !== undefined || partial.iosHapticsEnabled !== undefined) {
      configureHaptics({ enabled: next.hapticsEnabled, iosEnabled: next.iosHapticsEnabled });
    }
  };

  /**
   * Pixel Wallpaper Picker experience:
   * Fetches wallpaper via SSRF-guarded /api/admin/wallpaper-proxy (or local path),
   * quantizes pixels via official Google QuantizerCelebi + Score.score,
   * and populates 3-4 distinct candidate seed colors for instant selection.
   */
  const extractSeedsFromWallpaper = async () => {
    if (!theme.wallpaperUrl.trim()) {
      onToast("请先输入壁纸图片 URL");
      return;
    }
    setExtracting(true);
    try {
      const src = theme.wallpaperUrl.startsWith("/")
        ? theme.wallpaperUrl
        : `/api/admin/wallpaper-proxy?url=${encodeURIComponent(theme.wallpaperUrl.trim())}`;

      const img = new Image();
      img.crossOrigin = "anonymous";
      await new Promise<void>((resolve, reject) => {
        img.onload = () => resolve();
        img.onerror = () => reject(new Error("无法加载该壁纸图片"));
        img.src = src;
      });

      const canvas = document.createElement("canvas");
      const maxDim = 128;
      const ratio = Math.min(maxDim / (img.naturalWidth || maxDim), maxDim / (img.naturalHeight || maxDim), 1);
      canvas.width = Math.max(16, Math.round((img.naturalWidth || maxDim) * ratio));
      canvas.height = Math.max(16, Math.round((img.naturalHeight || maxDim) * ratio));
      const ctx = canvas.getContext("2d", { willReadFrequently: true });
      if (!ctx) throw new Error("Canvas context unavailable");
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      const data = ctx.getImageData(0, 0, canvas.width, canvas.height).data;

      const candidates = extractCandidateSeedsFromRgba(
        data,
        4,
        theme.seedColor,
        canvas.width,
        canvas.height,
      );
      const best = candidates[0] || theme.seedColor;
      patchTheme({ candidateSeeds: candidates, seedColor: best });
      onToast(`已从壁纸自动提取 ${candidates.length} 个候选主题色`);
    } catch (err) {
      onToast(err instanceof Error ? err.message : "壁纸取色失败");
    } finally {
      setExtracting(false);
    }
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      const res = await adminApi.saveSettings({ theme });
      onSaved(res.settings);
      onToast("外观配色、动效帧率与触觉设置已全局生效");
    } catch (err) {
      onToast(err instanceof Error ? err.message : "保存失败");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="adm-container">
      <div className="adm-topbar adm-topbar--sticky">
        <h1 className="adm-topbar-title">外观、动态取色与动效控制</h1>
        <button
          type="button"
          className="tp-btn tp-btn--filled tp-btn--sm"
          disabled={saving}
          onClick={handleSave}
        >
          {saving ? "保存中..." : "保存外观设置"}
        </button>
      </div>

      {/* Sectioned Quick Navigation (P1 #15) */}
      <nav className="adm-section-nav" aria-label="外观设置分组导航">
        <a className="adm-icon-chip-btn" href="#vs-monet">1. 壁纸与取色</a>
        <a className="adm-icon-chip-btn" href="#vs-preview">2. 清晰度与状态矩阵</a>
        <a className="adm-icon-chip-btn" href="#vs-materials">3. 材质与色板</a>
        <a className="adm-icon-chip-btn" href="#vs-surface">4. 透明与暗化</a>
        <a className="adm-icon-chip-btn" href="#vs-motion">5. 动效与触感</a>
        <a className="adm-icon-chip-btn" href="#vs-type">6. 排版与预设</a>
      </nav>

      {/* Monet Wallpaper & Candidate Seeds */}
      <div id="vs-monet" className="adm-card">
        <strong>1. 壁纸来源与自动取色</strong>
        <p className="tp-card-desc">决定全站浅色与深色模式的主色基调、卡片质感与动态壁纸氛围。</p>
        <div className="adm-field-grid adm-field-grid--2">
          <label className="adm-field">
            <span className="adm-label">壁纸模式</span>
            <select
              className="adm-select"
              value={theme.wallpaperMode}
              onChange={(e) => {
                const mode = e.target.value as WallpaperMode;
                patchTheme({
                  wallpaperMode: mode,
                  ...(mode === "random_api" ? { dynamicExtractEnabled: true } : {}),
                });
              }}
            >
              <option value="solid">纯色柔和氛围背景</option>
              <option value="static_url">固定壁纸图片地址</option>
              <option value="random_api">随机壁纸接口地址</option>
            </select>
          </label>
          <label className="adm-field">
            <span className="adm-label">整体配色风格</span>
            <select
              className="adm-select"
              value={theme.variant}
              onChange={(e) => patchTheme({ variant: e.target.value as MonetVariant })}
            >
              {MONET_VARIANTS.map((v) => (
                <option key={v.id} value={v.id}>
                  {v.label} — {v.description}
                </option>
              ))}
            </select>
          </label>
        </div>

        {theme.wallpaperMode !== "solid" ? (
          <label className="adm-field">
            <span className="adm-label">
              {theme.wallpaperMode === "random_api" ? "随机壁纸接口地址" : "固定壁纸图片地址"}
            </span>
            <div className="adm-row">
              <input
                className="adm-input"
                style={{ flex: 1 }}
                value={theme.wallpaperUrl}
                onChange={(e) => patchTheme({ wallpaperUrl: e.target.value })}
                placeholder="https://..."
              />
              {onOpenMediaPicker && theme.wallpaperMode === "static_url" ? (
                <button
                  type="button"
                  className="adm-icon-chip-btn"
                  onClick={() => onOpenMediaPicker((url) => patchTheme({ wallpaperUrl: url }))}
                >
                  媒体库
                </button>
              ) : null}
              {theme.wallpaperMode === "static_url" ? (
                <button
                  type="button"
                  className="tp-btn tp-btn--tonal tp-btn--sm"
                  disabled={extracting}
                  onClick={extractSeedsFromWallpaper}
                >
                  {extracting ? "正在分析壁纸主色..." : "从壁纸提取 4 个候选色"}
                </button>
              ) : null}
            </div>
          </label>
        ) : null}

        {theme.wallpaperMode === "random_api" ? (
          <>
            <label className="adm-field">
              <span className="adm-label">随机壁纸刷新策略</span>
              <select
                className="adm-select"
                value={theme.randomWallpaperPersistence ?? "session"}
                onChange={(e) =>
                  patchTheme({
                    randomWallpaperPersistence: e.target.value as RandomWallpaperPersistence,
                  })
                }
              >
                <option value="session">同一次访问保持同一张壁纸</option>
                <option value="per_load">每次刷新页面重新获取壁纸</option>
              </select>
            </label>
            <div className="adm-notice">
              随机壁纸模式下，浏览器会自动为当前展示的壁纸提取主题色并柔和过渡；下方选择的主题基础颜色将用于首屏加载与网络异常时的兜底配色。
            </div>
          </>
        ) : null}

        <Md3Switch
          checked={theme.dynamicExtractEnabled}
          onChange={(v) => patchTheme({ dynamicExtractEnabled: v })}
          label={theme.wallpaperMode === "random_api" ? "启用访客端壁纸自动取色" : "启用前台壁纸实时取色"}
          description="开启后，访客端会在壁纸加载完成时自动分析画面主色并平滑切换整站配色，同时保留首屏默认底色避免画面闪烁。"
        />

        <Md3Switch
          checked={theme.adaptiveContrastGuard !== false}
          onChange={(v) => patchTheme({ adaptiveContrastGuard: v })}
          label="启用壁纸自适应清晰度保护"
          description="自动分析壁纸整体明暗，当壁纸过亮或过暗时平滑收紧卡片透明度与明度，保障文字清晰易读。"
        />

        <div className="adm-field">
          <span className="adm-label">
            {theme.wallpaperMode === "random_api"
              ? "默认兜底主题基础颜色"
              : "候选主题色与自定义基础颜色"}
          </span>
          <div className="adm-swatch-row">
            {theme.candidateSeeds.map((hex) => (
              <button
                key={hex}
                type="button"
                className="adm-swatch-btn"
                data-active={theme.seedColor.toLowerCase() === hex.toLowerCase() ? "true" : "false"}
                style={{ backgroundColor: hex }}
                onClick={() => patchTheme({ seedColor: hex })}
                title={hex}
              >
                {theme.seedColor.toLowerCase() === hex.toLowerCase() ? "✓" : ""}
              </button>
            ))}
            <input
              type="color"
              value={theme.seedColor}
              onChange={(e) => patchTheme({ seedColor: e.target.value })}
              style={{ width: 44, height: 44, border: 0, background: "transparent", cursor: "pointer" }}
              title="手动指定任意 360° 种子色"
            />
            <input
              className="adm-input tp-mono"
              style={{ maxWidth: 130 }}
              value={theme.seedColor}
              onChange={(e) => {
                const v = e.target.value;
                if (/^#[0-9a-fA-F]{6}$/.test(v)) {
                  patchTheme({ seedColor: v });
                } else {
                  setTheme((prev) => ({ ...prev, seedColor: v }));
                }
              }}
            />
          </div>
        </div>
      </div>

      {/* Real-Component Light/Dark Alpha-Composited WCAG 2.2 Matrix & State Preview (§25, §28, §29) */}
      <div id="vs-preview" className="adm-card">
        <div className="adm-row adm-row--between">
          <div>
            <strong>2. 真实组件状态矩阵与 WCAG 2.2 合成对比度检验</strong>
            <p className="tp-card-desc">
              按当前不透明度（{Math.round(theme.surfaceOpacity * 100)}%）与壁纸暗化强度，实测合成后表面的普通文本（≥ 4.5:1）与非文本控件边界/焦点环（≥ 3.0:1）。
            </p>
          </div>
          <div className="adm-row" style={{ gap: 6 }}>
            <button
              type="button"
              className="adm-icon-chip-btn"
              onClick={() => patchTheme({ contrastLevel: 0 })}
            >
              标准对比 (0.0)
            </button>
            <button
              type="button"
              className="adm-icon-chip-btn"
              onClick={() => patchTheme({ contrastLevel: 0.5 })}
            >
              高对比 (+0.5)
            </button>
          </div>
        </div>

        {/* Backdrop & Interactive State Switchers */}
        <div className="adm-row adm-row--between" style={{ gap: 10 }}>
          <div className="adm-row" style={{ gap: 6 }} role="group" aria-label="模拟底层壁纸环境">
            <span className="adm-label" style={{ marginRight: 4 }}>底图环境:</span>
            {BACKDROP_MODES.map((bm) => (
              <button
                key={bm.id}
                type="button"
                className="adm-icon-chip-btn"
                aria-pressed={backdropMode === bm.id}
                style={
                  backdropMode === bm.id
                    ? {
                        backgroundColor: "var(--md-sys-color-primary-container)",
                        color: "var(--md-sys-color-on-primary-container)",
                        borderColor: "var(--md-sys-color-primary)",
                      }
                    : undefined
                }
                onClick={() => setBackdropMode(bm.id)}
              >
                {bm.label}
              </button>
            ))}
          </div>
          <div className="adm-row" style={{ gap: 5 }} role="group" aria-label="交互状态切换">
            <span className="adm-label" style={{ marginRight: 4 }}>状态:</span>
            {PREVIEW_STATES.map((st) => (
              <button
                key={st.id}
                type="button"
                className="adm-icon-chip-btn"
                aria-pressed={previewState === st.id}
                style={
                  previewState === st.id
                    ? {
                        backgroundColor: "var(--md-sys-color-secondary-container)",
                        color: "var(--md-sys-color-on-secondary-container)",
                        borderColor: "var(--md-sys-color-primary)",
                      }
                    : undefined
                }
                onClick={() => setPreviewState(st.id)}
              >
                {st.label}
              </button>
            ))}
          </div>
        </div>

        <div className="adm-contrast-preview-grid">
          {previewModes.map((mode) => {
            const t = mode.tokens;
            const isDisabled = previewState === "disabled";
            const isFocused = previewState === "focus";
            const isHover = previewState === "hover";
            const isPressed = previewState === "pressed";
            const isSelected = previewState === "selected";
            const isError = previewState === "error";
            const isSuccess = previewState === "success";
            const btnTransform = isPressed ? "scale(0.96)" : isHover ? "translateY(-1px)" : "none";
            const focusRing = isFocused ? `0 0 0 2.5px ${t["--md-sys-color-primary"]}` : "none";

            return (
              <div
                key={mode.label}
                className="adm-contrast-card"
                style={{
                  backgroundColor: t["--md-sys-color-surface"],
                  color: t["--md-sys-color-on-surface"],
                  borderColor: t["--md-sys-color-outline-variant"],
                }}
              >
                <div className="adm-row adm-row--between">
                  <strong>{mode.label}</strong>
                  <span
                    className={`tp-chip tp-mono ${mode.audit.allPass ? "tp-chip--surface" : "tp-chip--error"}`}
                  >
                    {mode.audit.allPass
                      ? "8/8 WCAG 2.2 AA ✓"
                      : `${mode.audit.failedCount} 项需检查`}
                  </span>
                </div>

                {/* Real Translucent Glass Over Simulated Wallpaper Stage */}
                <div
                  className="adm-contrast-stage"
                  style={{
                    background: activeBackdrop.hex ? activeBackdrop.cssBg : t["--md-sys-color-surface-dim"],
                  }}
                >
                  <div
                    className="adm-contrast-glass"
                    style={{
                      backgroundColor: mode.audit.compositedSurfaceHex,
                      color: t["--md-sys-color-on-surface"],
                      borderColor: isError
                        ? t["--md-sys-color-error"]
                        : isHover || isFocused
                          ? t["--md-sys-color-primary"]
                          : t["--md-sys-color-outline"],
                      boxShadow: focusRing,
                      opacity: isDisabled ? 0.56 : 1,
                    }}
                  >
                    <div className="adm-row adm-row--between">
                      <strong style={{ fontSize: "0.94rem" }}>项目卡片标题（on-surface）</strong>
                      <span
                        className="tp-chip tp-mono"
                        style={{
                          backgroundColor: isSelected
                            ? t["--md-sys-color-primary-container"]
                            : t["--md-sys-color-secondary-container"],
                          color: isSelected
                            ? t["--md-sys-color-on-primary-container"]
                            : t["--md-sys-color-on-secondary-container"],
                        }}
                      >
                        {isSelected ? "已选中" : theme.variant.toUpperCase()}
                      </span>
                    </div>

                    <p
                      style={{
                        margin: 0,
                        fontSize: "0.84rem",
                        color: t["--md-sys-color-on-surface-variant"],
                        lineHeight: 1.55,
                      }}
                    >
                      辅助说明文案（on-surface-variant）：玻璃卡片叠于底图之上时，合成表面需稳定保持清晰可读。
                    </p>

                    {/* Real Input + Helper/Error State */}
                    <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
                      <div
                        style={{
                          padding: "8px 12px",
                          borderRadius: 12,
                          fontSize: "0.82rem",
                          backgroundColor: t["--md-sys-color-surface-container-lowest"],
                          color: t["--md-sys-color-on-surface"],
                          border: `1.5px solid ${
                            isError
                              ? t["--md-sys-color-error"]
                              : isSuccess
                                ? t["--md-sys-color-tertiary"]
                                : isFocused
                                  ? t["--md-sys-color-primary"]
                                  : t["--md-sys-color-outline"]
                          }`,
                          boxShadow: focusRing,
                        }}
                      >
                        {isError ? "无效的 URL 格式" : isSuccess ? "https://tonalis.press ✓" : "输入搜索词或路由路径…"}
                      </div>
                      <span
                        style={{
                          fontSize: "0.74rem",
                          color: isError
                            ? t["--md-sys-color-error"]
                            : isSuccess
                              ? t["--md-sys-color-primary"]
                              : t["--md-sys-color-on-surface-variant"],
                        }}
                      >
                        {isError
                          ? "错误提示：请使用有效 https:// 链接（不只靠颜色，带明确文案）"
                          : isSuccess
                            ? "校验通过：域名已就绪"
                            : "输入框描边需满足 WCAG 2.2 非文本 ≥ 3.0:1"}
                      </span>
                    </div>

                    {/* Buttons Row responding to active state */}
                    <div className="adm-row" style={{ gap: 6 }}>
                      <span
                        className="tp-chip"
                        style={{
                          backgroundColor: t["--md-sys-color-primary"],
                          color: t["--md-sys-color-on-primary"],
                          fontWeight: 700,
                          transform: btnTransform,
                          boxShadow: focusRing,
                        }}
                      >
                        主操作
                      </span>
                      <span
                        className="tp-chip"
                        style={{
                          backgroundColor: t["--md-sys-color-secondary-container"],
                          color: t["--md-sys-color-on-secondary-container"],
                          fontWeight: 650,
                          transform: btnTransform,
                        }}
                      >
                        次操作
                      </span>
                      <span
                        className="tp-chip"
                        style={{
                          backgroundColor: "transparent",
                          color: t["--md-sys-color-on-surface"],
                          border: `1px solid ${t["--md-sys-color-outline"]}`,
                          transform: btnTransform,
                        }}
                      >
                        描边按钮
                      </span>
                      <span
                        className="tp-chip"
                        style={{
                          backgroundColor: t["--md-sys-color-error-container"],
                          color: t["--md-sys-color-on-error-container"],
                          fontWeight: 650,
                        }}
                      >
                        删除/警告
                      </span>
                    </div>
                  </div>
                </div>

                {/* 8-Point WCAG 2.2 Audit Matrix (Normal Text 4.5:1 + Non-Text 3.0:1) */}
                <div className="adm-audit-grid">
                  {mode.audit.items.map((item) => (
                    <div
                      key={item.id}
                      className="adm-audit-pill tp-mono"
                      style={{
                        backgroundColor: item.pass
                          ? t["--md-sys-color-surface-container"]
                          : t["--md-sys-color-error-container"],
                        color: item.pass
                          ? t["--md-sys-color-on-surface"]
                          : t["--md-sys-color-on-error-container"],
                      }}
                      title={`${item.label} · 标准 ≥ ${item.threshold.toFixed(1)}:1 (${item.kind === "normal_text" ? "普通文本" : "非文本边界/焦点"})`}
                    >
                      <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                        {item.label}
                      </span>
                      <strong>
                        {item.ratio.toFixed(1)}:1 {item.pass ? "✓" : `!`}
                      </strong>
                    </div>
                  ))}
                </div>
              </div>
            );
          })}
        </div>

        {/* 5-Tone Container Role Mapping Strip */}
        <div className="adm-field">
          <div className="adm-row adm-row--between">
            <span className="adm-label">20 项文字与控件清晰度细查 · 横向状态对照</span>
            <div className="adm-row" style={{ gap: 6 }}>
              <button
                type="button"
                className="adm-icon-chip-btn"
                aria-pressed={!inspectDark}
                style={
                  !inspectDark
                    ? {
                        backgroundColor: "var(--md-sys-color-primary-container)",
                        color: "var(--md-sys-color-on-primary-container)",
                        borderColor: "var(--md-sys-color-primary)",
                      }
                    : undefined
                }
                onClick={() => setInspectDark(false)}
              >
                检查浅色模式
              </button>
              <button
                type="button"
                className="adm-icon-chip-btn"
                aria-pressed={inspectDark}
                style={
                  inspectDark
                    ? {
                        backgroundColor: "var(--md-sys-color-primary-container)",
                        color: "var(--md-sys-color-on-primary-container)",
                        borderColor: "var(--md-sys-color-primary)",
                      }
                    : undefined
                }
                onClick={() => setInspectDark(true)}
              >
                检查深色模式
              </button>
            </div>
          </div>
          <ContrastAuditMatrix
            tokens={activeInspectMode.tokens}
            theme={deferredTheme}
            isDark={inspectDark}
            backdropHex={activeBackdrop.hex}
            backdropLabel={activeBackdrop.label}
            wallpaperBrightness={activeInspectMode.wpBrightness}
            onApplyFix={(patch) => {
              patchTheme(patch);
              onToast("已应用推荐的清晰度调整参数，点击右上角保存后持久生效");
            }}
          />
        </div>

        <HorizontalStateMatrix
          tokens={activeInspectMode.tokens}
          surfaceOpacity={deferredTheme.surfaceOpacity}
          backdropHex={activeBackdrop.hex}
          wallpaperBrightness={activeInspectMode.wpBrightness}
          modeLabel={inspectDark ? "深色模式" : "浅色模式"}
        />
      </div>

      {/* 5 Material Presets & Full Color Role Inspector */}
      <div id="vs-materials" className="adm-card">
        <strong>3. 5 种卡片材质效果与完整主题色板</strong>
        <p className="tp-card-desc">
          预览实底、柔和底色、浮起卡片、磨砂玻璃与重点强调五种材质，并可点选复制任意色值用于配图设计。
        </p>
        <MaterialPreviewGrid
          tokens={activeInspectMode.tokens}
          surfaceOpacity={deferredTheme.surfaceOpacity}
          glassBlurPx={deferredTheme.glassBlurPx ?? 18}
          backdropHex={activeBackdrop.hex}
          backdropCss={activeBackdrop.cssBg}
          backdropLabel={activeBackdrop.label}
          wallpaperBrightness={activeInspectMode.wpBrightness}
        />
        <ColorRoleInspector
          tokens={activeInspectMode.tokens}
          isDark={inspectDark}
          onCopyColor={(hex, roleName) => onToast(`已复制「${roleName}」色值 ${hex}`)}
        />
      </div>

      {/* Atmosphere Sliders */}
      <div id="vs-surface" className="adm-card">
        <strong>4. 表面透明度与壁纸氛围调校</strong>
        <p className="tp-card-desc">影响全站卡片不透明度、单层毛玻璃模糊度与壁纸暗化层级。</p>
        <label className="adm-field">
          <span className="adm-label">对比度档位：{theme.contrastLevel.toFixed(2)}</span>
          <input
            type="range"
            className="adm-range"
            min={-1}
            max={1}
            step={0.1}
            value={theme.contrastLevel}
            onChange={(e) => patchTheme({ contrastLevel: Number(e.target.value) })}
          />
        </label>
        <label className="adm-field">
          <span className="adm-label">壁纸模糊度：{theme.wallpaperBlurPx}px</span>
          <input
            type="range"
            className="adm-range"
            min={0}
            max={48}
            step={1}
            value={theme.wallpaperBlurPx}
            onChange={(e) => patchTheme({ wallpaperBlurPx: Number(e.target.value) })}
          />
        </label>
        <label className="adm-field">
          <span className="adm-label">壁纸不透明度：{Math.round((theme.wallpaperOpacity ?? 1) * 100)}%</span>
          <input
            type="range"
            className="adm-range"
            min={0.1}
            max={1}
            step={0.02}
            value={theme.wallpaperOpacity ?? 1}
            onChange={(e) => patchTheme({ wallpaperOpacity: Number(e.target.value) })}
          />
        </label>
        <label className="adm-field">
          <span className="adm-label">壁纸暗化强度：{Math.round(theme.wallpaperDim * 100)}%</span>
          <input
            type="range"
            className="adm-range"
            min={0}
            max={0.75}
            step={0.02}
            value={theme.wallpaperDim}
            onChange={(e) => patchTheme({ wallpaperDim: Number(e.target.value) })}
          />
        </label>
        <label className="adm-field">
          <span className="adm-label">最外层卡片表面不透明度：{Math.round(theme.surfaceOpacity * 100)}%</span>
          <input
            type="range"
            className="adm-range"
            min={0.6}
            max={1}
            step={0.02}
            value={theme.surfaceOpacity}
            onChange={(e) => patchTheme({ surfaceOpacity: Number(e.target.value) })}
          />
        </label>
        <label className="adm-field">
          <span className="adm-label">单层毛玻璃模糊半径：{theme.glassBlurPx ?? 18}px</span>
          <input
            type="range"
            className="adm-range"
            min={0}
            max={36}
            step={1}
            value={theme.glassBlurPx ?? 18}
            onChange={(e) => patchTheme({ glassBlurPx: Number(e.target.value) })}
          />
        </label>
      </div>

      {/* Max FPS & Cross-Platform Haptics */}
      <div id="vs-motion" className="adm-card">
        <strong>5. 动效流畅度与触觉反馈</strong>
        <div className="adm-field">
          <span className="adm-label">页面动画目标帧率上限（默认 60 fps 平衡流畅与省电）</span>
          <div className="adm-row">
            {FPS_OPTIONS.map((opt) => {
              const active = theme.maxFps === opt.value;
              return (
                <button
                  key={String(opt.value)}
                  type="button"
                  className="adm-icon-chip-btn"
                  style={
                    active
                      ? {
                          backgroundColor: "var(--md-sys-color-primary-container)",
                          color: "var(--md-sys-color-on-primary-container)",
                          borderColor: "var(--md-sys-color-primary)",
                        }
                      : undefined
                  }
                  onClick={() => patchTheme({ maxFps: opt.value })}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
        </div>

        <Md3Switch
          checked={theme.hapticsEnabled}
          onChange={(v) => patchTheme({ hapticsEnabled: v })}
          label="启用跨端轻触觉反馈总开关"
          description="Android Chrome 使用 10ms 极短轻震，不支持设备静默忽略。"
        />

        <Md3Switch
          checked={theme.iosHapticsEnabled}
          onChange={(v) => patchTheme({ iosHapticsEnabled: v })}
          label="为 iOS 用户独立开启触感反馈"
          description="通过 iOS Safari 17.4/18+ 原生开关调起 Taptic Engine 清脆轻震，由站长独立自主控制。"
        />
      </div>

      {/* Typography Density & Font Strategy */}
      <div id="vs-type" className="adm-card">
        <strong>6. 排版密度、字体来源与主题预设</strong>
        <div className="adm-field-grid adm-field-grid--2">
          <label className="adm-field">
            <span className="adm-label">全局字号与留白密度</span>
            <select
              className="adm-select"
              value={theme.density ?? "standard"}
              onChange={(e) => patchTheme({ density: e.target.value as TypographyDensity })}
            >
              <option value="compact">紧凑</option>
              <option value="standard">标准</option>
              <option value="relaxed">舒展</option>
            </select>
          </label>
          <label className="adm-field">
            <span className="adm-label">字体来源策略</span>
            <select
              className="adm-select"
              value={theme.fontMode ?? "system"}
              onChange={(e) => patchTheme({ fontMode: e.target.value as FontSourceMode })}
            >
              <option value="system">系统原生字体</option>
              <option value="google">Google Fonts</option>
              <option value="custom">自定义字体 CSS 镜像</option>
            </select>
          </label>
        </div>
        {theme.fontMode === "custom" ? (
          <label className="adm-field">
            <span className="adm-label">自定义字体 CSS URL</span>
            <input
              className="adm-input tp-mono"
              placeholder="https://fonts.loli.net/css2?..."
              value={theme.customFontCssUrl ?? ""}
              onChange={(e) => patchTheme({ customFontCssUrl: e.target.value })}
            />
          </label>
        ) : null}
      </div>

      {/* Named Theme + Layout Preset Slots */}
      <div className="adm-card">
        <strong>6. 主题与布局预设槽</strong>
        <div className="adm-row">
          <input
            className="adm-input"
            style={{ flex: 1 }}
            placeholder="为当前配色与布局组合命名..."
            value={presetName}
            onChange={(e) => setPresetName(e.target.value)}
          />
          <button
            type="button"
            className="tp-btn tp-btn--tonal tp-btn--sm"
            onClick={() => {
              const name = presetName.trim() || `预设 ${(theme.presets?.length ?? 0) + 1}`;
              const { presets: _existing, ...themeSnapshot } = theme;
              const slot: ThemePresetSlot = {
                id: `preset-${crypto.randomUUID().slice(0, 8)}`,
                name,
                savedAt: new Date().toISOString(),
                theme: structuredClone(themeSnapshot),
                layout: structuredClone(settings.layout),
              };
              patchTheme({ presets: [...(theme.presets ?? []), slot] });
              setPresetName("");
              onToast(`已存入预设「${name}」，点击右上角保存后持久化`);
            }}
          >
            保存为预设
          </button>
        </div>

        {(theme.presets ?? []).length > 0 ? (
          <div className="adm-list" style={{ gap: 8 }}>
            {(theme.presets ?? []).map((slot) => (
              <div key={slot.id} className="adm-row adm-row--between adm-subitem-card">
                <div className="adm-row" style={{ gap: 8 }}>
                  <span
                    style={{
                      width: 22,
                      height: 22,
                      borderRadius: "50%",
                      backgroundColor: slot.theme.seedColor,
                      display: "inline-block",
                    }}
                  />
                  <strong>{slot.name}</strong>
                  <span className="tp-chip tp-chip--secondary tp-mono">{slot.theme.variant}</span>
                </div>
                <div className="adm-row" style={{ gap: 6 }}>
                  <button
                    type="button"
                    className="tp-btn tp-btn--tonal tp-btn--sm"
                    onClick={async () => {
                      const nextTheme: ThemeConfig = {
                        ...slot.theme,
                        presets: theme.presets,
                      };
                      setTheme(nextTheme);
                      applyMonetTokensSmoothly(
                        nextTheme.seedColor,
                        nextTheme.variant,
                        nextTheme.contrastLevel,
                        false,
                      );
                      if (slot.layout) {
                        const res = await adminApi.saveSettings({
                          theme: nextTheme,
                          layout: slot.layout,
                        });
                        onSaved(res.settings);
                        onToast(`已一键应用预设「${slot.name}」`);
                      } else {
                        onToast(`已载入预设「${slot.name}」，请点击保存生效`);
                      }
                    }}
                  >
                    一键应用
                  </button>
                  <button
                    type="button"
                    className="adm-icon-chip-btn adm-icon-chip-btn--danger"
                    onClick={() =>
                      patchTheme({
                        presets: (theme.presets ?? []).filter((p) => p.id !== slot.id),
                      })
                    }
                  >
                    删
                  </button>
                </div>
              </div>
            ))}
          </div>
        ) : null}
      </div>
    </div>
  );
}
