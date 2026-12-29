/**
 * Tonalis Press — Full-Site Content Safety & Link Integrity Scanner
 * Exhaustively scans all 22 CMS block types, Markdown bodies, site settings, and redirect rules
 * for inline XSS vectors, unsafe/SSRF external URLs, accidental credential leaks,
 * redirect cycles or reserved-route hijacks, and oversized/deeply nested payloads.
 */
import type {
  BlockType,
  CtaAction,
  PageBlock,
  PageRecord,
  RedirectRule,
  SidebarWidget,
  SiteSettings,
} from "../../shared/types";
import { RESERVED_ROUTES, sanitizeUrl, validateExternalHttpsUrl } from "../../shared/validation";
import { containsSecretLeak } from "./redaction";

export type ContentSafetySeverity = "critical" | "warning";

export type ContentSafetyCategory =
  | "xss"
  | "unsafe_url"
  | "credential_leak"
  | "redirect_issue"
  | "payload_limit";

export interface ContentSafetyFinding {
  id: string;
  severity: ContentSafetySeverity;
  category: ContentSafetyCategory;
  pageId: string | null;
  pageTitle: string;
  pageSlug?: string;
  location: string;
  summary: string;
  fixAdvice: string;
}

export interface ContentScanOptions {
  maxBlocksPerPage?: number;
  maxBlockBytes?: number;
  maxPagePayloadBytes?: number;
  maxObjectDepth?: number;
  maxFindingsPerPage?: number;
}

export interface ContentSafetyReport {
  checkedAt: string;
  pagesScanned: number;
  blocksScanned: number;
  redirectsScanned: number;
  totalFindings: number;
  criticalCount: number;
  warningCount: number;
  findings: ContentSafetyFinding[];
}

const DEFAULT_SCAN_OPTIONS: Required<ContentScanOptions> = {
  maxBlocksPerPage: 80,
  maxBlockBytes: 128 * 1024, // 128 KB per block
  maxPagePayloadBytes: 512 * 1024, // 512 KB per page
  maxObjectDepth: 10,
  maxFindingsPerPage: 60,
};

const BLOCK_TYPE_LABELS: Record<BlockType, string> = {
  hero: "首屏横幅",
  bento_grid: "卡片网格",
  markdown: "富文本正文",
  bookmarks: "精选书签",
  gallery: "图片画廊",
  release_card: "版本发布卡片",
  code_card: "代码展示卡片",
  changelog: "更新日志",
  faq: "常见问题",
  split_feature: "图文分栏",
  posts_feed: "文章列表",
  two_column: "双栏内容",
  metrics_grid: "核心指标网格",
  feature_grid: "特性介绍网格",
  steps_flow: "步骤流程",
  testimonials: "用户评价",
  pricing_table: "方案价格表",
  media_showcase: "媒体展示橱窗",
  download_matrix: "多平台下载列表",
  cta_banner: "行动号召横幅",
  comparison_table: "方案对比表格",
  grouped_faq: "分组常见问题",
};

const SENSITIVE_QUERY_KEYS = new Set([
  "token",
  "access_token",
  "refresh_token",
  "id_token",
  "api_key",
  "apikey",
  "key",
  "secret",
  "client_secret",
  "password",
  "passwd",
  "pwd",
  "auth",
  "authorization",
  "sig",
  "signature",
  "jwt",
  "session",
  "session_id",
  "credential",
  "credentials",
]);

const RESERVED_REDIRECT_PREFIXES = ["/admin", "/api"];

const utf8Encoder = new TextEncoder();

interface ScanContext {
  pageId: string | null;
  pageTitle: string;
  pageSlug?: string;
  findings: ContentSafetyFinding[];
  dedupKeys: Set<string>;
  maxFindings: number;
  seq: number;
}

function assertUnreachable(value: never): void {
  void value;
}

function createScanContext(
  pageId: string | null,
  pageTitle: string,
  pageSlug: string | undefined,
  maxFindings: number,
): ScanContext {
  return {
    pageId,
    pageTitle,
    pageSlug,
    findings: [],
    dedupKeys: new Set<string>(),
    maxFindings,
    seq: 0,
  };
}

function addFinding(
  ctx: ScanContext,
  input: Omit<ContentSafetyFinding, "id" | "pageId" | "pageTitle" | "pageSlug">,
): void {
  if (ctx.findings.length >= ctx.maxFindings) return;
  const dedupKey = `${ctx.pageId ?? "site"}|${input.category}|${input.location}|${input.summary}`;
  if (ctx.dedupKeys.has(dedupKey)) return;
  ctx.dedupKeys.add(dedupKey);
  ctx.seq += 1;
  ctx.findings.push({
    id: `${ctx.pageId ?? "site"}-${ctx.seq}`,
    pageId: ctx.pageId,
    pageTitle: ctx.pageTitle,
    pageSlug: ctx.pageSlug,
    ...input,
  });
}

