/**
 * Tonalis Press — Structured Extended Block Validators
 * Shared across Admin pre-publish checks and backup import validation.
 * Every error and warning explains both what went wrong and how to fix it in plain Chinese.
 */
import type {
  ComparisonTableBlock,
  CtaAction,
  CtaBannerBlock,
  DownloadMatrixBlock,
  FeatureGridBlock,
  GroupedFaqBlock,
  MediaShowcaseBlock,
  MetricsGridBlock,
  PageBlock,
  PricingTableBlock,
  StepsFlowBlock,
  TestimonialsBlock,
} from "../types";
import { sanitizeUrl } from "../validation";
import { isExtendedBlockType, type ExtendedBlockType } from "./catalog";
import type { ExtendedPageBlock } from "./defaults";

export interface BlockValidationIssue {
  severity: "error" | "warning";
  field: string;
  message: string;
}

export interface BlockValidationResult {
  valid: boolean;
  errors: BlockValidationIssue[];
  warnings: BlockValidationIssue[];
}

export interface ExtendedBlocksValidationSummary {
  valid: boolean;
  blockResults: Array<{
    blockId: string;
    blockType: ExtendedBlockType;
    result: BlockValidationResult;
  }>;
  errors: Array<BlockValidationIssue & { blockId: string; blockType: ExtendedBlockType }>;
  warnings: Array<BlockValidationIssue & { blockId: string; blockType: ExtendedBlockType }>;
}

function isValidOptionalUrl(raw: string | undefined): boolean {
  const trimmed = (raw ?? "").trim();
  if (!trimmed) return true;
  return Boolean(sanitizeUrl(trimmed, true));
}

function createCollector() {
  const errors: BlockValidationIssue[] = [];
  const warnings: BlockValidationIssue[] = [];
  return {
    error(field: string, message: string) {
      errors.push({ severity: "error", field, message });
    },
    warn(field: string, message: string) {
      warnings.push({ severity: "warning", field, message });
    },
    build(): BlockValidationResult {
      return {
        valid: errors.length === 0,
        errors,
        warnings,
      };
    },
  };
}

function validateOptionalCta(
  cta: CtaAction | undefined,
  fieldPrefix: string,
  contextLabel: string,
  collector: ReturnType<typeof createCollector>,
): void {
  if (!cta) return;
  const label = (cta.label ?? "").trim();
  const href = (cta.href ?? "").trim();
  if (!label && !href) return;
  if (!label) {
    collector.warn(`${fieldPrefix}.label`, `${contextLabel}缺少按钮文字，请填写清晰的行动文案。`);
  }
  if (!href) {
    collector.warn(`${fieldPrefix}.href`, `${contextLabel}缺少跳转地址，请填写站内路径或完整网址。`);
  } else if (!sanitizeUrl(href, true)) {
    collector.error(
      `${fieldPrefix}.href`,
      `${contextLabel}的链接地址无效，请改为以 https://、http://、/ 或 # 开头的合法链接。`,
    );
  }
}

function validateMetricsGrid(block: MetricsGridBlock): BlockValidationResult {
  const c = createCollector();
  const items = Array.isArray(block.items) ? block.items : [];
  const visible = items.filter((item) => item?.visible !== false);

  if (visible.length === 0) {
    c.warn("items", "关键数据指标当前没有可显示条目，请至少添加并启用 1 项指标。");
    return c.build();
  }

  visible.forEach((item, idx) => {
    const n = idx + 1;
    if (!(item.label ?? "").trim()) {
      c.error(`items[${idx}].label`, `第 ${n} 项数据指标缺少名称，请补充指标标题。`);
    }
    if (!(item.value ?? "").trim()) {
      c.error(`items[${idx}].value`, `第 ${n} 项数据指标缺少数值，请填写要展示的数字。`);
    }
  });

  return c.build();
}

function validateFeatureGrid(block: FeatureGridBlock): BlockValidationResult {
  const c = createCollector();
  const items = Array.isArray(block.items) ? block.items : [];
  const visible = items.filter((item) => item?.visible !== false);

  if (visible.length === 0) {
    c.warn("items", "功能亮点网格当前没有可显示卡片，请至少添加并启用 1 项功能介绍。");
    return c.build();
  }

  visible.forEach((item, idx) => {
    const n = idx + 1;
    if (!(item.title ?? "").trim()) {
      c.error(`items[${idx}].title`, `第 ${n} 项功能卡片缺少标题，请填写简短明确的名称。`);
    }
    if (!(item.description ?? "").trim()) {
      c.warn(`items[${idx}].description`, `第 ${n} 项功能卡片缺少说明文字，建议补充一句话介绍。`);
    }
    if (!isValidOptionalUrl(item.href)) {
      c.error(
        `items[${idx}].href`,
        `第 ${n} 项功能卡片的跳转链接无效，请改为以 https://、http://、/ 或 # 开头的合法链接。`,
      );
    }
  });

  return c.build();
}

