/**
 * Tonalis Press — Backup Dry-Run Diff Planner & Transactional Safe Restore Engine
 * Validates before writing, computes exact entity-level diffs and destructive impact warnings,
 * captures a full pre-import snapshot, and automatically rolls back on any unexpected write failure.
 */
import type {
  AccessRule,
  BackupDryRunReport,
  BackupEntityDiff,
  ErrorPageConfig,
  PageRecord,
  RedirectRule,
  SiteExportBundle,
  SiteSettings,
  Taxonomy,
  VerificationFile,
} from "../../shared/types";
import {
  exportSiteBundle,
  getSiteSettings,
  saveSiteSettings,
  upsertAccessRule,
  upsertErrorPage,
  upsertPage,
  upsertRedirect,
  upsertTaxonomy,
  upsertVerificationFile,
} from "../db";
import { validateBackupBundle } from "./backup-validator";

export type BackupImportMode = "merge" | "replace";

export interface BackupImportExecutionResult {
  ok: boolean;
  report: BackupDryRunReport;
  applied: {
    settingsUpdated: boolean;
    pages: number;
    taxonomies: number;
    redirects: number;
    verificationFiles: number;
    accessRules: number;
    errorPages: number;
  } | null;
  rolledBack: boolean;
  error?: string;
}

const MAX_HIGHLIGHTS_PER_ENTITY = 6;

function stableJson(value: unknown): string {
  if (value === null || typeof value !== "object") {
    return JSON.stringify(value);
  }
  if (Array.isArray(value)) {
    return `[${value.map((item) => stableJson(item)).join(",")}]`;
  }
  const entries = Object.entries(value as Record<string, unknown>)
    .filter(([, v]) => v !== undefined)
    .sort(([a], [b]) => a.localeCompare(b));
  return `{${entries.map(([k, v]) => `${JSON.stringify(k)}:${stableJson(v)}`).join(",")}}`;
}

function comparableSettings(s: Partial<SiteSettings>): Record<string, unknown> {
  return {
    siteName: s.siteName ?? "",
    siteTagline: s.siteTagline ?? "",
    siteUrl: s.siteUrl ?? "",
    logoUrl: s.logoUrl ?? "",
    logoShape: s.logoShape ?? "cookie-8",
    defaultSeoTitle: s.defaultSeoTitle ?? "",
    defaultSeoDescription: s.defaultSeoDescription ?? "",
    defaultOgImage: s.defaultOgImage ?? "",
    navItems: s.navItems ?? [],
    footerText: s.footerText ?? "",
    indexNowKey: s.indexNowKey ?? "",
    analyticsDomain: s.analyticsDomain ?? "",
    analyticsSiteId: s.analyticsSiteId ?? "",
    theme: s.theme ?? {},
    layout: s.layout ?? {},
    designPreviewPublic: Boolean(s.designPreviewPublic),
  };
}

function comparablePage(p: PageRecord): Record<string, unknown> {
  return {
    slug: p.slug,
    pageType: p.pageType,
    title: p.title,
    excerpt: p.excerpt,
    coverUrl: p.coverUrl,
    blocks: p.blocks,
    seoTitle: p.seoTitle,
    seoDescription: p.seoDescription,
    ogImage: p.ogImage,
    noindex: p.noindex,
    status: p.status,
    sortOrder: p.sortOrder,
    layoutOverride: p.layoutOverride ?? "inherit",
    pinned: Boolean(p.pinned),
    scheduledAt: p.scheduledAt ?? null,
    tagSlugs: (p.tags ?? []).map((t) => t.slug).sort(),
  };
}

function pushHighlight(list: string[], text: string): void {
  if (list.length < MAX_HIGHLIGHTS_PER_ENTITY) {
    list.push(text);
  }
}

function buildEmptyDiffs(): BackupEntityDiff[] {
  return [
    { entity: "settings", label: "站点与外观设置", add: 0, update: 0, skip: 0, remove: 0, highlights: [] },
    { entity: "pages", label: "页面与文章", add: 0, update: 0, skip: 0, remove: 0, highlights: [] },
    { entity: "taxonomies", label: "分类标签", add: 0, update: 0, skip: 0, remove: 0, highlights: [] },
    { entity: "redirects", label: "跳转规则", add: 0, update: 0, skip: 0, remove: 0, highlights: [] },
    { entity: "verificationFiles", label: "站点验证文件", add: 0, update: 0, skip: 0, remove: 0, highlights: [] },
    { entity: "accessRules", label: "访问控制规则", add: 0, update: 0, skip: 0, remove: 0, highlights: [] },
    { entity: "errorPages", label: "自定义错误页面", add: 0, update: 0, skip: 0, remove: 0, highlights: [] },
  ];
}

