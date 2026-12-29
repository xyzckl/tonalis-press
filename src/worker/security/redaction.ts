/**
 * Tonalis Press — Deep Sensitive-Data Redaction & Audit Payload Scrubbing Engine
 * Guarantees secrets, credentials, cookies, tokens, and private keys NEVER leak into audit logs or D1.
 */

export const REDACTED_PLACEHOLDER = "[REDACTED]";
const REDACTED_JWT_PLACEHOLDER = "[REDACTED_JWT]";
const REDACTED_KEY_PLACEHOLDER = "[REDACTED_PRIVATE_KEY]";

export interface RedactOptions {
  maxDepth?: number;
  maxArrayLength?: number;
  maxKeysPerObject?: number;
  maxStringLength?: number;
}

export interface SanitizeAuditDetailsOptions extends RedactOptions {
  maxBytes?: number;
}

const DEFAULT_REDACT_OPTIONS: Required<RedactOptions> = {
  maxDepth: 5,
  maxArrayLength: 30,
  maxKeysPerObject: 40,
  maxStringLength: 500,
};

const DEFAULT_MAX_AUDIT_DETAILS_BYTES = 4096;

const SENSITIVE_KEY_PATTERN =
  /(password|passwd|pwd|passphrase|secret|token|cookie|authorization|api[_-]?key|session|credential|private[_-]?key|priv[_-]?key|signing[_-]?key|indexnow[_-]?key)/i;

const SENSITIVE_QUERY_PARAMS = new Set([
  "token",
  "access_token",
  "refresh_token",
  "id_token",
  "key",
  "apikey",
  "api_key",
  "secret",
  "client_secret",
  "sig",
  "signature",
  "auth",
  "authorization",
  "password",
  "passwd",
  "pwd",
  "jwt",
  "session",
  "session_id",
  "sid",
  "credential",
  "credentials",
]);

