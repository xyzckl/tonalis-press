import React from "react";
import type {
  ContainerMaterial,
  ContainerTone,
  CtaAction,
} from "../../shared/types";
import { sanitizeUrl } from "../../shared/validation";
import { validateExtendedBlock, type ExtendedPageBlock } from "../../shared/blocks";
import { triggerHaptic } from "../../client/engine/haptics";

export type MediaPickerCallback = (onSelect: (url: string) => void) => void;
export type UploadCallback = (
  file: File | undefined,
  onUrl: (url: string) => void,
) => void | Promise<void>;

export interface ExtendedBlockEditorProps<T extends ExtendedPageBlock> {
  block: T;
  onChange: (next: T) => void;
  r2Enabled: boolean;
  onOpenMediaPicker?: MediaPickerCallback;
  onUpload?: UploadCallback;
}

export interface ToneMeta {
  value: ContainerTone;
  label: string;
  usage: string;
}

export interface MaterialMeta {
  value: ContainerMaterial;
  label: string;
  description: string;
}

export const TONE_OPTIONS: readonly ToneMeta[] = [
  {
    value: "surface",
    label: "常规背景色",
    usage: "适合常规正文、列表与平稳易读的卡片",
  },
  {
    value: "primary",
    label: "主强调色",
    usage: "适合整页最核心的视觉焦点或主要行动区域",
  },
  {
    value: "secondary",
    label: "次级配色",
    usage: "适合辅助信息分组与柔和视觉层次",
  },
  {
    value: "tertiary",
    label: "点睛强调色",
    usage: "适合突出亮点、推荐标签与精选内容",
  },
  {
    value: "error",
    label: "警示配色",
    usage: "适合风险提醒、重要通知或限制说明",
  },
] as const;

export const MATERIAL_OPTIONS: readonly MaterialMeta[] = [
  {
    value: "inherit",
    label: "跟随站点默认",
    description: "沿用全局外观设置中的默认卡片质感",
  },
  {
    value: "solid",
    label: "纯色平面",
    description: "不透明纯色表面，文字对比度最稳定",
  },
  {
    value: "tonal",
    label: "柔和色调面",
    description: "轻盈的主题色浅底，适合多卡整齐排列",
  },
  {
    value: "raised",
    label: "轻浮层卡片",
    description: "带柔和投影的浮起层次，视觉边界更清晰",
  },
  {
    value: "glass",
    label: "通透毛玻璃",
    description: "单层磨砂半透明效果，适合搭配背景图片",
  },
  {
    value: "emphasis",
    label: "重点强调面",
    description: "高对比高饱和容器，适合横幅与主推方案",
  },
] as const;

const TONE_MAP: Record<ContainerTone, ToneMeta> = {
  surface: TONE_OPTIONS[0]!,
  primary: TONE_OPTIONS[1]!,
  secondary: TONE_OPTIONS[2]!,
  tertiary: TONE_OPTIONS[3]!,
  error: TONE_OPTIONS[4]!,
};

const MATERIAL_MAP: Record<ContainerMaterial, MaterialMeta> = {
  inherit: MATERIAL_OPTIONS[0]!,
  solid: MATERIAL_OPTIONS[1]!,
  tonal: MATERIAL_OPTIONS[2]!,
  raised: MATERIAL_OPTIONS[3]!,
  glass: MATERIAL_OPTIONS[4]!,
  emphasis: MATERIAL_OPTIONS[5]!,
};

export function makeItemId(prefix: string): string {
  const rand =
    typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
      ? crypto.randomUUID().slice(0, 8)
      : Math.random().toString(36).slice(2, 10);
  return `${prefix}-${rand}`;
}

export function moveItem<T>(items: readonly T[], index: number, delta: -1 | 1): T[] {
  const target = index + delta;
  if (index < 0 || index >= items.length || target < 0 || target >= items.length) {
    return [...items];
  }
  const next = [...items];
  const current = next[index];
  const swapped = next[target];
  if (current === undefined || swapped === undefined) {
    return next;
  }
  next[index] = swapped;
  next[target] = current;
  return next;
}

export interface TonePreviewStripProps {
  tone: ContainerTone;
  material?: ContainerMaterial;
  title?: string;
  subtitle?: string;
  badge?: string;
  ctaLabel?: string;
}

