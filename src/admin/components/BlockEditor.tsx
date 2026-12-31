import React, { useMemo, useRef, useState } from "react";
import type {
  BentoGridBlock,
  BentoItem,
  BlockType,
  BookmarkItem,
  BookmarksBlock,
  ChangelogBlock,
  ChangelogItem,
  CodeCardBlock,
  ContainerTone,
  ExpressiveShape,
  FaqBlock,
  FaqItem,
  GalleryBlock,
  GalleryItem,
  HeroBlock,
  MarkdownBlock,
  PageBlock,
  PostsFeedBlock,
  ReleaseCardBlock,
  SplitFeatureBlock,
  TwoColumnBlock,
  TwoColumnSlot,
  WidthPreset,
} from "../../shared/types";
import { formatLocalDateInputValue } from "../../shared/date";
import { renderMarkdownContainerized } from "../../shared/markdown";
import {
  ALL_BLOCK_CATALOG,
  BLOCK_CATEGORIES,
  createExtendedDefaultBlock,
  getBlockCatalogMeta,
  isExtendedBlockType,
  type BlockCategory,
} from "../../shared/blocks";
import { adminApi } from "../api";
import { ExtendedBlockEditorDispatcher, MaterialSelect } from "../blocks";
import { IconPickerPro } from "./IconPickerPro";
import { MaterialIcon, ShapeSelector } from "./Md3Controls";
import { compressImageForUpload } from "../utils/image-compress";

export function createDefaultBlock(type: BlockType): PageBlock {
  if (isExtendedBlockType(type)) {
    return createExtendedDefaultBlock(type);
  }
  const id = `blk-${crypto.randomUUID().slice(0, 8)}`;
  switch (type) {
    case "hero":
      return {
        id,
        type: "hero",
        visible: true,
        width: "wide",
        avatarText: "TP",
        avatarShape: "cookie-8",
        eyebrow: "FEATURED",
        title: "区块主标题",
        subtitle: "在这里填写简短副标题",
        description: "",
        tone: "primary",
        actions: [{ label: "立即探索", href: "/", style: "filled" }],
      };
    case "bento_grid":
      return {
        id,
        type: "bento_grid",
        visible: true,
        width: "wide",
        sectionTitle: "精选项目",
        columnsDesktop: 3,
        tailBehavior: "align-left",
        items: [
          {
            id: `bi-${crypto.randomUUID().slice(0, 6)}`,
            visible: true,
            title: "项目卡片",
            description: "简短说明内容。",
            href: "/",
            iconText: "✦",
            iconShape: "soft-burst",
            span: 1,
            tone: "surface",
          },
        ],
      };
    case "markdown":
      return {
        id,
        type: "markdown",
        visible: true,
        width: "wide",
        showToc: true,
        content: "## 小节标题\n\n在这里编写 Markdown 正文，图片、引用、代码与表格都会自动封装为 MD3 容器。",
      };
    case "bookmarks":
      return {
        id,
        type: "bookmarks",
        visible: true,
        width: "wide",
        sectionTitle: "精选书签",
        columnsDesktop: 3,
        items: [
          {
            id: `bm-${crypto.randomUUID().slice(0, 6)}`,
            visible: true,
            title: "资源名称",
            url: "https://m3.material.io",
            domain: "m3.material.io",
            description: "资源简介。",
            iconText: "M3",
          },
        ],
      };
    case "gallery":
      return {
        id,
        type: "gallery",
        visible: true,
        width: "wide",
        sectionTitle: "画廊展示",
        columnsDesktop: 3,
        items: [
          {
            id: `gal-${crypto.randomUUID().slice(0, 6)}`,
            visible: true,
            src: "/og/home.svg",
            alt: "图片说明",
            caption: "点击可放大灯箱预览",
            aspect: "auto",
            shape: "concentric",
          },
        ],
      };
    case "release_card":
      return {
        id,
        type: "release_card",
        visible: true,
        width: "standard",
        version: "v1.0.0",
        versionShape: "cookie-8",
        releaseDate: formatLocalDateInputValue(),
        title: "新版本发布",
        summary: "主要更新内容概述。",
        highlights: ["更新亮点 1", "更新亮点 2"],
        checksumLabel: "SHA-256",
        checksum: "",
        primaryCta: { label: "立即下载", href: "https://example.com", external: true, style: "filled" },
        tone: "tertiary",
      };
    case "code_card":
      return {
        id,
        type: "code_card",
        visible: true,
        width: "standard",
        title: "快速命令",
        language: "bash",
        code: "npm run dev",
        caption: "",
      };
    case "changelog":
      return {
        id,
        type: "changelog",
        visible: true,
        width: "standard",
        sectionTitle: "更新日志",
        items: [
          {
            id: `log-${crypto.randomUUID().slice(0, 6)}`,
            visible: true,
            date: formatLocalDateInputValue(),
            title: "新动态标题",
            summary: "详细说明内容。",
            level: "secondary",
            badge: "更新",
          },
        ],
      };
    case "faq":
      return {
        id,
        type: "faq",
        visible: true,
        width: "standard",
        sectionTitle: "常见问题",
        items: [
          {
            id: `faq-${crypto.randomUUID().slice(0, 6)}`,
            visible: true,
            question: "这里填写常见问题？",
            answer: "这里填写详细解答。",
            defaultOpen: false,
          },
        ],
      };
    case "split_feature":
      return {
        id,
        type: "split_feature",
        visible: true,
        width: "wide",
        mediaUrl: "/og/home.svg",
        mediaAlt: "特性配图",
        mediaShape: "concentric",
        mediaPosition: "left",
        eyebrow: "HIGHLIGHT",
        title: "核心特性标题",
        description: "在这里介绍产品或项目的亮点。",
        bullets: ["特点一", "特点二"],
        tone: "surface",
      };
    case "posts_feed":
      return {
        id,
        type: "posts_feed",
        visible: true,
        width: "wide",
        sectionTitle: "最新动态",
        filterType: "all",
        limit: 6,
        columnsDesktop: 2,
        showFilterChips: true,
        showExcerpt: true,
        showDate: true,
      };
    case "two_column":
      return {
        id,
        type: "two_column",
        visible: true,
        width: "wide",
        sectionTitle: "双栏内容",
        ratio: "1:1",
        left: {
          eyebrow: "左侧内容",
          title: "第一栏标题",
          body: "在这里编写第一栏内容。",
          tone: "primary",
        },
        right: {
          eyebrow: "右侧内容",
          title: "第二栏标题",
          body: "在这里编写第二栏内容。",
          tone: "secondary",
        },
      };
  }
}

