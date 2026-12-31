import React, { useMemo, useState } from "react";
import type { Md3TokenMap } from "../../../shared/monet";
import {
  buildComponentStateMatrix,
  type ComponentKindId,
  type StateVisualCell,
} from "../../../shared/color/state-matrix";

export interface HorizontalStateMatrixProps {
  tokens: Md3TokenMap;
  surfaceOpacity?: number;
  backdropHex?: string | null;
  wallpaperBrightness?: number;
  modeLabel?: string;
}

function specimenClassForComponent(id: ComponentKindId): string {
  switch (id) {
    case "primary_button":
    case "secondary_button":
    case "outlined_button":
      return "adm-hstate-specimen adm-hstate-specimen--pill";
    case "text_input":
      return "adm-hstate-specimen adm-hstate-specimen--input";
    case "filter_chip":
      return "adm-hstate-specimen adm-hstate-specimen--chip";
    case "info_card":
      return "adm-hstate-specimen adm-hstate-specimen--card";
  }
}

export const HorizontalStateMatrix = React.memo(function HorizontalStateMatrix({
  tokens,
  surfaceOpacity = 0.9,
  backdropHex = null,
  wallpaperBrightness = 1,
  modeLabel = "当前配色",
}: HorizontalStateMatrixProps) {
  const [showRatios, setShowRatios] = useState(true);

  const matrix = useMemo(
    () =>
      buildComponentStateMatrix(tokens, {
        surfaceOpacity,
        backdropHex,
        wallpaperBrightness,
      }),
    [tokens, surfaceOpacity, backdropHex, wallpaperBrightness],
  );

  const renderSpecimen = (cell: StateVisualCell) => {
    const ringShadow = cell.ringHex
      ? `0 0 0 2px ${matrix.parentSurfaceHex}, 0 0 0 4.5px ${cell.ringHex}`
      : undefined;

    const specimenStyle: React.CSSProperties = {
      backgroundColor: cell.backgroundHex,
      color: cell.textHex,
      border:
        cell.borderWidthPx > 0
          ? `${cell.borderWidthPx}px solid ${cell.borderHex}`
          : "1px solid transparent",
      boxShadow: ringShadow,
      opacity: cell.opacity,
    };

    if (cell.componentId === "info_card") {
      return (
        <div className={specimenClassForComponent(cell.componentId)} style={specimenStyle}>
          <div
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              gap: 4,
              width: "100%",
            }}
          >
            <span style={{ fontWeight: 720 }}>{cell.sampleText}</span>
            {cell.badgeLabel && cell.badgeBgHex && cell.badgeTextHex ? (
              <span
                className="adm-hstate-badge"
                style={{
                  backgroundColor: cell.badgeBgHex,
                  color: cell.badgeTextHex,
                }}
              >
                {cell.badgeLabel}
              </span>
            ) : null}
          </div>
          {cell.helperText ? (
            <span className="adm-hstate-helper">{cell.helperText}</span>
          ) : null}
        </div>
      );
    }

    if (cell.componentId === "text_input") {
      return (
        <div style={{ width: "100%", display: "flex", flexDirection: "column", gap: 3 }}>
          <div className={specimenClassForComponent(cell.componentId)} style={specimenStyle}>
            <span
              style={{
                overflow: "hidden",
                textOverflow: "ellipsis",
                whiteSpace: "nowrap",
                flex: 1,
                textAlign: "left",
              }}
            >
              {cell.sampleText}
            </span>
          </div>
          {cell.badgeLabel && cell.badgeBgHex && cell.badgeTextHex ? (
            <span
              className="adm-hstate-badge"
              style={{
                alignSelf: "flex-start",
                backgroundColor: cell.badgeBgHex,
                color: cell.badgeTextHex,
              }}
            >
              {cell.badgeLabel}
            </span>
          ) : cell.helperText ? (
            <span
              className="adm-hstate-helper"
              style={{
                textAlign: "left",
                color: tokens["--md-sys-color-on-surface-variant"],
              }}
            >
              {cell.helperText}
            </span>
          ) : null}
        </div>
      );
    }

    return (
      <div className={specimenClassForComponent(cell.componentId)} style={specimenStyle}>
        <span>{cell.sampleText}</span>
        {cell.badgeLabel && cell.badgeBgHex && cell.badgeTextHex ? (
          <span
            className="adm-hstate-badge"
            style={{
              backgroundColor: cell.badgeBgHex,
              color: cell.badgeTextHex,
            }}
          >
            {cell.badgeLabel}
          </span>
        ) : null}
      </div>
    );
  };

  return (
    <section
      style={{ display: "flex", flexDirection: "column", gap: 10 }}
      aria-label={`${modeLabel}多状态横向对比`}
    >
      <div className="adm-row adm-row--between">
        <div>
          <strong>{modeLabel} · 常见组件全状态横向对比</strong>
          <div className="adm-audit-desc">
            同一行并排展示 8 种交互与反馈状态，无需反复切换即可直观比对颜色、边框与焦点变化。
          </div>
        </div>
        <button
          type="button"
          className="adm-icon-chip-btn"
          aria-pressed={showRatios}
          onClick={() => setShowRatios((prev) => !prev)}
        >
          {showRatios ? "隐藏对比数值" : "显示对比数值"}
        </button>
      </div>

      <div className="adm-hstate-wrap">
        <table className="adm-hstate-table">
          <thead>
            <tr>
              <th scope="col" className="adm-hstate-head-cell adm-hstate-row-head">
                组件类型
              </th>
              {matrix.states.map((state) => (
                <th key={state} scope="col" className="adm-hstate-head-cell">
                  {matrix.stateLabels[state]}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {matrix.rows.map((row) => (
              <tr key={row.componentId}>
                <th scope="row" className="adm-hstate-row-head">
                  <span className="adm-hstate-row-label">{row.label}</span>
                  <span className="adm-hstate-row-desc">{row.description}</span>
                </th>
                {matrix.states.map((state) => {
                  const cell = row.cells[state];
                  return (
                    <td
                      key={state}
                      className="adm-hstate-cell"
                      style={{ backgroundColor: matrix.parentSurfaceHex }}
                      title={`${row.label} · ${cell.stateLabel} · 文字对比 ${cell.textContrastRatio.toFixed(1)}:1`}
                    >
                      <div className="adm-hstate-cell-inner">
                        {renderSpecimen(cell)}
                        {showRatios ? (
                          <span className="adm-hstate-ratio tp-mono">
                            {cell.isDisabledStyle
                              ? `降权 ${cell.textContrastRatio.toFixed(1)}:1`
                              : `${cell.textContrastRatio.toFixed(1)}:1`}
                          </span>
                        ) : null}
                      </div>
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
});
