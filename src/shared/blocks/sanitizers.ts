/**
 * Tonalis Press — Strict Extended Block Sanitizers
 * Cleans and normalizes every string, URL, enum value, column count, array length bound,
 * tone, and material setting for all 10 extended CMS block types.
 */
import { isIconName } from "../icons";
import { EXPRESSIVE_SHAPES } from "../shapes";
import type {
  ComparisonRow,
  ComparisonTableBlock,
  ContainerMaterial,
  ContainerTone,
  CtaAction,
  CtaBannerBlock,
  DownloadMatrixBlock,
  DownloadPlatformItem,
  ExpressiveShape,
  FaqGroup,
  FeatureGridBlock,
  FeatureGridItem,
  GroupedFaqBlock,
  GroupedFaqItem,
  MediaShowcaseBlock,
  MediaShowcaseItem,
  MetricItem,
  MetricsGridBlock,
  PricingPlan,
  PricingTableBlock,
  StepFlowItem,
  StepsFlowBlock,
  TestimonialItem,
  TestimonialsBlock,
  WidthPreset,
} from "../types";
import { sanitizeUrl } from "../validation";
import type { ExtendedPageBlock } from "./defaults";

const VALID_TONES: ReadonlySet<ContainerTone> = new Set([
  "surface",
  "primary",
  "secondary",
  "tertiary",
  "error",
]);

const VALID_MATERIALS: ReadonlySet<ContainerMaterial> = new Set([
  "inherit",
  "solid",
  "tonal",
  "raised",
  "glass",
  "emphasis",
]);

const VALID_WIDTHS: ReadonlySet<WidthPreset> = new Set(["narrow", "standard", "wide"]);

const VALID_SHAPES: ReadonlySet<ExpressiveShape> = new Set(EXPRESSIVE_SHAPES);

const VALID_CTA_STYLES: ReadonlySet<NonNullable<CtaAction["style"]>> = new Set([
  "filled",
  "tonal",
  "outlined",
]);

const CONTROL_CHARS_SINGLE_LINE = /[\u0000-\u001F\u007F]+/g;
const CONTROL_CHARS_MULTILINE = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]+/g;

function cleanText(raw: unknown, maxLen: number, options?: { multiline?: boolean; fallback?: string }): string {
  const str = typeof raw === "string" ? raw : "";
  const stripped = options?.multiline
    ? str.replace(/\r\n?/g, "\n").replace(CONTROL_CHARS_MULTILINE, "")
    : str.replace(CONTROL_CHARS_SINGLE_LINE, " ");
  const normalized = options?.multiline ? stripped.trim() : stripped.replace(/\s+/g, " ").trim();
  const clamped = normalized.slice(0, maxLen);
  if (!clamped && options?.fallback !== undefined) {
    return options.fallback;
  }
  return clamped;
}

function cleanOptionalText(raw: unknown, maxLen: number, multiline = false): string | undefined {
  const val = cleanText(raw, maxLen, { multiline });
  return val ? val : undefined;
}

function cleanId(raw: unknown, prefix: string, index = 0): string {
  const rawStr = typeof raw === "string" ? raw : "";
  const cleaned = rawStr
    .replace(/[^a-zA-Z0-9_-]/g, "")
    .trim()
    .slice(0, 64);
  if (cleaned) return cleaned;
  return `${prefix}-${index + 1}`;
}

function cleanTone(raw: unknown, fallback: ContainerTone = "surface"): ContainerTone {
  return typeof raw === "string" && VALID_TONES.has(raw as ContainerTone)
    ? (raw as ContainerTone)
    : fallback;
}

function cleanMaterial(raw: unknown): ContainerMaterial {
  return typeof raw === "string" && VALID_MATERIALS.has(raw as ContainerMaterial)
    ? (raw as ContainerMaterial)
    : "inherit";
}

function cleanWidth(raw: unknown, fallback: WidthPreset = "standard"): WidthPreset {
  return typeof raw === "string" && VALID_WIDTHS.has(raw as WidthPreset)
    ? (raw as WidthPreset)
    : fallback;
}

function cleanShape(raw: unknown, fallback: ExpressiveShape = "cookie-8"): ExpressiveShape {
  return typeof raw === "string" && VALID_SHAPES.has(raw as ExpressiveShape)
    ? (raw as ExpressiveShape)
    : fallback;
}

function cleanIconName(raw: unknown): string | undefined {
  if (typeof raw !== "string") return undefined;
  const trimmed = raw.trim();
  return trimmed && isIconName(trimmed) ? trimmed : undefined;
}