export function BlockEditor({
  blocks,
  onChange,
  r2Enabled,
  onOpenMediaPicker,
  onToast,
}: {
  blocks: PageBlock[];
  onChange: (next: PageBlock[]) => void;
  r2Enabled: boolean;
  onOpenMediaPicker?: (onSelect: (url: string) => void) => void;
  onToast: (msg: string) => void;
}) {
  const [expandedIds, setExpandedIds] = useState<Record<string, boolean>>(() => {
    const init: Record<string, boolean> = {};
    if (blocks[0]) init[blocks[0].id] = true;
    return init;
  });
  const [showPicker, setShowPicker] = useState(false);
  const [pickerCategory, setPickerCategory] = useState<"全部" | BlockCategory>("全部");
  const [insertAtIndex, setInsertAtIndex] = useState<number | null>(null);
  const [mdPreviewMap, setMdPreviewMap] = useState<Record<string, boolean>>({});
  const [dragIdx, setDragIdx] = useState<number | null>(null);
  const [dragOverIdx, setDragOverIdx] = useState<number | null>(null);

  const visibleCatalog =
    pickerCategory === "全部"
      ? ALL_BLOCK_CATALOG
      : ALL_BLOCK_CATALOG.filter((item) => item.category === pickerCategory);

  const toggleExpand = (id: string) =>
    setExpandedIds((prev) => ({ ...prev, [id]: !prev[id] }));

  const allExpanded = blocks.length > 0 && blocks.every((b) => Boolean(expandedIds[b.id]));
  const toggleAllBlocks = () => {
    const nextState: Record<string, boolean> = {};
    for (const b of blocks) nextState[b.id] = !allExpanded;
    setExpandedIds(nextState);
  };

  const updateBlock = (index: number, nextBlock: PageBlock) => {
    const copy = [...blocks];
    copy[index] = nextBlock;
    onChange(copy);
  };

  const moveBlock = (index: number, dir: -1 | 1) => {
    const target = index + dir;
    if (target < 0 || target >= blocks.length) return;
    const copy = [...blocks];
    const [item] = copy.splice(index, 1);
    copy.splice(target, 0, item!);
    onChange(copy);
  };

  const duplicateBlock = (index: number) => {
    const orig = blocks[index];
    if (!orig) return;
    const cloned = JSON.parse(JSON.stringify(orig)) as PageBlock;
    cloned.id = `blk-${crypto.randomUUID().slice(0, 8)}`;
    const copy = [...blocks];
    copy.splice(index + 1, 0, cloned);
    onChange(copy);
    setExpandedIds((prev) => ({ ...prev, [cloned.id]: true }));
  };

  const removeBlock = (index: number) => {
    const copy = blocks.filter((_, i) => i !== index);
    onChange(copy);
  };

  const addBlock = (type: BlockType) => {
    const created = createDefaultBlock(type);
    if (insertAtIndex !== null && insertAtIndex >= 0 && insertAtIndex <= blocks.length) {
      const copy = [...blocks];
      copy.splice(insertAtIndex, 0, created);
      onChange(copy);
    } else {
      onChange([...blocks, created]);
    }
    setExpandedIds((prev) => ({ ...prev, [created.id]: true }));
    setShowPicker(false);
    setInsertAtIndex(null);
  };

  const handleR2Upload = async (
    file: File | undefined,
    onUrl: (url: string) => void,
  ) => {
    if (!file) return;
    try {
      const optimized = await compressImageForUpload(file);
      const res = await adminApi.uploadMedia(optimized);
      onUrl(res.url);
      onToast(
        optimized.size < file.size
          ? `图片已压缩并上传至 R2（${Math.round(optimized.size / 1024)} KB）`
          : "图片已上传至 R2",
      );
    } catch (err) {
      onToast(err instanceof Error ? err.message : "上传失败");
    }
  };

  const reorderBlock = (from: number, to: number) => {
    if (from === to || from < 0 || to < 0 || from >= blocks.length || to >= blocks.length) return;
    const copy = [...blocks];
    const [moved] = copy.splice(from, 1);
    copy.splice(to, 0, moved!);
    onChange(copy);
  };

  return (
    <div className="adm-list">
      {/* Quick Visual Outline Strip + One-Click Expand/Collapse */}
      <div className="adm-row adm-row--between">
        <strong>页面内容区块流（共 {blocks.length} 个）</strong>
        <div className="adm-row" style={{ gap: 6 }}>
          {blocks.length > 1 ? (
            <button type="button" className="adm-icon-chip-btn" onClick={toggleAllBlocks}>
              {allExpanded ? "全部收起" : "全部展开"}
            </button>
          ) : null}
          <button
            type="button"
            className="tp-btn tp-btn--filled tp-btn--sm"
            onClick={() => {
              setInsertAtIndex(null);
              setShowPicker((v) => !v);
            }}
          >
            {showPicker ? "关闭区块库" : "+ 添加内容区块"}
          </button>
        </div>
      </div>

      {blocks.length > 1 ? (
        <div className="adm-row" style={{ gap: 6 }}>
          {blocks.map((blk, i) => {
            const active = Boolean(expandedIds[blk.id]);
            const label = getBlockCatalogMeta(blk.type)?.label ?? blk.type;
            return (
              <button
                key={blk.id}
                type="button"
                className="adm-icon-chip-btn"
                style={
                  active
                    ? {
                        backgroundColor: "var(--md-sys-color-primary-container)",
                        color: "var(--md-sys-color-on-primary-container)",
                        borderColor: "var(--md-sys-color-primary)",
                      }
                    : undefined
                }
                onClick={() => {
                  setExpandedIds((prev) => ({ ...prev, [blk.id]: true }));
                  document.getElementById(`adm-blk-${blk.id}`)?.scrollIntoView({ behavior: "smooth", block: "nearest" });
                }}
              >
                {i + 1}. {label}
              </button>
            );
          })}
        </div>
      ) : null}

      {showPicker ? (
        <div className="adm-card adm-card--tonal">
          <div className="adm-row adm-row--between">
            <strong>
              {insertAtIndex !== null ? `在第 ${insertAtIndex} 个区块后插入：` : `选择要添加的内容区块（共 ${ALL_BLOCK_CATALOG.length} 类）：`}
            </strong>
            <button
              type="button"
              className="adm-icon-chip-btn"
              onClick={() => {
                setShowPicker(false);
                setInsertAtIndex(null);
              }}
            >
              取消
            </button>
          </div>
          <div className="adm-row" style={{ gap: 6 }} role="tablist" aria-label="内容区块分类">
            {(["全部", ...BLOCK_CATEGORIES] as const).map((cat) => (
              <button
                key={cat}
                type="button"
                className="adm-icon-chip-btn"
                aria-selected={pickerCategory === cat}
                style={
                  pickerCategory === cat
                    ? {
                        backgroundColor: "var(--md-sys-color-primary-container)",
                        color: "var(--md-sys-color-on-primary-container)",
                        borderColor: "var(--md-sys-color-primary)",
                      }
                    : undefined
                }
                onClick={() => setPickerCategory(cat)}
              >
                {cat}
              </button>
            ))}
          </div>
          <div className="adm-preset-grid">
            {visibleCatalog.map((p) => (
              <button
                key={p.type}
                type="button"
                className="adm-preset-btn"
                onClick={() => addBlock(p.type)}
                title={p.usageHint}
              >
                <div className="adm-row" style={{ gap: 6 }}>
                  <MaterialIcon name={p.iconName === "menu_morph" ? "menu" : p.iconName} size={16} />
                  <strong style={{ fontSize: "0.88rem" }}>{p.label}</strong>
                </div>
                <span style={{ fontSize: "0.76rem", opacity: 0.78 }}>{p.description}</span>
              </button>
            ))}
          </div>
        </div>
      ) : null}

      {blocks.length === 0 ? (
        <div className="adm-notice">当前页面还没有任何区块，点击上方「+ 添加内容区块」开始组合页面。</div>
      ) : null}

      {blocks.map((block, idx) => {
        const isExpanded = Boolean(expandedIds[block.id]);
        const presetLabel = getBlockCatalogMeta(block.type)?.label ?? block.type;
        const summary =
          block.sectionTitle ||
          ("title" in block && typeof block.title === "string" ? block.title : "") ||
          presetLabel;

        return (
          <div
            id={`adm-blk-${block.id}`}
            key={block.id}
            className="adm-block-card"
            data-hidden={block.visible === false ? "true" : "false"}
            data-dragging={dragIdx === idx ? "true" : "false"}
            data-drag-over={dragOverIdx === idx && dragIdx !== idx ? "true" : "false"}
            onDragOver={(e) => {
              if (dragIdx === null) return;
              e.preventDefault();
              if (dragOverIdx !== idx) setDragOverIdx(idx);
            }}
            onDrop={(e) => {
              e.preventDefault();
              if (dragIdx !== null) reorderBlock(dragIdx, idx);
              setDragIdx(null);
              setDragOverIdx(null);
            }}
            onDragEnd={() => {
              setDragIdx(null);
              setDragOverIdx(null);
            }}
          >
            <div className="adm-block-head">
              <div className="adm-block-head-left">
                <span
                  className="adm-drag-handle"
                  draggable
                  title="拖拽排序区块"
                  onDragStart={(e) => {
                    setDragIdx(idx);
                    e.dataTransfer.effectAllowed = "move";
                    e.dataTransfer.setData("text/plain", String(idx));
                  }}
                >
                  <MaterialIcon name="drag" size={16} />
                </span>
                <button
                  type="button"
                  className="adm-icon-chip-btn"
                  onClick={() => toggleExpand(block.id)}
                  aria-expanded={isExpanded}
                  aria-label={isExpanded ? "收起区块" : "展开区块"}
                >
                  <MaterialIcon name={isExpanded ? "chevron_down" : "chevron_right"} size={15} />
                </button>
                <span className="tp-chip tp-chip--secondary">{presetLabel}</span>
                <strong style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                  {summary}
                </strong>
              </div>

              <div className="adm-row" style={{ gap: 6 }}>
                <button
                  type="button"
                  className="adm-icon-chip-btn"
                  title="显示/隐藏此区块"
                  onClick={() => updateBlock(idx, { ...block, visible: !block.visible })}
                >
                  {block.visible === false ? "已隐藏" : "显示中"}
                </button>
                <button
                  type="button"
                  className="adm-icon-chip-btn"
                  disabled={idx === 0}
                  onClick={() => moveBlock(idx, -1)}
                  title="上移"
                  aria-label="上移区块"
                >
                  <MaterialIcon name="arrow_up" size={15} />
                </button>
                <button
                  type="button"
                  className="adm-icon-chip-btn"
                  disabled={idx === blocks.length - 1}
                  onClick={() => moveBlock(idx, 1)}
                  title="下移"
                  aria-label="下移区块"
                >
                  <MaterialIcon name="arrow_down" size={15} />
                </button>
                <button
                  type="button"
                  className="adm-icon-chip-btn"
                  onClick={() => {
                    setInsertAtIndex(idx + 1);
                    setShowPicker(true);
                  }}
                  title="在此区块下方插入新区块"
                >
                  +下插
                </button>
                <button
                  type="button"
                  className="adm-icon-chip-btn"
                  onClick={() => duplicateBlock(idx)}
                  title="复制区块"
                >
                  复制
                </button>
                <button
                  type="button"
                  className="adm-icon-chip-btn adm-icon-chip-btn--danger"
                  onClick={() => removeBlock(idx)}
                  title="删除区块"
                >
                  删
                </button>
              </div>
            </div>

            {isExpanded ? (
              <div className="adm-block-body">
                {/* Common Section Fields */}
                <div className="adm-field-grid adm-field-grid--3">
                  <label className="adm-field">
                    <span className="adm-label">分段标题</span>
                    <input
                      className="adm-input"
                      value={block.sectionTitle ?? ""}
                      onChange={(e) => updateBlock(idx, { ...block, sectionTitle: e.target.value })}
                    />
                  </label>
                  <label className="adm-field">
                    <span className="adm-label">宽度档位</span>
                    <select
                      className="adm-select"
                      value={block.width ?? "standard"}
                      onChange={(e) =>
                        updateBlock(idx, { ...block, width: e.target.value as WidthPreset })
                      }
                    >
                      <option value="narrow">窄幅阅读</option>
                      <option value="standard">标准居中</option>
                      <option value="wide">宽幅展示</option>
                    </select>
                  </label>
                  <MaterialSelect
                    value={block.material}
                    onChange={(material) => updateBlock(idx, { ...block, material })}
                  />
                </div>

                {/* Type-specific fields */}
                {block.type === "hero" ? (
                  <HeroFields
                    block={block}
                    onChange={(b) => updateBlock(idx, b)}
                    r2Enabled={r2Enabled}
                    onOpenMediaPicker={onOpenMediaPicker}
                    onUpload={handleR2Upload}
                  />
                ) : null}

                {block.type === "bento_grid" ? (
                  <BentoFields block={block} onChange={(b) => updateBlock(idx, b)} />
                ) : null}

                {block.type === "markdown" ? (
                  <MarkdownFields
                    block={block}
                    previewOpen={Boolean(mdPreviewMap[block.id])}
                    onTogglePreview={() =>
                      setMdPreviewMap((prev) => ({ ...prev, [block.id]: !prev[block.id] }))
                    }
                    r2Enabled={r2Enabled}
                    onOpenMediaPicker={onOpenMediaPicker}
                    onUpload={handleR2Upload}
                    onChange={(b) => updateBlock(idx, b)}
                  />
                ) : null}

                {block.type === "bookmarks" ? (
                  <BookmarksFields block={block} onChange={(b) => updateBlock(idx, b)} />
                ) : null}

                {block.type === "gallery" ? (
                  <GalleryFields
                    block={block}
                    onChange={(b) => updateBlock(idx, b)}
                    r2Enabled={r2Enabled}
                    onOpenMediaPicker={onOpenMediaPicker}
                    onUpload={handleR2Upload}
                  />
                ) : null}

                {block.type === "release_card" ? (
                  <ReleaseFields block={block} onChange={(b) => updateBlock(idx, b)} />
                ) : null}

                {block.type === "code_card" ? (
                  <CodeFields block={block} onChange={(b) => updateBlock(idx, b)} />
                ) : null}

                {block.type === "changelog" ? (
                  <ChangelogFields block={block} onChange={(b) => updateBlock(idx, b)} />
                ) : null}

                {block.type === "faq" ? (
                  <FaqFields block={block} onChange={(b) => updateBlock(idx, b)} />
                ) : null}

                {block.type === "split_feature" ? (
                  <SplitFields
                    block={block}
                    onChange={(b) => updateBlock(idx, b)}
                    r2Enabled={r2Enabled}
                    onOpenMediaPicker={onOpenMediaPicker}
                    onUpload={handleR2Upload}
                  />
                ) : null}

                {block.type === "posts_feed" ? (
                  <PostsFeedFields block={block} onChange={(next) => updateBlock(idx, next)} />
                ) : null}

                {block.type === "two_column" ? (
                  <TwoColumnFields block={block} onChange={(next) => updateBlock(idx, next)} />
                ) : null}

                {isExtendedBlockType(block.type) ? (
                  <ExtendedBlockEditorDispatcher
                    block={block}
                    onChange={(next) => updateBlock(idx, next)}
                    r2Enabled={r2Enabled}
                    onOpenMediaPicker={onOpenMediaPicker}
                    onUpload={handleR2Upload}
                  />
                ) : null}
              </div>
            ) : null}
          </div>
        );
      })}

      <div>
        <button
          type="button"
          className="tp-btn tp-btn--tonal"
          style={{ width: "100%" }}
          onClick={() => {
            setInsertAtIndex(null);
            setShowPicker((v) => !v);
          }}
        >
          {showPicker ? "收起内容区块选择器" : `+ 添加内容区块（共 ${ALL_BLOCK_CATALOG.length} 类）`}
        </button>
      </div>

      {showPicker ? (
        <div className="adm-card adm-card--tonal">
          <div className="adm-label">选择要添加的内容区块（共 {ALL_BLOCK_CATALOG.length} 类，按用途分类）</div>
          <div className="adm-preset-grid">
            {visibleCatalog.map((preset) => (
              <button
                key={preset.type}
                type="button"
                className="adm-preset-btn"
                onClick={() => addBlock(preset.type)}
                title={preset.usageHint}
              >
                <div className="adm-row" style={{ gap: 6 }}>
                  <MaterialIcon name={preset.iconName === "menu_morph" ? "menu" : preset.iconName} size={16} />
                  <strong style={{ fontSize: "0.9rem" }}>{preset.label}</strong>
                </div>
                <span style={{ fontSize: "0.78rem", opacity: 0.8 }}>{preset.description}</span>
              </button>
            ))}
          </div>
        </div>
      ) : null}
    </div>
  );
}

