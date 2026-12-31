/**
 * Tonalis Press — Cloudflare Cache API Manager
 * Caches Edge SSR public HTML, sitemap.xml, robots.txt, rss.xml, and dynamic OG SVGs,
 * and performs targeted synchronous/background invalidation when content or settings change.
 */

export const PUBLIC_ASSET_VERSION = "20261231-m3e7";

function getDefaultCache(): Cache | null {
  try {
    const c = (caches as unknown as { default?: Cache }).default;
    return c ?? null;
  } catch {
    return null;
  }
}

export function buildCacheKey(origin: string, pathname: string): Request {
  const normalized = pathname.startsWith("/") ? pathname : `/${pathname}`;
  const sep = normalized.includes("?") ? "&" : "?";
  return new Request(`${origin}${normalized}${sep}_cv=${PUBLIC_ASSET_VERSION}`, { method: "GET" });
}

export async function readEdgeCache(origin: string, pathname: string): Promise<Response | null> {
  const cache = getDefaultCache();
  if (!cache) return null;
  try {
    const match = await cache.match(buildCacheKey(origin, pathname));
    return match ?? null;
  } catch {
    return null;
  }
}

export async function writeEdgeCache(
  origin: string,
  pathname: string,
  response: Response,
  ttlSeconds = 300,
): Promise<void> {
  const cache = getDefaultCache();
  if (!cache) return;
  try {
    const cloned = new Response(response.clone().body, response);
    cloned.headers.set("Cache-Control", `public, max-age=0, must-revalidate, s-maxage=${ttlSeconds}`);
    await cache.put(buildCacheKey(origin, pathname), cloned);
  } catch {
    // Ignore cache write errors in local/unbacked environments
  }
}

export async function purgeEdgePaths(origin: string, paths: string[]): Promise<void> {
  const cache = getDefaultCache();
  if (!cache) return;
  const unique = Array.from(new Set(paths.map((p) => (p.startsWith("/") ? p : `/${p}`))));
  await Promise.all(
    unique.map(async (p) => {
      try {
        await cache.delete(buildCacheKey(origin, p));
      } catch {
        // ignore
      }
    }),
  );
}

export async function purgePageRelatedCaches(
  origin: string,
  slugs: string[] = [],
  tagSlugs: string[] = [],
  extraPaths: string[] = [],
): Promise<void> {
  const targets = [
    "/",
    "/sitemap.xml",
    "/sitemap-index.xml",
    "/sitemap-1.xml",
    "/robots.txt",
    "/rss.xml",
    "/favicon.svg",
    "/design-preview",
    "/api/wallpaper",
    ...extraPaths,
  ];

  for (const slug of slugs) {
    if (!slug) continue;
    if (slug === "home") {
      targets.push("/");
      targets.push("/og/home.svg");
    } else if (slug !== "error-404") {
      targets.push(`/${slug}`);
      targets.push(`/og/${slug}.svg`);
    }
  }

  for (const tag of tagSlugs) {
    if (tag) targets.push(`/tags/${tag}`);
  }

  await purgeEdgePaths(origin, targets);
}
