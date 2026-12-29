/**
 * Tonalis Press — User-Friendly Error Diagnosis & Recovery Guide System
 * Maps raw API/network/validation failures into plain-Chinese explanations with
 * clear next steps, without ever exposing internal environment variables or secrets.
 */

export type ErrorGuideCode =
  | "auth_failed"
  | "password_not_configured"
  | "weak_secret"
  | "rate_limited"
  | "turnstile_failed"
  | "csrf_failed"
  | "session_expired"
  | "network_error"
  | "upload_too_large"
  | "upload_invalid_type"
  | "upload_svg_rejected"
  | "media_storage_unconfigured"
  | "external_image_blocked"
  | "backup_invalid"
  | "slug_conflict"
  | "slug_invalid"
  | "protected_page_delete"
  | "already_initialized"
  | "http_403"
  | "http_404"
  | "http_410"
  | "http_500"
  | "unknown";

export interface ErrorGuide {
  readonly code: ErrorGuideCode;
  readonly title: string;
  readonly cause: string;
  readonly actionLabel: string;
  readonly nextStep: string;
  readonly retryable: boolean;
}

export interface UserFacingErrorResult extends ErrorGuide {
  readonly retryAfterSec?: number;
}

export interface FormatErrorOptions {
  status?: number;
  retryAfterSec?: number;
}

