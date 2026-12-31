import React, { Suspense, lazy, useCallback, useEffect, useRef, useState } from "react";
import { adminApi, type AdminBootstrapData, type AuthStatus } from "./api";
import {
  DEFAULT_SITE_SETTINGS,
  DEFAULT_THEME_CONFIG,
  type SiteSettings,
  type ThemeConfig,
} from "../shared/types";
import { generateExtendedMd3Tokens } from "../shared/color";
import { getShapePath } from "../shared/shapes";
import {
  applyMonetTokensSmoothly,
  getActiveTheme,
  hasExtractedWallpaperSeed,
  hydrateWallpaperMonet,
} from "../client/engine/theme";
import { mountExpressiveLoaders } from "../client/engine/morph";
import { PRELOADER_TIMEOUT_MS, runStylizedPortalReveal } from "../client/engine/preloader";
import { globalScheduler } from "../client/engine/spring";
import { bindHapticTriggers, configureHaptics, triggerHaptic } from "../client/engine/haptics";
import { sanitizeUrl } from "../shared/validation";
import { LoginScreen } from "./components/AuthAndSetup";
import { ExpressiveLoadingSpinner, MaterialIcon } from "./components/Md3Controls";
import { AdminSnackbarHost, useSnackbarQueue } from "./ui/SnackbarQueue";

const SetupWizard = lazy(() =>
  import("./components/SetupWizard").then((m) => ({ default: m.SetupWizard })),
);
const SiteLaunchAuditDrawer = lazy(() =>
  import("./ui/SiteLaunchAuditDrawer").then((m) => ({ default: m.SiteLaunchAuditDrawer })),
);

const DashboardOverview = lazy(() =>
  import("./components/DashboardOverview").then((m) => ({ default: m.DashboardOverview })),
);
const PagesManager = lazy(() =>
  import("./components/PagesManager").then((m) => ({ default: m.PagesManager })),
);
const LayoutStudio = lazy(() =>
  import("./components/LayoutStudio").then((m) => ({ default: m.LayoutStudio })),
);
const VisualStudio = lazy(() =>
  import("./components/VisualStudio").then((m) => ({ default: m.VisualStudio })),
);
const SecurityAccessStudio = lazy(() =>
  import("./components/SecurityAccessStudio").then((m) => ({ default: m.SecurityAccessStudio })),
);
const SeoAndBackupStudio = lazy(() =>
  import("./components/SeoAndBackupStudio").then((m) => ({ default: m.SeoAndBackupStudio })),
);
const MediaLibraryModal = lazy(() =>
  import("./components/MediaLibraryModal").then((m) => ({ default: m.MediaLibraryModal })),
);

type AdminTab = "dashboard" | "pages" | "layout" | "visual" | "security" | "seo";

type AdminPageSettings = Pick<SiteSettings, "siteName" | "logoUrl" | "theme" | "updatedAt">;

function readAdminPageSettings(): AdminPageSettings {
  const fallback: AdminPageSettings = {
    siteName: DEFAULT_SITE_SETTINGS.siteName,
    logoUrl: DEFAULT_SITE_SETTINGS.logoUrl,
    theme: { ...DEFAULT_THEME_CONFIG },
    updatedAt: DEFAULT_SITE_SETTINGS.updatedAt,
  };
  if (typeof document === "undefined") return fallback;

  const meta = document.querySelector<HTMLMetaElement>('meta[name="tp-admin-settings"]');
  if (!meta?.content) return fallback;

  try {
    const parsed = JSON.parse(meta.content) as Partial<AdminPageSettings>;
    const theme =
      parsed.theme && typeof parsed.theme === "object"
        ? { ...DEFAULT_THEME_CONFIG, ...parsed.theme }
        : fallback.theme;
    return {
      siteName: typeof parsed.siteName === "string" ? parsed.siteName : fallback.siteName,
      logoUrl: typeof parsed.logoUrl === "string" ? parsed.logoUrl : fallback.logoUrl,
      theme,
      updatedAt: typeof parsed.updatedAt === "string" ? parsed.updatedAt : fallback.updatedAt,
    };
  } catch {
    return fallback;
  }
}

const INITIAL_ADMIN_PAGE_SETTINGS = readAdminPageSettings();

