import React from "react";
import type { PricingPlan, PricingTableBlock } from "../../shared/types";
import { Md3Switch } from "../components/Md3Controls";
import {
  BlockValidationNotice,
  CtaActionEditor,
  ItemOrderControls,
  MaterialSelect,
  TonePreviewStrip,
  ToneSelect,
  makeItemId,
  moveItem,
  type ExtendedBlockEditorProps,
} from "./TonePreviewStrip";

export function PricingTableEditor({
  block,
  onChange,
}: ExtendedBlockEditorProps<PricingTableBlock>) {
  const updatePlan = (index: number, next: PricingPlan) => {
    const plans = [...block.plans];
    plans[index] = next;
    onChange({ ...block, plans });
  };

  const addPlan = () => {
    const created: PricingPlan = {
      id: makeItemId("plan"),
      visible: true,
      name: `方案 ${block.plans.length + 1}`,
      badge: "",
      priceMonthly: "¥99",
      priceYearly: "¥79",
      periodLabel: "/ 月",
      description: "适合成长型团队与进阶使用场景。",
      features: ["包含基础功能支持", "优先响应服务"],
      highlighted: false,
      cta: {
        label: "立即选择",
        href: "/contact",
        style: "tonal",
      },
      tone: "surface",
    };
    onChange({ ...block, plans: [...block.plans, created] });
  };

  return (
    <div className="adm-block-ext">
      <div className="adm-block-ext-grid adm-block-ext-grid--3">
        <label className="adm-field">
          <span className="adm-label">分段副标题</span>
          <input
            className="adm-input"
            value={block.sectionSubtitle ?? ""}
            onChange={(e) => onChange({ ...block, sectionSubtitle: e.target.value })}
            placeholder="例如：按实际规模灵活选用，随时升级"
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

      <div className="adm-block-ext-group">
        <Md3Switch
          checked={block.enableBillingToggle}
          onChange={(enableBillingToggle) =>
            onChange({ ...block, enableBillingToggle })
          }
          label="启用按月与按年计费切换"
          description="开启后访客可在方案顶部一键切换查看月付与年付价格"
        />
        {block.enableBillingToggle ? (
          <div className="adm-block-ext-grid adm-block-ext-grid--3">
            <label className="adm-field">
              <span className="adm-label">按月切换文字</span>
              <input
                className="adm-input"
                value={block.monthlyLabel}
                onChange={(e) => onChange({ ...block, monthlyLabel: e.target.value })}
                placeholder="例如：按月付费"
              />
            </label>
            <label className="adm-field">
              <span className="adm-label">按年切换文字</span>
              <input
                className="adm-input"
                value={block.yearlyLabel}
                onChange={(e) => onChange({ ...block, yearlyLabel: e.target.value })}
                placeholder="例如：按年付费"
              />
            </label>
            <label className="adm-field">
              <span className="adm-label">年付优惠提示标签</span>
              <input
                className="adm-input"
                value={block.yearlySavingsNote ?? ""}
                onChange={(e) =>
                  onChange({ ...block, yearlySavingsNote: e.target.value })
                }
                placeholder="例如：省 20%"
              />
            </label>
          </div>
        ) : null}
      </div>

      <BlockValidationNotice block={block} />

      <div className="adm-block-ext-header">
        <strong>套餐方案列表（共 {block.plans.length} 套）</strong>
        <button type="button" className="adm-icon-chip-btn" onClick={addPlan}>
          + 添加方案
        </button>
      </div>

      {block.plans.length === 0 ? (
        <div className="adm-notice">
          当前还没有套餐方案，点击上方「+ 添加方案」配置第一套价格与权益。
        </div>
      ) : null}

      <div className="adm-list">
        {block.plans.map((plan, idx) => {
          const validFeatureCount = plan.features.filter((line) => line.trim().length > 0).length;
          return (
            <div
              key={plan.id}
              className="adm-block-ext-card"
              data-highlighted={plan.highlighted ? "true" : "false"}
              style={plan.visible === false ? { opacity: 0.58 } : undefined}
            >
              <div className="adm-row adm-row--between">
                <div className="adm-row" style={{ gap: 8 }}>
                  <strong>
                    方案 {idx + 1}：{plan.name.trim() || "未命名方案"}
                  </strong>
                  {plan.highlighted ? (
                    <span className="adm-block-ext-badge">重点推荐</span>
                  ) : null}
                  {plan.badge?.trim() ? (
                    <span className="adm-block-ext-badge">{plan.badge}</span>
                  ) : null}
                </div>
                <ItemOrderControls
                  index={idx}
                  total={block.plans.length}
                  visible={plan.visible !== false}
                  itemLabel={`第 ${idx + 1} 个方案`}
                  onToggleVisible={() =>
                    updatePlan(idx, { ...plan, visible: plan.visible === false })
                  }
                  onMoveUp={() =>
                    onChange({ ...block, plans: moveItem(block.plans, idx, -1) })
                  }
                  onMoveDown={() =>
                    onChange({ ...block, plans: moveItem(block.plans, idx, 1) })
                  }
                  onRemove={() =>
                    onChange({
                      ...block,
                      plans: block.plans.filter((_, planIdx) => planIdx !== idx),
                    })
                  }
                />
              </div>

              <div className="adm-block-ext-grid adm-block-ext-grid--3">
                <label className="adm-field">
                  <span className="adm-label">方案名称</span>
                  <input
                    className="adm-input"
                    value={plan.name}
                    onChange={(e) => updatePlan(idx, { ...plan, name: e.target.value })}
                    placeholder="例如：专业版"
                  />
                </label>
                <label className="adm-field">
                  <span className="adm-label">顶部推荐角标</span>
                  <input
                    className="adm-input"
                    value={plan.badge ?? ""}
                    onChange={(e) => updatePlan(idx, { ...plan, badge: e.target.value })}
                    placeholder="例如：最受欢迎"
                  />
                </label>
                <ToneSelect
                  value={plan.tone}
                  onChange={(tone) => updatePlan(idx, { ...plan, tone })}
                  label="方案卡片配色"
                />
              </div>

              <div className="adm-block-ext-grid adm-block-ext-grid--3">
                <label className="adm-field">
                  <span className="adm-label">按月价格</span>
                  <input
                    className="adm-input"
                    value={plan.priceMonthly}
                    onChange={(e) =>
                      updatePlan(idx, { ...plan, priceMonthly: e.target.value })
                    }
                    placeholder="例如：¥49 或 免费"
                  />
                </label>
                <label className="adm-field">
                  <span className="adm-label">按年折算价格</span>
                  <input
                    className="adm-input"
                    value={plan.priceYearly ?? ""}
                    onChange={(e) =>
                      updatePlan(idx, { ...plan, priceYearly: e.target.value })
                    }
                    placeholder="例如：¥39"
                  />
                </label>
                <label className="adm-field">
                  <span className="adm-label">价格周期后缀</span>
                  <input
                    className="adm-input"
                    value={plan.periodLabel ?? ""}
                    onChange={(e) =>
                      updatePlan(idx, { ...plan, periodLabel: e.target.value })
                    }
                    placeholder="例如：/ 月"
                  />
                </label>
              </div>

              <label className="adm-field">
                <span className="adm-label">适用人群与方案简介</span>
                <input
                  className="adm-input"
                  value={plan.description}
                  onChange={(e) =>
                    updatePlan(idx, { ...plan, description: e.target.value })
                  }
                  placeholder="一句话说明该方案最适合哪类访客"
                />
              </label>

              <Md3Switch
                checked={Boolean(plan.highlighted)}
                onChange={(highlighted) => updatePlan(idx, { ...plan, highlighted })}
                label="高亮标记为推荐方案"
                description="开启后会突出此卡片边框与视觉层级，引导访客优先关注"
              />

              <label className="adm-field">
                <span className="adm-label">
                  权益清单（每行一条，当前已填写 {validFeatureCount} 条）
                </span>
                <textarea
                  className="adm-textarea"
                  style={{ minHeight: 112 }}
                  value={plan.features.join("\n")}
                  onChange={(e) =>
                    updatePlan(idx, {
                      ...plan,
                      features: e.target.value.split("\n"),
                    })
                  }
                  placeholder={"每行输入一条包含权益，例如：\n包含基础版全部能力\n支持完整数据备份与迁移预检"}
                />
              </label>

              <TonePreviewStrip
                tone={plan.tone}
                material={block.material}
                title={`${plan.name.trim() || "方案名称"} · ${plan.priceMonthly.trim() || "待定价"}${plan.periodLabel ?? ""}`}
                subtitle={plan.description.trim() || undefined}
                badge={plan.badge?.trim() || (plan.highlighted ? "推荐方案" : undefined)}
                ctaLabel={plan.cta?.label || ""}
              />

              <CtaActionEditor
                title="方案底部行动按钮"
                value={plan.cta}
                allowClear
                defaultLabel={`选择${plan.name.trim() || "此方案"}`}
                defaultHref="/contact"
                onChange={(cta) => updatePlan(idx, { ...plan, cta })}
              />
            </div>
          );
        })}
      </div>
    </div>
  );
}
