import React from "react";
import type { MediaShowcaseBlock, MediaShowcaseItem } from "../../shared/types";
import { sanitizeUrl } from "../../shared/validation";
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

const KIND_LABELS: Record<MediaShowcaseItem["kind"], string> = {
  screenshot: "界面截图",
  video_cover: "视频封面",
  diagram: "结构示意图",
};

export function MediaShowcaseEditor({
  block,
  onChange,
  r2Enabled,
  onOpenMediaPicker,
  onUpload,
}: ExtendedBlockEditorProps<MediaShowcaseBlock>) {
  const updateItem = (index: number, next: MediaShowcaseItem) => {
    const items = [...block.items];
    items[index] = next;
    onChange({ ...block, items });
  };

  const addItem = () => {
    const created: MediaShowcaseItem = {
      id: makeItemId("med"),
      visible: true,
      kind: "screenshot",
      title: "新增界面预览",
      caption: "一句话介绍这张画面的亮点细节。",
      mediaUrl: "",
      mediaAlt: "",
      aspect: "16/9",
    };
    onChange({ ...block, items: [...block.items, created] });
  };

  return (
    <div className="adm-block-ext">
      <div className="adm-field-grid adm-field-grid--2">
        <label className="adm-field">
          <span className="adm-label">分段副标题</span>
          <input
            className="adm-input"
            value={block.sectionSubtitle ?? ""}
            onChange={(e) => onChange({ ...block, sectionSubtitle: e.target.value })}
            placeholder="例如：点击任意画面可放大查看清晰细节"
          />
        </label>
        <label className="adm-field">
          <span className="adm-label">展示版式</span>
          <select
            className="adm-select"
            value={block.layout}
            onChange={(e) =>
              onChange({
                ...block,
                layout: e.target.value as "spotlight" | "grid",
              })
            }
          >
            <option value="spotlight">焦点大图（首项突出展示，其余排列下方）</option>
            <option value="grid">整齐网格（全部画面等宽均衡展示）</option>
          </select>
        </label>
      </div>

      <div className="adm-field-grid adm-field-grid--2">
        <MaterialSelect
          value={block.material}
          onChange={(material) => onChange({ ...block, material })}
        />
        <ToneSelect
          value={block.tone}
          onChange={(tone) => onChange({ ...block, tone })}
          label="画框容器配色"
        />
      </div>

      <TonePreviewStrip
        tone={block.tone}
        material={block.material}
        title={block.sectionTitle?.trim() || "媒体与界面展示外观预览"}
        subtitle={block.sectionSubtitle?.trim() || undefined}
        badge={block.layout === "spotlight" ? "焦点大图版式" : "整齐网格版式"}
        ctaLabel=""
      />

      <BlockValidationNotice block={block} />

      <div className="adm-block-ext-header">
        <strong>媒体展示条目（共 {block.items.length} 项）</strong>
        <button type="button" className="adm-icon-chip-btn" onClick={addItem}>
          + 添加媒体画面
        </button>
      </div>

      {block.items.length === 0 ? (
        <div className="adm-notice">
          当前还没有展示画面，点击上方「+ 添加媒体画面」添加截图、视频封面或示意图。
        </div>
      ) : null}

      <div className="adm-list">
        {block.items.map((item, idx) => {
          const actionTrimmed = (item.actionUrl ?? "").trim();
          const invalidAction = Boolean(actionTrimmed) && !sanitizeUrl(actionTrimmed, true);
          const missingAlt = item.visible !== false && !item.mediaAlt.trim();

          return (
            <div
              key={item.id}
              className="adm-subitem-card"
              data-hidden={item.visible === false ? "true" : "false"}
            >
              <div className="adm-row adm-row--between">
                <div className="adm-row" style={{ gap: 8 }}>
                  <strong>
                    画面 {idx + 1}：{item.title.trim() || "未命名画面"}
                  </strong>
                  <span className="adm-block-ext-badge">{KIND_LABELS[item.kind]}</span>
                  {item.durationLabel?.trim() ? (
                    <span className="adm-block-ext-hint">时长 {item.durationLabel}</span>
                  ) : null}
                </div>
                <ItemOrderControls
                  index={idx}
                  total={block.items.length}
                  visible={item.visible !== false}
                  itemLabel={`第 ${idx + 1} 项画面`}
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
                  <span className="adm-label">画面类型</span>
                  <select
                    className="adm-select"
                    value={item.kind}
                    onChange={(e) =>
                      updateItem(idx, {
                        ...item,
                        kind: e.target.value as MediaShowcaseItem["kind"],
                      })
                    }
                  >
                    <option value="screenshot">界面截图</option>
                    <option value="video_cover">视频封面</option>
                    <option value="diagram">结构示意图</option>
                  </select>
                </label>
                <label className="adm-field">
                  <span className="adm-label">画框比例</span>
                  <select
                    className="adm-select"
                    value={item.aspect}
                    onChange={(e) =>
                      updateItem(idx, {
                        ...item,
                        aspect: e.target.value as MediaShowcaseItem["aspect"],
                      })
                    }
                  >
                    <option value="16/9">16:9 宽屏</option>
                    <option value="4/3">4:3 标准</option>
                    <option value="1/1">1:1 正方形</option>
                    <option value="auto">按原图比例自适应</option>
                  </select>
                </label>
                <label className="adm-field">
                  <span className="adm-label">时长角标（视频封面适用）</span>
                  <input
                    className="adm-input"
                    value={item.durationLabel ?? ""}
                    onChange={(e) =>
                      updateItem(idx, { ...item, durationLabel: e.target.value })
                    }
                    placeholder="例如：03:15"
                  />
                </label>
              </div>

              <div className="adm-field-grid adm-field-grid--2">
                <label className="adm-field">
                  <span className="adm-label">画面标题</span>
                  <input
                    className="adm-input"
                    value={item.title}
                    onChange={(e) => updateItem(idx, { ...item, title: e.target.value })}
                    placeholder="例如：清晰直观的工作区总览"
                  />
                </label>
                <label className="adm-field">
                  <span className="adm-label">点击跳转地址（可选）</span>
                  <input
                    className="adm-input"
                    value={item.actionUrl ?? ""}
                    onChange={(e) =>
                      updateItem(idx, { ...item, actionUrl: e.target.value })
                    }
                    placeholder="例如：视频播放页或文档链接"
                  />
                </label>
              </div>

              {invalidAction ? (
                <div className="adm-notice adm-notice--error">
                  点击跳转地址无效，请改为以 https://、http://、/ 或 # 开头的合法链接。
                </div>
              ) : null}

              <MediaUrlField
                label="图片地址"
                value={item.mediaUrl}
                onChange={(mediaUrl) => updateItem(idx, { ...item, mediaUrl })}
                r2Enabled={r2Enabled}
                onOpenMediaPicker={onOpenMediaPicker}
                onUpload={onUpload}
                placeholder="输入图片链接、从媒体库选择或上传图片"
                previewAlt={item.mediaAlt || item.title || "媒体画面预览"}
              />

              <label className="adm-field">
                <span className="adm-label">图片替代说明（建议必填）</span>
                <input
                  className="adm-input"
                  value={item.mediaAlt}
                  onChange={(e) => updateItem(idx, { ...item, mediaAlt: e.target.value })}
                  placeholder="简要描述图中内容，供屏幕阅读器播报及图片未加载时显示"
                />
                {missingAlt ? (
                  <span className="adm-block-ext-hint" style={{ color: "var(--md-sys-color-error)" }}>
                    请填写图片替代说明，让视障访客也能清晰了解画面内容。
                  </span>
                ) : (
                  <span className="adm-block-ext-hint">
                    清晰的图片文字描述有助于无障碍访问和搜索引擎理解页面内容。
                  </span>
                )}
              </label>

              <label className="adm-field">
                <span className="adm-label">图注说明文字</span>
                <input
                  className="adm-input"
                  value={item.caption ?? ""}
                  onChange={(e) => updateItem(idx, { ...item, caption: e.target.value })}
                  placeholder="补充说明这张截图或演示展示的重点"
                />
              </label>
            </div>
          );
        })}
      </div>
    </div>
  );
}