/* ==================== Individual Container Field Editors ==================== */

const TONE_META: Record<ContainerTone, { label: string; usage: string }> = {
  surface: { label: "常规表面", usage: "普通正文、列表与通用卡片" },
  primary: { label: "重点主题色", usage: "首屏封面或单屏最强视觉焦点" },
  secondary: { label: "柔和次级色", usage: "辅助信息分组与次要说明区" },
  tertiary: { label: "点睛强调色", usage: "版本发布、精选角标与亮点强调" },
  error: { label: "警示提醒色", usage: "风险提示、重要通知或限制说明" },
};

function TonePreviewStrip({
  tone,
  title,
  ctaLabel,
}: {
  tone: ContainerTone;
  title?: string;
  ctaLabel?: string;
}) {
  const meta = TONE_META[tone] ?? TONE_META.surface;
  return (
    <div className={`adm-tone-preview-strip tp-tone--${tone}`} aria-label={`容器色调预览：${meta.label}`}>
      <div style={{ display: "flex", flexDirection: "column", gap: 2, minWidth: 0 }}>
        <strong style={{ fontSize: "0.84rem" }}>
          {title?.trim() || meta.label}
        </strong>
        <span style={{ fontSize: "0.75rem", color: "var(--tp-card-muted)", opacity: 0.92 }}>
          {meta.label} · {meta.usage}
        </span>
      </div>
      <div className="adm-row" style={{ gap: 6 }}>
        <span className="tp-chip tp-chip--surface tp-mono">{tone}</span>
        {ctaLabel ? (
          <span className="tp-btn tp-btn--filled tp-btn--sm" style={{ pointerEvents: "none" }}>
            {ctaLabel}
          </span>
        ) : null}
      </div>
    </div>
  );
}

