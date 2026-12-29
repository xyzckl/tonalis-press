import React, { useMemo, useState } from "react";
import {
  ICON_CATEGORIES,
  getIconDefinition,
  searchIcons,
  type IconCategory,
  type IconDefinition,
  type StandardIconName,
} from "../../shared/icons";
import { triggerHaptic } from "../../client/engine/haptics";

export interface IconPickerProProps {
  value?: string;
  onChange: (next: string | undefined) => void;
  compact?: boolean;
  label?: string;
}

type PreviewSize = 18 | 24 | 32;
type PreviewColorRole = "body" | "primary" | "tertiary" | "container";

const PREVIEW_SIZES: readonly PreviewSize[] = [18, 24, 32] as const;

const PREVIEW_COLOR_ROLES: readonly {
  id: PreviewColorRole;
  label: string;
  fg: string;
  bg: string;
  border: string;
}[] = [
  {
    id: "body",
    label: "正文色",
    fg: "var(--md-sys-color-on-surface)",
    bg: "var(--md-sys-color-surface-container-lowest)",
    border: "var(--tp-border-subtle)",
  },
  {
    id: "primary",
    label: "主色",
    fg: "var(--md-sys-color-primary)",
    bg: "var(--md-sys-color-surface-container-lowest)",
    border: "rgba(var(--md-sys-color-primary-rgb), 0.35)",
  },
  {
    id: "tertiary",
    label: "点睛色",
    fg: "var(--md-sys-color-tertiary)",
    bg: "var(--md-sys-color-surface-container-lowest)",
    border: "rgba(var(--md-sys-color-tertiary-rgb), 0.38)",
  },
  {
    id: "container",
    label: "容器反色",
    fg: "var(--md-sys-color-on-primary-container)",
    bg: "var(--md-sys-color-primary-container)",
    border: "rgba(var(--md-sys-color-primary-rgb), 0.45)",
  },
] as const;

function IconGlyph({
  def,
  size = 20,
}: {
  def: IconDefinition<StandardIconName>;
  size?: number;
}) {
  return (
    <svg
      className="tp-svg-icon"
      width={size}
      height={size}
      viewBox="0 0 24 24"
      aria-hidden="true"
      focusable="false"
      dangerouslySetInnerHTML={{ __html: def.svg }}
    />
  );
}

/**
 * Searchable, categorized Material Symbols Rounded icon picker with
 * live size/color-role/accessibility preview and optional compact collapsible mode.
 */
