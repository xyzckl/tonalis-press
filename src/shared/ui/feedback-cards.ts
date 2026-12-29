/**
 * Tonalis Press — Unified Material Design 3 SSR Feedback, Empty & Error State Cards
 * Renders cohesive, accessible HTML5 state cards across error pages (403/404/410/500),
 * network outages, empty searches/lists, hidden/locked content, and maintenance windows.
 *
 * Security & UX guarantees:
 * - Every dynamic string is HTML-escaped; every URL is sanitized via `sanitizeUrl`.
 * - Zero inline scripts or event attributes (strict CSP compliant).
 * - Always pairs semantic SVG icons + plain-Chinese explanation + concrete recovery actions.
 */
import { isIconName, renderIconSvg, type IconName } from "../icons";
import { EXPRESSIVE_SHAPES, getNeighborShape, getShapePath } from "../shapes";
import type { ContainerTone, ExpressiveShape } from "../types";
import { escapeHtml, sanitizeUrl } from "../validation";

export type FeedbackStatePresetKey =
  | "403"
  | "404"
  | "410"
  | "500"
  | "network_error"
  | "empty_search"
  | "empty_list"
  | "hidden_or_locked"
  | "maintenance";

export type FeedbackStateActionStyle = "filled" | "tonal" | "outlined" | "text";
export type FeedbackStateActionKind = "link" | "retry" | "back" | "clear";

export interface FeedbackStateAction {
  label: string;
  href?: string;
  style?: FeedbackStateActionStyle;
  iconName?: IconName;
  external?: boolean;
  actionKind?: FeedbackStateActionKind;
}

export interface UnifiedStateCardConfig {
  preset?: FeedbackStatePresetKey;
  id?: string;
  badge?: string;
  statusCode?: number;
  title?: string;
  description?: string;
  hint?: string;
  iconName?: IconName;
  iconShape?: ExpressiveShape;
  tone?: ContainerTone;
  width?: "narrow" | "standard" | "wide";
  compact?: boolean;
  wrapSection?: boolean;
  role?: "status" | "alert";
  actions?: readonly FeedbackStateAction[];
}

export interface ResolvedStateCardPreset {
  preset: FeedbackStatePresetKey;
  badge: string;
  statusCode?: number;
  title: string;
  description: string;
  hint: string;
  iconName: IconName;
  iconShape: ExpressiveShape;
  tone: ContainerTone;
  width: "narrow" | "standard" | "wide";
  compact: boolean;
  role: "status" | "alert";
  actions: readonly FeedbackStateAction[];
}

const VALID_TONES: ReadonlySet<ContainerTone> = new Set([
  "surface",
  "primary",
  "secondary",
  "tertiary",
  "error",
]);

const VALID_SHAPES: ReadonlySet<ExpressiveShape> = new Set(EXPRESSIVE_SHAPES);

const VALID_WIDTHS: ReadonlySet<"narrow" | "standard" | "wide"> = new Set([
  "narrow",
  "standard",
  "wide",
]);

