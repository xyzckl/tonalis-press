import React, { useEffect, useId, useMemo, useState } from "react";
import type { BackupDryRunReport, BackupEntityDiff } from "../../shared/types";
import { triggerHaptic } from "../../client/engine/haptics";
import { ExpressiveLoadingSpinner, MaterialIcon } from "../components/Md3Controls";
import { formatZhDateTime, sanitizePlainChineseCopy } from "./formatters";

export interface BackupDryRunModalProps {
  open: boolean;
  report: BackupDryRunReport | null;
  loading: boolean;
  applying: boolean;
  fileName: string;
  mode: "merge" | "replace";
  onModeChange: (m: "merge" | "replace") => void;
  onCancel: () => void;
  onConfirmApply: () => void;
}

const ENTITY_FALLBACK_LABELS: Record<BackupEntityDiff["entity"], string> = {
  settings: "站点设置",
  pages: "页面内容",
  taxonomies: "分类标签",
  redirects: "跳转规则",
  verificationFiles: "站长验证文件",
  accessRules: "访问控制规则",
  errorPages: "错误页面",
};

export function BackupDryRunModal({
  open,
  report,
  loading,
  applying,
  fileName,
  mode,
  onModeChange,
  onCancel,
  onConfirmApply,
}: BackupDryRunModalProps) {
  const titleId = useId();
  const confirmCheckId = useId();
  const [replaceConfirmed, setReplaceConfirmed] = useState(false);

  // Require fresh explicit confirmation whenever the dialog reopens, mode switches, or report updates.
  useEffect(() => {
    setReplaceConfirmed(false);
  }, [open, mode, fileName, report]);

  // Close on Escape unless restoration write is actively in progress.
  useEffect(() => {
    if (!open) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !applying) {
        event.preventDefault();
        onCancel();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [open, applying, onCancel]);

  const sortedIssues = useMemo(() => {
    if (!report) return [];
    return [...report.issues].sort((a, b) => {
      if (a.severity === b.severity) return 0;
      return a.severity === "error" ? -1 : 1;
    });
  }, [report]);

  const errorCount = useMemo(
    () => sortedIssues.filter((item) => item.severity === "error").length,
    [sortedIssues],
  );
  const warningCount = sortedIssues.length - errorCount;

  if (!open) return null;

  const modeMatchesReport = Boolean(report && report.mode === mode);
  const isReplace = mode === "replace";
  const canApply = Boolean(
    !loading &&
      !applying &&
      report &&
      report.valid &&
      modeMatchesReport &&
      (!isReplace || replaceConfirmed),
  );

  return (
    <div
      className="adm-modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby={titleId}
      onClick={(event) => {
        if (event.target === event.currentTarget && !applying) {
          onCancel();
        }
      }}
    >
      <div className="adm-modal-dialog adm-dryrun-dialog">
        {/* Modal Header */}
        <div className="adm-dryrun-header">
          <div className="adm-dryrun-title-wrap">
            <span className="adm-dryrun-icon-badge" aria-hidden="true">
              <MaterialIcon name="history" size={20} />
            </span>
            <div className="adm-dryrun-heading-text">
              <h3 id={titleId} className="adm-dryrun-title">
                备份恢复变更预览
              </h3>
              <p className="adm-dryrun-meta">
                <span>备份文件：{fileName || "未命名备份文件"}</span>
                {report?.bundleVersion ? (
                  <span> · 格式版本 {report.bundleVersion}</span>
                ) : null}
                {report?.exportedAt ? (
                  <span> · 导出于 {formatZhDateTime(report.exportedAt)}</span>
                ) : null}
              </p>
            </div>
          </div>

          <button
            type="button"
            className="adm-icon-chip-btn"
            disabled={applying}
            aria-label="关闭备份预览窗口"
            onClick={() => {
              triggerHaptic("tap");
              onCancel();
            }}
          >
            <MaterialIcon name="close" size={16} />
            <span>关闭</span>
          </button>
        </div>

        {/* Recovery Mode Switcher */}
        <div className="adm-dryrun-mode-bar" role="radiogroup" aria-label="选择备份恢复方式">
          <button
            type="button"
            role="radio"
            aria-checked={mode === "merge"}
            className="adm-dryrun-mode-btn"
            data-active={mode === "merge" ? "true" : "false"}
            disabled={loading || applying}
            onClick={() => {
              if (mode === "merge") return;
              triggerHaptic("switch");
              onModeChange("merge");
            }}
          >
            <strong>合并导入</strong>
            <span>保留现有内容，按条目补充新增或更新相同项</span>
          </button>
          <button
            type="button"
            role="radio"
            aria-checked={mode === "replace"}
            className="adm-dryrun-mode-btn adm-dryrun-mode-btn--danger"
            data-active={mode === "replace" ? "true" : "false"}
            disabled={loading || applying}
            onClick={() => {
              if (mode === "replace") return;
              triggerHaptic("switch");
              onModeChange("replace");
            }}
          >
            <strong>完整覆盖恢复</strong>
            <span>用备份完整替换现有站点内容，备份外的数据将被清除</span>
          </button>
        </div>

        {/* Scrollable Preview Content */}
        <div className="adm-dryrun-body">
          {loading ? (
            <ExpressiveLoadingSpinner label="正在校验备份并模拟计算变更明细，尚未写入任何数据..." />
          ) : !report ? (
            <div className="adm-dryrun-banner adm-dryrun-banner--blocked" role="alert">
              <MaterialIcon name="error" size={20} />
              <div className="adm-dryrun-banner-text">
                <strong>无法生成变更预览</strong>
                <p>请确认所选文件为完整的站点备份文件，关闭后重新选择文件再试。</p>
              </div>
            </div>
          ) : (
            <>
              {!modeMatchesReport ? (
                <div className="adm-notice" role="status">
                  正在等待按所选模式刷新变更预览，完成后即可确认执行恢复。
                </div>
              ) : null}

              {/* Validation Status Banner */}
              <div
                className={`adm-dryrun-banner ${
                  !report.valid
                    ? "adm-dryrun-banner--blocked"
                    : warningCount > 0
                      ? "adm-dryrun-banner--warn"
                      : "adm-dryrun-banner--pass"
                }`}
                role={report.valid ? "status" : "alert"}
              >
                <MaterialIcon
                  name={!report.valid ? "error" : warningCount > 0 ? "warning" : "check_circle"}
                  size={20}
                />
                <div className="adm-dryrun-banner-text">
                  <strong>
                    {!report.valid
                      ? `校验未通过，已阻止写入（${errorCount} 项错误${warningCount > 0 ? `，${warningCount} 项提醒` : ""}）`
                      : warningCount > 0
                        ? `校验通过，包含 ${warningCount} 项提醒`
                        : "校验通过，尚未写入任何数据"}
                  </strong>
                  <p>
                    {!report.valid
                      ? "请根据下方明细修正备份文件内容或重新导出整站备份，系统不会改动当前站点数据。"
                      : "以下均为恢复前的模拟预演结果；只有点击底部“确认执行恢复”后才会真正写入站点。"}
                  </p>
                </div>
              </div>

              {/* Validation Issues List */}
              {sortedIssues.length > 0 ? (
                <div className="adm-dryrun-issues" role="list" aria-label="备份校验明细">
                  {sortedIssues.map((issue, idx) => (
                    <div
                      key={`${issue.severity}-${issue.path}-${idx}`}
                      role="listitem"
                      className={`adm-dryrun-issue adm-dryrun-issue--${issue.severity}`}
                    >
                      <span className={`adm-dryrun-issue-badge adm-dryrun-issue-badge--${issue.severity}`}>
                        <MaterialIcon
                          name={issue.severity === "error" ? "error" : "warning"}
                          size={13}
                        />
                        <span>{issue.severity === "error" ? "错误" : "提醒"}</span>
                      </span>
                      <div className="adm-dryrun-issue-content">
                        {issue.path ? (
                          <code className="adm-dryrun-issue-path tp-mono">{issue.path}</code>
                        ) : null}
                        <span>{sanitizePlainChineseCopy(issue.message)}</span>
                      </div>
                    </div>
                  ))}
                </div>
              ) : null}

              {/* Exact Summary Counters */}
              <div className="adm-dryrun-totals" aria-label="变更数量统计">
                <div className="adm-dryrun-stat adm-dryrun-stat--add">
                  <span className="adm-dryrun-stat-label">将新增</span>
                  <strong className="adm-dryrun-stat-val tp-mono">{report.totals.add}</strong>
                </div>
                <div className="adm-dryrun-stat adm-dryrun-stat--update">
                  <span className="adm-dryrun-stat-label">将更新</span>
                  <strong className="adm-dryrun-stat-val tp-mono">{report.totals.update}</strong>
                </div>
                <div className="adm-dryrun-stat adm-dryrun-stat--skip">
                  <span className="adm-dryrun-stat-label">将跳过</span>
                  <strong className="adm-dryrun-stat-val tp-mono">{report.totals.skip}</strong>
                </div>
                <div
                  className={`adm-dryrun-stat adm-dryrun-stat--remove${
                    report.totals.remove > 0 ? " adm-dryrun-stat--remove-active" : ""
                  }`}
                >
                  <span className="adm-dryrun-stat-label">将删除</span>
                  <strong className="adm-dryrun-stat-val tp-mono">{report.totals.remove}</strong>
                </div>
              </div>

              {/* Per-Entity Breakdown Table */}
              <div className="adm-dryrun-table-wrap">
                <table className="adm-dryrun-table">
                  <thead>
                    <tr>
                      <th scope="col">数据分类</th>
                      <th scope="col">将新增</th>
                      <th scope="col">将更新</th>
                      <th scope="col">将跳过</th>
                      <th scope="col">将删除</th>
                      <th scope="col">主要变更摘要</th>
                    </tr>
                  </thead>
                  <tbody>
                    {report.diffs.map((diff) => {
                      const label = diff.label.trim() || ENTITY_FALLBACK_LABELS[diff.entity];
                      const highlights = diff.highlights ?? [];
                      return (
                        <tr key={diff.entity}>
                          <th scope="row" className="adm-dryrun-entity-cell">
                            {label}
                          </th>
                          <td className="tp-mono adm-dryrun-num" data-nonzero={diff.add > 0 ? "true" : "false"}>
                            {diff.add}
                          </td>
                          <td
                            className="tp-mono adm-dryrun-num"
                            data-nonzero={diff.update > 0 ? "true" : "false"}
                          >
                            {diff.update}
                          </td>
                          <td className="tp-mono adm-dryrun-num">{diff.skip}</td>
                          <td
                            className={`tp-mono adm-dryrun-num${
                              diff.remove > 0 ? " adm-dryrun-num--danger" : ""
                            }`}
                          >
                            {diff.remove}
                          </td>
                          <td className="adm-dryrun-highlights-cell">
                            {highlights.length === 0 ? (
                              <span className="adm-dryrun-muted">无变更明细</span>
                            ) : (
                              <ul className="adm-dryrun-highlights-list">
                                {highlights.slice(0, 6).map((item, hIdx) => (
                                  <li key={`${diff.entity}-h-${hIdx}`}>
                                    {sanitizePlainChineseCopy(item)}
                                  </li>
                                ))}
                                {highlights.length > 6 ? (
                                  <li className="adm-dryrun-muted">
                                    其余 {highlights.length - 6} 项变更已折叠
                                  </li>
                                ) : null}
                              </ul>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              {/* Destructive Impact Warning Box for Replace Mode */}
              {isReplace ? (
                <div className="adm-dryrun-danger-box" role="region" aria-label="完整覆盖风险确认">
                  <div className="adm-dryrun-danger-head">
                    <MaterialIcon name="warning" size={20} />
                    <strong>高风险提示：完整覆盖恢复将替换现有站点数据</strong>
                  </div>

                  {report.destructiveImpact.length > 0 ? (
                    <ul className="adm-dryrun-danger-list">
                      {report.destructiveImpact.map((impact, idx) => (
                        <li key={`impact-${idx}`}>{sanitizePlainChineseCopy(impact)}</li>
                      ))}
                    </ul>
                  ) : (
                    <p className="adm-dryrun-danger-desc">
                      当前为完整覆盖恢复模式，现有站点中未包含在该备份文件内的页面、标签、跳转与访问控制规则将被清除。建议先导出当前站点备份再操作。
                    </p>
                  )}

                  <label htmlFor={confirmCheckId} className="adm-dryrun-confirm-check">
                    <input
                      id={confirmCheckId}
                      type="checkbox"
                      checked={replaceConfirmed}
                      disabled={applying || !report.valid}
                      onChange={(event) => {
                        triggerHaptic("switch");
                        setReplaceConfirmed(event.target.checked);
                      }}
                    />
                    <span>我已了解完整覆盖将替换现有站点数据，确认继续恢复</span>
                  </label>
                </div>
              ) : null}
            </>
          )}
        </div>

        {/* Modal Footer */}
        <div className="adm-dryrun-footer">
          <div className="adm-dryrun-footer-hint">
            {report && !report.valid ? (
              <span className="adm-dryrun-blocked-note">
                <MaterialIcon name="error" size={15} />
                <span>请先修复备份文件中的校验错误，再重新选择文件执行恢复。</span>
              </span>
            ) : isReplace && report?.valid && !replaceConfirmed ? (
              <span className="adm-dryrun-muted">请先勾选上方风险确认框后，再点击确认执行恢复。</span>
            ) : (
              <span className="adm-dryrun-muted">执行恢复前不会向站点写入任何数据。</span>
            )}
          </div>

          <div className="adm-row" style={{ gap: 8 }}>
            <button
              type="button"
              className="tp-btn tp-btn--outlined tp-btn--sm"
              disabled={applying}
              onClick={() => {
                triggerHaptic("tap");
                onCancel();
              }}
            >
              取消
            </button>
            <button
              type="button"
              className={`tp-btn ${isReplace ? "tp-btn--destructive" : "tp-btn--filled"} tp-btn--sm`}
              disabled={!canApply}
              onClick={() => {
                triggerHaptic("tap");
                onConfirmApply();
              }}
            >
              <MaterialIcon name={isReplace ? "warning" : "check_circle"} size={16} />
              <span>{applying ? "正在恢复数据..." : "确认执行恢复"}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