export function IconPickerPro({
  value,
  onChange,
  compact = false,
  label = "图标选择",
}: IconPickerProProps) {
  const [expanded, setExpanded] = useState(!compact);
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState<IconCategory | "all">("all");
  const [previewSize, setPreviewSize] = useState<PreviewSize>(24);
  const [colorRole, setColorRole] = useState<PreviewColorRole>("container");

  const selectedDef = useMemo(
    () => (value ? getIconDefinition(value) : undefined),
    [value],
  );

  const selectedCategoryMeta = useMemo(() => {
    if (!selectedDef) return undefined;
    return ICON_CATEGORIES.find((cat) => cat.id === selectedDef.category);
  }, [selectedDef]);

  const activeCategoryMeta = useMemo(() => {
    if (category === "all") return undefined;
    return ICON_CATEGORIES.find((cat) => cat.id === category);
  }, [category]);

  const matches = useMemo(() => searchIcons(query, category), [query, category]);

  const activeRoleStyle = useMemo(
    () => PREVIEW_COLOR_ROLES.find((role) => role.id === colorRole) ?? PREVIEW_COLOR_ROLES[0]!,
    [colorRole],
  );

  const handleSelect = (nextName: string | undefined) => {
    triggerHaptic("tap");
    onChange(nextName);
  };

  const renderTriggerBar = () => (
    <div className="adm-icon-pro-toolbar">
      <button
        type="button"
        className="adm-icon-pro-trigger"
        aria-expanded={expanded}
        aria-label={label}
        onClick={() => {
          triggerHaptic("tap");
          setExpanded((prev) => !prev);
        }}
      >
        <span className="adm-icon-pro-preview" aria-hidden="true">
          {selectedDef ? (
            <IconGlyph def={selectedDef} size={18} />
          ) : (
            <span style={{ fontSize: "0.72rem", fontWeight: 700 }}>无</span>
          )}
        </span>
        <span>
          {selectedDef ? `已选：${selectedDef.label}` : "未选择图标"}
        </span>
        <span className="adm-block-ext-badge">
          {expanded ? "收起图标库" : "选择图标"}
        </span>
      </button>

      {selectedDef ? (
        <button
          type="button"
          className="adm-icon-chip-btn"
          onClick={() => handleSelect(undefined)}
        >
          不使用图标
        </button>
      ) : null}
    </div>
  );

  if (compact && !expanded) {
    return (
      <div className="adm-block-ext-row" role="group" aria-label={label}>
        {renderTriggerBar()}
      </div>
    );
  }

  return (
    <div className="adm-icon-pro" role="region" aria-label={label}>
      {compact ? renderTriggerBar() : null}

      {/* Live Preview Bar: Size + Color Role + Plain-Chinese A11y Name */}
      <div
        className="adm-block-ext-card"
        style={{ gap: 8 }}
        aria-live="polite"
      >
        <div className="adm-row adm-row--between" style={{ gap: 10 }}>
          <div className="adm-row" style={{ gap: 10 }}>
            <div
              style={{
                width: 44,
                height: 44,
                borderRadius: "var(--tp-radius-sm)",
                backgroundColor: activeRoleStyle.bg,
                color: activeRoleStyle.fg,
                border: `1px solid ${activeRoleStyle.border}`,
                display: "inline-grid",
                placeItems: "center",
                flexShrink: 0,
              }}
              aria-hidden="true"
            >
              {selectedDef ? (
                <IconGlyph def={selectedDef} size={previewSize} />
              ) : (
                <span style={{ fontSize: "0.78rem", fontWeight: 700, opacity: 0.7 }}>
                  无
                </span>
              )}
            </div>
            <div style={{ display: "flex", flexDirection: "column", gap: 2, minWidth: 0 }}>
              <strong style={{ fontSize: "0.86rem" }}>
                {selectedDef
                  ? `无障碍名称：${selectedDef.label}`
                  : "无障碍名称：未选择图标"}
              </strong>
              <span className="adm-block-ext-hint">
                {selectedDef
                  ? `所属分类：${selectedCategoryMeta?.label ?? "通用"} · 预览尺寸 ${previewSize}px · ${activeRoleStyle.label}`
                  : "可从下方搜索或按分类挑选清晰图标，也可保持无图标显示"}
              </span>
            </div>
          </div>

          {value ? (
            <button
              type="button"
              className="adm-icon-chip-btn"
              onClick={() => handleSelect(undefined)}
            >
              不使用图标
            </button>
          ) : null}
        </div>

        <div className="adm-row adm-row--between" style={{ gap: 8 }}>
          <div className="adm-row" style={{ gap: 4 }} role="group" aria-label="预览尺寸">
            <span className="adm-label" style={{ fontSize: "0.76rem" }}>
              尺寸
            </span>
            {PREVIEW_SIZES.map((sz) => (
              <button
                key={sz}
                type="button"
                className="adm-icon-pro-tab"
                data-active={previewSize === sz ? "true" : "false"}
                onClick={() => {
                  triggerHaptic("tap");
                  setPreviewSize(sz);
                }}
              >
                {sz}px
              </button>
            ))}
          </div>

          <div className="adm-row" style={{ gap: 4 }} role="group" aria-label="预览配色角色">
            <span className="adm-label" style={{ fontSize: "0.76rem" }}>
              配色
            </span>
            {PREVIEW_COLOR_ROLES.map((role) => (
              <button
                key={role.id}
                type="button"
                className="adm-icon-pro-tab"
                data-active={colorRole === role.id ? "true" : "false"}
                onClick={() => {
                  triggerHaptic("tap");
                  setColorRole(role.id);
                }}
              >
                {role.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Search Input */}
      <div className="adm-icon-pro-toolbar">
        <input
          type="search"
          className="adm-input adm-icon-pro-search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="搜索图标名称或用途，如：下载、安全、趋势…"
          aria-label="搜索图标名称或用途"
        />
        {query ? (
          <button
            type="button"
            className="adm-icon-chip-btn"
            onClick={() => setQuery("")}
          >
            清空搜索
          </button>
        ) : null}
      </div>

      {/* 8 Category Filter Chips + All */}
      <div className="adm-icon-pro-tabs" role="tablist" aria-label="图标分类筛选">
        <button
          type="button"
          role="tab"
          aria-selected={category === "all"}
          className="adm-icon-pro-tab"
          data-active={category === "all" ? "true" : "false"}
          onClick={() => {
            triggerHaptic("tap");
            setCategory("all");
          }}
        >
          全部
        </button>
        {ICON_CATEGORIES.map((cat) => (
          <button
            key={cat.id}
            type="button"
            role="tab"
            aria-selected={category === cat.id}
            className="adm-icon-pro-tab"
            data-active={category === cat.id ? "true" : "false"}
            title={cat.description}
            onClick={() => {
              triggerHaptic("tap");
              setCategory(cat.id);
            }}
          >
            {cat.label}
          </button>
        ))}
      </div>

      {/* Scrollable Matching Icons Grid */}
      <div className="adm-icon-pro-panel">
        {matches.length === 0 ? (
          <div className="adm-icon-pro-empty">
            <p style={{ margin: "0 0 8px" }}>
              未找到匹配的图标，请更换关键词或切换到「全部」分类再试。
            </p>
            <button
              type="button"
              className="adm-icon-chip-btn"
              onClick={() => {
                setQuery("");
                setCategory("all");
              }}
            >
              重置筛选条件
            </button>
          </div>
        ) : (
          <div className="adm-icon-pro-grid" role="radiogroup" aria-label="可用图标列表">
            <button
              type="button"
              role="radio"
              aria-checked={!value}
              aria-label="不使用图标"
              title="不使用图标"
              className="adm-icon-pro-btn"
              data-active={!value ? "true" : "false"}
              onClick={() => handleSelect(undefined)}
            >
              <span style={{ fontSize: "0.86rem", fontWeight: 700 }}>无</span>
              <span className="adm-icon-pro-label">不使用图标</span>
            </button>

            {matches.map((def) => {
              const active = value === def.name;
              return (
                <button
                  key={def.name}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  aria-label={def.label}
                  title={def.label}
                  className="adm-icon-pro-btn"
                  data-active={active ? "true" : "false"}
                  onClick={() => handleSelect(def.name)}
                >
                  <IconGlyph def={def} size={20} />
                  <span className="adm-icon-pro-label">{def.label}</span>
                </button>
              );
            })}
          </div>
        )}
      </div>

      <div className="adm-icon-pro-footer">
        <span>
          {activeCategoryMeta
            ? `${activeCategoryMeta.label}：${activeCategoryMeta.description}`
            : "点击任意图标即可应用，屏幕阅读器会自动读出对应的中文名称"}
        </span>
        <span>匹配 {matches.length} 个图标</span>
      </div>
    </div>
  );
}
