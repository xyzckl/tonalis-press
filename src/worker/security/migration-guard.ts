/**
 * Tonalis Press — Incremental Database Migration & Reliability Schema Health Guard
 * Inspects table readiness and provides strictly additive, idempotent (`IF NOT EXISTS`)
 * reliability-table bootstrapping without touching existing user data.
 */

const CORE_TABLES = [
  "site_settings",
  "pages",
  "page_revisions",
  "taxonomies",
  "page_taxonomies",
  "redirects",
  "verification_files",
  "access_rules",
  "login_attempts",
  "error_pages",
  "page_meta",
  "media_library",
  "daily_stats",
] as const;

const RELIABILITY_TABLES = [
  "admin_audit_logs",
  "media_integrity",
  "schema_migrations_log",
] as const;

export const LATEST_RELIABILITY_MIGRATION = "0005_audit_and_reliability";

export interface MigrationHealthReport {
  currentVersion: string;
  coreTablesReady: boolean;
  auditTableReady: boolean;
  mediaIntegrityReady: boolean;
  migrationsLogReady: boolean;
  missingCoreTables: string[];
  missingReliabilityTables: string[];
  appliedMigrations: Array<{ version: string; description: string; appliedAt: string }>;
}

export interface EnsureReliabilityTablesResult {
  ok: boolean;
  createdTables: string[];
  health: MigrationHealthReport;
  message: string;
}

async function listExistingTables(db: D1Database, tableNames: readonly string[]): Promise<Set<string>> {
  const existing = new Set<string>();
  if (tableNames.length === 0) return existing;

  const placeholders = tableNames.map(() => "?").join(", ");
  try {
    const res = await db
      .prepare(`SELECT name FROM sqlite_master WHERE type = 'table' AND name IN (${placeholders})`)
      .bind(...tableNames)
      .all<{ name: string }>();
    for (const row of res.results ?? []) {
      if (row.name) existing.add(row.name);
    }
  } catch {
    // Return empty set if database is unreachable
  }
  return existing;
}

/**
 * Inspects database schema health across core tables and reliability tables
 * (`admin_audit_logs`, `media_integrity`, `schema_migrations_log`).
 */
export async function inspectMigrationHealth(db: D1Database): Promise<MigrationHealthReport> {
  const allTables = [...CORE_TABLES, ...RELIABILITY_TABLES];
  const existing = await listExistingTables(db, allTables);

  const missingCoreTables = CORE_TABLES.filter((t) => !existing.has(t));
  const missingReliabilityTables = RELIABILITY_TABLES.filter((t) => !existing.has(t));

  const auditTableReady = existing.has("admin_audit_logs");
  const mediaIntegrityReady = existing.has("media_integrity");
  const migrationsLogReady = existing.has("schema_migrations_log");

  const appliedMigrations: Array<{ version: string; description: string; appliedAt: string }> = [];
  if (migrationsLogReady) {
    try {
      const res = await db
        .prepare("SELECT version, description, applied_at FROM schema_migrations_log ORDER BY version DESC LIMIT 20")
        .all<{ version: string; description: string; applied_at: string }>();
      for (const row of res.results ?? []) {
        appliedMigrations.push({
          version: row.version,
          description: row.description ?? "",
          appliedAt: row.applied_at ?? "",
        });
      }
    } catch {
      // Ignore query errors on degraded DB
    }
  }

  let currentVersion = appliedMigrations[0]?.version ?? "";
  if (!currentVersion) {
    if (auditTableReady && mediaIntegrityReady) {
      currentVersion = LATEST_RELIABILITY_MIGRATION;
    } else if (existing.has("media_library") && existing.has("page_meta")) {
      currentVersion = "0004_cms_platform";
    } else if (existing.has("error_pages")) {
      currentVersion = "0002_error_pages";
    } else if (existing.has("site_settings") && existing.has("pages")) {
      currentVersion = "0001_initial";
    } else {
      currentVersion = "uninitialized";
    }
  }

  return {
    currentVersion,
    coreTablesReady: missingCoreTables.length === 0,
    auditTableReady,
    mediaIntegrityReady,
    migrationsLogReady,
    missingCoreTables,
    missingReliabilityTables,
    appliedMigrations,
  };
}

