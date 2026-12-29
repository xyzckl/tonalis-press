/**
 * Tonalis Press — Component Museum Catalog & Section Shell Helpers
 * Distinguishes real interactive components, motion/theme demos, and color/state references
 * with plain-Chinese user-facing metadata and instant search keywords.
 */
import { renderIconSvg, type IconName } from "../icons";
import { escapeHtml } from "../validation";

export type MuseumKind = "component" | "demo" | "color";

export type MuseumCategory =
  | "motion"
  | "overlays"
  | "dialogs"
  | "navigation"
  | "forms"
  | "data"
  | "surfaces"
  | "states";

export type MuseumSectionId =
  | "museum-motion-deck"
  | "museum-overlays"
  | "museum-dialogs"
  | "museum-navigation"
  | "museum-forms"
  | "museum-data"
  | "museum-surfaces"
  | "museum-state-matrix"
  | "museum-color-matrix";

export interface MuseumSectionMeta {
  readonly id: MuseumSectionId;
  readonly title: string;
  readonly category: MuseumCategory;
  readonly categoryLabel: string;
  readonly kind: MuseumKind;
  readonly icon: IconName;
  readonly summary: string;
  readonly keywords: readonly string[];
}

export const MUSEUM_KIND_META: Record<
  MuseumKind,
  { readonly label: string; readonly icon: IconName; readonly chipClass: string; readonly description: string }
> = {
  component: {
    label: "真实组件",
    icon: "check_square",
    chipClass: "tp-museum-kind--component",
    description: "可直接交互并在站点与后台复用的界面控件",
  },
  demo: {
    label: "交互演示",
    icon: "sparkles",
    chipClass: "tp-museum-kind--demo",
    description: "用于体验动画节奏、形变加载与实时换色效果",
  },
  color: {
    label: "配色样例",
    icon: "palette",
    chipClass: "tp-museum-kind--color",
    description: "用于核对八种交互状态、五种界面颜色与可读性检查",
  },
};

export const MUSEUM_CATEGORY_OPTIONS: readonly {
  readonly id: "all" | MuseumCategory;
  readonly label: string;
  readonly icon: IconName;
}[] = [
  { id: "all", label: "全部分类", icon: "grid" },
  { id: "motion", label: "动画与主题", icon: "sparkles" },
  { id: "overlays", label: "浮层与菜单", icon: "layers" },
  { id: "dialogs", label: "弹窗与反馈", icon: "bell" },
  { id: "navigation", label: "导航与筛选", icon: "compass" },
  { id: "forms", label: "表单控件", icon: "edit" },
  { id: "data", label: "数据与图表", icon: "bar_chart" },
  { id: "surfaces", label: "材质与展示", icon: "image" },
  { id: "states", label: "状态与配色", icon: "contrast" },
] as const;

export const MUSEUM_SECTIONS: readonly MuseumSectionMeta[] = [
  {
    id: "museum-motion-deck",
    title: "动画与交互演示",
    category: "motion",
    categoryLabel: "动画与主题",
    kind: "demo",
    icon: "sparkles",
    summary: "体验图形平滑变形加载、弹性回弹与平稳过渡对比、实时动画诊断，以及主题基础颜色切换。",
    keywords: [
      "动画",
      "交互演示",
      "加载器",
      "形变",
      "暂停",
      "重播",
      "弹性",
      "开关",
      "滑块",
      "配色风格",
      "主题基础颜色",
      "几何图形",
      "诊断",
      "帧率",
    ],
  },
  {
    id: "museum-overlays",
    title: "浮层提示与操作菜单",
    category: "overlays",
    categoryLabel: "浮层与菜单",
    kind: "component",
    icon: "layers",
    summary: "覆盖工具提示、气泡浮层、下拉菜单、右键上下文菜单与组合操作菜单，支持键盘切换与关闭。",
    keywords: [
      "浮层",
      "工具提示",
      "气泡",
      "下拉菜单",
      "右键菜单",
      "上下文菜单",
      "组合按钮",
      "操作菜单",
      "更多操作",
    ],
  },
  {
    id: "museum-dialogs",
    title: "对话框、消息提醒与上传反馈",
    category: "dialogs",
    categoryLabel: "弹窗与反馈",
    kind: "component",
    icon: "bell",
    summary: "包含确认对话框、信息对话框、底部消息提示队列、状态卡片以及可拖放文件上传进度演示。",
    keywords: [
      "对话框",
      "弹窗",
      "确认删除",
      "消息提示",
      "通知队列",
      "空状态",
      "错误状态",
      "骨架屏",
      "成功横幅",
      "上传",
      "拖放",
      "进度条",
    ],
  },
  {
    id: "museum-navigation",
    title: "导航、选项卡与筛选标签",
    category: "navigation",
    categoryLabel: "导航与筛选",
    kind: "component",
    icon: "compass",
    summary: "提供滑动指示选项卡、可切换分页器、单选与多选筛选标签组、页面路径导航及侧边目录树。",
    keywords: [
      "导航",
      "选项卡",
      "标签页",
      "分页",
      "翻页",
      "筛选",
      "单选",
      "多选",
      "面包屑",
      "侧边栏",
      "目录树",
    ],
  },
  {
    id: "museum-forms",
    title: "表单录入与日期选择",
    category: "forms",
    categoryLabel: "表单控件",
    kind: "component",
    icon: "edit",
    summary: "涵盖带实时字数与格式检查的输入框、文本域、搜索栏、下拉框、多选标签器、复选组、单选组与日历。",
    keywords: [
      "表单",
      "输入框",
      "字数统计",
      "校验",
      "文本域",
      "搜索框",
      "下拉选择",
      "多选标签",
      "复选框",
      "半选",
      "单选按钮",
      "日期选择器",
      "日历",
    ],
  },
  {
    id: "museum-data",
    title: "数据概览、可排序表格与图表",
    category: "data",
    categoryLabel: "数据与图表",
    kind: "component",
    icon: "bar_chart",
    summary: "展示带趋势说明的概览卡、图文状态标签、可点击排序筛选的数据表，以及可交互柱状图与环形图。",
    keywords: [
      "数据",
      "统计卡片",
      "趋势",
      "状态标签",
      "表格",
      "排序",
      "筛选",
      "图表",
      "柱状图",
      "环形图",
      "图例",
    ],
  },
  {
    id: "museum-surfaces",
    title: "头像、徽标、五种材质与媒体卡片",
    category: "surfaces",
    categoryLabel: "材质与展示",
    kind: "component",
    icon: "image",
    summary: "统一检视重叠头像组、数值角标、分隔线、五种表面材质对照以及带快捷菜单的媒体展示卡。",
    keywords: [
      "头像",
      "徽标",
      "角标",
      "分隔线",
      "材质",
      "纯色平面",
      "柔和色调面",
      "轻浮层卡片",
      "通透毛玻璃",
      "重点强调面",
      "媒体卡片",
      "圆角",
    ],
  },
  {
    id: "museum-state-matrix",
    title: "控件交互状态横向对照表",
    category: "states",
    categoryLabel: "状态与配色",
    kind: "color",
    icon: "layers_grid",
    summary: "支持一键切换全局预览态，并横向并排对比按钮、输入框、标签、选项卡与卡片在八种状态下的清晰度。",
    keywords: [
      "状态矩阵",
      "默认",
      "悬停",
      "键盘聚焦",
      "按下",
      "已选",
      "不可用",
      "错误",
      "成功",
      "横向对照",
      "按钮",
      "输入框",
    ],
  },
  {
    id: "museum-color-matrix",
    title: "五种界面颜色及可读性检查",
    category: "states",
    categoryLabel: "状态与配色",
    kind: "color",
    icon: "contrast",
    summary: "说明核心界面颜色与调和状态色的使用方式，并实时计算文字与控件边界的清晰度检查结果。",
    keywords: [
      "界面颜色",
      "基础底色",
      "主强调色",
      "次强调色",
      "点睛强调色",
      "警示错误色",
      "成功",
      "提示",
      "留意",
      "可读性",
      "对比度",
    ],
  },
] as const;

