/**
 * Security & input validation utilities for Tonalis Press.
 * Enforces strict slug allowlists, reserved route protection,
 * HTML escaping, safe URL checking, and SSRF protection.
 */

export const RESERVED_ROUTES = new Set<string>([
  "admin",
  "api",
  "sitemap.xml",
  "sitemap-index.xml",
  "robots.txt",
  "rss.xml",
  "setup",
  "design-preview",
  "assets",
  "og",
  "media",
  "tags",
  "error-404",
  "indexnow",
]);

const SLUG_REGEX = /^[a-z0-9]+(?:-[a-z0-9]+)*(?:\/[a-z0-9]+(?:-[a-z0-9]+)*)*$/;
const TAG_SLUG_REGEX = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const HEX_COLOR_REGEX = /^#[0-9a-fA-F]{6}$/;

export function validateSlug(
  slug: string,
  options: { allowSpecial?: boolean } = {},
): { valid: boolean; normalized: string; reason?: string } {
  const normalized = slug.trim().toLowerCase().replace(/^\/+|\/+$/g, "");
  if (!normalized) {
    return { valid: false, normalized: "", reason: "Slug cannot be empty" };
  }
  if (normalized.length > 120) {
    return { valid: false, normalized, reason: "Slug exceeds 120 characters" };
  }
  if (options.allowSpecial && (normalized === "home" || normalized === "error-404")) {
    return { valid: true, normalized };
  }
  if (!SLUG_REGEX.test(normalized)) {
    return {
      valid: false,
      normalized,
      reason: "Slug may only contain lowercase letters, digits, hyphens, and single slashes",
    };
  }
  const firstSegment = normalized.split("/")[0] ?? "";
  if (RESERVED_ROUTES.has(normalized) || RESERVED_ROUTES.has(firstSegment)) {
    return {
      valid: false,
      normalized,
      reason: `Route "/${firstSegment}" is reserved by the system`,
    };
  }
  if (normalized.startsWith("sitemap-") && normalized.endsWith(".xml")) {
    return { valid: false, normalized, reason: "Sitemap routes are reserved" };
  }
  return { valid: true, normalized };
}

export function validateTagSlug(slug: string): boolean {
  const normalized = slug.trim().toLowerCase();
  return normalized.length > 0 && normalized.length <= 64 && TAG_SLUG_REGEX.test(normalized);
}

export function isValidHexColor(value: string): boolean {
  return HEX_COLOR_REGEX.test(value.trim());
}

export function escapeHtml(input: string): string {
  return input
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export function escapeXml(input: string): string {
  return escapeHtml(input);
}

/**
 * Validates href / src URLs for rendered HTML attributes.
 * Blocks javascript:, vbscript:, data: (except optional safe inline svg/image only when explicitly allowed).
 */
export function sanitizeUrl(raw: string, allowRelative = true): string {
  const trimmed = raw.trim();
  if (!trimmed) return "";

  // Strip control characters and whitespace tricks
  const cleaned = trimmed.replace(/[\u0000-\u001F\u007F]/g, "");

  if (allowRelative && (cleaned.startsWith("/") || cleaned.startsWith("#"))) {
    // Reject protocol-relative //evil.com
    if (cleaned.startsWith("//")) return "";
    return cleaned;
  }

  try {
    const parsed = new URL(cleaned);
    if (
      parsed.protocol === "https:" ||
      parsed.protocol === "http:" ||
      parsed.protocol === "mailto:"
    ) {
      return parsed.toString();
    }
  } catch {
    return "";
  }
  return "";
}

function isPrivateIpv4(hostname: string): boolean {
  const match = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(hostname);
  if (!match) return false;
  const a = Number(match[1]);
  const b = Number(match[2]);
  const c = Number(match[3]);
  const d = Number(match[4]);
  if ([a, b, c, d].some((octet) => octet < 0 || octet > 255)) return true;

  if (a === 0) return true; // 0.0.0.0/8
  if (a === 10) return true; // 10.0.0.0/8
  if (a === 100 && b >= 64 && b <= 127) return true; // 100.64.0.0/10 CGNAT
  if (a === 127) return true; // 127.0.0.0/8 loopback
  if (a === 169 && b === 254) return true; // 169.254.0.0/16 link-local / cloud metadata
  if (a === 172 && b >= 16 && b <= 31) return true; // 172.16.0.0/12
  if (a === 192 && b === 168) return true; // 192.168.0.0/16
  if (a === 192 && b === 0 && (c === 0 || c === 2)) return true;
  if (a === 198 && (b === 18 || b === 19)) return true;
  if (a >= 224) return true; // multicast & reserved
  return false;
}

function isPrivateIpv6(hostname: string): boolean {
  const clean = hostname.replace(/^\[|\]$/g, "").toLowerCase();
  if (!clean.includes(":")) return false;
  if (clean === "::" || clean === "::1") return true;
  if (clean.startsWith("fc") || clean.startsWith("fd")) return true; // unique local fc00::/7
  if (clean.startsWith("fe8") || clean.startsWith("fe9") || clean.startsWith("fea") || clean.startsWith("feb")) {
    return true; // link-local fe80::/10
  }
  if (clean.startsWith("::ffff:")) {
    const mapped = clean.slice(7);
    if (isPrivateIpv4(mapped)) return true;
  }
  return false;
}

/**
 * Strict SSRF guard for any Worker-initiated outbound fetch (wallpaper proxy, metadata, IndexNow).
 * Requires https: protocol and rejects loopback, private IP ranges, metadata IPs, and internal domains.
 */
export function validateExternalHttpsUrl(raw: string): { valid: boolean; url?: URL; reason?: string } {
  const trimmed = raw.trim();
  if (!trimmed) return { valid: false, reason: "Empty URL" };

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return { valid: false, reason: "Invalid URL format" };
  }

  if (parsed.protocol !== "https:") {
    return { valid: false, reason: "Only https:// URLs are permitted" };
  }

  if (parsed.username || parsed.password) {
    return { valid: false, reason: "URL credentials are not permitted" };
  }

  const host = parsed.hostname.toLowerCase();
  if (!host || host === "localhost" || host.endsWith(".localhost")) {
    return { valid: false, reason: "Loopback hostnames are blocked" };
  }

  const blockedSuffixes = [".local", ".internal", ".lan", ".home", ".arpa", ".corp", ".intranet"];
  if (blockedSuffixes.some((suffix) => host.endsWith(suffix))) {
    return { valid: false, reason: "Private/internal domain suffix is blocked" };
  }

  if (isPrivateIpv4(host) || isPrivateIpv6(host)) {
    return { valid: false, reason: "Private or reserved IP address is blocked" };
  }

  // Reject decimal / hex / octal single-integer IP obfuscation like https://2130706433
  if (/^\d+$/.test(host) || /^0x[0-9a-f]+$/i.test(host)) {
    return { valid: false, reason: "Numeric IP obfuscation is blocked" };
  }

  return { valid: true, url: parsed };
}

export function extractDomain(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return "";
  }
}

export function validateVerificationPath(path: string): boolean {
  const trimmed = path.trim();
  if (!trimmed.startsWith("/") || trimmed.length < 2 || trimmed.length > 160) return false;
  if (trimmed.includes("..") || trimmed.includes("//") || /\s/.test(trimmed)) return false;
  const first = trimmed.slice(1).split("/")[0]?.toLowerCase() ?? "";
  if (RESERVED_ROUTES.has(first)) return false;
  return /^\/[a-zA-Z0-9._\-/]+$/.test(trimmed);
}
