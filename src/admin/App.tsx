import React, { useCallback, useEffect, useState } from "react";
import { adminApi, type AdminBootstrapData, type AuthStatus } from "./api";
import { DEFAULT_THEME_CONFIG } from "../shared/types";
import { applyMonetTokensSmoothly, getActiveTheme } from "../client/engine/theme";
import { globalScheduler } from "../client/engine/spring";
import { bindHapticTriggers, configureHaptics, triggerHaptic } from "../client/engine/haptics";
import { LoginScreen, SetupWizard } from "./components/AuthAndSetup";
import { ExpressiveLoadingSpinner, MaterialIcon } from "./components/Md3Controls";
import { PagesManager } from "./components/PagesManager";
import { LayoutStudio } from "./components/LayoutStudio";
import { VisualStudio } from "./components/VisualStudio";
import { SecurityAccessStudio } from "./components/SecurityAccessStudio";
import { SeoAndBackupStudio } from "./components/SeoAndBackupStudio";

type AdminTab = "pages" | "layout" | "visual" | "security" | "seo";

export function App() {
  const [authStatus, setAuthStatus] = useState<AuthStatus | null>(null);
  const [data, setData] = useState<AdminBootstrapData | null>(null);
  const [tab, setTab] = useState<AdminTab>("pages");
  const [editPageId, setEditPageId] = useState<string | null>(null);
  const [toast, setToast] = useState("");
  const [themeMode, setThemeMode] = useState<"light" | "dark">(() => getActiveTheme());

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast((curr) => (curr === msg ? "" : curr)), 2400);
  }, []);

  const loadBootstrap = useCallback(async () => {
    const boot = await adminApi.bootstrap();
    setData(boot);
    applyMonetTokensSmoothly(
      boot.settings.theme.seedColor,
      boot.settings.theme.variant,
      boot.settings.theme.contrastLevel,
      true,
    );
    globalScheduler.setMaxFps(boot.settings.theme.maxFps);
    configureHaptics({
      enabled: boot.settings.theme.hapticsEnabled,
      iosEnabled: boot.settings.theme.iosHapticsEnabled,
    });
  }, []);

  const refreshAuth = useCallback(async () => {
    applyMonetTokensSmoothly(
      DEFAULT_THEME_CONFIG.seedColor,
      DEFAULT_THEME_CONFIG.variant,
      DEFAULT_THEME_CONFIG.contrastLevel,
      true,
    );
    const status = await adminApi.getAuthStatus();
    setAuthStatus(status);
    if (status.authenticated && status.initialized) {
      await loadBootstrap();
    }
  }, [loadBootstrap]);

  useEffect(() => {
    return bindHapticTriggers(document);
  }, []);

  useEffect(() => {
    refreshAuth().catch(() => {
      setAuthStatus({
        authenticated: false,
        initialized: false,
        passwordConfigured: false,
        turnstileSiteKey: "",
        r2Enabled: false,
      });
    });
  }, [refreshAuth]);

  const toggleLightDark = () => {
    triggerHaptic("toggle");
    const next: "light" | "dark" = themeMode === "dark" ? "light" : "dark";
    document.documentElement.dataset.theme = next;
    document.documentElement.style.colorScheme = next;
    try {
      const sysDark = window.matchMedia("(prefers-color-scheme: dark)").matches;
      if ((next === "dark") === sysDark) {
        sessionStorage.removeItem("tp_theme_override");
      } else {
        sessionStorage.setItem("tp_theme_override", next);
      }
    } catch {
      // ignore
    }
    setThemeMode(next);
    const t = data?.settings.theme ?? DEFAULT_THEME_CONFIG;
    applyMonetTokensSmoothly(t.seedColor, t.variant, t.contrastLevel, false);
  };

  if (!authStatus) {
    return (
      <div className="adm-auth-shell">
        <ExpressiveLoadingSpinner label="正在连接 Tonalis Press 边缘节点..." />
      </div>
    );
  }

  if (!authStatus.authenticated) {
    return <LoginScreen authStatus={authStatus} onSuccess={() => refreshAuth()} />;
  }

  if (!authStatus.initialized) {
    return <SetupWizard onComplete={() => refreshAuth()} />;
  }

  if (!data) {
    return (
      <div className="adm-auth-shell">
        <ExpressiveLoadingSpinner label="正在加载站点配置与页面数据..." />
      </div>
    );
  }

  const page404 = data.pages.find((p) => p.pageType === "error_404");

  return (
    <div className="adm-app">
      {/* Responsive Navigation Rail (Desktop) / Single-Hand Bottom Bar (Mobile) */}
      <nav className="adm-rail" aria-label="后台导航">
        <div className="adm-rail-brand">
          {data.settings.logoUrl ? (
            <img
              src={data.settings.logoUrl}
              alt=""
              style={{ width: 28, height: 28, borderRadius: 8, objectFit: "cover", flexShrink: 0 }}
            />
          ) : null}
          <strong style={{ fontSize: "1.02rem", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
            {data.settings.siteName}
          </strong>
        </div>

        <button
          type="button"
          className="adm-nav-btn"
          aria-current={tab === "pages" ? "page" : undefined}
          onClick={() => {
            setEditPageId(null);
            setTab("pages");
          }}
        >
          <span className="adm-nav-icon" aria-hidden="true"><MaterialIcon name="layers" size={19} /></span>
          <span>页面</span>
        </button>

        <button
          type="button"
          className="adm-nav-btn"
          aria-current={tab === "layout" ? "page" : undefined}
          onClick={() => setTab("layout")}
        >
          <span className="adm-nav-icon" aria-hidden="true"><MaterialIcon name="layout" size={19} /></span>
          <span>布局</span>
        </button>

        <button
          type="button"
          className="adm-nav-btn"
          aria-current={tab === "visual" ? "page" : undefined}
          onClick={() => setTab("visual")}
        >
          <span className="adm-nav-icon" aria-hidden="true"><MaterialIcon name="palette" size={19} /></span>
          <span>视觉</span>
        </button>

        <button
          type="button"
          className="adm-nav-btn"
          aria-current={tab === "security" ? "page" : undefined}
          onClick={() => setTab("security")}
        >
          <span className="adm-nav-icon" aria-hidden="true"><MaterialIcon name="shield" size={19} /></span>
          <span>风控</span>
        </button>

        <button
          type="button"
          className="adm-nav-btn"
          aria-current={tab === "seo" ? "page" : undefined}
          onClick={() => setTab("seo")}
        >
          <span className="adm-nav-icon" aria-hidden="true"><MaterialIcon name="settings" size={19} /></span>
          <span>设置</span>
        </button>

        <div className="adm-rail-footer">
          <a
            className="adm-icon-chip-btn"
            href="/"
            target="_blank"
            rel="noopener noreferrer"
            style={{ textDecoration: "none" }}
          >
            <MaterialIcon name="open_in_new" size={16} />
            <span>访问前台</span>
          </a>
          <button type="button" className="adm-icon-chip-btn" onClick={toggleLightDark}>
            <MaterialIcon name={themeMode === "dark" ? "sun" : "moon"} size={16} />
            <span>{themeMode === "dark" ? "切换浅色" : "切换深色"}</span>
          </button>
          <a
            className="adm-icon-chip-btn"
            href="/design-preview"
            target="_blank"
            rel="noopener noreferrer"
            style={{ textDecoration: "none" }}
          >
            <MaterialIcon name="sparkles" size={16} />
            <span>组件博物馆</span>
          </a>
          <button
            type="button"
            className="adm-icon-chip-btn adm-icon-chip-btn--danger"
            onClick={async () => {
              await adminApi.logout();
              await refreshAuth();
            }}
          >
            退出登录
          </button>
        </div>
      </nav>

      <main className="adm-content">
        {tab === "pages" ? (
          <PagesManager
            pages={data.pages}
            taxonomies={data.taxonomies}
            starterTemplates={data.starterTemplates}
            r2Enabled={data.r2Enabled}
            initialEditId={editPageId}
            onReload={loadBootstrap}
            onToast={showToast}
          />
        ) : null}

        {tab === "layout" ? (
          <LayoutStudio
            settings={data.settings}
            onSaved={(next) => setData((prev) => (prev ? { ...prev, settings: next } : prev))}
            onToast={showToast}
          />
        ) : null}

        {tab === "visual" ? (
          <VisualStudio
            settings={data.settings}
            onSaved={(next) => setData((prev) => (prev ? { ...prev, settings: next } : prev))}
            onToast={showToast}
          />
        ) : null}

        {tab === "security" ? (
          <SecurityAccessStudio
            accessRules={data.accessRules}
            errorPages={data.errorPages}
            page404={page404}
            onEdit404={() => {
              if (page404) {
                setEditPageId(page404.id);
                setTab("pages");
              }
            }}
            onReload={loadBootstrap}
            onToast={showToast}
          />
        ) : null}

        {tab === "seo" ? (
          <SeoAndBackupStudio
            settings={data.settings}
            taxonomies={data.taxonomies}
            redirects={data.redirects}
            verificationFiles={data.verificationFiles}
            onSettingsSaved={(next) => setData((prev) => (prev ? { ...prev, settings: next } : prev))}
            onReload={loadBootstrap}
            onToast={showToast}
          />
        ) : null}
      </main>

      {toast ? (
        <div className="tp-toast" data-visible="true" role="status">
          {toast}
        </div>
      ) : null}
    </div>
  );
}
