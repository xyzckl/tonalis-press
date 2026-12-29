import React, { useEffect, useId, useMemo, useRef, useState } from "react";
import type {
  NavItem,
  PageBlock,
  PageRecord,
  PageStatus,
  RedirectRule,
  SiteSettings,
} from "../../shared/types";
import {
  getBlockCatalogMeta,
  isExtendedBlockType,
  validateExtendedBlock,
  type ExtendedPageBlock,
} from "../../shared/blocks";
import {
  RESERVED_ROUTES,
  sanitizeUrl,
  validateExternalHttpsUrl,
} from "../../shared/validation";
import type { IconName } from "../../shared/icons";
import { triggerHaptic } from "../../client/engine/haptics";
import { MaterialIcon } from "../components/Md3Controls";

export type LaunchAuditAdminTab = "pages" | "layout" | "visual" | "security" | "seo";

export type LaunchAuditSeverity = "blocker" | "warning" | "pass";

export type LaunchAuditAction =
  | { type: "page"; pageId: string; label: string }
  | { type: "tab"; tab: LaunchAuditAdminTab; label: string };

export interface LaunchAuditFinding {
  id: string;
  severity: LaunchAuditSeverity;
  category: string;
  title: string;
  detail: string;
  fixHint?: string;
  action?: LaunchAuditAction;
}

export interface SiteLaunchAuditReport {
  blockers: LaunchAuditFinding[];
  warnings: LaunchAuditFinding[];
  passed: LaunchAuditFinding[];
  scannedPages: number;
  scannedBlocks: number;
  scannedRedirects: number;
  readyToLaunch: boolean;
}

export interface SiteLaunchAuditDrawerProps {
  open: boolean;
  settings: SiteSettings;
  pages: PageRecord[];
  redirects: RedirectRule[];
  onClose: () => void;
  onOpenPage: (pageId: string) => void;
  onNavigateTab: (tab: LaunchAuditAdminTab) => void;
}

const STATUS_LABELS: Record<PageStatus, string> = {
  published: "已发布",
  draft: "草稿",
  archived: "已归档",
};

const SEVERITY_META: Record<
  LaunchAuditSeverity,
  {
    label: string;
    icon: Exclude<IconName, "menu_morph">;
    emptyText: string;
  }
> = {
  blocker: {
    label: "阻止上线",
    icon: "error",
    emptyText: "没有会阻止上线的问题，核心结构与链接检查均已通过。",
  },
  warning: {
    label: "建议优化",
    icon: "warning",
    emptyText: "没有待优化提醒，页面摘要、配图说明与导航可达性均表现良好。",
  },
  pass: {
    label: "已通过",
    icon: "check_circle",
    emptyText: "尚无已通过项目，请先修复上方待处理问题。",
  },
};

/**
 * Normalizes a site-relative path (strips query/hash, enforces single leading slash, lowercases).
 * Returns null for external URLs, empty strings, or hash-only anchors.
 */
export function normalizeInternalPath(raw: string | undefined): string | null {
  const trimmed = (raw ?? "").trim();
  if (!trimmed || !trimmed.startsWith("/") || trimmed.startsWith("//")) return null;
  const withoutHash = trimmed.split("#")[0] ?? "";
  const withoutQuery = withoutHash.split("?")[0] ?? "";
  const collapsed = withoutQuery.replace(/\/{2,}/g, "/");
  if (!collapsed || collapsed === "/") return "/";
  return collapsed.replace(/\/+$/, "").toLowerCase();
}

export function getPagePublicPath(page: PageRecord): string {
  if (page.pageType === "home") return "/";
  if (page.pageType === "error_404") return "/error-404";
  const cleanSlug = page.slug.trim().toLowerCase().replace(/^\/+|\/+$/g, "");
  return cleanSlug ? `/${cleanSlug}` : "/";
}

function getPageDisplayTitle(page: PageRecord): string {
  const title = page.title.trim();
  if (title) return title;
  return page.pageType === "home" ? "网站首页" : `未命名页面（${getPagePublicPath(page)}）`;
}

function isKnownSystemPath(path: string): boolean {
  if (path === "/") return true;
  const firstSegment = path.slice(1).split("/")[0] ?? "";
  return RESERVED_ROUTES.has(firstSegment) || RESERVED_ROUTES.has(path.slice(1));
}

function extractMarkdownInternalLinks(markdown: string): string[] {
  const links: string[] = [];
  // Match markdown links while skipping image syntax ![alt](url) without relying on lookbehind.
  const regex = /!?\[[^\]]*\]\(([^)\s]+)(?:\s+"[^"]*")?\)/g;
  let match: RegExpExecArray | null = regex.exec(markdown);
  while (match !== null) {
    if (!match[0].startsWith("!")) {
      const normalized = normalizeInternalPath(match[1]);
      if (normalized) links.push(normalized);
    }
    match = regex.exec(markdown);
  }
  return links;
}

function countMarkdownImagesMissingAlt(markdown: string): number {
  const regex = /!\[\s*\]\(([^)\s]+)(?:\s+"[^"]*")?\)/g;
  let count = 0;
  while (regex.exec(markdown) !== null) {
    count += 1;
  }
  return count;
}

/**
 * Extracts all normalized internal site paths referenced inside a single visible PageBlock.
 */
