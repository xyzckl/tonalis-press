/**
 * Tonalis Press — Live Interactive Layout & Responsive Wireframe Preview Canvas
 * Mounted inside `LayoutStudio` so administrators immediately visualize header morphology,
 * left/right sidebar ratios, mobile collapse behavior, content comfort width, and footer columns
 * without leaving the editor.
 */
import React, { useMemo, useState } from "react";
import type {
  LayoutConfig,
  NavItem,
  SidebarConfig,
  SidebarMobileMode,
} from "../../shared/types";
import { triggerHaptic } from "../../client/engine/haptics";
import { MaterialIcon } from "./Md3Controls";

export interface LayoutPreviewCanvasProps {
  siteName: string;
  siteTagline: string;
  layout: LayoutConfig;
  navItems: readonly NavItem[];
}

type PreviewDevice = "desktop" | "tablet" | "mobile";

const DEVICE_OPTIONS: ReadonlyArray<{
  id: PreviewDevice;
  label: string;
  widthLabel: string;
  icon: "globe" | "tablet" | "smartphone";
}> = [
  { id: "desktop", label: "桌面宽屏", widthLabel: "1440px", icon: "globe" },
  { id: "tablet", label: "平板横屏", widthLabel: "900px", icon: "tablet" },
  { id: "mobile", label: "手机竖屏", widthLabel: "390px", icon: "smartphone" },
];

const HEADER_STYLE_LABELS: Record<LayoutConfig["header"]["style"], string> = {
  floating: "悬浮胶囊页眉",
  contained: "居中圆角页眉",
  full: "通栏贴顶页眉",
};

const FOOTER_STYLE_LABELS: Record<LayoutConfig["footer"]["style"], string> = {
  simple: "简约单行页脚",
  columns: "多列导航页脚",
  editorial: "品牌专栏页脚",
};

const MOBILE_MODE_LABELS: Record<SidebarMobileMode, string> = {
  collapse: "可展开折叠条",
  above: "主内容上方卡片",
  below: "主内容下方卡片",
  strip: "横向滑块卡片",
  hidden: "手机端自动隐藏",
};

const WIDGET_SHORT_LABELS: Record<string, string> = {
  profile: "站点名片",
  announcement: "站点公告",
  nav: "快速导航",
  links: "精选链接",
  tags: "标签云",
  markdown: "自定义内容",
  recent_posts: "最新动态",
  toc: "文章目录",
  stats: "站点数据",
};

function renderSidebarWireframe(
  sidebar: SidebarConfig,
  sideLabel: string,
  device: PreviewDevice,
): React.ReactElement | null {
  if (!sidebar.enabled) return null;

  const visibleWidgets = sidebar.widgets.filter((w) => w.visible !== false);

  if (device === "mobile") {
    if (sidebar.mobileMode === "hidden") return null;
    if (sidebar.mobileMode === "collapse") {
      return (
        <div className="adm-lprev-mobile-collapse" key={sideLabel}>
          <MaterialIcon name="chevron_right" size={14} />
          <span>{sidebar.title || sideLabel}（点击展开 {visibleWidgets.length} 个挂件）</span>
        </div>
      );
    }
    if (sidebar.mobileMode === "strip") {
      return (
        <div className="adm-lprev-mobile-strip" key={sideLabel}>
          {visibleWidgets.length > 0 ? (
            visibleWidgets.slice(0, 4).map((w) => (
              <span key={w.id} className="adm-lprev-pill">
                {w.title || WIDGET_SHORT_LABELS[w.type] || "挂件"}
              </span>
            ))
          ) : (
            <span className="adm-lprev-pill">{sideLabel}（待添加挂件）</span>
          )}
        </div>
      );
    }
  }

  return (
    <aside
      key={sideLabel}
      className={`adm-lprev-sidebar ${sidebar.sticky && device === "desktop" ? "adm-lprev-sidebar--sticky" : ""}`}
      aria-label={`${sideLabel}预览`}
    >
      <div className="adm-lprev-sidebar-head">
        <strong>{sidebar.title || sideLabel}</strong>
        <span>{device === "desktop" ? `${sidebar.widthPx}px` : MOBILE_MODE_LABELS[sidebar.mobileMode]}</span>
      </div>
      {visibleWidgets.length === 0 ? (
        <div className="adm-lprev-widget adm-lprev-widget--empty">未添加可见挂件</div>
      ) : (
        visibleWidgets.slice(0, 4).map((w) => (
          <div key={w.id} className={`adm-lprev-widget adm-lprev-widget--${w.tone ?? "surface"}`}>
            <span>{w.title || WIDGET_SHORT_LABELS[w.type] || "侧栏挂件"}</span>
          </div>
        ))
      )}
      {visibleWidgets.length > 4 ? (
        <div className="adm-lprev-more">+{visibleWidgets.length - 4} 个更多挂件</div>
      ) : null}
    </aside>
  );
}

