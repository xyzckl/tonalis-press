export type MonetVariant =
  | "tonal_spot"
  | "expressive"
  | "vibrant"
  | "fidelity"
  | "content"
  | "neutral"
  | "monochrome";

export type MaxFpsSetting = 30 | 60 | 90 | 120 | "unlimited";

export type WallpaperMode = "solid" | "static_url" | "random_api";

export type ExpressiveShape =
  | "soft-burst"
  | "cookie-4"
  | "cookie-7"
  | "cookie-8"
  | "cookie-9"
  | "cookie-12"
  | "clover-4"
  | "rounded-diamond"
  | "squircle"
  | "arch"
  | "slanted"
  | "pill";

export type ContainerTone = "surface" | "primary" | "secondary" | "tertiary" | "error";

export type WidthPreset = "narrow" | "standard" | "wide";

export interface ThemeConfig {
  wallpaperMode: WallpaperMode;
  wallpaperUrl: string;
  dynamicExtractEnabled: boolean;
  seedColor: string;
  candidateSeeds: string[];
  variant: MonetVariant;
  contrastLevel: number;
  wallpaperBlurPx: number;
  wallpaperDim: number;
  surfaceOpacity: number;
  maxFps: MaxFpsSetting;
  hapticsEnabled: boolean;
  iosHapticsEnabled: boolean;
}

export interface NavItem {
  id: string;
  label: string;
  href: string;
  external?: boolean;
  visible: boolean;
}

export interface SiteSettings {
  id: string;
  siteName: string;
  siteTagline: string;
  siteUrl: string;
  logoUrl: string;
  logoShape: ExpressiveShape;
  defaultSeoTitle: string;
  defaultSeoDescription: string;
  defaultOgImage: string;
  navItems: NavItem[];
  footerText: string;
  indexNowKey: string;
  analyticsDomain: string;
  analyticsSiteId: string;
  theme: ThemeConfig;
  initialized: boolean;
  updatedAt: string;
}

export interface BaseBlock {
  id: string;
  type: BlockType;
  visible: boolean;
  width?: WidthPreset;
  sectionTitle?: string;
  sectionSubtitle?: string;
}

export type BlockType =
  | "hero"
  | "bento_grid"
  | "markdown"
  | "bookmarks"
  | "gallery"
  | "release_card"
  | "code_card"
  | "changelog"
  | "faq"
  | "split_feature";

export interface CtaAction {
  label: string;
  href: string;
  external?: boolean;
  style?: "filled" | "tonal" | "outlined";
}

export interface HeroBlock extends BaseBlock {
  type: "hero";
  avatarUrl?: string;
  avatarText?: string;
  avatarShape: ExpressiveShape;
  eyebrow?: string;
  title: string;
  subtitle?: string;
  description?: string;
  tone: "primary" | "surface" | "tertiary";
  actions: CtaAction[];
}

export interface BentoItem {
  id: string;
  visible: boolean;
  title: string;
  description: string;
  href: string;
  external?: boolean;
  iconText?: string;
  iconUrl?: string;
  iconShape: ExpressiveShape;
  span: 1 | 2;
  badge?: string;
  tone: "surface" | "primary" | "secondary" | "tertiary";
}

export interface BentoGridBlock extends BaseBlock {
  type: "bento_grid";
  columnsDesktop: 1 | 2 | 3;
  tailBehavior: "align-left" | "expand-last";
  items: BentoItem[];
}

export interface MarkdownBlock extends BaseBlock {
  type: "markdown";
  content: string;
  showToc: boolean;
}

export interface BookmarkItem {
  id: string;
  visible: boolean;
  title: string;
  url: string;
  domain?: string;
  description: string;
  iconUrl?: string;
  iconText?: string;
  badge?: string;
}

export interface BookmarksBlock extends BaseBlock {
  type: "bookmarks";
  columnsDesktop: 1 | 2 | 3;
  items: BookmarkItem[];
}

export interface GalleryItem {
  id: string;
  visible: boolean;
  src: string;
  alt: string;
  caption?: string;
  aspect?: "auto" | "16/9" | "4/3" | "1/1";
  shape?: "concentric" | ExpressiveShape;
}

export interface GalleryBlock extends BaseBlock {
  type: "gallery";
  columnsDesktop: 1 | 2 | 3;
  items: GalleryItem[];
}

export interface ReleaseCardBlock extends BaseBlock {
  type: "release_card";
  version: string;
  versionShape: ExpressiveShape;
  releaseDate: string;
  title: string;
  summary: string;
  highlights: string[];
  checksum?: string;
  checksumLabel?: string;
  primaryCta?: CtaAction;
  secondaryCta?: CtaAction;
  tone: "primary" | "tertiary" | "surface";
}

