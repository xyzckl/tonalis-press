import React, { useEffect, useId, useMemo, useRef, useState } from "react";
import type { PageBlock, PageRecord, PageRevision } from "../../shared/types";
import { getBlockCatalogMeta } from "../../shared/blocks";
import type { IconName } from "../../shared/icons";
import { triggerHaptic } from "../../client/engine/haptics";
import { MaterialIcon } from "../components/Md3Controls";

export type RevisionBlockDiffKind =
  | "added"
  | "removed"
  | "modified"
  | "reordered"
  | "unchanged";

export interface RevisionBlockDiffEntry {
  key: string;
  kind: RevisionBlockDiffKind;
  blockId: string;
  blockTypeLabel: string;
  currentIndex: number | null;
  targetIndex: number | null;
  currentPreview: string;
  targetPreview: string;
  changeNotes: string[];
}

export interface RevisionDiffSummary {
  titleChanged: boolean;
  currentTitle: string;
  targetTitle: string;
  entries: RevisionBlockDiffEntry[];
  counts: Record<RevisionBlockDiffKind, number>;
  hasAnyChange: boolean;
}

export interface RevisionDiffModalProps {
  open: boolean;
  currentPage: PageRecord;
  revision: PageRevision | null;
  restoring?: boolean;
  onClose: () => void;
  onConfirmRestore: (revision: PageRevision) => void | Promise<void>;
}

const KIND_META: Record<
  RevisionBlockDiffKind,
  { label: string; icon: Exclude<IconName, "menu_morph"> }
> = {
  added: { label: "新增区块", icon: "plus" },
  removed: { label: "删除区块", icon: "minus" },
  modified: { label: "内容变更", icon: "edit" },
  reordered: { label: "顺序调整", icon: "sort" },
  unchanged: { label: "未变化", icon: "check_circle" },
};