function cleanUrl(raw: unknown, allowRelative = true): string {
  if (typeof raw !== "string") return "";
  const truncated = raw.trim().slice(0, 2048);
  return sanitizeUrl(truncated, allowRelative);
}

function cleanCtaAction(raw: unknown, required = false): CtaAction | undefined {
  if (!raw || typeof raw !== "object") {
    return required ? { label: "", href: "", style: "filled" } : undefined;
  }
  const obj = raw as Partial<CtaAction>;
  const label = cleanText(obj.label, 60);
  const href = cleanUrl(obj.href, true);
  const style: NonNullable<CtaAction["style"]> =
    typeof obj.style === "string" && VALID_CTA_STYLES.has(obj.style as NonNullable<CtaAction["style"]>)
      ? (obj.style as NonNullable<CtaAction["style"]>)
      : "filled";
  const external = Boolean(obj.external);

  if (!required && !label && !href) {
    return undefined;
  }
  return {
    label,
    href,
    ...(external ? { external: true } : {}),
    style,
  };
}

function cleanBaseFields(block: ExtendedPageBlock, defaultWidth: WidthPreset = "wide") {
  const sectionTitle = cleanOptionalText(block.sectionTitle, 120);
  const sectionSubtitle = cleanOptionalText(block.sectionSubtitle, 240);
  return {
    id: cleanId(block.id, "blk"),
    visible: block.visible !== false,
    width: cleanWidth(block.width, defaultWidth),
    material: cleanMaterial(block.material),
    ...(sectionTitle ? { sectionTitle } : {}),
    ...(sectionSubtitle ? { sectionSubtitle } : {}),
  };
}

function sanitizeMetricsGrid(block: MetricsGridBlock): MetricsGridBlock {
  const cols: 2 | 3 | 4 =
    block.columnsDesktop === 2 || block.columnsDesktop === 3 || block.columnsDesktop === 4
      ? block.columnsDesktop
      : 3;
  const rawItems = Array.isArray(block.items) ? block.items.slice(0, 12) : [];
  const items: MetricItem[] = rawItems.map((item, idx) => {
    const dir =
      item?.trendDirection === "up" || item?.trendDirection === "down" || item?.trendDirection === "flat"
        ? item.trendDirection
        : undefined;
    const unit = cleanOptionalText(item?.unit, 24);
    const trend = cleanOptionalText(item?.trend, 48);
    const note = cleanOptionalText(item?.note, 160);
    const iconName = cleanIconName(item?.iconName);
    return {
      id: cleanId(item?.id, "met", idx),
      visible: item?.visible !== false,
      label: cleanText(item?.label, 64),
      value: cleanText(item?.value, 32),
      ...(unit ? { unit } : {}),
      ...(trend ? { trend } : {}),
      ...(dir ? { trendDirection: dir } : {}),
      ...(note ? { note } : {}),
      ...(iconName ? { iconName } : {}),
      tone: cleanTone(item?.tone, "surface"),
    };
  });

  return {
    ...cleanBaseFields(block, "wide"),
    type: "metrics_grid",
    columnsDesktop: cols,
    items,
  };
}

function sanitizeFeatureGrid(block: FeatureGridBlock): FeatureGridBlock {
  const cols: 2 | 3 = block.columnsDesktop === 2 ? 2 : 3;
  const rawItems = Array.isArray(block.items) ? block.items.slice(0, 18) : [];
  const items: FeatureGridItem[] = rawItems.map((item, idx) => {
    const iconName = cleanIconName(item?.iconName);
    const badge = cleanOptionalText(item?.badge, 32);
    const href = cleanUrl(item?.href, true);
    return {
      id: cleanId(item?.id, "feat", idx),
      visible: item?.visible !== false,
      title: cleanText(item?.title, 80),
      description: cleanText(item?.description, 280),
      ...(iconName ? { iconName } : {}),
      iconShape: cleanShape(item?.iconShape, "cookie-8"),
      ...(badge ? { badge } : {}),
      ...(href ? { href } : {}),
      ...(href && item?.external ? { external: true } : {}),
      tone: cleanTone(item?.tone, "surface"),
    };
  });

  return {
    ...cleanBaseFields(block, "wide"),
    type: "feature_grid",
    columnsDesktop: cols,
    items,
  };
}

