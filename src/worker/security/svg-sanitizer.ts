/**
 * Tonalis Press — Strict SVG Security Inspector & Sanitizer
 * Rejects active XSS/XXE/external-fetch vectors outright instead of trusting dangerous SVGs.
 */

export const SVG_MAX_BYTES = 512 * 1024; // 512 KB

export interface SvgSanitizeResult {
  safe: boolean;
  sanitizedSvg: string;
  width: number;
  height: number;
  blockedReasons: string[];
  strippedCount: number;
}

const utf8Encoder = new TextEncoder();

const FORBIDDEN_TAG_CHECKS: ReadonlyArray<{ regex: RegExp; reason: string }> = [
  {
    regex: /<\s*(?:[a-z0-9_-]+:)?script\b/i,
    reason: "检测到矢量图包含脚本标签，存在安全风险，请移除脚本后重新上传",
  },
  {
    regex: /<\s*(?:[a-z0-9_-]+:)?foreignobject\b/i,
    reason: "检测到矢量图包含外部嵌入容器标签，请改用纯矢量图形导出后重新上传",
  },
  {
    regex: /<\s*(?:[a-z0-9_-]+:)?(iframe|embed|object|applet)\b/i,
    reason: "检测到矢量图包含外部嵌入对象标签，已拒绝上传，请清理后重试",
  },
  {
    regex: /<\s*(?:[a-z0-9_-]+:)?(meta|link|base)\b/i,
    reason: "检测到矢量图包含网页元信息或外链标签，请移除后重新上传",
  },
  {
    regex: /<\s*(?:[a-z0-9_-]+:)?(handler|listener)\b/i,
    reason: "检测到矢量图包含交互事件监听标签，已拒绝上传，请移除后重试",
  },
];

function decodeNumericHtmlEntities(input: string): string {
  return input
    .replace(/&#x([0-9a-f]+);?/gi, (_m, hex: string) => {
      const code = Number.parseInt(hex, 16);
      return Number.isFinite(code) && code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : "";
    })
    .replace(/&#([0-9]+);?/g, (_m, dec: string) => {
      const code = Number.parseInt(dec, 10);
      return Number.isFinite(code) && code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : "";
    })
    .replace(/&colon;/gi, ":")
    .replace(/&tab;/gi, "\t")
    .replace(/&newline;/gi, "\n");
}

function decodeCssEscapes(input: string): string {
  return input.replace(/\\([0-9a-f]{1,6})\s?/gi, (_m, hex: string) => {
    const code = Number.parseInt(hex, 16);
    return Number.isFinite(code) && code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : "";
  });
}

function normalizeForSchemeCheck(input: string): string {
  return decodeNumericHtmlEntities(input).replace(/[\u0000-\u0020\u007F]+/g, "").toLowerCase();
}

