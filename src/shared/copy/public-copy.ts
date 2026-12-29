/**
 * Tonalis Press — Public Site Plain-Chinese Copy System
 * Clear, friendly, jargon-free Chinese copy for visitors and accessibility landmarks.
 */

export const PUBLIC_COPY = {
  navigation: {
    home: "首页",
    search: "搜索",
    adminEntry: "管理后台",
    designPreview: "外观演示",
    backToHome: "返回首页",
    previousPage: "上一页",
    nextPage: "下一页",
    skipToContent: "跳过导航，直接阅读正文",
    openMenu: "展开导航菜单",
    closeMenu: "收起导航菜单",
    themeLight: "切换到浅色外观",
    themeDark: "切换到深色外观",
    themeToggle: "切换浅色或深色外观",
    rssFeed: "内容订阅",
    sitemap: "站点地图",
  },
  search: {
    title: "全站搜索",
    openButton: "搜索站内内容",
    placeholder: "输入页面标题、摘要或标签关键词",
    searching: "正在查找相关内容...",
    emptyPrompt: "输入关键词，快速定位站内页面与文章",
    noResultsTitle: "没有找到匹配的内容",
    noResultsHint: "可以换个更简短的关键词，或点击下方标签浏览全部页面。",
    clearInput: "清空搜索词",
    closeModal: "关闭搜索窗口",
    shortcutHint: "按回车键打开，按取消键关闭",
    failedNotice: "搜索暂时没有响应，请稍后重试。",
  },
  lightbox: {
    dialogLabel: "大图预览",
    zoomHint: "点击查看大图",
    close: "关闭预览",
    previous: "上一张图片",
    next: "下一张图片",
    openOriginal: "查看原图",
    loadFailed: "图片加载失败，请稍后刷新重试",
  },
  toc: {
    title: "本页目录",
    expand: "展开目录",
    collapse: "收起目录",
    readingProgress: "当前阅读进度",
    backToTop: "返回顶部",
  },
  stats: {
    totalViews: "累计访问",
    todayViews: "今日访问",
    updatedAt: "最近更新",
    publishedAt: "发布时间",
    readingTimeLabel: "阅读时长",
    wordCountLabel: "全文字数",
  },
  passwordGate: {
    badge: "受保护内容",
    title: "该页面需要访问密码",
    description: "请输入站点管理员提供的访问密码，验证通过后即可查看完整内容。",
    passwordLabel: "访问密码",
    passwordPlaceholder: "请输入访问密码",
    submitButton: "验证并查看",
    submittingButton: "正在验证...",
    invalidPassword: "访问密码不正确，请核对大小写后重新输入。",
    backHomeAction: "返回网站首页",
  },
  pagination: {
    navLabel: "分页导航",
    first: "首页",
    previous: "上一页",
    next: "下一页",
    last: "末页",
  },
  filters: {
    all: "全部内容",
    filterByTag: "按标签筛选",
    sortLabel: "排序方式",
    sortNewest: "最新发布",
    sortUpdated: "最近更新",
    clearFilters: "清空筛选",
    activeFilterLabel: "当前筛选",
  },
  emptyStates: {
    noPagesTitle: "这里暂时还没有内容",
    noPagesHint: "站点正在整理中，你可以先返回首页浏览其他栏目。",
    noTagPagesTitle: "该标签下暂无已发布页面",
    noTagPagesHint: "你可以查看其他标签，或返回首页继续浏览。",
    noFeedItemsTitle: "当前筛选条件下没有内容",
    noFeedItemsHint: "试试切换到“全部内容”查看所有更新。",
    goHomeAction: "去首页看看",
  },
  codeBlock: {
    copy: "复制代码",
    copied: "已复制",
    copyFailed: "复制未成功，请手动选中复制",
  },
  a11y: {
    primaryNav: "主导航",
    mobileNav: "移动端导航菜单",
    footerNav: "页脚导航",
    breadcrumbNav: "当前位置",
    searchDialog: "全站搜索窗口",
    lightboxDialog: "图片放大预览窗口",
    tocNav: "页面章节目录",
    backToTopButton: "返回页面顶部",
    externalLinkHint: "将在新标签页打开",
    loadingStatus: "正在加载页面内容",
  },
} as const;

export function formatReadMinutes(minutes: number): string {
  const safe = Math.max(1, Math.round(Number.isFinite(minutes) ? minutes : 1));
  return `约 ${safe} 分钟读完`;
}

export function formatResultCount(count: number): string {
  const safe = Math.max(0, Math.floor(Number.isFinite(count) ? count : 0));
  return `共找到 ${safe} 条结果`;
}

export function formatPagePosition(current: number, total: number): string {
  const safeTotal = Math.max(1, Math.floor(Number.isFinite(total) ? total : 1));
  const safeCurrent = Math.min(safeTotal, Math.max(1, Math.floor(Number.isFinite(current) ? current : 1)));
  return `第 ${safeCurrent} / ${safeTotal} 页`;
}

export function formatImagePosition(current: number, total: number): string {
  const safeTotal = Math.max(1, Math.floor(Number.isFinite(total) ? total : 1));
  const safeCurrent = Math.min(safeTotal, Math.max(1, Math.floor(Number.isFinite(current) ? current : 1)));
  return `第 ${safeCurrent} 张，共 ${safeTotal} 张`;
}
