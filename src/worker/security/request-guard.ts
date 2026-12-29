/**
 * Tonalis Press — Enterprise HTTP Request Hygiene & Payload Guard
 * Protects Edge Workers endpoints against malformed payloads, deeply nested JSON DoS,
 * oversized write bodies, path-traversal segments, host-header spoofing, and unsafe MIME types.
 */

export interface RequestGuardLimits {
  readonly maxAdminJsonBytes: number;
  readonly maxBackupJsonBytes: number;
  readonly maxJsonDepth: number;
  readonly maxJsonKeysPerObject: number;
  readonly maxArrayLength: number;
  readonly maxSlugLength: number;
  readonly maxQueryLength: number;
}

export const REQUEST_GUARD_LIMITS: RequestGuardLimits = {
  maxAdminJsonBytes: 1_500_000, // 1.5 MB for regular page/settings writes
  maxBackupJsonBytes: 12_000_000, // 12 MB for full-site backup operations
  maxJsonDepth: 16,
  maxJsonKeysPerObject: 256,
  maxArrayLength: 2_000,
  maxSlugLength: 140,
  maxQueryLength: 200,
};

export interface JsonSafetyCheckResult {
  ok: boolean;
  reason?: string;
  code?:
    | "too_large"
    | "invalid_json"
    | "depth_exceeded"
    | "prototype_pollution"
    | "width_exceeded"
    | "array_too_long";
  maxDepthObserved: number;
  totalNodesVisited: number;
}

export interface PathHygieneResult {
  safe: boolean;
  normalized: string;
  reason?: string;
}

export interface ContentTypeCheckResult {
  ok: boolean;
  mediaType: string;
  reason?: string;
}

export interface SecurityEventClassification {
  severity: "info" | "warning" | "critical";
  category: "auth" | "injection" | "abuse" | "storage" | "config";
  recommendedAction: string;
}

const DANGEROUS_PROTO_KEYS = new Set(["__proto__", "constructor", "prototype"]);

const CONTROL_CHAR_REGEX = /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/;

/**
 * Inspects a parsed JSON value recursively to defend against:
 * - Stack exhaustion / deeply nested objects & arrays
 * - Prototype pollution keys (`__proto__`, `constructor`, `prototype`)
 * - Pathologically wide objects or huge arrays
 */
export function inspectParsedJsonSafety(
  value: unknown,
  limits: Partial<RequestGuardLimits> = {},
): JsonSafetyCheckResult {
  const maxDepth = limits.maxJsonDepth ?? REQUEST_GUARD_LIMITS.maxJsonDepth;
  const maxKeys = limits.maxJsonKeysPerObject ?? REQUEST_GUARD_LIMITS.maxJsonKeysPerObject;
  const maxArr = limits.maxArrayLength ?? REQUEST_GUARD_LIMITS.maxArrayLength;
  const maxTotalNodes = 40_000;

  let maxDepthObserved = 0;
  let totalNodesVisited = 0;

  const stack: Array<{ node: unknown; depth: number }> = [{ node: value, depth: 0 }];

  while (stack.length > 0) {
    const current = stack.pop()!;
    totalNodesVisited += 1;

    if (totalNodesVisited > maxTotalNodes) {
      return {
        ok: false,
        code: "width_exceeded",
        reason: "提交的数据结构节点数量过多，超出安全处理上限。",
        maxDepthObserved,
        totalNodesVisited,
      };
    }

    if (current.depth > maxDepthObserved) {
      maxDepthObserved = current.depth;
    }

    if (current.depth > maxDepth) {
      return {
        ok: false,
        code: "depth_exceeded",
        reason: `提交的数据嵌套层级超过安全上限（最多允许 ${maxDepth} 层）。`,
        maxDepthObserved,
        totalNodesVisited,
      };
    }

    const node = current.node;
    if (node === null || typeof node !== "object") {
      continue;
    }

    if (Array.isArray(node)) {
      if (node.length > maxArr) {
        return {
          ok: false,
          code: "array_too_long",
          reason: `列表条目数量超出上限（单列表最多允许 ${maxArr} 项）。`,
          maxDepthObserved,
          totalNodesVisited,
        };
      }
      for (let i = node.length - 1; i >= 0; i -= 1) {
        stack.push({ node: node[i], depth: current.depth + 1 });
      }
      continue;
    }

    const keys = Object.keys(node as Record<string, unknown>);
    if (keys.length > maxKeys) {
      return {
        ok: false,
        code: "width_exceeded",
        reason: `单个对象字段数量超过安全限制（最多允许 ${maxKeys} 个字段）。`,
        maxDepthObserved,
        totalNodesVisited,
      };
    }

    for (const key of keys) {
      if (DANGEROUS_PROTO_KEYS.has(key)) {
        return {
          ok: false,
          code: "prototype_pollution",
          reason: "检测到不安全的保留属性名，请求已被拒绝。",
          maxDepthObserved,
          totalNodesVisited,
        };
      }
      stack.push({
        node: (node as Record<string, unknown>)[key],
        depth: current.depth + 1,
      });
    }
  }

  return {
    ok: true,
    maxDepthObserved,
    totalNodesVisited,
  };
}

