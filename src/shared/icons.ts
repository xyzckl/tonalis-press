/**
 * Tonalis Press — Material Symbols Rounded SVG Icon Library
 * Crisp, zero-CDN, 24x24 optical-grid Material Design 3 rounded vector icons.
 * Eliminates rough Unicode fallback glyphs across both Edge SSR and React 19 Admin SPA.
 */

export type IconName =
  | "sun"
  | "moon"
  | "arrow_forward"
  | "open_in_new"
  | "chevron_down"
  | "chevron_left"
  | "chevron_right"
  | "check"
  | "close"
  | "copy"
  | "download"
  | "terminal"
  | "code"
  | "sparkles"
  | "layers"
  | "grid"
  | "book"
  | "bookmark"
  | "image"
  | "zoom_in"
  | "shield"
  | "palette"
  | "settings"
  | "globe"
  | "history"
  | "eye"
  | "eye_off"
  | "plus"
  | "trash"
  | "edit"
  | "info"
  | "lightbulb"
  | "bolt"
  | "warning"
  | "error"
  | "check_circle"
  | "rocket"
  | "rss"
  | "sitemap"
  | "tag"
  | "clock"
  | "arrow_up"
  | "layout"
  | "search"
  | "dashboard"
  | "lock"
  | "refresh"
  | "upload"
  | "pin"
  | "drag"
  | "folder"
  | "columns"
  | "chart"
  | "menu_morph";

