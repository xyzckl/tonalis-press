import React, { useEffect, useState } from "react";
import type {
  BackupDryRunReport,
  ExpressiveShape,
  NavItem,
  RedirectRule,
  SiteSettings,
  Taxonomy,
  VerificationFile,
} from "../../shared/types";
import { adminApi } from "../api";
import { BackupDryRunModal } from "../security";
import { MaterialIcon, Md3Switch, ShapeSelector } from "./Md3Controls";

export function SeoAndBackupStudio({
  settings,
  taxonomies,
  redirects,
  verificationFiles,
  onSettingsSaved,
  onOpenMediaPicker,
  onReload,
  onToast,
}: {
  settings: SiteSettings;
  taxonomies: Taxonomy[];
  redirects: RedirectRule[];
  verificationFiles: VerificationFile[];
  onSettingsSaved: (next: SiteSettings) => void;
  onOpenMediaPicker?: (onSelect: (url: string) => void) => void;
  onReload: () => Promise<void>;
  onToast: (msg: string) => void;
}) {
  const [draft, setDraft] = useState<SiteSettings>(() => structuredClone(settings));
  const [syncHomeHero, setSyncHomeHero] = useState(true);
  const [saving, setSaving] = useState(false);
  const [importMode, setImportMode] = useState<"merge" | "replace">("merge");
  const [importing, setImporting] = useState(false);
  const [dryRunOpen, setDryRunOpen] = useState(false);
  const [dryRunLoading, setDryRunLoading] = useState(false);
  const [dryRunReport, setDryRunReport] = useState<BackupDryRunReport | null>(null);
  const [pendingBundle, setPendingBundle] = useState<unknown>(null);
  const [pendingFileName, setPendingFileName] = useState("");

  const runBackupDryRun = async (bundle: unknown, mode: "merge" | "replace") => {
    setDryRunLoading(true);
    setDryRunReport(null);
    try {
      const res = await adminApi.dryRunBackup(bundle, mode);
      setDryRunReport(res.report);
    } catch (err) {
      onToast(err instanceof Error ? err.message : "备份预检失败");
      setDryRunOpen(false);
      setPendingBundle(null);
    } finally {
      setDryRunLoading(false);
    }
  };

  const handleConfirmSafeRestore = async () => {
    if (!pendingBundle) return;
    setImporting(true);
    try {
      const res = await adminApi.importBackupSafe(
        pendingBundle,
        importMode,
        importMode === "replace" ? true : undefined,
      );
      setDryRunOpen(false);
      setPendingBundle(null);
      setDryRunReport(null);
      await onReload();
      const pagesCount = res.result.applied?.pages ?? 0;
      const taxCount = res.result.applied?.taxonomies ?? 0;
      onToast(`备份已安全恢复（页面 ${pagesCount} 个，标签 ${taxCount} 个）`);
    } catch (err) {
      onToast(err instanceof Error ? err.message : "备份恢复未完成，原站点数据未受损");
    } finally {
      setImporting(false);
    }
  };

  useEffect(() => {
    setDraft(structuredClone(settings));
  }, [settings]);

  // Taxonomy form
  const [taxName, setTaxName] = useState("");
  const [taxSlug, setTaxSlug] = useState("");

  // Redirect form
  const [redFrom, setRedFrom] = useState("");
  const [redTo, setRedTo] = useState("");
  const [redCode, setRedCode] = useState<301 | 302>(301);

  // Verification file form
  const [verPath, setVerPath] = useState("");
  const [verContent, setVerContent] = useState("");
  const [verType, setVerType] = useState("text/plain; charset=utf-8");

  const handleSaveSite = async () => {
    setSaving(true);
    try {
      const res = await adminApi.saveSettings({
        siteName: draft.siteName,
        siteTagline: draft.siteTagline,
        siteUrl: draft.siteUrl,
        logoUrl: draft.logoUrl,
        logoShape: draft.logoShape,
        defaultSeoTitle: draft.defaultSeoTitle,
        defaultSeoDescription: draft.defaultSeoDescription,
        defaultOgImage: draft.defaultOgImage,
        navItems: draft.navItems,
        footerText: draft.footerText,
        indexNowKey: draft.indexNowKey,
        analyticsDomain: draft.analyticsDomain,
        analyticsSiteId: draft.analyticsSiteId,
        ...(syncHomeHero ? { syncHomeHero: true } : {}),
      } as Partial<SiteSettings>);
      onSettingsSaved(res.settings);
      await onReload();
      onToast("站点名称、Logo、导航与 SEO 配置已保存并刷新全站");
    } catch (err) {
      onToast(err instanceof Error ? err.message : "保存失败");
    } finally {
      setSaving(false);
    }
  };

  const updateNav = (idx: number, next: NavItem) => {
    const items = [...draft.navItems];
    items[idx] = next;
    setDraft({ ...draft, navItems: items });
  };

  return (
    <div className="adm-container">
      <div className="adm-topbar">
        <h2 className="adm-topbar-title">站点基础信息、搜索优化与备份恢复</h2>
        <button
          type="button"
          className="tp-btn tp-btn--filled tp-btn--sm"
          disabled={saving}
          onClick={handleSaveSite}
        >
          {saving ? "保存中..." : "保存站点配置"}
        </button>
      </div>

      {/* Site Identity & SEO */}
      <div className="adm-card">
        <h3 className="tp-card-title">站点信息与搜索引擎优化</h3>
        <div className="adm-field-grid adm-field-grid--2">
          <label className="adm-field">
            <span className="adm-label">站点名称</span>
            <input
              className="adm-input"
              value={draft.siteName}
              onChange={(e) => setDraft({ ...draft, siteName: e.target.value })}
            />
          </label>
          <label className="adm-field">
            <span className="adm-label">网站公开地址</span>
            <input
              className="adm-input tp-mono"
              value={draft.siteUrl}
              onChange={(e) => setDraft({ ...draft, siteUrl: e.target.value })}
            />
          </label>
          <label className="adm-field">
            <span className="adm-label">默认 SEO 标题</span>
            <input
              className="adm-input"
              value={draft.defaultSeoTitle}
              onChange={(e) => setDraft({ ...draft, defaultSeoTitle: e.target.value })}
            />
          </label>
          <label className="adm-field">
            <span className="adm-label">Logo URL</span>
            <div className="adm-row">
              {draft.logoUrl.trim() ? (
                <img
                  src={draft.logoUrl.trim()}
                  alt="Logo 预览"
                  style={{ width: 42, height: 42, borderRadius: 12, objectFit: "cover", flexShrink: 0 }}
                />
              ) : null}
              <input
                className="adm-input"
                style={{ flex: 1 }}
                value={draft.logoUrl}
                onChange={(e) => setDraft({ ...draft, logoUrl: e.target.value })}
                placeholder="https://example.com/logo.png"
              />
              {onOpenMediaPicker ? (
                <button
                  type="button"
                  className="adm-icon-chip-btn"
                  onClick={() => onOpenMediaPicker((url) => setDraft({ ...draft, logoUrl: url }))}
                >
                  媒体库
                </button>
              ) : null}
            </div>
          </label>
        </div>

        <label className="adm-field">
          <span className="adm-label">站点副标题</span>
          <input
            className="adm-input"
            value={draft.siteTagline}
            onChange={(e) => setDraft({ ...draft, siteTagline: e.target.value })}
          />
        </label>

        <Md3Switch
          checked={syncHomeHero}
          onChange={setSyncHomeHero}
          label="保存时同步站点名称与 Logo 到首页 Hero 区块"
          description="开启后，修改站名、Logo 或外框形状会一并更新首页首屏名片，避免顶栏变了但首页主标题仍是旧名称。"
        />

        <label className="adm-field">
          <span className="adm-label">默认 SEO 描述</span>
          <input
            className="adm-input"
            value={draft.defaultSeoDescription}
            onChange={(e) => setDraft({ ...draft, defaultSeoDescription: e.target.value })}
          />
        </label>

        <div className="adm-field">
          <span className="adm-label">顶栏 Logo 钝角形状</span>
          <ShapeSelector
            value={draft.logoShape}
            onChange={(s) => setDraft({ ...draft, logoShape: s as ExpressiveShape })}
          />
        </div>

        <div className="adm-field-grid adm-field-grid--2">
          <label className="adm-field">
            <span className="adm-label">IndexNow 密钥</span>
            <input
              className="adm-input tp-mono"
              placeholder="例如 32 位十六进制字符串"
              value={draft.indexNowKey}
              onChange={(e) => setDraft({ ...draft, indexNowKey: e.target.value })}
            />
          </label>
          <label className="adm-field">
            <span className="adm-label">页脚声明</span>
            <input
              className="adm-input"
              value={draft.footerText}
              onChange={(e) => setDraft({ ...draft, footerText: e.target.value })}
            />
          </label>
        </div>

        <div className="adm-field-grid adm-field-grid--2">
          <label className="adm-field">
            <span className="adm-label">结构化统计域名</span>
            <input
              className="adm-input tp-mono"
              placeholder="例如 plausible.io"
              value={draft.analyticsDomain}
              onChange={(e) => setDraft({ ...draft, analyticsDomain: e.target.value })}
            />
          </label>
          <label className="adm-field">
            <span className="adm-label">统计站点标识</span>
            <input
              className="adm-input tp-mono"
              placeholder="example.com"
              value={draft.analyticsSiteId}
              onChange={(e) => setDraft({ ...draft, analyticsSiteId: e.target.value })}
            />
          </label>
        </div>
      </div>

      {/* Navigation Menu Editor */}
      <div className="adm-card">
        <div className="adm-row adm-row--between">
          <h3 className="tp-card-title">顶栏导航菜单</h3>
          <button
            type="button"
            className="adm-icon-chip-btn"
            onClick={() =>
              setDraft({
                ...draft,
                navItems: [
                  ...draft.navItems,
                  { id: crypto.randomUUID(), label: "新入口", href: "/", visible: true },
                ],
              })
            }
          >
            + 添加导航项
          </button>
        </div>
        {draft.navItems.map((item, idx) => (
          <div key={item.id} className="adm-row">
            <input
              className="adm-input"
              style={{ flex: "1 1 130px" }}
              value={item.label}
              onChange={(e) => updateNav(idx, { ...item, label: e.target.value })}
            />
            <input
              className="adm-input tp-mono"
              style={{ flex: "2 1 170px" }}
              value={item.href}
              onChange={(e) => updateNav(idx, { ...item, href: e.target.value })}
            />
            <button
              type="button"
              className="adm-icon-chip-btn"
              onClick={() => updateNav(idx, { ...item, visible: !item.visible })}
            >
              {item.visible ? "显示" : "隐藏"}
            </button>
            <button
              type="button"
              className="adm-icon-chip-btn adm-icon-chip-btn--danger"
              onClick={() =>
                setDraft({
                  ...draft,
                  navItems: draft.navItems.filter((_, i) => i !== idx),
                })
              }
            >
              删
            </button>
          </div>
        ))}
      </div>

      {/* Taxonomies */}
      <div className="adm-card">
        <h3 className="tp-card-title">分类标签</h3>
        <div className="adm-row">
          <input
            className="adm-input"
            style={{ flex: 1 }}
            placeholder="标签名称（如：开源项目）"
            value={taxName}
            onChange={(e) => setTaxName(e.target.value)}
          />
          <input
            className="adm-input tp-mono"
            style={{ flex: 1 }}
            placeholder="路径 slug（如：open-source）"
            value={taxSlug}
            onChange={(e) => setTaxSlug(e.target.value)}
          />
          <button
            type="button"
            className="tp-btn tp-btn--tonal tp-btn--sm"
            onClick={async () => {
              try {
                await adminApi.saveTaxonomy({ name: taxName, slug: taxSlug });
                setTaxName("");
                setTaxSlug("");
                await onReload();
                onToast("标签已添加");
              } catch (err) {
                onToast(err instanceof Error ? err.message : "添加失败");
              }
            }}
          >
            添加标签
          </button>
        </div>
        <div className="adm-row">
          {taxonomies.map((t) => (
            <span key={t.id} className="tp-chip tp-chip--secondary">
              #{t.name} ({t.slug})
              <button
                type="button"
                aria-label={`删除标签 ${t.name}`}
                style={{ border: 0, background: "transparent", cursor: "pointer", marginLeft: 4, display: "inline-grid", placeItems: "center" }}
                onClick={async () => {
                  await adminApi.deleteTaxonomy(t.id);
                  await onReload();
                }}
              >
                <MaterialIcon name="close" size={13} />
              </button>
            </span>
          ))}
        </div>
      </div>

      {/* 301 Redirects */}
      <div className="adm-card">
        <h3 className="tp-card-title">旧路径 301 / 302 重定向管理</h3>
        <div className="adm-row">
          <input
            className="adm-input tp-mono"
            style={{ flex: 1 }}
            placeholder="旧路径 (如 /old-blog)"
            value={redFrom}
            onChange={(e) => setRedFrom(e.target.value)}
          />
          <input
            className="adm-input tp-mono"
            style={{ flex: 1 }}
            placeholder="目标路径或 URL (如 /new-page)"
            value={redTo}
            onChange={(e) => setRedTo(e.target.value)}
          />
          <select
            className="adm-select"
            style={{ width: 96 }}
            value={redCode}
            onChange={(e) => setRedCode(Number(e.target.value) as 301 | 302)}
          >
            <option value={301}>301</option>
            <option value={302}>302</option>
          </select>
          <button
            type="button"
            className="tp-btn tp-btn--tonal tp-btn--sm"
            onClick={async () => {
              try {
                await adminApi.saveRedirect({ fromPath: redFrom, toPath: redTo, statusCode: redCode });
                setRedFrom("");
                setRedTo("");
                await onReload();
                onToast("重定向规则已保存");
              } catch (err) {
                onToast(err instanceof Error ? err.message : "保存失败");
              }
            }}
          >
            添加
          </button>
        </div>
        {redirects.map((r) => (
          <div key={r.id} className="adm-row adm-row--between adm-subitem-card">
            <span className="tp-mono" style={{ fontSize: "0.84rem" }}>
              [{r.statusCode}] {r.fromPath} → {r.toPath}
            </span>
            <button
              type="button"
              className="adm-icon-chip-btn adm-icon-chip-btn--danger"
              onClick={async () => {
                await adminApi.deleteRedirect(r.id);
                await onReload();
              }}
            >
              删
            </button>
          </div>
        ))}
      </div>

      {/* Root Webmaster Verification Files */}
      <div className="adm-card">
        <h3 className="tp-card-title">站长根路径验证文件</h3>
        <div className="adm-field-grid adm-field-grid--2">
          <input
            className="adm-input tp-mono"
            placeholder="路径（如 /BingSiteAuth.xml 或 /google123.html）"
            value={verPath}
            onChange={(e) => setVerPath(e.target.value)}
          />
          <input
            className="adm-input tp-mono"
            placeholder="Content-Type"
            value={verType}
            onChange={(e) => setVerType(e.target.value)}
          />
        </div>
        <textarea
          className="adm-textarea tp-mono"
          style={{ minHeight: 74 }}
          placeholder="验证文件内容"
          value={verContent}
          onChange={(e) => setVerContent(e.target.value)}
        />
        <button
          type="button"
          className="tp-btn tp-btn--tonal tp-btn--sm"
          style={{ alignSelf: "flex-start" }}
          onClick={async () => {
            try {
              await adminApi.saveVerificationFile({
                path: verPath,
                content: verContent,
                contentType: verType,
              });
              setVerPath("");
              setVerContent("");
              await onReload();
              onToast("站长验证文件已生效");
            } catch (err) {
              onToast(err instanceof Error ? err.message : "保存失败");
            }
          }}
        >
          保存验证文件
        </button>
        {verificationFiles.map((vf) => (
          <div key={vf.id} className="adm-row adm-row--between adm-subitem-card">
            <span className="tp-mono" style={{ fontSize: "0.84rem" }}>
              {vf.path} ({vf.contentType})
            </span>
            <button
              type="button"
              className="adm-icon-chip-btn adm-icon-chip-btn--danger"
              onClick={async () => {
                await adminApi.deleteVerificationFile(vf.id);
                await onReload();
              }}
            >
              删
            </button>
          </div>
        ))}
      </div>

      {/* Full Site Export & Import Restore (Data Sovereignty) */}
      <div className="adm-card adm-card--primary">
        <h3 className="tp-card-title">站点备份导出与安全恢复</h3>
        <p style={{ margin: 0, opacity: 0.9 }}>
          导出文件会自动移除密码哈希与敏感凭据并附带校验指纹；恢复备份前会先运行安全预检并展示变更差异，若写入中途失败则自动回滚至操作前状态。
        </p>
        <div className="adm-row">
          <a className="tp-btn tp-btn--filled" href="/api/admin/export?format=json" download>
            导出完整站点备份（JSON）
          </a>
          <a className="tp-btn tp-btn--tonal" href="/api/admin/export?format=markdown" download>
            导出全部文章（Markdown）
          </a>
        </div>

        <div className="adm-row" style={{ marginTop: 8 }}>
          <select
            className="adm-select"
            style={{ width: "auto", minWidth: 160 }}
            value={importMode}
            onChange={(e) => setImportMode(e.target.value as "merge" | "replace")}
          >
            <option value="merge">合并导入（保留未冲突数据）</option>
            <option value="replace">完整覆盖恢复</option>
          </select>
          <label className="tp-btn tp-btn--tonal tp-btn--sm" style={{ cursor: "pointer" }}>
            <span>{dryRunLoading ? "正在解析与预检..." : "选择备份文件并预检导入"}</span>
            <input
              type="file"
              accept="application/json,.json"
              hidden
              disabled={importing || dryRunLoading}
              onChange={async (e) => {
                const file = e.target.files?.[0];
                e.target.value = "";
                if (!file) return;
                try {
                  const text = await file.text();
                  const parsed = JSON.parse(text);
                  setPendingBundle(parsed);
                  setPendingFileName(file.name);
                  setDryRunOpen(true);
                  await runBackupDryRun(parsed, importMode);
                } catch {
                  onToast("所选文件不是有效的备份文件格式，请确认选择了完整的站内导出文件");
                }
              }}
            />
          </label>
        </div>
      </div>

      <BackupDryRunModal
        open={dryRunOpen}
        report={dryRunReport}
        loading={dryRunLoading}
        applying={importing}
        fileName={pendingFileName}
        mode={importMode}
        onModeChange={(nextMode) => {
          setImportMode(nextMode);
          if (pendingBundle) {
            void runBackupDryRun(pendingBundle, nextMode);
          }
        }}
        onCancel={() => {
          if (importing) return;
          setDryRunOpen(false);
          setPendingBundle(null);
          setDryRunReport(null);
        }}
        onConfirmApply={() => void handleConfirmSafeRestore()}
      />
    </div>
  );
}