function sanitizeStepsFlow(block: StepsFlowBlock): StepsFlowBlock {
  const layout: "horizontal" | "vertical" = block.layout === "vertical" ? "vertical" : "horizontal";
  const rawItems = Array.isArray(block.items) ? block.items.slice(0, 12) : [];
  const items: StepFlowItem[] = rawItems.map((item, idx) => {
    const stepNumber = cleanOptionalText(item?.stepNumber, 12);
    const durationHint = cleanOptionalText(item?.durationHint, 36);
    const iconName = cleanIconName(item?.iconName);
    const itemTone = item?.tone ? cleanTone(item.tone, "surface") : undefined;
    return {
      id: cleanId(item?.id, "step", idx),
      visible: item?.visible !== false,
      ...(stepNumber ? { stepNumber } : {}),
      title: cleanText(item?.title, 80),
      description: cleanText(item?.description, 320),
      ...(durationHint ? { durationHint } : {}),
      ...(iconName ? { iconName } : {}),
      ...(itemTone ? { tone: itemTone } : {}),
    };
  });

  return {
    ...cleanBaseFields(block, "wide"),
    type: "steps_flow",
    layout,
    tone: cleanTone(block.tone, "surface"),
    items,
  };
}

function sanitizeTestimonials(block: TestimonialsBlock): TestimonialsBlock {
  const cols: 1 | 2 | 3 =
    block.columnsDesktop === 1 || block.columnsDesktop === 2 || block.columnsDesktop === 3
      ? block.columnsDesktop
      : 2;
  const rawItems = Array.isArray(block.items) ? block.items.slice(0, 12) : [];
  const items: TestimonialItem[] = rawItems.map((item, idx) => {
    const authorOrg = cleanOptionalText(item?.authorOrg, 80);
    const avatarUrl = cleanUrl(item?.avatarUrl, true);
    const avatarText = cleanOptionalText(item?.avatarText, 4);
    const highlight = cleanOptionalText(item?.highlight, 36);
    const rawRating = typeof item?.rating === "number" && Number.isFinite(item.rating)
      ? Math.max(1, Math.min(5, Math.round(item.rating)))
      : undefined;
    return {
      id: cleanId(item?.id, "tst", idx),
      visible: item?.visible !== false,
      quote: cleanText(item?.quote, 500, { multiline: true }),
      authorName: cleanText(item?.authorName, 60),
      authorRole: cleanText(item?.authorRole, 60),
      ...(authorOrg ? { authorOrg } : {}),
      ...(avatarUrl ? { avatarUrl } : {}),
      ...(avatarText ? { avatarText } : {}),
      ...(rawRating !== undefined ? { rating: rawRating } : {}),
      ...(highlight ? { highlight } : {}),
      tone: cleanTone(item?.tone, "surface"),
    };
  });

  return {
    ...cleanBaseFields(block, "wide"),
    type: "testimonials",
    columnsDesktop: cols,
    items,
  };
}

function sanitizePricingTable(block: PricingTableBlock): PricingTableBlock {
  const cols: 2 | 3 = block.columnsDesktop === 2 ? 2 : 3;
  const rawPlans = Array.isArray(block.plans) ? block.plans.slice(0, 6) : [];
  const plans: PricingPlan[] = rawPlans.map((plan, idx) => {
    const badge = cleanOptionalText(plan?.badge, 32);
    const priceYearly = cleanOptionalText(plan?.priceYearly, 32);
    const periodLabel = cleanOptionalText(plan?.periodLabel, 24);
    const rawFeatures = Array.isArray(plan?.features) ? plan.features.slice(0, 20) : [];
    const features = rawFeatures
      .map((feat) => cleanText(feat, 160))
      .filter((feat) => feat.length > 0);
    const cta = cleanCtaAction(plan?.cta, false);
    return {
      id: cleanId(plan?.id, "plan", idx),
      visible: plan?.visible !== false,
      name: cleanText(plan?.name, 60),
      ...(badge ? { badge } : {}),
      priceMonthly: cleanText(plan?.priceMonthly, 32),
      ...(priceYearly ? { priceYearly } : {}),
      ...(periodLabel ? { periodLabel } : {}),
      description: cleanText(plan?.description, 240),
      features,
      ...(plan?.highlighted ? { highlighted: true } : {}),
      ...(cta ? { cta } : {}),
      tone: cleanTone(plan?.tone, "surface"),
    };
  });

  const yearlySavingsNote = cleanOptionalText(block.yearlySavingsNote, 32);
  return {
    ...cleanBaseFields(block, "wide"),
    type: "pricing_table",
    enableBillingToggle: Boolean(block.enableBillingToggle),
    monthlyLabel: cleanText(block.monthlyLabel, 24, { fallback: "按月付费" }),
    yearlyLabel: cleanText(block.yearlyLabel, 24, { fallback: "按年付费" }),
    ...(yearlySavingsNote ? { yearlySavingsNote } : {}),
    columnsDesktop: cols,
    plans,
  };
}

