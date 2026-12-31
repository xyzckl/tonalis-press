import React, { useEffect, useState } from "react";
import type {
  ContainerTone,
  ContainerWidthMode,
  FooterLinkGroup,
  FooterStyle,
  HeaderStyle,
  LayoutConfig,
  NavItem,
  NoSidebarPreset,
  SidebarConfig,
  SidebarMobileMode,
  SidebarWidget,
  SidebarWidgetType,
  SiteSettings,
} from "../../shared/types";
import { DEFAULT_LAYOUT_CONFIG } from "../../shared/types";
import { adminApi } from "../api";
import { LayoutPreviewCanvas } from "./LayoutPreviewCanvas";
import { MaterialIcon, Md3Switch } from "./Md3Controls";

type LayoutSubTab = "sidebars" | "header" | "footer";

const WIDGET_TYPES: Array<{ type: SidebarWidgetType; label: string; desc: string }> = [
  { type: "profile", label: "站点名片", desc: "Logo、站名、副标题与简介" },
  { type: "announcement", label: "站点公告", desc: "带动态光条与图标的公告卡" },
  { type: "nav", label: "快速导航", desc: "自动同步顶栏可见导航项" },
  { type: "links", label: "精选链接", desc: "自定义外链或站内快捷入口" },
  { type: "tags", label: "分类标签云", desc: "自动展示已创建的分类标签" },
  { type: "markdown", label: "自定义 Markdown", desc: "自由图文或说明挂件" },
  { type: "recent_posts", label: "最新内容", desc: "自动列出最近发布的页面与动态" },
  { type: "toc", label: "文章目录", desc: "根据当前文章标题生成导航目录" },
  { type: "stats", label: "站点统计", desc: "公开内容、标签与近 30 日访问数据" },
];

function createWidget(type: SidebarWidgetType): SidebarWidget {
  const id = `w-${crypto.randomUUID().slice(0, 8)}`;
  switch (type) {
    case "profile":
      return { id, type, visible: true, title: "站点名片", tone: "primary", content: "欢迎探索我的作品与动态。" };
    case "announcement":
      return {
        id,
        type,
        visible: true,
        title: "最新公告",
        badge: "公告",
        tone: "tertiary",
        content: "在这里发布站点最新公告或维护说明。",
      };
    case "nav":
      return { id, type, visible: true, title: "快速导航", tone: "surface" };
    case "links":
      return {
        id,
        type,
        visible: true,
        title: "推荐链接",
        tone: "surface",
        links: [{ label: "组件博物馆", href: "/design-preview", external: false }],
      };
    case "tags":
      return { id, type, visible: true, title: "分类标签", tone: "surface" };
    case "markdown":
      return { id, type, visible: true, title: "侧栏说明", tone: "surface", content: "支持 **Markdown** 语法。" };
    case "recent_posts":
      return { id, type, visible: true, title: "最新内容", tone: "surface" };
    case "toc":
      return { id, type, visible: true, title: "目录导航", tone: "surface" };
    case "stats":
      return { id, type, visible: true, title: "站点统计", tone: "secondary" };
  }
}

