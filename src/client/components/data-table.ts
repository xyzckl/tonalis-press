/**
 * Tonalis Press — Sortable & Filterable MD3 Data Table Controller
 * - Clicking sortable column headers toggles ascending / descending order
 * - Numeric, ISO-date, and natural zh-CN locale collation
 * - Updates aria-sort on <th> headers and visual sort direction indicators
 * - Optional live keyword filter input with matched row count and empty-state toggle
 */
import { triggerHaptic } from "../engine/haptics";
import { renderRuntimeIconSvg } from "../../shared/icons/runtime-icons";

const zhCollator = new Intl.Collator("zh-CN", { numeric: true, sensitivity: "base" });

function parseComparableNumber(raw: string): number | null {
  const cleaned = raw.trim().replace(/,/g, "").replace(/^(?:¥|\$|€)/, "").replace(/(?:%|ms|s|px|kb|mb|gb|次|条|份)$/i, "").trim();
  if (!cleaned) return null;
  const num = Number(cleaned);
  return Number.isFinite(num) ? num : null;
}

function getCellValue(row: HTMLTableRowElement, colIndex: number): string {
  const cell = row.cells.item(colIndex);
  if (!cell) return "";
  return (cell.dataset.sortValue ?? cell.textContent ?? "").trim();
}

export function mountSortableTables(root: ParentNode = document): () => void {
  const hosts = Array.from(root.querySelectorAll<HTMLElement>("[data-sortable-table]"));
  if (hosts.length === 0) return () => {};

  const cleanups: Array<() => void> = [];

  for (const host of hosts) {
    const table =
      host.tagName === "TABLE"
        ? (host as HTMLTableElement)
        : host.querySelector<HTMLTableElement>("table");
    const tbody = table?.tBodies.item(0);
    if (!table || !tbody) continue;

    const wrapper = host.tagName === "TABLE" ? (host.parentElement ?? host) : host;
    const headers = Array.from(
      table.querySelectorAll<HTMLTableCellElement>("thead th"),
    );
    const dataRows = Array.from(tbody.querySelectorAll<HTMLTableRowElement>("tr")).filter(
      (row) => !row.hasAttribute("data-table-empty"),
    );
    const emptyRow = tbody.querySelector<HTMLElement>("[data-table-empty]") ??
      wrapper.querySelector<HTMLElement>("[data-table-empty]");
    const statusEl = wrapper.querySelector<HTMLElement>("[data-table-status]");

    const tableId = host.id || table.id;
    const filterInput =
      wrapper.querySelector<HTMLInputElement>("[data-table-filter]") ??
      (tableId
        ? root.querySelector<HTMLInputElement>(`[data-table-filter="${CSS.escape(tableId)}"]`)
        : null);

    let sortColIndex = -1;
    let sortDir: "ascending" | "descending" = "ascending";

    const updateStatus = (visibleCount: number) => {
      if (statusEl) {
        statusEl.textContent =
          visibleCount === dataRows.length
            ? `共 ${dataRows.length} 条记录`
            : `已筛选出 ${visibleCount} / ${dataRows.length} 条记录`;
      }
      if (emptyRow) {
        emptyRow.hidden = visibleCount > 0;
      }
    };

    const applyFilter = () => {
      const query = (filterInput?.value || "").trim().toLowerCase();
      let visible = 0;
      for (const row of dataRows) {
        const text = (row.dataset.filterText || row.textContent || "").toLowerCase();
        const match = !query || text.includes(query);
        row.hidden = !match;
        if (match) visible += 1;
      }
      updateStatus(visible);
    };

    const sortByColumn = (colIndex: number, th: HTMLTableCellElement) => {
      if (sortColIndex === colIndex) {
        sortDir = sortDir === "ascending" ? "descending" : "ascending";
      } else {
        sortColIndex = colIndex;
        sortDir = "ascending";
      }

      const sortType = th.dataset.sortType || "auto";
      const multiplier = sortDir === "ascending" ? 1 : -1;

      const sorted = [...dataRows].sort((rowA, rowB) => {
        const aRaw = getCellValue(rowA, colIndex);
        const bRaw = getCellValue(rowB, colIndex);

        if (sortType === "date") {
          const aTime = Date.parse(aRaw);
          const bTime = Date.parse(bRaw);
          if (Number.isFinite(aTime) && Number.isFinite(bTime)) {
            return (aTime - bTime) * multiplier;
          }
        }

        if (sortType === "number" || sortType === "auto") {
          const aNum = parseComparableNumber(aRaw);
          const bNum = parseComparableNumber(bRaw);
          if (aNum !== null && bNum !== null) {
            return (aNum - bNum) * multiplier;
          }
        }

        return zhCollator.compare(aRaw, bRaw) * multiplier;
      });

      for (const row of sorted) {
        tbody.appendChild(row);
      }
      if (emptyRow && emptyRow.parentElement === tbody) {
        tbody.appendChild(emptyRow);
      }

      headers.forEach((header, idx) => {
        const isSortable =
          header.hasAttribute("data-sort-key") ||
          header.hasAttribute("data-sortable") ||
          Boolean(header.querySelector("[data-sort-key], [data-sort-btn]"));
        if (!isSortable) return;

        const state = idx === colIndex ? sortDir : "none";
        header.setAttribute("aria-sort", state);
        header.dataset.sortDir = state;

        const btn = header.querySelector<HTMLElement>("[data-sort-key], [data-sort-btn], button");
        if (btn) {
          btn.dataset.sortDir = state;
        }
        const icon = header.querySelector<HTMLElement>("[data-sort-indicator]");
        if (icon) {
          icon.innerHTML = renderRuntimeIconSvg(
            state === "ascending" ? "sort_asc" : state === "descending" ? "sort_desc" : "sort",
            14,
          );
        }
      });

      triggerHaptic("tap");
      table.dispatchEvent(
        new CustomEvent("tp:table-sort", {
          bubbles: true,
          detail: {
            columnIndex: colIndex,
            key: th.dataset.sortKey || String(colIndex),
            direction: sortDir,
          },
        }),
      );
    };

    const headerCleanups: Array<() => void> = [];

    headers.forEach((th, colIndex) => {
      const btn = th.querySelector<HTMLElement>("[data-sort-key], [data-sort-btn], button");
      const isSortable =
        th.hasAttribute("data-sort-key") ||
        th.hasAttribute("data-sortable") ||
        Boolean(btn);
      if (!isSortable) return;

      if (!th.hasAttribute("aria-sort")) {
        th.setAttribute("aria-sort", "none");
      }

      const target = btn ?? th;
      if (target === th && !th.hasAttribute("tabindex")) {
        th.tabIndex = 0;
        th.setAttribute("role", "button");
      }

      const onActivate = () => sortByColumn(colIndex, th);
      const onKeyDown = (ev: KeyboardEvent) => {
        if (target === th && (ev.key === "Enter" || ev.key === " ")) {
          ev.preventDefault();
          sortByColumn(colIndex, th);
        }
      };

      target.addEventListener("click", onActivate);
      if (target === th) {
        th.addEventListener("keydown", onKeyDown);
      }

      headerCleanups.push(() => {
        target.removeEventListener("click", onActivate);
        if (target === th) th.removeEventListener("keydown", onKeyDown);
      });
    });

    const onFilterInput = () => applyFilter();
    filterInput?.addEventListener("input", onFilterInput);
    applyFilter();

    cleanups.push(() => {
      for (const fn of headerCleanups) fn();
      filterInput?.removeEventListener("input", onFilterInput);
    });
  }

  return () => {
    for (const fn of cleanups) fn();
  };
}
