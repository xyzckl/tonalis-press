/**
 * Tonalis Press — Extended CMS Content Blocks Barrel Export
 */
export {
  ALL_BLOCK_CATALOG,
  BLOCK_CATEGORIES,
  CORE_BLOCK_CATALOG,
  EXTENDED_BLOCK_CATALOG,
  EXTENDED_BLOCK_TYPES,
  getBlockCatalogMeta,
  getBlocksByCategory,
  isExtendedBlockType,
  type BlockCatalogMeta,
  type BlockCategory,
  type ExtendedBlockType,
} from "./catalog";

export { createExtendedDefaultBlock, type ExtendedPageBlock } from "./defaults";

export { sanitizeExtendedBlock } from "./sanitizers";

export {
  validateExtendedBlock,
  validateExtendedBlocks,
  type BlockValidationIssue,
  type BlockValidationResult,
  type ExtendedBlocksValidationSummary,
} from "./validators";
