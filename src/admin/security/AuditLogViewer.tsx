import React, { useState } from "react";
import type {
  AuditCategory,
  AuditLogEntry,
  AuditLogQueryResult,
  AuditOutcome,
} from "../../shared/types";
import { triggerHaptic } from "../../client/engine/haptics";
import { ExpressiveLoadingSpinner, MaterialIcon } from "../components/Md3Controls";
import {
  formatMaskedIpFingerprint,
  formatZhDateTime,
  sanitizeAuditDetails,
  sanitizePlainChineseCopy,
} from "./formatters";

export interface AuditLogFilterState {
  category: string;
  outcome: string;
  search: string;
}

export interface AuditLogViewerProps {
  data: AuditLogQueryResult | null;
  loading: boolean;
  filters: AuditLogFilterState;
  onFilterChange: (next: AuditLogFilterState) => void;
  onRefresh: () => void;
  onPrune?: () => Promise<void>;
}

const CATEGORY_OPTIONS: Array<{ value: "" | AuditCategory; label: string }> = [
  { value: "", label: "全部" },
  { value: "auth", label: "登录认证" },
  { value: "page", label: "页面内容" },
  { value: "settings", label: "站点设置" },
  { value: "security", label: "安全风控" },
  { value: "media", label: "媒体文件" },
  { value: "backup", label: "备份恢复" },
  { value: "system", label: "系统" },
];

const CATEGORY_LABEL_MAP: Record<AuditCategory, string> = {
  auth: "登录认证",
  page: "页面内容",
  settings: "站点设置",
  security: "安全风控",
  media: "媒体文件",
  backup: "备份恢复",
  system: "系统",
};

const OUTCOME_OPTIONS: Array<{
  value: "" | AuditOutcome;
  label: string;
  icon?: "check_circle" | "warning" | "shield";
}> = [
  { value: "", label: "全部" },
  { value: "success", label: "成功", icon: "check_circle" },
  { value: "failure", label: "失败", icon: "warning" },
  { value: "blocked", label: "已拦截", icon: "shield" },
];

const OUTCOME_META: Record<
  AuditOutcome,
  { label: string; icon: "check_circle" | "warning" | "shield" }
> = {
  success: { label: "成功", icon: "check_circle" },
  failure: { label: "失败", icon: "warning" },
  blocked: { label: "已拦截", icon: "shield" },
};

const ACTION_LABEL_MAP: Record<string, string> = {
  "auth.login": "管理员登录",
  "auth.login_success": "管理员登录成功",
  "auth.login_failed": "管理员登录失败",
  "auth.login_failure": "管理员登录失败",
  "auth.login_blocked": "异常登录已被拦截",
  "auth.login_rate_limited": "触发防爆破冷却限制",
  "auth.turnstile_failed": "人机校验未通过",
  "auth.logout": "退出管理后台",
  "auth.setup_completed": "完成站点初始化",
  "setup.complete": "完成站点初始化",
  "page.create": "新建页面内容",
  "page.created": "新建页面内容",
  "page.update": "更新页面内容",
  "page.updated": "更新页面内容",
  "page.delete": "删除页面内容",
  "page.deleted": "删除页面内容",
  "page.duplicate": "复制页面内容",
  "page.duplicated": "复制页面内容",
  "page.restore_revision": "恢复页面历史版本",
  "page.revision_restored": "恢复页面历史版本",
  "settings.update": "更新站点设置",
  "settings.updated": "更新站点设置",
  "taxonomy.save": "保存分类标签",
  "taxonomy.saved": "保存分类标签",
  "taxonomy.delete": "删除分类标签",
  "taxonomy.deleted": "删除分类标签",
  "redirect.save": "保存跳转规则",
  "redirect.saved": "保存跳转规则",
  "redirect.delete": "删除跳转规则",
  "redirect.deleted": "删除跳转规则",
  "verification.save": "保存站长验证文件",
  "verification.delete": "删除站长验证文件",
  "access_rule.save": "保存访问控制规则",
  "access_rule.saved": "保存访问控制规则",
  "access_rule.delete": "删除访问控制规则",
  "access_rule.deleted": "删除访问控制规则",
  "error_page.update": "更新自定义错误页面",
  "error_page.saved": "更新自定义错误页面",
  "security.csrf_blocked": "拦截跨站来源请求",
  "security.access_blocked": "访客请求命中拦截规则",
  "security.posture_checked": "执行站点安全体检",
  "media.upload": "上传媒体文件",
  "media.uploaded": "上传媒体文件",
  "media.upload_blocked": "拦截不安全文件上传",
  "media.rejected": "拦截不安全文件上传",
  "media.external_add": "收录外部图片",
  "media.external_added": "收录外部图片",
  "media.delete": "删除媒体文件",
  "media.deleted": "删除媒体文件",
  "backup.export": "导出整站备份",
  "backup.exported": "导出整站备份",
  "backup.dry_run": "预览备份恢复变更",
  "backup.preview": "预览备份恢复变更",
  "backup.import": "执行整站备份恢复",
  "backup.imported": "执行整站备份恢复",
  "audit.prune": "清理过期审计日志",
  "audit.pruned": "清理过期审计日志",
  "system.migrate": "执行数据结构升级",
  "system.migration": "执行数据结构升级",
};

