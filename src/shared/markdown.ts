/**
 * Safe GFM Markdown renderer with strict XSS allowlist and
 * Tonalis Press "Everything is a Container" auto-containerization:
 * - Images -> Concentric MD3 Media Container + Container Transform Lightbox trigger
 * - Standalone external links -> MD3 Interactive Bookmark / Link Pill Container
 * - Blockquotes -> MD3 Tonal Callout Container (with GFM alert detection)
 * - Code blocks -> Surface-Container-High rounded scrollable card + Copy Pill
 * - Tables -> Rounded horizontally scrollable surface-container-high wrapper
 * - Headings -> Auto-extracted sticky TOC
 */
import { Marked, type Tokens } from "marked";
import { escapeHtml, extractDomain, sanitizeUrl } from "./validation";

export interface TocHeading {
  id: string;
  text: string;
  level: 2 | 3;
}

export interface RenderedMarkdown {
  html: string;
  toc: TocHeading[];
}

function slugifyHeading(text: string, seen: Map<string, number>): string {
  const plain = text
    .replace(/<[^>]*>/g, "")
    .trim()
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s-]/gu, "")
    .replace(/\s+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "");

  const base = plain || "section";
  const count = seen.get(base) ?? 0;
  seen.set(base, count + 1);
  return count === 0 ? base : `${base}-${count + 1}`;
}

/**
 * Lightweight, zero-dependency, XSS-safe syntax tokenizer for code blocks.
 * Escapes HTML first, then wraps safe token classes using CSS MD3 color variables.
 */
export function highlightCodeSafe(code: string, lang: string): string {
  const escaped = escapeHtml(code);
  const normalizedLang = lang.trim().toLowerCase();
  if (!normalizedLang || normalizedLang === "text" || normalizedLang === "plain") {
    return escaped;
  }

  // Single-pass regex so we never re-match inside already-inserted <span> tags
  const tokenRegex =
    /(\/\/[^\n]*|#[^\n]*|\/\*[\s\S]*?\*\/)|(&quot;(?:\\.|[^&])*?&quot;|&#39;(?:\\.|[^&])*?&#39;|`(?:\\.|[^`])*?`)|\b(const|let|var|function|return|async|await|import|export|from|type|interface|class|extends|implements|if|else|for|while|switch|case|default|try|catch|throw|new|true|false|null|undefined|SELECT|FROM|WHERE|INSERT|INTO|VALUES|UPDATE|SET|DELETE|CREATE|TABLE|INDEX|ORDER|BY|LIMIT|AND|OR|NOT|IN|AS|JOIN|ON)\b|\b(\d+(?:\.\d+)?)\b/g;

  return escaped.replace(
    tokenRegex,
    (match, comment: string | undefined, str: string | undefined, kw: string | undefined, num: string | undefined) => {
      if (comment) return `<span class="tp-tok-comment">${comment}</span>`;
      if (str) return `<span class="tp-tok-string">${str}</span>`;
      if (kw) return `<span class="tp-tok-keyword">${kw}</span>`;
      if (num) return `<span class="tp-tok-number">${num}</span>`;
      return match;
    },
  );
}

/**
 * Final defense-in-depth HTML allowlist sanitizer:
 * strips <script>, <iframe>, <object>, <embed>, <style>, event handlers (on*=),
 * and javascript:/vbscript:/data: URIs even if malformed markdown tried to inject them.
 */
export function sanitizeRenderedHtml(html: string): string {
  return html
    .replace(/<\s*(script|iframe|object|embed|style|form|meta|link|base)\b[^>]*>[\s\S]*?<\s*\/\s*\1\s*>/gi, "")
    .replace(/<\s*(script|iframe|object|embed|style|form|meta|link|base)\b[^>]*\/?>/gi, "")
    .replace(/\s+on[a-z]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, "")
    .replace(/(href|src)\s*=\s*"(\s*(?:javascript|vbscript|data):[^"]*)"/gi, '$1=""')
    .replace(/(href|src)\s*=\s*'(\s*(?:javascript|vbscript|data):[^']*)'/gi, "$1=''");
}

