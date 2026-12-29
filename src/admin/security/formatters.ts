/**
 * Shared plain-Chinese formatting and defensive redaction helpers
 * for Tonalis Press Phase 7 Security & Backup Admin UI.
 */

const ENV_VAR_REPLACEMENTS: Array<[RegExp, string]> = [
  [/\bwrangler\s+secret\s+put\b[^\n。；;]*/gi, "在 Cloudflare 后台设置中更新"],
  [/\bADMIN_PASSWORD\b/g, "管理员密码"],
  [/\bSESSION_SECRET\b/g, "会话密钥"],
  [/\bTURNSTILE_SECRET_KEY\b/g, "人机验证密钥"],
  [/\bTURNSTILE_SITE_KEY\b/g, "人机验证站点标识"],
  [/\bINDEXNOW_KEY\b/g, "收录推送密钥"],
];

const SENSITIVE_KEY_PATTERN =
  /(secret|password|passwd|token|cookie|authorization|credential|api_?key|private_?key|session_?id|raw_?ip|client_?ip|ip_?address)/i;

const RAW_IPV4_PATTERN = /\b(?:\d{1,3}\.){3}\d{1,3}\b/g;
const RAW_IPV6_PATTERN = /\b(?:[0-9a-f]{1,4}:){3,7}[0-9a-f]{1,4}\b/gi;
const CREDENTIAL_URL_PATTERN = /(https?:\/\/)([^/\s:@]+):([^/\s@]+)@/gi;

/**
 * Formats an ISO or SQLite UTC timestamp into readable Chinese local date-time.
 */
export function formatZhDateTime(
  value: string | null | undefined,
  fallback = "暂无记录",
): string {
  if (!value || !value.trim()) {
    return fallback;
  }

  const trimmed = value.trim();
  const normalized =
    /^\d{4}-\d{2}-\d{2}\s+\d{2}:\d{2}(?::\d{2})?$/.test(trimmed)
      ? `${trimmed.replace(" ", "T")}Z`
      : trimmed;

  const date = new Date(normalized);
  if (Number.isNaN(date.getTime())) {
    return fallback;
  }

  try {
    return new Intl.DateTimeFormat("zh-CN", {
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
      hour12: false,
    }).format(date);
  } catch {
    const pad = (n: number) => String(n).padStart(2, "0");
    return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`;
  }
}

/**
 * Defensively replaces accidental internal env variable names or credential URLs
 * with plain-Chinese user-facing guidance.
 */
export function sanitizePlainChineseCopy(text: string): string {
  let out = text.replace(CREDENTIAL_URL_PATTERN, "$1已隐藏@");
  for (const [pattern, replacement] of ENV_VAR_REPLACEMENTS) {
    out = out.replace(pattern, replacement);
  }
  return out;
}

/**
 * Renders a compact, privacy-safe actor fingerprint hash.
 * Refuses to echo anything resembling a raw IPv4 or IPv6 address.
 */
export function formatMaskedIpFingerprint(rawHash: string | null | undefined): string {
  if (!rawHash || !rawHash.trim()) {
    return "系统内部";
  }
  const trimmed = rawHash.trim();
  if (RAW_IPV4_PATTERN.test(trimmed) || RAW_IPV6_PATTERN.test(trimmed)) {
    RAW_IPV4_PATTERN.lastIndex = 0;
    RAW_IPV6_PATTERN.lastIndex = 0;
    return "已脱敏来源";
  }
  RAW_IPV4_PATTERN.lastIndex = 0;
  RAW_IPV6_PATTERN.lastIndex = 0;
  const clean = trimmed.replace(/[^a-zA-Z0-9_-]/g, "");
  if (!clean) return "已脱敏来源";
  return `#${clean.slice(0, 10)}`;
}

function sanitizeValue(value: unknown, depth: number): unknown {
  if (depth > 4) return "已省略";
  if (value === null || value === undefined) return value;
  if (typeof value === "string") {
    return sanitizePlainChineseCopy(value)
      .replace(RAW_IPV4_PATTERN, "已脱敏地址")
      .replace(RAW_IPV6_PATTERN, "已脱敏地址");
  }
  if (typeof value === "number" || typeof value === "boolean") {
    return value;
  }
  if (Array.isArray(value)) {
    return value.slice(0, 30).map((item) => sanitizeValue(item, depth + 1));
  }
  if (typeof value === "object") {
    const result: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (SENSITIVE_KEY_PATTERN.test(k)) {
        result[k] = "已隐藏";
      } else {
        result[k] = sanitizeValue(v, depth + 1);
      }
    }
    return result;
  }
  return String(value);
}

/**
 * Recursively redacts sensitive fields, credentials, env var names, and raw IPs
 * from audit detail payloads prior to display.
 */
export function sanitizeAuditDetails(
  details: Record<string, unknown> | null | undefined,
): Record<string, unknown> {
  if (!details || typeof details !== "object") {
    return {};
  }
  const result: Record<string, unknown> = {};
  for (const [key, val] of Object.entries(details)) {
    if (SENSITIVE_KEY_PATTERN.test(key)) {
      result[key] = "已隐藏";
    } else {
      result[key] = sanitizeValue(val, 1);
    }
  }
  return result;
}