const URL_IN_TEXT_REGEX = /\b(?:https?|ftp|wss?|postgres(?:ql)?|mysql|redis|mongodb(?:\+srv)?):\/\/[^\s"'<>`]+/gi;
const URL_WITH_CREDS_REGEX = /[a-z][a-z0-9+.-]*:\/\/[^/\s:@]+:[^/\s@]*@/i;
const AUTH_SCHEME_REGEX = /\b(Bearer|Basic)\s+[A-Za-z0-9._~+/=-]{4,}/gi;
const JWT_REGEX = /\beyJ[A-Za-z0-9_-]{8,}\.eyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\b/g;
const PEM_KEY_REGEX = /-----BEGIN [A-Z0-9 ]*PRIVATE KEY-----[\s\S]*?(?:-----END [A-Z0-9 ]*PRIVATE KEY-----|$)/gi;
const SESSION_COOKIE_REGEX = /\b(tp_admin_session|tp_unlock_[a-zA-Z0-9_-]+)=([^;\s]+)/gi;

function isSensitiveKey(key: string): boolean {
  return SENSITIVE_KEY_PATTERN.test(key.trim());
}

function isSensitiveQueryParam(paramName: string): boolean {
  const lower = paramName.trim().toLowerCase();
  if (SENSITIVE_QUERY_PARAMS.has(lower)) return true;
  return SENSITIVE_KEY_PATTERN.test(lower);
}

function isRedactedMarker(value: string): boolean {
  const trimmed = value.trim();
  return (
    trimmed === "" ||
    trimmed === REDACTED_PLACEHOLDER ||
    trimmed === REDACTED_JWT_PLACEHOLDER ||
    trimmed === REDACTED_KEY_PLACEHOLDER ||
    trimmed === "%5BREDACTED%5D"
  );
}

function redactParsedUrl(parsed: URL): string {
  const hadCreds = Boolean(parsed.username || parsed.password);
  if (hadCreds) {
    parsed.username = "";
    parsed.password = "";
  }

  let changedParams = false;
  const keys = Array.from(new Set(parsed.searchParams.keys()));
  for (const key of keys) {
    if (isSensitiveQueryParam(key)) {
      const count = parsed.searchParams.getAll(key).length;
      parsed.searchParams.delete(key);
      for (let i = 0; i < count; i++) {
        parsed.searchParams.append(key, REDACTED_PLACEHOLDER);
      }
      changedParams = true;
    }
  }

  if (!hadCreds && !changedParams) {
    return parsed.toString();
  }
  return parsed.toString();
}

function redactRelativeUrl(raw: string): string {
  const qIndex = raw.indexOf("?");
  if (qIndex === -1) return raw;
  const hashIndex = raw.indexOf("#", qIndex);
  const pathPart = raw.slice(0, qIndex);
  const queryPart = hashIndex === -1 ? raw.slice(qIndex + 1) : raw.slice(qIndex + 1, hashIndex);
  const hashPart = hashIndex === -1 ? "" : raw.slice(hashIndex);

  const params = new URLSearchParams(queryPart);
  let mutated = false;
  const keys = Array.from(new Set(params.keys()));
  for (const key of keys) {
    if (isSensitiveQueryParam(key)) {
      const count = params.getAll(key).length;
      params.delete(key);
      for (let i = 0; i < count; i++) {
        params.append(key, REDACTED_PLACEHOLDER);
      }
      mutated = true;
    }
  }
  if (!mutated) return raw;
  const rebuilt = params.toString();
  return `${pathPart}${rebuilt ? `?${rebuilt}` : ""}${hashPart}`;
}

/**
 * Strips `user:pass@` credentials and redacts sensitive query parameters from a URL
 * or any URLs embedded inside a text string.
 */
export function redactUrlCredentials(rawUrl: string): string {
  if (!rawUrl) return "";
  const trimmed = rawUrl.trim();

  // Direct absolute URL
  if (/^[a-z][a-z0-9+.-]*:\/\//i.test(trimmed) && !/\s/.test(trimmed)) {
    try {
      const parsed = new URL(trimmed);
      return redactParsedUrl(parsed);
    } catch {
      return trimmed.replace(URL_WITH_CREDS_REGEX, (match) => {
        const schemeIdx = match.indexOf("://");
        return schemeIdx === -1 ? REDACTED_PLACEHOLDER : `${match.slice(0, schemeIdx + 3)}`;
      });
    }
  }

  // Direct relative URL with query string
  if (trimmed.startsWith("/") && !trimmed.startsWith("//") && !/\s/.test(trimmed)) {
    return redactRelativeUrl(trimmed);
  }

  // Free-form text that may contain embedded URLs
  return rawUrl.replace(URL_IN_TEXT_REGEX, (candidate) => {
    const trailingMatch = /[.,;!?)\]]+$/.exec(candidate);
    const trailing = trailingMatch ? trailingMatch[0] : "";
    const core = trailing ? candidate.slice(0, -trailing.length) : candidate;
    try {
      const parsed = new URL(core);
      return `${redactParsedUrl(parsed)}${trailing}`;
    } catch {
      const stripped = core.replace(URL_WITH_CREDS_REGEX, (m) => {
        const idx = m.indexOf("://");
        return idx === -1 ? "" : m.slice(0, idx + 3);
      });
      return `${stripped}${trailing}`;
    }
  });
}

function scrubStringValue(input: string, maxStringLength: number): string {
  let out = redactUrlCredentials(input);
  out = out.replace(PEM_KEY_REGEX, REDACTED_KEY_PLACEHOLDER);
  out = out.replace(JWT_REGEX, REDACTED_JWT_PLACEHOLDER);
  out = out.replace(AUTH_SCHEME_REGEX, (_full, scheme: string) => `${scheme} ${REDACTED_PLACEHOLDER}`);
  out = out.replace(SESSION_COOKIE_REGEX, (_full, name: string) => `${name}=${REDACTED_PLACEHOLDER}`);

  if (out.length > maxStringLength) {
    out = `${out.slice(0, Math.max(0, maxStringLength - 3))}...`;
  }
  return out;
}

