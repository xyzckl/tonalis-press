import React from "react";
import type {
  FaqGroup,
  GroupedFaqBlock,
  GroupedFaqItem,
} from "../../shared/types";
import { triggerHaptic } from "../../client/engine/haptics";
import { IconPickerPro } from "../components/IconPickerPro";
import { Md3Switch } from "../components/Md3Controls";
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

export function GroupedFaqEditor({
  block,
  onChange,
}: ExtendedBlockEditorProps<GroupedFaqBlock>) {
  const updateGroup = (groupIdx: number, next: FaqGroup) => {
    const groups = [...block.groups];
    groups[groupIdx] = next;
    onChange({ ...block, groups });
  };

  const addGroup = () => {
    const created: FaqGroup = {
      id: makeItemId("grp"),
      visible: true,
      title: `新问答分组 ${block.groups.length + 1}`,
      description: "",
      iconName: "info",
      items: [
        {
          id: makeItemId("gfaq"),
          visible: true,
          question: "请填写访客常见疑问",
          answer: "在这里写下清晰直接的解答说明。",
          defaultOpen: false,
        },
      ],
    };
    onChange({ ...block, groups: [...block.groups, created] });
  };

  const updateQuestion = (
    groupIdx: number,
    itemIdx: number,
    next: GroupedFaqItem,
  ) => {
    const group = block.groups[groupIdx];
    if (!group) return;
    const items = [...group.items];
    items[itemIdx] = next;
    updateGroup(groupIdx, { ...group, items });
  };

  const addQuestion = (groupIdx: number) => {
    const group = block.groups[groupIdx];
    if (!group) return;
    const created: GroupedFaqItem = {
      id: makeItemId("gfaq"),
      visible: true,
      question: "新的常见问题",
      answer: "请填写详细解答。",
      defaultOpen: false,
    };
    updateGroup(groupIdx, { ...group, items: [...group.items, created] });
  };

  const totalQuestions = block.groups.reduce(
    (sum, group) => sum + group.items.length,
    0,
  );

  return (
    <div className="adm-block-ext">
      <div className="adm-block-ext-grid adm-block-ext-grid--3">
        <label className="adm-field">
          <span className="adm-label">分段副标题</span>
          <input
            className="adm-input"
            value={block.sectionSubtitle ?? ""}
            onChange={(e) => onChange({ ...block, sectionSubtitle: e.target.value })}
            placeholder="例如：按主题分类整理，支持快速关键词查找"
          />
        </label>
        <MaterialSelect
          value={block.material}
          onChange={(material) => onChange({ ...block, material })}
        />
        <ToneSelect
          value={block.tone}
          onChange={(tone) => onChange({ ...block, tone })}
          label="问答卡片配色"
        />
      </div>

      <div className="adm-subitem-card">
        <Md3Switch
          checked={block.showSearch}
          onChange={(showSearch) => onChange({ ...block, showSearch })}
          label="显示顶部问答关键词搜索框"
          description="开启后访客可在分组上方输入关键词实时筛选相关问答"
        />
      </div>

      <TonePreviewStrip
        tone={block.tone}
        material={block.material}
        title={block.sectionTitle?.trim() || "分组问答中心外观预览"}
        subtitle={`当前共 ${block.groups.length} 个主题分组、${totalQuestions} 条问答`}
        badge={block.showSearch ? "已开启搜索筛选" : "纯分组浏览"}
        ctaLabel=""
      />

      <BlockValidationNotice block={block} />

      <div className="adm-block-ext-header">
        <strong>问答主题分组（共 {block.groups.length} 组）</strong>
        <button
          type="button"
          className="adm-icon-chip-btn"
          onClick={() => {
            triggerHaptic("tap");
            addGroup();
          }}
        >
          + 添加问答分组
        </button>
      </div>

      {block.groups.length === 0 ? (
        <div className="adm-notice">
          当前还没有问答分组，点击上方「+ 添加问答分组」开始整理帮助内容。
        </div>
      ) : null}

      <div className="adm-list">
        {block.groups.map((group, gIdx) => (
          <div
            key={group.id}
            className="adm-block-ext-group"
            style={group.visible === false ? { opacity: 0.58 } : undefined}
          >
            <div className="adm-row adm-row--between">
              <div className="adm-row" style={{ gap: 8 }}>
                <strong>
                  分组 {gIdx + 1}：{group.title.trim() || "未命名分组"}
                </strong>
                <span className="adm-block-ext-badge">{group.items.length} 条问答</span>
              </div>
              <ItemOrderControls
                index={gIdx}
                total={block.groups.length}
                visible={group.visible !== false}
                itemLabel={`第 ${gIdx + 1} 个问答分组`}
                onToggleVisible={() =>
                  updateGroup(gIdx, { ...group, visible: group.visible === false })
                }
                onMoveUp={() =>
                  onChange({ ...block, groups: moveItem(block.groups, gIdx, -1) })
                }
                onMoveDown={() =>
                  onChange({ ...block, groups: moveItem(block.groups, gIdx, 1) })
                }
                onRemove={() =>
                  onChange({
                    ...block,
                    groups: block.groups.filter((_, idx) => idx !== gIdx),
                  })
                }
              />
            </div>

            <div className="adm-field-grid adm-field-grid--2">
              <label className="adm-field">
                <span className="adm-label">分组标题</span>
                <input
                  className="adm-input"
                  value={group.title}
                  onChange={(e) =>
                    updateGroup(gIdx, { ...group, title: e.target.value })
                  }
                  placeholder="例如：快速上手、数据与备份"
                />
              </label>
              <label className="adm-field">
                <span className="adm-label">分组简介说明（可选）</span>
                <input
                  className="adm-input"
                  value={group.description ?? ""}
                  onChange={(e) =>
                    updateGroup(gIdx, { ...group, description: e.target.value })
                  }
                  placeholder="简要说明这一组包含哪类问题"
                />
              </label>
            </div>

            <div className="adm-field">
              <span className="adm-label">分组图标</span>
              <IconPickerPro
                compact
                label={`第 ${gIdx + 1} 个问答分组图标`}
                value={group.iconName}
                onChange={(iconName) => updateGroup(gIdx, { ...group, iconName })}
              />
            </div>

            <div className="adm-block-ext-header" style={{ paddingTop: 4 }}>
              <span className="adm-label">
                本组问答条目（共 {group.items.length} 条）
              </span>
              <button
                type="button"
                className="adm-icon-chip-btn"
                onClick={() => {
                  triggerHaptic("tap");
                  addQuestion(gIdx);
                }}
              >
                + 添加问题
              </button>
            </div>

            {group.items.length === 0 ? (
              <p className="adm-block-ext-hint">
                此分组下暂无问答，点击上方「+ 添加问题」补充常见解答。
              </p>
            ) : null}

            <div className="adm-list" style={{ gap: 10 }}>
              {group.items.map((item, iIdx) => (
                <div
                  key={item.id}
                  className="adm-subitem-card"
                  data-hidden={item.visible === false ? "true" : "false"}
                >
                  <div className="adm-row adm-row--between">
                    <div className="adm-row" style={{ gap: 6 }}>
                      <strong>问题 {iIdx + 1}</strong>
                      <button
                        type="button"
                        className="adm-icon-chip-btn"
                        aria-pressed={Boolean(item.defaultOpen)}
                        style={
                          item.defaultOpen
                            ? {
                                backgroundColor: "var(--md-sys-color-primary-container)",
                                color: "var(--md-sys-color-on-primary-container)",
                                borderColor: "var(--md-sys-color-primary)",
                              }
                            : undefined
                        }
                        onClick={() => {
                          triggerHaptic("tap");
                          updateQuestion(gIdx, iIdx, {
                            ...item,
                            defaultOpen: !item.defaultOpen,
                          });
                        }}
                      >
                        {item.defaultOpen ? "默认展开：开" : "默认展开：关"}
                      </button>
                    </div>

                    <ItemOrderControls
                      index={iIdx}
                      total={group.items.length}
                      visible={item.visible !== false}
                      itemLabel={`第 ${iIdx + 1} 条问题`}
                      onToggleVisible={() =>
                        updateQuestion(gIdx, iIdx, {
                          ...item,
                          visible: item.visible === false,
                        })
                      }
                      onMoveUp={() =>
                        updateGroup(gIdx, {
                          ...group,
                          items: moveItem(group.items, iIdx, -1),
                        })
                      }
                      onMoveDown={() =>
                        updateGroup(gIdx, {
                          ...group,
                          items: moveItem(group.items, iIdx, 1),
                        })
                      }
                      onRemove={() =>
                        updateGroup(gIdx, {
                          ...group,
                          items: group.items.filter((_, idx) => idx !== iIdx),
                        })
                      }
                    />
                  </div>

                  <label className="adm-field">
                    <span className="adm-label">问题标题</span>
                    <input
                      className="adm-input"
                      value={item.question}
                      onChange={(e) =>
                        updateQuestion(gIdx, iIdx, {
                          ...item,
                          question: e.target.value,
                        })
                      }
                      placeholder="输入访客最常提问的句子"
                    />
                  </label>

                  <label className="adm-field">
                    <span className="adm-label">回答正文</span>
                    <textarea
                      className="adm-textarea"
                      style={{ minHeight: 78 }}
                      value={item.answer}
                      onChange={(e) =>
                        updateQuestion(gIdx, iIdx, {
                          ...item,
                          answer: e.target.value,
                        })
                      }
                      placeholder="用简洁平实的语言直接给出答案与操作指引"
                    />
                  </label>
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
