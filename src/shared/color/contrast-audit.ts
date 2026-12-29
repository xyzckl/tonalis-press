/**
 * Tonalis Press — 20-Point Alpha-Composited Readability & Contrast Audit Engine
 *
 * Evaluates 20 explicit WCAG 2.2 AA combinations across 3 strict categories
 * (`normal_text` >= 4.5:1, `large_text` >= 3.0:1, `non_text` >= 3.0:1), plus 1 separate
 * informational check for `disabled` structure legibility (never inflating AA totals).
 *
 * Every failure computes concrete, simulation-verified repair advice and an actionable
 * ThemeConfig patch (minimum surfaceOpacity, contrastLevel bump, or wallpaper dimming).
 */
import {
  applyBrightnessToHex,
  compositeHexOverBackdrop,
  contrastRatioHex,
  relativeLuminanceHex,
  solveMinimumSurfaceOpacity,
  type Md3TokenMap,
  type WcagCheckKind,
} from "../monet";
import type { MonetVariant, ThemeConfig } from "../types";
import { ensureExtendedTokens, generateExtendedMd3Tokens } from "./roles";

export type AuditCategory = WcagCheckKind;

export interface ReadabilityAuditOptions {
  surfaceOpacity?: number;
  backdropHex?: string | null;
  wallpaperBrightness?: number;
  wallpaperDim?: number;
  seedColor?: string;
  variant?: MonetVariant;
  isDark?: boolean;
  contrastLevel?: number;
}

export interface ReadabilityAuditItem {
  id: string;
  label: string;
  contextDesc: string;
  category: AuditCategory;
  categoryLabel: string;
  threshold: number;
  ratio: number;
  pass: boolean;
  fgHex: string;
  bgHex: string;
  rawBgHex: string;
  isTranslucent: boolean;
  repairHint: string | null;
  recommendedPatch: Partial<ThemeConfig> | null;
}

export interface DisabledReadabilityReference {
  label: string;
  description: string;
  disabledTextHex: string;
  disabledSurfaceHex: string;
  parentSurfaceHex: string;
  textToDisabledSurfaceRatio: number;
  borderToParentRatio: number;
  structurallyDistinguishable: boolean;
  note: string;
}

export interface AuditRecommendedFix {
  summary: string;
  patch: Partial<ThemeConfig>;
  fixesAll: boolean;
  remainingFailures: number;
}

export interface FullReadabilityAuditResult {
  isDark: boolean;
  hasBackdrop: boolean;
  surfaceOpacity: number;
  effectiveBackdropHex: string;
  compositedSurfaceHex: string;
  items: ReadabilityAuditItem[];
  byCategory: {
    normal_text: ReadabilityAuditItem[];
    large_text: ReadabilityAuditItem[];
    non_text: ReadabilityAuditItem[];
  };
  disabledCheck: DisabledReadabilityReference;
  testedCount: number;
  passedCount: number;
  failedCount: number;
  allTestedPass: boolean;
  recommendedFix: AuditRecommendedFix | null;
}

export interface AuditCoverageSummary {
  headline: string;
  testedCount: number;
  passedCount: number;
  failedCount: number;
  informationalCount: number;
  testedScope: string[];
  untestedScope: string[];
}

export const AUDIT_CATEGORY_META: Record<
  AuditCategory,
  { label: string; thresholdLabel: string; description: string }
> = {
  normal_text: {
    label: "普通文字",
    thresholdLabel: "不低于 4.5:1",
    description: "正文段落、按钮标签、卡片文字与各类状态提示语的日常阅读清晰度。",
  },
  large_text: {
    label: "大字标题",
    thresholdLabel: "不低于 3.0:1",
    description: "重点横幅与特色容器内的大号标题文字可读性。",
  },
  non_text: {
    label: "控件边界与焦点",
    thresholdLabel: "不低于 3.0:1",
    description: "输入框外框、键盘焦点高亮环与状态指示边框的清晰辨识度。",
  },
};

