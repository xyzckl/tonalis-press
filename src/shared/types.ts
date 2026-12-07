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

export type ContainerWidthMode = "compact" | "comfort" | "wide" | "full";
export type HeaderStyle = "floating" | "contained" | "full";
export type FooterStyle = "simple" | "columns" | "editorial";
export type SidebarMobileMode = "collapse" | "above" | "below" | "strip" | "hidden";
export type NoSidebarPreset = "editorial" | "balanced" | "showcase";
export type PageLayoutOverride = "inherit" | "no_sidebar" | "left_only" | "right_only" | "dual";
export type TypographyDensity = "compact" | "standard" | "relaxed";
export type FontSourceMode = "system" | "google" | "custom";
export type RandomWallpaperPersistence = "session" | "per_load";
export type SidebarWidgetType =
  | "profile"
  | "announcement"
  | "nav"
  | "links"
  | "tags"
  | "markdown"
  | "recent_posts"
  | "toc"
  | "stats";

export interface SidebarLinkItem {
  label: string;
  href: string;
  external?: boolean;
}

export interface SidebarWidget {
  id: string;
  type: SidebarWidgetType;
  visible: boolean;
  title: string;
  tone?: ContainerTone;
  badge?: string;
  content?: string;
  links?: SidebarLinkItem[];
}

export interface SidebarConfig {
  enabled: boolean;
  title: string;
  widthPx: number;
  sticky: boolean;
  mobileMode: SidebarMobileMode;
  widgets: SidebarWidget[];
}

export interface HeaderConfig {
  style: HeaderStyle;
  maxWidth: ContainerWidthMode;
  sticky: boolean;
  showLogo: boolean;
  showSiteName: boolean;
  showTagline: boolean;
  showThemeToggle: boolean;
  showSearch?: boolean;
  ctaLabel: string;
  ctaHref: string;
  ctaExternal?: boolean;
}

export interface FooterLinkGroup {
  id: string;
  title: string;
  links: SidebarLinkItem[];
}

export interface FooterConfig {
  style: FooterStyle;
  maxWidth: ContainerWidthMode;
  showBrandSummary: boolean;
  copyrightText: string;
  extraNote: string;
  showRss: boolean;
  showSitemap: boolean;
  showBackToTop: boolean;
  columns: FooterLinkGroup[];
}

export interface LayoutConfig {
  contentMaxWidth: number;
  noSidebarPreset: NoSidebarPreset;
  header: HeaderConfig;
  footer: FooterConfig;
  leftSidebar: SidebarConfig;
  rightSidebar: SidebarConfig;
}

export interface ThemePresetSlot {
  id: string;
  name: string;
  savedAt: string;
  theme: Omit<ThemeConfig, "presets">;
  layout?: LayoutConfig;
}