function sanitizeMediaShowcase(block: MediaShowcaseBlock): MediaShowcaseBlock {
  const layout: "spotlight" | "grid" = block.layout === "grid" ? "grid" : "spotlight";
  const rawItems = Array.isArray(block.items) ? block.items.slice(0, 12) : [];
  const items: MediaShowcaseItem[] = rawItems.map((item, idx) => {
    const kind: MediaShowcaseItem["kind"] =
      item?.kind === "video_cover" || item?.kind === "diagram" ? item.kind : "screenshot";
    const aspect: MediaShowcaseItem["aspect"] =
      item?.aspect === "16/9" || item?.aspect === "4/3" || item?.aspect === "1/1" || item?.aspect === "auto"
        ? item.aspect
        : "16/9";
    const caption = cleanOptionalText(item?.caption, 240);
    const actionUrl = cleanUrl(item?.actionUrl, true);
    const durationLabel = cleanOptionalText(item?.durationLabel, 24);
    return {
      id: cleanId(item?.id, "med", idx),
      visible: item?.visible !== false,
      kind,
      title: cleanText(item?.title, 96),
      ...(caption ? { caption } : {}),
      mediaUrl: cleanUrl(item?.mediaUrl, true),
      mediaAlt: cleanText(item?.mediaAlt, 160),
      ...(actionUrl ? { actionUrl } : {}),
      ...(durationLabel ? { durationLabel } : {}),
      aspect,
    };
  });

  return {
    ...cleanBaseFields(block, "wide"),
    type: "media_showcase",
    layout,
    tone: cleanTone(block.tone, "surface"),
    items,
  };
}

function sanitizeDownloadMatrix(block: DownloadMatrixBlock): DownloadMatrixBlock {
  const rawItems = Array.isArray(block.items) ? block.items.slice(0, 12) : [];
  const items: DownloadPlatformItem[] = rawItems.map((item, idx) => {
    const architecture = cleanOptionalText(item?.architecture, 40);
    const fileSize = cleanOptionalText(item?.fileSize, 32);
    const checksum = cleanOptionalText(item?.checksum, 128);
    const iconName = cleanIconName(item?.iconName);
    const note = cleanOptionalText(item?.note, 180);
    const href = cleanUrl(item?.href, true);
    return {
      id: cleanId(item?.id, "dl", idx),
      visible: item?.visible !== false,
      platform: cleanText(item?.platform, 48),
      ...(architecture ? { architecture } : {}),
      version: cleanText(item?.version, 32),
      ...(fileSize ? { fileSize } : {}),
      ...(checksum ? { checksum } : {}),
      href,
      ...(item?.external ? { external: true } : {}),
      ...(iconName ? { iconName } : {}),
      ...(item?.recommended ? { recommended: true } : {}),
      ...(note ? { note } : {}),
    };
  });

  const releaseNotesHref = cleanUrl(block.releaseNotesHref, true);
  const releaseNotesLabel = cleanOptionalText(block.releaseNotesLabel, 48);

  return {
    ...cleanBaseFields(block, "wide"),
    type: "download_matrix",
    ...(releaseNotesHref ? { releaseNotesHref } : {}),
    ...(releaseNotesHref && releaseNotesLabel ? { releaseNotesLabel } : {}),
    tone: cleanTone(block.tone, "surface"),
    items,
  };
}

function sanitizeCtaBanner(block: CtaBannerBlock): CtaBannerBlock {
  const align: "left" | "center" = block.align === "left" ? "left" : "center";
  const eyebrow = cleanOptionalText(block.eyebrow, 48);
  const iconName = cleanIconName(block.iconName);
  const primaryCta = cleanCtaAction(block.primaryCta, true)!;
  const secondaryCta = cleanCtaAction(block.secondaryCta, false);

  return {
    ...cleanBaseFields(block, "wide"),
    type: "cta_banner",
    ...(eyebrow ? { eyebrow } : {}),
    title: cleanText(block.title, 120),
    description: cleanText(block.description, 320),
    ...(iconName ? { iconName } : {}),
    align,
    tone: cleanTone(block.tone, "primary"),
    primaryCta,
    ...(secondaryCta ? { secondaryCta } : {}),
  };
}

