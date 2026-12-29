import React, { useEffect, useMemo, useState } from "react";
import {
  DEFAULT_SITE_SETTINGS,
  DEFAULT_THEME_CONFIG,
  type PageRecord,
  type SiteSettings,
  type Taxonomy,
} from "../../shared/types";
import { validateExternalHttpsUrl } from "../../shared/validation";
import { triggerHaptic } from "../../client/engine/haptics";
import { MaterialIcon } from "../components/Md3Controls";

export type OnboardingAdminTab = "pages" | "layout" | "visual" | "security" | "seo";

export interface OnboardingChecklistCardProps {
  settings: SiteSettings;
  pages: PageRecord[];
  taxonomies: Taxonomy[];
  onNavigateTab: (tab: OnboardingAdminTab) => void;
  onOpenPage: (pageId: string) => void;
  onOpenMedia: () => void;
}

interface StoredOnboardingState {
  collapsed: boolean;
  manualDoneIds: string[];
}

interface EvaluatedOnboardingTask {
  id: string;
  title: string;
  durationLabel: string;
  autoCompleted: boolean;
  completed: boolean;
  statusDetail: string;
  ctaLabel: string;
  onCta: () => void;
  secondaryCtaLabel?: string;
  onSecondaryCta?: () => void;
  allowManualToggle?: boolean;
}

const STORAGE_KEY = "tp_admin_onboarding_checklist_v1";

function readStoredState(): StoredOnboardingState {
  if (typeof window === "undefined") {
    return { collapsed: false, manualDoneIds: [] };
  }
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return { collapsed: false, manualDoneIds: [] };
    const parsed = JSON.parse(raw) as Partial<StoredOnboardingState>;
    return {
      collapsed: Boolean(parsed.collapsed),
      manualDoneIds: Array.isArray(parsed.manualDoneIds)
        ? parsed.manualDoneIds.filter((item): item is string => typeof item === "string")
        : [],
    };
  } catch {
    return { collapsed: false, manualDoneIds: [] };
  }
}

function writeStoredState(next: StoredOnboardingState): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage quota or private-mode restrictions.
  }
}

/**
 * Task-oriented Admin Dashboard Onboarding Checklist (6 automatically evaluated site-setup steps).
 * Supports collapsing & restoring anytime via localStorage and direct jump CTAs.
 */