export interface ThemeConfig {
  wallpaperMode: WallpaperMode;
  wallpaperUrl: string;
  randomWallpaperPersistence?: RandomWallpaperPersistence;
  dynamicExtractEnabled: boolean;
  adaptiveContrastGuard?: boolean;
  seedColor: string;
  candidateSeeds: string[];
  variant: MonetVariant;
  contrastLevel: number;
  wallpaperBlurPx: number;
  wallpaperDim: number;
  wallpaperOpacity: number;
  surfaceOpacity: number;
  glassBlurPx: number;
  density?: TypographyDensity;
  fontMode?: FontSourceMode;
  customFontCssUrl?: string;
  maxFps: MaxFpsSetting;
  hapticsEnabled: boolean;
  iosHapticsEnabled: boolean;
  presets?: ThemePresetSlot[];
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
  layout: LayoutConfig;
  designPreviewPublic: boolean;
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
  | "split_feature"
  | "posts_feed"
  | "two_column";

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
  iconName?: string;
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
  iconName?: string;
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

export interface PostsFeedBlock extends BaseBlock {
  type: "posts_feed";
  filterType: "all" | "post" | "page";
  tagSlug?: string;
  limit: number;
  columnsDesktop: 1 | 2 | 3;
  showFilterChips: boolean;
  showExcerpt: boolean;
  showDate: boolean;
}

export interface TwoColumnSlot {
  title: string;
  eyebrow?: string;
  body: string;
  tone: ContainerTone;
  cta?: CtaAction;
}

export interface TwoColumnBlock extends BaseBlock {
  type: "two_column";
  ratio: "1:1" | "2:1" | "1:2";
  left: TwoColumnSlot;
  right: TwoColumnSlot;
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
  | SplitFeatureBlock
  | PostsFeedBlock
  | TwoColumnBlock;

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
  layoutOverride?: PageLayoutOverride;
  pinned?: boolean;
  scheduledAt?: string | null;
  passwordProtected?: boolean;
}

export interface MediaAsset {
  id: string;
  url: string;
  name: string;
  mimeType: string;
  sizeBytes: number;
  source: "r2" | "external";
  createdAt: string;
}

export interface DailyStatRow {
  day: string;
  views: number;
}

export interface SiteStatsSummary {
  totalViews7d: number;
  totalViews30d: number;
  daily: DailyStatRow[];
  topPaths: Array<{ path: string; views: number }>;
}

export interface SearchHit {
  type: "page" | "tag";
  title: string;
  subtitle: string;
  href: string;
  badge?: string;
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

export const CONFIGURABLE_ERROR_STATUS_CODES = [403, 410, 500] as const;
export type ConfigurableErrorStatus = (typeof CONFIGURABLE_ERROR_STATUS_CODES)[number];

export interface ErrorPageConfig {
  statusCode: ConfigurableErrorStatus;
  title: string;
  description: string;
  actionLabel: string;
  actionHref: string;
  updatedAt: string;
}

export const DEFAULT_ERROR_PAGE_CONFIGS: Omit<ErrorPageConfig, "updatedAt">[] = [
  {
    statusCode: 403,
    title: "暂时无法访问",
    description: "你没有访问此内容的权限。",
    actionLabel: "返回首页",
    actionHref: "/",
  },
  {
    statusCode: 410,
    title: "此内容已下线",
    description: "这个页面已被归档或永久移除。",
    actionLabel: "浏览首页",
    actionHref: "/",
  },
  {
    statusCode: 500,
    title: "暂时遇到问题",
    description: "服务暂时无法完成请求，请稍后再试。",
    actionLabel: "返回首页",
    actionHref: "/",
  },
];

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
  errorPages: ErrorPageConfig[];
}

export const DEFAULT_THEME_CONFIG: ThemeConfig = {
  wallpaperMode: "solid",
  wallpaperUrl: "",
  randomWallpaperPersistence: "session",
  dynamicExtractEnabled: true,
  adaptiveContrastGuard: true,
  seedColor: "#4f639a",
  candidateSeeds: ["#4f639a", "#3d6657", "#7d5260", "#6750a4"],
  variant: "expressive",
  contrastLevel: 0,
  wallpaperBlurPx: 18,
  wallpaperDim: 0.14,
  wallpaperOpacity: 1,
  surfaceOpacity: 0.9,
  glassBlurPx: 18,
  density: "standard",
  fontMode: "system",
  customFontCssUrl: "",
  maxFps: "unlimited",
  hapticsEnabled: true,
  iosHapticsEnabled: true,
  presets: [],
};

export const DEFAULT_LAYOUT_CONFIG: LayoutConfig = {
  contentMaxWidth: 920,
  noSidebarPreset: "balanced",
  header: {
    style: "floating",
    maxWidth: "wide",
    sticky: true,
    showLogo: true,
    showSiteName: true,
    showTagline: false,
    showThemeToggle: true,
    showSearch: true,
    ctaLabel: "",
    ctaHref: "",
    ctaExternal: false,
  },
  footer: {
    style: "editorial",
    maxWidth: "wide",
    showBrandSummary: true,
    copyrightText: "",
    extraNote: "",
    showRss: true,
    showSitemap: true,
    showBackToTop: true,
    columns: [],
  },
  leftSidebar: {
    enabled: false,
    title: "站点导览",
    widthPx: 252,
    sticky: true,
    mobileMode: "collapse",
    widgets: [
      {
        id: "w-left-profile",
        type: "profile",
        visible: true,
        title: "站点名片",
        tone: "primary",
        content: "",
      },
      {
        id: "w-left-nav",
        type: "nav",
        visible: true,
        title: "快速导航",
        tone: "surface",
      },
    ],
  },
  rightSidebar: {
    enabled: false,
    title: "动态与公告",
    widthPx: 264,
    sticky: true,
    mobileMode: "below",
    widgets: [
      {
        id: "w-right-notice",
        type: "announcement",
        visible: true,
        title: "站点公告",
        badge: "NOTICE",
        tone: "tertiary",
        content: "欢迎来到我的门户站点！你可以在后台「布局」面板自由定制左右侧边栏挂件与移动端展示方式。",
      },
      {
        id: "w-right-tags",
        type: "tags",
        visible: true,
        title: "分类标签",
        tone: "surface",
      },
    ],
  },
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
  layout: DEFAULT_LAYOUT_CONFIG,
  designPreviewPublic: true,
  initialized: false,
  updatedAt: new Date(0).toISOString(),
};