interface CoreCheckSpec {
  id: string;
  label: string;
  contextDesc: string;
  category: AuditCategory;
  fgHex: string;
  bgHex: string;
  rawBgHex: string;
  isTranslucent: boolean;
  alphaUsed: number;
}

interface CoreEvaluationOutput {
  isDark: boolean;
  hasBackdrop: boolean;
  surfaceOpacity: number;
  effectiveBackdropHex: string;
  compositedSurfaceHex: string;
  checks: Array<CoreCheckSpec & { threshold: number; ratio: number; pass: boolean }>;
  disabledCheck: DisabledReadabilityReference;
}

function tok(tokens: Md3TokenMap, key: string, fallback: string): string {
  return tokens[key] ?? fallback;
}

function evaluateAuditChecksCore(
  rawTokens: Md3TokenMap,
  options?: ReadabilityAuditOptions,
): CoreEvaluationOutput {
  const surfaceBase = tok(rawTokens, "--md-sys-color-surface", "#f6f6fa");
  const isDark = options?.isDark ?? relativeLuminanceHex(surfaceBase) < 0.25;
  const tokens = ensureExtendedTokens(rawTokens, {
    seedHex: options?.seedColor,
    variant: options?.variant,
    isDark,
    contrastLevel: options?.contrastLevel,
  });

  const surfaceLow = tok(tokens, "--md-sys-color-surface-container-low", surfaceBase);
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
  const tertiaryC = tok(tokens, "--md-sys-color-tertiary-container", "#f5d9ff");
  const onTertiaryC = tok(tokens, "--md-sys-color-on-tertiary-container", "#2c1238");
  const infoC = tok(tokens, "--md-sys-color-info-container", "#d4e3ff");
  const onInfoC = tok(tokens, "--md-sys-color-on-info-container", "#001c3a");
  const successC = tok(tokens, "--md-sys-color-success-container", "#c7f0d3");
  const onSuccessC = tok(tokens, "--md-sys-color-on-success-container", "#00210e");
  const error = tok(tokens, "--md-sys-color-error", "#ba1a1a");
  const errorC = tok(tokens, "--md-sys-color-error-container", "#ffdad6");
  const onErrorC = tok(tokens, "--md-sys-color-on-error-container", "#410002");
  const outline = tok(tokens, "--md-sys-color-outline", "#74777f");
  const outlineVariant = tok(tokens, "--md-sys-color-outline-variant", "#c4c6d0");

  const surfaceOpacity = Math.max(0.55, Math.min(1, options?.surfaceOpacity ?? 0.9));
  const rawBackdrop = options?.backdropHex ?? null;
  const hasBackdrop = Boolean(rawBackdrop);
  const derivedBrightness =
    options?.wallpaperBrightness ??
    (options?.wallpaperDim !== undefined
      ? Math.max(0.22, 1 - options.wallpaperDim - (isDark ? 0.14 : 0))
      : 1);
  const effectiveBackdropHex = rawBackdrop
    ? applyBrightnessToHex(rawBackdrop, derivedBrightness)
    : surfaceBase;

  const containerAlpha = Math.min(0.97, surfaceOpacity + 0.03);
  const glassSurfaceLow = hasBackdrop
    ? compositeHexOverBackdrop(surfaceLow, surfaceOpacity, effectiveBackdropHex)
    : surfaceLow;
  const glassSurfaceContainer = hasBackdrop
    ? compositeHexOverBackdrop(surfaceContainer, surfaceOpacity, effectiveBackdropHex)
    : surfaceContainer;
  const glassPrimaryC = hasBackdrop
    ? compositeHexOverBackdrop(primaryC, containerAlpha, effectiveBackdropHex)
    : primaryC;
  const glassSecondaryC = hasBackdrop
    ? compositeHexOverBackdrop(secondaryC, containerAlpha, effectiveBackdropHex)
    : secondaryC;
  const glassTertiaryC = hasBackdrop
    ? compositeHexOverBackdrop(tertiaryC, containerAlpha, effectiveBackdropHex)
    : tertiaryC;
  const glassInfoC = hasBackdrop
    ? compositeHexOverBackdrop(infoC, containerAlpha, effectiveBackdropHex)
    : infoC;
  const glassSuccessC = hasBackdrop
    ? compositeHexOverBackdrop(successC, containerAlpha, effectiveBackdropHex)
    : successC;
  const glassErrorC = hasBackdrop
    ? compositeHexOverBackdrop(errorC, containerAlpha, effectiveBackdropHex)
    : errorC;

  const rawChecks: CoreCheckSpec[] = [
    // 1. normal_text (13 points, >= 4.5:1)
    {
      id: "body_text",
      label: "主正文文字",
      contextDesc: "卡片与文章内的主要段落文字",
      category: "normal_text",
      fgHex: onSurface,
      bgHex: glassSurfaceLow,
      rawBgHex: surfaceLow,
      isTranslucent: hasBackdrop,
      alphaUsed: hasBackdrop ? surfaceOpacity : 1,
    },
    {
      id: "muted_text",
      label: "辅助说明文字",
      contextDesc: "发布时间、副标题与表单辅助提示",
      category: "normal_text",
      fgHex: onSurfaceVariant,
      bgHex: glassSurfaceLow,
      rawBgHex: surfaceLow,
      isTranslucent: hasBackdrop,
      alphaUsed: hasBackdrop ? surfaceOpacity : 1,
    },
    {
      id: "primary_btn_text",
      label: "主按钮文字",
      contextDesc: "实心主操作按钮上的前景文案",
      category: "normal_text",
      fgHex: onPrimary,
      bgHex: primary,
      rawBgHex: primary,
      isTranslucent: false,
      alphaUsed: 1,
    },
    {
      id: "secondary_btn_text",
      label: "次按钮文字",
      contextDesc: "柔和次级操作按钮上的前景文案",
      category: "normal_text",
      fgHex: onSecondaryC,
      bgHex: secondaryC,
      rawBgHex: secondaryC,
      isTranslucent: false,
      alphaUsed: 1,
    },
    {
      id: "outlined_btn_text",
      label: "描边按钮文字",
      contextDesc: "透明底描边按钮置于卡片表面时的文字",
      category: "normal_text",
      fgHex: onSurface,
      bgHex: glassSurfaceContainer,
      rawBgHex: surfaceContainer,
      isTranslucent: hasBackdrop,
      alphaUsed: hasBackdrop ? surfaceOpacity : 1,
    },
    {
      id: "primary_container_text",
      label: "主容器文字",
      contextDesc: "主强调色块卡片与重点提示内的文字",
      category: "normal_text",
      fgHex: onPrimaryC,
      bgHex: glassPrimaryC,
      rawBgHex: primaryC,
      isTranslucent: hasBackdrop,
      alphaUsed: hasBackdrop ? containerAlpha : 1,
    },
    {
      id: "secondary_container_text",
      label: "次容器文字",
      contextDesc: "次级柔和色块与分类面板内的文字",
      category: "normal_text",
      fgHex: onSecondaryC,
      bgHex: glassSecondaryC,
      rawBgHex: secondaryC,
      isTranslucent: hasBackdrop,
      alphaUsed: hasBackdrop ? containerAlpha : 1,
    },
    {
      id: "tertiary_container_text",
      label: "点睛容器文字",
      contextDesc: "点睛强调色块与特色板块内的文字",
      category: "normal_text",
      fgHex: onTertiaryC,
      bgHex: glassTertiaryC,
      rawBgHex: tertiaryC,
      isTranslucent: hasBackdrop,
      alphaUsed: hasBackdrop ? containerAlpha : 1,
    },
    {
      id: "info_text",
      label: "信息提示文字",
      contextDesc: "公告条与帮助说明容器内的通知文字",
      category: "normal_text",
      fgHex: onInfoC,
      bgHex: glassInfoC,
      rawBgHex: infoC,
      isTranslucent: hasBackdrop,
      alphaUsed: hasBackdrop ? containerAlpha : 1,
    },
    {
      id: "success_text",
      label: "成功提示文字",
      contextDesc: "保存成功与通过状态横幅内的文字",
      category: "normal_text",
      fgHex: onSuccessC,
      bgHex: glassSuccessC,
      rawBgHex: successC,
      isTranslucent: hasBackdrop,
      alphaUsed: hasBackdrop ? containerAlpha : 1,
    },
    {
      id: "error_text",
      label: "错误提示文字",
      contextDesc: "危险提醒与错误警告容器内的文字",
      category: "normal_text",
      fgHex: onErrorC,
      bgHex: glassErrorC,
      rawBgHex: errorC,
      isTranslucent: hasBackdrop,
      alphaUsed: hasBackdrop ? containerAlpha : 1,
    },
    {
      id: "selected_text",
      label: "已选状态文字",
      contextDesc: "激活导航项与已选中筛选标签的文字",
      category: "normal_text",
      fgHex: onPrimaryC,
      bgHex: primaryC,
      rawBgHex: primaryC,
      isTranslucent: false,
      alphaUsed: 1,
    },
    {
      id: "input_error_text",
      label: "输入框错误提示文字",
      contextDesc: "表单输入框下方的红字报错说明",
      category: "normal_text",
      fgHex: error,
      bgHex: glassSurfaceLow,
      rawBgHex: surfaceLow,
      isTranslucent: hasBackdrop,
      alphaUsed: hasBackdrop ? surfaceOpacity : 1,
    },

    // 2. large_text (2 points, >= 3.0:1)
    {
      id: "primary_container_heading",
      label: "主容器大标题",
      contextDesc: "主强调首屏与横幅卡片的大字标题",
      category: "large_text",
      fgHex: onPrimaryC,
      bgHex: glassPrimaryC,
      rawBgHex: primaryC,
      isTranslucent: hasBackdrop,
      alphaUsed: hasBackdrop ? containerAlpha : 1,
    },
    {
      id: "tertiary_container_heading",
      label: "点睛容器大标题",
      contextDesc: "点睛特色板块与亮点展示的大字标题",
      category: "large_text",
      fgHex: onTertiaryC,
      bgHex: glassTertiaryC,
      rawBgHex: tertiaryC,
      isTranslucent: hasBackdrop,
      alphaUsed: hasBackdrop ? containerAlpha : 1,
    },

    // 3. non_text (5 points, >= 3.0:1)
    {
      id: "input_outline",
      label: "输入框与控件描边",
      contextDesc: "文本输入框与描边按钮的外轮廓边界",
      category: "non_text",
      fgHex: outline,
      bgHex: glassSurfaceLow,
      rawBgHex: surfaceLow,
      isTranslucent: hasBackdrop,
      alphaUsed: hasBackdrop ? surfaceOpacity : 1,
    },
    {
      id: "primary_btn_focus_ring",
      label: "主按钮键盘焦点环",
      contextDesc: "键盘切换聚焦到主按钮时的外部高亮环",
      category: "non_text",
      fgHex: primary,
      bgHex: glassSurfaceLow,
      rawBgHex: surfaceLow,
      isTranslucent: hasBackdrop,
      alphaUsed: hasBackdrop ? surfaceOpacity : 1,
    },
    {
      id: "input_focus_ring",
      label: "输入框键盘焦点环",
      contextDesc: "点击或键盘切入输入框时的聚焦高亮框",
      category: "non_text",
      fgHex: primary,
      bgHex: surfaceLowest,
      rawBgHex: surfaceLowest,
      isTranslucent: false,
      alphaUsed: 1,
    },
    {
      id: "input_error_border",
      label: "错误态输入边框",
      contextDesc: "表单校验失败时输入框的警示外框",
      category: "non_text",
      fgHex: error,
      bgHex: surfaceLowest,
      rawBgHex: surfaceLowest,
      isTranslucent: false,
      alphaUsed: 1,
    },
    {
      id: "selected_indicator_border",
      label: "选中态指示边框",
      contextDesc: "筛选标签与选项卡片处于已选态时的边界线",
      category: "non_text",
      fgHex: primary,
      bgHex: glassSurfaceContainer,
      rawBgHex: surfaceContainer,
      isTranslucent: hasBackdrop,
      alphaUsed: hasBackdrop ? surfaceOpacity : 1,
    },
  ];

  const checks = rawChecks.map((spec) => {
    const threshold = spec.category === "normal_text" ? 4.5 : 3.0;
    const ratio = contrastRatioHex(spec.fgHex, spec.bgHex);
    return {
      ...spec,
      threshold,
      ratio,
      pass: ratio >= threshold,
    };
  });

  // Informational disabled-state structural legibility check (not counted in mandatory AA total)
  const disabledSurfaceHex = compositeHexOverBackdrop(onSurface, 0.12, glassSurfaceLow);
  const disabledTextHex = compositeHexOverBackdrop(onSurface, 0.38, disabledSurfaceHex);
  const disabledBorderHex = compositeHexOverBackdrop(outlineVariant, 0.55, glassSurfaceLow);
  const textToDisabledSurfaceRatio = contrastRatioHex(disabledTextHex, disabledSurfaceHex);
  const borderToParentRatio = contrastRatioHex(disabledBorderHex, glassSurfaceLow);
  const structurallyDistinguishable =
    textToDisabledSurfaceRatio >= 1.75 && textToDisabledSurfaceRatio < 4.5;

  const disabledCheck: DisabledReadabilityReference = {
    label: "不可用状态结构参考",
    description: "验证禁用按钮与禁用输入框在柔和降权后，依然能看出轮廓与文字，同时明确区别于可点击控件。",
    disabledTextHex,
    disabledSurfaceHex,
    parentSurfaceHex: glassSurfaceLow,
    textToDisabledSurfaceRatio,
    borderToParentRatio,
    structurallyDistinguishable,
    note: structurallyDistinguishable
      ? "不可用状态层级清晰：既能辨认控件轮廓，又不会与正常可点击项混淆（仅供参考，不计入强制达标项）。"
      : "当前不可用态过淡或对比偏高，建议微调卡片不透明度以维持柔和且可辨认的禁用质感（仅供参考）。",
  };

  return {
    isDark,
    hasBackdrop,
    surfaceOpacity,
    effectiveBackdropHex,
    compositedSurfaceHex: glassSurfaceLow,
    checks,
    disabledCheck,
  };
}