export function OnboardingChecklistCard({
  settings,
  pages,
  taxonomies,
  onNavigateTab,
  onOpenPage,
  onOpenMedia,
}: OnboardingChecklistCardProps) {
  const [stored, setStored] = useState<StoredOnboardingState>(() => readStoredState());

  useEffect(() => {
    writeStoredState(stored);
  }, [stored]);

  const manualDoneSet = useMemo(() => new Set(stored.manualDoneIds), [stored.manualDoneIds]);

  const toggleManualDone = (taskId: string) => {
    triggerHaptic("switch");
    setStored((prev) => {
      const exists = prev.manualDoneIds.includes(taskId);
      const manualDoneIds = exists
        ? prev.manualDoneIds.filter((id) => id !== taskId)
        : [...prev.manualDoneIds, taskId];
      return { ...prev, manualDoneIds };
    });
  };

  const setCollapsed = (collapsed: boolean) => {
    triggerHaptic("tap");
    setStored((prev) => ({ ...prev, collapsed }));
  };

  const tasks = useMemo<EvaluatedOnboardingTask[]>(() => {
    const contentPages = pages.filter((p) => p.pageType !== "error_404");
    const publishedPages = contentPages.filter((p) => p.status === "published");
    const homePage = pages.find((p) => p.pageType === "home");

    // Task 1: Site name, tagline & public HTTPS URL
    const hasSiteName = settings.siteName.trim().length > 0;
    const hasTagline = settings.siteTagline.trim().length > 0;
    const hasValidPublicUrl = validateExternalHttpsUrl(settings.siteUrl).valid;
    const missingBasicParts: string[] = [];
    if (!hasSiteName) missingBasicParts.push("网站名称");
    if (!hasTagline) missingBasicParts.push("站点简介");
    if (!hasValidPublicUrl) missingBasicParts.push("正式网站公开地址");
    const task1Auto = hasSiteName && hasTagline && hasValidPublicUrl;

    // Task 2: Home hero & core content blocks
    const visibleHomeBlocks = homePage
      ? homePage.blocks.filter((b) => b.visible !== false)
      : [];
    const hasReadyHero = visibleHomeBlocks.some(
      (b) => b.type === "hero" && b.title.trim().length > 0,
    );
    const task2Auto =
      Boolean(homePage) &&
      visibleHomeBlocks.length >= 2 &&
      (hasReadyHero || visibleHomeBlocks.length >= 3);

    // Task 3: Dynamic color, wallpaper & contrast readability
    const themeCustomized =
      settings.theme.seedColor.trim().toLowerCase() !==
        DEFAULT_THEME_CONFIG.seedColor.toLowerCase() ||
      settings.theme.variant !== DEFAULT_THEME_CONFIG.variant ||
      settings.theme.wallpaperMode !== "solid" ||
      settings.theme.contrastLevel !== DEFAULT_THEME_CONFIG.contrastLevel ||
      (settings.theme.presets?.length ?? 0) > 0 ||
      settings.logoUrl.trim().length > 0;
    const task3Done = themeCustomized || manualDoneSet.has("visual-theme");

    // Task 4: Top navigation & footer configuration
    const visibleNavCount = settings.navItems.filter((item) => item.visible).length;
    const hasCustomFooter =
      settings.layout.footer.copyrightText.trim().length > 0 ||
      settings.layout.footer.extraNote.trim().length > 0 ||
      settings.layout.footer.columns.length > 0 ||
      (settings.footerText.trim().length > 0 &&
        settings.footerText.trim() !== DEFAULT_SITE_SETTINGS.footerText);
    const task4Auto = visibleNavCount >= 2 && hasCustomFooter;

    // Task 5: Page summaries & social share card readiness
    const missingSummaryPage = publishedPages.find(
      (p) => !p.seoDescription.trim() && !p.excerpt.trim(),
    );
    const hasDefaultDesc = settings.defaultSeoDescription.trim().length >= 10;
    const hasShareCover =
      settings.defaultOgImage.trim().length > 0 ||
      publishedPages.some((p) => p.ogImage.trim().length > 0 || p.coverUrl.trim().length > 0);
    const task5Auto = hasDefaultDesc && !missingSummaryPage && hasShareCover;

    const task5MissingNotes: string[] = [];
    if (!hasDefaultDesc) task5MissingNotes.push("站点默认简介");
    if (missingSummaryPage) {
      task5MissingNotes.push(`页面「${missingSummaryPage.title || "未命名"}」的摘要`);
    }
    if (!hasShareCover) task5MissingNotes.push("默认分享配图");
    const taxonomyHint =
      taxonomies.length > 0
        ? `（已建 ${taxonomies.length} 个分类标签）`
        : "（也可顺手建立分类标签方便归档）";

    // Task 6: Security posture check & full-site backup
    const task6Done = manualDoneSet.has("security-backup");

    return [
      {
        id: "site-identity",
        title: "完善站点名称、简介与公开地址",
        durationLabel: "预计 2 分钟",
        autoCompleted: task1Auto,
        completed: task1Auto,
        statusDetail: task1Auto
          ? `已配置「${settings.siteName}」与正式公开地址`
          : `还需补充：${missingBasicParts.join("、")}`,
        ctaLabel: task1Auto ? "查看设置" : "前往完善",
        onCta: () => onNavigateTab("seo"),
      },
      {
        id: "home-blocks",
        title: "编排首页首屏与核心内容区块",
        durationLabel: "预计 5 分钟",
        autoCompleted: task2Auto,
        completed: task2Auto,
        statusDetail: task2Auto
          ? `首页已编排 ${visibleHomeBlocks.length} 个可见内容区块`
          : homePage
            ? `首页当前有 ${visibleHomeBlocks.length} 个可见区块，建议完善首屏标题与重点板块`
            : "尚未找到首页记录，请前往页面管理检查",
        ctaLabel: homePage ? "编辑首页" : "前往页面",
        onCta: () => {
          if (homePage) {
            onOpenPage(homePage.id);
          } else {
            onNavigateTab("pages");
          }
        },
      },
      {
        id: "visual-theme",
        title: "调整动态配色、壁纸与明暗可读性",
        durationLabel: "预计 3 分钟",
        autoCompleted: themeCustomized,
        completed: task3Done,
        statusDetail: themeCustomized
          ? "已自定义主题基础颜色、壁纸或标志外观"
          : "当前使用默认配色方案，可前往微调或直接确认保持默认",
        ctaLabel: "调整配色",
        onCta: () => onNavigateTab("visual"),
        secondaryCtaLabel: "图片素材库",
        onSecondaryCta: onOpenMedia,
        allowManualToggle: !themeCustomized,
      },
      {
        id: "nav-footer",
        title: "配置顶部导航与页脚信息",
        durationLabel: "预计 2 分钟",
        autoCompleted: task4Auto,
        completed: task4Auto,
        statusDetail: task4Auto
          ? `已启用 ${visibleNavCount} 个顶部导航入口并完成页脚信息`
          : `当前已启用 ${visibleNavCount} 个导航入口${hasCustomFooter ? "" : "，建议补充专属页脚版权或栏目信息"}`,
        ctaLabel: "配置版式",
        onCta: () => onNavigateTab("layout"),
      },
      {
        id: "summary-share",
        title: "核查页面摘要与社交分享卡片",
        durationLabel: "预计 2 分钟",
        autoCompleted: task5Auto,
        completed: task5Auto,
        statusDetail: task5Auto
          ? `已发布页面摘要与分享封面齐全${taxonomyHint}`
          : `还差：${task5MissingNotes.join("、")}${taxonomyHint}`,
        ctaLabel: missingSummaryPage ? "补充页面摘要" : "核查分享设置",
        onCta: () => {
          if (missingSummaryPage) {
            onOpenPage(missingSummaryPage.id);
          } else {
            onNavigateTab("seo");
          }
        },
        secondaryCtaLabel: !hasShareCover ? "选用封面图" : undefined,
        onSecondaryCta: !hasShareCover ? onOpenMedia : undefined,
      },
      {
        id: "security-backup",
        title: "执行一次安全状态检查与整站备份",
        durationLabel: "预计 1 分钟",
        autoCompleted: false,
        completed: task6Done,
        statusDetail: task6Done
          ? "已确认完成安全状态巡检与整站备份"
          : "建议先巡检后台安全状态，并下载一份整站备份妥善留存",
        ctaLabel: "安全检查",
        onCta: () => onNavigateTab("security"),
        secondaryCtaLabel: "整站备份",
        onSecondaryCta: () => onNavigateTab("seo"),
        allowManualToggle: true,
      },
    ];
  }, [settings, pages, taxonomies, manualDoneSet, onNavigateTab, onOpenPage, onOpenMedia]);

  const completedCount = tasks.filter((t) => t.completed).length;
  const totalCount = tasks.length;
  const progressPct = Math.round((completedCount / totalCount) * 100);
  const allDone = completedCount === totalCount;

  if (stored.collapsed) {
    return (
      <section
        className="adm-onboard-collapsed"
        aria-label="已收起的站点起步指引"
      >
        <div className="adm-onboard-collapsed-info">
          <span className="adm-onboard-collapsed-icon" aria-hidden="true">
            <MaterialIcon name={allDone ? "check_circle" : "check_square"} size={18} />
          </span>
          <span>
            站点起步指引已收起（已完成 <strong>{completedCount} / {totalCount}</strong> 项）
          </span>
        </div>
        <button
          type="button"
          className="adm-icon-chip-btn"
          onClick={() => setCollapsed(false)}
        >
          <MaterialIcon name="chevron_down" size={16} />
          <span>展开起步指引</span>
        </button>
      </section>
    );
  }

  return (
    <section className="adm-card adm-onboard-card" aria-label="站点起步检查清单">
      <div className="adm-onboard-header">
        <div className="adm-onboard-title-group">
          <span
            className={`adm-onboard-badge-icon${allDone ? " adm-onboard-badge-icon--done" : ""}`}
            aria-hidden="true"
          >
            <MaterialIcon name={allDone ? "verified" : "rocket"} size={20} />
          </span>
          <div className="adm-onboard-heading-text">
            <h2 className="adm-onboard-title">
              {allDone ? "站点上线前起步清单已全部完成" : "站点起步指引"}
            </h2>
            <p className="adm-onboard-subtitle">
              {allDone
                ? "各项基础配置均已就绪，随时可以放心公开分享你的站点。"
                : "按顺序完成下面 6 项准备，让网站在访客浏览、分享和安全性上一步到位。"}
            </p>
          </div>
        </div>

        <button
          type="button"
          className="adm-icon-chip-btn"
          onClick={() => setCollapsed(true)}
        >
          <MaterialIcon name="chevron_up" size={16} />
          <span>暂时收起指引</span>
        </button>
      </div>

      {/* Progress bar */}
      <div className="adm-onboard-progress-wrap">
        <div className="adm-onboard-progress-meta">
          <span className="adm-onboard-progress-label">
            已完成 <strong className="tp-mono">{completedCount} / {totalCount}</strong> 项
          </span>
          <span className="adm-onboard-progress-pct tp-mono">{progressPct}%</span>
        </div>
        <div
          className="adm-onboard-progress-track"
          role="progressbar"
          aria-label="站点起步清单完成进度"
          aria-valuemin={0}
          aria-valuemax={totalCount}
          aria-valuenow={completedCount}
        >
          <div
            className="adm-onboard-progress-fill"
            style={{ width: `${progressPct}%` }}
          />
        </div>
      </div>

      {/* Checklist items */}
      <ol className="adm-onboard-list">
        {tasks.map((task, idx) => (
          <li
            key={task.id}
            className={`adm-onboard-item${task.completed ? " adm-onboard-item--done" : ""}`}
          >
            <div className="adm-onboard-item-main">
              {task.allowManualToggle ? (
                <button
                  type="button"
                  role="checkbox"
                  aria-checked={task.completed}
                  aria-label={`${task.completed ? "取消标记" : "标记已完成"}：${task.title}`}
                  className={`adm-onboard-step-indicator adm-onboard-step-indicator--toggle${
                    task.completed ? " adm-onboard-step-indicator--done" : ""
                  }`}
                  onClick={() => toggleManualDone(task.id)}
                >
                  {task.completed ? (
                    <MaterialIcon name="check" size={15} />
                  ) : (
                    <span className="tp-mono">{idx + 1}</span>
                  )}
                </button>
              ) : (
                <span
                  className={`adm-onboard-step-indicator${
                    task.completed ? " adm-onboard-step-indicator--done" : ""
                  }`}
                  aria-hidden="true"
                >
                  {task.completed ? (
                    <MaterialIcon name="check" size={15} />
                  ) : (
                    <span className="tp-mono">{idx + 1}</span>
                  )}
                </span>
              )}

              <div className="adm-onboard-item-text">
                <div className="adm-onboard-item-title-row">
                  <strong className="adm-onboard-item-title">{task.title}</strong>
                  <span className="adm-onboard-duration">{task.durationLabel}</span>
                </div>
                <p className="adm-onboard-item-detail">{task.statusDetail}</p>
              </div>
            </div>

            <div className="adm-onboard-item-actions">
              {task.secondaryCtaLabel && task.onSecondaryCta ? (
                <button
                  type="button"
                  className="adm-icon-chip-btn"
                  onClick={() => {
                    triggerHaptic("tap");
                    task.onSecondaryCta?.();
                  }}
                >
                  {task.secondaryCtaLabel}
                </button>
              ) : null}
              <button
                type="button"
                className={`tp-btn ${task.completed ? "tp-btn--outlined" : "tp-btn--tonal"} tp-btn--sm`}
                onClick={() => {
                  triggerHaptic("tap");
                  task.onCta();
                }}
              >
                <span>{task.ctaLabel}</span>
                <MaterialIcon name="arrow_forward" size={14} />
              </button>
            </div>
          </li>
        ))}
      </ol>
    </section>
  );
}