export function extractInternalLinksFromBlock(block: PageBlock): string[] {
  if (block.visible === false) return [];
  const rawLinks: Array<string | undefined> = [];

  switch (block.type) {
    case "hero":
      for (const action of block.actions) rawLinks.push(action.href);
      break;
    case "bento_grid":
      for (const item of block.items) {
        if (item.visible !== false) rawLinks.push(item.href);
      }
      break;
    case "markdown":
      return extractMarkdownInternalLinks(block.content);
    case "bookmarks":
      for (const item of block.items) {
        if (item.visible !== false) rawLinks.push(item.url);
      }
      break;
    case "release_card":
      rawLinks.push(block.primaryCta?.href, block.secondaryCta?.href);
      break;
    case "split_feature":
      rawLinks.push(block.cta?.href);
      break;
    case "two_column":
      rawLinks.push(block.left.cta?.href, block.right.cta?.href);
      break;
    case "feature_grid":
      for (const item of block.items) {
        if (item.visible !== false) rawLinks.push(item.href);
      }
      break;
    case "pricing_table":
      for (const plan of block.plans) {
        if (plan.visible !== false) rawLinks.push(plan.cta?.href);
      }
      break;
    case "media_showcase":
      for (const item of block.items) {
        if (item.visible !== false) rawLinks.push(item.actionUrl);
      }
      break;
    case "download_matrix":
      rawLinks.push(block.releaseNotesHref);
      for (const item of block.items) {
        if (item.visible !== false) rawLinks.push(item.href);
      }
      break;
    case "cta_banner":
      rawLinks.push(block.primaryCta?.href, block.secondaryCta?.href);
      break;
    default:
      break;
  }

  const normalized: string[] = [];
  for (const raw of rawLinks) {
    const path = normalizeInternalPath(raw);
    if (path) normalized.push(path);
  }
  return normalized;
}

export function extractInternalLinksFromBlocks(blocks: readonly PageBlock[]): string[] {
  const unique = new Set<string>();
  for (const block of blocks) {
    for (const link of extractInternalLinksFromBlock(block)) {
      unique.add(link);
    }
  }
  return [...unique];
}

/**
 * Finds human-readable reference impact lines when unpublishing, archiving, or deleting pages.
 */
export function findPageImpactReferences(
  targetPages: readonly PageRecord[],
  allPages: readonly PageRecord[],
  navItems: readonly NavItem[],
): string[] {
  const targetByPath = new Map<string, PageRecord>();
  const targetIds = new Set<string>();

  for (const page of targetPages) {
    targetIds.add(page.id);
    targetByPath.set(getPagePublicPath(page), page);
  }

  const impacts: string[] = [];

  for (const nav of navItems) {
    if (!nav.visible) continue;
    const navPath = normalizeInternalPath(nav.href);
    if (!navPath) continue;
    const matched = targetByPath.get(navPath);
    if (matched) {
      impacts.push(
        `顶部导航「${nav.label || navPath}」指向页面「${getPageDisplayTitle(matched)}」（${navPath}）`,
      );
    }
  }

  for (const page of allPages) {
    if (targetIds.has(page.id) || page.status !== "published") continue;
    const links = extractInternalLinksFromBlocks(page.blocks);
    for (const link of links) {
      const matched = targetByPath.get(link);
      if (matched) {
        impacts.push(
          `公开页面「${getPageDisplayTitle(page)}」包含指向「${getPageDisplayTitle(matched)}」（${link}）的站内链接`,
        );
      }
    }
  }

  return impacts;
}

