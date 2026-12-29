/**
 * Tonalis Press — Material Symbols Rounded SVG Icon System Types
 */

export type IconCategory =
  | "navigation"
  | "files"
  | "editing"
  | "media"
  | "status"
  | "security"
  | "social"
  | "data";

export type IconMotionHint = "rotate" | "nudge" | "pulse" | "pop" | "static";

export interface IconCategoryMeta {
  readonly id: IconCategory;
  readonly label: string;
  readonly description: string;
  readonly previewIcon: string;
}

export interface IconDefinition<TName extends string = string> {
  readonly name: TName;
  readonly label: string;
  readonly category: IconCategory;
  readonly keywords: readonly string[];
  readonly svg: string;
  readonly motionHint?: IconMotionHint;
}

export interface RenderIconOptions {
  size?: number;
  className?: string;
  label?: string;
  decorative?: boolean;
  title?: string;
  motionHint?: IconMotionHint;
}