function inspectStyleContent(styleText: string, reasons: Set<string>): void {
  const decoded = decodeCssEscapes(decodeNumericHtmlEntities(styleText));
  const compact = decoded.replace(/\/\*[\s\S]*?\*\//g, "");

  if (/\bexpression\s*\(/i.test(compact)) {
    reasons.add("检测到矢量图样式中包含动态表达式，已拒绝上传，请删除样式表达式后重试");
  }
  if (/@import\b/i.test(compact)) {
    reasons.add("检测到矢量图样式尝试加载外部样式表，请内联纯矢量样式后重新上传");
  }
  if (/(-moz-binding|behavior\s*:)/i.test(compact)) {
    reasons.add("检测到矢量图样式包含不安全的脚本绑定属性，请移除后重新上传");
  }
  if (/(javascript|vbscript)\s*:/i.test(compact)) {
    reasons.add("检测到矢量图样式中包含脚本链接，请移除后重新上传");
  }

  const urlRegex = /url\s*\(\s*(['"]?)([\s\S]*?)\1\s*\)/gi;
  let match: RegExpExecArray | null;
  while ((match = urlRegex.exec(compact)) !== null) {
    const target = normalizeForSchemeCheck(match[2] ?? "");
    if (!target || target.startsWith("#")) {
      continue;
    }
    if (
      target.startsWith("http:") ||
      target.startsWith("https:") ||
      target.startsWith("//") ||
      target.startsWith("javascript:") ||
      target.startsWith("vbscript:") ||
      target.startsWith("data:")
    ) {
      reasons.add("检测到矢量图样式引用了外部网络资源或不安全链接，请仅保留文件内部引用后重试");
      break;
    }
  }
}

function parseSvgNumericLength(raw: string | undefined): number {
  if (!raw) return 0;
  const trimmed = raw.trim().toLowerCase();
  if (!trimmed || trimmed.endsWith("%")) return 0;
  const match = /^([0-9]+(?:\.[0-9]+)?)(?:px|pt|pc|mm|cm|in)?$/.exec(trimmed);
  if (!match || !match[1]) return 0;
  const num = Number.parseFloat(match[1]);
  if (!Number.isFinite(num) || num <= 0) return 0;
  return Math.round(num);
}

/**
 * Extracts integer width and height from a root `<svg ...>` opening tag
 * using `width`/`height` attributes with fallback to `viewBox`.
 */
export function extractSvgDimensions(svgText: string): { width: number; height: number } {
  const openTagMatch = /<\s*(?:[a-z0-9_-]+:)?svg\b([^>]*)>/i.exec(svgText);
  if (!openTagMatch) return { width: 0, height: 0 };
  const attrs = openTagMatch[1] ?? "";

  const widthMatch = /\bwidth\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/i.exec(attrs);
  const heightMatch = /\bheight\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/i.exec(attrs);
  const viewBoxMatch = /\bviewbox\s*=\s*(?:"([^"]*)"|'([^']*)')/i.exec(attrs);

  let width = parseSvgNumericLength(widthMatch?.[1] ?? widthMatch?.[2] ?? widthMatch?.[3]);
  let height = parseSvgNumericLength(heightMatch?.[1] ?? heightMatch?.[2] ?? heightMatch?.[3]);

  const rawViewBox = viewBoxMatch?.[1] ?? viewBoxMatch?.[2] ?? "";
  if ((width <= 0 || height <= 0) && rawViewBox) {
    const parts = rawViewBox
      .trim()
      .split(/[\s,]+/)
      .map((part) => Number.parseFloat(part));
    const vbWidth = parts[2];
    const vbHeight = parts[3];
    if (
      parts.length === 4 &&
      typeof vbWidth === "number" &&
      typeof vbHeight === "number" &&
      Number.isFinite(vbWidth) &&
      Number.isFinite(vbHeight) &&
      vbWidth > 0 &&
      vbHeight > 0
    ) {
      if (width <= 0) width = Math.round(vbWidth);
      if (height <= 0) height = Math.round(vbHeight);
    }
  }

  return { width, height };
}

/**
 * Strictly inspects and sanitizes an SVG document.
 * Any active script, XXE entity declaration, dangerous element, event handler,
 * unsafe URI scheme, or external CSS fetch causes immediate rejection (`safe: false`).
 */
export function inspectAndSanitizeSvg(rawText: string): SvgSanitizeResult {
  const blocked = new Set<string>();

  if (typeof rawText !== "string" || rawText.trim().length === 0) {
    return {
      safe: false,
      sanitizedSvg: "",
      width: 0,
      height: 0,
      blockedReasons: ["矢量图文件内容为空，请选择有效的矢量图文件后重试"],
      strippedCount: 0,
    };
  }

  const byteSize = utf8Encoder.encode(rawText).byteLength;
  if (byteSize > SVG_MAX_BYTES) {
    return {
      safe: false,
      sanitizedSvg: "",
      width: 0,
      height: 0,
      blockedReasons: ["矢量图文件超过 512 KB 限制，请压缩精简后再上传"],
      strippedCount: 0,
    };
  }

  if (rawText.includes("\u0000")) {
    return {
      safe: false,
      sanitizedSvg: "",
      width: 0,
      height: 0,
      blockedReasons: ["矢量图文件包含非法二进制空字节，请重新导出标准文本格式后上传"],
      strippedCount: 0,
    };
  }

  const normalizedInput = rawText.replace(/^\uFEFF/, "").trim();

  if (!/<\s*(?:[a-z0-9_-]+:)?svg\b/i.test(normalizedInput) || !/<\/\s*(?:[a-z0-9_-]+:)?svg\s*>/i.test(normalizedInput)) {
    return {
      safe: false,
      sanitizedSvg: "",
      width: 0,
      height: 0,
      blockedReasons: ["文件内容不是完整有效的矢量图格式，请检查后重新上传"],
      strippedCount: 0,
    };
  }

  // 1. XML External Entity / Dangerous DOCTYPE / XML-stylesheet processing instruction checks
  if (/<!\s*ENTITY\b/i.test(normalizedInput)) {
    blocked.add("检测到矢量图包含实体声明，存在外部实体注入风险，请移除声明后重新上传");
  }
  if (/<!\s*DOCTYPE\b[^>]*(?:\[|\bSYSTEM\b|\bPUBLIC\b)/i.test(normalizedInput)) {
    blocked.add("检测到矢量图包含外部文档类型或实体定义，请移除文档类型声明后重新上传");
  }
  if (/<\?\s*xml-stylesheet\b/i.test(normalizedInput)) {
    blocked.add("检测到矢量图包含外部样式表加载指令，请移除后重新上传");
  }

  // 2. Forbidden active or embedded tags
  for (const check of FORBIDDEN_TAG_CHECKS) {
    if (check.regex.test(normalizedInput)) {
      blocked.add(check.reason);
    }
  }

  // 3. Dangerous animation elements manipulating href or executing script URIs
  const animateTags = normalizedInput.matchAll(
    /<\s*(?:[a-z0-9_-]+:)?(animate|animateTransform|animateMotion|set)\b([^>]*)>/gi,
  );
  for (const tagMatch of animateTags) {
    const attrs = tagMatch[2] ?? "";
    const decodedAttrs = normalizeForSchemeCheck(attrs);
    if (
      decodedAttrs.includes("javascript:") ||
      decodedAttrs.includes("vbscript:") ||
      decodedAttrs.includes("data:text/html") ||
      /\b(?:xlink:)?href\s*=/i.test(attrs) ||
      /\battributename\s*=\s*["']?\s*(?:xlink:)?(?:href|on[a-z0-9_-]*)/i.test(decodeNumericHtmlEntities(attrs))
    ) {
      blocked.add("检测到矢量图动画标签尝试修改链接或执行脚本，已拒绝上传，请移除危险动画属性后重试");
      break;
    }
  }

  // 4. Inline event handler attributes (onload=, onclick=, onerror=, onbegin=, etc.)
  const allTags = normalizedInput.matchAll(/<[^!?/][^>]*>/g);
  for (const tagMatch of allTags) {
    const tag = tagMatch[0];
    if (/[\s/]on[a-z0-9_-]+\s*=/i.test(tag)) {
      blocked.add("检测到矢量图包含内联事件脚本属性，存在安全风险，请移除所有事件属性后重新上传");
      break;
    }
  }

  // 5. Dangerous URI schemes across attributes (href, xlink:href, src, action, from, to, values, data)
  const attrValues = normalizedInput.matchAll(
    /\b([a-z0-9_:-]+)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/gi,
  );
  for (const attrMatch of attrValues) {
    const attrName = (attrMatch[1] ?? "").toLowerCase();
    const rawVal = attrMatch[2] ?? attrMatch[3] ?? attrMatch[4] ?? "";
    const compactVal = normalizeForSchemeCheck(rawVal);

    if (
      compactVal.includes("javascript:") ||
      compactVal.includes("vbscript:") ||
      compactVal.includes("data:text/html") ||
      compactVal.includes("data:application/xhtml") ||
      compactVal.includes("data:text/javascript") ||
      compactVal.includes("data:image/svg+xml")
    ) {
      blocked.add("检测到矢量图属性中包含不安全的脚本或网页协议链接，已拒绝上传，请清理后重试");
    }

    if (attrName === "href" || attrName === "xlink:href" || attrName === "src") {
      if (
        compactVal.startsWith("http:") ||
        compactVal.startsWith("https:") ||
        compactVal.startsWith("//")
      ) {
        blocked.add("检测到矢量图引用了外部网络链接，为防止隐私泄露与异常请求已拒绝上传，请改为本地纯矢量图形");
      }
    }

    if (attrName === "style") {
      inspectStyleContent(rawVal, blocked);
    }
  }

  // 6. Inspect <style> blocks
  const styleBlocks = normalizedInput.matchAll(/<\s*(?:[a-z0-9_-]+:)?style\b[^>]*>([\s\S]*?)<\/\s*(?:[a-z0-9_-]+:)?style\s*>/gi);
  for (const styleMatch of styleBlocks) {
    inspectStyleContent(styleMatch[1] ?? "", blocked);
  }

  const { width, height } = extractSvgDimensions(normalizedInput);

  if (blocked.size > 0) {
    return {
      safe: false,
      sanitizedSvg: "",
      width,
      height,
      blockedReasons: Array.from(blocked),
      strippedCount: 0,
    };
  }

  // 7. Strip benign non-visual boilerplate (XML prolog, simple DOCTYPE, HTML comments, <metadata>)
  let strippedCount = 0;
  let cleaned = normalizedInput;

  cleaned = cleaned.replace(/<\?xml\b[\s\S]*?\?>/gi, () => {
    strippedCount++;
    return "";
  });
  cleaned = cleaned.replace(/<!\s*DOCTYPE\b[^>]*>/gi, () => {
    strippedCount++;
    return "";
  });
  cleaned = cleaned.replace(/<!--[\s\S]*?-->/g, () => {
    strippedCount++;
    return "";
  });
  cleaned = cleaned.replace(
    /<\s*(?:[a-z0-9_-]+:)?metadata\b[^>]*>[\s\S]*?<\/\s*(?:[a-z0-9_-]+:)?metadata\s*>/gi,
    () => {
      strippedCount++;
      return "";
    },
  );
  cleaned = cleaned.trim();

  // Final defense-in-depth re-check after comment stripping (blocks split-comment evasion)
  if (
    /<\s*(?:[a-z0-9_-]+:)?(script|foreignobject|iframe|embed|object|applet|meta|link|base)\b/i.test(cleaned) ||
    /[\s/]on[a-z0-9_-]+\s*=/i.test(cleaned)
  ) {
    return {
      safe: false,
      sanitizedSvg: "",
      width,
      height,
      blockedReasons: ["清理注释后仍检测到不安全的矢量图标签或事件属性，已拒绝上传"],
      strippedCount,
    };
  }

  return {
    safe: true,
    sanitizedSvg: cleaned,
    width,
    height,
    blockedReasons: [],
    strippedCount,
  };
}
