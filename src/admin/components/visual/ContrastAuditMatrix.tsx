import React, { useMemo, useState } from "react";
import type { Md3TokenMap } from "../../../shared/monet";
import type { ThemeConfig } from "../../../shared/types";
import {
  AUDIT_CATEGORY_META,
  runFullReadabilityAudit,
  summarizeAuditCoverage,
  type AuditCategory,
  type ReadabilityAuditItem,
} from "../../../shared/color/contrast-audit";

export interface ContrastAuditMatrixProps {
  tokens: Md3TokenMap;
  theme: Pick<
    ThemeConfig,
    "seedColor" | "variant" | "contrastLevel" | "surfaceOpacity" | "wallpaperDim"
  >;
  isDark: boolean;
  backdropHex?: string | null;
  backdropLabel?: string;
  wallpaperBrightness?: number;
  onApplyFix?: (patch: Partial<ThemeConfig>) => void;
}

const CATEGORY_ORDER: readonly AuditCategory[] = [
  "normal_text",
  "large_text",
  "non_text",
] as const;

export const ContrastAuditMatrix = React.memo(function ContrastAuditMatrix({
  tokens,
  theme,
  isDark,
  backdropHex = null,
  backdropLabel = "纯色背景",
  wallpaperBrightness,
  onApplyFix,
}: ContrastAuditMatrixProps) {
  const [onlyFailed, setOnlyFailed] = useState(false);
  const [expandedIds, setExpandedIds] = useState<Record<string, boolean>>({});

  const audit = useMemo(
    () =>
      runFullReadabilityAudit(tokens, {
        surfaceOpacity: theme.surfaceOpacity,
        backdropHex,
        wallpaperBrightness,
        wallpaperDim: theme.wallpaperDim,
        seedColor: theme.seedColor,
        variant: theme.variant,
        isDark,
        contrastLevel: theme.contrastLevel,
      }),
    [
      tokens,
      theme.surfaceOpacity,
      theme.wallpaperDim,
      theme.seedColor,
      theme.variant,
      theme.contrastLevel,
      isDark,
      backdropHex,
      wallpaperBrightness,
    ],
  );

  const coverage = useMemo(() => summarizeAuditCoverage(audit), [audit]);

  const toggleExpand = (id: string, defaultExpanded: boolean) => {
    setExpandedIds((prev) => ({
      ...prev,
      [id]: !(prev[id] ?? defaultExpanded),
    }));
  };

  const renderItemRow = (item: ReadabilityAuditItem) => {
    const defaultOpen = !item.pass;
    const isExpanded = expandedIds[item.id] ?? defaultOpen;
    const isNonText = item.category === "non_text";

    return (
      <div
        key={item.id}
        className="adm-audit-row"
        data-pass={item.pass ? "true" : "false"}
      >
        <div className="adm-audit-row-main">
          <div className="adm-audit-row-left">
            <div
              className="adm-audit-swatch"
              style={
                isNonText
                  ? {
                      backgroundColor: item.bgHex,
                      borderColor: item.fgHex,
                      borderWidth: 2.5,
                      color: item.fgHex,
                    }
                  : {
                      backgroundColor: item.bgHex,
                      color: item.fgHex,
                    }
              }
              aria-hidden="true"
            >
              {isNonText ? "框" : "文"}
            </div>
            <div className="adm-audit-info">
              <span className="adm-audit-name">{item.label}</span>
              <span className="adm-audit-desc">{item.contextDesc}</span>
            </div>
          </div>

          <div className="adm-audit-metrics">
            <span className="adm-audit-ratio tp-mono">{item.ratio.toFixed(1)}:1</span>
            <span className="adm-audit-threshold tp-mono">
              要求 ≥ {item.threshold.toFixed(1)}:1
            </span>
            <span
              className={`adm-audit-badge ${
                item.pass ? "adm-audit-badge--pass" : "adm-audit-badge--fail"
              }`}
            >
              {item.pass ? "已达标" : "需优化"}
            </span>
            {!item.pass ? (
              <button
                type="button"
                className="adm-role-copy-btn"
                aria-expanded={isExpanded}
                onClick={() => toggleExpand(item.id, defaultOpen)}
              >
                {isExpanded ? "收起建议" : "查看修复建议"}
              </button>
            ) : null}
          </div>
        </div>

        {!item.pass && isExpanded && item.repairHint ? (
          <div className="adm-repair-box" role="note">
            <span className="adm-repair-text">{item.repairHint}</span>
            {onApplyFix && item.recommendedPatch ? (
              <div className="adm-repair-actions">
                <button
                  type="button"
                  className="tp-btn tp-btn--filled tp-btn--sm"
                  onClick={() => onApplyFix(item.recommendedPatch!)}
                >
                  应用推荐优化
                </button>
              </div>
            ) : null}
          </div>
        ) : null}
      </div>
    );
  };

  const modeLabel = isDark ? "深色外观" : "浅色外观";

  return (
    <section
      className="adm-audit-panel"
      aria-label={`${modeLabel}文字与控件清晰度检查`}
    >
      <div className="adm-vs-audit-header">
        <div className="adm-audit-summary">
          <div className="adm-audit-title-row">
            <strong>{modeLabel}清晰度检查</strong>
            <span className="adm-audit-badge adm-audit-badge--info">
              {backdropLabel}
            </span>
            <span
              className={`adm-audit-badge ${
                audit.allTestedPass ? "adm-audit-badge--pass" : "adm-audit-badge--fail"
              }`}
            >
              {audit.allTestedPass
                ? `已实测 ${audit.testedCount} 项全部达标`
                : `${audit.passedCount}/${audit.testedCount} 项达标，${audit.failedCount} 项需优化`}
            </span>
          </div>
          <span className="adm-audit-desc">{coverage.headline}</span>
        </div>

        {audit.failedCount > 0 ? (
          <div className="adm-row" style={{ gap: 6 }}>
            <button
              type="button"
              className="adm-icon-chip-btn"
              aria-pressed={!onlyFailed}
              onClick={() => setOnlyFailed(false)}
            >
              全部 {audit.testedCount} 项
            </button>
            <button
              type="button"
              className="adm-icon-chip-btn"
              aria-pressed={onlyFailed}
              onClick={() => setOnlyFailed(true)}
            >
              仅看需优化（{audit.failedCount}）
            </button>
          </div>
        ) : null}
      </div>

      {audit.recommendedFix ? (
        <div className="adm-repair-box adm-repair-box--banner" role="alert">
          <span className="adm-repair-text">{audit.recommendedFix.summary}</span>
          {onApplyFix ? (
            <div className="adm-repair-actions">
              <button
                type="button"
                className="tp-btn tp-btn--filled tp-btn--sm"
                onClick={() => onApplyFix(audit.recommendedFix!.patch)}
              >
                应用推荐优化
              </button>
            </div>
          ) : null}
        </div>
      ) : null}

      <details className="adm-audit-coverage">
        <summary>
          检测覆盖说明：已实测 {coverage.testedCount} 项必检 + {coverage.informationalCount} 项参考（点击查看范围与边界）
        </summary>
        <div className="adm-audit-coverage-cols">
          <div>
            <strong>本次已实际测算的范围</strong>
            <ul className="adm-audit-coverage-list">
              {coverage.testedScope.map((line) => (
                <li key={line}>{line}</li>
              ))}
            </ul>
          </div>
          <div>
            <strong>自动检测未覆盖的情况</strong>
            <ul className="adm-audit-coverage-list">
              {coverage.untestedScope.map((line) => (
                <li key={line}>{line}</li>
              ))}
            </ul>
          </div>
        </div>
      </details>

      {CATEGORY_ORDER.map((category) => {
        const meta = AUDIT_CATEGORY_META[category];
        const allInGroup = audit.byCategory[category];
        const visibleItems = onlyFailed
          ? allInGroup.filter((item) => !item.pass)
          : allInGroup;

        if (onlyFailed && visibleItems.length === 0) {
          return null;
        }

        const passedInGroup = allInGroup.filter((item) => item.pass).length;

        return (
          <div key={category} className="adm-audit-group">
            <div className="adm-audit-group-head">
              <span className="adm-audit-group-title">
                {meta.label} · {meta.thresholdLabel}
              </span>
              <span className="adm-audit-group-meta">
                已达标 {passedInGroup} / {allInGroup.length} 项 · {meta.description}
              </span>
            </div>
            <div className="adm-vs-audit-list">
              {visibleItems.map((item) => renderItemRow(item))}
            </div>
          </div>
        );
      })}

      <div className="adm-audit-disabled-ref">
        <div className="adm-audit-row-main">
          <div className="adm-audit-row-left">
            <div
              className="adm-audit-swatch"
              style={{
                backgroundColor: audit.disabledCheck.disabledSurfaceHex,
                color: audit.disabledCheck.disabledTextHex,
              }}
              aria-hidden="true"
            >
              禁
            </div>
            <div className="adm-audit-info">
              <span className="adm-audit-name">{audit.disabledCheck.label}</span>
              <span className="adm-audit-desc">{audit.disabledCheck.description}</span>
            </div>
          </div>
          <div className="adm-audit-metrics">
            <span className="adm-audit-ratio tp-mono">
              {audit.disabledCheck.textToDisabledSurfaceRatio.toFixed(1)}:1
            </span>
            <span className="adm-audit-badge adm-audit-badge--info">
              参考项，不计入达标统计
            </span>
          </div>
        </div>
        <span className="adm-audit-desc">{audit.disabledCheck.note}</span>
      </div>
    </section>
  );
});
