import { describe, expect, it } from "vitest";
import {
  FrameScheduler,
  MAX_IMPULSE_VELOCITY,
  MAX_SPRING_VELOCITY,
  SPRING_PRESETS,
  SpringAnimator,
  wrapAngleDeg,
} from "../src/client/engine/spring";
import { formatPauseReasonZh, getMotionDebugSnapshot } from "../src/client/engine/diagnostics";
import {
  MOTION_PREFERENCE_LABELS,
  computeEffectiveMotionLevel,
  isMotionPreference,
} from "../src/client/engine/motion-prefs";
import { DEFAULT_THEME_CONFIG } from "../src/shared/types";

describe("Phase 5: Long-Running Motion Safety, Bounded Velocity & Lifecycle", () => {
  it("uses 60 fps as the safe default maxFps instead of unlimited", () => {
    expect(DEFAULT_THEME_CONFIG.maxFps).toBe(60);
    const scheduler = new FrameScheduler();
    expect(scheduler.getMaxFps()).toBe(60);
  });

  it("clamps extreme spring impulses and prevents unbounded acceleration over long sessions", () => {
    const spring = new SpringAnimator({
      initial: 0,
      config: SPRING_PRESETS.spatialFast,
      respectReducedMotion: false,
    });

    // Inject huge repeated impulses that could previously accelerate without bound
    for (let i = 0; i < 50; i++) {
      spring.setTarget(100, 50_000);
      expect(Math.abs(spring.velocity)).toBeLessThanOrEqual(MAX_SPRING_VELOCITY);
    }
    spring.stop();

    const singleImpulse = new SpringAnimator({
      initial: 0,
      config: SPRING_PRESETS.spatialDefault,
      respectReducedMotion: false,
    });
    singleImpulse.setTarget(10, 999_999);
    expect(singleImpulse.velocity).toBeLessThanOrEqual(MAX_IMPULSE_VELOCITY);
    singleImpulse.velocity = 0;
    singleImpulse.setTarget(-10, -999_999);
    expect(Math.abs(singleImpulse.velocity)).toBeLessThanOrEqual(MAX_IMPULSE_VELOCITY);
    singleImpulse.stop();

    // Simulate 3,600 frames (1 full minute at 60 fps) of rapid target reversals
    for (let frame = 0; frame < 3600; frame++) {
      if (frame % 15 === 0) {
        spring.target = frame % 30 === 0 ? 120 : -120;
      }
      spring.step(1 / 60);
      expect(Number.isFinite(spring.position)).toBe(true);
      expect(Number.isFinite(spring.velocity)).toBe(true);
      expect(Math.abs(spring.velocity)).toBeLessThanOrEqual(MAX_SPRING_VELOCITY);
    }
  });

  it("wraps continuous rotation angles cleanly within [0, 360) without float drift or overflow", () => {
    expect(wrapAngleDeg(0)).toBe(0);
    expect(wrapAngleDeg(360)).toBe(0);
    expect(wrapAngleDeg(725.5)).toBeCloseTo(5.5, 6);
    expect(wrapAngleDeg(-45)).toBe(315);
    expect(wrapAngleDeg(1_000_000_000)).toBeGreaterThanOrEqual(0);
    expect(wrapAngleDeg(1_000_000_000)).toBeLessThan(360);
    expect(wrapAngleDeg(Number.NaN)).toBe(0);
    expect(wrapAngleDeg(Number.POSITIVE_INFINITY)).toBe(0);
  });

  it("stops scheduler idle cleanly and exposes plain-Chinese diagnostics", () => {
    const scheduler = new FrameScheduler();
    const unsub = scheduler.subscribe(() => {});
    expect(scheduler.getDiagnosticsSnapshot().activeSubscribers).toBe(1);
    unsub();
    const snap = scheduler.getDiagnosticsSnapshot();
    expect(snap.activeSubscribers).toBe(0);
    expect(snap.rafRunning).toBe(false);
    expect(snap.lastPauseReason).toBe("idle");

    expect(formatPauseReasonZh("idle")).toContain("休眠");
    expect(formatPauseReasonZh("reduced_motion")).toContain("减少动态效果");
    expect(formatPauseReasonZh("hidden")).toContain("后台");
    expect(getMotionDebugSnapshot().activeSubscribers).toBe(0);
  });

  it("resolves effective motion preference as the stricter of user setting and OS reduced-motion", () => {
    expect(isMotionPreference("full")).toBe(true);
    expect(isMotionPreference("reduced")).toBe(true);
    expect(isMotionPreference("off")).toBe(true);
    expect(isMotionPreference("invalid")).toBe(false);

    expect(computeEffectiveMotionLevel("full", false)).toBe("full");
    expect(computeEffectiveMotionLevel("reduced", false)).toBe("reduced");
    expect(computeEffectiveMotionLevel("off", false)).toBe("off");

    // OS reduced motion overrides "full" -> "reduced", while keeping "off" stricter
    expect(computeEffectiveMotionLevel("full", true)).toBe("reduced");
    expect(computeEffectiveMotionLevel("reduced", true)).toBe("reduced");
    expect(computeEffectiveMotionLevel("off", true)).toBe("off");

    expect(MOTION_PREFERENCE_LABELS.full).toBe("完整动画");
    expect(MOTION_PREFERENCE_LABELS.reduced).toBe("精简动效");
    expect(MOTION_PREFERENCE_LABELS.off).toBe("关闭动效");
  });
});
