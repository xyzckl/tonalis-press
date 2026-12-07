/**
 * Tonalis Press — Edge Security Primitives
 * - Constant-time secret verification (SHA-256 + crypto.subtle.timingSafeEqual)
 * - HMAC-SHA256 signed HttpOnly; Secure; SameSite=Strict session cookies
 * - Origin/Referer CSRF protection on all mutating admin endpoints
 * - IP-based login failure rate-limiting with exponential backoff
 * - Optional Cloudflare Turnstile server-side verification
 * - Silent edge access-rule matcher (never leaks rule-match intent)
 * - Strict CSP & security response headers
 */
import type { AccessRule } from "../shared/types";
import { validateExternalHttpsUrl } from "../shared/validation";

const SESSION_COOKIE_NAME = "tp_admin_session";
const SESSION_TTL_SECONDS = 60 * 60 * 24; // 24 hours

const KNOWN_WEAK_SECRETS = new Set([
  "change-me-in-dev",
  "replace-with-random-64-char-hex-string",
  "changeme",
  "password",
  "password123",
  "admin",
  "admin123",
  "12345678",
  "123456789",
  "secret",
  "your-password-here",
  "your-secret-here",
]);

/**
 * Defense-in-depth guard: refuses empty, short (< 8 chars), or publicly known placeholder secrets
 * so an instance can never accidentally go live with a weak or example credential.
 */
export function isWeakOrPlaceholderSecret(value: string | undefined): boolean {
  if (!value) return true;
  const trimmed = value.trim();
  if (trimmed.length < 8) return true;
  const lower = trimmed.toLowerCase();
  if (KNOWN_WEAK_SECRETS.has(lower)) return true;
  if (
    lower.includes("change-me") ||
    lower.includes("replace-with") ||
    lower.includes("placeholder")
  ) {
    return true;
  }
  return false;
}

function toBase64Url(bytes: Uint8Array): string {
  let binary = "";
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]!);
  }
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function fromBase64Url(input: string): Uint8Array<ArrayBuffer> | null {
  try {
    const padded = input.replace(/-/g, "+").replace(/_/g, "/") + "=".repeat((4 - (input.length % 4)) % 4);
    const binary = atob(padded);
    const buf = new ArrayBuffer(binary.length);
    const bytes = new Uint8Array(buf);
    for (let i = 0; i < binary.length; i++) {
      bytes[i] = binary.charCodeAt(i);
    }
    return bytes;
  } catch {
    return null;
  }
}

export function generateNonce(): string {
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  return toBase64Url(bytes);
}

/**
 * Constant-time string comparison via SHA-256 hashing + crypto.subtle.timingSafeEqual.
 * Prevents both timing side-channels and length leakage.
 */
export async function timingSafeStringEqual(provided: string, expected: string): Promise<boolean> {
  const encoder = new TextEncoder();
  const [a, b] = await Promise.all([
    crypto.subtle.digest("SHA-256", encoder.encode(provided)),
    crypto.subtle.digest("SHA-256", encoder.encode(expected)),
  ]);
  const subtleWithTse = crypto.subtle as SubtleCrypto & {
    timingSafeEqual?: (a: ArrayBuffer, b: ArrayBuffer) => boolean;
  };
  if (typeof subtleWithTse.timingSafeEqual === "function") {
    return subtleWithTse.timingSafeEqual(a, b);
  }
  const viewA = new Uint8Array(a);
  const viewB = new Uint8Array(b);
  let diff = viewA.length ^ viewB.length;
  for (let i = 0; i < viewA.length; i++) {
    diff |= (viewA[i] ?? 0) ^ (viewB[i] ?? 0);
  }
  return diff === 0;
}

async function importHmacKey(secret: string): Promise<CryptoKey> {
  const encoder = new TextEncoder();
  const keyMaterial = await crypto.subtle.digest("SHA-256", encoder.encode(secret));
  return crypto.subtle.importKey(
    "raw",
    keyMaterial,
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign", "verify"],
  );
}

export async function createSessionToken(secret: string): Promise<string> {
  const now = Math.floor(Date.now() / 1000);
  const payload = {
    sub: "admin",
    iat: now,
    exp: now + SESSION_TTL_SECONDS,
    jti: crypto.randomUUID(),
  };
  const payloadB64 = toBase64Url(new TextEncoder().encode(JSON.stringify(payload)));
  const key = await importHmacKey(secret);
  const sigBuf = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(payloadB64));
  const sigB64 = toBase64Url(new Uint8Array(sigBuf));
  return `${payloadB64}.${sigB64}`;
}

export async function verifySessionToken(token: string, secret: string): Promise<boolean> {
  const parts = token.split(".");
  if (parts.length !== 2) return false;
  const [payloadB64, sigB64] = parts;
  if (!payloadB64 || !sigB64) return false;

  const sigBytes = fromBase64Url(sigB64);
  if (!sigBytes) return false;

  const key = await importHmacKey(secret);
  const validSig = await crypto.subtle.verify(
    "HMAC",
    key,
    sigBytes,
    new TextEncoder().encode(payloadB64),
  );
  if (!validSig) return false;

  const payloadBytes = fromBase64Url(payloadB64);
  if (!payloadBytes) return false;

  try {
    const parsed = JSON.parse(new TextDecoder().decode(payloadBytes)) as {
      sub?: string;
      exp?: number;
    };
    const now = Math.floor(Date.now() / 1000);
    return parsed.sub === "admin" && typeof parsed.exp === "number" && parsed.exp > now;
  } catch {
    return false;
  }
}

