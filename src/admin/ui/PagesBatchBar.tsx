import React, { useEffect, useMemo, useState } from "react";
import type { NavItem, PageRecord, PageStatus, Taxonomy } from "../../shared/types";
import { triggerHaptic } from "../../client/engine/haptics";
import { MaterialIcon } from "../components/Md3Controls";
import { ConfirmDialog, type ConfirmDialogOptions } from "./ConfirmDialog";
import { findPageImpactReferences } from "./SiteLaunchAuditDrawer";

export interface PagesBatchBarProps {
  selectedIds: string[];
  pages: PageRecord[];
  navItems: NavItem[];
  taxonomies: Taxonomy[];
  busy?: boolean;
  onClearSelection: () => void;
  onBatchStatus: (pageIds: string[], status: PageStatus) => void | Promise<void>;
  onBatchExportJson: (pageIds: string[]) => void | Promise<void>;
  onBatchTagAssign: (pageIds: string[], tagIds: string[]) => void | Promise<void>;
}

interface PendingConfirmAction {
  options: ConfirmDialogOptions;
  run: () => void | Promise<void>;
}

/**
 * Sticky MD3 floating multi-selection toolbar for PagesManager.
 * Supports batch publish, set draft, archive (with nav/internal-link impact guard),
 * batch tag assignment, and batch page export.
 */
