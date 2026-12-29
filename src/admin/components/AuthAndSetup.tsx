import React, { useState } from "react";
import { adminApi, type AuthStatus } from "../api";
import { MONET_VARIANTS } from "../../shared/monet";
import { createExtendedStarterTemplates } from "../../shared/templates";
import { applyMonetTokensSmoothly } from "../../client/engine/theme";
import type { ExpressiveShape, MonetVariant } from "../../shared/types";
import { sanitizeUrl } from "../../shared/validation";
import { ShapeSelector } from "./Md3Controls";

export function LoginScreen({
  authStatus,
  siteName,
  onSuccess,
}: {
  authStatus: AuthStatus;
  siteName: string;
  onSuccess: () => void;
}) {
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      await adminApi.login(password);
      onSuccess();
    } catch (err) {
      setError(err instanceof Error ? err.message : "验证未通过，请稍后重试");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="adm-auth-shell">
      <form className="adm-card adm-auth-card" onSubmit={handleSubmit}>
        <span className="tp-eyebrow">{siteName} · 管理员验证</span>
        <h1 className="tp-headline-title">
          {authStatus.initialized ? "登录管理后台" : "首次部署身份验证"}
        </h1>
        <p className="tp-card-desc">
          {authStatus.initialized
            ? "请输入你在站点部署配置中设定的管理员登录密码，继续管理网站内容与外观。"
            : "在进入站点初始化向导前，请先验证管理员密码，防止他人抢先配置你的网站。"}
        </p>

        {!authStatus.passwordConfigured ? (
          <div className="adm-notice adm-notice--error">
            当前尚未在托管平台的安全设置中配置管理员登录密码。请先完成部署环境密钥配置后再刷新本页。
          </div>
        ) : null}

        {authStatus.weakSecretBlocked ? (
          <div className="adm-notice adm-notice--error">
            安全提醒：检测到当前管理员密码或会话密钥强度不足（如使用了示例占位口令或长度不足 8 位）。为保护站点安全，请先在托管平台更换为高强度密码后再登录。
          </div>
        ) : null}

        {error ? <div className="adm-notice adm-notice--error">{error}</div> : null}

        <label className="adm-field">
          <span className="adm-label">管理员登录密码</span>
          <input
            type="password"
            className="adm-input"
            autoComplete="current-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="请输入管理员登录密码"
            required
          />
        </label>

        <button type="submit" className="tp-btn tp-btn--filled" disabled={loading}>
          {loading ? "正在验证..." : "验证并进入"}
        </button>
      </form>
    </div>
  );
}

