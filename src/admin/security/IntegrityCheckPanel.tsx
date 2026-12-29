import React, { useMemo, useState } from "react";
import type {
  DatabaseIntegrityReport,
  IntegrityCheckItem,
  IntegrityRepairResult,
} from "../../worker/security/integrity-check";
import { triggerHaptic } from "../../client/engine/haptics";
import { ExpressiveLoadingSpinner, MaterialIcon } from "../components/Md3Controls";
import { formatZhDateTime, sanitizePlainChineseCopy } from "./formatters";

export interface IntegrityCheckPanelProps {
  report: DatabaseIntegrityReport | null;
  loading: boolean;
  repairing?: boolean;
  lastRepairResult?: IntegrityRepairResult | null;
  onRefresh: () => void;
  onRepair?: () => Promise<IntegrityRepairResult | void>;
  onOpenPage?: (pageId: string) => void;
}

const CHECK_STATUS_META: Record<
  IntegrityCheckItem["status"],
  {
    label: string;
    icon: "check_circle" | "warning" | "error";
    order: number;
  }
> = {
  error: { label: "需要处理", icon: "error", order: 0 },
  warning: { label: "建议清理", icon: "warning", order: 1 },
  pass: { label: "状态正常", icon: "check_circle", order: 2 },
};

const RING_RADIUS = 46;
const RING_CIRCUMFERENCE = 2 * Math.PI * RING_RADIUS;

