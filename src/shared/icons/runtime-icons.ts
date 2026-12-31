/**
 * Tonalis Press — Lightweight Public Client Runtime SVG Icons
 * Contains ONLY the small set of SVG icons dynamically created by client-side JS
 * (theme toggle, copy button, snackbar, shortcuts modal, multi-select, date-picker),
 * preventing the 165-icon Admin picker registry & Chinese search keywords (~73 KB)
 * from being eagerly bundled into every public page's `public.js`.
 */

export type RuntimeIconName =
  | "sun"
  | "moon"
  | "check"
  | "copy"
  | "close"
  | "chevron_left"
  | "chevron_right"
  | "help_circle"
  | "info"
  | "check_circle"
  | "warning"
  | "error"
  | "sort"
  | "sort_asc"
  | "sort_desc"
  | "refresh";

const RUNTIME_ICON_META: Record<RuntimeIconName, { motion: string; svg: string }> = {
  sun: {
    motion: "rotate",
    svg: '<circle cx="12" cy="12" r="4" fill="none" stroke="currentColor" stroke-width="1.9"/><path d="M12 3v2.2M12 18.8V21M3 12h2.2M18.8 12H21M5.6 5.6l1.6 1.6M16.8 16.8l1.6 1.6M18.4 5.6l-1.6 1.6M7.2 16.8l-1.6 1.6" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"/>',
  },
  moon: {
    motion: "rotate",
    svg: '<path d="M19.2 14.8A7.6 7.6 0 0 1 9.2 4.8a7.8 7.8 0 1 0 10 10Z" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"/>',
  },
  check: {
    motion: "pop",
    svg: '<path d="m5.5 12.5 4.2 4.2 8.8-9" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"/>',
  },
  copy: {
    motion: "pop",
    svg: '<rect x="8.5" y="8.5" width="11" height="11" rx="2.4" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linejoin="round"/><path d="M5.5 15.5H5A1.8 1.8 0 0 1 3.2 13.7V5A1.8 1.8 0 0 1 5 3.2h8.7A1.8 1.8 0 0 1 15.5 5v.5" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"/>',
  },
  close: {
    motion: "rotate",
    svg: '<path d="M6.5 6.5 17.5 17.5M17.5 6.5 6.5 17.5" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"/>',
  },
  chevron_left: {
    motion: "nudge",
    svg: '<path d="m14.5 6.5-5.5 5.5 5.5 5.5" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"/>',
  },
  chevron_right: {
    motion: "nudge",
    svg: '<path d="m9.5 6.5 5.5 5.5-5.5 5.5" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"/>',
  },
  help_circle: {
    motion: "pop",
    svg: '<circle cx="12" cy="12" r="8.5" fill="none" stroke="currentColor" stroke-width="1.9"/><path d="M9.6 9.5a2.5 2.5 0 0 1 4.8.8c0 1.6-2.4 2-2.4 3.4" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"/><circle cx="12" cy="16.9" r="1.1" fill="currentColor"/>',
  },
  info: {
    motion: "pop",
    svg: '<circle cx="12" cy="12" r="8.5" fill="none" stroke="currentColor" stroke-width="1.9"/><path d="M12 11v5.2" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"/><circle cx="12" cy="7.8" r="1.1" fill="currentColor"/>',
  },
  check_circle: {
    motion: "pop",
    svg: '<circle cx="12" cy="12" r="8.5" fill="none" stroke="currentColor" stroke-width="1.9"/><path d="m8.6 12.2 2.3 2.3 4.6-4.8" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"/>',
  },
  warning: {
    motion: "pulse",
    svg: '<path d="M10.4 4.7 3.7 17.2a1.8 1.8 0 0 0 1.6 2.7h13.4a1.8 1.8 0 0 0 1.6-2.7L13.6 4.7a1.8 1.8 0 0 0-3.2 0Z" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linejoin="round"/><path d="M12 9.5v4.2" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"/><circle cx="12" cy="16.5" r="1.05" fill="currentColor"/>',
  },
  error: {
    motion: "pulse",
    svg: '<circle cx="12" cy="12" r="8.5" fill="none" stroke="currentColor" stroke-width="1.9"/><path d="M12 7.8v5.1" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"/><circle cx="12" cy="16.2" r="1.1" fill="currentColor"/>',
  },
  sort: {
    motion: "nudge",
    svg: '<path d="M8.5 5.5v13M5.5 8.5l3-3 3 3M15.5 18.5v-13M12.5 15.5l3 3 3-3" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"/>',
  },
  sort_asc: {
    motion: "nudge",
    svg: '<path d="M12 18.5v-13M7.5 10l4.5-4.5L16.5 10" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"/>',
  },
  sort_desc: {
    motion: "nudge",
    svg: '<path d="M12 5.5v13M7.5 14l4.5 4.5L16.5 14" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"/>',
  },
  refresh: {
    motion: "rotate",
    svg: '<path d="M19.5 12a7.5 7.5 0 1 1-2.2-5.3L19.5 9M19.5 4.5V9H15" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"/>',
  },
};

export function renderRuntimeIconSvg(
  name: RuntimeIconName,
  size = 18,
  className = "tp-svg-icon",
): string {
  const entry = RUNTIME_ICON_META[name] ?? RUNTIME_ICON_META.info;
  return `<svg class="${className}" width="${size}" height="${size}" viewBox="0 0 24 24" aria-hidden="true" focusable="false" data-icon-name="${name}" data-icon-motion="${entry.motion}">${entry.svg}</svg>`;
}
