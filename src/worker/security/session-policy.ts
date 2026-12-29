/**
 * Tonalis Press — Session Policy, Password Strength Classifier, Header Auditor & Request Fingerprinting
 * Zero-secret design: NEVER returns or logs raw passwords, session tokens, secrets, or client IPs.
 */
import { isWeakOrPlaceholderSecret } from "../security";

export type PasswordStrengthTier = "very_weak" | "weak" | "fair" | "strong" | "very_strong";

export interface PasswordPolicyEvaluation {
  acceptable: boolean;
  tier: PasswordStrengthTier;
  tierLabel: string;
  score: number;
  length: number;
  estimatedEntropyBits: number;
  characterClasses: {
    lowercase: boolean;
    uppercase: boolean;
    digits: boolean;
    symbols: boolean;
  };
  issues: string[];
  recommendations: string[];
}

export type SessionInspectionReason =
  | "ok"
  | "missing"
  | "malformed"
  | "invalid_signature"
  | "expired"
  | "invalid_subject";

export interface SessionTokenMetadata {
  valid: boolean;
  reason: SessionInspectionReason;
  reasonLabel: string;
  issuedAt: string | null;
  expiresAt: string | null;
  remainingSeconds: number;
  nearExpiry: boolean;
  ttlSeconds: number;
}

export interface InspectSessionOptions {
  nearExpiryThresholdSeconds?: number;
  nowSeconds?: number;
}

export type HeaderAuditStatus = "pass" | "warning" | "error";

export interface HeaderAuditItem {
  header: string;
  title: string;
  status: HeaderAuditStatus;
  present: boolean;
  summary: string;
  recommendation: string;
}

export interface HeaderAuditReport {
  checkedAt: string;
  score: number;
  healthy: boolean;
  errorCount: number;
  warningCount: number;
  items: HeaderAuditItem[];
}

export interface AuditHeadersOptions {
  isHttps?: boolean;
  isAdmin?: boolean;
}

export interface RequestFingerprint {
  fingerprint: string;
  ipBucket: string;
  uaBucket: string;
  country: string;
  protocol: "https" | "http";
}

const COMMON_WEAK_FRAGMENTS = [
  "password",
  "passwd",
  "admin",
  "qwerty",
  "asdfgh",
  "zxcvbn",
  "123456",
  "654321",
  "111111",
  "000000",
  "letmein",
  "welcome",
  "iloveyou",
  "tonalis",
  "default",
  "changeme",
  "example",
  "test123",
];

const TIER_LABELS: Record<PasswordStrengthTier, string> = {
  very_weak: "极弱",
  weak: "偏弱",
  fair: "一般",
  strong: "较强",
  very_strong: "高强度",
};

const SESSION_REASON_LABELS: Record<SessionInspectionReason, string> = {
  ok: "当前登录会话有效",
  missing: "未检测到后台登录会话",
  malformed: "登录会话凭据格式无效",
  invalid_signature: "登录会话签名校验未通过",
  expired: "登录会话已过期，请重新登录",
  invalid_subject: "登录会话归属类型不匹配",
};

function hasSequentialRun(input: string): boolean {
  if (input.length < 4) return false;
  let asc = 1;
  let desc = 1;
  for (let i = 1; i < input.length; i++) {
    const prev = input.charCodeAt(i - 1);
    const curr = input.charCodeAt(i);
    if (curr === prev + 1) {
      asc += 1;
      desc = 1;
    } else if (curr === prev - 1) {
      desc += 1;
      asc = 1;
    } else {
      asc = 1;
      desc = 1;
    }
    if (asc >= 4 || desc >= 4) return true;
  }
  return false;
}

function hasRepeatedCluster(input: string): boolean {
  return /(.)\1{3,}/.test(input);
}