function syncAdminDocumentBrand(settings: AdminPageSettings): void {
  if (typeof document === "undefined") return;
  document.title = `${settings.siteName || DEFAULT_SITE_SETTINGS.siteName} · 管理后台`;

  const meta = document.querySelector<HTMLMetaElement>('meta[name="tp-admin-settings"]');
  if (meta) meta.content = JSON.stringify(settings);

  let favicon = document.querySelector<HTMLLinkElement>('link[rel="icon"]');
  if (!favicon) {
    favicon = document.createElement("link");
    favicon.rel = "icon";
    document.head.appendChild(favicon);
  }

  const logoUrl = settings.logoUrl ? sanitizeUrl(settings.logoUrl, true) : "";
  if (logoUrl) {
    favicon.removeAttribute("type");
    favicon.href = logoUrl;
  } else {
    favicon.type = "image/svg+xml";
    favicon.href = `/favicon.svg?v=${encodeURIComponent(settings.updatedAt || settings.siteName)}`;
  }
}

function AdminWallpaperLayer({
  theme,
  onReady,
}: {
  theme: ThemeConfig;
  onReady?: () => void;
}) {
  const wallpaperUrl = theme.wallpaperUrl ? sanitizeUrl(theme.wallpaperUrl.trim(), true) : "";
  const hasWallpaper = theme.wallpaperMode !== "solid" && Boolean(wallpaperUrl);
  const isRandom = theme.wallpaperMode === "random_api";
  const isLocal = wallpaperUrl.startsWith("/");

  const themeRef = useRef(theme);
  themeRef.current = theme;

  useEffect(() => {
    let done = false;
    const finish = () => {
      if (done) return;
      done = true;
      onReady?.();
    };
    const timer = window.setTimeout(finish, PRELOADER_TIMEOUT_MS);
    const cleanup = hydrateWallpaperMonet(themeRef.current, {
      onSettled: finish,
      immediateMonet: true,
    });
    return () => {
      window.clearTimeout(timer);
      if (typeof cleanup === "function") cleanup();
    };
  }, [
    theme.wallpaperMode,
    theme.wallpaperUrl,
    theme.dynamicExtractEnabled,
    theme.randomWallpaperPersistence,
  ]);

  return (
    <div className="tp-wallpaper-layer" aria-hidden="true">
      <div className="tp-wallpaper-ambient" />
      {hasWallpaper ? (
        <img
          key={`${theme.wallpaperMode}:${wallpaperUrl}`}
          id="tp-wallpaper-img"
          className="tp-wallpaper-img"
          src={isRandom ? undefined : isLocal ? wallpaperUrl : "/api/wallpaper"}
          data-wallpaper-mode={theme.wallpaperMode}
          data-proxy-src={isLocal ? wallpaperUrl : "/api/wallpaper"}
          data-direct-src={wallpaperUrl}
          alt=""
          decoding="async"
          fetchPriority="high"
        />
      ) : null}
    </div>
  );
}