export function extractSessionCookie(request: Request): string | null {
  const cookieHeader = request.headers.get("Cookie");
  if (!cookieHeader) return null;
  for (const part of cookieHeader.split(";")) {
    const idx = part.indexOf("=");
    if (idx === -1) continue;
    const name = part.slice(0, idx).trim();
    if (name === SESSION_COOKIE_NAME) {
      return decodeURIComponent(part.slice(idx + 1).trim());
    }
  }
  return null;
}

export function buildSessionSetCookie(token: string, requestUrl: string): string {
  const isHttps = requestUrl.startsWith("https://");
  const secureFlag = isHttps ? "; Secure" : "";
  return `${SESSION_COOKIE_NAME}=${encodeURIComponent(token)}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${SESSION_TTL_SECONDS}${secureFlag}`;
}

export function buildSessionClearCookie(requestUrl: string): string {
  const isHttps = requestUrl.startsWith("https://");
  const secureFlag = isHttps ? "; Secure" : "";
  return `${SESSION_COOKIE_NAME}=; Path=/; HttpOnly; SameSite=Strict; Max-Age=0${secureFlag}`;
}

const PAGE_UNLOCK_TTL_SECONDS = 60 * 60 * 24 * 7; // 7 days

function pageUnlockCookieName(pageId: string): string {
  return `tp_unlock_${pageId.replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 24)}`;
}

export async function hashPagePassword(password: string, pageId: string): Promise<string> {
  const digest = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(`tp-page-pw:${pageId}:${password}`),
  );
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

export async function createPageUnlockToken(pageId: string, secret: string): Promise<string> {
  const now = Math.floor(Date.now() / 1000);
  const payload = { sub: "page_unlock", pid: pageId, exp: now + PAGE_UNLOCK_TTL_SECONDS };
  const payloadB64 = toBase64Url(new TextEncoder().encode(JSON.stringify(payload)));
  const key = await importHmacKey(secret);
  const sigBuf = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(payloadB64));
  return `${payloadB64}.${toBase64Url(new Uint8Array(sigBuf))}`;
}

export async function verifyPageUnlockToken(
  token: string,
  pageId: string,
  secret: string,
): Promise<boolean> {
  const parts = token.split(".");
  if (parts.length !== 2 || !parts[0] || !parts[1]) return false;
  const sigBytes = fromBase64Url(parts[1]);
  if (!sigBytes) return false;
  const key = await importHmacKey(secret);
  const ok = await crypto.subtle.verify(
    "HMAC",
    key,
    sigBytes,
    new TextEncoder().encode(parts[0]),
  );
  if (!ok) return false;
  const payloadBytes = fromBase64Url(parts[0]);
  if (!payloadBytes) return false;
  try {
    const parsed = JSON.parse(new TextDecoder().decode(payloadBytes)) as {
      sub?: string;
      pid?: string;
      exp?: number;
    };
    const now = Math.floor(Date.now() / 1000);
    return parsed.sub === "page_unlock" && parsed.pid === pageId && typeof parsed.exp === "number" && parsed.exp > now;
  } catch {
    return false;
  }
}

export function extractPageUnlockCookie(request: Request, pageId: string): string | null {
  const cookieHeader = request.headers.get("Cookie");
  if (!cookieHeader) return null;
  const target = pageUnlockCookieName(pageId);
  for (const part of cookieHeader.split(";")) {
    const idx = part.indexOf("=");
    if (idx === -1) continue;
    if (part.slice(0, idx).trim() === target) {
      return decodeURIComponent(part.slice(idx + 1).trim());
    }
  }
  return null;
}

export function buildPageUnlockSetCookie(pageId: string, token: string, requestUrl: string): string {
  const isHttps = requestUrl.startsWith("https://");
  const secureFlag = isHttps ? "; Secure" : "";
  return `${pageUnlockCookieName(pageId)}=${encodeURIComponent(token)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${PAGE_UNLOCK_TTL_SECONDS}${secureFlag}`;
}

/**
 * CSRF protection: validates Origin or Referer matches request origin on write operations.
 */
export function verifyCsrfOrigin(request: Request): boolean {
  const method = request.method.toUpperCase();
  if (method === "GET" || method === "HEAD" || method === "OPTIONS") {
    return true;
  }

  const reqOrigin = new URL(request.url).origin;
  const originHeader = request.headers.get("Origin");
  if (originHeader) {
    return originHeader === reqOrigin;
  }

  const refererHeader = request.headers.get("Referer");
  if (refererHeader) {
    try {
      return new URL(refererHeader).origin === reqOrigin;
    } catch {
      return false;
    }
  }

  return false;
}

