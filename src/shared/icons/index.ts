/**
 * Tonalis Press — Categorized Material Symbols Rounded SVG Icon Registry
 * Zero-CDN, 24x24 optical-grid vector icons shared across Edge SSR and React 19 Admin SPA.
 */

import { escapeHtml } from "../validation";
import { DATA_ICONS, type DataIconName } from "./data";
import { EDITING_ICONS, type EditingIconName } from "./editing";
import { FILES_ICONS, type FilesIconName } from "./files";
import { MEDIA_ICONS, type MediaIconName } from "./media";
import { NAVIGATION_ICONS, type NavigationIconName } from "./navigation";
import { SECURITY_ICONS, type SecurityIconName } from "./security";
import { SOCIAL_ICONS, type SocialIconName } from "./social";
import { STATUS_ICONS, type StatusIconName } from "./status";
import type {
  IconCategory,
  IconCategoryMeta,
  IconDefinition,
  IconMotionHint,
  RenderIconOptions,
} from "./types";

export type {
  IconCategory,
  IconCategoryMeta,
  IconDefinition,
  IconMotionHint,
  RenderIconOptions,
} from "./types";
export {
  DATA_ICONS,
  EDITING_ICONS,
  FILES_ICONS,
  MEDIA_ICONS,
  NAVIGATION_ICONS,
  SECURITY_ICONS,
  SOCIAL_ICONS,
  STATUS_ICONS,
};
export type {
  DataIconName,
  EditingIconName,
  FilesIconName,
  MediaIconName,
  NavigationIconName,
  SecurityIconName,
  SocialIconName,
  StatusIconName,
};

export type StandardIconName =
  | NavigationIconName
  | FilesIconName
  | EditingIconName
  | MediaIconName
  | StatusIconName
  | SecurityIconName
  | SocialIconName
  | DataIconName;

export type IconName = StandardIconName | "menu_morph";

const MENU_MORPH_INNER_MARKUP =
  '<line class="tp-menu-bar tp-menu-bar--top" x1="4.5" y1="7" x2="19.5" y2="7" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"/>' +
  '<line class="tp-menu-bar tp-menu-bar--mid" x1="4.5" y1="12" x2="19.5" y2="12" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"/>' +
  '<line class="tp-menu-bar tp-menu-bar--bot" x1="4.5" y1="17" x2="19.5" y2="17" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"/>';

export const ICON_CATEGORIES: readonly IconCategoryMeta[] = [
  {
    id: "navigation",
    label: "导航",
    description: "页面跳转、返回、展开收起与筛选排序",
    previewIcon: "compass",
  },
  {
    id: "files",
    label: "文件",
    description: "文档、文件夹、云端备份、上传下载与链接",
    previewIcon: "folder",
  },
  {
    id: "editing",
    label: "编辑",
    description: "文本排版、增删修改、拖拽排序与参数调节",
    previewIcon: "edit",
  },
  {
    id: "media",
    label: "媒体",
    description: "图片、音视频播放、设备预览与主题配色",
    previewIcon: "palette",
  },
  {
    id: "status",
    label: "状态",
    description: "提示反馈、消息提醒、时间记录与加载状态",
    previewIcon: "check_circle",
  },
  {
    id: "security",
    label: "安全",
    description: "权限锁、防护盾牌、身份验证与访问规则",
    previewIcon: "shield",
  },
  {
    id: "social",
    label: "社交",
    description: "公开网站、订阅、分享联系与社群发布",
    previewIcon: "globe",
  },
  {
    id: "data",
    label: "数据",
    description: "统计图表、仪表指标、页面版式与代码工具",
    previewIcon: "chart",
  },
] as const;

const ICONS_BY_CATEGORY_MAP: Record<IconCategory, readonly IconDefinition<StandardIconName>[]> = {
  navigation: NAVIGATION_ICONS,
  files: FILES_ICONS,
  editing: EDITING_ICONS,
  media: MEDIA_ICONS,
  status: STATUS_ICONS,
  security: SECURITY_ICONS,
  social: SOCIAL_ICONS,
  data: DATA_ICONS,
};

export const ICON_LIST: readonly IconDefinition<StandardIconName>[] = [
  ...NAVIGATION_ICONS,
  ...FILES_ICONS,
  ...EDITING_ICONS,
  ...MEDIA_ICONS,
  ...STATUS_ICONS,
  ...SECURITY_ICONS,
  ...SOCIAL_ICONS,
  ...DATA_ICONS,
];

function buildRegistry(): Record<StandardIconName, IconDefinition<StandardIconName>> {
  const registry = {} as Record<StandardIconName, IconDefinition<StandardIconName>>;
  for (const def of ICON_LIST) {
    registry[def.name] = def;
  }
  return registry;
}

export const ICON_REGISTRY: Record<StandardIconName, IconDefinition<StandardIconName>> =
  buildRegistry();

