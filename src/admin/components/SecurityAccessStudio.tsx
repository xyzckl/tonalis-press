import React, { useEffect, useState } from "react";
import type {
  AccessAction,
  AccessMatchMode,
  AccessMatchTarget,
  AccessRule,
  ErrorPageConfig,
  PageRecord,
} from "../../shared/types";
import { adminApi } from "../api";
import { Md3Switch } from "./Md3Controls";

export function SecurityAccessStudio({
  accessRules,
  errorPages,
  page404,
  onEdit404,
  onReload,
  onToast,
}: {
  accessRules: AccessRule[];
  errorPages: ErrorPageConfig[];
  page404: PageRecord | undefined;
  onEdit404: () => void;
  onReload: () => Promise<void>;
  onToast: (msg: string) => void;
}) {
  const [name, setName] = useState("");
  const [matchTarget, setMatchTarget] = useState<AccessMatchTarget>("user_agent");
  const [matchMode, setMatchMode] = useState<AccessMatchMode>("contains");
  const [pattern, setPattern] = useState("");
  const [action, setAction] = useState<AccessAction>("custom_404");
  const [actionValue, setActionValue] = useState("");
  const [priority, setPriority] = useState(100);

  // Live UA / Access Rule Tester state
  const [testUa, setTestUa] = useState("");
  const [testHints, setTestHints] = useState("");
  const [testCountry, setTestCountry] = useState("");
  const [testAsn, setTestAsn] = useState("");
  const [testResult, setTestResult] = useState<{ tested: boolean; matched: AccessRule | null }>({
    tested: false,
    matched: null,
  });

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
      onToast(err instanceof Error ? err.message : "测试失败");
    }
  };

  return (
    <div className="adm-container">
      <div className="adm-topbar">
        <h2 className="adm-topbar-title">边缘访问控制与错误页面</h2>
        {page404 ? (
          <button type="button" className="tp-btn tp-btn--filled tp-btn--sm" onClick={onEdit404}>
            编辑自定义 404 页面 →
          </button>
        ) : null}
      </div>

      <div className="adm-notice">
        安全机制说明：所有规则完全存储于你的 D1 数据库，开源代码中零预设规则。命中拦截规则的公开访客将获得自定义
        404 或 403 页面与真实 HTTP 状态码；自定义错误页仅影响公开页面请求。管理后台{" "}
        <code>/admin</code> 默认豁免访客规则，避免管理员误锁自己。
      </div>

      <section className="adm-card">
        <h3 className="tp-card-title">按 HTTP 状态码配置错误引导</h3>
        <p className="tp-card-desc">
          403 用于访问规则拦截，410 用于已归档页面，500 用于未处理的公开页面错误。404 页面可通过上方入口使用完整区块编辑器自定义。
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
        <h3 className="tp-card-title">实时 UA / 请求特征匹配测试器</h3>
        <div className="adm-field-grid adm-field-grid--2">
          <label className="adm-field">
            <span className="adm-label">模拟 User-Agent</span>
            <input
              className="adm-input tp-mono"
              placeholder="Mozilla/5.0 ..."
              value={testUa}
              onChange={(e) => setTestUa(e.target.value)}
            />
          </label>
          <label className="adm-field">
            <span className="adm-label">模拟 Sec-CH-UA Client Hints</span>
            <input
              className="adm-input tp-mono"
              placeholder='"Chromium";v="124"'
              value={testHints}
              onChange={(e) => setTestHints(e.target.value)}
            />
          </label>
          <label className="adm-field">
            <span className="adm-label">国家/地区代码 (CF Country)</span>
            <input
              className="adm-input tp-mono"
              placeholder="例如 US / CN / JP"
              value={testCountry}
              onChange={(e) => setTestCountry(e.target.value)}
            />
          </label>
          <label className="adm-field">
            <span className="adm-label">ASN 编号</span>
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
              <span className="tp-chip tp-chip--tertiary">未命中任何拦截规则（正常放行）</span>
            )
          ) : null}
        </div>
      </form>

      {/* Create New Access Rule */}
      <form className="adm-card" onSubmit={handleAddRule}>
        <h3 className="tp-card-title">新增边缘访问控制规则</h3>
        <div className="adm-field-grid adm-field-grid--2">
          <label className="adm-field">
            <span className="adm-label">规则名称</span>
            <input
              className="adm-input"
              required
              placeholder="例如：拦截指定爬虫 UA"
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
          </label>
          <label className="adm-field">
            <span className="adm-label">优先级（越小越先匹配）</span>
            <input
              type="number"
              className="adm-input tp-mono"
              value={priority}
              onChange={(e) => setPriority(Number(e.target.value) || 100)}
            />
          </label>
          <label className="adm-field">
            <span className="adm-label">匹配维度</span>
            <select
              className="adm-select"
              value={matchTarget}
              onChange={(e) => setMatchTarget(e.target.value as AccessMatchTarget)}
            >
              <option value="user_agent">User-Agent</option>
              <option value="client_hints">Client Hints (Sec-CH-UA*)</option>
              <option value="country">Cloudflare 国家/地区 (CF Country)</option>
              <option value="asn">网络自治系统编号 (ASN)</option>
            </select>
          </label>
          <label className="adm-field">
            <span className="adm-label">匹配模式</span>
            <select
              className="adm-select"
              value={matchMode}
              onChange={(e) => setMatchMode(e.target.value as AccessMatchMode)}
            >
              <option value="contains">包含 (contains)</option>
              <option value="equals">完全匹配 (equals)</option>
              <option value="regex">正则表达式 (regex)</option>
            </select>
          </label>
        </div>

        <label className="adm-field">
          <span className="adm-label">匹配表达式 / 关键词</span>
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
            <span className="adm-label">命中后静默动作</span>
            <select
              className="adm-select"
              value={action}
              onChange={(e) => setAction(e.target.value as AccessAction)}
            >
              <option value="custom_404">静默返回自定义 404 页面（推荐）</option>
              <option value="status_403">返回 HTTP 403 Forbidden</option>
              <option value="redirect">重定向至指定 URL</option>
            </select>
          </label>
          {action === "redirect" ? (
            <label className="adm-field">
              <span className="adm-label">目标跳转 URL</span>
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
        <h3 className="tp-card-title">当前规则列表（{accessRules.length} 条）</h3>
        {accessRules.length === 0 ? (
          <p className="tp-card-desc">暂无规则，当前对所有公开访客放行。</p>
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
                      onClick={async () => {
                        await adminApi.deleteAccessRule(rule.id);
                        await onReload();
                        onToast("规则已删除");
                      }}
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
      onToast(`HTTP ${draft.statusCode} 错误页已保存`);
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
        : "500 · 服务器错误";

  return (
    <form className="adm-subitem-card" onSubmit={save}>
      <h4 className="tp-card-title">{label}</h4>
      <div className="adm-field-grid adm-field-grid--2">
        <label className="adm-field">
          <span className="adm-label">标题</span>
          <input
            className="adm-input"
            required
            maxLength={100}
            value={draft.title}
            onChange={(event) => setDraft({ ...draft, title: event.target.value })}
          />
        </label>
        <label className="adm-field">
          <span className="adm-label">按钮文字</span>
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
        <span className="adm-label">说明</span>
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
        <span className="adm-label">按钮目标（站内路径）</span>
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
