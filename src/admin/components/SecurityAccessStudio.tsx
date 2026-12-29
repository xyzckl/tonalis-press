import React, { useCallback, useEffect, useState } from "react";
import type {
  AccessAction,
  AccessMatchMode,
  AccessMatchTarget,
  AccessRule,
  AuditLogQueryResult,
  ErrorPageConfig,
  PageRecord,
  SecurityPostureReport,
} from "../../shared/types";
import type {
  ContentSafetyReport,
  DatabaseIntegrityReport,
  IntegrityRepairResult,
} from "../../worker/security/index";
import { adminApi } from "../api";
import {
  AuditLogViewer,
  ContentSafetyScannerPanel,
  IntegrityCheckPanel,
  MediaSecurityPolicyCard,
  SecurityHardeningGuide,
  SecurityPosturePanel,
  type AuditLogFilterState,
} from "../security";
import { ConfirmDialog } from "../ui";
import { MaterialIcon, Md3Switch } from "./Md3Controls";

type SecuritySubTab = "posture" | "rules" | "audit" | "content" | "integrity";

const SECURITY_TABS: Array<{ id: SecuritySubTab; label: string; icon: "shield" | "lock" | "list" | "search" | "database" }> = [
  { id: "posture", label: "安全体检", icon: "shield" },
  { id: "rules", label: "访问规则与错误页", icon: "lock" },
  { id: "audit", label: "操作审计日志", icon: "list" },
  { id: "content", label: "内容安全扫描", icon: "search" },
  { id: "integrity", label: "数据完整性", icon: "database" },
];

