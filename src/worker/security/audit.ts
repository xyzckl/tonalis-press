/**
 * Tonalis Press — Admin Operation Audit Trail Engine
 * Backed by `admin_audit_logs` (migration 0005) with irreversible actor IP hashing,
 * automatic deep secret redaction, bounded retention pruning, and graceful fallback.
 */
import type {
  AuditCategory,
  AuditLogEntry,
  AuditLogQueryResult,
  AuditOutcome,
} from "../../shared/types";
import { redactUrlCredentials, sanitizeAuditDetails } from "./redaction";

export const AUDIT_RETENTION_DAYS = 90;
export const AUDIT_MAX_ENTRIES = 5000;

const VALID_CATEGORIES = new Set<AuditCategory>([
  "auth",
  "page",
  "settings",
  "security",
  "media",
  "backup",
  "system",
]);

const VALID_OUTCOMES = new Set<AuditOutcome>(["success", "failure", "blocked"]);

interface AuditLogRow {
  id: string;
  action: string;
  category: AuditCategory;
  outcome: AuditOutcome;
  actor_ip_hash: string;
  target_type: string;
  target_id: string;
  summary: string;
  details_json: string;
  created_at: string;
}

export interface RecordAdminAuditInput {
  action: string;
  category: AuditCategory;
  outcome: AuditOutcome;
  actorIpHash?: string;
  targetType?: string;
  targetId?: string;
  summary?: string;
  details?: Record<string, unknown>;
  createdAt?: string;
}

export interface AuditLogQueryFilter {
  category?: AuditCategory | "all";
  outcome?: AuditOutcome | "all";
  action?: string;
  search?: string;
  sinceDays?: number;
  limit?: number;
  offset?: number;
}

export interface PruneAuditOptions {
  retentionDays?: number;
  maxEntries?: number;
  batchSize?: number;
}

export interface PruneAuditResult {
  deletedExpired: number;
  deletedOverflow: number;
}

export interface AuditActivitySummary {
  success24h: number;
  failure24h: number;
  blocked24h: number;
  lastLoginAt: string | null;
  lastExportAt: string | null;
  lastImportAt: string | null;
  totalLogs: number;
}

const AUDIT_ACTION_LABELS: Record<string, string> = {
  "auth.login": "管理员登录成功",
  "auth.login_success": "管理员登录成功",
  "auth.login_failed": "管理员登录失败",
  "auth.login_failure": "管理员登录失败",
  "auth.login_blocked": "管理员登录被限流拦截",
  "auth.logout": "管理员退出登录",
  "page.create": "新建页面",
  "page.update": "更新页面内容",
  "page.publish": "发布页面",
  "page.unpublish": "取消发布页面",
  "page.delete": "删除页面",
  "page.duplicate": "复制页面",
  "page.restore": "恢复页面历史版本",
  "settings.update": "更新站点设置",
  "settings.setup": "完成站点初始化",
  "security.access_rule.save": "保存访问控制规则",
  "security.access_rule.upsert": "保存访问控制规则",
  "security.access_rule.update": "更新访问控制规则",
  "security.access_rules.update": "更新访问控制规则",
  "security.access_rule.delete": "删除访问控制规则",
  "security.error_page.update": "更新自定义错误页面",
  "security.error_pages.update": "更新自定义错误页面",
  "security.redirect.save": "保存跳转规则",
  "security.redirect.delete": "删除跳转规则",
  "security.verification_file.save": "保存站点验证文件",
  "security.verification_file.delete": "删除站点验证文件",
  "media.upload": "上传图片资源",
  "media.external": "添加外部图片链接",
  "media.delete": "删除媒体资源",
  "backup.dry_run": "预检备份导入差异",
  "backup.export": "导出站点备份",
  "backup.import": "导入并恢复站点备份",
  "system.migration_check": "检查数据表结构",
  "system.migration_bootstrap": "初始化安全与日志数据表",
  "system.audit_prune": "清理过期操作日志",
};

function normalizeCategory(raw: string): AuditCategory {
  return VALID_CATEGORIES.has(raw as AuditCategory) ? (raw as AuditCategory) : "system";
}

function normalizeOutcome(raw: string): AuditOutcome {
  return VALID_OUTCOMES.has(raw as AuditOutcome) ? (raw as AuditOutcome) : "success";
}

