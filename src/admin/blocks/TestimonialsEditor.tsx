import React from "react";
import type { TestimonialItem, TestimonialsBlock } from "../../shared/types";
import { triggerHaptic } from "../../client/engine/haptics";
import {
  BlockValidationNotice,
  ItemOrderControls,
  MaterialSelect,
  MediaUrlField,
  TonePreviewStrip,
  ToneSelect,
  makeItemId,
  moveItem,
  type ExtendedBlockEditorProps,
} from "./TonePreviewStrip";

const RATING_STARS = [1, 2, 3, 4, 5] as const;

export function TestimonialsEditor({
  block,
  onChange,
  r2Enabled,
  onOpenMediaPicker,
  onUpload,
}: ExtendedBlockEditorProps<TestimonialsBlock>) {
  const updateItem = (index: number, next: TestimonialItem) => {
    const items = [...block.items];
    items[index] = next;
    onChange({ ...block, items });
  };

  const addItem = () => {
    const created: TestimonialItem = {
      id: makeItemId("tst"),
      visible: true,
      quote: "这里填写来自真实用户或合作方的使用评价。",
      authorName: "陈明轩",
      authorRole: "项目负责人",
      authorOrg: "",
      avatarText: "陈",
      rating: 5,
      highlight: "",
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
            placeholder="例如：来自真实客户与社区成员的使用反馈"
          />
        </label>
        <label className="adm-field">
          <span className="adm-label">桌面端每行列数</span>
          <select
            className="adm-select"
            value={block.columnsDesktop}
            onChange={(e) =>
              onChange({ ...block, columnsDesktop: Number(e.target.value) as 1 | 2 | 3 })
            }
          >
            <option value={1}>每行 1 列（宽幅精选）</option>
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
        tone={firstVisible?.tone ?? "surface"}
        material={block.material}
        title={firstVisible?.authorName ? `${firstVisible.authorName} 的评价卡片` : "用户评价卡片样式"}
        subtitle={firstVisible?.quote?.slice(0, 48) || undefined}
        badge={firstVisible?.highlight || (firstVisible?.rating ? `${firstVisible.rating} 星好评` : undefined)}
        ctaLabel=""
      />

      <BlockValidationNotice block={block} />

      <div className="adm-block-ext-header">
        <strong>用户评价列表（共 {block.items.length} 条）</strong>
        <button type="button" className="adm-icon-chip-btn" onClick={addItem}>
          + 添加用户评价
        </button>
      </div>

      {block.items.length === 0 ? (
        <div className="adm-notice">
          当前还没有评价内容，点击上方「+ 添加用户评价」展示真实反馈。
        </div>
      ) : null}

      <div className="adm-list">
        {block.items.map((item, idx) => (
          <div
            key={item.id}
            className="adm-subitem-card"
            data-hidden={item.visible === false ? "true" : "false"}
          >
            <div className="adm-row adm-row--between">
              <div className="adm-row" style={{ gap: 8 }}>
                <strong>
                  评价 {idx + 1}：{item.authorName.trim() || "匿名用户"}
                </strong>
                {item.rating ? (
                  <span className="adm-block-ext-badge">{item.rating} / 5 星</span>
                ) : null}
              </div>
              <ItemOrderControls
                index={idx}
                total={block.items.length}
                visible={item.visible !== false}
                itemLabel={`第 ${idx + 1} 条评价`}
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

            <label className="adm-field">
              <span className="adm-label">评价引语正文</span>
              <textarea
                className="adm-textarea"
                style={{ minHeight: 84 }}
                value={item.quote}
                onChange={(e) => updateItem(idx, { ...item, quote: e.target.value })}
                placeholder="填写用户的真实使用感受或推荐理由"
              />
            </label>

            <div className="adm-block-ext-grid adm-block-ext-grid--3">
              <label className="adm-field">
                <span className="adm-label">评价人姓名或称呼</span>
                <input
                  className="adm-input"
                  value={item.authorName}
                  onChange={(e) =>
                    updateItem(idx, { ...item, authorName: e.target.value })
                  }
                  placeholder="例如：林致远"
                />
              </label>
              <label className="adm-field">
                <span className="adm-label">职务或身份</span>
                <input
                  className="adm-input"
                  value={item.authorRole}
                  onChange={(e) =>
                    updateItem(idx, { ...item, authorRole: e.target.value })
                  }
                  placeholder="例如：产品负责人"
                />
              </label>
              <label className="adm-field">
                <span className="adm-label">所属团队或机构</span>
                <input
                  className="adm-input"
                  value={item.authorOrg ?? ""}
                  onChange={(e) =>
                    updateItem(idx, { ...item, authorOrg: e.target.value })
                  }
                  placeholder="例如：晨光工作室（可选）"
                />
              </label>
            </div>

            <div className="adm-block-ext-grid adm-block-ext-grid--3">
              <label className="adm-field">
                <span className="adm-label">评价亮点短标签</span>
                <input
                  className="adm-input"
                  value={item.highlight ?? ""}
                  onChange={(e) =>
                    updateItem(idx, { ...item, highlight: e.target.value })
                  }
                  placeholder="例如：上手快、体验流畅"
                />
              </label>
              <label className="adm-field">
                <span className="adm-label">无图时文字头像</span>
                <input
                  className="adm-input"
                  value={item.avatarText ?? ""}
                  onChange={(e) =>
                    updateItem(idx, { ...item, avatarText: e.target.value })
                  }
                  placeholder="例如：林"
                />
              </label>
              <ToneSelect
                value={item.tone}
                onChange={(tone) => updateItem(idx, { ...item, tone })}
                label="卡片配色"
              />
            </div>

            <div className="adm-field">
              <span className="adm-label">星级评分（1 到 5 星）</span>
              <div className="adm-row" style={{ gap: 6 }}>
                {RATING_STARS.map((star) => {
                  const active = (item.rating ?? 0) === star;
                  return (
                    <button
                      key={star}
                      type="button"
                      className="adm-icon-chip-btn"
                      aria-pressed={active}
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
                        triggerHaptic("tap");
                        updateItem(idx, { ...item, rating: star });
                      }}
                    >
                      {star} 星
                    </button>
                  );
                })}
                <button
                  type="button"
                  className="adm-icon-chip-btn"
                  aria-pressed={item.rating === undefined}
                  onClick={() => {
                    triggerHaptic("tap");
                    updateItem(idx, { ...item, rating: undefined });
                  }}
                >
                  不显示评分
                </button>
              </div>
            </div>

            <MediaUrlField
              label="头像图片地址（留空则显示文字头像）"
              value={item.avatarUrl ?? ""}
              onChange={(avatarUrl) => updateItem(idx, { ...item, avatarUrl })}
              r2Enabled={r2Enabled}
              onOpenMediaPicker={onOpenMediaPicker}
              onUpload={onUpload}
              placeholder="输入头像图片链接、从媒体库选择或直接上传"
              previewAlt={`${item.authorName || "评价人"}的头像预览`}
            />

            <TonePreviewStrip
              tone={item.tone}
              material={block.material}
              title={
                [item.authorName.trim() || "评价人", item.authorRole.trim(), item.authorOrg?.trim()]
                  .filter(Boolean)
                  .join(" · ")
              }
              subtitle={item.quote.trim() || undefined}
              badge={item.highlight?.trim() || (item.rating ? `${item.rating} 星` : undefined)}
              ctaLabel=""
            />
          </div>
        ))}
      </div>
    </div>
  );
}