function validateStepsFlow(block: StepsFlowBlock): BlockValidationResult {
  const c = createCollector();
  const items = Array.isArray(block.items) ? block.items : [];
  const visible = items.filter((item) => item?.visible !== false);

  if (visible.length === 0) {
    c.warn("items", "操作流程步骤当前没有可显示内容，请至少添加并启用 1 个步骤。");
    return c.build();
  }

  visible.forEach((item, idx) => {
    const n = idx + 1;
    if (!(item.title ?? "").trim()) {
      c.error(`items[${idx}].title`, `第 ${n} 步缺少标题，请填写这一步的核心动作。`);
    }
    if (!(item.description ?? "").trim()) {
      c.warn(`items[${idx}].description`, `第 ${n} 步缺少操作说明，建议补充具体提示。`);
    }
  });

  return c.build();
}

function validateTestimonials(block: TestimonialsBlock): BlockValidationResult {
  const c = createCollector();
  const items = Array.isArray(block.items) ? block.items : [];
  const visible = items.filter((item) => item?.visible !== false);

  if (visible.length === 0) {
    c.warn("items", "用户评价精选当前没有可显示评价，请至少添加并启用 1 条反馈。");
    return c.build();
  }

  visible.forEach((item, idx) => {
    const n = idx + 1;
    if (!(item.quote ?? "").trim()) {
      c.error(`items[${idx}].quote`, `第 ${n} 条评价缺少正文内容，请填写具体评价语。`);
    }
    if (!(item.authorName ?? "").trim()) {
      c.error(`items[${idx}].authorName`, `第 ${n} 条评价缺少评价人姓名或称呼，请补充填写。`);
    }
    if (!isValidOptionalUrl(item.avatarUrl)) {
      c.error(
        `items[${idx}].avatarUrl`,
        `第 ${n} 条评价的头像图片地址无效，请换成合法的图片链接或留空改用文字头像。`,
      );
    }
    if (
      item.rating !== undefined &&
      (!Number.isFinite(item.rating) || item.rating < 1 || item.rating > 5)
    ) {
      c.warn(`items[${idx}].rating`, `第 ${n} 条评价的星级评分超出 1 到 5 分范围，请调整评分。`);
    }
  });

  return c.build();
}

function validatePricingTable(block: PricingTableBlock): BlockValidationResult {
  const c = createCollector();
  const plans = Array.isArray(block.plans) ? block.plans : [];
  const visible = plans.filter((plan) => plan?.visible !== false);

  if (visible.length === 0) {
    c.warn("plans", "套餐与方案对比当前没有可显示方案，请至少添加并启用 1 个方案。");
    return c.build();
  }

  if (block.enableBillingToggle && !visible.some((p) => Boolean((p.priceYearly ?? "").trim()))) {
    c.warn(
      "enableBillingToggle",
      "已开启按月与按年切换，但各方案尚未填写按年价格，请补充按年价格或关闭周期切换。",
    );
  }

  visible.forEach((plan, idx) => {
    const n = idx + 1;
    if (!(plan.name ?? "").trim()) {
      c.error(`plans[${idx}].name`, `第 ${n} 个方案缺少名称，请填写方案标题。`);
    }
    if (!(plan.priceMonthly ?? "").trim()) {
      c.error(`plans[${idx}].priceMonthly`, `第 ${n} 个方案缺少价格内容，请填写金额或“免费”等说明。`);
    }
    const validFeatures = Array.isArray(plan.features)
      ? plan.features.filter((f) => typeof f === "string" && f.trim().length > 0)
      : [];
    if (validFeatures.length === 0) {
      c.warn(`plans[${idx}].features`, `第 ${n} 个方案尚未填写权益清单，建议补充 2 到 5 条包含内容。`);
    }
    validateOptionalCta(plan.cta, `plans[${idx}].cta`, `第 ${n} 个方案的行动按钮`, c);
  });

  return c.build();
}

