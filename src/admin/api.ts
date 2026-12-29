import type {
  AccessRule,
  AuditLogQueryResult,
  BackupDryRunReport,
  ErrorPageConfig,
  MediaAsset,
  PageRecord,
  PageRevision,
  RedirectRule,
  SecurityPostureReport,
  SiteSettings,
  SiteStatsSummary,
  Taxonomy,
  VerificationFile,
} from "../shared/types";
import type { StarterTemplate } from "../shared/templates";
import { formatErrorGuideText, formatUserFacingError } from "../shared/copy";
import type {
  ContentSafetyReport,
  DatabaseIntegrityReport,
  IntegrityRepairResult,
  BackupImportExecutionResult,
} from "../worker/security/index";

export interface AuthStatus {
  authenticated: boolean;
  initialized: boolean;
  passwordConfigured: boolean;
  weakSecretBlocked?: boolean;
  turnstileSiteKey: string;
  r2Enabled: boolean;
}

export interface AdminBootstrapData {
  settings: SiteSettings;
  pages: PageRecord[];
  taxonomies: Taxonomy[];
  redirects: RedirectRule[];
  verificationFiles: VerificationFile[];
  accessRules: AccessRule[];
  errorPages: ErrorPageConfig[];
  stats: SiteStatsSummary;
  media: MediaAsset[];
  starterTemplates: StarterTemplate[];
  r2Enabled: boolean;
}

export interface AuditLogQueryParams {
  category?: string;
  outcome?: string;
  action?: string;
  search?: string;
  limit?: number;
  offset?: number;
  sinceDays?: number;
}

function toSafeErrorMessage(rawError: string | undefined, status: number, retryAfterHeader: string | null): string {
  const retryAfterSec = retryAfterHeader ? Number.parseInt(retryAfterHeader, 10) : undefined;
  const trimmed = (rawError || "").trim();
  const containsInternalSecretOrRaw =
    !trimmed ||
    /\b(ADMIN_PASSWORD|SESSION_SECRET|TURNSTILE_SECRET_KEY|D1_ERROR|SQLITE_)\b/i.test(trimmed) ||
    /^HTTP\s+\d+$/i.test(trimmed) ||
    !/[\u4e00-\u9fa5]/.test(trimmed);

  if (containsInternalSecretOrRaw) {
    const guide = formatUserFacingError(trimmed || `HTTP ${status}`, {
      status,
      retryAfterSec: Number.isFinite(retryAfterSec) ? retryAfterSec : undefined,
    });
    return formatErrorGuideText(guide);
  }
  return trimmed;
}

async function requestJson<T>(url: string, init?: RequestInit): Promise<T> {
  let res: Response;
  try {
    res = await fetch(url, {
      credentials: "same-origin",
      headers: {
        ...(init?.body instanceof FormData ? {} : { "Content-Type": "application/json" }),
        ...(init?.headers ?? {}),
      },
      ...init,
    });
  } catch (err) {
    const guide = formatUserFacingError(err);
    throw new Error(formatErrorGuideText(guide));
  }

  const data = (await res.json().catch(() => ({}))) as { error?: string } & T;
  if (!res.ok) {
    throw new Error(toSafeErrorMessage(data.error, res.status, res.headers.get("Retry-After")));
  }
  return data;
}