function parseDetailsJson(raw: string | null | undefined): Record<string, unknown> {
  if (!raw) return {};
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (typeof parsed === "object" && parsed !== null && !Array.isArray(parsed)) {
      return parsed as Record<string, unknown>;
    }
    return {};
  } catch {
    return {};
  }
}

function mapAuditRow(row: AuditLogRow): AuditLogEntry {
  return {
    id: row.id,
    action: row.action,
    category: normalizeCategory(row.category),
    outcome: normalizeOutcome(row.outcome),
    actorIpHash: row.actor_ip_hash ?? "",
    targetType: row.target_type ?? "",
    targetId: row.target_id ?? "",
    summary: row.summary ?? "",
    details: parseDetailsJson(row.details_json),
    createdAt: row.created_at,
  };
}

function bytesToHex(bytes: Uint8Array): string {
  let out = "";
  for (let i = 0; i < bytes.length; i++) {
    out += (bytes[i] ?? 0).toString(16).padStart(2, "0");
  }
  return out;
}

/**
 * Produces a compact, irreversible, salted HMAC-SHA256 truncated hash of the requester IP.
 * Raw client IP addresses are NEVER persisted in audit logs.
 */
export async function hashAuditActorIp(request: Request, secret?: string): Promise<string> {
  const ip =
    request.headers.get("CF-Connecting-IP")?.trim() ||
    request.headers.get("X-Forwarded-For")?.split(",")[0]?.trim() ||
    "unknown";

  const encoder = new TextEncoder();
  const payload = encoder.encode(`tp-audit-actor-ip:v1:${ip}`);

  if (secret && secret.trim().length > 0) {
    const keyMaterial = await crypto.subtle.digest("SHA-256", encoder.encode(`tp-audit-key:${secret}`));
    const hmacKey = await crypto.subtle.importKey(
      "raw",
      keyMaterial,
      { name: "HMAC", hash: "SHA-256" },
      false,
      ["sign"],
    );
    const sig = await crypto.subtle.sign("HMAC", hmacKey, payload);
    return bytesToHex(new Uint8Array(sig)).slice(0, 16);
  }

  const digest = await crypto.subtle.digest("SHA-256", payload);
  return bytesToHex(new Uint8Array(digest)).slice(0, 16);
}

/**
 * Records a structured, deeply redacted admin audit entry.
 * Gracefully returns `null` if migration 0005 has not been applied yet.
 */