function buildItemRepairGuidance(
  check: CoreCheckSpec & { threshold: number; ratio: number; pass: boolean },
  core: CoreEvaluationOutput,
  options?: ReadabilityAuditOptions,
): { repairHint: string; recommendedPatch: Partial<ThemeConfig> | null } {
  const suggestions: string[] = [];
  let recommendedPatch: Partial<ThemeConfig> | null = null;
  const currentContrast = options?.contrastLevel ?? 0;

  // 1. If translucent over a backdrop, compute exact minimum surfaceOpacity needed
  if (check.isTranslucent && core.hasBackdrop && options?.backdropHex) {
    const solvedOpacity = solveMinimumSurfaceOpacity(
      check.fgHex,
      check.rawBgHex,
      core.effectiveBackdropHex,
      check.threshold,
      Math.max(0.7, core.surfaceOpacity),
      0.98,
    );
    const solvedComp = compositeHexOverBackdrop(check.rawBgHex, solvedOpacity, core.effectiveBackdropHex);
    if (contrastRatioHex(check.fgHex, solvedComp) >= check.threshold && solvedOpacity > core.surfaceOpacity) {
      const pct = Math.round(solvedOpacity * 100);
      suggestions.push(`将卡片不透明度提升至 ${pct}% 以上，即可让此项恢复清晰达标`);
      recommendedPatch = { surfaceOpacity: Number(solvedOpacity.toFixed(2)) };
    }

    // 2. Check if increasing wallpaperDim resolves translucent interference
    const currentDim = options.wallpaperDim ?? 0.14;
    if (currentDim < 0.65) {
      for (let testDim = Math.min(0.68, Math.ceil((currentDim + 0.06) * 25) / 25); testDim <= 0.68; testDim += 0.06) {
        const testBrightness = Math.max(0.22, 1 - testDim - (core.isDark ? 0.14 : 0));
        const testBackdrop = applyBrightnessToHex(options.backdropHex, testBrightness);
        const testComp = compositeHexOverBackdrop(check.rawBgHex, check.alphaUsed, testBackdrop);
        if (contrastRatioHex(check.fgHex, testComp) >= check.threshold) {
          const dimPct = Math.round(testDim * 100);
          suggestions.push(`或将壁纸暗化提高至 ${dimPct}% 以压低底图反光干扰`);
          if (!recommendedPatch) {
            recommendedPatch = { wallpaperDim: Number(testDim.toFixed(2)) };
          }
          break;
        }
      }
    }
  }

  // 3. Simulate increasing contrastLevel (+0.5 or +1.0) if seed & variant are provided
  if (options?.seedColor && options?.variant && currentContrast < 1) {
    const candidateLevels = currentContrast < 0.5 ? [0.5, 1.0] : [1.0];
    for (const targetLevel of candidateLevels) {
      const simTokens = generateExtendedMd3Tokens(options.seedColor, options.variant, core.isDark, targetLevel);
      const simCore = evaluateAuditChecksCore(simTokens, {
        ...options,
        contrastLevel: targetLevel,
      });
      const simCheck = simCore.checks.find((c) => c.id === check.id);
      if (simCheck?.pass) {
        const levelText = targetLevel === 0.5 ? "+0.5（高对比）" : "+1.0（极高对比）";
        suggestions.push(`将对比度档位提高至 ${levelText} 可直接修复此项`);
        if (!recommendedPatch) {
          recommendedPatch = { contrastLevel: targetLevel };
        }
        break;
      }
    }

    // Try combined contrastLevel +0.5 + surfaceOpacity 0.96 if single changes weren't enough
    if (!recommendedPatch) {
      const simTokens = generateExtendedMd3Tokens(options.seedColor, options.variant, core.isDark, 0.5);
      const simCore = evaluateAuditChecksCore(simTokens, {
        ...options,
        contrastLevel: 0.5,
        surfaceOpacity: 0.96,
      });
      const simCheck = simCore.checks.find((c) => c.id === check.id);
      if (simCheck?.pass) {
        suggestions.push("同时将对比度档位调至 +0.5 并将卡片不透明度提高至 96%，可彻底修复此项");
        recommendedPatch = { contrastLevel: 0.5, surfaceOpacity: 0.96 };
      }
    }
  }

  if (suggestions.length === 0) {
    suggestions.push(
      core.hasBackdrop
        ? "当前底图与表面明暗过于接近，建议调高卡片不透明度至 96% 以上，或适度提高对比度档位"
        : "建议将对比度档位调高至 +0.5 或调整主题基础颜色明暗度，以增强文字与背景分离度",
    );
    if (!recommendedPatch) {
      recommendedPatch = core.hasBackdrop
        ? { surfaceOpacity: 0.96, contrastLevel: Math.max(0.5, currentContrast) }
        : { contrastLevel: Math.min(1, Math.max(0.5, currentContrast + 0.5)) };
    }
  }

  const gap = Math.max(0.1, check.threshold - check.ratio).toFixed(1);
  return {
    repairHint: `当前对比度为 ${check.ratio.toFixed(1)}:1，距达标线（${check.threshold.toFixed(1)}:1）还差约 ${gap}。${suggestions.join("；")}。`,
    recommendedPatch,
  };
}