function diffSettings(
  live: SiteSettings,
  incoming: SiteSettings | undefined,
): BackupEntityDiff {
  const diff: BackupEntityDiff = {
    entity: "settings",
    label: "站点与外观设置",
    add: 0,
    update: 0,
    skip: 0,
    remove: 0,
    highlights: [],
  };
  if (!incoming) return diff;

  const liveObj = comparableSettings(live);
  const nextObj = comparableSettings({
    ...live,
    ...incoming,
    theme: { ...live.theme, ...(incoming.theme ?? {}) },
    layout: incoming.layout ?? live.layout,
  });

  if (stableJson(liveObj) === stableJson(nextObj)) {
    diff.skip = 1;
    return diff;
  }

  diff.update = 1;
  if (liveObj.siteName !== nextObj.siteName) {
    pushHighlight(diff.highlights, `更新站点名称为「${String(nextObj.siteName)}」`);
  }
  if (liveObj.siteUrl !== nextObj.siteUrl) {
    pushHighlight(diff.highlights, "更新网站公开地址");
  }
  if (stableJson(liveObj.theme) !== stableJson(nextObj.theme)) {
    pushHighlight(diff.highlights, "更新主题配色与壁纸外观设置");
  }
  if (stableJson(liveObj.layout) !== stableJson(nextObj.layout)) {
    pushHighlight(diff.highlights, "更新页眉、页脚或侧边栏布局设置");
  }
  if (stableJson(liveObj.navItems) !== stableJson(nextObj.navItems)) {
    pushHighlight(diff.highlights, "更新顶部导航菜单项");
  }
  if (diff.highlights.length === 0) {
    pushHighlight(diff.highlights, "更新站点基础与搜索引擎设置");
  }
  return diff;
}

function diffPages(
  livePages: PageRecord[],
  incomingPages: PageRecord[] | undefined,
  mode: BackupImportMode,
  destructiveImpact: string[],
): BackupEntityDiff {
  const diff: BackupEntityDiff = {
    entity: "pages",
    label: "页面与文章",
    add: 0,
    update: 0,
    skip: 0,
    remove: 0,
    highlights: [],
  };

  const incoming = incomingPages ?? [];
  const liveBySlug = new Map(livePages.map((p) => [p.slug, p]));
  const liveById = new Map(livePages.map((p) => [p.id, p]));
  const matchedLiveIds = new Set<string>();

  for (const page of incoming) {
    const existing = liveBySlug.get(page.slug) ?? liveById.get(page.id);
    if (!existing) {
      diff.add++;
      pushHighlight(diff.highlights, `新增页面「${page.title}」（/${page.slug}）`);
    } else {
      matchedLiveIds.add(existing.id);
      if (stableJson(comparablePage(existing)) === stableJson(comparablePage(page))) {
        diff.skip++;
      } else {
        diff.update++;
        pushHighlight(diff.highlights, `更新页面「${page.title}」（/${page.slug}）`);
      }
    }
  }

  if (mode === "replace") {
    const removedPages = livePages.filter((p) => !matchedLiveIds.has(p.id));
    diff.remove = removedPages.length;
    for (const removed of removedPages) {
      pushHighlight(diff.highlights, `移除页面「${removed.title}」（/${removed.slug}）`);
    }
    if (livePages.length > 0) {
      destructiveImpact.push(
        `覆盖模式将清空当前 ${livePages.length} 个页面的全部历史修订版本，并移除 ${removedPages.length} 个备份中未包含的现有页面。`,
      );
    }
    if (!incoming.some((p) => p.pageType === "home")) {
      destructiveImpact.push("备份中未包含首页内容，覆盖后站点首页将变为空白，请确认是否继续。");
    }
  }

  return diff;
}