const TARGET_TYPE_LABEL_MAP: Record<string, string> = {
  auth: "后台会话",
  session: "后台会话",
  page: "页面",
  pages: "页面",
  settings: "站点设置",
  site_settings: "站点设置",
  taxonomy: "分类标签",
  redirect: "跳转规则",
  verification_file: "站长验证文件",
  access_rule: "访问规则",
  error_page: "错误页面",
  media: "媒体文件",
  media_asset: "媒体文件",
  backup: "整站备份",
  audit_log: "审计日志",
  system: "系统",
};

function getActionLabel(entry: AuditLogEntry): string {
  const mapped = ACTION_LABEL_MAP[entry.action];
  if (mapped) return mapped;
  const catLabel = CATEGORY_LABEL_MAP[entry.category] ?? "系统";
  return `${catLabel}操作`;
}

function formatTargetSummary(entry: AuditLogEntry): string {
  const typeLabel = entry.targetType ? TARGET_TYPE_LABEL_MAP[entry.targetType] ?? "" : "";
  const idPart = entry.targetId ? entry.targetId.slice(0, 32) : "";
  const cleanSummary = sanitizePlainChineseCopy(entry.summary || "");
  if (cleanSummary) {
    return typeLabel && !cleanSummary.includes(typeLabel)
      ? `${typeLabel} · ${cleanSummary}`
      : cleanSummary;
  }
  if (typeLabel && idPart) return `${typeLabel} · ${idPart}`;
  if (typeLabel) return typeLabel;
  if (idPart) return idPart;
  return "常规后台记录";
}

function formatDetailEntries(details: Record<string, unknown>): Array<[string, string]> {
  const sanitized = sanitizeAuditDetails(details);
  const rows: Array<[string, string]> = [];
  for (const [key, value] of Object.entries(sanitized)) {
    let text: string;
    if (value === null || value === undefined) {
      text = "无";
    } else if (typeof value === "boolean") {
      text = value ? "是" : "否";
    } else if (typeof value === "string" || typeof value === "number") {
      text = String(value);
    } else {
      try {
        text = JSON.stringify(value, null, 2);
      } catch {
        text = String(value);
      }
    }
    rows.push([key, text]);
  }
  return rows;
}

