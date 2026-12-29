/**
 * Tonalis Press — Extended CMS Block Edge SSR Renderers Dispatcher & Barrel Export
 */
import type { PageBlock } from "../types";
import { isExtendedBlockType, type ExtendedPageBlock } from "../blocks";
import { renderComparisonTableBlock } from "./comparison-table";
import { renderCtaBannerBlock } from "./cta-banner";
import { renderDownloadMatrixBlock } from "./download-matrix";
import { renderFeatureGridBlock } from "./feature-grid";
import { renderGroupedFaqBlock } from "./grouped-faq";
import { renderMediaShowcaseBlock } from "./media-showcase";
import { renderMetricsGridBlock } from "./metrics-grid";
import { renderPricingTableBlock } from "./pricing-table";
import { renderStepsFlowBlock } from "./steps-flow";
import { renderTestimonialsBlock } from "./testimonials";

export function isExtendedBlock(block: PageBlock): block is ExtendedPageBlock {
  return isExtendedBlockType(block.type);
}

/**
 * Dispatches any of the 10 extended Phase 3 CMS content blocks to its dedicated Edge SSR renderer.
 * Returns empty string if called with a non-extended block type.
 */
export function renderExtendedBlock(block: PageBlock): string {
  switch (block.type) {
    case "metrics_grid":
      return renderMetricsGridBlock(block);
    case "feature_grid":
      return renderFeatureGridBlock(block);
    case "steps_flow":
      return renderStepsFlowBlock(block);
    case "testimonials":
      return renderTestimonialsBlock(block);
    case "pricing_table":
      return renderPricingTableBlock(block);
    case "media_showcase":
      return renderMediaShowcaseBlock(block);
    case "download_matrix":
      return renderDownloadMatrixBlock(block);
    case "cta_banner":
      return renderCtaBannerBlock(block);
    case "comparison_table":
      return renderComparisonTableBlock(block);
    case "grouped_faq":
      return renderGroupedFaqBlock(block);
    default:
      return "";
  }
}

export {
  renderActionBtn,
  renderBlockIcon,
  renderEmptyBlockState,
  renderPolygonSvg,
  resolveExpressiveShape,
  resolveMaterialClass,
  resolveTone,
  safeId,
} from "./shared";

export {
  renderComparisonTableBlock,
  renderCtaBannerBlock,
  renderDownloadMatrixBlock,
  renderFeatureGridBlock,
  renderGroupedFaqBlock,
  renderMediaShowcaseBlock,
  renderMetricsGridBlock,
  renderPricingTableBlock,
  renderStepsFlowBlock,
  renderTestimonialsBlock,
};