export const ERROR_GUIDES: Record<ErrorGuideCode, ErrorGuide> = {
  auth_failed: {
    code: "auth_failed",
    title: "密码验证未通过",
    cause: "输入的管理员密码或页面访问密码与当前设置不一致。",
    actionLabel: "重新输入密码",
    nextStep: "请检查输入法大小写和前后空格后重新输入；若忘记密码，可在托管平台的安全设置中更新后重试。",
    retryable: true,
  },
  password_not_configured: {
    code: "password_not_configured",
    title: "尚未配置管理员密码",
    cause: "当前部署环境还没有设置后台登录密码，因此无法完成管理员验证。",
    actionLabel: "配置后刷新页面",
    nextStep: "请先在托管平台的安全设置中填入自定义强密码，保存部署后刷新当前页面。",
    retryable: true,
  },
  weak_secret: {
    code: "weak_secret",
    title: "站点安全密钥强度不足",
    cause: "系统检测到当前登录密码或会话密钥过短、过于简单或仍为示例默认值，为保障站点安全已暂停登录。",
    actionLabel: "更换密钥后重试",
    nextStep: "请在托管平台的安全设置中将登录密码和签名密钥更换为至少 16 位随机字符，完成后重新打开后台。",
    retryable: true,
  },
  rate_limited: {
    code: "rate_limited",
    title: "尝试次数过多，已暂时冷却",
    cause: "短时间内连续验证失败触发了防暴力破解保护。",
    actionLabel: "稍后再试",
    nextStep: "请等待冷却倒计时结束后再重新验证，并确认密码没有多输或漏输字符。",
    retryable: true,
  },
  turnstile_failed: {
    code: "turnstile_failed",
    title: "人机验证未通过",
    cause: "当前浏览会话未完成安全核验，或验证凭证已过期。",
    actionLabel: "重新完成验证",
    nextStep: "请刷新验证组件并勾选确认后再次提交；若一直加载不出来，请检查浏览器拦截插件。",
    retryable: true,
  },
  csrf_failed: {
    code: "csrf_failed",
    title: "请求来源校验未通过",
    cause: "提交操作的页面来源与当前网站地址不一致，或标签页停留时间过长。",
    actionLabel: "刷新页面后重试",
    nextStep: "请刷新当前后台页面，确认地址栏为你的站点正式地址后再重新提交操作。",
    retryable: true,
  },
  session_expired: {
    code: "session_expired",
    title: "登录状态已过期",
    cause: "为了保护站点安全，长时间未操作或退出登录后需要重新验证身份。",
    actionLabel: "重新验证身份",
    nextStep: "请重新输入管理员密码登录；如果你正在编辑长内容，系统会自动优先保留本地草稿。",
    retryable: true,
  },
  network_error: {
    code: "network_error",
    title: "网络连接中断",
    cause: "浏览器暂时无法联系到网站服务，可能是网络波动、离线或代理拦截导致。",
    actionLabel: "重试连接",
    nextStep: "请检查当前网络是否正常，稍等几秒后点击重试；本次未保存的编辑不会立即丢失。",
    retryable: true,
  },
  upload_too_large: {
    code: "upload_too_large",
    title: "图片体积超出限制",
    cause: "单张上传图片不能超过 10 兆，过大图片也会拖慢访客打开网页的速度。",
    actionLabel: "压缩后重新上传",
    nextStep: "请先压缩图片尺寸或降低导出质量到 10 兆以内，再重新拖入上传。",
    retryable: true,
  },
  upload_invalid_type: {
    code: "upload_invalid_type",
    title: "不支持的文件格式",
    cause: "图片素材库只接收常见网页图片文件，暂不支持文档、视频或可执行文件。",
    actionLabel: "改选图片文件",
    nextStep: "请选择常见清晰图片格式后再重新上传。",
    retryable: true,
  },
  upload_svg_rejected: {
    code: "upload_svg_rejected",
    title: "暂不支持直接上传矢量图形",
    cause: "为防止外部矢量文件内嵌异常脚本影响网站安全，系统已自动拦截此类上传。",
    actionLabel: "换用普通图片格式",
    nextStep: "请先将图形导出为高清透明底位图或标准照片格式后再上传；界面常用图标可直接在内置图标库中挑选。",
    retryable: true,
  },
  media_storage_unconfigured: {
    code: "media_storage_unconfigured",
    title: "尚未开启云端图片存储",
    cause: "当前部署环境还没有绑定对象存储空间，因此暂时无法直接上传本地图片文件。",
    actionLabel: "改用外部图片地址",
    nextStep: "你可以先在素材库中登记公开的加密图片网址，或在托管平台绑定图片存储空间后重新启用本地上传。",
    retryable: false,
  },
  external_image_blocked: {
    code: "external_image_blocked",
    title: "无法读取该外部图片地址",
    cause: "目标地址不是有效的公开加密图片链接、指向受限内网地址，或对方站点拒绝访问。",
    actionLabel: "更换图片链接",
    nextStep: "请确认链接以安全网址开头且能在新标签页直接打开图片，或改用本地上传。",
    retryable: true,
  },
  backup_invalid: {
    code: "backup_invalid",
    title: "备份文件格式无效",
    cause: "选择的文件结构不完整、内容被意外改坏，或不是由本系统导出的全站备份。",
    actionLabel: "重新选择备份文件",
    nextStep: "请确认选择的是此前通过“下载当前备份”导出的原始文件，不要手动修改文件内容后再次导入。",
    retryable: true,
  },
  slug_conflict: {
    code: "slug_conflict",
    title: "访问路径已被其他页面占用",
    cause: "网站中已经存在完全相同的访问路径，同一路径不能同时指向两个页面。",
    actionLabel: "修改访问路径",
    nextStep: "请换一个更容易区分的路径名称，例如加上分类前缀或年份后再保存。",
    retryable: true,
  },
  slug_invalid: {
    code: "slug_invalid",
    title: "访问路径格式不符合要求",
    cause: "路径中包含了空格、中文、特殊符号，或者与系统预留地址重复。",
    actionLabel: "调整路径格式",
    nextStep: "请只使用小写英文字母、数字、短横线和单斜杠，例如 about 或 guides/getting-started。",
    retryable: true,
  },
  protected_page_delete: {
    code: "protected_page_delete",
    title: "内置关键页面不可删除",
    cause: "网站首页和找不到页面提示页属于站点基础页面，删除会导致访客无法正常打开网站。",
    actionLabel: "改为编辑内容",
    nextStep: "你可以直接编辑这些页面的标题、版块与文案，但不能将其删除。",
    retryable: false,
  },
  already_initialized: {
    code: "already_initialized",
    title: "站点已完成初始化",
    cause: "起步向导已经执行过一次，无需重复初始化。",
    actionLabel: "进入站点总览",
    nextStep: "请直接进入管理后台修改网站信息、主题配色或首页内容。",
    retryable: false,
  },
  http_403: {
    code: "http_403",
    title: "暂时没有访问权限",
    cause: "该页面或操作已被站点访问规则限制，或当前身份未获授权。",
    actionLabel: "返回首页",
    nextStep: "如果你是站点管理员，请先完成登录验证；普通访客可返回首页浏览公开页面。",
    retryable: false,
  },
  http_404: {
    code: "http_404",
    title: "找不到你要查看的内容",
    cause: "该页面可能已更改访问路径、暂未公开发布，或已被管理员移除。",
    actionLabel: "返回首页",
    nextStep: "请检查网址拼写是否正确，或返回首页使用全站搜索查找相关内容。",
    retryable: false,
  },
  http_410: {
    code: "http_410",
    title: "该内容已永久下线",
    cause: "站点管理员已下架此页面，不再对外提供访问。",
    actionLabel: "浏览其他内容",
    nextStep: "你可以返回首页或通过搜索查看最新发布的替代内容。",
    retryable: false,
  },
  http_500: {
    code: "http_500",
    title: "网站服务暂时出现波动",
    cause: "服务端处理本次请求时发生意外中断，并非你的输入有误。",
    actionLabel: "稍后重试",
    nextStep: "请等待几秒后重试操作；若多次出现，请联系站点管理员检查服务运行状态。",
    retryable: true,
  },
  unknown: {
    code: "unknown",
    title: "操作未能完成",
    cause: "请求未能正常生效，可能是参数校验未通过或临时网络异常。",
    actionLabel: "重新尝试",
    nextStep: "请核对刚才填写的内容是否完整，稍后再试一次；若仍未解决，请刷新页面后重试。",
    retryable: true,
  },
};

