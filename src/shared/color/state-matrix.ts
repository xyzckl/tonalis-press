/**
 * Tonalis Press — Horizontal Multi-State UI Component Token Matrix Resolver
 *
 * Computes exact rendered surface, text, border, focus ring, and status badge colors
 * across 6 core UI components and all 8 Material Design 3 interaction/validation states,
 * including real sRGB alpha-compositing for MD3 state layers and translucent surfaces.
 */
import {
  applyBrightnessToHex,
  compositeHexOverBackdrop,
  contrastRatioHex,
  type Md3TokenMap,
} from "../monet";
import type { UiComponentState } from "../types";
import { ensureExtendedTokens } from "./roles";

export type ComponentKindId =
  | "primary_button"
  | "secondary_button"
  | "outlined_button"
  | "text_input"
  | "filter_chip"
  | "info_card";

export interface ComponentKindMeta {
  id: ComponentKindId;
  label: string;
  description: string;
}

export interface StateMatrixOptions {
  surfaceOpacity?: number;
  backdropHex?: string | null;
  wallpaperBrightness?: number;
}

export interface StateVisualCell {
  componentId: ComponentKindId;
  state: UiComponentState;
  stateLabel: string;
  sampleText: string;
  helperText: string | null;
  backgroundHex: string;
  textHex: string;
  borderHex: string;
  borderWidthPx: number;
  ringHex: string | null;
  badgeBgHex: string | null;
  badgeTextHex: string | null;
  badgeLabel: string | null;
  opacity: number;
  textContrastRatio: number;
  borderContrastRatio: number | null;
  isDisabledStyle: boolean;
}

export interface ComponentStateRow {
  componentId: ComponentKindId;
  label: string;
  description: string;
  cells: Record<UiComponentState, StateVisualCell>;
}

export interface ComponentStateMatrixResult {
  parentSurfaceHex: string;
  effectiveBackdropHex: string;
  states: readonly UiComponentState[];
  stateLabels: Record<UiComponentState, string>;
  rows: ComponentStateRow[];
}

export const UI_STATE_ORDER: readonly UiComponentState[] = [
  "default",
  "hover",
  "focus",
  "pressed",
  "selected",
  "disabled",
  "error",
  "success",
] as const;

export const UI_STATE_LABELS: Record<UiComponentState, string> = {
  default: "默认",
  hover: "悬停",
  focus: "键盘聚焦",
  pressed: "按下",
  selected: "已选",
  disabled: "不可用",
  error: "错误",
  success: "成功",
};

export const COMPONENT_KIND_META: readonly ComponentKindMeta[] = [
  {
    id: "primary_button",
    label: "主操作按钮",
    description: "保存、发布、立即开始等页面核心动作",
  },
  {
    id: "secondary_button",
    label: "次操作按钮",
    description: "预览、复制、导出等常见辅助动作",
  },
  {
    id: "outlined_button",
    label: "描边按钮",
    description: "取消、重置或轻量化边框操作",
  },
  {
    id: "text_input",
    label: "文本输入框",
    description: "搜索栏、网址配置与表单录入控件",
  },
  {
    id: "filter_chip",
    label: "筛选标签",
    description: "分类切换、标签过滤与开关选项",
  },
  {
    id: "info_card",
    label: "信息卡片",
    description: "内容概览、说明区块与可点击入口卡片",
  },
] as const;

function tok(tokens: Md3TokenMap, key: string, fallback: string): string {
  return tokens[key] ?? fallback;
}

interface CellBuildInput {
  componentId: ComponentKindId;
  state: UiComponentState;
  sampleText: string;
  helperText?: string | null;
  backgroundHex: string;
  textHex: string;
  borderHex: string;
  borderWidthPx: number;
  ringHex?: string | null;
  badgeBgHex?: string | null;
  badgeTextHex?: string | null;
  badgeLabel?: string | null;
  opacity?: number;
  parentSurfaceHex: string;
  isDisabledStyle?: boolean;
}