function validateCoreBlock(
  page: PageRecord,
  block: PageBlock,
  pushFinding: (finding: LaunchAuditFinding) => void,
): void {
  const pageLabel = getPageDisplayTitle(page);
  const blockLabel = getBlockCatalogMeta(block.type)?.label ?? "内容区块";
  const isPublished = page.status === "published";
  const errorSeverity: LaunchAuditSeverity = isPublished ? "blocker" : "warning";
  const jump: LaunchAuditAction = { type: "page", pageId: page.id, label: "前往修复" };

  const checkOptionalLink = (raw: string | undefined, itemLabel: string) => {
    const trimmed = (raw ?? "").trim();
    if (!trimmed) return;
    if (!sanitizeUrl(trimmed, true)) {
      pushFinding({
        id: `core-url-${page.id}-${block.id}-${itemLabel}`,
        severity: errorSeverity,
        category: "内容区块",
        title: `页面「${pageLabel}」的「${blockLabel}」存在无效链接`,
        detail: `${itemLabel}的链接地址格式不安全或无法解析。`,
        fixHint: "请改为以 https://、http://、/ 或 # 开头的合法链接。",
        action: jump,
      });
    }
  };

  switch (block.type) {
    case "hero": {
      checkOptionalLink(block.avatarUrl, "首屏头像图片");
      block.actions.forEach((act, idx) => {
        checkOptionalLink(act.href, `第 ${idx + 1} 个行动按钮`);
      });
      break;
    }
    case "bento_grid": {
      const visible = block.items.filter((i) => i.visible !== false);
      if (visible.length === 0) {
        pushFinding({
          id: `core-empty-${page.id}-${block.id}`,
          severity: "warning",
          category: "内容区块",
          title: `页面「${pageLabel}」的「${blockLabel}」没有可见卡片`,
          detail: "该卡片组内没有任何启用条目，页面上将呈现空白区域。",
          fixHint: "补充至少 1 张卡片，或将该区块设为隐藏。",
          action: jump,
        });
      }
      visible.forEach((item, idx) => {
        if (!item.title.trim()) {
          pushFinding({
            id: `core-bento-title-${page.id}-${block.id}-${idx}`,
            severity: "warning",
            category: "内容区块",
            title: `页面「${pageLabel}」的「${blockLabel}」第 ${idx + 1} 张卡片缺少标题`,
            detail: "卡片标题为空会影响访客识别入口用途。",
            fixHint: "打开该区块为卡片补充清晰标题。",
            action: jump,
          });
        }
        checkOptionalLink(item.href, `第 ${idx + 1} 张项目卡片`);
      });
      break;
    }
    case "markdown": {
      if (!block.content.trim()) {
        pushFinding({
          id: `core-md-empty-${page.id}-${block.id}`,
          severity: "warning",
          category: "内容区块",
          title: `页面「${pageLabel}」存在空白长文区`,
          detail: "该富文本长文区块尚未填写任何正文内容。",
          fixHint: "补充正文内容，或移除多余的空白区块。",
          action: jump,
        });
      }
      break;
    }
    case "bookmarks": {
      const visible = block.items.filter((i) => i.visible !== false);
      if (visible.length === 0) {
        pushFinding({
          id: `core-bm-empty-${page.id}-${block.id}`,
          severity: "warning",
          category: "内容区块",
          title: `页面「${pageLabel}」的「${blockLabel}」没有可见书签`,
          detail: "外链资源书签区块当前没有任何启用条目。",
          fixHint: "添加至少 1 条资源链接，或隐藏此区块。",
          action: jump,
        });
      }
      visible.forEach((item, idx) => {
        if (!item.url.trim() || !sanitizeUrl(item.url, true)) {
          pushFinding({
            id: `core-bm-url-${page.id}-${block.id}-${idx}`,
            severity: errorSeverity,
            category: "内容区块",
            title: `页面「${pageLabel}」的第 ${idx + 1} 条书签网址无效`,
            detail: `书签「${item.title || "未命名"}」缺少有效网址，访客点击将无法打开。`,
            fixHint: "填写以 https:// 或 / 开头的有效链接地址。",
            action: jump,
          });
        }
      });
      break;
    }
    case "gallery": {
      const visible = block.items.filter((i) => i.visible !== false);
      if (visible.length === 0) {
        pushFinding({
          id: `core-gal-empty-${page.id}-${block.id}`,
          severity: "warning",
          category: "内容区块",
          title: `页面「${pageLabel}」的图片画廊没有可见图片`,
          detail: "画廊网格当前没有启用的图片条目。",
          fixHint: "上传或添加至少 1 张图片，或隐藏该区块。",
          action: jump,
        });
      }
      visible.forEach((item, idx) => {
        if (!item.src.trim() || !sanitizeUrl(item.src, true)) {
          pushFinding({
            id: `core-gal-src-${page.id}-${block.id}-${idx}`,
            severity: errorSeverity,
            category: "内容区块",
            title: `页面「${pageLabel}」图片画廊第 ${idx + 1} 张图片地址无效`,
            detail: "图片地址为空或格式不合法，访客访问时会出现破图。",
            fixHint: "重新从图片素材库选择图片或修正图片地址。",
            action: jump,
          });
        }
      });
      break;
    }
    case "release_card": {
      if (!block.title.trim() || !block.version.trim()) {
        pushFinding({
          id: `core-rel-meta-${page.id}-${block.id}`,
          severity: "warning",
          category: "内容区块",
          title: `页面「${pageLabel}」的版本发布卡片缺少版本号或标题`,
          detail: "建议补全版本号与发布标题，方便访客核对版本信息。",
          fixHint: "编辑该版本发布卡片补全信息。",
          action: jump,
        });
      }
      checkOptionalLink(block.primaryCta?.href, "主下载按钮");
      checkOptionalLink(block.secondaryCta?.href, "次要按钮");
      break;
    }
    case "code_card": {
      if (!block.code.trim()) {
        pushFinding({
          id: `core-code-empty-${page.id}-${block.id}`,
          severity: "warning",
          category: "内容区块",
          title: `页面「${pageLabel}」的代码卡片内容为空`,
          detail: "该代码与命令卡片尚未填入任何示例内容。",
          fixHint: "补充命令或代码片段，或删除该空白区块。",
          action: jump,
        });
      }
      break;
    }
    case "changelog": {
      const visible = block.items.filter((i) => i.visible !== false);
      if (visible.length === 0) {
        pushFinding({
          id: `core-cl-empty-${page.id}-${block.id}`,
          severity: "warning",
          category: "内容区块",
          title: `页面「${pageLabel}」的更新日志时间轴暂无条目`,
          detail: "当前没有可显示的更新记录。",
          fixHint: "添加至少 1 条更新动态，或隐藏此区块。",
          action: jump,
        });
      }
      break;
    }
    case "faq": {
      const visible = block.items.filter((i) => i.visible !== false);
      if (visible.length === 0) {
        pushFinding({
          id: `core-faq-empty-${page.id}-${block.id}`,
          severity: "warning",
          category: "内容区块",
          title: `页面「${pageLabel}」的常见问题折叠区暂无问答`,
          detail: "当前没有可显示的问答条目。",
          fixHint: "添加常见问题及解答，或隐藏此区块。",
          action: jump,
        });
      }
      break;
    }
    case "split_feature": {
      if (!block.title.trim()) {
        pushFinding({
          id: `core-split-title-${page.id}-${block.id}`,
          severity: "warning",
          category: "内容区块",
          title: `页面「${pageLabel}」的图文分栏介绍缺少标题`,
          detail: "分栏卡片缺少主标题会影响内容层级表达。",
          fixHint: "为该图文分栏介绍补充清晰标题。",
          action: jump,
        });
      }
      checkOptionalLink(block.mediaUrl, "分栏配图");
      checkOptionalLink(block.cta?.href, "分栏行动按钮");
      break;
    }
    case "two_column": {
      checkOptionalLink(block.left.cta?.href, "左栏按钮");
      checkOptionalLink(block.right.cta?.href, "右栏按钮");
      break;
    }
    default:
      break;
  }
}

/**
 * Pure Site-Wide Pre-Launch Content, Accessibility, Navigation & Redirect Audit Engine.
 */