export function LayoutPreviewCanvas({
  siteName,
  siteTagline,
  layout,
  navItems,
}: LayoutPreviewCanvasProps) {
  const [device, setDevice] = useState<PreviewDevice>("desktop");

  const visibleNavs = useMemo(
    () => navItems.filter((item) => item.visible !== false).slice(0, 5),
    [navItems],
  );

  const activeSidebarsCount =
    (layout.leftSidebar.enabled ? 1 : 0) + (layout.rightSidebar.enabled ? 1 : 0);

  const effectiveBentoCols = useMemo(() => {
    if (device === "mobile") return 1;
    if (device === "tablet") return activeSidebarsCount >= 2 ? 1 : 2;
    if (activeSidebarsCount >= 2) return 2;
    return layout.contentMaxWidth >= 920 ? 3 : 2;
  }, [device, activeSidebarsCount, layout.contentMaxWidth]);

  const diagnostics = useMemo(() => {
    const tips: Array<{ id: string; level: "good" | "tip"; text: string }> = [];
    if (activeSidebarsCount === 2 && layout.contentMaxWidth < 800) {
      tips.push({
        id: "narrow-dual",
        level: "tip",
        text: "当前同时开启了左右侧边栏且主体宽度偏窄，建议将主体舒适宽度调至 860px 以上以获得更舒展的阅读体验。",
      });
    } else {
      tips.push({
        id: "balanced-width",
        level: "good",
        text: `主体舒适宽度 ${layout.contentMaxWidth}px，卡片网格在桌面端自动排布为 ${effectiveBentoCols} 列。`,
      });
    }

    if (layout.header.sticky) {
      tips.push({
        id: "sticky-header",
        level: "good",
        text: `已启用吸顶${HEADER_STYLE_LABELS[layout.header.style]}，长文阅读时导航始终触手可及。`,
      });
    }

    if (device === "mobile" && (layout.leftSidebar.enabled || layout.rightSidebar.enabled)) {
      const leftMode = layout.leftSidebar.enabled
        ? `左侧栏：${MOBILE_MODE_LABELS[layout.leftSidebar.mobileMode]}`
        : null;
      const rightMode = layout.rightSidebar.enabled
        ? `右侧栏：${MOBILE_MODE_LABELS[layout.rightSidebar.mobileMode]}`
        : null;
      tips.push({
        id: "mobile-sidebars",
        level: "good",
        text: `手机端适配规则：${[leftMode, rightMode].filter(Boolean).join(" · ")}。`,
      });
    }

    return tips;
  }, [activeSidebarsCount, layout, effectiveBentoCols, device]);

  const aboveSidebars =
    device === "mobile"
      ? [
          layout.leftSidebar.mobileMode === "above" || layout.leftSidebar.mobileMode === "collapse" || layout.leftSidebar.mobileMode === "strip"
            ? renderSidebarWireframe(layout.leftSidebar, "左侧栏", device)
            : null,
          layout.rightSidebar.mobileMode === "above"
            ? renderSidebarWireframe(layout.rightSidebar, "右侧栏", device)
            : null,
        ].filter(Boolean)
      : [];

  const belowSidebars =
    device === "mobile"
      ? [
          layout.leftSidebar.mobileMode === "below"
            ? renderSidebarWireframe(layout.leftSidebar, "左侧栏", device)
            : null,
          layout.rightSidebar.mobileMode === "below" || layout.rightSidebar.mobileMode === "collapse" || layout.rightSidebar.mobileMode === "strip"
            ? renderSidebarWireframe(layout.rightSidebar, "右侧栏", device)
            : null,
        ].filter(Boolean)
      : [];

  return (
    <section className="adm-card adm-lprev-card" aria-label="实时布局结构预览">
      <div className="adm-row adm-row--between">
        <div>
          <strong>实时布局结构预览</strong>
          <p className="tp-card-desc">
            修改页眉、侧边栏或页脚参数时，下方结构示意图即时联动更新。
          </p>
        </div>
        <div className="adm-row" style={{ gap: 6 }} role="group" aria-label="切换预览设备宽度">
          {DEVICE_OPTIONS.map((opt) => (
            <button
              key={opt.id}
              type="button"
              className="adm-icon-chip-btn"
              aria-pressed={device === opt.id}
              style={
                device === opt.id
                  ? {
                      backgroundColor: "var(--md-sys-color-primary-container)",
                      color: "var(--md-sys-color-on-primary-container)",
                      borderColor: "var(--md-sys-color-primary)",
                    }
                  : undefined
              }
              onClick={() => {
                triggerHaptic("tap");
                setDevice(opt.id);
              }}
            >
              <MaterialIcon name={opt.icon} size={15} />
              <span>{opt.label}</span>
            </button>
          ))}
        </div>
      </div>

      {/* Interactive Device Frame */}
      <div className={`adm-lprev-stage adm-lprev-stage--${device}`}>
        <div className="adm-lprev-viewport">
          {/* Header Wireframe */}
          <div
            className={`adm-lprev-header adm-lprev-header--${layout.header.style} adm-lprev-width--${layout.header.maxWidth}`}
          >
            <div className="adm-lprev-brand">
              {layout.header.showLogo ? <span className="adm-lprev-logo-dot" aria-hidden="true" /> : null}
              {layout.header.showSiteName ? (
                <div className="adm-lprev-brand-text">
                  <strong>{siteName || "我的站点"}</strong>
                  {layout.header.showTagline && device !== "mobile" ? (
                    <span>{siteTagline || "站点副标题"}</span>
                  ) : null}
                </div>
              ) : null}
            </div>

            {device !== "mobile" ? (
              <div className="adm-lprev-navs">
                {visibleNavs.map((nav) => (
                  <span key={nav.id} className="adm-lprev-nav-pill">
                    {nav.label}
                  </span>
                ))}
              </div>
            ) : null}

            <div className="adm-lprev-header-tools">
              {layout.header.showSearch !== false ? (
                <span className="adm-lprev-tool-dot" title="站内搜索" />
              ) : null}
              {layout.header.showThemeToggle ? (
                <span className="adm-lprev-tool-dot" title="日夜切换" />
              ) : null}
              {layout.header.ctaLabel.trim() ? (
                <span className="adm-lprev-cta-pill">{layout.header.ctaLabel.trim()}</span>
              ) : null}
              {device === "mobile" ? (
                <span className="adm-lprev-tool-dot adm-lprev-tool-dot--menu" title="移动菜单" />
              ) : null}
            </div>
          </div>

          {/* Mobile Above Sidebars */}
          {aboveSidebars.length > 0 ? <div className="adm-lprev-mobile-slot">{aboveSidebars}</div> : null}

          {/* Main Grid Shell */}
          <div
            className={`adm-lprev-body adm-lprev-body--${device}`}
            data-has-left={device !== "mobile" && layout.leftSidebar.enabled ? "true" : "false"}
            data-has-right={device === "desktop" && layout.rightSidebar.enabled ? "true" : "false"}
          >
            {device !== "mobile" ? renderSidebarWireframe(layout.leftSidebar, "左侧栏", device) : null}

            <div className="adm-lprev-main">
              <div className="adm-lprev-hero-block">
                <div className="adm-lprev-hero-badge" />
                <div className="adm-lprev-hero-lines">
                  <span className="adm-lprev-line adm-lprev-line--title" />
                  <span className="adm-lprev-line adm-lprev-line--sub" />
                </div>
              </div>
              <div
                className="adm-lprev-cards-grid"
                style={{ gridTemplateColumns: `repeat(${effectiveBentoCols}, minmax(0, 1fr))` }}
              >
                {Array.from({ length: effectiveBentoCols * 2 }).map((_, i) => (
                  <div key={i} className="adm-lprev-mini-card">
                    <span className="adm-lprev-line adm-lprev-line--sm" />
                    <span className="adm-lprev-line adm-lprev-line--xs" />
                  </div>
                ))}
              </div>
            </div>

            {device === "desktop" ? renderSidebarWireframe(layout.rightSidebar, "右侧栏", device) : null}
          </div>

          {/* Mobile Below Sidebars */}
          {belowSidebars.length > 0 ? <div className="adm-lprev-mobile-slot">{belowSidebars}</div> : null}

          {/* Footer Wireframe */}
          <div
            className={`adm-lprev-footer adm-lprev-footer--${layout.footer.style} adm-lprev-width--${layout.footer.maxWidth}`}
          >
            {layout.footer.showBrandSummary ? (
              <div className="adm-lprev-footer-brand">
                <strong>{siteName || "我的站点"}</strong>
                <span>{layout.footer.copyrightText || "版权与站点说明"}</span>
              </div>
            ) : (
              <span className="adm-lprev-footer-copy">
                {layout.footer.copyrightText || `© ${new Date().getFullYear()} ${siteName || "站点"}`}
              </span>
            )}
            {layout.footer.style !== "simple" && layout.footer.columns.length > 0 ? (
              <div className="adm-lprev-footer-cols">
                {layout.footer.columns.slice(0, 3).map((col) => (
                  <div key={col.id} className="adm-lprev-footer-col">
                    <strong>{col.title}</strong>
                    <span>{col.links.length} 个链接</span>
                  </div>
                ))}
              </div>
            ) : null}
            <div className="adm-lprev-footer-chips">
              {layout.footer.showRss ? <span className="adm-lprev-pill">订阅源</span> : null}
              {layout.footer.showSitemap ? <span className="adm-lprev-pill">站点地图</span> : null}
              {layout.footer.showBackToTop ? <span className="adm-lprev-pill">回顶部</span> : null}
            </div>
          </div>
        </div>
      </div>

      {/* Real-time Layout Diagnostics */}
      <div className="adm-lprev-tips">
        {diagnostics.map((tip) => (
          <div
            key={tip.id}
            className={`adm-lprev-tip adm-lprev-tip--${tip.level}`}
          >
            <MaterialIcon name={tip.level === "good" ? "check_circle" : "info"} size={15} />
            <span>{tip.text}</span>
          </div>
        ))}
        <span className="tp-chip tp-chip--surface">
          {HEADER_STYLE_LABELS[layout.header.style]} · {FOOTER_STYLE_LABELS[layout.footer.style]}
        </span>
      </div>
    </section>
  );
}