function diffTaxonomies(
  liveTaxonomies: Taxonomy[],
  incomingTaxonomies: Taxonomy[] | undefined,
  mode: BackupImportMode,
  destructiveImpact: string[],
): BackupEntityDiff {
  const diff: BackupEntityDiff = {
    entity: "taxonomies",
    label: "分类标签",
    add: 0,
    update: 0,
    skip: 0,
    remove: 0,
    highlights: [],
  };

  const incoming = incomingTaxonomies ?? [];
  const liveBySlug = new Map(liveTaxonomies.map((t) => [t.slug, t]));
  const liveById = new Map(liveTaxonomies.map((t) => [t.id, t]));
  const matchedLiveIds = new Set<string>();

  for (const tax of incoming) {
    const existing = liveBySlug.get(tax.slug) ?? liveById.get(tax.id);
    if (!existing) {
      diff.add++;
      pushHighlight(diff.highlights, `新增标签「${tax.name}」`);
    } else {
      matchedLiveIds.add(existing.id);
      if (existing.name === tax.name && existing.description === tax.description && existing.slug === tax.slug) {
        diff.skip++;
      } else {
        diff.update++;
        pushHighlight(diff.highlights, `更新标签「${tax.name}」`);
      }
    }
  }

  if (mode === "replace") {
    const removed = liveTaxonomies.filter((t) => !matchedLiveIds.has(t.id));
    diff.remove = removed.length;
    for (const r of removed) {
      pushHighlight(diff.highlights, `移除标签「${r.name}」`);
    }
    if (removed.length > 0) {
      destructiveImpact.push(`覆盖模式将删除 ${removed.length} 个当前存在的分类标签。`);
    }
  }

  return diff;
}

function diffRedirects(
  liveRedirects: RedirectRule[],
  incomingRedirects: RedirectRule[] | undefined,
  mode: BackupImportMode,
  destructiveImpact: string[],
): BackupEntityDiff {
  const diff: BackupEntityDiff = {
    entity: "redirects",
    label: "跳转规则",
    add: 0,
    update: 0,
    skip: 0,
    remove: 0,
    highlights: [],
  };

  const incoming = incomingRedirects ?? [];
  const liveByFrom = new Map(liveRedirects.map((r) => [r.fromPath, r]));
  const liveById = new Map(liveRedirects.map((r) => [r.id, r]));
  const matchedLiveIds = new Set<string>();

  for (const rule of incoming) {
    const existing = liveByFrom.get(rule.fromPath) ?? liveById.get(rule.id);
    if (!existing) {
      diff.add++;
      pushHighlight(diff.highlights, `新增跳转 ${rule.fromPath} -> ${rule.toPath}`);
    } else {
      matchedLiveIds.add(existing.id);
      if (
        existing.fromPath === rule.fromPath &&
        existing.toPath === rule.toPath &&
        existing.statusCode === rule.statusCode &&
        existing.enabled === rule.enabled
      ) {
        diff.skip++;
      } else {
        diff.update++;
        pushHighlight(diff.highlights, `更新跳转 ${rule.fromPath} -> ${rule.toPath}`);
      }
    }
  }

  if (mode === "replace") {
    const removed = liveRedirects.filter((r) => !matchedLiveIds.has(r.id));
    diff.remove = removed.length;
    for (const r of removed) {
      pushHighlight(diff.highlights, `移除跳转 ${r.fromPath}`);
    }
    if (removed.length > 0) {
      destructiveImpact.push(`覆盖模式将删除 ${removed.length} 条现有跳转规则。`);
    }
  }

  return diff;
}

function diffVerificationFiles(
  liveFiles: VerificationFile[],
  incomingFiles: VerificationFile[] | undefined,
  mode: BackupImportMode,
  destructiveImpact: string[],
): BackupEntityDiff {
  const diff: BackupEntityDiff = {
    entity: "verificationFiles",
    label: "站点验证文件",
    add: 0,
    update: 0,
    skip: 0,
    remove: 0,
    highlights: [],
  };

  const incoming = incomingFiles ?? [];
  const liveByPath = new Map(liveFiles.map((v) => [v.path, v]));
  const liveById = new Map(liveFiles.map((v) => [v.id, v]));
  const matchedLiveIds = new Set<string>();

  for (const vf of incoming) {
    const existing = liveByPath.get(vf.path) ?? liveById.get(vf.id);
    if (!existing) {
      diff.add++;
      pushHighlight(diff.highlights, `新增验证文件 ${vf.path}`);
    } else {
      matchedLiveIds.add(existing.id);
      if (
        existing.path === vf.path &&
        existing.content === vf.content &&
        existing.contentType === vf.contentType &&
        existing.enabled === vf.enabled
      ) {
        diff.skip++;
      } else {
        diff.update++;
        pushHighlight(diff.highlights, `更新验证文件 ${vf.path}`);
      }
    }
  }

  if (mode === "replace") {
    const removed = liveFiles.filter((v) => !matchedLiveIds.has(v.id));
    diff.remove = removed.length;
    for (const r of removed) {
      pushHighlight(diff.highlights, `移除验证文件 ${r.path}`);
    }
    if (removed.length > 0) {
      destructiveImpact.push(`覆盖模式将移除 ${removed.length} 个现有站点验证文件。`);
    }
  }

  return diff;
}

