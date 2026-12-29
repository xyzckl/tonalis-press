/**
 * Tonalis Press — Zero-Secret Security Posture & Health Evaluator
 * Audits authentication strength, HTTPS, public domain, media protection, access rules,
 * rate-limit lockouts, audit logs, backup freshness, and schema health without EVER echoing secrets
 * or exposing internal environment variable names.
 */
import type { SecurityPostureCheck, SecurityPostureReport } from "../../shared/types";
import { validateExternalHttpsUrl } from "../../shared/validation";
import { isWeakOrPlaceholderSecret } from "../security";
import {
  AUDIT_MAX_ENTRIES,
  AUDIT_RETENTION_DAYS,
  summarizeAuditActivity,
} from "./audit";
import { isSafeRegexPattern } from "./backup-validator";
import { MEDIA_SECURITY_LIMITS } from "./media-security";
import { inspectMigrationHealth } from "./migration-guard";
import { getRateLimitStats } from "./rate-limit-policy";

export interface SecurityPostureEnv {
  ADMIN_PASSWORD?: string;
  SESSION_SECRET?: string;
  TURNSTILE_SITE_KEY?: string;
  TURNSTILE_SECRET_KEY?: string;
  MEDIA?: R2Bucket;
}

interface WeightedCheck {
  weight: number;
  check: SecurityPostureCheck;
}

function isLocalhostUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl);
    const host = parsed.hostname.toLowerCase();
    return host === "localhost" || host === "127.0.0.1" || host === "::1" || host.endsWith(".localhost");
  } catch {
    return false;
  }
}

async function readSiteUrlSafe(db: D1Database): Promise<string> {
  try {
    const row = await db
      .prepare("SELECT site_url FROM site_settings WHERE id = ? LIMIT 1")
      .bind("default")
      .first<{ site_url: string }>();
    return (row?.site_url ?? "").trim();
  } catch {
    return "";
  }
}

async function readMediaCountSafe(db: D1Database): Promise<number> {
  try {
    const row = await db.prepare("SELECT COUNT(*) AS cnt FROM media_library").first<{ cnt: number }>();
    return Number(row?.cnt ?? 0);
  } catch {
    return 0;
  }
}

async function readAccessRulesSummarySafe(db: D1Database): Promise<{
  total: number;
  enabled: number;
  unsafeRegexCount: number;
}> {
  try {
    const res = await db
      .prepare("SELECT enabled, match_mode, pattern FROM access_rules")
      .all<{ enabled: number; match_mode: string; pattern: string }>();
    const rows = res.results ?? [];
    let enabled = 0;
    let unsafeRegexCount = 0;
    for (const row of rows) {
      if (row.enabled === 1) enabled++;
      if (row.match_mode === "regex") {
        const check = isSafeRegexPattern(row.pattern ?? "");
        if (!check.safe) unsafeRegexCount++;
      }
    }
    return { total: rows.length, enabled, unsafeRegexCount };
  } catch {
    return { total: 0, enabled: 0, unsafeRegexCount: 0 };
  }
}

/**
 * Evaluates the site's overall security posture and data reliability health.
 * Never returns or logs raw secrets, credentials, or internal environment variable names.
 */
