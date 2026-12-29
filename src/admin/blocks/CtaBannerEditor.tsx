import React from "react";
import type { CtaBannerBlock } from "../../shared/types";
import { IconPickerPro } from "../components/IconPickerPro";
import {
  BlockValidationNotice,
  CtaActionEditor,
  MaterialSelect,
  TonePreviewStrip,
  ToneSelect,
  type ExtendedBlockEditorProps,
} from "./TonePreviewStrip";

export function CtaBannerEditor({
  block,
  onChange,
}: ExtendedBlockEditorProps<CtaBannerBlock>) {
  return (
    <div className="adm-block-ext">
      <div className="adm-block-ext-grid adm-block-ext-grid--3">
        <label className="adm-field">
          <span className="adm-label">内容对齐方式</span>
          <select
            className="adm-select"
            value={block.align}
            onChange={(e) =>
              onChange({ ...block, align: e.target.value as "left" | "center" })
            }
          >
            <option value="center">居中聚焦排版</option>
            <option value="left">左对齐横向排版</option>
          </select>
        </label>
        <MaterialSelect
          value={block.material}
          onChange={(material) => onChange({ ...block, material })}
        />
        <ToneSelect
          value={block.tone}
          onChange={(tone) => onChange({ ...block, tone })}
          label="横幅容器配色"
        />
      </div>

      <TonePreviewStrip
        tone={block.tone}
        material={block.material}
        title={block.title.trim() || "行动引导横幅标题预览"}
        subtitle={block.description.trim() || undefined}
        badge={block.eyebrow?.trim() || (block.align === "center" ? "居中横幅" : "左对齐横幅")}
        ctaLabel={block.primaryCta.label || "立即行动"}
      />

      <BlockValidationNotice block={block} />

      <div className="adm-field-grid adm-field-grid--2">
        <label className="adm-field">
          <span className="adm-label">顶部引导短标签</span>
          <input
            className="adm-input"
            value={block.eyebrow ?? ""}
            onChange={(e) => onChange({ ...block, eyebrow: e.target.value })}
            placeholder="例如：立即行动、限时体验"
          />
        </label>
        <label className="adm-field">
          <span className="adm-label">横幅主标题</span>
          <input
            className="adm-input"
            value={block.title}
            onChange={(e) => onChange({ ...block, title: e.target.value })}
            placeholder="例如：准备好升级你的公开主页了吗？"
          />
        </label>
      </div>

      <label className="adm-field">
        <span className="adm-label">号召说明文字</span>
        <textarea
          className="adm-textarea"
          style={{ minHeight: 84 }}
          value={block.description}
          onChange={(e) => onChange({ ...block, description: e.target.value })}
          placeholder="用一两句话说明点击按钮后访客能获得什么帮助或体验"
        />
      </label>

      <div className="adm-field">
        <span className="adm-label">横幅主题图标</span>
        <IconPickerPro
          compact
          label="行动引导横幅图标"
          value={block.iconName}
          onChange={(iconName) => onChange({ ...block, iconName })}
        />
      </div>

      <CtaActionEditor
        title="主要行动按钮（必填）"
        value={block.primaryCta}
        required
        allowClear={false}
        defaultLabel="立即开始"
        defaultHref="/contact"
        onChange={(next) => {
          if (next) {
            onChange({ ...block, primaryCta: next });
          }
        }}
      />

      <CtaActionEditor
        title="次要辅助按钮（可选）"
        value={block.secondaryCta}
        allowClear
        defaultLabel="浏览文档"
        defaultHref="/docs"
        onChange={(secondaryCta) => onChange({ ...block, secondaryCta })}
      />
    </div>
  );
}