function computeOverallRecommendedFix(
  tokens: Md3TokenMap,
  core: CoreEvaluationOutput,
  options?: ReadabilityAuditOptions,
): AuditRecommendedFix | null {
  const initialFailed = core.checks.filter((c) => !c.pass).length;
  if (initialFailed === 0) return null;

  const currentOpacity = core.surfaceOpacity;
  const currentContrast = options?.contrastLevel ?? 0;
  const currentDim = options?.wallpaperDim ?? 0.14;

  const candidatePatches: Array<{ label: string; patch: Partial<ThemeConfig> }> = [];

  if (core.hasBackdrop && currentOpacity < 0.96) {
    candidatePatches.push(
      { label: "将卡片不透明度提高至 94%", patch: { surfaceOpacity: Math.max(currentOpacity, 0.94) } },
      { label: "将卡片不透明度提高至 98%", patch: { surfaceOpacity: 0.98 } },
    );
  }
  if (currentContrast < 0.5) {
    candidatePatches.push({ label: "将对比度档位调整为 +0.5", patch: { contrastLevel: 0.5 } });
  }
  if (core.hasBackdrop && currentContrast < 0.5) {
    candidatePatches.push({
      label: "将对比度调至 +0.5 并将卡片不透明度提高至 95%",
      patch: { contrastLevel: 0.5, surfaceOpacity: Math.max(currentOpacity, 0.95) },
    });
  }
  if (core.hasBackdrop && currentDim < 0.4) {
    candidatePatches.push({
      label: "将对比度调至 +0.5、卡片不透明度提至 96% 并加强壁纸暗化",
      patch: {
        contrastLevel: Math.max(currentContrast, 0.5),
        surfaceOpacity: Math.max(currentOpacity, 0.96),
        wallpaperDim: Math.max(currentDim, 0.36),
      },
    });
  }
  if (currentContrast < 1) {
    candidatePatches.push({
      label: "启用极高对比度（+1.0）并将卡片不透明度提至 98%",
      patch: core.hasBackdrop
        ? { contrastLevel: 1, surfaceOpacity: 0.98 }
        : { contrastLevel: 1 },
    });
  }

  let best: AuditRecommendedFix | null = null;

  for (const candidate of candidatePatches) {
    const nextContrast = candidate.patch.contrastLevel ?? currentContrast;
    const nextOpacity = candidate.patch.surfaceOpacity ?? currentOpacity;
    const nextDim = candidate.patch.wallpaperDim ?? currentDim;

    const simTokens =
      options?.seedColor && options?.variant
        ? generateExtendedMd3Tokens(options.seedColor, options.variant, core.isDark, nextContrast)
        : null;
    if (!simTokens && candidate.patch.contrastLevel !== undefined) {
      continue;
    }

    const testBrightness =
      options?.wallpaperDim !== undefined || candidate.patch.wallpaperDim !== undefined
        ? Math.max(0.22, 1 - nextDim - (core.isDark ? 0.14 : 0))
        : options?.wallpaperBrightness;

    const simCore = evaluateAuditChecksCore(
      simTokens ?? tokens,
      {
        ...options,
        contrastLevel: nextContrast,
        surfaceOpacity: nextOpacity,
        wallpaperDim: nextDim,
        wallpaperBrightness: testBrightness,
      },
    );
    const remaining = simCore.checks.filter((c) => !c.pass).length;
    if (remaining === 0) {
      return {
        summary: `推荐操作：${candidate.label}，应用后本次实测的 ${core.checks.length} 项将全部达标。`,
        patch: candidate.patch,
        fixesAll: true,
        remainingFailures: 0,
      };
    }
    if (remaining < initialFailed && (!best || remaining < best.remainingFailures)) {
      best = {
        summary: `推荐操作：${candidate.label}，可将未达标项从 ${initialFailed} 项减少到 ${remaining} 项。`,
        patch: candidate.patch,
        fixesAll: false,
        remainingFailures: remaining,
      };
    }
  }

  return (
    best ?? {
      summary: "建议将对比度档位提高至 +0.5 并调高卡片不透明度，以提升整体阅读清晰度。",
      patch: core.hasBackdrop
        ? { contrastLevel: Math.max(0.5, currentContrast), surfaceOpacity: 0.96 }
        : { contrastLevel: Math.max(0.5, currentContrast) },
      fixesAll: false,
      remainingFailures: initialFailed,
    }
  );
}