export function PagesBatchBar({
  selectedIds,
  pages,
  navItems,
  taxonomies,
  busy = false,
  onClearSelection,
  onBatchStatus,
  onBatchExportJson,
  onBatchTagAssign,
}: PagesBatchBarProps) {
  const [tagMenuOpen, setTagMenuOpen] = useState(false);
  const [chosenTagIds, setChosenTagIds] = useState<string[]>([]);
  const [pendingConfirm, setPendingConfirm] = useState<PendingConfirmAction | null>(null);

  const selectedIdSet = useMemo(() => new Set(selectedIds), [selectedIds]);

  const selectedPages = useMemo(
    () => pages.filter((p) => selectedIdSet.has(p.id)),
    [pages, selectedIdSet],
  );

  // System home and 404 pages cannot be unpublished or archived.
  const statusMutablePages = useMemo(
    () => selectedPages.filter((p) => p.pageType !== "home" && p.pageType !== "error_404"),
    [selectedPages],
  );
  const protectedPages = useMemo(
    () => selectedPages.filter((p) => p.pageType === "home" || p.pageType === "error_404"),
    [selectedPages],
  );

  // Close tag popover whenever selection clears.
  useEffect(() => {
    if (selectedIds.length === 0) {
      setTagMenuOpen(false);
      setChosenTagIds([]);
      setPendingConfirm(null);
    }
  }, [selectedIds.length]);

  // Dismiss tag assignment popover on Escape when confirmation modal is not open.
  useEffect(() => {
    if (!tagMenuOpen || pendingConfirm) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        setTagMenuOpen(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [tagMenuOpen, pendingConfirm]);

  if (selectedIds.length === 0) return null;

  const mutableIds = statusMutablePages.map((p) => p.id);

  const requestStatusChange = (targetStatus: PageStatus) => {
    if (mutableIds.length === 0 || busy) return;
    triggerHaptic("tap");

    if (targetStatus === "published") {
      const incompleteNotes: string[] = [];
      for (const page of statusMutablePages) {
        const visibleBlocks = page.blocks.filter((b) => b.visible !== false);
        if (!page.title.trim()) {
          incompleteNotes.push(`路径「/${page.slug}」尚未填写页面标题`);
        } else if (visibleBlocks.length === 0) {
          incompleteNotes.push(`页面「${page.title}」当前没有可见内容区块`);
        }
      }
      if (protectedPages.length > 0) {
        incompleteNotes.push(
          `系统页面（${protectedPages.map((p) => p.title || "系统页").join("、")}）将保持原状`,
        );
      }

      if (incompleteNotes.length > 0) {
        setPendingConfirm({
          options: {
            tone: "primary",
            title: `确认批量发布 ${mutableIds.length} 个页面？`,
            description: "检测到部分选中页面内容尚不完整，你可以先确认提醒再决定是否立即发布。",
            impactTitle: "发布前提醒",
            impactItems: incompleteNotes,
            confirmLabel: "仍然批量发布",
          },
          run: () => onBatchStatus(mutableIds, "published"),
        });
        return;
      }

      void onBatchStatus(mutableIds, "published");
      return;
    }

    // For draft / archived: compute real navigation & internal-link reference impacts.
    const publishedTargets = statusMutablePages.filter((p) => p.status === "published");
    const impacts = findPageImpactReferences(publishedTargets, pages, navItems);
    if (protectedPages.length > 0) {
      impacts.push(
        `系统页面（${protectedPages.map((p) => p.title || "系统页").join("、")}）受保护，不会改变状态`,
      );
    }

    const isArchive = targetStatus === "archived";
    const actionName = isArchive ? "批量归档" : "批量设为草稿";
    const hasLinkImpact = impacts.length > (protectedPages.length > 0 ? 1 : 0);

    setPendingConfirm({
      options: {
        tone: isArchive || hasLinkImpact ? "error" : "primary",
        iconName: isArchive ? "archive" : "warning",
        title: `确认${actionName} ${mutableIds.length} 个页面？`,
        description: isArchive
          ? "归档后这些页面将立即从公开站点下线，且不会出现在文章列表与站点地图中。"
          : "转为草稿后这些页面将暂停公开访问，仅在管理后台内可见和编辑。",
        impactTitle: hasLinkImpact ? "以下公开入口引用了这些页面" : "操作范围说明",
        impactItems:
          impacts.length > 0
            ? impacts
            : [`将影响 ${mutableIds.length} 个选中页面，未发现公开导航或站内链接引用冲突。`],
        requireCheckLabel: hasLinkImpact
          ? "我已查看上方受影响的导航或站内链接，确认继续批量调整状态"
          : undefined,
        confirmLabel: `确认${actionName}`,
        confirmLoadingLabel: "正在批量更新...",
      },
      run: () => onBatchStatus(mutableIds, targetStatus),
    });
  };

  const toggleTagChoice = (tagId: string) => {
    triggerHaptic("tap");
    setChosenTagIds((prev) =>
      prev.includes(tagId) ? prev.filter((id) => id !== tagId) : [...prev, tagId],
    );
  };

  const handleApplyTags = async () => {
    if (busy) return;
    triggerHaptic("tap");
    await onBatchTagAssign(selectedIds, chosenTagIds);
    setTagMenuOpen(false);
    setChosenTagIds([]);
  };

  return (
    <>
      <div
        className="adm-batch-bar-wrap"
        role="region"
        aria-label="页面批量操作工具栏"
      >
        {/* Batch Tag Picker Popover */}
        {tagMenuOpen ? (
          <div
            className="adm-batch-bar-popover"
            role="dialog"
            aria-label="批量分配内容标签"
          >
            <div className="adm-batch-bar-popover-head">
              <strong>为已选的 {selectedIds.length} 个页面设置标签</strong>
              <button
                type="button"
                className="adm-batch-bar-icon-btn"
                aria-label="关闭标签选择面板"
                onClick={() => {
                  triggerHaptic("tap");
                  setTagMenuOpen(false);
                }}
              >
                <MaterialIcon name="close" size={16} />
              </button>
            </div>

            {taxonomies.length === 0 ? (
              <p className="adm-batch-bar-popover-empty">
                当前还没有可用的分类标签，请先在站点设置中创建标签后再分配。
              </p>
            ) : (
              <>
                <div className="adm-batch-bar-tag-chips" role="group" aria-label="可选分类标签">
                  {taxonomies.map((tax) => {
                    const active = chosenTagIds.includes(tax.id);
                    return (
                      <button
                        key={tax.id}
                        type="button"
                        aria-pressed={active}
                        className="adm-batch-bar-tag-chip"
                        data-active={active ? "true" : "false"}
                        disabled={busy}
                        onClick={() => toggleTagChoice(tax.id)}
                      >
                        <MaterialIcon name={active ? "check" : "tag"} size={14} />
                        <span>{tax.name}</span>
                      </button>
                    );
                  })}
                </div>
                <p className="adm-batch-bar-popover-hint">
                  {chosenTagIds.length === 0
                    ? "不勾选任何标签并点击应用，将清空已选页面的标签归属。"
                    : `已选 ${chosenTagIds.length} 个标签，将统一应用到当前选中的 ${selectedIds.length} 个页面。`}
                </p>
                <div className="adm-batch-bar-popover-actions">
                  <button
                    type="button"
                    className="tp-btn tp-btn--outlined tp-btn--sm"
                    disabled={busy}
                    onClick={() => {
                      triggerHaptic("tap");
                      setTagMenuOpen(false);
                    }}
                  >
                    取消
                  </button>
                  <button
                    type="button"
                    className="tp-btn tp-btn--filled tp-btn--sm"
                    disabled={busy}
                    onClick={() => {
                      void handleApplyTags();
                    }}
                  >
                    <MaterialIcon name="check" size={15} />
                    <span>
                      {chosenTagIds.length === 0
                        ? "清空选中页面标签"
                        : `应用标签（${chosenTagIds.length}）`}
                    </span>
                  </button>
                </div>
              </>
            )}
          </div>
        ) : null}

        {/* Sticky Floating Selection Bar */}
        <div className="adm-batch-bar">
          <div className="adm-batch-bar-summary">
            <span className="adm-batch-bar-count tp-mono">
              已选 {selectedIds.length} 项
            </span>
            {protectedPages.length > 0 && mutableIds.length === 0 ? (
              <span className="adm-batch-bar-note">系统页面仅支持导出与设置标签</span>
            ) : null}
          </div>

          <div className="adm-batch-bar-actions">
            <button
              type="button"
              className="tp-btn tp-btn--filled tp-btn--sm"
              disabled={busy || mutableIds.length === 0}
              onClick={() => requestStatusChange("published")}
            >
              <MaterialIcon name="rocket" size={15} />
              <span>批量发布</span>
            </button>

            <button
              type="button"
              className="tp-btn tp-btn--tonal tp-btn--sm"
              disabled={busy || mutableIds.length === 0}
              onClick={() => requestStatusChange("draft")}
            >
              <MaterialIcon name="edit" size={15} />
              <span>设为草稿</span>
            </button>

            <button
              type="button"
              className="tp-btn tp-btn--destructive tp-btn--sm"
              disabled={busy || mutableIds.length === 0}
              onClick={() => requestStatusChange("archived")}
            >
              <MaterialIcon name="archive" size={15} />
              <span>批量归档</span>
            </button>

            <button
              type="button"
              className="adm-icon-chip-btn"
              aria-expanded={tagMenuOpen}
              disabled={busy}
              onClick={() => {
                triggerHaptic("tap");
                setTagMenuOpen((prev) => !prev);
              }}
            >
              <MaterialIcon name="tag" size={15} />
              <span>设置标签</span>
            </button>

            <button
              type="button"
              className="adm-icon-chip-btn"
              disabled={busy}
              onClick={() => {
                triggerHaptic("tap");
                void onBatchExportJson(selectedIds);
              }}
            >
              <MaterialIcon name="download" size={15} />
              <span>导出选中</span>
            </button>

            <button
              type="button"
              className="adm-batch-bar-clear"
              disabled={busy}
              onClick={() => {
                triggerHaptic("tap");
                onClearSelection();
              }}
            >
              <MaterialIcon name="close" size={15} />
              <span>取消选择</span>
            </button>
          </div>
        </div>
      </div>

      <ConfirmDialog
        open={Boolean(pendingConfirm)}
        loading={busy}
        title={pendingConfirm?.options.title ?? ""}
        description={pendingConfirm?.options.description ?? ""}
        tone={pendingConfirm?.options.tone}
        iconName={pendingConfirm?.options.iconName}
        impactTitle={pendingConfirm?.options.impactTitle}
        impactItems={pendingConfirm?.options.impactItems}
        note={pendingConfirm?.options.note}
        requireCheckLabel={pendingConfirm?.options.requireCheckLabel}
        confirmLabel={pendingConfirm?.options.confirmLabel}
        confirmLoadingLabel={pendingConfirm?.options.confirmLoadingLabel}
        onCancel={() => setPendingConfirm(null)}
        onConfirm={async () => {
          const action = pendingConfirm;
          if (!action) return;
          try {
            await action.run();
          } finally {
            setPendingConfirm(null);
          }
        }}
      />
    </>
  );
}