export async function recordAdminAudit(
  db: D1Database,
  input: RecordAdminAuditInput,
): Promise<AuditLogEntry | null> {
  const id = crypto.randomUUID();
  const action = (input.action || "system.unknown").trim().slice(0, 80);
  const category = normalizeCategory(input.category);
  const outcome = normalizeOutcome(input.outcome);
  const actorIpHash = (input.actorIpHash ?? "").trim().slice(0, 32);
  const targetType = (input.targetType ?? "").trim().slice(0, 64);
  const targetId = redactUrlCredentials((input.targetId ?? "").trim()).slice(0, 120);
  const summary = redactUrlCredentials(
    (input.summary || formatAuditActionLabel(action)).trim(),
  ).slice(0, 240);
  const details = sanitizeAuditDetails(input.details ?? {});
  const createdAt = input.createdAt || new Date().toISOString();

  try {
    await db
      .prepare(
        `INSERT INTO admin_audit_logs (
          id, action, category, outcome, actor_ip_hash,
          target_type, target_id, summary, details_json, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .bind(
        id,
        action,
        category,
        outcome,
        actorIpHash,
        targetType,
        targetId,
        summary,
        JSON.stringify(details),
        createdAt,
      )
      .run();

    return {
      id,
      action,
      category,
      outcome,
      actorIpHash,
      targetType,
      targetId,
      summary,
      details,
      createdAt,
    };
  } catch {
    // Graceful fallback when migration 0005 has not been applied yet
    return null;
  }
}

/**
 * Enforces retention window (default 90 days) and hard row cap (default 5,000 rows)
 * in bounded delete chunks so cleanup never times out on D1.
 */
export async function pruneAdminAuditLogs(
  db: D1Database,
  options: PruneAuditOptions = {},
): Promise<PruneAuditResult> {
  const retentionDays = Math.max(1, Math.min(3650, Math.floor(options.retentionDays ?? AUDIT_RETENTION_DAYS)));
  const maxEntries = Math.max(100, Math.min(50000, Math.floor(options.maxEntries ?? AUDIT_MAX_ENTRIES)));
  const batchSize = Math.max(50, Math.min(1000, Math.floor(options.batchSize ?? 500)));
  const maxIterations = 20;

  let deletedExpired = 0;
  let deletedOverflow = 0;

  try {
    const cutoffIso = new Date(Date.now() - retentionDays * 86_400_000).toISOString();

    for (let i = 0; i < maxIterations; i++) {
      const res = await db
        .prepare(
          `DELETE FROM admin_audit_logs
           WHERE id IN (
             SELECT id FROM admin_audit_logs
             WHERE created_at < ?
             ORDER BY created_at ASC
             LIMIT ?
           )`,
        )
        .bind(cutoffIso, batchSize)
        .run();

      const changes = Number(res.meta?.changes ?? 0);
      deletedExpired += changes;
      if (changes < batchSize) break;
    }

    const countRow = await db
      .prepare("SELECT COUNT(*) AS cnt FROM admin_audit_logs")
      .first<{ cnt: number }>();
    let excess = Math.max(0, Number(countRow?.cnt ?? 0) - maxEntries);

    for (let i = 0; i < maxIterations && excess > 0; i++) {
      const chunk = Math.min(batchSize, excess);
      const res = await db
        .prepare(
          `DELETE FROM admin_audit_logs
           WHERE id IN (
             SELECT id FROM admin_audit_logs
             ORDER BY created_at ASC
             LIMIT ?
           )`,
        )
        .bind(chunk)
        .run();

      const changes = Number(res.meta?.changes ?? 0);
      deletedOverflow += changes;
      excess -= changes;
      if (changes < chunk) break;
    }
  } catch {
    return { deletedExpired: 0, deletedOverflow: 0 };
  }

  return { deletedExpired, deletedOverflow };
}

function escapeLikePattern(input: string): string {
  return input.replace(/[\\%_]/g, (ch) => `\\${ch}`);
}

/**
 * Queries admin audit logs with pagination and parameterized filtering.
 */
export async function queryAdminAuditLogs(
  db: D1Database,
  filter: AuditLogQueryFilter = {},
): Promise<AuditLogQueryResult> {
  const limit = Math.max(1, Math.min(200, Math.floor(filter.limit ?? 50)));
  const offset = Math.max(0, Math.floor(filter.offset ?? 0));

  const conditions: string[] = [];
  const params: unknown[] = [];

  if (filter.category && filter.category !== "all" && VALID_CATEGORIES.has(filter.category)) {
    conditions.push("category = ?");
    params.push(filter.category);
  }

  if (filter.outcome && filter.outcome !== "all" && VALID_OUTCOMES.has(filter.outcome)) {
    conditions.push("outcome = ?");
    params.push(filter.outcome);
  }

  const trimmedAction = filter.action?.trim();
  if (trimmedAction) {
    conditions.push("action = ?");
    params.push(trimmedAction.slice(0, 80));
  }

  if (typeof filter.sinceDays === "number" && Number.isFinite(filter.sinceDays) && filter.sinceDays > 0) {
    const clampedDays = Math.min(3650, filter.sinceDays);
    const sinceIso = new Date(Date.now() - clampedDays * 86_400_000).toISOString();
    conditions.push("created_at >= ?");
    params.push(sinceIso);
  }

  const trimmedSearch = filter.search?.trim();
  if (trimmedSearch) {
    const pattern = `%${escapeLikePattern(trimmedSearch.slice(0, 100))}%`;
    conditions.push(
      "(action LIKE ? ESCAPE '\\' OR summary LIKE ? ESCAPE '\\' OR target_type LIKE ? ESCAPE '\\' OR target_id LIKE ? ESCAPE '\\')",
    );
    params.push(pattern, pattern, pattern, pattern);
  }

  const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(" AND ")}` : "";

  try {
    const [countRow, listRes] = await Promise.all([
      db
        .prepare(`SELECT COUNT(*) AS cnt FROM admin_audit_logs ${whereClause}`)
        .bind(...params)
        .first<{ cnt: number }>(),
      db
        .prepare(
          `SELECT id, action, category, outcome, actor_ip_hash,
                  target_type, target_id, summary, details_json, created_at
           FROM admin_audit_logs
           ${whereClause}
           ORDER BY created_at DESC
           LIMIT ? OFFSET ?`,
        )
        .bind(...params, limit, offset)
        .all<AuditLogRow>(),
    ]);

    return {
      items: (listRes.results ?? []).map(mapAuditRow),
      total: Number(countRow?.cnt ?? 0),
      retentionDays: AUDIT_RETENTION_DAYS,
      maxEntries: AUDIT_MAX_ENTRIES,
    };
  } catch {
    return {
      items: [],
      total: 0,
      retentionDays: AUDIT_RETENTION_DAYS,
      maxEntries: AUDIT_MAX_ENTRIES,
    };
  }
}

/**
 * Summarizes 24-hour login activity, last login timestamp, recent backup activity, and total log count.
 */
export async function summarizeAuditActivity(db: D1Database): Promise<AuditActivitySummary> {
  const since24h = new Date(Date.now() - 86_400_000).toISOString();

  try {
    const [auth24hRes, lastLoginRow, lastExportRow, lastImportRow, totalRow] = await Promise.all([
      db
        .prepare(
          `SELECT outcome, COUNT(*) AS cnt
           FROM admin_audit_logs
           WHERE category = 'auth'
             AND action LIKE 'auth.login%'
             AND created_at >= ?
           GROUP BY outcome`,
        )
        .bind(since24h)
        .all<{ outcome: AuditOutcome; cnt: number }>(),
      db
        .prepare(
          `SELECT created_at
           FROM admin_audit_logs
           WHERE category = 'auth'
             AND outcome = 'success'
             AND action LIKE 'auth.login%'
           ORDER BY created_at DESC
           LIMIT 1`,
        )
        .first<{ created_at: string }>(),
      db
        .prepare(
          `SELECT created_at
           FROM admin_audit_logs
           WHERE category = 'backup'
             AND outcome = 'success'
             AND action = 'backup.export'
           ORDER BY created_at DESC
           LIMIT 1`,
        )
        .first<{ created_at: string }>(),
      db
        .prepare(
          `SELECT created_at
           FROM admin_audit_logs
           WHERE category = 'backup'
             AND outcome = 'success'
             AND action = 'backup.import'
           ORDER BY created_at DESC
           LIMIT 1`,
        )
        .first<{ created_at: string }>(),
      db.prepare("SELECT COUNT(*) AS cnt FROM admin_audit_logs").first<{ cnt: number }>(),
    ]);

    let success24h = 0;
    let failure24h = 0;
    let blocked24h = 0;
    for (const row of auth24hRes.results ?? []) {
      const count = Number(row.cnt ?? 0);
      if (row.outcome === "success") success24h += count;
      else if (row.outcome === "failure") failure24h += count;
      else if (row.outcome === "blocked") blocked24h += count;
    }

    return {
      success24h,
      failure24h,
      blocked24h,
      lastLoginAt: lastLoginRow?.created_at ?? null,
      lastExportAt: lastExportRow?.created_at ?? null,
      lastImportAt: lastImportRow?.created_at ?? null,
      totalLogs: Number(totalRow?.cnt ?? 0),
    };
  } catch {
    return {
      success24h: 0,
      failure24h: 0,
      blocked24h: 0,
      lastLoginAt: null,
      lastExportAt: null,
      lastImportAt: null,
      totalLogs: 0,
    };
  }
}

/**
 * Returns a plain-Chinese human-readable label for any admin audit action identifier.
 */
export function formatAuditActionLabel(action: string): string {
  const normalized = action.trim().toLowerCase();
  const exact = AUDIT_ACTION_LABELS[normalized];
  if (exact) return exact;

  if (normalized.startsWith("auth.")) return "登录与会话操作";
  if (normalized.startsWith("page.")) return "页面内容管理";
  if (normalized.startsWith("settings.")) return "站点配置变更";
  if (normalized.startsWith("security.")) return "安全策略变更";
  if (normalized.startsWith("media.")) return "媒体资源管理";
  if (normalized.startsWith("backup.")) return "站点备份与恢复";
  if (normalized.startsWith("system.")) return "系统维护操作";
  return "其他后台操作";
}
