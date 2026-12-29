/**
 * Tonalis Press — Database Integrity Diagnostics & Safe Non-Destructive Repair Engine
 * Inspects JSON validity across settings and pages, detects orphan relational rows,
 * duplicate slugs, missing required system pages, redirect cycles, stale lockout rows,
 * and audit log retention pressure. Repair strictly cleans verified orphan/expired metadata
 * and NEVER deletes user pages or site settings.
 */
import {
  AUDIT_MAX_ENTRIES,
  AUDIT_RETENTION_DAYS,
  pruneAdminAuditLogs,
} from "./audit";
import {
  ensureReliabilityTablesSafe,
  inspectMigrationHealth,
} from "./migration-guard";
import {
  clearExpiredLockouts,
  getRateLimitStats,
} from "./rate-limit-policy";

export type IntegrityCheckStatus = "pass" | "warning" | "error";

export interface IntegrityCheckItem {
  id: string;
  title: string;
  status: IntegrityCheckStatus;
  summary: string;
  affectedCount: number;
  repairable: boolean;
  recommendation: string;
}

export interface OrphanRowCounts {
  pageMeta: number;
  pageRevisions: number;
  pageTaxonomies: number;
  mediaIntegrity: number;
  total: number;
}

export interface RedirectCycleInfo {
  cycle: string[];
  ruleIds: string[];
}

export interface DatabaseIntegrityReport {
  checkedAt: string;
  healthy: boolean;
  score: number;
  checks: IntegrityCheckItem[];
  orphanCounts: OrphanRowCounts;
  corruptedPageIds: string[];
  duplicateSlugs: string[];
  redirectCycles: RedirectCycleInfo[];
  staleLockoutsCount: number;
  auditLogCount: number;
  auditRetentionOverflow: number;
  missingReliabilityTables: string[];
}

export interface IntegrityRepairResult {
  repairedAt: string;
  ok: boolean;
  cleanedOrphans: OrphanRowCounts;
  clearedExpiredLockouts: number;
  prunedAuditLogs: {
    deletedExpired: number;
    deletedOverflow: number;
  };
  bootstrappedTables: string[];
  summary: string;
  postReport: DatabaseIntegrityReport;
}

interface WeightedIntegrityCheck {
  weight: number;
  check: IntegrityCheckItem;
}

function tryParseJson(raw: string | null | undefined): { ok: boolean; value?: unknown } {
  if (typeof raw !== "string" || raw.trim().length === 0) {
    return { ok: false };
  }
  try {
    return { ok: true, value: JSON.parse(raw) as unknown };
  } catch {
    return { ok: false };
  }
}

