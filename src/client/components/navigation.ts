/**
 * Tonalis Press — MD3 Navigation Controllers (Tabs, Pagination, Filter Chip Groups)
 * - Tabs: ArrowLeft/ArrowRight/Home/End roving focus, ResizeObserver-cached sliding pill indicator
 *   (zero per-frame layout reads), aria-selected & tabpanel sync
 * - Pagination: Prev/Next boundary disabling, numbered page buttons, live Chinese status readout
 * - Filter Chip Groups: Single-select & multi-select modes with live DOM item filtering & count
 */
import { SPRING_PRESETS, SpringAnimator, globalScheduler } from "../engine/spring";
import { LayoutReadCache } from "../engine/lifecycle";
import { triggerHaptic } from "../engine/haptics";
import { nextUiId } from "./utils";

export function mountTabs(root: ParentNode = document): () => void {
  const tabRoots = Array.from(root.querySelectorAll<HTMLElement>("[data-tp-tabs]"));
  if (tabRoots.length === 0) return () => {};

  const cleanups: Array<() => void> = [];

  for (const tabRoot of tabRoots) {
    const tablist = tabRoot.querySelector<HTMLElement>('[role="tablist"], [data-tabs-list]');
    const tabs = Array.from(
      (tablist ?? tabRoot).querySelectorAll<HTMLElement>('[role="tab"], [data-tab]'),
    );
    if (tabs.length === 0) continue;

    const panels = Array.from(tabRoot.querySelectorAll<HTMLElement>('[role="tabpanel"], [data-tab-panel]'));
    const indicator = tabRoot.querySelector<HTMLElement>("[data-tabs-indicator]");
    const isVertical = tablist?.getAttribute("aria-orientation") === "vertical";

    const layoutCache = new LayoutReadCache();
    const unobserveFns: Array<() => void> = [];
    if (tablist) unobserveFns.push(layoutCache.observe(tablist));
    for (const tab of tabs) {
      unobserveFns.push(layoutCache.observe(tab));
    }

    // Ensure consistent ARIA linking between tabs and panels
    tabs.forEach((tab, idx) => {
      if (!tab.getAttribute("role")) tab.setAttribute("role", "tab");
      if (!tab.id) tab.id = nextUiId("tp-tab");
      const key = tab.dataset.tab || tab.dataset.tabKey || "";
      const panel =
        (tab.getAttribute("aria-controls")
          ? document.getElementById(tab.getAttribute("aria-controls")!)
          : null) ??
        (key ? panels.find((p) => p.dataset.tabPanel === key || p.dataset.tabKey === key) : null) ??
        panels[idx];
      if (panel) {
        if (!panel.getAttribute("role")) panel.setAttribute("role", "tabpanel");
        if (!panel.id) panel.id = nextUiId("tp-tabpanel");
        tab.setAttribute("aria-controls", panel.id);
        panel.setAttribute("aria-labelledby", tab.id);
      }
    });

    let activeIdx = tabs.findIndex(
      (t) => t.getAttribute("aria-selected") === "true" || t.dataset.active === "true",
    );
    if (activeIdx < 0) activeIdx = 0;

    let xSpring: SpringAnimator | null = null;
    let wSpring: SpringAnimator | null = null;
    let indicatorX = 0;
    let indicatorW = 0;

    const applyIndicatorStyle = () => {
      if (!indicator) return;
      indicator.style.transform = `translate3d(${indicatorX.toFixed(2)}px, 0, 0)`;
      indicator.style.width = `${Math.max(0, indicatorW).toFixed(2)}px`;
    };

    const syncIndicator = (immediate: boolean) => {
      if (!indicator) return;
      const activeTab = tabs[activeIdx];
      if (!activeTab) return;
      const metrics = layoutCache.getOffsetMetrics(activeTab);
      const targetX = metrics.offsetLeft;
      const targetW = metrics.offsetWidth;

      if (immediate || globalScheduler.isReducedMotion()) {
        xSpring?.stop();
        wSpring?.stop();
        indicatorX = targetX;
        indicatorW = targetW;
        applyIndicatorStyle();
        return;
      }

      if (!xSpring) {
        xSpring = new SpringAnimator({
          initial: indicatorX || targetX,
          config: SPRING_PRESETS.spatialDefault,
          onUpdate: (val) => {
            indicatorX = val;
            applyIndicatorStyle();
          },
        });
      }
      if (!wSpring) {
        wSpring = new SpringAnimator({
          initial: indicatorW || targetW,
          config: SPRING_PRESETS.spatialDefault,
          onUpdate: (val) => {
            indicatorW = val;
            applyIndicatorStyle();
          },
        });
      }
      xSpring.setTarget(targetX);
      wSpring.setTarget(targetW);
    };

    const selectTab = (index: number, focusTab: boolean, immediateIndicator = false) => {
      if (tabs.length === 0) return;
      const safeIdx = ((index % tabs.length) + tabs.length) % tabs.length;
      const changed = safeIdx !== activeIdx;
      activeIdx = safeIdx;

      tabs.forEach((tab, idx) => {
        const isSelected = idx === safeIdx;
        tab.setAttribute("aria-selected", String(isSelected));
        tab.dataset.active = String(isSelected);
        tab.tabIndex = isSelected ? 0 : -1;

        const panelId = tab.getAttribute("aria-controls");
        const panel = panelId ? document.getElementById(panelId) : panels[idx];
        if (panel) {
          panel.hidden = !isSelected;
          panel.dataset.active = String(isSelected);
        }
      });

      syncIndicator(immediateIndicator);
      if (focusTab) {
        tabs[safeIdx]?.focus();
      }
      if (changed) {
        const selectedTab = tabs[safeIdx];
        tabRoot.dispatchEvent(
          new CustomEvent("tp:tab-change", {
            bubbles: true,
            detail: {
              index: safeIdx,
              key: selectedTab?.dataset.tab || selectedTab?.dataset.tabKey || String(safeIdx),
            },
          }),
        );
      }
    };

    const onClick = (ev: MouseEvent) => {
      const tab = (ev.target as HTMLElement | null)?.closest<HTMLElement>('[role="tab"], [data-tab]');
      if (!tab) return;
      const idx = tabs.indexOf(tab);
      if (idx < 0) return;
      if ((tab as HTMLButtonElement).disabled || tab.getAttribute("aria-disabled") === "true") return;
      triggerHaptic("tap");
      selectTab(idx, false, false);
    };

    const onKeyDown = (ev: KeyboardEvent) => {
      const tab = (ev.target as HTMLElement | null)?.closest<HTMLElement>('[role="tab"], [data-tab]');
      if (!tab) return;
      const idx = tabs.indexOf(tab);
      if (idx < 0) return;

      const prevKey = isVertical ? "ArrowUp" : "ArrowLeft";
      const nextKey = isVertical ? "ArrowDown" : "ArrowRight";

      if (ev.key === nextKey) {
        ev.preventDefault();
        triggerHaptic("tap");
        selectTab(idx + 1, true, false);
      } else if (ev.key === prevKey) {
        ev.preventDefault();
        triggerHaptic("tap");
        selectTab(idx - 1, true, false);
      } else if (ev.key === "Home") {
        ev.preventDefault();
        triggerHaptic("tap");
        selectTab(0, true, false);
      } else if (ev.key === "End") {
        ev.preventDefault();
        triggerHaptic("tap");
        selectTab(tabs.length - 1, true, false);
      }
    };

    let ro: ResizeObserver | null = null;
    if (indicator && tablist && typeof ResizeObserver !== "undefined") {
      ro = new ResizeObserver(() => {
        layoutCache.invalidate();
        syncIndicator(true);
      });
      ro.observe(tablist);
    }

    const host = tablist ?? tabRoot;
    host.addEventListener("click", onClick);
    host.addEventListener("keydown", onKeyDown);

    selectTab(activeIdx, false, true);

    cleanups.push(() => {
      xSpring?.stop();
      wSpring?.stop();
      ro?.disconnect();
      for (const fn of unobserveFns) fn();
      layoutCache.destroy();
      host.removeEventListener("click", onClick);
      host.removeEventListener("keydown", onKeyDown);
    });
  }

  return () => {
    for (const fn of cleanups) fn();
  };
}