function redactRecursive(
  value: unknown,
  opts: Required<RedactOptions>,
  depth: number,
  seen: WeakSet<object>,
): unknown {
  if (value === null || value === undefined) return value;

  if (typeof value === "string") {
    return scrubStringValue(value, opts.maxStringLength);
  }

  if (typeof value === "number") {
    return Number.isFinite(value) ? value : String(value);
  }

  if (typeof value === "boolean") {
    return value;
  }

  if (typeof value === "bigint") {
    return value.toString();
  }

  if (typeof value === "function" || typeof value === "symbol") {
    return `[${typeof value}]`;
  }

  if (value instanceof Date) {
    return Number.isNaN(value.getTime()) ? null : value.toISOString();
  }

  if (value instanceof Error) {
    return {
      name: scrubStringValue(value.name, 80),
      message: scrubStringValue(value.message, opts.maxStringLength),
    };
  }

  if (value instanceof URL) {
    return redactParsedUrl(new URL(value.toString()));
  }

  if (value instanceof Uint8Array || value instanceof ArrayBuffer) {
    const byteLength = value.byteLength;
    return `[Binary:${byteLength}B]`;
  }

  if (typeof value !== "object") {
    return String(value);
  }

  if (seen.has(value)) {
    return "[Circular]";
  }

  if (depth >= opts.maxDepth) {
    return Array.isArray(value) ? `[Array(${value.length})]` : "[MaxDepth]";
  }

  seen.add(value);
  try {
    if (Array.isArray(value)) {
      const limit = Math.min(value.length, opts.maxArrayLength);
      const out: unknown[] = [];
      for (let i = 0; i < limit; i++) {
        out.push(redactRecursive(value[i], opts, depth + 1, seen));
      }
      if (value.length > opts.maxArrayLength) {
        out.push(`[+${value.length - opts.maxArrayLength} items]`);
      }
      return out;
    }

    const entries = Object.entries(value as Record<string, unknown>);
    const out: Record<string, unknown> = {};
    const limit = Math.min(entries.length, opts.maxKeysPerObject);
    for (let i = 0; i < limit; i++) {
      const entry = entries[i];
      if (!entry) continue;
      const [rawKey, rawVal] = entry;
      const safeKey = rawKey.slice(0, 80);
      if (isSensitiveKey(safeKey)) {
        out[safeKey] = REDACTED_PLACEHOLDER;
      } else {
        out[safeKey] = redactRecursive(rawVal, opts, depth + 1, seen);
      }
    }
    if (entries.length > opts.maxKeysPerObject) {
      out._omittedKeys = entries.length - opts.maxKeysPerObject;
    }
    return out;
  } finally {
    seen.delete(value);
  }
}

/**
 * Recursively redacts sensitive keys, credential-bearing URLs, tokens, cookies, and private keys,
 * enforcing strict depth, key count, array length, and string length limits.
 */
export function redactSensitiveValue(value: unknown, options: RedactOptions = {}): unknown {
  const opts: Required<RedactOptions> = {
    maxDepth: Math.max(1, Math.min(10, options.maxDepth ?? DEFAULT_REDACT_OPTIONS.maxDepth)),
    maxArrayLength: Math.max(1, Math.min(100, options.maxArrayLength ?? DEFAULT_REDACT_OPTIONS.maxArrayLength)),
    maxKeysPerObject: Math.max(1, Math.min(100, options.maxKeysPerObject ?? DEFAULT_REDACT_OPTIONS.maxKeysPerObject)),
    maxStringLength: Math.max(16, Math.min(2000, options.maxStringLength ?? DEFAULT_REDACT_OPTIONS.maxStringLength)),
  };
  return redactRecursive(value, opts, 0, new WeakSet<object>());
}

const utf8Encoder = new TextEncoder();

function measureJsonBytes(obj: Record<string, unknown>): number {
  return utf8Encoder.encode(JSON.stringify(obj)).byteLength;
}

/**
 * Produces a strictly redacted, UTF-8 byte-bounded plain object safe to persist in `admin_audit_logs.details_json`.
 */
export function sanitizeAuditDetails(
  details: unknown,
  options: SanitizeAuditDetailsOptions = {},
): Record<string, unknown> {
  const maxBytes = Math.max(128, Math.min(16384, options.maxBytes ?? DEFAULT_MAX_AUDIT_DETAILS_BYTES));
  if (details === null || details === undefined) {
    return {};
  }

  const redacted = redactSensitiveValue(details, options);
  let record: Record<string, unknown>;
  if (typeof redacted === "object" && redacted !== null && !Array.isArray(redacted)) {
    record = { ...(redacted as Record<string, unknown>) };
  } else {
    record = { value: redacted };
  }

  if (measureJsonBytes(record) <= maxBytes) {
    return record;
  }

  // Progressively trim fields to stay strictly within maxBytes
  const trimmed: Record<string, unknown> = {};
  for (const [key, val] of Object.entries(record)) {
    const candidate: Record<string, unknown> = { ...trimmed, [key]: val, _truncated: true };
    if (measureJsonBytes(candidate) <= maxBytes) {
      trimmed[key] = val;
    } else if (typeof val === "string") {
      const shortVal = `${val.slice(0, 64)}...`;
      const shortCandidate: Record<string, unknown> = { ...trimmed, [key]: shortVal, _truncated: true };
      if (measureJsonBytes(shortCandidate) <= maxBytes) {
        trimmed[key] = shortVal;
      }
      break;
    } else {
      break;
    }
  }
  trimmed._truncated = true;
  return trimmed;
}

