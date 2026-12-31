/**
 * Tonalis Press — Public Frontend Progressive-Enhancement Runtime
 * Hydrates SSR HTML with:
 * - Official Google Monet live wallpaper extraction & perceptual HCT Effects Spring color crossfades
 * - Continuous interruptible Dual-Spring physics (1D & 2D) throttled by admin Max FPS
 * - Expressive polygon morphing (12 shapes), Android 16 pulsed loader & Hero tap-to-morph
 * - View Transitions Container Transform + Google Photos-style Drag-to-Dismiss Gallery Lightbox
 * - Desktop Nav sliding pill, 3-bar Hamburger -> X morph, Surface Specular Sheen, Reading Progress
 * - Sticky TOC sliding active pill, Cross-platform haptics (iOS switch + Android), & MD3 Ripples
 * - On-demand dynamic chunk loading for /design-preview Museum, rich interactive demos & shortcuts
 */
import "../../styles/tokens.css";
import "../../styles/layout.css";
import "../../styles/containers.css";
import "../../styles/materials.css";
import "../../styles/blocks/index.css";
import "../../styles/components/index.css";
import "../../styles/components/state-cards.css";
import "../../styles/responsive-polish.css";

import { DEFAULT_THEME_CONFIG, type ThemeConfig } from "../../shared/types";
import { globalScheduler } from "../engine/spring";
import { initMotionPreferences, mountMotionPreferenceControls } from "../engine/motion-prefs";
import { mountAccessibilitySuite } from "../engine/a11y";
import { bindHapticTriggers, configureHaptics } from "../engine/haptics";
import { mountExpressiveLoaders, mountHeroPolygons, mountIconTrays } from "../engine/morph";
import { mountRipples } from "../engine/ripple";
import { mountLightbox, mountStaggeredEntrance } from "../engine/transitions";
import { hydrateWallpaperMonet, mountThemeToggle } from "../engine/theme";
import { coordinatePagePreloader } from "../engine/preloader";
import {
  mountAccordions,
  mountAnnouncementMotion,
  mountCardHoverLift,
  mountCopyButtons,
  mountDesignWorkbench,
  mountDesktopNavIndicator,
  mountFloatingBackToTop,
  mountIconButtonMotion,
  mountMd3Sliders,
  mountMd3Switches,
  mountMediaSkeletons,
  mountMobileNav,
  mountPostsFeedFilters,
  mountPressMorph,
  mountReadingProgress,
  mountSearchModal,
  mountSegmentedControls,
  mountSpringPhaseLab,
  mountSurfaceSheen,
  mountTimelineInteractions,
  mountTimelineMotion,
  mountTocScrollspy,
  mountTopbarScrollState,
} from "../engine/interactions";

const EXTENDED_BLOCK_INTERACTIVE_SELECTOR = "[data-pricing-toggle], [data-gfaq-root]";
const RICH_UI_COMPONENT_SELECTOR = [
  "[data-museum-explorer]",
  "[data-tp-tooltip]",
  "[data-tp-popover]",
  "[data-tp-dropdown]",
  "[data-tp-context-zone]",
  "[data-tp-dialog-open]",
  "[data-tp-snackbar-trigger]",
  "[data-snackbar-demo]",
  "[data-tp-tabs]",
  "[data-tp-pagination]",
  "[data-tp-filter-group]",
  "[data-multi-select]",
  "[data-tp-date-picker]",
  "[data-tp-field-validate]",
  "[data-tp-check-group]",
  "[data-tp-radio-group]",
  "[data-tp-sortable-table]",
  "[data-tp-chart]",
  "[data-tp-upload-demo]",
].join(", ");

function readBootConfig(): ThemeConfig {
  const scriptEl = document.getElementById("tp-boot-config");
  if (!scriptEl?.textContent) return DEFAULT_THEME_CONFIG;
  try {
    const parsed = JSON.parse(scriptEl.textContent) as Partial<ThemeConfig>;
    return { ...DEFAULT_THEME_CONFIG, ...parsed };
  } catch {
    return DEFAULT_THEME_CONFIG;
  }
}