function sanitizeComparisonTable(block: ComparisonTableBlock): ComparisonTableBlock {
  const rawCols = Array.isArray(block.columns) ? block.columns.slice(0, 6) : [];
  const columns = rawCols.map((col) => cleanText(col, 60));

  const highlightColumnIndex =
    typeof block.highlightColumnIndex === "number" &&
    Number.isInteger(block.highlightColumnIndex) &&
    block.highlightColumnIndex >= 0 &&
    block.highlightColumnIndex < columns.length
      ? block.highlightColumnIndex
      : undefined;

  const rawRows = Array.isArray(block.rows) ? block.rows.slice(0, 40) : [];
  const rows: ComparisonRow[] = rawRows.map((row, idx) => {
    const category = cleanOptionalText(row?.category, 60);
    const note = cleanOptionalText(row?.note, 180);
    const rawValues = Array.isArray(row?.values) ? row.values.slice(0, 6) : [];
    const cleanedValues = rawValues.map((val) => cleanText(val, 120));
    // Align cell array length with header columns when columns exist
    const values =
      columns.length > 0
        ? Array.from({ length: columns.length }, (_, colIdx) => cleanedValues[colIdx] ?? "")
        : cleanedValues;

    return {
      id: cleanId(row?.id, "row", idx),
      visible: row?.visible !== false,
      feature: cleanText(row?.feature, 96),
      ...(category ? { category } : {}),
      values,
      ...(note ? { note } : {}),
    };
  });

  const footnote = cleanOptionalText(block.footnote, 280);
  return {
    ...cleanBaseFields(block, "wide"),
    type: "comparison_table",
    columns,
    ...(highlightColumnIndex !== undefined ? { highlightColumnIndex } : {}),
    ...(footnote ? { footnote } : {}),
    tone: cleanTone(block.tone, "surface"),
    rows,
  };
}

function sanitizeGroupedFaq(block: GroupedFaqBlock): GroupedFaqBlock {
  const rawGroups = Array.isArray(block.groups) ? block.groups.slice(0, 12) : [];
  const groups: FaqGroup[] = rawGroups.map((group, gIdx) => {
    const description = cleanOptionalText(group?.description, 200);
    const iconName = cleanIconName(group?.iconName);
    const rawItems = Array.isArray(group?.items) ? group.items.slice(0, 24) : [];
    const items: GroupedFaqItem[] = rawItems.map((item, iIdx) => ({
      id: cleanId(item?.id, `gfaq-${gIdx + 1}`, iIdx),
      visible: item?.visible !== false,
      question: cleanText(item?.question, 160),
      answer: cleanText(item?.answer, 1200, { multiline: true }),
      ...(item?.defaultOpen ? { defaultOpen: true } : {}),
    }));

    return {
      id: cleanId(group?.id, "grp", gIdx),
      visible: group?.visible !== false,
      title: cleanText(group?.title, 64),
      ...(description ? { description } : {}),
      ...(iconName ? { iconName } : {}),
      items,
    };
  });

  return {
    ...cleanBaseFields(block, "standard"),
    type: "grouped_faq",
    tone: cleanTone(block.tone, "surface"),
    showSearch: block.showSearch !== false,
    groups,
  };
}

/**
 * Sanitizes any of the 10 extended Phase 3 CMS content blocks in place-free pure form.
 */
export function sanitizeExtendedBlock<T extends ExtendedPageBlock>(block: T): T {
  switch (block.type) {
    case "metrics_grid":
      return sanitizeMetricsGrid(block) as T;
    case "feature_grid":
      return sanitizeFeatureGrid(block) as T;
    case "steps_flow":
      return sanitizeStepsFlow(block) as T;
    case "testimonials":
      return sanitizeTestimonials(block) as T;
    case "pricing_table":
      return sanitizePricingTable(block) as T;
    case "media_showcase":
      return sanitizeMediaShowcase(block) as T;
    case "download_matrix":
      return sanitizeDownloadMatrix(block) as T;
    case "cta_banner":
      return sanitizeCtaBanner(block) as T;
    case "comparison_table":
      return sanitizeComparisonTable(block) as T;
    case "grouped_faq":
      return sanitizeGroupedFaq(block) as T;
  }
}
