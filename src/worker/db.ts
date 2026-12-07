/**
 * Tonalis Press — Cloudflare D1 Repository Layer
 * STRICT RULE: 100% parameterized queries via prepare().bind(). ZERO SQL string concatenation.
 */
import {
  DEFAULT_LAYOUT_CONFIG,
  DEFAULT_SITE_SETTINGS,
  DEFAULT_THEME_CONFIG,
  type AccessRule,
  type ConfigurableErrorStatus,
  type ErrorPageConfig,
  type LayoutConfig,
  type NavItem,
  type PageBlock,
  type PageRecord,
  type PageRevision,
  type PageStatus,
  type PageType,
  type RedirectRule,
  type SiteExportBundle,
  type SiteSettings,
  type Taxonomy,
  type ThemeConfig,
  type VerificationFile,
} from "../shared/types";

interface SiteSettingsRow {
  id: string;
  site_name: string;
  site_tagline: string;
  site_url: string;
  logo_url: string;
  logo_shape: string;
  default_seo_title: string;
  default_seo_description: string;
  default_og_image: string;
  nav_items_json: string;
  footer_text: string;
  indexnow_key: string;
  analytics_domain: string;
  analytics_site_id: string;
  theme_json: string;
  initialized: number;
  updated_at: string;
}

interface PageRow {
  id: string;
  slug: string;
  page_type: PageType;
  title: string;
  excerpt: string;
  cover_url: string;
  blocks_json: string;
  seo_title: string;
  seo_description: string;
  og_image: string;
  noindex: number;
  status: PageStatus;
  sort_order: number;
  published_at: string | null;
  updated_at: string;
}

interface RevisionRow {
  id: string;
  page_id: string;
  title: string;
  blocks_json: string;
  created_at: string;
}

interface TaxonomyRow {
  id: string;
  slug: string;
  name: string;
  description: string;
  page_count?: number;
}

interface RedirectRow {
  id: string;
  from_path: string;
  to_path: string;
  status_code: 301 | 302;
  enabled: number;
  created_at: string;
}

interface VerificationRow {
  id: string;
  path: string;
  content: string;
  content_type: string;
  enabled: number;
  updated_at: string;
}

interface AccessRuleRow {
  id: string;
  name: string;
  enabled: number;
  match_target: AccessRule["matchTarget"];
  match_mode: AccessRule["matchMode"];
  pattern: string;
  action: AccessRule["action"];
  action_value: string;
  priority: number;
  updated_at: string;
}

interface ErrorPageRow {
  status_code: ConfigurableErrorStatus;
  title: string;
  description: string;
  action_label: string;
  action_href: string;
  updated_at: string;
}