export const FEEDBACK_STATE_PRESETS: Record<FeedbackStatePresetKey, ResolvedStateCardPreset> = {
  "403": {
    preset: "403",
    badge: "访问受限",
    statusCode: 403,
    title: "暂时无法访问这个页面",
    description: "当前身份未获得浏览权限，或该页面已启用访问范围限制。",
    hint: "如果你是站点管理员，可以先完成后台登录再查看；普通访客请返回首页浏览公开内容。",
    iconName: "shield_alert",
    iconShape: "rounded-diamond",
    tone: "error",
    width: "narrow",
    compact: false,
    role: "alert",
    actions: [
      { label: "返回首页", href: "/", style: "filled", iconName: "home" },
      { label: "管理员登录", href: "/admin", style: "tonal", iconName: "key" },
    ],
  },
  "404": {
    preset: "404",
    badge: "未找到内容",
    statusCode: 404,
    title: "你要查看的页面暂时找不到了",
    description: "链接可能存在拼写误差，或者这篇内容已经被更改路径、设为私密或移除。",
    hint: "可以先返回首页通过导航进入，或浏览其他已公开发布的栏目。",
    iconName: "compass",
    iconShape: "soft-burst",
    tone: "tertiary",
    width: "narrow",
    compact: false,
    role: "alert",
    actions: [
      { label: "返回首页", href: "/", style: "filled", iconName: "home" },
      { label: "浏览其他内容", href: "/tags", style: "tonal", iconName: "compass" },
    ],
  },
  "410": {
    preset: "410",
    badge: "内容已下线",
    statusCode: 410,
    title: "这篇内容已经永久下线",
    description: "站点管理员已归档或移除了该页面，此地址不再对外提供访问。",
    hint: "建议返回首页查看最新发布的替代内容，或按标签浏览同主题文章。",
    iconName: "archive",
    iconShape: "arch",
    tone: "secondary",
    width: "narrow",
    compact: false,
    role: "alert",
    actions: [
      { label: "返回首页", href: "/", style: "filled", iconName: "home" },
      { label: "浏览其他内容", href: "/tags", style: "tonal", iconName: "book" },
    ],
  },
  "500": {
    preset: "500",
    badge: "服务暂时波动",
    statusCode: 500,
    title: "加载页面时遇到了临时故障",
    description: "网站服务在处理本次请求时意外中断，并非你的输入或操作有误。",
    hint: "请稍等片刻后点击重试；如果刷新后仍未恢复，可先返回首页浏览其他页面。",
    iconName: "server",
    iconShape: "cookie-8",
    tone: "error",
    width: "narrow",
    compact: false,
    role: "alert",
    actions: [
      { label: "重试", actionKind: "retry", style: "filled", iconName: "refresh" },
      { label: "返回首页", href: "/", style: "tonal", iconName: "home" },
    ],
  },
  network_error: {
    preset: "network_error",
    badge: "网络连接中断",
    title: "暂时无法连接到网站服务",
    description: "当前网络可能出现短暂波动、设备处于离线状态，或请求被网络策略拦截。",
    hint: "请确认网络连接正常后点击重试，稍等几秒通常即可恢复加载。",
    iconName: "refresh",
    iconShape: "cookie-8",
    tone: "error",
    width: "narrow",
    compact: false,
    role: "alert",
    actions: [
      { label: "重试", actionKind: "retry", style: "filled", iconName: "refresh" },
      { label: "返回首页", href: "/", style: "outlined", iconName: "home" },
    ],
  },
  empty_search: {
    preset: "empty_search",
    badge: "搜索结果为空",
    title: "没有找到与关键词匹配的内容",
    description: "站内公开页面与标签中暂未收录包含该词条的内容。",
    hint: "可以缩短关键词、换用更常见的词汇再试，或者直接浏览其他公开内容。",
    iconName: "search",
    iconShape: "pill",
    tone: "surface",
    width: "standard",
    compact: true,
    role: "status",
    actions: [
      { label: "浏览其他内容", href: "/tags", style: "tonal", iconName: "tag" },
      { label: "返回首页", href: "/", style: "outlined", iconName: "home" },
    ],
  },
  empty_list: {
    preset: "empty_list",
    badge: "暂无内容",
    title: "这里暂时还没有公开内容",
    description: "当前栏目还没有已发布的页面，或筛选条件范围较窄导致暂无可展示条目。",
    hint: "你可以稍后再回来查看，或先返回首页浏览其他已发布栏目。",
    iconName: "folder_open",
    iconShape: "squircle",
    tone: "surface",
    width: "standard",
    compact: true,
    role: "status",
    actions: [
      { label: "返回首页", href: "/", style: "filled", iconName: "home" },
      { label: "浏览其他内容", href: "/tags", style: "tonal", iconName: "compass" },
    ],
  },
  hidden_or_locked: {
    preset: "hidden_or_locked",
    badge: "未公开或已加密",
    title: "此内容目前处于隐藏或受保护状态",
    description: "该页面暂未对外公开发布，或需要通过授权口令验证后才能阅读完整正文。",
    hint: "如果你已获知访问口令，请从授权入口进入；否则可以先浏览站点其他公开内容。",
    iconName: "lock",
    iconShape: "cookie-8",
    tone: "tertiary",
    width: "narrow",
    compact: false,
    role: "status",
    actions: [
      { label: "返回首页", href: "/", style: "filled", iconName: "home" },
      { label: "浏览其他内容", href: "/tags", style: "tonal", iconName: "book" },
    ],
  },
  maintenance: {
    preset: "maintenance",
    badge: "站点维护中",
    title: "站点正在进行例行升级与维护",
    description: "为了提供更稳定流畅的浏览体验，当前页面暂时暂停访问，预计很快恢复。",
    hint: "请稍候片刻后点击重试刷新，或返回首页查看最新维护公告。",
    iconName: "hourglass",
    iconShape: "cookie-12",
    tone: "secondary",
    width: "narrow",
    compact: false,
    role: "status",
    actions: [
      { label: "重试", actionKind: "retry", style: "filled", iconName: "refresh" },
      { label: "返回首页", href: "/", style: "tonal", iconName: "home" },
    ],
  },
};

