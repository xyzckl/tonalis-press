/**
 * Tonalis Press — Museum Section 6: Data Display, Sortable Table & Accessible SVG Charts
 * Connects directly to mountSortableTables and mountInteractiveCharts.
 * Uses pure Monet CSS tokens + SVG pattern/stroke differentiation for color-blind accessibility.
 */
import { renderIconSvg, type IconName } from "../icons";
import { escapeHtml } from "../validation";
import { getMuseumSectionMeta, renderMuseumSectionShell } from "./catalog";

interface StatCardDemo {
  readonly label: string;
  readonly value: string;
  readonly unit: string;
  readonly trendText: string;
  readonly trendIcon: IconName;
  readonly trendTone: "success" | "info" | "warning";
  readonly icon: IconName;
}

const STAT_CARDS: readonly StatCardDemo[] = [
  {
    label: "近 7 日页面浏览",
    value: "12,840",
    unit: "次",
    trendText: "较上周上升 14.2%",
    trendIcon: "trending_up",
    trendTone: "success",
    icon: "bar_chart",
  },
  {
    label: "平均阅读停留",
    value: "4 分 18 秒",
    unit: "",
    trendText: "较上周增加 26 秒",
    trendIcon: "trending_up",
    trendTone: "success",
    icon: "clock",
  },
  {
    label: "已发布内容",
    value: "38",
    unit: "篇",
    trendText: "另有 3 篇待审草稿",
    trendIcon: "info",
    trendTone: "info",
    icon: "file_text",
  },
  {
    label: "待优化提醒",
    value: "2",
    unit: "项",
    trendText: "需补充图片替代说明",
    trendIcon: "warning",
    trendTone: "warning",
    icon: "shield_check",
  },
] as const;

interface TableRowDemo {
  readonly title: string;
  readonly category: string;
  readonly views: number;
  readonly updatedAt: string;
  readonly statusKey: "active" | "done" | "attention" | "paused" | "error";
  readonly statusLabel: string;
  readonly statusIcon: IconName;
}

const TABLE_ROWS: readonly TableRowDemo[] = [
  {
    title: "配色与阅读清晰度说明",
    category: "外观设计",
    views: 3420,
    updatedAt: "2026-04-16",
    statusKey: "done",
    statusLabel: "已完成",
    statusIcon: "check_circle",
  },
  {
    title: "首页版式改版草稿",
    category: "页面结构",
    views: 890,
    updatedAt: "2026-04-18",
    statusKey: "active",
    statusLabel: "进行中",
    statusIcon: "hourglass",
  },
  {
    title: "壁纸背景对比度自查",
    category: "外观设计",
    views: 1560,
    updatedAt: "2026-04-14",
    statusKey: "attention",
    statusLabel: "需关注",
    statusIcon: "warning",
  },
  {
    title: "旧版归档下载页",
    category: "版本归档",
    views: 420,
    updatedAt: "2026-03-19",
    statusKey: "paused",
    statusLabel: "已停用",
    statusIcon: "ban",
  },
  {
    title: "外部图床资源同步任务",
    category: "媒体资源",
    views: 112,
    updatedAt: "2026-04-17",
    statusKey: "error",
    statusLabel: "错误",
    statusIcon: "error",
  },
  {
    title: "三步上线指南",
    category: "新手引导",
    views: 4850,
    updatedAt: "2026-04-11",
    statusKey: "done",
    statusLabel: "已完成",
    statusIcon: "check_circle",
  },
] as const;

interface BarMonthDatum {
  readonly month: string;
  readonly views: number;
  readonly visitors: number;
}

const BAR_CHART_DATA: readonly BarMonthDatum[] = [
  { month: "11月", views: 4200, visitors: 2150 },
  { month: "12月", views: 5400, visitors: 2860 },
  { month: "1月", views: 4900, visitors: 2620 },
  { month: "2月", views: 6700, visitors: 3580 },
  { month: "3月", views: 7800, visitors: 4120 },
  { month: "4月", views: 9200, visitors: 4960 },
] as const;

interface DonutSliceDatum {
  readonly series: string;
  readonly label: string;
  readonly count: number;
  readonly share: number;
  readonly colorVar: string;
  readonly dashPattern: string;
  readonly markerClass: string;
}