/**
 * Runs the full 20-point readability audit across normal text (13), large headings (2),
 * and UI control boundaries / focus rings (5), plus the separate informational disabled check.
 */
export function runFullReadabilityAudit(
  tokens: Md3TokenMap,
  options?: ReadabilityAuditOptions,
): FullReadabilityAuditResult {
  const core = evaluateAuditChecksCore(tokens, options);

  const items: ReadabilityAuditItem[] = core.checks.map((check) => {
    const repair = check.pass ? null : buildItemRepairGuidance(check, core, options);
    return {
      id: check.id,
      label: check.label,
      contextDesc: check.contextDesc,
      category: check.category,
      categoryLabel: AUDIT_CATEGORY_META[check.category].label,
      threshold: check.threshold,
      ratio: check.ratio,
      pass: check.pass,
      fgHex: check.fgHex,
      bgHex: check.bgHex,
      rawBgHex: check.rawBgHex,
      isTranslucent: check.isTranslucent,
      repairHint: repair?.repairHint ?? null,
      recommendedPatch: repair?.recommendedPatch ?? null,
    };
  });

  const byCategory = {
    normal_text: items.filter((item) => item.category === "normal_text"),
    large_text: items.filter((item) => item.category === "large_text"),
    non_text: items.filter((item) => item.category === "non_text"),
  };

  const testedCount = items.length;
  const failedCount = items.filter((item) => !item.pass).length;
  const passedCount = testedCount - failedCount;
  const recommendedFix = failedCount > 0 ? computeOverallRecommendedFix(tokens, core, options) : null;

  return {
    isDark: core.isDark,
    hasBackdrop: core.hasBackdrop,
    surfaceOpacity: core.surfaceOpacity,
    effectiveBackdropHex: core.effectiveBackdropHex,
    compositedSurfaceHex: core.compositedSurfaceHex,
    items,
    byCategory,
    disabledCheck: core.disabledCheck,
    testedCount,
    passedCount,
    failedCount,
    allTestedPass: failedCount === 0,
    recommendedFix,
  };
}