function AdminPortalPreloader({
  brandName,
  ready,
  hasWallpaper,
}: {
  brandName: string;
  ready: boolean;
  hasWallpaper: boolean;
}) {
  const preloaderRef = useRef<HTMLDivElement | null>(null);
  const [dismissed, setDismissed] = useState(false);
  const [timedOut, setTimedOut] = useState(false);
  const [statusLabel, setStatusLabel] = useState(() => `正在加载 ${brandName}...`);
  const initialPath = getShapePath("soft-burst");
  const outerShellPath = getShapePath("cookie-12");

  useEffect(() => {
    if (ready || dismissed) return;
    setStatusLabel(`正在加载 ${brandName}...`);
    const slowTimer = window.setTimeout(() => {
      setStatusLabel(hasWallpaper ? "正在加载背景壁纸与动态取色..." : `正在准备 ${brandName}...`);
    }, 3500);
    const verySlowTimer = window.setTimeout(() => {
      setStatusLabel(
        hasWallpaper
          ? "外部壁纸响应较慢，继续等待取色完成（最多 20 秒）..."
          : "网络较慢，正在继续加载后台数据（最多 20 秒）...",
      );
    }, 10000);
    const timeoutTimer = window.setTimeout(() => {
      console.warn("[Tonalis Press] 管理后台预加载等待超时（20秒），已自动进入页面。");
      setTimedOut(true);
    }, PRELOADER_TIMEOUT_MS);
    return () => {
      window.clearTimeout(slowTimer);
      window.clearTimeout(verySlowTimer);
      window.clearTimeout(timeoutTimer);
    };
  }, [ready, dismissed, brandName, hasWallpaper]);

  useEffect(() => {
    const el = preloaderRef.current;
    if (!el || dismissed) return;
    const cleanups = mountExpressiveLoaders(el as unknown as ParentNode);
    return () => cleanups.forEach((fn) => fn());
  }, [dismissed]);

  const effectiveReady = ready || timedOut;

  useEffect(() => {
    if (!effectiveReady || dismissed) return;
    const el = preloaderRef.current;
    if (!el) return;
    const startedAt = typeof window.__tpBootAt === "number" ? window.__tpBootAt : performance.now();
    const waitMs = Math.max(0, 850 - (performance.now() - startedAt));
    const timer = window.setTimeout(() => {
      const shell = document.querySelector<HTMLElement>(".adm-app, .adm-auth-shell");
      runStylizedPortalReveal(el, shell, () => {
        document.documentElement.dataset.adminReady = "true";
        window.setTimeout(() => setDismissed(true), 960);
      });
    }, waitMs);
    return () => window.clearTimeout(timer);
  }, [effectiveReady, dismissed]);

  if (dismissed) return null;

  return (
    <div
      ref={preloaderRef}
      id="tp-admin-portal-preloader"
      className="tp-page-preloader"
      role="status"
      aria-live="polite"
      aria-busy={!effectiveReady}
      aria-label="管理后台加载中"
    >
      <svg
        className="tp-preloader-portal-svg"
        data-preloader-svg
        viewBox="0 0 1000 1000"
        preserveAspectRatio="none"
        aria-hidden="true"
        focusable="false"
      >
        <defs>
          <linearGradient id="tp-preloader-bg-grad" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" className="tp-grad-bg-a" />
            <stop offset="100%" className="tp-grad-bg-b" />
          </linearGradient>
          <radialGradient id="tp-preloader-ambient-grad" cx="50%" cy="50%" r="58%">
            <stop offset="0%" className="tp-grad-ring-a" stopOpacity="0.55" />
            <stop offset="55%" className="tp-grad-ring-b" stopOpacity="0.22" />
            <stop offset="100%" className="tp-grad-bg-b" stopOpacity="0" />
          </radialGradient>
          <linearGradient id="tp-preloader-ring-grad" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" className="tp-grad-ring-a" />
            <stop offset="100%" className="tp-grad-ring-b" />
          </linearGradient>
          <linearGradient id="tp-preloader-halo-grad" x1="100%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" className="tp-grad-halo-a" />
            <stop offset="100%" className="tp-grad-halo-b" />
          </linearGradient>
          <path id="tp-admin-pl-inner-shape" className="tp-preloader-cutout-path" vectorEffect="non-scaling-stroke" d={initialPath} />
          <path id="tp-admin-pl-outer-shape" className="tp-preloader-outer-path" d={outerShellPath} />
          <mask id="tp-admin-aperture-mask" maskUnits="userSpaceOnUse" maskContentUnits="userSpaceOnUse" x="0" y="0" width="1000" height="1000">
            <rect data-preloader-fullrect x="0" y="0" width="1000" height="1000" fill="white" />
            <g data-preloader-cutout transform="translate(500 500) scale(0) translate(-50 -50)">
              <use href="#tp-admin-pl-inner-shape" fill="black" />
            </g>
          </mask>
          <mask id="tp-admin-ring-mask" maskUnits="userSpaceOnUse" maskContentUnits="userSpaceOnUse" x="0" y="0" width="1000" height="1000">
            <rect data-preloader-fullrect x="0" y="0" width="1000" height="1000" fill="black" />
            <g data-preloader-shell-outer-mask transform="translate(500 500) scale(0) translate(-50 -50)">
              <use href="#tp-admin-pl-outer-shape" fill="white" />
            </g>
            <g data-preloader-ring-hole-mask transform="translate(500 500) scale(0) translate(-50 -50)">
              <use href="#tp-admin-pl-inner-shape" fill="black" />
            </g>
          </mask>
          <mask id="tp-admin-halo-mask" maskUnits="userSpaceOnUse" maskContentUnits="userSpaceOnUse" x="0" y="0" width="1000" height="1000">
            <rect data-preloader-fullrect x="0" y="0" width="1000" height="1000" fill="black" />
            <g data-preloader-halo-outer-mask transform="translate(500 500) scale(0) translate(-50 -50)">
              <use href="#tp-admin-pl-outer-shape" fill="white" />
            </g>
            <g data-preloader-halo-hole-mask transform="translate(500 500) scale(0) translate(-50 -50)">
              <use href="#tp-admin-pl-outer-shape" fill="black" />
            </g>
          </mask>
        </defs>
        <g mask="url(#tp-admin-aperture-mask)">
          <rect data-preloader-fullrect x="0" y="0" width="1000" height="1000" className="tp-preloader-curtain-rect" />
          <rect data-preloader-fullrect x="0" y="0" width="1000" height="1000" className="tp-preloader-curtain-glow" />
        </g>
        <rect data-preloader-fullrect x="0" y="0" width="1000" height="1000" className="tp-preloader-shell-outer" data-preloader-shell-outer mask="url(#tp-admin-halo-mask)" />
        <rect data-preloader-fullrect x="0" y="0" width="1000" height="1000" className="tp-preloader-shell-main" data-preloader-shell-main mask="url(#tp-admin-ring-mask)" />
        <g data-preloader-rim transform="translate(500 500) scale(0) translate(-50 -50)">
          <use href="#tp-admin-pl-inner-shape" className="tp-preloader-rim-path" vectorEffect="non-scaling-stroke" />
        </g>
      </svg>
      <div className="tp-preloader-aura" data-preloader-aura aria-hidden="true" />
      <div className="tp-preloader-container" data-preloader-container>
        <div className="tp-expressive-loader" data-expressive-loader>
          <svg className="tp-loader-svg" viewBox="0 0 100 100" aria-hidden="true" focusable="false">
            <path className="tp-loader-path" d={initialPath} />
          </svg>
        </div>
      </div>
      <p className="tp-page-preloader-label" data-preloader-label>
        {statusLabel}
      </p>
    </div>
  );
}

