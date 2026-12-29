import { describe, expect, it } from "vitest";
import {
  ALL_BLOCK_CATALOG,
  EXTENDED_BLOCK_TYPES,
  createExtendedDefaultBlock,
  isExtendedBlockType,
  sanitizeExtendedBlock,
  validateExtendedBlock,
  type ExtendedPageBlock,
} from "../src/shared/blocks";
import { renderDesignPreviewLabHtml, renderPageBlocks } from "../src/shared/render-blocks";
import {
  createDesignPreviewBlocks,
  createExtendedStarterTemplates,
} from "../src/shared/templates";
import { FEEDBACK_STATE_PRESET_KEYS, renderUnifiedStateCard } from "../src/shared/ui";
import {
  ICON_CATEGORIES,
  ICON_REGISTRY,
  getIconDefinition,
  renderIconWithA11y,
  searchIcons,
} from "../src/shared/icons";
import {
  MATERIAL_PRESETS,
  buildComponentStateMatrix,
  generateExtendedMd3Tokens,
  runFullReadabilityAudit,
} from "../src/shared/color";
import { formatErrorGuideText, formatUserFacingError } from "../src/shared/copy";
import type { ContainerMaterial } from "../src/shared/types";

describe("Phase 2–6: 10 Extended CMS Blocks, Icons, Color Readability, Museum & Plain-Chinese Copy", () => {
  it("registers all 22 CMS blocks and creates, sanitizes, validates, and SSR-renders all 10 extended blocks", () => {
    expect(ALL_BLOCK_CATALOG.length).toBe(22);
    expect(EXTENDED_BLOCK_TYPES.length).toBe(10);

    const materials: ContainerMaterial[] = ["solid", "tonal", "raised", "glass", "emphasis"];

    for (let idx = 0; idx < EXTENDED_BLOCK_TYPES.length; idx++) {
      const type = EXTENDED_BLOCK_TYPES[idx]!;
      expect(isExtendedBlockType(type)).toBe(true);

      const created = createExtendedDefaultBlock(type);
      created.material = materials[idx % materials.length];

      const validation = validateExtendedBlock(created);
      expect(validation.valid, `${type} default block should pass validation`).toBe(true);

      const sanitized = sanitizeExtendedBlock(created);
      expect(sanitized.type).toBe(type);

      const html = renderPageBlocks([sanitized]);
      expect(html.length, `${type} should emit non-empty HTML`).toBeGreaterThan(80);
      expect(html).toContain(`data-material="${created.material}"`);
      expect(html).not.toContain("<script>");
      expect(html).not.toContain("javascript:");
    }
  });

  it("strips dangerous URLs during extended block sanitization and flags invalid blocks", () => {
    const cta = createExtendedDefaultBlock("cta_banner") as Extract<ExtendedPageBlock, { type: "cta_banner" }>;
    cta.primaryCta = { label: "危险按钮", href: "javascript:alert(1)" };
    const preCheck = validateExtendedBlock(cta);
    expect(preCheck.valid).toBe(false);

    const cleaned = sanitizeExtendedBlock(cta) as Extract<ExtendedPageBlock, { type: "cta_banner" }>;
    expect(cleaned.primaryCta.href).not.toContain("javascript:");
  });

  it("provides 6 categorized starter templates and a 22-block Component Museum showcase", () => {
    const templates = createExtendedStarterTemplates();
    expect(templates.length).toBeGreaterThanOrEqual(6);
    for (const tpl of templates) {
      expect(tpl.category.length).toBeGreaterThan(0);
      expect(tpl.estimatedMinutes).toBeGreaterThan(0);
    }

    const showcaseBlocks = createDesignPreviewBlocks();
    expect(showcaseBlocks.length).toBeGreaterThanOrEqual(20);
    const rendered = renderPageBlocks(showcaseBlocks);
    expect(rendered).toContain("tp-metrics-grid");
    expect(rendered).toContain("tp-pricing-grid");
    expect(rendered).toContain("tp-cmp-table");
    expect(rendered).toContain("tp-gfaq-item");
  });

  it("renders unified MD3 feedback state cards across all standard HTTP & UI states", () => {
    expect(FEEDBACK_STATE_PRESET_KEYS.length).toBeGreaterThanOrEqual(8);
    for (const preset of FEEDBACK_STATE_PRESET_KEYS) {
      const html = renderUnifiedStateCard({ preset });
      expect(html).toContain("tp-state-card");
      expect(html).toContain("<svg");
      expect(html).not.toContain("<script>");
    }
  });

  it("provides 160+ Material Symbols Rounded SVG icons across 8 categories with Chinese search", () => {
    const iconCount = Object.keys(ICON_REGISTRY).length;
    expect(iconCount).toBeGreaterThanOrEqual(160);
    expect(ICON_CATEGORIES.length).toBe(8);

    const shieldMatches = searchIcons("安全");
    expect(shieldMatches.length).toBeGreaterThan(0);
    const secCatMatches = searchIcons("", "security");
    expect(secCatMatches.length).toBeGreaterThanOrEqual(8);

    expect(getIconDefinition("shield_check")).toBeDefined();
    const decorative = renderIconWithA11y("sparkles", { size: 20 });
    expect(decorative).toContain('aria-hidden="true"');
    const labeled = renderIconWithA11y("warning", { size: 20, label: "风险提示" });
    expect(labeled).toContain('role="img"');
    expect(labeled).toContain('aria-label="风险提示"');
  });

  it("generates extended HCT-harmonized status color roles, 5 materials, 20-point WCAG 2.2 audit, and 6x8 state matrix", () => {
    const light = generateExtendedMd3Tokens("#4f639a", "expressive", false, 0);
    const dark = generateExtendedMd3Tokens("#4f639a", "expressive", true, 0);

    for (const tokens of [light, dark]) {
      expect(tokens["--md-sys-color-success"]).toMatch(/^#[0-9a-f]{6}$/i);
      expect(tokens["--md-sys-color-info"]).toMatch(/^#[0-9a-f]{6}$/i);
      expect(tokens["--md-sys-color-warning"]).toMatch(/^#[0-9a-f]{6}$/i);
      expect(tokens["--md-sys-color-success-container"]).toMatch(/^#[0-9a-f]{6}$/i);
    }

    expect(MATERIAL_PRESETS.length).toBe(5);

    const audit = runFullReadabilityAudit(light, {
      surfaceOpacity: 0.9,
      backdropHex: "#111622",
      wallpaperBrightness: 0.85,
      seedColor: "#4f639a",
      variant: "expressive",
      isDark: false,
      contrastLevel: 0,
    });
    expect(audit.testedCount).toBe(20);
    expect(audit.byCategory.normal_text.every((i) => i.threshold === 4.5)).toBe(true);
    expect(audit.byCategory.large_text.every((i) => i.threshold === 3.0)).toBe(true);
    expect(audit.byCategory.non_text.every((i) => i.threshold === 3.0)).toBe(true);
    expect(audit.disabledCheck.disabledTextHex).toMatch(/^#[0-9a-f]{6}$/i);

    const matrix = buildComponentStateMatrix(light, { surfaceOpacity: 0.92 });
    expect(matrix.rows.length).toBe(6);
    expect(matrix.states.length).toBe(8);
  });

  it("renders the full Component Museum with plain-Chinese UX and never leaks internal env vars in error guides", () => {
    const html = renderDesignPreviewLabHtml();
    expect(html).toContain("data-museum-explorer");
    expect(html).toContain("data-motion-diagnostics");
    expect(html).toContain("data-wb-state-btn=\"hover\"");
    expect(html).toContain("data-museum-readability-host");
    expect(html).not.toContain("ADMIN_PASSWORD");
    expect(html).not.toContain("SESSION_SECRET");

    const guide = formatUserFacingError("ADMIN_PASSWORD not configured", { status: 503 });
    const text = formatErrorGuideText(guide);
    expect(text).not.toContain("ADMIN_PASSWORD");
    expect(text).not.toContain("SESSION_SECRET");
    expect(text.length).toBeGreaterThan(10);

    const rateGuide = formatUserFacingError("Too many requests", { status: 429, retryAfterSec: 45 });
    expect(rateGuide.code).toBe("rate_limited");
    expect(rateGuide.nextStep).toContain("45 秒");
  });
});
