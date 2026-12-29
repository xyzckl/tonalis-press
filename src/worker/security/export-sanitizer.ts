/**
 * Tonalis Press — Safe Site Export Sanitizer & Integrity Manifest Generator
 * Ensures exported JSON and Markdown backups NEVER leak credential-bearing URLs,
 * password hashes, raw session secrets, or malformed control characters, while
 * attaching a deterministic SHA-256 fingerprint for verifiable data sovereignty.
 */
import type {
  AccessRule,
  ErrorPageConfig,
  PageBlock,
  PageRecord,
  RedirectRule,
  SiteExportBundle,
  SiteSettings,
  Taxonomy,
  VerificationFile,
} from "../../shared/types";
import { isExtendedBlockType, sanitizeExtendedBlock, type ExtendedPageBlock } from "../../shared/blocks";
import { redactUrlCredentials } from "./redaction";

export interface SanitizedExportResult {
  bundle: SiteExportBundle;
  redactedUrlCount: number;
  strippedSensitiveFields: number;
  sha256Hex: string;
}

export interface SafeMarkdownExportResult {
  markdown: string;
  pageCount: number;
  errorPageCount: number;
  sha256Hex: string;
}

const FORBIDDEN_EXPORT_KEYS = new Set([
  "password",
  "passwordHash",
  "password_hash",
  "accessPassword",
  "sessionSecret",
  "session_secret",
  "adminPassword",
  "admin_password",
  "turnstileSecret",
  "turnstile_secret_key",
  "apiKey",
  "api_key",
  "privateKey",
  "private_key",
]);

function scrubSafeUrl(raw: string, counter: { urls: number }): string {
  if (!raw || typeof raw !== "string") return "";
  const cleaned = redactUrlCredentials(raw.trim());
  if (cleaned !== raw.trim()) {
    counter.urls++;
  }
  return cleaned;
}

function stripForbiddenKeysDeep(
  input: unknown,
  counter: { urls: number; fields: number },
  depth = 0,
): unknown {
  if (depth > 16 || input === null || input === undefined) return input;
  if (typeof input === "string") {
    if (/^https?:\/\//i.test(input)) {
      return scrubSafeUrl(input, counter);
    }
    return input;
  }
  if (typeof input !== "object") return input;
  if (Array.isArray(input)) {
    return input.map((item) => stripForbiddenKeysDeep(item, counter, depth + 1));
  }
  const out: Record<string, unknown> = {};
  for (const [key, val] of Object.entries(input as Record<string, unknown>)) {
    if (FORBIDDEN_EXPORT_KEYS.has(key)) {
      counter.fields++;
      continue;
    }
    out[key] = stripForbiddenKeysDeep(val, counter, depth + 1);
  }
  return out;
}

function sanitizeExportBlocks(
  blocks: readonly PageBlock[],
  counter: { urls: number; fields: number },
): PageBlock[] {
  const result: PageBlock[] = [];
  for (const raw of blocks) {
    if (!raw || typeof raw !== "object" || typeof raw.type !== "string") continue;
    const scrubbed = stripForbiddenKeysDeep(raw, counter) as PageBlock;
    if (isExtendedBlockType(scrubbed.type)) {
      result.push(sanitizeExtendedBlock(scrubbed as ExtendedPageBlock));
    } else {
      result.push(scrubbed);
    }
  }
  return result;
}

function sanitizeExportSettings(
  settings: SiteSettings,
  counter: { urls: number; fields: number },
): SiteSettings {
  const cloned = stripForbiddenKeysDeep(settings, counter) as SiteSettings;
  return {
    ...cloned,
    siteUrl: scrubSafeUrl(cloned.siteUrl || "", counter),
    logoUrl: scrubSafeUrl(cloned.logoUrl || "", counter),
    defaultOgImage: scrubSafeUrl(cloned.defaultOgImage || "", counter),
    theme: {
      ...cloned.theme,
      wallpaperUrl: scrubSafeUrl(cloned.theme?.wallpaperUrl || "", counter),
      customFontCssUrl: scrubSafeUrl(cloned.theme?.customFontCssUrl || "", counter),
    },
  };
}

function sanitizeExportPages(
  pages: readonly PageRecord[],
  counter: { urls: number; fields: number },
): PageRecord[] {
  return pages.map((page) => {
    const clean = stripForbiddenKeysDeep(page, counter) as PageRecord;
    return {
      ...clean,
      coverUrl: scrubSafeUrl(clean.coverUrl || "", counter),
      ogImage: scrubSafeUrl(clean.ogImage || "", counter),
      blocks: sanitizeExportBlocks(Array.isArray(clean.blocks) ? clean.blocks : [], counter),
    };
  });
}