/**
 * Masks an email address or opaque token for safe display without exposing raw secrets.
 */
export function maskEmailOrToken(value: string): string {
  const trimmed = value.trim();
  if (!trimmed) return "";

  const atIndex = trimmed.indexOf("@");
  if (atIndex > 0 && atIndex < trimmed.length - 1 && !/\s/.test(trimmed)) {
    const local = trimmed.slice(0, atIndex);
    const domain = trimmed.slice(atIndex + 1);
    if (local.length <= 2) {
      return `${local[0] ?? "*"}***@${domain}`;
    }
    return `${local.slice(0, 2)}***${local.slice(-1)}@${domain}`;
  }

  if (trimmed.length <= 6) {
    return "***";
  }
  if (trimmed.length <= 12) {
    return `${trimmed.slice(0, 2)}***${trimmed.slice(-2)}`;
  }
  return `${trimmed.slice(0, 4)}***${trimmed.slice(-4)}`;
}

function stringContainsSecretLeak(text: string): boolean {
  if (!text) return false;
  if (URL_WITH_CREDS_REGEX.test(text)) return true;

  PEM_KEY_REGEX.lastIndex = 0;
  if (PEM_KEY_REGEX.test(text)) return true;

  JWT_REGEX.lastIndex = 0;
  if (JWT_REGEX.test(text)) return true;

  AUTH_SCHEME_REGEX.lastIndex = 0;
  let authMatch: RegExpExecArray | null;
  while ((authMatch = AUTH_SCHEME_REGEX.exec(text)) !== null) {
    const rest = authMatch[0].slice((authMatch[1]?.length ?? 0)).trim();
    if (!isRedactedMarker(rest)) return true;
  }

  SESSION_COOKIE_REGEX.lastIndex = 0;
  let cookieMatch: RegExpExecArray | null;
  while ((cookieMatch = SESSION_COOKIE_REGEX.exec(text)) !== null) {
    if (!isRedactedMarker(cookieMatch[2] ?? "")) return true;
  }

  // Inspect query parameters inside any absolute or relative URL fragments
  const queryMatches = text.matchAll(/[?&]([a-zA-Z0-9_.-]+)=([^&#\s"'<>`]+)/g);
  for (const m of queryMatches) {
    const paramName = m[1] ?? "";
    const paramVal = m[2] ?? "";
    if (isSensitiveQueryParam(paramName) && !isRedactedMarker(paramVal)) {
      return true;
    }
  }

  return false;
}

function detectLeakRecursive(value: unknown, depth: number, seen: WeakSet<object>): boolean {
  if (depth > 12 || value === null || value === undefined) return false;
  if (typeof value === "string") {
    return stringContainsSecretLeak(value);
  }
  if (typeof value !== "object") return false;
  if (seen.has(value)) return false;

  seen.add(value);
  try {
    if (Array.isArray(value)) {
      for (const item of value) {
        if (detectLeakRecursive(item, depth + 1, seen)) return true;
      }
      return false;
    }

    for (const [key, val] of Object.entries(value as Record<string, unknown>)) {
      if (isSensitiveKey(key)) {
        if (typeof val === "string" && !isRedactedMarker(val)) {
          return true;
        }
        if (typeof val === "number" || typeof val === "bigint") {
          return true;
        }
      }
      if (detectLeakRecursive(val, depth + 1, seen)) {
        return true;
      }
    }
    return false;
  } finally {
    seen.delete(value);
  }
}

/**
 * Defense-in-depth detector verifying whether a value still contains unredacted secrets,
 * credential-bearing URLs, JWTs, private keys, or sensitive query parameters.
 */
export function containsSecretLeak(value: unknown): boolean {
  return detectLeakRecursive(value, 0, new WeakSet<object>());
}