const DONUT_DATA: readonly DonutSliceDatum[] = [
  {
    series: "articles",
    label: "技术文章",
    count: 16,
    share: 42,
    colorVar: "var(--md-sys-color-primary)",
    dashPattern: "none",
    markerClass: "tp-legend-swatch--solid-primary",
  },
  {
    series: "showcase",
    label: "作品案例",
    count: 10,
    share: 26,
    colorVar: "var(--md-sys-color-tertiary)",
    dashPattern: "6 2",
    markerClass: "tp-legend-swatch--striped-tertiary",
  },
  {
    series: "changelog",
    label: "更新日志",
    count: 7,
    share: 19,
    colorVar: "var(--md-sys-color-secondary)",
    dashPattern: "2 2",
    markerClass: "tp-legend-swatch--dotted-secondary",
  },
  {
    series: "faq",
    label: "常见说明",
    count: 5,
    share: 13,
    colorVar: "var(--md-sys-color-outline)",
    dashPattern: "9 3 2 3",
    markerClass: "tp-legend-swatch--dashed-outline",
  },
] as const;

function renderBarChartSvg(): string {
  const maxVal = 10000;
  const chartHeight = 148;
  const baseY = 166;
  const groupWidth = 68;
  const startX = 46;

  const gridLines = [0, 2500, 5000, 7500, 10000]
    .map((tick) => {
      const y = baseY - (tick / maxVal) * chartHeight;
      return [
        `<line class="tp-chart-gridline" x1="38" y1="${y.toFixed(1)}" x2="454" y2="${y.toFixed(1)}" />`,
        `<text class="tp-chart-axis-label" x="32" y="${(y + 4).toFixed(1)}" text-anchor="end">${tick === 0 ? "0" : `${(tick / 1000).toFixed(1)}k`}</text>`,
      ].join("");
    })
    .join("");

  const bars = BAR_CHART_DATA.map((d, idx) => {
    const gx = startX + idx * groupWidth;
    const viewsH = (d.views / maxVal) * chartHeight;
    const visitorsH = (d.visitors / maxVal) * chartHeight;
    const viewsY = baseY - viewsH;
    const visitorsY = baseY - visitorsH;

    return [
      `<g class="tp-chart-bar-group">`,
      `<rect class="tp-chart-bar tp-chart-bar--primary" x="${gx}" y="${viewsY.toFixed(1)}" width="22" height="${viewsH.toFixed(1)}" rx="6" data-chart-point data-series="views" data-series-label="页面访问量" data-label="${escapeHtml(d.month)}" data-value="${d.views}" data-unit=" 次" />`,
      `<rect class="tp-chart-bar tp-chart-bar--tertiary" x="${gx + 26}" y="${visitorsY.toFixed(1)}" width="22" height="${visitorsH.toFixed(1)}" rx="6" fill="url(#tp-bar-hatch-tertiary)" data-chart-point data-series="visitors" data-series-label="独立访客数" data-label="${escapeHtml(d.month)}" data-value="${d.visitors}" data-unit=" 人" />`,
      `<text class="tp-chart-axis-label" x="${gx + 24}" y="${baseY + 18}" text-anchor="middle">${escapeHtml(d.month)}</text>`,
      `</g>`,
    ].join("");
  }).join("");

  return [
    `<svg class="tp-chart-svg" viewBox="0 0 468 196" role="img" aria-label="近六个月页面访问量与独立访客对比柱状图">`,
    `<defs>`,
    `<pattern id="tp-bar-hatch-tertiary" width="8" height="8" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">`,
    `<rect width="8" height="8" class="tp-pattern-bg-tertiary" />`,
    `<line x1="0" y1="0" x2="0" y2="8" class="tp-pattern-stroke-tertiary" stroke-width="2.4" />`,
    `</pattern>`,
    `</defs>`,
    gridLines,
    bars,
    `</svg>`,
  ].join("");
}