export function runSiteLaunchAudit({
  settings,
  pages,
  redirects,
}: {
  settings: SiteSettings;
  pages: PageRecord[];
  redirects: RedirectRule[];
}): SiteLaunchAuditReport {
  const blockers: LaunchAuditFinding[] = [];
  const warnings: LaunchAuditFinding[] = [];
  const passed: LaunchAuditFinding[] = [];

  const pushFinding = (finding: LaunchAuditFinding) => {
    if (finding.severity === "blocker") blockers.push(finding);
    else if (finding.severity === "warning") warnings.push(finding);
    else passed.push(finding);
  };

  let scannedBlocks = 0;

  // 1. Production HTTPS public site URL
  const rawSiteUrl = settings.siteUrl.trim();
  if (!rawSiteUrl) {
    pushFinding({
      id: "site-url-missing",
      severity: "blocker",
      category: "站点基础",
      title: "尚未填写网站公开地址",
      detail: "未配置正式公开网址时，站点地图、内容订阅与社交分享链接都无法正确生成。",
      fixHint: "前往站点设置填写以 https:// 开头的正式公开网址。",
      action: { type: "tab", tab: "seo", label: "前往填写网址" },
    });
  } else {
    const check = validateExternalHttpsUrl(rawSiteUrl);
    if (!check.valid) {
      pushFinding({
        id: "site-url-invalid",
        severity: "blocker",
        category: "站点基础",
        title: "网站公开地址不是有效的正式安全网址",
        detail: `当前地址「${rawSiteUrl}」不符合公开上线要求，必须是以 https:// 开头的公网正式域名，不能使用本地测试地址。`,
        fixHint: "前往站点设置更换为正式公开域名并保存。",
        action: { type: "tab", tab: "seo", label: "修正公开地址" },
      });
    } else {
      pushFinding({
        id: "site-url-pass",
        severity: "pass",
        category: "站点基础",
        title: "网站公开地址已就绪",
        detail: `正式公开地址：${rawSiteUrl}`,
      });
    }
  }

  // 2. Empty page titles
  let emptyTitleCount = 0;
  for (const page of pages) {
    if (page.status === "archived") continue;
    if (!page.title.trim()) {
      emptyTitleCount += 1;
      pushFinding({
        id: `empty-title-${page.id}`,
        severity: page.status === "published" ? "blocker" : "warning",
        category: "页面结构",
        title: `路径「${getPagePublicPath(page)}」缺少页面标题`,
        detail: "页面标题为空会导致浏览器标签页、搜索结果和站内列表无法正确显示名称。",
        fixHint: "打开该页面编辑器并填写清晰易懂的标题。",
        action: { type: "page", pageId: page.id, label: "填写标题" },
      });
    }
  }
  if (emptyTitleCount === 0) {
    pushFinding({
      id: "titles-pass",
      severity: "pass",
      category: "页面结构",
      title: "全部活跃页面均已填写标题",
      detail: `已检查 ${pages.length} 个页面，未发现空白标题。`,
    });
  }

  // 3. Duplicate slugs / effective paths
  const pagesByPath = new Map<string, PageRecord[]>();
  for (const page of pages) {
    const path = getPagePublicPath(page);
    const group = pagesByPath.get(path);
    if (group) group.push(page);
    else pagesByPath.set(path, [page]);
  }
  let duplicatePathCount = 0;
  for (const [path, group] of pagesByPath.entries()) {
    if (group.length <= 1) continue;
    duplicatePathCount += 1;
    const conflictTarget = group[1] ?? group[0];
    pushFinding({
      id: `dup-slug-${path}`,
      severity: "blocker",
      category: "页面结构",
      title: `检测到重复的访问路径「${path}」`,
      detail: `共有 ${group.length} 个页面使用同一路径（${group.map((p) => getPageDisplayTitle(p)).join("、")}），会导致公开访问冲突。`,
      fixHint: "打开其中重复的页面并修改为唯一的访问路径。",
      action: conflictTarget
        ? { type: "page", pageId: conflictTarget.id, label: "修改冲突路径" }
        : undefined,
    });
  }
  if (duplicatePathCount === 0) {
    pushFinding({
      id: "slugs-pass",
      severity: "pass",
      category: "页面结构",
      title: "全站页面访问路径唯一无冲突",
      detail: "所有页面路径均彼此独立，不会互相覆盖。",
    });
  }

  // 4 & 5. Empty Hero / 0 visible blocks + Extended & Core block validation
  let emptyOrHeroIssueCount = 0;
  let blockValidationIssueCount = 0;
  const activePages = pages.filter((p) => p.status !== "archived");

  for (const page of activePages) {
    const pageLabel = getPageDisplayTitle(page);
    const visibleBlocks = page.blocks.filter((b) => b.visible !== false);
    scannedBlocks += page.blocks.length;

    if (visibleBlocks.length === 0) {
      emptyOrHeroIssueCount += 1;
      pushFinding({
        id: `zero-blocks-${page.id}`,
        severity: page.status === "published" ? "blocker" : "warning",
        category: "页面结构",
        title: `页面「${pageLabel}」没有可见内容区块`,
        detail: "访客打开此页面时会看到一片空白。",
        fixHint: "进入该页面编辑器，添加或启用至少 1 个内容区块。",
        action: { type: "page", pageId: page.id, label: "补充内容" },
      });
    }

    for (const block of visibleBlocks) {
      if (block.type === "hero" && !block.title.trim()) {
        emptyOrHeroIssueCount += 1;
        pushFinding({
          id: `empty-hero-${page.id}-${block.id}`,
          severity: page.status === "published" ? "blocker" : "warning",
          category: "页面结构",
          title: `页面「${pageLabel}」的首屏封面缺少主标题`,
          detail: "首屏封面卡片主标题为空，会影响访客第一时间理解页面主题。",
          fixHint: "编辑该页面的首屏封面卡片并填写醒目主标题。",
          action: { type: "page", pageId: page.id, label: "完善首屏" },
        });
      }

      if (isExtendedBlockType(block.type)) {
        const result = validateExtendedBlock(block as ExtendedPageBlock);
        const blockLabel = getBlockCatalogMeta(block.type)?.label ?? "内容区块";

        for (const err of result.errors) {
          blockValidationIssueCount += 1;
          pushFinding({
            id: `ext-err-${page.id}-${block.id}-${err.field}`,
            severity: page.status === "published" ? "blocker" : "warning",
            category: "内容区块",
            title: `页面「${pageLabel}」的「${blockLabel}」存在必填项错误`,
            detail: err.message,
            action: { type: "page", pageId: page.id, label: "前往修复" },
          });
        }
        for (const warn of result.warnings) {
          // Missing mediaAlt is aggregated cleanly per page in Check 6 below.
          if (warn.field.endsWith(".mediaAlt")) continue;
          blockValidationIssueCount += 1;
          pushFinding({
            id: `ext-warn-${page.id}-${block.id}-${warn.field}`,
            severity: "warning",
            category: "内容区块",
            title: `页面「${pageLabel}」的「${blockLabel}」建议完善`,
            detail: warn.message,
            action: { type: "page", pageId: page.id, label: "编辑页面" },
          });
        }
      } else {
        const beforeCount = blockers.length + warnings.length;
        validateCoreBlock(page, block, pushFinding);
        if (blockers.length + warnings.length > beforeCount) {
          blockValidationIssueCount += 1;
        }
      }
    }
  }

  if (emptyOrHeroIssueCount === 0) {
    pushFinding({
      id: "hero-blocks-pass",
      severity: "pass",
      category: "页面结构",
      title: "活跃页面均包含可见内容且首屏完整",
      detail: "未发现空白页面或缺少主标题的首屏封面卡片。",
    });
  }

  if (blockValidationIssueCount === 0) {
    pushFinding({
      id: "blocks-validation-pass",
      severity: "pass",
      category: "内容区块",
      title: "全部内容区块结构与链接校验通过",
      detail: `已扫描 ${scannedBlocks} 个区块，所有扩展与基础区块均无结构或无效链接错误。`,
    });
  }

  // 6. Missing image alternative text across all active pages
  let pagesWithMissingAlt = 0;
  for (const page of activePages) {
    let missingCount = 0;
    for (const block of page.blocks) {
      if (block.visible === false) continue;
      if (block.type === "gallery") {
        for (const item of block.items) {
          if (item.visible !== false && item.src.trim() && !item.alt.trim()) {
            missingCount += 1;
          }
        }
      } else if (block.type === "split_feature") {
        if (block.mediaUrl.trim() && !block.mediaAlt.trim()) {
          missingCount += 1;
        }
      } else if (block.type === "media_showcase") {
        for (const item of block.items) {
          if (item.visible !== false && item.mediaUrl.trim() && !item.mediaAlt.trim()) {
            missingCount += 1;
          }
        }
      } else if (block.type === "markdown") {
        missingCount += countMarkdownImagesMissingAlt(block.content);
      }
    }

    if (missingCount > 0) {
      pagesWithMissingAlt += 1;
      pushFinding({
        id: `missing-alt-${page.id}`,
        severity: "warning",
        category: "无障碍与图片",
        title: `页面「${getPageDisplayTitle(page)}」有 ${missingCount} 张图片缺少替代说明`,
        detail: "补充简短的画面文字说明，方便视障访客理解配图内容，也可在网络异常时展示提示。",
        fixHint: "打开该页面编辑器，为图片填写替代说明文字。",
        action: { type: "page", pageId: page.id, label: "补充图片说明" },
      });
    }
  }
  if (pagesWithMissingAlt === 0) {
    pushFinding({
      id: "image-alt-pass",
      severity: "pass",
      category: "无障碍与图片",
      title: "全站配图均已填写替代说明",
      detail: "画廊、分栏配图、媒体展示与正文配图的无障碍文字说明完整。",
    });
  }

  // 7. Missing page summaries / search descriptions
  let missingDescCount = 0;
  if (!settings.defaultSeoDescription.trim()) {
    missingDescCount += 1;
    pushFinding({
      id: "default-desc-missing",
      severity: "warning",
      category: "搜索与分享",
      title: "缺少全站默认搜索摘要",
      detail: "当单个页面未单独填写摘要时，会回退使用全站默认摘要；留空会影响搜索和分享展示。",
      fixHint: "前往站点设置补充 40 到 120 字的站点默认简介。",
      action: { type: "tab", tab: "seo", label: "填写默认摘要" },
    });
  }
  const publishedContentPages = pages.filter(
    (p) => p.status === "published" && p.pageType !== "error_404",
  );
  for (const page of publishedContentPages) {
    if (!page.seoDescription.trim() && !page.excerpt.trim()) {
      missingDescCount += 1;
      pushFinding({
        id: `missing-desc-${page.id}`,
        severity: "warning",
        category: "搜索与分享",
        title: `已发布页面「${getPageDisplayTitle(page)}」缺少页面摘要`,
        detail: "未填写页面简介或搜索摘要，在搜索结果和文章列表卡片中将缺少说明文字。",
        fixHint: "打开该页面属性面板，填写 1 到 2 句清晰简介。",
        action: { type: "page", pageId: page.id, label: "补充摘要" },
      });
    }
  }
  if (missingDescCount === 0) {
    pushFinding({
      id: "descriptions-pass",
      severity: "pass",
      category: "搜索与分享",
      title: "站点与公开页面摘要均已完善",
      detail: "搜索引擎展示摘要与站内列表简介齐全。",
    });
  }

  // Build path lookup map & active redirect map for checks 8, 9, 10
  const pageByPath = new Map<string, PageRecord>();
  for (const page of pages) {
    const path = getPagePublicPath(page);
    const existing = pageByPath.get(path);
    // Prefer published page if duplicate exists
    if (!existing || (existing.status !== "published" && page.status === "published")) {
      pageByPath.set(path, page);
    }
  }

  const enabledRedirects = redirects.filter((r) => r.enabled);
  const redirectMap = new Map<string, string>();
  for (const rule of enabledRedirects) {
    const from = normalizeInternalPath(rule.fromPath);
    const to = normalizeInternalPath(rule.toPath);
    if (from && to) {
      redirectMap.set(from, to);
    }
  }

  // 8. Unpublished pages referenced by nav, header/footer, or published page internal links
  let brokenInternalRefCount = 0;

  const inspectInternalReference = (
    sourceLabel: string,
    rawHref: string | undefined,
    sourceAction: LaunchAuditAction,
    keySuffix: string,
  ) => {
    const targetPath = normalizeInternalPath(rawHref);
    if (!targetPath) return;

    const matchedPage = pageByPath.get(targetPath);
    if (matchedPage) {
      if (matchedPage.status !== "published") {
        brokenInternalRefCount += 1;
        pushFinding({
          id: `unpub-ref-${keySuffix}`,
          severity: "blocker",
          category: "导航与链接",
          title: `${sourceLabel}指向未发布页面「${getPageDisplayTitle(matchedPage)}」`,
          detail: `链接目标「${targetPath}」当前处于「${STATUS_LABELS[matchedPage.status]}」状态，访客点击将看到找不到页面提示。`,
          fixHint: "先将该目标页面改为已发布，或修改此处链接指向。",
          action: { type: "page", pageId: matchedPage.id, label: "前往发布页面" },
        });
      }
      return;
    }

    if (isKnownSystemPath(targetPath)) return;

    if (!redirectMap.has(targetPath)) {
      brokenInternalRefCount += 1;
      pushFinding({
        id: `missing-ref-${keySuffix}`,
        severity: "warning",
        category: "导航与链接",
        title: `${sourceLabel}指向不存在的站内路径「${targetPath}」`,
        detail: "该路径既没有对应的已发布页面，也没有配置启用中的网址跳转规则。",
        fixHint: "检查路径拼写是否正确，或先新建页面并发布。",
        action: sourceAction,
      });
    }
  };

  settings.navItems.forEach((nav, idx) => {
    if (!nav.visible) return;
    inspectInternalReference(
      `顶部导航「${nav.label || nav.href}」`,
      nav.href,
      { type: "tab", tab: "layout", label: "检查顶部导航" },
      `nav-${nav.id || idx}`,
    );
  });

  if (settings.layout.header.ctaLabel.trim() && settings.layout.header.ctaHref.trim()) {
    inspectInternalReference(
      `页眉按钮「${settings.layout.header.ctaLabel.trim()}」`,
      settings.layout.header.ctaHref,
      { type: "tab", tab: "layout", label: "检查页眉设置" },
      "header-cta",
    );
  }

  settings.layout.footer.columns.forEach((col, cIdx) => {
    col.links.forEach((link, lIdx) => {
      inspectInternalReference(
        `页脚链接「${link.label || link.href}」`,
        link.href,
        { type: "tab", tab: "layout", label: "检查页脚链接" },
        `footer-${cIdx}-${lIdx}`,
      );
    });
  });

  for (const page of publishedContentPages) {
    const internalLinks = extractInternalLinksFromBlocks(page.blocks);
    internalLinks.forEach((link, idx) => {
      inspectInternalReference(
        `公开页面「${getPageDisplayTitle(page)}」内的链接`,
        link,
        { type: "page", pageId: page.id, label: "编辑该页面" },
        `page-${page.id}-${idx}`,
      );
    });
  }

  if (brokenInternalRefCount === 0) {
    pushFinding({
      id: "internal-refs-pass",
      severity: "pass",
      category: "导航与链接",
      title: "导航栏与公开页面站内链接均有效",
      detail: "未发现指向草稿、已归档或不存在页面的失效入口。",
    });
  }

  // 9. Redirect loops (A -> A, A -> B -> A, etc.)
  let redirectLoopCount = 0;
  const reportedCycles = new Set<string>();

  for (const startPath of redirectMap.keys()) {
    const pathChain: string[] = [];
    const indexByNode = new Map<string, number>();
    let current: string | undefined = startPath;

    while (current !== undefined) {
      const seenAt = indexByNode.get(current);
      if (seenAt !== undefined) {
        const cycleNodes = pathChain.slice(seenAt);
        const canonicalKey = [...cycleNodes].sort().join("|");
        if (!reportedCycles.has(canonicalKey)) {
          reportedCycles.add(canonicalKey);
          redirectLoopCount += 1;
          const displayChain = [...cycleNodes, current].join(" → ");
          pushFinding({
            id: `redirect-loop-${redirectLoopCount}`,
            severity: "blocker",
            category: "网址跳转",
            title: "检测到循环跳转规则",
            detail: `跳转链形成死循环：${displayChain}，访客访问这些路径时会因重定向次数过多而无法打开。`,
            fixHint: "前往收录与备份中的网址跳转规则，修改目标地址或停用其中一条规则。",
            action: { type: "tab", tab: "seo", label: "修正跳转规则" },
          });
        }
        break;
      }

      indexByNode.set(current, pathChain.length);
      pathChain.push(current);
      current = redirectMap.get(current);
    }
  }

  if (redirectLoopCount === 0) {
    pushFinding({
      id: "redirects-pass",
      severity: "pass",
      category: "网址跳转",
      title: "网址跳转规则无循环冲突",
      detail:
        enabledRedirects.length > 0
          ? `已校验 ${enabledRedirects.length} 条启用中的跳转规则，未发现循环跳转。`
          : "当前未配置可能产生冲突的循环跳转规则。",
    });
  }

  // 10. Orphan published pages not linked from nav or home
  const reachablePaths = new Set<string>(["/"]);
  for (const nav of settings.navItems) {
    if (!nav.visible) continue;
    const p = normalizeInternalPath(nav.href);
    if (p) reachablePaths.add(p);
  }
  const headerCtaPath = normalizeInternalPath(settings.layout.header.ctaHref);
  if (headerCtaPath) reachablePaths.add(headerCtaPath);

  for (const col of settings.layout.footer.columns) {
    for (const link of col.links) {
      const p = normalizeInternalPath(link.href);
      if (p) reachablePaths.add(p);
    }
  }

  const sidebarConfigs = [settings.layout.leftSidebar, settings.layout.rightSidebar];
  for (const sb of sidebarConfigs) {
    if (!sb.enabled) continue;
    for (const widget of sb.widgets) {
      if (!widget.visible || !widget.links) continue;
      for (const link of widget.links) {
        const p = normalizeInternalPath(link.href);
        if (p) reachablePaths.add(p);
      }
    }
  }

  const homePage = pages.find((p) => p.pageType === "home");
  let homeFeedCoversAll = false;
  let homeFeedCoversPosts = false;
  let homeFeedCoversPages = false;
  const homeFeedTagSlugs = new Set<string>();

  if (homePage) {
    for (const link of extractInternalLinksFromBlocks(homePage.blocks)) {
      reachablePaths.add(link);
    }
    for (const block of homePage.blocks) {
      if (block.visible === false || block.type !== "posts_feed") continue;
      const tagSlug = (block.tagSlug ?? "").trim().toLowerCase();
      if (tagSlug) {
        homeFeedTagSlugs.add(tagSlug);
      } else if (block.filterType === "all") {
        homeFeedCoversAll = true;
      } else if (block.filterType === "post") {
        homeFeedCoversPosts = true;
      } else if (block.filterType === "page") {
        homeFeedCoversPages = true;
      }
    }
  }

  let orphanCount = 0;
  for (const page of publishedContentPages) {
    if (page.pageType === "home" || page.noindex) continue;
    const path = getPagePublicPath(page);
    const coveredByFeed =
      homeFeedCoversAll ||
      (page.pageType === "post" && homeFeedCoversPosts) ||
      (page.pageType === "page" && homeFeedCoversPages) ||
      Boolean(
        page.tags?.some((tag) => homeFeedTagSlugs.has(tag.slug.trim().toLowerCase())),
      );

    if (!reachablePaths.has(path) && !coveredByFeed) {
      orphanCount += 1;
      pushFinding({
        id: `orphan-${page.id}`,
        severity: "warning",
        category: "导航与可达性",
        title: `已发布页面「${getPageDisplayTitle(page)}」暂无首页或导航入口`,
        detail: `路径「${path}」尚未添加到顶部导航、页脚或首页内容链接中，访客较难主动发现此页面。`,
        fixHint: "可在导航与版式中添加入口，或在首页卡片与动态列表中关联该页面。",
        action: { type: "tab", tab: "layout", label: "配置导航入口" },
      });
    }
  }

  if (orphanCount === 0) {
    pushFinding({
      id: "orphans-pass",
      severity: "pass",
      category: "导航与可达性",
      title: "已发布页面均具备公开访问入口",
      detail: "所有公开页面均可通过导航栏、页脚或首页顺畅到达。",
    });
  }

  return {
    blockers,
    warnings,
    passed,
    scannedPages: pages.length,
    scannedBlocks,
    scannedRedirects: enabledRedirects.length,
    readyToLaunch: blockers.length === 0,
  };
}