/**
 * Parses and validates a JSON string payload with byte-size cap and structural inspection.
 */
export function parseSafeJsonPayload<T = unknown>(
  rawText: string,
  options: { maxBytes?: number; limits?: Partial<RequestGuardLimits> } = {},
): { ok: true; data: T } | { ok: false; status: 400 | 413; error: string; code: JsonSafetyCheckResult["code"] } {
  const maxBytes = options.maxBytes ?? REQUEST_GUARD_LIMITS.maxAdminJsonBytes;
  const byteLength = new TextEncoder().encode(rawText).byteLength;

  if (byteLength > maxBytes) {
    const mb = (maxBytes / (1024 * 1024)).toFixed(1);
    return {
      ok: false,
      status: 413,
      code: "too_large",
      error: `提交的数据体积超过上限（最大 ${mb} MB），请精简内容后再试。`,
    };
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(rawText);
  } catch {
    return {
      ok: false,
      status: 400,
      code: "invalid_json",
      error: "请求内容格式无法解析，请刷新页面后重试。",
    };
  }

  const safety = inspectParsedJsonSafety(parsed, options.limits);
  if (!safety.ok) {
    return {
      ok: false,
      status: 400,
      code: safety.code,
      error: safety.reason || "提交的数据结构未通过安全检查。",
    };
  }

  return { ok: true, data: parsed as T };
}

/**
 * Verifies that a mutation request carries an expected Content-Type header.
 */
export function checkRequestContentType(
  request: Request,
  allowedTypes: readonly string[],
): ContentTypeCheckResult {
  const raw = (request.headers.get("Content-Type") || "").trim();
  const mediaType = raw.split(";")[0]?.trim().toLowerCase() || "";

  if (!mediaType) {
    return {
      ok: false,
      mediaType: "",
      reason: "缺少请求内容类型声明，已拒绝处理。",
    };
  }

  const matched = allowedTypes.some((allowed) => allowed.toLowerCase() === mediaType);
  if (!matched) {
    return {
      ok: false,
      mediaType,
      reason: `不支持的请求格式类型（${mediaType}）。`,
    };
  }

  return { ok: true, mediaType };
}

/**
 * Checks declared Content-Length against a byte ceiling before reading the request body.
 */
export function checkDeclaredContentLength(
  request: Request,
  maxBytes: number,
): { ok: true } | { ok: false; status: 413; error: string } {
  const raw = request.headers.get("Content-Length");
  if (!raw) return { ok: true };
  const parsed = Number.parseInt(raw, 10);
  if (Number.isFinite(parsed) && parsed > maxBytes) {
    const mb = (maxBytes / (1024 * 1024)).toFixed(1);
    return {
      ok: false,
      status: 413,
      error: `请求数据体积超出限制（最大允许 ${mb} MB）。`,
    };
  }
  return { ok: true };
}

/**
 * Validates and normalizes an incoming URL path against traversal, null bytes,
 * double-encoded traversal sequences, and control characters.
 */
