/**
 * Tonalis Press — Interactive Runtime Controllers for Extended CMS Blocks & Component Museum Explorer
 * - Pricing Table monthly/yearly billing toggle with smooth price transition & savings badge sync
 * - Grouped FAQ live keyword search, category pill filtering, empty-search state, & expand/collapse all
 * - Component Museum Explorer live search, category tabs, content-type filter, & synchronized state switcher
 */
import { SPRING_PRESETS, SpringAnimator, globalScheduler } from "../engine/spring";
import { triggerHaptic } from "../engine/haptics";

/* ==================== 1. Pricing Table Billing Toggle ==================== */

export function mountPricingToggles(root: ParentNode = document): () => void {
  const blocks = Array.from(root.querySelectorAll<HTMLElement>("[data-pricing-block]"));
  if (blocks.length === 0) return () => {};

  const cleanups: Array<() => void> = [];

  for (const block of blocks) {
    const toggleBtns = Array.from(
      block.querySelectorAll<HTMLButtonElement>(
        "button[data-billing-toggle], [data-billing-toggle] button[data-cycle], button[data-cycle]",
      ),
    );
    const switchBtn = block.querySelector<HTMLButtonElement>("[data-billing-switch]");
    const priceEls = Array.from(block.querySelectorAll<HTMLElement>("[data-price-monthly]"));
    const periodEls = Array.from(block.querySelectorAll<HTMLElement>("[data-period-monthly]"));
    const savingsBadges = Array.from(
      block.querySelectorAll<HTMLElement>("[data-billing-savings], .tp-pricing-savings-pill"),
    );

    if (toggleBtns.length === 0 && !switchBtn) continue;

    let billing: "monthly" | "yearly" =
      block.dataset.billing === "yearly" || block.dataset.billingCycle === "yearly"
        ? "yearly"
        : "monthly";

    const getBtnCycle = (btn: HTMLButtonElement): "monthly" | "yearly" => {
      const val = btn.dataset.cycle || btn.dataset.billingToggle || "";
      return val === "yearly" ? "yearly" : "monthly";
    };

    const pulseSprings: SpringAnimator[] = [];
    const clearSprings = () => {
      while (pulseSprings.length > 0) pulseSprings.pop()?.stop();
    };

    const applyBilling = (next: "monthly" | "yearly", animate: boolean) => {
      billing = next;
      block.dataset.billing = billing;
      block.dataset.billingCycle = billing;

      for (const btn of toggleBtns) {
        const isCurrent = getBtnCycle(btn) === billing;
        btn.setAttribute("aria-pressed", String(isCurrent));
        btn.dataset.active = String(isCurrent);
      }
      if (switchBtn) {
        const isYearly = billing === "yearly";
        switchBtn.setAttribute("aria-checked", String(isYearly));
        switchBtn.setAttribute("aria-pressed", String(isYearly));
        switchBtn.dataset.active = String(isYearly);
      }

      for (const badge of savingsBadges) {
        badge.dataset.active = String(billing === "yearly");
      }

      clearSprings();

      for (const el of priceEls) {
        const nextPrice =
          billing === "yearly"
            ? el.dataset.priceYearly || el.dataset.priceMonthly || ""
            : el.dataset.priceMonthly || "";
        el.textContent = nextPrice;

        if (animate && !globalScheduler.isReducedMotion()) {
          const sp = new SpringAnimator({
            initial: 0.92,
            config: SPRING_PRESETS.spatialFast,
            onUpdate: (s) => {
              el.style.transform = `scale(${s.toFixed(4)})`;
            },
            onRest: () => {
              el.style.transform = "";
            },
          });
          pulseSprings.push(sp);
          sp.setTarget(1);
        }
      }

      for (const el of periodEls) {
        const nextPeriod =
          billing === "yearly"
            ? el.dataset.periodYearly || el.dataset.periodMonthly || ""
            : el.dataset.periodMonthly || "";
        el.textContent = nextPeriod;
      }

      if (animate) {
        block.dispatchEvent(
          new CustomEvent("tp:pricing-billing-change", {
            bubbles: true,
            detail: { billing },
          }),
        );
      }
    };

    const onClick = (ev: MouseEvent) => {
      const target = ev.target as HTMLElement | null;
      if (!target) return;

      const btn = target.closest<HTMLButtonElement>(
        "button[data-billing-toggle], [data-billing-toggle] button[data-cycle], button[data-cycle]",
      );
      if (btn && block.contains(btn)) {
        const next = getBtnCycle(btn);
        if (next !== billing) {
          triggerHaptic("switch");
          applyBilling(next, true);
        }
        return;
      }

      const sw = target.closest<HTMLButtonElement>("[data-billing-switch]");
      if (sw && block.contains(sw)) {
        triggerHaptic("switch");
        applyBilling(billing === "yearly" ? "monthly" : "yearly", true);
      }
    };

    block.addEventListener("click", onClick);
    applyBilling(billing, false);

    cleanups.push(() => {
      clearSprings();
      block.removeEventListener("click", onClick);
    });
  }

  return () => {
    for (const fn of cleanups) fn();
  };
}