function renderDonutChartSvg(): string {
  const radius = 58;
  const cx = 86;
  const cy = 86;
  const circumference = 2 * Math.PI * radius;

  let offset = 0;
  let shareStart = 0;
  const segments = DONUT_DATA.map((slice) => {
    const segLen = (slice.share / 100) * circumference;
    const gap = 3;
    const visibleLen = Math.max(4, segLen - gap);
    const dashArray = `${visibleLen.toFixed(2)} ${(circumference - visibleLen).toFixed(2)}`;
    const dashOffset = -offset;
    offset += segLen;

    // Outer subtle indicator arc strictly scoped to this slice's angular span (zero 360° overlap)
    const outerRadius = 74;
    const anglePad = 0.035;
    const a0 = -Math.PI / 2 + (shareStart / 100) * Math.PI * 2 + anglePad;
    const a1 = -Math.PI / 2 + ((shareStart + slice.share) / 100) * Math.PI * 2 - anglePad;
    shareStart += slice.share;
    const x0 = cx + Math.cos(a0) * outerRadius;
    const y0 = cy + Math.sin(a0) * outerRadius;
    const x1 = cx + Math.cos(a1) * outerRadius;
    const y1 = cy + Math.sin(a1) * outerRadius;
    const largeArc = a1 - a0 > Math.PI ? 1 : 0;
    const arcD = `M ${x0.toFixed(2)} ${y0.toFixed(2)} A ${outerRadius} ${outerRadius} 0 ${largeArc} 1 ${x1.toFixed(2)} ${y1.toFixed(2)}`;

    return [
      `<g data-series="${escapeHtml(slice.series)}">`,
      `<circle class="tp-donut-segment" cx="${cx}" cy="${cy}" r="${radius}" fill="none" stroke="${slice.colorVar}" stroke-width="20" stroke-dasharray="${dashArray}" stroke-dashoffset="${dashOffset.toFixed(2)}" transform="rotate(-90 ${cx} ${cy})" data-chart-point data-series="${escapeHtml(slice.series)}" data-series-label="内容分类" data-label="${escapeHtml(slice.label)}" data-value="${slice.count}" data-unit=" 篇" data-share="${slice.share}%" />`,
      slice.dashPattern !== "none"
        ? `<path class="tp-donut-accent-ring" d="${arcD}" fill="none" stroke="${slice.colorVar}" stroke-width="2.5" stroke-dasharray="${slice.dashPattern}" stroke-linecap="round" opacity="0.78" pointer-events="none" />`
        : `<path class="tp-donut-accent-ring" d="${arcD}" fill="none" stroke="${slice.colorVar}" stroke-width="2.5" stroke-linecap="round" opacity="0.58" pointer-events="none" />`,
      `</g>`,
    ].join("");
  }).join("");

  return [
    `<svg class="tp-donut-svg" viewBox="0 0 172 172" role="img" aria-label="站点内容类型占比环形图">`,
    `<circle class="tp-donut-track" cx="${cx}" cy="${cy}" r="${radius}" fill="none" stroke-width="20" />`,
    segments,
    `<text class="tp-donut-center-num tp-mono" x="${cx}" y="${cy - 2}" text-anchor="middle">38</text>`,
    `<text class="tp-donut-center-label" x="${cx}" y="${cy + 16}" text-anchor="middle">已发布篇数</text>`,
    `</svg>`,
  ].join("");
}