function HeroFields({
  block,
  onChange,
  r2Enabled,
  onOpenMediaPicker,
  onUpload,
}: {
  block: HeroBlock;
  onChange: (b: HeroBlock) => void;
  r2Enabled: boolean;
  onOpenMediaPicker?: (onSelect: (url: string) => void) => void;
  onUpload: (f: File | undefined, cb: (url: string) => void) => void;
}) {
  return (
    <div className="adm-list">
      <div className="adm-field-grid adm-field-grid--2">
        <label className="adm-field">
          <span className="adm-label">主标题</span>
          <input
            className="adm-input"
            value={block.title}
            onChange={(e) => onChange({ ...block, title: e.target.value })}
          />
        </label>
        <label className="adm-field">
          <span className="adm-label">顶部 Eyebrow 标签</span>
          <input
            className="adm-input"
            value={block.eyebrow ?? ""}
            onChange={(e) => onChange({ ...block, eyebrow: e.target.value })}
          />
        </label>
      </div>
      <label className="adm-field">
        <span className="adm-label">副标题</span>
        <input
          className="adm-input"
          value={block.subtitle ?? ""}
          onChange={(e) => onChange({ ...block, subtitle: e.target.value })}
        />
      </label>
      <label className="adm-field">
        <span className="adm-label">详细简介</span>
        <textarea
          className="adm-textarea"
          value={block.description ?? ""}
          onChange={(e) => onChange({ ...block, description: e.target.value })}
        />
      </label>
      <div className="adm-field-grid adm-field-grid--2">
        <label className="adm-field">
          <span className="adm-label">头像 / Logo 图片 URL</span>
          <div className="adm-row">
            <input
              className="adm-input"
              style={{ flex: 1 }}
              value={block.avatarUrl ?? ""}
              onChange={(e) => onChange({ ...block, avatarUrl: e.target.value })}
            />
            {onOpenMediaPicker ? (
              <button
                type="button"
                className="adm-icon-chip-btn"
                onClick={() => onOpenMediaPicker((url) => onChange({ ...block, avatarUrl: url }))}
              >
                媒体库
              </button>
            ) : null}
            {r2Enabled ? (
              <label className="adm-icon-chip-btn">
                上传
                <input
                  type="file"
                  accept="image/*"
                  hidden
                  onChange={(e) =>
                    onUpload(e.target.files?.[0], (url) => onChange({ ...block, avatarUrl: url }))
                  }
                />
              </label>
            ) : null}
          </div>
        </label>
        <label className="adm-field">
          <span className="adm-label">无图时文字徽标 / 色块角色</span>
          <div className="adm-row">
            <input
              className="adm-input"
              style={{ maxWidth: 100 }}
              value={block.avatarText ?? ""}
              onChange={(e) => onChange({ ...block, avatarText: e.target.value })}
              placeholder="TP"
            />
            <select
              className="adm-select"
              value={block.tone}
              onChange={(e) => onChange({ ...block, tone: e.target.value as HeroBlock["tone"] })}
            >
              <option value="primary">Primary Container</option>
              <option value="tertiary">Tertiary Container</option>
              <option value="surface">Surface Container</option>
            </select>
          </div>
        </label>
      </div>
      <TonePreviewStrip
        tone={block.tone}
        title={block.title}
        ctaLabel={block.actions[0]?.label}
      />
      <div className="adm-field">
        <span className="adm-label">头像钝角多边形外框</span>
        <ShapeSelector
          value={block.avatarShape}
          onChange={(s) => onChange({ ...block, avatarShape: s as ExpressiveShape })}
        />
      </div>
      <div className="adm-field">
        <div className="adm-row adm-row--between">
          <span className="adm-label">CTA 按钮</span>
          <button
            type="button"
            className="adm-icon-chip-btn"
            onClick={() =>
              onChange({
                ...block,
                actions: [...block.actions, { label: "新按钮", href: "/", style: "tonal" }],
              })
            }
          >
            + 添加按钮
          </button>
        </div>
        {block.actions.map((act, i) => (
          <div key={i} className="adm-row">
            <input
              className="adm-input"
              style={{ flex: "1 1 120px" }}
              value={act.label}
              onChange={(e) => {
                const next = [...block.actions];
                next[i] = { ...act, label: e.target.value };
                onChange({ ...block, actions: next });
              }}
              placeholder="按钮文字"
            />
            <input
              className="adm-input"
              style={{ flex: "2 1 160px" }}
              value={act.href}
              onChange={(e) => {
                const next = [...block.actions];
                next[i] = { ...act, href: e.target.value };
                onChange({ ...block, actions: next });
              }}
              placeholder="链接 URL"
            />
            <select
              className="adm-select"
              style={{ width: 110 }}
              value={act.style ?? "filled"}
              onChange={(e) => {
                const next = [...block.actions];
                next[i] = { ...act, style: e.target.value as "filled" | "tonal" | "outlined" };
                onChange({ ...block, actions: next });
              }}
            >
              <option value="filled">主按钮</option>
              <option value="tonal">柔和按钮</option>
              <option value="outlined">描边</option>
            </select>
            <button
              type="button"
              className="adm-icon-chip-btn adm-icon-chip-btn--danger"
              onClick={() =>
                onChange({ ...block, actions: block.actions.filter((_, idx) => idx !== i) })
              }
            >
              删
            </button>
          </div>
        ))}
      </div>
    </div>
  );
}

