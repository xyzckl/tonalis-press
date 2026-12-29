/**
 * Tonalis Press — Enterprise Security & Data Reliability Engine Barrel
 * Exports redaction, audit trail, SVG sanitizer, binary media inspector,
 * backup validator & transactional restore engine, security posture evaluator,
 * migration guard, and login rate-limit policy helpers.
 */

export {
  REDACTED_PLACEHOLDER,
  redactSensitiveValue,
  redactUrlCredentials,
  sanitizeAuditDetails,
  maskEmailOrToken,
  containsSecretLeak,
  type RedactOptions,
  type SanitizeAuditDetailsOptions,
} from "./redaction";

export {
  AUDIT_RETENTION_DAYS,
  AUDIT_MAX_ENTRIES,
  hashAuditActorIp,
  recordAdminAudit,
  pruneAdminAuditLogs,
  queryAdminAuditLogs,
  summarizeAuditActivity,
  formatAuditActionLabel,
  type RecordAdminAuditInput,
  type AuditLogQueryFilter,
  type PruneAuditOptions,
  type PruneAuditResult,
  type AuditActivitySummary,
} from "./audit";

export {
  SVG_MAX_BYTES,
  extractSvgDimensions,
  inspectAndSanitizeSvg,
  type SvgSanitizeResult,
} from "./svg-sanitizer";

export {
  MEDIA_SECURITY_LIMITS,
  detectImageFormatFromBytes,
  parseImageDimensions,
  sanitizeMediaFilename,
  computeSha256Hex,
  validateMediaUpload,
  checkMediaQuotaAndDuplicate,
  recordMediaIntegrity,
  listMediaIntegrityMap,
  type DetectedImageFormat,
  type FormatSpec,
  type MediaUploadValidationInput,
  type MediaUploadValidationResult,
  type MediaDuplicateMatch,
  type MediaQuotaAndDuplicateResult,
} from "./media-security";

export {
  BACKUP_LIMITS,
  isSafeRegexPattern,
  validateBackupBundle,
  type BackupValidationResult,
} from "./backup-validator";

export {
  dryRunBackupImport,
  executeSafeBackupImport,
  type BackupImportMode,
  type BackupImportExecutionResult,
} from "./backup-engine";

export {
  evaluateSecurityPosture,
  type SecurityPostureEnv,
} from "./posture";

export {
  LATEST_RELIABILITY_MIGRATION,
  inspectMigrationHealth,
  ensureReliabilityTablesSafe,
  type MigrationHealthReport,
  type EnsureReliabilityTablesResult,
} from "./migration-guard";

export {
  RATE_LIMIT_POLICY,
  formatLockoutDuration,
  computeBackoffSchedule,
  getRateLimitStats,
  clearExpiredLockouts,
  type RateLimitStats,
  type BackoffScheduleResult,
  type ClearExpiredLockoutsResult,
} from "./rate-limit-policy";

export {
  scanPageContentSafety,
  scanSiteContentSafety,
  type ContentSafetySeverity,
  type ContentSafetyCategory,
  type ContentSafetyFinding,
  type ContentScanOptions,
  type ContentSafetyReport,
} from "./content-scanner";

export {
  evaluatePasswordPolicy,
  inspectSessionTokenMetadata,
  auditCspAndHeaders,
  generateSecureRequestFingerprint,
  type PasswordStrengthTier,
  type PasswordPolicyEvaluation,
  type SessionInspectionReason,
  type SessionTokenMetadata,
  type InspectSessionOptions,
  type HeaderAuditStatus,
  type HeaderAuditItem,
  type HeaderAuditReport,
  type AuditHeadersOptions,
  type RequestFingerprint,
} from "./session-policy";

export {
  runDatabaseIntegrityCheck,
  repairSafeIntegrityIssues,
  type IntegrityCheckStatus,
  type IntegrityCheckItem,
  type OrphanRowCounts,
  type RedirectCycleInfo,
  type DatabaseIntegrityReport,
  type IntegrityRepairResult,
} from "./integrity-check";

export {
  sanitizeExportBundle,
  renderSafeMarkdownArchive,
  computeExportSha256Hex,
  type SanitizedExportResult,
  type SafeMarkdownExportResult,
} from "./export-sanitizer";

export {
  REQUEST_GUARD_LIMITS,
  inspectParsedJsonSafety,
  parseSafeJsonPayload,
  checkRequestContentType,
  checkDeclaredContentLength,
  inspectPathHygiene,
  sanitizeSearchQueryInput,
  stripDangerousKeysDeep,
  isSameOriginSafe,
  classifySecurityEvent,
  type RequestGuardLimits,
  type JsonSafetyCheckResult,
  type PathHygieneResult,
  type ContentTypeCheckResult,
  type SecurityEventClassification,
} from "./request-guard";
