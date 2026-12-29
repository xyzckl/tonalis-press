import React from "react";
import type {
  ExpressiveShape,
  FeatureGridBlock,
  FeatureGridItem,
} from "../../shared/types";
import { sanitizeUrl } from "../../shared/validation";
import { triggerHaptic } from "../../client/engine/haptics";
import { IconPickerPro } from "../components/IconPickerPro";
import { ShapeSelector } from "../components/Md3Controls";
import {
  BlockValidationNotice,
  ItemOrderControls,
  MaterialSelect,
  TonePreviewStrip,
  ToneSelect,
  makeItemId,
  moveItem,
  type ExtendedBlockEditorProps,
} from "./TonePreviewStrip";

export function FeatureGridEditor({
  block,
  onChange,
}: ExtendedBlockEditorProps<FeatureGridBlock>) {
  const updateItem = (index: number, next: FeatureGridItem) => {
    const items = [...block.items];
    items[index] = next;
    onChange({ ...block, items });
  };

  const addItem = () => {
    const created: FeatureGridItem = {
      id: makeItemId("feat"),
      visible: true,
      title: "新功能亮点",
      description: "用一两句话说明这项能力能帮访客解决什么问题。",
      iconName: "sparkles",
      iconShape: "soft-burst",
      badge: "",
      tone: "surface",
    };
    onChange({ ...block, items: [...block.items, created] });
  };

  const firstVisible = block.items.find((item) => item.visible !== false) ?? block.items[0];

  return (
    <div className="adm-block-ext">
      <div className="adm-block-ext-grid adm-block-ext-grid--3">
        <label className="adm-field">
          <span className="adm-label">分段副标题</span>
          <input
            className="adm-input"
            value={block.sectionSubtitle ?? ""}
            onChange={(e) => onChange({ ...block, sectionSubtitle: e.target.value })}
            placeholder="概括这些功能亮点的共同价值"
          />
        </label>
        <label className="adm-field">
          <span className="adm-label">桌面端每行列数</span>
          <select
            className="adm-select"
            value={block.columnsDesktop}
            onChange={(e) =>
              onChange({ ...block, columnsDesktop: Number(e.target.value) as 2 | 3 })
            }
          >
            <option value={2}>每行 2 列</option>
            <option value={3}>每行 3 列</option>
          </select>
        </label>
        <MaterialSelect
          value={block.material}
          onChange={(material) => onChange({ ...block, material })}
        />
      </div>

      <TonePreviewStrip
        tone={firstVisible?.tone ?? "primary"}
        material={block.material}
        title={firstVisible?.title || "功能亮点卡片预览"}
        subtitle={firstVisible?.description || undefined}
        badge={firstVisible?.badge || undefined}
        ctaLabel={firstVisible?.href ? "查看详情" : ""}
      />

      <BlockValidationNotice block={block} />

      <div className="adm-block-ext-header">
        <strong>功能亮点卡片（共 {block.items.length} 项）</strong>
        <button type="button" className="adm-icon-chip-btn" onClick={addItem}>
          + 添加功能亮点
        </button>
      </div>

      {block.items.length === 0 ? (
        <div className="adm-notice">
          当前还没有功能卡片，点击上方「+ 添加功能亮点」补充第一条核心卖点。
        </div>
      ) : null}

      <div className="adm-list">
        {block.items.map((item, idx) => {
          const hrefTrimmed = (item.href ?? "").trim();
          const invalidHref = Boolean(hrefTrimmed) && !sanitizeUrl(hrefTrimmed, true);

          return (
            <div
              key={item.id}
              className="adm-subitem-card"
              data-hidden={item.visible === false ? "true" : "false"}
            >
              <div className="adm-row adm-row--between">
                <div className="adm-row" style={{ gap: 8 }}>
                  <strong>
                    亮点 {idx + 1}：{item.title.trim() || "未命名功能"}
                  </strong>
                  {item.badge?.trim() ? (
                    <span className="adm-block-ext-badge">{item.badge}</span>
                  ) : null}
                </div>
                <ItemOrderControls
                  index={idx}
                  total={block.items.length}
                  visible={item.visible !== false}
                  itemLabel={`第 ${idx + 1} 项功能`}
                  onToggleVisible={() =>
                    updateItem(idx, { ...item, visible: item.visible === false })
                  }
                  onMoveUp={() =>
                    onChange({ ...block, items: moveItem(block.items, idx, -1) })
                  }
                  onMoveDown={() =>
                    onChange({ ...block, items: moveItem(block.items, idx, 1) })
                  }
                  onRemove={() =>
                    onChange({
                      ...block,
                      items: block.items.filter((_, itemIdx) => itemIdx !== idx),
                    })
                  }
                />
              </div>

              <div className="adm-block-ext-grid adm-block-ext-grid--3">
                <label className="adm-field">
                  <span className="adm-label">功能标题</span>
                  <input
                    className="adm-input"
                    value={item.title}
                    onChange={(e) => updateItem(idx, { ...item, title: e.target.value })}
                    placeholder="例如：开箱即用，快速上手"
                  />
                </label>
                <label className="adm-field">
                  <span className="adm-label">角标标签</span>
                  <input
                    className="adm-input"
                    value={item.badge ?? ""}
                    onChange={(e) => updateItem(idx, { ...item, badge: e.target.value })}
                    placeholder="例如：热门、推荐"
                  />
                </label>
                <ToneSelect
                  value={item.tone}
                  onChange={(tone) => updateItem(idx, { ...item, tone })}
                  label="卡片配色"
                />
              </div>

              <label className="adm-field">
                <span className="adm-label">功能说明</span>
                <textarea
                  className="adm-textarea"
                  style={{ minHeight: 76 }}
                  value={item.description}
                  onChange={(e) =>
                    updateItem(idx, { ...item, description: e.target.value })
                  }
                  placeholder="说明这项功能的适用场景与优势"
                />
              </label>

              <div className="adm-row" style={{ gap: 8, alignItems: "flex-end" }}>
                <label className="adm-field" style={{ flex: "1 1 240px" }}>
                  <span className="adm-label">点击跳转链接（留空则仅展示）</span>
                  <input
                    className="adm-input"
                    value={item.href ?? ""}
                    onChange={(e) => updateItem(idx, { ...item, href: e.target.value })}
                    placeholder="例如：/docs 或 https://example.com"
                  />
                </label>
                <button
                  type="button"
                  className="adm-icon-chip-btn"
                  aria-pressed={Boolean(item.external)}
                  style={
                    item.external
                      ? {
                          backgroundColor: "var(--md-sys-color-secondary-container)",
                          color: "var(--md-sys-color-on-secondary-container)",
                          borderColor: "var(--md-sys-color-primary)",
                        }
                      : undefined
                  }
                  onClick={() => {
                    triggerHaptic("tap");
                    updateItem(idx, { ...item, external: !item.external });
                  }}
                >
                  {item.external ? "新窗口打开：开" : "新窗口打开：关"}
                </button>
              </div>

              {invalidHref ? (
                <div className="adm-notice adm-notice--error">
                  链接格式无效，请改为以 https://、http://、/ 或 # 开头的合法链接。
                </div>
              ) : null}

              <TonePreviewStrip
                tone={item.tone}
                material={block.material}
                title={item.title.trim() || "功能卡片预览"}
                subtitle={item.description.trim() || undefined}
                badge={item.badge?.trim() || undefined}
                ctaLabel={hrefTrimmed ? "查看详情" : ""}
              />

              <div className="adm-field">
                <span className="adm-label">功能图标</span>
                <IconPickerPro
                  compact
                  label={`第 ${idx + 1} 项功能图标`}
                  value={item.iconName}
                  onChange={(iconName) => updateItem(idx, { ...item, iconName })}
                />
              </div>

              <div className="adm-field">
                <span className="adm-label">图标底托形状</span>
                <ShapeSelector
                  value={item.iconShape ?? "soft-burst"}
                  onChange={(shape) =>
                    updateItem(idx, { ...item, iconShape: shape as ExpressiveShape })
                  }
                />
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