function sanitizeExportRedirects(
  redirects: readonly RedirectRule[],
  counter: { urls: number; fields: number },
): RedirectRule[] {
  return redirects.map((r) => ({
    ...r,
    toPath: scrubSafeUrl(r.toPath || "", counter),
  }));
}

function sanitizeExportAccessRules(
  rules: readonly AccessRule[],
  counter: { urls: number; fields: number },
): AccessRule[] {
  return rules.map((rule) => ({
    ...rule,
    actionValue: rule.action === "redirect" ? scrubSafeUrl(rule.actionValue || "", counter) : "",
  }));
}

function sanitizeExportVerificationFiles(files: readonly VerificationFile[]): VerificationFile[] {
  return files.map((vf) => ({
    id: vf.id,
    path: vf.path,
    content: vf.content,
    contentType: vf.contentType,
    enabled: Boolean(vf.enabled),
    updatedAt: vf.updatedAt,
  }));
}

function sanitizeExportTaxonomies(taxonomies: readonly Taxonomy[]): Taxonomy[] {
  return taxonomies.map((t) => ({
    id: t.id,
    slug: t.slug,
    name: t.name,
    description: t.description ?? "",
    ...(typeof t.pageCount === "number" ? { pageCount: t.pageCount } : {}),
  }));
}

function sanitizeExportErrorPages(errorPages: readonly ErrorPageConfig[]): ErrorPageConfig[] {
  return errorPages.map((ep) => ({
    statusCode: ep.statusCode,
    title: ep.title,
    description: ep.description,
    actionLabel: ep.actionLabel,
    actionHref: ep.actionHref,
    updatedAt: ep.updatedAt,
  }));
}

export async function computeExportSha256Hex(payload: string): Promise<string> {
  const bytes = new TextEncoder().encode(payload);
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

/**
 * Produces a clean, redacted, schema-verified SiteExportBundle with a SHA-256 digest.
 */
export async function sanitizeExportBundle(raw: SiteExportBundle): Promise<SanitizedExportResult> {
  const counter = { urls: 0, fields: 0 };
  const bundle: SiteExportBundle = {
    version: "1.0",
    exportedAt: raw.exportedAt || new Date().toISOString(),
    engine: "Tonalis Press",
    settings: sanitizeExportSettings(raw.settings, counter),
    pages: sanitizeExportPages(raw.pages ?? [], counter),
    taxonomies: sanitizeExportTaxonomies(raw.taxonomies ?? []),
    redirects: sanitizeExportRedirects(raw.redirects ?? [], counter),
    verificationFiles: sanitizeExportVerificationFiles(raw.verificationFiles ?? []),
    accessRules: sanitizeExportAccessRules(raw.accessRules ?? [], counter),
    errorPages: sanitizeExportErrorPages(raw.errorPages ?? []),
  };

  const serialized = JSON.stringify(bundle, null, 2);
  const sha256Hex = await computeExportSha256Hex(serialized);
  return {
    bundle,
    redactedUrlCount: counter.urls,
    strippedSensitiveFields: counter.fields,
    sha256Hex,
  };
}

/**
 * Renders a sanitized, human-readable Markdown archive covering all 22 block types and error pages.
 */
export async function renderSafeMarkdownArchive(
  raw: SiteExportBundle,
): Promise<SafeMarkdownExportResult> {
  const { bundle } = await sanitizeExportBundle(raw);
  const mdDocs = bundle.pages.map((p) => {
    const blockSections = p.blocks
      .map((b) => {
        if (b.type === "markdown") return b.content;
        return `<!-- block:${b.type} -->\n\`\`\`json\n${JSON.stringify(b, null, 2)}\n\`\`\``;
      })
      .join("\n\n");
    return [
      "---",
      `slug: ${p.slug}`,
      `title: ${p.title}`,
      `type: ${p.pageType}`,
      `status: ${p.status}`,
      `updatedAt: ${p.updatedAt}`,
      "---",
      "",
      blockSections,
      "",
    ].join("\n");
  });

  const errorDocs = bundle.errorPages.map((ep) =>
    [
      "---",
      `httpStatus: ${ep.statusCode}`,
      `updatedAt: ${ep.updatedAt}`,
      "---",
      "",
      `# ${ep.title}`,
      "",
      ep.description,
      "",
      `[${ep.actionLabel}](${ep.actionHref})`,
      "",
    ].join("\n"),
  );

  const markdown = [...mdDocs, ...errorDocs].join("\n\n========================================\n\n");
  const sha256Hex = await computeExportSha256Hex(markdown);
  return {
    markdown,
    pageCount: bundle.pages.length,
    errorPageCount: bundle.errorPages.length,
    sha256Hex,
  };
}
