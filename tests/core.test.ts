import { describe, expect, it } from "vitest";
import { readdirSync, readFileSync } from "node:fs";
import { join, relative, resolve } from "node:path";
import { Hct, argbFromHex } from "@material/material-color-utilities";
import {
  compositeHexOverBackdrop,
  contrastRatioHex,
  evaluateThemeContrastAudit,
  extractCandidateSeedsFromRgba,
  generateMd3Tokens,
  generateThemeCssBlock,
  interpolateHexColor,
  solveMinimumSurfaceOpacity,
} from "../src/shared/monet";
import {
  EXPRESSIVE_SHAPES,
  SYMMETRIC_LOADER_SEQUENCE,
  getNeighborShape,
  getShapeClipPath,
  getShapePath,
  getShapePoints,
  interpolateShapePoints,
  pointsToSvgPath,
} from "../src/shared/shapes";
import {
  sanitizeUrl,
  validateExternalHttpsUrl,
  validateSlug,
  validateVerificationPath,
} from "../src/shared/validation";
import { renderMarkdownContainerized } from "../src/shared/markdown";
import {
  renderDesignPreviewLabHtml,
  renderPageBlocks,
} from "../src/shared/render-blocks";
import { SPRING_PRESETS, Spring2D, SpringAnimator } from "../src/client/engine/spring";
import {
  createSessionToken,
  evaluateAccessRules,
  isWeakOrPlaceholderSecret,
  timingSafeStringEqual,
  verifyCsrfOrigin,
  verifySessionToken,
} from "../src/worker/security";
import {
  collectSitemapEntries,
  renderRobotsTxt,
  renderRssXml,
  renderSitemapIndexXml,
  renderSitemapXml,
  shouldUseSitemapIndex,
} from "../src/worker/seo";
import { renderDynamicOgSvg } from "../src/worker/og";
import { renderSiteFaviconSvg, renderSsrDocument } from "../src/worker/ssr";
import {
  ICON_LIST,
  getIconInnerMarkup,
  isStandardIconName,
} from "../src/shared/icons";
import {
  DEFAULT_SITE_SETTINGS,
  DEFAULT_THEME_CONFIG,
  type AccessRule,
  type ChangelogBlock,
  type PageRecord,
} from "../src/shared/types";