const ICON_PATHS: Record<Exclude<IconName, "menu_morph">, string> = {
  sun: '<circle cx="12" cy="12" r="4.2" fill="currentColor"/><path d="M12 2.5v2.2M12 19.3v2.2M4.7 4.7l1.6 1.6M17.7 17.7l1.6 1.6M2.5 12h2.2M19.3 12h2.2M4.7 19.3l1.6-1.6M17.7 6.3l1.6-1.6" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>',
  moon: '<path d="M20.2 14.7A8.2 8.2 0 0 1 9.3 3.8a8.4 8.4 0 1 0 10.9 10.9Z" fill="currentColor"/>',
  arrow_forward: '<path d="M5 12h13M13 6l6 6-6 6" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"/>',
  open_in_new: '<path d="M14 5h5v5M19 5l-8.5 8.5M18 13.5V18a1.5 1.5 0 0 1-1.5 1.5H6A1.5 1.5 0 0 1 4.5 18V7.5A1.5 1.5 0 0 1 6 6h4.5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>',
  chevron_down: '<path d="m6.5 9.5 5.5 5.5 5.5-5.5" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>',
  chevron_left: '<path d="m14.5 6.5-5.5 5.5 5.5 5.5" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>',
  chevron_right: '<path d="m9.5 6.5 5.5 5.5-5.5 5.5" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>',
  check: '<path d="M5 12.5 9.5 17 19 7.5" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/>',
  close: '<path d="M6.5 6.5 17.5 17.5M17.5 6.5 6.5 17.5" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/>',
  copy: '<rect x="9" y="9" width="10" height="11" rx="2.5" fill="none" stroke="currentColor" stroke-width="1.9"/><path d="M6.5 15H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h7a2 2 0 0 1 2 2v.5" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"/>',
  download: '<path d="M12 4.5v10.5M8 11.5 12 15.5l4-4M5 19h14" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"/>',
  terminal: '<rect x="3.5" y="4.5" width="17" height="15" rx="3" fill="none" stroke="currentColor" stroke-width="1.9"/><path d="m7.5 9.5 3 2.5-3 2.5M12.5 14.5h4" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>',
  code: '<path d="m8.5 7.5-4.5 4.5 4.5 4.5M15.5 7.5 20 12l-4.5 4.5M13.5 5.5l-3 13" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>',
  sparkles: '<path d="M12 3.2 13.9 8.7 19.4 10.6 13.9 12.5 12 18 10.1 12.5 4.6 10.6 10.1 8.7 12 3.2Z" fill="currentColor"/><circle cx="18.2" cy="17.2" r="1.5" fill="currentColor"/>',
  layers: '<path d="M12 4 3.5 8.5 12 13l8.5-4.5L12 4ZM3.5 12.8 12 17.3l8.5-4.5M3.5 16.5 12 21l8.5-4.5" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"/>',
  grid: '<rect x="4" y="4" width="6.5" height="6.5" rx="2" fill="none" stroke="currentColor" stroke-width="2"/><rect x="13.5" y="4" width="6.5" height="6.5" rx="2" fill="none" stroke="currentColor" stroke-width="2"/><rect x="4" y="13.5" width="6.5" height="6.5" rx="2" fill="none" stroke="currentColor" stroke-width="2"/><rect x="13.5" y="13.5" width="6.5" height="6.5" rx="2" fill="none" stroke="currentColor" stroke-width="2"/>',
  book: '<path d="M5 5.5A2.5 2.5 0 0 1 7.5 3H19v16.5H7.5A2.5 2.5 0 0 0 5 22V5.5Z" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linejoin="round"/><path d="M5 18.5A2.5 2.5 0 0 1 7.5 16H19" fill="none" stroke="currentColor" stroke-width="1.9"/>',
  bookmark: '<path d="M6.5 4.5A2 2 0 0 1 8.5 2.5h7a2 2 0 0 1 2 2V21l-5.5-3.4L6.5 21V4.5Z" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linejoin="round"/>',
  image: '<rect x="3.5" y="4.5" width="17" height="15" rx="3" fill="none" stroke="currentColor" stroke-width="1.9"/><circle cx="9" cy="9.5" r="1.5" fill="currentColor"/><path d="m5.5 17 4.2-4.2 3 3 2.5-2.5 3.3 3.7" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"/>',
  zoom_in: '<circle cx="11" cy="11" r="6.5" fill="none" stroke="currentColor" stroke-width="2"/><path d="m16 16 4 4M11 8.2v5.6M8.2 11h5.6" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>',
  shield: '<path d="M12 3 4.8 6.2v5.6c0 4.6 3.1 8.4 7.2 9.7 4.1-1.3 7.2-5.1 7.2-9.7V6.2L12 3Z" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linejoin="round"/>',
  palette: '<path d="M12 3.5a8.5 8.5 0 1 0 0 17h1.4a2.2 2.2 0 0 0 1.6-3.7 1.8 1.8 0 0 1 1.3-3.1h1.3A2.9 2.9 0 0 0 20.5 11 8.5 8.5 0 0 0 12 3.5Z" fill="none" stroke="currentColor" stroke-width="1.9"/><circle cx="8" cy="11" r="1.2" fill="currentColor"/><circle cx="10.8" cy="7.8" r="1.2" fill="currentColor"/><circle cx="15" cy="8.2" r="1.2" fill="currentColor"/>',
  settings: '<circle cx="12" cy="12" r="3.2" fill="none" stroke="currentColor" stroke-width="2"/><path d="M12 3.2v2.1M12 18.7v2.1M4.9 6.5l1.8 1M17.3 16.5l1.8 1M4.9 17.5l1.8-1M17.3 7.5l1.8-1M3.2 12h2.1M18.7 12h2.1" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>',
  globe: '<circle cx="12" cy="12" r="8.5" fill="none" stroke="currentColor" stroke-width="1.9"/><path d="M3.8 12h16.4M12 3.5c2.4 2.4 3.6 5.2 3.6 8.5S14.4 18.1 12 20.5C9.6 18.1 8.4 15.3 8.4 12S9.6 5.9 12 3.5Z" fill="none" stroke="currentColor" stroke-width="1.7"/>',
  history: '<path d="M4.5 12a7.5 7.5 0 1 0 2.2-5.3L4.5 9M4.5 4.5V9H9" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/><path d="M12 8.2V12l2.6 1.6" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>',
  eye: '<path d="M2.5 12s3.5-6.2 9.5-6.2S21.5 12 21.5 12 18 18.2 12 18.2 2.5 12 2.5 12Z" fill="none" stroke="currentColor" stroke-width="1.9"/><circle cx="12" cy="12" r="2.6" fill="none" stroke="currentColor" stroke-width="1.9"/>',
  eye_off: '<path d="M4 4l16 16M10.4 6A9.8 9.8 0 0 1 12 5.8c6 0 9.5 6.2 9.5 6.2a15.4 15.4 0 0 1-3.3 4M6.8 8.3A15.4 15.4 0 0 0 2.5 12S6 18.2 12 18.2c1.4 0 2.7-.3 3.9-.8" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"/>',
  plus: '<path d="M12 5v14M5 12h14" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/>',
  trash: '<path d="M4.5 7h15M9 4.5h6M7 7l1 12.5a1.5 1.5 0 0 0 1.5 1.4h5a1.5 1.5 0 0 0 1.5-1.4L17 7" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"/>',
  edit: '<path d="m14.8 5.2 4 4L9.2 18.8 4.5 19.5l.7-4.7 9.6-9.6Z" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linejoin="round"/>',
  info: '<circle cx="12" cy="12" r="8.5" fill="none" stroke="currentColor" stroke-width="1.9"/><path d="M12 11v5" stroke="currentColor" stroke-width="2.1" stroke-linecap="round"/><circle cx="12" cy="8" r="1.2" fill="currentColor"/>',
  lightbulb: '<path d="M9.5 18h5M10.2 20.8h3.6M8.8 14.8c-.7-1.1-2.3-2.4-2.3-5.1a5.5 5.5 0 1 1 11 0c0 2.7-1.6 4-2.3 5.1-.3.5-.5 1-.7 1.7h-5c-.2-.7-.4-1.2-.7-1.7Z" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"/>',
  bolt: '<path d="M13.2 3 5.5 13.5h5.8L10.5 21 18.5 10.5h-5.8L13.2 3Z" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linejoin="round"/>',
  warning: '<path d="M12 4 2.8 19.5h18.4L12 4Z" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linejoin="round"/><path d="M12 10v4.2" stroke="currentColor" stroke-width="2" stroke-linecap="round"/><circle cx="12" cy="16.8" r="1.1" fill="currentColor"/>',
  error: '<circle cx="12" cy="12" r="8.5" fill="none" stroke="currentColor" stroke-width="1.9"/><path d="M12 8v4.8" stroke="currentColor" stroke-width="2.1" stroke-linecap="round"/><circle cx="12" cy="16.2" r="1.2" fill="currentColor"/>',
  check_circle: '<circle cx="12" cy="12" r="8.5" fill="none" stroke="currentColor" stroke-width="1.9"/><path d="m8.6 12.2 2.3 2.3 4.6-4.8" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"/>',
  rocket: '<path d="M14.5 4.5c3.5-.5 5 1 4.5 4.5-.6 3.5-3.2 6.5-6.5 8.2L9.8 14.5c1.7-3.3 4.7-5.9 4.7-10ZM9.8 14.5 6.5 14l-2 2.5 3 .8.8 3 2.5-2-.5-3.3Z" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/>',
  rss: '<circle cx="6.2" cy="17.8" r="1.8" fill="currentColor"/><path d="M5 11.5a7.5 7.5 0 0 1 7.5 7.5M5 5.5a13.5 13.5 0 0 1 13.5 13.5" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round"/>',
  sitemap: '<rect x="9.5" y="3.5" width="5" height="4" rx="1.2" fill="none" stroke="currentColor" stroke-width="1.9"/><rect x="3.5" y="16.5" width="5" height="4" rx="1.2" fill="none" stroke="currentColor" stroke-width="1.9"/><rect x="15.5" y="16.5" width="5" height="4" rx="1.2" fill="none" stroke="currentColor" stroke-width="1.9"/><path d="M12 7.5V12M6 16.5V12h12v4.5" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"/>',
  arrow_up: '<path d="M12 19V5.5M6.5 11 12 5.5 17.5 11" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"/>',
  layout: '<rect x="3.5" y="4" width="17" height="16" rx="2.5" fill="none" stroke="currentColor" stroke-width="1.9"/><path d="M3.5 9h17M9.5 9v11" fill="none" stroke="currentColor" stroke-width="1.9"/>',
  tag: '<path d="M4.5 11.2V5.8A1.3 1.3 0 0 1 5.8 4.5h5.4l8.3 8.3a1.8 1.8 0 0 1 0 2.5l-4.2 4.2a1.8 1.8 0 0 1-2.5 0l-8.3-8.3Z" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linejoin="round"/><circle cx="8.8" cy="8.8" r="1.2" fill="currentColor"/>',
  clock: '<circle cx="12" cy="12" r="8.5" fill="none" stroke="currentColor" stroke-width="1.9"/><path d="M12 7.5V12l3 1.8" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>',
  search: '<circle cx="11" cy="11" r="6.5" fill="none" stroke="currentColor" stroke-width="2"/><path d="m16 16 4.2 4.2" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round"/>',
  dashboard: '<rect x="3.5" y="3.5" width="7" height="9" rx="2" fill="none" stroke="currentColor" stroke-width="1.9"/><rect x="13.5" y="3.5" width="7" height="5.5" rx="2" fill="none" stroke="currentColor" stroke-width="1.9"/><rect x="13.5" y="11.5" width="7" height="9" rx="2" fill="none" stroke="currentColor" stroke-width="1.9"/><rect x="3.5" y="15" width="7" height="5.5" rx="2" fill="none" stroke="currentColor" stroke-width="1.9"/>',
  lock: '<rect x="5" y="10.5" width="14" height="9.5" rx="2.5" fill="none" stroke="currentColor" stroke-width="1.9"/><path d="M8 10.5V7.8a4 4 0 1 1 8 0v2.7" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"/>',
  refresh: '<path d="M19.2 12a7.2 7.2 0 1 1-2.1-5.1L19.5 9.2M19.5 4.8v4.4h-4.4" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>',
  upload: '<path d="M12 15.5V5M8 9l4-4 4 4M5 19h14" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"/>',
  pin: '<path d="m14.5 4.5 5 5-2 2-1.8-.6-3.4 3.4.5 2.4-1.6 1.6-3.1-3.1-3.6 3.6-1-1 3.6-3.6-3.1-3.1 1.6-1.6 2.4.5 3.4-3.4-.6-1.8 2-2Z" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/>',
  drag: '<circle cx="9" cy="6.5" r="1.4" fill="currentColor"/><circle cx="15" cy="6.5" r="1.4" fill="currentColor"/><circle cx="9" cy="12" r="1.4" fill="currentColor"/><circle cx="15" cy="12" r="1.4" fill="currentColor"/><circle cx="9" cy="17.5" r="1.4" fill="currentColor"/><circle cx="15" cy="17.5" r="1.4" fill="currentColor"/>',
  folder: '<path d="M3.5 7A2 2 0 0 1 5.5 5H9.6l2 2.2h6.9A2 2 0 0 1 20.5 9.2V17a2 2 0 0 1-2 2h-13a2 2 0 0 1-2-2V7Z" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linejoin="round"/>',
  columns: '<rect x="3.5" y="4.5" width="17" height="15" rx="2.5" fill="none" stroke="currentColor" stroke-width="1.9"/><path d="M12 4.5v15" fill="none" stroke="currentColor" stroke-width="1.9"/>',
  chart: '<path d="M4.5 19.5h15M7.5 16.5v-5M12 16.5v-9M16.5 16.5v-7" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/>',
};