export function renderDataDisplaySectionHtml(): string {
  const meta = getMuseumSectionMeta("museum-data");

  const statsHtml = STAT_CARDS.map(
    (card) => [
      `<article class="tp-stat-card">`,
      `<div class="tp-stat-card-top">`,
      `<span class="tp-stat-label">${escapeHtml(card.label)}</span>`,
      `<span class="tp-stat-icon" aria-hidden="true">${renderIconSvg(card.icon, 18)}</span>`,
      `</div>`,
      `<div class="tp-stat-value-row">`,
      `<strong class="tp-stat-value tp-mono">${escapeHtml(card.value)}</strong>`,
      card.unit ? `<span class="tp-stat-unit">${escapeHtml(card.unit)}</span>` : "",
      `</div>`,
      `<div class="tp-stat-trend tp-stat-trend--${card.trendTone}">`,
      `<span aria-hidden="true">${renderIconSvg(card.trendIcon, 14)}</span>`,
      `<span>${escapeHtml(card.trendText)}</span>`,
      `</div>`,
      `</article>`,
    ].join(""),
  ).join("");

  const tableRowsHtml = TABLE_ROWS.map(
    (row) => [
      `<tr class="tp-data-row" data-filter-text="${escapeHtml(`${row.title} ${row.category} ${row.statusLabel}`)}">`,
      `<td><strong>${escapeHtml(row.title)}</strong></td>`,
      `<td><span class="tp-chip tp-chip--surface">${escapeHtml(row.category)}</span></td>`,
      `<td class="tp-mono" data-sort-value="${row.views}">${row.views.toLocaleString("zh-CN")} 次</td>`,
      `<td class="tp-mono" data-sort-value="${escapeHtml(row.updatedAt)}">${escapeHtml(row.updatedAt)}</td>`,
      `<td data-sort-value="${escapeHtml(row.statusLabel)}"><span class="tp-status-tag tp-status-tag--${row.statusKey}">${renderIconSvg(row.statusIcon, 14)}<span>${escapeHtml(row.statusLabel)}</span></span></td>`,
      `</tr>`,
    ].join(""),
  ).join("");

  const donutLegendHtml = DONUT_DATA.map(
    (slice) => [
      `<button type="button" class="tp-chart-legend-btn" data-chart-legend-item data-series="${escapeHtml(slice.series)}" aria-pressed="true">`,
      `<span class="tp-legend-swatch ${slice.markerClass}" aria-hidden="true"></span>`,
      `<span class="tp-legend-text">${escapeHtml(slice.label)}</span>`,
      `<span class="tp-legend-num tp-mono">${slice.share}%</span>`,
      `</button>`,
    ].join(""),
  ).join("");

  const bodyHtml = [
    `<div class="tp-data-stack">`,

    // 1. Overview stat mini-cards
    `<div class="tp-stat-grid">${statsHtml}</div>`,

    // 2. Semantic Status Tag Group (always icon + text)
    `<div class="tp-card tp-tone--surface tp-museum-card">`,
    `<div class="tp-museum-card-head">`,
    `<h3 class="tp-card-title">状态标签组</h3>`,
    `<span class="tp-chip tp-chip--secondary">图标与文字同时标识</span>`,
    `</div>`,
    `<p class="tp-card-desc">五种常见业务状态全部配备独立图形符号与简明中文，确保色觉差异用户或黑白打印场景下也能一眼分辨。</p>`,
    `<div class="tp-status-tags-row" role="list" aria-label="五种常见状态标签">`,
    `<span class="tp-status-tag tp-status-tag--active" role="listitem">${renderIconSvg("hourglass", 14)}<span>进行中</span></span>`,
    `<span class="tp-status-tag tp-status-tag--done" role="listitem">${renderIconSvg("check_circle", 14)}<span>已完成</span></span>`,
    `<span class="tp-status-tag tp-status-tag--attention" role="listitem">${renderIconSvg("warning", 14)}<span>需关注</span></span>`,
    `<span class="tp-status-tag tp-status-tag--paused" role="listitem">${renderIconSvg("ban", 14)}<span>已停用</span></span>`,
    `<span class="tp-status-tag tp-status-tag--error" role="listitem">${renderIconSvg("error", 14)}<span>错误</span></span>`,
    `</div>`,
    `</div>`,

    // 3. Sortable & Filterable Data Table
    `<div class="tp-card tp-tone--surface tp-museum-card" data-sortable-table>`,
    `<div class="tp-museum-card-head">`,
    `<h3 class="tp-card-title">可排序可筛选数据表</h3>`,
    `<span class="tp-live-readout tp-mono" data-table-status aria-live="polite">共 6 条记录</span>`,
    `</div>`,
    `<div class="tp-table-toolbar">`,
    `<div class="tp-search-box tp-search-box--compact">`,
    `<span class="tp-search-box-icon" aria-hidden="true">${renderIconSvg("search", 16)}</span>`,
    `<input type="search" class="tp-search-box-input" data-table-filter placeholder="按标题、分类或状态筛选表格记录…" aria-label="筛选数据表记录" />`,
    `</div>`,
    `<span class="tp-museum-hint">点击任意表头可按升序或降序排列</span>`,
    `</div>`,
    `<div class="tp-table-container">`,
    `<table class="tp-table tp-sortable-table">`,
    `<thead>`,
    `<tr>`,
    `<th scope="col" data-sort-key="title" data-sort-type="text" aria-sort="none"><button type="button" class="tp-sort-btn" data-sort-btn><span>页面名称</span><span class="tp-sort-indicator" data-sort-indicator aria-hidden="true">${renderIconSvg("sort", 14)}</span></button></th>`,
    `<th scope="col" data-sort-key="category" data-sort-type="text" aria-sort="none"><button type="button" class="tp-sort-btn" data-sort-btn><span>所属栏目</span><span class="tp-sort-indicator" data-sort-indicator aria-hidden="true">${renderIconSvg("sort", 14)}</span></button></th>`,
    `<th scope="col" data-sort-key="views" data-sort-type="number" aria-sort="none"><button type="button" class="tp-sort-btn" data-sort-btn><span>近 30 日访问</span><span class="tp-sort-indicator" data-sort-indicator aria-hidden="true">${renderIconSvg("sort", 14)}</span></button></th>`,
    `<th scope="col" data-sort-key="updated" data-sort-type="date" aria-sort="none"><button type="button" class="tp-sort-btn" data-sort-btn><span>最近更新</span><span class="tp-sort-indicator" data-sort-indicator aria-hidden="true">${renderIconSvg("sort", 14)}</span></button></th>`,
    `<th scope="col" data-sort-key="status" data-sort-type="text" aria-sort="none"><button type="button" class="tp-sort-btn" data-sort-btn><span>当前状态</span><span class="tp-sort-indicator" data-sort-indicator aria-hidden="true">${renderIconSvg("sort", 14)}</span></button></th>`,
    `</tr>`,
    `</thead>`,
    `<tbody>`,
    tableRowsHtml,
    `<tr class="tp-table-empty-row" data-table-empty hidden><td colspan="5">没有找到匹配的记录，请尝试清空或调整筛选关键词。</td></tr>`,
    `</tbody>`,
    `</table>`,
    `</div>`,
    `</div>`,

    // 4. Lightweight Interactive Accessible Charts (Bar + Donut)
    `<div class="tp-museum-grid tp-museum-grid--2">`,

    // Bar Chart
    `<div class="tp-card tp-tone--surface tp-museum-card" data-tp-chart>`,
    `<div class="tp-museum-card-head">`,
    `<h3 class="tp-card-title">访问趋势柱状图</h3>`,
    `<span class="tp-chip tp-chip--secondary">点击图例隐藏或显示</span>`,
    `</div>`,
    `<p class="tp-card-desc">实色柱与斜纹柱区分两个系列；鼠标移入、点击或使用键盘方向键可逐月播报详细数值。</p>`,
    `<div class="tp-chart-legend" role="group" aria-label="柱状图系列开关">`,
    `<button type="button" class="tp-chart-legend-btn" data-chart-legend-item data-series="views" aria-pressed="true"><span class="tp-legend-swatch tp-legend-swatch--solid-primary" aria-hidden="true"></span><span>页面访问量</span></button>`,
    `<button type="button" class="tp-chart-legend-btn" data-chart-legend-item data-series="visitors" aria-pressed="true"><span class="tp-legend-swatch tp-legend-swatch--striped-tertiary" aria-hidden="true"></span><span>独立访客数</span></button>`,
    `</div>`,
    `<div class="tp-chart-stage">${renderBarChartSvg()}</div>`,
    `<p class="tp-chart-readout" data-chart-readout aria-live="polite">悬停、点击或按左右方向键查看每月访问量与访客数</p>`,
    `</div>`,

    // Donut Chart
    `<div class="tp-card tp-tone--surface tp-museum-card" data-tp-chart>`,
    `<div class="tp-museum-card-head">`,
    `<h3 class="tp-card-title">内容类型占比环形图</h3>`,
    `<span class="tp-chip tp-chip--secondary">外圈线型辅助区分</span>`,
    `</div>`,
    `<p class="tp-card-desc">每个扇区配有不同外圈虚实线样式，并支持点击图例开关系列或使用键盘切换查看占比。</p>`,
    `<div class="tp-donut-layout">`,
    `<div class="tp-donut-stage">${renderDonutChartSvg()}</div>`,
    `<div class="tp-donut-legend" role="group" aria-label="内容类型图例开关">${donutLegendHtml}</div>`,
    `</div>`,
    `<p class="tp-chart-readout" data-chart-readout aria-live="polite">点击扇区或图例查看各内容类型篇数与占比</p>`,
    `</div>`,

    `</div>`,
    `</div>`,
  ].join("");

  return renderMuseumSectionShell(meta, bodyHtml, [
    "数据表排序内置中文自然排序与数字、日期自动识别，并同步更新表头无障碍排序状态。",
    "两款矢量图表完全由主题动态变量驱动，并结合斜纹图案、虚线外环与键盘读数栏保障色觉友好与无障碍访问。",
  ]);
}