export function SecurityAccessStudio({
  siteName = "Tonalis Press",
  accessRules,
  errorPages,
  page404,
  mediaCount = 0,
  r2Enabled = false,
  onEdit404,
  onOpenPage,
  onReload,
  onToast,
}: {
  siteName?: string;
  accessRules: AccessRule[];
  errorPages: ErrorPageConfig[];
  page404: PageRecord | undefined;
  mediaCount?: number;
  r2Enabled?: boolean;
  onEdit404: () => void;
  onOpenPage?: (pageId: string) => void;
  onReload: () => Promise<void>;
  onToast: (msg: string) => void;
}) {
  const [subTab, setSubTab] = useState<SecuritySubTab>("posture");

  // Phase 7 Security Panel States
  const [postureReport, setPostureReport] = useState<SecurityPostureReport | null>(null);
  const [postureLoading, setPostureLoading] = useState(false);
  const [bootstrappingTables, setBootstrappingTables] = useState(false);

  const [auditFilters, setAuditFilters] = useState<AuditLogFilterState>({
    category: "",
    outcome: "",
    search: "",
  });
  const [auditData, setAuditData] = useState<AuditLogQueryResult | null>(null);
  const [auditLoading, setAuditLoading] = useState(false);

  const [contentReport, setContentReport] = useState<ContentSafetyReport | null>(null);
  const [contentLoading, setContentLoading] = useState(false);

  const [integrityReport, setIntegrityReport] = useState<DatabaseIntegrityReport | null>(null);
  const [integrityLoading, setIntegrityLoading] = useState(false);
  const [integrityRepairing, setIntegrityRepairing] = useState(false);
  const [lastRepairResult, setLastRepairResult] = useState<IntegrityRepairResult | null>(null);

  // Access rule creation & delete confirmation
  const [name, setName] = useState("");
  const [matchTarget, setMatchTarget] = useState<AccessMatchTarget>("user_agent");
  const [matchMode, setMatchMode] = useState<AccessMatchMode>("contains");
  const [pattern, setPattern] = useState("");
  const [action, setAction] = useState<AccessAction>("custom_404");
  const [actionValue, setActionValue] = useState("");
  const [priority, setPriority] = useState(100);
  const [pendingDeleteRule, setPendingDeleteRule] = useState<AccessRule | null>(null);

  // Live UA / Access Rule Tester state
  const [testUa, setTestUa] = useState("");
  const [testHints, setTestHints] = useState("");
  const [testCountry, setTestCountry] = useState("");
  const [testAsn, setTestAsn] = useState("");
  const [testResult, setTestResult] = useState<{ tested: boolean; matched: AccessRule | null }>({
    tested: false,
    matched: null,
  });

  const loadPosture = useCallback(async () => {
    setPostureLoading(true);
    try {
      const res = await adminApi.getSecurityPosture();
      setPostureReport(res.report);
    } catch (err) {
      onToast(err instanceof Error ? err.message : "加载安全体检失败");
    } finally {
      setPostureLoading(false);
    }
  }, [onToast]);

  const loadAuditLogs = useCallback(
    async (filters: AuditLogFilterState) => {
      setAuditLoading(true);
      try {
        const res = await adminApi.getAuditLogs({
          category: filters.category || undefined,
          outcome: filters.outcome || undefined,
          search: filters.search.trim() || undefined,
          limit: 60,
        });
        setAuditData(res);
      } catch (err) {
        onToast(err instanceof Error ? err.message : "读取审计日志失败");
      } finally {
        setAuditLoading(false);
      }
    },
    [onToast],
  );

  const loadContentScan = useCallback(async () => {
    setContentLoading(true);
    try {
      const res = await adminApi.runContentSafetyScan();
      setContentReport(res.report);
    } catch (err) {
      onToast(err instanceof Error ? err.message : "内容安全扫描失败");
    } finally {
      setContentLoading(false);
    }
  }, [onToast]);

  const loadIntegrity = useCallback(async () => {
    setIntegrityLoading(true);
    try {
      const res = await adminApi.getDatabaseIntegrity();
      setIntegrityReport(res.report);
    } catch (err) {
      onToast(err instanceof Error ? err.message : "数据库完整性检查失败");
    } finally {
      setIntegrityLoading(false);
    }
  }, [onToast]);

  useEffect(() => {
    if (subTab === "posture" && !postureReport && !postureLoading) {
      void loadPosture();
    } else if (subTab === "audit") {
      void loadAuditLogs(auditFilters);
    } else if (subTab === "content" && !contentReport && !contentLoading) {
      void loadContentScan();
    } else if (subTab === "integrity" && !integrityReport && !integrityLoading) {
      void loadIntegrity();
    }
  }, [subTab]);

  const handleFilterChange = (next: AuditLogFilterState) => {
    setAuditFilters(next);
    void loadAuditLogs(next);
  };

  const handlePruneAudit = async () => {
    try {
      await adminApi.pruneAuditLogs();
      onToast("已清理过期审计日志与已结束的登录冷却记录");
      await loadAuditLogs(auditFilters);
    } catch (err) {
      onToast(err instanceof Error ? err.message : "清理日志失败");
    }
  };

  const handleRepairIntegrity = async () => {
    setIntegrityRepairing(true);
    try {
      const res = await adminApi.repairDatabaseIntegrity();
      setLastRepairResult(res.result);
      setIntegrityReport(res.result.postReport);
      onToast(res.result.summary || "已完成安全维护清理");
      return res.result;
    } catch (err) {
      onToast(err instanceof Error ? err.message : "数据清理失败");
      return undefined;
    } finally {
      setIntegrityRepairing(false);
    }
  };

  const handleAddRule = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await adminApi.saveAccessRule({
        name,
        enabled: true,
        matchTarget,
        matchMode,
        pattern,
        action,
        actionValue,
        priority,
      });
      setName("");
      setPattern("");
      setActionValue("");
      await onReload();
      onToast("访问控制规则已创建并即时生效");
    } catch (err) {
      onToast(err instanceof Error ? err.message : "保存规则失败");
    }
  };

  const handleRunTest = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await adminApi.testAccessRules({
        userAgent: testUa,
        clientHints: testHints,
        country: testCountry,
        asn: testAsn,
      });
      setTestResult({ tested: true, matched: res.matched });
    } catch (err) {
      onToast(err instanceof Error ? err.message : "模拟匹配测试失败");
    }
  };

  return (
    <div className="adm-container">
      <div className="adm-topbar">
        <h2 className="adm-topbar-title">安全防护、审计与数据可靠中心</h2>
        {page404 ? (
          <button type="button" className="tp-btn tp-btn--filled tp-btn--sm" onClick={onEdit404}>
            编辑自定义 404 页面 →
          </button>
        ) : null}
      </div>

      {/* Sub-navigation Tabs */}
      <div className="adm-row" style={{ gap: 8 }} role="tablist" aria-label="安全中心分区">
        {SECURITY_TABS.map((t) => (
          <button
            key={t.id}
            type="button"
            role="tab"
            aria-selected={subTab === t.id}
            className={`tp-btn tp-btn--sm ${subTab === t.id ? "tp-btn--filled" : "tp-btn--tonal"}`}
            onClick={() => setSubTab(t.id)}
          >
            <MaterialIcon name={t.icon} size={15} />
            <span>{t.label}</span>
          </button>
        ))}
      </div>

      {subTab === "posture" ? (
        <div className="adm-list">
          <SecurityPosturePanel
            report={postureReport}
            loading={postureLoading}
            onRefresh={() => void loadPosture()}
          />
          <SecurityHardeningGuide
            siteName={siteName}
            report={postureReport}
            contentScan={contentReport}
            integrity={integrityReport}
            bootstrapping={bootstrappingTables}
            onReportExported={(summary) => onToast(`已导出脱敏体检报告：${summary}`)}
            onBootstrapTables={async () => {
              setBootstrappingTables(true);
              try {
                await adminApi.bootstrapReliabilityTables();
                onToast("已完成安全审计与校验数据表检查");
                await loadPosture();
              } catch (err) {
                onToast(err instanceof Error ? err.message : "数据表初始化失败");
              } finally {
                setBootstrappingTables(false);
              }
            }}
          />
          <MediaSecurityPolicyCard usedCount={mediaCount} r2Enabled={r2Enabled} />
        </div>
      ) : null}

      {subTab === "audit" ? (
        <AuditLogViewer
          data={auditData}
          loading={auditLoading}
          filters={auditFilters}
          onFilterChange={handleFilterChange}
          onRefresh={() => void loadAuditLogs(auditFilters)}
          onPrune={handlePruneAudit}
        />
      ) : null}

      {subTab === "content" ? (
        <ContentSafetyScannerPanel
          report={contentReport}
          loading={contentLoading}
          onScan={() => void loadContentScan()}
          onOpenPage={onOpenPage}
        />
      ) : null}

      {subTab === "integrity" ? (
        <IntegrityCheckPanel
          report={integrityReport}
          loading={integrityLoading}
          repairing={integrityRepairing}
          lastRepairResult={lastRepairResult}
          onRefresh={() => void loadIntegrity()}
          onRepair={handleRepairIntegrity}
          onOpenPage={onOpenPage}
        />
      ) : null}

      {subTab === "rules" ? (
        <>
          <div className="adm-notice">
            安全规则说明：所有拦截规则都保存在你自己的数据库中，系统不预置任何隐藏规则。命中规则的公开访客会收到对应的 404 / 403 状态响应；管理后台入口始终豁免访客规则，避免误操作将自己锁在门外。
          </div>

          <section className="adm-card">
            <h3 className="tp-card-title">自定义错误提示页文案</h3>
            <p className="tp-card-desc">
              403 用于拦截访问时的提示，410 用于已下线或归档内容，500 用于公开页面意外异常时的兜底页面；404 页面可通过右上角按钮使用完整区块编辑器自由编排。
            </p>
            <div className="adm-list">
              {errorPages.map((errorPage) => (
                <ErrorPageEditor
                  key={errorPage.statusCode}
                  errorPage={errorPage}
                  onReload={onReload}
                  onToast={onToast}
                />
              ))}
            </div>
          </section>

          {/* Live Tester */}
          <form className="adm-card adm-card--tonal" onSubmit={handleRunTest}>
            <h3 className="tp-card-title">访问规则模拟测试</h3>
            <div className="adm-field-grid adm-field-grid--2">
              <label className="adm-field">
                <span className="adm-label">模拟浏览器标识（User-Agent）</span>
                <input
                  className="adm-input tp-mono"
                  placeholder="Mozilla/5.0 ..."
                  value={testUa}
                  onChange={(e) => setTestUa(e.target.value)}
                />
              </label>
              <label className="adm-field">
                <span className="adm-label">模拟客户端特征头（Client Hints）</span>
                <input
                  className="adm-input tp-mono"
                  placeholder='"Chromium";v="124"'
                  value={testHints}
                  onChange={(e) => setTestHints(e.target.value)}
                />
              </label>
              <label className="adm-field">
                <span className="adm-label">来源国家/地区代码</span>
                <input
                  className="adm-input tp-mono"
                  placeholder="例如 US / CN / JP"
                  value={testCountry}
                  onChange={(e) => setTestCountry(e.target.value)}
                />
              </label>
              <label className="adm-field">
                <span className="adm-label">运营商网络编号（ASN）</span>
                <input
                  className="adm-input tp-mono"
                  placeholder="例如 13335"
                  value={testAsn}
                  onChange={(e) => setTestAsn(e.target.value)}
                />
              </label>
            </div>
            <div className="adm-row adm-row--between">
              <button type="submit" className="tp-btn tp-btn--tonal tp-btn--sm">
                测试当前已启用规则
              </button>
              {testResult.tested ? (
                testResult.matched ? (
                  <span className="tp-chip tp-chip--error">
                    命中规则「{testResult.matched.name}」→ 执行 {testResult.matched.action}
                  </span>
                ) : (
                  <span className="tp-chip tp-chip--tertiary">未命中任何拦截规则</span>
                )
              ) : null}
            </div>
          </form>

          {/* Create New Access Rule */}
          <form className="adm-card" onSubmit={handleAddRule}>
            <h3 className="tp-card-title">新增访客拦截规则</h3>
            <div className="adm-field-grid adm-field-grid--2">
              <label className="adm-field">
                <span className="adm-label">规则名称</span>
                <input
                  className="adm-input"
                  required
                  placeholder="例如：拦截指定爬虫标识"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                />
              </label>
              <label className="adm-field">
                <span className="adm-label">匹配优先级（数字越小越先判断）</span>
                <input
                  type="number"
                  className="adm-input tp-mono"
                  value={priority}
                  onChange={(e) => setPriority(Number(e.target.value) || 100)}
                />
              </label>
              <label className="adm-field">
                <span className="adm-label">匹配字段</span>
                <select
                  className="adm-select"
                  value={matchTarget}
                  onChange={(e) => setMatchTarget(e.target.value as AccessMatchTarget)}
                >
                  <option value="user_agent">浏览器标识（User-Agent）</option>
                  <option value="client_hints">客户端特征头（Client Hints）</option>
                  <option value="country">来源国家/地区代码</option>
                  <option value="asn">网络自治系统编号（ASN）</option>
                </select>
              </label>
              <label className="adm-field">
                <span className="adm-label">匹配方式</span>
                <select
                  className="adm-select"
                  value={matchMode}
                  onChange={(e) => setMatchMode(e.target.value as AccessMatchMode)}
                >
                  <option value="contains">包含关键词</option>
                  <option value="equals">完全一致</option>
                  <option value="regex">安全正则表达式</option>
                </select>
              </label>
            </div>

            <label className="adm-field">
              <span className="adm-label">匹配内容或表达式</span>
              <input
                className="adm-input tp-mono"
                required
                placeholder="例如 BadBot 或 ^curl/"
                value={pattern}
                onChange={(e) => setPattern(e.target.value)}
              />
            </label>

            <div className="adm-field-grid adm-field-grid--2">
              <label className="adm-field">
                <span className="adm-label">命中后的处理动作</span>
                <select
                  className="adm-select"
                  value={action}
                  onChange={(e) => setAction(e.target.value as AccessAction)}
                >
                  <option value="custom_404">返回自定义 404 页面</option>
                  <option value="status_403">返回 403 拒绝访问页</option>
                  <option value="redirect">跳转到指定链接</option>
                </select>
              </label>
              {action === "redirect" ? (
                <label className="adm-field">
                  <span className="adm-label">目标跳转地址</span>
                  <input
                    className="adm-input"
                    placeholder="https://..."
                    value={actionValue}
                    onChange={(e) => setActionValue(e.target.value)}
                  />
                </label>
              ) : null}
            </div>

            <button type="submit" className="tp-btn tp-btn--filled" style={{ alignSelf: "flex-start" }}>
              添加规则
            </button>
          </form>

          {/* Active Rules List */}
          <div className="adm-card">
            <h3 className="tp-card-title">已配置规则（{accessRules.length} 条）</h3>
            {accessRules.length === 0 ? (
              <p className="tp-card-desc">暂无拦截规则，当前允许所有公开访客正常浏览。</p>
            ) : (
              <div className="adm-list">
                {accessRules.map((rule) => (
                  <div key={rule.id} className="adm-subitem-card" data-hidden={!rule.enabled ? "true" : "false"}>
                    <div className="adm-row adm-row--between">
                      <div>
                        <strong>{rule.name}</strong>
                        <div className="tp-mono" style={{ fontSize: "0.8rem", opacity: 0.78 }}>
                          P{rule.priority} · {rule.matchTarget} [{rule.matchMode}] = "{rule.pattern}" →{" "}
                          {rule.action}
                        </div>
                      </div>
                      <div className="adm-row" style={{ gap: 8 }}>
                        <Md3Switch
                          checked={rule.enabled}
                          label=""
                          onChange={async (next) => {
                            await adminApi.saveAccessRule({ ...rule, enabled: next });
                            await onReload();
                            onToast(next ? "规则已启用" : "规则已停用");
                          }}
                        />
                        <button
                          type="button"
                          className="adm-icon-chip-btn adm-icon-chip-btn--danger"
                          onClick={() => setPendingDeleteRule(rule)}
                        >
                          删除
                        </button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </>
      ) : null}

      <ConfirmDialog
        open={Boolean(pendingDeleteRule)}
        title="删除访问控制规则"
        description={
          pendingDeleteRule
            ? `确定要删除规则「${pendingDeleteRule.name}」吗？删除后将立即停止对该特征请求的拦截。`
            : ""
        }
        tone="error"
        iconName="trash"
        confirmLabel="确认删除"
        onCancel={() => setPendingDeleteRule(null)}
        onConfirm={async () => {
          if (!pendingDeleteRule) return;
          try {
            await adminApi.deleteAccessRule(pendingDeleteRule.id);
            setPendingDeleteRule(null);
            await onReload();
            onToast("规则已删除");
          } catch (err) {
            onToast(err instanceof Error ? err.message : "删除规则失败");
          }
        }}
      />
    </div>
  );
}

function ErrorPageEditor({
  errorPage,
  onReload,
  onToast,
}: {
  errorPage: ErrorPageConfig;
  onReload: () => Promise<void>;
  onToast: (msg: string) => void;
}) {
  const [draft, setDraft] = useState(errorPage);
  const [saving, setSaving] = useState(false);

  useEffect(() => setDraft(errorPage), [errorPage]);

  const save = async (event: React.FormEvent) => {
    event.preventDefault();
    setSaving(true);
    try {
      await adminApi.saveErrorPage({
        statusCode: draft.statusCode,
        title: draft.title,
        description: draft.description,
        actionLabel: draft.actionLabel,
        actionHref: draft.actionHref,
      });
      await onReload();
      onToast(`${draft.statusCode} 错误页文案已保存`);
    } catch (err) {
      onToast(err instanceof Error ? err.message : "保存错误页失败");
    } finally {
      setSaving(false);
    }
  };

  const label =
    draft.statusCode === 403
      ? "403 · 禁止访问"
      : draft.statusCode === 410
        ? "410 · 内容已移除"
        : "500 · 服务暂时异常";

  return (
    <form className="adm-subitem-card" onSubmit={save}>
      <h4 className="tp-card-title">{label}</h4>
      <div className="adm-field-grid adm-field-grid--2">
        <label className="adm-field">
          <span className="adm-label">主标题</span>
          <input
            className="adm-input"
            required
            maxLength={100}
            value={draft.title}
            onChange={(event) => setDraft({ ...draft, title: event.target.value })}
          />
        </label>
        <label className="adm-field">
          <span className="adm-label">引导按钮文字</span>
          <input
            className="adm-input"
            required
            maxLength={40}
            value={draft.actionLabel}
            onChange={(event) => setDraft({ ...draft, actionLabel: event.target.value })}
          />
        </label>
      </div>
      <label className="adm-field">
        <span className="adm-label">说明文字</span>
        <textarea
          className="adm-textarea"
          required
          maxLength={400}
          rows={3}
          value={draft.description}
          onChange={(event) => setDraft({ ...draft, description: event.target.value })}
        />
      </label>
      <label className="adm-field">
        <span className="adm-label">按钮跳转目标</span>
        <input
          className="adm-input tp-mono"
          required
          value={draft.actionHref}
          onChange={(event) => setDraft({ ...draft, actionHref: event.target.value })}
        />
      </label>
      <button type="submit" className="tp-btn tp-btn--filled tp-btn--sm" disabled={saving}>
        {saving ? "保存中…" : "保存此错误页"}
      </button>
    </form>
  );
}