export function mountPagination(root: ParentNode = document): () => void {
  const navs = Array.from(root.querySelectorAll<HTMLElement>("[data-tp-pagination]"));
  if (navs.length === 0) return () => {};

  const cleanups: Array<() => void> = [];

  for (const nav of navs) {
    const prevBtn = nav.querySelector<HTMLButtonElement>("[data-page-prev]");
    const nextBtn = nav.querySelector<HTMLButtonElement>("[data-page-next]");
    const pageButtons = Array.from(nav.querySelectorAll<HTMLButtonElement>("[data-page-num]"));
    const statusEl =
      nav.querySelector<HTMLElement>("[data-page-status]") ??
      nav.parentElement?.querySelector<HTMLElement>("[data-page-status]") ??
      null;

    const totalAttr = Number.parseInt(nav.dataset.totalPages || "", 10);
    const totalPages = Math.max(
      1,
      Number.isFinite(totalAttr) && totalAttr > 0 ? totalAttr : pageButtons.length || 1,
    );
    const initialAttr = Number.parseInt(nav.dataset.currentPage || "1", 10);
    let currentPage = Math.max(
      1,
      Math.min(totalPages, Number.isFinite(initialAttr) ? initialAttr : 1),
    );

    const groupId = nav.dataset.pageGroup;
    const pagedItems = groupId
      ? Array.from(root.querySelectorAll<HTMLElement>(`[data-page-item][data-page-group="${CSS.escape(groupId)}"]`))
      : Array.from(nav.parentElement?.querySelectorAll<HTMLElement>("[data-page-item]") ?? []);

    const render = (notify: boolean) => {
      nav.dataset.currentPage = String(currentPage);

      if (prevBtn) {
        const isFirst = currentPage <= 1;
        prevBtn.disabled = isFirst;
        prevBtn.setAttribute("aria-disabled", String(isFirst));
      }
      if (nextBtn) {
        const isLast = currentPage >= totalPages;
        nextBtn.disabled = isLast;
        nextBtn.setAttribute("aria-disabled", String(isLast));
      }

      for (const btn of pageButtons) {
        const num = Number.parseInt(btn.dataset.pageNum || "", 10);
        const isCurrent = num === currentPage;
        btn.dataset.active = String(isCurrent);
        if (isCurrent) {
          btn.setAttribute("aria-current", "page");
        } else {
          btn.removeAttribute("aria-current");
        }
      }

      if (statusEl) {
        statusEl.textContent = `第 ${currentPage} 页，共 ${totalPages} 页`;
      }

      for (const item of pagedItems) {
        const itemPage = Number.parseInt(item.dataset.pageItem || "1", 10);
        item.hidden = itemPage !== currentPage;
      }

      if (notify) {
        nav.dispatchEvent(
          new CustomEvent("tp:page-change", {
            bubbles: true,
            detail: { page: currentPage, totalPages },
          }),
        );
      }
    };

    const goTo = (nextPage: number) => {
      const clamped = Math.max(1, Math.min(totalPages, nextPage));
      if (clamped === currentPage) return;
      currentPage = clamped;
      triggerHaptic("tap");
      render(true);
    };

    const onClick = (ev: MouseEvent) => {
      const target = ev.target as HTMLElement | null;
      if (!target) return;
      if (target.closest("[data-page-prev]")) {
        goTo(currentPage - 1);
        return;
      }
      if (target.closest("[data-page-next]")) {
        goTo(currentPage + 1);
        return;
      }
      const numBtn = target.closest<HTMLButtonElement>("[data-page-num]");
      if (numBtn && nav.contains(numBtn)) {
        const parsed = Number.parseInt(numBtn.dataset.pageNum || "", 10);
        if (Number.isFinite(parsed)) goTo(parsed);
      }
    };

    nav.addEventListener("click", onClick);
    render(false);

    cleanups.push(() => {
      nav.removeEventListener("click", onClick);
    });
  }

  return () => {
    for (const fn of cleanups) fn();
  };
}

