import { createDeveloperToolsTemplate } from "./developer-tools";
import { createDocumentationTemplate } from "./documentation";
import { createDesignPreviewBlocks } from "./museum-blocks";
import { createBlankTemplate, createDefault404Blocks, createPortalHomeTemplate } from "./portal";
import { createPortfolioTemplate } from "./portfolio";
import { createProductLaunchTemplate } from "./product-launch";
import {
  TEMPLATE_CATEGORIES,
  type ExtendedStarterTemplate,
  type StarterTemplate,
  type TemplateCategory,
} from "./types";

export {
  TEMPLATE_CATEGORIES,
  type ExtendedStarterTemplate,
  type StarterTemplate,
  type TemplateCategory,
};

export {
  createBlankTemplate,
  createDefault404Blocks,
  createDesignPreviewBlocks,
  createDeveloperToolsTemplate,
  createDocumentationTemplate,
  createPortalHomeTemplate,
  createPortfolioTemplate,
  createProductLaunchTemplate,
};

/**
 * Returns all starter templates enriched with visual gallery metadata
 * (category, estimated edit time, highlight blocks, preview tone, and summary points).
 */
export function createExtendedStarterTemplates(): ExtendedStarterTemplate[] {
  return [
    createPortalHomeTemplate(),
    createPortfolioTemplate(),
    createDeveloperToolsTemplate(),
    createProductLaunchTemplate(),
    createDocumentationTemplate(),
    createBlankTemplate(),
  ];
}

/**
 * Backward-compatible starter templates factory.
 * Each item satisfies `StarterTemplate` while preserving extended gallery metadata.
 */
export function createStarterTemplates(): StarterTemplate[] {
  return createExtendedStarterTemplates();
}