function diffAccessRules(
  liveRules: AccessRule[],
  incomingRules: AccessRule[] | undefined,
  mode: BackupImportMode,
  destructiveImpact: string[],
): BackupEntityDiff {
  const diff: BackupEntityDiff = {
    entity: "accessRules",
    label: "访问控制规则",
    add: 0,
    update: 0,
    skip: 0,
    remove: 0,
    highlights: [],
  };

  const incoming = incomingRules ?? [];
  const liveById = new Map(liveRules.map((r) => [r.id, r]));
  const matchedLiveIds = new Set<string>();

  for (const rule of incoming) {
    const existing = liveById.get(rule.id);
    if (!existing) {
      diff.add++;
      pushHighlight(diff.highlights, `新增访问规则「${rule.name}」`);
    } else {
      matchedLiveIds.add(existing.id);
      if (
        existing.name === rule.name &&
        existing.enabled === rule.enabled &&
        existing.matchTarget === rule.matchTarget &&
        existing.matchMode === rule.matchMode &&
        existing.pattern === rule.pattern &&
        existing.action === rule.action &&
        existing.actionValue === rule.actionValue &&
        existing.priority === rule.priority
      ) {
        diff.skip++;
      } else {
        diff.update++;
        pushHighlight(diff.highlights, `更新访问规则「${rule.name}」`);
      }
    }
  }

  if (mode === "replace") {
    const removed = liveRules.filter((r) => !matchedLiveIds.has(r.id));
    diff.remove = removed.length;
    for (const r of removed) {
      pushHighlight(diff.highlights, `移除访问规则「${r.name}」`);
    }
    if (removed.length > 0) {
      destructiveImpact.push(`覆盖模式将删除 ${removed.length} 条现有访问控制规则。`);
    }
  }

  return diff;
}

function diffErrorPages(
  liveErrorPages: ErrorPageConfig[],
  incomingErrorPages: ErrorPageConfig[] | undefined,
  mode: BackupImportMode,
): BackupEntityDiff {
  const diff: BackupEntityDiff = {
    entity: "errorPages",
    label: "自定义错误页面",
    add: 0,
    update: 0,
    skip: 0,
    remove: 0,
    highlights: [],
  };

  const incoming = incomingErrorPages ?? [];
  const liveByCode = new Map(liveErrorPages.map((e) => [e.statusCode, e]));
  const matchedCodes = new Set<number>();

  for (const ep of incoming) {
    const existing = liveByCode.get(ep.statusCode);
    if (!existing) {
      diff.add++;
      pushHighlight(diff.highlights, `新增 ${ep.statusCode} 错误页面配置`);
    } else {
      matchedCodes.add(existing.statusCode);
      if (
        existing.title === ep.title &&
        existing.description === ep.description &&
        existing.actionLabel === ep.actionLabel &&
        existing.actionHref === ep.actionHref
      ) {
        diff.skip++;
      } else {
        diff.update++;
        pushHighlight(diff.highlights, `更新 ${ep.statusCode} 错误页面文案`);
      }
    }
  }

  if (mode === "replace" && incomingErrorPages !== undefined) {
    const removed = liveErrorPages.filter((e) => !matchedCodes.has(e.statusCode));
    diff.remove = removed.length;
    for (const r of removed) {
      pushHighlight(diff.highlights, `移除 ${r.statusCode} 自定义错误页配置`);
    }
  }

  return diff;
}

/**
 * Performs a read-only dry-run plan comparing a backup bundle against live D1 data.
 * Never mutates the database.
 */