function safeJsonParse<T>(raw: string | null | undefined, fallback: T): T {
  if (!raw) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function mergeLayoutConfig(raw?: Partial<LayoutConfig>): LayoutConfig {
  return {
    contentMaxWidth: raw?.contentMaxWidth ?? DEFAULT_LAYOUT_CONFIG.contentMaxWidth,
    noSidebarPreset: raw?.noSidebarPreset ?? DEFAULT_LAYOUT_CONFIG.noSidebarPreset,
    header: {
      ...DEFAULT_LAYOUT_CONFIG.header,
      ...(raw?.header ?? {}),
    },
    footer: {
      ...DEFAULT_LAYOUT_CONFIG.footer,
      ...(raw?.footer ?? {}),
      columns: Array.isArray(raw?.footer?.columns)
        ? raw.footer.columns
        : DEFAULT_LAYOUT_CONFIG.footer.columns,
    },
    leftSidebar: {
      ...DEFAULT_LAYOUT_CONFIG.leftSidebar,
      ...(raw?.leftSidebar ?? {}),
      widgets: Array.isArray(raw?.leftSidebar?.widgets)
        ? raw.leftSidebar.widgets
        : DEFAULT_LAYOUT_CONFIG.leftSidebar.widgets,
    },
    rightSidebar: {
      ...DEFAULT_LAYOUT_CONFIG.rightSidebar,
      ...(raw?.rightSidebar ?? {}),
      widgets: Array.isArray(raw?.rightSidebar?.widgets)
        ? raw.rightSidebar.widgets
        : DEFAULT_LAYOUT_CONFIG.rightSidebar.widgets,
    },
  };
}

function mapSettingsRow(row: SiteSettingsRow): SiteSettings {
  const parsedThemeBlob = safeJsonParse<Partial<ThemeConfig> & { __layout?: Partial<LayoutConfig> }>(
    row.theme_json,
    {},
  );
  const { __layout, ...themeRest } = parsedThemeBlob;
  const theme: ThemeConfig = {
    ...DEFAULT_THEME_CONFIG,
    ...themeRest,
  };
  const layout = mergeLayoutConfig(__layout);
  return {
    id: row.id,
    siteName: row.site_name || "Tonalis Press",
    siteTagline: row.site_tagline ?? "",
    siteUrl: row.site_url ?? "",
    logoUrl: row.logo_url ?? "",
    logoShape: (row.logo_shape as SiteSettings["logoShape"]) || "cookie-8",
    defaultSeoTitle: row.default_seo_title || row.site_name || "Tonalis Press",
    defaultSeoDescription: row.default_seo_description ?? "",
    defaultOgImage: row.default_og_image ?? "",
    navItems: safeJsonParse<NavItem[]>(row.nav_items_json, []),
    footerText: row.footer_text ?? "",
    indexNowKey: row.indexnow_key ?? "",
    analyticsDomain: row.analytics_domain ?? "",
    analyticsSiteId: row.analytics_site_id ?? "",
    theme,
    layout,
    initialized: row.initialized === 1,
    updatedAt: row.updated_at,
  };
}

function mapPageRow(row: PageRow, tags?: Taxonomy[]): PageRecord {
  return {
    id: row.id,
    slug: row.slug,
    pageType: row.page_type,
    title: row.title,
    excerpt: row.excerpt ?? "",
    coverUrl: row.cover_url ?? "",
    blocks: safeJsonParse<PageBlock[]>(row.blocks_json, []),
    seoTitle: row.seo_title ?? "",
    seoDescription: row.seo_description ?? "",
    ogImage: row.og_image ?? "",
    noindex: row.noindex === 1,
    status: row.status,
    sortOrder: row.sort_order ?? 0,
    publishedAt: row.published_at,
    updatedAt: row.updated_at,
    tags,
  };
}

export async function getSiteSettings(db: D1Database): Promise<SiteSettings> {
  const row = await db
    .prepare("SELECT * FROM site_settings WHERE id = ? LIMIT 1")
    .bind("default")
    .first<SiteSettingsRow>();

  if (!row) {
    return {
      ...DEFAULT_SITE_SETTINGS,
      theme: { ...DEFAULT_THEME_CONFIG },
      layout: mergeLayoutConfig(),
    };
  }
  return mapSettingsRow(row);
}

export async function saveSiteSettings(db: D1Database, settings: SiteSettings): Promise<SiteSettings> {
  const now = new Date().toISOString();
  const next: SiteSettings = {
    ...settings,
    id: "default",
    updatedAt: now,
  };

  await db
    .prepare(
      `INSERT INTO site_settings (
        id, site_name, site_tagline, site_url, logo_url, logo_shape,
        default_seo_title, default_seo_description, default_og_image,
        nav_items_json, footer_text, indexnow_key, analytics_domain,
        analytics_site_id, theme_json, initialized, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(id) DO UPDATE SET
        site_name = excluded.site_name,
        site_tagline = excluded.site_tagline,
        site_url = excluded.site_url,
        logo_url = excluded.logo_url,
        logo_shape = excluded.logo_shape,
        default_seo_title = excluded.default_seo_title,
        default_seo_description = excluded.default_seo_description,
        default_og_image = excluded.default_og_image,
        nav_items_json = excluded.nav_items_json,
        footer_text = excluded.footer_text,
        indexnow_key = excluded.indexnow_key,
        analytics_domain = excluded.analytics_domain,
        analytics_site_id = excluded.analytics_site_id,
        theme_json = excluded.theme_json,
        initialized = excluded.initialized,
        updated_at = excluded.updated_at`,
    )
    .bind(
      next.id,
      next.siteName,
      next.siteTagline,
      next.siteUrl,
      next.logoUrl,
      next.logoShape,
      next.defaultSeoTitle,
      next.defaultSeoDescription,
      next.defaultOgImage,
      JSON.stringify(next.navItems),
      next.footerText,
      next.indexNowKey,
      next.analyticsDomain,
      next.analyticsSiteId,
      JSON.stringify({ ...next.theme, __layout: mergeLayoutConfig(next.layout) }),
      next.initialized ? 1 : 0,
      next.updatedAt,
    )
    .run();

  return next;
}

export async function getTagsForPage(db: D1Database, pageId: string): Promise<Taxonomy[]> {
  const res = await db
    .prepare(
      `SELECT t.id, t.slug, t.name, t.description
       FROM taxonomies t
       INNER JOIN page_taxonomies pt ON pt.taxonomy_id = t.id
       WHERE pt.page_id = ?
       ORDER BY t.name ASC`,
    )
    .bind(pageId)
    .all<TaxonomyRow>();

  return (res.results ?? []).map((r) => ({
    id: r.id,
    slug: r.slug,
    name: r.name,
    description: r.description,
  }));
}

export async function listPages(
  db: D1Database,
  options: { publishedOnly?: boolean; include404?: boolean } = {},
): Promise<PageRecord[]> {
  let sql = "SELECT * FROM pages";
  const conditions: string[] = [];
  if (options.publishedOnly) {
    conditions.push("status = 'published'");
  }
  if (options.include404 === false) {
    conditions.push("page_type != 'error_404'");
  }
  if (conditions.length > 0) {
    sql += ` WHERE ${conditions.join(" AND ")}`;
  }
  sql += " ORDER BY CASE page_type WHEN 'home' THEN 0 WHEN 'error_404' THEN 9 ELSE 1 END, sort_order ASC, updated_at DESC";

  const res = await db.prepare(sql).all<PageRow>();
  const rows = res.results ?? [];
  const pages: PageRecord[] = [];
  for (const row of rows) {
    const tags = await getTagsForPage(db, row.id);
    pages.push(mapPageRow(row, tags));
  }
  return pages;
}

export async function getPageById(db: D1Database, id: string): Promise<PageRecord | null> {
  const row = await db.prepare("SELECT * FROM pages WHERE id = ? LIMIT 1").bind(id).first<PageRow>();
  if (!row) return null;
  const tags = await getTagsForPage(db, row.id);
  return mapPageRow(row, tags);
}

export async function getPageBySlug(
  db: D1Database,
  slug: string,
  publishedOnly = false,
): Promise<PageRecord | null> {
  const sql = publishedOnly
    ? "SELECT * FROM pages WHERE slug = ? AND status = 'published' LIMIT 1"
    : "SELECT * FROM pages WHERE slug = ? LIMIT 1";
  const row = await db.prepare(sql).bind(slug).first<PageRow>();
  if (!row) return null;
  const tags = await getTagsForPage(db, row.id);
  return mapPageRow(row, tags);
}

export async function getHomePage(db: D1Database, publishedOnly = true): Promise<PageRecord | null> {
  const sql = publishedOnly
    ? "SELECT * FROM pages WHERE page_type = 'home' AND status = 'published' LIMIT 1"
    : "SELECT * FROM pages WHERE page_type = 'home' LIMIT 1";
  const row = await db.prepare(sql).first<PageRow>();
  if (!row) return null;
  const tags = await getTagsForPage(db, row.id);
  return mapPageRow(row, tags);
}

export async function getCustom404Page(db: D1Database): Promise<PageRecord | null> {
  const row = await db
    .prepare("SELECT * FROM pages WHERE page_type = 'error_404' LIMIT 1")
    .first<PageRow>();
  if (!row) return null;
  return mapPageRow(row, []);
}

export async function upsertPage(
  db: D1Database,
  input: Omit<PageRecord, "id" | "updatedAt"> & { id?: string; tagIds?: string[] },
  createRevision = true,
): Promise<PageRecord> {
  const id = input.id || crypto.randomUUID();
  const now = new Date().toISOString();
  const publishedAt =
    input.status === "published" ? input.publishedAt || now : input.publishedAt || null;

  await db
    .prepare(
      `INSERT INTO pages (
        id, slug, page_type, title, excerpt, cover_url, blocks_json,
        seo_title, seo_description, og_image, noindex, status,
        sort_order, published_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(id) DO UPDATE SET
        slug = excluded.slug,
        page_type = excluded.page_type,
        title = excluded.title,
        excerpt = excluded.excerpt,
        cover_url = excluded.cover_url,
        blocks_json = excluded.blocks_json,
        seo_title = excluded.seo_title,
        seo_description = excluded.seo_description,
        og_image = excluded.og_image,
        noindex = excluded.noindex,
        status = excluded.status,
        sort_order = excluded.sort_order,
        published_at = excluded.published_at,
        updated_at = excluded.updated_at`,
    )
    .bind(
      id,
      input.slug,
      input.pageType,
      input.title,
      input.excerpt,
      input.coverUrl,
      JSON.stringify(input.blocks),
      input.seoTitle,
      input.seoDescription,
      input.ogImage,
      input.noindex ? 1 : 0,
      input.status,
      input.sortOrder,
      publishedAt,
      now,
    )
    .run();

  if (Array.isArray(input.tagIds)) {
    await db.prepare("DELETE FROM page_taxonomies WHERE page_id = ?").bind(id).run();
    for (const taxId of input.tagIds) {
      await db
        .prepare("INSERT OR IGNORE INTO page_taxonomies (page_id, taxonomy_id) VALUES (?, ?)")
        .bind(id, taxId)
        .run();
    }
  }

  if (createRevision) {
    await db
      .prepare(
        "INSERT INTO page_revisions (id, page_id, title, blocks_json, created_at) VALUES (?, ?, ?, ?, ?)",
      )
      .bind(crypto.randomUUID(), id, input.title, JSON.stringify(input.blocks), now)
      .run();

    // Retain strictly the latest 10 revisions per page
    await db
      .prepare(
        `DELETE FROM page_revisions
         WHERE page_id = ? AND id NOT IN (
           SELECT id FROM page_revisions
           WHERE page_id = ?
           ORDER BY created_at DESC
           LIMIT 10
         )`,
      )
      .bind(id, id)
      .run();
  }

  const saved = await getPageById(db, id);
  if (!saved) {
    throw new Error("Failed to load saved page");
  }
  return saved;
}

export async function deletePage(db: D1Database, id: string): Promise<void> {
  await db.prepare("DELETE FROM pages WHERE id = ?").bind(id).run();
}

export async function listPageRevisions(db: D1Database, pageId: string): Promise<PageRevision[]> {
  const res = await db
    .prepare("SELECT * FROM page_revisions WHERE page_id = ? ORDER BY created_at DESC LIMIT 10")
    .bind(pageId)
    .all<RevisionRow>();

  return (res.results ?? []).map((r) => ({
    id: r.id,
    pageId: r.page_id,
    title: r.title,
    blocks: safeJsonParse<PageBlock[]>(r.blocks_json, []),
    createdAt: r.created_at,
  }));
}

export async function restorePageRevision(
  db: D1Database,
  pageId: string,
  revisionId: string,
): Promise<PageRecord | null> {
  const rev = await db
    .prepare("SELECT * FROM page_revisions WHERE id = ? AND page_id = ? LIMIT 1")
    .bind(revisionId, pageId)
    .first<RevisionRow>();
  if (!rev) return null;

  const current = await getPageById(db, pageId);
  if (!current) return null;

  return upsertPage(
    db,
    {
      ...current,
      title: rev.title,
      blocks: safeJsonParse<PageBlock[]>(rev.blocks_json, []),
      tagIds: current.tags?.map((t) => t.id),
    },
    true,
  );
}

export async function listTaxonomies(db: D1Database): Promise<Taxonomy[]> {
  const res = await db
    .prepare(
      `SELECT t.id, t.slug, t.name, t.description,
              COUNT(CASE WHEN p.status = 'published' AND p.noindex = 0 AND p.page_type != 'error_404' THEN 1 END) AS page_count
       FROM taxonomies t
       LEFT JOIN page_taxonomies pt ON pt.taxonomy_id = t.id
       LEFT JOIN pages p ON p.id = pt.page_id
       GROUP BY t.id
       ORDER BY t.name ASC`,
    )
    .all<TaxonomyRow>();

  return (res.results ?? []).map((r) => ({
    id: r.id,
    slug: r.slug,
    name: r.name,
    description: r.description,
    pageCount: r.page_count ?? 0,
  }));
}

export async function upsertTaxonomy(
  db: D1Database,
  input: { id?: string; slug: string; name: string; description?: string },
): Promise<Taxonomy> {
  const id = input.id || crypto.randomUUID();
  await db
    .prepare(
      `INSERT INTO taxonomies (id, slug, name, description)
       VALUES (?, ?, ?, ?)
       ON CONFLICT(id) DO UPDATE SET
         slug = excluded.slug,
         name = excluded.name,
         description = excluded.description`,
    )
    .bind(id, input.slug, input.name, input.description ?? "")
    .run();
  return { id, slug: input.slug, name: input.name, description: input.description ?? "" };
}

export async function deleteTaxonomy(db: D1Database, id: string): Promise<void> {
  await db.prepare("DELETE FROM taxonomies WHERE id = ?").bind(id).run();
}

export async function getPublishedPagesByTagSlug(
  db: D1Database,
  tagSlug: string,
): Promise<{ taxonomy: Taxonomy | null; pages: PageRecord[] }> {
  const tax = await db
    .prepare("SELECT * FROM taxonomies WHERE slug = ? LIMIT 1")
    .bind(tagSlug)
    .first<TaxonomyRow>();
  if (!tax) return { taxonomy: null, pages: [] };

  const res = await db
    .prepare(
      `SELECT p.* FROM pages p
       INNER JOIN page_taxonomies pt ON pt.page_id = p.id
       WHERE pt.taxonomy_id = ? AND p.status = 'published' AND p.page_type != 'error_404'
       ORDER BY p.sort_order ASC, p.published_at DESC`,
    )
    .bind(tax.id)
    .all<PageRow>();

  return {
    taxonomy: { id: tax.id, slug: tax.slug, name: tax.name, description: tax.description },
    pages: (res.results ?? []).map((r) => mapPageRow(r, [])),
  };
}

export async function listRedirects(db: D1Database): Promise<RedirectRule[]> {
  const res = await db
    .prepare("SELECT * FROM redirects ORDER BY created_at DESC")
    .all<RedirectRow>();
  return (res.results ?? []).map((r) => ({
    id: r.id,
    fromPath: r.from_path,
    toPath: r.to_path,
    statusCode: r.status_code === 302 ? 302 : 301,
    enabled: r.enabled === 1,
    createdAt: r.created_at,
  }));
}

export async function findRedirectByPath(db: D1Database, fromPath: string): Promise<RedirectRule | null> {
  const r = await db
    .prepare("SELECT * FROM redirects WHERE from_path = ? AND enabled = 1 LIMIT 1")
    .bind(fromPath)
    .first<RedirectRow>();
  if (!r) return null;
  return {
    id: r.id,
    fromPath: r.from_path,
    toPath: r.to_path,
    statusCode: r.status_code === 302 ? 302 : 301,
    enabled: true,
    createdAt: r.created_at,
  };
}

export async function upsertRedirect(
  db: D1Database,
  input: { id?: string; fromPath: string; toPath: string; statusCode?: 301 | 302; enabled?: boolean },
): Promise<RedirectRule> {
  const id = input.id || crypto.randomUUID();
  const now = new Date().toISOString();
  const code = input.statusCode === 302 ? 302 : 301;
  const enabled = input.enabled !== false;

  await db
    .prepare(
      `INSERT INTO redirects (id, from_path, to_path, status_code, enabled, created_at)
       VALUES (?, ?, ?, ?, ?, ?)
       ON CONFLICT(id) DO UPDATE SET
         from_path = excluded.from_path,
         to_path = excluded.to_path,
         status_code = excluded.status_code,
         enabled = excluded.enabled`,
    )
    .bind(id, input.fromPath, input.toPath, code, enabled ? 1 : 0, now)
    .run();

  return { id, fromPath: input.fromPath, toPath: input.toPath, statusCode: code, enabled, createdAt: now };
}

export async function deleteRedirect(db: D1Database, id: string): Promise<void> {
  await db.prepare("DELETE FROM redirects WHERE id = ?").bind(id).run();
}

export async function listVerificationFiles(db: D1Database): Promise<VerificationFile[]> {
  const res = await db
    .prepare("SELECT * FROM verification_files ORDER BY path ASC")
    .all<VerificationRow>();
  return (res.results ?? []).map((r) => ({
    id: r.id,
    path: r.path,
    content: r.content,
    contentType: r.content_type,
    enabled: r.enabled === 1,
    updatedAt: r.updated_at,
  }));
}

export async function findVerificationFileByPath(
  db: D1Database,
  path: string,
): Promise<VerificationFile | null> {
  const r = await db
    .prepare("SELECT * FROM verification_files WHERE path = ? AND enabled = 1 LIMIT 1")
    .bind(path)
    .first<VerificationRow>();
  if (!r) return null;
  return {
    id: r.id,
    path: r.path,
    content: r.content,
    contentType: r.content_type,
    enabled: true,
    updatedAt: r.updated_at,
  };
}

export async function upsertVerificationFile(
  db: D1Database,
  input: { id?: string; path: string; content: string; contentType?: string; enabled?: boolean },
): Promise<VerificationFile> {
  const id = input.id || crypto.randomUUID();
  const now = new Date().toISOString();
  const ct = input.contentType || "text/plain; charset=utf-8";
  const enabled = input.enabled !== false;

  await db
    .prepare(
      `INSERT INTO verification_files (id, path, content, content_type, enabled, updated_at)
       VALUES (?, ?, ?, ?, ?, ?)
       ON CONFLICT(id) DO UPDATE SET
         path = excluded.path,
         content = excluded.content,
         content_type = excluded.content_type,
         enabled = excluded.enabled,
         updated_at = excluded.updated_at`,
    )
    .bind(id, input.path, input.content, ct, enabled ? 1 : 0, now)
    .run();

  return { id, path: input.path, content: input.content, contentType: ct, enabled, updatedAt: now };
}

export async function deleteVerificationFile(db: D1Database, id: string): Promise<void> {
  await db.prepare("DELETE FROM verification_files WHERE id = ?").bind(id).run();
}

export async function listAccessRules(db: D1Database, enabledOnly = false): Promise<AccessRule[]> {
  const sql = enabledOnly
    ? "SELECT * FROM access_rules WHERE enabled = 1 ORDER BY priority ASC, updated_at DESC"
    : "SELECT * FROM access_rules ORDER BY priority ASC, updated_at DESC";
  const res = await db.prepare(sql).all<AccessRuleRow>();
  return (res.results ?? []).map((r) => ({
    id: r.id,
    name: r.name,
    enabled: r.enabled === 1,
    matchTarget: r.match_target,
    matchMode: r.match_mode,
    pattern: r.pattern,
    action: r.action,
    actionValue: r.action_value,
    priority: r.priority,
    updatedAt: r.updated_at,
  }));
}

export async function upsertAccessRule(
  db: D1Database,
  input: Omit<AccessRule, "id" | "updatedAt"> & { id?: string },
): Promise<AccessRule> {
  const id = input.id || crypto.randomUUID();
  const now = new Date().toISOString();

  await db
    .prepare(
      `INSERT INTO access_rules (
        id, name, enabled, match_target, match_mode, pattern, action, action_value, priority, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(id) DO UPDATE SET
        name = excluded.name,
        enabled = excluded.enabled,
        match_target = excluded.match_target,
        match_mode = excluded.match_mode,
        pattern = excluded.pattern,
        action = excluded.action,
        action_value = excluded.action_value,
        priority = excluded.priority,
        updated_at = excluded.updated_at`,
    )
    .bind(
      id,
      input.name,
      input.enabled ? 1 : 0,
      input.matchTarget,
      input.matchMode,
      input.pattern,
      input.action,
      input.actionValue ?? "",
      input.priority,
      now,
    )
    .run();

  return { ...input, id, updatedAt: now };
}

export async function deleteAccessRule(db: D1Database, id: string): Promise<void> {
  await db.prepare("DELETE FROM access_rules WHERE id = ?").bind(id).run();
}

export async function listErrorPages(db: D1Database): Promise<ErrorPageConfig[]> {
  const result = await db
    .prepare("SELECT * FROM error_pages ORDER BY status_code ASC")
    .all<ErrorPageRow>();
  return (result.results ?? []).map((row) => ({
    statusCode: row.status_code,
    title: row.title,
    description: row.description,
    actionLabel: row.action_label,
    actionHref: row.action_href,
    updatedAt: row.updated_at,
  }));
}

export async function getErrorPage(
  db: D1Database,
  statusCode: ConfigurableErrorStatus,
): Promise<ErrorPageConfig | null> {
  const row = await db
    .prepare("SELECT * FROM error_pages WHERE status_code = ? LIMIT 1")
    .bind(statusCode)
    .first<ErrorPageRow>();
  if (!row) return null;
  return {
    statusCode: row.status_code,
    title: row.title,
    description: row.description,
    actionLabel: row.action_label,
    actionHref: row.action_href,
    updatedAt: row.updated_at,
  };
}

export async function upsertErrorPage(
  db: D1Database,
  input: Omit<ErrorPageConfig, "updatedAt">,
): Promise<ErrorPageConfig> {
  const updatedAt = new Date().toISOString();
  await db
    .prepare(
      `INSERT INTO error_pages (status_code, title, description, action_label, action_href, updated_at)
       VALUES (?, ?, ?, ?, ?, ?)
       ON CONFLICT(status_code) DO UPDATE SET
         title = excluded.title,
         description = excluded.description,
         action_label = excluded.action_label,
         action_href = excluded.action_href,
         updated_at = excluded.updated_at`,
    )
    .bind(
      input.statusCode,
      input.title,
      input.description,
      input.actionLabel,
      input.actionHref,
      updatedAt,
    )
    .run();

  return { ...input, updatedAt };
}

export async function checkLoginRateLimit(
  db: D1Database,
  ipHash: string,
): Promise<{ allowed: boolean; retryAfterSec: number }> {
  const row = await db
    .prepare("SELECT failed_count, locked_until FROM login_attempts WHERE ip_hash = ? LIMIT 1")
    .bind(ipHash)
    .first<{ failed_count: number; locked_until: number }>();

  const now = Math.floor(Date.now() / 1000);
  if (row && row.locked_until > now) {
    return { allowed: false, retryAfterSec: row.locked_until - now };
  }
  return { allowed: true, retryAfterSec: 0 };
}

export async function recordLoginFailure(db: D1Database, ipHash: string): Promise<number> {
  const now = Math.floor(Date.now() / 1000);
  const existing = await db
    .prepare("SELECT failed_count, updated_at FROM login_attempts WHERE ip_hash = ? LIMIT 1")
    .bind(ipHash)
    .first<{ failed_count: number; updated_at: number }>();

  // Reset counter if last failure was over 1 hour ago
  const prevCount = existing && now - existing.updated_at < 3600 ? existing.failed_count : 0;
  const nextCount = prevCount + 1;

  // Exponential backoff starting after 3 failed attempts: 15s, 30s, 60s, 120s ... max 1800s
  const lockoutSec = nextCount >= 3 ? Math.min(1800, 15 * Math.pow(2, nextCount - 3)) : 0;
  const lockedUntil = lockoutSec > 0 ? now + lockoutSec : 0;

  await db
    .prepare(
      `INSERT INTO login_attempts (ip_hash, failed_count, locked_until, updated_at)
       VALUES (?, ?, ?, ?)
       ON CONFLICT(ip_hash) DO UPDATE SET
         failed_count = excluded.failed_count,
         locked_until = excluded.locked_until,
         updated_at = excluded.updated_at`,
    )
    .bind(ipHash, nextCount, lockedUntil, now)
    .run();

  return lockoutSec;
}

export async function clearLoginFailures(db: D1Database, ipHash: string): Promise<void> {
  await db.prepare("DELETE FROM login_attempts WHERE ip_hash = ?").bind(ipHash).run();
}

export async function exportSiteBundle(db: D1Database): Promise<SiteExportBundle> {
  const [settings, pages, taxonomies, redirects, verificationFiles, accessRules, errorPages] = await Promise.all([
    getSiteSettings(db),
    listPages(db),
    listTaxonomies(db),
    listRedirects(db),
    listVerificationFiles(db),
    listAccessRules(db),
    listErrorPages(db),
  ]);

  return {
    version: "1.0",
    exportedAt: new Date().toISOString(),
    engine: "Tonalis Press",
    settings,
    pages,
    taxonomies,
    redirects,
    verificationFiles,
    accessRules,
    errorPages,
  };
}
