/**
 * Tonalis Press — Museum Section 4: Navigation, Tabs, Pagination, Filter Chips, Breadcrumbs & Tree
 * Connects directly to mountTabs, mountPagination, and mountFilterChipGroups runtimes.
 */
import { renderIconSvg } from "../icons";
import { escapeHtml } from "../validation";
import { getMuseumSectionMeta, renderMuseumSectionShell } from "./catalog";

const PAGED_DEMO_ITEMS = [
  {
    page: 1,
    title: "站点视觉风格与配色指南",
    summary: "如何选择适合个人主页或产品文档的主题基础颜色与对比度档位。",
    date: "2026-04-12",
    tag: "外观设计",
  },
  {
    page: 2,
    title: "多栏布局与侧边栏小组件说明",
    summary: "按阅读场景在单栏专注阅读、右侧目录和双侧边栏之间自由切换。",
    date: "2026-04-08",
    tag: "版式结构",
  },
  {
    page: 3,
    title: "备份导出与恢复演练流程",
    summary: "在正式导入历史数据前，先用试运行校验检查页面冲突与资源链接。",
    date: "2026-04-02",
    tag: "站点维护",
  },
  {
    page: 4,
    title: "访问控制规则与自定义错误页",
    summary: "按地区或请求特征设置拦截策略，并配置友好清晰的提示页面。",
    date: "2026-03-26",
    tag: "安全策略",
  },
] as const;

const FILTER_DEMO_CARDS = [
  {
    title: "动态壁纸取色引擎",
    desc: "根据当前背景图自动生成协调的浅色与深色界面配色。",
    tags: ["theme", "speed"],
    tagLabels: ["配色主题", "流畅性能"],
  },
  {
    title: "三栏自适应版式",
    desc: "宽屏展示双侧信息栏，小屏自动折叠为抽屉菜单。",
    tags: ["layout"],
    tagLabels: ["版式布局"],
  },
  {
    title: "全站内容备份校验",
    desc: "导入前自动核对页面路径、菜单与重定向规则。",
    tags: ["security"],
    tagLabels: ["安全可靠"],
  },
  {
    title: "可读性实时检查",
    desc: "逐项检测文字与按钮轮廓清晰度，并给出优化建议。",
    tags: ["theme", "security"],
    tagLabels: ["配色主题", "安全可靠"],
  },
  {
    title: "离屏动画自动休眠",
    desc: "离开屏幕可视范围自动暂停循环动画，节省设备电量。",
    tags: ["speed", "layout"],
    tagLabels: ["流畅性能", "版式布局"],
  },
] as const;