/**
 * Live Monet card strip previewing the paired container tone, surface material,
 * muted helper copy, badge chip, and action button.
 */
export function TonePreviewStrip({
  tone,
  material = "inherit",
  title,
  subtitle,
  badge,
  ctaLabel = "示例按钮",
}: TonePreviewStripProps) {
  const toneMeta = TONE_MAP[tone] ?? TONE_MAP.surface;
  const matMeta = MATERIAL_MAP[material] ?? MATERIAL_MAP.inherit;
  const materialClass = material !== "inherit" ? ` tp-mat--${material}` : "";
  const resolvedTitle = title?.trim() || `${toneMeta.label}预览`;
  const resolvedSubtitle =
    subtitle?.trim() || `${toneMeta.label} · ${matMeta.label} · ${toneMeta.usage}`;
  const resolvedBadge = badge?.trim() || matMeta.label;
  const resolvedCta = ctaLabel.trim();

  return (
    <div
      className={`adm-tone-preview-strip tp-tone--${tone}${materialClass}`}
      aria-label={`外观预览：${toneMeta.label}，${matMeta.label}`}
    >
      <div style={{ display: "flex", flexDirection: "column", gap: 3, minWidth: 0, flex: "1 1 200px" }}>
        <strong style={{ fontSize: "0.86rem", lineHeight: 1.35 }}>
          {resolvedTitle}
        </strong>
        <span
          style={{
            fontSize: "0.76rem",
            color: "var(--tp-card-muted)",
            opacity: 0.9,
            lineHeight: 1.45,
          }}
        >
          {resolvedSubtitle}
        </span>
      </div>
      <div className="adm-row" style={{ gap: 6, flexShrink: 0 }}>
        <span className="tp-chip tp-chip--surface">{toneMeta.label}</span>
        <span className="tp-chip tp-chip--surface">{resolvedBadge}</span>
        {resolvedCta ? (
          <span
            className="tp-btn tp-btn--filled tp-btn--sm"
            style={{ pointerEvents: "none" }}
            aria-hidden="true"
          >
            {resolvedCta}
          </span>
        ) : null}
      </div>
    </div>
  );
}

export function ToneSelect({
  value,
  onChange,
  label = "容器配色",
}: {
  value: ContainerTone;
  onChange: (next: ContainerTone) => void;
  label?: string;
}) {
  return (
    <label className="adm-field">
      <span className="adm-label">{label}</span>
      <select
        className="adm-select"
        value={value}
        onChange={(e) => onChange(e.target.value as ContainerTone)}
      >
        {TONE_OPTIONS.map((opt) => (
          <option key={opt.value} value={opt.value}>
            {opt.label}
          </option>
        ))}
      </select>
    </label>
  );
}

export function MaterialSelect({
  value,
  onChange,
  label = "卡片材质",
}: {
  value?: ContainerMaterial;
  onChange: (next: ContainerMaterial) => void;
  label?: string;
}) {
  const current: ContainerMaterial = value ?? "inherit";
  return (
    <label className="adm-field">
      <span className="adm-label">{label}</span>
      <select
        className="adm-select"
        value={current}
        onChange={(e) => onChange(e.target.value as ContainerMaterial)}
      >
        {MATERIAL_OPTIONS.map((opt) => (
          <option key={opt.value} value={opt.value}>
            {opt.label}
          </option>
        ))}
      </select>
    </label>
  );
}

export interface CtaActionEditorProps {
  value?: CtaAction;
  onChange: (next: CtaAction | undefined) => void;
  title?: string;
  required?: boolean;
  allowClear?: boolean;
  defaultLabel?: string;
  defaultHref?: string;
}