/**
 * Accessible Slide-Over Drawer for Site-Wide Pre-Launch Content, Link & Accessibility Audit.
 */
export function SiteLaunchAuditDrawer({
  open,
  settings,
  pages,
  redirects,
  onClose,
  onOpenPage,
  onNavigateTab,
}: SiteLaunchAuditDrawerProps) {
  const titleId = useId();
  const drawerRef = useRef<HTMLDivElement | null>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);
  const [filterSeverity, setFilterSeverity] = useState<"all" | LaunchAuditSeverity>("all");

  const report = useMemo(
    () => (open ? runSiteLaunchAudit({ settings, pages, redirects }) : null),
    [open, settings, pages, redirects],
  );

  useEffect(() => {
    if (!open) return;
    setFilterSeverity("all");
    previousFocusRef.current =
      document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const frame = window.requestAnimationFrame(() => {
      drawerRef.current?.focus();
    });
    return () => {
      window.cancelAnimationFrame(frame);
      previousFocusRef.current?.focus();
    };
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        onClose();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onClose]);

  if (!open || !report) return null;

  const handleAction = (action: LaunchAuditAction) => {
    triggerHaptic("tap");
    onClose();
    if (action.type === "page") {
      onOpenPage(action.pageId);
    } else {
      onNavigateTab(action.tab);
    }
  };

  const sections: Array<{ severity: LaunchAuditSeverity; items: LaunchAuditFinding[] }> = [
    { severity: "blocker", items: report.blockers },
    { severity: "warning", items: report.warnings },
    { severity: "pass", items: report.passed },
  ];

  const visibleSections =
    filterSeverity === "all"
      ? sections
      : sections.filter((section) => section.severity === filterSeverity);

  return (
    <div
      className="adm-launch-audit-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby={titleId}
      onClick={(event) => {
        if (event.target === event.currentTarget) {
          onClose();
        }
      }}
    >
      <div
        ref={drawerRef}
        tabIndex={-1}
        className="adm-launch-audit-drawer"
      >
        {/* Drawer Header */}
        <header className="adm-launch-audit-header">
          <div className="adm-launch-audit-title-group">
            <span
              className={`adm-launch-audit-icon adm-launch-audit-icon--${
                report.blockers.length > 0
                  ? "blocker"
                  : report.warnings.length > 0
                    ? "warning"
                    : "pass"
              }`}
              aria-hidden="true"
            >
              <MaterialIcon
                name={
                  report.blockers.length > 0
                    ? "shield_alert"
                    : report.warnings.length > 0
                      ? "audit"
                      : "shield_check"
                }
                size={20}
              />
            </span>
            <div className="adm-launch-audit-heading">
              <h2 id={titleId} className="adm-launch-audit-title">
                上线前全站核查
              </h2>
              <p className="adm-launch-audit-subtitle">
                已扫描 {report.scannedPages} 个页面 · {report.scannedBlocks} 个内容区块 ·{" "}
                {report.scannedRedirects} 条启用跳转
              </p>
            </div>
          </div>

          <button
            type="button"
            className="adm-icon-chip-btn"
            aria-label="关闭全站核查抽屉"
            onClick={() => {
              triggerHaptic("tap");
              onClose();
            }}
          >
            <MaterialIcon name="close" size={16} />
            <span>关闭</span>
          </button>
        </header>

        {/* Readiness Summary Banner */}
        <div
          className={`adm-launch-audit-banner adm-launch-audit-banner--${
            report.blockers.length > 0
              ? "blocker"
              : report.warnings.length > 0
                ? "warning"
                : "pass"
          }`}
          role="status"
        >
          <MaterialIcon
            name={
              report.blockers.length > 0
                ? "error"
                : report.warnings.length > 0
                  ? "warning"
                  : "check_circle"
            }
            size={20}
          />
          <div className="adm-launch-audit-banner-text">
            <strong>
              {report.blockers.length > 0
                ? `发现 ${report.blockers.length} 项阻止上线的问题`
                : report.warnings.length > 0
                  ? `已可上线，另有 ${report.warnings.length} 项体验优化建议`
                  : "全站状态优秀，已做好公开上线准备"}
            </strong>
            <p>
              {report.blockers.length > 0
                ? "建议先点击下方快捷按钮逐项修复，避免访客遇到空白页、失效链接或死循环。"
                : report.warnings.length > 0
                  ? "核心结构与安全链接均已达标；完善下方建议可进一步提升阅读与分享体验。"
                  : "页面标题、路径、内容区块、图片说明、导航与跳转规则全部检查通过。"}
            </p>
          </div>
        </div>

        {/* Severity Filter Bar */}
        <div className="adm-launch-audit-filters" role="tablist" aria-label="按问题级别筛选">
          <button
            type="button"
            role="tab"
            aria-selected={filterSeverity === "all"}
            className="adm-launch-audit-filter-btn"
            data-active={filterSeverity === "all" ? "true" : "false"}
            onClick={() => {
              triggerHaptic("tap");
              setFilterSeverity("all");
            }}
          >
            <span>全部</span>
            <strong className="tp-mono">
              {report.blockers.length + report.warnings.length + report.passed.length}
            </strong>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={filterSeverity === "blocker"}
            className="adm-launch-audit-filter-btn adm-launch-audit-filter-btn--blocker"
            data-active={filterSeverity === "blocker" ? "true" : "false"}
            onClick={() => {
              triggerHaptic("tap");
              setFilterSeverity("blocker");
            }}
          >
            <span>阻止上线</span>
            <strong className="tp-mono">{report.blockers.length}</strong>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={filterSeverity === "warning"}
            className="adm-launch-audit-filter-btn adm-launch-audit-filter-btn--warning"
            data-active={filterSeverity === "warning" ? "true" : "false"}
            onClick={() => {
              triggerHaptic("tap");
              setFilterSeverity("warning");
            }}
          >
            <span>建议优化</span>
            <strong className="tp-mono">{report.warnings.length}</strong>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={filterSeverity === "pass"}
            className="adm-launch-audit-filter-btn adm-launch-audit-filter-btn--pass"
            data-active={filterSeverity === "pass" ? "true" : "false"}
            onClick={() => {
              triggerHaptic("tap");
              setFilterSeverity("pass");
            }}
          >
            <span>已通过</span>
            <strong className="tp-mono">{report.passed.length}</strong>
          </button>
        </div>

        {/* Scrollable Findings List */}
        <div className="adm-launch-audit-body">
          {visibleSections.map(({ severity, items }) => {
            const meta = SEVERITY_META[severity];
            return (
              <section
                key={severity}
                className="adm-launch-audit-group"
                aria-label={meta.label}
              >
                <div className="adm-launch-audit-group-head">
                  <span
                    className={`adm-launch-audit-sev-badge adm-launch-audit-sev-badge--${severity}`}
                  >
                    <MaterialIcon name={meta.icon} size={14} />
                    <span>{meta.label}</span>
                  </span>
                  <span className="adm-launch-audit-group-count tp-mono">
                    {items.length} 项
                  </span>
                </div>

                {items.length === 0 ? (
                  <p className="adm-launch-audit-empty">{meta.emptyText}</p>
                ) : (
                  <ul className="adm-launch-audit-list">
                    {items.map((item) => (
                      <li
                        key={item.id}
                        className={`adm-launch-audit-card adm-launch-audit-card--${item.severity}`}
                      >
                        <div className="adm-launch-audit-card-top">
                          <span className="adm-launch-audit-cat">{item.category}</span>
                          <strong className="adm-launch-audit-card-title">
                            {item.title}
                          </strong>
                        </div>
                        <p className="adm-launch-audit-card-detail">{item.detail}</p>
                        {item.fixHint ? (
                          <p className="adm-launch-audit-card-fix">
                            <MaterialIcon name="lightbulb" size={14} />
                            <span>{item.fixHint}</span>
                          </p>
                        ) : null}
                        {item.action ? (
                          <div className="adm-launch-audit-card-actions">
                            <button
                              type="button"
                              className={`tp-btn ${
                                item.severity === "blocker"
                                  ? "tp-btn--filled"
                                  : "tp-btn--tonal"
                              } tp-btn--sm`}
                              onClick={() => handleAction(item.action!)}
                            >
                              <span>{item.action.label}</span>
                              <MaterialIcon name="arrow_forward" size={14} />
                            </button>
                          </div>
                        ) : null}
                      </li>
                    ))}
                  </ul>
                )}
              </section>
            );
          })}
        </div>
      </div>
    </div>
  );
}