function BentoFields({
  block,
  onChange,
}: {
  block: BentoGridBlock;
  onChange: (b: BentoGridBlock) => void;
}) {
  const updateItem = (i: number, next: BentoItem) => {
    const items = [...block.items];
    items[i] = next;
    onChange({ ...block, items });
  };

  return (
    <div className="adm-list">
      <div className="adm-field-grid adm-field-grid--2">
        <label className="adm-field">
          <span className="adm-label">桌面端列数</span>
          <select
            className="adm-select"
            value={block.columnsDesktop}
            onChange={(e) =>
              onChange({ ...block, columnsDesktop: Number(e.target.value) as 1 | 2 | 3 })
            }
          >
            <option value={1}>1 列</option>
            <option value={2}>2 列</option>
            <option value={3}>3 列</option>
          </select>
        </label>
        <label className="adm-field">
          <span className="adm-label">尾行单卡行为</span>
          <select
            className="adm-select"
            value={block.tailBehavior}
            onChange={(e) =>
              onChange({
                ...block,
                tailBehavior: e.target.value as "align-left" | "expand-last",
              })
            }
          >
            <option value="align-left">自然左对齐</option>
            <option value="expand-last">末行单卡自动展宽填满</option>
          </select>
        </label>
      </div>

      {block.items.map((item, i) => (
        <div key={item.id} className="adm-subitem-card" data-hidden={item.visible === false ? "true" : "false"}>
          <div className="adm-row adm-row--between">
            <strong>卡片 #{i + 1} · {item.title || "未命名"}</strong>
            <div className="adm-row" style={{ gap: 6 }}>
              <button
                type="button"
                className="adm-icon-chip-btn"
                onClick={() => updateItem(i, { ...item, visible: !item.visible })}
              >
                {item.visible === false ? "已隐藏" : "显示中"}
              </button>
              <button
                type="button"
                className="adm-icon-chip-btn"
                disabled={i === 0}
                aria-label="上移卡片"
                onClick={() => {
                  const arr = [...block.items];
                  const [moved] = arr.splice(i, 1);
                  arr.splice(i - 1, 0, moved!);
                  onChange({ ...block, items: arr });
                }}
              >
                <MaterialIcon name="arrow_up" size={15} />
              </button>
              <button
                type="button"
                className="adm-icon-chip-btn"
                disabled={i === block.items.length - 1}
                aria-label="下移卡片"
                onClick={() => {
                  const arr = [...block.items];
                  const [moved] = arr.splice(i, 1);
                  arr.splice(i + 1, 0, moved!);
                  onChange({ ...block, items: arr });
                }}
              >
                <MaterialIcon name="arrow_down" size={15} />
              </button>
              <button
                type="button"
                className="adm-icon-chip-btn adm-icon-chip-btn--danger"
                onClick={() =>
                  onChange({ ...block, items: block.items.filter((_, idx) => idx !== i) })
                }
              >
                删
              </button>
            </div>
          </div>

          <div className="adm-field-grid adm-field-grid--2">
            <input
              className="adm-input"
              value={item.title}
              onChange={(e) => updateItem(i, { ...item, title: e.target.value })}
              placeholder="标题"
            />
            <input
              className="adm-input"
              value={item.href}
              onChange={(e) => updateItem(i, { ...item, href: e.target.value })}
              placeholder="跳转链接 (/slug 或 https://...)"
            />
          </div>
          <input
            className="adm-input"
            value={item.description}
            onChange={(e) => updateItem(i, { ...item, description: e.target.value })}
            placeholder="简短描述"
          />
          <div className="adm-row">
            <input
              className="adm-input"
              style={{ maxWidth: 90 }}
              value={item.iconText ?? ""}
              onChange={(e) => updateItem(i, { ...item, iconText: e.target.value })}
              placeholder="图标字"
            />
            <input
              className="adm-input"
              style={{ maxWidth: 130 }}
              value={item.badge ?? ""}
              onChange={(e) => updateItem(i, { ...item, badge: e.target.value })}
              placeholder="角标 (可选)"
            />
            <select
              className="adm-select"
              style={{ width: 115 }}
              value={item.span}
              onChange={(e) => updateItem(i, { ...item, span: Number(e.target.value) as 1 | 2 })}
            >
              <option value={1}>常规 1×1</option>
              <option value={2}>重点 2×1</option>
            </select>
            <select
              className="adm-select"
              style={{ width: 130 }}
              value={item.tone}
              onChange={(e) => updateItem(i, { ...item, tone: e.target.value as BentoItem["tone"] })}
            >
              <option value="surface">Surface 常规</option>
              <option value="primary">Primary 重点</option>
              <option value="secondary">Secondary 次级</option>
              <option value="tertiary">Tertiary 点睛</option>
            </select>
          </div>
          <TonePreviewStrip tone={item.tone} title={item.title} />
          <div className="adm-field">
            <span className="adm-label">卡片图标（支持 160+ 矢量图标搜索）</span>
            <IconPickerPro
              compact
              value={item.iconName}
              onChange={(iconName) => updateItem(i, { ...item, iconName })}
            />
          </div>
          <ShapeSelector
            value={item.iconShape}
            onChange={(s) => updateItem(i, { ...item, iconShape: s as ExpressiveShape })}
          />
        </div>
      ))}

      <button
        type="button"
        className="adm-icon-chip-btn"
        onClick={() =>
          onChange({
            ...block,
            items: [
              ...block.items,
              {
                id: `bi-${crypto.randomUUID().slice(0, 6)}`,
                visible: true,
                title: "新卡片",
                description: "填写简介",
                href: "/",
                iconText: "✦",
                iconShape: "cookie-8",
                span: 1,
                tone: "surface",
              },
            ],
          })
        }
      >
        + 添加 Bento 卡片
      </button>
    </div>
  );
}

function MarkdownFields({
  block,
  previewOpen,
  onTogglePreview,
  r2Enabled,
  onOpenMediaPicker,
  onUpload,
  onChange,
}: {
  block: MarkdownBlock;
  previewOpen: boolean;
  onTogglePreview: () => void;
  r2Enabled: boolean;
  onOpenMediaPicker?: (onSelect: (url: string) => void) => void;
  onUpload: (f: File | undefined, cb: (url: string) => void) => void;
  onChange: (b: MarkdownBlock) => void;
}) {
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const rendered = useMemo(
    () => (previewOpen ? renderMarkdownContainerized(block.content) : null),
    [previewOpen, block.content],
  );

  const insertAroundSelection = (before: string, after = "", placeholder = "") => {
    const el = textareaRef.current;
    if (!el) {
      onChange({ ...block, content: `${block.content}${before}${placeholder}${after}` });
      return;
    }
    const start = el.selectionStart ?? block.content.length;
    const end = el.selectionEnd ?? start;
    const selected = block.content.slice(start, end) || placeholder;
    const nextContent =
      block.content.slice(0, start) + before + selected + after + block.content.slice(end);
    onChange({ ...block, content: nextContent });
    window.requestAnimationFrame(() => {
      el.focus();
      const cursor = start + before.length + selected.length + after.length;
      el.setSelectionRange(cursor, cursor);
    });
  };

  return (
    <div className="adm-list">
      <div className="adm-row adm-row--between">
        <label className="adm-row" style={{ gap: 6 }}>
          <input
            type="checkbox"
            checked={block.showToc}
            onChange={(e) => onChange({ ...block, showToc: e.target.checked })}
          />
          <span>自动生成目录导航</span>
        </label>
        <button type="button" className="adm-icon-chip-btn" onClick={onTogglePreview}>
          {previewOpen ? "返回源码编辑" : "实时容器化预览"}
        </button>
      </div>
      {!previewOpen ? (
        <div className="adm-md-toolbar" role="toolbar" aria-label="Markdown 格式工具栏">
          <button type="button" className="adm-icon-chip-btn" onClick={() => insertAroundSelection("\n## ", "", "二级标题")}>H2</button>
          <button type="button" className="adm-icon-chip-btn" onClick={() => insertAroundSelection("\n### ", "", "三级标题")}>H3</button>
          <button type="button" className="adm-icon-chip-btn" onClick={() => insertAroundSelection("**", "**", "加粗文本")}>粗体</button>
          <button type="button" className="adm-icon-chip-btn" onClick={() => insertAroundSelection("*", "*", "斜体文本")}>斜体</button>
          <button type="button" className="adm-icon-chip-btn" onClick={() => insertAroundSelection("`", "`", "code")}>行内代码</button>
          <button type="button" className="adm-icon-chip-btn" onClick={() => insertAroundSelection("\n> ", "", "引用内容")}>引用</button>
          <button type="button" className="adm-icon-chip-btn" onClick={() => insertAroundSelection("\n```ts\n", "\n```\n", "// code")}>代码块</button>
          <button type="button" className="adm-icon-chip-btn" onClick={() => insertAroundSelection("[", "](https://)", "链接文字")}>链接</button>
          {onOpenMediaPicker ? (
            <button
              type="button"
              className="adm-icon-chip-btn"
              onClick={() =>
                onOpenMediaPicker((url) => insertAroundSelection(`\n![图片](${url})\n`, "", ""))
              }
            >
              插入图片
            </button>
          ) : null}
        </div>
      ) : null}
      {previewOpen && rendered ? (
        <div
          className="adm-preview-box tp-prose"
          dangerouslySetInnerHTML={{ __html: rendered.html }}
        />
      ) : (
        <textarea
          ref={textareaRef}
          className="adm-textarea tp-mono"
          style={{ minHeight: 240 }}
          value={block.content}
          onChange={(e) => onChange({ ...block, content: e.target.value })}
          onPaste={(e) => {
            if (!r2Enabled) return;
            const imgItem = Array.from(e.clipboardData?.items ?? []).find((it) =>
              it.type.startsWith("image/"),
            );
            const file = imgItem?.getAsFile();
            if (!file) return;
            e.preventDefault();
            onUpload(file, (url) => insertAroundSelection(`\n![图片](${url})\n`, "", ""));
          }}
        />
      )}
    </div>
  );
}