function validateMediaShowcase(block: MediaShowcaseBlock): BlockValidationResult {
  const c = createCollector();
  const items = Array.isArray(block.items) ? block.items : [];
  const visible = items.filter((item) => item?.visible !== false);

  if (visible.length === 0) {
    c.warn("items", "媒体与界面展示当前没有可显示条目，请至少添加并启用 1 项画面内容。");
    return c.build();
  }

  visible.forEach((item, idx) => {
    const n = idx + 1;
    const mediaUrl = (item.mediaUrl ?? "").trim();
    if (!(item.title ?? "").trim()) {
      c.warn(`items[${idx}].title`, `第 ${n} 项媒体展示缺少标题，建议补充简短标题。`);
    }
    if (!mediaUrl) {
      c.error(`items[${idx}].mediaUrl`, `第 ${n} 项媒体展示缺少图片地址，请上传或填写有效的图片链接。`);
    } else if (!sanitizeUrl(mediaUrl, true)) {
      c.error(
        `items[${idx}].mediaUrl`,
        `第 ${n} 项媒体展示的图片地址无效，请检查链接格式并确保以 https://、http:// 或 / 开头。`,
      );
    }
    if (!(item.mediaAlt ?? "").trim()) {
      c.warn(
        `items[${idx}].mediaAlt`,
        `第 ${n} 项媒体展示缺少图片替代说明，请补充画面内容描述以方便无障碍阅读。`,
      );
    }
    if (!isValidOptionalUrl(item.actionUrl)) {
      c.error(
        `items[${idx}].actionUrl`,
        `第 ${n} 项媒体展示的附加链接无效，请修正网址格式或留空。`,
      );
    }
  });

  return c.build();
}

function validateDownloadMatrix(block: DownloadMatrixBlock): BlockValidationResult {
  const c = createCollector();
  const items = Array.isArray(block.items) ? block.items : [];
  const visible = items.filter((item) => item?.visible !== false);

  if (!isValidOptionalUrl(block.releaseNotesHref)) {
    c.error(
      "releaseNotesHref",
      "更新说明链接地址无效，请改为以 https://、http://、/ 或 # 开头的合法链接。",
    );
  }

  if (visible.length === 0) {
    c.warn("items", "多平台下载中心当前没有可显示条目，请至少添加并启用 1 个平台安装包。");
    return c.build();
  }

  visible.forEach((item, idx) => {
    const n = idx + 1;
    const href = (item.href ?? "").trim();
    if (!(item.platform ?? "").trim()) {
      c.error(`items[${idx}].platform`, `第 ${n} 项下载卡片缺少平台名称，请填写适用系统名称。`);
    }
    if (!(item.version ?? "").trim()) {
      c.warn(`items[${idx}].version`, `第 ${n} 项下载卡片缺少版本号，建议填写版本号以便访客核对。`);
    }
    if (!href) {
      c.error(`items[${idx}].href`, `第 ${n} 项下载卡片缺少下载地址，请填写有效的安装包链接。`);
    } else if (!sanitizeUrl(href, true)) {
      c.error(
        `items[${idx}].href`,
        `第 ${n} 项下载卡片的下载地址无效，请检查网址格式并确保可安全访问。`,
      );
    }
  });

  return c.build();
}

function validateCtaBanner(block: CtaBannerBlock): BlockValidationResult {
  const c = createCollector();
  if (!(block.title ?? "").trim()) {
    c.error("title", "行动引导横幅缺少主标题，请填写醒目的号召标题。");
  }
  if (!(block.description ?? "").trim()) {
    c.warn("description", "行动引导横幅缺少补充说明，建议用一句话告诉访客点击后能获得什么。");
  }

  const primaryLabel = (block.primaryCta?.label ?? "").trim();
  const primaryHref = (block.primaryCta?.href ?? "").trim();
  if (!primaryLabel) {
    c.error("primaryCta.label", "行动引导横幅的主按钮缺少文字，请填写按钮文案。");
  }
  if (!primaryHref) {
    c.error("primaryCta.href", "行动引导横幅的主按钮缺少跳转链接，请填写目标页面或网址。");
  } else if (!sanitizeUrl(primaryHref, true)) {
    c.error(
      "primaryCta.href",
      "行动引导横幅的主按钮链接无效，请改为以 https://、http://、/ 或 # 开头的合法链接。",
    );
  }

  validateOptionalCta(block.secondaryCta, "secondaryCta", "行动引导横幅的次要按钮", c);
  return c.build();
}