export const FEEDBACK_STATE_PRESET_KEYS: readonly FeedbackStatePresetKey[] = [
  "403",
  "404",
  "410",
  "500",
  "network_error",
  "empty_search",
  "empty_list",
  "hidden_or_locked",
  "maintenance",
] as const;

export function getFeedbackStatePreset(preset: FeedbackStatePresetKey): ResolvedStateCardPreset {
  const base = FEEDBACK_STATE_PRESETS[preset];
  return {
    ...base,
    actions: base.actions.map((action) => ({ ...action })),
  };
}

function resolveTone(tone: ContainerTone | undefined, fallback: ContainerTone): ContainerTone {
  return tone && VALID_TONES.has(tone) ? tone : fallback;
}

function resolveShape(shape: ExpressiveShape | undefined, fallback: ExpressiveShape): ExpressiveShape {
  return shape && VALID_SHAPES.has(shape) ? shape : fallback;
}

function resolveWidth(
  width: "narrow" | "standard" | "wide" | undefined,
  fallback: "narrow" | "standard" | "wide",
): "narrow" | "standard" | "wide" {
  return width && VALID_WIDTHS.has(width) ? width : fallback;
}

function resolveIconName(name: IconName | undefined, fallback: IconName): IconName {
  return name && isIconName(name) ? name : fallback;
}

function resolveBadgeChipClass(tone: ContainerTone): string {
  switch (tone) {
    case "error":
      return "tp-chip--error";
    case "primary":
      return "tp-chip--surface";
    case "tertiary":
      return "tp-chip--surface";
    case "secondary":
      return "tp-chip--surface";
    default:
      return "tp-chip--secondary";
  }
}

