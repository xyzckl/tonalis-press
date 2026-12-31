/**
 * Tonalis Press — Public Frontend Progressive-Enhancement Runtime
 * Hydrates SSR HTML with:
 * - Official Google Monet live wallpaper extraction & perceptual HCT Effects Spring color crossfades
 * - Continuous interruptible Dual-Spring physics (1D & 2D) throttled by admin Max FPS
 * - Expressive polygon morphing (12 shapes), Android 16 pulsed loader & Hero tap-to-morph
 * - View Transitions Container Transform + Google Photos-style Drag-to-Dismiss Gallery Lightbox
 * - Desktop Nav sliding pill, 3-bar Hamburger -> X morph, Surface Specular Sheen, Reading Progress
 * - Sticky TOC sliding active pill, Cross-platform haptics (iOS switch + Android), & MD3 Ripples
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
import { installMotionDebugApi, mountMotionDiagnostics } from "../engine/diagnostics";
import { initMotionPreferences, mountMotionPreferenceControls } from "../engine/motion-prefs";
import { mountAccessibilitySuite } from "../engine/a11y";
import { bindHapticTriggers, configureHaptics } from "../engine/haptics";
import { mountExpressiveLoaders, mountHeroPolygons, mountIconTrays } from "../engine/morph";
import { mountRipples } from "../engine/ripple";
import { mountLightbox, mountStaggeredEntrance } from "../engine/transitions";
import { hydrateWallpaperMonet, mountThemeToggle } from "../engine/theme";
import { coordinatePagePreloader } from "../engine/preloader";
import { mountAllUiComponents, mountMuseumLiveToolbar } from "../components";
import { mountKeyboardShortcutsHelper } from "../components/shortcuts-modal";
import { mountFeedbackStateActions } from "../components/state-sync";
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

function bootPublicRuntime(): void {
  const theme = readBootConfig();

  globalScheduler.setMaxFps(theme.maxFps);
  installMotionDebugApi();
  initMotionPreferences({ baselineMaxFps: theme.maxFps });
  configureHaptics({
    enabled: theme.hapticsEnabled,
    iosEnabled: theme.iosHapticsEnabled,
  });

  mountThemeToggle(theme);
  mountAccessibilitySuite(document);
  mountMotionPreferenceControls(document);
  mountMotionDiagnostics(document);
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
  mountDesignWorkbench(document);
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
  mountSpringPhaseLab(document);
  mountTimelineInteractions(document);
  mountLightbox();
  mountAllUiComponents(document);
  mountMuseumLiveToolbar(document);
  mountKeyboardShortcutsHelper(document);
  mountFeedbackStateActions(document);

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
