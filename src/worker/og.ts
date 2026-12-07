/**
 * Tonalis Press — Dynamic MD3 Expressive SVG Open Graph Image Generator
 * Uses the site's active Monet palette and expressive polygon primitives to render
 * crisp 1200x630 share cards when a page has no custom cover image uploaded.
 */
import type { SiteSettings } from "../shared/types";
import { generateMd3Tokens } from "../shared/monet";
import { getShapePath } from "../shared/shapes";
import { escapeXml } from "../shared/validation";

function wrapText(text: string, maxCharsPerLine: number, maxLines: number): string[] {
  const cleaned = text.trim().replace(/\s+/g, " ");
  if (!cleaned) return [];
  const lines: string[] = [];
  let current = "";
  for (const ch of cleaned) {
    current += ch;
    const weightedLen = current.length;
    if (weightedLen >= maxCharsPerLine && (ch === " " || /[\u4e00-\u9fff]/.test(ch))) {
      lines.push(current.trim());
      current = "";
      if (lines.length >= maxLines) break;
    }
  }
  if (current.trim() && lines.length < maxLines) {
    lines.push(current.trim());
  }
  if (lines.length === maxLines && cleaned.length > lines.join("").length + 4) {
    lines[maxLines - 1] = `${lines[maxLines - 1]!.slice(0, -1)}…`;
  }
  return lines;
}

export function renderDynamicOgSvg(options: {
  title: string;
  subtitle: string;
  siteName: string;
  settings: SiteSettings;
}): string {
  const tokens = generateMd3Tokens(
    options.settings.theme.seedColor,
    options.settings.theme.variant,
    false,
    options.settings.theme.contrastLevel,
  );

  const surface = tokens["--md-sys-color-surface"]!;
  const surfaceLow = tokens["--md-sys-color-surface-container-low"]!;
  const primary = tokens["--md-sys-color-primary"]!;
  const primaryContainer = tokens["--md-sys-color-primary-container"]!;
  const onPrimaryContainer = tokens["--md-sys-color-on-primary-container"]!;
  const tertiaryContainer = tokens["--md-sys-color-tertiary-container"]!;
  const secondaryContainer = tokens["--md-sys-color-secondary-container"]!;
  const onSurface = tokens["--md-sys-color-on-surface"]!;
  const onSurfaceVariant = tokens["--md-sys-color-on-surface-variant"]!;
  const outlineVariant = tokens["--md-sys-color-outline-variant"]!;

  const cookiePath = getShapePath("cookie-8");
  const burstPath = getShapePath("soft-burst");
  const titleLines = wrapText(options.title || options.siteName, 20, 2);
  const subLines = wrapText(options.subtitle || options.settings.siteTagline, 42, 2);

  const titleSvg = titleLines
    .map(
      (line, i) =>
        `<text x="110" y="${275 + i * 74}" fill="${onSurface}" font-family="system-ui, -apple-system, sans-serif" font-size="56" font-weight="800" letter-spacing="-1.5">${escapeXml(line)}</text>`,
    )
    .join("");

  const subSvg = subLines
    .map(
      (line, i) =>
        `<text x="110" y="${430 + i * 38}" fill="${onSurfaceVariant}" font-family="system-ui, -apple-system, sans-serif" font-size="26" font-weight="500">${escapeXml(line)}</text>`,
    )
    .join("");

  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630" viewBox="0 0 1200 630">
  <rect width="1200" height="630" fill="${surface}" />
  <g transform="translate(810, -40) scale(4.2)" opacity="0.72">
    <path d="${cookiePath}" fill="${primaryContainer}" />
  </g>
  <g transform="translate(910, 340) scale(2.8)" opacity="0.88">
    <path d="${burstPath}" fill="${tertiaryContainer}" />
  </g>
  <g transform="translate(-70, 390) scale(3.1)" opacity="0.55">
    <path d="${cookiePath}" fill="${secondaryContainer}" />
  </g>
  <rect x="64" y="64" width="1072" height="502" rx="44" fill="${surfaceLow}" stroke="${outlineVariant}" stroke-width="2" fill-opacity="0.92" />
  <rect x="110" y="114" width="290" height="48" rx="24" fill="${primaryContainer}" />
  <circle cx="138" cy="138" r="9" fill="${primary}" />
  <text x="160" y="146" fill="${onPrimaryContainer}" font-family="system-ui, -apple-system, sans-serif" font-size="22" font-weight="700">${escapeXml(options.siteName.slice(0, 22))}</text>
  ${titleSvg}
  ${subSvg}
  <text x="110" y="528" fill="${primary}" font-family="ui-monospace, monospace" font-size="20" font-weight="600">MATERIAL DESIGN 3 · EXPRESSIVE</text>
</svg>`;
}