export interface CodeCardBlock extends BaseBlock {
  type: "code_card";
  title?: string;
  language: string;
  code: string;
  caption?: string;
}

export interface ChangelogItem {
  id: string;
  visible: boolean;
  date: string;
  title: string;
  summary: string;
  level: "primary" | "secondary" | "tertiary" | "error";
  badge?: string;
}

export interface ChangelogBlock extends BaseBlock {
  type: "changelog";
  items: ChangelogItem[];
}

export interface FaqItem {
  id: string;
  visible: boolean;
  question: string;
  answer: string;
  defaultOpen?: boolean;
}

export interface FaqBlock extends BaseBlock {
  type: "faq";
  items: FaqItem[];
}

export interface SplitFeatureBlock extends BaseBlock {
  type: "split_feature";
  mediaUrl: string;
  mediaAlt: string;
  mediaShape: "concentric" | ExpressiveShape;
  mediaPosition: "left" | "right";
  eyebrow?: string;
  title: string;
  description: string;
  bullets: string[];
  cta?: CtaAction;
  tone: "surface" | "primary" | "secondary" | "tertiary";
}

export type PageBlock =
  | HeroBlock
  | BentoGridBlock
  | MarkdownBlock
  | BookmarksBlock
  | GalleryBlock
  | ReleaseCardBlock
  | CodeCardBlock
  | ChangelogBlock
  | FaqBlock
  | SplitFeatureBlock;

export type PageType = "home" | "page" | "post" | "error_404";
export type PageStatus = "draft" | "published" | "archived";

export interface PageRecord {
  id: string;
  slug: string;
  pageType: PageType;
  title: string;
  excerpt: string;
  coverUrl: string;
  blocks: PageBlock[];
  seoTitle: string;
  seoDescription: string;
  ogImage: string;
  noindex: boolean;
  status: PageStatus;
  sortOrder: number;
  publishedAt: string | null;
  updatedAt: string;
  tags?: Taxonomy[];
}

export interface PageRevision {
  id: string;
  pageId: string;
  title: string;
  blocks: PageBlock[];
  createdAt: string;
}

export interface Taxonomy {
  id: string;
  slug: string;
  name: string;
  description: string;
  pageCount?: number;
}

export interface RedirectRule {
  id: string;
  fromPath: string;
  toPath: string;
  statusCode: 301 | 302;
  enabled: boolean;
  createdAt: string;
}

export interface VerificationFile {
  id: string;
  path: string;
  content: string;
  contentType: string;
  enabled: boolean;
  updatedAt: string;
}

export type AccessMatchTarget = "user_agent" | "client_hints" | "country" | "asn";
export type AccessMatchMode = "contains" | "equals" | "regex";
export type AccessAction = "custom_404" | "status_403" | "redirect";

export interface AccessRule {
  id: string;
  name: string;
  enabled: boolean;
  matchTarget: AccessMatchTarget;
  matchMode: AccessMatchMode;
  pattern: string;
  action: AccessAction;
  actionValue: string;
  priority: number;
  updatedAt: string;
}

export interface SiteExportBundle {
  version: "1.0";
  exportedAt: string;
  engine: "Tonalis Press";
  settings: SiteSettings;
  pages: PageRecord[];
  taxonomies: Taxonomy[];
  redirects: RedirectRule[];
  verificationFiles: VerificationFile[];
  accessRules: AccessRule[];
}

export const DEFAULT_THEME_CONFIG: ThemeConfig = {
  wallpaperMode: "solid",
  wallpaperUrl: "",
  dynamicExtractEnabled: true,
  seedColor: "#4f639a",
  candidateSeeds: ["#4f639a", "#3d6657", "#7d5260", "#6750a4"],
  variant: "expressive",
  contrastLevel: 0,
  wallpaperBlurPx: 22,
  wallpaperDim: 0.14,
  surfaceOpacity: 0.9,
  maxFps: "unlimited",
  hapticsEnabled: true,
  iosHapticsEnabled: true,
};

export const DEFAULT_SITE_SETTINGS: SiteSettings = {
  id: "default",
  siteName: "Tonalis Press",
  siteTagline: "Material Design 3 Expressive Portal CMS",
  siteUrl: "",
  logoUrl: "",
  logoShape: "cookie-8",
  defaultSeoTitle: "Tonalis Press",
  defaultSeoDescription: "Serverless Material Design 3 Expressive web portal CMS.",
  defaultOgImage: "",
  navItems: [],
  footerText: "Powered by Tonalis Press",
  indexNowKey: "",
  analyticsDomain: "",
  analyticsSiteId: "",
  theme: DEFAULT_THEME_CONFIG,
  initialized: false,
  updatedAt: new Date(0).toISOString(),
};