const SECTION_META_MAP: Record<MuseumSectionId, MuseumSectionMeta> = {
  "museum-motion-deck": MUSEUM_SECTIONS[0]!,
  "museum-overlays": MUSEUM_SECTIONS[1]!,
  "museum-dialogs": MUSEUM_SECTIONS[2]!,
  "museum-navigation": MUSEUM_SECTIONS[3]!,
  "museum-forms": MUSEUM_SECTIONS[4]!,
  "museum-data": MUSEUM_SECTIONS[5]!,
  "museum-surfaces": MUSEUM_SECTIONS[6]!,
  "museum-state-matrix": MUSEUM_SECTIONS[7]!,
  "museum-color-matrix": MUSEUM_SECTIONS[8]!,
};

export function getMuseumSectionMeta(id: MuseumSectionId): MuseumSectionMeta {
  return SECTION_META_MAP[id];
}

export function renderTechNoteHtml(paragraphs: readonly string[]): string {
  if (paragraphs.length === 0) return "";
  const body = paragraphs
    .map((line) => `<p class="tp-tech-note-line">${escapeHtml(line)}</p>`)
    .join("");
  return [
    `<details class="tp-tech-note">`,
    `<summary class="tp-tech-note-summary">${renderIconSvg("info", 16)}<span>查看技术说明</span><span class="tp-tech-note-chevron" aria-hidden="true">${renderIconSvg("chevron_down", 15)}</span></summary>`,
    `<div class="tp-tech-note-body">${body}</div>`,
    `</details>`,
  ].join("");
}

export function renderMuseumSectionShell(
  meta: MuseumSectionMeta,
  bodyHtml: string,
  techNotes?: readonly string[],
): string {
  const kindInfo = MUSEUM_KIND_META[meta.kind];
  const keywordsStr = [meta.title, meta.categoryLabel, kindInfo.label, ...meta.keywords].join(" ");

  return [
    `<section id="${escapeHtml(meta.id)}" class="tp-section tp-section--wide tp-museum-section" data-museum-item data-museum-cat="${escapeHtml(meta.category)}" data-museum-kind="${escapeHtml(meta.kind)}" data-museum-keywords="${escapeHtml(keywordsStr)}">`,
    `<header class="tp-museum-section-head">`,
    `<div class="tp-museum-section-title-row">`,
    `<span class="tp-museum-section-icon" aria-hidden="true">${renderIconSvg(meta.icon, 20)}</span>`,
    `<h2 class="tp-section-title">${escapeHtml(meta.title)}</h2>`,
    `<span class="tp-museum-kind-badge ${kindInfo.chipClass}">${renderIconSvg(kindInfo.icon, 13)}<span>${escapeHtml(kindInfo.label)}</span></span>`,
    `</div>`,
    `<p class="tp-section-sub">${escapeHtml(meta.summary)}</p>`,
    `</header>`,
    bodyHtml,
    techNotes && techNotes.length > 0 ? renderTechNoteHtml(techNotes) : "",
    `</section>`,
  ].join("");
}