export const PICKABLE_ICON_NAMES: Array<Exclude<IconName, "menu_morph">> = [
  "sparkles",
  "rocket",
  "bolt",
  "terminal",
  "code",
  "layers",
  "grid",
  "book",
  "bookmark",
  "image",
  "palette",
  "layout",
  "columns",
  "shield",
  "globe",
  "search",
  "dashboard",
  "chart",
  "clock",
  "history",
  "tag",
  "rss",
  "sitemap",
  "download",
  "upload",
  "folder",
  "lock",
  "pin",
  "lightbulb",
  "info",
  "check_circle",
  "settings",
];

export function isIconName(name: string): name is IconName {
  return name === "menu_morph" || Object.prototype.hasOwnProperty.call(ICON_PATHS, name);
}

/**
 * Renders a crisp inline Material Symbols Rounded SVG icon string for SSR HTML.
 */
export function renderIconSvg(name: IconName, size = 20, className = "tp-svg-icon"): string {
  if (name === "menu_morph") {
    return `<svg class="${className} tp-menu-morph-svg" width="${size}" height="${size}" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><line class="tp-menu-bar tp-menu-bar--top" x1="4.5" y1="7" x2="19.5" y2="7" stroke="currentColor" stroke-width="2.1" stroke-linecap="round"/><line class="tp-menu-bar tp-menu-bar--mid" x1="4.5" y1="12" x2="19.5" y2="12" stroke="currentColor" stroke-width="2.1" stroke-linecap="round"/><line class="tp-menu-bar tp-menu-bar--bot" x1="4.5" y1="17" x2="19.5" y2="17" stroke="currentColor" stroke-width="2.1" stroke-linecap="round"/></svg>`;
  }
  const inner = ICON_PATHS[name];
  return `<svg class="${className}" width="${size}" height="${size}" viewBox="0 0 24 24" aria-hidden="true" focusable="false">${inner}</svg>`;
}

export function getIconInnerMarkup(name: Exclude<IconName, "menu_morph">): string {
  return ICON_PATHS[name];
}
