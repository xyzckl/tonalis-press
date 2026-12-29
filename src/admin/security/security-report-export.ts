/**
 * Tonalis Press — Zero-Secret Security & Reliability Audit Report Builder
 * Formats posture checks, content safety findings, and database integrity status into
 * a clean, redacted plain-Chinese Markdown report suitable for operations records.
 * Strictly strips any secret-like patterns before export.
 */
import type { SecurityPostureCheck, SecurityPostureReport } from "../../shared/types";
import type {
  ContentSafetyFinding,
  ContentSafetyReport,
  DatabaseIntegrityReport,
} from "../../worker/security/index";

export interface SecurityReportExportInput {
  siteName: string;
  posture: SecurityPostureReport | null;
  contentScan?: ContentSafetyReport | null;
  integrity?: DatabaseIntegrityReport | null;
  generatedAt?: Date;
}

export interface GeneratedSecurityReport {
  filename: string;
  markdown: string;
  summaryLine: string;
  checkCount: number;
  issueCount: number;
}

const SENSITIVE_ASSIGNMENT_RE =
  /(password|secret|token|apikey|api_key|authorization|bearer|cookie|private_key)\s*[:=]\s*([^\s,;'"`]{4,})/gi;

const CREDENTIAL_URL_RE = /(https?:\/\/)([^:@/\s]+):([^@/\s]+)@/gi;

const ENV_VAR_LEAK_RE = /\b(ADMIN_PASSWORD|SESSION_SECRET|TURNSTILE_SECRET_KEY)\b/g;

const POSTURE_STATUS_LABEL: Record<SecurityPostureReport["overallStatus"], string> = {
  healthy: "状态良好",
  attention: "建议关注",
  critical: "存在高优先级风险",
};

const CHECK_STATUS_LABEL: Record<SecurityPostureCheck["status"], string> = {
  pass: "通过",
  warning: "建议关注",
  error: "需要处理",
};

const CONTENT_SEVERITY_LABEL: Record<ContentSafetyFinding["severity"], string> = {
  critical: "高危风险",
  warning: "建议优化",
};

/**
 * Strips any accidental secret-like values, embedded credentials, or internal env var names
 * from exported text so audit reports remain 100% safe to archive or share.
 */
export function sanitizeSecurityReportText(raw: string): string {
  return raw
    .replace(CREDENTIAL_URL_RE, "$1[已脱敏]@")
    .replace(SENSITIVE_ASSIGNMENT_RE, "$1=[已脱敏]")
    .replace(ENV_VAR_LEAK_RE, "托管平台安全密钥");
}

function formatDateStamp(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${date.getFullYear()}${pad(date.getMonth() + 1)}${pad(date.getDate())}-${pad(date.getHours())}${pad(date.getMinutes())}`;
}

function formatHumanDateTime(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`;
}

function formatPostureSection(posture: SecurityPostureReport): {
  lines: string[];
  issues: number;
} {
  const lines: string[] = [];
  const errors = posture.checks.filter((c) => c.status === "error");
  const warnings = posture.checks.filter((c) => c.status === "warning");
  const passed = posture.checks.filter((c) => c.status === "pass");

  lines.push("## 一、运行安全体检摘要");
  lines.push("");
  lines.push(`- **综合评级**：${POSTURE_STATUS_LABEL[posture.overallStatus]}（评分 ${posture.score} / 100）`);
  lines.push(`- **检查统计**：共 ${posture.checks.length} 项（通过 ${passed.length} 项 · 建议关注 ${warnings.length} 项 · 需要处理 ${errors.length} 项）`);
  lines.push(`- **体检时间**：${sanitizeSecurityReportText(posture.checkedAt)}`);
  lines.push(`- **近 24 小时登录统计**：成功 ${posture.recentAuth.success24h} 次 · 失败 ${posture.recentAuth.failure24h} 次 · 冷却拦截 ${posture.recentAuth.blocked24h} 次`);
  lines.push(`- **审计日志状态**：已存 ${posture.auditStatus.totalLogs} 条（保留 ${posture.auditStatus.retentionDays} 天 / 上限 ${posture.auditStatus.maxEntries} 条）`);
  lines.push("");
  lines.push("| 检查项 | 状态 | 详情说明 | 处理建议 |");
  lines.push("| --- | --- | --- | --- |");

  for (const check of posture.checks) {
    const title = sanitizeSecurityReportText(check.title).replace(/\|/g, "／");
    const detail = sanitizeSecurityReportText(check.summary).replace(/\|/g, "／");
    const rec = sanitizeSecurityReportText(check.recommendation || "保持现状即可").replace(/\|/g, "／");
    lines.push(`| ${title} | ${CHECK_STATUS_LABEL[check.status]} | ${detail} | ${rec} |`);
  }
  lines.push("");

  return { lines, issues: errors.length + warnings.length };
}

function formatContentScanSection(report: ContentSafetyReport): {
  lines: string[];
  issues: number;
} {
  const lines: string[] = [];
  lines.push("## 二、全站内容安全扫描");
  lines.push("");
  lines.push(
    `- **扫描范围**：共扫描 ${report.pagesScanned} 个页面、${report.blocksScanned} 个区块、${report.redirectsScanned} 条跳转规则，发现 ${report.findings.length} 条风险提示（高危 ${report.criticalCount} · 建议优化 ${report.warningCount}）`,
  );
  lines.push("");

  if (report.findings.length === 0) {
    lines.push("> 当前已扫描的公开与草稿页面未发现脚本注入、不安全外链或敏感凭据泄漏。");
    lines.push("");
    return { lines, issues: 0 };
  }

  for (const finding of report.findings.slice(0, 40)) {
    const sev = CONTENT_SEVERITY_LABEL[finding.severity];
    const loc = sanitizeSecurityReportText(finding.location || finding.pageTitle || "站点配置");
    const msg = sanitizeSecurityReportText(finding.summary);
    const fix = sanitizeSecurityReportText(finding.fixAdvice || "请前往对应页面核查并修正");
    lines.push(`- **[${sev}] ${loc}**：${msg}（建议：${fix}）`);
  }
  if (report.findings.length > 40) {
    lines.push(`- 另有 ${report.findings.length - 40} 条低优先级提醒已省略，请在后台内容安全扫描页查看完整列表。`);
  }
  lines.push("");

  return { lines, issues: report.findings.length };
}

function formatIntegritySection(report: DatabaseIntegrityReport): {
  lines: string[];
  issues: number;
} {
  const lines: string[] = [];
  lines.push("## 三、数据库结构与关联完整性");
  lines.push("");
  lines.push(`- **健康评分**：${report.score} / 100（${report.healthy ? "结构完整" : "建议维护清理"}）`);
  lines.push(
    `- **核查摘要**：孤立关联记录 ${report.orphanCounts.total} 条 · 损坏页面 ${report.corruptedPageIds.length} 个 · 重复路径 ${report.duplicateSlugs.length} 个 · 审计日志 ${report.auditLogCount} 条`,
  );
  lines.push("");

  let issueCount = 0;
  for (const item of report.checks) {
    if (item.status !== "pass") issueCount += 1;
    const statusLabel = item.status === "pass" ? "正常" : item.status === "warning" ? "建议清理" : "需要处理";
    lines.push(
      `- **${sanitizeSecurityReportText(item.title)}**（${statusLabel}）：${sanitizeSecurityReportText(item.summary)}${item.recommendation ? `（建议：${sanitizeSecurityReportText(item.recommendation)}）` : ""}`,
    );
  }
  lines.push("");

  return { lines, issues: issueCount };
}

/**
 * Generates a complete, secret-free Markdown operations report for site administrators.
 */
export function buildRedactedSecurityReport(
  input: SecurityReportExportInput,
): GeneratedSecurityReport {
  const now = input.generatedAt ?? new Date();
  const safeSiteName = sanitizeSecurityReportText(input.siteName.trim() || "Tonalis Press");
  const lines: string[] = [
    `# ${safeSiteName} · 安全态势与数据可靠体检报告`,
    "",
    `- **导出时间**：${formatHumanDateTime(now)}`,
    "- **隐私声明**：本报告已自动执行脱敏处理，不包含管理员密码、会话密钥、令牌或访客明文网络地址。",
    "",
  ];

  let checkCount = 0;
  let issueCount = 0;

  if (input.posture) {
    checkCount += input.posture.checks.length;
    const section = formatPostureSection(input.posture);
    lines.push(...section.lines);
    issueCount += section.issues;
  } else {
    lines.push("## 一、运行安全体检摘要", "", "尚未加载实时体检数据，请先在后台刷新安全体检后再导出。", "");
  }

  if (input.contentScan) {
    checkCount += input.contentScan.pagesScanned;
    const section = formatContentScanSection(input.contentScan);
    lines.push(...section.lines);
    issueCount += section.issues;
  }

  if (input.integrity) {
    checkCount += input.integrity.checks.length;
    const section = formatIntegritySection(input.integrity);
    lines.push(...section.lines);
    issueCount += section.issues;
  }

  lines.push("## 附：常规运维建议");
  lines.push("");
  lines.push("1. 每次重大内容或结构调整前，导出一次脱敏整站备份并离线留存。");
  lines.push("2. 恢复备份时务必先运行「导入预检」，仔细核对覆盖影响后再确认。");
  lines.push("3. 若托管平台密钥发生轮换，请确认新密钥长度不低于 16 位且不包含示例占位符。");
  lines.push("");

  const markdown = sanitizeSecurityReportText(lines.join("\n"));
  const filename = `security-audit-report-${formatDateStamp(now)}.md`;
  const summaryLine =
    issueCount === 0
      ? `已完成 ${checkCount} 项安全核查，未发现待处理风险`
      : `已完成 ${checkCount} 项安全核查，发现 ${issueCount} 项建议关注或需处理事项`;

  return {
    filename,
    markdown,
    summaryLine,
    checkCount,
    issueCount,
  };
}

/**
 * Triggers a client-side file download for a generated Markdown security report.
 */
export function downloadSecurityReportMarkdown(report: GeneratedSecurityReport): void {
  if (typeof window === "undefined" || typeof document === "undefined") return;
  const blob = new Blob([report.markdown], { type: "text/markdown;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = report.filename;
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
