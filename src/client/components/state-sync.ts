/**
 * Tonalis Press — Unified Feedback State Actions & Live Theme Readability Sync
 * - Hydrates interactive recovery actions on unified state cards (retry / back / clear)
 * - Keeps Component Museum readability checks live-updated whenever the visitor switches
 *   Light/Dark mode, theme base color, or Monet palette style.
 */
import { generateExtendedMd3Tokens, runFullReadabilityAudit } from "../../shared/color";
import { getActiveTheme, getCurrentMonetState } from "../engine/theme";
import { announceToScreenReader } from "../engine/a11y";
import { triggerHaptic } from "../engine/haptics";

export interface ThemeUpdateEventDetail {
  seed: string;
  variant: string;
  contrast: number;
  mode: "light" | "dark";
}

function handleRetryAction(btn: HTMLElement): void {
  triggerHaptic("tap");
  const targetUrl = btn.dataset.retryHref;
  if (targetUrl && targetUrl.startsWith("/")) {
    window.location.assign(targetUrl);
    return;
  }
  window.location.reload();
}

function handleBackAction(btn: HTMLElement): void {
  triggerHaptic("tap");
  const fallbackHref = btn.dataset.fallbackHref || "/";
  if (window.history.length > 1 && document.referrer) {
    try {
      const refOrigin = new URL(document.referrer).origin;
      if (refOrigin === window.location.origin) {
        window.history.back();
        return;
      }
    } catch {
      // fall through to safe home navigation
    }
  }
  window.location.assign(fallbackHref);
}

function handleClearAction(btn: HTMLElement): void {
  triggerHaptic("tap");
  const scope = btn.closest<HTMLElement>("[data-museum-explorer], [data-gfaq-block], main") ?? document;
  const searchInputs = scope.querySelectorAll<HTMLInputElement>(
    'input[type="search"], [data-explorer-search], [data-gfaq-search], [data-table-filter]',
  );
  let cleared = false;
  searchInputs.forEach((input) => {
    if (input.value) {
      input.value = "";
      input.dispatchEvent(new Event("input", { bubbles: true }));
      cleared = true;
    }
  });
  const resetChips = scope.querySelectorAll<HTMLButtonElement>(
    '[data-explorer-cat="all"], [data-explorer-kind="all"], [data-gfaq-tab="all"]',
  );
  resetChips.forEach((chip) => {
    if (chip.dataset.active !== "true") {
      chip.click();
      cleared = true;
    }
  });
  if (cleared) {
    announceToScreenReader("已清空筛选条件，恢复显示全部内容");
  }
}

export function mountFeedbackStateActions(root: ParentNode = document): () => void {
  const onClick = (ev: Event) => {
    const target = ev.target as HTMLElement | null;
    const actionBtn = target?.closest<HTMLElement>("[data-state-action]");
    if (!actionBtn) return;
    const kind = actionBtn.dataset.stateAction;
    if (kind === "retry") {
      ev.preventDefault();
      handleRetryAction(actionBtn);
    } else if (kind === "back") {
      ev.preventDefault();
      handleBackAction(actionBtn);
    } else if (kind === "clear") {
      ev.preventDefault();
      handleClearAction(actionBtn);
    }
  };

  root.addEventListener("click", onClick);

  // Sync Component Museum readability counters whenever theme changes dynamically
  const syncReadabilityReadouts = () => {
    const auditSections = document.querySelectorAll<HTMLElement>("[data-museum-readability-host]");
    if (auditSections.length === 0) return;
    const state = getCurrentMonetState();
    const isDark = getActiveTheme() === "dark";
    const tokens = generateExtendedMd3Tokens(state.seed, state.variant, isDark, state.contrast);
    const audit = runFullReadabilityAudit(tokens, {
      surfaceOpacity: 0.94,
      backdropHex: null,
      wallpaperBrightness: 1,
    });

    auditSections.forEach((host) => {
      const summaryEl = host.querySelector<HTMLElement>("[data-readability-summary]");
      if (summaryEl) {
        summaryEl.textContent = audit.allTestedPass
          ? `当前已测 ${audit.testedCount} 项组合全部通过可读性检查`
          : `当前已测 ${audit.testedCount} 项，其中 ${audit.failedCount} 项建议调整对比度`;
      }
      for (const item of audit.items) {
        const row = host.querySelector<HTMLElement>(`[data-readability-item="${item.id}"]`);
        if (!row) continue;
        const ratioEl = row.querySelector<HTMLElement>("[data-readability-ratio]");
        const badgeEl = row.querySelector<HTMLElement>("[data-readability-badge]");
        if (ratioEl) ratioEl.textContent = `${item.ratio.toFixed(1)}:1`;
        if (badgeEl) {
          badgeEl.textContent = item.pass ? "清晰可读" : "建议调整";
          badgeEl.className = `tp-chip ${item.pass ? "tp-chip--surface" : "tp-chip--error"}`;
        }
      }
    });
  };

  const onThemeUpdated = () => syncReadabilityReadouts();
  window.addEventListener("tp:theme-updated", onThemeUpdated);

  // Wire snackbar demo buttons emitted by Museum dialogs section (`data-snackbar-demo`)
  const onSnackbarDemo = (ev: Event) => {
    const target = ev.target as HTMLElement | null;
    const btn = target?.closest<HTMLElement>("[data-snackbar-demo]");
    if (!btn) return;
    // Skip if already handled by declarative data-snackbar-trigger
    if (btn.hasAttribute("data-snackbar-trigger")) return;
    const tone = btn.dataset.snackbarDemo;
    const msg =
      tone === "error"
        ? "保存失败：请检查网络连接后重试"
        : tone === "warning"
          ? "提示：还有 2 项页面说明尚未完善"
          : tone === "success"
            ? "内容已发布，访问首页即可查看最新效果"
            : "草稿已暂存到本地浏览器";
    announceToScreenReader(msg, tone === "error" ? "assertive" : "polite");
  };
  root.addEventListener("click", onSnackbarDemo);

  return () => {
    root.removeEventListener("click", onClick);
    root.removeEventListener("click", onSnackbarDemo);
    window.removeEventListener("tp:theme-updated", onThemeUpdated);
  };
}