export async function dryRunBackupImport(
  db: D1Database,
  rawBundle: unknown,
  mode: BackupImportMode = "merge",
): Promise<BackupDryRunReport> {
  const validation = validateBackupBundle(rawBundle);
  const rawObj =
    typeof rawBundle === "object" && rawBundle !== null && !Array.isArray(rawBundle)
      ? (rawBundle as Record<string, unknown>)
      : {};
  const bundleVersion = typeof rawObj.version === "string" ? rawObj.version : "未知版本";
  const exportedAt = typeof rawObj.exportedAt === "string" ? rawObj.exportedAt : "";

  if (!validation.valid || !validation.normalized) {
    return {
      valid: false,
      mode,
      bundleVersion,
      exportedAt,
      issues: validation.issues,
      diffs: buildEmptyDiffs(),
      totals: { add: 0, update: 0, skip: 0, remove: 0 },
      destructiveImpact: [],
    };
  }

  const live = await exportSiteBundle(db);
  const normalized = validation.normalized;
  const destructiveImpact: string[] = [];

  const diffs: BackupEntityDiff[] = [
    diffSettings(live.settings, normalized.settings),
    diffPages(live.pages, normalized.pages, mode, destructiveImpact),
    diffTaxonomies(live.taxonomies, normalized.taxonomies, mode, destructiveImpact),
    diffRedirects(live.redirects, normalized.redirects, mode, destructiveImpact),
    diffVerificationFiles(live.verificationFiles, normalized.verificationFiles, mode, destructiveImpact),
    diffAccessRules(live.accessRules, normalized.accessRules, mode, destructiveImpact),
    diffErrorPages(live.errorPages, normalized.errorPages, mode),
  ];

  const totals = diffs.reduce(
    (acc, item) => ({
      add: acc.add + item.add,
      update: acc.update + item.update,
      skip: acc.skip + item.skip,
      remove: acc.remove + item.remove,
    }),
    { add: 0, update: 0, skip: 0, remove: 0 },
  );

  return {
    valid: true,
    mode,
    bundleVersion: normalized.version ?? bundleVersion,
    exportedAt: normalized.exportedAt ?? exportedAt,
    issues: validation.issues,
    diffs,
    totals,
    destructiveImpact,
  };
}

interface RawTableSnapshot {
  siteSettings: Array<Record<string, unknown>>;
  pages: Array<Record<string, unknown>>;
  pageMeta: Array<Record<string, unknown>>;
  pageMetaExists: boolean;
  pageRevisions: Array<Record<string, unknown>>;
  taxonomies: Array<Record<string, unknown>>;
  pageTaxonomies: Array<Record<string, unknown>>;
  redirects: Array<Record<string, unknown>>;
  verificationFiles: Array<Record<string, unknown>>;
  accessRules: Array<Record<string, unknown>>;
  errorPages: Array<Record<string, unknown>>;
  errorPagesExists: boolean;
}

async function safeSelectAll(
  db: D1Database,
  table: string,
): Promise<{ exists: boolean; rows: Array<Record<string, unknown>> }> {
  try {
    const res = await db.prepare(`SELECT * FROM ${table}`).all<Record<string, unknown>>();
    return { exists: true, rows: res.results ?? [] };
  } catch {
    return { exists: false, rows: [] };
  }
}

async function captureRawSnapshot(db: D1Database): Promise<RawTableSnapshot> {
  const [
    siteSettings,
    pages,
    pageMeta,
    pageRevisions,
    taxonomies,
    pageTaxonomies,
    redirects,
    verificationFiles,
    accessRules,
    errorPages,
  ] = await Promise.all([
    safeSelectAll(db, "site_settings"),
    safeSelectAll(db, "pages"),
    safeSelectAll(db, "page_meta"),
    safeSelectAll(db, "page_revisions"),
    safeSelectAll(db, "taxonomies"),
    safeSelectAll(db, "page_taxonomies"),
    safeSelectAll(db, "redirects"),
    safeSelectAll(db, "verification_files"),
    safeSelectAll(db, "access_rules"),
    safeSelectAll(db, "error_pages"),
  ]);

  return {
    siteSettings: siteSettings.rows,
    pages: pages.rows,
    pageMeta: pageMeta.rows,
    pageMetaExists: pageMeta.exists,
    pageRevisions: pageRevisions.rows,
    taxonomies: taxonomies.rows,
    pageTaxonomies: pageTaxonomies.rows,
    redirects: redirects.rows,
    verificationFiles: verificationFiles.rows,
    accessRules: accessRules.rows,
    errorPages: errorPages.rows,
    errorPagesExists: errorPages.exists,
  };
}