describe("Monet Official HCT Dynamic Color Engine", () => {
  it("computes continuous 360-degree distinct MD3 token palettes without fixed palette snapping", () => {
    const a = generateMd3Tokens("#2b6cb0", "expressive", false, 0);
    const b = generateMd3Tokens("#2e7d32", "expressive", false, 0);
    const c = generateMd3Tokens("#b84a27", "fidelity", true, 0.5);

    expect(Object.keys(a).length).toBeGreaterThanOrEqual(55);
    expect(a["--md-sys-color-primary"]).not.toBe(b["--md-sys-color-primary"]);
    expect(a["--md-sys-color-surface"]).not.toBe(c["--md-sys-color-surface"]);
    expect(a["--md-sys-color-surface-container-low"]).toMatch(/^#[0-9a-f]{6}$/i);
    expect(a["--md-sys-color-surface-rgb"]).toMatch(/^\d+, \d+, \d+$/);
  });

  it("quantizes real RGBA pixels via QuantizerCelebi + Score.score into distinct candidate seeds", () => {
    // 16x16 image split into vibrant teal, warm coral, and royal indigo blocks
    const rgba = new Uint8ClampedArray(16 * 16 * 4);
    for (let i = 0; i < 16 * 16; i++) {
      const base = i * 4;
      if (i < 90) {
        rgba[base] = 24;
        rgba[base + 1] = 158;
        rgba[base + 2] = 132;
      } else if (i < 180) {
        rgba[base] = 216;
        rgba[base + 1] = 88;
        rgba[base + 2] = 64;
      } else {
        rgba[base] = 74;
        rgba[base + 1] = 92;
        rgba[base + 2] = 205;
      }
      rgba[base + 3] = 255;
    }

    const candidates = extractCandidateSeedsFromRgba(rgba, 4);
    expect(candidates.length).toBeGreaterThanOrEqual(2);
    for (const hex of candidates) {
      expect(hex).toMatch(/^#[0-9a-f]{6}$/);
    }
  });

  it("generates SSR theme CSS block with both light and dark Monet token sets", () => {
    const css = generateThemeCssBlock(DEFAULT_THEME_CONFIG);
    expect(css).toContain(':root[data-theme="light"]');
    expect(css).toContain(':root[data-theme="dark"]');
    expect(css).toContain("--md-sys-color-primary:");
    expect(css).toContain("--tp-wallpaper-brightness:");
  });
});

describe("Expressive SVG Polygon Library", () => {
  it("generates valid closed cubic Bezier paths & unit clipPaths for all 7 shapes", () => {
    for (const shape of EXPRESSIVE_SHAPES) {
      const path = getShapePath(shape);
      const clip = getShapeClipPath(shape);
      expect(path.startsWith("M ")).toBe(true);
      expect(path.endsWith(" Z")).toBe(true);
      expect(clip.startsWith("M ")).toBe(true);
      expect(clip.endsWith(" Z")).toBe(true);
      expect(path).not.toContain("NaN");
    }
  });

  describe("Changelog timeline ordering", () => {
    it("renders latest dates first without rewriting stored timeline dates", () => {
      const block: ChangelogBlock = {
        id: "timeline",
        type: "changelog",
        visible: true,
        items: [
          {
            id: "older",
            visible: true,
            date: "2026-12-06",
            title: "Older update",
            summary: "",
            level: "secondary",
          },
          {
            id: "newer",
            visible: true,
            date: "2026-12-07",
            title: "Newer update",
            summary: "",
            level: "primary",
          },
        ],
      };
      const datesBeforeRender = block.items.map((item) => item.date);

      const html = renderPageBlocks([block]);

      expect(html.indexOf("2026-12-07")).toBeLessThan(html.indexOf("2026-12-06"));
      expect(html).toContain('datetime="2026-12-07"');
      expect(block.items.map((item) => item.date)).toEqual(datesBeforeRender);
    });
  });

  it("smoothly interpolates between any two polygon shapes mid-flight", () => {
    const a = getShapePoints("soft-burst");
    const b = getShapePoints("cookie-12");
    const mid = interpolateShapePoints(a, b, 0.37);
    expect(mid.length).toBe(a.length);
    const d = pointsToSvgPath(mid, 1);
    expect(d).not.toContain("NaN");
  });

  it("guarantees exact bilateral symmetry and zero asymmetric extra corners during hover morphs", () => {
    const mirrorShapes = EXPRESSIVE_SHAPES.filter((s) => s !== "slanted");
    for (const shape of mirrorShapes) {
      const pts = getShapePoints(shape);
      const partnerPts = getShapePoints(getNeighborShape(shape));
      const mid = interpolateShapePoints(pts, partnerPts, 0.5);
      const n = mid.length;
      for (let i = 1; i < n / 2; i++) {
        const left = mid[i]!;
        const right = mid[n - i]!;
        expect(Math.abs(left.x + right.x - 100)).toBeLessThan(0.02);
        expect(Math.abs(left.y - right.y)).toBeLessThan(0.02);
      }
    }
    // Rotating loader sequence must strictly use 4-fold+ symmetric shapes (never arch/slanted/odd petals)
    expect(SYMMETRIC_LOADER_SEQUENCE).not.toContain("arch");
    expect(SYMMETRIC_LOADER_SEQUENCE).not.toContain("slanted");
    expect(SYMMETRIC_LOADER_SEQUENCE).not.toContain("cookie-7");
    expect(SYMMETRIC_LOADER_SEQUENCE).not.toContain("cookie-9");
  });
});

describe("Browser tab branding", () => {
  it("rebrands inherited default SEO titles and exposes the configured logo as the favicon", () => {
    const settings = {
      ...DEFAULT_SITE_SETTINGS,
      siteName: "XYZCKL",
      logoUrl: "/media/brand.svg",
      defaultSeoTitle: "Tonalis Press",
      updatedAt: "2026-12-07T10:00:00.000Z",
    };
    const home: PageRecord = {
      id: "home",
      slug: "home",
      pageType: "home",
      title: "XYZCKL",
      excerpt: "",
      coverUrl: "",
      blocks: [],
      seoTitle: "Tonalis Press",
      seoDescription: "",
      ogImage: "",
      noindex: false,
      status: "published",
      sortOrder: 0,
      publishedAt: null,
      updatedAt: settings.updatedAt,
    };
    const html = renderSsrDocument({
      settings,
      requestUrl: "https://portal.example/",
      currentPath: "/",
      cspNonce: "test-nonce",
      page: home,
    });

    expect(html).toContain("<title>XYZCKL</title>");
    expect(html).toContain('<link rel="icon" href="/media/brand.svg" />');

    const designPage = {
      ...home,
      id: "design",
      slug: "design-preview",
      pageType: "page" as const,
      seoTitle: "Tonalis Press · Material Design 3 Component Museum",
    };
    const designHtml = renderSsrDocument({
      settings,
      requestUrl: "https://portal.example/design-preview",
      currentPath: "/design-preview",
      cspNonce: "test-nonce",
      page: designPage,
    });
    expect(designHtml).toContain(
      "<title>XYZCKL · Material Design 3 Component Museum</title>",
    );
  });

  it("generates an escaped, themed monogram favicon when no logo is configured", () => {
    const svg = renderSiteFaviconSvg({
      ...DEFAULT_SITE_SETTINGS,
      siteName: "<ACME>",
      logoUrl: "",
    });
    expect(svg).toContain("&lt;A");
    expect(svg).not.toContain("<ACME>");
    expect(svg).toContain("<svg");
  });
});

describe("Continuous Interruptible Dual-Spring Physics Engine", () => {
  it("preserves instantaneous velocity on mid-flight reversal without jumping or zeroing velocity", () => {
    const spring = new SpringAnimator({
      initial: 0,
      config: SPRING_PRESETS.spatialDefault,
      respectReducedMotion: false,
    });
    spring.target = 100;

    // Advance 6 frames (~100ms) so spring is moving fast toward 100
    for (let i = 0; i < 6; i++) {
      spring.step(1 / 60);
    }
    const midPos = spring.position;
    const midVel = spring.velocity;
    expect(midPos).toBeGreaterThan(10);
    expect(midPos).toBeLessThan(100);
    expect(midVel).toBeGreaterThan(0);

    // Reverse target back to 0 mid-flight — must NOT reset position or zero velocity!
    spring.target = 0;
    expect(spring.position).toBe(midPos);
    expect(spring.velocity).toBe(midVel);

    // Next step continues forward slightly by inertia before decelerating and turning back
    spring.step(1 / 120);
    expect(spring.velocity).toBeLessThan(midVel);

    // Settles cleanly at 0
    for (let i = 0; i < 120; i++) {
      if (spring.step(1 / 60)) break;
    }
    expect(spring.position).toBe(0);
    expect(spring.velocity).toBe(0);
  });

  it("enforces zero overshoot on critically damped Effects Spring (dampingRatio = 1.0)", () => {
    const spring = new SpringAnimator({
      initial: 0,
      config: SPRING_PRESETS.effectsDefault,
      respectReducedMotion: false,
    });
    spring.target = 1;
    let maxVal = 0;
    for (let i = 0; i < 120; i++) {
      const done = spring.step(1 / 60);
      if (spring.position > maxVal) maxVal = spring.position;
      if (done) break;
    }
    expect(maxVal).toBeLessThanOrEqual(1.0005);
    expect(spring.position).toBe(1);
  });
});

describe("Security, Validation, XSS, SSRF & Access Rules", () => {
  it("enforces slug allowlist and blocks reserved system routes", () => {
    expect(validateSlug("my-release").valid).toBe(true);
    expect(validateSlug("projects/tonalis-v2").valid).toBe(true);
    expect(validateSlug("admin").valid).toBe(false);
    expect(validateSlug("admin/settings").valid).toBe(false);
    expect(validateSlug("api/v1").valid).toBe(false);
    expect(validateSlug("sitemap.xml").valid).toBe(false);
    expect(validateSlug("robots.txt").valid).toBe(false);
    expect(validateSlug("rss.xml").valid).toBe(false);
    expect(validateSlug("setup").valid).toBe(false);
    expect(validateSlug("bad slug!").valid).toBe(false);
    expect(validateSlug("home", { allowSpecial: true }).valid).toBe(true);
  });

  it("blocks SSRF targets including private IPs, metadata IPs, loopback, http, and numeric IP obfuscation", () => {
    expect(validateExternalHttpsUrl("https://images.unsplash.com/photo.jpg").valid).toBe(true);
    expect(validateExternalHttpsUrl("http://example.com/a.png").valid).toBe(false);
    expect(validateExternalHttpsUrl("https://localhost/secret").valid).toBe(false);
    expect(validateExternalHttpsUrl("https://127.0.0.1/test").valid).toBe(false);
    expect(validateExternalHttpsUrl("https://169.254.169.254/latest/meta-data").valid).toBe(false);
    expect(validateExternalHttpsUrl("https://10.0.0.5/internal").valid).toBe(false);
    expect(validateExternalHttpsUrl("https://192.168.1.1/router").valid).toBe(false);
    expect(validateExternalHttpsUrl("https://[::1]/local").valid).toBe(false);
    expect(validateExternalHttpsUrl("https://2130706433/").valid).toBe(false);
    expect(validateExternalHttpsUrl("https://service.internal/api").valid).toBe(false);
  });

  it("sanitizes dangerous URLs and Markdown XSS payloads while auto-containerizing valid elements", () => {
    expect(sanitizeUrl("javascript:alert(1)")).toBe("");
    expect(sanitizeUrl("data:text/html,<script>alert(1)</script>")).toBe("");
    expect(sanitizeUrl("//evil.com/phish")).toBe("");
    expect(sanitizeUrl("/valid-path")).toBe("/valid-path");

    const md = [
      "## Safe Section",
      "",
      '<script>alert("xss")</script>',
      '<img src=x onerror="alert(1)">',
      "",
      "[Click me](javascript:alert(1))",
      "",
      "![Demo](/og/home.svg)",
      "",
      "[MD3](https://m3.material.io)",
      "",
      "> [!WARNING] Stay safe",
    ].join("\n");

    const { html, toc } = renderMarkdownContainerized(md);
    expect(html).not.toContain("<script>");
    expect(html).not.toContain("onerror=");
    expect(html).not.toContain("javascript:");
    expect(html).toContain("tp-md-media");
    expect(html).toContain("tp-md-link-card");
    expect(html).toContain("tp-md-callout--warning");
    expect(toc).toHaveLength(1);
    expect(toc[0]?.text).toBe("Safe Section");
  });

  it("verifies constant-time passwords, HMAC-SHA256 sessions, and CSRF origins", async () => {
    expect(await timingSafeStringEqual("s3cr3t!", "s3cr3t!")).toBe(true);
    expect(await timingSafeStringEqual("s3cr3t!", "wrong")).toBe(false);

    const token = await createSessionToken("super-secret-signing-key");
    expect(await verifySessionToken(token, "super-secret-signing-key")).toBe(true);
    expect(await verifySessionToken(`${token}tampered`, "super-secret-signing-key")).toBe(false);
    expect(await verifySessionToken(token, "other-key")).toBe(false);

    const okReq = new Request("https://site.example/api/admin/pages", {
      method: "POST",
      headers: { Origin: "https://site.example" },
    });
    const badReq = new Request("https://site.example/api/admin/pages", {
      method: "POST",
      headers: { Origin: "https://evil.example" },
    });
    expect(verifyCsrfOrigin(okReq)).toBe(true);
    expect(verifyCsrfOrigin(badReq)).toBe(false);
    expect(validateVerificationPath("/BingSiteAuth.xml")).toBe(true);
    expect(validateVerificationPath("/admin")).toBe(false);
  });

  it("evaluates dynamic Edge Access Control rules in priority order", () => {
    const rules: AccessRule[] = [
      {
        id: "r2",
        name: "Block Country",
        enabled: true,
        matchTarget: "country",
        matchMode: "equals",
        pattern: "XX",
        action: "status_403",
        actionValue: "",
        priority: 20,
        updatedAt: "",
      },
      {
        id: "r1",
        name: "Block Scraper UA",
        enabled: true,
        matchTarget: "user_agent",
        matchMode: "regex",
        pattern: "BadScraper|EvilBot",
        action: "custom_404",
        actionValue: "",
        priority: 10,
        updatedAt: "",
      },
    ];

    const matched = evaluateAccessRules(rules, {
      userAgent: "Mozilla/5.0 EvilBot/1.0",
      clientHints: "",
      country: "XX",
      asn: "12345",
    });
    expect(matched?.id).toBe("r1");
    expect(matched?.action).toBe("custom_404");

    const clean = evaluateAccessRules(rules, {
      userAgent: "Mozilla/5.0 Chrome/130",
      clientHints: "",
      country: "US",
      asn: "13335",
    });
    expect(clean).toBeNull();
  });
});

describe("SEO Suite & Open-Source Isolation Compliance Audit", () => {
  it("generates compliant sitemap.xml, sitemap-index.xml, robots.txt, rss.xml, and dynamic SVG OG card", () => {
    const pages: PageRecord[] = [
      {
        id: "p1",
        slug: "home",
        pageType: "home",
        title: "Home",
        excerpt: "Welcome",
        coverUrl: "",
        blocks: [],
        seoTitle: "",
        seoDescription: "",
        ogImage: "",
        noindex: false,
        status: "published",
        sortOrder: 0,
        publishedAt: "2026-12-07T00:00:00Z",
        updatedAt: "2026-12-07T00:00:00Z",
      },
      {
        id: "p2",
        slug: "draft-post",
        pageType: "post",
        title: "Draft",
        excerpt: "",
        coverUrl: "",
        blocks: [],
        seoTitle: "",
        seoDescription: "",
        ogImage: "",
        noindex: false,
        status: "draft",
        sortOrder: 1,
        publishedAt: null,
        updatedAt: "2026-12-07T00:00:00Z",
      },
      {
        id: "p3",
        slug: "error-404",
        pageType: "error_404",
        title: "404",
        excerpt: "",
        coverUrl: "",
        blocks: [],
        seoTitle: "",
        seoDescription: "",
        ogImage: "",
        noindex: true,
        status: "published",
        sortOrder: 99,
        publishedAt: null,
        updatedAt: "2026-12-07T00:00:00Z",
      },
    ];

    const entries = collectSitemapEntries("https://demo.example", pages, []);
    expect(entries).toHaveLength(1);
    expect(entries[0]?.loc).toBe("https://demo.example/");

    const sitemapXml = renderSitemapXml(entries);
    expect(sitemapXml).toContain("<loc>https://demo.example/</loc>");
    expect(sitemapXml).not.toContain("draft-post");
    expect(sitemapXml).not.toContain("error-404");

    expect(shouldUseSitemapIndex(1001)).toBe(true);
    const indexXml = renderSitemapIndexXml("https://demo.example", 2500);
    expect(indexXml).toContain("sitemap-3.xml");

    const robotsInit = renderRobotsTxt("https://demo.example", true);
    expect(robotsInit).toContain("Disallow: /admin");
    expect(robotsInit).toContain("Sitemap: https://demo.example/sitemap.xml");
    expect(renderRobotsTxt("https://demo.example", false)).toContain("Disallow: /");

    const rss = renderRssXml("https://demo.example", DEFAULT_SITE_SETTINGS, pages);
    expect(rss).toContain("<rss version=\"2.0\"");
    expect(rss).toContain("<title>Home</title>");

    const ogSvg = renderDynamicOgSvg({
      title: "Tonalis Press",
      subtitle: "Material Design 3 Expressive",
      siteName: "Tonalis Press",
      settings: DEFAULT_SITE_SETTINGS,
    });
    expect(ogSvg).toContain("<svg");
    expect(ogSvg).toContain("width=\"1200\" height=\"630\"");
  });

  it("enforces zero hardcoded #hex colors, zero dense/masonry, and Safari 26 wallpaper compliance in CSS", () => {
    const collectCssFiles = (dir: string): string[] => {
      const out: string[] = [];
      for (const entry of readdirSync(dir, { withFileTypes: true })) {
        const full = join(dir, entry.name);
        if (entry.isDirectory()) {
          out.push(...collectCssFiles(full));
        } else if (entry.isFile() && entry.name.endsWith(".css")) {
          out.push(full);
        }
      }
      return out;
    };
    const allCssFiles = collectCssFiles(resolve(process.cwd(), "src"));
    expect(allCssFiles.length).toBeGreaterThanOrEqual(15);
    for (const fullPath of allCssFiles) {
      const rel = relative(process.cwd(), fullPath);
      const content = readFileSync(fullPath, "utf8");
      // Strip CSS comments before checking
      const noComments = content.replace(/\/\*[\s\S]*?\*\//g, "");
      expect(noComments, `${rel} must contain zero hardcoded #hex colors`).not.toMatch(/#[0-9a-fA-F]{3,8}\b/);
      expect(noComments, `${rel} must not use grid-auto-flow: dense`).not.toMatch(/grid-auto-flow\s*:\s*dense/i);
      expect(noComments, `${rel} must not use column-count masonry`).not.toMatch(/column-count\s*:/i);
    }

    const layoutCss = readFileSync(resolve(process.cwd(), "src/styles/layout.css"), "utf8");
    expect(layoutCss).toContain("height: calc(100lvh + 180px)");
    expect(layoutCss).toContain("top: -60px");
    expect(layoutCss).toContain("bottom: auto");

    const wranglerConfig = readFileSync(resolve(process.cwd(), "wrangler.jsonc"), "utf8");
    expect(wranglerConfig).toContain('"name": "tonalis-press"');
    // Allow real deployed D1 UUIDs locally; enforce placeholder strictly in CI / template checks
    expect(wranglerConfig).toMatch(
      /"database_id"\s*:\s*"[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}"/i,
    );
    if (process.env.CI === "true" || process.env.STRICT_TEMPLATE_CHECK === "true") {
      expect(wranglerConfig).toContain("00000000-0000-0000-0000-000000000000");
    }

    // Critical ripple layout safeguard:
    // `.tp-btn > *` MUST exclude `.tp-ripple-wave`, otherwise ripple spans flip to
    // `position: relative` and inflate buttons on click/tap!
    const containersCss = readFileSync(resolve(process.cwd(), "src/styles/containers.css"), "utf8");
    expect(containersCss).not.toMatch(/\.tp-btn\s*>\s*\*\s*\{/);
    expect(containersCss).toContain(".tp-btn > :not(.tp-ripple-wave)");
    expect(containersCss).toContain(".tp-ripple-host > .tp-ripple-wave");

    // Keep pinch zoom available; prevent automatic iOS zoom with >= 16px inputs.
    const adminHtml = readFileSync(resolve(process.cwd(), "admin.html"), "utf8");
    expect(adminHtml).toContain("width=device-width, initial-scale=1, viewport-fit=cover");
    expect(adminHtml).not.toContain("user-scalable=no");
    expect(adminHtml).not.toContain("maximum-scale=1");
    const adminCss = readFileSync(resolve(process.cwd(), "src/admin/admin.css"), "utf8");
    expect(adminCss).toMatch(/\.adm-input,[\s\S]*?font-size:\s*16px/);

    // iOS Safari native switch haptics must NOT clip switch to 1x1 via tp-sr-only
    const hapticsTs = readFileSync(resolve(process.cwd(), "src/client/engine/haptics.ts"), "utf8");
    expect(hapticsTs).toContain("tp-ios-haptic-host");
    expect(hapticsTs).not.toContain("tp-sr-only");

    // Wallpaper SSR rendering (both static_url and random_api):
    // MUST NOT emit crossorigin="anonymous" (which breaks non-CORS hosts) and MUST use /api/wallpaper
    const staticHtml = renderSsrDocument({
      settings: {
        ...DEFAULT_SITE_SETTINGS,
        theme: {
          ...DEFAULT_SITE_SETTINGS.theme,
          wallpaperMode: "static_url",
          wallpaperUrl: "https://images.example.com/wall.jpg",
        },
      },
      requestUrl: "https://demo.example/",
      currentPath: "/",
      cspNonce: "nonce123",
    });
    expect(staticHtml).toContain("width=device-width, initial-scale=1, viewport-fit=cover");
    expect(staticHtml).not.toContain("user-scalable=no");
    expect(staticHtml).not.toContain("maximum-scale=1");
    expect(staticHtml).toContain('data-wallpaper-active="true"');
    expect(staticHtml).toContain('src="/api/wallpaper?v=');
    expect(staticHtml).toContain('data-direct-src="https://images.example.com/wall.jpg"');
    expect(staticHtml).toContain('fetchpriority="high"');
    expect(staticHtml).toContain(",22000);");
    expect(staticHtml).not.toContain('crossorigin="anonymous"');

    const randomHtml = renderSsrDocument({
      settings: {
        ...DEFAULT_SITE_SETTINGS,
        theme: {
          ...DEFAULT_SITE_SETTINGS.theme,
          wallpaperMode: "random_api",
          wallpaperUrl: "https://api.example.com/random-wallpaper",
        },
      },
      requestUrl: "https://demo.example/",
      currentPath: "/",
      cspNonce: "nonce123",
    });
    expect(randomHtml).toContain('data-wallpaper-active="true"');
    expect(randomHtml).toContain('data-wallpaper-mode="random_api"');
    expect(randomHtml).toContain('data-proxy-src="/api/wallpaper"');
    expect(randomHtml).toContain('fetchpriority="high"');
    expect(randomHtml).not.toContain('crossorigin="anonymous"');

    // Sidebars, Header/Footer Designer, Wallpaper Opacity, Safari-safe CSS polygon Logo & Zero-Stretch Mat
    const layoutHtml = renderSsrDocument({
      settings: {
        ...DEFAULT_SITE_SETTINGS,
        siteName: "Nova Studio",
        siteTagline: "Custom Expressive Portal",
        logoUrl: "https://cdn.example.com/logo.png",
        theme: {
          ...DEFAULT_SITE_SETTINGS.theme,
          wallpaperOpacity: 0.72,
          glassBlurPx: 20,
        },
        layout: {
          ...DEFAULT_SITE_SETTINGS.layout,
          contentMaxWidth: 820,
          header: {
            ...DEFAULT_SITE_SETTINGS.layout.header,
            style: "contained",
            showTagline: true,
            ctaLabel: "立即联系",
            ctaHref: "/contact",
          },
          footer: {
            ...DEFAULT_SITE_SETTINGS.layout.footer,
            style: "editorial",
            copyrightText: "© 2026 Nova Studio",
            extraNote: "All rights reserved",
            showBackToTop: true,
            columns: [{ id: "c1", title: "文档", links: [{ label: "首页", href: "/" }] }],
          },
          leftSidebar: {
            ...DEFAULT_SITE_SETTINGS.layout.leftSidebar,
            enabled: true,
            mobileMode: "collapse",
          },
          rightSidebar: {
            ...DEFAULT_SITE_SETTINGS.layout.rightSidebar,
            enabled: true,
            mobileMode: "below",
          },
        },
      },
      requestUrl: "https://demo.example/",
      currentPath: "/",
      cspNonce: "nonce456",
    });
    expect(layoutHtml).toContain("Nova Studio");
    expect(layoutHtml).toContain("Custom Expressive Portal");
    expect(layoutHtml).toContain("clip-path:polygon(");
    expect(layoutHtml).toContain("--tp-wallpaper-opacity:0.720");
    expect(layoutHtml).toContain("--tp-glass-blur:20px");
    expect(layoutHtml).toContain('data-has-left="true"');
    expect(layoutHtml).toContain('data-has-right="true"');
    expect(layoutHtml).toContain("tp-sidebar--mobile-collapse");
    expect(layoutHtml).toContain("tp-sidebar--mobile-below");
    expect(layoutHtml).toContain("tp-topbar--contained");
    expect(layoutHtml).toContain("© 2026 Nova Studio");
    expect(layoutHtml).toContain("data-back-to-top");

    // Critical Cloudflare One-Click Deploy safeguard:
    // .dev.vars.example MUST NOT pre-fill any value for ADMIN_PASSWORD or SESSION_SECRET!
    const devVarsExample = readFileSync(resolve(process.cwd(), ".dev.vars.example"), "utf8");
    for (const rawLine of devVarsExample.split(/\r?\n/)) {
      const line = rawLine.trim();
      if (!line || line.startsWith("#")) continue;
      const [key, value = ""] = line.split("=");
      if (key === "ADMIN_PASSWORD" || key === "SESSION_SECRET") {
        expect(value.trim()).toBe("");
      }
    }

    // Runtime weak/placeholder secret rejection
    expect(isWeakOrPlaceholderSecret("")).toBe(true);
    expect(isWeakOrPlaceholderSecret("short")).toBe(true);
    expect(isWeakOrPlaceholderSecret("change-me-in-dev")).toBe(true);
    expect(isWeakOrPlaceholderSecret("replace-with-random-64-char-hex-string")).toBe(true);
    expect(isWeakOrPlaceholderSecret("password123")).toBe(true);
    expect(isWeakOrPlaceholderSecret("MyStrongUniqueProdPass#2026")).toBe(false);

    // 12 Expressive shapes, perceptual HCT interpolation & Spring2D check
    expect(EXPRESSIVE_SHAPES.length).toBe(12);
    const midHex = interpolateHexColor("#2e6b52", "#9a4528", 0.5);
    expect(midHex).toMatch(/^#[0-9a-f]{6}$/i);

    const s2d = new Spring2D({ initialX: 0, initialY: 0, config: SPRING_PRESETS.spatialDefault });
    s2d.x.target = 50;
    s2d.y.target = -30;
    for (let i = 0; i < 90; i++) {
      s2d.x.step(1 / 60);
      s2d.y.step(1 / 60);
    }
    expect(Math.round(s2d.x.position)).toBe(50);
    expect(Math.round(s2d.y.position)).toBe(-30);
  });

  it("supports TOC auto-fusion into rightSidebar, layoutOverride, posts_feed, two_column, density, and system fontMode", () => {
    const sampleArticle: PageRecord = {
      id: "art-1",
      slug: "deep-dive",
      pageType: "post",
      title: "Architecture Deep Dive",
      excerpt: "Notes on layout and motion",
      coverUrl: "",
      blocks: [
        {
          id: "md1",
          type: "markdown",
          visible: true,
          showToc: true,
          content: "## Section One\n\nBody text.\n\n## Section Two\n\nMore text.",
        },
        {
          id: "pf1",
          type: "posts_feed",
          visible: true,
          filterType: "all",
          limit: 4,
          columnsDesktop: 2,
          showFilterChips: true,
          showExcerpt: true,
          showDate: true,
        },
        {
          id: "tc1",
          type: "two_column",
          visible: true,
          ratio: "2:1",
          left: { title: "Left Slot", body: "Left **markdown**", tone: "primary" },
          right: { title: "Right Slot", body: "Right text", tone: "secondary" },
        },
      ],
      seoTitle: "",
      seoDescription: "",
      ogImage: "",
      noindex: false,
      status: "published",
      sortOrder: 0,
      publishedAt: "2026-12-07T00:00:00Z",
      updatedAt: "2026-12-07T00:00:00Z",
      layoutOverride: "right_only",
    };

    const fusedHtml = renderSsrDocument({
      settings: {
        ...DEFAULT_SITE_SETTINGS,
        theme: {
          ...DEFAULT_SITE_SETTINGS.theme,
          density: "compact",
          fontMode: "system",
        },
        layout: {
          ...DEFAULT_SITE_SETTINGS.layout,
          leftSidebar: { ...DEFAULT_SITE_SETTINGS.layout.leftSidebar, enabled: true },
          rightSidebar: { ...DEFAULT_SITE_SETTINGS.layout.rightSidebar, enabled: true },
        },
      },
      requestUrl: "https://demo.example/deep-dive",
      currentPath: "/deep-dive",
      cspNonce: "nonce789",
      page: sampleArticle,
      publishedPages: [sampleArticle],
    });

    // Right sidebar auto-fuses TOC & suppresses duplicate inner .tp-toc-aside
    expect(fusedHtml).toContain('data-has-left="false"');
    expect(fusedHtml).toContain('data-has-right="true"');
    expect(fusedHtml).toContain("tp-widget-card--toc");
    expect(fusedHtml).not.toContain('class="tp-toc-aside"');
    expect(fusedHtml).toContain('data-density="compact"');
    expect(fusedHtml).not.toContain("fonts.googleapis.com");
    expect(fusedHtml).toContain("tp-posts-feed");
    expect(fusedHtml).toContain("tp-two-col--2-1");
    expect(fusedHtml).toContain('id="tp-search-modal"');
    expect(fusedHtml).toContain('id="tp-fab-top"');
    expect(fusedHtml).toContain('id="tp-page-preloader"');
    expect(fusedHtml).toContain('id="tp-preloader-aperture-mask"');
    expect(fusedHtml).toContain('id="tp-preloader-ring-mask"');
    expect(fusedHtml).toContain('maskUnits="userSpaceOnUse"');
    expect(fusedHtml).toContain("data-preloader-cutout");
    expect(fusedHtml).toContain("data-preloader-shell-main");
    expect(fusedHtml).toContain("data-preloader-rim");
    expect(fusedHtml).toContain("data-preloader-container");
    expect(fusedHtml).toContain('data-expressive-loader');
    expect(fusedHtml).toContain("<noscript><style>#tp-page-preloader{display:none!important}");
    expect(fusedHtml).toContain('r.dataset.pageReady="false"');

    // Page-level no_sidebar override disables both sidebars and restores inline TOC
    const noSidebarHtml = renderSsrDocument({
      settings: {
        ...DEFAULT_SITE_SETTINGS,
        theme: { ...DEFAULT_SITE_SETTINGS.theme, fontMode: "google" },
        layout: {
          ...DEFAULT_SITE_SETTINGS.layout,
          leftSidebar: { ...DEFAULT_SITE_SETTINGS.layout.leftSidebar, enabled: true },
          rightSidebar: { ...DEFAULT_SITE_SETTINGS.layout.rightSidebar, enabled: true },
        },
      },
      requestUrl: "https://demo.example/deep-dive",
      currentPath: "/deep-dive",
      cspNonce: "nonce790",
      page: { ...sampleArticle, layoutOverride: "no_sidebar" },
    });
    expect(noSidebarHtml).toContain('data-has-left="false"');
    expect(noSidebarHtml).toContain('data-has-right="false"');
    expect(noSidebarHtml).toContain('class="tp-toc-aside"');
    expect(noSidebarHtml).toContain("fonts.googleapis.com");
  });

  it("extracts true dominant wallpaper hue across the full 360° wheel and preserves primary hue in 2025 Expressive scheme", () => {
    const cases: Array<{ name: string; rgb: [number, number, number]; accentRgb: [number, number, number] }> = [
      { name: "crimson-red", rgb: [216, 54, 72], accentRgb: [230, 225, 60] },
      { name: "sakura-pink", rgb: [240, 146, 178], accentRgb: [80, 210, 120] },
      { name: "sunset-orange", rgb: [235, 114, 48], accentRgb: [140, 80, 240] },
      { name: "ocean-cyan", rgb: [24, 168, 198], accentRgb: [235, 210, 50] },
      { name: "cobalt-blue", rgb: [42, 108, 226], accentRgb: [245, 220, 45] },
      { name: "forest-emerald", rgb: [34, 158, 104], accentRgb: [220, 60, 220] },
    ];

    for (const tc of cases) {
      // Build 32x32 synthetic wallpaper: 60% dominant wallpaper theme, 32% neutral off-white/slate backdrop, 8% tiny bright outlier accent
      const w = 32;
      const h = 32;
      const rgba = new Uint8ClampedArray(w * h * 4);
      for (let i = 0; i < w * h; i++) {
        const off = i * 4;
        if (i < w * h * 0.6) {
          rgba[off] = tc.rgb[0];
          rgba[off + 1] = tc.rgb[1];
          rgba[off + 2] = tc.rgb[2];
        } else if (i < w * h * 0.92) {
          rgba[off] = 242;
          rgba[off + 1] = 244;
          rgba[off + 2] = 248;
        } else {
          rgba[off] = tc.accentRgb[0];
          rgba[off + 1] = tc.accentRgb[1];
          rgba[off + 2] = tc.accentRgb[2];
        }
        rgba[off + 3] = 255;
      }

      const [seed] = extractCandidateSeedsFromRgba(rgba, 4, "#4f639a", w, h);
      expect(seed).toBeTruthy();

      const expectedHue = Hct.fromInt(
        ((255 << 24) | (tc.rgb[0] << 16) | (tc.rgb[1] << 8) | tc.rgb[2]) >>> 0,
      ).hue;
      const seedHue = Hct.fromInt(argbFromHex(seed!)).hue;
      const seedDiff = Math.min(Math.abs(expectedHue - seedHue), 360 - Math.abs(expectedHue - seedHue));
      expect(seedDiff, `${tc.name} extracted seed hue should match wallpaper`).toBeLessThan(18);

      // Verify 2025 SchemeExpressive keeps primary locked to the true wallpaper hue (0° hijack!)
      const tokens = generateMd3Tokens(seed!, "expressive", false, 0);
      const primaryHue = Hct.fromInt(argbFromHex(tokens["--md-sys-color-primary"]!)).hue;
      const primaryDiff = Math.min(Math.abs(expectedHue - primaryHue), 360 - Math.abs(expectedHue - primaryHue));
      expect(primaryDiff, `${tc.name} expressive primary hue must stay faithful to wallpaper`).toBeLessThan(18);
    }
  });

  it("renders WCAG AA skip-link, search combobox metadata, and hides zero-count taxonomy noise in stats widget", () => {
    const htmlNoTax = renderSsrDocument({
      settings: {
        ...DEFAULT_SITE_SETTINGS,
        layout: {
          ...DEFAULT_SITE_SETTINGS.layout,
          rightSidebar: {
            ...DEFAULT_SITE_SETTINGS.layout.rightSidebar,
            enabled: true,
            widgets: [
              { id: "stats-1", type: "stats", title: "站点概况", visible: true },
            ],
          },
        },
      },
      requestUrl: "https://demo.example/",
      currentPath: "/",
      cspNonce: "nonce-a11y",
      taxonomies: [],
      statsSummary: { totalViews7d: 42, totalViews30d: 128, daily: [], topPaths: [] },
    });

    expect(htmlNoTax).toContain('class="tp-skip-link" href="#tp-main-content"');
    expect(htmlNoTax).toContain('<main id="tp-main-content" class="tp-main tp-main-column" tabindex="-1">');
    expect(htmlNoTax).toContain('role="combobox"');
    expect(htmlNoTax).toContain('id="tp-search-count"');
    expect(htmlNoTax).not.toContain("分类标签");

    const htmlWithTax = renderSsrDocument({
      settings: {
        ...DEFAULT_SITE_SETTINGS,
        layout: {
          ...DEFAULT_SITE_SETTINGS.layout,
          rightSidebar: {
            ...DEFAULT_SITE_SETTINGS.layout.rightSidebar,
            enabled: true,
            widgets: [
              { id: "stats-1", type: "stats", title: "站点概况", visible: true },
            ],
          },
        },
      },
      requestUrl: "https://demo.example/",
      currentPath: "/",
      cspNonce: "nonce-a11y-2",
      taxonomies: [
        {
          id: "t1",
          slug: "md3",
          name: "MD3",
          description: "",
        },
      ],
      statsSummary: { totalViews7d: 42, totalViews30d: 128, daily: [], topPaths: [] },
    });
    expect(htmlWithTax).toContain("分类标签");
  });

  it("audits alpha-composited WCAG 2.2 contrast (text 4.5:1 & non-text 3.0:1) and renders the component acceptance workbench", () => {
    const lightTokens = generateMd3Tokens("#4f639a", "expressive", false, 0);
    const darkTokens = generateMd3Tokens("#4f639a", "expressive", true, 0);

    // Alpha compositing produces distinct surface between opaque surface and dark backdrop
    const surface = lightTokens["--md-sys-color-surface-container-low"]!;
    const comp = compositeHexOverBackdrop(surface, 0.85, "#111622");
    expect(comp).toMatch(/^#[0-9a-f]{6}$/);
    expect(comp).not.toBe(surface);

    // Opacity solver finds valid alpha ensuring >= 4.5:1 contrast over opposite-polarity wallpaper
    const solved = solveMinimumSurfaceOpacity(
      lightTokens["--md-sys-color-on-surface"]!,
      surface,
      "#111622",
      4.5,
      0.65,
      0.98,
    );
    expect(solved).toBeGreaterThanOrEqual(0.65);
    expect(solved).toBeLessThanOrEqual(0.98);
    expect(
      contrastRatioHex(
        lightTokens["--md-sys-color-on-surface"]!,
        compositeHexOverBackdrop(surface, solved, "#111622"),
      ),
    ).toBeGreaterThanOrEqual(4.5);

    // Full 8-check audit differentiates normal_text (4.5) and non_text (3.0)
    const audit = evaluateThemeContrastAudit(darkTokens, {
      surfaceOpacity: 0.94,
      backdropHex: "#edf2f9",
      wallpaperBrightness: 0.68,
    });
    expect(audit.items.length).toBe(8);
    expect(audit.items.some((i) => i.id === "variant" && i.threshold === 4.5)).toBe(true);
    expect(audit.items.some((i) => i.id === "outline_ui" && i.threshold === 3.0)).toBe(true);
    expect(audit.items.some((i) => i.id === "focus_ring" && i.threshold === 3.0)).toBe(true);

    // Component museum workbench exposes live state switcher & 5-tone matrix
    const labHtml = renderDesignPreviewLabHtml();
    expect(labHtml).toContain("data-design-workbench");
    expect(labHtml).toContain('data-wb-state-btn="hover"');
    expect(labHtml).toContain('data-wb-state-btn="focus"');
    expect(labHtml).toContain('data-wb-state-btn="pressed"');
    expect(labHtml).toContain('data-wb-state-btn="disabled"');
    expect(labHtml).toContain('data-wb-panel="tones"');
  });

  it("deduplicates SSR preloader SVG paths, drops unused clipPath defs, supports materials on core blocks, and enforces uniform 1.9 icon strokes", () => {
    const ssrHtml = renderSsrDocument({
      settings: DEFAULT_SITE_SETTINGS,
      requestUrl: "https://demo.example/",
      currentPath: "/",
      cspNonce: "nonce-opt",
    });
    expect(ssrHtml).not.toContain('id="tp-clip-');
    expect(ssrHtml).toContain('id="tp-pl-inner-shape"');
    expect(ssrHtml).toContain('href="#tp-pl-inner-shape"');

    // All core blocks honor configured material classes via resolveMaterialClass
    const coreMatHtml = renderPageBlocks([
      {
        id: "hero-mat",
        type: "hero",
        visible: true,
        material: "glass",
        avatarShape: "pill",
        tone: "primary",
        eyebrow: "Test",
        title: "Glass Hero",
        subtitle: "Subtitle",
        actions: [{ label: "Go", href: "/" }],
      },
      {
        id: "md-mat",
        type: "markdown",
        visible: true,
        material: "raised",
        showToc: false,
        content: "Hello raised world",
      },
      {
        id: "split-mat",
        type: "split_feature",
        visible: true,
        material: "tonal",
        eyebrow: "Split",
        title: "Tonal Split",
        description: "Body",
        bullets: [],
        mediaUrl: "",
        mediaAlt: "",
        mediaShape: "pill",
        mediaPosition: "left",
        tone: "surface",
      },
    ]);
    expect(coreMatHtml).toContain("tp-mat--glass");
    expect(coreMatHtml).toContain("tp-mat--raised");
    expect(coreMatHtml).toContain("tp-mat--tonal");

    // Uniform 1.9 optical stroke across all standard registry icons + safe unknown fallback
    expect(ICON_LIST.length).toBeGreaterThanOrEqual(160);
    for (const def of ICON_LIST) {
      const markup = def.svg;
      if (markup.includes("stroke-width=")) {
        const widths = [...markup.matchAll(/stroke-width="([^"]+)"/g)].map((m) => m[1]);
        expect(widths.every((w) => w === "1.9"), `icon ${def.name} stroke-width must be 1.9`).toBe(true);
      }
      if (markup.includes("stroke=")) {
        expect(markup, `icon ${def.name} stroked elements must specify fill="none"`).toContain('fill="none"');
      }
    }
    expect(isStandardIconName("sparkles")).toBe(true);
    expect(isStandardIconName("menu_morph")).toBe(false);
    expect(getIconInnerMarkup("definitely_missing_icon_xyz" as never)).toBe(getIconInnerMarkup("info"));
  });
});