function formatRevisionTime(iso: string): string {
  const ts = Date.parse(iso);
  if (Number.isNaN(ts)) return iso || "未知时间";
  return new Date(ts).toLocaleString("zh-CN", {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function getBlockTypeLabel(block: PageBlock): string {
  return getBlockCatalogMeta(block.type)?.label ?? "内容区块";
}

function truncateText(text: string, maxLen = 42): string {
  const cleaned = text.replace(/\s+/g, " ").trim();
  if (cleaned.length <= maxLen) return cleaned;
  return `${cleaned.slice(0, maxLen)}…`;
}

function summarizeBlockPreview(block: PageBlock): string {
  const sectionPrefix = block.sectionTitle?.trim()
    ? `${truncateText(block.sectionTitle, 24)} · `
    : "";

  switch (block.type) {
    case "hero":
      return `${sectionPrefix}${truncateText(block.title || "未填写首屏标题")}`;
    case "bento_grid":
      return `${sectionPrefix}包含 ${block.items.length} 张项目卡片`;
    case "markdown":
      return `${sectionPrefix}${truncateText(block.content || "空白长文内容")}`;
    case "bookmarks":
      return `${sectionPrefix}包含 ${block.items.length} 条外链书签`;
    case "gallery":
      return `${sectionPrefix}包含 ${block.items.length} 张画廊图片`;
    case "release_card":
      return `${sectionPrefix}${truncateText(`${block.version} ${block.title}`.trim() || "版本发布卡片")}`;
    case "code_card":
      return `${sectionPrefix}${truncateText(block.title || `${block.language || "代码"}片段`)}`;
    case "changelog":
      return `${sectionPrefix}包含 ${block.items.length} 条更新记录`;
    case "faq":
      return `${sectionPrefix}包含 ${block.items.length} 条常见问答`;
    case "split_feature":
      return `${sectionPrefix}${truncateText(block.title || "图文分栏介绍")}`;
    case "posts_feed":
      return `${sectionPrefix}展示最多 ${block.limit} 篇动态内容`;
    case "two_column":
      return `${sectionPrefix}${truncateText(`${block.left.title || "左栏"} / ${block.right.title || "右栏"}`)}`;
    case "metrics_grid":
      return `${sectionPrefix}包含 ${block.items.length} 项数据指标`;
    case "feature_grid":
      return `${sectionPrefix}包含 ${block.items.length} 项功能亮点`;
    case "steps_flow":
      return `${sectionPrefix}包含 ${block.items.length} 个操作步骤`;
    case "testimonials":
      return `${sectionPrefix}包含 ${block.items.length} 条用户评价`;
    case "pricing_table":
      return `${sectionPrefix}包含 ${block.plans.length} 套价格方案`;
    case "media_showcase":
      return `${sectionPrefix}包含 ${block.items.length} 项媒体展示`;
    case "download_matrix":
      return `${sectionPrefix}包含 ${block.items.length} 个平台下载项`;
    case "cta_banner":
      return `${sectionPrefix}${truncateText(block.title || "行动引导横幅")}`;
    case "comparison_table":
      return `${sectionPrefix}${block.columns.length} 列 × ${block.rows.length} 行参数对比`;
    case "grouped_faq":
      return `${sectionPrefix}包含 ${block.groups.length} 个问答分组`;
  }
}

function getCollectionCount(block: PageBlock): number | null {
  switch (block.type) {
    case "bento_grid":
    case "bookmarks":
    case "gallery":
    case "changelog":
    case "faq":
    case "metrics_grid":
    case "feature_grid":
    case "steps_flow":
    case "testimonials":
    case "media_showcase":
    case "download_matrix":
      return block.items.length;
    case "pricing_table":
      return block.plans.length;
    case "comparison_table":
      return block.rows.length;
    case "grouped_faq":
      return block.groups.length;
    case "hero":
      return block.actions.length;
    case "release_card":
      return block.highlights.length;
    case "split_feature":
      return block.bullets.length;
    default:
      return null;
  }
}

function describeBlockDifferences(
  current: PageBlock,
  target: PageBlock,
  currentIndex: number,
  targetIndex: number,
): string[] {
  const notes: string[] = [];

  if (current.type !== target.type) {
    notes.push(`区块类型将从「${getBlockTypeLabel(current)}」变为「${getBlockTypeLabel(target)}」`);
  }

  if (current.visible !== target.visible) {
    notes.push(
      target.visible
        ? "可见状态：当前隐藏 → 恢复后显示"
        : "可见状态：当前显示 → 恢复后隐藏",
    );
  }

  const curSec = (current.sectionTitle ?? "").trim();
  const tarSec = (target.sectionTitle ?? "").trim();
  if (curSec !== tarSec) {
    notes.push(`板块标题：「${curSec || "无"}」→「${tarSec || "无"}」`);
  }

  if (current.width !== target.width || current.material !== target.material) {
    notes.push("容器宽度或表面材质设置将回退到该历史版本");
  }

  const curCount = getCollectionCount(current);
  const tarCount = getCollectionCount(target);
  if (curCount !== null && tarCount !== null && curCount !== tarCount) {
    notes.push(`内部条目数量：当前 ${curCount} 项 → 恢复后 ${tarCount} 项`);
  }

  if (currentIndex !== targetIndex) {
    notes.push(`排列位置：第 ${currentIndex + 1} 位 → 第 ${targetIndex + 1} 位`);
  }

  if (notes.length === 0) {
    notes.push("区块内的文案、链接或展示选项将恢复为该历史版本内容");
  }

  return notes;
}

/**
 * Pure structural diff comparing current page state against a selected historical revision.
 */
export function computeRevisionDiff(
  currentPage: PageRecord,
  revision: PageRevision,
): RevisionDiffSummary {
  const currentBlocks = currentPage.blocks ?? [];
  const targetBlocks = revision.blocks ?? [];

  const currentById = new Map<string, { block: PageBlock; index: number }>();
  currentBlocks.forEach((block, index) => {
    currentById.set(block.id, { block, index });
  });

  const targetById = new Map<string, { block: PageBlock; index: number }>();
  targetBlocks.forEach((block, index) => {
    targetById.set(block.id, { block, index });
  });

  const entries: RevisionBlockDiffEntry[] = [];
  const counts: Record<RevisionBlockDiffKind, number> = {
    added: 0,
    removed: 0,
    modified: 0,
    reordered: 0,
    unchanged: 0,
  };

  // Walk target revision blocks first to show resulting order clearly.
  targetBlocks.forEach((targetBlock, targetIndex) => {
    const matched = currentById.get(targetBlock.id);
    const typeLabel = getBlockTypeLabel(targetBlock);
    const targetPreview = summarizeBlockPreview(targetBlock);

    if (!matched) {
      counts.added += 1;
      entries.push({
        key: `added-${targetBlock.id}-${targetIndex}`,
        kind: "added",
        blockId: targetBlock.id,
        blockTypeLabel: typeLabel,
        currentIndex: null,
        targetIndex,
        currentPreview: "",
        targetPreview,
        changeNotes: [`恢复后将在第 ${targetIndex + 1} 位重新加入此区块`],
      });
      return;
    }

    const currentPreview = summarizeBlockPreview(matched.block);
    const sameContent = JSON.stringify(matched.block) === JSON.stringify(targetBlock);
    const samePosition = matched.index === targetIndex;

    if (sameContent && samePosition) {
      counts.unchanged += 1;
      entries.push({
        key: `unchanged-${targetBlock.id}-${targetIndex}`,
        kind: "unchanged",
        blockId: targetBlock.id,
        blockTypeLabel: typeLabel,
        currentIndex: matched.index,
        targetIndex,
        currentPreview,
        targetPreview,
        changeNotes: ["内容与位置均与当前版本完全一致"],
      });
    } else if (sameContent && !samePosition) {
      counts.reordered += 1;
      entries.push({
        key: `reordered-${targetBlock.id}-${targetIndex}`,
        kind: "reordered",
        blockId: targetBlock.id,
        blockTypeLabel: typeLabel,
        currentIndex: matched.index,
        targetIndex,
        currentPreview,
        targetPreview,
        changeNotes: [
          `区块内容未变，排列位置将从第 ${matched.index + 1} 位调整至第 ${targetIndex + 1} 位`,
        ],
      });
    } else {
      counts.modified += 1;
      entries.push({
        key: `modified-${targetBlock.id}-${targetIndex}`,
        kind: "modified",
        blockId: targetBlock.id,
        blockTypeLabel: typeLabel,
        currentIndex: matched.index,
        targetIndex,
        currentPreview,
        targetPreview,
        changeNotes: describeBlockDifferences(
          matched.block,
          targetBlock,
          matched.index,
          targetIndex,
        ),
      });
    }
  });

  // Collect blocks currently present on the page that do not exist in the historical revision.
  currentBlocks.forEach((currentBlock, currentIndex) => {
    if (targetById.has(currentBlock.id)) return;
    counts.removed += 1;
    entries.push({
      key: `removed-${currentBlock.id}-${currentIndex}`,
      kind: "removed",
      blockId: currentBlock.id,
      blockTypeLabel: getBlockTypeLabel(currentBlock),
      currentIndex,
      targetIndex: null,
      currentPreview: summarizeBlockPreview(currentBlock),
      targetPreview: "",
      changeNotes: [`当前位于第 ${currentIndex + 1} 位，恢复到此历史版本后该区块将被移除`],
    });
  });

  const currentTitle = currentPage.title.trim();
  const targetTitle = revision.title.trim();
  const titleChanged = currentTitle !== targetTitle;
  const hasAnyChange =
    titleChanged ||
    counts.added > 0 ||
    counts.removed > 0 ||
    counts.modified > 0 ||
    counts.reordered > 0;

  return {
    titleChanged,
    currentTitle,
    targetTitle,
    entries,
    counts,
    hasAnyChange,
  };
}

/**
 * Accessible Revision Comparison & Restore Confirmation Modal.
 * Displays title diff, structural block-by-block diff, and snapshot safety guarantee before restoring.
 */
export function RevisionDiffModal({
  open,
  currentPage,
  revision,
  restoring = false,
  onClose,
  onConfirmRestore,
}: RevisionDiffModalProps) {
  const titleId = useId();
  const dialogRef = useRef<HTMLDivElement | null>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);
  const [onlyChanges, setOnlyChanges] = useState(false);

  const diff = useMemo(
    () => (revision ? computeRevisionDiff(currentPage, revision) : null),
    [currentPage, revision],
  );

  useEffect(() => {
    setOnlyChanges(false);
  }, [open, revision?.id]);

  useEffect(() => {
    if (!open) return;
    previousFocusRef.current =
      document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const frame = window.requestAnimationFrame(() => {
      dialogRef.current?.focus();
    });
    return () => {
      window.cancelAnimationFrame(frame);
      previousFocusRef.current?.focus();
    };
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !restoring) {
        event.preventDefault();
        onClose();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, restoring, onClose]);

  if (!open || !revision || !diff) return null;

  const visibleEntries = onlyChanges
    ? diff.entries.filter((entry) => entry.kind !== "unchanged")
    : diff.entries;

  return (
    <div
      className="adm-modal-backdrop adm-diff-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby={titleId}
      onClick={(event) => {
        if (event.target === event.currentTarget && !restoring) {
          onClose();
        }
      }}
    >
      <div
        ref={dialogRef}
        tabIndex={-1}
        className="adm-modal-dialog adm-diff-dialog"
      >
        {/* Header */}
        <div className="adm-diff-header">
          <div className="adm-diff-title-wrap">
            <span className="adm-diff-icon-badge" aria-hidden="true">
              <MaterialIcon name="compare" size={20} />
            </span>
            <div className="adm-diff-heading">
              <h3 id={titleId} className="adm-diff-title">
                历史版本变更对比
              </h3>
              <p className="adm-diff-meta">
                对比当前内容与保存于 {formatRevisionTime(revision.createdAt)} 的历史快照
              </p>
            </div>
          </div>

          <button
            type="button"
            className="adm-icon-chip-btn"
            disabled={restoring}
            aria-label="关闭版本对比窗口"
            onClick={() => {
              triggerHaptic("tap");
              onClose();
            }}
          >
            <MaterialIcon name="close" size={16} />
            <span>关闭</span>
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="adm-diff-body">
          {/* Safety reminder */}
          <div className="adm-diff-safety-banner" role="note">
            <MaterialIcon name="shield_check" size={18} />
            <span>恢复后仍会自动保留当前版本的快照，可随时再次撤销回滚</span>
          </div>

          {/* Title diff */}
          <section className="adm-diff-section" aria-label="页面标题对比">
            <div className="adm-diff-section-head">
              <strong>页面标题变化</strong>
              <span
                className={`adm-diff-kind-badge adm-diff-kind-badge--${
                  diff.titleChanged ? "modified" : "unchanged"
                }`}
              >
                <MaterialIcon
                  name={diff.titleChanged ? "edit" : "check_circle"}
                  size={13}
                />
                <span>{diff.titleChanged ? "标题有变更" : "标题未变化"}</span>
              </span>
            </div>

            {diff.titleChanged ? (
              <div className="adm-diff-title-compare">
                <div className="adm-diff-title-box adm-diff-title-box--before">
                  <span className="adm-diff-side-label">当前版本</span>
                  <strong>{diff.currentTitle || "未填写标题"}</strong>
                </div>
                <span className="adm-diff-arrow" aria-hidden="true">
                  <MaterialIcon name="arrow_forward" size={18} />
                </span>
                <div className="adm-diff-title-box adm-diff-title-box--after">
                  <span className="adm-diff-side-label">恢复后标题</span>
                  <strong>{diff.targetTitle || "未填写标题"}</strong>
                </div>
              </div>
            ) : (
              <p className="adm-diff-unchanged-note">
                当前标题与该历史版本一致：「{diff.currentTitle || "未填写标题"}」
              </p>
            )}
          </section>

          {/* Block diff counts strip */}
          <section className="adm-diff-section" aria-label="内容区块结构差异">
            <div className="adm-diff-section-head">
              <strong>
                区块结构差异（当前 {currentPage.blocks.length} 个 → 恢复后 {revision.blocks.length} 个）
              </strong>
              <button
                type="button"
                className="adm-icon-chip-btn"
                aria-pressed={onlyChanges}
                onClick={() => {
                  triggerHaptic("switch");
                  setOnlyChanges((prev) => !prev);
                }}
              >
                <MaterialIcon name="filter" size={14} />
                <span>{onlyChanges ? "显示全部区块" : "仅看有变化"}</span>
              </button>
            </div>

            <div className="adm-diff-stats" aria-label="差异分类统计">
              {(
                ["added", "removed", "modified", "reordered", "unchanged"] as const
              ).map((kind) => (
                <div
                  key={kind}
                  className={`adm-diff-stat adm-diff-stat--${kind}`}
                  data-nonzero={diff.counts[kind] > 0 ? "true" : "false"}
                >
                  <span className="adm-diff-stat-label">{KIND_META[kind].label}</span>
                  <strong className="adm-diff-stat-val tp-mono">{diff.counts[kind]}</strong>
                </div>
              ))}
            </div>

            {/* Block diff items */}
            {visibleEntries.length === 0 ? (
              <div className="adm-diff-empty">
                <MaterialIcon name="check_circle" size={18} />
                <span>
                  {onlyChanges
                    ? "该历史版本的全部内容区块与当前版本一致，没有区块差异。"
                    : "该页面当前版本与历史版本均不含内容区块。"}
                </span>
              </div>
            ) : (
              <ul className="adm-diff-list">
                {visibleEntries.map((entry) => {
                  const meta = KIND_META[entry.kind];
                  return (
                    <li
                      key={entry.key}
                      className={`adm-diff-item adm-diff-item--${entry.kind}`}
                    >
                      <div className="adm-diff-item-top">
                        <div className="adm-diff-item-main">
                          <span
                            className={`adm-diff-kind-badge adm-diff-kind-badge--${entry.kind}`}
                          >
                            <MaterialIcon name={meta.icon} size={13} />
                            <span>{meta.label}</span>
                          </span>
                          <strong className="adm-diff-block-name">
                            {entry.blockTypeLabel}
                          </strong>
                        </div>
                        <span className="adm-diff-pos tp-mono">
                          {entry.kind === "added" && entry.targetIndex !== null
                            ? `恢复后第 ${entry.targetIndex + 1} 位`
                            : entry.kind === "removed" && entry.currentIndex !== null
                              ? `原第 ${entry.currentIndex + 1} 位`
                              : entry.currentIndex !== null && entry.targetIndex !== null
                                ? entry.currentIndex === entry.targetIndex
                                  ? `第 ${entry.targetIndex + 1} 位`
                                  : `第 ${entry.currentIndex + 1} 位 → 第 ${entry.targetIndex + 1} 位`
                                : ""}
                        </span>
                      </div>

                      {entry.kind === "modified" ? (
                        <div className="adm-diff-preview-pair">
                          <div className="adm-diff-preview-line">
                            <span className="adm-diff-preview-tag">当前</span>
                            <span>{entry.currentPreview}</span>
                          </div>
                          <div className="adm-diff-preview-line">
                            <span className="adm-diff-preview-tag">恢复后</span>
                            <span>{entry.targetPreview}</span>
                          </div>
                        </div>
                      ) : (
                        <p className="adm-diff-preview-single">
                          {entry.targetPreview || entry.currentPreview}
                        </p>
                      )}

                      <ul className="adm-diff-notes">
                        {entry.changeNotes.map((note, idx) => (
                          <li key={`${entry.key}-note-${idx}`}>{note}</li>
                        ))}
                      </ul>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>
        </div>

        {/* Footer */}
        <div className="adm-diff-footer">
          <span className="adm-diff-footer-hint">
            {diff.hasAnyChange
              ? "请确认以上差异无误后再执行恢复。"
              : "当前内容与该历史快照完全一致，无需重复恢复。"}
          </span>
          <div className="adm-row" style={{ gap: 8 }}>
            <button
              type="button"
              className="tp-btn tp-btn--outlined tp-btn--sm"
              disabled={restoring}
              onClick={() => {
                triggerHaptic("tap");
                onClose();
              }}
            >
              取消
            </button>
            <button
              type="button"
              className="tp-btn tp-btn--filled tp-btn--sm"
              disabled={restoring || !diff.hasAnyChange}
              onClick={() => {
                triggerHaptic("tap");
                void onConfirmRestore(revision);
              }}
            >
              <MaterialIcon name={restoring ? "loader" : "history"} size={16} />
              <span>{restoring ? "正在恢复版本..." : "确认恢复到此版本"}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
