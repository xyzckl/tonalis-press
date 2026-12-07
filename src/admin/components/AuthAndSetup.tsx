import React, { useState } from "react";
import { adminApi, type AuthStatus } from "../api";
import { MONET_VARIANTS } from "../../shared/monet";
import { createStarterTemplates } from "../../shared/templates";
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
      setError(err instanceof Error ? err.message : "登录失败");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="adm-auth-shell">
      <form className="adm-card adm-auth-card" onSubmit={handleSubmit}>
        <span className="tp-eyebrow">{siteName.toUpperCase()} · ADMIN AUTH</span>
        <h1 className="tp-headline-title">
          {authStatus.initialized ? "管理员登录" : "首次部署鉴权"}
        </h1>
        <p className="tp-card-desc">
          {authStatus.initialized
            ? "请输入 Cloudflare Workers 环境变量 ADMIN_PASSWORD 登录管理后台。"
            : "在进入首次部署引导前，必须先通过 ADMIN_PASSWORD 鉴权，防止公网扫描器抢先初始化。"}
        </p>

        {!authStatus.passwordConfigured ? (
          <div className="adm-notice adm-notice--error">
            未检测到 <code>ADMIN_PASSWORD</code> 环境变量。本地开发请复制{" "}
            <code>.dev.vars.example</code> 为 <code>.dev.vars</code> 并填入自定义强密码；线上请在 Cloudflare Workers Secrets 中配置。
          </div>
        ) : null}

        {authStatus.weakSecretBlocked ? (
          <div className="adm-notice adm-notice--error">
            安全拦截：当前配置的 <code>ADMIN_PASSWORD</code> 或 <code>SESSION_SECRET</code> 属于弱口令/占位符或长度不足 8 位，请立即在 Cloudflare 控制台更换为高强度密钥后再登录。
          </div>
        ) : null}

        {error ? <div className="adm-notice adm-notice--error">{error}</div> : null}

        <label className="adm-field">
          <span className="adm-label">管理员密码</span>
          <input
            type="password"
            className="adm-input"
            autoComplete="current-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="输入 ADMIN_PASSWORD"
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
  const [siteTagline, setSiteTagline] = useState("Material Design 3 Expressive 动态门户");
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

  const templates = createStarterTemplates();
  const previewLogoUrl = logoUrl.trim() ? sanitizeUrl(logoUrl.trim(), true) : "";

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
      setError(err instanceof Error ? err.message : "初始化失败");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="adm-auth-shell">
      <div className="adm-card adm-auth-card" style={{ maxWidth: 660 }}>
        <div className="adm-row adm-row--between">
          <span className="tp-eyebrow">SETUP WIZARD · 第 {step} / 3 步</span>
          <span className="tp-chip tp-chip--tertiary">已鉴权</span>
        </div>

        {error ? <div className="adm-notice adm-notice--error">{error}</div> : null}

        {step === 1 ? (
          <>
            <h1 className="tp-headline-title">① 站点身份与动态取色基础风格</h1>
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
                <span className="adm-label">主域名</span>
                <input
                  className="adm-input"
                  value={siteUrl}
                  onChange={(e) => setSiteUrl(e.target.value)}
                  placeholder="https://example.com"
                />
              </label>
            </div>
            <label className="adm-field">
              <span className="adm-label">站点标语 / 默认简介</span>
              <input
                className="adm-input"
                value={siteTagline}
                onChange={(e) => setSiteTagline(e.target.value)}
              />
            </label>
            <label className="adm-field">
              <span className="adm-label">Logo 图片 URL</span>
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
              <span className="adm-label">Logo 钝角多边形外框</span>
              <ShapeSelector value={logoShape} onChange={(v) => setLogoShape(v as ExpressiveShape)} />
            </div>
            <div className="adm-field-grid adm-field-grid--2">
              <label className="adm-field">
                <span className="adm-label">初始种子色</span>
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
                <span className="adm-label">官方 Monet 衍生算法</span>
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
                下一步：选择起手首页模板 →
              </button>
            </div>
          </>
        ) : null}

        {step === 2 ? (
          <>
            <h1 className="tp-headline-title">② 选择起手模板创建首页</h1>
            <p className="tp-card-desc">
              初始化同时会自动生成一套完全可编辑的自定义 MD3 404 错误页面。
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
                    <strong>{tpl.name}</strong>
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
                下一步：确认并上线 →
              </button>
            </div>
          </>
        ) : null}

        {step === 3 ? (
          <>
            <h1 className="tp-headline-title">③ 确认配置并上线</h1>
            <div className="adm-card adm-card--tonal">
              <div><strong>站名：</strong>{siteName}</div>
              <div><strong>主域名：</strong>{siteUrl || "（自动匹配当前访问域名）"}</div>
              <div><strong>种子色 / 算法：</strong><span className="tp-mono">{seedColor}</span> · {variant}</div>
              <div><strong>起手模板：</strong>{templates.find((t) => t.id === templateId)?.name}</div>
            </div>
            <p className="tp-card-desc">
              完成后将永久关闭首次引导入口，解除首页 <code>noindex</code>，并生成首页与自定义 404 页面。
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
                {submitting ? "正在上线..." : "完成初始化并进入后台"}
              </button>
            </div>
          </>
        ) : null}
      </div>
    </div>
  );
}