function isErrorGuideCode(value: string): value is ErrorGuideCode {
  return Object.prototype.hasOwnProperty.call(ERROR_GUIDES, value);
}

function extractRetrySeconds(rawMessage: string, explicit?: number): number | undefined {
  if (typeof explicit === "number" && Number.isFinite(explicit) && explicit > 0) {
    return Math.ceil(explicit);
  }
  const zhMatch = /(\d+)\s*秒/.exec(rawMessage);
  if (zhMatch && zhMatch[1]) {
    const parsed = Number(zhMatch[1]);
    if (Number.isFinite(parsed) && parsed > 0) return parsed;
  }
  const enMatch = /retry[^\d]*(\d+)/i.exec(rawMessage);
  if (enMatch && enMatch[1]) {
    const parsed = Number(enMatch[1]);
    if (Number.isFinite(parsed) && parsed > 0) return parsed;
  }
  return undefined;
}

function classifyError(rawMessage: string, status?: number): ErrorGuideCode {
  const lower = rawMessage.toLowerCase();

  if (isErrorGuideCode(rawMessage.trim())) {
    return rawMessage.trim() as ErrorGuideCode;
  }

  // Secret & auth setup checks
  if (
    lower.includes("not configured") &&
    (lower.includes("password") || lower.includes("secret"))
  ) {
    return "password_not_configured";
  }
  if (
    lower.includes("weak") ||
    lower.includes("弱口令") ||
    lower.includes("占位符") ||
    lower.includes("长度不足") ||
    lower.includes("session_secret")
  ) {
    return "weak_secret";
  }

  // Rate limit & brute-force cooldown
  if (
    status === 429 ||
    lower.includes("rate limit") ||
    lower.includes("too many") ||
    lower.includes("失败次数过多") ||
    lower.includes("冷却限制")
  ) {
    return "rate_limited";
  }

  // Human verification
  if (lower.includes("turnstile") || lower.includes("人机验证")) {
    return "turnstile_failed";
  }

  // CSRF origin protection
  if (lower.includes("csrf") || lower.includes("origin check")) {
    return "csrf_failed";
  }

  // Authentication & session expiry
  if (
    lower.includes("密码错误") ||
    lower.includes("密码不正确") ||
    lower.includes("invalid password") ||
    lower.includes("wrong password")
  ) {
    return "auth_failed";
  }
  if (status === 401 || lower.includes("unauthorized")) {
    return "session_expired";
  }

  // Uploads & media
  if (
    status === 413 ||
    lower.includes("10mb") ||
    lower.includes("too large") ||
    lower.includes("exceeds")
  ) {
    return "upload_too_large";
  }
  if (lower.includes("svg")) {
    return "upload_svg_rejected";
  }
  if (
    lower.includes("only image") ||
    lower.includes("did not return an image") ||
    lower.includes("unsupported media") ||
    lower.includes("missing file")
  ) {
    return "upload_invalid_type";
  }
  if (
    status === 501 ||
    lower.includes("r2") ||
    lower.includes("media binding") ||
    lower.includes("wrangler")
  ) {
    return "media_storage_unconfigured";
  }
  if (
    lower.includes("blocked url") ||
    lower.includes("公网 https") ||
    lower.includes("有效的图片地址") ||
    lower.includes("external image") ||
    lower.includes("upstream returned")
  ) {
    return "external_image_blocked";
  }

  // Backup validation
  if (
    lower.includes("备份") ||
    lower.includes("backup") ||
    lower.includes("invalid json")
  ) {
    return "backup_invalid";
  }

  // Page & slug rules
  if (lower.includes("built-in home") || lower.includes("404 page")) {
    return "protected_page_delete";
  }
  if (lower.includes("already initialized")) {
    return "already_initialized";
  }
  if (
    status === 409 ||
    lower.includes("unique") ||
    lower.includes("duplicate") ||
    lower.includes("already exists") ||
    lower.includes("已被占用") ||
    lower.includes("已存在")
  ) {
    return "slug_conflict";
  }
  if (
    lower.includes("slug") ||
    lower.includes("reserved") ||
    lower.includes("redirect paths") ||
    lower.includes("verification file path")
  ) {
    return "slug_invalid";
  }

  // Network connectivity
  if (
    lower.includes("failed to fetch") ||
    lower.includes("networkerror") ||
    lower.includes("load failed") ||
    lower.includes("network request failed") ||
    lower.includes("timeout") ||
    lower.includes("aborted")
  ) {
    return "network_error";
  }

  // Explicit HTTP status fallbacks
  if (status === 403 || /\bhttp\s*403\b/i.test(rawMessage)) return "http_403";
  if (status === 404 || /\bhttp\s*404\b/i.test(rawMessage) || lower.includes("not found")) {
    return "http_404";
  }
  if (status === 410 || /\bhttp\s*410\b/i.test(rawMessage) || lower.includes("gone")) {
    return "http_410";
  }
  if (
    (typeof status === "number" && status >= 500) ||
    /\bhttp\s*5\d\d\b/i.test(rawMessage) ||
    lower.includes("internal server error")
  ) {
    return "http_500";
  }

  return "unknown";
}