function BookmarksFields({
  block,
  onChange,
}: {
  block: BookmarksBlock;
  onChange: (b: BookmarksBlock) => void;
}) {
  const updateItem = (i: number, next: BookmarkItem) => {
    const items = [...block.items];
    items[i] = next;
    onChange({ ...block, items });
  };
  return (
    <div className="adm-list">
      {block.items.map((item, i) => (
        <div key={item.id} className="adm-subitem-card" data-hidden={item.visible === false ? "true" : "false"}>
          <div className="adm-row adm-row--between">
            <strong>书签 #{i + 1}</strong>
            <div className="adm-row" style={{ gap: 6 }}>
              <button
                type="button"
                className="adm-icon-chip-btn"
                onClick={() => updateItem(i, { ...item, visible: !item.visible })}
              >
                {item.visible === false ? "已隐藏" : "显示中"}
              </button>
              <button
                type="button"
                className="adm-icon-chip-btn adm-icon-chip-btn--danger"
                onClick={() =>
                  onChange({ ...block, items: block.items.filter((_, idx) => idx !== i) })
                }
              >
                删
              </button>
            </div>
          </div>
          <div className="adm-field-grid adm-field-grid--2">
            <input
              className="adm-input"
              value={item.title}
              onChange={(e) => updateItem(i, { ...item, title: e.target.value })}
              placeholder="站点名称"
            />
            <input
              className="adm-input"
              value={item.url}
              onChange={(e) => updateItem(i, { ...item, url: e.target.value })}
              placeholder="https://..."
            />
          </div>
          <input
            className="adm-input"
            value={item.description}
            onChange={(e) => updateItem(i, { ...item, description: e.target.value })}
            placeholder="资源简介"
          />
          <div className="adm-field">
            <span className="adm-label">卡片图标（支持 160+ 矢量图标搜索）</span>
            <IconPickerPro
              compact
              value={item.iconName}
              onChange={(iconName) => updateItem(i, { ...item, iconName })}
            />
          </div>
        </div>
      ))}
      <button
        type="button"
        className="adm-icon-chip-btn"
        onClick={() =>
          onChange({
            ...block,
            items: [
              ...block.items,
              {
                id: `bm-${crypto.randomUUID().slice(0, 6)}`,
                visible: true,
                title: "新书签",
                url: "https://",
                description: "",
              },
            ],
          })
        }
      >
        + 添加书签
      </button>
    </div>
  );
}

function GalleryFields({
  block,
  onChange,
  r2Enabled,
  onOpenMediaPicker,
  onUpload,
}: {
  block: GalleryBlock;
  onChange: (b: GalleryBlock) => void;
  r2Enabled: boolean;
  onOpenMediaPicker?: (onSelect: (url: string) => void) => void;
  onUpload: (f: File | undefined, cb: (url: string) => void) => void;
}) {
  const updateItem = (i: number, next: GalleryItem) => {
    const items = [...block.items];
    items[i] = next;
    onChange({ ...block, items });
  };
  return (
    <div className="adm-list">
      {block.items.map((item, i) => (
        <div key={item.id} className="adm-subitem-card" data-hidden={item.visible === false ? "true" : "false"}>
          <div className="adm-row adm-row--between">
            <strong>图片 #{i + 1}</strong>
            <div className="adm-row" style={{ gap: 6 }}>
              <button
                type="button"
                className="adm-icon-chip-btn"
                onClick={() => updateItem(i, { ...item, visible: !item.visible })}
              >
                {item.visible === false ? "已隐藏" : "显示中"}
              </button>
              <button
                type="button"
                className="adm-icon-chip-btn adm-icon-chip-btn--danger"
                onClick={() =>
                  onChange({ ...block, items: block.items.filter((_, idx) => idx !== i) })
                }
              >
                删
              </button>
            </div>
          </div>
          <div className="adm-row">
            <input
              className="adm-input"
              style={{ flex: 1 }}
              value={item.src}
              onChange={(e) => updateItem(i, { ...item, src: e.target.value })}
              placeholder="图片 URL"
            />
            {onOpenMediaPicker ? (
              <button
                type="button"
                className="adm-icon-chip-btn"
                onClick={() => onOpenMediaPicker((url) => updateItem(i, { ...item, src: url }))}
              >
                媒体库
              </button>
            ) : null}
            {r2Enabled ? (
              <label className="adm-icon-chip-btn">
                上传
                <input
                  type="file"
                  accept="image/*"
                  hidden
                  onChange={(e) =>
                    onUpload(e.target.files?.[0], (url) => updateItem(i, { ...item, src: url }))
                  }
                />
              </label>
            ) : null}
          </div>
          <div className="adm-field-grid adm-field-grid--2">
            <input
              className="adm-input"
              value={item.alt}
              onChange={(e) => updateItem(i, { ...item, alt: e.target.value })}
              placeholder="Alt 文本"
            />
            <input
              className="adm-input"
              value={item.caption ?? ""}
              onChange={(e) => updateItem(i, { ...item, caption: e.target.value })}
              placeholder="底部说明"
            />
          </div>
          <ShapeSelector
            includeConcentric
            value={item.shape ?? "concentric"}
            onChange={(s) => updateItem(i, { ...item, shape: s as GalleryItem["shape"] })}
          />
        </div>
      ))}
      <button
        type="button"
        className="adm-icon-chip-btn"
        onClick={() =>
          onChange({
            ...block,
            items: [
              ...block.items,
              {
                id: `gal-${crypto.randomUUID().slice(0, 6)}`,
                visible: true,
                src: "/og/home.svg",
                alt: "新图片",
                aspect: "16/9",
                shape: "concentric",
              },
            ],
          })
        }
      >
        + 添加图片
      </button>
    </div>
  );
}