export const adminApi = {
  getAuthStatus: () => requestJson<AuthStatus>("/api/auth/status"),
  login: (password: string, turnstileToken?: string) =>
    requestJson<{ ok: boolean }>("/api/auth/login", {
      method: "POST",
      body: JSON.stringify({ password, turnstileToken }),
    }),
  logout: () => requestJson<{ ok: boolean }>("/api/auth/logout", { method: "POST" }),
  bootstrap: () => requestJson<AdminBootstrapData>("/api/admin/bootstrap"),
  completeSetup: (payload: Record<string, unknown>) =>
    requestJson<{ ok: boolean; settings: SiteSettings }>("/api/admin/setup", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  saveSettings: (patch: Partial<SiteSettings>) =>
    requestJson<{ settings: SiteSettings }>("/api/admin/settings", {
      method: "PUT",
      body: JSON.stringify(patch),
    }),
  createPage: (
    payload: Partial<PageRecord> & {
      tagIds?: string[];
      accessPassword?: string;
      clearPassword?: boolean;
    },
  ) =>
    requestJson<{ page: PageRecord }>("/api/admin/pages", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  updatePage: (
    id: string,
    payload: Partial<PageRecord> & {
      tagIds?: string[];
      accessPassword?: string;
      clearPassword?: boolean;
    },
  ) =>
    requestJson<{ page: PageRecord }>(`/api/admin/pages/${id}`, {
      method: "PUT",
      body: JSON.stringify(payload),
    }),
  duplicatePage: (id: string) =>
    requestJson<{ page: PageRecord }>(`/api/admin/pages/${id}/duplicate`, {
      method: "POST",
    }),
  deletePage: (id: string) =>
    requestJson<{ ok: boolean }>(`/api/admin/pages/${id}`, {
      method: "DELETE",
    }),
  listRevisions: (id: string) =>
    requestJson<{ revisions: PageRevision[] }>(`/api/admin/pages/${id}/revisions`),
  restoreRevision: (pageId: string, revId: string) =>
    requestJson<{ page: PageRecord }>(`/api/admin/pages/${pageId}/revisions/${revId}/restore`, {
      method: "POST",
    }),
  saveTaxonomy: (payload: { id?: string; slug: string; name: string; description?: string }) =>
    requestJson<{ taxonomy: Taxonomy }>("/api/admin/taxonomies", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  deleteTaxonomy: (id: string) =>
    requestJson<{ ok: boolean }>(`/api/admin/taxonomies/${id}`, { method: "DELETE" }),
  saveRedirect: (payload: Partial<RedirectRule>) =>
    requestJson<{ redirect: RedirectRule }>("/api/admin/redirects", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  deleteRedirect: (id: string) =>
    requestJson<{ ok: boolean }>(`/api/admin/redirects/${id}`, { method: "DELETE" }),
  saveVerificationFile: (payload: Partial<VerificationFile>) =>
    requestJson<{ verificationFile: VerificationFile }>("/api/admin/verification-files", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  deleteVerificationFile: (id: string) =>
    requestJson<{ ok: boolean }>(`/api/admin/verification-files/${id}`, { method: "DELETE" }),
  saveAccessRule: (payload: Partial<AccessRule>) =>
    requestJson<{ accessRule: AccessRule }>("/api/admin/access-rules", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  deleteAccessRule: (id: string) =>
    requestJson<{ ok: boolean }>(`/api/admin/access-rules/${id}`, { method: "DELETE" }),
  testAccessRules: (payload: {
    userAgent: string;
    clientHints: string;
    country: string;
    asn: string;
  }) =>
    requestJson<{ matched: AccessRule | null }>("/api/admin/access-rules/test", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  saveErrorPage: (payload: Omit<ErrorPageConfig, "updatedAt">) =>
    requestJson<{ errorPage: ErrorPageConfig }>(`/api/admin/error-pages/${payload.statusCode}`, {
      method: "PUT",
      body: JSON.stringify(payload),
    }),
  uploadMedia: async (file: File): Promise<{ url: string; key: string; asset?: MediaAsset; deduplicated?: boolean }> => {
    const form = new FormData();
    form.append("file", file);
    return requestJson<{ url: string; key: string; asset?: MediaAsset; deduplicated?: boolean }>("/api/admin/media", {
      method: "POST",
      body: form,
    });
  },
  listMedia: () => requestJson<{ media: MediaAsset[]; r2Enabled: boolean }>("/api/admin/media"),
  addExternalMedia: (url: string, name: string) =>
    requestJson<{ url: string; asset: MediaAsset }>("/api/admin/media", {
      method: "POST",
      body: JSON.stringify({ url, name }),
    }),
  deleteMedia: (id: string) =>
    requestJson<{ ok: boolean }>(`/api/admin/media/${id}`, { method: "DELETE" }),
  importBackup: (bundle: unknown, mode: "merge" | "replace") =>
    requestJson<{ ok: boolean; mode: string; counts: Record<string, number>; report?: BackupDryRunReport }>("/api/admin/import", {
      method: "POST",
      body: JSON.stringify({ bundle, mode }),
    }),
  dryRunBackup: (bundle: unknown, mode: "merge" | "replace") =>
    requestJson<{ ok: boolean; report: BackupDryRunReport }>("/api/admin/backup/dry-run", {
      method: "POST",
      body: JSON.stringify({ bundle, mode }),
    }),
  importBackupSafe: (bundle: unknown, mode: "merge" | "replace", confirmReplace?: boolean) =>
    requestJson<{ ok: boolean; mode: string; result: BackupImportExecutionResult }>("/api/admin/backup/import-safe", {
      method: "POST",
      body: JSON.stringify({ bundle, mode, confirmReplace }),
    }),
  getSecurityPosture: () =>
    requestJson<{ report: SecurityPostureReport }>("/api/admin/security/posture"),
  getAuditLogs: (params: AuditLogQueryParams = {}) => {
    const qs = new URLSearchParams();
    if (params.category) qs.set("category", params.category);
    if (params.outcome) qs.set("outcome", params.outcome);
    if (params.action) qs.set("action", params.action);
    if (params.search) qs.set("search", params.search);
    if (typeof params.limit === "number") qs.set("limit", String(params.limit));
    if (typeof params.offset === "number") qs.set("offset", String(params.offset));
    if (typeof params.sinceDays === "number") qs.set("sinceDays", String(params.sinceDays));
    const queryStr = qs.toString();
    return requestJson<AuditLogQueryResult>(
      `/api/admin/security/audit-logs${queryStr ? `?${queryStr}` : ""}`,
    );
  },
  pruneAuditLogs: (options?: { retentionDays?: number; maxEntries?: number }) =>
    requestJson<{ ok: boolean }>("/api/admin/security/audit-logs/prune", {
      method: "POST",
      body: JSON.stringify(options ?? {}),
    }),
  getDatabaseIntegrity: () =>
    requestJson<{ report: DatabaseIntegrityReport }>("/api/admin/security/integrity"),
  repairDatabaseIntegrity: () =>
    requestJson<{ ok: boolean; result: IntegrityRepairResult }>("/api/admin/security/integrity/repair", {
      method: "POST",
    }),
  runContentSafetyScan: () =>
    requestJson<{ report: ContentSafetyReport }>("/api/admin/security/content-scan"),
  bootstrapReliabilityTables: () =>
    requestJson<{ ok: boolean }>("/api/admin/security/migrations/bootstrap", {
      method: "POST",
    }),
  getStats: () => requestJson<{ stats: SiteStatsSummary }>("/api/admin/stats"),
  renderPreviewHtml: (page: Partial<PageRecord>, settings?: Partial<SiteSettings>) =>
    requestJson<{ html: string }>("/api/admin/preview-html", {
      method: "POST",
      body: JSON.stringify({ page, settings }),
    }),
};