export function CtaActionEditor({
  value,
  onChange,
  title = "行动按钮",
  required = false,
  allowClear = !required,
  defaultLabel = "了解更多",
  defaultHref = "/contact",
}: CtaActionEditorProps) {
  const active = value;
  const hrefTrimmed = (active?.href ?? "").trim();
  const hasInvalidHref = Boolean(hrefTrimmed) && !sanitizeUrl(hrefTrimmed, true);

  if (!active) {
    return (
      <div className="adm-subitem-card">
        <div className="adm-row adm-row--between">
          <span className="adm-label">{title}</span>
          <button
            type="button"
            className="adm-icon-chip-btn"
            onClick={() => {
              triggerHaptic("tap");
              onChange({
                label: defaultLabel,
                href: defaultHref,
                style: required ? "filled" : "outlined",
                external: false,
              });
            }}
          >
            + 添加按钮
          </button>
        </div>
        <p className="adm-block-ext-hint">当前未配置此按钮，需要引导访客跳转时可点击上方添加。</p>
      </div>
    );
  }

  return (
    <div className="adm-subitem-card">
      <div className="adm-row adm-row--between">
        <span className="adm-label">{title}</span>
        <div className="adm-block-ext-actions">
          <button
            type="button"
            className="adm-icon-chip-btn"
            aria-pressed={Boolean(active.external)}
            style={
              active.external
                ? {
                    backgroundColor: "var(--md-sys-color-secondary-container)",
                    color: "var(--md-sys-color-on-secondary-container)",
                    borderColor: "var(--md-sys-color-primary)",
                  }
                : undefined
            }
            onClick={() => {
              triggerHaptic("tap");
              onChange({ ...active, external: !active.external });
            }}
          >
            {active.external ? "新窗口打开：开" : "新窗口打开：关"}
          </button>
          {allowClear && !required ? (
            <button
              type="button"
              className="adm-icon-chip-btn adm-icon-chip-btn--danger"
              onClick={() => {
                triggerHaptic("tap");
                onChange(undefined);
              }}
            >
              移除按钮
            </button>
          ) : null}
        </div>
      </div>

      <div className="adm-block-ext-grid adm-block-ext-grid--3">
        <label className="adm-field">
          <span className="adm-label">按钮文字</span>
          <input
            className="adm-input"
            value={active.label}
            onChange={(e) => onChange({ ...active, label: e.target.value })}
            placeholder="例如：立即体验"
          />
        </label>
        <label className="adm-field">
          <span className="adm-label">跳转地址</span>
          <input
            className="adm-input"
            value={active.href}
            onChange={(e) => onChange({ ...active, href: e.target.value })}
            placeholder="例如：/contact 或 https://example.com"
          />
        </label>
        <label className="adm-field">
          <span className="adm-label">按钮样式</span>
          <select
            className="adm-select"
            value={active.style ?? "filled"}
            onChange={(e) =>
              onChange({
                ...active,
                style: e.target.value as "filled" | "tonal" | "outlined",
              })
            }
          >
            <option value="filled">实心主按钮</option>
            <option value="tonal">柔和次按钮</option>
            <option value="outlined">描边按钮</option>
          </select>
        </label>
      </div>

      {hasInvalidHref ? (
        <div className="adm-notice adm-notice--error">
          跳转地址格式无效，请改为以 https://、http://、/ 或 # 开头的安全链接。
        </div>
      ) : null}
    </div>
  );
}

export interface ItemOrderControlsProps {
  index: number;
  total: number;
  visible: boolean;
  onToggleVisible: () => void;
  onMoveUp: () => void;
  onMoveDown: () => void;
  onRemove: () => void;
  itemLabel?: string;
  canRemove?: boolean;
}

export function ItemOrderControls({
  index,
  total,
  visible,
  onToggleVisible,
  onMoveUp,
  onMoveDown,
  onRemove,
  itemLabel = "此项",
  canRemove = true,
}: ItemOrderControlsProps) {
  return (
    <div className="adm-block-ext-actions">
      <button
        type="button"
        className="adm-icon-chip-btn"
        aria-pressed={visible}
        title={visible ? `点击隐藏${itemLabel}` : `点击显示${itemLabel}`}
        onClick={() => {
          triggerHaptic("tap");
          onToggleVisible();
        }}
      >
        {visible ? "显示中" : "已隐藏"}
      </button>
      <button
        type="button"
        className="adm-icon-chip-btn"
        disabled={index <= 0}
        title={`上移${itemLabel}`}
        aria-label={`上移${itemLabel}`}
        onClick={() => {
          triggerHaptic("tap");
          onMoveUp();
        }}
      >
        上移
      </button>
      <button
        type="button"
        className="adm-icon-chip-btn"
        disabled={index >= total - 1}
        title={`下移${itemLabel}`}
        aria-label={`下移${itemLabel}`}
        onClick={() => {
          triggerHaptic("tap");
          onMoveDown();
        }}
      >
        下移
      </button>
      <button
        type="button"
        className="adm-icon-chip-btn adm-icon-chip-btn--danger"
        disabled={!canRemove}
        title={`删除${itemLabel}`}
        aria-label={`删除${itemLabel}`}
        onClick={() => {
          triggerHaptic("tap");
          onRemove();
        }}
      >
        删除
      </button>
    </div>
  );
}

