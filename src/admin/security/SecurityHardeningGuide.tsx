/**
 * Tonalis Press — Interactive Security Hardening Checklist & Reliability Maintenance Card
 * Mounted inside SecurityAccessStudio's Posture tab. Gives administrators clear, non-secret
 * guidance on deployment hardening, browser security headers, and one-click additive table setup.
 */
import React, { useMemo, useState } from "react";
import type { SecurityPostureReport } from "../../shared/types";
import type { ContentSafetyReport, DatabaseIntegrityReport } from "../../worker/security/index";
import { triggerHaptic } from "../../client/engine/haptics";
import { MaterialIcon } from "../components/Md3Controls";
import {
  buildRedactedSecurityReport,
  downloadSecurityReportMarkdown,
} from "./security-report-export";

export interface SecurityHardeningGuideProps {
  siteName?: string;
  report: SecurityPostureReport | null;
  contentScan?: ContentSafetyReport | null;
  integrity?: DatabaseIntegrityReport | null;
  bootstrapping?: boolean;
  onBootstrapTables?: () => Promise<void>;
  onReportExported?: (summary: string) => void;
}

interface HardeningPractice {
  id: string;
  category: "凭据管理" | "边缘防护" | "备份习惯" | "数据表维护";
  title: string;
  description: string;
  actionHint: string;
  relatedCheckId?: string;
}

const HARDENING_PRACTICES: readonly HardeningPractice[] = [
  {
    id: "strong-credentials",
    category: "凭据管理",
    title: "使用高强度随机登录密码与独立会话签名密钥",
    description:
      "将管理员密码与会话签名密钥分开设置，且长度均不低于 16 位随机字符，避免与其他服务复用相同口令。",
    actionHint: "在托管平台的密钥管理页面更新后，重新部署生效。",
    relatedCheckId: "secret-strength",
  },
  {
    id: "turnstile-protection",
    category: "边缘防护",
    title: "开启人机验证保护后台登录入口",
    description:
      "除内置的失败次数冷却机制外，启用人机验证可有效阻止自动化字典探测与批量撞库。",
    actionHint: "在托管平台配置站点密钥与服务端校验密钥即可自动启用。",
    relatedCheckId: "turnstile",
  },
  {
    id: "https-origin",
    category: "边缘防护",
    title: "始终通过加密连接访问并绑定正式公开域名",
    description:
      "确保网站公开地址以 https:// 开头，这样登录会话凭据会严格限制在加密通道中传输并启用全站传输安全策略。",
    actionHint: "前往「设置 → 站点信息」填写正式公开地址并开启托管平台的强制加密跳转。",
    relatedCheckId: "https-transport",
  },
  {
    id: "regular-backup",
    category: "备份习惯",
    title: "重大改版前导出整站脱敏备份并离线留存",
    description:
      "系统导出会自动去除页面密码哈希等敏感字段并生成完整性校验指纹，恢复前支持先跑差异预检与失败自动回滚。",
    actionHint: "前往「设置 → 站点备份导出与安全恢复」下载最新备份文件。",
  },
  {
    id: "audit-hygiene",
    category: "数据表维护",
    title: "定期查看操作审计日志与内容安全扫描结果",
    description:
      "每次登录认证、页面修改、规则调整与备份恢复均会留下匿名化操作记录，便于随时核对站点变更轨迹。",
    actionHint: "建议每月在「操作审计日志」与「内容安全扫描」页签中复核一次。",
    relatedCheckId: "audit-table",
  },
];