function estimatePasswordEntropyBits(
  trimmed: string,
  classes: PasswordPolicyEvaluation["characterClasses"],
): number {
  if (!trimmed) return 0;
  let poolSize = 0;
  if (classes.lowercase) poolSize += 26;
  if (classes.uppercase) poolSize += 26;
  if (classes.digits) poolSize += 10;
  if (classes.symbols) poolSize += 32;
  // Account for non-ASCII characters (e.g., CJK or extended Unicode) safely
  if (/[^\x20-\x7E]/.test(trimmed)) {
    poolSize += 64;
  }
  if (poolSize <= 1) return 0;

  // Discount repeated characters using unique-character diversity factor
  const uniqueChars = new Set(Array.from(trimmed)).size;
  const diversityFactor = Math.max(0.35, Math.min(1, uniqueChars / Math.min(trimmed.length, 24)));
  const rawBits = trimmed.length * Math.log2(poolSize);
  return Math.round(rawBits * diversityFactor);
}

/**
 * Classifies password strength based on length, character diversity, entropy estimate,
 * and common/placeholder pattern detection without EVER echoing the input string.
 */
export function evaluatePasswordPolicy(value: string | undefined): PasswordPolicyEvaluation {
  const raw = typeof value === "string" ? value : "";
  const trimmed = raw.trim();
  const length = trimmed.length;

  const characterClasses = {
    lowercase: /[a-z]/.test(trimmed),
    uppercase: /[A-Z]/.test(trimmed),
    digits: /[0-9]/.test(trimmed),
    symbols: /[^a-zA-Z0-9\s]/.test(trimmed),
  };

  const classCount = [
    characterClasses.lowercase,
    characterClasses.uppercase,
    characterClasses.digits,
    characterClasses.symbols,
  ].filter(Boolean).length;

  const issues: string[] = [];
  const recommendations: string[] = [];

  if (length === 0) {
    return {
      acceptable: false,
      tier: "very_weak",
      tierLabel: TIER_LABELS.very_weak,
      score: 0,
      length: 0,
      estimatedEntropyBits: 0,
      characterClasses,
      issues: ["尚未填写密码。"],
      recommendations: ["请设置至少 12 位包含大小写字母、数字和符号的独立随机密码。"],
    };
  }

  const isPlaceholder = isWeakOrPlaceholderSecret(trimmed);
  const lower = trimmed.toLowerCase();
  const containsCommonWord = COMMON_WEAK_FRAGMENTS.some((word) => lower.includes(word));
  const hasSequence = hasSequentialRun(lower);
  const hasRepeats = hasRepeatedCluster(trimmed);
  const estimatedEntropyBits = estimatePasswordEntropyBits(trimmed, characterClasses);

  let score = 0;

  // Length contribution (up to 42 points)
  if (length >= 24) score += 42;
  else if (length >= 16) score += 36;
  else if (length >= 12) score += 28;
  else if (length >= 8) score += 16;
  else score += Math.max(2, length * 2);

  // Character class diversity (up to 28 points)
  score += classCount * 7;

  // Entropy bonus (up to 30 points)
  score += Math.min(30, Math.round((estimatedEntropyBits / 90) * 30));

  // Deductions & plain-Chinese guidance
  if (raw !== trimmed) {
    issues.push("密码首尾包含多余空格，输入时容易导致误判。");
    recommendations.push("建议移除首尾空格后再保存密码。");
    score -= 6;
  }

  if (length < 8) {
    issues.push("密码长度不足 8 位，容易被自动化脚本快速猜解。");
    recommendations.push("请至少增加至 12 位以上，高安全场景建议使用 16 位以上随机口令。");
  } else if (length < 12) {
    issues.push("密码长度偏短，抗暴力破解能力有限。");
    recommendations.push("建议将密码长度提升至 12 至 20 位。");
  }

  if (classCount < 3) {
    issues.push("字符组合类型偏单一。");
    recommendations.push("建议混合使用大写字母、小写字母、数字和常见符号。");
  }

  if (isPlaceholder) {
    issues.push("密码属于常见默认占位词或公开弱口令，系统禁止直接使用。");
    recommendations.push("请立即更换为密码管理器生成的全新独立随机密码。");
    score = Math.min(score, 18);
  } else if (containsCommonWord) {
    issues.push("密码中包含常见弱口令片段，容易命中字典攻击。");
    recommendations.push("请避免使用常见英文单词、站点名称或简单数字串。");
    score -= 22;
  }

  if (hasSequence) {
    issues.push("密码中包含连续递增或递减字符片段。");
    recommendations.push("请打散连续字符排列，提高随机性。");
    score -= 12;
  }

  if (hasRepeats) {
    issues.push("密码中包含过多重复字符，降低了实际强度。");
    recommendations.push("请减少连续重复的字符，改用更丰富的随机组合。");
    score -= 12;
  }

  const finalScore = Math.max(0, Math.min(100, Math.round(score)));

  let tier: PasswordStrengthTier;
  if (isPlaceholder || finalScore < 25) {
    tier = "very_weak";
  } else if (finalScore < 45) {
    tier = "weak";
  } else if (finalScore < 68) {
    tier = "fair";
  } else if (finalScore < 86) {
    tier = "strong";
  } else {
    tier = "very_strong";
  }

  const acceptable = !isPlaceholder && length >= 8 && finalScore >= 45;

  if (recommendations.length === 0) {
    recommendations.push("密码强度良好，请妥善保存并避免与其他网站共用相同密码。");
  }

  return {
    acceptable,
    tier,
    tierLabel: TIER_LABELS[tier],
    score: finalScore,
    length,
    estimatedEntropyBits,
    characterClasses,
    issues,
    recommendations,
  };
}

