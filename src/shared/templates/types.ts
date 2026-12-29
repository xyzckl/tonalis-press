import type { ContainerTone, PageBlock } from "../types";

export type TemplateCategory =
  | "个人作品集"
  | "开发者工具"
  | "产品发布"
  | "文档与文章"
  | "综合门户";

export const TEMPLATE_CATEGORIES: readonly TemplateCategory[] = [
  "综合门户",
  "个人作品集",
  "开发者工具",
  "产品发布",
  "文档与文章",
] as const;

export interface StarterTemplate {
  id: string;
  name: string;
  description: string;
  pageType: "home" | "page" | "post";
  blocks: PageBlock[];
}

export interface ExtendedStarterTemplate extends StarterTemplate {
  category: TemplateCategory;
  estimatedMinutes: number;
  highlightBlocks: string[];
  previewAccentTone: ContainerTone;
  previewSummaryPoints: string[];
}
