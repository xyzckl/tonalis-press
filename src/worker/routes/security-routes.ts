/**
 * Tonalis Press — Modular Admin Security & Data Reliability Hono Routes
 * Mounts posture diagnostics, audit log query & pruning, database integrity check & safe repair,
 * full-site content safety scanner, and idempotent reliability migration bootstrap.
 * Assumes `/api/admin/*` authentication and CSRF origin verification middleware is active.
 */
import type { Hono } from "hono";
import type { AuditCategory, AuditOutcome } from "../../shared/types";
import { getSiteSettings, listPages, listRedirects } from "../db";
import { buildSecurityHeaders, extractSessionCookie } from "../security";
import {
  auditCspAndHeaders,
  clearExpiredLockouts,
  ensureReliabilityTablesSafe,
  evaluateSecurityPosture,
  hashAuditActorIp,
  inspectSessionTokenMetadata,
  pruneAdminAuditLogs,
  queryAdminAuditLogs,
  recordAdminAudit,
  repairSafeIntegrityIssues,
  runDatabaseIntegrityCheck,
  scanSiteContentSafety,
  type AuditLogQueryFilter,
  type SecurityPostureEnv,
} from "../security/index";

export interface SecurityRouteEnv extends SecurityPostureEnv {
  DB: D1Database;
}

export interface SecurityRoutesDeps<TEnv extends SecurityRouteEnv = SecurityRouteEnv> {
  getSessionSecret?: (env: TEnv) => string;
}

const VALID_AUDIT_CATEGORIES = new Set<AuditCategory>([
  "auth",
  "page",
  "settings",
  "security",
  "media",
  "backup",
  "system",
]);

const VALID_AUDIT_OUTCOMES = new Set<AuditOutcome>(["success", "failure", "blocked"]);

function resolveSessionSecret<TEnv extends SecurityRouteEnv>(
  env: TEnv,
  deps?: SecurityRoutesDeps<TEnv>,
): string {
  if (deps?.getSessionSecret) {
    return deps.getSessionSecret(env);
  }
  return env.SESSION_SECRET || env.ADMIN_PASSWORD || "";
}

function parseOptionalInt(raw: string | undefined): number | undefined {
  if (!raw || !raw.trim()) return undefined;
  const parsed = Number.parseInt(raw.trim(), 10);
  return Number.isFinite(parsed) ? parsed : undefined;
}

/**
 * Registers all Phase 7 enterprise security & data reliability admin API endpoints.
 */
