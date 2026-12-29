/**
 * Tonalis Press — Deep Backup Bundle Structural, Quota, Regex & URL Safety Validator
 * Audits every entity, slug, regex rule, and URL across all 22 block types before any DB write.
 */
import type {
  AccessAction,
  AccessMatchMode,
  AccessMatchTarget,
  AccessRule,
  BackupValidationIssue,
  BlockType,
  ConfigurableErrorStatus,
  ErrorPageConfig,
  PageBlock,
  PageRecord,
  PageStatus,
  PageType,
  RedirectRule,
  SiteExportBundle,
  SiteSettings,
  Taxonomy,
  VerificationFile,
} from "../../shared/types";
import {
  isValidHexColor,
  sanitizeUrl,
  validateExternalHttpsUrl,
  validateSlug,
  validateTagSlug,
  validateVerificationPath,
} from "../../shared/validation";

export const BACKUP_LIMITS = {
  supportedVersion: "1.0",
  maxPages: 500,
  maxTaxonomies: 200,
  maxRedirects: 300,
  maxVerificationFiles: 100,
  maxAccessRules: 200,
  maxBlocksPerPage: 200,
  maxRegexLength: 256,
  maxVerificationContentBytes: 64 * 1024,
} as const;

export interface BackupValidationResult {
  valid: boolean;
  issues: BackupValidationIssue[];
  normalized: Partial<SiteExportBundle> | null;
}

const VALID_BLOCK_TYPES = new Set<BlockType>([
  "hero",
  "bento_grid",
  "markdown",
  "bookmarks",
  "gallery",
  "release_card",
  "code_card",
  "changelog",
  "faq",
  "split_feature",
  "posts_feed",
  "two_column",
  "metrics_grid",
  "feature_grid",
  "steps_flow",
  "testimonials",
  "pricing_table",
  "media_showcase",
  "download_matrix",
  "cta_banner",
  "comparison_table",
  "grouped_faq",
]);

const VALID_PAGE_TYPES = new Set<PageType>(["home", "page", "post", "error_404"]);
const VALID_PAGE_STATUSES = new Set<PageStatus>(["draft", "published", "archived"]);
const VALID_ACCESS_TARGETS = new Set<AccessMatchTarget>(["user_agent", "client_hints", "country", "asn"]);
const VALID_ACCESS_MODES = new Set<AccessMatchMode>(["contains", "equals", "regex"]);
const VALID_ACCESS_ACTIONS = new Set<AccessAction>(["custom_404", "status_403", "redirect"]);
const VALID_ERROR_STATUSES = new Set<ConfigurableErrorStatus>([403, 410, 500]);

