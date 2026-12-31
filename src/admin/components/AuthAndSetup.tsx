import React, { useState } from "react";
import { adminApi, type AuthStatus } from "../api";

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

export { SetupWizard } from "./SetupWizard";