function ReleaseFields({
  block,
  onChange,
}: {
  block: ReleaseCardBlock;
  onChange: (b: ReleaseCardBlock) => void;
}) {
  return (
    <div className="adm-list">
      <div className="adm-field-grid adm-field-grid--2">
        <label className="adm-field">
          <span className="adm-label">版本号</span>
          <input
            className="adm-input tp-mono"
            value={block.version}
            onChange={(e) => onChange({ ...block, version: e.target.value })}
          />
        </label>
        <label className="adm-field">
          <span className="adm-label">发布日期</span>
          <input
            className="adm-input tp-mono"
            value={block.releaseDate}
            onChange={(e) => onChange({ ...block, releaseDate: e.target.value })}
          />
        </label>
      </div>
      <label className="adm-field">
        <span className="adm-label">标题</span>
        <input
          className="adm-input"
          value={block.title}
          onChange={(e) => onChange({ ...block, title: e.target.value })}
        />
      </label>
      <label className="adm-field">
        <span className="adm-label">更新摘要</span>
        <textarea
          className="adm-textarea"
          value={block.summary}
          onChange={(e) => onChange({ ...block, summary: e.target.value })}
        />
      </label>
      <label className="adm-field">
        <span className="adm-label">更新要点</span>
        <textarea
          className="adm-textarea"
          value={block.highlights.join("\n")}
          onChange={(e) => onChange({ ...block, highlights: e.target.value.split("\n") })}
        />
      </label>
      <div className="adm-field-grid adm-field-grid--2">
        <label className="adm-field">
          <span className="adm-label">校验值</span>
          <input
            className="adm-input tp-mono"
            value={block.checksum ?? ""}
            onChange={(e) => onChange({ ...block, checksum: e.target.value })}
          />
        </label>
        <label className="adm-field">
          <span className="adm-label">发布卡容器色调</span>
          <select
            className="adm-select"
            value={block.tone}
            onChange={(e) => onChange({ ...block, tone: e.target.value as ReleaseCardBlock["tone"] })}
          >
            <option value="tertiary">Tertiary 点睛</option>
            <option value="primary">Primary 重点</option>
            <option value="surface">Surface 常规</option>
          </select>
        </label>
      </div>
      <TonePreviewStrip tone={block.tone} title={block.title} ctaLabel={block.primaryCta?.label} />
      <ShapeSelector
        value={block.versionShape}
        onChange={(s) => onChange({ ...block, versionShape: s as ExpressiveShape })}
      />
    </div>
  );
}

function CodeFields({
  block,
  onChange,
}: {
  block: CodeCardBlock;
  onChange: (b: CodeCardBlock) => void;
}) {
  return (
    <div className="adm-list">
      <div className="adm-field-grid adm-field-grid--2">
        <input
          className="adm-input"
          value={block.title ?? ""}
          onChange={(e) => onChange({ ...block, title: e.target.value })}
          placeholder="卡片标题"
        />
        <input
          className="adm-input tp-mono"
          value={block.language}
          onChange={(e) => onChange({ ...block, language: e.target.value })}
          placeholder="语言 (bash / ts / json)"
        />
      </div>
      <textarea
        className="adm-textarea tp-mono"
        value={block.code}
        onChange={(e) => onChange({ ...block, code: e.target.value })}
      />
      <input
        className="adm-input"
        value={block.caption ?? ""}
        onChange={(e) => onChange({ ...block, caption: e.target.value })}
        placeholder="底部补充说明"
      />
    </div>
  );
}

function ChangelogFields({
  block,
  onChange,
}: {
  block: ChangelogBlock;
  onChange: (b: ChangelogBlock) => void;
}) {
  const updateItem = (i: number, next: ChangelogItem) => {
    const items = [...block.items];
    items[i] = next;
    onChange({ ...block, items });
  };
  return (
    <div className="adm-list">
      {block.items.map((item, i) => (
        <div key={item.id} className="adm-subitem-card" data-hidden={item.visible === false ? "true" : "false"}>
          <div className="adm-row adm-row--between">
            <strong>条目 #{i + 1}</strong>
            <div className="adm-row" style={{ gap: 6 }}>
              <button
                type="button"
                className="adm-icon-chip-btn"
                onClick={() => updateItem(i, { ...item, visible: !item.visible })}
              >
                {item.visible === false ? "已隐藏" : "显示中"}
              </button>
              <button
                type="button"
                className="adm-icon-chip-btn adm-icon-chip-btn--danger"
                onClick={() =>
                  onChange({ ...block, items: block.items.filter((_, idx) => idx !== i) })
                }
              >
                删
              </button>
            </div>
          </div>
          <div className="adm-row">
            <input
              className="adm-input tp-mono"
              type="date"
              style={{ maxWidth: 140 }}
              value={item.date}
              onChange={(e) => updateItem(i, { ...item, date: e.target.value })}
            />
            <select
              className="adm-select"
              style={{ maxWidth: 150 }}
              value={item.level}
              onChange={(e) => updateItem(i, { ...item, level: e.target.value as ChangelogItem["level"] })}
            >
              <option value="primary">Primary 重点</option>
              <option value="secondary">Secondary 常规</option>
              <option value="tertiary">Tertiary 亮点</option>
              <option value="error">Error 警告</option>
            </select>
            <input
              className="adm-input"
              style={{ flex: 1 }}
              value={item.title}
              onChange={(e) => updateItem(i, { ...item, title: e.target.value })}
              placeholder="标题"
            />
          </div>
          <textarea
            className="adm-textarea"
            style={{ minHeight: 72 }}
            value={item.summary}
            onChange={(e) => updateItem(i, { ...item, summary: e.target.value })}
          />
        </div>
      ))}
      <button
        type="button"
        className="adm-icon-chip-btn"
        onClick={() =>
          onChange({
            ...block,
            items: [
              ...block.items,
              {
                id: `log-${crypto.randomUUID().slice(0, 6)}`,
                visible: true,
                date: formatLocalDateInputValue(),
                title: "新动态",
                summary: "",
                level: "secondary",
              },
            ],
          })
        }
      >
        + 添加日志条目
      </button>
    </div>
  );
}

function FaqFields({
  block,
  onChange,
}: {
  block: FaqBlock;
  onChange: (b: FaqBlock) => void;
}) {
  const updateItem = (i: number, next: FaqItem) => {
    const items = [...block.items];
    items[i] = next;
    onChange({ ...block, items });
  };
  return (
    <div className="adm-list">
      {block.items.map((item, i) => (
        <div key={item.id} className="adm-subitem-card" data-hidden={item.visible === false ? "true" : "false"}>
          <div className="adm-row adm-row--between">
            <strong>问答 #{i + 1}</strong>
            <div className="adm-row" style={{ gap: 6 }}>
              <button
                type="button"
                className="adm-icon-chip-btn"
                onClick={() => updateItem(i, { ...item, visible: !item.visible })}
              >
                {item.visible === false ? "已隐藏" : "显示中"}
              </button>
              <button
                type="button"
                className="adm-icon-chip-btn adm-icon-chip-btn--danger"
                onClick={() =>
                  onChange({ ...block, items: block.items.filter((_, idx) => idx !== i) })
                }
              >
                删
              </button>
            </div>
          </div>
          <input
            className="adm-input"
            value={item.question}
            onChange={(e) => updateItem(i, { ...item, question: e.target.value })}
            placeholder="问题"
          />
          <textarea
            className="adm-textarea"
            style={{ minHeight: 76 }}
            value={item.answer}
            onChange={(e) => updateItem(i, { ...item, answer: e.target.value })}
            placeholder="解答"
          />
        </div>
      ))}
      <button
        type="button"
        className="adm-icon-chip-btn"
        onClick={() =>
          onChange({
            ...block,
            items: [
              ...block.items,
              {
                id: `faq-${crypto.randomUUID().slice(0, 6)}`,
                visible: true,
                question: "新问题？",
                answer: "",
              },
            ],
          })
        }
      >
        + 添加 FAQ 问答
      </button>
    </div>
  );
}