export function IntegrityCheckPanel({
  report,
  loading,
  repairing = false,
  lastRepairResult = null,
  onRefresh,
  onRepair,
  onOpenPage,
}: IntegrityCheckPanelProps) {
  const [internalRepairing, setInternalRepairing] = useState(false);
  const [localRepairResult, setLocalRepairResult] = useState<IntegrityRepairResult | null>(null);
  const [repairError, setRepairError] = useState<string | null>(null);

  const isRepairBusy = repairing || internalRepairing;
  const activeRepairResult = lastRepairResult ?? localRepairResult;

  const sortedChecks = useMemo(() => {
    if (!report) return [];
    return [...report.checks].sort(
      (a, b) => CHECK_STATUS_META[a.status].order - CHECK_STATUS_META[b.status].order,
    );
  }, [report]);

  const counts = useMemo(() => {
    let pass = 0;
    let warning = 0;
    let error = 0;
    let repairable = 0;
    if (report) {
      for (const item of report.checks) {
        if (item.status === "pass") pass += 1;
        else if (item.status === "warning") warning += 1;
        else error += 1;
        if (item.repairable && item.status !== "pass") repairable += 1;
      }
    }
    return { pass, warning, error, repairable };
  }, [report]);

  const handleRefresh = () => {
    triggerHaptic("tap");
    setRepairError(null);
    onRefresh();
  };

  const handleRepair = async () => {
    if (!onRepair || isRepairBusy) return;
    triggerHaptic("tap");
    setInternalRepairing(true);
    setRepairError(null);
    try {
      const result = await onRepair();
      if (result) {
        setLocalRepairResult(result);
      }
    } catch (err) {
      const msg = err instanceof Error ? sanitizePlainChineseCopy(err.message) : "";
      setRepairError(
        msg
          ? `清理孤立与过期记录失败：${msg}。请检查网络连接或稍后重试。`
          : "清理孤立与过期记录时发生网络异常，现有站点内容未受影响，请稍后重试。",
      );
    } finally {
      setInternalRepairing(false);
    }
  };

  if (loading && !report) {
    return (
      <section className="adm-card adm-posture-panel" aria-label="站点数据完整性检查">
        <ExpressiveLoadingSpinner label="正在检查站点数据完整性与关联记录..." />
      </section>
    );
  }

  if (!report) {
    return (
      <section className="adm-card adm-posture-panel" aria-label="站点数据完整性检查">
        <div className="adm-posture-header">
          <div className="adm-posture-title-group">
            <MaterialIcon name="database" size={22} />
            <div>
              <h3 className="tp-card-title">数据完整性检查</h3>
              <p className="adm-posture-subtitle">
                核验站点配置、页面结构、孤立关联记录、跳转环路与日志容量
              </p>
            </div>
          </div>
          <button
            type="button"
            className="tp-btn tp-btn--filled tp-btn--sm"
            disabled={loading}
            onClick={handleRefresh}
          >
            <MaterialIcon name="refresh" size={16} />
            <span>立即检查</span>
          </button>
        </div>
        <div className="adm-notice">
          暂未获取到数据完整性报告。请点击右上角“立即检查”发起检测；若持续失败，请刷新页面或重新登录后重试。
        </div>
      </section>
    );
  }

  const clampedScore = Math.max(0, Math.min(100, Math.round(report.score)));
  const strokeOffset = RING_CIRCUMFERENCE * (1 - clampedScore / 100);
  const overallVariant: "healthy" | "attention" | "critical" =
    counts.error > 0 || clampedScore < 65
      ? "critical"
      : !report.healthy || counts.warning > 0
        ? "attention"
        : "healthy";

  const overallLabel =
    overallVariant === "healthy"
      ? "数据完整健康"
      : overallVariant === "attention"
        ? "存在可清理项"
        : "发现数据异常";

  const overallIcon: "check_circle" | "warning" | "error" =
    overallVariant === "healthy"
      ? "check_circle"
      : overallVariant === "attention"
        ? "warning"
        : "error";

  const overallLead =
    overallVariant === "healthy"
      ? "站点配置、全部页面区块与关联数据表均结构正常，未发现损坏或堆积记录。"
      : overallVariant === "attention"
        ? "站点核心内容运行正常，检测到部分孤立残余、过期锁定或待补齐扩展表，可一键安全维护。"
        : "检测到需要优先排查的数据格式或路径冲突异常，请按下方明细逐项修复，并建议先导出整站备份。";

  const hasRepairableWork =
    report.orphanCounts.total > 0 ||
    report.staleLockoutsCount > 0 ||
    report.auditRetentionOverflow > 0 ||
    report.missingReliabilityTables.length > 0 ||
    counts.repairable > 0;

  return (
    <section className="adm-posture-panel" aria-label="站点数据完整性检查">
      {/* Integrity Overview Hero Card */}
      <div className={`adm-card adm-posture-hero adm-posture-hero--${overallVariant}`}>
        <div className="adm-posture-header">
          <div className="adm-posture-title-group">
            <MaterialIcon name="database" size={22} />
            <div>
              <h3 className="tp-card-title">数据完整性检查</h3>
              <p className="adm-posture-subtitle">
                最近检查时间：{formatZhDateTime(report.checkedAt)}
              </p>
            </div>
          </div>

          <div className="adm-row" style={{ gap: 8 }}>
            {onRepair ? (
              <button
                type="button"
                className={`tp-btn ${hasRepairableWork ? "tp-btn--filled" : "tp-btn--outlined"} tp-btn--sm`}
                disabled={isRepairBusy || loading}
                onClick={() => void handleRepair()}
              >
                <MaterialIcon name="wand" size={16} />
                <span>{isRepairBusy ? "正在安全清理..." : "清理孤立与过期记录"}</span>
              </button>
            ) : null}

            <button
              type="button"
              className="tp-btn tp-btn--tonal tp-btn--sm"
              disabled={loading || isRepairBusy}
              onClick={handleRefresh}
            >
              <MaterialIcon name="refresh" size={16} />
              <span>{loading ? "检查中..." : "重新检查"}</span>
            </button>
          </div>
        </div>

        <div className="adm-posture-hero-body">
          <div
            className={`adm-posture-meter adm-posture-meter--${overallVariant}`}
            role="img"
            aria-label={`数据完整性评分 ${clampedScore} 分，当前${overallLabel}`}
          >
            <svg className="adm-posture-ring" viewBox="0 0 112 112" aria-hidden="true">
              <circle className="adm-posture-ring-track" cx="56" cy="56" r={RING_RADIUS} />
              <circle
                className="adm-posture-ring-progress"
                cx="56"
                cy="56"
                r={RING_RADIUS}
                strokeDasharray={RING_CIRCUMFERENCE}
                strokeDashoffset={strokeOffset}
              />
            </svg>
            <div className="adm-posture-meter-center" aria-hidden="true">
              <span className="adm-posture-score tp-mono">{clampedScore}</span>
              <span className="adm-posture-score-unit">完整分</span>
            </div>
          </div>

          <div className="adm-posture-summary">
            <div className="adm-row" style={{ gap: 8 }}>
              <span className={`adm-posture-status-badge adm-posture-status-badge--${overallVariant}`}>
                <MaterialIcon name={overallIcon} size={16} />
                <span>{overallLabel}</span>
              </span>
              <span className="tp-chip tp-chip--surface">正常 {counts.pass} 项</span>
              {counts.warning > 0 ? (
                <span className="tp-chip tp-chip--tertiary">待清理 {counts.warning} 项</span>
              ) : null}
              {counts.error > 0 ? (
                <span className="tp-chip tp-chip--error">异常 {counts.error} 项</span>
              ) : null}
            </div>
            <p className="adm-posture-lead">{overallLead}</p>
            <p className="adm-posture-privacy-note">
              <MaterialIcon name="lock" size={14} />
              <span>
                一键维护仅清理无主残余记录、已过期登录冷却与超期旧日志，并补齐缺失扩展表，绝不删除任何页面或站点设置。
              </span>
            </p>
          </div>
        </div>
      </div>

      {/* Repair Feedback Notices */}
      {repairError ? (
        <div className="adm-notice adm-notice--error" role="alert">
          {repairError}
        </div>
      ) : null}

      {activeRepairResult ? (
        <div
          className={`adm-notice${activeRepairResult.ok ? "" : " adm-notice--error"}`}
          role="status"
        >
          <div className="adm-row adm-row--between" style={{ gap: 8 }}>
            <strong>{sanitizePlainChineseCopy(activeRepairResult.summary)}</strong>
            <span className="adm-posture-time-val tp-mono">
              {formatZhDateTime(activeRepairResult.repairedAt)}
            </span>
          </div>
          <div className="adm-row" style={{ gap: 8, marginTop: 8 }}>
            <span className="tp-chip tp-chip--surface">
              已清理孤立记录 {activeRepairResult.cleanedOrphans.total} 条
            </span>
            <span className="tp-chip tp-chip--surface">
              已清理过期锁定 {activeRepairResult.clearedExpiredLockouts} 条
            </span>
            <span className="tp-chip tp-chip--surface">
              已裁剪旧日志{" "}
              {activeRepairResult.prunedAuditLogs.deletedExpired +
                activeRepairResult.prunedAuditLogs.deletedOverflow}{" "}
              条
            </span>
            {activeRepairResult.bootstrappedTables.length > 0 ? (
              <span className="tp-chip tp-chip--primary">
                已补齐扩展表 {activeRepairResult.bootstrappedTables.length} 张
              </span>
            ) : null}
          </div>
        </div>
      ) : null}

      {/* 4 Summary KPI Cards */}
      <div className="adm-posture-kpi-grid">
        <div
          className={`adm-kpi-card adm-posture-kpi${report.orphanCounts.total > 0 ? " adm-posture-kpi--attention" : ""}`}
        >
          <div className="adm-posture-kpi-head">
            <span className="adm-kpi-label">孤立关联记录</span>
            <MaterialIcon name="layers" size={16} />
          </div>
          <div className="adm-kpi-val tp-mono">{report.orphanCounts.total}</div>
          <div className="adm-kpi-sub">
            属性 {report.orphanCounts.pageMeta} · 版本 {report.orphanCounts.pageRevisions} · 标签{" "}
            {report.orphanCounts.pageTaxonomies} · 媒体 {report.orphanCounts.mediaIntegrity}
          </div>
        </div>

        <div
          className={`adm-kpi-card adm-posture-kpi${report.corruptedPageIds.length > 0 ? " adm-posture-kpi--risk" : ""}`}
        >
          <div className="adm-posture-kpi-head">
            <span className="adm-kpi-label">格式损坏页面</span>
            <MaterialIcon name={report.corruptedPageIds.length > 0 ? "error" : "check_circle"} size={16} />
          </div>
          <div className="adm-kpi-val tp-mono">{report.corruptedPageIds.length}</div>
          <div className="adm-kpi-sub">
            {report.corruptedPageIds.length > 0
              ? "需打开异常页面重新保存或恢复版本"
              : "所有页面内容结构解析完好"}
          </div>
        </div>

        <div
          className={`adm-kpi-card adm-posture-kpi${report.redirectCycles.length > 0 ? " adm-posture-kpi--risk" : ""}`}
        >
          <div className="adm-posture-kpi-head">
            <span className="adm-kpi-label">跳转死循环</span>
            <MaterialIcon name={report.redirectCycles.length > 0 ? "warning" : "check_circle"} size={16} />
          </div>
          <div className="adm-kpi-val tp-mono">{report.redirectCycles.length}</div>
          <div className="adm-kpi-sub">
            {report.redirectCycles.length > 0
              ? "存在循环重定向，请及时断开环路"
              : "网址跳转规则无环路冲突"}
          </div>
        </div>

        <div
          className={`adm-kpi-card adm-posture-kpi${
            report.staleLockoutsCount > 0 || report.auditRetentionOverflow > 0
              ? " adm-posture-kpi--attention"
              : ""
          }`}
        >
          <div className="adm-posture-kpi-head">
            <span className="adm-kpi-label">过期锁定与日志量</span>
            <MaterialIcon name="history" size={16} />
          </div>
          <div className="adm-kpi-val tp-mono">{report.staleLockoutsCount}</div>
          <div className="adm-kpi-sub">
            过期冷却 {report.staleLockoutsCount} 条 · 审计日志共 {report.auditLogCount} 条
          </div>
        </div>
      </div>

      {/* Actionable Anomalies Callouts (Corrupted Pages / Duplicate Slugs / Redirect Cycles) */}
      {report.corruptedPageIds.length > 0 ||
      report.duplicateSlugs.length > 0 ||
      report.redirectCycles.length > 0 ? (
        <div className="adm-card adm-card--tonal adm-posture-meta-card">
          <div className="adm-posture-meta-head">
            <MaterialIcon name="warning" size={18} />
            <h4 className="adm-posture-meta-title">需人工排查的定位清单</h4>
          </div>

          <div className="adm-posture-ready-list">
            {report.corruptedPageIds.map((pageId) => (
              <div key={`corrupt-${pageId}`} className="adm-posture-ready-row">
                <span>
                  页面数据格式异常 · 编号 <code className="tp-mono">{pageId}</code>
                </span>
                {onOpenPage ? (
                  <button
                    type="button"
                    className="tp-btn tp-btn--outlined tp-btn--sm"
                    onClick={() => {
                      triggerHaptic("tap");
                      onOpenPage(pageId);
                    }}
                  >
                    <MaterialIcon name="edit" size={14} />
                    <span>前往处理</span>
                  </button>
                ) : null}
              </div>
            ))}

            {report.duplicateSlugs.map((slug) => (
              <div key={`dup-${slug}`} className="adm-posture-ready-row">
                <span>
                  重复的页面访问路径：<code className="tp-mono">/{slug}</code>
                </span>
                <span className="adm-posture-mini-badge adm-posture-mini-badge--warn">
                  需修改路径
                </span>
              </div>
            ))}

            {report.redirectCycles.map((cycleInfo, idx) => (
              <div key={`cycle-${idx}`} className="adm-posture-ready-row">
                <span>
                  跳转死循环：<code className="tp-mono">{cycleInfo.cycle.join(" -> ")}</code>
                </span>
                <span className="adm-posture-mini-badge adm-posture-mini-badge--warn">
                  需断开环路
                </span>
              </div>
            ))}
          </div>
        </div>
      ) : null}

      {/* Full Integrity Checklist */}
      <div className="adm-card adm-posture-checklist-card">
        <div className="adm-row adm-row--between">
          <h4 className="tp-card-title">完整性诊断明细（共 {sortedChecks.length} 项）</h4>
          <span className="adm-posture-subtitle">优先展示异常与待清理项</span>
        </div>

        {sortedChecks.length === 0 ? (
          <div className="adm-notice">当前暂无诊断条目，请点击上方“重新检查”刷新结果。</div>
        ) : (
          <div className="adm-posture-checks" role="list">
            {sortedChecks.map((check) => {
              const meta = CHECK_STATUS_META[check.status];
              return (
                <article
                  key={check.id}
                  role="listitem"
                  className={`adm-posture-check adm-posture-check--${check.status}`}
                >
                  <div className="adm-posture-check-head">
                    <div className="adm-posture-check-title-wrap">
                      <span className={`adm-posture-check-icon adm-posture-check-icon--${check.status}`}>
                        <MaterialIcon name={meta.icon} size={18} />
                      </span>
                      <strong className="adm-posture-check-title">
                        {sanitizePlainChineseCopy(check.title)}
                      </strong>
                      {check.affectedCount > 0 ? (
                        <span className="tp-chip tp-chip--surface tp-mono">
                          涉及 {check.affectedCount} 项
                        </span>
                      ) : null}
                      {check.repairable && check.status !== "pass" ? (
                        <span className="tp-chip tp-chip--secondary">支持一键安全清理</span>
                      ) : null}
                    </div>
                    <span className={`adm-posture-check-badge adm-posture-check-badge--${check.status}`}>
                      <MaterialIcon name={meta.icon} size={13} />
                      <span>{meta.label}</span>
                    </span>
                  </div>

                  <p className="adm-posture-check-summary">
                    {sanitizePlainChineseCopy(check.summary)}
                  </p>

                  {check.recommendation.trim() ? (
                    <div className="adm-posture-check-rec">
                      <MaterialIcon name="lightbulb" size={15} />
                      <span>处理建议：{sanitizePlainChineseCopy(check.recommendation)}</span>
                    </div>
                  ) : null}
                </article>
              );
            })}
          </div>
        )}
      </div>
    </section>
  );
}
