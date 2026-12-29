/**
 * Tonalis Press — Modular Safe Backup Dry-Run & Transactional Restore Hono Routes
 * Enforces structured validation, diff previewing, automatic pre-import snapshot rollback,
 * targeted edge cache invalidation, and redacted audit trail recording.
 */
import type { Hono } from "hono";
import { purgePageRelatedCaches } from "../cache";
import { listPages, listTaxonomies } from "../db";
import {
  dryRunBackupImport,
  executeSafeBackupImport,
  hashAuditActorIp,
  recordAdminAudit,
  type BackupImportMode,
} from "../security/index";
import type { SecurityRouteEnv } from "./security-routes";

const MAX_BACKUP_REQUEST_BYTES = 12 * 1024 * 1024; // 12 MB request guard

export interface BackupRoutesDeps<TEnv extends SecurityRouteEnv = SecurityRouteEnv> {
  getSessionSecret?: (env: TEnv) => string;
  purgeCaches?: (origin: string, slugs: string[], tagSlugs: string[]) => Promise<void>;
}

interface ParsedBackupPayload {
  mode: BackupImportMode;
  bundle: unknown;
  confirmReplace?: boolean;
}

function resolveSessionSecret<TEnv extends SecurityRouteEnv>(
  env: TEnv,
  deps?: BackupRoutesDeps<TEnv>,
): string {
  if (deps?.getSessionSecret) {
    return deps.getSessionSecret(env);
  }
  return env.SESSION_SECRET || env.ADMIN_PASSWORD || "";
}

async function parseBackupRequestBody(
  request: Request,
): Promise<{ ok: true; payload: ParsedBackupPayload } | { ok: false; status: 400 | 413; error: string }> {
  const contentLengthHeader = request.headers.get("Content-Length");
  if (contentLengthHeader) {
    const declaredBytes = Number.parseInt(contentLengthHeader, 10);
    if (Number.isFinite(declaredBytes) && declaredBytes > MAX_BACKUP_REQUEST_BYTES) {
      return {
        ok: false,
        status: 413,
        error: "备份文件体积超过 12 MB 限制，请检查文件是否正确后再试。",
      };
    }
  }

  let rawText: string;
  try {
    rawText = await request.text();
  } catch {
    return {
      ok: false,
      status: 400,
      error: "读取备份请求内容失败，请重新选择备份文件后再试。",
    };
  }

  if (new TextEncoder().encode(rawText).byteLength > MAX_BACKUP_REQUEST_BYTES) {
    return {
      ok: false,
      status: 413,
      error: "备份文件体积超过 12 MB 限制，请压缩或精简内容后再导入。",
    };
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(rawText) as unknown;
  } catch {
    return {
      ok: false,
      status: 400,
      error: "备份文件内容不是有效的格式，请确认选择了完整的站内导出备份文件。",
    };
  }

  if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) {
    return {
      ok: false,
      status: 400,
      error: "备份数据结构无效，请使用本系统导出的标准备份文件。",
    };
  }

  const record = parsed as Record<string, unknown>;
  const mode: BackupImportMode = record.mode === "replace" ? "replace" : "merge";
  const bundle = "bundle" in record && record.bundle !== undefined ? record.bundle : parsed;
  const confirmReplace =
    typeof record.confirmReplace === "boolean" ? record.confirmReplace : undefined;

  return {
    ok: true,
    payload: {
      mode,
      bundle,
      confirmReplace,
    },
  };
}

/**
 * Registers safe backup dry-run preview and transactional restore endpoints.
 */