function finalizeCell(input: CellBuildInput): StateVisualCell {
  const textContrastRatio = contrastRatioHex(input.textHex, input.backgroundHex);
  const borderContrastRatio =
    input.borderWidthPx > 0
      ? contrastRatioHex(input.borderHex, input.parentSurfaceHex)
      : null;
  return {
    componentId: input.componentId,
    state: input.state,
    stateLabel: UI_STATE_LABELS[input.state],
    sampleText: input.sampleText,
    helperText: input.helperText ?? null,
    backgroundHex: input.backgroundHex,
    textHex: input.textHex,
    borderHex: input.borderHex,
    borderWidthPx: input.borderWidthPx,
    ringHex: input.ringHex ?? null,
    badgeBgHex: input.badgeBgHex ?? null,
    badgeTextHex: input.badgeTextHex ?? null,
    badgeLabel: input.badgeLabel ?? null,
    opacity: input.opacity ?? 1,
    textContrastRatio,
    borderContrastRatio,
    isDisabledStyle: input.isDisabledStyle ?? false,
  };
}

/**
 * Resolves exact alpha-composited visual colors for 6 core UI components across all 8 states.
 */
export function buildComponentStateMatrix(
  rawTokens: Md3TokenMap,
  options?: StateMatrixOptions,
): ComponentStateMatrixResult {
  const tokens = ensureExtendedTokens(rawTokens);

  const surface = tok(tokens, "--md-sys-color-surface", "#f6f6fa");
  const surfaceLow = tok(tokens, "--md-sys-color-surface-container-low", surface);
  const surfaceContainer = tok(tokens, "--md-sys-color-surface-container", surfaceLow);
  const surfaceLowest = tok(tokens, "--md-sys-color-surface-container-lowest", surfaceLow);
  const onSurface = tok(tokens, "--md-sys-color-on-surface", "#1a1b20");
  const onSurfaceVariant = tok(tokens, "--md-sys-color-on-surface-variant", "#44474f");
  const primary = tok(tokens, "--md-sys-color-primary", "#4f639a");
  const onPrimary = tok(tokens, "--md-sys-color-on-primary", "#ffffff");
  const primaryC = tok(tokens, "--md-sys-color-primary-container", "#dbe1ff");
  const onPrimaryC = tok(tokens, "--md-sys-color-on-primary-container", "#0d1c47");
  const secondaryC = tok(tokens, "--md-sys-color-secondary-container", "#dde2f0");
  const onSecondaryC = tok(tokens, "--md-sys-color-on-secondary-container", "#151b2c");
  const error = tok(tokens, "--md-sys-color-error", "#ba1a1a");
  const onError = tok(tokens, "--md-sys-color-on-error", "#ffffff");
  const errorC = tok(tokens, "--md-sys-color-error-container", "#ffdad6");
  const onErrorC = tok(tokens, "--md-sys-color-on-error-container", "#410002");
  const success = tok(tokens, "--md-sys-color-success", "#226c3d");
  const onSuccess = tok(tokens, "--md-sys-color-on-success", "#ffffff");
  const successC = tok(tokens, "--md-sys-color-success-container", "#c7f0d3");
  const onSuccessC = tok(tokens, "--md-sys-color-on-success-container", "#00210e");
  const infoC = tok(tokens, "--md-sys-color-info-container", "#d4e3ff");
  const onInfoC = tok(tokens, "--md-sys-color-on-info-container", "#001c3a");
  const outline = tok(tokens, "--md-sys-color-outline", "#74777f");
  const outlineVariant = tok(tokens, "--md-sys-color-outline-variant", "#c4c6d0");

  const surfaceOpacity = Math.max(0.55, Math.min(1, options?.surfaceOpacity ?? 0.9));
  const rawBackdrop = options?.backdropHex ?? null;
  const effectiveBackdropHex = rawBackdrop
    ? applyBrightnessToHex(rawBackdrop, options?.wallpaperBrightness ?? 1)
    : surface;
  const parentSurfaceHex = rawBackdrop
    ? compositeHexOverBackdrop(surfaceLow, surfaceOpacity, effectiveBackdropHex)
    : surfaceLow;

  const disabledContainerBg = compositeHexOverBackdrop(onSurface, 0.12, parentSurfaceHex);
  const disabledInk = compositeHexOverBackdrop(onSurface, 0.38, disabledContainerBg);
  const disabledBorder = compositeHexOverBackdrop(outlineVariant, 0.55, parentSurfaceHex);

  const buildRow = (
    meta: ComponentKindMeta,
    builder: (state: UiComponentState) => StateVisualCell,
  ): ComponentStateRow => ({
    componentId: meta.id,
    label: meta.label,
    description: meta.description,
    cells: {
      default: builder("default"),
      hover: builder("hover"),
      focus: builder("focus"),
      pressed: builder("pressed"),
      selected: builder("selected"),
      disabled: builder("disabled"),
      error: builder("error"),
      success: builder("success"),
    },
  });

  // 1. Primary Button
  const primaryButtonRow = buildRow(COMPONENT_KIND_META[0]!, (state) => {
    switch (state) {
      case "default":
        return finalizeCell({
          componentId: "primary_button",
          state,
          sampleText: "保存更改",
          backgroundHex: primary,
          textHex: onPrimary,
          borderHex: primary,
          borderWidthPx: 0,
          parentSurfaceHex,
        });
      case "hover":
        return finalizeCell({
          componentId: "primary_button",
          state,
          sampleText: "保存更改",
          backgroundHex: compositeHexOverBackdrop(onPrimary, 0.08, primary),
          textHex: onPrimary,
          borderHex: primary,
          borderWidthPx: 0,
          parentSurfaceHex,
        });
      case "focus":
        return finalizeCell({
          componentId: "primary_button",
          state,
          sampleText: "保存更改",
          backgroundHex: compositeHexOverBackdrop(onPrimary, 0.1, primary),
          textHex: onPrimary,
          borderHex: primary,
          borderWidthPx: 0,
          ringHex: primary,
          parentSurfaceHex,
        });
      case "pressed":
        return finalizeCell({
          componentId: "primary_button",
          state,
          sampleText: "保存中",
          backgroundHex: compositeHexOverBackdrop(onPrimary, 0.12, primary),
          textHex: onPrimary,
          borderHex: primary,
          borderWidthPx: 0,
          parentSurfaceHex,
        });
      case "selected":
        return finalizeCell({
          componentId: "primary_button",
          state,
          sampleText: "已启用",
          backgroundHex: primaryC,
          textHex: onPrimaryC,
          borderHex: primary,
          borderWidthPx: 1.5,
          badgeBgHex: primary,
          badgeTextHex: onPrimary,
          badgeLabel: "当前",
          parentSurfaceHex,
        });
      case "disabled":
        return finalizeCell({
          componentId: "primary_button",
          state,
          sampleText: "不可保存",
          backgroundHex: disabledContainerBg,
          textHex: disabledInk,
          borderHex: disabledBorder,
          borderWidthPx: 1,
          parentSurfaceHex,
          isDisabledStyle: true,
        });
      case "error":
        return finalizeCell({
          componentId: "primary_button",
          state,
          sampleText: "确认删除",
          backgroundHex: error,
          textHex: onError,
          borderHex: error,
          borderWidthPx: 0,
          badgeBgHex: errorC,
          badgeTextHex: onErrorC,
          badgeLabel: "警示",
          parentSurfaceHex,
        });
      case "success":
        return finalizeCell({
          componentId: "primary_button",
          state,
          sampleText: "已保存",
          backgroundHex: success,
          textHex: onSuccess,
          borderHex: success,
          borderWidthPx: 0,
          badgeBgHex: successC,
          badgeTextHex: onSuccessC,
          badgeLabel: "完成",
          parentSurfaceHex,
        });
    }
  });

  // 2. Secondary Button
  const secondaryButtonRow = buildRow(COMPONENT_KIND_META[1]!, (state) => {
    switch (state) {
      case "default":
        return finalizeCell({
          componentId: "secondary_button",
          state,
          sampleText: "预览效果",
          backgroundHex: secondaryC,
          textHex: onSecondaryC,
          borderHex: secondaryC,
          borderWidthPx: 0,
          parentSurfaceHex,
        });
      case "hover":
        return finalizeCell({
          componentId: "secondary_button",
          state,
          sampleText: "预览效果",
          backgroundHex: compositeHexOverBackdrop(onSecondaryC, 0.08, secondaryC),
          textHex: onSecondaryC,
          borderHex: secondaryC,
          borderWidthPx: 0,
          parentSurfaceHex,
        });
      case "focus":
        return finalizeCell({
          componentId: "secondary_button",
          state,
          sampleText: "预览效果",
          backgroundHex: compositeHexOverBackdrop(onSecondaryC, 0.1, secondaryC),
          textHex: onSecondaryC,
          borderHex: primary,
          borderWidthPx: 1,
          ringHex: primary,
          parentSurfaceHex,
        });
      case "pressed":
        return finalizeCell({
          componentId: "secondary_button",
          state,
          sampleText: "预览效果",
          backgroundHex: compositeHexOverBackdrop(onSecondaryC, 0.12, secondaryC),
          textHex: onSecondaryC,
          borderHex: secondaryC,
          borderWidthPx: 0,
          parentSurfaceHex,
        });
      case "selected":
        return finalizeCell({
          componentId: "secondary_button",
          state,
          sampleText: "预览已开",
          backgroundHex: primaryC,
          textHex: onPrimaryC,
          borderHex: primary,
          borderWidthPx: 1.5,
          badgeBgHex: primary,
          badgeTextHex: onPrimary,
          badgeLabel: "已选",
          parentSurfaceHex,
        });
      case "disabled":
        return finalizeCell({
          componentId: "secondary_button",
          state,
          sampleText: "暂不可用",
          backgroundHex: disabledContainerBg,
          textHex: disabledInk,
          borderHex: disabledBorder,
          borderWidthPx: 1,
          parentSurfaceHex,
          isDisabledStyle: true,
        });
      case "error":
        return finalizeCell({
          componentId: "secondary_button",
          state,
          sampleText: "清空配置",
          backgroundHex: errorC,
          textHex: onErrorC,
          borderHex: error,
          borderWidthPx: 1,
          parentSurfaceHex,
        });
      case "success":
        return finalizeCell({
          componentId: "secondary_button",
          state,
          sampleText: "已复制",
          backgroundHex: successC,
          textHex: onSuccessC,
          borderHex: success,
          borderWidthPx: 1,
          parentSurfaceHex,
        });
    }
  });

  // 3. Outlined Button
  const outlinedButtonRow = buildRow(COMPONENT_KIND_META[2]!, (state) => {
    switch (state) {
      case "default":
        return finalizeCell({
          componentId: "outlined_button",
          state,
          sampleText: "重置默认",
          backgroundHex: parentSurfaceHex,
          textHex: onSurface,
          borderHex: outline,
          borderWidthPx: 1,
          parentSurfaceHex,
        });
      case "hover":
        return finalizeCell({
          componentId: "outlined_button",
          state,
          sampleText: "重置默认",
          backgroundHex: compositeHexOverBackdrop(onSurface, 0.08, parentSurfaceHex),
          textHex: onSurface,
          borderHex: primary,
          borderWidthPx: 1,
          parentSurfaceHex,
        });
      case "focus":
        return finalizeCell({
          componentId: "outlined_button",
          state,
          sampleText: "重置默认",
          backgroundHex: compositeHexOverBackdrop(onSurface, 0.1, parentSurfaceHex),
          textHex: onSurface,
          borderHex: primary,
          borderWidthPx: 1.5,
          ringHex: primary,
          parentSurfaceHex,
        });
      case "pressed":
        return finalizeCell({
          componentId: "outlined_button",
          state,
          sampleText: "重置默认",
          backgroundHex: compositeHexOverBackdrop(onSurface, 0.12, parentSurfaceHex),
          textHex: onSurface,
          borderHex: primary,
          borderWidthPx: 1.5,
          parentSurfaceHex,
        });
      case "selected":
        return finalizeCell({
          componentId: "outlined_button",
          state,
          sampleText: "已勾选",
          backgroundHex: primaryC,
          textHex: onPrimaryC,
          borderHex: primary,
          borderWidthPx: 1.5,
          parentSurfaceHex,
        });
      case "disabled":
        return finalizeCell({
          componentId: "outlined_button",
          state,
          sampleText: "不可点击",
          backgroundHex: parentSurfaceHex,
          textHex: disabledInk,
          borderHex: disabledBorder,
          borderWidthPx: 1,
          parentSurfaceHex,
          isDisabledStyle: true,
        });
      case "error":
        return finalizeCell({
          componentId: "outlined_button",
          state,
          sampleText: "强制撤销",
          backgroundHex: compositeHexOverBackdrop(errorC, 0.45, parentSurfaceHex),
          textHex: error,
          borderHex: error,
          borderWidthPx: 1.5,
          parentSurfaceHex,
        });
      case "success":
        return finalizeCell({
          componentId: "outlined_button",
          state,
          sampleText: "校验通过",
          backgroundHex: compositeHexOverBackdrop(successC, 0.45, parentSurfaceHex),
          textHex: success,
          borderHex: success,
          borderWidthPx: 1.5,
          parentSurfaceHex,
        });
    }
  });

  // 4. Text Input
  const textInputRow = buildRow(COMPONENT_KIND_META[3]!, (state) => {
    switch (state) {
      case "default":
        return finalizeCell({
          componentId: "text_input",
          state,
          sampleText: "输入网址或标题…",
          helperText: "常规填写态",
          backgroundHex: surfaceLowest,
          textHex: onSurfaceVariant,
          borderHex: outline,
          borderWidthPx: 1,
          parentSurfaceHex,
        });
      case "hover":
        return finalizeCell({
          componentId: "text_input",
          state,
          sampleText: "输入网址或标题…",
          helperText: "悬停加亮边框",
          backgroundHex: compositeHexOverBackdrop(onSurface, 0.04, surfaceLowest),
          textHex: onSurface,
          borderHex: onSurface,
          borderWidthPx: 1,
          parentSurfaceHex,
        });
      case "focus":
        return finalizeCell({
          componentId: "text_input",
          state,
          sampleText: "https://example.com|",
          helperText: "输入聚焦中",
          backgroundHex: surfaceLowest,
          textHex: onSurface,
          borderHex: primary,
          borderWidthPx: 2,
          ringHex: primary,
          parentSurfaceHex,
        });
      case "pressed":
        return finalizeCell({
          componentId: "text_input",
          state,
          sampleText: "https://example.com",
          helperText: "点击选中文本",
          backgroundHex: compositeHexOverBackdrop(primary, 0.08, surfaceLowest),
          textHex: onSurface,
          borderHex: primary,
          borderWidthPx: 2,
          parentSurfaceHex,
        });
      case "selected":
        return finalizeCell({
          componentId: "text_input",
          state,
          sampleText: "已自动填充地址",
          helperText: "匹配推荐项",
          backgroundHex: compositeHexOverBackdrop(primaryC, 0.35, surfaceLowest),
          textHex: onSurface,
          borderHex: primary,
          borderWidthPx: 1.5,
          badgeBgHex: primaryC,
          badgeTextHex: onPrimaryC,
          badgeLabel: "已选",
          parentSurfaceHex,
        });
      case "disabled":
        return finalizeCell({
          componentId: "text_input",
          state,
          sampleText: "锁定不可修改",
          helperText: "只读锁定",
          backgroundHex: disabledContainerBg,
          textHex: disabledInk,
          borderHex: disabledBorder,
          borderWidthPx: 1,
          parentSurfaceHex,
          isDisabledStyle: true,
        });
      case "error":
        return finalizeCell({
          componentId: "text_input",
          state,
          sampleText: "ftp://无效链接",
          helperText: "请填写有效网址",
          backgroundHex: compositeHexOverBackdrop(errorC, 0.25, surfaceLowest),
          textHex: onSurface,
          borderHex: error,
          borderWidthPx: 2,
          badgeBgHex: errorC,
          badgeTextHex: onErrorC,
          badgeLabel: "格式有误",
          parentSurfaceHex,
        });
      case "success":
        return finalizeCell({
          componentId: "text_input",
          state,
          sampleText: "https://site.org",
          helperText: "地址可正常访问",
          backgroundHex: compositeHexOverBackdrop(successC, 0.25, surfaceLowest),
          textHex: onSurface,
          borderHex: success,
          borderWidthPx: 1.5,
          badgeBgHex: successC,
          badgeTextHex: onSuccessC,
          badgeLabel: "已通过",
          parentSurfaceHex,
        });
    }
  });

  // 5. Filter Chip
  const filterChipRow = buildRow(COMPONENT_KIND_META[4]!, (state) => {
    switch (state) {
      case "default":
        return finalizeCell({
          componentId: "filter_chip",
          state,
          sampleText: "全部文章",
          backgroundHex: surfaceLowest,
          textHex: onSurface,
          borderHex: outline,
          borderWidthPx: 1,
          parentSurfaceHex,
        });
      case "hover":
        return finalizeCell({
          componentId: "filter_chip",
          state,
          sampleText: "全部文章",
          backgroundHex: compositeHexOverBackdrop(onSurface, 0.08, surfaceLowest),
          textHex: onSurface,
          borderHex: primary,
          borderWidthPx: 1,
          parentSurfaceHex,
        });
      case "focus":
        return finalizeCell({
          componentId: "filter_chip",
          state,
          sampleText: "全部文章",
          backgroundHex: compositeHexOverBackdrop(onSurface, 0.1, surfaceLowest),
          textHex: onSurface,
          borderHex: primary,
          borderWidthPx: 1.5,
          ringHex: primary,
          parentSurfaceHex,
        });
      case "pressed":
        return finalizeCell({
          componentId: "filter_chip",
          state,
          sampleText: "全部文章",
          backgroundHex: compositeHexOverBackdrop(primary, 0.14, surfaceLowest),
          textHex: onSurface,
          borderHex: primary,
          borderWidthPx: 1.5,
          parentSurfaceHex,
        });
      case "selected":
        return finalizeCell({
          componentId: "filter_chip",
          state,
          sampleText: "✓ 已选文章",
          backgroundHex: primaryC,
          textHex: onPrimaryC,
          borderHex: primary,
          borderWidthPx: 1.5,
          parentSurfaceHex,
        });
      case "disabled":
        return finalizeCell({
          componentId: "filter_chip",
          state,
          sampleText: "暂无内容",
          backgroundHex: disabledContainerBg,
          textHex: disabledInk,
          borderHex: disabledBorder,
          borderWidthPx: 1,
          parentSurfaceHex,
          isDisabledStyle: true,
        });
      case "error":
        return finalizeCell({
          componentId: "filter_chip",
          state,
          sampleText: "需检查 2 项",
          backgroundHex: errorC,
          textHex: onErrorC,
          borderHex: error,
          borderWidthPx: 1,
          parentSurfaceHex,
        });
      case "success":
        return finalizeCell({
          componentId: "filter_chip",
          state,
          sampleText: "全部达标",
          backgroundHex: successC,
          textHex: onSuccessC,
          borderHex: success,
          borderWidthPx: 1,
          parentSurfaceHex,
        });
    }
  });

  // 6. Info Card
  const infoCardBase = rawBackdrop
    ? compositeHexOverBackdrop(surfaceContainer, surfaceOpacity, effectiveBackdropHex)
    : surfaceContainer;

  const infoCardRow = buildRow(COMPONENT_KIND_META[5]!, (state) => {
    switch (state) {
      case "default":
        return finalizeCell({
          componentId: "info_card",
          state,
          sampleText: "常规信息卡片",
          helperText: "摘要说明文案",
          backgroundHex: parentSurfaceHex,
          textHex: onSurface,
          borderHex: outlineVariant,
          borderWidthPx: 1,
          badgeBgHex: infoC,
          badgeTextHex: onInfoC,
          badgeLabel: "提示",
          parentSurfaceHex,
        });
      case "hover":
        return finalizeCell({
          componentId: "info_card",
          state,
          sampleText: "常规信息卡片",
          helperText: "轻抬升微亮边框",
          backgroundHex: compositeHexOverBackdrop(onSurface, 0.05, infoCardBase),
          textHex: onSurface,
          borderHex: primary,
          borderWidthPx: 1,
          badgeBgHex: secondaryC,
          badgeTextHex: onSecondaryC,
          badgeLabel: "悬停",
          parentSurfaceHex,
        });
      case "focus":
        return finalizeCell({
          componentId: "info_card",
          state,
          sampleText: "常规信息卡片",
          helperText: "键盘高亮轮廓",
          backgroundHex: compositeHexOverBackdrop(onSurface, 0.08, infoCardBase),
          textHex: onSurface,
          borderHex: primary,
          borderWidthPx: 1.5,
          ringHex: primary,
          badgeBgHex: primaryC,
          badgeTextHex: onPrimaryC,
          badgeLabel: "聚焦",
          parentSurfaceHex,
        });
      case "pressed":
        return finalizeCell({
          componentId: "info_card",
          state,
          sampleText: "常规信息卡片",
          helperText: "按压反馈层",
          backgroundHex: compositeHexOverBackdrop(onSurface, 0.12, infoCardBase),
          textHex: onSurface,
          borderHex: primary,
          borderWidthPx: 1.5,
          parentSurfaceHex,
        });
      case "selected":
        return finalizeCell({
          componentId: "info_card",
          state,
          sampleText: "当前选中方案",
          helperText: "清晰标识已选板块",
          backgroundHex: rawBackdrop
            ? compositeHexOverBackdrop(primaryC, Math.min(0.97, surfaceOpacity + 0.03), effectiveBackdropHex)
            : primaryC,
          textHex: onPrimaryC,
          borderHex: primary,
          borderWidthPx: 1.5,
          badgeBgHex: primary,
          badgeTextHex: onPrimary,
          badgeLabel: "已选",
          parentSurfaceHex,
        });
      case "disabled":
        return finalizeCell({
          componentId: "info_card",
          state,
          sampleText: "已隐藏模块",
          helperText: "前台暂不展示",
          backgroundHex: disabledContainerBg,
          textHex: disabledInk,
          borderHex: disabledBorder,
          borderWidthPx: 1,
          parentSurfaceHex,
          isDisabledStyle: true,
        });
      case "error":
        return finalizeCell({
          componentId: "info_card",
          state,
          sampleText: "配置异常提醒",
          helperText: "含明确文字原因",
          backgroundHex: rawBackdrop
            ? compositeHexOverBackdrop(errorC, Math.min(0.97, surfaceOpacity + 0.03), effectiveBackdropHex)
            : errorC,
          textHex: onErrorC,
          borderHex: error,
          borderWidthPx: 1.5,
          badgeBgHex: error,
          badgeTextHex: onError,
          badgeLabel: "需修复",
          parentSurfaceHex,
        });
      case "success":
        return finalizeCell({
          componentId: "info_card",
          state,
          sampleText: "发布状态正常",
          helperText: "所有检查均已通过",
          backgroundHex: rawBackdrop
            ? compositeHexOverBackdrop(successC, Math.min(0.97, surfaceOpacity + 0.03), effectiveBackdropHex)
            : successC,
          textHex: onSuccessC,
          borderHex: success,
          borderWidthPx: 1.5,
          badgeBgHex: success,
          badgeTextHex: onSuccess,
          badgeLabel: "正常",
          parentSurfaceHex,
        });
    }
  });

  return {
    parentSurfaceHex,
    effectiveBackdropHex,
    states: UI_STATE_ORDER,
    stateLabels: UI_STATE_LABELS,
    rows: [
      primaryButtonRow,
      secondaryButtonRow,
      outlinedButtonRow,
      textInputRow,
      filterChipRow,
      infoCardRow,
    ],
  };
}