function AdminShell({
  settings,
  authenticatedLayout = false,
  shellReady = true,
  onWallpaperReady,
  mobileHeaderActions,
  children,
}: {
  settings: AdminPageSettings;
  authenticatedLayout?: boolean;
  shellReady?: boolean;
  onWallpaperReady?: () => void;
  mobileHeaderActions?: React.ReactNode;
  children: React.ReactNode;
}) {
  const safeLogo = settings.logoUrl ? sanitizeUrl(settings.logoUrl, true) : "";
  const brandName = settings.siteName || DEFAULT_SITE_SETTINGS.siteName;
  const initials = Array.from(brandName).slice(0, 2).join("").toUpperCase();
  const hasWallpaper =
    settings.theme.wallpaperMode !== "solid" &&
    Boolean(settings.theme.wallpaperUrl ? sanitizeUrl(settings.theme.wallpaperUrl.trim(), true) : "");

  return (
    <div className="adm-root-shell">
      <AdminWallpaperLayer theme={settings.theme} onReady={onWallpaperReady} />
      <AdminPortalPreloader brandName={brandName} ready={shellReady} hasWallpaper={hasWallpaper} />
      <header
        className={`adm-site-brand ${authenticatedLayout ? "adm-site-brand--mobile" : "adm-site-brand--auth"}`}
      >
        <div className="adm-site-brand-id">
          {safeLogo ? (
            <img src={safeLogo} alt="" />
          ) : (
            <span className="adm-site-brand-monogram" aria-hidden="true">{initials || "TP"}</span>
          )}
          <strong>{brandName}</strong>
          {!authenticatedLayout ? <span className="adm-site-brand-context">管理后台</span> : null}
        </div>
        {authenticatedLayout && mobileHeaderActions ? (
          <div className="adm-mobile-header-actions">{mobileHeaderActions}</div>
        ) : null}
      </header>
      {children}
    </div>
  );
}

