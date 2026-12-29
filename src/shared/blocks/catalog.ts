/**
 * Tonalis Press — Content Block Metadata Catalog
 * Plain-Chinese labels, categories, concise descriptions, and usage guidance
 * for all 12 core blocks and 10 extended Phase 3 CMS blocks.
 */
import type { IconName } from "../icons";
import type { BlockType } from "../types";

export type ExtendedBlockType =
  | "metrics_grid"
  | "feature_grid"
  | "steps_flow"
  | "testimonials"
  | "pricing_table"
  | "media_showcase"
  | "download_matrix"
  | "cta_banner"
  | "comparison_table"
  | "grouped_faq";

export type BlockCategory = "展示与概览" | "图文与媒体" | "转化与下载" | "说明与对比";

export interface BlockCatalogMeta {
  type: BlockType;
  label: string;
  category: BlockCategory;
  description: string;
  usageHint: string;
  iconName: IconName;
  extended: boolean;
}

export const BLOCK_CATEGORIES: readonly BlockCategory[] = [
  "展示与概览",
  "图文与媒体",
  "转化与下载",
  "说明与对比",
] as const;

export const EXTENDED_BLOCK_TYPES: readonly ExtendedBlockType[] = [
  "metrics_grid",
  "feature_grid",
  "steps_flow",
  "testimonials",
  "pricing_table",
  "media_showcase",
  "download_matrix",
  "cta_banner",
  "comparison_table",
  "grouped_faq",
] as const;

const EXTENDED_BLOCK_TYPE_SET: ReadonlySet<string> = new Set(EXTENDED_BLOCK_TYPES);

export function isExtendedBlockType(type: string): type is ExtendedBlockType {
  return EXTENDED_BLOCK_TYPE_SET.has(type);
}

export const CORE_BLOCK_CATALOG: readonly BlockCatalogMeta[] = [
  {
    type: "hero",
    label: "首屏封面卡片",
    category: "展示与概览",
    description: "放页面主标题、简介、徽标与主要入口按钮",
    usageHint: "适合放在页面最上方，用来介绍网站主题、产品定位或个人名片",
    iconName: "sparkles",
    extended: false,
  },
  {
    type: "bento_grid",
    label: "多格项目卡片",
    category: "展示与概览",
    description: "支持不同宽度组合的等高入口卡片组",
    usageHint: "适合展示精选作品、常用功能入口或重点栏目导览",
    iconName: "grid",
    extended: false,
  },
  {
    type: "posts_feed",
    label: "动态内容列表",
    category: "展示与概览",
    description: "自动汇总已发布文章或页面，支持按标签筛选",
    usageHint: "适合首页最新动态、专栏归档或按专题聚合展示内容",
    iconName: "dashboard",
    extended: false,
  },
  {
    type: "two_column",
    label: "双栏并排卡片",
    category: "展示与概览",
    description: "左右两张可调比例的文字卡片，方便对照浏览",
    usageHint: "适合并排呈现两段重点内容，例如服务简介与联系须知",
    iconName: "columns",
    extended: false,
  },
  {
    type: "markdown",
    label: "富文本长文区",
    category: "图文与媒体",
    description: "支持标题、配图、引用、代码与表格，并自动生成目录",
    usageHint: "适合撰写详细教程、使用手册、关于页面或深度专栏文章",
    iconName: "book",
    extended: false,
  },
  {
    type: "gallery",
    label: "图片画廊网格",
    category: "图文与媒体",
    description: "整齐排列多张图片，点击可放大全屏查看原图",
    usageHint: "适合作品集展示、活动照片墙或界面截图合集",
    iconName: "image",
    extended: false,
  },
  {
    type: "split_feature",
    label: "图文分栏介绍",
    category: "图文与媒体",
    description: "一侧放配图，另一侧放标题、要点与行动按钮",
    usageHint: "适合重点讲解某项核心亮点，让文字说明与画面彼此呼应",
    iconName: "layout",
    extended: false,
  },
  {
    type: "bookmarks",
    label: "外链资源书签",
    category: "图文与媒体",
    description: "统一图标与来源域名的精选外部链接卡片",
    usageHint: "适合整理友情链接、实用工具导航或精选学习资料",
    iconName: "bookmark",
    extended: false,
  },
  {
    type: "release_card",
    label: "版本发布卡片",
    category: "转化与下载",
    description: "展示版本号、更新亮点、校验码复制与主下载入口",
    usageHint: "适合软件新版本发布、固件更新公告或资源包分发",
    iconName: "rocket",
    extended: false,
  },
  {
    type: "code_card",
    label: "代码与命令卡片",
    category: "说明与对比",
    description: "带行号高亮与一键复制按钮的命令或代码片段",
    usageHint: "适合放置安装命令、配置示例或开发调用片段",
    iconName: "terminal",
    extended: false,
  },
  {
    type: "changelog",
    label: "更新日志时间轴",
    category: "说明与对比",
    description: "按时间倒序排列的版本记录与站点动态",
    usageHint: "适合记录版本迭代历程、服务维护公告或团队里程碑",
    iconName: "history",
    extended: false,
  },
  {
    type: "faq",
    label: "常见问题折叠",
    category: "说明与对比",
    description: "点击展开与收起的单组问答列表",
    usageHint: "适合解答访客高频疑问，保持页面清爽易读",
    iconName: "info",
    extended: false,
  },
] as const;