function SplitFields({
  block,
  onChange,
  r2Enabled,
  onOpenMediaPicker,
  onUpload,
}: {
  block: SplitFeatureBlock;
  onChange: (b: SplitFeatureBlock) => void;
  r2Enabled: boolean;
  onOpenMediaPicker?: (onSelect: (url: string) => void) => void;
  onUpload: (f: File | undefined, cb: (url: string) => void) => void;
}) {
  return (
    <div className="adm-list">
      <div className="adm-field-grid adm-field-grid--2">
        <label className="adm-field">
          <span className="adm-label">配图 URL</span>
          <div className="adm-row">
            <input
              className="adm-input"
              style={{ flex: 1 }}
              value={block.mediaUrl}
              onChange={(e) => onChange({ ...block, mediaUrl: e.target.value })}
            />
            {onOpenMediaPicker ? (
              <button
                type="button"
                className="adm-icon-chip-btn"
                onClick={() => onOpenMediaPicker((url) => onChange({ ...block, mediaUrl: url }))}
              >
                媒体库
              </button>
            ) : null}
            {r2Enabled ? (
              <label className="adm-icon-chip-btn">
                上传
                <input
                  type="file"
                  accept="image/*"
                  hidden
                  onChange={(e) =>
                    onUpload(e.target.files?.[0], (url) => onChange({ ...block, mediaUrl: url }))
                  }
                />
              </label>
            ) : null}
          </div>
        </label>
        <label className="adm-field">
          <span className="adm-label">配图方向 / 色块</span>
          <div className="adm-row">
            <select
              className="adm-select"
              value={block.mediaPosition}
              onChange={(e) =>
                onChange({ ...block, mediaPosition: e.target.value as "left" | "right" })
              }
            >
              <option value="left">图左文右</option>
              <option value="right">文左图右</option>
            </select>
            <select
              className="adm-select"
              value={block.tone}
              onChange={(e) => onChange({ ...block, tone: e.target.value as SplitFeatureBlock["tone"] })}
            >
              <option value="surface">Surface</option>
              <option value="primary">Primary</option>
              <option value="secondary">Secondary</option>
              <option value="tertiary">Tertiary</option>
            </select>
          </div>
        </label>
      </div>
      <TonePreviewStrip tone={block.tone} title={block.title} ctaLabel={block.cta?.label} />
      <input
        className="adm-input"
        value={block.title}
        onChange={(e) => onChange({ ...block, title: e.target.value })}
        placeholder="特性标题"
      />
      <textarea
        className="adm-textarea"
        value={block.description}
        onChange={(e) => onChange({ ...block, description: e.target.value })}
        placeholder="特性描述"
      />
      <textarea
        className="adm-textarea"
        style={{ minHeight: 72 }}
        value={block.bullets.join("\n")}
        onChange={(e) => onChange({ ...block, bullets: e.target.value.split("\n") })}
        placeholder="要点列表（每行一条）"
      />
      <ShapeSelector
        includeConcentric
        value={block.mediaShape}
        onChange={(s) => onChange({ ...block, mediaShape: s as SplitFeatureBlock["mediaShape"] })}
      />
    </div>
  );
}

function PostsFeedFields({
  block,
  onChange,
}: {
  block: PostsFeedBlock;
  onChange: (block: PostsFeedBlock) => void;
}) {
  return (
    <div className="adm-field-grid adm-field-grid--2">
      <label className="adm-field">
        <span className="adm-label">内容类型</span>
        <select
          className="adm-select"
          value={block.filterType}
          onChange={(e) => onChange({ ...block, filterType: e.target.value as PostsFeedBlock["filterType"] })}
        >
          <option value="all">全部公开内容</option>
          <option value="post">仅动态 / 文章</option>
          <option value="page">仅独立页面</option>
        </select>
      </label>
      <label className="adm-field">
        <span className="adm-label">按标签筛选（slug，可留空）</span>
        <input
          className="adm-input"
          value={block.tagSlug ?? ""}
          onChange={(e) => onChange({ ...block, tagSlug: e.target.value.trim() || undefined })}
          placeholder="例如：updates"
        />
      </label>
      <label className="adm-field">
        <span className="adm-label">最多显示数量</span>
        <input
          className="adm-input"
          type="number"
          min={1}
          max={36}
          value={block.limit}
          onChange={(e) => onChange({ ...block, limit: Math.max(1, Math.min(36, Number(e.target.value) || 1)) })}
        />
      </label>
      <label className="adm-field">
        <span className="adm-label">桌面列数</span>
        <select
          className="adm-select"
          value={block.columnsDesktop}
          onChange={(e) =>
            onChange({ ...block, columnsDesktop: Number(e.target.value) as PostsFeedBlock["columnsDesktop"] })
          }
        >
          <option value={1}>1 列</option>
          <option value={2}>2 列</option>
          <option value={3}>3 列</option>
        </select>
      </label>
      <div className="adm-row">
        <label className="adm-field">
          <input
            type="checkbox"
            checked={block.showFilterChips}
            onChange={(e) => onChange({ ...block, showFilterChips: e.target.checked })}
          /> 显示筛选标签
        </label>
        <label className="adm-field">
          <input
            type="checkbox"
            checked={block.showExcerpt}
            onChange={(e) => onChange({ ...block, showExcerpt: e.target.checked })}
          /> 显示摘要
        </label>
        <label className="adm-field">
          <input
            type="checkbox"
            checked={block.showDate}
            onChange={(e) => onChange({ ...block, showDate: e.target.checked })}
          /> 显示日期
        </label>
      </div>
    </div>
  );
}

function TwoColumnFields({
  block,
  onChange,
}: {
  block: TwoColumnBlock;
  onChange: (block: TwoColumnBlock) => void;
}) {
  const updateSlot = (side: "left" | "right", patch: Partial<TwoColumnSlot>) => {
    onChange({ ...block, [side]: { ...block[side], ...patch } });
  };

  return (
    <div className="adm-list">
      <label className="adm-field">
        <span className="adm-label">左右栏宽度比例</span>
        <select
          className="adm-select"
          value={block.ratio}
          onChange={(e) => onChange({ ...block, ratio: e.target.value as TwoColumnBlock["ratio"] })}
        >
          <option value="1:1">1 : 1</option>
          <option value="2:1">2 : 1</option>
          <option value="1:2">1 : 2</option>
        </select>
      </label>
      {(["left", "right"] as const).map((side) => {
        const slot = block[side];
        return (
          <div key={side} className="adm-subitem-card">
            <strong>{side === "left" ? "左栏" : "右栏"}</strong>
            <div className="adm-field-grid adm-field-grid--2">
              <label className="adm-field">
                <span className="adm-label">眉题</span>
                <input
                  className="adm-input"
                  value={slot.eyebrow ?? ""}
                  onChange={(e) => updateSlot(side, { eyebrow: e.target.value })}
                />
              </label>
              <label className="adm-field">
                <span className="adm-label">容器色调</span>
                <select
                  className="adm-select"
                  value={slot.tone}
                  onChange={(e) => updateSlot(side, { tone: e.target.value as ContainerTone })}
                >
                  <option value="surface">Surface</option>
                  <option value="primary">Primary</option>
                  <option value="secondary">Secondary</option>
                  <option value="tertiary">Tertiary</option>
                  <option value="error">Error</option>
                </select>
              </label>
            </div>
            <TonePreviewStrip tone={slot.tone} title={slot.title} ctaLabel={slot.cta?.label} />
            <input
              className="adm-input"
              value={slot.title}
              onChange={(e) => updateSlot(side, { title: e.target.value })}
              placeholder="标题"
            />
            <textarea
              className="adm-textarea"
              value={slot.body}
              onChange={(e) => updateSlot(side, { body: e.target.value })}
              placeholder="支持 Markdown 的正文"
            />
            <label className="adm-field">
              <input
                type="checkbox"
                checked={Boolean(slot.cta)}
                onChange={(e) =>
                  updateSlot(side, {
                    cta: e.target.checked
                      ? { label: "了解更多", href: "/", style: "tonal" }
                      : undefined,
                  })
                }
              /> 显示行动按钮
            </label>
            {slot.cta ? (
              <div className="adm-field-grid adm-field-grid--2">
                <input
                  className="adm-input"
                  value={slot.cta.label}
                  onChange={(e) => updateSlot(side, { cta: { ...slot.cta!, label: e.target.value } })}
                  placeholder="按钮文案"
                />
                <input
                  className="adm-input"
                  value={slot.cta.href}
                  onChange={(e) => updateSlot(side, { cta: { ...slot.cta!, href: e.target.value } })}
                  placeholder="/path 或 https://..."
                />
              </div>
            ) : null}
          </div>
        );
      })}
    </div>
  );
}
