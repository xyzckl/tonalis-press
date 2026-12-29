/**
 * Tonalis Press — Design Preview (/design-preview) Plain-Chinese Copy System
 * Separates clear user-facing labels from optional expandable technical notes.
 */

export type MuseumWorkbenchCategory =
  | "all"
  | "actions"
  | "forms"
  | "nav"
  | "feedback"
  | "tones";

export type MuseumWorkbenchState =
  | "default"
  | "hover"
  | "focus"
  | "pressed"
  | "selected"
  | "disabled"
  | "error"
  | "success";

export interface MuseumToneInfo {
  readonly id: "surface" | "primary" | "secondary" | "tertiary" | "error";
  readonly name: string;
  readonly usage: string;
}

export interface MuseumReadabilityRow {
  readonly element: string;
  readonly scenario: string;
  readonly requirement: string;
  readonly statusLabel: string;
  readonly tone: "primary" | "secondary" | "tertiary";
}

export const MUSEUM_WORKBENCH_STATES: readonly {
  readonly id: MuseumWorkbenchState;
  readonly label: string;
}[] = [
  { id: "default", label: "默认" },
  { id: "hover", label: "悬停" },
  { id: "focus", label: "键盘聚焦" },
  { id: "pressed", label: "按下" },
  { id: "selected", label: "已选" },
  { id: "disabled", label: "不可用" },
  { id: "error", label: "错误" },
  { id: "success", label: "成功" },
] as const;

export const MUSEUM_WORKBENCH_STATE_LABELS: Record<MuseumWorkbenchState, string> = {
  default: "默认",
  hover: "悬停",
  focus: "键盘聚焦",
  pressed: "按下",
  selected: "已选",
  disabled: "不可用",
  error: "错误",
  success: "成功",
};

export const MUSEUM_WORKBENCH_CATEGORIES: readonly {
  readonly id: MuseumWorkbenchCategory;
  readonly label: string;
}[] = [
  { id: "all", label: "全部组件" },
  { id: "actions", label: "操作按钮" },
  { id: "forms", label: "表单输入" },
  { id: "nav", label: "导航与筛选" },
  { id: "feedback", label: "提示与反馈" },
  { id: "tones", label: "五种界面颜色及用途" },
] as const;

export const MUSEUM_PALETTE_STYLE_LABELS = {
  expressive: "灵动表现",
  tonal_spot: "柔和协调",
  vibrant: "鲜明活力",
  fidelity: "忠实还原",
  content: "随图融合",
  neutral: "克制中性",
  monochrome: "纯粹单色",
} as const;

export const MUSEUM_SEED_SWATCH_LABELS = {
  indigo: "青靛蓝",
  forest: "松林绿",
  terracotta: "陶土橙",
  plum: "梅子紫",
  cerulean: "海天青",
} as const;

export const MUSEUM_TONE_ITEMS: readonly MuseumToneInfo[] = [
  {
    id: "surface",
    name: "基础底色",
    usage: "文章正文与常规内容卡片的默认承载面，保证长时间阅读不刺眼",
  },
  {
    id: "primary",
    name: "主强调色",
    usage: "每屏最核心的视觉焦点、首屏主横幅与主要操作按钮",
  },
  {
    id: "secondary",
    name: "次强调色",
    usage: "补充信息区块、次级按钮与已选中的筛选项",
  },
  {
    id: "tertiary",
    name: "点睛强调色",
    usage: "版本发布卡片、精选徽标与少量亮点装饰",
  },
  {
    id: "error",
    name: "警示错误色",
    usage: "风险提醒、输入错误提示与删除等高风险操作",
  },
] as const;

export const MUSEUM_READABILITY_ROWS: readonly MuseumReadabilityRow[] = [
  {
    element: "正文与标题文字",
    scenario: "页面标题、段落正文、按钮主文字",
    requirement: "清晰对比度达标，弱光与强光下均易读",
    statusLabel: "必检通过",
    tone: "primary",
  },
  {
    element: "说明文字与日期",
    scenario: "卡片摘要、发布时间、补充提示语",
    requirement: "柔和区分层级的同时保持文字清晰可辨",
    statusLabel: "必检通过",
    tone: "secondary",
  },
  {
    element: "按钮边框与键盘焦点框",
    scenario: "输入框描边、开关轨道、键盘切换高亮框",
    requirement: "边界清楚、键盘定位一眼可见",
    statusLabel: "轮廓达标",
    tone: "tertiary",
  },
] as const;