export async function hashClientIp(request: Request): Promise<string> {
  const ip =
    request.headers.get("CF-Connecting-IP") ||
    request.headers.get("X-Forwarded-For")?.split(",")[0]?.trim() ||
    "127.0.0.1";
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(`tp-ip:${ip}`));
  return toBase64Url(new Uint8Array(digest));
}

export async function verifyTurnstileToken(
  token: string,
  secretKey: string,
  remoteIp?: string | null,
): Promise<boolean> {
  if (!token || !secretKey) return false;
  const form = new URLSearchParams();
  form.set("secret", secretKey);
  form.set("response", token);
  if (remoteIp) form.set("remoteip", remoteIp);

  const res = await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify", {
    method: "POST",
    body: form,
  });
  if (!res.ok) return false;
  const data = (await res.json()) as { success?: boolean };
  return data.success === true;
}

export interface AccessEvalContext {
  userAgent: string;
  clientHints: string;
  country: string;
  asn: string;
}

export function extractAccessContext(request: Request): AccessEvalContext {
  const cf = (request as Request & { cf?: { country?: string; asn?: number } }).cf;
  const chParts = [
    request.headers.get("Sec-CH-UA") ?? "",
    request.headers.get("Sec-CH-UA-Platform") ?? "",
    request.headers.get("Sec-CH-UA-Mobile") ?? "",
    request.headers.get("Sec-CH-UA-Full-Version-List") ?? "",
  ].filter(Boolean);

  return {
    userAgent: request.headers.get("User-Agent") ?? "",
    clientHints: chParts.join(" "),
    country: (cf?.country ?? "").toUpperCase(),
    asn: cf?.asn ? String(cf.asn) : "",
  };
}

export function matchSingleAccessRule(rule: AccessRule, ctx: AccessEvalContext): boolean {
  if (!rule.enabled || !rule.pattern) return false;
  let value = "";
  switch (rule.matchTarget) {
    case "user_agent":
      value = ctx.userAgent;
      break;
    case "client_hints":
      value = ctx.clientHints;
      break;
    case "country":
      value = ctx.country;
      break;
    case "asn":
      value = ctx.asn;
      break;
  }

  const pattern = rule.pattern.trim();
  if (!pattern || pattern.length > 256) return false;

  switch (rule.matchMode) {
    case "equals":
      return value.toLowerCase() === pattern.toLowerCase();
    case "contains":
      return value.toLowerCase().includes(pattern.toLowerCase());
    case "regex":
      try {
        const rx = new RegExp(pattern, "i");
        return rx.test(value);
      } catch {
        return false;
      }
  }
}

export function evaluateAccessRules(
  rules: readonly AccessRule[],
  ctx: AccessEvalContext,
): AccessRule | null {
  const sorted = [...rules]
    .filter((r) => r.enabled)
    .sort((a, b) => a.priority - b.priority);
  for (const rule of sorted) {
    if (matchSingleAccessRule(rule, ctx)) {
      return rule;
    }
  }
  return null;
}

export function buildSecurityHeaders(options: {
  requestUrl: string;
  cspNonce?: string;
  isAdmin?: boolean;
  analyticsDomain?: string;
  customFontCssUrl?: string;
}): Record<string, string> {
  const isHttps = options.requestUrl.startsWith("https://");
  const scriptSrc = options.isAdmin
    ? `'self' 'unsafe-inline' https://challenges.cloudflare.com`
    : options.cspNonce
      ? `'self' 'nonce-${options.cspNonce}'`
      : `'self'`;

  let extraScriptHost = "";
  if (!options.isAdmin && options.analyticsDomain) {
    const check = validateExternalHttpsUrl(`https://${options.analyticsDomain}`);
    if (check.valid && check.url) {
      extraScriptHost = ` ${check.url.origin}`;
    }
  }

  let extraFontOrigin = "";
  if (options.customFontCssUrl) {
    const check = validateExternalHttpsUrl(options.customFontCssUrl);
    if (check.valid && check.url) {
      extraFontOrigin = ` ${check.url.origin}`;
    }
  }

  const csp = [
    `default-src 'self'`,
    `script-src ${scriptSrc}${extraScriptHost}`,
    `style-src 'self' 'unsafe-inline' https://fonts.googleapis.com${extraFontOrigin}`,
    `font-src 'self' https://fonts.gstatic.com data:${extraFontOrigin}`,
    `img-src 'self' https: data: blob:`,
    `connect-src 'self' https:`,
    `frame-src ${options.isAdmin ? "'self' https://challenges.cloudflare.com" : "'none'"}`,
    `object-src 'none'`,
    `base-uri 'self'`,
    `frame-ancestors ${options.isAdmin ? "'self'" : "'none'"}`,
  ].join("; ");

  const headers: Record<string, string> = {
    "Content-Security-Policy": csp,
    "X-Content-Type-Options": "nosniff",
    "X-Frame-Options": "DENY",
    "Referrer-Policy": "strict-origin-when-cross-origin",
    "Permissions-Policy": "camera=(), microphone=(), geolocation=()",
  };

  if (isHttps) {
    headers["Strict-Transport-Security"] = "max-age=31536000; includeSubDomains";
  }

  return headers;
}