export function registerBackupAdminRoutes<TEnv extends SecurityRouteEnv>(
  app: Hono<{ Bindings: TEnv }>,
  deps?: BackupRoutesDeps<TEnv>,
): void {
  // 1. Read-Only Backup Validation & Entity-Level Diff Planner
  app.post("/api/admin/backup/dry-run", async (c) => {
    const parsed = await parseBackupRequestBody(c.req.raw);
    if (!parsed.ok) {
      return c.json({ ok: false, error: parsed.error }, parsed.status);
    }

    const { mode, bundle } = parsed.payload;
    const report = await dryRunBackupImport(c.env.DB, bundle, mode);

    const secret = resolveSessionSecret(c.env, deps);
    const actorIpHash = await hashAuditActorIp(c.req.raw, secret);
    const modeLabel = mode === "replace" ? "覆盖模式" : "合并模式";

    await recordAdminAudit(c.env.DB, {
      action: "backup.dry_run",
      category: "backup",
      outcome: report.valid ? "success" : "failure",
      actorIpHash,
      targetType: "backup",
      summary: report.valid
        ? `完成备份导入预检（${modeLabel}）：预计新增 ${report.totals.add} 项、更新 ${report.totals.update} 项、移除 ${report.totals.remove} 项`
        : `备份导入预检未通过（${modeLabel}）：共发现 ${report.issues.length} 处校验问题`,
      details: {
        mode,
        valid: report.valid,
        bundleVersion: report.bundleVersion,
        totals: report.totals,
        issueCount: report.issues.length,
        destructiveCount: report.destructiveImpact.length,
      },
    });

    return c.json({ ok: true, report });
  });

  // 2. Transactional Safe Backup Restore with Automatic Rollback & Edge Cache Purge
  app.post("/api/admin/backup/import-safe", async (c) => {
    const parsed = await parseBackupRequestBody(c.req.raw);
    if (!parsed.ok) {
      return c.json({ ok: false, error: parsed.error }, parsed.status);
    }

    const { mode, bundle, confirmReplace } = parsed.payload;
    const secret = resolveSessionSecret(c.env, deps);
    const actorIpHash = await hashAuditActorIp(c.req.raw, secret);

    if (mode === "replace" && confirmReplace === false) {
      await recordAdminAudit(c.env.DB, {
        action: "backup.import",
        category: "backup",
        outcome: "blocked",
        actorIpHash,
        targetType: "backup",
        summary: "未确认覆盖风险提示，已拦截覆盖模式备份恢复",
        details: { mode, reason: "confirmReplace_false" },
      });
      return c.json(
        {
          ok: false,
          error: "覆盖模式会替换现有站点数据，请先勾选确认风险后再执行恢复。",
        },
        400,
      );
    }

    const existingPages = await listPages(c.env.DB);
    const existingTaxonomies = await listTaxonomies(c.env.DB);

    const result = await executeSafeBackupImport(c.env.DB, bundle, mode);
    const modeLabel = mode === "replace" ? "覆盖模式" : "合并模式";

    if (result.ok) {
      const [newPages, newTaxonomies] = await Promise.all([
        listPages(c.env.DB),
        listTaxonomies(c.env.DB),
      ]);
      const allSlugs = Array.from(
        new Set([...existingPages.map((p) => p.slug), ...newPages.map((p) => p.slug)]),
      );
      const allTagSlugs = Array.from(
        new Set([
          ...existingTaxonomies.map((t) => t.slug),
          ...newTaxonomies.map((t) => t.slug),
        ]),
      );
      const origin = new URL(c.req.url).origin;
      const purgeFn = deps?.purgeCaches ?? purgePageRelatedCaches;
      await purgeFn(origin, allSlugs, allTagSlugs);
    }

    await recordAdminAudit(c.env.DB, {
      action: "backup.import",
      category: "backup",
      outcome: result.ok ? "success" : "failure",
      actorIpHash,
      targetType: "backup",
      summary: result.ok
        ? `成功执行站点备份恢复（${modeLabel}）：已恢复 ${result.applied?.pages ?? 0} 个页面与站点配置`
        : result.rolledBack
          ? `备份恢复过程中出现异常，已自动回滚至恢复前状态（${modeLabel}）`
          : `备份恢复未通过校验，未改动当前站点数据（${modeLabel}）`,
      details: {
        mode,
        ok: result.ok,
        rolledBack: result.rolledBack,
        applied: result.applied,
        issueCount: result.report.issues.length,
      },
    });

    if (!result.ok) {
      return c.json(
        {
          ok: false,
          mode,
          error:
            result.error ||
            (result.rolledBack
              ? "恢复备份时发生异常，系统已自动回滚到操作前的数据状态，请检查备份文件后重试。"
              : "备份文件未通过安全校验，未写入任何数据，请修正提示的问题后再试。"),
          result,
        },
        400,
      );
    }

    return c.json({
      ok: true,
      mode,
      result,
    });
  });
}