export const EXTENDED_BLOCK_CATALOG: readonly BlockCatalogMeta[] = [
  {
    type: "metrics_grid",
    label: "关键数据指标",
    category: "展示与概览",
    description: "用醒目数字、单位与变化趋势标签展示核心成绩",
    usageHint: "适合展示用户规模、服务可用率、响应速度或年度成果等关键数字",
    iconName: "chart",
    extended: true,
  },
  {
    type: "feature_grid",
    label: "功能亮点网格",
    category: "展示与概览",
    description: "带特色多边形图标与标签的整齐功能说明卡片",
    usageHint: "适合分条列举产品优势、服务特色或项目核心能力",
    iconName: "layers",
    extended: true,
  },
  {
    type: "steps_flow",
    label: "操作流程步骤",
    category: "说明与对比",
    description: "按顺序编号引导完成每一步，支持横向与纵向排列",
    usageHint: "适合新手入门步骤、合作流程、部署指南或服务交付阶段",
    iconName: "bolt",
    extended: true,
  },
  {
    type: "testimonials",
    label: "用户评价精选",
    category: "展示与概览",
    description: "呈现真实反馈引语、星级评分与评价人身份信息",
    usageHint: "适合展示客户好评、社区推荐语或合作方真实反馈",
    iconName: "lightbulb",
    extended: true,
  },
  {
    type: "pricing_table",
    label: "套餐与方案对比",
    category: "转化与下载",
    description: "支持按月与按年切换的方案价格卡片和权益清单",
    usageHint: "适合展示会员权益、服务套餐，或免费版与专业版区别",
    iconName: "tag",
    extended: true,
  },
  {
    type: "media_showcase",
    label: "媒体与界面展示",
    category: "图文与媒体",
    description: "支持焦点大图或网格展示界面截图、视频封面和示意图",
    usageHint: "适合展示软件界面预览、演示视频入口或产品结构示意图",
    iconName: "image",
    extended: true,
  },
  {
    type: "download_matrix",
    label: "多平台下载中心",
    category: "转化与下载",
    description: "按系统与架构分组的下载卡片，附带文件大小与校验码复制",
    usageHint: "适合桌面应用、移动端安装包或跨平台工具的集中分发页",
    iconName: "download",
    extended: true,
  },
  {
    type: "cta_banner",
    label: "行动引导横幅",
    category: "转化与下载",
    description: "醒目聚焦的横幅卡片，包含简短号召文案和主次按钮",
    usageHint: "适合放在页面中部或底部，引导访客联系咨询、订阅或立即体验",
    iconName: "rocket",
    extended: true,
  },
  {
    type: "comparison_table",
    label: "规格参数对比表",
    category: "说明与对比",
    description: "清晰对照多套方案的指标差异，支持高亮推荐列与分组行",
    usageHint: "适合版本功能矩阵、硬件参数对照或服务等级详细比较",
    iconName: "columns",
    extended: true,
  },
  {
    type: "grouped_faq",
    label: "分组问答中心",
    category: "说明与对比",
    description: "按主题归类的折叠问答，支持分类快速筛选与关键词查找",
    usageHint: "适合帮助中心、售后说明或条目较多的详细疑问解答",
    iconName: "search",
    extended: true,
  },
] as const;

export const ALL_BLOCK_CATALOG: readonly BlockCatalogMeta[] = [
  ...CORE_BLOCK_CATALOG,
  ...EXTENDED_BLOCK_CATALOG,
] as const;

const CATALOG_MAP: ReadonlyMap<BlockType, BlockCatalogMeta> = new Map(
  ALL_BLOCK_CATALOG.map((item) => [item.type, item]),
);

export function getBlockCatalogMeta(type: BlockType): BlockCatalogMeta | undefined {
  return CATALOG_MAP.get(type);
}

export function getBlocksByCategory(category: BlockCategory): BlockCatalogMeta[] {
  return ALL_BLOCK_CATALOG.filter((item) => item.category === category);
}