function hydrateOnDemandModules(): void {
  const hasMuseum = Boolean(document.querySelector("[data-museum-explorer]"));
  const hasRichUi = hasMuseum || Boolean(document.querySelector(RICH_UI_COMPONENT_SELECTOR));
  const hasExtendedBlocks = Boolean(document.querySelector(EXTENDED_BLOCK_INTERACTIVE_SELECTOR));
  const hasStateActions = Boolean(
    document.querySelector("[data-state-action], [data-museum-readability-host], [data-snackbar-demo]"),
  );
  const hasDiagnostics = hasMuseum || Boolean(document.querySelector("[data-motion-diagnostics]"));
  const hasShortcutsTrigger = Boolean(document.querySelector("[data-shortcuts-open]"));

  if (document.querySelector("[data-design-workbench]")) {
    mountDesignWorkbench(document);
  }
  if (document.querySelector("[data-spring-lab]")) {
    mountSpringPhaseLab(document);
  }

  if (hasDiagnostics) {
    void import("../engine/diagnostics").then((m) => {
      m.installMotionDebugApi();
      m.mountMotionDiagnostics(document);
    });
  }

  if (hasRichUi) {
    void import("../components").then((m) => {
      m.mountAllUiComponents(document);
      if (hasMuseum) {
        m.mountMuseumLiveToolbar(document);
      }
    });
  } else if (hasExtendedBlocks) {
    void import("../components/blocks-runtime").then((m) => {
      m.mountPricingToggles(document);
      m.mountGroupedFaq(document);
    });
  }

  if (hasStateActions) {
    void import("../components/state-sync").then((m) => {
      m.mountFeedbackStateActions(document);
    });
  }

  if (hasShortcutsTrigger) {
    void import("../components/shortcuts-modal").then((m) => {
      m.mountKeyboardShortcutsHelper(document);
    });
  } else {
    // Lazily load keyboard shortcuts modal on first `?` press outside inputs
    let shortcutsLoaded = false;
    const onFirstHelpKey = (ev: KeyboardEvent) => {
      if (shortcutsLoaded || ev.key !== "?" || ev.ctrlKey || ev.metaKey || ev.altKey) return;
      const target = ev.target as HTMLElement | null;
      if (target && (target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.isContentEditable)) {
        return;
      }
      shortcutsLoaded = true;
      document.removeEventListener("keydown", onFirstHelpKey);
      ev.preventDefault();
      void import("../components/shortcuts-modal").then((m) => {
        m.mountKeyboardShortcutsHelper(document);
        document.dispatchEvent(new KeyboardEvent("keydown", { key: "?" }));
      });
    };
    document.addEventListener("keydown", onFirstHelpKey);
  }
}

function bootPublicRuntime(): void {
  const theme = readBootConfig();

  globalScheduler.setMaxFps(theme.maxFps);
  initMotionPreferences({ baselineMaxFps: theme.maxFps });
  configureHaptics({
    enabled: theme.hapticsEnabled,
    iosEnabled: theme.iosHapticsEnabled,
  });

  mountThemeToggle(theme);
  mountAccessibilitySuite(document);
  mountMotionPreferenceControls(document);
  mountExpressiveLoaders(document);

  let resolveWallpaper!: () => void;
  const wallpaperReady = new Promise<void>((resolve) => {
    resolveWallpaper = resolve;
  });
  hydrateWallpaperMonet(theme, {
    onSettled: resolveWallpaper,
    immediateMonet: true,
  });

  bindHapticTriggers(document);
  mountRipples(document);
  mountCardHoverLift(document);
  mountPressMorph(document);
  mountSurfaceSheen(document);
  mountDesktopNavIndicator();
  mountMobileNav();
  mountAccordions(document);
  mountMd3Switches(document);
  mountMd3Sliders(document);
  mountSegmentedControls(document);
  mountIconButtonMotion(document);
  mountTocScrollspy(document);
  mountReadingProgress();
  mountTopbarScrollState();
  mountFloatingBackToTop();
  mountSearchModal();
  mountMediaSkeletons(document);
  mountPostsFeedFilters(document);
  mountCopyButtons(document);
  mountHeroPolygons(document);
  mountIconTrays(document);
  mountTimelineInteractions(document);
  mountLightbox();
  hydrateOnDemandModules();

  const hasWallpaper = theme.wallpaperMode !== "solid" && Boolean(theme.wallpaperUrl?.trim());
  coordinatePagePreloader({
    wallpaperReady,
    hasWallpaper,
    onRevealed: () => {
      mountStaggeredEntrance(document);
      mountTimelineMotion(document);
      mountAnnouncementMotion(document);
    },
  });
}

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", bootPublicRuntime, { once: true });
} else {
  bootPublicRuntime();
}