function renderStateAction(action: FeedbackStateAction, compact: boolean): string {
  const label = (action.label ?? "").trim();
  if (!label) return "";

  const style: FeedbackStateActionStyle =
    action.style === "tonal" || action.style === "outlined" || action.style === "text"
      ? action.style
      : "filled";
  const sizeClass = compact ? "tp-btn--sm" : "";
  const iconSize = compact ? 15 : 17;
  const cls = ["tp-btn", `tp-btn--${style}`, sizeClass, "tp-press-morph", "tp-ripple-host"]
    .filter(Boolean)
    .join(" ");

  const leadingIcon =
    action.iconName && isIconName(action.iconName)
      ? renderIconSvg(action.iconName, iconSize, "tp-btn-icon")
      : "";

  const kind: FeedbackStateActionKind = action.actionKind ?? (action.href ? "link" : "retry");
  const rawHref = (action.href ?? "").trim();
  const safeHref = rawHref ? sanitizeUrl(rawHref, true) : "";

  if (safeHref) {
    const isExternal = Boolean(action.external || /^https?:\/\//i.test(safeHref));
    const relAttr = isExternal ? ' target="_blank" rel="noopener noreferrer"' : "";
    const trailingIcon = isExternal ? renderIconSvg("open_in_new", iconSize - 1, "tp-btn-icon") : "";
    return `<a class="${cls}" data-haptic="tap" data-state-action="${kind}" href="${escapeHtml(safeHref)}"${relAttr}>${leadingIcon}<span>${escapeHtml(label)}</span>${trailingIcon}</a>`;
  }

  if (kind === "retry") {
    return `<a class="${cls}" data-haptic="tap" data-state-action="retry" href="">${leadingIcon}<span>${escapeHtml(label)}</span></a>`;
  }

  return `<button type="button" class="${cls}" data-haptic="tap" data-state-action="${kind}">${leadingIcon}<span>${escapeHtml(label)}</span></button>`;
}

/**
 * Renders a unified Material Design 3 Expressive HTML5 feedback / empty / error / permission card.
 * Never outputs raw error codes alone — always includes a semantic SVG icon, plain-Chinese explanation,
 * helpful recovery guidance, and concrete recovery actions.
 */
export function renderUnifiedStateCard(config: UnifiedStateCardConfig): string {
  const basePreset = config.preset ? FEEDBACK_STATE_PRESETS[config.preset] : undefined;

  const tone = resolveTone(config.tone, basePreset?.tone ?? "surface");
  const shape = resolveShape(config.iconShape, basePreset?.iconShape ?? "cookie-8");
  const width = resolveWidth(config.width, basePreset?.width ?? "narrow");
  const compact = config.compact ?? basePreset?.compact ?? false;
  const wrapSection = config.wrapSection ?? !compact;
  const role = config.role ?? basePreset?.role ?? (tone === "error" ? "alert" : "status");
  const iconName = resolveIconName(config.iconName, basePreset?.iconName ?? "info");

  const badgeText = (config.badge ?? basePreset?.badge ?? "状态提示").trim();
  const statusCode =
    typeof config.statusCode === "number" && Number.isInteger(config.statusCode) && config.statusCode >= 100
      ? config.statusCode
      : basePreset?.statusCode;

  const title = (config.title ?? basePreset?.title ?? "当前暂时无法展示内容").trim();
  const description = (
    config.description ??
    basePreset?.description ??
    "请核对访问地址或稍后重新尝试。"
  ).trim();
  const hint = (config.hint ?? basePreset?.hint ?? "").trim();

  const rawActions =
    config.actions !== undefined
      ? config.actions
      : (basePreset?.actions ?? [{ label: "返回首页", href: "/", style: "filled", iconName: "home" }]);

  let actionsHtml = rawActions
    .map((act) => renderStateAction(act, compact))
    .filter(Boolean)
    .join("");

  if (!actionsHtml) {
    actionsHtml = renderStateAction(
      { label: "返回首页", href: "/", style: "filled", iconName: "home" },
      compact,
    );
  }

  const neighbor = getNeighborShape(shape);
  const pathD = getShapePath(shape);
  const watermarkD = getShapePath(neighbor);
  const chipClass = resolveBadgeChipClass(tone);
  const safeDomId = (config.id ?? "").replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 64);
  const idAttr = safeDomId ? ` id="${escapeHtml(safeDomId)}"` : "";
  const presetAttr = config.preset ? ` data-state-preset="${escapeHtml(config.preset)}"` : "";

  const visualBadge = compact
    ? [
        `<div class="tp-icon-tray" data-icon-tray data-poly-shape="${shape}" data-morph-target="${neighbor}" aria-hidden="true">`,
        `<svg class="tp-poly-svg tp-icon-tray-bg" viewBox="0 0 100 100" aria-hidden="true" focusable="false" data-poly-shape="${shape}" data-morph-target="${neighbor}"><path class="tp-poly-path" d="${pathD}" /></svg>`,
        `<div class="tp-icon-tray-fg">${renderIconSvg(iconName, 24, "tp-icon-tray-svg")}</div>`,
        `</div>`,
      ].join("")
    : [
        `<div class="tp-hero-avatar-wrap" data-hero-polygon-host data-poly-shape="${shape}" data-morph-target="${neighbor}" aria-hidden="true">`,
        `<svg class="tp-poly-svg tp-hero-poly-bg" viewBox="0 0 100 100" aria-hidden="true" focusable="false" data-poly-shape="${shape}" data-morph-target="${neighbor}" data-ambient-rotate="true"><path class="tp-poly-path" d="${pathD}" /></svg>`,
        `<div class="tp-hero-avatar-foreground"><span class="tp-hero-avatar-text">${renderIconSvg(iconName, 38, "tp-state-card-svg")}</span></div>`,
        `</div>`,
      ].join("");

  const badgeRowParts = [
    badgeText ? `<span class="tp-chip ${chipClass}">${renderIconSvg(iconName, 14)}<span>${escapeHtml(badgeText)}</span></span>` : "",
    statusCode ? `<span class="tp-chip tp-chip--surface tp-mono" aria-label="状态编号 ${statusCode}">编号 ${statusCode}</span>` : "",
  ].filter(Boolean);

  const badgeRowHtml =
    badgeRowParts.length > 0
      ? `<div class="tp-hero-actions" style="margin-top:0;gap:8px">${badgeRowParts.join("")}</div>`
      : "";

  const titleHtml = compact
    ? `<h2 class="tp-card-title">${escapeHtml(title)}</h2>`
    : `<h1 class="tp-display-title">${escapeHtml(title)}</h1>`;

  const descHtml = compact
    ? `<p class="tp-card-desc">${escapeHtml(description)}</p>`
    : `<p class="tp-hero-subtitle">${escapeHtml(description)}</p>`;

  const hintHtml = hint ? `<p class="tp-hero-desc">${escapeHtml(hint)}</p>` : "";

  const cardClasses = [
    "tp-card",
    compact ? "" : "tp-card--hero",
    `tp-tone--${tone}`,
    "tp-glass-surface",
    "tp-state-card",
    compact ? "tp-state-card--compact" : "",
  ]
    .filter(Boolean)
    .join(" ");

  const cardHtml = [
    `<div class="${cardClasses}" role="${role}" data-state-card${presetAttr} data-stagger-item${!wrapSection ? idAttr : ""}>`,
    compact
      ? ""
      : `<svg class="tp-hero-watermark" viewBox="0 0 100 100" aria-hidden="true" focusable="false"><path d="${watermarkD}" /></svg>`,
    `<div class="tp-hero-layout">`,
    visualBadge,
    `<div class="tp-hero-content">`,
    badgeRowHtml,
    titleHtml,
    descHtml,
    hintHtml,
    `<div class="tp-hero-actions">${actionsHtml}</div>`,
    `</div>`,
    `</div>`,
    `</div>`,
  ].join("");

  if (!wrapSection) {
    return cardHtml;
  }

  return `<section${idAttr} class="tp-section tp-section--${width}" data-state-section${presetAttr}>${cardHtml}</section>`;
}

/**
 * Convenience helper to render any named preset with optional plain-Chinese overrides.
 */
export function renderFeedbackStatePreset(
  preset: FeedbackStatePresetKey,
  overrides: Omit<UnifiedStateCardConfig, "preset"> = {},
): string {
  return renderUnifiedStateCard({ ...overrides, preset });
}
