import React, { useMemo } from "react";
import type { SecurityPostureCheck, SecurityPostureReport } from "../../shared/types";
import { triggerHaptic } from "../../client/engine/haptics";
import { ExpressiveLoadingSpinner, MaterialIcon } from "../components/Md3Controls";
import { formatZhDateTime, sanitizePlainChineseCopy } from "./formatters";

export interface SecurityPosturePanelProps {
  report: SecurityPostureReport | null;
  loading: boolean;
  onRefresh: () => void;
}

const OVERALL_META: Record<
  SecurityPostureReport["overallStatus"],
  {
    label: string;
    icon: "check_circle" | "warning" | "error";
    description: string;
  }
> = {
  healthy: {
    label: "状态良好",
    icon: "check_circle",
    description: "核心登录防护、数据表结构与基础安全配置均已通过检查，建议保持定期导出备份。",
  },
  attention: {
    label: "建议关注",
    icon: "warning",
    description: "发现可以进一步加固的配置项，建议按下方清单逐项处理，提升站点防护等级。",
  },
  critical: {
    label: "存在风险",
    icon: "error",
    description: "检测到高优先级安全风险，请优先处理标红项目并在 Cloudflare 后台设置中更新相关凭据。",
  },
};

const CHECK_META: Record<
  SecurityPostureCheck["status"],
  {
    label: string;
    icon: "check_circle" | "warning" | "error";
    order: number;
  }
> = {
  error: { label: "需要处理", icon: "error", order: 0 },
  warning: { label: "建议关注", icon: "warning", order: 1 },
  pass: { label: "已通过", icon: "check_circle", order: 2 },
};

const RING_RADIUS = 46;
const RING_CIRCUMFERENCE = 2 * Math.PI * RING_RADIUS;