function extractRawErrorDetails(
  input: unknown,
  options?: FormatErrorOptions,
): { message: string; status?: number; retryAfterSec?: number } {
  let message = "";
  let status = options?.status;
  let retryAfterSec = options?.retryAfterSec;

  if (typeof input === "string") {
    message = input;
  } else if (input instanceof Error) {
    message = input.message;
  } else if (input && typeof input === "object") {
    const record = input as Record<string, unknown>;
    if (typeof record.code === "string" && isErrorGuideCode(record.code)) {
      message = record.code;
    } else if (typeof record.error === "string") {
      message = record.error;
    } else if (typeof record.message === "string") {
      message = record.message;
    }
    if (typeof record.status === "number" && Number.isFinite(record.status)) {
      status = status ?? record.status;
    }
    if (typeof record.retryAfterSec === "number" && Number.isFinite(record.retryAfterSec)) {
      retryAfterSec = retryAfterSec ?? record.retryAfterSec;
    }
  }

  return { message, status, retryAfterSec };
}

/**
 * Converts any caught error, API response object, error code, or HTTP status
 * into a safe, plain-Chinese diagnosis and recovery guide.
 */
export function formatUserFacingError(
  input: unknown,
  options?: FormatErrorOptions,
): UserFacingErrorResult {
  const { message, status, retryAfterSec } = extractRawErrorDetails(input, options);
  const code = classifyError(message, status);
  const base = ERROR_GUIDES[code];

  if (code === "rate_limited") {
    const seconds = extractRetrySeconds(message, retryAfterSec);
    if (seconds) {
      return {
        ...base,
        retryAfterSec: seconds,
        nextStep: `请等待 ${seconds} 秒后再重新尝试，并核对输入内容是否准确。`,
      };
    }
  }

  return base;
}

/**
 * Produces a concise plain-Chinese string suitable for inline notices or toast messages.
 */
export function formatErrorGuideText(guide: UserFacingErrorResult): string {
  return `${guide.title}：${guide.nextStep}`;
}
