import React from "react";
import type { MetricItem, MetricsGridBlock } from "../../shared/types";
import { IconPickerPro } from "../components/IconPickerPro";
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

export function MetricsGridEditor({
  block,
  onChange,
}: ExtendedBlockEditorProps<MetricsGridBlock>) {
  const updateItem = (index: number, next: MetricItem) => {
    const items = [...block.items];
    items[index] = next;
    onChange({ ...block, items });
  };

  const addItem = () => {
    const created: MetricItem = {
      id: makeItemId("met"),
      visible: true,
      label: "新增核心指标",
      value: "100",
      unit: "%",
      trend: "稳定增长",
      trendDirection: "up",
      note: "",
      iconName: "chart",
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
            placeholder="简短补充这组数据的统计背景"
          />
        </label>
        <label className="adm-field">
          <span className="adm-label">桌面端每行列数</span>
          <select
            className="adm-select"
            value={block.columnsDesktop}
            onChange={(e) =>
              onChange({ ...block, columnsDesktop: Number(e.target.value) as 2 | 3 | 4 })
            }
          >
            <option value={2}>每行 2 列</option>
            <option value={3}>每行 3 列</option>
            <option value={4}>每行 4 列</option>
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
        title={
          firstVisible
            ? `${firstVisible.label || "数据指标"}：${firstVisible.value}${firstVisible.unit ?? ""}`
            : "关键数据指标卡片样式"
        }
        badge={firstVisible?.trend || "趋势标签"}
        ctaLabel=""
      />

      <BlockValidationNotice block={block} />

      <div className="adm-block-ext-header">
        <strong>数字指标列表（共 {block.items.length} 项）</strong>
        <button type="button" className="adm-icon-chip-btn" onClick={addItem}>
          + 添加数字指标
        </button>
      </div>

      {block.items.length === 0 ? (
        <div className="adm-notice">
          当前还没有指标卡片，点击上方「+ 添加数字指标」创建第一组展示数据。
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
                  指标 {idx + 1}：{item.label.trim() || "未命名指标"}
                </strong>
                {item.value.trim() ? (
                  <span className="adm-block-ext-badge">
                    {item.value}
                    {item.unit ?? ""}
                  </span>
                ) : null}
              </div>
              <ItemOrderControls
                index={idx}
                total={block.items.length}
                visible={item.visible !== false}
                itemLabel={`第 ${idx + 1} 项指标`}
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
                <span className="adm-label">指标名称</span>
                <input
                  className="adm-input"
                  value={item.label}
                  onChange={(e) => updateItem(idx, { ...item, label: e.target.value })}
                  placeholder="例如：全年服务可用率"
                />
              </label>
              <label className="adm-field">
                <span className="adm-label">核心数值</span>
                <input
                  className="adm-input"
                  value={item.value}
                  onChange={(e) => updateItem(idx, { ...item, value: e.target.value })}
                  placeholder="例如：99.98"
                />
              </label>
              <label className="adm-field">
                <span className="adm-label">数值单位</span>
                <input
                  className="adm-input"
                  value={item.unit ?? ""}
                  onChange={(e) => updateItem(idx, { ...item, unit: e.target.value })}
                  placeholder="例如：%、ms、+"
                />
              </label>
            </div>

            <div className="adm-block-ext-grid adm-block-ext-grid--3">
              <label className="adm-field">
                <span className="adm-label">趋势说明文字</span>
                <input
                  className="adm-input"
                  value={item.trend ?? ""}
                  onChange={(e) => updateItem(idx, { ...item, trend: e.target.value })}
                  placeholder="例如：较上季提升 18%"
                />
              </label>
              <label className="adm-field">
                <span className="adm-label">趋势方向</span>
                <select
                  className="adm-select"
                  value={item.trendDirection ?? ""}
                  onChange={(e) => {
                    const raw = e.target.value;
                    updateItem(idx, {
                      ...item,
                      trendDirection:
                        raw === "up" || raw === "down" || raw === "flat"
                          ? raw
                          : undefined,
                    });
                  }}
                >
                  <option value="">不显示方向箭头</option>
                  <option value="up">向上增长</option>
                  <option value="down">向下降低</option>
                  <option value="flat">保持平稳</option>
                </select>
              </label>
              <ToneSelect
                value={item.tone}
                onChange={(tone) => updateItem(idx, { ...item, tone })}
                label="卡片配色"
              />
            </div>

            <label className="adm-field">
              <span className="adm-label">底部补充注释</span>
              <input
                className="adm-input"
                value={item.note ?? ""}
                onChange={(e) => updateItem(idx, { ...item, note: e.target.value })}
                placeholder="例如：数据统计周期或采集口径说明"
              />
            </label>

            <TonePreviewStrip
              tone={item.tone}
              material={block.material}
              title={`${item.label.trim() || "指标名称"}：${item.value.trim() || "—"}${item.unit ?? ""}`}
              subtitle={item.note?.trim() || undefined}
              badge={item.trend?.trim() || undefined}
              ctaLabel=""
            />

            <div className="adm-field">
              <span className="adm-label">配饰图标</span>
              <IconPickerPro
                compact
                label={`第 ${idx + 1} 项指标图标`}
                value={item.iconName}
                onChange={(iconName) => updateItem(idx, { ...item, iconName })}
              />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