function decodeHtmlEntities(input: string): string {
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

function normalizeSchemeText(input: string): string {
  return decodeHtmlEntities(input).replace(/[\u0000-\u0020\u007F]+/g, "").toLowerCase();
}

function stripMarkdownFencedCode(text: string): string {
  // Ignore fenced code blocks when checking prose/Markdown for inline HTML XSS so code tutorials do not false-positive
  return text.replace(/```[\s\S]*?```/g, "\n").replace(/~~~[\s\S]*?~~~/g, "\n");
}

function detectXssPatterns(rawText: string, stripFences: boolean): string | null {
  if (!rawText || rawText.trim().length === 0) return null;
  const target = stripFences ? stripMarkdownFencedCode(rawText) : rawText;
  const decoded = decodeHtmlEntities(target);

  if (/<\s*script\b/i.test(decoded)) {
    return "检测到内嵌脚本标签，存在跨站脚本执行风险。";
  }
  if (/<\s*svg\b[^>]*[\s/]on[a-z0-9_-]+\s*=/i.test(decoded)) {
    return "检测到矢量图形标签携带内联事件脚本，存在跨站脚本执行风险。";
  }
  if (/<\s*(?:iframe|object|embed|applet)\b/i.test(decoded)) {
    return "检测到不安全的外部嵌入标签，可能加载不可信页面或插件。";
  }
  if (/<\s*meta\b[^>]*http-equiv\s*=\s*["']?refresh/i.test(decoded)) {
    return "检测到页面元刷新跳转标签，可能引发非预期跳转。";
  }
  if (/<[a-z][a-z0-9:-]*\b[^>]*[\s/]on[a-z0-9_-]+\s*=/i.test(decoded)) {
    return "检测到网页标签包含内联事件处理属性，存在跨站脚本执行风险。";
  }

  const compact = normalizeSchemeText(target);
  if (compact.includes("javascript:") || compact.includes("vbscript:")) {
    return "检测到脚本伪协议链接，点击后可能执行恶意脚本。";
  }
  if (
    compact.includes("data:text/html") ||
    compact.includes("data:application/xhtml") ||
    compact.includes("data:text/javascript")
  ) {
    return "检测到危险的内联网页数据链接，存在脚本注入风险。";
  }

  return null;
}

function hasCredentialInUrl(rawUrl: string): boolean {
  const trimmed = rawUrl.trim();
  if (!trimmed) return false;

  if (/^[a-z][a-z0-9+.-]*:\/\/[^/\s:@]+:[^/\s@]*@/i.test(trimmed)) {
    return true;
  }

  try {
    const parsed = trimmed.startsWith("/")
      ? new URL(trimmed, "https://example.invalid")
      : new URL(trimmed);
    if (parsed.username || parsed.password) {
      return true;
    }
    for (const [k, v] of parsed.searchParams.entries()) {
      const lowerKey = k.trim().toLowerCase();
      const val = v.trim();
      if (
        SENSITIVE_QUERY_KEYS.has(lowerKey) &&
        val.length > 0 &&
        val !== "[REDACTED]" &&
        !val.startsWith("<")
      ) {
        return true;
      }
    }
  } catch {
    // Fallback query scan for malformed URLs
    const matches = trimmed.matchAll(/[?&]([a-zA-Z0-9_.-]+)=([^&#\s"'<>`]+)/g);
    for (const m of matches) {
      const key = (m[1] ?? "").toLowerCase();
      const val = (m[2] ?? "").trim();
      if (SENSITIVE_QUERY_KEYS.has(key) && val.length > 0 && val !== "[REDACTED]") {
        return true;
      }
    }
  }

  return false;
}

function inspectUrlField(
  ctx: ScanContext,
  rawUrl: string | undefined,
  location: string,
  options: { isMediaResource?: boolean; allowRelative?: boolean } = {},
): void {
  if (!rawUrl) return;
  const trimmed = rawUrl.trim();
  if (!trimmed) return;

  const allowRelative = options.allowRelative !== false;

  // 1. Dangerous pseudo-protocols
  const compact = normalizeSchemeText(trimmed);
  if (
    compact.startsWith("javascript:") ||
    compact.startsWith("vbscript:") ||
    compact.startsWith("data:text/html") ||
    compact.startsWith("data:application/xhtml") ||
    compact.startsWith("data:text/javascript")
  ) {
    addFinding(ctx, {
      severity: "critical",
      category: "xss",
      location,
      summary: "链接地址使用了危险的脚本或内联网页协议，访客点击或加载时存在安全风险。",
      fixAdvice: "请立即删除该地址，并替换为站内相对路径或可信的加密外部网址。",
    });
    return;
  }

  // 2. Credential-bearing URLs (never echo raw credentials!)
  if (hasCredentialInUrl(trimmed)) {
    addFinding(ctx, {
      severity: "critical",
      category: "credential_leak",
      location,
      summary: "链接地址中包含账号密码、访问令牌或密钥参数，公开后会导致凭据泄露。",
      fixAdvice: "请立即移除网址中的账号密码或敏感查询参数，并在对应服务后台重置已暴露的密钥。",
    });
  }

  // 3. Protocol-relative or invalid URL sanitization check
  const sanitized = sanitizeUrl(trimmed, allowRelative);
  if (!sanitized) {
    addFinding(ctx, {
      severity: "critical",
      category: "unsafe_url",
      location,
      summary: "链接地址格式异常或协议不受支持，无法安全渲染给访客。",
      fixAdvice: "请填写以斜杠开头的站内路径，或完整的 https 加密公网网址。",
    });
    return;
  }

  // Relative paths and mailto links are safe after sanitizeUrl + credential check
  if (sanitized.startsWith("/") || sanitized.startsWith("#") || sanitized.startsWith("mailto:")) {
    return;
  }

  // 4. External URL network safety & encryption checks
  if (/^http:\/\//i.test(sanitized)) {
    const asHttps = sanitized.replace(/^http:\/\//i, "https://");
    const hostCheck = validateExternalHttpsUrl(asHttps);
    if (!hostCheck.valid && hostCheck.reason !== "URL credentials are not permitted") {
      addFinding(ctx, {
        severity: "critical",
        category: "unsafe_url",
        location,
        summary: "链接指向本机、局域网或保留内网地址，存在内网探测与访问失效风险。",
        fixAdvice: "请将地址更换为正式公开可访问的 https 外部网址，或改为站内相对路径。",
      });
      return;
    }

    addFinding(ctx, {
      severity: "warning",
      category: "unsafe_url",
      location,
      summary: options.isMediaResource
        ? "媒体资源使用了未加密的普通连接地址，在加密站点中可能被浏览器拦截或无法显示。"
        : "外部链接使用了未加密的普通连接地址，建议升级为加密网址。",
      fixAdvice: "请将链接前缀升级为 https://，确保访客浏览安全且图片资源正常加载。",
    });
    return;
  }

  if (/^https:\/\//i.test(sanitized)) {
    const httpsCheck = validateExternalHttpsUrl(sanitized);
    if (!httpsCheck.valid && httpsCheck.reason !== "URL credentials are not permitted") {
      addFinding(ctx, {
        severity: "critical",
        category: "unsafe_url",
        location,
        summary: "外部网址指向本机、局域网或内网保留地址，可能引发内网请求风险。",
        fixAdvice: "请核实该链接并替换为正式的公网加密域名地址。",
      });
    }
  }
}

function inspectTextField(
  ctx: ScanContext,
  text: string | undefined,
  location: string,
  options: { isMarkdown?: boolean; isCodeOnly?: boolean } = {},
): void {
  if (!text || text.trim().length === 0) return;

  // Check XSS vectors (skip prose XSS scan for dedicated code display blocks)
  if (!options.isCodeOnly) {
    const xssReason = detectXssPatterns(text, Boolean(options.isMarkdown));
    if (xssReason) {
      addFinding(ctx, {
        severity: "critical",
        category: "xss",
        location,
        summary: xssReason,
        fixAdvice: "请删除其中的脚本标签、事件属性或内嵌框架代码，改用纯文本或常规排版语法。",
      });
    }
  }

  // Check accidental secret/credential leaks in text or code snippets
  if (containsSecretLeak(text)) {
    addFinding(ctx, {
      severity: "critical",
      category: "credential_leak",
      location,
      summary: options.isCodeOnly
        ? "代码展示内容中疑似包含真实密钥、私钥、会话令牌或带密码的网址。"
        : "正文内容中疑似包含带账号密码的网址、访问令牌或私密凭据。",
      fixAdvice: "请立即使用占位文字替换敏感内容，并在相关平台撤销或重置可能已泄露的凭据。",
    });
  }

  // Extract and validate Markdown links/images and embedded URLs when scanning Markdown/rich text
  if (options.isMarkdown) {
    const withoutFences = stripMarkdownFencedCode(text);
    const mdLinkRegex = /(!?)\[[^\]]*\]\(\s*([^)\s]+)(?:\s+["'][^"']*["'])?\s*\)/g;
    let match: RegExpExecArray | null;
    let checkedLinks = 0;
    while ((match = mdLinkRegex.exec(withoutFences)) !== null && checkedLinks < 100) {
      const isImg = match[1] === "!";
      const rawTarget = (match[2] ?? "").replace(/^<|>$/g, "");
      if (rawTarget) {
        inspectUrlField(ctx, rawTarget, `${location}中的${isImg ? "图片链接" : "超链接"}`, {
          isMediaResource: isImg,
          allowRelative: true,
        });
        checkedLinks++;
      }
    }

    const bareUrlRegex = /\bhttps?:\/\/[^\s"'<>`)\]]+/gi;
    let bareMatch: RegExpExecArray | null;
    let checkedBare = 0;
    while ((bareMatch = bareUrlRegex.exec(withoutFences)) !== null && checkedBare < 60) {
      const rawBare = (bareMatch[0] ?? "").replace(/[.,;!?]+$/, "");
      if (rawBare) {
        inspectUrlField(ctx, rawBare, `${location}中的外链地址`, {
          isMediaResource: false,
          allowRelative: false,
        });
        checkedBare++;
      }
    }
  }
}

function inspectCtaAction(ctx: ScanContext, action: CtaAction | undefined, location: string): void {
  if (!action) return;
  inspectTextField(ctx, action.label, `${location}按钮文字`);
  inspectUrlField(ctx, action.href, `${location}按钮链接`);
}

function measureMaxNestingDepth(value: unknown, currentDepth = 0, limit = 24): number {
  if (currentDepth >= limit || value === null || typeof value !== "object") {
    return currentDepth;
  }
  let maxDepth = currentDepth;
  if (Array.isArray(value)) {
    for (const item of value) {
      const childDepth = measureMaxNestingDepth(item, currentDepth + 1, limit);
      if (childDepth > maxDepth) maxDepth = childDepth;
      if (maxDepth >= limit) break;
    }
    return maxDepth;
  }
  for (const val of Object.values(value as Record<string, unknown>)) {
    const childDepth = measureMaxNestingDepth(val, currentDepth + 1, limit);
    if (childDepth > maxDepth) maxDepth = childDepth;
    if (maxDepth >= limit) break;
  }
  return maxDepth;
}

function inspectBlock(
  ctx: ScanContext,
  block: PageBlock,
  index: number,
  opts: Required<ContentScanOptions>,
): void {
  const blockLabel = BLOCK_TYPE_LABELS[block.type] ?? "内容区块";
  const prefix = `第 ${index + 1} 个区块（${blockLabel}）`;

  // Payload size & nesting depth guard per block
  try {
    const serialized = JSON.stringify(block);
    const bytes = utf8Encoder.encode(serialized).byteLength;
    if (bytes > opts.maxBlockBytes) {
      const kb = Math.round(bytes / 1024);
      const maxKb = Math.round(opts.maxBlockBytes / 1024);
      addFinding(ctx, {
        severity: "warning",
        category: "payload_limit",
        location: prefix,
        summary: `该区块内容体积约为 ${kb} KB，已超过建议上限 ${maxKb} KB，可能拖慢页面打开速度。`,
        fixAdvice: "请精简冗长文本、拆分大型列表，或移除直接粘贴的超长内联数据。",
      });
    }
  } catch {
    addFinding(ctx, {
      severity: "critical",
      category: "payload_limit",
      location: prefix,
      summary: "该区块数据结构无法正常序列化，可能导致页面渲染异常。",
      fixAdvice: "请重新编辑并保存该区块，或删除后重新创建。",
    });
  }

  const nestingDepth = measureMaxNestingDepth(block, 0, opts.maxObjectDepth + 2);
  if (nestingDepth > opts.maxObjectDepth) {
    addFinding(ctx, {
      severity: "warning",
      category: "payload_limit",
      location: prefix,
      summary: "该区块的数据嵌套层级过深，存在解析性能隐患。",
      fixAdvice: "请检查该区块是否包含异常粘贴的数据并重新保存。",
    });
  }

  // Common BaseBlock metadata fields
  inspectTextField(ctx, block.sectionTitle, `${prefix}区块标题`);
  inspectTextField(ctx, block.sectionSubtitle, `${prefix}区块副标题`);

  // Exhaustive inspection across ALL 22 PageBlock types
  switch (block.type) {
    case "hero": {
      inspectUrlField(ctx, block.avatarUrl, `${prefix}头像图片`, { isMediaResource: true });
      inspectTextField(ctx, block.eyebrow, `${prefix}眉标`);
      inspectTextField(ctx, block.title, `${prefix}主标题`);
      inspectTextField(ctx, block.subtitle, `${prefix}副标题`);
      inspectTextField(ctx, block.description, `${prefix}简介文案`, { isMarkdown: true });
      for (let i = 0; i < (block.actions?.length ?? 0); i++) {
        inspectCtaAction(ctx, block.actions[i], `${prefix}第 ${i + 1} 个操作`);
      }
      break;
    }

    case "bento_grid": {
      for (let i = 0; i < (block.items?.length ?? 0); i++) {
        const item = block.items[i];
        if (!item) continue;
        const itemLoc = `${prefix}第 ${i + 1} 张卡片`;
        inspectTextField(ctx, item.title, `${itemLoc}标题`);
        inspectTextField(ctx, item.description, `${itemLoc}描述`);
        inspectTextField(ctx, item.badge, `${itemLoc}徽标`);
        inspectUrlField(ctx, item.href, `${itemLoc}跳转链接`);
        inspectUrlField(ctx, item.iconUrl, `${itemLoc}图标图片`, { isMediaResource: true });
      }
      break;
    }

    case "markdown": {
      inspectTextField(ctx, block.content, `${prefix}正文内容`, { isMarkdown: true });
      break;
    }

    case "bookmarks": {
      for (let i = 0; i < (block.items?.length ?? 0); i++) {
        const item = block.items[i];
        if (!item) continue;
        const itemLoc = `${prefix}第 ${i + 1} 个书签`;
        inspectTextField(ctx, item.title, `${itemLoc}标题`);
        inspectTextField(ctx, item.description, `${itemLoc}说明`);
        inspectTextField(ctx, item.badge, `${itemLoc}徽标`);
        inspectUrlField(ctx, item.url, `${itemLoc}目标链接`);
        inspectUrlField(ctx, item.iconUrl, `${itemLoc}图标图片`, { isMediaResource: true });
      }
      break;
    }

    case "gallery": {
      for (let i = 0; i < (block.items?.length ?? 0); i++) {
        const item = block.items[i];
        if (!item) continue;
        const itemLoc = `${prefix}第 ${i + 1} 张图片`;
        inspectUrlField(ctx, item.src, `${itemLoc}地址`, { isMediaResource: true });
        inspectTextField(ctx, item.alt, `${itemLoc}替代文字`);
        inspectTextField(ctx, item.caption, `${itemLoc}图注`);
      }
      break;
    }

    case "release_card": {
      inspectTextField(ctx, block.version, `${prefix}版本号`);
      inspectTextField(ctx, block.title, `${prefix}标题`);
      inspectTextField(ctx, block.summary, `${prefix}摘要`, { isMarkdown: true });
      inspectTextField(ctx, block.checksumLabel, `${prefix}校验标签`);
      inspectTextField(ctx, block.checksum, `${prefix}校验值`);
      for (let i = 0; i < (block.highlights?.length ?? 0); i++) {
        inspectTextField(ctx, block.highlights[i], `${prefix}第 ${i + 1} 条更新要点`);
      }
      inspectCtaAction(ctx, block.primaryCta, `${prefix}主操作`);
      inspectCtaAction(ctx, block.secondaryCta, `${prefix}次操作`);
      break;
    }

    case "code_card": {
      inspectTextField(ctx, block.title, `${prefix}标题`);
      inspectTextField(ctx, block.caption, `${prefix}说明`);
      inspectTextField(ctx, block.code, `${prefix}代码内容`, { isCodeOnly: true });
      break;
    }

    case "changelog": {
      for (let i = 0; i < (block.items?.length ?? 0); i++) {
        const item = block.items[i];
        if (!item) continue;
        const itemLoc = `${prefix}第 ${i + 1} 条日志`;
        inspectTextField(ctx, item.title, `${itemLoc}标题`);
        inspectTextField(ctx, item.summary, `${itemLoc}内容`, { isMarkdown: true });
        inspectTextField(ctx, item.badge, `${itemLoc}标签`);
      }
      break;
    }

    case "faq": {
      for (let i = 0; i < (block.items?.length ?? 0); i++) {
        const item = block.items[i];
        if (!item) continue;
        const itemLoc = `${prefix}第 ${i + 1} 个问答`;
        inspectTextField(ctx, item.question, `${itemLoc}问题`);
        inspectTextField(ctx, item.answer, `${itemLoc}回答`, { isMarkdown: true });
      }
      break;
    }

    case "split_feature": {
      inspectUrlField(ctx, block.mediaUrl, `${prefix}配图地址`, { isMediaResource: true });
      inspectTextField(ctx, block.mediaAlt, `${prefix}配图说明`);
      inspectTextField(ctx, block.eyebrow, `${prefix}眉标`);
      inspectTextField(ctx, block.title, `${prefix}标题`);
      inspectTextField(ctx, block.description, `${prefix}正文说明`, { isMarkdown: true });
      for (let i = 0; i < (block.bullets?.length ?? 0); i++) {
        inspectTextField(ctx, block.bullets[i], `${prefix}第 ${i + 1} 条要点`);
      }
      inspectCtaAction(ctx, block.cta, `${prefix}操作`);
      break;
    }

    case "posts_feed": {
      inspectTextField(ctx, block.tagSlug, `${prefix}筛选标签`);
      if (typeof block.limit === "number" && block.limit > 100) {
        addFinding(ctx, {
          severity: "warning",
          category: "payload_limit",
          location: prefix,
          summary: `文章列表单次展示条数设置为 ${block.limit}，过多条目会影响首屏加载速度。`,
          fixAdvice: "建议将文章列表单次展示数量调整为 6 至 24 条。",
        });
      }
      break;
    }

    case "two_column": {
      if (block.left) {
        inspectTextField(ctx, block.left.eyebrow, `${prefix}左栏眉标`);
        inspectTextField(ctx, block.left.title, `${prefix}左栏标题`);
        inspectTextField(ctx, block.left.body, `${prefix}左栏内容`, { isMarkdown: true });
        inspectCtaAction(ctx, block.left.cta, `${prefix}左栏`);
      }
      if (block.right) {
        inspectTextField(ctx, block.right.eyebrow, `${prefix}右栏眉标`);
        inspectTextField(ctx, block.right.title, `${prefix}右栏标题`);
        inspectTextField(ctx, block.right.body, `${prefix}右栏内容`, { isMarkdown: true });
        inspectCtaAction(ctx, block.right.cta, `${prefix}右栏`);
      }
      break;
    }

    case "metrics_grid": {
      for (let i = 0; i < (block.items?.length ?? 0); i++) {
        const item = block.items[i];
        if (!item) continue;
        const itemLoc = `${prefix}第 ${i + 1} 项指标`;
        inspectTextField(ctx, item.label, `${itemLoc}名称`);
        inspectTextField(ctx, item.value, `${itemLoc}数值`);
        inspectTextField(ctx, item.unit, `${itemLoc}单位`);
        inspectTextField(ctx, item.trend, `${itemLoc}趋势`);
        inspectTextField(ctx, item.note, `${itemLoc}备注`);
      }
      break;
    }

    case "feature_grid": {
      for (let i = 0; i < (block.items?.length ?? 0); i++) {
        const item = block.items[i];
        if (!item) continue;
        const itemLoc = `${prefix}第 ${i + 1} 项特性`;
        inspectTextField(ctx, item.title, `${itemLoc}标题`);
        inspectTextField(ctx, item.description, `${itemLoc}说明`, { isMarkdown: true });
        inspectTextField(ctx, item.badge, `${itemLoc}徽标`);
        inspectUrlField(ctx, item.href, `${itemLoc}链接`);
      }
      break;
    }

    case "steps_flow": {
      for (let i = 0; i < (block.items?.length ?? 0); i++) {
        const item = block.items[i];
        if (!item) continue;
        const itemLoc = `${prefix}第 ${i + 1} 步`;
        inspectTextField(ctx, item.stepNumber, `${itemLoc}编号`);
        inspectTextField(ctx, item.title, `${itemLoc}标题`);
        inspectTextField(ctx, item.description, `${itemLoc}说明`, { isMarkdown: true });
        inspectTextField(ctx, item.durationHint, `${itemLoc}耗时提示`);
      }
      break;
    }

    case "testimonials": {
      for (let i = 0; i < (block.items?.length ?? 0); i++) {
        const item = block.items[i];
        if (!item) continue;
        const itemLoc = `${prefix}第 ${i + 1} 条评价`;
        inspectTextField(ctx, item.quote, `${itemLoc}正文`, { isMarkdown: true });
        inspectTextField(ctx, item.authorName, `${itemLoc}作者名称`);
        inspectTextField(ctx, item.authorRole, `${itemLoc}作者身份`);
        inspectTextField(ctx, item.authorOrg, `${itemLoc}所属机构`);
        inspectTextField(ctx, item.highlight, `${itemLoc}亮点标签`);
        inspectUrlField(ctx, item.avatarUrl, `${itemLoc}头像图片`, { isMediaResource: true });
      }
      break;
    }

    case "pricing_table": {
      inspectTextField(ctx, block.monthlyLabel, `${prefix}月付标签`);
      inspectTextField(ctx, block.yearlyLabel, `${prefix}年付标签`);
      inspectTextField(ctx, block.yearlySavingsNote, `${prefix}优惠说明`);
      for (let i = 0; i < (block.plans?.length ?? 0); i++) {
        const plan = block.plans[i];
        if (!plan) continue;
        const planLoc = `${prefix}第 ${i + 1} 个方案`;
        inspectTextField(ctx, plan.name, `${planLoc}名称`);
        inspectTextField(ctx, plan.badge, `${planLoc}徽标`);
        inspectTextField(ctx, plan.priceMonthly, `${planLoc}月付价格`);
        inspectTextField(ctx, plan.priceYearly, `${planLoc}年付价格`);
        inspectTextField(ctx, plan.periodLabel, `${planLoc}周期说明`);
        inspectTextField(ctx, plan.description, `${planLoc}描述`);
        for (let j = 0; j < (plan.features?.length ?? 0); j++) {
          inspectTextField(ctx, plan.features[j], `${planLoc}第 ${j + 1} 条权益`);
        }
        inspectCtaAction(ctx, plan.cta, `${planLoc}`);
      }
      break;
    }

    case "media_showcase": {
      for (let i = 0; i < (block.items?.length ?? 0); i++) {
        const item = block.items[i];
        if (!item) continue;
        const itemLoc = `${prefix}第 ${i + 1} 个展示项`;
        inspectTextField(ctx, item.title, `${itemLoc}标题`);
        inspectTextField(ctx, item.caption, `${itemLoc}说明`);
        inspectTextField(ctx, item.mediaAlt, `${itemLoc}图片替代文字`);
        inspectTextField(ctx, item.durationLabel, `${itemLoc}时长标签`);
        inspectUrlField(ctx, item.mediaUrl, `${itemLoc}媒体图片`, { isMediaResource: true });
        inspectUrlField(ctx, item.actionUrl, `${itemLoc}跳转链接`);
      }
      break;
    }

    case "download_matrix": {
      inspectUrlField(ctx, block.releaseNotesHref, `${prefix}更新说明链接`);
      inspectTextField(ctx, block.releaseNotesLabel, `${prefix}更新说明标签`);
      for (let i = 0; i < (block.items?.length ?? 0); i++) {
        const item = block.items[i];
        if (!item) continue;
        const itemLoc = `${prefix}第 ${i + 1} 个下载项`;
        inspectTextField(ctx, item.platform, `${itemLoc}平台名称`);
        inspectTextField(ctx, item.architecture, `${itemLoc}架构`);
        inspectTextField(ctx, item.version, `${itemLoc}版本`);
        inspectTextField(ctx, item.fileSize, `${itemLoc}体积`);
        inspectTextField(ctx, item.checksum, `${itemLoc}校验值`);
        inspectTextField(ctx, item.note, `${itemLoc}备注`);
        inspectUrlField(ctx, item.href, `${itemLoc}下载地址`);
      }
      break;
    }

    case "cta_banner": {
      inspectTextField(ctx, block.eyebrow, `${prefix}眉标`);
      inspectTextField(ctx, block.title, `${prefix}标题`);
      inspectTextField(ctx, block.description, `${prefix}说明`, { isMarkdown: true });
      inspectCtaAction(ctx, block.primaryCta, `${prefix}主操作`);
      inspectCtaAction(ctx, block.secondaryCta, `${prefix}次操作`);
      break;
    }

    case "comparison_table": {
      for (let i = 0; i < (block.columns?.length ?? 0); i++) {
        inspectTextField(ctx, block.columns[i], `${prefix}第 ${i + 1} 列表头`);
      }
      inspectTextField(ctx, block.footnote, `${prefix}底部注释`);
      for (let i = 0; i < (block.rows?.length ?? 0); i++) {
        const row = block.rows[i];
        if (!row) continue;
        const rowLoc = `${prefix}第 ${i + 1} 行`;
        inspectTextField(ctx, row.feature, `${rowLoc}对比项`);
        inspectTextField(ctx, row.category, `${rowLoc}分类`);
        inspectTextField(ctx, row.note, `${rowLoc}备注`);
        for (let j = 0; j < (row.values?.length ?? 0); j++) {
          inspectTextField(ctx, row.values[j], `${rowLoc}第 ${j + 1} 列内容`);
        }
      }
      break;
    }

    case "grouped_faq": {
      for (let g = 0; g < (block.groups?.length ?? 0); g++) {
        const group = block.groups[g];
        if (!group) continue;
        const groupLoc = `${prefix}第 ${g + 1} 组`;
        inspectTextField(ctx, group.title, `${groupLoc}标题`);
        inspectTextField(ctx, group.description, `${groupLoc}简介`);
        for (let i = 0; i < (group.items?.length ?? 0); i++) {
          const item = group.items[i];
          if (!item) continue;
          inspectTextField(ctx, item.question, `${groupLoc}第 ${i + 1} 个问题`);
          inspectTextField(ctx, item.answer, `${groupLoc}第 ${i + 1} 个回答`, { isMarkdown: true });
        }
      }
      break;
    }

    default:
      assertUnreachable(block);
  }
}

function resolveScanOptions(options?: ContentScanOptions): Required<ContentScanOptions> {
  return {
    maxBlocksPerPage: Math.max(5, Math.min(500, Math.floor(options?.maxBlocksPerPage ?? DEFAULT_SCAN_OPTIONS.maxBlocksPerPage))),
    maxBlockBytes: Math.max(4096, Math.min(2 * 1024 * 1024, Math.floor(options?.maxBlockBytes ?? DEFAULT_SCAN_OPTIONS.maxBlockBytes))),
    maxPagePayloadBytes: Math.max(16384, Math.min(4 * 1024 * 1024, Math.floor(options?.maxPagePayloadBytes ?? DEFAULT_SCAN_OPTIONS.maxPagePayloadBytes))),
    maxObjectDepth: Math.max(4, Math.min(32, Math.floor(options?.maxObjectDepth ?? DEFAULT_SCAN_OPTIONS.maxObjectDepth))),
    maxFindingsPerPage: Math.max(10, Math.min(500, Math.floor(options?.maxFindingsPerPage ?? DEFAULT_SCAN_OPTIONS.maxFindingsPerPage))),
  };
}

/**
 * Scans a single page and every one of its content blocks for XSS vectors,
 * unsafe external links, credential leaks, and payload size/depth anomalies.
 */
export function scanPageContentSafety(
  page: PageRecord,
  options?: ContentScanOptions,
): ContentSafetyFinding[] {
  const opts = resolveScanOptions(options);
  const ctx = createScanContext(
    page.id,
    page.title?.trim() || (page.pageType === "home" ? "站点首页" : `页面 /${page.slug}`),
    page.slug,
    opts.maxFindingsPerPage,
  );

  // Page metadata checks
  inspectTextField(ctx, page.title, "页面标题");
  inspectTextField(ctx, page.excerpt, "页面摘要");
  inspectTextField(ctx, page.seoTitle, "搜索展示标题");
  inspectTextField(ctx, page.seoDescription, "搜索展示简介");
  inspectUrlField(ctx, page.coverUrl, "页面封面图", { isMediaResource: true });
  inspectUrlField(ctx, page.ogImage, "社交分享配图", { isMediaResource: true });

  const blocks = Array.isArray(page.blocks) ? page.blocks : [];
  if (blocks.length > opts.maxBlocksPerPage) {
    addFinding(ctx, {
      severity: "warning",
      category: "payload_limit",
      location: "页面整体结构",
      summary: `当前页面包含 ${blocks.length} 个内容区块，已超过建议上限 ${opts.maxBlocksPerPage} 个，可能影响编辑流畅度与页面渲染速度。`,
      fixAdvice: "建议将过长内容拆分为多个独立页面，并用导航或卡片网格进行串联。",
    });
  }

  try {
    const totalBytes = utf8Encoder.encode(JSON.stringify(blocks)).byteLength;
    if (totalBytes > opts.maxPagePayloadBytes) {
      const kb = Math.round(totalBytes / 1024);
      const maxKb = Math.round(opts.maxPagePayloadBytes / 1024);
      addFinding(ctx, {
        severity: "warning",
        category: "payload_limit",
        location: "页面总数据体积",
        summary: `该页面区块总数据约 ${kb} KB，已超过建议上限 ${maxKb} KB，可能导致保存或访问响应变慢。`,
        fixAdvice: "请精简超大文本、外部嵌入数据或冗余区块，将单页体积控制在合理范围。",
      });
    }
  } catch {
    addFinding(ctx, {
      severity: "critical",
      category: "payload_limit",
      location: "页面总数据体积",
      summary: "页面区块内容存在无法序列化的数据异常。",
      fixAdvice: "请重新检查该页面的区块内容并保存修复。",
    });
  }

  for (let i = 0; i < blocks.length; i++) {
    const block = blocks[i];
    if (!block) continue;
    inspectBlock(ctx, block, i, opts);
  }

  return ctx.findings;
}

function inspectSidebarWidgets(
  ctx: ScanContext,
  widgets: readonly SidebarWidget[] | undefined,
  sideLabel: string,
): void {
  if (!Array.isArray(widgets)) return;
  for (let i = 0; i < widgets.length; i++) {
    const w = widgets[i];
    if (!w) continue;
    const loc = `${sideLabel}第 ${i + 1} 个组件`;
    inspectTextField(ctx, w.title, `${loc}标题`);
    inspectTextField(ctx, w.badge, `${loc}徽标`);
    inspectTextField(ctx, w.content, `${loc}内容`, { isMarkdown: true });
    for (let j = 0; j < (w.links?.length ?? 0); j++) {
      const link = w.links?.[j];
      if (!link) continue;
      inspectTextField(ctx, link.label, `${loc}第 ${j + 1} 个链接文字`);
      inspectUrlField(ctx, link.href, `${loc}第 ${j + 1} 个链接地址`);
    }
  }
}

function scanSiteSettingsSafety(settings: SiteSettings, ctx: ScanContext): void {
  inspectTextField(ctx, settings.siteName, "站点名称");
  inspectTextField(ctx, settings.siteTagline, "站点标语");
  inspectTextField(ctx, settings.footerText, "页脚文字");
  inspectUrlField(ctx, settings.siteUrl, "网站公开地址", { allowRelative: false });
  inspectUrlField(ctx, settings.logoUrl, "站点标志图片", { isMediaResource: true });
  inspectUrlField(ctx, settings.defaultOgImage, "默认社交分享配图", { isMediaResource: true });

  if (settings.theme) {
    inspectUrlField(ctx, settings.theme.wallpaperUrl, "背景壁纸地址", { isMediaResource: true });
    inspectUrlField(ctx, settings.theme.customFontCssUrl, "自定义字体样式表地址", {
      allowRelative: false,
    });
  }

  for (let i = 0; i < (settings.navItems?.length ?? 0); i++) {
    const nav = settings.navItems[i];
    if (!nav) continue;
    inspectTextField(ctx, nav.label, `顶部导航第 ${i + 1} 项文字`);
    inspectUrlField(ctx, nav.href, `顶部导航第 ${i + 1} 项链接`);
  }

  if (settings.layout) {
    inspectTextField(ctx, settings.layout.header?.ctaLabel, "页眉操作按钮文字");
    inspectUrlField(ctx, settings.layout.header?.ctaHref, "页眉操作按钮链接");
    inspectTextField(ctx, settings.layout.footer?.copyrightText, "页脚版权声明");
    inspectTextField(ctx, settings.layout.footer?.extraNote, "页脚补充说明", { isMarkdown: true });

    const columns = settings.layout.footer?.columns ?? [];
    for (let c = 0; c < columns.length; c++) {
      const col = columns[c];
      if (!col) continue;
      inspectTextField(ctx, col.title, `页脚第 ${c + 1} 栏标题`);
      for (let l = 0; l < (col.links?.length ?? 0); l++) {
        const item = col.links[l];
        if (!item) continue;
        inspectTextField(ctx, item.label, `页脚第 ${c + 1} 栏第 ${l + 1} 个链接文字`);
        inspectUrlField(ctx, item.href, `页脚第 ${c + 1} 栏第 ${l + 1} 个链接地址`);
      }
    }

    inspectSidebarWidgets(ctx, settings.layout.leftSidebar?.widgets, "左侧边栏");
    inspectSidebarWidgets(ctx, settings.layout.rightSidebar?.widgets, "右侧边栏");
  }
}

function normalizeInternalPath(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed.startsWith("/") || trimmed.startsWith("//")) return "";
  const noQuery = trimmed.split(/[?#]/)[0] ?? "";
  if (noQuery.length > 1) {
    return noQuery.replace(/\/+$/, "").toLowerCase();
  }
  return "/";
}

function isReservedTargetPath(path: string): boolean {
  const norm = normalizeInternalPath(path);
  if (!norm) return false;
  for (const prefix of RESERVED_REDIRECT_PREFIXES) {
    if (norm === prefix || norm.startsWith(`${prefix}/`)) {
      return true;
    }
  }
  const firstSegment = norm.slice(1).split("/")[0] ?? "";
  return firstSegment === "admin" || firstSegment === "api";
}

function scanRedirectsSafety(redirects: readonly RedirectRule[], ctx: ScanContext): void {
  const enabledEdges = new Map<string, { to: string; rule: RedirectRule }>();

  for (const rule of redirects) {
    const fromNorm = normalizeInternalPath(rule.fromPath);
    const toTrimmed = (rule.toPath || "").trim();
    const toNorm = normalizeInternalPath(toTrimmed);
    const loc = `跳转规则（${rule.fromPath || "未填写来源"}）`;

    if (!fromNorm) {
      addFinding(ctx, {
        severity: "warning",
        category: "redirect_issue",
        location: loc,
        summary: "跳转规则的来源路径必须是以斜杠开头的有效站内路径。",
        fixAdvice: "请修改来源路径为标准的站内路径，例如 /old-page。",
      });
    } else if (isReservedTargetPath(fromNorm)) {
      addFinding(ctx, {
        severity: "critical",
        category: "redirect_issue",
        location: loc,
        summary: `来源路径「${rule.fromPath}」占用了后台或接口保留路径，可能影响系统管理功能。`,
        fixAdvice: "请立即删除或修改该跳转规则，避免覆盖系统管理或接口路由。",
      });
    } else {
      const firstSeg = fromNorm.slice(1).split("/")[0] ?? "";
      if (RESERVED_ROUTES.has(firstSeg)) {
        addFinding(ctx, {
          severity: "warning",
          category: "redirect_issue",
          location: loc,
          summary: `来源路径「${rule.fromPath}」命中了系统保留路由前缀，可能影响内置功能访问。`,
          fixAdvice: "请确认是否确实需要覆盖该路径，否则建议调整为普通文章或页面路径。",
        });
      }
    }

    if (toNorm && isReservedTargetPath(toNorm)) {
      addFinding(ctx, {
        severity: "critical",
        category: "redirect_issue",
        location: loc,
        summary: `跳转目标指向了系统后台或接口保留路径（${toTrimmed}），存在误导访客或配置风险。`,
        fixAdvice: "请将跳转目标修改为公开页面路径或可信外部网址。",
      });
    }

    inspectUrlField(ctx, toTrimmed, `${loc}目标地址`, { allowRelative: true });

    if (fromNorm && toNorm && fromNorm === toNorm) {
      addFinding(ctx, {
        severity: "critical",
        category: "redirect_issue",
        location: loc,
        summary: `跳转规则的来源路径与目标路径相同（${fromNorm}），会导致浏览器陷入死循环无法打开。`,
        fixAdvice: "请将目标路径修改为其他有效地址，或直接删除该条跳转规则。",
      });
      continue;
    }

    if (rule.enabled && fromNorm && toNorm) {
      enabledEdges.set(fromNorm, { to: toNorm, rule });
    }
  }

  // Detect multi-hop redirect cycles (A -> B -> ... -> A)
  const reportedCycles = new Set<string>();
  for (const startPath of enabledEdges.keys()) {
    const pathStack: string[] = [];
    const indexByNode = new Map<string, number>();
    let current: string | undefined = startPath;

    while (current && enabledEdges.has(current)) {
      const seenAt = indexByNode.get(current);
      if (seenAt !== undefined) {
        const cycleNodes = pathStack.slice(seenAt);
        const canonicalKey = [...cycleNodes].sort().join("|");
        if (!reportedCycles.has(canonicalKey)) {
          reportedCycles.add(canonicalKey);
          const chainDisplay = [...cycleNodes, cycleNodes[0] ?? current].join(" -> ");
          addFinding(ctx, {
            severity: "critical",
            category: "redirect_issue",
            location: `跳转循环（${cycleNodes[0] ?? startPath}）`,
            summary: `检测到多条跳转规则首尾相连形成死循环：${chainDisplay}，访客访问时会直接报错。`,
            fixAdvice: "请前往安全与跳转设置，断开循环中的任意一条跳转规则并指向最终落地页。",
          });
        }
        break;
      }

      indexByNode.set(current, pathStack.length);
      pathStack.push(current);
      current = enabledEdges.get(current)?.to;
    }
  }
}

/**
 * Scans all pages, site settings, and redirect rules across the entire site,
 * producing a structured plain-Chinese `ContentSafetyReport`.
 */
export function scanSiteContentSafety(
  pages: readonly PageRecord[],
  settings?: SiteSettings | null,
  redirects: readonly RedirectRule[] = [],
  options?: ContentScanOptions,
): ContentSafetyReport {
  const allFindings: ContentSafetyFinding[] = [];
  let blocksScanned = 0;

  for (const page of pages) {
    blocksScanned += Array.isArray(page.blocks) ? page.blocks.length : 0;
    const pageFindings = scanPageContentSafety(page, options);
    allFindings.push(...pageFindings);
  }

  if (settings) {
    const settingsCtx = createScanContext(null, "站点全局设置", undefined, 100);
    scanSiteSettingsSafety(settings, settingsCtx);
    allFindings.push(...settingsCtx.findings);
  }

  if (redirects.length > 0) {
    const redirectCtx = createScanContext(null, "网址跳转规则", undefined, 100);
    scanRedirectsSafety(redirects, redirectCtx);
    allFindings.push(...redirectCtx.findings);
  }

  // Sort critical findings before warnings, keeping deterministic order
  allFindings.sort((a, b) => {
    if (a.severity === b.severity) return 0;
    return a.severity === "critical" ? -1 : 1;
  });

  let criticalCount = 0;
  let warningCount = 0;
  for (const item of allFindings) {
    if (item.severity === "critical") criticalCount += 1;
    else warningCount += 1;
  }

  return {
    checkedAt: new Date().toISOString(),
    pagesScanned: pages.length,
    blocksScanned,
    redirectsScanned: redirects.length,
    totalFindings: allFindings.length,
    criticalCount,
    warningCount,
    findings: allFindings,
  };
}