export function App() {
  const [authStatus, setAuthStatus] = useState<AuthStatus | null>(null);
  const [data, setData] = useState<AdminBootstrapData | null>(null);
  const [tab, setTab] = useState<AdminTab>("dashboard");
  const [editPageId, setEditPageId] = useState<string | null>(null);
  const snackbars = useSnackbarQueue();
  const [launchAuditOpen, setLaunchAuditOpen] = useState(false);
  const [themeMode, setThemeMode] = useState<"light" | "dark">(() => getActiveTheme());
  const [adminPageSettings, setAdminPageSettings] = useState(INITIAL_ADMIN_PAGE_SETTINGS);
  const [wallpaperReady, setWallpaperReady] = useState(() => {
    const t = INITIAL_ADMIN_PAGE_SETTINGS.theme;
    return t.wallpaperMode === "solid" || !t.wallpaperUrl?.trim();
  });
  const [mediaOpen, setMediaOpen] = useState(false);
  const [mediaSelectCb, setMediaSelectCb] = useState<((url: string) => void) | undefined>(undefined);

  const openMediaPicker = useCallback((onSelect?: (url: string) => void) => {
    setMediaSelectCb(() => onSelect);
    setMediaOpen(true);
  }, []);

  const enqueueSnackbar = snackbars.enqueue;
  const showToast = useCallback(
    (msg: string) => {
      const tone = /失败|错误|拦截|无效|无法|风险/.test(msg)
        ? "error"
        : /注意|警告|建议/.test(msg)
          ? "warning"
          : /已|成功|完成|生效|恢复/.test(msg)
            ? "success"
            : "info";
      enqueueSnackbar({ message: msg, tone });
    },
    [enqueueSnackbar],
  );

  const loadBootstrap = useCallback(async () => {
    const boot = await adminApi.bootstrap();
    setData(boot);
    const pageSettings: AdminPageSettings = {
      siteName: boot.settings.siteName,
      logoUrl: boot.settings.logoUrl,
      theme: boot.settings.theme,
      updatedAt: boot.settings.updatedAt,
    };
    setAdminPageSettings((prev) => {
      const prevKey = `${prev.theme.wallpaperMode}:${prev.theme.wallpaperUrl.trim()}`;
      const nextKey = `${boot.settings.theme.wallpaperMode}:${boot.settings.theme.wallpaperUrl.trim()}`;
      const nextHasWallpaper =
        boot.settings.theme.wallpaperMode !== "solid" && Boolean(boot.settings.theme.wallpaperUrl.trim());
      if (nextKey !== prevKey && nextHasWallpaper) {
        setWallpaperReady(false);
      }
      return pageSettings;
    });
    syncAdminDocumentBrand(pageSettings);
    const shouldPreserveDynamicSeed =
      boot.settings.theme.wallpaperMode !== "solid" &&
      Boolean(boot.settings.theme.wallpaperUrl.trim()) &&
      boot.settings.theme.dynamicExtractEnabled !== false &&
      hasExtractedWallpaperSeed();
    if (!shouldPreserveDynamicSeed) {
      applyMonetTokensSmoothly(
        boot.settings.theme.seedColor,
        boot.settings.theme.variant,
        boot.settings.theme.contrastLevel,
        true,
      );
    }
    globalScheduler.setMaxFps(boot.settings.theme.maxFps);
    configureHaptics({
      enabled: boot.settings.theme.hapticsEnabled,
      iosEnabled: boot.settings.theme.iosHapticsEnabled,
    });
  }, []);

  const handleSettingsSaved = useCallback((settings: SiteSettings) => {
    setData((prev) => (prev ? { ...prev, settings } : prev));
    const pageSettings: AdminPageSettings = {
      siteName: settings.siteName,
      logoUrl: settings.logoUrl,
      theme: settings.theme,
      updatedAt: settings.updatedAt,
    };
    setAdminPageSettings(pageSettings);
    syncAdminDocumentBrand(pageSettings);
    applyMonetTokensSmoothly(
      settings.theme.seedColor,
      settings.theme.variant,
      settings.theme.contrastLevel,
      false,
    );
    globalScheduler.setMaxFps(settings.theme.maxFps);
    configureHaptics({
      enabled: settings.theme.hapticsEnabled,
      iosEnabled: settings.theme.iosHapticsEnabled,
    });
  }, []);

  const refreshAuth = useCallback(async () => {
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
    const t = INITIAL_ADMIN_PAGE_SETTINGS.theme;
    const expectsDynamicWallpaper =
      t.wallpaperMode !== "solid" && Boolean(t.wallpaperUrl?.trim()) && t.dynamicExtractEnabled !== false;
    if (!expectsDynamicWallpaper || !hasExtractedWallpaperSeed()) {
      applyMonetTokensSmoothly(t.seedColor, t.variant, t.contrastLevel, true);
    }
    globalScheduler.setMaxFps(t.maxFps);
    configureHaptics({
      enabled: t.hapticsEnabled,
      iosEnabled: t.iosHapticsEnabled,
    });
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
    const t = data?.settings.theme ?? adminPageSettings.theme;
    // Capture live computed tokens BEFORE flipping data-theme for zero-flash crossfade
    const keys = Object.keys(generateExtendedMd3Tokens(t.seedColor, t.variant, next === "dark", t.contrastLevel));
    const computed = getComputedStyle(document.documentElement);
    const beforeTokens: Record<string, string> = {};
    for (const k of keys) {
      const val = computed.getPropertyValue(k).trim();
      if (val) {
        beforeTokens[k] = val;
        document.documentElement.style.setProperty(k, val);
      }
    }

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
    applyMonetTokensSmoothly(t.seedColor, t.variant, t.contrastLevel, false, beforeTokens);
  };

  const handleWallpaperReady = useCallback(() => {
    setWallpaperReady(true);
  }, []);

  if (!authStatus) {
    return (
      <AdminShell settings={adminPageSettings} shellReady={false} onWallpaperReady={handleWallpaperReady}>
        <div className="adm-auth-shell" />
      </AdminShell>
    );
  }

  if (!authStatus.authenticated) {
    return (
      <AdminShell settings={adminPageSettings} shellReady={wallpaperReady} onWallpaperReady={handleWallpaperReady}>
        <LoginScreen
          authStatus={authStatus}
          siteName={adminPageSettings.siteName}
          onSuccess={() => refreshAuth()}
        />
      </AdminShell>
    );
  }

  if (!authStatus.initialized) {
    return (
      <AdminShell settings={adminPageSettings} shellReady={wallpaperReady} onWallpaperReady={handleWallpaperReady}>
        <Suspense fallback={<ExpressiveLoadingSpinner label="正在加载站点设置向导..." />}>
          <SetupWizard onComplete={() => refreshAuth()} />
        </Suspense>
      </AdminShell>
    );
  }

  if (!data) {
    return (
      <AdminShell settings={adminPageSettings} shellReady={false} onWallpaperReady={handleWallpaperReady}>
        <div className="adm-auth-shell" />
      </AdminShell>
    );
  }

  const page404 = data.pages.find((p) => p.pageType === "error_404");

  const updatePreviewVisibility = async (isPublic: boolean) => {
    const response = await adminApi.saveSettings({ designPreviewPublic: isPublic });
    handleSettingsSaved(response.settings);
  };

  const handleLogout = async () => {
    await adminApi.logout();
    await refreshAuth();
  };

  return (
    <AdminShell
      settings={adminPageSettings}
      authenticatedLayout
      shellReady={wallpaperReady}
      onWallpaperReady={handleWallpaperReady}
      mobileHeaderActions={
        <>
          <button
            type="button"
            className="adm-mobile-util-btn"
            aria-label="上线体检"
            title="上线体检"
            onClick={() => setLaunchAuditOpen(true)}
          >
            <MaterialIcon name="check_circle" size={18} />
          </button>
          <button
            type="button"
            className="adm-mobile-util-btn"
            aria-label="媒体库"
            title="媒体库"
            onClick={() => openMediaPicker()}
          >
            <MaterialIcon name="folder" size={18} />
          </button>
          <button
            type="button"
            className="adm-mobile-util-btn"
            aria-label={themeMode === "dark" ? "切换浅色" : "切换深色"}
            title={themeMode === "dark" ? "切换浅色" : "切换深色"}
            onClick={toggleLightDark}
          >
            <MaterialIcon name={themeMode === "dark" ? "sun" : "moon"} size={18} />
          </button>
          <a
            className="adm-mobile-util-btn"
            href="/"
            target="_blank"
            rel="noopener noreferrer"
            aria-label="访问前台"
            title="访问前台"
          >
            <MaterialIcon name="open_in_new" size={18} />
          </a>
          <button
            type="button"
            className="adm-mobile-util-btn adm-mobile-util-btn--danger"
            aria-label="退出登录"
            title="退出登录"
            onClick={handleLogout}
          >
            <MaterialIcon name="close" size={18} />
          </button>
        </>
      }
    >
      <div className="adm-app">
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
            aria-current={tab === "dashboard" ? "page" : undefined}
            onClick={() => setTab("dashboard")}
          >
            <span className="adm-nav-icon" aria-hidden="true"><MaterialIcon name="dashboard" size={19} /></span>
            <span>总览</span>
          </button>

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
            <span>外观</span>
          </button>

          <button
            type="button"
            className="adm-nav-btn"
            aria-current={tab === "security" ? "page" : undefined}
            onClick={() => setTab("security")}
          >
            <span className="adm-nav-icon" aria-hidden="true"><MaterialIcon name="shield" size={19} /></span>
            <span>安全</span>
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
            <button
              type="button"
              className="adm-icon-chip-btn"
              onClick={() => setLaunchAuditOpen(true)}
            >
              <MaterialIcon name="check_circle" size={16} />
              <span>上线体检</span>
            </button>
            <button
              type="button"
              className="adm-icon-chip-btn"
              onClick={() => openMediaPicker()}
            >
              <MaterialIcon name="folder" size={16} />
              <span>媒体库</span>
            </button>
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
              href="/design-preview?preview=1"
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
              onClick={handleLogout}
            >
              退出登录
            </button>
          </div>
        </nav>

        <main className="adm-content">
          <Suspense fallback={<ExpressiveLoadingSpinner label="正在加载工作台模块..." />}>
            {tab === "dashboard" ? (
              <DashboardOverview
                data={data}
                onOpenPage={(id) => {
                  setEditPageId(id);
                  setTab("pages");
                }}
                onNavigateTab={(nextTab) => setTab(nextTab)}
                onOpenMedia={() => openMediaPicker()}
                onOpenLaunchAudit={() => setLaunchAuditOpen(true)}
              />
            ) : null}

            {tab === "pages" ? (
              <PagesManager
                pages={data.pages}
                taxonomies={data.taxonomies}
                navItems={data.settings.navItems}
                starterTemplates={data.starterTemplates}
                r2Enabled={data.r2Enabled}
                siteUrl={data.settings.siteUrl}
                siteName={data.settings.siteName}
                designPreviewPublic={data.settings.designPreviewPublic}
                onPreviewVisibilityChange={updatePreviewVisibility}
                initialEditId={editPageId}
                onOpenMediaPicker={openMediaPicker}
                onReload={loadBootstrap}
                onToast={showToast}
              />
            ) : null}

            {tab === "layout" ? (
              <LayoutStudio
                settings={data.settings}
                onSaved={handleSettingsSaved}
                onToast={showToast}
              />
            ) : null}

            {tab === "visual" ? (
              <VisualStudio
                settings={data.settings}
                onSaved={handleSettingsSaved}
                onOpenMediaPicker={openMediaPicker}
                onToast={showToast}
              />
            ) : null}

            {tab === "security" ? (
              <SecurityAccessStudio
                siteName={data.settings.siteName}
                accessRules={data.accessRules}
                errorPages={data.errorPages}
                page404={page404}
                mediaCount={data.media?.length ?? 0}
                r2Enabled={data.r2Enabled}
                onEdit404={() => {
                  if (page404) {
                    setEditPageId(page404.id);
                    setTab("pages");
                  }
                }}
                onOpenPage={(id) => {
                  setEditPageId(id);
                  setTab("pages");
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
                onSettingsSaved={handleSettingsSaved}
                onOpenMediaPicker={openMediaPicker}
                onReload={loadBootstrap}
                onToast={showToast}
              />
            ) : null}
          </Suspense>
        </main>

        {launchAuditOpen ? (
          <Suspense fallback={null}>
            <SiteLaunchAuditDrawer
              open={launchAuditOpen}
              settings={data.settings}
              pages={data.pages}
              redirects={data.redirects}
              onClose={() => setLaunchAuditOpen(false)}
              onOpenPage={(id) => {
                setLaunchAuditOpen(false);
                setEditPageId(id);
                setTab("pages");
              }}
              onNavigateTab={(nextTab) => {
                setLaunchAuditOpen(false);
                setTab(nextTab);
              }}
            />
          </Suspense>
        ) : null}

        <Suspense fallback={null}>
          <MediaLibraryModal
            open={mediaOpen}
            media={data.media ?? []}
            r2Enabled={data.r2Enabled}
            onClose={() => {
              setMediaOpen(false);
              setMediaSelectCb(undefined);
            }}
            onSelect={mediaSelectCb}
            onChanged={loadBootstrap}
            onToast={showToast}
          />
        </Suspense>

        <AdminSnackbarHost
          messages={snackbars.queue}
          onDismiss={snackbars.dismiss}
          onClearAll={snackbars.clearAll}
        />
      </div>
    </AdminShell>
  );
}
