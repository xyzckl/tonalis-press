import React, { useEffect, useState } from "react";
import type {
  MaxFpsSetting,
  MonetVariant,
  SiteSettings,
  ThemeConfig,
  WallpaperMode,
} from "../../shared/types";
import { MONET_VARIANTS, extractCandidateSeedsFromRgba } from "../../shared/monet";
import { applyMonetTokensSmoothly } from "../../client/engine/theme";
import { globalScheduler } from "../../client/engine/spring";
import { configureHaptics } from "../../client/engine/haptics";
import { adminApi } from "../api";
import { Md3Switch } from "./Md3Controls";

const FPS_OPTIONS: Array<{ value: MaxFpsSetting; label: string }> = [
  { value: 30, label: "30 fps (省电)" },
  { value: 60, label: "60 fps (标准)" },
  { value: 90, label: "90 fps (高刷)" },
  { value: 120, label: "120 fps (高刷)" },
  { value: "unlimited", label: "无限 / 原生刷新率" },
];

export function VisualStudio({
  settings,
  onSaved,
  onToast,
}: {
  settings: SiteSettings;
  onSaved: (next: SiteSettings) => void;
  onToast: (msg: string) => void;
}) {
  const [theme, setTheme] = useState<ThemeConfig>({ ...settings.theme });
  const [extracting, setExtracting] = useState(false);
  const [saving, setSaving] = useState(false);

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
      const maxDim = 96;
      const ratio = Math.min(maxDim / (img.naturalWidth || maxDim), maxDim / (img.naturalHeight || maxDim), 1);
      canvas.width = Math.max(16, Math.round((img.naturalWidth || maxDim) * ratio));
      canvas.height = Math.max(16, Math.round((img.naturalHeight || maxDim) * ratio));
      const ctx = canvas.getContext("2d", { willReadFrequently: true });
      if (!ctx) throw new Error("Canvas context unavailable");
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      const data = ctx.getImageData(0, 0, canvas.width, canvas.height).data;

      const candidates = extractCandidateSeedsFromRgba(data, 4, theme.seedColor);
      const best = candidates[0] || theme.seedColor;
      patchTheme({ candidateSeeds: candidates, seedColor: best });
      onToast(`已通过官方 Monet 算法提取 ${candidates.length} 个候选种子色`);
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
      onToast("视觉、Monet 取色、帧率与触觉配置已全局生效");
    } catch (err) {
      onToast(err instanceof Error ? err.message : "保存失败");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="adm-container">
      <div className="adm-topbar">
        <h1 className="adm-topbar-title">视觉、Monet 取色与引擎控制</h1>
        <button
          type="button"
          className="tp-btn tp-btn--filled tp-btn--sm"
          disabled={saving}
          onClick={handleSave}
        >
          {saving ? "保存中..." : "保存视觉配置"}
        </button>
      </div>

      {/* Monet Wallpaper & Candidate Seeds */}
      <div className="adm-card">
        <strong>1. 壁纸来源与官方 Monet 连续动态取色</strong>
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
              <option value="solid">纯色 Monet 氛围画布</option>
              <option value="static_url">静态壁纸 URL</option>
              <option value="random_api">动态随机壁纸接口 URL</option>
            </select>
          </label>
          <label className="adm-field">
            <span className="adm-label">官方 Monet 衍生算法</span>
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
              {theme.wallpaperMode === "random_api" ? "随机壁纸接口 URL（支持 302 跳转直出图片）" : "固定壁纸图片 URL"}
            </span>
            <div className="adm-row">
              <input
                className="adm-input"
                style={{ flex: 1 }}
                value={theme.wallpaperUrl}
                onChange={(e) => patchTheme({ wallpaperUrl: e.target.value })}
                placeholder="https://..."
              />
              {theme.wallpaperMode === "static_url" ? (
                <button
                  type="button"
                  className="tp-btn tp-btn--tonal tp-btn--sm"
                  disabled={extracting}
                  onClick={extractSeedsFromWallpaper}
                >
                  {extracting ? "QuantizerCelebi 提取中..." : "从固定壁纸提取 4 个候选色"}
                </button>
              ) : null}
            </div>
          </label>
        ) : null}

        {theme.wallpaperMode === "random_api" ? (
          <div className="adm-notice">
            <strong>访客端独立实时取色已就绪：</strong>
            随机壁纸模式下每位访客加载的图片均不相同，因此不在后台预取固定色。每位访客打开页面时，浏览器会自动通过同源 <code>/api/wallpaper</code> 拉取专属随机壁纸，并在访客端实时运行 Google Monet（QuantizerCelebi + Score）提取主色、以 HCT 感知弹簧平滑过渡全站配色；下方种子色仅作为首屏 SSR 与网络异常时的兜底色。
          </div>
        ) : null}

        <Md3Switch
          checked={theme.dynamicExtractEnabled}
          onChange={(v) => patchTheme({ dynamicExtractEnabled: v })}
          label={theme.wallpaperMode === "random_api" ? "启用访客端随机壁纸自动取色（推荐开启）" : "启用前台壁纸实时取色"}
          description="开启后，访客浏览器在壁纸加载完毕时自动运行 QuantizerCelebi + Score.score 平滑过渡配色；首屏始终带 SSR 兜底色防闪烁。"
        />

        <div className="adm-field">
          <span className="adm-label">
            {theme.wallpaperMode === "random_api"
              ? "首屏 SSR 兜底种子色（随机壁纸加载前使用）"
              : "候选种子色（类 Pixel 壁纸设置点选）与任意手动选色"}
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
                setTheme((prev) => ({ ...prev, seedColor: v }));
                if (/^#[0-9a-fA-F]{6}$/.test(v)) {
                  patchTheme({ seedColor: v });
                }
              }}
            />
          </div>
        </div>
      </div>

      {/* Atmosphere Sliders */}
      <div className="adm-card">
        <strong>2. 表面氛围与对比度调校（仅管理员可调，不向前台暴露）</strong>
        <label className="adm-field">
          <span className="adm-label">对比度档位：{theme.contrastLevel.toFixed(2)}（-1.0 柔和 ~ +1.0 高对比）</span>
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
          <span className="adm-label">壁纸模糊度：{theme.wallpaperBlurPx}px（直接作用于壁纸自身）</span>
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
          <span className="adm-label">壁纸不透明度：{Math.round((theme.wallpaperOpacity ?? 1) * 100)}%（调节壁纸可见度与氛围融合感）</span>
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
          <span className="adm-label">壁纸暗化强度：{Math.round(theme.wallpaperDim * 100)}%（通过 filter: brightness，绝无黑遮罩污染 Safari 底栏）</span>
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
          <span className="adm-label">最外层卡片表面不透明度：{Math.round(theme.surfaceOpacity * 100)}%（单层毛玻璃纪律）</span>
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
      <div className="adm-card">
        <strong>3. 渲染帧率（Max FPS）与跨端原生触觉反馈</strong>
        <div className="adm-field">
          <span className="adm-label">物理弹簧与形变引擎 Max FPS 档位</span>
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
          label="为苹果 (iOS) 用户独立开启触感反馈"
          description="通过 iOS Safari 17.4/18+ 原生 sr-only <input type='checkbox' switch> 调起 Taptic Engine 清脆轻震，由站长独立自主控制。"
        />
      </div>
    </div>
  );
}