export function AuditLogViewer({
  data,
  loading,
  filters,
  onFilterChange,
  onRefresh,
  onPrune,
}: AuditLogViewerProps) {
  const [pruning, setPruning] = useState(false);
  const [pruneNotice, setPruneNotice] = useState<{ kind: "info" | "error"; text: string } | null>(
    null,
  );

  const hasActiveFilters = Boolean(
    filters.category || filters.outcome || filters.search.trim(),
  );

  const items = data?.items ?? [];
  const total = data?.total ?? 0;
  const retentionDays = data?.retentionDays ?? 90;
  const maxEntries = data?.maxEntries ?? 2000;

  const handlePrune = async () => {
    if (!onPrune || pruning) return;
    triggerHaptic("tap");
    setPruning(true);
    setPruneNotice(null);
    try {
      await onPrune();
      setPruneNotice({ kind: "info", text: "已完成过期审计日志清理并刷新列表。" });
    } catch (err) {
      const msg = err instanceof Error ? sanitizePlainChineseCopy(err.message) : "";
      setPruneNotice({
        kind: "error",
        text: msg
          ? `清理过期日志失败：${msg}。请稍后重试。`
          : "清理过期日志失败，请检查网络连接后重试。",
      });
    } finally {
      setPruning(false);
    }
  };

  return (
    <section className="adm-card adm-audit-viewer" aria-label="后台操作审计日志">
      {/* Header Row */}
      <div className="adm-audit-header">
        <div className="adm-audit-title-group">
          <MaterialIcon name="history" size={20} />
          <div>
            <h3 className="tp-card-title">后台操作审计日志</h3>
            <p className="adm-audit-subtitle">记录关键登录、内容编辑、设置变更与备份恢复轨迹</p>
          </div>
        </div>
        <div className="adm-row" style={{ gap: 8 }}>
          {onPrune ? (
            <button
              type="button"
              className="tp-btn tp-btn--outlined tp-btn--sm"
              disabled={pruning || loading}
              onClick={() => void handlePrune()}
            >
              <MaterialIcon name="trash" size={15} />
              <span>{pruning ? "正在清理..." : "清理过期日志"}</span>
            </button>
          ) : null}
          <button
            type="button"
            className="tp-btn tp-btn--tonal tp-btn--sm"
            disabled={loading}
            onClick={() => {
              triggerHaptic("tap");
              onRefresh();
            }}
          >
            <MaterialIcon name="refresh" size={15} />
            <span>{loading ? "加载中..." : "刷新日志"}</span>
          </button>
        </div>
      </div>

      {/* Retention Policy Bar */}
      <div className="adm-audit-retention" role="note">
        <div className="adm-audit-retention-main">
          <MaterialIcon name="shield" size={16} />
          <span>
            自动保留近 {retentionDays} 天，上限 {maxEntries} 条，敏感字段与访客地址已脱敏处理
          </span>
        </div>
        <span className="adm-audit-count tp-mono">
          显示 {items.length} / 共 {total} 条
        </span>
      </div>

      {pruneNotice ? (
        <div
          className={`adm-notice${pruneNotice.kind === "error" ? " adm-notice--error" : ""}`}
          role="status"
        >
          {pruneNotice.text}
        </div>
      ) : null}

      {/* Filter Controls */}
      <div className="adm-audit-controls">
        {/* Category Chips */}
        <div className="adm-audit-chip-row" role="group" aria-label="按操作分类筛选">
          {CATEGORY_OPTIONS.map((opt) => {
            const active = filters.category === opt.value;
            return (
              <button
                key={opt.value || "all"}
                type="button"
                className="adm-audit-filter-chip"
                data-active={active ? "true" : "false"}
                aria-pressed={active}
                onClick={() => {
                  triggerHaptic("tap");
                  onFilterChange({ ...filters, category: opt.value });
                }}
              >
                {opt.label}
              </button>
            );
          })}
        </div>

        {/* Outcome & Search Row */}
        <div className="adm-audit-toolbar">
          <div className="adm-audit-outcome-group" role="group" aria-label="按执行结果筛选">
            {OUTCOME_OPTIONS.map((opt) => {
              const active = filters.outcome === opt.value;
              return (
                <button
                  key={opt.value || "all-outcome"}
                  type="button"
                  className="adm-audit-outcome-btn"
                  data-active={active ? "true" : "false"}
                  aria-pressed={active}
                  onClick={() => {
                    triggerHaptic("tap");
                    onFilterChange({ ...filters, outcome: opt.value });
                  }}
                >
                  {opt.icon ? <MaterialIcon name={opt.icon} size={14} /> : null}
                  <span>{opt.label}</span>
                </button>
              );
            })}
          </div>

          <div className="adm-audit-search-wrap">
            <span className="adm-audit-search-icon" aria-hidden="true">
              <MaterialIcon name="search" size={16} />
            </span>
            <input
              type="search"
              className="adm-input adm-audit-search-input"
              aria-label="搜索审计日志关键词"
              placeholder="搜索操作摘要、目标对象或动作..."
              value={filters.search}
              onChange={(e) => onFilterChange({ ...filters, search: e.target.value })}
            />
            {filters.search ? (
              <button
                type="button"
                className="adm-audit-search-clear"
                aria-label="清空搜索词"
                onClick={() => onFilterChange({ ...filters, search: "" })}
              >
                <MaterialIcon name="close" size={14} />
              </button>
            ) : null}
          </div>

          {hasActiveFilters ? (
            <button
              type="button"
              className="tp-btn tp-btn--text tp-btn--sm"
              onClick={() => {
                triggerHaptic("tap");
                onFilterChange({ category: "", outcome: "", search: "" });
              }}
            >
              重置筛选
            </button>
          ) : null}
        </div>
      </div>

      {/* Audit Entries List */}
      {loading && !data ? (
        <ExpressiveLoadingSpinner label="正在加载操作审计日志..." />
      ) : items.length === 0 ? (
        <div className="adm-audit-empty">
          <MaterialIcon name="info" size={20} />
          <p>
            {hasActiveFilters
              ? "没有找到符合当前筛选条件的审计记录，请尝试切换分类或清空搜索关键词。"
              : "暂无后台操作审计记录。后续的管理员登录、内容发布、设置更新与备份操作将自动按时间顺序记录在此。"}
          </p>
        </div>
      ) : (
        <div className="adm-audit-list" role="list">
          {items.map((entry) => {
            const outcomeMeta = OUTCOME_META[entry.outcome];
            const categoryLabel = CATEGORY_LABEL_MAP[entry.category] ?? "系统";
            const actionLabel = getActionLabel(entry);
            const targetSummary = formatTargetSummary(entry);
            const ipFingerprint = formatMaskedIpFingerprint(entry.actorIpHash);
            const detailRows = formatDetailEntries(entry.details);

            return (
              <article
                key={entry.id}
                role="listitem"
                className={`adm-audit-entry adm-audit-entry--${entry.outcome}`}
              >
                <div className="adm-audit-entry-top">
                  <div className="adm-audit-entry-main">
                    <span className={`adm-audit-outcome-badge adm-audit-outcome-badge--${entry.outcome}`}>
                      <MaterialIcon name={outcomeMeta.icon} size={14} />
                      <span>{outcomeMeta.label}</span>
                    </span>
                    <strong className="adm-audit-action-label">{actionLabel}</strong>
                    <span className="adm-audit-cat-badge">{categoryLabel}</span>
                  </div>

                  <div className="adm-audit-entry-meta">
                    <span className="adm-audit-fingerprint tp-mono" title="已脱敏的来源摘要指纹">
                      来源 {ipFingerprint}
                    </span>
                    <time className="adm-audit-time tp-mono" dateTime={entry.createdAt}>
                      {formatZhDateTime(entry.createdAt)}
                    </time>
                  </div>
                </div>

                <p className="adm-audit-target">{targetSummary}</p>

                {detailRows.length > 0 ? (
                  <details className="adm-audit-details">
                    <summary className="adm-audit-details-summary">
                      <MaterialIcon name="chevron_right" size={14} />
                      <span>查看脱敏详情（{detailRows.length} 项）</span>
                    </summary>
                    <dl className="adm-audit-detail-grid">
                      {detailRows.map(([k, v]) => (
                        <div key={k} className="adm-audit-detail-row">
                          <dt className="adm-audit-detail-key tp-mono">{k}</dt>
                          <dd className="adm-audit-detail-val tp-mono">{v}</dd>
                        </div>
                      ))}
                    </dl>
                  </details>
                ) : null}
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}