async function restoreRawSnapshot(db: D1Database, snap: RawTableSnapshot): Promise<void> {
  await db.prepare("DELETE FROM page_taxonomies").run();
  await db.prepare("DELETE FROM page_revisions").run();
  if (snap.pageMetaExists) {
    await db.prepare("DELETE FROM page_meta").run();
  }
  await db.prepare("DELETE FROM pages").run();
  await db.prepare("DELETE FROM taxonomies").run();
  await db.prepare("DELETE FROM redirects").run();
  await db.prepare("DELETE FROM verification_files").run();
  await db.prepare("DELETE FROM access_rules").run();
  await db.prepare("DELETE FROM site_settings").run();
  if (snap.errorPagesExists) {
    await db.prepare("DELETE FROM error_pages").run();
  }

  for (const row of snap.siteSettings) {
    await db
      .prepare(
        `INSERT INTO site_settings (
          id, site_name, site_tagline, site_url, logo_url, logo_shape,
          default_seo_title, default_seo_description, default_og_image,
          nav_items_json, footer_text, indexnow_key, analytics_domain,
          analytics_site_id, theme_json, design_preview_public, initialized, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .bind(
        row.id,
        row.site_name,
        row.site_tagline,
        row.site_url,
        row.logo_url,
        row.logo_shape,
        row.default_seo_title,
        row.default_seo_description,
        row.default_og_image,
        row.nav_items_json,
        row.footer_text,
        row.indexnow_key,
        row.analytics_domain,
        row.analytics_site_id,
        row.theme_json,
        row.design_preview_public ?? 1,
        row.initialized ?? 0,
        row.updated_at,
      )
      .run();
  }

  for (const row of snap.taxonomies) {
    await db
      .prepare("INSERT INTO taxonomies (id, slug, name, description) VALUES (?, ?, ?, ?)")
      .bind(row.id, row.slug, row.name, row.description)
      .run();
  }

  for (const row of snap.pages) {
    await db
      .prepare(
        `INSERT INTO pages (
          id, slug, page_type, title, excerpt, cover_url, blocks_json,
          seo_title, seo_description, og_image, noindex, status,
          sort_order, published_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .bind(
        row.id,
        row.slug,
        row.page_type,
        row.title,
        row.excerpt,
        row.cover_url,
        row.blocks_json,
        row.seo_title,
        row.seo_description,
        row.og_image,
        row.noindex,
        row.status,
        row.sort_order,
        row.published_at,
        row.updated_at,
      )
      .run();
  }

  if (snap.pageMetaExists) {
    for (const row of snap.pageMeta) {
      await db
        .prepare(
          `INSERT INTO page_meta (page_id, layout_override, pinned, scheduled_at, password_hash, updated_at)
           VALUES (?, ?, ?, ?, ?, ?)`,
        )
        .bind(
          row.page_id,
          row.layout_override,
          row.pinned,
          row.scheduled_at,
          row.password_hash,
          row.updated_at,
        )
        .run();
    }
  }

  for (const row of snap.pageRevisions) {
    await db
      .prepare(
        "INSERT INTO page_revisions (id, page_id, title, blocks_json, created_at) VALUES (?, ?, ?, ?, ?)",
      )
      .bind(row.id, row.page_id, row.title, row.blocks_json, row.created_at)
      .run();
  }

  for (const row of snap.pageTaxonomies) {
    await db
      .prepare("INSERT INTO page_taxonomies (page_id, taxonomy_id) VALUES (?, ?)")
      .bind(row.page_id, row.taxonomy_id)
      .run();
  }

  for (const row of snap.redirects) {
    await db
      .prepare(
        "INSERT INTO redirects (id, from_path, to_path, status_code, enabled, created_at) VALUES (?, ?, ?, ?, ?, ?)",
      )
      .bind(row.id, row.from_path, row.to_path, row.status_code, row.enabled, row.created_at)
      .run();
  }

  for (const row of snap.verificationFiles) {
    await db
      .prepare(
        "INSERT INTO verification_files (id, path, content, content_type, enabled, updated_at) VALUES (?, ?, ?, ?, ?, ?)",
      )
      .bind(row.id, row.path, row.content, row.content_type, row.enabled, row.updated_at)
      .run();
  }

  for (const row of snap.accessRules) {
    await db
      .prepare(
        `INSERT INTO access_rules (
          id, name, enabled, match_target, match_mode, pattern, action, action_value, priority, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .bind(
        row.id,
        row.name,
        row.enabled,
        row.match_target,
        row.match_mode,
        row.pattern,
        row.action,
        row.action_value,
        row.priority,
        row.updated_at,
      )
      .run();
  }

  if (snap.errorPagesExists) {
    for (const row of snap.errorPages) {
      await db
        .prepare(
          `INSERT INTO error_pages (status_code, title, description, action_label, action_href, updated_at)
           VALUES (?, ?, ?, ?, ?, ?)`,
        )
        .bind(
          row.status_code,
          row.title,
          row.description,
          row.action_label,
          row.action_href,
          row.updated_at,
        )
        .run();
    }
  }
}

/**
 * Validates and safely applies a site backup bundle.
 * - Aborts with ZERO DB writes if dry-run validation reports any errors.
 * - Captures a complete pre-import raw snapshot before mutating any table.
 * - Automatically restores the pre-import snapshot on any unexpected failure so partial corruption never occurs.
 */
export async function executeSafeBackupImport(
  db: D1Database,
  rawBundle: unknown,
  mode: BackupImportMode = "merge",
): Promise<BackupImportExecutionResult> {
  const [report, validation] = await Promise.all([
    dryRunBackupImport(db, rawBundle, mode),
    Promise.resolve(validateBackupBundle(rawBundle)),
  ]);

  if (!report.valid || !validation.valid || !validation.normalized) {
    return {
      ok: false,
      report,
      applied: null,
      rolledBack: false,
      error: "备份文件校验未通过，未对站点数据做任何更改。请先根据提示修正错误后重试。",
    };
  }

  const normalized: Partial<SiteExportBundle> = validation.normalized;
  const snapshot = await captureRawSnapshot(db);

  try {
    if (mode === "replace") {
      await db.prepare("DELETE FROM page_taxonomies").run();
      await db.prepare("DELETE FROM page_revisions").run();
      if (snapshot.pageMetaExists) {
        await db.prepare("DELETE FROM page_meta").run();
      }
      await db.prepare("DELETE FROM pages").run();
      await db.prepare("DELETE FROM taxonomies").run();
      await db.prepare("DELETE FROM redirects").run();
      await db.prepare("DELETE FROM verification_files").run();
      await db.prepare("DELETE FROM access_rules").run();
      if (snapshot.errorPagesExists && normalized.errorPages !== undefined) {
        await db.prepare("DELETE FROM error_pages").run();
      }
    }

    let settingsUpdated = false;
    if (normalized.settings) {
      const current = await getSiteSettings(db);
      await saveSiteSettings(db, {
        ...current,
        ...normalized.settings,
        id: "default",
        initialized: true,
        theme: { ...current.theme, ...(normalized.settings.theme ?? {}) },
        layout: normalized.settings.layout ?? current.layout,
      });
      settingsUpdated = true;
    }

    // Resolve natural-key maps so merge mode never hits UNIQUE constraint violations
    const existingTaxBySlug = new Map<string, string>();
    const existingTaxById = new Set<string>();
    const existingPagesBySlug = new Map<string, string>();
    const existingRedirectsByFrom = new Map<string, string>();
    const existingVerifByPath = new Map<string, string>();

    if (mode === "merge") {
      for (const row of snapshot.taxonomies) {
        if (typeof row.slug === "string" && typeof row.id === "string") {
          existingTaxBySlug.set(row.slug, row.id);
          existingTaxById.add(row.id);
        }
      }
      for (const row of snapshot.pages) {
        if (typeof row.slug === "string" && typeof row.id === "string") {
          existingPagesBySlug.set(row.slug, row.id);
        }
      }
      for (const row of snapshot.redirects) {
        if (typeof row.from_path === "string" && typeof row.id === "string") {
          existingRedirectsByFrom.set(row.from_path, row.id);
        }
      }
      for (const row of snapshot.verificationFiles) {
        if (typeof row.path === "string" && typeof row.id === "string") {
          existingVerifByPath.set(row.path, row.id);
        }
      }
    }

    const activeTaxIdBySlug = new Map<string, string>(existingTaxBySlug);
    const activeTaxIdByIncomingId = new Map<string, string>();
    let taxCount = 0;

    for (const tax of normalized.taxonomies ?? []) {
      const targetId = existingTaxBySlug.get(tax.slug) ?? tax.id;
      const saved = await upsertTaxonomy(db, {
        id: targetId,
        slug: tax.slug,
        name: tax.name,
        description: tax.description,
      });
      activeTaxIdBySlug.set(saved.slug, saved.id);
      activeTaxIdByIncomingId.set(tax.id, saved.id);
      existingTaxById.add(saved.id);
      taxCount++;
    }

    let pageCount = 0;
    for (const page of normalized.pages ?? []) {
      const targetPageId = existingPagesBySlug.get(page.slug) ?? page.id;
      let resolvedTagIds: string[] | undefined;
      if (Array.isArray(page.tags)) {
        const ids: string[] = [];
        for (const tag of page.tags) {
          const mappedId =
            activeTaxIdBySlug.get(tag.slug) ??
            activeTaxIdByIncomingId.get(tag.id) ??
            (existingTaxById.has(tag.id) ? tag.id : undefined);
          if (mappedId && !ids.includes(mappedId)) {
            ids.push(mappedId);
          }
        }
        resolvedTagIds = ids;
      }

      await upsertPage(
        db,
        {
          id: targetPageId,
          slug: page.slug,
          pageType: page.pageType,
          title: page.title,
          excerpt: page.excerpt,
          coverUrl: page.coverUrl,
          blocks: page.blocks,
          seoTitle: page.seoTitle,
          seoDescription: page.seoDescription,
          ogImage: page.ogImage,
          noindex: page.noindex,
          status: page.status,
          sortOrder: page.sortOrder,
          publishedAt: page.publishedAt,
          tagIds: resolvedTagIds,
          layoutOverride: page.layoutOverride,
          pinned: page.pinned,
          scheduledAt: page.scheduledAt,
        },
        false,
      );
      pageCount++;
    }

    let redirectCount = 0;
    for (const rule of normalized.redirects ?? []) {
      const targetId = existingRedirectsByFrom.get(rule.fromPath) ?? rule.id;
      await upsertRedirect(db, {
        id: targetId,
        fromPath: rule.fromPath,
        toPath: rule.toPath,
        statusCode: rule.statusCode,
        enabled: rule.enabled,
      });
      redirectCount++;
    }

    let verificationCount = 0;
    for (const vf of normalized.verificationFiles ?? []) {
      const targetId = existingVerifByPath.get(vf.path) ?? vf.id;
      await upsertVerificationFile(db, {
        id: targetId,
        path: vf.path,
        content: vf.content,
        contentType: vf.contentType,
        enabled: vf.enabled,
      });
      verificationCount++;
    }

    let accessRuleCount = 0;
    for (const ar of normalized.accessRules ?? []) {
      await upsertAccessRule(db, {
        id: ar.id,
        name: ar.name,
        enabled: ar.enabled,
        matchTarget: ar.matchTarget,
        matchMode: ar.matchMode,
        pattern: ar.pattern,
        action: ar.action,
        actionValue: ar.actionValue,
        priority: ar.priority,
      });
      accessRuleCount++;
    }

    let errorPageCount = 0;
    for (const ep of normalized.errorPages ?? []) {
      await upsertErrorPage(db, {
        statusCode: ep.statusCode,
        title: ep.title,
        description: ep.description,
        actionLabel: ep.actionLabel,
        actionHref: ep.actionHref,
      });
      errorPageCount++;
    }

    return {
      ok: true,
      report,
      applied: {
        settingsUpdated,
        pages: pageCount,
        taxonomies: taxCount,
        redirects: redirectCount,
        verificationFiles: verificationCount,
        accessRules: accessRuleCount,
        errorPages: errorPageCount,
      },
      rolledBack: false,
    };
  } catch {
    let rolledBack = false;
    try {
      await restoreRawSnapshot(db, snapshot);
      rolledBack = true;
    } catch {
      rolledBack = false;
    }
    return {
      ok: false,
      report,
      applied: null,
      rolledBack,
      error: rolledBack
        ? "导入过程中发生意外错误，已自动回滚至导入前的站点状态，现有数据未受损。请检查备份文件后重试。"
        : "导入过程中发生意外错误且自动恢复未完成，请立即使用先前的完整备份重新恢复站点。",
    };
  }
}