const BUILTIN_DEFENSES: ReadonlyArray<{
  id: string;
  label: string;
  detail: string;
}> = [
  {
    id: "csp",
    label: "内容安全策略与防点击劫持",
    detail: "自动输出严格脚本来源限制、禁止跨站页面嵌套并关闭浏览器内容类型猜测。",
  },
  {
    id: "csrf",
    label: "跨站写入来源校验与会话隔离",
    detail: "后台所有写入请求均验证同源来源与 HttpOnly 安全会话标记，阻断跨站伪造提交。",
  },
  {
    id: "media-guard",
    label: "媒体文件头核验与矢量图净化",
    detail: "上传图片时校验真实文件头、拦截超大分辨率防解压炸弹，并对矢量图移除内嵌脚本。",
  },
  {
    id: "redaction",
    label: "审计日志自动脱敏与来源匿名化",
    detail: "自动遮蔽敏感凭据与含密码链接，访客与管理员网络来源仅保存加盐不可逆指纹。",
  },
];

export function SecurityHardeningGuide({
  siteName = "Tonalis Press",
  report,
  contentScan = null,
  integrity = null,
  bootstrapping = false,
  onBootstrapTables,
  onReportExported,
}: SecurityHardeningGuideProps) {
  const [selectedCategory, setSelectedCategory] = useState<string>("全部");
  const [expandedDefenses, setExpandedDefenses] = useState(false);
  const [copiedSummary, setCopiedSummary] = useState(false);

  const handleCopySummary = async () => {
    if (!report) return;
    triggerHaptic("tap");
    const generated = buildRedactedSecurityReport({
      siteName,
      posture: report,
      contentScan,
      integrity,
    });
    const text = [
      `【${siteName} 安全体检摘要】`,
      generated.summaryLine,
      `安全评分：${report.score} / 100`,
      `检查时间：${report.checkedAt}`,
    ].join("\n");
    try {
      await navigator.clipboard.writeText(text);
      setCopiedSummary(true);
      onReportExported?.("已复制脱敏体检摘要到剪贴板");
      window.setTimeout(() => setCopiedSummary(false), 2200);
    } catch {
      onReportExported?.("当前浏览器不支持剪贴板写入，请使用导出按钮下载完整报告");
    }
  };

  const checkStatusMap = useMemo(() => {
    const map = new Map<string, "pass" | "warning" | "error">();
    for (const check of report?.checks ?? []) {
      map.set(check.id, check.status);
    }
    return map;
  }, [report]);

  const needsReliabilityBootstrap = useMemo(() => {
    if (!report) return false;
    return report.checks.some(
      (c) =>
        (c.id.includes("migration") || c.id.includes("audit") || c.id.includes("reliability")) &&
        c.status !== "pass",
    );
  }, [report]);

  const categories = ["全部", "凭据管理", "边缘防护", "备份习惯", "数据表维护"] as const;

  const filteredPractices = useMemo(
    () =>
      selectedCategory === "全部"
        ? HARDENING_PRACTICES
        : HARDENING_PRACTICES.filter((p) => p.category === selectedCategory),
    [selectedCategory],
  );

  return (
    <section className="adm-card adm-sec-guide" aria-label="安全加固与运行保障指南">
      <div className="adm-row adm-row--between">
        <div>
          <strong>安全加固清单与内置防护说明</strong>
          <p className="tp-card-desc">
            以下检查完全不展示任何密钥原文，仅根据当前运行状态提供可落地的防护建议。
          </p>
        </div>
        <div className="adm-row" style={{ gap: 8 }}>
          <button
            type="button"
            className="tp-btn tp-btn--outlined tp-btn--sm"
            disabled={!report}
            onClick={() => void handleCopySummary()}
          >
            <MaterialIcon name={copiedSummary ? "check" : "copy"} size={15} />
            <span>{copiedSummary ? "已复制摘要" : "复制体检摘要"}</span>
          </button>
          <button
            type="button"
            className="tp-btn tp-btn--tonal tp-btn--sm"
            disabled={!report}
            onClick={() => {
              triggerHaptic("tap");
              const generated = buildRedactedSecurityReport({
                siteName,
                posture: report,
                contentScan,
                integrity,
              });
              downloadSecurityReportMarkdown(generated);
              onReportExported?.(generated.summaryLine);
            }}
          >
            <MaterialIcon name="download" size={15} />
            <span>导出脱敏体检报告</span>
          </button>
          {onBootstrapTables ? (
            <button
              type="button"
              className={`tp-btn tp-btn--sm ${needsReliabilityBootstrap ? "tp-btn--filled" : "tp-btn--outlined"}`}
              disabled={bootstrapping}
              onClick={() => {
                triggerHaptic("tap");
                void onBootstrapTables();
              }}
            >
              <MaterialIcon name="database" size={15} />
              <span>
                {bootstrapping
                  ? "正在初始化安全数据表..."
                  : needsReliabilityBootstrap
                    ? "一键补齐审计与校验数据表"
                    : "校验安全数据表结构"}
              </span>
            </button>
          ) : null}
        </div>
      </div>

      {/* Category Filter Pills */}
      <div className="adm-row" style={{ gap: 6 }} role="tablist" aria-label="安全建议分类">
        {categories.map((cat) => (
          <button
            key={cat}
            type="button"
            role="tab"
            aria-selected={selectedCategory === cat}
            className="adm-icon-chip-btn"
            style={
              selectedCategory === cat
                ? {
                    backgroundColor: "var(--md-sys-color-primary-container)",
                    color: "var(--md-sys-color-on-primary-container)",
                    borderColor: "var(--md-sys-color-primary)",
                  }
                : undefined
            }
            onClick={() => setSelectedCategory(cat)}
          >
            {cat}
          </button>
        ))}
      </div>

      {/* Actionable Practices List */}
      <div className="adm-sec-practice-list">
        {filteredPractices.map((item) => {
          const status = item.relatedCheckId ? checkStatusMap.get(item.relatedCheckId) : undefined;
          const badgeLabel =
            status === "pass"
              ? "已达标"
              : status === "error"
                ? "需优先处理"
                : status === "warning"
                  ? "建议完善"
                  : item.category;
          const badgeClass =
            status === "pass"
              ? "tp-chip--surface"
              : status === "error"
                ? "tp-chip--error"
                : status === "warning"
                  ? "tp-chip--tertiary"
                  : "tp-chip--secondary";

          return (
            <article key={item.id} className="adm-sec-practice-item">
              <div className="adm-row adm-row--between">
                <div className="adm-row" style={{ gap: 8 }}>
                  <MaterialIcon
                    name={status === "error" ? "error" : status === "warning" ? "warning" : "shield"}
                    size={16}
                  />
                  <strong>{item.title}</strong>
                </div>
                <span className={`tp-chip ${badgeClass}`}>{badgeLabel}</span>
              </div>
              <p className="adm-sec-practice-desc">{item.description}</p>
              <div className="adm-sec-practice-hint">
                <MaterialIcon name="chevron_right" size={14} />
                <span>建议做法：{item.actionHint}</span>
              </div>
            </article>
          );
        })}
      </div>

      {/* Collapsible Built-in Defenses Summary */}
      <div className="adm-sec-defenses">
        <button
          type="button"
          className="adm-icon-chip-btn"
          aria-expanded={expandedDefenses}
          onClick={() => setExpandedDefenses((v) => !v)}
        >
          <MaterialIcon name="lock" size={15} />
          <span>{expandedDefenses ? "收起已自动开启的系统内置防护" : "查看已自动开启的系统内置防护（4 项）"}</span>
        </button>

        {expandedDefenses ? (
          <div className="adm-sec-defenses-grid">
            {BUILTIN_DEFENSES.map((def) => (
              <div key={def.id} className="adm-sec-defense-card">
                <div className="adm-row" style={{ gap: 6 }}>
                  <MaterialIcon name="check_circle" size={15} />
                  <strong>{def.label}</strong>
                </div>
                <p>{def.detail}</p>
              </div>
            ))}
          </div>
        ) : null}
      </div>
    </section>
  );
}