export const PICKABLE_ICON_NAMES: Array<Exclude<IconName, "menu_morph">> = ICON_LIST.map(
  (def) => def.name,
);

export function isStandardIconName(name: string): name is StandardIconName {
  return Object.prototype.hasOwnProperty.call(ICON_REGISTRY, name);
}

export function isIconName(name: string): name is IconName {
  return name === "menu_morph" || isStandardIconName(name);
}

export function getIconDefinition(name: string): IconDefinition<StandardIconName> | undefined {
  if (!Object.prototype.hasOwnProperty.call(ICON_REGISTRY, name)) {
    return undefined;
  }
  return ICON_REGISTRY[name as StandardIconName];
}

export function getIconsByCategory(
  category: IconCategory,
): readonly IconDefinition<StandardIconName>[] {
  return ICONS_BY_CATEGORY_MAP[category];
}

export function searchIcons(
  query: string,
  category?: IconCategory | "all",
): IconDefinition<StandardIconName>[] {
  const pool =
    category && category !== "all" ? ICONS_BY_CATEGORY_MAP[category] : ICON_LIST;
  const normalized = query.trim().toLowerCase();
  if (!normalized) {
    return [...pool];
  }

  const tokens = normalized.split(/\s+/).filter(Boolean);
  const scored: Array<{ def: IconDefinition<StandardIconName>; score: number }> = [];

  for (const def of pool) {
    const nameLower = def.name.toLowerCase();
    const labelLower = def.label.toLowerCase();
    const keywordsLower = def.keywords.map((kw) => kw.toLowerCase());

    let matchedAll = true;
    let score = 0;

    for (const token of tokens) {
      if (nameLower === token || labelLower === token) {
        score += 100;
      } else if (nameLower.startsWith(token) || labelLower.startsWith(token)) {
        score += 60;
      } else if (nameLower.includes(token) || labelLower.includes(token)) {
        score += 40;
      } else if (keywordsLower.some((kw) => kw === token)) {
        score += 35;
      } else if (keywordsLower.some((kw) => kw.startsWith(token))) {
        score += 20;
      } else if (keywordsLower.some((kw) => kw.includes(token))) {
        score += 10;
      } else {
        matchedAll = false;
        break;
      }
    }

    if (matchedAll) {
      scored.push({ def, score });
    }
  }

  scored.sort((a, b) => b.score - a.score || a.def.label.localeCompare(b.def.label, "zh-CN"));
  return scored.map((entry) => entry.def);
}

export function getIconInnerMarkup(name: Exclude<IconName, "menu_morph">): string {
  return ICON_REGISTRY[name]?.svg ?? ICON_REGISTRY.info.svg;
}

function normalizeIconSize(size: number | undefined): number {
  if (typeof size !== "number" || !Number.isFinite(size) || size <= 0) {
    return 20;
  }
  return Math.round(size);
}

/**
 * Renders a Material Symbols Rounded SVG icon string with explicit accessibility semantics.
 * Defaults to decorative (`aria-hidden="true"`) unless `label` is provided or `decorative: false`.
 */
export function renderIconWithA11y(name: IconName, options: RenderIconOptions = {}): string {
  const safeSize = normalizeIconSize(options.size);
  const baseClass = options.className ?? "tp-svg-icon";
  const isMorph = name === "menu_morph";
  const resolvedClass = escapeHtml(isMorph ? `${baseClass} tp-menu-morph-svg` : baseClass);
  const def = isMorph ? undefined : ICON_REGISTRY[name];
  const resolvedMotion: IconMotionHint = options.motionHint ?? def?.motionHint ?? "rotate";
  const inner = isMorph ? MENU_MORPH_INNER_MARKUP : def ? def.svg : "";

  const isDecorative =
    options.decorative === true || (options.decorative !== false && !options.label);

  if (isDecorative) {
    return `<svg class="${resolvedClass}" width="${safeSize}" height="${safeSize}" viewBox="0 0 24 24" aria-hidden="true" focusable="false" data-icon-name="${escapeHtml(name)}" data-icon-motion="${resolvedMotion}">${inner}</svg>`;
  }

  const resolvedLabel = options.label?.trim() || def?.label || "导航菜单";
  const resolvedTitle = options.title?.trim() || resolvedLabel;
  return `<svg class="${resolvedClass}" width="${safeSize}" height="${safeSize}" viewBox="0 0 24 24" role="img" aria-label="${escapeHtml(resolvedLabel)}" focusable="false" data-icon-name="${escapeHtml(name)}" data-icon-motion="${resolvedMotion}"><title>${escapeHtml(resolvedTitle)}</title>${inner}</svg>`;
}

/**
 * Renders a crisp inline decorative Material Symbols Rounded SVG icon string for SSR HTML.
 * Preserves 100% signature compatibility with the legacy `src/shared/icons.ts` API.
 */
export function renderIconSvg(name: IconName, size = 20, className = "tp-svg-icon"): string {
  return renderIconWithA11y(name, { size, className, decorative: true });
}