export function renderNavigationSectionHtml(): string {
  const meta = getMuseumSectionMeta("museum-navigation");

  const pagedRowsHtml = PAGED_DEMO_ITEMS.map(
    (item, idx) => [
      `<div class="tp-pager-sample-card" data-page-item="${item.page}" data-page-group="museum-pager"${idx > 0 ? " hidden" : ""}>`,
      `<div class="tp-pager-sample-meta">`,
      `<span class="tp-chip tp-chip--secondary">${escapeHtml(item.tag)}</span>`,
      `<span class="tp-pager-sample-date tp-mono">${escapeHtml(item.date)}</span>`,
      `</div>`,
      `<strong class="tp-pager-sample-title">${escapeHtml(item.title)}</strong>`,
      `<p class="tp-pager-sample-desc">${escapeHtml(item.summary)}</p>`,
      `</div>`,
    ].join(""),
  ).join("");

  const filterCardsHtml = FILTER_DEMO_CARDS.map(
    (card) => [
      `<article class="tp-filter-sample-item" data-filter-item data-filter-tags="${escapeHtml(card.tags.join(","))}">`,
      `<strong class="tp-filter-sample-title">${escapeHtml(card.title)}</strong>`,
      `<p class="tp-filter-sample-desc">${escapeHtml(card.desc)}</p>`,
      `<div class="tp-filter-sample-tags">${card.tagLabels
        .map((lbl) => `<span class="tp-chip tp-chip--surface">${escapeHtml(lbl)}</span>`)
        .join("")}</div>`,
      `</article>`,
    ].join(""),
  ).join("");

  const bodyHtml = [
    `<div class="tp-museum-grid tp-museum-grid--2">`,

    // 1. Interactive Tabs with sliding pill indicator
    `<div class="tp-card tp-tone--surface tp-museum-card">`,
    `<div class="tp-museum-card-head">`,
    `<h3 class="tp-card-title">选项卡</h3>`,
    `<span class="tp-chip tp-chip--secondary">滑动指示条</span>`,
    `</div>`,
    `<p class="tp-card-desc">用于在同一页面区域内切换并列视图，点击或按左右方向键即可平滑滑动指示条并切换面板。</p>`,
    `<div class="tp-tabs" data-tp-tabs>`,
    `<div class="tp-tabs-list" role="tablist" data-tabs-list aria-label="站点设置预览选项卡">`,
    `<span class="tp-tabs-indicator" data-tabs-indicator aria-hidden="true"></span>`,
    `<button type="button" class="tp-tab-btn" role="tab" data-tab="overview" aria-selected="true">${renderIconSvg("dashboard", 16)}<span>基本概况</span></button>`,
    `<button type="button" class="tp-tab-btn" role="tab" data-tab="layout" aria-selected="false">${renderIconSvg("layout", 16)}<span>版式配置</span></button>`,
    `<button type="button" class="tp-tab-btn" role="tab" data-tab="publish" aria-selected="false">${renderIconSvg("rocket", 16)}<span>发布设置</span></button>`,
    `</div>`,
    `<div class="tp-tab-panel" role="tabpanel" data-tab-panel="overview">`,
    `<strong>站点基本概况</strong>`,
    `<p>集中展示页面总数、最近发布时间与访问趋势，适合进入后台后第一时间掌握全站状态。</p>`,
    `</div>`,
    `<div class="tp-tab-panel" role="tabpanel" data-tab-panel="layout" hidden>`,
    `<strong>页面版式配置</strong>`,
    `<p>可自由调整正文最大宽度、页头吸附模式以及左右侧边栏在不同屏幕宽度下的呈现方式。</p>`,
    `</div>`,
    `<div class="tp-tab-panel" role="tabpanel" data-tab-panel="publish" hidden>`,
    `<strong>公开与检索设置</strong>`,
    `<p>统一管理网站公开地址、订阅源开关、页面索引策略以及发布前的可读性检查。</p>`,
    `</div>`,
    `</div>`,
    `</div>`,

    // 2. Interactive Pagination with live item switching
    `<div class="tp-card tp-tone--surface tp-museum-card">`,
    `<div class="tp-museum-card-head">`,
    `<h3 class="tp-card-title">分页器</h3>`,
    `<span class="tp-chip tp-chip--secondary">边界自动禁用</span>`,
    `</div>`,
    `<p class="tp-card-desc">清晰指示当前所在页码与总页数，到达首尾页时自动停用翻页按钮，避免无效点击。</p>`,
    `<div class="tp-pager-demo-wrap">`,
    pagedRowsHtml,
    `<nav class="tp-pagination" data-tp-pagination data-total-pages="4" data-current-page="1" data-page-group="museum-pager" aria-label="示例列表分页">`,
    `<button type="button" class="tp-page-btn tp-page-btn--nav" data-page-prev aria-label="上一页">${renderIconSvg("chevron_left", 16)}<span>上一页</span></button>`,
    `<div class="tp-page-nums">`,
    `<button type="button" class="tp-page-btn" data-page-num="1" data-active="true" aria-current="page">1</button>`,
    `<button type="button" class="tp-page-btn" data-page-num="2">2</button>`,
    `<button type="button" class="tp-page-btn" data-page-num="3">3</button>`,
    `<button type="button" class="tp-page-btn" data-page-num="4">4</button>`,
    `</div>`,
    `<button type="button" class="tp-page-btn tp-page-btn--nav" data-page-next aria-label="下一页"><span>下一页</span>${renderIconSvg("chevron_right", 16)}</button>`,
    `</nav>`,
    `<p class="tp-live-readout tp-mono" data-page-status aria-live="polite">第 1 页，共 4 页</p>`,
    `</div>`,
    `</div>`,

    // 3. Single-Select & Multi-Select Filter Chip Groups (full width)
    `<div class="tp-card tp-tone--surface tp-museum-card tp-museum-card--full">`,
    `<div class="tp-museum-card-head">`,
    `<h3 class="tp-card-title">单选与多选筛选标签组</h3>`,
    `<span class="tp-chip tp-chip--primary">实时筛选列表</span>`,
    `</div>`,
    `<div class="tp-chip-groups-layout">`,

    // Single-select group
    `<div class="tp-chip-group-box" data-chip-filter-root>`,
    `<div class="tp-chip-group-head">`,
    `<strong>单选模式</strong>`,
    `<span class="tp-live-readout" data-filter-count aria-live="polite">当前已选：全部内容</span>`,
    `</div>`,
    `<div class="tp-chip-row" data-chip-group="single" data-selection-mode="single" role="group" aria-label="单选内容范围">`,
    `<button type="button" class="tp-filter-chip tp-press-morph" data-chip-value="all" aria-pressed="true" data-selected="true">${renderIconSvg("check", 14)}<span>全部内容</span></button>`,
    `<button type="button" class="tp-filter-chip tp-press-morph" data-chip-value="articles" aria-pressed="false"><span>深度文章</span></button>`,
    `<button type="button" class="tp-filter-chip tp-press-morph" data-chip-value="guides" aria-pressed="false"><span>使用手册</span></button>`,
    `<button type="button" class="tp-filter-chip tp-press-morph" data-chip-value="releases" aria-pressed="false"><span>版本发布</span></button>`,
    `</div>`,
    `</div>`,

    // Multi-select group filtering visible sample cards
    `<div class="tp-chip-group-box" data-chip-filter-root>`,
    `<div class="tp-chip-group-head">`,
    `<strong>多选模式</strong>`,
    `<span class="tp-live-readout" data-filter-count aria-live="polite">已显示 5 / 5 项</span>`,
    `</div>`,
    `<div class="tp-chip-row" data-chip-group="multi" data-selection-mode="multi" role="group" aria-label="多选特性标签筛选">`,
    `<button type="button" class="tp-filter-chip tp-press-morph" data-chip-value="all" aria-pressed="true" data-selected="true">${renderIconSvg("filter", 14)}<span>全部特性</span></button>`,
    `<button type="button" class="tp-filter-chip tp-press-morph" data-chip-value="theme" aria-pressed="false"><span>配色主题</span></button>`,
    `<button type="button" class="tp-filter-chip tp-press-morph" data-chip-value="layout" aria-pressed="false"><span>版式布局</span></button>`,
    `<button type="button" class="tp-filter-chip tp-press-morph" data-chip-value="security" aria-pressed="false"><span>安全可靠</span></button>`,
    `<button type="button" class="tp-filter-chip tp-press-morph" data-chip-value="speed" aria-pressed="false"><span>流畅性能</span></button>`,
    `</div>`,
    `<div class="tp-filter-sample-grid">${filterCardsHtml}</div>`,
    `<p class="tp-filter-empty-note" data-filter-empty hidden>没有同时匹配当前条件的示例卡片。</p>`,
    `</div>`,

    `</div>`,
    `</div>`,

    // 4. Breadcrumbs
    `<div class="tp-card tp-tone--surface tp-museum-card">`,
    `<div class="tp-museum-card-head">`,
    `<h3 class="tp-card-title">面包屑导航</h3>`,
    `<span class="tp-chip tp-chip--secondary">层级定位</span>`,
    `</div>`,
    `<p class="tp-card-desc">在多层级文档或专题页面中指明访客当前所处位置，并支持随时回退到上级栏目。</p>`,
    `<div class="tp-breadcrumbs-stack">`,
    `<nav class="tp-breadcrumbs" aria-label="页面位置">`,
    `<ol class="tp-breadcrumbs-list">`,
    `<li class="tp-breadcrumbs-item"><a class="tp-breadcrumbs-link" href="#museum-explorer">${renderIconSvg("home", 15)}<span>首页</span></a></li>`,
    `<li class="tp-breadcrumbs-sep" aria-hidden="true">${renderIconSvg("chevron_right", 14)}</li>`,
    `<li class="tp-breadcrumbs-item"><a class="tp-breadcrumbs-link" href="#museum-navigation">外观参考</a></li>`,
    `<li class="tp-breadcrumbs-sep" aria-hidden="true">${renderIconSvg("chevron_right", 14)}</li>`,
    `<li class="tp-breadcrumbs-item"><span class="tp-breadcrumbs-current" aria-current="page">导航与筛选</span></li>`,
    `</ol>`,
    `</nav>`,
    `<nav class="tp-breadcrumbs tp-breadcrumbs--pill" aria-label="深层文档路径">`,
    `<ol class="tp-breadcrumbs-list">`,
    `<li class="tp-breadcrumbs-item"><a class="tp-breadcrumbs-link" href="#museum-explorer">文档中心</a></li>`,
    `<li class="tp-breadcrumbs-sep" aria-hidden="true">${renderIconSvg("chevron_right", 14)}</li>`,
    `<li class="tp-breadcrumbs-item"><a class="tp-breadcrumbs-link" href="#museum-forms">页面搭建</a></li>`,
    `<li class="tp-breadcrumbs-sep" aria-hidden="true">${renderIconSvg("chevron_right", 14)}</li>`,
    `<li class="tp-breadcrumbs-item"><a class="tp-breadcrumbs-link" href="#museum-surfaces">表面材质</a></li>`,
    `<li class="tp-breadcrumbs-sep" aria-hidden="true">${renderIconSvg("chevron_right", 14)}</li>`,
    `<li class="tp-breadcrumbs-item"><span class="tp-breadcrumbs-current" aria-current="page">阅读清晰度核对</span></li>`,
    `</ol>`,
    `</nav>`,
    `</div>`,
    `</div>`,

    // 5. Sidebar Navigation Tree
    `<div class="tp-card tp-tone--surface tp-museum-card">`,
    `<div class="tp-museum-card-head">`,
    `<h3 class="tp-card-title">侧边栏导航树</h3>`,
    `<span class="tp-chip tp-chip--secondary">嵌套目录与计数</span>`,
    `</div>`,
    `<p class="tp-card-desc">用于管理后台菜单或长篇知识库目录，明确区分当前高亮项、悬停态与未读计数徽标。</p>`,
    `<nav class="tp-nav-tree" aria-label="示例侧边栏目录">`,
    `<ul class="tp-nav-tree-list">`,
    `<li class="tp-nav-tree-group">`,
    `<div class="tp-nav-tree-heading">${renderIconSvg("folder_open", 16)}<span>内容管理</span><span class="tp-nav-tree-badge tp-mono">12</span></div>`,
    `<ul class="tp-nav-tree-children">`,
    `<li><a class="tp-nav-tree-link tp-nav-tree-link--active" href="#museum-navigation" aria-current="page">${renderIconSvg("file_text", 15)}<span>全部页面</span><span class="tp-nav-tree-badge tp-mono">8</span></a></li>`,
    `<li><a class="tp-nav-tree-link" href="#museum-forms">${renderIconSvg("tag", 15)}<span>分类与标签</span><span class="tp-nav-tree-badge tp-mono">4</span></a></li>`,
    `<li><a class="tp-nav-tree-link" href="#museum-dialogs">${renderIconSvg("clock", 15)}<span>草稿箱</span><span class="tp-nav-tree-badge tp-nav-tree-badge--accent tp-mono">2</span></a></li>`,
    `</ul>`,
    `</li>`,
    `<li class="tp-nav-tree-group">`,
    `<div class="tp-nav-tree-heading">${renderIconSvg("settings", 16)}<span>外观与安全</span></div>`,
    `<ul class="tp-nav-tree-children">`,
    `<li><a class="tp-nav-tree-link" href="#museum-color-matrix">${renderIconSvg("palette", 15)}<span>主题与壁纸</span></a></li>`,
    `<li><a class="tp-nav-tree-link" href="#museum-state-matrix">${renderIconSvg("shield_check", 15)}<span>访问防护规则</span></a></li>`,
    `</ul>`,
    `</li>`,
    `</ul>`,
    `</nav>`,
    `</div>`,

    `</div>`,
  ].join("");

  return renderMuseumSectionShell(meta, bodyHtml, [
    "选项卡滑块指示器通过尺寸观察器缓存标签位置，避免动画过程中反复触发页面重排。",
    "所有导航控件保持至少 44 像素的舒适触控高度，并支持键盘方向键、首尾键与回车切换。",
  ]);
}
