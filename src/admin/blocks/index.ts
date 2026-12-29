import React from "react";
import type { PageBlock } from "../../shared/types";
import type { ExtendedPageBlock } from "../../shared/blocks";
import { ComparisonTableEditor } from "./ComparisonTableEditor";
import { CtaBannerEditor } from "./CtaBannerEditor";
import { DownloadMatrixEditor } from "./DownloadMatrixEditor";
import { FeatureGridEditor } from "./FeatureGridEditor";
import { GroupedFaqEditor } from "./GroupedFaqEditor";
import { MediaShowcaseEditor } from "./MediaShowcaseEditor";
import { MetricsGridEditor } from "./MetricsGridEditor";
import { PricingTableEditor } from "./PricingTableEditor";
import { StepsFlowEditor } from "./StepsFlowEditor";
import { TestimonialsEditor } from "./TestimonialsEditor";
import type { MediaPickerCallback, UploadCallback } from "./TonePreviewStrip";

export {
  BlockValidationNotice,
  CtaActionEditor,
  ItemOrderControls,
  MATERIAL_OPTIONS,
  MaterialSelect,
  MediaUrlField,
  TONE_OPTIONS,
  TonePreviewStrip,
  ToneSelect,
  makeItemId,
  moveItem,
  type CtaActionEditorProps,
  type ExtendedBlockEditorProps,
  type ItemOrderControlsProps,
  type MaterialMeta,
  type MediaPickerCallback,
  type MediaUrlFieldProps,
  type ToneMeta,
  type TonePreviewStripProps,
  type UploadCallback,
} from "./TonePreviewStrip";

export { MetricsGridEditor } from "./MetricsGridEditor";
export { FeatureGridEditor } from "./FeatureGridEditor";
export { StepsFlowEditor } from "./StepsFlowEditor";
export { TestimonialsEditor } from "./TestimonialsEditor";
export { PricingTableEditor } from "./PricingTableEditor";
export { MediaShowcaseEditor } from "./MediaShowcaseEditor";
export { DownloadMatrixEditor } from "./DownloadMatrixEditor";
export { CtaBannerEditor } from "./CtaBannerEditor";
export { ComparisonTableEditor } from "./ComparisonTableEditor";
export { GroupedFaqEditor } from "./GroupedFaqEditor";

export interface ExtendedBlockEditorDispatcherProps {
  block: PageBlock;
  onChange: (next: ExtendedPageBlock) => void;
  r2Enabled: boolean;
  onOpenMediaPicker?: MediaPickerCallback;
  onUpload?: UploadCallback;
}

/**
 * Dispatches any of the 10 extended Phase 3 CMS content blocks to its
 * dedicated React 19 Admin editor panel. Returns null for core block types.
 */
export function ExtendedBlockEditorDispatcher({
  block,
  onChange,
  r2Enabled,
  onOpenMediaPicker,
  onUpload,
}: ExtendedBlockEditorDispatcherProps): React.ReactElement | null {
  switch (block.type) {
    case "metrics_grid":
      return React.createElement(MetricsGridEditor, {
        block,
        onChange,
        r2Enabled,
        onOpenMediaPicker,
        onUpload,
      });
    case "feature_grid":
      return React.createElement(FeatureGridEditor, {
        block,
        onChange,
        r2Enabled,
        onOpenMediaPicker,
        onUpload,
      });
    case "steps_flow":
      return React.createElement(StepsFlowEditor, {
        block,
        onChange,
        r2Enabled,
        onOpenMediaPicker,
        onUpload,
      });
    case "testimonials":
      return React.createElement(TestimonialsEditor, {
        block,
        onChange,
        r2Enabled,
        onOpenMediaPicker,
        onUpload,
      });
    case "pricing_table":
      return React.createElement(PricingTableEditor, {
        block,
        onChange,
        r2Enabled,
        onOpenMediaPicker,
        onUpload,
      });
    case "media_showcase":
      return React.createElement(MediaShowcaseEditor, {
        block,
        onChange,
        r2Enabled,
        onOpenMediaPicker,
        onUpload,
      });
    case "download_matrix":
      return React.createElement(DownloadMatrixEditor, {
        block,
        onChange,
        r2Enabled,
        onOpenMediaPicker,
        onUpload,
      });
    case "cta_banner":
      return React.createElement(CtaBannerEditor, {
        block,
        onChange,
        r2Enabled,
        onOpenMediaPicker,
        onUpload,
      });
    case "comparison_table":
      return React.createElement(ComparisonTableEditor, {
        block,
        onChange,
        r2Enabled,
        onOpenMediaPicker,
        onUpload,
      });
    case "grouped_faq":
      return React.createElement(GroupedFaqEditor, {
        block,
        onChange,
        r2Enabled,
        onOpenMediaPicker,
        onUpload,
      });
    default:
      return null;
  }
}