export async function evaluateSecurityPosture(
  db: D1Database,
  env: SecurityPostureEnv,
  requestUrl: string,
): Promise<SecurityPostureReport> {
  const [auditSummary, rateStats, migrationHealth, siteUrl, mediaCount, accessSummary] = await Promise.all([
    summarizeAuditActivity(db),
    getRateLimitStats(db),
    inspectMigrationHealth(db),
    readSiteUrlSafe(db),
    readMediaCountSafe(db),
    readAccessRulesSummarySafe(db),
  ]);

  const weightedChecks: WeightedCheck[] = [];

  // 1. Admin login password strength (weight 16)
  const adminPwRaw = env.ADMIN_PASSWORD?.trim() ?? "";
  if (isWeakOrPlaceholderSecret(adminPwRaw)) {
    weightedChecks.push({
      weight: 16,
      check: {
        id: "admin_password",
        title: "管理员登录密码",
        status: "error",
        summary: "管理员登录密码尚未配置或强度不足，存在被轻易猜解的风险。",
        recommendation: "请在托管平台的密钥设置中配置至少 12 位包含字母、数字和符号的独立随机密码，并重新部署生效。",
      },
    });
  } else if (adminPwRaw.length < 12) {
    weightedChecks.push({
      weight: 16,
      check: {
        id: "admin_password",
        title: "管理员登录密码",
        status: "warning",
        summary: "管理员登录密码已启用，但字符长度偏短，抗暴力猜解能力有限。",
        recommendation: "建议将管理员密码升级为 16 位以上的随机高强度密码。",
      },
    });
  } else {
    weightedChecks.push({
      weight: 16,
      check: {
        id: "admin_password",
        title: "管理员登录密码",
        status: "pass",
        summary: "管理员登录密码已配置且强度符合安全要求。",
        recommendation: "建议定期轮换密码，且不要与其他网站共用相同口令。",
      },
    });
  }

  // 2. Session signing secret strength & separation (weight 16)
  const sessionSecretRaw = env.SESSION_SECRET?.trim() ?? "";
  if (isWeakOrPlaceholderSecret(sessionSecretRaw)) {
    weightedChecks.push({
      weight: 16,
      check: {
        id: "session_secret",
        title: "登录会话签名密钥",
        status: "error",
        summary: "独立的登录会话签名密钥尚未配置或强度不足，可能影响后台会话防伪安全。",
        recommendation: "请在托管平台中单独配置一组 32 位以上的随机高强度签名密钥，与管理员密码分开保管。",
      },
    });
  } else if (adminPwRaw && sessionSecretRaw === adminPwRaw) {
    weightedChecks.push({
      weight: 16,
      check: {
        id: "session_secret",
        title: "登录会话签名密钥",
        status: "warning",
        summary: "会话签名密钥当前与管理员登录密码相同，缺少密钥隔离。",
        recommendation: "请为会话签名单独生成一组全新的随机密钥，使密码修改与会话签发相互独立。",
      },
    });
  } else if (sessionSecretRaw.length < 32) {
    weightedChecks.push({
      weight: 16,
      check: {
        id: "session_secret",
        title: "登录会话签名密钥",
        status: "warning",
        summary: "会话签名密钥已单独配置，但长度不足 32 位。",
        recommendation: "建议更换为 64 位随机十六进制字符串以获得更高的抗破解强度。",
      },
    });
  } else {
    weightedChecks.push({
      weight: 16,
      check: {
        id: "session_secret",
        title: "登录会话签名密钥",
        status: "pass",
        summary: "独立的登录会话签名密钥已启用且强度充足。",
        recommendation: "若怀疑登录态泄露，更换此密钥可立即让全部旧会话失效。",
      },
    });
  }

  // 3. HTTPS transport enforcement (weight 12)
  const isHttps = requestUrl.startsWith("https://");
  if (isHttps) {
    weightedChecks.push({
      weight: 12,
      check: {
        id: "https_enforcement",
        title: "加密传输保护",
        status: "pass",
        summary: "当前后台通过加密连接访问，已自动启用安全会话标记与传输保护响应头。",
        recommendation: "请在域名控制台保持强制加密访问，避免明文请求降级。",
      },
    });
  } else if (isLocalhostUrl(requestUrl)) {
    weightedChecks.push({
      weight: 12,
      check: {
        id: "https_enforcement",
        title: "加密传输保护",
        status: "warning",
        summary: "当前正通过本地调试地址访问，尚未启用加密传输。",
        recommendation: "本地开发完成后，请通过正式加密域名访问管理后台。",
      },
    });
  } else {
    weightedChecks.push({
      weight: 12,
      check: {
        id: "https_enforcement",
        title: "加密传输保护",
        status: "error",
        summary: "当前通过非加密连接访问后台，登录密码与操作内容可能被网络中间人窃取。",
        recommendation: "请立即为域名启用强制加密证书，并仅通过 https 网址登录后台。",
      },
    });
  }

  // 4. Public site domain configuration (weight 8)
  if (!siteUrl) {
    weightedChecks.push({
      weight: 8,
      check: {
        id: "public_site_url",
        title: "网站公开地址",
        status: "warning",
        summary: "尚未填写网站公开地址，站点地图、订阅源和社交分享卡片可能缺少完整域名。",
        recommendation: "请前往站点设置填写正式的公网加密网址，例如 https://example.com。",
      },
    });
  } else {
    const domainCheck = validateExternalHttpsUrl(siteUrl);
    if (domainCheck.valid) {
      weightedChecks.push({
        weight: 8,
        check: {
          id: "public_site_url",
          title: "网站公开地址",
          status: "pass",
          summary: "已配置有效的公网加密网站地址，可正确生成规范链接与站点地图。",
          recommendation: "更换主域名时请同步更新此项并检查旧地址跳转规则。",
        },
      });
    } else {
      weightedChecks.push({
        weight: 8,
        check: {
          id: "public_site_url",
          title: "网站公开地址",
          status: "warning",
          summary: "当前填写的网站公开地址不是有效的公网加密网址，可能影响外链分享与收录。",
          recommendation: "请前往站点设置，将网站公开地址修改为正式可访问的 https 域名。",
        },
      });
    }
  }

  // 5. Media storage & upload security guard (weight 8)
  const hasMediaBucket = Boolean(env.MEDIA);
  const quotaRatio = mediaCount / MEDIA_SECURITY_LIMITS.maxAssetsPerSite;
  if (!hasMediaBucket) {
    weightedChecks.push({
      weight: 8,
      check: {
        id: "media_storage_protection",
        title: "图片存储与上传校验",
        status: "warning",
        summary: "尚未挂载独立图片存储空间，目前仅可使用外部图片链接；上传安全检测规则已处于就绪状态。",
        recommendation: "如需直接在后台上传并托管图片，请在项目部署配置中绑定独立对象存储空间。",
      },
    });
  } else if (!migrationHealth.mediaIntegrityReady) {
    weightedChecks.push({
      weight: 8,
      check: {
        id: "media_storage_protection",
        title: "图片存储与上传校验",
        status: "warning",
        summary: "独立图片存储已启用，但图片校验指纹表尚未初始化，暂无法自动去重和记录尺寸信息。",
        recommendation: "请在安全中心执行一次数据表结构检查与补齐，以启用完整的图片完整性记录。",
      },
    });
  } else if (quotaRatio >= 0.85) {
    weightedChecks.push({
      weight: 8,
      check: {
        id: "media_storage_protection",
        title: "图片存储与上传校验",
        status: "warning",
        summary: `图片存储已使用 ${mediaCount} / ${MEDIA_SECURITY_LIMITS.maxAssetsPerSite} 个额度，接近站点上限。`,
        recommendation: "请前往媒体库清理不再使用的旧图片，为新内容预留足够空间。",
      },
    });
  } else {
    weightedChecks.push({
      weight: 8,
      check: {
        id: "media_storage_protection",
        title: "图片存储与上传校验",
        status: "pass",
        summary: `图片存储与上传防护运行正常，当前已存放 ${mediaCount} 个媒体资源，支持格式签名与矢量图净化检测。`,
        recommendation: "继续通过后台媒体库上传图片，避免直接引用不可信的外部图床。",
      },
    });
  }

  // 6. Edge access rules & pattern health (weight 8)
  if (accessSummary.unsafeRegexCount > 0) {
    weightedChecks.push({
      weight: 8,
      check: {
        id: "access_rules_health",
        title: "访问控制规则健康度",
        status: "error",
        summary: `检测到 ${accessSummary.unsafeRegexCount} 条访问规则的匹配表达式存在语法错误或高回溯风险。`,
        recommendation: "请前往安全设置检查并简化相关正则匹配规则，或改用更安全的包含匹配模式。",
      },
    });
  } else {
    weightedChecks.push({
      weight: 8,
      check: {
        id: "access_rules_health",
        title: "访问控制规则健康度",
        status: "pass",
        summary:
          accessSummary.total > 0
            ? `共配置 ${accessSummary.total} 条访问控制规则（已启用 ${accessSummary.enabled} 条），所有表达式均已通过安全校验。`
            : "当前未配置自定义访问拦截规则，站点处于标准开放访问状态。",
        recommendation: "新增规则后建议先使用内置测试工具验证匹配效果，避免误伤正常访客。",
      },
    });
  }

  // 7. Login rate-limit & brute-force defense (weight 10)
  const hasHumanVerify = Boolean(env.TURNSTILE_SITE_KEY?.trim() && env.TURNSTILE_SECRET_KEY?.trim());
  if (rateStats.activeLockouts > 0 || auditSummary.blocked24h >= 5) {
    weightedChecks.push({
      weight: 10,
      check: {
        id: "login_rate_limit",
        title: "登录防爆破与限流保护",
        status: "warning",
        summary: `当前有 ${rateStats.activeLockouts} 个来源处于登录冷却锁定中，近 24 小时拦截 ${auditSummary.blocked24h} 次异常尝试。`,
        recommendation: hasHumanVerify
          ? "登录限流与人机验证正在拦截异常请求，请检查操作日志确认是否存在持续试探。"
          : "建议查看操作日志排查异常登录来源，并考虑开启人机验证进一步增强防护。",
      },
    });
  } else if (auditSummary.failure24h >= 10) {
    weightedChecks.push({
      weight: 10,
      check: {
        id: "login_rate_limit",
        title: "登录防爆破与限流保护",
        status: "warning",
        summary: `近 24 小时记录到 ${auditSummary.failure24h} 次后台登录失败，请留意是否存在密码试探行为。`,
        recommendation: "请确认是否为本人输错密码；如有异常建议及时更换更高强度的管理员密码。",
      },
    });
  } else {
    weightedChecks.push({
      weight: 10,
      check: {
        id: "login_rate_limit",
        title: "登录防爆破与限流保护",
        status: "pass",
        summary: hasHumanVerify
          ? "登录失败指数退避限流与人机验证均已启用，近 24 小时未发现异常爆破迹象。"
          : "登录失败自动限流保护运行正常，近 24 小时无异常锁定记录。",
        recommendation: hasHumanVerify
          ? "保持现有登录防护配置即可。"
          : "如需额外防护，可在部署配置中接入人机验证组件。",
      },
    });
  }

  // 8. Audit trail table & retention health (weight 8)
  if (!migrationHealth.auditTableReady) {
    weightedChecks.push({
      weight: 8,
      check: {
        id: "audit_trail_health",
        title: "后台操作审计日志",
        status: "error",
        summary: "后台操作审计日志表尚未初始化，登录、改密与备份等关键操作暂无法留痕。",
        recommendation: "请立即执行数据表升级或点击一键补齐安全数据表，开启 90 天操作留痕。",
      },
    });
  } else if (auditSummary.totalLogs >= Math.floor(AUDIT_MAX_ENTRIES * 0.9)) {
    weightedChecks.push({
      weight: 8,
      check: {
        id: "audit_trail_health",
        title: "后台操作审计日志",
        status: "warning",
        summary: `审计日志已记录 ${auditSummary.totalLogs} 条，接近 ${AUDIT_MAX_ENTRIES} 条保留上限。`,
        recommendation: "请执行一次日志清理，自动移除超过保留期限的旧记录以保持查询流畅。",
      },
    });
  } else {
    weightedChecks.push({
      weight: 8,
      check: {
        id: "audit_trail_health",
        title: "后台操作审计日志",
        status: "pass",
        summary: `审计日志运行正常，已记录 ${auditSummary.totalLogs} 条操作，默认保留 ${AUDIT_RETENTION_DAYS} 天且自动脱敏敏感字段。`,
        recommendation: "建议定期浏览登录与备份类审计记录，及时掌握后台变更动态。",
      },
    });
  }

  // 9. Backup freshness (weight 6)
  const thirtyDaysMs = 30 * 86_400_000;
  const lastExportMs = auditSummary.lastExportAt ? Date.parse(auditSummary.lastExportAt) : Number.NaN;
  if (!auditSummary.lastExportAt || Number.isNaN(lastExportMs)) {
    weightedChecks.push({
      weight: 6,
      check: {
        id: "backup_freshness",
        title: "站点备份时效",
        status: "warning",
        summary: "尚未检测到历史备份导出记录，如发生误删或迁移将缺少最新本地副本。",
        recommendation: "建议前往备份与恢复页面导出一次完整站点备份并妥善保存。",
      },
    });
  } else if (Date.now() - lastExportMs > thirtyDaysMs) {
    weightedChecks.push({
      weight: 6,
      check: {
        id: "backup_freshness",
        title: "站点备份时效",
        status: "warning",
        summary: "距离上次导出站点备份已超过 30 天，现有备份可能未覆盖近期新增页面。",
        recommendation: "建议重新导出最新完整备份，重大改版前务必先留存备份文件。",
      },
    });
  } else {
    weightedChecks.push({
      weight: 6,
      check: {
        id: "backup_freshness",
        title: "站点备份时效",
        status: "pass",
        summary: "近 30 天内已导出过站点备份，具备良好的数据容灾恢复能力。",
        recommendation: "每次大规模调整页面结构或访问规则前，可顺手再导出一次最新快照。",
      },
    });
  }

  // 10. Database schema & migration health (weight 8)
  if (!migrationHealth.coreTablesReady) {
    weightedChecks.push({
      weight: 8,
      check: {
        id: "migration_schema_health",
        title: "数据表结构状态",
        status: "error",
        summary: `检测到缺少 ${migrationHealth.missingCoreTables.length} 张核心业务数据表，站点部分功能可能无法正常工作。`,
        recommendation: "请立即运行数据库完整升级脚本以补齐基础数据表结构。",
      },
    });
  } else if (migrationHealth.missingReliabilityTables.length > 0) {
    weightedChecks.push({
      weight: 8,
      check: {
        id: "migration_schema_health",
        title: "数据表结构状态",
        status: "warning",
        summary: `核心数据表正常，但缺少 ${migrationHealth.missingReliabilityTables.length} 张安全审计与完整性扩展表。`,
        recommendation: "请执行最新增量升级或通过后台安全中心一键初始化缺失的扩展表。",
      },
    });
  } else {
    weightedChecks.push({
      weight: 8,
      check: {
        id: "migration_schema_health",
        title: "数据表结构状态",
        status: "pass",
        summary: "所有核心内容表与安全可靠性数据表均已完整就绪。",
        recommendation: "后续升级新版本时按顺序执行增量迁移脚本即可平滑升级。",
      },
    });
  }

  // Weighted health score (0-100)
  const totalWeight = weightedChecks.reduce((sum, item) => sum + item.weight, 0);
  const earnedScore = weightedChecks.reduce((sum, item) => {
    if (item.check.status === "pass") return sum + item.weight;
    if (item.check.status === "warning") return sum + item.weight * 0.55;
    return sum;
  }, 0);
  const score = totalWeight > 0 ? Math.max(0, Math.min(100, Math.round((earnedScore / totalWeight) * 100))) : 0;

  const hasError = weightedChecks.some((item) => item.check.status === "error");
  const hasWarning = weightedChecks.some((item) => item.check.status === "warning");

  let overallStatus: SecurityPostureReport["overallStatus"];
  if (hasError || score < 60) {
    overallStatus = "critical";
  } else if (hasWarning || score < 85) {
    overallStatus = "attention";
  } else {
    overallStatus = "healthy";
  }

  return {
    checkedAt: new Date().toISOString(),
    overallStatus,
    score,
    checks: weightedChecks.map((item) => item.check),
    recentAuth: {
      success24h: auditSummary.success24h,
      failure24h: auditSummary.failure24h,
      blocked24h: auditSummary.blocked24h,
      activeLockouts: rateStats.activeLockouts,
      lastSuccessAt: auditSummary.lastLoginAt,
    },
    auditStatus: {
      totalLogs: auditSummary.totalLogs,
      retentionDays: AUDIT_RETENTION_DAYS,
      maxEntries: AUDIT_MAX_ENTRIES,
    },
    backupStatus: {
      lastExportAt: auditSummary.lastExportAt,
      lastImportAt: auditSummary.lastImportAt,
    },
    migrationStatus: {
      currentVersion: migrationHealth.currentVersion,
      auditTableReady: migrationHealth.auditTableReady,
      mediaIntegrityReady: migrationHealth.mediaIntegrityReady,
    },
  };
}
