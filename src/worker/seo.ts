/**
 * Tonalis Press — Dynamic SEO Generators & IndexNow Push
 * - /sitemap.xml (switches automatically to sitemap-index.xml above 1000 URLs)
 * - /robots.txt
 * - /rss.xml
 * - Async IndexNow notification via ctx.waitUntil()
 */
import type { PageRecord, SiteSettings, Taxonomy } from "../shared/types";
import { escapeXml, validateExternalHttpsUrl } from "../shared/validation";

const SITEMAP_PAGE_SIZE = 1000;

export function resolveSiteOrigin(settings: SiteSettings, requestUrl: string): string {
  const configured = settings.siteUrl.trim().replace(/\/+$/, "");
  if (configured) {
    const check = validateExternalHttpsUrl(configured);
    if (check.valid && check.url) {
      return check.url.origin;
    }
  }
  return new URL(requestUrl).origin;
}

export interface SitemapEntry {
  loc: string;
  lastmod: string;
  priority: string;
}

export function collectSitemapEntries(
  origin: string,
  pages: readonly PageRecord[],
  taxonomies: readonly Taxonomy[],
): SitemapEntry[] {
  const entries: SitemapEntry[] = [];

  for (const page of pages) {
    if (page.status !== "published" || page.noindex || page.pageType === "error_404") {
      continue;
    }
    const loc = page.pageType === "home" || page.slug === "home" ? `${origin}/` : `${origin}/${page.slug}`;
    entries.push({
      loc,
      lastmod: new Date(page.updatedAt || Date.now()).toISOString(),
      priority: page.pageType === "home" ? "1.0" : page.pageType === "post" ? "0.8" : "0.7",
    });
  }

  for (const tax of taxonomies) {
    if ((tax.pageCount ?? 0) > 0) {
      entries.push({
        loc: `${origin}/tags/${tax.slug}`,
        lastmod: new Date().toISOString(),
        priority: "0.6",
      });
    }
  }

  return entries;
}

export function renderSitemapXml(entries: readonly SitemapEntry[]): string {
  const body = entries
    .map(
      (e) =>
        `  <url>\n    <loc>${escapeXml(e.loc)}</loc>\n    <lastmod>${escapeXml(e.lastmod)}</lastmod>\n    <priority>${e.priority}</priority>\n  </url>`,
    )
    .join("\n");

  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${body}\n</urlset>`;
}

export function renderSitemapIndexXml(origin: string, totalEntries: number): string {
  const pages = Math.max(1, Math.ceil(totalEntries / SITEMAP_PAGE_SIZE));
  const now = new Date().toISOString();
  const items: string[] = [];
  for (let i = 1; i <= pages; i++) {
    items.push(
      `  <sitemap>\n    <loc>${escapeXml(`${origin}/sitemap-${i}.xml`)}</loc>\n    <lastmod>${now}</lastmod>\n  </sitemap>`,
    );
  }
  return `<?xml version="1.0" encoding="UTF-8"?>\n<sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${items.join("\n")}\n</sitemapindex>`;
}

export function sliceSitemapPage(entries: readonly SitemapEntry[], pageNum: number): SitemapEntry[] {
  const start = (Math.max(1, pageNum) - 1) * SITEMAP_PAGE_SIZE;
  return entries.slice(start, start + SITEMAP_PAGE_SIZE);
}

export function shouldUseSitemapIndex(totalEntries: number): boolean {
  return totalEntries > SITEMAP_PAGE_SIZE;
}

export function renderRobotsTxt(origin: string, initialized: boolean): string {
  if (!initialized) {
    return `User-agent: *\nDisallow: /\n`;
  }
  return [
    "User-agent: *",
    "Allow: /",
    "Disallow: /admin",
    "Disallow: /admin/",
    "Disallow: /api/",
    "Disallow: /setup",
    "",
    `Sitemap: ${origin}/sitemap.xml`,
    "",
  ].join("\n");
}

export function renderRssXml(
  origin: string,
  settings: SiteSettings,
  pages: readonly PageRecord[],
): string {
  const items = pages
    .filter((p) => p.status === "published" && !p.noindex && p.pageType !== "error_404")
    .slice(0, 50)
    .map((p) => {
      const link = p.pageType === "home" || p.slug === "home" ? `${origin}/` : `${origin}/${p.slug}`;
      const pubDate = new Date(p.publishedAt || p.updatedAt).toUTCString();
      const desc = p.seoDescription || p.excerpt || settings.defaultSeoDescription;
      return [
        "    <item>",
        `      <title>${escapeXml(p.title)}</title>`,
        `      <link>${escapeXml(link)}</link>`,
        `      <guid isPermaLink="true">${escapeXml(link)}</guid>`,
        `      <pubDate>${escapeXml(pubDate)}</pubDate>`,
        `      <description>${escapeXml(desc)}</description>`,
        "    </item>",
      ].join("\n");
    })
    .join("\n");

  return `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">
  <channel>
    <title>${escapeXml(settings.siteName)}</title>
    <link>${escapeXml(`${origin}/`)}</link>
    <description>${escapeXml(settings.defaultSeoDescription || settings.siteTagline)}</description>
    <atom:link href="${escapeXml(`${origin}/rss.xml`)}" rel="self" type="application/rss+xml" />
    <lastBuildDate>${escapeXml(new Date().toUTCString())}</lastBuildDate>
${items}
  </channel>
</rss>`;
}

/**
 * Asynchronously notifies IndexNow (Bing / Yandex) when content is published or updated.
 * Always invoke via ctx.waitUntil() so responses remain instantaneous.
 */
export async function submitIndexNow(
  origin: string,
  indexNowKey: string,
  urls: string[],
): Promise<void> {
  const key = indexNowKey.trim();
  if (!key || urls.length === 0) return;

  const originCheck = validateExternalHttpsUrl(origin);
  if (!originCheck.valid || !originCheck.url) return;

  const host = originCheck.url.host;
  const payload = {
    host,
    key,
    keyLocation: `${originCheck.url.origin}/${key}.txt`,
    urlList: urls.slice(0, 100),
  };

  try {
    await fetch("https://api.indexnow.org/IndexNow", {
      method: "POST",
      headers: { "Content-Type": "application/json; charset=utf-8" },
      body: JSON.stringify(payload),
    });
  } catch (err) {
    console.error(
      JSON.stringify({
        message: "indexnow submission failed",
        error: err instanceof Error ? err.message : String(err),
      }),
    );
  }
}
