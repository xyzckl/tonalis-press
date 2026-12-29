import React, { useMemo, useState } from "react";
import type {
  ContentSafetyCategory,
  ContentSafetyFinding,
  ContentSafetyReport,
  ContentSafetySeverity,
} from "../../worker/security/content-scanner";
import { triggerHaptic } from "../../client/engine/haptics";
import { ExpressiveLoadingSpinner, MaterialIcon } from "../components/Md3Controls";
import { formatZhDateTime, sanitizePlainChineseCopy } from "./formatters";

export interface ContentSafetyScannerPanelProps {
  report: ContentSafetyReport | null;
  loading: boolean;
  onScan: () => void;
  onOpenPage?: (pageId: string) => void;
}

const SEVERITY_OPTIONS: Array<{
  value: "" | ContentSafetySeverity;
  label: string;
  icon?: "error" | "warning";
}> = [
  { value: "", label: "全部风险" },
  { value: "critical", label: "高危风险", icon: "error" },
  { value: "warning", label: "建议优化", icon: "warning" },
];

const CATEGORY_OPTIONS: Array<{ value: "" | ContentSafetyCategory; label: string }> = [
  { value: "", label: "全部类型" },
  { value: "xss", label: "脚本注入风险" },
  { value: "credential_leak", label: "敏感凭据暴露" },
  { value: "unsafe_url", label: "不安全链接" },
  { value: "redirect_issue", label: "跳转规则异常" },
  { value: "payload_limit", label: "内容体积超限" },
];

const CATEGORY_LABELS: Record<ContentSafetyCategory, string> = {
  xss: "脚本注入风险",
  credential_leak: "敏感凭据暴露",
  unsafe_url: "不安全链接",
  redirect_issue: "跳转规则异常",
  payload_limit: "内容体积超限",
};

const SEVERITY_META: Record<
  ContentSafetySeverity,
  {
    label: string;
    icon: "error" | "warning";
    checkClass: "error" | "warning";
  }
> = {
  critical: {
    label: "高危风险",
    icon: "error",
    checkClass: "error",
  },
  warning: {
    label: "建议优化",
    icon: "warning",
    checkClass: "warning",
  },
};