function fromBase64Url(input: string): Uint8Array<ArrayBuffer> | null {
  try {
    const padded =
      input.replace(/-/g, "+").replace(/_/g, "/") + "=".repeat((4 - (input.length % 4)) % 4);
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

async function importSessionHmacKey(secret: string): Promise<CryptoKey> {
  const encoder = new TextEncoder();
  const keyMaterial = await crypto.subtle.digest("SHA-256", encoder.encode(secret));
  return crypto.subtle.importKey(
    "raw",
    keyMaterial,
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["verify"],
  );
}

function invalidSessionResult(reason: Exclude<SessionInspectionReason, "ok">): SessionTokenMetadata {
  return {
    valid: false,
    reason,
    reasonLabel: SESSION_REASON_LABELS[reason],
    issuedAt: null,
    expiresAt: null,
    remainingSeconds: 0,
    nearExpiry: false,
    ttlSeconds: 0,
  };
}

/**
 * Cryptographically verifies an HMAC-SHA256 admin session token and extracts
 * strictly non-sensitive lifecycle metadata (`issuedAt`, `expiresAt`, `remainingSeconds`, `nearExpiry`).
 * NEVER returns the raw token, `jti`, or signing secret.
 */
export async function inspectSessionTokenMetadata(
  token: string | null | undefined,
  secret: string,
  options: InspectSessionOptions = {},
): Promise<SessionTokenMetadata> {
  const trimmedToken = typeof token === "string" ? token.trim() : "";
  if (!trimmedToken || !secret || secret.trim().length === 0) {
    return invalidSessionResult("missing");
  }

  const parts = trimmedToken.split(".");
  if (parts.length !== 2) {
    return invalidSessionResult("malformed");
  }

  const [payloadB64, sigB64] = parts;
  if (!payloadB64 || !sigB64) {
    return invalidSessionResult("malformed");
  }

  const sigBytes = fromBase64Url(sigB64);
  if (!sigBytes) {
    return invalidSessionResult("malformed");
  }

  try {
    const key = await importSessionHmacKey(secret);
    const validSig = await crypto.subtle.verify(
      "HMAC",
      key,
      sigBytes,
      new TextEncoder().encode(payloadB64),
    );
    if (!validSig) {
      return invalidSessionResult("invalid_signature");
    }
  } catch {
    return invalidSessionResult("invalid_signature");
  }

  const payloadBytes = fromBase64Url(payloadB64);
  if (!payloadBytes) {
    return invalidSessionResult("malformed");
  }

  let parsed: { sub?: unknown; iat?: unknown; exp?: unknown };
  try {
    parsed = JSON.parse(new TextDecoder().decode(payloadBytes)) as {
      sub?: unknown;
      iat?: unknown;
      exp?: unknown;
    };
  } catch {
    return invalidSessionResult("malformed");
  }

  if (parsed.sub !== "admin") {
    return invalidSessionResult("invalid_subject");
  }

  if (typeof parsed.exp !== "number" || !Number.isFinite(parsed.exp)) {
    return invalidSessionResult("malformed");
  }

  const nowSec =
    typeof options.nowSeconds === "number" && Number.isFinite(options.nowSeconds)
      ? Math.floor(options.nowSeconds)
      : Math.floor(Date.now() / 1000);

  const iatSec =
    typeof parsed.iat === "number" && Number.isFinite(parsed.iat) ? Math.floor(parsed.iat) : null;
  const expSec = Math.floor(parsed.exp);
  const ttlSeconds = iatSec !== null && expSec > iatSec ? expSec - iatSec : 0;
  const remainingSeconds = Math.max(0, expSec - nowSec);

  const issuedAt = iatSec !== null ? new Date(iatSec * 1000).toISOString() : null;
  const expiresAt = new Date(expSec * 1000).toISOString();

  if (remainingSeconds <= 0) {
    return {
      valid: false,
      reason: "expired",
      reasonLabel: SESSION_REASON_LABELS.expired,
      issuedAt,
      expiresAt,
      remainingSeconds: 0,
      nearExpiry: false,
      ttlSeconds,
    };
  }

  const defaultNearThreshold = ttlSeconds > 0 ? Math.min(7200, Math.floor(ttlSeconds * 0.15)) : 7200;
  const threshold = Math.max(
    60,
    Math.floor(options.nearExpiryThresholdSeconds ?? defaultNearThreshold),
  );

  return {
    valid: true,
    reason: "ok",
    reasonLabel: SESSION_REASON_LABELS.ok,
    issuedAt,
    expiresAt,
    remainingSeconds,
    nearExpiry: remainingSeconds <= threshold,
    ttlSeconds,
  };
}

function readHeaderCaseInsensitive(
  headers: Headers | Record<string, string | undefined>,
  name: string,
): string {
  if (headers instanceof Headers) {
    return (headers.get(name) ?? "").trim();
  }
  const target = name.toLowerCase();
  for (const [k, v] of Object.entries(headers)) {
    if (k.toLowerCase() === target && typeof v === "string") {
      return v.trim();
    }
  }
  return "";
}

function parseCspDirectives(cspValue: string): Map<string, string[]> {
  const directives = new Map<string, string[]>();
  for (const rawPart of cspValue.split(";")) {
    const trimmed = rawPart.trim();
    if (!trimmed) continue;
    const tokens = trimmed.split(/\s+/).filter(Boolean);
    const name = tokens[0]?.toLowerCase();
    if (!name) continue;
    directives.set(name, tokens.slice(1));
  }
  return directives;
}

/**
 * Audits active HTTP response security headers and flags missing or weakened directives.
 */
export function auditCspAndHeaders(
  headers: Headers | Record<string, string | undefined>,
  options: AuditHeadersOptions = {},
): HeaderAuditReport {
  const isHttps = options.isHttps !== false;
  const isAdmin = Boolean(options.isAdmin);
  const items: HeaderAuditItem[] = [];

  // 1. Content-Security-Policy
  const csp = readHeaderCaseInsensitive(headers, "Content-Security-Policy");
  if (!csp) {
    items.push({
      header: "Content-Security-Policy",
      title: "内容安全策略",
      status: "error",
      present: false,
      summary: "响应头缺少内容安全策略配置，浏览器无法限制非法脚本与外部嵌入资源的加载。",
      recommendation: "请启用站点内置响应头生成器，配置严格的脚本来源与框架嵌套限制。",
    });
  } else {
    const dirs = parseCspDirectives(csp);
    const defaultSrc = dirs.get("default-src") ?? [];
    const scriptSrc = dirs.get("script-src") ?? defaultSrc;
    const objectSrc = dirs.get("object-src") ?? [];
    const frameAncestors = dirs.get("frame-ancestors") ?? [];
    const baseUri = dirs.get("base-uri") ?? [];

    const weakNotes: string[] = [];
    let severity: HeaderAuditStatus = "pass";

    if (scriptSrc.includes("*") || defaultSrc.includes("*")) {
      weakNotes.push("脚本或默认来源包含通配符");
      severity = "error";
    }
    if (scriptSrc.includes("'unsafe-eval'")) {
      weakNotes.push("脚本策略允许动态求值执行");
      severity = "error";
    }
    if (!isAdmin && scriptSrc.includes("'unsafe-inline'")) {
      weakNotes.push("公开页面脚本策略允许任意内联脚本");
      severity = severity === "error" ? "error" : "warning";
    }
    if (!objectSrc.includes("'none'")) {
      weakNotes.push("未显式禁止插件对象加载");
      severity = severity === "error" ? "error" : "warning";
    }
    if (frameAncestors.length === 0) {
      weakNotes.push("未配置防嵌入保护指令");
      severity = severity === "error" ? "error" : "warning";
    }
    if (baseUri.length === 0) {
      weakNotes.push("未限制基础链接地址");
      severity = severity === "error" ? "error" : "warning";
    }

    items.push({
      header: "Content-Security-Policy",
      title: "内容安全策略",
      status: severity,
      present: true,
      summary:
        weakNotes.length === 0
          ? "已配置完整的内容安全策略，脚本、插件与防嵌套限制均符合安全标准。"
          : `内容安全策略已启用，但存在薄弱项：${weakNotes.join("、")}。`,
      recommendation:
        weakNotes.length === 0
          ? "保持当前策略，避免放开不受信任的外部脚本域名。"
          : "请收紧脚本来源白名单，禁用动态求值，并保留对象禁用与防嵌入限制。",
    });
  }

  // 2. X-Content-Type-Options
  const xcto = readHeaderCaseInsensitive(headers, "X-Content-Type-Options").toLowerCase();
  if (xcto === "nosniff") {
    items.push({
      header: "X-Content-Type-Options",
      title: "文件类型防嗅探保护",
      status: "pass",
      present: true,
      summary: "已开启严格类型校验，防止浏览器将普通文件误解析为可执行脚本。",
      recommendation: "保持当前配置即可。",
    });
  } else {
    items.push({
      header: "X-Content-Type-Options",
      title: "文件类型防嗅探保护",
      status: "error",
      present: Boolean(xcto),
      summary: xcto
        ? "类型防嗅探响应头的值不符合规范。"
        : "缺少文件类型防嗅探响应头，浏览器可能错误猜测上传文件的类型。",
      recommendation: "请将该响应头固定设置为 nosniff。",
    });
  }

  // 3. X-Frame-Options
  const xfo = readHeaderCaseInsensitive(headers, "X-Frame-Options").toUpperCase();
  if (xfo === "DENY" || xfo === "SAMEORIGIN") {
    items.push({
      header: "X-Frame-Options",
      title: "防点击劫持嵌入保护",
      status: "pass",
      present: true,
      summary:
        xfo === "DENY"
          ? "已完全禁止其他站点通过内嵌框架展示本页，可有效防御点击劫持。"
          : "仅允许同域名页面内嵌展示，可有效阻止跨站点击劫持。",
      recommendation: "保持当前配置并与内容安全策略防嵌入指令配合生效。",
    });
  } else {
    items.push({
      header: "X-Frame-Options",
      title: "防点击劫持嵌入保护",
      status: "warning",
      present: Boolean(xfo),
      summary: "缺少有效的防内嵌保护响应头，旧版浏览器可能允许第三方网站恶意嵌套本页面。",
      recommendation: "建议将该响应头设置为 DENY 或 SAMEORIGIN。",
    });
  }

  // 4. Referrer-Policy
  const refPol = readHeaderCaseInsensitive(headers, "Referrer-Policy").toLowerCase();
  const strongRefPolicies = new Set([
    "no-referrer",
    "same-origin",
    "strict-origin",
    "strict-origin-when-cross-origin",
  ]);
  if (strongRefPolicies.has(refPol)) {
    items.push({
      header: "Referrer-Policy",
      title: "来源网址隐私策略",
      status: "pass",
      present: true,
      summary: "已配置安全的来源网址隐私策略，外链跳转时不会泄露敏感路径参数。",
      recommendation: "保持当前策略即可。",
    });
  } else {
    items.push({
      header: "Referrer-Policy",
      title: "来源网址隐私策略",
      status: refPol ? "warning" : "warning",
      present: Boolean(refPol),
      summary: refPol
        ? "当前来源网址策略较宽松，跨站跳转时可能暴露站内完整路径。"
        : "缺少来源网址隐私策略响应头，访客点击外链时可能附带后台或页面路径信息。",
      recommendation: "建议配置为 strict-origin-when-cross-origin 或 no-referrer。",
    });
  }

  // 5. Permissions-Policy
  const permPol = readHeaderCaseInsensitive(headers, "Permissions-Policy").toLowerCase();
  if (!permPol) {
    items.push({
      header: "Permissions-Policy",
      title: "浏览器设备权限限制",
      status: "warning",
      present: false,
      summary: "缺少设备权限限制响应头，未显式声明禁用摄像头、麦克风与定位接口。",
      recommendation: "建议配置禁用摄像头、麦克风与地理位置权限的响应头策略。",
    });
  } else {
    const missingPerms: string[] = [];
    if (!permPol.includes("camera=()")) missingPerms.push("摄像头");
    if (!permPol.includes("microphone=()")) missingPerms.push("麦克风");
    if (!permPol.includes("geolocation=()")) missingPerms.push("地理位置");
    items.push({
      header: "Permissions-Policy",
      title: "浏览器设备权限限制",
      status: missingPerms.length === 0 ? "pass" : "warning",
      present: true,
      summary:
        missingPerms.length === 0
          ? "已禁用不需要的摄像头、麦克风和地理位置权限，减少潜在隐私暴露面。"
          : `设备权限策略已启用，但尚未显式禁用：${missingPerms.join("、")}。`,
      recommendation:
        missingPerms.length === 0
          ? "保持最小权限原则即可。"
          : "建议在权限策略中显式关闭未使用的设备硬件接口。",
    });
  }

  // 6. Strict-Transport-Security
  const hsts = readHeaderCaseInsensitive(headers, "Strict-Transport-Security");
  if (!isHttps) {
    items.push({
      header: "Strict-Transport-Security",
      title: "强制加密传输声明",
      status: "warning",
      present: Boolean(hsts),
      summary: "当前请求为非加密连接，浏览器会忽略强制加密传输声明。",
      recommendation: "部署至正式域名后请全程通过加密网址访问，系统将自动下发强制加密响应头。",
    });
  } else if (!hsts) {
    items.push({
      header: "Strict-Transport-Security",
      title: "强制加密传输声明",
      status: "error",
      present: false,
      summary: "加密访问响应缺少强制加密传输声明，首次访问仍存在协议降级风险。",
      recommendation: "请开启至少 180 天（推荐 365 天）有效期的强制加密传输响应头。",
    });
  } else {
    const maxAgeMatch = /max-age\s*=\s*(\d+)/i.exec(hsts);
    const maxAge = maxAgeMatch?.[1] ? Number.parseInt(maxAgeMatch[1], 10) : 0;
    const minRecommended = 15_552_000; // 180 days
    if (maxAge >= minRecommended) {
      items.push({
        header: "Strict-Transport-Security",
        title: "强制加密传输声明",
        status: "pass",
        present: true,
        summary: "已启用足够长周期的强制加密传输声明，浏览器将自动锁定加密连接。",
        recommendation: "保持当前有效期并在确认子域名均支持加密后保留子域名覆盖。",
      });
    } else {
      items.push({
        header: "Strict-Transport-Security",
        title: "强制加密传输声明",
        status: "warning",
        present: true,
        summary: "已开启强制加密传输声明，但有效期偏短，保护持续时间不足。",
        recommendation: "建议将有效期调整为 31536000 秒（一年）以获得长期保护。",
      });
    }
  }

  let errorCount = 0;
  let warningCount = 0;
  let scorePoints = 0;
  for (const item of items) {
    if (item.status === "pass") {
      scorePoints += 1;
    } else if (item.status === "warning") {
      warningCount += 1;
      scorePoints += 0.55;
    } else {
      errorCount += 1;
    }
  }

  const score = items.length > 0 ? Math.round((scorePoints / items.length) * 100) : 0;
  return {
    checkedAt: new Date().toISOString(),
    score,
    healthy: errorCount === 0 && score >= 80,
    errorCount,
    warningCount,
    items,
  };
}

function bytesToHex(bytes: Uint8Array): string {
  let out = "";
  for (let i = 0; i < bytes.length; i++) {
    out += (bytes[i] ?? 0).toString(16).padStart(2, "0");
  }
  return out;
}

async function computeSaltedDigestHex(payload: string, secret: string): Promise<string> {
  const encoder = new TextEncoder();
  const data = encoder.encode(payload);
  const trimmedSecret = secret.trim();

  if (trimmedSecret.length > 0) {
    const keyMaterial = await crypto.subtle.digest(
      "SHA-256",
      encoder.encode(`tp-req-fp:v1:${trimmedSecret}`),
    );
    const hmacKey = await crypto.subtle.importKey(
      "raw",
      keyMaterial,
      { name: "HMAC", hash: "SHA-256" },
      false,
      ["sign"],
    );
    const sig = await crypto.subtle.sign("HMAC", hmacKey, data);
    return bytesToHex(new Uint8Array(sig));
  }

  const digest = await crypto.subtle.digest("SHA-256", data);
  return bytesToHex(new Uint8Array(digest));
}

/**
 * Produces a non-reversible, privacy-safe request anomaly fingerprint derived from
 * network and client-capability signals. Raw IP addresses and headers are never returned.
 */
export async function generateSecureRequestFingerprint(
  request: Request,
  secret: string,
): Promise<RequestFingerprint> {
  const ip =
    request.headers.get("CF-Connecting-IP")?.trim() ||
    request.headers.get("X-Forwarded-For")?.split(",")[0]?.trim() ||
    "unknown";
  const ua = (request.headers.get("User-Agent") ?? "").trim().slice(0, 240);
  const acceptLang = (request.headers.get("Accept-Language") ?? "").split(",")[0]?.trim() || "";
  const chUa = (request.headers.get("Sec-CH-UA") ?? "").trim().slice(0, 120);
  const chPlatform = (request.headers.get("Sec-CH-UA-Platform") ?? "").trim().slice(0, 48);

  const cf = (request as Request & { cf?: { country?: string; asn?: number } }).cf;
  const country = (cf?.country ?? "").toUpperCase().slice(0, 8) || "UNKNOWN";
  const asn = cf?.asn ? String(cf.asn) : "";
  const protocol: "https" | "http" = request.url.startsWith("https://") ? "https" : "http";

  const [fullHex, ipHex, uaHex] = await Promise.all([
    computeSaltedDigestHex(
      `fp|${ip}|${ua}|${acceptLang}|${chUa}|${chPlatform}|${country}|${asn}`,
      secret,
    ),
    computeSaltedDigestHex(`ip|${ip}`, secret),
    computeSaltedDigestHex(`ua|${ua}|${chUa}|${chPlatform}`, secret),
  ]);

  return {
    fingerprint: fullHex.slice(0, 24),
    ipBucket: ipHex.slice(0, 12),
    uaBucket: uaHex.slice(0, 12),
    country,
    protocol,
  };
}