export function registerSecurityAdminRoutes<TEnv extends SecurityRouteEnv>(
  app: Hono<{ Bindings: TEnv }>,
  deps?: SecurityRoutesDeps<TEnv>,
): void {
  // 1. Zero-Secret Security Posture + Active Session Metadata + Active Header Audit
  app.get("/api/admin/security/posture", async (c) => {
    const secret = resolveSessionSecret(c.env, deps);
    const sessionCookie = extractSessionCookie(c.req.raw);
    const isHttps = c.req.url.startsWith("https://");

    const [report, session] = await Promise.all([
      evaluateSecurityPosture(c.env.DB, c.env, c.req.url),
      inspectSessionTokenMetadata(sessionCookie, secret),
    ]);

    const activeHeaders = buildSecurityHeaders({
      requestUrl: c.req.url,
      isAdmin: true,
    });
    const headerAudit = auditCspAndHeaders(activeHeaders, {
      isHttps,
      isAdmin: true,
    });

    return c.json({
      report,
      session,
      headerAudit,
    });
  });

  // 2. Parameterized Admin Audit Trail Query
  app.get("/api/admin/security/audit-logs", async (c) => {
    const rawCategory = c.req.query("category")?.trim().toLowerCase() ?? "";
    const rawOutcome = c.req.query("outcome")?.trim().toLowerCase() ?? "";
    const rawAction = c.req.query("action")?.trim() ?? "";
    const rawSearch = c.req.query("search")?.trim() ?? "";

    const filter: AuditLogQueryFilter = {
      category:
        rawCategory === "all" || rawCategory === ""
          ? "all"
          : VALID_AUDIT_CATEGORIES.has(rawCategory as AuditCategory)
            ? (rawCategory as AuditCategory)
            : "all",
      outcome:
        rawOutcome === "all" || rawOutcome === ""
          ? "all"
          : VALID_AUDIT_OUTCOMES.has(rawOutcome as AuditOutcome)
            ? (rawOutcome as AuditOutcome)
            : "all",
      action: rawAction || undefined,
      search: rawSearch || undefined,
      limit: parseOptionalInt(c.req.query("limit")),
      offset: parseOptionalInt(c.req.query("offset")),
      sinceDays: parseOptionalInt(c.req.query("sinceDays")),
    };

    const result = await queryAdminAuditLogs(c.env.DB, filter);
    return c.json(result);
  });

  // 3. Prune Expired / Overflow Audit Logs & Expired Stale Login Lockouts
  app.post("/api/admin/security/audit-logs/prune", async (c) => {
    let body: { retentionDays?: number; maxEntries?: number } = {};
    try {
      const parsed = (await c.req.json()) as unknown;
      if (typeof parsed === "object" && parsed !== null && !Array.isArray(parsed)) {
        body = parsed as typeof body;
      }
    } catch {
      // Allow empty POST body with safe policy defaults
    }

    const [pruned, clearedLockouts] = await Promise.all([
      pruneAdminAuditLogs(c.env.DB, {
        retentionDays: typeof body.retentionDays === "number" ? body.retentionDays : undefined,
        maxEntries: typeof body.maxEntries === "number" ? body.maxEntries : undefined,
      }),
      clearExpiredLockouts(c.env.DB),
    ]);

    const secret = resolveSessionSecret(c.env, deps);
    const actorIpHash = await hashAuditActorIp(c.req.raw, secret);
    const totalAuditRemoved = pruned.deletedExpired + pruned.deletedOverflow;

    await recordAdminAudit(c.env.DB, {
      action: "system.audit_prune",
      category: "system",
      outcome: "success",
      actorIpHash,
      targetType: "audit_log",
      summary: `清理过期与超限审计日志 ${totalAuditRemoved} 条，过期登录冷却记录 ${clearedLockouts.removedCount} 条`,
      details: {
        deletedExpired: pruned.deletedExpired,
        deletedOverflow: pruned.deletedOverflow,
        clearedLockouts: clearedLockouts.removedCount,
      },
    });

    return c.json({
      ok: true,
      pruned,
      clearedLockouts,
    });
  });

  // 4. Read-Only Database Integrity Diagnostics
  app.get("/api/admin/security/integrity", async (c) => {
    const report = await runDatabaseIntegrityCheck(c.env.DB);
    return c.json({ report });
  });

  // 5. Safe Non-Destructive Integrity Repair (Orphans, Expired Lockouts, Log Retention, Missing Tables)
  app.post("/api/admin/security/integrity/repair", async (c) => {
    const result = await repairSafeIntegrityIssues(c.env.DB);
    const secret = resolveSessionSecret(c.env, deps);
    const actorIpHash = await hashAuditActorIp(c.req.raw, secret);

    await recordAdminAudit(c.env.DB, {
      action: "system.integrity_repair",
      category: "system",
      outcome: result.ok ? "success" : "failure",
      actorIpHash,
      targetType: "system",
      summary: result.summary,
      details: {
        cleanedOrphans: result.cleanedOrphans,
        clearedExpiredLockouts: result.clearedExpiredLockouts,
        prunedAuditLogs: result.prunedAuditLogs,
        bootstrappedTables: result.bootstrappedTables,
        postScore: result.postReport.score,
      },
    });

    return c.json({ ok: result.ok, result });
  });

  // 6. Full-Site Content Safety & Link Integrity Scan
  app.get("/api/admin/security/content-scan", async (c) => {
    const [pages, settings, redirects] = await Promise.all([
      listPages(c.env.DB),
      getSiteSettings(c.env.DB),
      listRedirects(c.env.DB),
    ]);

    const report = scanSiteContentSafety(pages, settings, redirects);
    return c.json({ report });
  });

  // 7. Additive Idempotent Reliability Tables Bootstrap (Migration 0005)
  app.post("/api/admin/security/migrations/bootstrap", async (c) => {
    const result = await ensureReliabilityTablesSafe(c.env.DB);
    const secret = resolveSessionSecret(c.env, deps);
    const actorIpHash = await hashAuditActorIp(c.req.raw, secret);

    await recordAdminAudit(c.env.DB, {
      action: "system.migration_bootstrap",
      category: "system",
      outcome: result.ok ? "success" : "failure",
      actorIpHash,
      targetType: "system",
      summary: result.message,
      details: {
        createdTables: result.createdTables,
        currentVersion: result.health.currentVersion,
      },
    });

    return c.json({ ok: result.ok, result }, result.ok ? 200 : 500);
  });
}
