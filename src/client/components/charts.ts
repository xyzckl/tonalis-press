/**
 * Tonalis Press — Interactive Accessible SVG Chart Controller (Bar, Line, Donut)
 * - Keyboard-focusable data points with ArrowLeft/ArrowRight navigation
 * - Dynamic plain-Chinese readout bar synchronized on hover, focus, or click
 * - Clickable legend series toggles with non-color pattern/marker preservation
 */
import { triggerHaptic } from "../engine/haptics";

export function mountInteractiveCharts(root: ParentNode = document): () => void {
  const charts = Array.from(root.querySelectorAll<HTMLElement>("[data-tp-chart]"));
  if (charts.length === 0) return () => {};

  const cleanups: Array<() => void> = [];

  for (const chart of charts) {
    const svg = chart.querySelector<SVGSVGElement>("svg");
    const points = Array.from(chart.querySelectorAll<SVGElement | HTMLElement>("[data-chart-point]"));
    const legendItems = Array.from(chart.querySelectorAll<HTMLButtonElement>("[data-chart-legend-item]"));
    const readoutEl = chart.querySelector<HTMLElement>("[data-chart-readout]");

    if (points.length === 0 && legendItems.length === 0) continue;

    const defaultReadout = readoutEl?.textContent || "点击或使用键盘方向键查看各数据点详情";
    const hiddenSeries = new Set<string>();
    const allSeries = new Set<string>();

    for (const item of legendItems) {
      const s = item.dataset.series || "";
      if (s) allSeries.add(s);
    }
    for (const pt of points) {
      const s = pt.dataset.series || "";
      if (s) allSeries.add(s);
    }

    const formatPointSummary = (pt: Element): string => {
      const ds = (pt as HTMLElement).dataset;
      const seriesLabel = ds.seriesLabel || ds.series || "";
      const label = ds.label || ds.chartPoint || "";
      const value = ds.value || "";
      const unit = ds.unit || "";
      const share = ds.share ? `（占比 ${ds.share}）` : "";
      const parts: string[] = [];
      if (seriesLabel) parts.push(seriesLabel);
      if (label) parts.push(label);
      const head = parts.join(" · ");
      if (head && value) return `${head}：${value}${unit}${share}`;
      if (value) return `数值：${value}${unit}${share}`;
      return head || defaultReadout;
    };

    const getVisiblePoints = (): Array<SVGElement | HTMLElement> =>
      points.filter((pt) => {
        const s = pt.dataset.series || "";
        return !s || !hiddenSeries.has(s);
      });

    const setActivePoint = (target: SVGElement | HTMLElement | null) => {
      for (const pt of points) {
        const isActive = pt === target;
        pt.dataset.active = String(isActive);
      }
      if (readoutEl) {
        readoutEl.textContent = target ? formatPointSummary(target) : defaultReadout;
      }
    };

    const pointCleanups: Array<() => void> = [];

    for (const pt of points) {
      if (!pt.hasAttribute("tabindex")) {
        pt.setAttribute("tabindex", "0");
      }
      if (!pt.getAttribute("role")) {
        pt.setAttribute("role", "button");
      }
      if (!pt.getAttribute("aria-label")) {
        pt.setAttribute("aria-label", formatPointSummary(pt));
      }

      const onEnter = () => setActivePoint(pt);
      const onFocus = () => setActivePoint(pt);
      const onClick = () => {
        triggerHaptic("tap");
        setActivePoint(pt);
      };
      const onKeyDown = (ev: Event) => {
        const kev = ev as KeyboardEvent;
        const visible = getVisiblePoints();
        const idx = visible.indexOf(pt);
        if (idx < 0 || visible.length === 0) return;

        if (kev.key === "ArrowRight" || kev.key === "ArrowDown") {
          kev.preventDefault();
          const next = visible[(idx + 1) % visible.length];
          next?.focus();
        } else if (kev.key === "ArrowLeft" || kev.key === "ArrowUp") {
          kev.preventDefault();
          const prev = visible[(idx - 1 + visible.length) % visible.length];
          prev?.focus();
        } else if (kev.key === "Home") {
          kev.preventDefault();
          visible[0]?.focus();
        } else if (kev.key === "End") {
          kev.preventDefault();
          visible[visible.length - 1]?.focus();
        } else if (kev.key === "Enter" || kev.key === " ") {
          kev.preventDefault();
          triggerHaptic("tap");
          setActivePoint(pt);
        }
      };

      pt.addEventListener("pointerenter", onEnter);
      pt.addEventListener("focus", onFocus);
      pt.addEventListener("click", onClick);
      pt.addEventListener("keydown", onKeyDown);

      pointCleanups.push(() => {
        pt.removeEventListener("pointerenter", onEnter);
        pt.removeEventListener("focus", onFocus);
        pt.removeEventListener("click", onClick);
        pt.removeEventListener("keydown", onKeyDown);
      });
    }

    const syncSeriesVisibility = () => {
      for (const item of legendItems) {
        const series = item.dataset.series || "";
        const visible = !hiddenSeries.has(series);
        item.setAttribute("aria-pressed", String(visible));
        item.dataset.active = String(visible);
        item.dataset.seriesHidden = String(!visible);
      }

      if (svg) {
        const seriesNodes = svg.querySelectorAll<SVGElement>("[data-series]");
        seriesNodes.forEach((node) => {
          const series = node.dataset.series || "";
          const isHidden = Boolean(series && hiddenSeries.has(series));
          node.dataset.seriesHidden = String(isHidden);
          node.setAttribute("aria-hidden", String(isHidden));
          if (node.hasAttribute("data-chart-point")) {
            node.setAttribute("tabindex", isHidden ? "-1" : "0");
          }
        });
      }
    };

    const legendCleanups: Array<() => void> = [];

    for (const item of legendItems) {
      if (!item.hasAttribute("aria-pressed")) {
        item.setAttribute("aria-pressed", "true");
      }

      const onLegendClick = () => {
        const series = item.dataset.series || "";
        if (!series) return;
        triggerHaptic("tap");

        if (hiddenSeries.has(series)) {
          hiddenSeries.delete(series);
        } else {
          // Keep at least one data series visible so the chart never appears broken
          const activeCount = Math.max(allSeries.size, legendItems.length) - hiddenSeries.size;
          if (activeCount <= 1) {
            if (readoutEl) {
              readoutEl.textContent = "至少保留一个可见数据系列，便于对比查看。";
            }
            return;
          }
          hiddenSeries.add(series);
        }

        syncSeriesVisibility();
        const visiblePoints = getVisiblePoints();
        const activeStillVisible = visiblePoints.find((pt) => pt.dataset.active === "true");
        if (!activeStillVisible) {
          setActivePoint(visiblePoints[0] ?? null);
        }

        chart.dispatchEvent(
          new CustomEvent("tp:chart-series-toggle", {
            bubbles: true,
            detail: { series, hidden: hiddenSeries.has(series) },
          }),
        );
      };

      item.addEventListener("click", onLegendClick);
      legendCleanups.push(() => item.removeEventListener("click", onLegendClick));
    }

    syncSeriesVisibility();

    cleanups.push(() => {
      for (const fn of pointCleanups) fn();
      for (const fn of legendCleanups) fn();
    });
  }

  return () => {
    for (const fn of cleanups) fn();
  };
}
