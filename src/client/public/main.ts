/**
 * Tonalis Press — Public Frontend Progressive-Enhancement Runtime
 * Hydrates SSR HTML with:
 * - Official Google Monet live wallpaper extraction & Effects Spring color transitions
 * - Continuous interruptible Dual-Spring physics throttled by admin Max FPS
 * - Expressive polygon morphing & rotation
 * - View Transitions Container Transform Lightbox
 * - Cross-platform subtle haptics (with independent iOS switch support)
 * - Smart 2-state Light/Dark toggle & MD3 ripples
 */
import "../../styles/tokens.css";
import "../../styles/layout.css";
import "../../styles/containers.css";

import { DEFAULT_THEME_CONFIG, type ThemeConfig } from "../../shared/types";
import { globalScheduler } from "../engine/spring";
import { bindHapticTriggers, configureHaptics } from "../engine/haptics";
import { mountExpressiveLoaders, mountHeroPolygons, mountIconTrays } from "../engine/morph";
import { mountRipples } from "../engine/ripple";
import { mountLightbox, mountStaggeredEntrance } from "../engine/transitions";
import { hydrateWallpaperMonet, mountThemeToggle } from "../engine/theme";
import {
  mountAccordions,
  mountCopyButtons,
  mountMd3Switches,
  mountMobileNav,
  mountPressMorph,
  mountSegmentedControls,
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

  // Apply admin-configured Max FPS & Haptics (never exposed as visitor sliders)
  globalScheduler.setMaxFps(theme.maxFps);
  configureHaptics({
    enabled: theme.hapticsEnabled,
    iosEnabled: theme.iosHapticsEnabled,
  });

  mountThemeToggle(theme);
  hydrateWallpaperMonet(theme);
  bindHapticTriggers(document);
  mountRipples(document);
  mountPressMorph(document);
  mountMobileNav();
  mountAccordions(document);
  mountMd3Switches(document);
  mountSegmentedControls(document);
  mountCopyButtons(document);
  mountExpressiveLoaders(document);
  mountHeroPolygons(document);
  mountIconTrays(document);
  mountLightbox();
  mountStaggeredEntrance(document);
}

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", bootPublicRuntime, { once: true });
} else {
  bootPublicRuntime();
}
