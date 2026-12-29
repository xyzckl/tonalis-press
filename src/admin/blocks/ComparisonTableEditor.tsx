import React from "react";
import type { ComparisonRow, ComparisonTableBlock } from "../../shared/types";
import { triggerHaptic } from "../../client/engine/haptics";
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

const QUICK_FILL_VALUES = ["✓", "—", "支持", "不支持"] as const;

export function ComparisonTableEditor({
  block,
  onChange,
}: ExtendedBlockEditorProps<ComparisonTableBlock>) {
  const columnCount = block.columns.length;
  const hasMisalignedRows = block.rows.some((row) => row.values.length !== columnCount);

  const renameColumn = (colIdx: number, name: string) => {
    const columns = [...block.columns];
    columns[colIdx] = name;
    onChange({ ...block, columns });
  };

  const addColumn = () => {
    const nextColName = `方案 ${block.columns.length + 1}`;
    const columns = [...block.columns, nextColName];
    const rows = block.rows.map((row) => ({
      ...row,
      values: [...row.values, "—"],
    }));
    onChange({ ...block, columns, rows });
  };

  const removeColumn = (colIdx: number) => {
    if (block.columns.length <= 2) return;
    const columns = block.columns.filter((_, idx) => idx !== colIdx);
    const rows = block.rows.map((row) => ({
      ...row,
      values: row.values.filter((_, idx) => idx !== colIdx),
    }));
    let highlightColumnIndex = block.highlightColumnIndex;
    if (highlightColumnIndex !== undefined) {
      if (highlightColumnIndex === colIdx) {
        highlightColumnIndex = undefined;
      } else if (highlightColumnIndex > colIdx) {
        highlightColumnIndex -= 1;
      }
    }
    onChange({ ...block, columns, rows, highlightColumnIndex });
  };

  const moveColumn = (colIdx: number, delta: -1 | 1) => {
    const target = colIdx + delta;
    if (target < 0 || target >= block.columns.length) return;
    const columns = moveItem(block.columns, colIdx, delta);
    const rows = block.rows.map((row) => {
      const aligned = block.columns.map((_, i) => row.values[i] ?? "");
      return { ...row, values: moveItem(aligned, colIdx, delta) };
    });
    let highlightColumnIndex = block.highlightColumnIndex;
    if (highlightColumnIndex === colIdx) {
      highlightColumnIndex = target;
    } else if (highlightColumnIndex === target) {
      highlightColumnIndex = colIdx;
    }
    onChange({ ...block, columns, rows, highlightColumnIndex });
  };

  const alignAllRowValues = () => {
    const rows = block.rows.map((row) => ({
      ...row,
      values: block.columns.map((_, i) => row.values[i] ?? "—"),
    }));
    onChange({ ...block, rows });
  };

  const updateRow = (rowIdx: number, next: ComparisonRow) => {
    const rows = [...block.rows];
    rows[rowIdx] = next;
    onChange({ ...block, rows });
  };

  const updateRowCell = (rowIdx: number, colIdx: number, val: string) => {
    const row = block.rows[rowIdx];
    if (!row) return;
    const values = block.columns.map((_, i) => row.values[i] ?? "");
    values[colIdx] = val;
    updateRow(rowIdx, { ...row, values });
  };

  const addRow = () => {
    const created: ComparisonRow = {
      id: makeItemId("row"),
      visible: true,
      category: block.rows[block.rows.length - 1]?.category ?? "",
      feature: "新增对比指标",
      values: block.columns.map(() => "—"),
      note: "",
    };
    onChange({ ...block, rows: [...block.rows, created] });
  };

  const highlightedLabel =
    block.highlightColumnIndex !== undefined
      ? block.columns[block.highlightColumnIndex]
      : undefined;

  return (
    <div className="adm-block-ext">
      <div className="adm-block-ext-grid adm-block-ext-grid--3">
        <label className="adm-field">
          <span className="adm-label">分段副标题</span>
          <input
            className="adm-input"
            value={block.sectionSubtitle ?? ""}
            onChange={(e) => onChange({ ...block, sectionSubtitle: e.target.value })}
            placeholder="例如：逐项对照各版本的功能差异"
          />
        </label>
        <MaterialSelect
          value={block.material}
          onChange={(material) => onChange({ ...block, material })}
        />
        <ToneSelect
          value={block.tone}
          onChange={(tone) => onChange({ ...block, tone })}
          label="表格容器配色"
        />
      </div>

      <TonePreviewStrip
        tone={block.tone}
        material={block.material}
        title={block.sectionTitle?.trim() || "规格参数对比表外观预览"}
        subtitle={`当前共 ${columnCount} 个对比列、${block.rows.length} 行指标`}
        badge={highlightedLabel ? `推荐列：${highlightedLabel}` : "均衡对比"}
        ctaLabel=""
      />

      <BlockValidationNotice block={block} />

      {/* Dynamic Columns Management */}
      <div className="adm-block-ext-group">
        <div className="adm-block-ext-header">
          <strong>表头对比列设置（至少保留 2 列）</strong>
          <button
            type="button"
            className="adm-icon-chip-btn"
            onClick={() => {
              triggerHaptic("tap");
              addColumn();
            }}
          >
            + 添加对比列
          </button>
        </div>

        <div className="adm-list" style={{ gap: 8 }}>
          {block.columns.map((col, colIdx) => (
            <div key={colIdx} className="adm-row" style={{ gap: 6 }}>
              <span className="adm-block-ext-badge">第 {colIdx + 1} 列</span>
              <input
                className="adm-input"
                style={{ flex: "1 1 180px" }}
                value={col}
                onChange={(e) => renameColumn(colIdx, e.target.value)}
                placeholder={`第 ${colIdx + 1} 列名称`}
                aria-label={`第 ${colIdx + 1} 列标题`}
              />
              <button
                type="button"
                className="adm-icon-chip-btn"
                disabled={colIdx === 0}
                onClick={() => {
                  triggerHaptic("tap");
                  moveColumn(colIdx, -1);
                }}
              >
                左移
              </button>
              <button
                type="button"
                className="adm-icon-chip-btn"
                disabled={colIdx >= block.columns.length - 1}
                onClick={() => {
                  triggerHaptic("tap");
                  moveColumn(colIdx, 1);
                }}
              >
                右移
              </button>
              <button
                type="button"
                className="adm-icon-chip-btn adm-icon-chip-btn--danger"
                disabled={block.columns.length <= 2}
                title={block.columns.length <= 2 ? "至少需要保留 2 个对比列" : "删除此列"}
                onClick={() => {
                  triggerHaptic("tap");
                  removeColumn(colIdx);
                }}
              >
                删除列
              </button>
            </div>
          ))}
        </div>

        <label className="adm-field">
          <span className="adm-label">高亮推荐列</span>
          <select
            className="adm-select"
            value={
              block.highlightColumnIndex !== undefined
                ? String(block.highlightColumnIndex)
                : ""
            }
            onChange={(e) => {
              const raw = e.target.value;
              onChange({
                ...block,
                highlightColumnIndex: raw === "" ? undefined : Number(raw),
              });
            }}
          >
            <option value="">不高亮任何列</option>
            {block.columns.map((col, colIdx) => (
              <option key={colIdx} value={colIdx}>
                第 {colIdx + 1} 列：{col.trim() || "未命名列"}
              </option>
            ))}
          </select>
        </label>
      </div>

      {hasMisalignedRows ? (
        <div className="adm-notice adm-notice--error">
          <div className="adm-row adm-row--between">
            <span>检测到部分对比行的单元格数量与当前列数不一致。</span>
            <button
              type="button"
              className="adm-icon-chip-btn"
              onClick={alignAllRowValues}
            >
              一键对齐列数
            </button>
          </div>
        </div>
      ) : null}

      {/* Rows List */}
      <div className="adm-block-ext-header">
        <strong>对比指标行（共 {block.rows.length} 行）</strong>
        <button
          type="button"
          className="adm-icon-chip-btn"
          onClick={() => {
            triggerHaptic("tap");
            addRow();
          }}
        >
          + 添加对比行
        </button>
      </div>

      {block.rows.length === 0 ? (
        <div className="adm-notice">
          当前还没有对比指标行，点击上方「+ 添加对比行」开始录入对比项。
        </div>
      ) : null}

      <div className="adm-list">
        {block.rows.map((row, rowIdx) => (
          <div
            key={row.id}
            className="adm-subitem-card"
            data-hidden={row.visible === false ? "true" : "false"}
          >
            <div className="adm-row adm-row--between">
              <div className="adm-row" style={{ gap: 8 }}>
                <strong>
                  第 {rowIdx + 1} 行：{row.feature.trim() || "未命名指标"}
                </strong>
                {row.category?.trim() ? (
                  <span className="adm-block-ext-badge">{row.category}</span>
                ) : null}
              </div>
              <ItemOrderControls
                index={rowIdx}
                total={block.rows.length}
                visible={row.visible !== false}
                itemLabel={`第 ${rowIdx + 1} 行对比项`}
                onToggleVisible={() =>
                  updateRow(rowIdx, { ...row, visible: row.visible === false })
                }
                onMoveUp={() =>
                  onChange({ ...block, rows: moveItem(block.rows, rowIdx, -1) })
                }
                onMoveDown={() =>
                  onChange({ ...block, rows: moveItem(block.rows, rowIdx, 1) })
                }
                onRemove={() =>
                  onChange({
                    ...block,
                    rows: block.rows.filter((_, idx) => idx !== rowIdx),
                  })
                }
              />
            </div>

            <div className="adm-block-ext-grid adm-block-ext-grid--3">
              <label className="adm-field">
                <span className="adm-label">所属分类分组（可选）</span>
                <input
                  className="adm-input"
                  value={row.category ?? ""}
                  onChange={(e) =>
                    updateRow(rowIdx, { ...row, category: e.target.value })
                  }
                  placeholder="例如：内容与发布、安全与协作"
                />
              </label>
              <label className="adm-field">
                <span className="adm-label">对比项目名称</span>
                <input
                  className="adm-input"
                  value={row.feature}
                  onChange={(e) =>
                    updateRow(rowIdx, { ...row, feature: e.target.value })
                  }
                  placeholder="例如：自定义页面数量"
                />
              </label>
              <label className="adm-field">
                <span className="adm-label">行内补充说明（可选）</span>
                <input
                  className="adm-input"
                  value={row.note ?? ""}
                  onChange={(e) =>
                    updateRow(rowIdx, { ...row, note: e.target.value })
                  }
                  placeholder="解释该指标的具体规则"
                />
              </label>
            </div>

            <div className="adm-block-ext-matrix">
              <table>
                <thead>
                  <tr>
                    {block.columns.map((col, colIdx) => (
                      <th key={colIdx}>
                        {col.trim() || `第 ${colIdx + 1} 列`}
                        {block.highlightColumnIndex === colIdx ? "（推荐）" : ""}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  <tr>
                    {block.columns.map((col, colIdx) => {
                      const cellVal = row.values[colIdx] ?? "";
                      return (
                        <td key={colIdx}>
                          <div className="adm-list" style={{ gap: 6 }}>
                            <input
                              className="adm-input"
                              value={cellVal}
                              onChange={(e) =>
                                updateRowCell(rowIdx, colIdx, e.target.value)
                              }
                              aria-label={`${row.feature || `第 ${rowIdx + 1} 行`} - ${col || `第 ${colIdx + 1} 列`}`}
                              placeholder="填写对比值"
                            />
                            <div className="adm-row" style={{ gap: 4 }}>
                              {QUICK_FILL_VALUES.map((preset) => (
                                <button
                                  key={preset}
                                  type="button"
                                  className="adm-icon-pro-tab"
                                  data-active={cellVal === preset ? "true" : "false"}
                                  onClick={() => {
                                    triggerHaptic("tap");
                                    updateRowCell(rowIdx, colIdx, preset);
                                  }}
                                >
                                  {preset}
                                </button>
                              ))}
                            </div>
                          </div>
                        </td>
                      );
                    })}
                  </tr>
                </tbody>
              </table>
            </div>
          </div>
        ))}
      </div>

      <label className="adm-field">
        <span className="adm-label">表底附注说明</span>
        <textarea
          className="adm-textarea"
          style={{ minHeight: 74 }}
          value={block.footnote ?? ""}
          onChange={(e) => onChange({ ...block, footnote: e.target.value })}
          placeholder="例如：所有方案均包含常规安全更新；如需定制支持请联系我们。"
        />
      </label>
    </div>
  );
}