function SidebarEditorCard({
  label,
  sidebar,
  onChange,
}: {
  label: string;
  sidebar: SidebarConfig;
  onChange: (next: SidebarConfig) => void;
}) {
  const [adding, setAdding] = useState(false);

  const updateWidget = (idx: number, next: SidebarWidget) => {
    const list = [...sidebar.widgets];
    list[idx] = next;
    onChange({ ...sidebar, widgets: list });
  };

  const moveWidget = (idx: number, dir: -1 | 1) => {
    const target = idx + dir;
    if (target < 0 || target >= sidebar.widgets.length) return;
    const list = [...sidebar.widgets];
    const [item] = list.splice(idx, 1);
    list.splice(target, 0, item!);
    onChange({ ...sidebar, widgets: list });
  };

  return (
    <div className="adm-card">
      <div className="adm-row adm-row--between">
        <strong>{label}</strong>
        <span className={`tp-chip ${sidebar.enabled ? "tp-chip--primary" : "tp-chip--secondary"}`}>
          {sidebar.enabled ? "已启用" : "未启用"}
        </span>
      </div>

      <Md3Switch
        checked={sidebar.enabled}
        onChange={(v) => onChange({ ...sidebar, enabled: v })}
        label={`启用${label}`}
        description="宽屏/桌面端自动贴靠主体舒适区两侧，不挤压核心内容。"
      />

      {sidebar.enabled ? (
        <>
          <div className="adm-field-grid adm-field-grid--2">
            <label className="adm-field">
              <span className="adm-label">移动端竖屏显示方式</span>
              <select
                className="adm-select"
                value={sidebar.mobileMode}
                onChange={(e) => onChange({ ...sidebar, mobileMode: e.target.value as SidebarMobileMode })}
              >
                <option value="collapse">可折叠抽屉</option>
                <option value="above">作为独立容器置于主内容上方</option>
                <option value="below">作为独立容器置于主内容下方</option>
                <option value="strip">横向滑动条</option>
                <option value="hidden">仅宽屏显示</option>
              </select>
            </label>
            <label className="adm-field">
              <span className="adm-label">侧栏折叠标题</span>
              <input
                className="adm-input"
                value={sidebar.title}
                onChange={(e) => onChange({ ...sidebar, title: e.target.value })}
              />
            </label>
          </div>

          <div className="adm-field-grid adm-field-grid--2">
            <label className="adm-field">
              <span className="adm-label">桌面侧栏宽度：{sidebar.widthPx}px</span>
              <input
                type="range"
                className="adm-range"
                min={210}
                max={310}
                step={4}
                value={sidebar.widthPx}
                onChange={(e) => onChange({ ...sidebar, widthPx: Number(e.target.value) })}
              />
            </label>
            <div style={{ display: "flex", alignItems: "center" }}>
              <Md3Switch
                checked={sidebar.sticky}
                onChange={(v) => onChange({ ...sidebar, sticky: v })}
                label="桌面滚动黏性跟随"
              />
            </div>
          </div>

          <div className="adm-row adm-row--between">
            <span className="adm-label">侧边栏挂件模块（{sidebar.widgets.length} 个）</span>
            <button
              type="button"
              className="tp-btn tp-btn--tonal tp-btn--sm"
              onClick={() => setAdding((v) => !v)}
            >
              {adding ? "收起挂件库" : "+ 添加挂件"}
            </button>
          </div>

          {adding ? (
            <div className="adm-preset-grid">
              {WIDGET_TYPES.map((w) => (
                <button
                  key={w.type}
                  type="button"
                  className="adm-preset-btn"
                  onClick={() => {
                    onChange({ ...sidebar, widgets: [...sidebar.widgets, createWidget(w.type)] });
                    setAdding(false);
                  }}
                >
                  <strong style={{ fontSize: "0.88rem" }}>{w.label}</strong>
                  <span style={{ fontSize: "0.76rem", opacity: 0.78 }}>{w.desc}</span>
                </button>
              ))}
            </div>
          ) : null}

          <div className="adm-list">
            {sidebar.widgets.map((widget, idx) => (
              <div key={widget.id} className="adm-subitem-card" data-hidden={!widget.visible}>
                <div className="adm-row adm-row--between">
                  <span className="tp-chip tp-chip--secondary">
                    {WIDGET_TYPES.find((t) => t.type === widget.type)?.label ?? widget.type}
                  </span>
                  <div className="adm-row" style={{ gap: 6 }}>
                    <button
                      type="button"
                      className="adm-icon-chip-btn"
                      onClick={() => updateWidget(idx, { ...widget, visible: !widget.visible })}
                    >
                      {widget.visible ? "显示" : "隐藏"}
                    </button>
                    <button
                      type="button"
                      className="adm-icon-chip-btn"
                      disabled={idx === 0}
                      aria-label="上移挂件"
                      onClick={() => moveWidget(idx, -1)}
                    >
                      <MaterialIcon name="arrow_up" size={15} />
                    </button>
                    <button
                      type="button"
                      className="adm-icon-chip-btn"
                      disabled={idx === sidebar.widgets.length - 1}
                      aria-label="下移挂件"
                      onClick={() => moveWidget(idx, 1)}
                    >
                      <MaterialIcon name="arrow_down" size={15} />
                    </button>
                    <button
                      type="button"
                      className="adm-icon-chip-btn adm-icon-chip-btn--danger"
                      onClick={() =>
                        onChange({
                          ...sidebar,
                          widgets: sidebar.widgets.filter((_, i) => i !== idx),
                        })
                      }
                    >
                      删
                    </button>
                  </div>
                </div>

                <div className="adm-field-grid adm-field-grid--2">
                  <label className="adm-field">
                    <span className="adm-label">挂件标题</span>
                    <input
                      className="adm-input"
                      value={widget.title}
                      onChange={(e) => updateWidget(idx, { ...widget, title: e.target.value })}
                    />
                  </label>
                  <label className="adm-field">
                    <span className="adm-label">卡片色调风格</span>
                    <select
                      className="adm-select"
                      value={widget.tone ?? "surface"}
                      onChange={(e) => updateWidget(idx, { ...widget, tone: e.target.value as ContainerTone })}
                    >
                      <option value="surface">常规浅底表面</option>
                      <option value="primary">重点主色卡片</option>
                      <option value="secondary">柔和次色卡片</option>
                      <option value="tertiary">点睛强调卡片</option>
                    </select>
                  </label>
                </div>

                {widget.type === "announcement" ? (
                  <label className="adm-field">
                    <span className="adm-label">公告角标</span>
                    <input
                      className="adm-input"
                      value={widget.badge ?? ""}
                      onChange={(e) => updateWidget(idx, { ...widget, badge: e.target.value })}
                    />
                  </label>
                ) : null}

                {widget.type === "profile" || widget.type === "announcement" || widget.type === "markdown" ? (
                  <label className="adm-field">
                    <span className="adm-label">
                      {widget.type === "markdown" ? "Markdown 内容" : "说明 / 公告正文"}
                    </span>
                    <textarea
                      className="adm-textarea"
                      style={{ minHeight: 74 }}
                      value={widget.content ?? ""}
                      onChange={(e) => updateWidget(idx, { ...widget, content: e.target.value })}
                    />
                  </label>
                ) : null}

                {widget.type === "links" ? (
                  <div className="adm-list">
                    {(widget.links ?? []).map((lnk, li) => (
                      <div key={li} className="adm-row">
                        <input
                          className="adm-input"
                          style={{ flex: "1 1 110px" }}
                          placeholder="链接标题"
                          value={lnk.label}
                          onChange={(e) => {
                            const nextLinks = [...(widget.links ?? [])];
                            nextLinks[li] = { ...lnk, label: e.target.value };
                            updateWidget(idx, { ...widget, links: nextLinks });
                          }}
                        />
                        <input
                          className="adm-input tp-mono"
                          style={{ flex: "2 1 150px" }}
                          placeholder="/path 或 https://..."
                          value={lnk.href}
                          onChange={(e) => {
                            const nextLinks = [...(widget.links ?? [])];
                            nextLinks[li] = { ...lnk, href: e.target.value };
                            updateWidget(idx, { ...widget, links: nextLinks });
                          }}
                        />
                        <button
                          type="button"
                          className="adm-icon-chip-btn adm-icon-chip-btn--danger"
                          onClick={() =>
                            updateWidget(idx, {
                              ...widget,
                              links: (widget.links ?? []).filter((_, i) => i !== li),
                            })
                          }
                        >
                          删
                        </button>
                      </div>
                    ))}
                    <button
                      type="button"
                      className="adm-icon-chip-btn"
                      style={{ alignSelf: "flex-start" }}
                      onClick={() =>
                        updateWidget(idx, {
                          ...widget,
                          links: [...(widget.links ?? []), { label: "新链接", href: "/" }],
                        })
                      }
                    >
                      + 添加链接
                    </button>
                  </div>
                ) : null}
              </div>
            ))}
          </div>
        </>
      ) : null}
    </div>
  );
}