function normalizeInternalPath(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed.startsWith("/") || trimmed.startsWith("//")) return "";
  const noQuery = trimmed.split(/[?#]/)[0] ?? "";
  if (noQuery.length > 1) {
    return noQuery.replace(/\/+$/, "").toLowerCase();
  }
  return "/";
}

async function queryCountSafe(db: D1Database, sql: string, params: unknown[] = []): Promise<number> {
  try {
    const stmt = params.length > 0 ? db.prepare(sql).bind(...params) : db.prepare(sql);
    const row = await stmt.first<{ cnt: number }>();
    return Math.max(0, Number(row?.cnt ?? 0));
  } catch {
    return 0;
  }
}

async function inspectSiteSettingsJson(db: D1Database): Promise<{
  missingRow: boolean;
  corruptedFields: string[];
}> {
  try {
    const tableInfo = await db
      .prepare("PRAGMA table_info(site_settings)")
      .all<{ name: string }>();
    const columns = new Set((tableInfo.results ?? []).map((col) => col.name));
    const hasLayoutColumn = columns.has("layout_json");
    const hasNavItemsColumn = columns.has("nav_items_json");
    const hasNavColumn = columns.has("nav_json");

    const row = await db
      .prepare("SELECT * FROM site_settings WHERE id = ? LIMIT 1")
      .bind("default")
      .first<Record<string, unknown>>();

    if (!row) {
      return { missingRow: true, corruptedFields: [] };
    }

    const corrupted: string[] = [];

    if (hasNavItemsColumn) {
      const parsedNav = tryParseJson(
        typeof row.nav_items_json === "string" ? row.nav_items_json : "",
      );
      if (!parsedNav.ok || !Array.isArray(parsedNav.value)) {
        corrupted.push("导航菜单数据");
      }
    } else if (hasNavColumn) {
      const parsedNav = tryParseJson(typeof row.nav_json === "string" ? row.nav_json : "");
      if (!parsedNav.ok || !Array.isArray(parsedNav.value)) {
        corrupted.push("导航菜单数据");
      }
    }

    const parsedTheme = tryParseJson(typeof row.theme_json === "string" ? row.theme_json : "");
    if (
      !parsedTheme.ok ||
      typeof parsedTheme.value !== "object" ||
      parsedTheme.value === null ||
      Array.isArray(parsedTheme.value)
    ) {
      corrupted.push("主题配色数据");
    } else {
      const themeRecord = parsedTheme.value as Record<string, unknown>;
      if (
        themeRecord.__layout !== undefined &&
        (typeof themeRecord.__layout !== "object" ||
          themeRecord.__layout === null ||
          Array.isArray(themeRecord.__layout))
      ) {
        corrupted.push("布局配置数据");
      }
    }

    if (hasLayoutColumn) {
      const rawLayout = row.layout_json;
      if (rawLayout !== null && rawLayout !== undefined && String(rawLayout).trim() !== "") {
        const parsedLayout = tryParseJson(String(rawLayout));
        if (
          !parsedLayout.ok ||
          typeof parsedLayout.value !== "object" ||
          parsedLayout.value === null ||
          Array.isArray(parsedLayout.value)
        ) {
          corrupted.push("独立布局数据");
        }
      }
    }

    return { missingRow: false, corruptedFields: corrupted };
  } catch {
    return { missingRow: true, corruptedFields: [] };
  }
}

async function inspectPagesIntegrity(db: D1Database): Promise<{
  totalPages: number;
  corruptedPageIds: string[];
  corruptedRevisionsCount: number;
  duplicateSlugs: string[];
  hasHomePage: boolean;
  hasCustom404Page: boolean;
}> {
  const corruptedPageIds: string[] = [];
  const duplicateSlugs: string[] = [];
  let totalPages = 0;
  let hasHomePage = false;
  let hasCustom404Page = false;
  let corruptedRevisionsCount = 0;

  try {
    const pagesRes = await db
      .prepare("SELECT id, slug, page_type, blocks_json FROM pages")
      .all<{ id: string; slug: string; page_type: string; blocks_json: string }>();

    const slugCounts = new Map<string, number>();
    const rows = pagesRes.results ?? [];
    totalPages = rows.length;

    for (const row of rows) {
      if (row.page_type === "home") hasHomePage = true;
      if (row.page_type === "error_404") hasCustom404Page = true;

      const normSlug = (row.slug ?? "").trim().toLowerCase();
      if (normSlug) {
        slugCounts.set(normSlug, (slugCounts.get(normSlug) ?? 0) + 1);
      }

      const parsed = tryParseJson(row.blocks_json);
      if (!parsed.ok || !Array.isArray(parsed.value)) {
        corruptedPageIds.push(row.id);
      } else {
        const invalidBlock = parsed.value.some(
          (item) => typeof item !== "object" || item === null || typeof (item as { type?: unknown }).type !== "string",
        );
        if (invalidBlock) {
          corruptedPageIds.push(row.id);
        }
      }
    }

    for (const [slug, count] of slugCounts.entries()) {
      if (count > 1) {
        duplicateSlugs.push(slug);
      }
    }
  } catch {
    // Pages table unavailable
  }

  try {
    const revRes = await db
      .prepare("SELECT id, blocks_json FROM page_revisions LIMIT 1000")
      .all<{ id: string; blocks_json: string }>();
    for (const rev of revRes.results ?? []) {
      const parsed = tryParseJson(rev.blocks_json);
      if (!parsed.ok || !Array.isArray(parsed.value)) {
        corruptedRevisionsCount += 1;
      }
    }
  } catch {
    corruptedRevisionsCount = 0;
  }

  return {
    totalPages,
    corruptedPageIds,
    corruptedRevisionsCount,
    duplicateSlugs,
    hasHomePage,
    hasCustom404Page,
  };
}

async function detectOrphanCounts(db: D1Database): Promise<OrphanRowCounts> {
  const [pageMeta, pageRevisions, pageTaxonomies, mediaIntegrity] = await Promise.all([
    queryCountSafe(
      db,
      "SELECT COUNT(*) AS cnt FROM page_meta WHERE page_id NOT IN (SELECT id FROM pages)",
    ),
    queryCountSafe(
      db,
      "SELECT COUNT(*) AS cnt FROM page_revisions WHERE page_id NOT IN (SELECT id FROM pages)",
    ),
    queryCountSafe(
      db,
      `SELECT COUNT(*) AS cnt FROM page_taxonomies
       WHERE page_id NOT IN (SELECT id FROM pages)
          OR taxonomy_id NOT IN (SELECT id FROM taxonomies)`,
    ),
    queryCountSafe(
      db,
      "SELECT COUNT(*) AS cnt FROM media_integrity WHERE asset_id NOT IN (SELECT id FROM media_library)",
    ),
  ]);

  return {
    pageMeta,
    pageRevisions,
    pageTaxonomies,
    mediaIntegrity,
    total: pageMeta + pageRevisions + pageTaxonomies + mediaIntegrity,
  };
}

async function detectRedirectCycles(db: D1Database): Promise<RedirectCycleInfo[]> {
  try {
    const res = await db
      .prepare("SELECT id, from_path, to_path, enabled FROM redirects WHERE enabled = ?")
      .bind(1)
      .all<{ id: string; from_path: string; to_path: string; enabled: number }>();

    const edges = new Map<string, { to: string; id: string }>();
    for (const row of res.results ?? []) {
      const fromNorm = normalizeInternalPath(row.from_path ?? "");
      const toNorm = normalizeInternalPath(row.to_path ?? "");
      if (fromNorm && toNorm) {
        edges.set(fromNorm, { to: toNorm, id: row.id });
      }
    }

    const cycles: RedirectCycleInfo[] = [];
    const seenCanonical = new Set<string>();

    for (const start of edges.keys()) {
      const pathNodes: string[] = [];
      const pathRuleIds: string[] = [];
      const nodeIndex = new Map<string, number>();
      let curr: string | undefined = start;

      while (curr && edges.has(curr)) {
        const edge = edges.get(curr);
        if (!edge) break;

        const existingIdx = nodeIndex.get(curr);
        if (existingIdx !== undefined) {
          const cycleNodes = pathNodes.slice(existingIdx);
          const cycleRuleIds = pathRuleIds.slice(existingIdx);
          const canonical = [...cycleNodes].sort().join("|");
          if (!seenCanonical.has(canonical)) {
            seenCanonical.add(canonical);
            cycles.push({
              cycle: [...cycleNodes, cycleNodes[0] ?? curr],
              ruleIds: cycleRuleIds,
            });
          }
          break;
        }

        nodeIndex.set(curr, pathNodes.length);
        pathNodes.push(curr);
        pathRuleIds.push(edge.id);
        curr = edge.to;
      }
    }

    return cycles;
  } catch {
    return [];
  }
}

async function inspectAuditLogPressure(db: D1Database): Promise<{
  totalCount: number;
  expiredCount: number;
  overflowCount: number;
}> {
  const cutoffIso = new Date(Date.now() - AUDIT_RETENTION_DAYS * 86_400_000).toISOString();
  const [totalCount, expiredCount] = await Promise.all([
    queryCountSafe(db, "SELECT COUNT(*) AS cnt FROM admin_audit_logs"),
    queryCountSafe(db, "SELECT COUNT(*) AS cnt FROM admin_audit_logs WHERE created_at < ?", [cutoffIso]),
  ]);

  return {
    totalCount,
    expiredCount,
    overflowCount: Math.max(0, totalCount - AUDIT_MAX_ENTRIES),
  };
}

/**
 * Executes comprehensive, read-only SQLite/D1 data-reliability diagnostics.
 * Never mutates any database table.
 */
export async function runDatabaseIntegrityCheck(
  db: D1Database,
): Promise<DatabaseIntegrityReport> {
  const [
    migrationHealth,
    settingsCheck,
    pagesCheck,
    orphanCounts,
    redirectCycles,
    rateStats,
    auditPressure,
  ] = await Promise.all([
    inspectMigrationHealth(db),
    inspectSiteSettingsJson(db),
    inspectPagesIntegrity(db),
    detectOrphanCounts(db),
    detectRedirectCycles(db),
    getRateLimitStats(db),
    inspectAuditLogPressure(db),
  ]);

  const weightedChecks: WeightedIntegrityCheck[] = [];

  // 1. Schema & reliability tables readiness (weight 15)
  if (!migrationHealth.coreTablesReady) {
    weightedChecks.push({
      weight: 15,
      check: {
        id: "schema_tables",
        title: "数据表结构完整性",
        status: "error",
        summary: `缺少 ${migrationHealth.missingCoreTables.length} 张核心业务数据表，部分站点功能无法正常运行。`,
        affectedCount: migrationHealth.missingCoreTables.length,
        repairable: false,
        recommendation: "请先运行完整的数据库初始化迁移脚本，再重新执行完整性检查。",
      },
    });
  } else if (migrationHealth.missingReliabilityTables.length > 0) {
    weightedChecks.push({
      weight: 15,
      check: {
        id: "schema_tables",
        title: "数据表结构完整性",
        status: "warning",
        summary: `核心表均已就绪，但缺少 ${migrationHealth.missingReliabilityTables.length} 张安全审计与媒体校验扩展表。`,
        affectedCount: migrationHealth.missingReliabilityTables.length,
        repairable: true,
        recommendation: "可点击一键安全清理与修复，自动补齐缺失的安全扩展表（不影响现有内容）。",
      },
    });
  } else {
    weightedChecks.push({
      weight: 15,
      check: {
        id: "schema_tables",
        title: "数据表结构完整性",
        status: "pass",
        summary: "全部核心内容表与安全可靠性扩展表均已完整创建。",
        affectedCount: 0,
        repairable: false,
        recommendation: "保持当前数据库结构即可。",
      },
    });
  }

  // 2. Site settings structured data validity (weight 14)
  if (settingsCheck.missingRow) {
    weightedChecks.push({
      weight: 14,
      check: {
        id: "site_settings_json",
        title: "站点配置数据完整性",
        status: "warning",
        summary: "尚未在数据库中检测到默认站点配置记录，系统当前使用内置默认值运行。",
        affectedCount: 1,
        repairable: false,
        recommendation: "请前往站点设置保存一次基础信息以生成正式配置记录。",
      },
    });
  } else if (settingsCheck.corruptedFields.length > 0) {
    weightedChecks.push({
      weight: 14,
      check: {
        id: "site_settings_json",
        title: "站点配置数据完整性",
        status: "error",
        summary: `检测到站点配置中存在格式损坏字段：${settingsCheck.corruptedFields.join("、")}。`,
        affectedCount: settingsCheck.corruptedFields.length,
        repairable: false,
        recommendation: "请前往外观与布局设置重新核对并保存一次，或通过备份安全恢复。",
      },
    });
  } else {
    weightedChecks.push({
      weight: 14,
      check: {
        id: "site_settings_json",
        title: "站点配置数据完整性",
        status: "pass",
        summary: "站点导航菜单、主题配色与布局结构数据均解析正常。",
        affectedCount: 0,
        repairable: false,
        recommendation: "无需额外操作。",
      },
    });
  }

  // 3. Pages blocks structured data validity (weight 18)
  if (pagesCheck.corruptedPageIds.length > 0) {
    weightedChecks.push({
      weight: 18,
      check: {
        id: "pages_blocks_json",
        title: "页面区块数据完整性",
        status: "error",
        summary: `检测到 ${pagesCheck.corruptedPageIds.length} 个页面的区块内容格式损坏，可能导致前台展示空白。`,
        affectedCount: pagesCheck.corruptedPageIds.length,
        repairable: false,
        recommendation: "请打开下方列出的异常页面重新保存内容，或从历史版本/站点备份中恢复。",
      },
    });
  } else if (pagesCheck.corruptedRevisionsCount > 0) {
    weightedChecks.push({
      weight: 18,
      check: {
        id: "pages_blocks_json",
        title: "页面区块数据完整性",
        status: "warning",
        summary: `全部 ${pagesCheck.totalPages} 个正式页面数据正常，但检测到 ${pagesCheck.corruptedRevisionsCount} 条历史快照记录格式异常。`,
        affectedCount: pagesCheck.corruptedRevisionsCount,
        repairable: false,
        recommendation: "当前线上页面不受影响；建议导出最新整站备份以留存完好副本。",
      },
    });
  } else {
    weightedChecks.push({
      weight: 18,
      check: {
        id: "pages_blocks_json",
        title: "页面区块数据完整性",
        status: "pass",
        summary: `已核验全部 ${pagesCheck.totalPages} 个页面的区块结构数据，未发现解析异常。`,
        affectedCount: 0,
        repairable: false,
        recommendation: "无需额外操作。",
      },
    });
  }

  // 4. Orphan relational rows (weight 12)
  if (orphanCounts.total > 0) {
    const parts: string[] = [];
    if (orphanCounts.pageMeta > 0) parts.push(`页面扩展属性 ${orphanCounts.pageMeta} 条`);
    if (orphanCounts.pageRevisions > 0) parts.push(`页面历史版本 ${orphanCounts.pageRevisions} 条`);
    if (orphanCounts.pageTaxonomies > 0) parts.push(`标签关联记录 ${orphanCounts.pageTaxonomies} 条`);
    if (orphanCounts.mediaIntegrity > 0) parts.push(`媒体校验记录 ${orphanCounts.mediaIntegrity} 条`);
    weightedChecks.push({
      weight: 12,
      check: {
        id: "orphan_rows",
        title: "孤立关联记录检查",
        status: "warning",
        summary: `检测到 ${orphanCounts.total} 条无主关联残余记录（${parts.join("，")}），占用多余空间。`,
        affectedCount: orphanCounts.total,
        repairable: true,
        recommendation: "点击“清理孤立与过期记录”即可安全移除这些无效残余记录，不会影响任何页面。",
      },
    });
  } else {
    weightedChecks.push({
      weight: 12,
      check: {
        id: "orphan_rows",
        title: "孤立关联记录检查",
        status: "pass",
        summary: "页面扩展属性、历史版本、标签关联与媒体校验表均无孤立残余记录。",
        affectedCount: 0,
        repairable: false,
        recommendation: "数据关联关系保持干净整洁。",
      },
    });
  }

  // 5. Duplicate slugs (weight 10)
  if (pagesCheck.duplicateSlugs.length > 0) {
    weightedChecks.push({
      weight: 10,
      check: {
        id: "duplicate_slugs",
        title: "页面访问路径唯一性",
        status: "error",
        summary: `检测到 ${pagesCheck.duplicateSlugs.length} 组大小写或空白归一化后重复的页面路径，可能导致访问命中错误页面。`,
        affectedCount: pagesCheck.duplicateSlugs.length,
        repairable: false,
        recommendation: "请前往页面管理，为冲突页面设置各自唯一的自定义网址路径。",
      },
    });
  } else {
    weightedChecks.push({
      weight: 10,
      check: {
        id: "duplicate_slugs",
        title: "页面访问路径唯一性",
        status: "pass",
        summary: "所有页面路径均保持唯一，不存在大小写或空白冲突。",
        affectedCount: 0,
        repairable: false,
        recommendation: "无需额外操作。",
      },
    });
  }

  // 6. Required built-in home & custom 404 pages (weight 10)
  const missingBuiltins: string[] = [];
  if (!pagesCheck.hasHomePage) missingBuiltins.push("站点首页");
  if (!pagesCheck.hasCustom404Page) missingBuiltins.push("自定义未找到提示页");
  if (missingBuiltins.length > 0) {
    weightedChecks.push({
      weight: 10,
      check: {
        id: "required_system_pages",
        title: "必备内置页面检查",
        status: !pagesCheck.hasHomePage ? "error" : "warning",
        summary: `当前缺少必备内置页面：${missingBuiltins.join("、")}。`,
        affectedCount: missingBuiltins.length,
        repairable: false,
        recommendation: !pagesCheck.hasHomePage
          ? "请立即在页面管理中创建首页，或通过初始化向导与备份恢复首页内容。"
          : "建议在页面管理中补充自定义未找到提示页，优化访客误输网址时的引导体验。",
      },
    });
  } else {
    weightedChecks.push({
      weight: 10,
      check: {
        id: "required_system_pages",
        title: "必备内置页面检查",
        status: "pass",
        summary: "站点首页与自定义未找到提示页均已就绪。",
        affectedCount: 0,
        repairable: false,
        recommendation: "无需额外操作。",
      },
    });
  }

  // 7. Redirect cycles (weight 9)
  if (redirectCycles.length > 0) {
    weightedChecks.push({
      weight: 9,
      check: {
        id: "redirect_cycles",
        title: "网址跳转环路检查",
        status: "error",
        summary: `检测到 ${redirectCycles.length} 组跳转死循环规则，访客访问相关链接会直接触发浏览器重定向过多错误。`,
        affectedCount: redirectCycles.length,
        repairable: false,
        recommendation: "请前往安全与跳转规则页面，断开循环中的对应条目并指向最终目标页。",
      },
    });
  } else {
    weightedChecks.push({
      weight: 9,
      check: {
        id: "redirect_cycles",
        title: "网址跳转环路检查",
        status: "pass",
        summary: "所有已启用的网址跳转规则均无自跳转或环形死循环。",
        affectedCount: 0,
        repairable: false,
        recommendation: "新增跳转规则时继续避免路径互相指向即可。",
      },
    });
  }

  // 8. Stale login lockout records (weight 6)
  if (rateStats.staleRecords > 0) {
    weightedChecks.push({
      weight: 6,
      check: {
        id: "stale_lockouts",
        title: "过期登录锁定记录",
        status: "warning",
        summary: `检测到 ${rateStats.staleRecords} 条已过期的历史登录冷却记录尚未清理。`,
        affectedCount: rateStats.staleRecords,
        repairable: true,
        recommendation: "点击“清理孤立与过期记录”可自动清理过期记录，并完整保留当前生效中的防护锁定。",
      },
    });
  } else {
    weightedChecks.push({
      weight: 6,
      check: {
        id: "stale_lockouts",
        title: "过期登录锁定记录",
        status: "pass",
        summary: "登录限流记录表运行干净，没有堆积的过期冷却记录。",
        affectedCount: 0,
        repairable: false,
        recommendation: "无需额外操作。",
      },
    });
  }

  // 9. Audit log retention & row-cap pressure (weight 6)
  const capThreshold = Math.floor(AUDIT_MAX_ENTRIES * 0.85);
  const auditIssues = auditPressure.expiredCount + auditPressure.overflowCount;
  if (auditPressure.overflowCount > 0 || auditPressure.expiredCount > 0) {
    weightedChecks.push({
      weight: 6,
      check: {
        id: "audit_log_pressure",
        title: "审计日志容量与保留周期",
        status: "warning",
        summary: `当前共有 ${auditPressure.totalCount} 条审计日志，其中超期 ${auditPressure.expiredCount} 条、超出上限 ${auditPressure.overflowCount} 条。`,
        affectedCount: auditIssues,
        repairable: true,
        recommendation: "点击“清理孤立与过期记录”可按默认保留周期和条数上限安全裁剪旧日志。",
      },
    });
  } else if (auditPressure.totalCount >= capThreshold) {
    weightedChecks.push({
      weight: 6,
      check: {
        id: "audit_log_pressure",
        title: "审计日志容量与保留周期",
        status: "warning",
        summary: `当前审计日志已达 ${auditPressure.totalCount} / ${AUDIT_MAX_ENTRIES} 条，接近保留上限。`,
        affectedCount: auditPressure.totalCount,
        repairable: true,
        recommendation: "建议定期执行日志清理，保持审计查询流畅。",
      },
    });
  } else {
    weightedChecks.push({
      weight: 6,
      check: {
        id: "audit_log_pressure",
        title: "审计日志容量与保留周期",
        status: "pass",
        summary: `当前共有 ${auditPressure.totalCount} 条审计日志（上限 ${AUDIT_MAX_ENTRIES} 条，保留 ${AUDIT_RETENTION_DAYS} 天），空间充裕。`,
        affectedCount: 0,
        repairable: false,
        recommendation: "无需额外操作。",
      },
    });
  }

  const totalWeight = weightedChecks.reduce((sum, item) => sum + item.weight, 0);
  const earnedScore = weightedChecks.reduce((sum, item) => {
    if (item.check.status === "pass") return sum + item.weight;
    if (item.check.status === "warning") return sum + item.weight * 0.6;
    return sum;
  }, 0);
  const score = totalWeight > 0 ? Math.max(0, Math.min(100, Math.round((earnedScore / totalWeight) * 100))) : 0;
  const hasError = weightedChecks.some((item) => item.check.status === "error");

  return {
    checkedAt: new Date().toISOString(),
    healthy: !hasError && score >= 80,
    score,
    checks: weightedChecks.map((item) => item.check),
    orphanCounts,
    corruptedPageIds: pagesCheck.corruptedPageIds,
    duplicateSlugs: pagesCheck.duplicateSlugs,
    redirectCycles,
    staleLockoutsCount: rateStats.staleRecords,
    auditLogCount: auditPressure.totalCount,
    auditRetentionOverflow: auditPressure.overflowCount,
    missingReliabilityTables: migrationHealth.missingReliabilityTables,
  };
}

async function deleteOrphansSafe(db: D1Database, sql: string): Promise<number> {
  try {
    const res = await db.prepare(sql).run();
    return Math.max(0, Number(res.meta?.changes ?? 0));
  } catch {
    return 0;
  }
}

/**
 * Strictly non-destructive, idempotent safe maintenance routine:
 * - Bootstraps missing migration 0005 reliability tables (`CREATE TABLE IF NOT EXISTS`)
 * - Removes ONLY verified orphan rows in `page_meta`, `page_revisions`, `page_taxonomies`, `media_integrity`
 * - Prunes expired stale rows from `login_attempts` (preserving active lockouts)
 * - Prunes expired / over-cap rows from `admin_audit_logs`
 * NEVER deletes or modifies user pages, settings, taxonomies, redirects, media files, or access rules.
 */
export async function repairSafeIntegrityIssues(
  db: D1Database,
): Promise<IntegrityRepairResult> {
  // 1. Ensure reliability tables exist (additive only)
  const bootstrapResult = await ensureReliabilityTablesSafe(db);

  // 2. Clean verified orphan relational rows ONLY
  const [pageMeta, pageRevisions, pageTaxonomies, mediaIntegrity] = await Promise.all([
    deleteOrphansSafe(
      db,
      "DELETE FROM page_meta WHERE page_id NOT IN (SELECT id FROM pages)",
    ),
    deleteOrphansSafe(
      db,
      "DELETE FROM page_revisions WHERE page_id NOT IN (SELECT id FROM pages)",
    ),
    deleteOrphansSafe(
      db,
      `DELETE FROM page_taxonomies
       WHERE page_id NOT IN (SELECT id FROM pages)
          OR taxonomy_id NOT IN (SELECT id FROM taxonomies)`,
    ),
    deleteOrphansSafe(
      db,
      "DELETE FROM media_integrity WHERE asset_id NOT IN (SELECT id FROM media_library)",
    ),
  ]);

  const cleanedOrphans: OrphanRowCounts = {
    pageMeta,
    pageRevisions,
    pageTaxonomies,
    mediaIntegrity,
    total: pageMeta + pageRevisions + pageTaxonomies + mediaIntegrity,
  };

  // 3. Prune expired stale lockout records (active lockouts strictly preserved)
  const lockoutRes = await clearExpiredLockouts(db);

  // 4. Prune over-retention / over-cap audit logs
  const prunedAuditLogs = await pruneAdminAuditLogs(db);

  // 5. Re-run fresh diagnostics
  const postReport = await runDatabaseIntegrityCheck(db);

  const prunedAuditTotal = prunedAuditLogs.deletedExpired + prunedAuditLogs.deletedOverflow;
  const actions: string[] = [];
  if (bootstrapResult.createdTables.length > 0) {
    actions.push(`补齐 ${bootstrapResult.createdTables.length} 张安全扩展表`);
  }
  if (cleanedOrphans.total > 0) {
    actions.push(`清理 ${cleanedOrphans.total} 条孤立关联记录`);
  }
  if (lockoutRes.removedCount > 0) {
    actions.push(`清理 ${lockoutRes.removedCount} 条过期登录冷却记录`);
  }
  if (prunedAuditTotal > 0) {
    actions.push(`裁剪 ${prunedAuditTotal} 条超期或超限审计日志`);
  }

  const summary =
    actions.length > 0
      ? `安全维护完成：已${actions.join("，")}；所有页面与站点配置均完好无损。`
      : "已完成安全检查，当前无需清理任何孤立或过期记录，所有数据保持良好状态。";

  return {
    repairedAt: new Date().toISOString(),
    ok: bootstrapResult.ok,
    cleanedOrphans,
    clearedExpiredLockouts: lockoutRes.removedCount,
    prunedAuditLogs,
    bootstrappedTables: bootstrapResult.createdTables,
    summary,
    postReport,
  };
}