const UNSAFE_MARKDOWN_URI_REGEX =
  /(?:href|src)\s*=\s*["']?\s*(?:javascript|vbscript|data:text\/html)|\]\(\s*(?:javascript|vbscript|data:text\/html)/i;

const utf8Encoder = new TextEncoder();

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/**
 * Evaluates a regular expression pattern for syntax validity and ReDoS (catastrophic backtracking) safety.
 */
export function isSafeRegexPattern(pattern: string): { safe: boolean; reason?: string } {
  const trimmed = pattern.trim();
  if (!trimmed) {
    return { safe: false, reason: "匹配表达式不能为空，请填写有效的匹配条件。" };
  }
  if (trimmed.length > BACKUP_LIMITS.maxRegexLength) {
    return {
      safe: false,
      reason: `匹配表达式超过 ${BACKUP_LIMITS.maxRegexLength} 个字符上限，请精简规则长度。`,
    };
  }

  try {
    new RegExp(trimmed, "i");
  } catch {
    return { safe: false, reason: "匹配表达式语法不正确，请检查括号与转义符是否成对。" };
  }

  // Reject backreferences (\1 .. \9) which can cause exponential runtime
  if (/(?:^|[^\\])(?:\\\\)*\\[1-9]/.test(trimmed)) {
    return { safe: false, reason: "为避免匹配耗时过长，不支持在访问规则中使用反向引用。" };
  }

  // Structural single-pass scan to detect nested quantifiers, excessive bounds, and deep group nesting
  interface GroupFrame {
    hasQuantifier: boolean;
    hasAlternation: boolean;
  }

  const stack: GroupFrame[] = [];
  let inCharClass = false;
  let totalQuantifiers = 0;

  const readQuantifierAt = (index: number): { length: number; repeatsMoreThanOnce: boolean; tooLarge: boolean } | null => {
    const ch = trimmed[index];
    if (ch === "+" || ch === "*") {
      const lazy = trimmed[index + 1] === "?" ? 1 : 0;
      return { length: 1 + lazy, repeatsMoreThanOnce: true, tooLarge: false };
    }
    if (ch === "?") {
      const lazy = trimmed[index + 1] === "?" ? 1 : 0;
      return { length: 1 + lazy, repeatsMoreThanOnce: false, tooLarge: false };
    }
    if (ch === "{") {
      const braceMatch = /^\{(\d+)(?:,(\d*))?\}(\?)?/.exec(trimmed.slice(index));
      if (!braceMatch) return null;
      const min = Number.parseInt(braceMatch[1] ?? "0", 10);
      const hasComma = braceMatch[0].includes(",");
      const maxStr = braceMatch[2];
      const max = maxStr !== undefined && maxStr !== "" ? Number.parseInt(maxStr, 10) : hasComma ? Number.POSITIVE_INFINITY : min;
      const tooLarge = min > 100 || (Number.isFinite(max) && max > 100);
      const repeatsMoreThanOnce = max > 1;
      return { length: braceMatch[0].length, repeatsMoreThanOnce, tooLarge };
    }
    return null;
  };

  for (let i = 0; i < trimmed.length; i++) {
    const ch = trimmed[i] ?? "";

    if (ch === "\\") {
      i++; // Skip escaped character
      continue;
    }

    if (inCharClass) {
      if (ch === "]") {
        inCharClass = false;
      }
      continue;
    }

    if (ch === "[") {
      inCharClass = true;
      continue;
    }

    if (ch === "(") {
      if (stack.length >= 6) {
        return { safe: false, reason: "匹配表达式括号嵌套层级过深，请简化规则结构。" };
      }
      stack.push({ hasQuantifier: false, hasAlternation: false });
      // Skip non-capturing/lookahead prefix (?...)
      if (trimmed[i + 1] === "?") {
        if (trimmed[i + 2] === ":" || trimmed[i + 2] === "=" || trimmed[i + 2] === "!") {
          i += 2;
        }
      }
      continue;
    }

    if (ch === "|") {
      const current = stack[stack.length - 1];
      if (current) current.hasAlternation = true;
      continue;
    }

    if (ch === ")") {
      const closed = stack.pop();
      const q = readQuantifierAt(i + 1);
      if (q) {
        totalQuantifiers++;
        if (q.tooLarge) {
          return { safe: false, reason: "匹配表达式的重复次数上限过大（不得超过 100），请调小范围。" };
        }
        if (closed && q.repeatsMoreThanOnce && (closed.hasQuantifier || closed.hasAlternation)) {
          return {
            safe: false,
            reason: "检测到高风险的嵌套重复表达式，可能引发严重回溯性能问题，请拆分或改用包含匹配。",
          };
        }
        const parent = stack[stack.length - 1];
        if (parent && q.repeatsMoreThanOnce) {
          parent.hasQuantifier = true;
        }
        i += q.length;
      } else if (closed && closed.hasQuantifier) {
        const parent = stack[stack.length - 1];
        if (parent) parent.hasQuantifier = true;
      }
      continue;
    }

    const q = readQuantifierAt(i);
    if (q) {
      totalQuantifiers++;
      if (q.tooLarge) {
        return { safe: false, reason: "匹配表达式的重复次数上限过大（不得超过 100），请调小范围。" };
      }
      if (q.repeatsMoreThanOnce) {
        const current = stack[stack.length - 1];
        if (current) current.hasQuantifier = true;
      }
      i += q.length - 1;
    }
  }

  if (totalQuantifiers > 25) {
    return { safe: false, reason: "匹配表达式中的重复量词过多，请精简规则以避免性能风险。" };
  }

  return { safe: true };
}

function checkUrlField(
  rawValue: unknown,
  path: string,
  issues: BackupValidationIssue[],
  options: { allowRelative: boolean; requireExternalHttps?: boolean; allowEmpty?: boolean } = {
    allowRelative: true,
    allowEmpty: true,
  },
): string {
  if (rawValue === undefined || rawValue === null) return "";
  if (typeof rawValue !== "string") {
    issues.push({
      severity: "error",
      path,
      message: "链接字段必须为文本格式，请检查备份文件结构。",
    });
    return "";
  }
  const trimmed = rawValue.trim();
  if (!trimmed) {
    if (options.allowEmpty === false) {
      issues.push({
        severity: "error",
        path,
        message: "链接不能为空，请填写有效的站内路径或完整网址。",
      });
    }
    return "";
  }

  if (options.requireExternalHttps) {
    if (options.allowRelative && trimmed.startsWith("/") && !trimmed.startsWith("//")) {
      return sanitizeUrl(trimmed, true);
    }
    const extCheck = validateExternalHttpsUrl(trimmed);
    if (!extCheck.valid) {
      issues.push({
        severity: "error",
        path,
        message: "该地址必须使用公网加密网址（不可包含账号密码或内网地址），请修正后再导入。",
      });
      return "";
    }
    return extCheck.url ? extCheck.url.toString() : trimmed;
  }

  const safe = sanitizeUrl(trimmed, options.allowRelative);
  if (!safe) {
    issues.push({
      severity: "error",
      path,
      message: "检测到不安全或格式错误的链接地址，请替换为站内路径或标准网址后再导入。",
    });
    return "";
  }

  // Reject embedded URL credentials even if protocol is http/https
  if (/^https?:\/\//i.test(safe)) {
    try {
      const parsed = new URL(safe);
      if (parsed.username || parsed.password) {
        issues.push({
          severity: "error",
          path,
          message: "链接中不能包含用户名或密码凭证，请移除凭证部分后重试。",
        });
        return "";
      }
    } catch {
      issues.push({
        severity: "error",
        path,
        message: "链接格式无法解析，请检查后重试。",
      });
      return "";
    }
  }

  return safe;
}

function validateCtaAction(raw: unknown, path: string, issues: BackupValidationIssue[]): void {
  if (raw === undefined || raw === null) return;
  if (!isPlainObject(raw)) {
    issues.push({ severity: "error", path, message: "按钮配置格式不正确，请检查备份文件。" });
    return;
  }
  if (raw.href !== undefined) {
    checkUrlField(raw.href, `${path}.href`, issues, { allowRelative: true, allowEmpty: true });
  }
}

function validateBlockUrls(block: Record<string, unknown>, blockPath: string, issues: BackupValidationIssue[]): void {
  const type = block.type as BlockType;

  switch (type) {
    case "hero": {
      checkUrlField(block.avatarUrl, `${blockPath}.avatarUrl`, issues, { allowRelative: true });
      if (Array.isArray(block.actions)) {
        block.actions.forEach((act, idx) => validateCtaAction(act, `${blockPath}.actions[${idx}]`, issues));
      }
      break;
    }
    case "bento_grid": {
      if (Array.isArray(block.items)) {
        block.items.forEach((item, idx) => {
          if (!isPlainObject(item)) return;
          checkUrlField(item.href, `${blockPath}.items[${idx}].href`, issues, { allowRelative: true });
          checkUrlField(item.iconUrl, `${blockPath}.items[${idx}].iconUrl`, issues, { allowRelative: true });
        });
      }
      break;
    }
    case "markdown": {
      if (typeof block.content === "string" && UNSAFE_MARKDOWN_URI_REGEX.test(block.content)) {
        issues.push({
          severity: "error",
          path: `${blockPath}.content`,
          message: "正文内容中检测到不安全的脚本链接，请清理后再导入。",
        });
      }
      break;
    }
    case "bookmarks": {
      if (Array.isArray(block.items)) {
        block.items.forEach((item, idx) => {
          if (!isPlainObject(item)) return;
          checkUrlField(item.url, `${blockPath}.items[${idx}].url`, issues, { allowRelative: true });
          checkUrlField(item.iconUrl, `${blockPath}.items[${idx}].iconUrl`, issues, { allowRelative: true });
        });
      }
      break;
    }
    case "gallery": {
      if (Array.isArray(block.items)) {
        block.items.forEach((item, idx) => {
          if (!isPlainObject(item)) return;
          checkUrlField(item.src, `${blockPath}.items[${idx}].src`, issues, { allowRelative: true });
        });
      }
      break;
    }
    case "release_card": {
      validateCtaAction(block.primaryCta, `${blockPath}.primaryCta`, issues);
      validateCtaAction(block.secondaryCta, `${blockPath}.secondaryCta`, issues);
      break;
    }
    case "split_feature": {
      checkUrlField(block.mediaUrl, `${blockPath}.mediaUrl`, issues, { allowRelative: true });
      validateCtaAction(block.cta, `${blockPath}.cta`, issues);
      break;
    }
    case "posts_feed": {
      if (typeof block.tagSlug === "string" && block.tagSlug.trim() !== "") {
        if (!validateTagSlug(block.tagSlug)) {
          issues.push({
            severity: "warning",
            path: `${blockPath}.tagSlug`,
            message: "文章列表模块指定的标签标识格式不规范，导入后可能无法正确筛选。",
          });
        }
      }
      break;
    }
    case "two_column": {
      if (isPlainObject(block.left)) {
        validateCtaAction(block.left.cta, `${blockPath}.left.cta`, issues);
      }
      if (isPlainObject(block.right)) {
        validateCtaAction(block.right.cta, `${blockPath}.right.cta`, issues);
      }
      break;
    }
    case "feature_grid": {
      if (Array.isArray(block.items)) {
        block.items.forEach((item, idx) => {
          if (!isPlainObject(item)) return;
          checkUrlField(item.href, `${blockPath}.items[${idx}].href`, issues, { allowRelative: true });
        });
      }
      break;
    }
    case "testimonials": {
      if (Array.isArray(block.items)) {
        block.items.forEach((item, idx) => {
          if (!isPlainObject(item)) return;
          checkUrlField(item.avatarUrl, `${blockPath}.items[${idx}].avatarUrl`, issues, { allowRelative: true });
        });
      }
      break;
    }
    case "pricing_table": {
      if (Array.isArray(block.plans)) {
        block.plans.forEach((plan, idx) => {
          if (!isPlainObject(plan)) return;
          validateCtaAction(plan.cta, `${blockPath}.plans[${idx}].cta`, issues);
        });
      }
      break;
    }
    case "media_showcase": {
      if (Array.isArray(block.items)) {
        block.items.forEach((item, idx) => {
          if (!isPlainObject(item)) return;
          checkUrlField(item.mediaUrl, `${blockPath}.items[${idx}].mediaUrl`, issues, { allowRelative: true });
          checkUrlField(item.actionUrl, `${blockPath}.items[${idx}].actionUrl`, issues, { allowRelative: true });
        });
      }
      break;
    }
    case "download_matrix": {
      checkUrlField(block.releaseNotesHref, `${blockPath}.releaseNotesHref`, issues, { allowRelative: true });
      if (Array.isArray(block.items)) {
        block.items.forEach((item, idx) => {
          if (!isPlainObject(item)) return;
          checkUrlField(item.href, `${blockPath}.items[${idx}].href`, issues, { allowRelative: true });
        });
      }
      break;
    }
    case "cta_banner": {
      validateCtaAction(block.primaryCta, `${blockPath}.primaryCta`, issues);
      validateCtaAction(block.secondaryCta, `${blockPath}.secondaryCta`, issues);
      break;
    }
    case "code_card":
    case "changelog":
    case "faq":
    case "metrics_grid":
    case "steps_flow":
    case "comparison_table":
    case "grouped_faq":
      // Pure structured text content; no external URL attributes
      break;
  }
}

function validateSettingsSection(
  rawSettings: unknown,
  issues: BackupValidationIssue[],
): SiteSettings | undefined {
  if (rawSettings === undefined) return undefined;
  if (!isPlainObject(rawSettings)) {
    issues.push({
      severity: "error",
      path: "settings",
      message: "站点设置字段格式无效，必须是对象结构。",
    });
    return undefined;
  }

  // Site public URL
  if (typeof rawSettings.siteUrl === "string" && rawSettings.siteUrl.trim() !== "") {
    const safeSiteUrl = checkUrlField(rawSettings.siteUrl, "settings.siteUrl", issues, {
      allowRelative: false,
    });
    if (safeSiteUrl) {
      const ext = validateExternalHttpsUrl(safeSiteUrl);
      if (!ext.valid) {
        issues.push({
          severity: "warning",
          path: "settings.siteUrl",
          message: "网站公开地址不是公网加密网址，正式发布前建议在站点设置中修改为 https 正式域名。",
        });
      }
    }
  }

  checkUrlField(rawSettings.logoUrl, "settings.logoUrl", issues, { allowRelative: true });
  checkUrlField(rawSettings.defaultOgImage, "settings.defaultOgImage", issues, { allowRelative: true });

  // Nav items
  if (rawSettings.navItems !== undefined) {
    if (!Array.isArray(rawSettings.navItems)) {
      issues.push({
        severity: "error",
        path: "settings.navItems",
        message: "导航栏配置必须是数组格式。",
      });
    } else {
      rawSettings.navItems.forEach((item, idx) => {
        if (!isPlainObject(item)) {
          issues.push({
            severity: "error",
            path: `settings.navItems[${idx}]`,
            message: "导航项格式无效。",
          });
          return;
        }
        checkUrlField(item.href, `settings.navItems[${idx}].href`, issues, { allowRelative: true });
      });
    }
  }

  // Theme URLs & colors
  if (isPlainObject(rawSettings.theme)) {
    const theme = rawSettings.theme;
    if (typeof theme.seedColor === "string" && theme.seedColor.trim() !== "" && !isValidHexColor(theme.seedColor)) {
      issues.push({
        severity: "error",
        path: "settings.theme.seedColor",
        message: "主题基础颜色格式无效，请使用标准的六位颜色代码。",
      });
    }
    if (Array.isArray(theme.candidateSeeds)) {
      theme.candidateSeeds.forEach((seed, idx) => {
        if (typeof seed !== "string" || !isValidHexColor(seed)) {
          issues.push({
            severity: "warning",
            path: `settings.theme.candidateSeeds[${idx}]`,
            message: "备选主题颜色格式不规范，导入时建议检查配色设置。",
          });
        }
      });
    }
    if (typeof theme.wallpaperUrl === "string" && theme.wallpaperUrl.trim() !== "") {
      checkUrlField(theme.wallpaperUrl, "settings.theme.wallpaperUrl", issues, {
        allowRelative: true,
        requireExternalHttps: true,
      });
    }
    if (typeof theme.customFontCssUrl === "string" && theme.customFontCssUrl.trim() !== "") {
      checkUrlField(theme.customFontCssUrl, "settings.theme.customFontCssUrl", issues, {
        allowRelative: false,
        requireExternalHttps: true,
      });
    }
  }

  // Layout header/footer/sidebars links
  if (isPlainObject(rawSettings.layout)) {
    const layout = rawSettings.layout;
    if (isPlainObject(layout.header)) {
      checkUrlField(layout.header.ctaHref, "settings.layout.header.ctaHref", issues, { allowRelative: true });
    }
    if (isPlainObject(layout.footer) && Array.isArray(layout.footer.columns)) {
      layout.footer.columns.forEach((col, colIdx) => {
        if (!isPlainObject(col) || !Array.isArray(col.links)) return;
        col.links.forEach((link, linkIdx) => {
          if (!isPlainObject(link)) return;
          checkUrlField(link.href, `settings.layout.footer.columns[${colIdx}].links[${linkIdx}].href`, issues, {
            allowRelative: true,
          });
        });
      });
    }
    for (const sideKey of ["leftSidebar", "rightSidebar"] as const) {
      const side = layout[sideKey];
      if (!isPlainObject(side) || !Array.isArray(side.widgets)) continue;
      side.widgets.forEach((widget, wIdx) => {
        if (!isPlainObject(widget) || !Array.isArray(widget.links)) return;
        widget.links.forEach((link, lIdx) => {
          if (!isPlainObject(link)) return;
          checkUrlField(link.href, `settings.layout.${sideKey}.widgets[${wIdx}].links[${lIdx}].href`, issues, {
            allowRelative: true,
          });
        });
      });
    }
  }

  return rawSettings as unknown as SiteSettings;
}

/**
 * Validates an incoming backup JSON bundle for schema version, quotas, slug integrity,
 * regex safety, and URL safety across settings, pages, all 22 block types, and security rules.
 */
export function validateBackupBundle(rawBundle: unknown): BackupValidationResult {
  const issues: BackupValidationIssue[] = [];

  if (!isPlainObject(rawBundle)) {
    issues.push({
      severity: "error",
      path: "$",
      message: "备份文件格式无效，顶层内容必须为标准对象结构，请上传由本系统导出的备份文件。",
    });
    return { valid: false, issues, normalized: null };
  }

  const version = typeof rawBundle.version === "string" ? rawBundle.version.trim() : "";
  if (version !== BACKUP_LIMITS.supportedVersion) {
    issues.push({
      severity: "error",
      path: "version",
      message: `不支持的备份格式版本（当前仅支持 ${BACKUP_LIMITS.supportedVersion}），请确认文件来源于兼容版本。`,
    });
  }

  const normalized: Partial<SiteExportBundle> = {
    version: "1.0",
    exportedAt: typeof rawBundle.exportedAt === "string" ? rawBundle.exportedAt : new Date().toISOString(),
    engine: "Tonalis Press",
  };

  // 1. Settings
  if (rawBundle.settings !== undefined) {
    const validatedSettings = validateSettingsSection(rawBundle.settings, issues);
    if (validatedSettings) {
      normalized.settings = validatedSettings;
    }
  }

  // 2. Taxonomies
  if (rawBundle.taxonomies !== undefined) {
    if (!Array.isArray(rawBundle.taxonomies)) {
      issues.push({ severity: "error", path: "taxonomies", message: "标签列表必须是数组格式。" });
    } else {
      if (rawBundle.taxonomies.length > BACKUP_LIMITS.maxTaxonomies) {
        issues.push({
          severity: "error",
          path: "taxonomies",
          message: `标签数量超过 ${BACKUP_LIMITS.maxTaxonomies} 条上限，请精简后再导入。`,
        });
      }
      const seenTaxSlugs = new Set<string>();
      const normalizedTaxonomies: Taxonomy[] = [];
      rawBundle.taxonomies.forEach((rawTax, idx) => {
        const basePath = `taxonomies[${idx}]`;
        if (!isPlainObject(rawTax)) {
          issues.push({ severity: "error", path: basePath, message: "标签条目格式无效。" });
          return;
        }
        const slug = typeof rawTax.slug === "string" ? rawTax.slug.trim().toLowerCase() : "";
        const name = typeof rawTax.name === "string" ? rawTax.name.trim() : "";
        if (!validateTagSlug(slug)) {
          issues.push({
            severity: "error",
            path: `${basePath}.slug`,
            message: "标签路径标识仅支持小写字母、数字和连字符，请修正后重试。",
          });
          return;
        }
        if (!name) {
          issues.push({ severity: "error", path: `${basePath}.name`, message: "标签名称不能为空。" });
          return;
        }
        if (seenTaxSlugs.has(slug)) {
          issues.push({
            severity: "error",
            path: `${basePath}.slug`,
            message: `发现重复的标签标识「${slug}」，请去除重复项后重试。`,
          });
          return;
        }
        seenTaxSlugs.add(slug);
        normalizedTaxonomies.push({
          id: typeof rawTax.id === "string" && rawTax.id.trim() ? rawTax.id.trim() : crypto.randomUUID(),
          slug,
          name,
          description: typeof rawTax.description === "string" ? rawTax.description : "",
        });
      });
      normalized.taxonomies = normalizedTaxonomies;
    }
  }

  // 3. Pages & all 22 block types
  if (rawBundle.pages !== undefined) {
    if (!Array.isArray(rawBundle.pages)) {
      issues.push({ severity: "error", path: "pages", message: "页面列表必须是数组格式。" });
    } else {
      if (rawBundle.pages.length > BACKUP_LIMITS.maxPages) {
        issues.push({
          severity: "error",
          path: "pages",
          message: `页面数量超过 ${BACKUP_LIMITS.maxPages} 个上限，请分批清理后再导入。`,
        });
      }
      const seenPageSlugs = new Set<string>();
      const normalizedPages: PageRecord[] = [];
      rawBundle.pages.forEach((rawPage, idx) => {
        const basePath = `pages[${idx}]`;
        if (!isPlainObject(rawPage)) {
          issues.push({ severity: "error", path: basePath, message: "页面条目格式无效。" });
          return;
        }
        const pageType: PageType = VALID_PAGE_TYPES.has(rawPage.pageType as PageType)
          ? (rawPage.pageType as PageType)
          : "page";
        if (rawPage.pageType !== undefined && !VALID_PAGE_TYPES.has(rawPage.pageType as PageType)) {
          issues.push({
            severity: "error",
            path: `${basePath}.pageType`,
            message: "页面类型不受支持，请检查备份文件是否完整。",
          });
        }
        const allowSpecial = pageType === "home" || pageType === "error_404";
        const slugCheck = validateSlug(typeof rawPage.slug === "string" ? rawPage.slug : "", { allowSpecial });
        if (!slugCheck.valid) {
          issues.push({
            severity: "error",
            path: `${basePath}.slug`,
            message: `页面路径「${String(rawPage.slug ?? "")}」不符合规范或与系统保留路径冲突，请修改后再导入。`,
          });
        } else if (seenPageSlugs.has(slugCheck.normalized)) {
          issues.push({
            severity: "error",
            path: `${basePath}.slug`,
            message: `备份中存在重复的页面路径「${slugCheck.normalized}」，请保留唯一路径。`,
          });
        } else {
          seenPageSlugs.add(slugCheck.normalized);
        }

        const title = typeof rawPage.title === "string" ? rawPage.title.trim() : "";
        if (!title) {
          issues.push({ severity: "error", path: `${basePath}.title`, message: "页面标题不能为空。" });
        }

        const status: PageStatus = VALID_PAGE_STATUSES.has(rawPage.status as PageStatus)
          ? (rawPage.status as PageStatus)
          : "draft";
        if (rawPage.status !== undefined && !VALID_PAGE_STATUSES.has(rawPage.status as PageStatus)) {
          issues.push({ severity: "error", path: `${basePath}.status`, message: "页面发布状态无效。" });
        }

        const coverUrl = checkUrlField(rawPage.coverUrl, `${basePath}.coverUrl`, issues, { allowRelative: true });
        const ogImage = checkUrlField(rawPage.ogImage, `${basePath}.ogImage`, issues, { allowRelative: true });

        const rawBlocks = rawPage.blocks;
        const safeBlocks: PageBlock[] = [];
        if (rawBlocks !== undefined) {
          if (!Array.isArray(rawBlocks)) {
            issues.push({ severity: "error", path: `${basePath}.blocks`, message: "页面内容模块列表必须是数组格式。" });
          } else {
            if (rawBlocks.length > BACKUP_LIMITS.maxBlocksPerPage) {
              issues.push({
                severity: "error",
                path: `${basePath}.blocks`,
                message: `单个页面模块数量超过 ${BACKUP_LIMITS.maxBlocksPerPage} 个上限，请精简后再导入。`,
              });
            }
            rawBlocks.forEach((rawBlock, bIdx) => {
              const blockPath = `${basePath}.blocks[${bIdx}]`;
              if (!isPlainObject(rawBlock)) {
                issues.push({ severity: "error", path: blockPath, message: "页面内容模块格式无效。" });
                return;
              }
              const blockType = rawBlock.type;
              if (typeof blockType !== "string" || !VALID_BLOCK_TYPES.has(blockType as BlockType)) {
                issues.push({
                  severity: "error",
                  path: `${blockPath}.type`,
                  message: `发现未知的内容模块类型「${String(blockType ?? "")}」，请确认备份文件版本。`,
                });
                return;
              }
              validateBlockUrls(rawBlock, blockPath, issues);
              safeBlocks.push(rawBlock as unknown as PageBlock);
            });
          }
        }

        const pageTags: Taxonomy[] | undefined = Array.isArray(rawPage.tags)
          ? rawPage.tags
              .filter((t): t is Record<string, unknown> => isPlainObject(t) && typeof t.slug === "string")
              .map((t) => ({
                id: typeof t.id === "string" ? t.id : "",
                slug: (t.slug as string).trim().toLowerCase(),
                name: typeof t.name === "string" ? t.name : "",
                description: typeof t.description === "string" ? t.description : "",
              }))
          : undefined;

        normalizedPages.push({
          id: typeof rawPage.id === "string" && rawPage.id.trim() ? rawPage.id.trim() : crypto.randomUUID(),
          slug: slugCheck.normalized,
          pageType,
          title,
          excerpt: typeof rawPage.excerpt === "string" ? rawPage.excerpt : "",
          coverUrl,
          blocks: safeBlocks,
          seoTitle: typeof rawPage.seoTitle === "string" ? rawPage.seoTitle : "",
          seoDescription: typeof rawPage.seoDescription === "string" ? rawPage.seoDescription : "",
          ogImage,
          noindex: pageType === "error_404" ? true : Boolean(rawPage.noindex),
          status,
          sortOrder: Number.isFinite(Number(rawPage.sortOrder)) ? Number(rawPage.sortOrder) : 0,
          publishedAt: typeof rawPage.publishedAt === "string" ? rawPage.publishedAt : null,
          updatedAt: typeof rawPage.updatedAt === "string" ? rawPage.updatedAt : new Date().toISOString(),
          tags: pageTags,
          layoutOverride:
            rawPage.layoutOverride === "inherit" ||
            rawPage.layoutOverride === "no_sidebar" ||
            rawPage.layoutOverride === "left_only" ||
            rawPage.layoutOverride === "right_only" ||
            rawPage.layoutOverride === "dual"
              ? rawPage.layoutOverride
              : undefined,
          pinned: rawPage.pinned !== undefined ? Boolean(rawPage.pinned) : undefined,
          scheduledAt:
            typeof rawPage.scheduledAt === "string" || rawPage.scheduledAt === null
              ? rawPage.scheduledAt
              : undefined,
        });
      });
      normalized.pages = normalizedPages;
    }
  }

  // 4. Redirects
  if (rawBundle.redirects !== undefined) {
    if (!Array.isArray(rawBundle.redirects)) {
      issues.push({ severity: "error", path: "redirects", message: "跳转规则列表必须是数组格式。" });
    } else {
      if (rawBundle.redirects.length > BACKUP_LIMITS.maxRedirects) {
        issues.push({
          severity: "error",
          path: "redirects",
          message: `跳转规则数量超过 ${BACKUP_LIMITS.maxRedirects} 条上限，请精简后再导入。`,
        });
      }
      const seenFromPaths = new Set<string>();
      const normalizedRedirects: RedirectRule[] = [];
      rawBundle.redirects.forEach((rawRed, idx) => {
        const basePath = `redirects[${idx}]`;
        if (!isPlainObject(rawRed)) {
          issues.push({ severity: "error", path: basePath, message: "跳转规则条目格式无效。" });
          return;
        }
        const fromPath = typeof rawRed.fromPath === "string" ? rawRed.fromPath.trim() : "";
        if (!fromPath.startsWith("/") || fromPath.startsWith("//") || fromPath.includes("..")) {
          issues.push({
            severity: "error",
            path: `${basePath}.fromPath`,
            message: "源路径必须以单斜杠开头且不能包含上级目录符号。",
          });
          return;
        }
        const toPath = checkUrlField(rawRed.toPath, `${basePath}.toPath`, issues, {
          allowRelative: true,
          allowEmpty: false,
        });
        if (!toPath) return;
        if (fromPath === toPath) {
          issues.push({
            severity: "error",
            path: basePath,
            message: `跳转规则「${fromPath}」指向自身，会导致无限循环，请修改目标地址。`,
          });
          return;
        }
        if (seenFromPaths.has(fromPath)) {
          issues.push({
            severity: "error",
            path: `${basePath}.fromPath`,
            message: `发现重复的跳转源路径「${fromPath}」，请去除重复规则。`,
          });
          return;
        }
        seenFromPaths.add(fromPath);
        const statusCode: 301 | 302 = rawRed.statusCode === 302 ? 302 : 301;
        if (rawRed.statusCode !== undefined && rawRed.statusCode !== 301 && rawRed.statusCode !== 302) {
          issues.push({
            severity: "error",
            path: `${basePath}.statusCode`,
            message: "跳转状态码仅支持 301 或 302。",
          });
        }
        normalizedRedirects.push({
          id: typeof rawRed.id === "string" && rawRed.id.trim() ? rawRed.id.trim() : crypto.randomUUID(),
          fromPath,
          toPath,
          statusCode,
          enabled: rawRed.enabled !== false,
          createdAt: typeof rawRed.createdAt === "string" ? rawRed.createdAt : new Date().toISOString(),
        });
      });
      normalized.redirects = normalizedRedirects;
    }
  }

  // 5. Verification files
  if (rawBundle.verificationFiles !== undefined) {
    if (!Array.isArray(rawBundle.verificationFiles)) {
      issues.push({ severity: "error", path: "verificationFiles", message: "验证文件列表必须是数组格式。" });
    } else {
      if (rawBundle.verificationFiles.length > BACKUP_LIMITS.maxVerificationFiles) {
        issues.push({
          severity: "error",
          path: "verificationFiles",
          message: `验证文件数量超过 ${BACKUP_LIMITS.maxVerificationFiles} 个上限，请精简后再导入。`,
        });
      }
      const seenPaths = new Set<string>();
      const normalizedFiles: VerificationFile[] = [];
      rawBundle.verificationFiles.forEach((rawVf, idx) => {
        const basePath = `verificationFiles[${idx}]`;
        if (!isPlainObject(rawVf)) {
          issues.push({ severity: "error", path: basePath, message: "验证文件条目格式无效。" });
          return;
        }
        const path = typeof rawVf.path === "string" ? rawVf.path.trim() : "";
        if (!validateVerificationPath(path)) {
          issues.push({
            severity: "error",
            path: `${basePath}.path`,
            message: `验证文件路径「${path}」不合法或与系统保留路径冲突，请修改后重试。`,
          });
          return;
        }
        if (seenPaths.has(path)) {
          issues.push({
            severity: "error",
            path: `${basePath}.path`,
            message: `存在重复的验证文件路径「${path}」，请去重后重试。`,
          });
          return;
        }
        seenPaths.add(path);
        const content = typeof rawVf.content === "string" ? rawVf.content : "";
        if (utf8Encoder.encode(content).byteLength > BACKUP_LIMITS.maxVerificationContentBytes) {
          issues.push({
            severity: "error",
            path: `${basePath}.content`,
            message: "验证文件内容超过 64 KB 限制，请精简内容后重试。",
          });
          return;
        }
        normalizedFiles.push({
          id: typeof rawVf.id === "string" && rawVf.id.trim() ? rawVf.id.trim() : crypto.randomUUID(),
          path,
          content,
          contentType:
            typeof rawVf.contentType === "string" && rawVf.contentType.trim()
              ? rawVf.contentType.trim()
              : "text/plain; charset=utf-8",
          enabled: rawVf.enabled !== false,
          updatedAt: typeof rawVf.updatedAt === "string" ? rawVf.updatedAt : new Date().toISOString(),
        });
      });
      normalized.verificationFiles = normalizedFiles;
    }
  }

  // 6. Access rules
  if (rawBundle.accessRules !== undefined) {
    if (!Array.isArray(rawBundle.accessRules)) {
      issues.push({ severity: "error", path: "accessRules", message: "访问控制规则列表必须是数组格式。" });
    } else {
      if (rawBundle.accessRules.length > BACKUP_LIMITS.maxAccessRules) {
        issues.push({
          severity: "error",
          path: "accessRules",
          message: `访问控制规则数量超过 ${BACKUP_LIMITS.maxAccessRules} 条上限，请精简后再导入。`,
        });
      }
      const normalizedRules: AccessRule[] = [];
      rawBundle.accessRules.forEach((rawRule, idx) => {
        const basePath = `accessRules[${idx}]`;
        if (!isPlainObject(rawRule)) {
          issues.push({ severity: "error", path: basePath, message: "访问控制规则条目格式无效。" });
          return;
        }
        const name = typeof rawRule.name === "string" ? rawRule.name.trim() : "";
        const pattern = typeof rawRule.pattern === "string" ? rawRule.pattern.trim() : "";
        if (!name || !pattern) {
          issues.push({
            severity: "error",
            path: basePath,
            message: "访问控制规则的名称与匹配条件均不能为空。",
          });
          return;
        }
        const matchTarget = rawRule.matchTarget as AccessMatchTarget;
        const matchMode = rawRule.matchMode as AccessMatchMode;
        const action = rawRule.action as AccessAction;
        if (!VALID_ACCESS_TARGETS.has(matchTarget)) {
          issues.push({ severity: "error", path: `${basePath}.matchTarget`, message: "访问规则匹配字段不受支持。" });
          return;
        }
        if (!VALID_ACCESS_MODES.has(matchMode)) {
          issues.push({ severity: "error", path: `${basePath}.matchMode`, message: "访问规则匹配方式不受支持。" });
          return;
        }
        if (!VALID_ACCESS_ACTIONS.has(action)) {
          issues.push({ severity: "error", path: `${basePath}.action`, message: "访问规则处理动作不受支持。" });
          return;
        }
        if (matchMode === "regex") {
          const regexCheck = isSafeRegexPattern(pattern);
          if (!regexCheck.safe) {
            issues.push({
              severity: "error",
              path: `${basePath}.pattern`,
              message: regexCheck.reason || "访问规则表达式存在安全或性能风险，请修正后重试。",
            });
            return;
          }
        }
        let actionValue = "";
        if (action === "redirect") {
          actionValue = checkUrlField(rawRule.actionValue, `${basePath}.actionValue`, issues, {
            allowRelative: true,
            allowEmpty: false,
          });
        }
        normalizedRules.push({
          id: typeof rawRule.id === "string" && rawRule.id.trim() ? rawRule.id.trim() : crypto.randomUUID(),
          name,
          enabled: rawRule.enabled !== false,
          matchTarget,
          matchMode,
          pattern,
          action,
          actionValue,
          priority: Number.isFinite(Number(rawRule.priority)) ? Number(rawRule.priority) : 100,
          updatedAt: typeof rawRule.updatedAt === "string" ? rawRule.updatedAt : new Date().toISOString(),
        });
      });
      normalized.accessRules = normalizedRules;
    }
  }

  // 7. Error pages
  if (rawBundle.errorPages !== undefined) {
    if (!Array.isArray(rawBundle.errorPages)) {
      issues.push({ severity: "error", path: "errorPages", message: "错误页面配置列表必须是数组格式。" });
    } else {
      const normalizedErrorPages: ErrorPageConfig[] = [];
      rawBundle.errorPages.forEach((rawEp, idx) => {
        const basePath = `errorPages[${idx}]`;
        if (!isPlainObject(rawEp)) {
          issues.push({ severity: "error", path: basePath, message: "错误页面配置条目格式无效。" });
          return;
        }
        const statusCode = Number(rawEp.statusCode) as ConfigurableErrorStatus;
        if (!VALID_ERROR_STATUSES.has(statusCode)) {
          issues.push({
            severity: "error",
            path: `${basePath}.statusCode`,
            message: "自定义错误页面仅支持 403、410、500 三种状态码。",
          });
          return;
        }
        const actionHref = checkUrlField(rawEp.actionHref, `${basePath}.actionHref`, issues, {
          allowRelative: true,
          allowEmpty: false,
        });
        normalizedErrorPages.push({
          statusCode,
          title: typeof rawEp.title === "string" && rawEp.title.trim() ? rawEp.title.trim() : `错误 ${statusCode}`,
          description: typeof rawEp.description === "string" ? rawEp.description : "",
          actionLabel:
            typeof rawEp.actionLabel === "string" && rawEp.actionLabel.trim()
              ? rawEp.actionLabel.trim()
              : "返回首页",
          actionHref: actionHref || "/",
          updatedAt: typeof rawEp.updatedAt === "string" ? rawEp.updatedAt : new Date().toISOString(),
        });
      });
      normalized.errorPages = normalizedErrorPages;
    }
  }

  const hasErrors = issues.some((issue) => issue.severity === "error");
  return {
    valid: !hasErrors,
    issues,
    normalized: hasErrors ? null : normalized,
  };
}
