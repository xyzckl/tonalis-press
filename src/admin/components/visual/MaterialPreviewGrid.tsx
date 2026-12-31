import React, { useMemo, useState } from "react";
import { contrastRatioHex, hexToRgb, type Md3TokenMap } from "../../../shared/monet";
import type { ContainerTone } from "../../../shared/types";
import {
  CORE_CONTAINER_TONES,
  MATERIAL_PRESETS,
  MATERIAL_TONE_LABELS,
  computeMaterialSurfaceColors,
  type ConcreteMaterial,
} from "../../../shared/color/materials";

export interface MaterialPreviewGridProps {
  tokens: Md3TokenMap;
  surfaceOpacity?: number;
  glassBlurPx?: number;
  backdropHex?: string | null;
  backdropCss?: string;
  backdropLabel?: string;
  wallpaperBrightness?: number;
  selectedMaterial?: ConcreteMaterial;
  onSelectMaterial?: (material: ConcreteMaterial) => void;
}

export const MaterialPreviewGrid = React.memo(function MaterialPreviewGrid({
  tokens,
  surfaceOpacity = 0.9,
  glassBlurPx = 18,
  backdropHex = null,
  backdropCss,
  backdropLabel = "模拟底图",
  wallpaperBrightness = 1,
  selectedMaterial,
  onSelectMaterial,
}: MaterialPreviewGridProps) {
  const [activeTone, setActiveTone] = useState<ContainerTone>("surface");

  const backdropOptions = useMemo(
    () => ({
      surfaceOpacity,
      backdropHex,
      wallpaperBrightness,
      glassBlurPx,
    }),
    [surfaceOpacity, backdropHex, wallpaperBrightness, glassBlurPx],
  );

  const materialEntries = useMemo(
    () =>
      MATERIAL_PRESETS.map((preset) => {
        const activeColors = computeMaterialSurfaceColors(
          tokens,
          preset.id,
          activeTone,
          backdropOptions,
        );
        const textRatio = contrastRatioHex(
          activeColors.foregroundHex,
          activeColors.renderedBackgroundHex,
        );
        const allTones = CORE_CONTAINER_TONES.map((tone) => {
          const colors = computeMaterialSurfaceColors(
            tokens,
            preset.id,
            tone,
            backdropOptions,
          );
          return {
            tone,
            label: MATERIAL_TONE_LABELS[tone].label,
            colors,
          };
        });
        return {
          preset,
          activeColors,
          textRatio,
          allTones,
        };
      }),
    [tokens, activeTone, backdropOptions],
  );

  const stageStyle: React.CSSProperties = backdropCss
    ? { background: backdropCss }
    : backdropHex
      ? { backgroundColor: backdropHex }
      : { backgroundColor: tokens["--md-sys-color-surface-dim"] };

  return (
    <section
      style={{ display: "flex", flexDirection: "column", gap: 12 }}
      aria-label="五种卡片材质与五种色调效果预览"
    >
      <div className="adm-material-toolbar">
        <div>
          <strong>五种卡片材质与色调组合预览</strong>
          <div className="adm-audit-desc">
            当前底图环境：{backdropLabel}。切换下方语义色调，可对比五种材质在相同底图上的质感与文字清晰度。
          </div>
        </div>

        <div className="adm-row" style={{ gap: 6 }} role="group" aria-label="选择预览色调">
          {CORE_CONTAINER_TONES.map((tone) => {
            const selected = activeTone === tone;
            return (
              <button
                key={tone}
                type="button"
                className="adm-icon-chip-btn"
                aria-pressed={selected}
                style={
                  selected
                    ? {
                        backgroundColor: "var(--md-sys-color-primary-container)",
                        color: "var(--md-sys-color-on-primary-container)",
                        borderColor: "var(--md-sys-color-primary)",
                      }
                    : undefined
                }
                onClick={() => setActiveTone(tone)}
              >
                {MATERIAL_TONE_LABELS[tone].label}
              </button>
            );
          })}
        </div>
      </div>

      <div className="adm-material-stage" style={stageStyle}>
        <div className="adm-material-grid">
          {materialEntries.map(({ preset, activeColors, textRatio, allTones }) => {
            const isSelected = selectedMaterial === preset.id;
            const passText = textRatio >= 4.5;
            const rawRgb = hexToRgb(activeColors.rawBackgroundHex);
            const liveBgCss =
              activeColors.usesBackdropBlur && activeColors.backgroundAlpha < 1
                ? `rgba(${rawRgb.r}, ${rawRgb.g}, ${rawRgb.b}, ${activeColors.backgroundAlpha.toFixed(3)})`
                : activeColors.renderedBackgroundHex;

            const cardStyle: React.CSSProperties = {
              backgroundColor: liveBgCss,
              color: activeColors.foregroundHex,
              border: `${preset.id === "emphasis" ? 1.5 : 1}px solid ${activeColors.borderHex}`,
              backdropFilter: activeColors.usesBackdropBlur
                ? `blur(${activeColors.blurPx}px)`
                : undefined,
              WebkitBackdropFilter: activeColors.usesBackdropBlur
                ? `blur(${activeColors.blurPx}px)`
                : undefined,
              boxShadow:
                preset.elevationLevel >= 2
                  ? "var(--tp-shadow-floating)"
                  : preset.elevationLevel === 1
                    ? "var(--tp-highlight-top)"
                    : "var(--tp-shadow-card)",
            };

            return (
              <div
                key={preset.id}
                className={`adm-material-card ${preset.className}`}
                data-selected={isSelected ? "true" : "false"}
                style={cardStyle}
                role={onSelectMaterial ? "button" : undefined}
                tabIndex={onSelectMaterial ? 0 : undefined}
                onClick={() => onSelectMaterial?.(preset.id)}
                onKeyDown={(e) => {
                  if (onSelectMaterial && (e.key === "Enter" || e.key === " ")) {
                    e.preventDefault();
                    onSelectMaterial(preset.id);
                  }
                }}
              >
                <div className="adm-material-card-head">
                  <span className="adm-material-card-title">{preset.label}</span>
                  <span
                    className="tp-mono"
                    style={
                      preset.id === "emphasis" && activeTone !== "surface"
                        ? {
                            fontSize: "0.74rem",
                            fontWeight: 700,
                            padding: "2px 8px",
                            borderRadius: "var(--tp-radius-pill)",
                            backgroundColor: activeColors.foregroundHex,
                            color: activeColors.renderedBackgroundHex,
                          }
                        : {
                            fontSize: "0.74rem",
                            fontWeight: 700,
                            padding: "2px 8px",
                            borderRadius: "var(--tp-radius-pill)",
                            backgroundColor: tokens["--md-sys-color-surface-container-lowest"],
                            color: tokens["--md-sys-color-on-surface"],
                            border: `1px solid ${activeColors.borderHex}`,
                          }
                    }
                  >
                    {textRatio.toFixed(1)}:1 {passText ? "清晰" : "偏低"}
                  </span>
                </div>

                <p
                  className="adm-material-card-desc"
                  style={{ color: activeColors.mutedHex }}
                >
                  {preset.shortDesc}
                </p>

                <div className="adm-material-meta">
                  适用场景：{preset.bestFor}
                </div>

                <div className="adm-material-meta tp-mono">
                  不透明度 {Math.round(activeColors.backgroundAlpha * 100)}%
                  {activeColors.usesBackdropBlur ? ` · 模糊 ${activeColors.blurPx}px` : " · 实心层"}
                </div>

                <div
                  className="adm-material-tone-strip"
                  aria-label={`${preset.label}在五种语义色调下的配色效果`}
                >
                  {allTones.map((entry) => (
                    <button
                      key={entry.tone}
                      type="button"
                      className="adm-material-tone-swatch"
                      style={{
                        backgroundColor: entry.colors.renderedBackgroundHex,
                        color: entry.colors.foregroundHex,
                        borderColor:
                          activeTone === entry.tone
                            ? activeColors.accentHex
                            : entry.colors.borderHex,
                        cursor: "pointer",
                      }}
                      title={`${preset.label} · ${entry.label}（点击切换此色调）`}
                      onClick={(e) => {
                        e.stopPropagation();
                        setActiveTone(entry.tone);
                      }}
                    >
                      <span>{entry.label.slice(0, 2)}</span>
                    </button>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
});
