import React, { useEffect, useState } from "react";
import type {
  PageBlock,
  PageRecord,
  PageRevision,
  PageStatus,
  PageType,
  Taxonomy,
} from "../../shared/types";
import type { StarterTemplate } from "../../shared/templates";
import { adminApi } from "../api";
import { BlockEditor } from "./BlockEditor";
import { Md3Switch } from "./Md3Controls";

export function PagesManager({
  pages,
  taxonomies,
  starterTemplates,
  r2Enabled,
  initialEditId,
  onReload,
  onToast,
}: {
  pages: PageRecord[];
  taxonomies: Taxonomy[];
  starterTemplates: StarterTemplate[];
  r2Enabled: boolean;
  initialEditId: string | null;
  onReload: () => Promise<void>;
  onToast: (msg: string) => void;
}) {
  const [editing, setEditing] = useState<PageRecord | null>(null);
  const [selectedTagIds, setSelectedTagIds] = useState<string[]>([]);
  const [revisions, setRevisions] = useState<PageRevision[]>([]);
  const [showRevisions, setShowRevisions] = useState(false);
  const [showMeta, setShowMeta] = useState(false);
  const [showNewModal, setShowNewModal] = useState(false);
  const [newTitle, setNewTitle] = useState("");
  const [newSlug, setNewSlug] = useState("");
  const [newTemplateId, setNewTemplateId] = useState("project-release");
  const [saving, setSaving] = useState(false);

  const openEditor = (page: PageRecord) => {
    setEditing({ ...page, blocks: structuredClone(page.blocks) });
    setSelectedTagIds(page.tags?.map((t) => t.id) ?? []);
    setShowRevisions(false);
    setRevisions([]);
  };

  useEffect(() => {
    if (initialEditId) {
      const found = pages.find((p) => p.id === initialEditId);
      if (found) openEditor(found);
    }
  }, [initialEditId, pages]);

  const handleCreateFromTemplate = async (e: React.FormEvent) => {
    e.preventDefault();
    const tpl =
      starterTemplates.find((t) => t.id === newTemplateId) ?? starterTemplates[0]!;
    try {
      const res = await adminApi.createPage({
        title: newTitle.trim() || tpl.name,
        slug: newSlug.trim().toLowerCase(),
        pageType: tpl.pageType === "home" ? "page" : tpl.pageType,
        status: "draft",
        blocks: structuredClone(tpl.blocks),
      });
      setShowNewModal(false);
      setNewTitle("");
      setNewSlug("");
      await onReload();
      openEditor(res.page);
      onToast("已按起手模板创建草稿页面");
    } catch (err) {
      onToast(err instanceof Error ? err.message : "创建失败");
    }
  };

  const handleSavePage = async (overrideStatus?: PageStatus) => {
    if (!editing) return;
    setSaving(true);
    try {
      const res = await adminApi.updatePage(editing.id, {
        ...editing,
        status: overrideStatus ?? editing.status,
        tagIds: selectedTagIds,
      });
      setEditing(res.page);
      await onReload();
      onToast(overrideStatus === "published" ? "页面已发布并刷新边缘缓存" : "页面已保存（已自动留存快照）");
    } catch (err) {
      onToast(err instanceof Error ? err.message : "保存失败");
    } finally {
      setSaving(false);
    }
  };

  const handleLoadRevisions = async () => {
    if (!editing) return;
    if (showRevisions) {
      setShowRevisions(false);
      return;
    }
    try {
      const res = await adminApi.listRevisions(editing.id);
      setRevisions(res.revisions);
      setShowRevisions(true);
    } catch (err) {
      onToast(err instanceof Error ? err.message : "获取快照失败");
    }
  };

  const handleRestoreRevision = async (revId: string) => {
    if (!editing) return;
    try {
      const res = await adminApi.restoreRevision(editing.id, revId);
      setEditing(res.page);
      setShowRevisions(false);
      await onReload();
      onToast("已回滚至所选历史快照");
    } catch (err) {
      onToast(err instanceof Error ? err.message : "回滚失败");
    }
  };

  if (editing) {
    const isSpecial = editing.pageType === "home" || editing.pageType === "error_404";
    const previewHref =
      editing.pageType === "home"
        ? "/?preview=1"
        : editing.pageType === "error_404"
          ? "/__preview-404-nonexistent"
          : `/${editing.slug}?preview=1`;

    return (
      <div className="adm-container">
        <div className="adm-topbar">
          <div className="adm-row">
            <button
              type="button"
              className="adm-icon-chip-btn"
              onClick={() => setEditing(null)}
            >
              ← 返回列表
            </button>
            <h2 className="adm-topbar-title">{editing.title}</h2>
            <span className="tp-chip tp-chip--secondary tp-mono">
              {editing.pageType === "home" ? "/" : `/${editing.slug}`}
            </span>
          </div>
          <div className="adm-topbar-actions">
            <a
              className="tp-btn tp-btn--outlined tp-btn--sm"
              href={previewHref}
              target="_blank"
              rel="noopener noreferrer"
            >
              实时预览 ↗
            </a>
            <button
              type="button"
              className="tp-btn tp-btn--tonal tp-btn--sm"
              onClick={handleLoadRevisions}
            >
              历史快照 ({showRevisions ? "收起" : "最近10次"})
            </button>
            <button
              type="button"
              className="tp-btn tp-btn--tonal tp-btn--sm"
              disabled={saving}
              onClick={() => handleSavePage()}
            >
              保存
            </button>
            {editing.status !== "published" ? (
              <button
                type="button"
                className="tp-btn tp-btn--filled tp-btn--sm"
                disabled={saving}
                onClick={() => handleSavePage("published")}
              >
                发布上线
              </button>
            ) : null}
          </div>
        </div>

        {/* Revisions Drawer */}
        {showRevisions ? (
          <div className="adm-card adm-card--tonal">
            <h3 className="tp-card-title">最近 10 次保存快照（一键回滚）</h3>
            {revisions.length === 0 ? (
              <p className="tp-card-desc">暂无历史快照。</p>
            ) : (
              <div className="adm-list">
                {revisions.map((rev) => (
                  <div key={rev.id} className="adm-subitem-card">
                    <div className="adm-row adm-row--between">
                      <div>
                        <strong>{rev.title}</strong>
                        <div className="tp-mono" style={{ fontSize: "0.78rem", opacity: 0.78 }}>
                          {new Date(rev.createdAt).toLocaleString()} · {rev.blocks.length} 个区块
                        </div>
                      </div>
                      <button
                        type="button"
                        className="tp-btn tp-btn--tonal tp-btn--sm"
                        onClick={() => handleRestoreRevision(rev.id)}
                      >
                        回滚此版本
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        ) : null}

        {/* Compact Page Header Bar + Collapsible SEO & Metadata */}
        <div className="adm-card">
          <div className="adm-row adm-row--between">
            <div className="adm-row" style={{ flex: "1 1 220px" }}>
              <input
                className="adm-input"
                style={{ flex: "1 1 180px", fontWeight: 700 }}
                aria-label="页面标题"
                value={editing.title}
                onChange={(e) => setEditing({ ...editing, title: e.target.value })}
              />
              <select
                className="adm-select"
                style={{ width: "auto", minWidth: 120 }}
                aria-label="发布状态"
                value={editing.status}
                onChange={(e) => setEditing({ ...editing, status: e.target.value as PageStatus })}
              >
                <option value="published">已发布</option>
                <option value="draft">草稿</option>
                <option value="archived">归档</option>
              </select>
            </div>
            <button
              type="button"
              className="adm-icon-chip-btn"
              onClick={() => setShowMeta((v) => !v)}
              aria-expanded={showMeta}
            >
              {showMeta ? "收起路径与 SEO ▴" : "路径 / 标签 / SEO 设置 ▾"}
            </button>
          </div>

          {showMeta ? (
            <>
              <div className="adm-field-grid adm-field-grid--2">
                <label className="adm-field">
                  <span className="adm-label">语义路径 Slug（仅小写字母/数字/连字符）</span>
                  <input
                    className="adm-input tp-mono"
                    disabled={isSpecial}
                    value={editing.slug}
                    onChange={(e) => setEditing({ ...editing, slug: e.target.value })}
                  />
                </label>
                <label className="adm-field">
                  <span className="adm-label">页面类型</span>
                  <select
                    className="adm-select"
                    disabled={isSpecial}
                    value={editing.pageType}
                    onChange={(e) => setEditing({ ...editing, pageType: e.target.value as PageType })}
                  >
                    <option value="page">独立页面 (Page)</option>
                    <option value="post">发布 / 文章 (Post)</option>
                    {editing.pageType === "home" ? <option value="home">门户首页 (Home)</option> : null}
                    {editing.pageType === "error_404" ? <option value="error_404">自定义 404</option> : null}
                  </select>
                </label>
              </div>

              <div className="adm-field-grid adm-field-grid--2">
                <label className="adm-field">
                  <span className="adm-label">SEO 标题（可选，留空自动使用页面标题）</span>
                  <input
                    className="adm-input"
                    value={editing.seoTitle}
                    onChange={(e) => setEditing({ ...editing, seoTitle: e.target.value })}
                  />
                </label>
                <label className="adm-field">
                  <span className="adm-label">自定义 OG 分享封面图 URL（留空自动生成）</span>
                  <input
                    className="adm-input"
                    value={editing.ogImage}
                    onChange={(e) => setEditing({ ...editing, ogImage: e.target.value })}
                  />
                </label>
              </div>

              <label className="adm-field">
                <span className="adm-label">页面摘要 / SEO Description</span>
                <input
                  className="adm-input"
                  value={editing.seoDescription || editing.excerpt}
                  onChange={(e) =>
                    setEditing({ ...editing, excerpt: e.target.value, seoDescription: e.target.value })
                  }
                />
              </label>

              {taxonomies.length > 0 && !isSpecial ? (
                <div className="adm-field">
                  <span className="adm-label">关联分类标签</span>
                  <div className="adm-row">
                    {taxonomies.map((t) => {
                      const active = selectedTagIds.includes(t.id);
                      return (
                        <button
                          key={t.id}
                          type="button"
                          className="adm-icon-chip-btn"
                          style={
                            active
                              ? {
                                  backgroundColor: "var(--md-sys-color-primary-container)",
                                  color: "var(--md-sys-color-on-primary-container)",
                                }
                              : undefined
                          }
                          onClick={() =>
                            setSelectedTagIds((prev) =>
                              prev.includes(t.id) ? prev.filter((id) => id !== t.id) : [...prev, t.id],
                            )
                          }
                        >
                          # {t.name}
                        </button>
                      );
                    })}
                  </div>
                </div>
              ) : null}

              {!isSpecial ? (
                <Md3Switch
                  checked={editing.noindex}
                  onChange={(v) => setEditing({ ...editing, noindex: v })}
                  label="禁止搜索引擎收录 (noindex)"
                  description="开启后该页将输出 noindex 并不再进入 sitemap.xml。"
                />
              ) : null}
            </>
          ) : null}
        </div>

        {/* Vertical Block Card Stream Editor */}
        <div className="adm-card">
          <BlockEditor
            blocks={editing.blocks}
            onChange={(nextBlocks: PageBlock[]) => setEditing({ ...editing, blocks: nextBlocks })}
            r2Enabled={r2Enabled}
            onToast={onToast}
          />
        </div>
      </div>
    );
  }

  return (
    <div className="adm-container">
      <div className="adm-topbar">
        <h2 className="adm-topbar-title">页面与内容容器管理</h2>
        <button
          type="button"
          className="tp-btn tp-btn--filled tp-btn--sm"
          onClick={() => setShowNewModal((v) => !v)}
        >
          {showNewModal ? "取消新建" : "+ 新建页面"}
        </button>
      </div>

      {showNewModal ? (
        <form className="adm-card adm-card--tonal" onSubmit={handleCreateFromTemplate}>
          <h3 className="tp-card-title">从起手模板新建页面</h3>
          <div className="adm-field-grid adm-field-grid--2">
            <label className="adm-field">
              <span className="adm-label">页面标题</span>
              <input
                className="adm-input"
                required
                placeholder="例如：我的新工具发布"
                value={newTitle}
                onChange={(e) => setNewTitle(e.target.value)}
              />
            </label>
            <label className="adm-field">
              <span className="adm-label">自定义语义路径 (Slug)</span>
              <input
                className="adm-input tp-mono"
                required
                placeholder="例如：my-new-tool"
                value={newSlug}
                onChange={(e) => setNewSlug(e.target.value)}
              />
            </label>
          </div>
          <label className="adm-field">
            <span className="adm-label">选择起手模板</span>
            <select
              className="adm-select"
              value={newTemplateId}
              onChange={(e) => setNewTemplateId(e.target.value)}
            >
              {starterTemplates.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name} — {t.description}
                </option>
              ))}
            </select>
          </label>
          <button type="submit" className="tp-btn tp-btn--filled" style={{ alignSelf: "flex-start" }}>
            创建并进入编辑 →
          </button>
        </form>
      ) : null}

      <div className="adm-list">
        {pages.map((p) => {
          const isBuiltIn = p.pageType === "home" || p.pageType === "error_404";
          return (
            <div key={p.id} className="adm-card">
              <div className="adm-row adm-row--between">
                <div style={{ minWidth: 0, flex: "1 1 200px" }}>
                  <div className="adm-row" style={{ gap: 8 }}>
                    <strong style={{ fontSize: "1.05rem" }}>{p.title}</strong>
                    <span
                      className={`tp-chip ${
                        p.pageType === "home"
                          ? "tp-chip--primary"
                          : p.pageType === "error_404"
                            ? "tp-chip--error"
                            : p.status === "published"
                              ? "tp-chip--tertiary"
                              : "tp-chip--secondary"
                      }`}
                    >
                      {p.pageType === "home"
                        ? "门户首页"
                        : p.pageType === "error_404"
                          ? "自定义 404"
                          : p.status === "published"
                            ? "已发布"
                            : p.status === "draft"
                              ? "草稿"
                              : "归档"}
                    </span>
                  </div>
                  <div className="tp-mono" style={{ fontSize: "0.8rem", opacity: 0.78, marginTop: 4 }}>
                    {p.pageType === "home" ? "/" : `/${p.slug}`} · {p.blocks.length} 个区块 · 更新于{" "}
                    {new Date(p.updatedAt).toLocaleDateString()}
                  </div>
                </div>

                <div className="adm-row" style={{ gap: 6 }}>
                  <button
                    type="button"
                    className="tp-btn tp-btn--filled tp-btn--sm"
                    onClick={() => openEditor(p)}
                  >
                    编辑区块
                  </button>
                  <button
                    type="button"
                    className="adm-icon-chip-btn"
                    onClick={async () => {
                      await adminApi.duplicatePage(p.id);
                      await onReload();
                      onToast("已一键复制页面为草稿副本");
                    }}
                  >
                    复制
                  </button>
                  {!isBuiltIn ? (
                    <button
                      type="button"
                      className="adm-icon-chip-btn adm-icon-chip-btn--danger"
                      onClick={async () => {
                        if (!confirm(`确定删除页面「${p.title}」吗？`)) return;
                        await adminApi.deletePage(p.id);
                        await onReload();
                        onToast("页面已删除");
                      }}
                    >
                      删除
                    </button>
                  ) : null}
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