export function mountFilterChipGroups(root: ParentNode = document): () => void {
  const groups = Array.from(root.querySelectorAll<HTMLElement>("[data-chip-group]"));
  if (groups.length === 0) return () => {};

  const cleanups: Array<() => void> = [];

  for (const group of groups) {
    const mode: "single" | "multi" =
      group.dataset.selectionMode === "multi" || group.dataset.chipGroup === "multi"
        ? "multi"
        : "single";

    const chips = Array.from(group.querySelectorAll<HTMLButtonElement>("[data-chip-value], [data-chip]"));
    if (chips.length === 0) continue;

    const getChipVal = (chip: HTMLButtonElement): string =>
      chip.dataset.chipValue ?? chip.dataset.chip ?? chip.textContent?.trim() ?? "";

    const hasAllChip = chips.some((c) => getChipVal(c) === "all");

    const selected = new Set<string>();
    for (const chip of chips) {
      if (
        chip.getAttribute("aria-pressed") === "true" ||
        chip.dataset.selected === "true" ||
        chip.dataset.active === "true"
      ) {
        selected.add(getChipVal(chip));
      }
    }
    if (selected.size === 0 && hasAllChip) {
      selected.add("all");
    } else if (selected.size === 0 && mode === "single") {
      selected.add(getChipVal(chips[0]!));
    }

    const filterScope = (() => {
      const targetId = group.dataset.filterTarget;
      if (targetId) {
        const el = document.getElementById(targetId.replace(/^#/, ""));
        if (el) return el;
      }
      return group.closest<HTMLElement>("[data-chip-filter-root]") ?? group.parentElement ?? root;
    })();

    const items = Array.from(filterScope.querySelectorAll<HTMLElement>("[data-filter-item]"));
    const countEl = filterScope.querySelector<HTMLElement>("[data-filter-count]");
    const emptyEl = filterScope.querySelector<HTMLElement>("[data-filter-empty]");

    const sync = (notify: boolean) => {
      for (const chip of chips) {
        const val = getChipVal(chip);
        const isSelected = selected.has(val);
        chip.setAttribute("aria-pressed", String(isSelected));
        chip.dataset.selected = String(isSelected);
        chip.dataset.active = String(isSelected);
      }

      const activeList = Array.from(selected);
      const showAll = activeList.length === 0 || activeList.includes("all");
      let visibleCount = 0;

      for (const item of items) {
        const rawTags = item.dataset.filterTags || item.dataset.filterCategory || item.dataset.filterItem || "";
        const itemTags = rawTags
          .split(/[,\s]+/)
          .map((t) => t.trim())
          .filter(Boolean);
        const matched = showAll || activeList.some((tag) => itemTags.includes(tag));
        item.hidden = !matched;
        item.dataset.filteredOut = String(!matched);
        if (matched) visibleCount += 1;
      }

      if (countEl) {
        if (items.length > 0) {
          countEl.textContent = `已显示 ${visibleCount} / ${items.length} 项`;
        } else {
          const labels = chips
            .filter((c) => selected.has(getChipVal(c)))
            .map((c) => (c.textContent || "").trim())
            .filter(Boolean);
          countEl.textContent = labels.length > 0 ? `当前已选：${labels.join("、")}` : "未选择筛选条件";
        }
      }

      if (emptyEl) {
        emptyEl.hidden = visibleCount > 0 || items.length === 0;
      }

      if (notify) {
        group.dispatchEvent(
          new CustomEvent("tp:chips-change", {
            bubbles: true,
            detail: { mode, values: activeList, visibleCount },
          }),
        );
      }
    };

    const onClick = (ev: MouseEvent) => {
      const chip = (ev.target as HTMLElement | null)?.closest<HTMLButtonElement>(
        "[data-chip-value], [data-chip]",
      );
      if (!chip || !group.contains(chip) || chip.disabled) return;
      const val = getChipVal(chip);
      triggerHaptic("tap");

      if (mode === "single") {
        selected.clear();
        selected.add(val);
      } else {
        if (val === "all") {
          selected.clear();
          selected.add("all");
        } else {
          selected.delete("all");
          if (selected.has(val)) {
            selected.delete(val);
            if (selected.size === 0 && hasAllChip) {
              selected.add("all");
            }
          } else {
            selected.add(val);
          }
        }
      }

      sync(true);
    };

    group.addEventListener("click", onClick);
    sync(false);

    cleanups.push(() => {
      group.removeEventListener("click", onClick);
    });
  }

  return () => {
    for (const fn of cleanups) fn();
  };
}