function validateComparisonTable(block: ComparisonTableBlock): BlockValidationResult {
  const c = createCollector();
  const columns = Array.isArray(block.columns) ? block.columns : [];
  const rows = Array.isArray(block.rows) ? block.rows : [];
  const visibleRows = rows.filter((row) => row?.visible !== false);

  if (columns.length < 2) {
    c.error("columns", "规格参数对比表至少需要 2 个对比列，请补充列标题。");
  }

  columns.forEach((col, colIdx) => {
    if (typeof col !== "string" || !col.trim()) {
      c.error(`columns[${colIdx}]`, `对比表第 ${colIdx + 1} 列缺少标题，请填写方案或型号名称。`);
    }
  });

  if (
    block.highlightColumnIndex !== undefined &&
    (!Number.isInteger(block.highlightColumnIndex) ||
      block.highlightColumnIndex < 0 ||
      block.highlightColumnIndex >= columns.length)
  ) {
    c.warn("highlightColumnIndex", "高亮推荐列序号超出当前列数范围，请重新选择或取消推荐列。");
  }

  if (visibleRows.length === 0) {
    c.warn("rows", "规格参数对比表当前没有可显示的对比行，请至少添加并启用 1 项指标。");
    return c.build();
  }

  visibleRows.forEach((row, idx) => {
    const n = idx + 1;
    const feature = (row.feature ?? "").trim();
    if (!feature) {
      c.error(`rows[${idx}].feature`, `对比表第 ${n} 行缺少项目名称，请填写该行的对比指标。`);
    }
    const vals = Array.isArray(row.values) ? row.values : [];
    if (columns.length > 0 && vals.length !== columns.length) {
      c.error(
        `rows[${idx}].values`,
        `第 ${n} 行${feature ? `「${feature}」` : ""}的单元格数量（${vals.length} 项）与表头列数（${columns.length} 列）不一致，请补齐或删除多余列数据。`,
      );
    }
  });

  return c.build();
}

function validateGroupedFaq(block: GroupedFaqBlock): BlockValidationResult {
  const c = createCollector();
  const groups = Array.isArray(block.groups) ? block.groups : [];
  const visibleGroups = groups.filter((g) => g?.visible !== false);

  if (visibleGroups.length === 0) {
    c.warn("groups", "分组问答中心当前没有可显示的分组，请至少添加并启用 1 个主题分组。");
    return c.build();
  }

  visibleGroups.forEach((group, gIdx) => {
    const gn = gIdx + 1;
    const groupTitle = (group.title ?? "").trim();
    const label = groupTitle ? `分组「${groupTitle}」` : `第 ${gn} 个分组`;
    if (!groupTitle) {
      c.error(`groups[${gIdx}].title`, `第 ${gn} 个问答分组缺少标题，请填写主题名称。`);
    }
    const items = Array.isArray(group.items) ? group.items : [];
    const visibleItems = items.filter((item) => item?.visible !== false);
    if (visibleItems.length === 0) {
      c.warn(`groups[${gIdx}].items`, `${label}下没有可显示的问答条目，请添加至少 1 个问题。`);
      return;
    }

    visibleItems.forEach((item, iIdx) => {
      const n = iIdx + 1;
      if (!(item.question ?? "").trim()) {
        c.error(`groups[${gIdx}].items[${iIdx}].question`, `${label}的第 ${n} 条缺少问题标题，请补充问题。`);
      }
      if (!(item.answer ?? "").trim()) {
        c.error(`groups[${gIdx}].items[${iIdx}].answer`, `${label}的第 ${n} 条缺少回答正文，请补充解答。`);
      }
    });
  });

  return c.build();
}

/**
 * Validates any of the 10 extended Phase 3 CMS content blocks and returns structured errors & warnings.
 */
export function validateExtendedBlock(block: ExtendedPageBlock): BlockValidationResult {
  switch (block.type) {
    case "metrics_grid":
      return validateMetricsGrid(block);
    case "feature_grid":
      return validateFeatureGrid(block);
    case "steps_flow":
      return validateStepsFlow(block);
    case "testimonials":
      return validateTestimonials(block);
    case "pricing_table":
      return validatePricingTable(block);
    case "media_showcase":
      return validateMediaShowcase(block);
    case "download_matrix":
      return validateDownloadMatrix(block);
    case "cta_banner":
      return validateCtaBanner(block);
    case "comparison_table":
      return validateComparisonTable(block);
    case "grouped_faq":
      return validateGroupedFaq(block);
  }
}

/**
 * Validates all extended blocks present in a page's block list.
 * Skips hidden blocks by default unless `includeHidden` is set to true.
 */
export function validateExtendedBlocks(
  blocks: readonly PageBlock[],
  options?: { includeHidden?: boolean },
): ExtendedBlocksValidationSummary {
  const blockResults: ExtendedBlocksValidationSummary["blockResults"] = [];
  const errors: ExtendedBlocksValidationSummary["errors"] = [];
  const warnings: ExtendedBlocksValidationSummary["warnings"] = [];

  for (const block of blocks) {
    if (!options?.includeHidden && block.visible === false) continue;
    if (!isExtendedBlockType(block.type)) continue;
    const ext = block as ExtendedPageBlock;
    const result = validateExtendedBlock(ext);
    blockResults.push({
      blockId: ext.id,
      blockType: ext.type,
      result,
    });
    for (const err of result.errors) {
      errors.push({ ...err, blockId: ext.id, blockType: ext.type });
    }
    for (const warn of result.warnings) {
      warnings.push({ ...warn, blockId: ext.id, blockType: ext.type });
    }
  }

  return {
    valid: errors.length === 0,
    blockResults,
    errors,
    warnings,
  };
}
