import React from "react";
import type { AdminBootstrapData } from "../api";
import { OnboardingChecklistCard } from "../ui";
import { MaterialIcon } from "./Md3Controls";

export function DashboardOverview({
  data,
  onOpenPage,
  onNavigateTab,
  onOpenMedia,
  onOpenLaunchAudit,
}: {
  data: AdminBootstrapData;
  onOpenPage: (pageId: string) => void;
  onNavigateTab: (tab: "pages" | "layout" | "visual" | "security" | "seo") => void;
  onOpenMedia: () => void;
  onOpenLaunchAudit?: () => void;
}) {
  const publishedPages = data.pages.filter(
    (p) => p.status === "published" && p.pageType !== "error_404",
  );
  const draftPages = data.pages.filter(
    (p) => p.status === "draft" && p.pageType !== "error_404",
  );
  const scheduledPages = data.pages.filter(
    (p) => p.status === "published" && p.scheduledAt && Date.parse(p.scheduledAt) > Date.now(),
  );
  const recentPages = [...data.pages]
    .filter((p) => p.pageType !== "error_404")
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
    .slice(0, 6);

  const daily = data.stats?.daily ?? [];
  const maxViews = Math.max(1, ...daily.map((d) => d.views));

  return (
    <div className="adm-container">
      <div className="adm-topbar">
        <div>
          <h1 className="adm-topbar-title">{data.settings.siteName} · 站点总览</h1>
        </div>
        <div className="adm-topbar-actions">
          {onOpenLaunchAudit ? (
            <button
              type="button"
              className="tp-btn tp-btn--outlined tp-btn--sm"
              onClick={onOpenLaunchAudit}
            >
              <MaterialIcon name="check_circle" size={16} />
              <span>全站上线体检</span>
            </button>
          ) : null}
          <button
            type="button"
            className="tp-btn tp-btn--tonal tp-btn--sm"
            onClick={onOpenMedia}
          >
            <MaterialIcon name="folder" size={16} />
            <span>媒体库 ({data.media?.length ?? 0})</span>
          </button>
          <button
            type="button"
            className="tp-btn tp-btn--filled tp-btn--sm"
            onClick={() => onNavigateTab("pages")}
          >
            <MaterialIcon name="layers" size={16} />
            <span>管理页面</span>
          </button>
        </div>
      </div>

      {/* Onboarding & Launch Progress Checklist */}
      <OnboardingChecklistCard
        settings={data.settings}
        pages={data.pages}
        taxonomies={data.taxonomies}
        onNavigateTab={onNavigateTab}
        onOpenPage={onOpenPage}
        onOpenMedia={onOpenMedia}
      />

      {/* KPI Metrics */}
      <div className="adm-kpi-grid">
        <div className="adm-kpi-card adm-kpi-card--primary">
          <span className="adm-kpi-label">已发布页面</span>
          <strong className="adm-kpi-val tp-mono">{publishedPages.length}</strong>
          <span className="adm-kpi-sub">
            草稿 {draftPages.length} · 定时 {scheduledPages.length}
          </span>
        </div>
        <div className="adm-kpi-card">
          <span className="adm-kpi-label">近 7 日访问</span>
          <strong className="adm-kpi-val tp-mono">{data.stats?.totalViews7d ?? 0}</strong>
          <span className="adm-kpi-sub">无追踪匿名计数</span>
        </div>
        <div className="adm-kpi-card">
          <span className="adm-kpi-label">近 30 日访问</span>
          <strong className="adm-kpi-val tp-mono">{data.stats?.totalViews30d ?? 0}</strong>
          <span className="adm-kpi-sub">实时访问汇总</span>
        </div>
        <div className="adm-kpi-card">
          <span className="adm-kpi-label">媒体与分类</span>
          <strong className="adm-kpi-val tp-mono">
            {(data.media?.length ?? 0) + data.taxonomies.length}
          </strong>
          <span className="adm-kpi-sub">
            媒体 {data.media?.length ?? 0} · 标签 {data.taxonomies.length}
          </span>
        </div>
      </div>

      {/* 14-Day Trend Bar Chart */}
      <div className="adm-card">
        <div className="adm-row adm-row--between">
          <div className="adm-row" style={{ gap: 8 }}>
            <MaterialIcon name="chart" size={18} />
            <strong>近 14 日访问趋势</strong>
          </div>
          <span className="tp-chip tp-chip--secondary tp-mono">
            {daily.length > 0 ? `${daily[0]!.day} ~ ${daily[daily.length - 1]!.day}` : "暂无数据"}
          </span>
        </div>
        <div className="adm-chart-bars" role="img" aria-label="近 14 日访问趋势柱状图">
          {daily.map((row) => {
            const pct = Math.max(4, Math.round((row.views / maxViews) * 100));
            return (
              <div key={row.day} className="adm-chart-col" title={`${row.day}: ${row.views} 次访问`}>
                <span className="adm-chart-num tp-mono">{row.views > 0 ? row.views : ""}</span>
                <div className="adm-chart-track">
                  <div className="adm-chart-fill" style={{ height: `${pct}%` }} />
                </div>
                <span className="adm-chart-day tp-mono">{row.day.slice(5)}</span>
              </div>
            );
          })}
        </div>
        {daily.length > 0 ? (
          <details className="adm-data-table-details">
            <summary>查看近 14 日访问数据明细表</summary>
            <div className="tp-table-container" style={{ marginTop: 10 }}>
              <table className="tp-table">
                <thead>
                  <tr>
                    <th>日期</th>
                    <th>公开页面访问次数</th>
                  </tr>
                </thead>
                <tbody>
                  {daily.map((row) => (
                    <tr key={row.day}>
                      <td className="tp-mono">{row.day}</td>
                      <td className="tp-mono">{row.views}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </details>
        ) : null}
      </div>

      {/* Two-column Health + Top Paths */}
      <div className="adm-field-grid adm-field-grid--2">
        <div className="adm-card">
          <strong>热门访问路径</strong>
          {(data.stats?.topPaths ?? []).length === 0 ? (
            <p className="tp-card-desc">暂无公开访问记录。</p>
          ) : (
            <div className="adm-list" style={{ gap: 8 }}>
              {data.stats.topPaths.slice(0, 6).map((row) => (
                <div key={row.path} className="adm-row adm-row--between adm-subitem-card">
                  <span className="tp-mono" style={{ fontSize: "0.84rem" }}>
                    {row.path}
                  </span>
                  <span className="tp-chip tp-chip--primary tp-mono">{row.views}</span>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="adm-card">
          <strong>站点运行状态与快捷入口</strong>
          <div className="adm-row" style={{ gap: 8 }}>
            <span className={`tp-chip ${data.r2Enabled ? "tp-chip--primary" : "tp-chip--secondary"}`}>
              图片存储：{data.r2Enabled ? "已连接云存储" : "外链模式"}
            </span>
            <span className="tp-chip tp-chip--secondary">
              字体来源：{data.settings.theme.fontMode === "google" ? "在线字库" : data.settings.theme.fontMode === "custom" ? "自定义字体" : "系统原生字体"}
            </span>
            <span className="tp-chip tp-chip--secondary">
              排版密度：{data.settings.theme.density === "compact" ? "紧凑" : data.settings.theme.density === "relaxed" ? "舒展" : "标准"}
            </span>
            <span className="tp-chip tp-chip--secondary">
              防护规则：{data.accessRules.filter((r) => r.enabled).length} 条生效中
            </span>
          </div>
          <div className="adm-row" style={{ gap: 8, marginTop: 4 }}>
            <button type="button" className="adm-icon-chip-btn" onClick={() => onNavigateTab("layout")}>
              布局与侧边栏
            </button>
            <button type="button" className="adm-icon-chip-btn" onClick={() => onNavigateTab("visual")}>
              配色与壁纸外观
            </button>
            <button type="button" className="adm-icon-chip-btn" onClick={() => onNavigateTab("security")}>
              安全体检与审计
            </button>
            <button type="button" className="adm-icon-chip-btn" onClick={() => onNavigateTab("seo")}>
              备份与导出
            </button>
          </div>
        </div>
      </div>

      {/* Recently Edited Pages */}
      <div className="adm-card">
        <div className="adm-row adm-row--between">
          <strong>最近更新的页面</strong>
          <button
            type="button"
            className="adm-icon-chip-btn"
            onClick={() => onNavigateTab("pages")}
          >
            查看全部 →
          </button>
        </div>
        <div className="adm-list" style={{ gap: 8 }}>
          {recentPages.map((p) => (
            <div key={p.id} className="adm-row adm-row--between adm-subitem-card">
              <div style={{ minWidth: 0, flex: "1 1 180px" }}>
                <div className="adm-row" style={{ gap: 6 }}>
                  <strong>{p.title}</strong>
                  {p.pinned ? <span className="tp-chip tp-chip--primary">置顶</span> : null}
                  {p.passwordProtected ? <span className="tp-chip tp-chip--tertiary">加密</span> : null}
                </div>
                <div className="tp-mono" style={{ fontSize: "0.78rem", opacity: 0.74 }}>
                  {p.pageType === "home" ? "/" : `/${p.slug}`} · {p.blocks.length} 个区块 ·{" "}
                  {new Date(p.updatedAt).toLocaleDateString()}
                </div>
              </div>
              <button
                type="button"
                className="tp-btn tp-btn--tonal tp-btn--sm"
                onClick={() => onOpenPage(p.id)}
              >
                编辑
              </button>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
