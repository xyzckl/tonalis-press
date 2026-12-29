/**
 * Edge SSR Renderer — Multi-Platform Download Matrix (`download_matrix`)
 * Renders platform download cards with recommended badge, architecture & file size chips,
 * copyable SHA-256 checksum button (`data-copy-code`), direct download CTA,
 * and optional release notes link.
 */
import { renderIconSvg, type IconName } from "../icons";
import type { DownloadMatrixBlock } from "../types";
import { escapeHtml, sanitizeUrl } from "../validation";
import {
  renderBlockIcon,
  renderEmptyBlockState,
  resolveMaterialClass,
  resolveTone,
} from "./shared";

function inferPlatformFallbackIcon(platform: string): IconName {
  const lower = platform.toLowerCase();
  if (lower.includes("web") || lower.includes("网页") || lower.includes("浏览器")) return "globe";
  if (lower.includes("linux") || lower.includes("cli") || lower.includes("终端") || lower.includes("docker")) {
    return "terminal";
  }
  if (lower.includes("source") || lower.includes("源码")) return "code";
  return "download";
}

function formatChecksumDisplay(checksum: string): string {
  if (checksum.length <= 28) return checksum;
  return `${checksum.slice(0, 14)}…${checksum.slice(-10)}`;
}

export function renderDownloadMatrixBlock(block: DownloadMatrixBlock): string {
  const visibleItems = (Array.isArray(block.items) ? block.items : []).filter(
    (item) => item && item.visible !== false,
  );
  const matClass = resolveMaterialClass(block.material);
  const blockTone = resolveTone(block.tone, "surface");

  if (visibleItems.length === 0) {
    return renderEmptyBlockState(
      "暂无可下载的安装包",
      "添加对应系统的安装条目后，访客可按平台快速下载并核对校验码。",
      { iconName: "download", material: block.material, tone: blockTone },
    );
  }

  const cards = visibleItems
    .map((item, idx) => {
      const platformName = (item.platform ?? "").trim() || `平台 ${idx + 1}`;
      const recommended = Boolean(item.recommended);
      const cardTone = recommended && blockTone === "surface" ? "primary" : blockTone;
      const safeHref = sanitizeUrl(item.href ?? "", true);
      const isExternal = Boolean(item.external || /^https?:\/\//i.test(safeHref));
      const relAttr = isExternal ? ' target="_blank" rel="noopener noreferrer"' : "";
      const fallbackIcon = inferPlatformFallbackIcon(platformName);
      const arch = (item.architecture ?? "").trim();
      const fileSize = (item.fileSize ?? "").trim();
      const version = (item.version ?? "").trim();
      const checksum = (item.checksum ?? "").trim();
      const note = (item.note ?? "").trim();

      const chipsRow = [
        version ? `<span class="tp-chip tp-chip--secondary tp-mono">${escapeHtml(version)}</span>` : "",
        arch ? `<span class="tp-chip tp-chip--surface tp-mono">${escapeHtml(arch)}</span>` : "",
        fileSize ? `<span class="tp-chip tp-chip--surface tp-mono">${escapeHtml(fileSize)}</span>` : "",
      ]
        .filter(Boolean)
        .join("");

      const checksumHtml = checksum
        ? [
            `<div class="tp-download-checksum">`,
            `<span class="tp-download-checksum-tag tp-mono">SHA-256</span>`,
            `<code class="tp-download-checksum-val tp-mono" title="${escapeHtml(checksum)}">${escapeHtml(formatChecksumDisplay(checksum))}</code>`,
            `<button type="button" class="tp-btn tp-btn--tonal tp-btn--sm tp-press-morph tp-ripple-host" data-copy-code="${escapeHtml(checksum)}" data-haptic="tap" aria-label="复制 ${escapeHtml(platformName)} 的文件校验码">${renderIconSvg("copy", 14)}<span>复制校验码</span></button>`,
            `</div>`,
          ].join("")
        : "";

      const downloadCta = safeHref
        ? `<a class="tp-btn ${recommended ? "tp-btn--filled" : "tp-btn--tonal"} tp-download-cta tp-press-morph tp-ripple-host" data-haptic="tap" href="${escapeHtml(safeHref)}"${relAttr}>${renderIconSvg("download", 17, "tp-btn-icon")}<span>下载 ${escapeHtml(platformName)}</span></a>`
        : `<button type="button" class="tp-btn tp-btn--outlined tp-download-cta" disabled aria-disabled="true">暂未提供下载地址</button>`;

      return [
        `<article class="tp-download-card tp-tone--${cardTone} ${matClass} tp-glass-surface ${recommended ? "tp-download-card--recommended" : ""}" data-stagger-item data-stagger-index="${idx}" data-sheen-host>`,
        `<div class="tp-download-head">`,
        `<div class="tp-download-platform-row">`,
        `<span class="tp-download-icon-box" aria-hidden="true">${renderBlockIcon(item.iconName, fallbackIcon, 22)}</span>`,
        `<div class="tp-download-title-wrap">`,
        `<h3 class="tp-card-title">${escapeHtml(platformName)}</h3>`,
        recommended
          ? `<span class="tp-chip ${cardTone === "primary" ? "tp-chip--surface" : "tp-chip--primary"}">${renderIconSvg("sparkles", 13)}<span>推荐下载</span></span>`
          : "",
        `</div>`,
        `</div>`,
        `</div>`,
        chipsRow ? `<div class="tp-download-chips">${chipsRow}</div>` : "",
        note ? `<p class="tp-card-desc tp-download-note">${escapeHtml(note)}</p>` : "",
        checksumHtml,
        `<div class="tp-download-actions">${downloadCta}</div>`,
        `</article>`,
      ].join("");
    })
    .join("");

  const safeReleaseNotesHref = block.releaseNotesHref
    ? sanitizeUrl(block.releaseNotesHref, true)
    : "";
  const releaseNotesIsExt = Boolean(safeReleaseNotesHref && /^https?:\/\//i.test(safeReleaseNotesHref));
  const releaseNotesLabel = (block.releaseNotesLabel ?? "").trim() || "查看完整更新说明";

  const footerBar = safeReleaseNotesHref
    ? [
        `<div class="tp-download-footer">`,
        `<a class="tp-btn tp-btn--outlined tp-press-morph tp-ripple-host" data-haptic="tap" href="${escapeHtml(safeReleaseNotesHref)}"${releaseNotesIsExt ? ' target="_blank" rel="noopener noreferrer"' : ""}>${renderIconSvg("history", 16)}<span>${escapeHtml(releaseNotesLabel)}</span>${renderIconSvg(releaseNotesIsExt ? "open_in_new" : "arrow_forward", 15, "tp-btn-icon")}</a>`,
        `</div>`,
      ].join("")
    : "";

  return `<div class="tp-download-matrix"><div class="tp-download-grid">${cards}</div>${footerBar}</div>`;
}
