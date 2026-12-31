import React, { useEffect, useMemo, useRef, useState } from "react";
import type {
  NavItem,
  PageBlock,
  PageLayoutOverride,
  PageRecord,
  PageRevision,
  PageStatus,
  PageType,
  Taxonomy,
} from "../../shared/types";
import type { StarterTemplate } from "../../shared/templates";
import { isExtendedBlockType, validateExtendedBlock, type ExtendedPageBlock } from "../../shared/blocks";
import { adminApi } from "../api";
import {
  ConfirmDialog,
  PagesBatchBar,
  RevisionDiffModal,
  findPageImpactReferences,
} from "../ui";
import { BlockEditor } from "./BlockEditor";
import { MaterialIcon, Md3Switch } from "./Md3Controls";
import { TemplateGalleryModal, type TemplateGalleryCreatePayload } from "./TemplateGalleryModal";

type PreviewViewport = "desktop" | "tablet" | "mobile";

function draftStorageKey(pageId: string): string {
  return `tp_page_draft_v1:${pageId}`;
}

function toDatetimeLocalValue(iso: string | null | undefined): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export function PagesManager({
  pages,
  taxonomies,
  navItems = [],
  starterTemplates,
  r2Enabled,
  siteUrl = "",
  siteName = "Tonalis Press",
  designPreviewPublic,
  onPreviewVisibilityChange,
  initialEditId,
  onOpenMediaPicker,
  onReload,
  onToast,
}: {
  pages: PageRecord[];
  taxonomies: Taxonomy[];
  navItems?: NavItem[];
  starterTemplates: StarterTemplate[];
  r2Enabled: boolean;
  siteUrl?: string;
  siteName?: string;
  designPreviewPublic: boolean;
  onPreviewVisibilityChange: (isPublic: boolean) => Promise<void>;
  initialEditId: string | null;
  onOpenMediaPicker?: (onSelect: (url: string) => void) => void;
  onReload: () => Promise<void>;
  onToast: (msg: string) => void;
}) {
  const [editing, setEditing] = useState<PageRecord | null>(null);
  const [selectedTagIds, setSelectedTagIds] = useState<string[]>([]);
  const [accessPasswordInput, setAccessPasswordInput] = useState("");
  const [clearPassword, setClearPassword] = useState(false);
  const [revisions, setRevisions] = useState<PageRevision[]>([]);
  const [showRevisions, setShowRevisions] = useState(false);
  const [diffRevision, setDiffRevision] = useState<PageRevision | null>(null);
  const [restoringRevision, setRestoringRevision] = useState(false);
  const [showMeta, setShowMeta] = useState(false);
  const [showNewModal, setShowNewModal] = useState(false);
  const [saving, setSaving] = useState(false);
  const [savingPreviewVisibility, setSavingPreviewVisibility] = useState(false);

  // Confirm dialogs & batch selection
  const [confirmLeaveOpen, setConfirmLeaveOpen] = useState(false);
  const [pendingDeletePage, setPendingDeletePage] = useState<PageRecord | null>(null);
  const [deletingPage, setDeletingPage] = useState(false);
  const [selectedPageIds, setSelectedPageIds] = useState<string[]>([]);
  const [batchBusy, setBatchBusy] = useState(false);

  // Live Split Preview state
  const [splitPreview, setSplitPreview] = useState(false);
  const [previewViewport, setPreviewViewport] = useState<PreviewViewport>("desktop");
  const [previewHtml, setPreviewHtml] = useState("");
  const [previewLoading, setPreviewLoading] = useState(false);

  // Dirty guard + localStorage draft recovery
  const savedSnapshotRef = useRef<string>("");
  const [recoverableDraft, setRecoverableDraft] = useState<PageRecord | null>(null);
  const [localDraftSavedAt, setLocalDraftSavedAt] = useState<string>("");
  const [lastSavedAt, setLastSavedAt] = useState<string>("");

  // Pages list search, status filter & sort state (P1 #16)
  const [listQuery, setListQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<"all" | "published" | "draft" | "scheduled" | "archived" | "protected">("all");
  const [sortBy, setSortBy] = useState<"updated" | "title" | "status">("updated");

  const currentSnapshot = useMemo(() => {
    if (!editing) return "";
    return JSON.stringify({
      title: editing.title,
      slug: editing.slug,
      pageType: editing.pageType,
      status: editing.status,
      excerpt: editing.excerpt,
      coverUrl: editing.coverUrl,
      seoTitle: editing.seoTitle,
      seoDescription: editing.seoDescription,
      ogImage: editing.ogImage,
      noindex: editing.noindex,
      layoutOverride: editing.layoutOverride ?? "inherit",
      pinned: Boolean(editing.pinned),
      scheduledAt: editing.scheduledAt ?? null,
      blocks: editing.blocks,
      selectedTagIds,
      accessPasswordInput,
      clearPassword,
    });
  }, [editing, selectedTagIds, accessPasswordInput, clearPassword]);

  const isDirty = Boolean(editing && savedSnapshotRef.current && currentSnapshot !== savedSnapshotRef.current);

  const openEditor = (page: PageRecord) => {
    const cloned: PageRecord = { ...page, blocks: structuredClone(page.blocks) };
    const tagIds = page.tags?.map((t) => t.id) ?? [];
    setEditing(cloned);
    setSelectedTagIds(tagIds);
    setAccessPasswordInput("");
    setClearPassword(false);
    setShowRevisions(false);
    setRevisions([]);
    setPreviewHtml("");
    setLocalDraftSavedAt("");
    setLastSavedAt(page.updatedAt ? new Date(page.updatedAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }) : "");
    savedSnapshotRef.current = JSON.stringify({
      title: cloned.title,
      slug: cloned.slug,
      pageType: cloned.pageType,
      status: cloned.status,
      excerpt: cloned.excerpt,
      coverUrl: cloned.coverUrl,
      seoTitle: cloned.seoTitle,
      seoDescription: cloned.seoDescription,
      ogImage: cloned.ogImage,
      noindex: cloned.noindex,
      layoutOverride: cloned.layoutOverride ?? "inherit",
      pinned: Boolean(cloned.pinned),
      scheduledAt: cloned.scheduledAt ?? null,
      blocks: cloned.blocks,
      selectedTagIds: tagIds,
      accessPasswordInput: "",
      clearPassword: false,
    });

    try {
      const raw = localStorage.getItem(draftStorageKey(page.id));
      if (raw) {
        const parsed = JSON.parse(raw) as PageRecord;
        if (parsed && parsed.id === page.id && JSON.stringify(parsed.blocks) !== JSON.stringify(page.blocks)) {
          setRecoverableDraft(parsed);
        } else {
          setRecoverableDraft(null);
        }
      } else {
        setRecoverableDraft(null);
      }
    } catch {
      setRecoverableDraft(null);
    }
  };

  const openedInitialIdRef = useRef<string | null>(null);
  useEffect(() => {
    if (!initialEditId) {
      openedInitialIdRef.current = null;
      return;
    }
    // Guard against overwriting unsaved edits when `pages` refreshes (e.g., after media upload)!
    if (openedInitialIdRef.current === initialEditId) return;
    const found = pages.find((p) => p.id === initialEditId);
    if (found) {
      openedInitialIdRef.current = initialEditId;
      openEditor(found);
    }
  }, [initialEditId, pages]);

  // Warn on tab close when unsaved edits exist
  useEffect(() => {
    if (!isDirty) return;
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = "";
    };
    window.addEventListener("beforeunload", onBeforeUnload);
    return () => window.removeEventListener("beforeunload", onBeforeUnload);
  }, [isDirty]);

  // Debounced auto-save draft to localStorage
  useEffect(() => {
    if (!editing || !isDirty) return;
    const timer = window.setTimeout(() => {
      try {
        localStorage.setItem(draftStorageKey(editing.id), JSON.stringify(editing));
        setLocalDraftSavedAt(new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }));
      } catch {
        // ignore quota errors
      }
    }, 1000);
    return () => window.clearTimeout(timer);
  }, [editing, isDirty]);

  // Debounced Live Split Preview render via real Edge SSR endpoint (visual fields only)
  const editingRef = useRef<PageRecord | null>(null);
  editingRef.current = editing;
  useEffect(() => {
    if (!splitPreview || !editingRef.current) return;
    const snapshot = editingRef.current;
    let cancelled = false;
    const timer = window.setTimeout(async () => {
      setPreviewLoading(true);
      try {
        const res = await adminApi.renderPreviewHtml(snapshot);
        if (!cancelled) setPreviewHtml(res.html);
      } catch {
        // ignore transient preview error
      } finally {
        if (!cancelled) setPreviewLoading(false);
      }
    }, 420);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [
    splitPreview,
    editing?.id,
    editing?.title,
    editing?.slug,
    editing?.pageType,
    editing?.excerpt,
    editing?.coverUrl,
    editing?.layoutOverride,
    editing?.blocks,
  ]);

  const filteredPages = useMemo(() => {
    const q = listQuery.trim().toLowerCase();
    return pages
      .filter((p) => {
        if (q && !p.title.toLowerCase().includes(q) && !p.slug.toLowerCase().includes(q)) {
          return false;
        }
        const isSched =
          p.status === "published" && Boolean(p.scheduledAt) && Date.parse(p.scheduledAt!) > Date.now();
        if (statusFilter === "published") return p.status === "published" && !isSched;
        if (statusFilter === "draft") return p.status === "draft";
        if (statusFilter === "scheduled") return isSched;
        if (statusFilter === "archived") return p.status === "archived";
        if (statusFilter === "protected") return Boolean(p.passwordProtected);
        return true;
      })
      .sort((a, b) => {
        if (sortBy === "title") return a.title.localeCompare(b.title, "zh-CN");
        if (sortBy === "status") return a.status.localeCompare(b.status);
        return b.updatedAt.localeCompare(a.updatedAt);
      });
  }, [pages, listQuery, statusFilter, sortBy]);

  const handleCreateFromGallery = async (payload: TemplateGalleryCreatePayload) => {
    try {
      const res = await adminApi.createPage({
        title: payload.title.trim() || payload.template.name,
        slug: payload.slug.trim().toLowerCase(),
        pageType: payload.pageType,
        status: "draft",
        blocks: structuredClone(payload.template.blocks),
      });
      setShowNewModal(false);
      await onReload();
      openEditor(res.page);
      onToast("已按所选模板创建草稿页面");
    } catch (err) {
      onToast(err instanceof Error ? err.message : "创建页面失败");
    }
  };

  const toggleSelectPage = (pageId: string) => {
    setSelectedPageIds((prev) =>
      prev.includes(pageId) ? prev.filter((id) => id !== pageId) : [...prev, pageId],
    );
  };

  const handleBatchStatus = async (pageIds: string[], status: PageStatus) => {
    setBatchBusy(true);
    try {
      for (const id of pageIds) {
        const target = pages.find((p) => p.id === id);
        if (!target || target.pageType === "home" || target.pageType === "error_404") continue;
        await adminApi.updatePage(id, { ...target, status });
      }
      setSelectedPageIds([]);
      await onReload();
      const label = status === "published" ? "发布" : status === "draft" ? "转为草稿" : "归档";
      onToast(`已完成 ${pageIds.length} 个页面的批量${label}`);
    } catch (err) {
      onToast(err instanceof Error ? err.message : "批量更新状态失败");
    } finally {
      setBatchBusy(false);
    }
  };

  const handleBatchTagAssign = async (pageIds: string[], tagIds: string[]) => {
    setBatchBusy(true);
    try {
      for (const id of pageIds) {
        const target = pages.find((p) => p.id === id);
        if (!target || target.pageType === "home" || target.pageType === "error_404") continue;
        const existingTagIds = target.tags?.map((t) => t.id) ?? [];
        const merged = Array.from(new Set([...existingTagIds, ...tagIds]));
        await adminApi.updatePage(id, { ...target, tagIds: merged });
      }
      setSelectedPageIds([]);
      await onReload();
      onToast(`已为所选页面批量添加 ${tagIds.length} 个标签`);
    } catch (err) {
      onToast(err instanceof Error ? err.message : "批量设置标签失败");
    } finally {
      setBatchBusy(false);
    }
  };

  const handleBatchExportJson = (pageIds: string[]) => {
    const selected = pages.filter((p) => pageIds.includes(p.id));
    const payload = {
      exportedAt: new Date().toISOString(),
      count: selected.length,
      pages: selected,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `tonalis-pages-${selected.length}.json`;
    a.click();
    URL.revokeObjectURL(url);
    onToast(`已导出 ${selected.length} 个页面的配置文件`);
  };

  const handleSavePage = async (overrideStatus?: PageStatus) => {
    if (!editing) return;
    setSaving(true);
    try {
      const res = await adminApi.updatePage(editing.id, {
        ...editing,
        status: overrideStatus ?? editing.status,
        tagIds: selectedTagIds,
        ...(accessPasswordInput.trim() ? { accessPassword: accessPasswordInput.trim() } : {}),
        ...(clearPassword ? { clearPassword: true } : {}),
      });
      try {
        localStorage.removeItem(draftStorageKey(editing.id));
      } catch {
        // ignore
      }
      setRecoverableDraft(null);
      openEditor(res.page);
      await onReload();
      onToast(
        overrideStatus === "published"
          ? "页面已发布并刷新边缘缓存"
          : overrideStatus === "draft"
            ? "已取消公开，访客直链已关闭"
            : "页面已保存并留存快照",
      );
    } catch (err) {
      onToast(err instanceof Error ? err.message : "保存失败");
    } finally {
      setSaving(false);
    }
  };

  const handlePreviewVisibilityChange = async (isPublic: boolean) => {
    if (savingPreviewVisibility) return;
    setSavingPreviewVisibility(true);
    try {
      await onPreviewVisibilityChange(isPublic);
      onToast(isPublic ? "组件预览页已公开" : "组件预览页已设为私有，访客直链将返回 404");
    } catch (err) {
      onToast(err instanceof Error ? err.message : "组件预览页设置保存失败");
    } finally {
      setSavingPreviewVisibility(false);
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
    setRestoringRevision(true);
    try {
      const res = await adminApi.restoreRevision(editing.id, revId);
      openEditor(res.page);
      setDiffRevision(null);
      setShowRevisions(false);
      await onReload();
      onToast("已恢复到所选历史版本");
    } catch (err) {
      onToast(err instanceof Error ? err.message : "恢复历史版本失败");
    } finally {
      setRestoringRevision(false);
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

    const iframeWidth =
      previewViewport === "mobile" ? "390px" : previewViewport === "tablet" ? "768px" : "100%";

    const visibleBlocks = editing.blocks.filter((b) => b.visible !== false);
    const visibleBlocksCount = visibleBlocks.length;
    const seoTitleLen = (editing.seoTitle || editing.title || "").trim().length;
    const seoDescLen = (editing.seoDescription || editing.excerpt || "").trim().length;
    const trimmedSlug = editing.slug.trim();
    const slugValid = isSpecial || /^[a-z0-9][a-z0-9/-]*$/.test(trimmedSlug);
    const slugDuplicate =
      !isSpecial &&
      slugValid &&
      pages.some((p) => p.id !== editing.id && p.slug.trim().toLowerCase() === trimmedSlug.toLowerCase());

    // Audit missing image alt text across visible blocks
    let missingAltCount = 0;
    const internalLinks = new Set<string>();
    const collectHref = (href?: string) => {
      if (!href) return;
      const trimmed = href.trim();
      if (trimmed.startsWith("/") && !trimmed.startsWith("//") && trimmed.length > 1) {
        const clean = trimmed.split(/[?#]/)[0]!.replace(/^\/+|\/+$/g, "");
        if (clean && !clean.startsWith("admin") && !clean.startsWith("api") && clean !== "design-preview") {
          internalLinks.add(clean);
        }
      }
    };

    for (const blk of visibleBlocks) {
      if (blk.type === "hero") {
        if (blk.avatarUrl?.trim() && !(blk.avatarText?.trim() || blk.title?.trim())) missingAltCount++;
        blk.actions.forEach((a) => collectHref(a.href));
      } else if (blk.type === "bento_grid") {
        blk.items.filter((it) => it.visible !== false).forEach((it) => collectHref(it.href));
      } else if (blk.type === "gallery") {
        blk.items
          .filter((it) => it.visible !== false)
          .forEach((it) => {
            if (it.src.trim() && !it.alt.trim()) missingAltCount++;
          });
      } else if (blk.type === "split_feature") {
        if (blk.mediaUrl.trim() && !blk.mediaAlt.trim()) missingAltCount++;
        collectHref(blk.cta?.href);
      } else if (blk.type === "release_card") {
        collectHref(blk.primaryCta?.href);
        collectHref(blk.secondaryCta?.href);
      } else if (blk.type === "two_column") {
        collectHref(blk.left.cta?.href);
        collectHref(blk.right.cta?.href);
      } else if (blk.type === "markdown") {
        const emptyAltMatches = blk.content.match(/!\[\s*\]\([^)]+\)/g);
        if (emptyAltMatches) missingAltCount += emptyAltMatches.length;
        const linkRegex = /(?<!!)\[[^\]]+\]\((\/[^)\s]+)\)/g;
        let m: RegExpExecArray | null;
        while ((m = linkRegex.exec(blk.content)) !== null) {
          collectHref(m[1]);
        }
      }
    }

    const unpublishedTargets = Array.from(internalLinks).filter((slug) => {
      const target = pages.find((p) => p.slug === slug);
      return Boolean(target && target.status !== "published");
    });

    // Validate extended Phase 3 blocks for missing required fields or warnings
    let extendedBlockErrors = 0;
    let extendedBlockWarnings = 0;
    for (const blk of visibleBlocks) {
      if (isExtendedBlockType(blk.type)) {
        const check = validateExtendedBlock(blk as ExtendedPageBlock);
        extendedBlockErrors += check.errors.length;
        extendedBlockWarnings += check.warnings.length;
      }
    }

    const trimmedSiteUrl = siteUrl.trim();
    const hasProdDomain =
      trimmedSiteUrl.startsWith("https://") &&
      !/localhost|127\.0\.0\.1|example\.com/i.test(trimmedSiteUrl);

    type CheckSeverity = "pass" | "warning" | "blocking";
    const qualityChecks: Array<{ id: string; severity: CheckSeverity; label: string; detail?: string }> = [
      {
        id: "title",
        severity: editing.title.trim().length > 0 ? "pass" : "blocking",
        label: editing.title.trim().length > 0 ? "页面标题已就绪" : "阻止发布：缺少页面标题",
      },
      {
        id: "slug",
        severity: slugValid && !slugDuplicate ? "pass" : "blocking",
        label: slugDuplicate
          ? "阻止发布：路径与其他页面冲突"
          : slugValid
            ? "路径格式合规"
            : "阻止发布：路径仅限小写字母/数字/-",
      },
      {
        id: "blocks",
        severity: visibleBlocksCount > 0 ? "pass" : "blocking",
        label: visibleBlocksCount > 0 ? `${visibleBlocksCount} 个可见区块` : "阻止发布：无可见内容区块",
      },
      ...(extendedBlockErrors > 0 || extendedBlockWarnings > 0
        ? [
            {
              id: "ext_blocks",
              severity: (extendedBlockErrors > 0 ? "blocking" : "warning") as CheckSeverity,
              label:
                extendedBlockErrors > 0
                  ? `阻止发布：区块存在 ${extendedBlockErrors} 处必填项或链接错误`
                  : `提醒：区块有 ${extendedBlockWarnings} 处内容建议完善`,
            },
          ]
        : []),
      {
        id: "seo_desc",
        severity: seoDescLen >= 20 && seoDescLen <= 155 ? "pass" : "warning",
        label:
          seoDescLen === 0
            ? "提醒：未填写摘要/SEO描述"
            : seoDescLen > 155
              ? `提醒：摘要偏长 (${seoDescLen}/155)`
              : `摘要 ${seoDescLen} 字`,
      },
      {
        id: "seo_title",
        severity: seoTitleLen > 0 && seoTitleLen <= 60 ? "pass" : "warning",
        label: seoTitleLen > 60 ? `提醒：SEO标题偏长 (${seoTitleLen}/60)` : `标题长度 ${seoTitleLen}/60`,
      },
      {
        id: "alt",
        severity: missingAltCount === 0 ? "pass" : "warning",
        label: missingAltCount === 0 ? "图片 Alt 完整" : `提醒：${missingAltCount} 处图片缺少 Alt 文本`,
      },
      {
        id: "domain",
        severity: hasProdDomain ? "pass" : "warning",
        label: hasProdDomain ? "主域名已就绪" : "提醒：未配置正式 https:// 主域名",
      },
      ...(unpublishedTargets.length > 0
        ? [
            {
              id: "unpub_links",
              severity: "warning" as const,
              label: `提醒：包含 ${unpublishedTargets.length} 个未发布站内链接 (/${unpublishedTargets.slice(0, 2).join(", /")})`,
            },
          ]
        : []),
    ];

    const blockingIssues = qualityChecks.filter((c) => c.severity === "blocking");
    const resolvedOgTitle = (editing.seoTitle || editing.title || siteName).trim();
    const resolvedOgDesc = (editing.seoDescription || editing.excerpt || "点击访问以查看完整页面内容。").trim();
    const resolvedOgImage = (editing.ogImage || editing.coverUrl || "").trim();
    const resolvedDomain = hasProdDomain ? trimmedSiteUrl.replace(/^https?:\/\//, "").replace(/\/+$/, "") : "未配置主域名";

    return (
      <div className="adm-container" style={splitPreview ? { maxWidth: 1480 } : undefined}>
        <div className="adm-topbar adm-topbar--sticky">
          <div className="adm-row">
            <button
              type="button"
              className="adm-icon-chip-btn"
              onClick={() => {
                if (isDirty) {
                  setConfirmLeaveOpen(true);
                  return;
                }
                setEditing(null);
              }}
            >
              ← 返回列表
            </button>
            <h2 className="adm-topbar-title">{editing.title}</h2>
            {isDirty ? (
              <span className="tp-chip tp-chip--tertiary" title="已修改，尚未提交服务器">
                <span className="adm-dirty-dot" aria-hidden="true" />
                {localDraftSavedAt ? `本地暂存 ${localDraftSavedAt}` : "未保存"}
              </span>
            ) : (
              <span className="tp-chip tp-chip--secondary">
                {editing.status === "published" ? "线上已发布" : "服务器已保存"}
                {lastSavedAt ? ` · ${lastSavedAt}` : ""}
              </span>
            )}
            <span className="tp-chip tp-chip--secondary tp-mono">
              {editing.pageType === "home" ? "/" : `/${editing.slug}`}
            </span>
          </div>
          <div className="adm-topbar-actions">
            <button
              type="button"
              className={`tp-btn tp-btn--sm ${splitPreview ? "tp-btn--filled" : "tp-btn--tonal"}`}
              onClick={() => setSplitPreview((v) => !v)}
            >
              <MaterialIcon name="columns" size={16} />
              <span>{splitPreview ? "关闭分屏预览" : "实时分屏预览"}</span>
            </button>
            <a
              className="tp-btn tp-btn--outlined tp-btn--sm"
              href={previewHref}
              target="_blank"
              rel="noopener noreferrer"
            >
              新窗口预览 ↗
            </a>
            <button
              type="button"
              className="tp-btn tp-btn--tonal tp-btn--sm"
              onClick={handleLoadRevisions}
            >
              历史快照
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
                disabled={saving || blockingIssues.length > 0}
                title={
                  blockingIssues.length > 0
                    ? blockingIssues.map((b) => b.label).join("；")
                    : "发布上线并刷新边缘缓存"
                }
                onClick={() => handleSavePage("published")}
              >
                {blockingIssues.length > 0 ? `需修复 ${blockingIssues.length} 项再发布` : "发布上线"}
              </button>
            ) : (
              <button
                type="button"
                className="tp-btn tp-btn--tonal tp-btn--sm"
                disabled={saving}
                onClick={() => handleSavePage("draft")}
              >
                取消公开
              </button>
            )}
          </div>
        </div>

        {/* Local Draft Recovery Banner */}
        {recoverableDraft ? (
          <div className="adm-notice adm-row adm-row--between">
            <span>检测到上次未保存的本地草稿副本，是否立即恢复？</span>
            <div className="adm-row" style={{ gap: 6 }}>
              <button
                type="button"
                className="tp-btn tp-btn--filled tp-btn--sm"
                onClick={() => {
                  setEditing(recoverableDraft);
                  setRecoverableDraft(null);
                  onToast("已恢复本地未保存草稿");
                }}
              >
                恢复草稿
              </button>
              <button
                type="button"
                className="adm-icon-chip-btn"
                onClick={() => {
                  try {
                    localStorage.removeItem(draftStorageKey(editing.id));
                  } catch {
                    // ignore
                  }
                  setRecoverableDraft(null);
                }}
              >
                丢弃
              </button>
            </div>
          </div>
        ) : null}

        {/* Revisions Drawer */}
        {showRevisions ? (
          <div className="adm-card adm-card--tonal">
            <h3 className="tp-card-title">最近 10 次保存快照</h3>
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
                        onClick={() => setDiffRevision(rev)}
                      >
                        对比差异并恢复
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        ) : null}

        <div className={`adm-split-workspace ${splitPreview ? "adm-split-workspace--active" : ""}`}>
          <div className="adm-list">
            {/* Compact Page Header Bar + Collapsible Page Metadata */}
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
                  {showMeta ? "收起页面属性 ▴" : "布局 / 排期 / 密码 / SEO ▾"}
                </button>
              </div>

              {/* Pre-publish quality checklist with Blocking vs Warning severity separation (§18, §24) */}
              <div className="adm-checklist" aria-label="发布前上线质量检查清单">
                {qualityChecks.map((item) => (
                  <span
                    key={item.id}
                    className={`tp-chip ${
                      item.severity === "blocking"
                        ? "tp-chip--error"
                        : item.severity === "warning"
                          ? "tp-chip--tertiary"
                          : "tp-chip--surface"
                    }`}
                  >
                    <MaterialIcon name={item.severity === "pass" ? "check" : "info"} size={13} />
                    <span>{item.label}</span>
                  </span>
                ))}
              </div>

              {showMeta ? (
                <>
                  <div className="adm-field-grid adm-field-grid--2">
                    <label className="adm-field">
                      <span className="adm-label">语义路径 Slug</span>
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
                        <option value="page">独立页面</option>
                        <option value="post">发布 / 文章</option>
                        {editing.pageType === "home" ? <option value="home">门户首页</option> : null}
                        {editing.pageType === "error_404" ? <option value="error_404">自定义 404</option> : null}
                      </select>
                    </label>
                  </div>

                  {/* Page-Level Layout Override + Scheduled Publish */}
                  <div className="adm-field-grid adm-field-grid--2">
                    <label className="adm-field">
                      <span className="adm-label">页面侧边栏布局覆盖</span>
                      <select
                        className="adm-select"
                        value={editing.layoutOverride ?? "inherit"}
                        onChange={(e) =>
                          setEditing({
                            ...editing,
                            layoutOverride: e.target.value as PageLayoutOverride,
                          })
                        }
                      >
                        <option value="inherit">跟随全局布局</option>
                        <option value="no_sidebar">无侧边栏纯净模式</option>
                        <option value="left_only">仅左侧边栏</option>
                        <option value="right_only">仅右侧边栏</option>
                        <option value="dual">强制双侧边栏</option>
                      </select>
                    </label>
                    {!isSpecial ? (
                      <label className="adm-field">
                        <span className="adm-label">定时上线时间</span>
                        <input
                          type="datetime-local"
                          className="adm-input tp-mono"
                          value={toDatetimeLocalValue(editing.scheduledAt)}
                          onChange={(e) =>
                            setEditing({
                              ...editing,
                              scheduledAt: e.target.value ? new Date(e.target.value).toISOString() : null,
                            })
                          }
                        />
                      </label>
                    ) : null}
                  </div>

                  {/* Cover Image + OG Image */}
                  <div className="adm-field-grid adm-field-grid--2">
                    <label className="adm-field">
                      <span className="adm-label">封面图 URL</span>
                      <div className="adm-row">
                        <input
                          className="adm-input"
                          style={{ flex: 1 }}
                          value={editing.coverUrl}
                          onChange={(e) => setEditing({ ...editing, coverUrl: e.target.value })}
                        />
                        {onOpenMediaPicker ? (
                          <button
                            type="button"
                            className="adm-icon-chip-btn"
                            onClick={() => onOpenMediaPicker((url) => setEditing({ ...editing, coverUrl: url }))}
                          >
                            媒体库
                          </button>
                        ) : null}
                      </div>
                    </label>
                    <label className="adm-field">
                      <span className="adm-label">自定义 OG 分享封面图 URL</span>
                      <div className="adm-row">
                        <input
                          className="adm-input"
                          style={{ flex: 1 }}
                          value={editing.ogImage}
                          onChange={(e) => setEditing({ ...editing, ogImage: e.target.value })}
                        />
                        {onOpenMediaPicker ? (
                          <button
                            type="button"
                            className="adm-icon-chip-btn"
                            onClick={() => onOpenMediaPicker((url) => setEditing({ ...editing, ogImage: url }))}
                          >
                            媒体库
                          </button>
                        ) : null}
                      </div>
                    </label>
                  </div>

                  <div className="adm-field-grid adm-field-grid--2">
                    <label className="adm-field">
                      <span className="adm-label">
                        SEO 标题 <span className="tp-mono">({seoTitleLen}/60)</span>
                      </span>
                      <input
                        className="adm-input"
                        value={editing.seoTitle}
                        onChange={(e) => setEditing({ ...editing, seoTitle: e.target.value })}
                      />
                    </label>
                    <label className="adm-field">
                      <span className="adm-label">
                        页面摘要 / SEO Description <span className="tp-mono">({seoDescLen}/155)</span>
                      </span>
                      <input
                        className="adm-input"
                        value={editing.seoDescription || editing.excerpt}
                        onChange={(e) =>
                          setEditing({ ...editing, excerpt: e.target.value, seoDescription: e.target.value })
                        }
                      />
                    </label>
                  </div>

                  {/* Live Social / OG Share Card Preview with Mobile Safe-Zone Crop Guide (§24) */}
                  <div className="adm-og-preview" aria-label="社交分享卡实时预览">
                    <div className="adm-row adm-row--between">
                      <span className="adm-label">社交分享卡（OG 1200×630）预览</span>
                      <span className="tp-chip tp-chip--surface tp-mono">{resolvedDomain}</span>
                    </div>
                    <div className="adm-og-frame">
                      {resolvedOgImage ? (
                        <img className="adm-og-bg-img" src={resolvedOgImage} alt="" />
                      ) : null}
                      <div className="adm-og-safezone" title="虚线框为移动端信息流裁切安全区">
                        <span className="tp-mono" style={{ fontSize: "0.7rem", opacity: 0.72 }}>
                          {resolvedDomain}/{editing.pageType === "home" ? "" : editing.slug} · 移动端安全区
                        </span>
                        <strong style={{ fontSize: "0.94rem", lineHeight: 1.3 }}>
                          {resolvedOgTitle.slice(0, 64)}
                        </strong>
                        <span style={{ fontSize: "0.78rem", opacity: 0.85, lineHeight: 1.4 }}>
                          {resolvedOgDesc.slice(0, 120)}
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Page Password Protection */}
                  {!isSpecial ? (
                    <div className="adm-field">
                      <span className="adm-label">
                        页面访问密码 {editing.passwordProtected && !clearPassword ? "（已开启加密保护）" : ""}
                      </span>
                      <div className="adm-row">
                        <input
                          type="password"
                          className="adm-input"
                          style={{ flex: 1 }}
                          placeholder={
                            editing.passwordProtected && !clearPassword
                              ? "输入新密码以替换当前密码"
                              : "留空则公开访问，填写后需凭密码解锁"
                          }
                          value={accessPasswordInput}
                          onChange={(e) => {
                            setAccessPasswordInput(e.target.value);
                            if (e.target.value) setClearPassword(false);
                          }}
                        />
                        {editing.passwordProtected && !clearPassword ? (
                          <button
                            type="button"
                            className="adm-icon-chip-btn adm-icon-chip-btn--danger"
                            onClick={() => {
                              setClearPassword(true);
                              setAccessPasswordInput("");
                            }}
                          >
                            取消密码保护
                          </button>
                        ) : null}
                      </div>
                    </div>
                  ) : null}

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
                    <>
                      <Md3Switch
                        checked={Boolean(editing.pinned)}
                        onChange={(v) => setEditing({ ...editing, pinned: v })}
                        label="在动态内容流中置顶"
                      />
                      <Md3Switch
                        checked={editing.noindex}
                        onChange={(v) => setEditing({ ...editing, noindex: v })}
                        label="禁止搜索引擎收录"
                        description="开启后该页将输出 noindex 并不再进入 sitemap.xml。"
                      />
                    </>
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
                onOpenMediaPicker={onOpenMediaPicker}
                onToast={onToast}
              />
            </div>
          </div>

          {/* Live Split Preview Pane */}
          {splitPreview ? (
            <div className="adm-preview-pane">
              <div className="adm-card" style={{ padding: 12, gap: 10 }}>
                <div className="adm-row adm-row--between">
                  <strong style={{ fontSize: "0.92rem" }}>
                    实时页面预览 {previewLoading ? "· 更新中..." : ""}
                  </strong>
                  <div className="adm-row" style={{ gap: 6 }}>
                    {(
                      [
                        { id: "desktop", label: "桌面" },
                        { id: "tablet", label: "平板 768" },
                        { id: "mobile", label: "手机 390" },
                      ] as const
                    ).map((vp) => (
                      <button
                        key={vp.id}
                        type="button"
                        className="adm-icon-chip-btn"
                        style={
                          previewViewport === vp.id
                            ? {
                                backgroundColor: "var(--md-sys-color-primary-container)",
                                color: "var(--md-sys-color-on-primary-container)",
                              }
                            : undefined
                        }
                        onClick={() => setPreviewViewport(vp.id)}
                      >
                        {vp.label}
                      </button>
                    ))}
                  </div>
                </div>
                <div className="adm-preview-viewport">
                  <iframe
                    title="页面实时预览"
                    className="adm-preview-iframe"
                    style={{ width: iframeWidth }}
                    srcDoc={previewHtml || "<p style='padding:24px;font-family:sans-serif'>正在生成预览...</p>"}
                  />
                </div>
              </div>
            </div>
          ) : null}
        </div>

        <ConfirmDialog
          open={confirmLeaveOpen}
          title="尚未保存当前修改"
          description="当前页面有尚未提交保存的修改，如果现在返回列表，未保存的更改仅保留在浏览器本地草稿中。"
          tone="primary"
          iconName="warning"
          confirmLabel="确认返回列表"
          cancelLabel="继续编辑"
          onCancel={() => setConfirmLeaveOpen(false)}
          onConfirm={() => {
            setConfirmLeaveOpen(false);
            setEditing(null);
          }}
        />

        <RevisionDiffModal
          open={Boolean(diffRevision)}
          currentPage={editing}
          revision={diffRevision}
          restoring={restoringRevision}
          onClose={() => {
            if (!restoringRevision) setDiffRevision(null);
          }}
          onConfirmRestore={(rev) => handleRestoreRevision(rev.id)}
        />
      </div>
    );
  }

  const deleteImpactItems = pendingDeletePage
    ? findPageImpactReferences([pendingDeletePage], pages, navItems)
    : [];

  return (
    <div className="adm-container">
      <div className="adm-topbar">
        <h2 className="adm-topbar-title">页面与内容区块管理</h2>
        <button
          type="button"
          className="tp-btn tp-btn--filled tp-btn--sm"
          onClick={() => setShowNewModal(true)}
        >
          + 从模板新建页面
        </button>
      </div>

      <div className="adm-card adm-card--tonal">
        <div className="adm-row adm-row--between">
          <div>
            <h3 className="tp-card-title">组件博物馆展示页</h3>
            <p className="tp-card-desc">
              公开地址 <code>/design-preview</code>。关闭后，访客访问该地址将看到 404 提示；管理员仍可通过右侧入口预览完整组件效果。
            </p>
          </div>
          <a
            className="tp-btn tp-btn--outlined tp-btn--sm"
            href="/design-preview?preview=1"
            target="_blank"
            rel="noopener noreferrer"
          >
            后台预览 ↗
          </a>
        </div>
        <Md3Switch
          checked={designPreviewPublic}
          onChange={handlePreviewVisibilityChange}
          label={designPreviewPublic ? "组件博物馆已公开访问" : "组件博物馆仅管理员可见"}
          description={savingPreviewVisibility ? "正在保存设置…" : "控制外部访客能否直接访问组件展示页。"}
        />
      </div>

      <TemplateGalleryModal
        open={showNewModal}
        templates={starterTemplates}
        onClose={() => setShowNewModal(false)}
        onCreate={handleCreateFromGallery}
      />

      {/* Search, Status Filter Chips & Sort Bar (P1 #16) */}
      <div className="adm-card adm-filter-bar">
        <div className="adm-row" style={{ gap: 10 }}>
          <input
            type="search"
            className="adm-input"
            style={{ flex: "1 1 220px" }}
            aria-label="搜索页面标题或路径"
            placeholder="按标题或路径 Slug 筛选页面…"
            value={listQuery}
            onChange={(e) => setListQuery(e.target.value)}
          />
          <select
            className="adm-select"
            style={{ width: "auto", minWidth: 140 }}
            aria-label="页面排序方式"
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as "updated" | "title" | "status")}
          >
            <option value="updated">按最近修改</option>
            <option value="title">按标题排序</option>
            <option value="status">按发布状态</option>
          </select>
        </div>
        <div className="adm-row" style={{ gap: 6 }}>
          {(
            [
              { id: "all", label: `全部 (${pages.length})` },
              { id: "published", label: "已发布" },
              { id: "draft", label: "草稿" },
              { id: "scheduled", label: "定时发布" },
              { id: "protected", label: "密码保护" },
              { id: "archived", label: "已归档" },
            ] as const
          ).map((f) => (
            <button
              key={f.id}
              type="button"
              className="adm-icon-chip-btn"
              style={
                statusFilter === f.id
                  ? {
                      backgroundColor: "var(--md-sys-color-primary-container)",
                      color: "var(--md-sys-color-on-primary-container)",
                      borderColor: "var(--md-sys-color-primary)",
                    }
                  : undefined
              }
              onClick={() => setStatusFilter(f.id)}
            >
              {f.label}
            </button>
          ))}
        </div>
      </div>

      {(() => {
        if (filteredPages.length === 0) {
          return (
            <div className="adm-card adm-card--tonal" style={{ alignItems: "flex-start" }}>
              <strong>未找到符合条件的页面</strong>
              <p className="tp-card-desc">请尝试更换搜索词或重置筛选条件。</p>
              <button
                type="button"
                className="tp-btn tp-btn--tonal tp-btn--sm"
                onClick={() => {
                  setListQuery("");
                  setStatusFilter("all");
                }}
              >
                重置筛选
              </button>
            </div>
          );
        }

        return (
      <div className="adm-list">
        {filteredPages.map((p) => {
          const isBuiltIn = p.pageType === "home" || p.pageType === "error_404";
          const isSelected = selectedPageIds.includes(p.id);
          const isScheduledFuture =
            p.status === "published" && p.scheduledAt && Date.parse(p.scheduledAt) > Date.now();
          return (
            <div key={p.id} className="adm-card">
              <div className="adm-row adm-row--between">
                <div style={{ minWidth: 0, flex: "1 1 200px" }}>
                  <div className="adm-row" style={{ gap: 8 }}>
                    <input
                      type="checkbox"
                      checked={isSelected}
                      aria-label={`选择页面 ${p.title}`}
                      onChange={() => toggleSelectPage(p.id)}
                      style={{ width: 18, height: 18, cursor: "pointer" }}
                    />
                    <strong style={{ fontSize: "1.05rem" }}>{p.title}</strong>
                    <span
                      className={`tp-chip ${
                        p.pageType === "home"
                          ? "tp-chip--primary"
                          : p.pageType === "error_404"
                            ? "tp-chip--error"
                            : isScheduledFuture
                              ? "tp-chip--secondary"
                              : p.status === "published"
                                ? "tp-chip--tertiary"
                                : "tp-chip--secondary"
                      }`}
                    >
                      {p.pageType === "home"
                        ? "门户首页"
                        : p.pageType === "error_404"
                          ? "自定义 404"
                          : isScheduledFuture
                            ? "定时发布"
                            : p.status === "published"
                              ? "已发布"
                              : p.status === "draft"
                                ? "草稿"
                                : "归档"}
                    </span>
                    {p.pinned ? <span className="tp-chip tp-chip--primary">置顶</span> : null}
                    {p.passwordProtected ? <span className="tp-chip tp-chip--tertiary">加密</span> : null}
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
                    编辑内容
                  </button>
                  <button
                    type="button"
                    className="adm-icon-chip-btn"
                    onClick={async () => {
                      await adminApi.duplicatePage(p.id);
                      await onReload();
                      onToast("已复制页面为草稿副本");
                    }}
                  >
                    复制
                  </button>
                  {!isBuiltIn ? (
                    <button
                      type="button"
                      className="adm-icon-chip-btn adm-icon-chip-btn--danger"
                      onClick={() => setPendingDeletePage(p)}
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
        );
      })()}

      <PagesBatchBar
        selectedIds={selectedPageIds}
        pages={pages}
        navItems={navItems}
        taxonomies={taxonomies}
        busy={batchBusy}
        onClearSelection={() => setSelectedPageIds([])}
        onBatchStatus={handleBatchStatus}
        onBatchExportJson={handleBatchExportJson}
        onBatchTagAssign={handleBatchTagAssign}
      />

      <ConfirmDialog
        open={Boolean(pendingDeletePage)}
        title="确认删除页面"
        description={
          pendingDeletePage
            ? `确定要永久删除页面「${pendingDeletePage.title}」（/${pendingDeletePage.slug}）吗？此操作无法撤销。`
            : ""
        }
        tone="error"
        iconName="trash"
        impactTitle={deleteImpactItems.length > 0 ? "以下位置正在引用此页面，删除后可能产生失效链接：" : undefined}
        impactItems={deleteImpactItems.length > 0 ? deleteImpactItems : undefined}
        confirmLabel="永久删除"
        loading={deletingPage}
        onCancel={() => {
          if (!deletingPage) setPendingDeletePage(null);
        }}
        onConfirm={async () => {
          if (!pendingDeletePage) return;
          setDeletingPage(true);
          try {
            await adminApi.deletePage(pendingDeletePage.id);
            setSelectedPageIds((prev) => prev.filter((id) => id !== pendingDeletePage.id));
            setPendingDeletePage(null);
            await onReload();
            onToast("页面已删除");
          } catch (err) {
            onToast(err instanceof Error ? err.message : "删除页面失败");
          } finally {
            setDeletingPage(false);
          }
        }}
      />
    </div>
  );
}