export function SetupWizard({ onComplete }: { onComplete: () => void }) {
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [siteName, setSiteName] = useState("Tonalis Press");
  const [siteTagline, setSiteTagline] = useState("会随壁纸自然变色的现代个人网站");
  const [siteUrl, setSiteUrl] = useState(
    typeof window !== "undefined" ? window.location.origin : "",
  );
  const [logoUrl, setLogoUrl] = useState("");
  const [logoShape, setLogoShape] = useState<ExpressiveShape>("cookie-8");
  const [seedColor, setSeedColor] = useState("#4f639a");
  const [variant, setVariant] = useState<MonetVariant>("expressive");
  const [templateId, setTemplateId] = useState("portal-home");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  const templates = createExtendedStarterTemplates();
  const previewLogoUrl = logoUrl.trim() ? sanitizeUrl(logoUrl.trim(), true) : "";
  const selectedTemplate = templates.find((t) => t.id === templateId) ?? templates[0];
  const selectedVariantLabel = MONET_VARIANTS.find((v) => v.id === variant)?.label ?? variant;

  const previewTheme = (nextSeed: string, nextVariant: MonetVariant) => {
    setSeedColor(nextSeed);
    setVariant(nextVariant);
    applyMonetTokensSmoothly(nextSeed, nextVariant, 0, false);
  };

  const handleFinish = async () => {
    setError("");
    setSubmitting(true);
    try {
      await adminApi.completeSetup({
        siteName,
        siteTagline,
        siteUrl,
        logoUrl,
        logoShape,
        seedColor,
        variant,
        templateId,
      });
      onComplete();
    } catch (err) {
      setError(err instanceof Error ? err.message : "初始化未能完成，请检查配置后重试");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="adm-auth-shell">
      <div className="adm-card adm-auth-card" style={{ maxWidth: 680 }}>
        <div className="adm-row adm-row--between">
          <span className="tp-eyebrow">站点设置向导 · 第 {step} / 3 步</span>
          <span className="tp-chip tp-chip--tertiary">身份已确认</span>
        </div>

        {error ? <div className="adm-notice adm-notice--error">{error}</div> : null}

        {step === 1 ? (
          <>
            <h1 className="tp-headline-title">1. 设置站点信息与主题基础色</h1>
            <div className="adm-field-grid adm-field-grid--2">
              <label className="adm-field">
                <span className="adm-label">站点名称</span>
                <input
                  className="adm-input"
                  value={siteName}
                  onChange={(e) => setSiteName(e.target.value)}
                />
              </label>
              <label className="adm-field">
                <span className="adm-label">网站公开地址</span>
                <input
                  className="adm-input"
                  value={siteUrl}
                  onChange={(e) => setSiteUrl(e.target.value)}
                  placeholder="https://example.com"
                />
              </label>
            </div>
            <label className="adm-field">
              <span className="adm-label">站点副标题与简介</span>
              <input
                className="adm-input"
                value={siteTagline}
                onChange={(e) => setSiteTagline(e.target.value)}
              />
            </label>
            <label className="adm-field">
              <span className="adm-label">品牌标志图片地址（选填）</span>
              <input
                className="adm-input"
                value={logoUrl}
                onChange={(e) => setLogoUrl(e.target.value)}
                placeholder="https://..."
              />
            </label>
            <div className="adm-setup-brand-preview" aria-live="polite">
              {previewLogoUrl ? (
                <img src={previewLogoUrl} alt="" />
              ) : (
                <span className="adm-site-brand-monogram" aria-hidden="true">
                  {Array.from(siteName.trim() || "TP").slice(0, 2).join("").toUpperCase()}
                </span>
              )}
              <strong>{siteName.trim() || "站点名称"}</strong>
              <span>管理后台</span>
            </div>
            <div className="adm-field">
              <span className="adm-label">品牌标志外框造型</span>
              <ShapeSelector value={logoShape} onChange={(v) => setLogoShape(v as ExpressiveShape)} />
            </div>
            <div className="adm-field-grid adm-field-grid--2">
              <label className="adm-field">
                <span className="adm-label">主题基础颜色</span>
                <div className="adm-row">
                  <input
                    type="color"
                    value={seedColor}
                    onChange={(e) => previewTheme(e.target.value, variant)}
                    style={{ width: 48, height: 44, border: 0, background: "transparent" }}
                  />
                  <input
                    className="adm-input tp-mono"
                    value={seedColor}
                    onChange={(e) => {
                      setSeedColor(e.target.value);
                      if (/^#[0-9a-fA-F]{6}$/.test(e.target.value)) {
                        previewTheme(e.target.value, variant);
                      }
                    }}
                  />
                </div>
              </label>
              <label className="adm-field">
                <span className="adm-label">整体配色风格</span>
                <select
                  className="adm-select"
                  value={variant}
                  onChange={(e) => previewTheme(seedColor, e.target.value as MonetVariant)}
                >
                  {MONET_VARIANTS.map((v) => (
                    <option key={v.id} value={v.id}>
                      {v.label} — {v.description}
                    </option>
                  ))}
                </select>
              </label>
            </div>
            <div className="adm-row" style={{ justifyContent: "flex-end" }}>
              <button type="button" className="tp-btn tp-btn--filled" onClick={() => setStep(2)}>
                下一步：挑选首页起手模板 →
              </button>
            </div>
          </>
        ) : null}

        {step === 2 ? (
          <>
            <h1 className="tp-headline-title">2. 挑选适合你的首页模板</h1>
            <p className="tp-card-desc">
              选择最接近你用途的页面结构即可快速开站，所有文案与区块稍后都能自由增删；系统也会自动为你准备一套可编辑的 404 迷路提示页。
            </p>
            <div className="adm-list">
              {templates.map((tpl) => {
                const active = templateId === tpl.id;
                return (
                  <button
                    key={tpl.id}
                    type="button"
                    className="adm-preset-btn"
                    style={
                      active
                        ? {
                            backgroundColor: "var(--md-sys-color-primary-container)",
                            color: "var(--md-sys-color-on-primary-container)",
                            borderColor: "var(--md-sys-color-primary)",
                          }
                        : undefined
                    }
                    onClick={() => setTemplateId(tpl.id)}
                  >
                    <div className="adm-row adm-row--between" style={{ width: "100%" }}>
                      <strong>{tpl.name}</strong>
                      <span className="tp-chip tp-chip--surface">
                        {tpl.category} · 约 {tpl.estimatedMinutes} 分钟上手
                      </span>
                    </div>
                    <span style={{ fontSize: "0.86rem", opacity: 0.85 }}>{tpl.description}</span>
                  </button>
                );
              })}
            </div>
            <div className="adm-row adm-row--between">
              <button type="button" className="tp-btn tp-btn--tonal" onClick={() => setStep(1)}>
                ← 上一步
              </button>
              <button type="button" className="tp-btn tp-btn--filled" onClick={() => setStep(3)}>
                下一步：确认并启用站点 →
              </button>
            </div>
          </>
        ) : null}

        {step === 3 ? (
          <>
            <h1 className="tp-headline-title">3. 确认配置并上线站点</h1>
            <div className="adm-card adm-card--tonal">
              <div><strong>站点名称：</strong>{siteName}</div>
              <div><strong>网站公开地址：</strong>{siteUrl || "（自动使用当前访问域名）"}</div>
              <div><strong>主题基础色与风格：</strong><span className="tp-mono">{seedColor}</span> · {selectedVariantLabel}</div>
              <div><strong>首页模板：</strong>{selectedTemplate?.name}</div>
            </div>
            <p className="tp-card-desc">
              确认完成后，首次设置入口会自动关闭，搜索引擎即可正常收录你的首页，你也可以随时在后台继续修改内容、外观与安全策略。
            </p>
            <div className="adm-row adm-row--between">
              <button type="button" className="tp-btn tp-btn--tonal" onClick={() => setStep(2)}>
                ← 上一步
              </button>
              <button
                type="button"
                className="tp-btn tp-btn--filled"
                disabled={submitting}
                onClick={handleFinish}
              >
                {submitting ? "正在初始化站点..." : "完成设置并进入后台"}
              </button>
            </div>
          </>
        ) : null}
      </div>
    </div>
  );
}