export function inspectPathHygiene(rawPathname: string): PathHygieneResult {
  if (!rawPathname || typeof rawPathname !== "string") {
    return { safe: false, normalized: "/", reason: "路径为空或无效。" };
  }

  if (CONTROL_CHAR_REGEX.test(rawPathname)) {
    return { safe: false, normalized: "/", reason: "路径包含非法控制字符。" };
  }

  let decoded = rawPathname;
  try {
    decoded = decodeURIComponent(rawPathname);
  } catch {
    return { safe: false, normalized: "/", reason: "路径编码格式无效。" };
  }

  if (CONTROL_CHAR_REGEX.test(decoded) || decoded.includes("\\")) {
    return { safe: false, normalized: "/", reason: "路径包含反斜杠或控制字符。" };
  }

  // Detect raw or encoded traversal segments
  if (/(^|\/)\.\.(\/|$)/.test(decoded) || /%2e%2e/i.test(rawPathname)) {
    return { safe: false, normalized: "/", reason: "检测到路径穿越特征，请求已拦截。" };
  }

  const collapsed = decoded.replace(/\/{2,}/g, "/");
  const normalized = collapsed.startsWith("/") ? collapsed : `/${collapsed}`;

  if (normalized.length > 512) {
    return { safe: false, normalized: "/", reason: "请求路径长度超出安全上限。" };
  }

  return { safe: true, normalized };
}

/**
 * Validates a search query string for safe length and removes control characters.
 */
export function sanitizeSearchQueryInput(
  raw: string | null | undefined,
  maxLen: number = REQUEST_GUARD_LIMITS.maxQueryLength,
): string {
  if (!raw) return "";
  return raw
    .replace(CONTROL_CHAR_REGEX, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, maxLen);
}

/**
 * Strips potentially dangerous prototype keys deeply from plain JSON objects
 * before storing or merging external input.
 */
export function stripDangerousKeysDeep<T>(input: T): T {
  if (input === null || typeof input !== "object") {
    return input;
  }
  if (Array.isArray(input)) {
    return input.map((item) => stripDangerousKeysDeep(item)) as unknown as T;
  }
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(input as Record<string, unknown>)) {
    if (DANGEROUS_PROTO_KEYS.has(k)) continue;
    out[k] = stripDangerousKeysDeep(v);
  }
  return out as T;
}

/**
 * Validates that an Origin/Host pair matches when verifying cross-origin write requests,
 * with explicit handling for standard ports (80 / 443).
 */
export function isSameOriginSafe(requestUrl: string, originHeader: string | null): boolean {
  if (!originHeader) return true;
  try {
    const req = new URL(requestUrl);
    const orig = new URL(originHeader);
    return req.protocol === orig.protocol && req.host.toLowerCase() === orig.host.toLowerCase();
  } catch {
    return false;
  }
}

/**
 * Classifies security-relevant audit actions so admin dashboards and summaries
 * can prioritize critical alerts consistently.
 */
export function classifySecurityEvent(
  action: string,
  outcome: "success" | "failure" | "blocked",
): SecurityEventClassification {
  const lower = action.toLowerCase();

  if (lower.startsWith("auth.")) {
    if (outcome === "blocked") {
      return {
        severity: "critical",
        category: "auth",
        recommendedAction: "建议核查近期异常登录来源并确认管理员密码强度足够。",
      };
    }
    if (outcome === "failure") {
      return {
        severity: "warning",
        category: "auth",
        recommendedAction: "如非本人输错密码，建议关注是否出现连续尝试。",
      };
    }
    return {
      severity: "info",
      category: "auth",
      recommendedAction: "常规管理员认证记录，无需额外处理。",
    };
  }

  if (lower.startsWith("media.") && outcome !== "success") {
    return {
      severity: "warning",
      category: "storage",
      recommendedAction: "已拦截不符合安全策略的文件或外链，请确认文件来源可信。",
    };
  }

  if (lower.startsWith("backup.")) {
    return {
      severity: outcome === "success" ? "info" : "warning",
      category: "config",
      recommendedAction:
        outcome === "success"
          ? "备份或恢复已完成，建议妥善离线保存导出的备份文件。"
          : "备份预检或恢复未通过，当前站点数据未受影响，请检查备份文件完整性。",
    };
  }

  if (lower.startsWith("security.") || outcome === "blocked") {
    return {
      severity: outcome === "blocked" ? "critical" : "info",
      category: "abuse",
      recommendedAction: "请复核访问控制规则与站点安全体检清单。",
    };
  }

  return {
    severity: "info",
    category: "config",
    recommendedAction: "常规后台变更已记录，可随时在审计日志中追溯。",
  };
}