export function renderMarkdownContainerized(markdown: string): RenderedMarkdown {
  const toc: TocHeading[] = [];
  const seenHeadingIds = new Map<string, number>();
  let mediaCounter = 0;

  const markedInstance = new Marked({
    gfm: true,
    breaks: false,
  });

  markedInstance.use({
    renderer: {
      // Never render raw arbitrary HTML tags from Markdown source — escape safely!
      html(token: Tokens.HTML | Tokens.Tag): string {
        return escapeHtml(token.text);
      },

      heading(token: Tokens.Heading): string {
        const inner = this.parser.parseInline(token.tokens);
        const depth = Math.min(6, Math.max(1, token.depth));
        const id = slugifyHeading(token.text, seenHeadingIds);
        if (depth === 2 || depth === 3) {
          toc.push({
            id,
            text: token.text.replace(/[*_`~[\]]/g, "").trim(),
            level: depth,
          });
        }
        return `<h${depth} id="${escapeHtml(id)}" class="tp-md-h${depth}"><a class="tp-heading-anchor" href="#${escapeHtml(id)}" aria-label="Link to section">#</a>${inner}</h${depth}>\n`;
      },

      paragraph(token: Tokens.Paragraph): string {
        const tokens = token.tokens ?? [];

        // 1. Standalone image -> Concentric MD3 Media Container (not wrapped in <p>)
        if (tokens.length === 1 && tokens[0]?.type === "image") {
          const img = tokens[0] as Tokens.Image;
          return renderAutoMediaFigure(img.href, img.text, img.title ?? "", ++mediaCounter);
        }

        // 2. Standalone external link -> MD3 Interactive Bookmark / Link Pill Container
        if (tokens.length === 1 && tokens[0]?.type === "link") {
          const link = tokens[0] as Tokens.Link;
          const safeHref = sanitizeUrl(link.href, true);
          if (safeHref && /^https?:\/\//i.test(safeHref)) {
            const domain = extractDomain(safeHref);
            const label = link.text?.trim() || safeHref;
            const titleAttr = link.title ? `<span class="tp-md-link-sub">${escapeHtml(link.title)}</span>` : "";
            return `<div class="tp-md-link-wrap"><a class="tp-md-link-card tp-interactive tp-ripple-host" href="${escapeHtml(safeHref)}" target="_blank" rel="noopener noreferrer"><span class="tp-md-link-icon" aria-hidden="true">↗</span><span class="tp-md-link-body"><span class="tp-md-link-title">${escapeHtml(label)}</span>${titleAttr}</span><span class="tp-chip tp-chip--secondary">${escapeHtml(domain)}</span></a></div>\n`;
          }
        }

        const inner = this.parser.parseInline(tokens);
        return `<p>${inner}</p>\n`;
      },

      image(token: Tokens.Image): string {
        return renderAutoMediaFigure(token.href, token.text, token.title ?? "", ++mediaCounter);
      },

      link(token: Tokens.Link): string {
        const safeHref = sanitizeUrl(token.href, true);
        const inner = this.parser.parseInline(token.tokens);
        if (!safeHref) {
          return `<span>${inner}</span>`;
        }
        const isExternal = /^https?:\/\//i.test(safeHref);
        const relAttr = isExternal ? ' target="_blank" rel="noopener noreferrer"' : "";
        const titleAttr = token.title ? ` title="${escapeHtml(token.title)}"` : "";
        return `<a class="tp-inline-link" href="${escapeHtml(safeHref)}"${titleAttr}${relAttr}>${inner}</a>`;
      },

      blockquote(token: Tokens.Blockquote): string {
        const body = this.parser.parse(token.tokens);
        let variant = "note";
        let label = "提示";
        let cleanedBody = body;

        const alertMatch = /^\s*<p>\[!(NOTE|TIP|IMPORTANT|WARNING|CAUTION)\]\s*/i.exec(body);
        if (alertMatch && alertMatch[1]) {
          const kind = alertMatch[1].toUpperCase();
          const map: Record<string, { variant: string; label: string }> = {
            NOTE: { variant: "note", label: "说明" },
            TIP: { variant: "tip", label: "技巧" },
            IMPORTANT: { variant: "important", label: "重要" },
            WARNING: { variant: "warning", label: "注意" },
            CAUTION: { variant: "caution", label: "警示" },
          };
          const chosen = map[kind];
          if (chosen) {
            variant = chosen.variant;
            label = chosen.label;
          }
          cleanedBody = body.replace(alertMatch[0], "<p>");
        }

        return `<aside class="tp-md-callout tp-md-callout--${variant}" role="note"><div class="tp-md-callout-head"><span class="tp-md-callout-dot" aria-hidden="true"></span><span class="tp-md-callout-label">${label}</span></div><div class="tp-md-callout-body">${cleanedBody}</div></aside>\n`;
      },

      code(token: Tokens.Code): string {
        const lang = (token.lang ?? "text").trim().split(/\s+/)[0] || "text";
        const highlighted = highlightCodeSafe(token.text, lang);
        return [
          `<div class="tp-code-container">`,
          `<div class="tp-code-header">`,
          `<span class="tp-chip tp-chip--secondary tp-mono">${escapeHtml(lang)}</span>`,
          `<button type="button" class="tp-btn tp-btn--tonal tp-btn--sm tp-ripple-host" data-copy-code="${escapeHtml(token.text)}">复制代码</button>`,
          `</div>`,
          `<div class="tp-code-scroll"><pre class="tp-code-pre"><code class="tp-mono">${highlighted}</code></pre></div>`,
          `</div>\n`,
        ].join("");
      },

      codespan(token: Tokens.Codespan): string {
        return `<code class="tp-inline-code tp-mono">${escapeHtml(token.text)}</code>`;
      },

      table(token: Tokens.Table): string {
        const headerCells = token.header
          .map((cell, idx) => {
            const align = token.align[idx];
            const style = align ? ` style="text-align:${align}"` : "";
            return `<th${style}>${this.parser.parseInline(cell.tokens)}</th>`;
          })
          .join("");

        const rows = token.rows
          .map((row) => {
            const tds = row
              .map((cell, idx) => {
                const align = token.align[idx];
                const style = align ? ` style="text-align:${align}"` : "";
                return `<td${style}>${this.parser.parseInline(cell.tokens)}</td>`;
              })
              .join("");
            return `<tr>${tds}</tr>`;
          })
          .join("");

        return `<div class="tp-table-container"><table class="tp-table"><thead><tr>${headerCells}</tr></thead><tbody>${rows}</tbody></table></div>\n`;
      },
    },
  });

  const rawHtml = markedInstance.parse(markdown || "", { async: false }) as string;
  return {
    html: sanitizeRenderedHtml(rawHtml),
    toc,
  };
}

function renderAutoMediaFigure(
  href: string,
  alt: string,
  title: string,
  index: number,
): string {
  const safeSrc = sanitizeUrl(href, true);
  if (!safeSrc) return "";
  const safeAlt = escapeHtml(alt || "");
  const caption = title || alt;
  const vtId = `md-media-${index}`;
  return [
    `<figure class="tp-md-media">`,
    `<button type="button" class="tp-media-trigger tp-ripple-host" data-lightbox-src="${escapeHtml(safeSrc)}" data-lightbox-alt="${safeAlt}" data-vt-name="${vtId}" aria-label="查看大图：${safeAlt}">`,
    `<img class="tp-media-img" src="${escapeHtml(safeSrc)}" alt="${safeAlt}" loading="lazy" decoding="async" style="view-transition-name:${vtId}" />`,
    `</button>`,
    caption ? `<figcaption class="tp-media-caption">${escapeHtml(caption)}</figcaption>` : "",
    `</figure>\n`,
  ].join("");
}
