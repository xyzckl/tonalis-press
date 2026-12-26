import React, { useEffect, useMemo, useState } from "react";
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
import { MONET_VARIANTS, extractCandidateSeedsFromRgba, generateMd3Tokens } from "../../shared/monet";
import { applyMonetTokensSmoothly } from "../../client/engine/theme";
import { globalScheduler } from "../../client/engine/spring";
import { configureHaptics } from "../../client/engine/haptics";
import { adminApi } from "../api";
import { Md3Switch } from "./Md3Controls";

function relativeLuminance(hex: string): number {
  const clean = hex.replace("#", "");
  if (clean.length !== 6) return 0;
  const r = Number.parseInt(clean.slice(0, 2), 16) / 255;
  const g = Number.parseInt(clean.slice(2, 4), 16) / 255;
  const b = Number.parseInt(clean.slice(4, 6), 16) / 255;
  const lin = (c: number) => (c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4));
  return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
}

function wcagContrastRatio(fgHex: string, bgHex: string): number {
  const l1 = relativeLuminance(fgHex);
  const l2 = relativeLuminance(bgHex);
  const hi = Math.max(l1, l2);
  const lo = Math.min(l1, l2);
  return (hi + 0.05) / (lo + 0.05);
}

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
  const [presetName, setPresetName] = useState("");
  const [extracting, setExtracting] = useState(false);
  const [saving, setSaving] = useState(false);

  const previewModes = useMemo(() => {
    const safeSeed = /^#[0-9a-fA-F]{6}$/.test(theme.seedColor) ? theme.seedColor : "#4f639a";
    return ([false, true] as const).map((isDark) => {
      const t = generateMd3Tokens(safeSeed, theme.variant, isDark, theme.contrastLevel);
      const surface = t["--md-sys-color-surface-container-low"]!;
      const onSurface = t["--md-sys-color-on-surface"]!;
      const onSurfaceVar = t["--md-sys-color-on-surface-variant"]!;
      const primary = t["--md-sys-color-primary"]!;
      const onPrimary = t["--md-sys-color-on-primary"]!;
      const primaryC = t["--md-sys-color-primary-container"]!;
      const onPrimaryC = t["--md-sys-color-on-primary-container"]!;
      const secondaryC = t["--md-sys-color-secondary-container"]!;
      const onSecondaryC = t["--md-sys-color-on-secondary-container"]!;
      const outline = t["--md-sys-color-outline-variant"]!;
      return {
        label: isDark ? "深色模式预览" : "浅色模式预览",
        colors: { surface, onSurface, onSurfaceVar, primary, onPrimary, primaryC, onPrimaryC, secondaryC, onSecondaryC, outline },
        ratios: [
          { name: "正文/卡片", ratio: wcagContrastRatio(onSurface, surface) },
          { name: "主按钮", ratio: wcagContrastRatio(onPrimary, primary) },
          { name: "主容器", ratio: wcagContrastRatio(onPrimaryC, primaryC) },
        ],
      };
    });
  }, [theme.seedColor, theme.variant, theme.contrastLevel]);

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
      <div className="adm-topbar adm-topbar--sticky">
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

      {/* Sectioned Quick Navigation (P1 #15) */}
      <nav className="adm-section-nav" aria-label="视觉配置分组导航">
        <a className="adm-icon-chip-btn" href="#vs-monet">1. 壁纸与取色</a>
        <a className="adm-icon-chip-btn" href="#vs-preview">2. 组件与对比度预览</a>
        <a className="adm-icon-chip-btn" href="#vs-surface">3. 材质与透明</a>
        <a className="adm-icon-chip-btn" href="#vs-motion">4. 帧率与触觉</a>
        <a className="adm-icon-chip-btn" href="#vs-type">5. 排版与预设</a>
      </nav>

      {/* Monet Wallpaper & Candidate Seeds */}
      <div id="vs-monet" className="adm-card">
        <strong>1. 壁纸来源与官方 Monet 连续动态取色</strong>
        <p className="tp-card-desc">影响全站浅色与深色配色的主色、容器表面与动态壁纸氛围。</p>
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
              {theme.wallpaperMode === "random_api" ? "随机壁纸接口 URL" : "固定壁纸图片 URL"}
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
                  {extracting ? "QuantizerCelebi 提取中..." : "从固定壁纸提取 4 个候选色"}
                </button>
              ) : null}
            </div>
          </label>
        ) : null}

        {theme.wallpaperMode === "random_api" ? (
          <>
            <label className="adm-field">
              <span className="adm-label">随机壁纸缓存策略</span>
              <select
                className="adm-select"
                value={theme.randomWallpaperPersistence ?? "session"}
                onChange={(e) =>
                  patchTheme({
                    randomWallpaperPersistence: e.target.value as RandomWallpaperPersistence,
                  })
                }
              >
                <option value="session">单次会话保持一致</option>
                <option value="per_load">每次打开或刷新更换</option>
              </select>
            </label>
            <div className="adm-notice">
              随机壁纸模式下，访客浏览器通过同源 <code>/api/wallpaper</code> 加载壁纸并实时运行 Google Monet 提取主色；下方种子色作为首屏 SSR 与网络异常时的兜底色。
            </div>
          </>
        ) : null}

        <Md3Switch
          checked={theme.dynamicExtractEnabled}
          onChange={(v) => patchTheme({ dynamicExtractEnabled: v })}
          label={theme.wallpaperMode === "random_api" ? "启用访客端随机壁纸自动取色" : "启用前台壁纸实时取色"}
          description="开启后，访客浏览器在壁纸加载完毕时自动运行 QuantizerCelebi + Score.score 平滑过渡配色；首屏始终带 SSR 兜底色防闪烁。"
        />

        <Md3Switch
          checked={theme.adaptiveContrastGuard !== false}
          onChange={(v) => patchTheme({ adaptiveContrastGuard: v })}
          label="启用壁纸自适应对比度保护"
          description="自动分析壁纸平均亮度，当壁纸过亮或过暗时平滑收紧卡片透明度与明度，保障文字可读性。"
        />

        <div className="adm-field">
          <span className="adm-label">
            {theme.wallpaperMode === "random_api"
              ? "首屏 SSR 兜底种子色"
              : "候选种子色与手动选色"}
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

      {/* Real-Component Light/Dark Monet Preview & WCAG AA Contrast Audit (P0 #2 + P2 #20) */}
      <div id="vs-preview" className="adm-card">
        <div className="adm-row adm-row--between">
          <div>
            <strong>2. 真实组件配色与 WCAG AA 对比度预览</strong>
            <p className="tp-card-desc">即时检查浅色/深色模式下正文、主按钮和主容器的可读性比例（≥ 4.5:1 通过 AA）。</p>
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
        <div className="adm-contrast-preview-grid">
          {previewModes.map((mode) => (
            <div
              key={mode.label}
              className="adm-contrast-card"
              style={{
                backgroundColor: mode.colors.surface,
                color: mode.colors.onSurface,
                borderColor: mode.colors.outline,
              }}
            >
              <div className="adm-row adm-row--between">
                <strong>{mode.label}</strong>
                <span
                  className="tp-chip tp-mono"
                  style={{
                    backgroundColor: mode.colors.secondaryC,
                    color: mode.colors.onSecondaryC,
                  }}
                >
                  {theme.variant.toUpperCase()}
                </span>
              </div>
              <p style={{ margin: 0, fontSize: "0.86rem", color: mode.colors.onSurfaceVar, lineHeight: 1.55 }}>
                正文与辅助说明示例：确保动态取色后，在各种壁纸与明暗模式下均清晰易读。
              </p>
              <div className="adm-row" style={{ gap: 8 }}>
                <span
                  className="tp-chip"
                  style={{
                    backgroundColor: mode.colors.primary,
                    color: mode.colors.onPrimary,
                    fontWeight: 700,
                  }}
                >
                  主操作按钮
                </span>
                <span
                  className="tp-chip"
                  style={{
                    backgroundColor: mode.colors.primaryC,
                    color: mode.colors.onPrimaryC,
                    fontWeight: 650,
                  }}
                >
                  高亮容器标签
                </span>
              </div>
              <div className="adm-row" style={{ gap: 6 }}>
                {mode.ratios.map((r) => {
                  const pass = r.ratio >= 4.5;
                  return (
                    <span
                      key={r.name}
                      className={`tp-chip tp-mono ${pass ? "tp-chip--surface" : "tp-chip--error"}`}
                    >
                      {r.name} {r.ratio.toFixed(1)}:1 {pass ? "AA ✓" : "偏低"}
                    </span>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Atmosphere Sliders */}
      <div id="vs-surface" className="adm-card">
        <strong>3. 表面氛围与对比度调校</strong>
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
        <strong>4. 渲染帧率与跨端原生触觉反馈</strong>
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
          label="为 iOS 用户独立开启触感反馈"
          description="通过 iOS Safari 17.4/18+ 原生开关调起 Taptic Engine 清脆轻震，由站长独立自主控制。"
        />
      </div>

      {/* Typography Density & Font Strategy */}
      <div id="vs-type" className="adm-card">
        <strong>5. 排版密度与字体加载策略</strong>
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
        <strong>5. 主题与布局预设槽</strong>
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