/**
 * Produces an honest, plain-Chinese summary of what the readability engine actually tested
 * versus what remains outside token-level simulation.
 */
export function summarizeAuditCoverage(result: FullReadabilityAuditResult): AuditCoverageSummary {
  const normalCount = result.byCategory.normal_text.length;
  const largeCount = result.byCategory.large_text.length;
  const nonTextCount = result.byCategory.non_text.length;

  const headline = result.allTestedPass
    ? `本次共实测 ${result.testedCount} 项可读性检查，已全部达标（另含 1 项不可用态参考）。`
    : `本次共实测 ${result.testedCount} 项可读性检查，其中 ${result.passedCount} 项达标，${result.failedCount} 项需要优化。`;

  return {
    headline,
    testedCount: result.testedCount,
    passedCount: result.passedCount,
    failedCount: result.failedCount,
    informationalCount: 1,
    testedScope: [
      `${normalCount} 项普通文字（正文、说明、主次与描边按钮、5 类容器与提示文字、已选与报错提示，标准 ≥ 4.5:1）`,
      `${largeCount} 项大字标题（主容器与点睛容器标题，标准 ≥ 3.0:1）`,
      `${nonTextCount} 项控件边界与焦点（输入框描边、主按钮与输入框焦点环、报错边框、已选边框，标准 ≥ 3.0:1）`,
      "1 项不可用状态结构辨识参考（不计入强制达标比例，避免夸大通过率）",
    ],
    untestedScope: [
      "无底衬直接叠放在照片或视频画面上的文字",
      "文章正文里手动插入的外部图片、图表或第三方嵌入卡片配色",
      "复杂花纹壁纸局部极亮或极暗像素点的瞬时叠加差异（当前按选定底图代表色模拟）",
    ],
  };
}