export function SecurityPosturePanel({
  report,
  loading,
  onRefresh,
}: SecurityPosturePanelProps) {
  const sortedChecks = useMemo(() => {
    if (!report) return [];
    return [...report.checks].sort(
      (a, b) => CHECK_META[a.status].order - CHECK_META[b.status].order,
    );
  }, [report]);

  const counts = useMemo(() => {
    let pass = 0;
    let warning = 0;
    let error = 0;
    if (report) {
      for (const item of report.checks) {
        if (item.status === "pass") pass += 1;
        else if (item.status === "warning") warning += 1;
        else error += 1;
      }
    }
    return { pass, warning, error };
  }, [report]);

  const handleRefresh = () => {
    triggerHaptic("tap");
    onRefresh();
  };

  if (loading && !report) {
    return (
      <section className="adm-card adm-posture-panel" aria-label="站点安全状态总览">
        <ExpressiveLoadingSpinner label="正在全面检查站点安全状态..." />
      </section>
    );
  }

  if (!report) {
    return (
      <section className="adm-card adm-posture-panel" aria-label="站点安全状态总览">
        <div className="adm-posture-header">
          <div className="adm-posture-title-group">
            <MaterialIcon name="shield" size={22} />
            <div>
              <h3 className="tp-card-title">站点安全体检</h3>
              <p className="adm-posture-subtitle">实时检查后台凭据强度、登录风控、数据表与备份状态</p>
            </div>
          </div>
          <button
            type="button"
            className="tp-btn tp-btn--filled tp-btn--sm"
            disabled={loading}
            onClick={handleRefresh}
          >
            <MaterialIcon name="refresh" size={16} />
            <span>立即体检</span>
          </button>
        </div>
        <div className="adm-notice">
          暂未获取到安全体检报告。请点击右上角“立即体检”重新加载；若多次失败，请检查网络连接或重新登录后台。
        </div>
      </section>
    );
  }

  const clampedScore = Math.max(0, Math.min(100, Math.round(report.score)));
  const strokeOffset = RING_CIRCUMFERENCE * (1 - clampedScore / 100);
  const overall = OVERALL_META[report.overallStatus];
  const failedAndBlocked24h = report.recentAuth.failure24h + report.recentAuth.blocked24h;

  return (
    <section className="adm-posture-panel" aria-label="站点安全状态总览">
      {/* Overall Score & Summary Hero Card */}
      <div className={`adm-card adm-posture-hero adm-posture-hero--${report.overallStatus}`}>
        <div className="adm-posture-header">
          <div className="adm-posture-title-group">
            <MaterialIcon name="shield" size={22} />
            <div>
              <h3 className="tp-card-title">站点安全体检</h3>
              <p className="adm-posture-subtitle">
                最近体检时间：{formatZhDateTime(report.checkedAt)}
              </p>
            </div>
          </div>
          <button
            type="button"
            className="tp-btn tp-btn--tonal tp-btn--sm"
            disabled={loading}
            onClick={handleRefresh}
          >
            <MaterialIcon name="refresh" size={16} />
            <span>{loading ? "正在体检..." : "重新体检"}</span>
          </button>
        </div>

        <div className="adm-posture-hero-body">
          <div
            className={`adm-posture-meter adm-posture-meter--${report.overallStatus}`}
            role="img"
            aria-label={`站点安全健康评分 ${clampedScore} 分，当前${overall.label}`}
          >
            <svg className="adm-posture-ring" viewBox="0 0 112 112" aria-hidden="true">
              <circle
                className="adm-posture-ring-track"
                cx="56"
                cy="56"
                r={RING_RADIUS}
              />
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
              <span className="adm-posture-score-unit">健康分</span>
            </div>
          </div>

          <div className="adm-posture-summary">
            <div className="adm-row" style={{ gap: 8 }}>
              <span className={`adm-posture-status-badge adm-posture-status-badge--${report.overallStatus}`}>
                <MaterialIcon name={overall.icon} size={16} />
                <span>{overall.label}</span>
              </span>
              <span className="tp-chip tp-chip--surface">已通过 {counts.pass} 项</span>
              {counts.warning > 0 ? (
                <span className="tp-chip tp-chip--tertiary">建议关注 {counts.warning} 项</span>
              ) : null}
              {counts.error > 0 ? (
                <span className="tp-chip tp-chip--error">存在风险 {counts.error} 项</span>
              ) : null}
            </div>
            <p className="adm-posture-lead">{overall.description}</p>
            <p className="adm-posture-privacy-note">
              <MaterialIcon name="lock" size={14} />
              <span>所有凭据仅在服务端校验，页面与日志中绝不回显管理员密码或会话密钥原文。</span>
            </p>
          </div>
        </div>
      </div>

      {/* 4 Summary KPI Tiles */}
      <div className="adm-posture-kpi-grid">
        <div className="adm-kpi-card adm-posture-kpi">
          <div className="adm-posture-kpi-head">
            <span className="adm-kpi-label">24小时成功登录</span>
            <MaterialIcon name="check_circle" size={16} />
          </div>
          <div className="adm-kpi-val tp-mono">{report.recentAuth.success24h}</div>
          <div className="adm-kpi-sub">
            最近成功：{formatZhDateTime(report.recentAuth.lastSuccessAt, "近期无记录")}
          </div>
        </div>

        <div
          className={`adm-kpi-card adm-posture-kpi${failedAndBlocked24h > 0 ? " adm-posture-kpi--attention" : ""}`}
        >
          <div className="adm-posture-kpi-head">
            <span className="adm-kpi-label">24小时失败与拦截</span>
            <MaterialIcon name="warning" size={16} />
          </div>
          <div className="adm-kpi-val tp-mono">{failedAndBlocked24h}</div>
          <div className="adm-kpi-sub">
            失败 {report.recentAuth.failure24h} 次 · 已拦截 {report.recentAuth.blocked24h} 次
          </div>
        </div>

        <div
          className={`adm-kpi-card adm-posture-kpi${report.recentAuth.activeLockouts > 0 ? " adm-posture-kpi--risk" : ""}`}
        >
          <div className="adm-posture-kpi-head">
            <span className="adm-kpi-label">当前锁定数量</span>
            <MaterialIcon name="lock" size={16} />
          </div>
          <div className="adm-kpi-val tp-mono">{report.recentAuth.activeLockouts}</div>
          <div className="adm-kpi-sub">
            {report.recentAuth.activeLockouts > 0
              ? "有异常来源正处于防暴力破解冷却期"
              : "当前没有来源处于冷却锁定状态"}
          </div>
        </div>

        <div className="adm-kpi-card adm-posture-kpi">
          <div className="adm-posture-kpi-head">
            <span className="adm-kpi-label">审计日志留存</span>
            <MaterialIcon name="history" size={16} />
          </div>
          <div className="adm-kpi-val tp-mono">{report.auditStatus.totalLogs}</div>
          <div className="adm-kpi-sub">
            自动保留近 {report.auditStatus.retentionDays} 天 · 上限 {report.auditStatus.maxEntries} 条
          </div>
        </div>
      </div>

      {/* Database Migration Readiness & Recent Backup Timestamps */}
      <div className="adm-posture-meta-grid">
        <div className="adm-card adm-card--tonal adm-posture-meta-card">
          <div className="adm-posture-meta-head">
            <MaterialIcon name="layers" size={18} />
            <h4 className="adm-posture-meta-title">数据库升级与数据表状态</h4>
            <span className="tp-chip tp-chip--secondary tp-mono">
              版本 {report.migrationStatus.currentVersion || "初始版本"}
            </span>
          </div>
          <div className="adm-posture-ready-list">
            <div className="adm-posture-ready-row">
              <span>操作审计日志表</span>
              <span
                className={`adm-posture-mini-badge ${
                  report.migrationStatus.auditTableReady
                    ? "adm-posture-mini-badge--ok"
                    : "adm-posture-mini-badge--warn"
                }`}
              >
                <MaterialIcon
                  name={report.migrationStatus.auditTableReady ? "check_circle" : "warning"}
                  size={14}
                />
                <span>{report.migrationStatus.auditTableReady ? "已就绪" : "待初始化"}</span>
              </span>
            </div>
            <div className="adm-posture-ready-row">
              <span>媒体安全校验表</span>
              <span
                className={`adm-posture-mini-badge ${
                  report.migrationStatus.mediaIntegrityReady
                    ? "adm-posture-mini-badge--ok"
                    : "adm-posture-mini-badge--warn"
                }`}
              >
                <MaterialIcon
                  name={report.migrationStatus.mediaIntegrityReady ? "check_circle" : "warning"}
                  size={14}
                />
                <span>{report.migrationStatus.mediaIntegrityReady ? "已就绪" : "待初始化"}</span>
              </span>
            </div>
          </div>
        </div>

        <div className="adm-card adm-card--tonal adm-posture-meta-card">
          <div className="adm-posture-meta-head">
            <MaterialIcon name="clock" size={18} />
            <h4 className="adm-posture-meta-title">近期备份导出与恢复记录</h4>
          </div>
          <div className="adm-posture-ready-list">
            <div className="adm-posture-ready-row">
              <span>最近导出备份</span>
              <span className="tp-mono adm-posture-time-val">
                {formatZhDateTime(report.backupStatus.lastExportAt, "尚未导出")}
              </span>
            </div>
            <div className="adm-posture-ready-row">
              <span>最近执行恢复</span>
              <span className="tp-mono adm-posture-time-val">
                {formatZhDateTime(report.backupStatus.lastImportAt, "尚未执行")}
              </span>
            </div>
          </div>
          {!report.backupStatus.lastExportAt ? (
            <p className="adm-posture-hint">
              建议前往“站点与备份”定期导出完整备份文件并离线保存，降低误操作风险。
            </p>
          ) : null}
        </div>
      </div>

      {/* Complete Security Checklist */}
      <div className="adm-card adm-posture-checklist-card">
        <div className="adm-row adm-row--between">
          <h4 className="tp-card-title">安全检查明细（共 {sortedChecks.length} 项）</h4>
          <span className="adm-posture-subtitle">按风险优先级排序</span>
        </div>

        {sortedChecks.length === 0 ? (
          <div className="adm-notice">当前暂无检查明细条目，请点击上方“重新体检”刷新状态。</div>
        ) : (
          <div className="adm-posture-checks" role="list">
            {sortedChecks.map((check) => {
              const meta = CHECK_META[check.status];
              const cleanTitle = sanitizePlainChineseCopy(check.title);
              const cleanSummary = sanitizePlainChineseCopy(check.summary);
              const cleanRec = sanitizePlainChineseCopy(check.recommendation);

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
                      <strong className="adm-posture-check-title">{cleanTitle}</strong>
                    </div>
                    <span className={`adm-posture-check-badge adm-posture-check-badge--${check.status}`}>
                      <MaterialIcon name={meta.icon} size={13} />
                      <span>{meta.label}</span>
                    </span>
                  </div>

                  <p className="adm-posture-check-summary">{cleanSummary}</p>

                  {cleanRec.trim() ? (
                    <div className="adm-posture-check-rec">
                      <MaterialIcon name="lightbulb" size={15} />
                      <span>处理建议：{cleanRec}</span>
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