const RELIABILITY_DDL_STATEMENTS: ReadonlyArray<string> = [
  `CREATE TABLE IF NOT EXISTS admin_audit_logs (
    id TEXT PRIMARY KEY,
    action TEXT NOT NULL,
    category TEXT NOT NULL CHECK (category IN ('auth', 'page', 'settings', 'security', 'media', 'backup', 'system')),
    outcome TEXT NOT NULL CHECK (outcome IN ('success', 'failure', 'blocked')),
    actor_ip_hash TEXT NOT NULL DEFAULT '',
    target_type TEXT NOT NULL DEFAULT '',
    target_id TEXT NOT NULL DEFAULT '',
    summary TEXT NOT NULL DEFAULT '',
    details_json TEXT NOT NULL DEFAULT '{}',
    created_at TEXT NOT NULL
  )`,
  `CREATE INDEX IF NOT EXISTS idx_audit_logs_created ON admin_audit_logs (created_at DESC)`,
  `CREATE INDEX IF NOT EXISTS idx_audit_logs_category ON admin_audit_logs (category, created_at DESC)`,
  `CREATE INDEX IF NOT EXISTS idx_audit_logs_action ON admin_audit_logs (action, created_at DESC)`,
  `CREATE TABLE IF NOT EXISTS media_integrity (
    asset_id TEXT PRIMARY KEY,
    sha256_hex TEXT NOT NULL,
    width INTEGER NOT NULL DEFAULT 0,
    height INTEGER NOT NULL DEFAULT 0,
    detected_mime TEXT NOT NULL DEFAULT '',
    sanitized INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL,
    FOREIGN KEY (asset_id) REFERENCES media_library(id) ON DELETE CASCADE
  )`,
  `CREATE INDEX IF NOT EXISTS idx_media_integrity_sha256 ON media_integrity (sha256_hex)`,
  `CREATE TABLE IF NOT EXISTS schema_migrations_log (
    version TEXT PRIMARY KEY,
    description TEXT NOT NULL DEFAULT '',
    applied_at TEXT NOT NULL
  )`,
];

/**
 * Strictly additive, idempotent bootstrap for reliability tables (`CREATE TABLE IF NOT EXISTS`).
 * Never drops, alters, or modifies any existing user tables or content rows.
 */
export async function ensureReliabilityTablesSafe(
  db: D1Database,
): Promise<EnsureReliabilityTablesResult> {
  const before = await inspectMigrationHealth(db);
  if (before.missingReliabilityTables.length === 0) {
    return {
      ok: true,
      createdTables: [],
      health: before,
      message: "安全审计与数据完整性数据表均已就绪，无需重复初始化。",
    };
  }

  try {
    for (const ddl of RELIABILITY_DDL_STATEMENTS) {
      await db.prepare(ddl).run();
    }

    await db
      .prepare(
        `INSERT OR IGNORE INTO schema_migrations_log (version, description, applied_at)
         VALUES (?, ?, ?)`,
      )
      .bind(
        LATEST_RELIABILITY_MIGRATION,
        "Admin audit logs, media integrity metadata, and migration guard table",
        new Date().toISOString(),
      )
      .run();

    const after = await inspectMigrationHealth(db);
    const createdTables = before.missingReliabilityTables.filter(
      (t) => !after.missingReliabilityTables.includes(t),
    );

    const ok = after.auditTableReady && after.mediaIntegrityReady && after.migrationsLogReady;
    return {
      ok,
      createdTables,
      health: after,
      message: ok
        ? "已安全补齐操作审计与媒体校验数据表，现有站点内容完全不受影响。"
        : "部分安全数据表未能自动创建，请使用数据库升级命令手动执行最新迁移脚本。",
    };
  } catch {
    const after = await inspectMigrationHealth(db);
    return {
      ok: false,
      createdTables: [],
      health: after,
      message: "初始化安全数据表时出现异常，请检查数据库写入权限或手动执行最新迁移脚本。",
    };
  }
}