export const MUSEUM_COPY = {
  page: {
    eyebrow: "外观与交互参考",
    title: "界面风格与交互演示",
    subtitle: "直观预览当前主题颜色下的按钮、卡片、表单与交互动画效果",
    description:
      "你可以在这里实时切换主题基础颜色与配色风格，测试各种按钮和输入框状态，确认手机和桌面端的排版清晰度。",
    primaryAction: "查看内容板块示例",
    secondaryAction: "前往管理后台",
  },
  lab: {
    heading: "动画与交互演示",
    subtitle: "体验图形平滑变形、弹性动画与平滑过渡，以及动态配色实时切换效果",
    shapeMorphTitle: "图形平滑变形",
    shapeMorphBadge: "柔和轮播",
    shapeMorphDescription: "加载指示器在多种柔和几何图形间自然过渡，并伴随轻柔呼吸节奏。",
    shapeMorphAriaLabel: "加载动画演示",
    springCompareTitle: "弹性动画与平滑过渡",
    springLegendElastic: "弹性回弹",
    springLegendSmooth: "平稳到位",
    springTrackAriaLabel: "点击轨道体验动画中途折返衔接效果",
    springTrackHint: "连续点击轨道或中途折返，观察动画自然衔接、不生硬跳变",
    dynamicThemeTitle: "动态配色预览",
    dynamicThemeDescription: "快速点击开关、拖动滑块或切换下方主题基础颜色，实时观察整页配色自然过渡。",
    switchLabel: "交互开关",
    sliderLabel: "连续滑块",
    paletteStyleGroupLabel: "配色风格选择",
    seedPickerGroupLabel: "主题基础颜色切换",
    shapesGalleryTitle: "柔和几何徽标图形",
    shapesGalleryHint: "轻触或悬停任意图形，观察自然变形与轻触反馈",
  },
  workbench: {
    heading: "控件状态与配色效果检查",
    subtitle: "切换不同交互状态，直观检查按钮、输入框、筛选标签与五种界面颜色的表现",
    categoryGroupLabel: "组件分类筛选",
    stateGroupLabel: "交互状态切换",
    panels: {
      actions: {
        title: "操作按钮",
        description: "主要、次要、描边、文字、危险操作与图标按钮统一保持舒适的点击高度与按压反馈。",
        filled: "主要按钮",
        tonal: "次要按钮",
        outlined: "描边按钮",
        text: "文字按钮",
        destructive: "危险操作",
        iconButtonAria: "图标操作按钮",
      },
      forms: {
        title: "表单输入",
        pathLabel: "页面访问路径",
        pathHelper: "切换上方“键盘聚焦”“错误”“成功”状态，观察边框与提示变化",
        densityLabel: "页面排版间距",
        densityOptions: ["标准间距", "紧凑排布", "宽松阅读"] as const,
        densityHelper: "输入框与下拉菜单均保持适合手指轻触的舒适高度",
      },
      nav: {
        title: "导航与筛选",
        breadcrumbAria: "示例路径导航",
        breadcrumbItems: ["首页", "外观参考", "状态检查"] as const,
        chips: ["当前分类", "开源项目", "在线服务"] as const,
        pageIndicator: "第 1 / 4 页",
      },
      feedback: {
        title: "提示与反馈",
        infoBanner: "状态提示：当前页面内容已同步更新。",
        infoBadge: "提示",
        errorBanner: "错误提示：请先补充图片说明文字后再发布。",
        errorBadge: "错误",
        progressAria: "上传进度示例",
      },
      tones: {
        title: "五种界面颜色及用途",
        readabilityTitle: "文字和控件可读性检查",
        tableHeaders: ["界面元素", "常见位置", "清晰度要求", "检查状态"] as const,
      },
    },
  },
  sections: {
    featuredGrid: "重点卡片网格",
    releaseCard: "版本发布与下载卡片",
    splitFeature: "图文分栏展示",
    gallery: "横向画廊与大图预览",
    faq: "常见问题折叠面板",
    codeShowcase: "代码片段展示",
    articleTypography: "文章正文与列表排版",
  },
} as const;

/**
 * Cleanly separated expandable technical notes for developers and designers.
 * Keep collapsed behind a disclosure trigger so primary UI copy stays plain and uncluttered.
 */
export const MUSEUM_TECHNICAL_NOTES = {
  toggleOpenLabel: "展开技术说明",
  toggleCloseLabel: "收起技术说明",
  items: {
    shapeMorph:
      "底层采用统一节点数的闭合平滑样条轮廓，确保任意两种柔和几何之间连续插值时不出现尖角跳变。",
    springMotion:
      "位移类交互采用带轻微回弹的欠阻尼弹性模型，透明度与色彩过渡采用临界阻尼模型；中途反向触发时继承当前速度实现可打断衔接。",
    dynamicColor:
      "基于官方动态取色算法按单一基准色自动推导浅色与深色全套表面色、文字色、描边色及容器强调色，确保全站色彩关系一致。",
    readability:
      "正文与辅助文字对比度目标满足无障碍 AA 级标准，非文本控件边框与键盘焦点环保持清晰可辨。",
  },
} as const;