export interface MediaUrlFieldProps {
  label: string;
  value: string;
  onChange: (next: string) => void;
  r2Enabled: boolean;
  onOpenMediaPicker?: MediaPickerCallback;
  onUpload?: UploadCallback;
  placeholder?: string;
  previewAlt?: string;
}

export function MediaUrlField({
  label,
  value,
  onChange,
  r2Enabled,
  onOpenMediaPicker,
  onUpload,
  placeholder = "填入图片地址，或从媒体库选择",
  previewAlt = "图片预览",
}: MediaUrlFieldProps) {
  const safePreview = sanitizeUrl(value, true);
  const hasInvalid = Boolean(value.trim()) && !safePreview;

  return (
    <div className="adm-field">
      <span className="adm-label">{label}</span>
      <div className="adm-row" style={{ gap: 6 }}>
        <input
          className="adm-input"
          style={{ flex: "1 1 200px" }}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder={placeholder}
        />
        {onOpenMediaPicker ? (
          <button
            type="button"
            className="adm-icon-chip-btn"
            onClick={() => onOpenMediaPicker((url) => onChange(url))}
          >
            从媒体库选择
          </button>
        ) : null}
        {r2Enabled && onUpload ? (
          <label className="adm-icon-chip-btn">
            上传图片
            <input
              type="file"
              accept="image/*"
              hidden
              onChange={(e) => {
                const file = e.target.files?.[0];
                e.currentTarget.value = "";
                void onUpload(file, (url) => onChange(url));
              }}
            />
          </label>
        ) : null}
      </div>

      {hasInvalid ? (
        <div className="adm-notice adm-notice--error">
          图片地址格式无效，请改为以 https://、http:// 或 / 开头的图片链接。
        </div>
      ) : null}

      {safePreview ? (
        <div
          className="adm-row"
          style={{
            gap: 10,
            padding: 8,
            borderRadius: "var(--tp-radius-sm)",
            backgroundColor: "var(--md-sys-color-surface-container)",
            border: "1px solid var(--tp-border-subtle)",
          }}
        >
          <img
            src={safePreview}
            alt={previewAlt}
            style={{
              width: 56,
              height: 40,
              objectFit: "cover",
              borderRadius: 8,
              border: "1px solid var(--tp-border-subtle)",
              flexShrink: 0,
            }}
          />
          <span className="adm-block-ext-hint" style={{ overflowWrap: "anywhere" }}>
            当前图片：{safePreview}
          </span>
        </div>
      ) : null}
    </div>
  );
}

export function BlockValidationNotice({ block }: { block: ExtendedPageBlock }) {
  const result = validateExtendedBlock(block);
  if (result.errors.length === 0 && result.warnings.length === 0) {
    return null;
  }

  return (
    <div className="adm-list" style={{ gap: 8 }} role="status" aria-live="polite">
      {result.errors.length > 0 ? (
        <div className="adm-notice adm-notice--error">
          <strong>请先完善以下必填或格式问题（共 {result.errors.length} 项）：</strong>
          <ul style={{ margin: "6px 0 0", paddingLeft: 18 }}>
            {result.errors.map((issue, idx) => (
              <li key={`${issue.field}-${idx}`}>{issue.message}</li>
            ))}
          </ul>
        </div>
      ) : null}

      {result.warnings.length > 0 ? (
        <div className="adm-notice">
          <strong>发布前优化建议（共 {result.warnings.length} 项）：</strong>
          <ul style={{ margin: "6px 0 0", paddingLeft: 18 }}>
            {result.warnings.map((issue, idx) => (
              <li key={`${issue.field}-${idx}`}>{issue.message}</li>
            ))}
          </ul>
        </div>
      ) : null}
    </div>
  );
}
