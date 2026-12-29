import React from "react";
import type {
  ContainerTone,
  StepFlowItem,
  StepsFlowBlock,
} from "../../shared/types";
import { IconPickerPro } from "../components/IconPickerPro";
import {
  BlockValidationNotice,
  ItemOrderControls,
  MaterialSelect,
  TONE_OPTIONS,
  TonePreviewStrip,
  ToneSelect,
  makeItemId,
  moveItem,
  type ExtendedBlockEditorProps,
} from "./TonePreviewStrip";

export function StepsFlowEditor({
  block,
  onChange,
}: ExtendedBlockEditorProps<StepsFlowBlock>) {
  const updateItem = (index: number, next: StepFlowItem) => {
    const items = [...block.items];
    items[index] = next;
    onChange({ ...block, items });
  };

  const addStep = () => {
    const nextNum = String(block.items.length + 1).padStart(2, "0");
    const created: StepFlowItem = {
      id: makeItemId("step"),
      visible: true,
      stepNumber: nextNum,
      title: `第 ${block.items.length + 1} 步操作`,
      description: "写清楚这一步需要完成的具体动作和注意事项。",
      durationHint: "约 3 分钟",
      iconName: "bolt",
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
            placeholder="例如：按照以下顺序轻松完成配置"
          />
        </label>
        <label className="adm-field">
          <span className="adm-label">步骤排列方向</span>
          <select
            className="adm-select"
            value={block.layout}
            onChange={(e) =>
              onChange({
                ...block,
                layout: e.target.value as "horizontal" | "vertical",
              })
            }
          >
            <option value="horizontal">横向步骤流（适合 3 到 4 步）</option>
            <option value="vertical">纵向时间流程（适合详细长步骤）</option>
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
          label="区块默认配色"
        />
      </div>

      <TonePreviewStrip
        tone={block.tone}
        material={block.material}
        title={block.sectionTitle?.trim() || "操作流程步骤外观预览"}
        subtitle={block.sectionSubtitle?.trim() || undefined}
        badge={block.layout === "horizontal" ? "横向排列" : "纵向排列"}
        ctaLabel=""
      />

      <BlockValidationNotice block={block} />

      <div className="adm-block-ext-header">
        <strong>流程步骤列表（共 {block.items.length} 步）</strong>
        <button type="button" className="adm-icon-chip-btn" onClick={addStep}>
          + 添加步骤
        </button>
      </div>

      {block.items.length === 0 ? (
        <div className="adm-notice">
          当前还没有步骤条目，点击上方「+ 添加步骤」建立清晰的操作引导。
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
                <span className="adm-block-ext-badge">
                  {item.stepNumber?.trim() || String(idx + 1).padStart(2, "0")}
                </span>
                <strong>{item.title.trim() || `第 ${idx + 1} 步`}</strong>
                {item.durationHint?.trim() ? (
                  <span className="adm-block-ext-hint">· {item.durationHint}</span>
                ) : null}
              </div>
              <ItemOrderControls
                index={idx}
                total={block.items.length}
                visible={item.visible !== false}
                itemLabel={`第 ${idx + 1} 步`}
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
                <span className="adm-label">步骤编号</span>
                <input
                  className="adm-input"
                  value={item.stepNumber ?? ""}
                  onChange={(e) =>
                    updateItem(idx, { ...item, stepNumber: e.target.value })
                  }
                  placeholder={String(idx + 1).padStart(2, "0")}
                />
              </label>
              <label className="adm-field">
                <span className="adm-label">步骤标题</span>
                <input
                  className="adm-input"
                  value={item.title}
                  onChange={(e) => updateItem(idx, { ...item, title: e.target.value })}
                  placeholder="例如：确认目标结构"
                />
              </label>
              <label className="adm-field">
                <span className="adm-label">耗时或阶段提示</span>
                <input
                  className="adm-input"
                  value={item.durationHint ?? ""}
                  onChange={(e) =>
                    updateItem(idx, { ...item, durationHint: e.target.value })
                  }
                  placeholder="例如：约 2 分钟、即时生效"
                />
              </label>
            </div>

            <label className="adm-field">
              <span className="adm-label">详细操作说明</span>
              <textarea
                className="adm-textarea"
                style={{ minHeight: 76 }}
                value={item.description}
                onChange={(e) =>
                  updateItem(idx, { ...item, description: e.target.value })
                }
                placeholder="补充这一步的具体执行方式与预期结果"
              />
            </label>

            <div className="adm-field-grid adm-field-grid--2">
              <label className="adm-field">
                <span className="adm-label">单步配色覆盖</span>
                <select
                  className="adm-select"
                  value={item.tone ?? ""}
                  onChange={(e) => {
                    const val = e.target.value;
                    updateItem(idx, {
                      ...item,
                      tone: val ? (val as ContainerTone) : undefined,
                    });
                  }}
                >
                  <option value="">跟随区块默认配色</option>
                  {TONE_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </label>
              <div className="adm-field">
                <span className="adm-label">步骤图标</span>
                <IconPickerPro
                  compact
                  label={`第 ${idx + 1} 步图标`}
                  value={item.iconName}
                  onChange={(iconName) => updateItem(idx, { ...item, iconName })}
                />
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