/* ==================== 2. Grouped FAQ Search, Category & Expand/Collapse ==================== */

export function mountGroupedFaq(root: ParentNode = document): () => void {
  const blocks = Array.from(
    root.querySelectorAll<HTMLElement>("[data-grouped-faq], [data-gfaq-block]"),
  );
  if (blocks.length === 0) return () => {};

  const cleanups: Array<() => void> = [];

  for (const block of blocks) {
    const searchInput = block.querySelector<HTMLInputElement>(
      "[data-faq-search], [data-gfaq-search]",
    );
    const clearBtn = block.querySelector<HTMLButtonElement>(
      "[data-faq-search-clear], [data-gfaq-search-clear]",
    );
    const catBtns = Array.from(
      block.querySelectorAll<HTMLButtonElement>("[data-faq-cat-btn], [data-gfaq-tab]"),
    );
    const toggleAllBtn = block.querySelector<HTMLButtonElement>(
      "[data-faq-toggle-all], [data-gfaq-toggle-all]",
    );
    const groups = Array.from(
      block.querySelectorAll<HTMLElement>("[data-faq-group], [data-gfaq-group]"),
    );
    const countEl = block.querySelector<HTMLElement>("[data-faq-count], [data-gfaq-count]");
    const emptyEl = block.querySelector<HTMLElement>("[data-faq-empty], [data-gfaq-empty]");

    let activeCategory = "all";

    const getVisibleEntries = (): HTMLElement[] => {
      const result: HTMLElement[] = [];
      for (const group of groups) {
        if (group.hidden) continue;
        const entries = Array.from(
          group.querySelectorAll<HTMLElement>(
            "[data-faq-entry], [data-gfaq-item], details, .tp-faq-item",
          ),
        );
        for (const entry of entries) {
          if (!entry.hidden) result.push(entry);
        }
      }
      return result;
    };

    const isEntryOpen = (entry: HTMLElement): boolean => {
      if (entry.tagName === "DETAILS") {
        return (entry as HTMLDetailsElement).open;
      }
      const trigger = entry.querySelector<HTMLElement>("[data-accordion-trigger], [aria-expanded]");
      return trigger?.getAttribute("aria-expanded") === "true" || entry.dataset.open === "true";
    };

    const setEntryOpen = (entry: HTMLElement, nextOpen: boolean) => {
      if (entry.tagName === "DETAILS") {
        (entry as HTMLDetailsElement).open = nextOpen;
        return;
      }
      const trigger = entry.querySelector<HTMLButtonElement>("[data-accordion-trigger], [aria-expanded]");
      if (trigger) {
        const currentlyOpen = trigger.getAttribute("aria-expanded") === "true";
        if (currentlyOpen !== nextOpen) {
          trigger.click();
        }
      } else {
        entry.dataset.open = String(nextOpen);
      }
    };

    const syncToggleAllLabel = () => {
      if (!toggleAllBtn) return;
      const visible = getVisibleEntries();
      const allOpen = visible.length > 0 && visible.every((entry) => isEntryOpen(entry));
      toggleAllBtn.textContent = allOpen ? "收起全部" : "展开全部";
      toggleAllBtn.setAttribute("aria-pressed", String(allOpen));
      toggleAllBtn.disabled = visible.length === 0;
    };

    const applyFilters = () => {
      const query = (searchInput?.value || "").trim().toLowerCase();
      if (clearBtn) {
        clearBtn.hidden = query.length === 0;
      }

      let matchedEntries = 0;
      let totalEntries = 0;

      for (const group of groups) {
        const groupId =
          group.dataset.faqGroupId || group.dataset.gfaqGroup || group.dataset.faqGroup || "";
        const catMatches = activeCategory === "all" || groupId === activeCategory;
        const entries = Array.from(
          group.querySelectorAll<HTMLElement>(
            "[data-faq-entry], [data-gfaq-item], details, .tp-faq-item",
          ),
        );
        let groupVisibleCount = 0;

        for (const entry of entries) {
          totalEntries += 1;
          const haystack = (
            entry.dataset.gfaqText ||
            entry.dataset.faqKeywords ||
            entry.textContent ||
            ""
          ).toLowerCase();
          const match = catMatches && (!query || haystack.includes(query));
          entry.hidden = !match;
          if (match) {
            groupVisibleCount += 1;
            matchedEntries += 1;
          }
        }

        group.hidden = groupVisibleCount === 0;
      }

      if (countEl) {
        countEl.textContent =
          query || activeCategory !== "all"
            ? `已找到 ${matchedEntries} / ${totalEntries} 条问题`
            : `共 ${totalEntries} 条常见问题`;
      }

      if (emptyEl) {
        emptyEl.hidden = matchedEntries > 0;
        if (matchedEntries === 0 && !emptyEl.textContent?.trim()) {
          emptyEl.textContent = "未找到相关问题，请尝试更换关键词或切换分类。";
        }
      }

      syncToggleAllLabel();
    };

    const onSearchInput = () => applyFilters();

    const onClearClick = () => {
      if (!searchInput) return;
      triggerHaptic("tap");
      searchInput.value = "";
      applyFilters();
      searchInput.focus();
    };

    const onBlockClick = (ev: MouseEvent) => {
      const target = ev.target as HTMLElement | null;
      if (!target) return;

      const catBtn = target.closest<HTMLButtonElement>("[data-faq-cat-btn], [data-gfaq-tab]");
      if (catBtn && block.contains(catBtn)) {
        triggerHaptic("tap");
        activeCategory = catBtn.dataset.gfaqTab || catBtn.dataset.faqCatBtn || "all";
        for (const b of catBtns) {
          const active = b === catBtn;
          b.dataset.active = String(active);
          b.setAttribute("aria-pressed", String(active));
          if (b.getAttribute("role") === "tab") {
            b.setAttribute("aria-selected", String(active));
          }
        }
        applyFilters();
        return;
      }

      const toggleBtn = target.closest<HTMLButtonElement>(
        "[data-faq-toggle-all], [data-gfaq-toggle-all]",
      );
      if (toggleBtn && block.contains(toggleBtn)) {
        triggerHaptic("switch");
        const visible = getVisibleEntries();
        const shouldOpen = !visible.every((entry) => isEntryOpen(entry));
        for (const entry of visible) {
          setEntryOpen(entry, shouldOpen);
        }
        syncToggleAllLabel();
      }
    };

    const onDetailsToggle = () => {
      syncToggleAllLabel();
    };

    searchInput?.addEventListener("input", onSearchInput);
    clearBtn?.addEventListener("click", onClearClick);
    block.addEventListener("click", onBlockClick);
    block.addEventListener("toggle", onDetailsToggle, true);

    applyFilters();

    cleanups.push(() => {
      searchInput?.removeEventListener("input", onSearchInput);
      clearBtn?.removeEventListener("click", onClearClick);
      block.removeEventListener("click", onBlockClick);
      block.removeEventListener("toggle", onDetailsToggle, true);
    });
  }

  return () => {
    for (const fn of cleanups) fn();
  };
}

