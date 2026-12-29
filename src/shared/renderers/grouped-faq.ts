/**
 * Edge SSR Renderer — Grouped FAQ (`grouped_faq`)
 * Renders grouped collapsible FAQ sections with optional live client filter search
 * (`data-gfaq-search`), category pill jump/filter strip, spring-compatible accordion triggers
 * (`data-accordion-item`, `data-accordion-trigger`, `data-accordion-panel`, `data-accordion-inner`),
 * and an accessible empty-search notice.
 */
import { renderIconSvg } from "../icons";
import type { GroupedFaqBlock } from "../types";
import { escapeHtml } from "../validation";
import {
  renderBlockIcon,
  renderEmptyBlockState,
  resolveMaterialClass,
  resolveTone,
  safeId,
} from "./shared";

export function renderGroupedFaqBlock(block: GroupedFaqBlock): string {
  const tone = resolveTone(block.tone, "surface");
  const matClass = resolveMaterialClass(block.material);
  const blockSafeId = safeId(block.id, "gfaq");

  const visibleGroups = (Array.isArray(block.groups) ? block.groups : [])
    .filter((group) => group && group.visible !== false)
    .map((group, idx) => {
      const items = (Array.isArray(group.items) ? group.items : []).filter(
        (item) => item && item.visible !== false,
      );
      return {
        group,
        groupKey: safeId(group.id, `grp-${idx + 1}`),
        items,
      };
    })
    .filter((entry) => entry.items.length > 0);

  const totalItems = visibleGroups.reduce((sum, entry) => sum + entry.items.length, 0);

  if (visibleGroups.length === 0 || totalItems === 0) {
    return renderEmptyBlockState(
      "暂无常见问题",
      "添加至少一个主题分组和问答条目后，访客即可按分类浏览并实时搜索解答。",
      { iconName: "search", material: block.material, tone },
    );
  }

  const searchBarHtml = block.showSearch
    ? [
        `<div class="tp-gfaq-search-row">`,
        `<label class="tp-gfaq-search-box">`,
        `<span class="tp-gfaq-search-icon" aria-hidden="true">${renderIconSvg("search", 18)}</span>`,
        `<input type="search" class="tp-gfaq-search-input" data-gfaq-search placeholder="输入关键词查找相关问题…" aria-label="在当前常见问题中搜索" autocomplete="off" />`,
        `</label>`,
        `<span class="tp-gfaq-count tp-mono" data-gfaq-count aria-live="polite">共 ${totalItems} 条问答</span>`,
        `</div>`,
      ].join("")
    : "";

  const tabsHtml =
    visibleGroups.length >= 2
      ? [
          `<div class="tp-gfaq-tabs" role="tablist" aria-label="问答分类筛选">`,
          `<button type="button" class="tp-feed-filter-chip tp-press-morph tp-ripple-host" role="tab" aria-selected="true" data-gfaq-tab="all" data-active="true" data-haptic="tap">全部分组 (${totalItems})</button>`,
          ...visibleGroups.map(
            ({ group, groupKey, items }) =>
              `<button type="button" class="tp-feed-filter-chip tp-press-morph tp-ripple-host" role="tab" aria-selected="false" data-gfaq-tab="${escapeHtml(groupKey)}" data-active="false" data-haptic="tap">${escapeHtml(group.title || "未命名分组")} (${items.length})</button>`,
          ),
          `</div>`,
        ].join("")
      : "";

  const controlsHtml =
    searchBarHtml || tabsHtml
      ? `<div class="tp-gfaq-controls">${searchBarHtml}${tabsHtml}</div>`
      : "";

  let flatIndex = 0;
  const groupsHtml = visibleGroups
    .map(({ group, groupKey, items }) => {
      const groupTitle = (group.title ?? "").trim() || "常见问题";
      const groupDesc = (group.description ?? "").trim();
      const hasIcon = Boolean(group.iconName?.trim());

      const accordionRows = items
        .map((item, iIdx) => {
          const idx = flatIndex++;
          const open = Boolean(item.defaultOpen);
          const itemSafeId = `${blockSafeId}-${groupKey}-${safeId(item.id, `q${iIdx + 1}`)}`;
          const triggerId = `${itemSafeId}-trigger`;
          const panelId = `${itemSafeId}-panel`;
          const searchBlob = `${groupTitle} ${item.question || ""} ${item.answer || ""}`.toLowerCase();

          return [
            `<div class="tp-faq-item tp-gfaq-item" data-accordion-item data-gfaq-item data-gfaq-text="${escapeHtml(searchBlob)}" data-open="${open ? "true" : "false"}" data-stagger-item data-stagger-index="${idx}">`,
            `<button type="button" class="tp-faq-trigger tp-ripple-host" id="${escapeHtml(triggerId)}" data-accordion-trigger data-haptic="tap" aria-expanded="${open ? "true" : "false"}" aria-controls="${escapeHtml(panelId)}">`,
            `<span class="tp-faq-question">${escapeHtml(item.question || "未填写问题")}</span>`,
            `<span class="tp-accordion-chevron" aria-hidden="true">${renderIconSvg("chevron_down", 18)}</span>`,
            `</button>`,
            `<div class="tp-accordion-panel" id="${escapeHtml(panelId)}" data-accordion-panel role="region" aria-labelledby="${escapeHtml(triggerId)}">`,
            `<div class="tp-accordion-content tp-gfaq-answer-inner" data-accordion-inner>`,
            `<p class="tp-faq-answer">${escapeHtml(item.answer || "")}</p>`,
            `</div>`,
            `</div>`,
            `</div>`,
          ].join("");
        })
        .join("");

      return [
        `<section class="tp-card tp-gfaq-group tp-tone--${tone} ${matClass} tp-glass-surface" data-gfaq-group="${escapeHtml(groupKey)}" id="${escapeHtml(`${blockSafeId}-${groupKey}`)}">`,
        `<header class="tp-gfaq-group-head">`,
        `<div class="tp-gfaq-group-title-row">`,
        hasIcon
          ? `<span class="tp-gfaq-group-icon" aria-hidden="true">${renderBlockIcon(group.iconName, "info", 18)}</span>`
          : "",
        `<h3 class="tp-gfaq-group-title">${escapeHtml(groupTitle)}</h3>`,
        `<span class="tp-chip tp-chip--secondary tp-mono">${items.length} 条</span>`,
        `</div>`,
        groupDesc ? `<p class="tp-gfaq-group-desc">${escapeHtml(groupDesc)}</p>` : "",
        `</header>`,
        `<div class="tp-faq-list tp-gfaq-list">${accordionRows}</div>`,
        `</section>`,
      ].join("");
    })
    .join("");

  const emptySearchHtml = [
    `<div class="tp-card tp-gfaq-empty-search tp-tone--surface ${matClass}" data-gfaq-empty hidden role="status" aria-live="polite">`,
    `<span class="tp-gfaq-empty-icon" aria-hidden="true">${renderIconSvg("search", 20)}</span>`,
    `<p class="tp-gfaq-empty-text">没有找到匹配的问题，请换个关键词试试，或切换到「全部分组」查看全部解答。</p>`,
    `</div>`,
  ].join("");

  return [
    `<div class="tp-gfaq-block" data-gfaq-block data-total-count="${totalItems}">`,
    controlsHtml,
    `<div class="tp-gfaq-groups">${groupsHtml}</div>`,
    emptySearchHtml,
    `</div>`,
  ].join("");
}
