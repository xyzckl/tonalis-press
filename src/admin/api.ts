import type {
  AccessRule,
  ErrorPageConfig,
  MediaAsset,
  PageRecord,
  PageRevision,
  RedirectRule,
  SiteSettings,
  SiteStatsSummary,
  Taxonomy,
  VerificationFile,
} from "../shared/types";
import type { StarterTemplate } from "../shared/templates";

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

async function requestJson<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    credentials: "same-origin",
    headers: {
      ...(init?.body instanceof FormData ? {} : { "Content-Type": "application/json" }),
      ...(init?.headers ?? {}),
    },
    ...init,
  });

  const data = (await res.json().catch(() => ({}))) as { error?: string } & T;
  if (!res.ok) {
    throw new Error(data.error || `HTTP ${res.status}`);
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
  uploadMedia: async (file: File): Promise<{ url: string; key: string; asset?: MediaAsset }> => {
    const form = new FormData();
    form.append("file", file);
    return requestJson<{ url: string; key: string; asset?: MediaAsset }>("/api/admin/media", {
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
    requestJson<{ ok: boolean; mode: string; counts: Record<string, number> }>("/api/admin/import", {
      method: "POST",
      body: JSON.stringify({ bundle, mode }),
    }),
  getStats: () => requestJson<{ stats: SiteStatsSummary }>("/api/admin/stats"),
  renderPreviewHtml: (page: Partial<PageRecord>, settings?: Partial<SiteSettings>) =>
    requestJson<{ html: string }>("/api/admin/preview-html", {
      method: "POST",
      body: JSON.stringify({ page, settings }),
    }),
};