/* ==================== 3. Component Museum Explorer & State Matrix Sync ==================== */

const STATE_LABELS_ZH: Record<string, string> = {
  default: "默认状态",
  hover: "悬停状态",
  focus: "键盘聚焦",
  pressed: "按下反馈",
  selected: "已选中",
  disabled: "已禁用",
  error: "错误提示",
  success: "校验通过",
};

export function mountMuseumExplorer(root: ParentNode = document): () => void {
  const explorers = Array.from(root.querySelectorAll<HTMLElement>("[data-museum-explorer]"));
  if (explorers.length === 0) return () => {};

  const cleanups: Array<() => void> = [];

  for (const explorer of explorers) {
    const searchInput = explorer.querySelector<HTMLInputElement>("[data-explorer-search]");
    const catBtns = Array.from(explorer.querySelectorAll<HTMLButtonElement>("[data-explorer-cat]"));
    const kindBtns = Array.from(explorer.querySelectorAll<HTMLButtonElement>("[data-explorer-kind]"));
    const stateBtns = Array.from(explorer.querySelectorAll<HTMLButtonElement>("[data-explorer-state]"));
    const resetBtn = explorer.querySelector<HTMLButtonElement>("[data-explorer-reset]");
    const countEl = explorer.querySelector<HTMLElement>("[data-explorer-count]");
    const emptyEl = explorer.querySelector<HTMLElement>("[data-explorer-empty]");
    const stateReadoutEl = explorer.querySelector<HTMLElement>("[data-explorer-state-readout]");

    // Locate museum catalog items inside the explorer, or across root when explorer acts as a page toolbar
    const scopedItems = Array.from(explorer.querySelectorAll<HTMLElement>("[data-museum-item]"));
    const items =
      scopedItems.length > 0
        ? scopedItems
        : Array.from(root.querySelectorAll<HTMLElement>("[data-museum-item]"));

    const stateTargets = Array.from(
      root.querySelectorAll<HTMLElement>("[data-design-workbench], [data-state-target]"),
    );

    let activeCat = "all";
    let activeKind = "all";
    let activeState = explorer.dataset.previewState || "default";

    const syncButtons = (buttons: HTMLButtonElement[], attr: "explorerCat" | "explorerKind" | "explorerState", value: string) => {
      for (const btn of buttons) {
        const isCurrent = (btn.dataset[attr] || "") === value;
        btn.dataset.active = String(isCurrent);
        btn.setAttribute("aria-pressed", String(isCurrent));
        if (btn.getAttribute("role") === "tab") {
          btn.setAttribute("aria-selected", String(isCurrent));
        }
      }
    };

    const syncStateMatrix = (nextState: string) => {
      activeState = nextState;
      explorer.dataset.previewState = nextState;
      syncButtons(stateBtns, "explorerState", nextState);

      if (stateReadoutEl) {
        stateReadoutEl.textContent = STATE_LABELS_ZH[nextState] ?? nextState;
      }

      for (const target of stateTargets) {
        if (target.hasAttribute("data-design-workbench")) {
          target.dataset.wbState = nextState;
          const wbReadout = target.querySelector<HTMLElement>("[data-wb-state-readout]");
          if (wbReadout) {
            wbReadout.textContent = STATE_LABELS_ZH[nextState] ?? nextState;
          }
          const wbBtns = target.querySelectorAll<HTMLButtonElement>("[data-wb-state-btn]");
          wbBtns.forEach((b) => {
            const match = b.dataset.wbStateBtn === nextState;
            b.dataset.active = String(match);
            b.setAttribute("aria-pressed", String(match));
          });
        } else {
          target.dataset.previewState = nextState;
        }
      }
    };

    const applyFilters = () => {
      const query = (searchInput?.value || "").trim().toLowerCase();
      let visibleCount = 0;

      for (const item of items) {
        const cat = item.dataset.museumCat || "general";
        const kind = item.dataset.museumKind || "component";
        const keywords = `${item.dataset.museumKeywords || ""} ${item.textContent || ""}`.toLowerCase();

        const matchCat = activeCat === "all" || cat === activeCat;
        const matchKind = activeKind === "all" || kind === activeKind;
        const matchQuery = !query || keywords.includes(query);
        const visible = matchCat && matchKind && matchQuery;

        item.hidden = !visible;
        item.dataset.museumHidden = String(!visible);
        if (visible) visibleCount += 1;
      }

      if (countEl) {
        countEl.textContent =
          items.length > 0
            ? `已显示 ${visibleCount} / ${items.length} 个展区`
            : "组件展区已就绪";
      }

      if (emptyEl) {
        emptyEl.hidden = visibleCount > 0 || items.length === 0;
      }

      if (resetBtn) {
        resetBtn.hidden = activeCat === "all" && activeKind === "all" && query.length === 0;
      }
    };

    const onSearchInput = () => applyFilters();

    const onClick = (ev: MouseEvent) => {
      const target = ev.target as HTMLElement | null;
      if (!target) return;

      const catBtn = target.closest<HTMLButtonElement>("[data-explorer-cat]");
      if (catBtn && explorer.contains(catBtn)) {
        triggerHaptic("tap");
        activeCat = catBtn.dataset.explorerCat || "all";
        syncButtons(catBtns, "explorerCat", activeCat);
        applyFilters();
        return;
      }

      const kindBtn = target.closest<HTMLButtonElement>("[data-explorer-kind]");
      if (kindBtn && explorer.contains(kindBtn)) {
        triggerHaptic("tap");
        activeKind = kindBtn.dataset.explorerKind || "all";
        syncButtons(kindBtns, "explorerKind", activeKind);
        applyFilters();
        return;
      }

      const stateBtn = target.closest<HTMLButtonElement>("[data-explorer-state]");
      if (stateBtn && explorer.contains(stateBtn)) {
        triggerHaptic("switch");
        syncStateMatrix(stateBtn.dataset.explorerState || "default");
        return;
      }

      const reset = target.closest<HTMLButtonElement>("[data-explorer-reset]");
      if (reset && explorer.contains(reset)) {
        triggerHaptic("tap");
        activeCat = "all";
        activeKind = "all";
        if (searchInput) searchInput.value = "";
        syncButtons(catBtns, "explorerCat", activeCat);
        syncButtons(kindBtns, "explorerKind", activeKind);
        applyFilters();
        searchInput?.focus();
      }
    };

    explorer.addEventListener("click", onClick);
    searchInput?.addEventListener("input", onSearchInput);

    syncButtons(catBtns, "explorerCat", activeCat);
    syncButtons(kindBtns, "explorerKind", activeKind);
    syncStateMatrix(activeState);
    applyFilters();

    cleanups.push(() => {
      explorer.removeEventListener("click", onClick);
      searchInput?.removeEventListener("input", onSearchInput);
    });
  }

  return () => {
    for (const fn of cleanups) fn();
  };
}