export function ContentSafetyScannerPanel({
  report,
  loading,
  onScan,
  onOpenPage,
}: ContentSafetyScannerPanelProps) {
  const [severityFilter, setSeverityFilter] = useState<"" | ContentSafetySeverity>("");
  const [categoryFilter, setCategoryFilter] = useState<"" | ContentSafetyCategory>("");
  const [searchQuery, setSearchQuery] = useState("");

  const filteredFindings = useMemo<ContentSafetyFinding[]>(() => {
    if (!report) return [];
    const q = searchQuery.trim().toLowerCase();
    return report.findings.filter((item) => {
      if (severityFilter && item.severity !== severityFilter) return false;
      if (categoryFilter && item.category !== categoryFilter) return false;
      if (q) {
        const hay = `${item.pageTitle} ${item.location} ${item.summary} ${item.fixAdvice} ${CATEGORY_LABELS[item.category]}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [report, severityFilter, categoryFilter, searchQuery]);

  const hasActiveFilters = Boolean(severityFilter || categoryFilter || searchQuery.trim());

  const handleScan = () => {
    triggerHaptic("tap");
    onScan();
  };

  if (loading && !report) {
    return (
      <section className="adm-card adm-audit-viewer" aria-label="全站内容与链接安全扫描">
        <ExpressiveLoadingSpinner label="正在全面扫描页面内容、外链与跳转规则..." />
      </section>
    );
  }

  if (!report) {
    return (
      <section className="adm-card adm-audit-viewer" aria-label="全站内容与链接安全扫描">
        <div className="adm-audit-header">
          <div className="adm-audit-title-group">
            <MaterialIcon name="shield" size={22} />
            <div>
              <h3 className="tp-card-title">内容与链接安全扫描</h3>
              <p className="adm-audit-subtitle">
                检查全部页面区块、正文、外部链接、敏感凭据暴露及网址跳转死循环
              </p>
            </div>
          </div>
          <button
            type="button"
            className="tp-btn tp-btn--filled tp-btn--sm"
            disabled={loading}
            onClick={handleScan}
          >
            <MaterialIcon name="refresh" size={16} />
            <span>立即扫描</span>
          </button>
        </div>
        <div className="adm-notice">
          尚未运行内容安全扫描。点击右上角“立即扫描”即可全面排查全站页面与跳转配置中的潜在风险。
        </div>
      </section>
    );
  }

  const scanClean = report.totalFindings === 0;

  return (
    <section className="adm-card adm-audit-viewer" aria-label="全站内容与链接安全扫描">
      {/* Header Row */}
      <div className="adm-audit-header">
        <div className="adm-audit-title-group">
          <MaterialIcon name={scanClean ? "shield_check" : "shield_alert"} size={22} />
          <div>
            <h3 className="tp-card-title">内容与链接安全扫描</h3>
            <p className="adm-audit-subtitle">
              最近扫描时间：{formatZhDateTime(report.checkedAt)}
            </p>
          </div>
        </div>
        <button
          type="button"
          className="tp-btn tp-btn--tonal tp-btn--sm"
          disabled={loading}
          onClick={handleScan}
        >
          <MaterialIcon name="refresh" size={15} />
          <span>{loading ? "扫描中..." : "重新扫描"}</span>
        </button>
      </div>

      {/* Scan Coverage & Risk Summary Bar */}
      <div className="adm-audit-retention" role="status">
        <div className="adm-audit-retention-main">
          <MaterialIcon name={scanClean ? "check_circle" : "warning"} size={16} />
          <span>
            已扫描 {report.pagesScanned} 个页面、{report.blocksScanned} 个内容区块、
            {report.redirectsScanned} 条跳转规则
          </span>
        </div>
        <div className="adm-row" style={{ gap: 6 }}>
          {report.criticalCount > 0 ? (
            <span className="tp-chip tp-chip--error tp-mono">
              高危 {report.criticalCount} 项
            </span>
          ) : null}
          {report.warningCount > 0 ? (
            <span className="tp-chip tp-chip--tertiary tp-mono">
              建议 {report.warningCount} 项
            </span>
          ) : null}
          {scanClean ? (
            <span className="tp-chip tp-chip--primary">全部通过</span>
          ) : (
            <span className="adm-audit-count tp-mono">
              显示 {filteredFindings.length} / 共 {report.totalFindings} 项
            </span>
          )}
        </div>
      </div>

      {/* Filter Bar (Only when there are findings to inspect) */}
      {!scanClean ? (
        <div className="adm-audit-controls">
          <div className="adm-audit-chip-row" role="group" aria-label="按风险类型筛选">
            {CATEGORY_OPTIONS.map((opt) => {
              const active = categoryFilter === opt.value;
              return (
                <button
                  key={opt.value || "all-cat"}
                  type="button"
                  className="adm-audit-filter-chip"
                  data-active={active ? "true" : "false"}
                  aria-pressed={active}
                  onClick={() => {
                    triggerHaptic("tap");
                    setCategoryFilter(opt.value);
                  }}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>

          <div className="adm-audit-toolbar">
            <div className="adm-audit-outcome-group" role="group" aria-label="按风险级别筛选">
              {SEVERITY_OPTIONS.map((opt) => {
                const active = severityFilter === opt.value;
                return (
                  <button
                    key={opt.value || "all-sev"}
                    type="button"
                    className="adm-audit-outcome-btn"
                    data-active={active ? "true" : "false"}
                    aria-pressed={active}
                    onClick={() => {
                      triggerHaptic("tap");
                      setSeverityFilter(opt.value);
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
                aria-label="搜索内容安全问题"
                placeholder="搜索页面名称、区块位置或问题描述..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
              />
              {searchQuery ? (
                <button
                  type="button"
                  className="adm-audit-search-clear"
                  aria-label="清空搜索词"
                  onClick={() => setSearchQuery("")}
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
                  setSeverityFilter("");
                  setCategoryFilter("");
                  setSearchQuery("");
                }}
              >
                重置筛选
              </button>
            ) : null}
          </div>
        </div>
      ) : null}

      {/* Findings List or Clean State */}
      {scanClean ? (
        <div className="adm-posture-check adm-posture-check--pass" role="status">
          <div className="adm-posture-check-head">
            <div className="adm-posture-check-title-wrap">
              <span className="adm-posture-check-icon adm-posture-check-icon--pass">
                <MaterialIcon name="check_circle" size={18} />
              </span>
              <strong className="adm-posture-check-title">未发现内容安全隐患</strong>
            </div>
            <span className="adm-posture-check-badge adm-posture-check-badge--pass">
              <MaterialIcon name="check_circle" size={13} />
              <span>检查通过</span>
            </span>
          </div>
          <p className="adm-posture-check-summary">
            所有已扫描页面的内容区块、正文排版、外部链接地址及跳转规则均符合安全要求，未检测到危险脚本、凭据泄露或跳转环路。
          </p>
        </div>
      ) : filteredFindings.length === 0 ? (
        <div className="adm-audit-empty">
          <MaterialIcon name="info" size={20} />
          <p>当前筛选条件下没有匹配的问题记录，请尝试切换风险级别或清空搜索关键词。</p>
        </div>
      ) : (
        <div className="adm-posture-checks" role="list">
          {filteredFindings.map((finding) => {
            const sevMeta = SEVERITY_META[finding.severity];
            const catLabel = CATEGORY_LABELS[finding.category];
            const cleanTitle = sanitizePlainChineseCopy(finding.pageTitle);
            const cleanLocation = sanitizePlainChineseCopy(finding.location);
            const cleanSummary = sanitizePlainChineseCopy(finding.summary);
            const cleanFix = sanitizePlainChineseCopy(finding.fixAdvice);

            return (
              <article
                key={finding.id}
                role="listitem"
                className={`adm-posture-check adm-posture-check--${sevMeta.checkClass}`}
              >
                <div className="adm-posture-check-head">
                  <div className="adm-posture-check-title-wrap" style={{ flexWrap: "wrap" }}>
                    <span
                      className={`adm-posture-check-icon adm-posture-check-icon--${sevMeta.checkClass}`}
                    >
                      <MaterialIcon name={sevMeta.icon} size={18} />
                    </span>
                    <strong className="adm-posture-check-title">{cleanTitle}</strong>
                    <span className="adm-audit-cat-badge">{cleanLocation}</span>
                    <span className="tp-chip tp-chip--surface">{catLabel}</span>
                  </div>

                  <div className="adm-row" style={{ gap: 8 }}>
                    <span
                      className={`adm-posture-check-badge adm-posture-check-badge--${sevMeta.checkClass}`}
                    >
                      <MaterialIcon name={sevMeta.icon} size={13} />
                      <span>{sevMeta.label}</span>
                    </span>

                    {finding.pageId && onOpenPage ? (
                      <button
                        type="button"
                        className="tp-btn tp-btn--outlined tp-btn--sm"
                        onClick={() => {
                          triggerHaptic("tap");
                          onOpenPage(finding.pageId!);
                        }}
                      >
                        <MaterialIcon name="edit" size={14} />
                        <span>前往编辑页面</span>
                      </button>
                    ) : null}
                  </div>
                </div>

                <p className="adm-posture-check-summary">{cleanSummary}</p>

                <div className="adm-posture-check-rec">
                  <MaterialIcon name="lightbulb" size={15} />
                  <span>修复建议：{cleanFix}</span>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}