export function LayoutStudio({
  settings,
  onSaved,
  onToast,
}: {
  settings: SiteSettings;
  onSaved: (next: SiteSettings) => void;
  onToast: (msg: string) => void;
}) {
  const [subTab, setSubTab] = useState<LayoutSubTab>("sidebars");
  const [layout, setLayout] = useState<LayoutConfig>(() =>
    structuredClone(settings.layout ?? DEFAULT_LAYOUT_CONFIG),
  );
  const [navItems, setNavItems] = useState<NavItem[]>(() => structuredClone(settings.navItems));
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setLayout(structuredClone(settings.layout ?? DEFAULT_LAYOUT_CONFIG));
    setNavItems(structuredClone(settings.navItems));
  }, [settings]);

  const handleSave = async () => {
    setSaving(true);
    try {
      const res = await adminApi.saveSettings({
        layout,
        navItems,
        footerText: layout.footer.copyrightText || settings.footerText,
      });
      onSaved(res.settings);
      onToast("布局、侧边栏与页眉页脚配置已保存并立即生效");
    } catch (err) {
      onToast(err instanceof Error ? err.message : "保存失败");
    } finally {
      setSaving(false);
    }
  };

  const updateNav = (idx: number, next: NavItem) => {
    const copy = [...navItems];
    copy[idx] = next;
    setNavItems(copy);
  };

  const moveNav = (idx: number, dir: -1 | 1) => {
    const target = idx + dir;
    if (target < 0 || target >= navItems.length) return;
    const copy = [...navItems];
    const [item] = copy.splice(idx, 1);
    copy.splice(target, 0, item!);
    setNavItems(copy);
  };

  const updateFooterCol = (idx: number, next: FooterLinkGroup) => {
    const cols = [...layout.footer.columns];
    cols[idx] = next;
    setLayout({ ...layout, footer: { ...layout.footer, columns: cols } });
  };

  return (
    <div className="adm-container">
      <div className="adm-topbar">
        <h1 className="adm-topbar-title">动态排版、侧边栏与页眉页脚设计器</h1>
        <button
          type="button"
          className="tp-btn tp-btn--filled tp-btn--sm"
          disabled={saving}
          onClick={handleSave}
        >
          {saving ? "保存中..." : "保存布局配置"}
        </button>
      </div>

      {/* Sub-navigation pills */}
      <div className="adm-row" style={{ gap: 8 }}>
        {(
          [
            { id: "sidebars", label: "主体舒适区 & 双侧边栏" },
            { id: "header", label: "页眉设计器" },
            { id: "footer", label: "页脚设计器" },
          ] as const
        ).map((t) => (
          <button
            key={t.id}
            type="button"
            className={`tp-btn tp-btn--sm ${subTab === t.id ? "tp-btn--filled" : "tp-btn--tonal"}`}
            onClick={() => setSubTab(t.id)}
          >
            {t.label}
          </button>
        ))}
      </div>

      <LayoutPreviewCanvas
        siteName={settings.siteName}
        siteTagline={settings.siteTagline}
        layout={layout}
        navItems={navItems}
      />

      {subTab === "sidebars" ? (
        <>
          <div className="adm-card">
            <strong>主体内容舒适区与无侧边栏动态排版</strong>
            <div className="adm-field-grid adm-field-grid--2">
              <label className="adm-field">
                <span className="adm-label">无侧边栏时的最佳动态排版模式</span>
                <select
                  className="adm-select"
                  value={layout.noSidebarPreset}
                  onChange={(e) => {
                    const preset = e.target.value as NoSidebarPreset;
                    const suggestedWidth = preset === "editorial" ? 780 : preset === "showcase" ? 1120 : 940;
                    setLayout({ ...layout, noSidebarPreset: preset, contentMaxWidth: suggestedWidth });
                  }}
                >
                  <option value="editorial">编辑阅读舒适区</option>
                  <option value="balanced">均衡门户舒适区</option>
                  <option value="showcase">宽幅作品陈列区</option>
                </select>
              </label>
              <label className="adm-field">
                <span className="adm-label">主体最大舒适宽度：{layout.contentMaxWidth}px</span>
                <input
                  type="range"
                  className="adm-range"
                  min={680}
                  max={1180}
                  step={20}
                  value={layout.contentMaxWidth}
                  onChange={(e) => setLayout({ ...layout, contentMaxWidth: Number(e.target.value) })}
                />
              </label>
            </div>
            <div className="adm-notice">
              网格与卡片区域会根据实际栏宽自动调整排列：开启双侧栏时自动收敛列数避免内容拥挤，在平板或横屏手机上也会保持在舒适的阅读宽度内，不会出现卡片被拉长或挤扁的问题。
            </div>
          </div>

          <SidebarEditorCard
            label="左侧边栏"
            sidebar={layout.leftSidebar}
            onChange={(next) => setLayout({ ...layout, leftSidebar: next })}
          />

          <SidebarEditorCard
            label="右侧边栏"
            sidebar={layout.rightSidebar}
            onChange={(next) => setLayout({ ...layout, rightSidebar: next })}
          />
        </>
      ) : null}

      {subTab === "header" ? (
        <>
          <div className="adm-card">
            <strong>页眉结构与显示样式</strong>
            <div className="adm-field-grid adm-field-grid--2">
              <label className="adm-field">
                <span className="adm-label">页眉视觉形态</span>
                <select
                  className="adm-select"
                  value={layout.header.style}
                  onChange={(e) =>
                    setLayout({
                      ...layout,
                      header: { ...layout.header, style: e.target.value as HeaderStyle },
                    })
                  }
                >
                  <option value="floating">悬浮圆角胶囊</option>
                  <option value="contained">柔和圆角对齐主体</option>
                  <option value="full">贴顶通栏导航条</option>
                </select>
              </label>
              <label className="adm-field">
                <span className="adm-label">页眉最大宽度</span>
                <select
                  className="adm-select"
                  value={layout.header.maxWidth}
                  onChange={(e) =>
                    setLayout({
                      ...layout,
                      header: { ...layout.header, maxWidth: e.target.value as ContainerWidthMode },
                    })
                  }
                >
                  <option value="compact">紧凑</option>
                  <option value="comfort">舒适</option>
                  <option value="wide">宽幅</option>
                  <option value="full">通栏</option>
                </select>
              </label>
            </div>

            <Md3Switch
              checked={layout.header.sticky}
              onChange={(v) => setLayout({ ...layout, header: { ...layout.header, sticky: v } })}
              label="页眉吸顶跟随滚动"
            />
            <Md3Switch
              checked={layout.header.showLogo}
              onChange={(v) => setLayout({ ...layout, header: { ...layout.header, showLogo: v } })}
              label="显示品牌 Logo 徽章"
            />
            <Md3Switch
              checked={layout.header.showSiteName}
              onChange={(v) => setLayout({ ...layout, header: { ...layout.header, showSiteName: v } })}
              label="显示站点名称"
            />
            <Md3Switch
              checked={layout.header.showTagline}
              onChange={(v) => setLayout({ ...layout, header: { ...layout.header, showTagline: v } })}
              label="在站点名称下方显示副标题"
            />
            <Md3Switch
              checked={layout.header.showSearch !== false}
              onChange={(v) => setLayout({ ...layout, header: { ...layout.header, showSearch: v } })}
              label="显示站内搜索按钮"
            />
            <Md3Switch
              checked={layout.header.showThemeToggle}
              onChange={(v) => setLayout({ ...layout, header: { ...layout.header, showThemeToggle: v } })}
              label="显示日/夜模式切换按钮"
            />

            <div className="adm-field-grid adm-field-grid--2">
              <label className="adm-field">
                <span className="adm-label">页眉右侧主按钮文案</span>
                <input
                  className="adm-input"
                  placeholder="例如：联系我 / 下载"
                  value={layout.header.ctaLabel}
                  onChange={(e) =>
                    setLayout({ ...layout, header: { ...layout.header, ctaLabel: e.target.value } })
                  }
                />
              </label>
              <label className="adm-field">
                <span className="adm-label">页眉右侧主按钮链接</span>
                <input
                  className="adm-input tp-mono"
                  placeholder="/about 或 https://..."
                  value={layout.header.ctaHref}
                  onChange={(e) =>
                    setLayout({ ...layout, header: { ...layout.header, ctaHref: e.target.value } })
                  }
                />
              </label>
            </div>
          </div>

          <div className="adm-card">
            <div className="adm-row adm-row--between">
              <strong>顶栏导航菜单</strong>
              <button
                type="button"
                className="adm-icon-chip-btn"
                onClick={() =>
                  setNavItems([
                    ...navItems,
                    { id: crypto.randomUUID(), label: "新导航", href: "/", visible: true },
                  ])
                }
              >
                + 添加导航项
              </button>
            </div>
            {navItems.map((item, idx) => (
              <div key={item.id} className="adm-row">
                <input
                  className="adm-input"
                  style={{ flex: "1 1 120px" }}
                  value={item.label}
                  onChange={(e) => updateNav(idx, { ...item, label: e.target.value })}
                />
                <input
                  className="adm-input tp-mono"
                  style={{ flex: "2 1 160px" }}
                  value={item.href}
                  onChange={(e) => updateNav(idx, { ...item, href: e.target.value })}
                />
                <button
                  type="button"
                  className="adm-icon-chip-btn"
                  disabled={idx === 0}
                  aria-label="上移导航项"
                  onClick={() => moveNav(idx, -1)}
                >
                  <MaterialIcon name="arrow_up" size={15} />
                </button>
                <button
                  type="button"
                  className="adm-icon-chip-btn"
                  disabled={idx === navItems.length - 1}
                  aria-label="下移导航项"
                  onClick={() => moveNav(idx, 1)}
                >
                  <MaterialIcon name="arrow_down" size={15} />
                </button>
                <button
                  type="button"
                  className="adm-icon-chip-btn"
                  onClick={() => updateNav(idx, { ...item, visible: !item.visible })}
                >
                  {item.visible ? "显示" : "隐藏"}
                </button>
                <button
                  type="button"
                  className="adm-icon-chip-btn adm-icon-chip-btn--danger"
                  onClick={() => setNavItems(navItems.filter((_, i) => i !== idx))}
                >
                  删
                </button>
              </div>
            ))}
          </div>
        </>
      ) : null}

      {subTab === "footer" ? (
        <div className="adm-card">
          <strong>页脚结构与底部工具栏</strong>
          <div className="adm-field-grid adm-field-grid--2">
            <label className="adm-field">
              <span className="adm-label">页脚布局形态</span>
              <select
                className="adm-select"
                value={layout.footer.style}
                onChange={(e) =>
                  setLayout({
                    ...layout,
                    footer: { ...layout.footer, style: e.target.value as FooterStyle },
                  })
                }
              >
                <option value="simple">简约单行</option>
                <option value="columns">多列导航分组</option>
                <option value="editorial">品牌专栏</option>
              </select>
            </label>
            <label className="adm-field">
              <span className="adm-label">页脚最大宽度</span>
              <select
                className="adm-select"
                value={layout.footer.maxWidth}
                onChange={(e) =>
                  setLayout({
                    ...layout,
                    footer: { ...layout.footer, maxWidth: e.target.value as ContainerWidthMode },
                  })
                }
              >
                <option value="compact">紧凑</option>
                <option value="comfort">舒适</option>
                <option value="wide">宽幅</option>
                <option value="full">通栏</option>
              </select>
            </label>
          </div>

          <div className="adm-field-grid adm-field-grid--2">
            <label className="adm-field">
              <span className="adm-label">版权 / 页脚主文案</span>
              <input
                className="adm-input"
                placeholder={settings.footerText || `© ${new Date().getFullYear()} ${settings.siteName}`}
                value={layout.footer.copyrightText}
                onChange={(e) =>
                  setLayout({
                    ...layout,
                    footer: { ...layout.footer, copyrightText: e.target.value },
                  })
                }
              />
            </label>
            <label className="adm-field">
              <span className="adm-label">附加说明</span>
              <input
                className="adm-input"
                placeholder="例如：Apache-2.0 Open Source"
                value={layout.footer.extraNote}
                onChange={(e) =>
                  setLayout({
                    ...layout,
                    footer: { ...layout.footer, extraNote: e.target.value },
                  })
                }
              />
            </label>
          </div>

          <Md3Switch
            checked={layout.footer.showBrandSummary}
            onChange={(v) =>
              setLayout({ ...layout, footer: { ...layout.footer, showBrandSummary: v } })
            }
            label="显示品牌名称与副标题简介"
          />
          <Md3Switch
            checked={layout.footer.showRss}
            onChange={(v) => setLayout({ ...layout, footer: { ...layout.footer, showRss: v } })}
            label="显示 RSS 订阅胶囊"
          />
          <Md3Switch
            checked={layout.footer.showSitemap}
            onChange={(v) => setLayout({ ...layout, footer: { ...layout.footer, showSitemap: v } })}
            label="显示 Sitemap 胶囊"
          />
          <Md3Switch
            checked={layout.footer.showBackToTop}
            onChange={(v) =>
              setLayout({ ...layout, footer: { ...layout.footer, showBackToTop: v } })
            }
            label="显示平滑返回顶部按钮"
          />

          <div className="adm-row adm-row--between" style={{ marginTop: 8 }}>
            <span className="adm-label">页脚链接分组列（{layout.footer.columns.length} 列）</span>
            <button
              type="button"
              className="adm-icon-chip-btn"
              onClick={() =>
                setLayout({
                  ...layout,
                  footer: {
                    ...layout.footer,
                    columns: [
                      ...layout.footer.columns,
                      {
                        id: `fcol-${crypto.randomUUID().slice(0, 6)}`,
                        title: "导航分组",
                        links: [{ label: "首页", href: "/" }],
                      },
                    ],
                  },
                })
              }
            >
              + 添加链接列
            </button>
          </div>

          <div className="adm-list">
            {layout.footer.columns.map((col, ci) => (
              <div key={col.id} className="adm-subitem-card">
                <div className="adm-row adm-row--between">
                  <input
                    className="adm-input"
                    style={{ flex: 1 }}
                    value={col.title}
                    onChange={(e) => updateFooterCol(ci, { ...col, title: e.target.value })}
                  />
                  <button
                    type="button"
                    className="adm-icon-chip-btn adm-icon-chip-btn--danger"
                    onClick={() =>
                      setLayout({
                        ...layout,
                        footer: {
                          ...layout.footer,
                          columns: layout.footer.columns.filter((_, i) => i !== ci),
                        },
                      })
                    }
                  >
                    删列
                  </button>
                </div>
                {col.links.map((lnk, li) => (
                  <div key={li} className="adm-row">
                    <input
                      className="adm-input"
                      style={{ flex: "1 1 110px" }}
                      value={lnk.label}
                      onChange={(e) => {
                        const nextLinks = [...col.links];
                        nextLinks[li] = { ...lnk, label: e.target.value };
                        updateFooterCol(ci, { ...col, links: nextLinks });
                      }}
                    />
                    <input
                      className="adm-input tp-mono"
                      style={{ flex: "2 1 150px" }}
                      value={lnk.href}
                      onChange={(e) => {
                        const nextLinks = [...col.links];
                        nextLinks[li] = { ...lnk, href: e.target.value };
                        updateFooterCol(ci, { ...col, links: nextLinks });
                      }}
                    />
                    <button
                      type="button"
                      className="adm-icon-chip-btn adm-icon-chip-btn--danger"
                      onClick={() =>
                        updateFooterCol(ci, {
                          ...col,
                          links: col.links.filter((_, i) => i !== li),
                        })
                      }
                    >
                      删
                    </button>
                  </div>
                ))}
                <button
                  type="button"
                  className="adm-icon-chip-btn"
                  style={{ alignSelf: "flex-start" }}
                  onClick={() =>
                    updateFooterCol(ci, {
                      ...col,
                      links: [...col.links, { label: "新链接", href: "/" }],
                    })
                  }
                >
                  + 添加链接
                </button>
              </div>
            ))}
          </div>
        </div>
      ) : null}
    </div>
  );
}
