/**
 * Tonalis Press — Continuous Interruptible Dual-Spring Physics Engine
 * - Preserves position (x) and instantaneous velocity (v) across target updates
 * - NEVER zeroes velocity or jumps on rapid reversal / interruption
 * - Hard velocity & impulse safety bounds prevent unbounded acceleration over long sessions
 * - Sub-stepped semi-implicit Euler integration for stability at any FPS (30..unlimited)
 * - Global FrameScheduler with 60fps default cap, Page Visibility / pagehide auto-sleep,
 *   live prefers-reduced-motion subscriptions, and zero-overhead diagnostics telemetry
 */
import type { MaxFpsSetting } from "../../shared/types";

export const MAX_SPRING_VELOCITY = 6000;
export const MAX_IMPULSE_VELOCITY = 1800;

export function wrapAngleDeg(deg: number): number {
  if (!Number.isFinite(deg)) return 0;
  const wrapped = deg % 360;
  return wrapped < 0 ? wrapped + 360 : wrapped;
}

function clampFinite(value: number, limit: number): number {
  if (!Number.isFinite(value)) return 0;
  if (value > limit) return limit;
  if (value < -limit) return -limit;
  return value;
}

export interface SpringConfig {
  stiffness: number;
  dampingRatio: number;
  mass?: number;
  restDelta?: number;
  restSpeed?: number;
}

export const SPRING_PRESETS = {
  // Official Material Design 3 Expressive Spatial Springs (lively, tactile Q-bounce overshoot)
  spatialFast: { stiffness: 780, dampingRatio: 0.62, mass: 1, restDelta: 0.001, restSpeed: 0.01 } as SpringConfig,
  spatialDefault: { stiffness: 420, dampingRatio: 0.64, mass: 1, restDelta: 0.001, restSpeed: 0.01 } as SpringConfig,
  spatialSlow: { stiffness: 240, dampingRatio: 0.72, mass: 1, restDelta: 0.001, restSpeed: 0.01 } as SpringConfig,
  // Effects Spring (critical damping = 1.0, STRICTLY zero overshoot for opacity & color)
  effectsDefault: { stiffness: 1000, dampingRatio: 1.0, mass: 1, restDelta: 0.001, restSpeed: 0.01 } as SpringConfig,
} as const;

export type MotionPauseReason =
  | "none"
  | "idle"
  | "hidden"
  | "reduced_motion"
  | "pagehide"
  | "manual";

export interface MotionDiagnosticsSnapshot {
  activeSubscribers: number;
  rafRunning: boolean;
  maxFps: MaxFpsSetting;
  measuredFps: number;
  pausedByVisibility: boolean;
  pausedByReducedMotion: boolean;
  offscreenPausedCount: number;
  totalFrames: number;
  lastPauseReason: MotionPauseReason;
}

type FrameCallback = (dtSeconds: number, nowMs: number) => void;
type ReducedMotionListener = (reduced: boolean) => void;

export class FrameScheduler {
  private callbacks = new Set<FrameCallback>();
  private reducedMotionListeners = new Set<ReducedMotionListener>();
  private rafId: number | null = null;
  private lastTickMs = 0;
  private maxFps: MaxFpsSetting = 60;
  private pausedByVisibility = false;
  private pausedByReducedMotion = false;
  private userMotionMode: "full" | "reduced" | "off" = "full";
  private offscreenPausedCount = 0;
  private measuredFps = 0;
  private totalFrames = 0;
  private lastPauseReason: MotionPauseReason = "idle";
  private lifecycleBound = false;
  private reducedMotionQuery: MediaQueryList | null = null;

  constructor() {
    this.bindLifecycle();
  }

  private cancelActiveRaf(): void {
    if (this.rafId !== null && typeof cancelAnimationFrame !== "undefined") {
      cancelAnimationFrame(this.rafId);
    }
    this.rafId = null;
    this.measuredFps = 0;
  }

  private bindLifecycle(): void {
    if (this.lifecycleBound) return;
    this.lifecycleBound = true;

    if (typeof document !== "undefined") {
      this.pausedByVisibility = Boolean(document.hidden);
      if (this.pausedByVisibility) {
        this.lastPauseReason = "hidden";
      }

      document.addEventListener("visibilitychange", () => {
        if (document.hidden) {
          this.pausedByVisibility = true;
          this.lastPauseReason = "hidden";
          this.cancelActiveRaf();
        } else {
          this.pausedByVisibility = false;
          this.lastTickMs = 0;
          if (this.callbacks.size > 0) {
            this.lastPauseReason = "none";
            this.ensureRaf();
          } else {
            this.lastPauseReason = this.pausedByReducedMotion ? "reduced_motion" : "idle";
          }
        }
      });
    }

    if (typeof window !== "undefined") {
      window.addEventListener("pagehide", () => {
        this.pausedByVisibility = true;
        this.lastPauseReason = "pagehide";
        this.cancelActiveRaf();
      });

      window.addEventListener("pageshow", () => {
        if (typeof document !== "undefined" && document.hidden) return;
        this.pausedByVisibility = false;
        this.lastTickMs = 0;
        if (this.callbacks.size > 0) {
          this.lastPauseReason = "none";
          this.ensureRaf();
        } else if (this.lastPauseReason === "pagehide") {
          this.lastPauseReason = this.pausedByReducedMotion ? "reduced_motion" : "idle";
        }
      });

      if (typeof window.matchMedia === "function") {
        const mql = window.matchMedia("(prefers-reduced-motion: reduce)");
        this.reducedMotionQuery = mql;
        this.pausedByReducedMotion = Boolean(mql.matches);
        if (this.pausedByReducedMotion) {
          this.lastPauseReason = "reduced_motion";
        }

        const handleReducedMotionChange = (ev: MediaQueryListEvent) => {
          const osReduced = Boolean(ev.matches);
          const effectiveReduced = osReduced || this.userMotionMode === "off";
          this.pausedByReducedMotion = effectiveReduced;
          if (effectiveReduced) {
            this.lastPauseReason = "reduced_motion";
          } else if (this.lastPauseReason === "reduced_motion") {
            this.lastPauseReason = this.callbacks.size > 0 ? "none" : "idle";
          }
          for (const listener of Array.from(this.reducedMotionListeners)) {
            listener(effectiveReduced);
          }
          if (this.callbacks.size === 0) {
            this.cancelActiveRaf();
          }
        };

        if (typeof mql.addEventListener === "function") {
          mql.addEventListener("change", handleReducedMotionChange);
        } else if (typeof mql.addListener === "function") {
          mql.addListener(handleReducedMotionChange);
        }
      }
    }
  }

  private ensureRaf(): void {
    if (
      !this.pausedByVisibility &&
      this.callbacks.size > 0 &&
      this.rafId === null &&
      typeof requestAnimationFrame !== "undefined"
    ) {
      // Seed lastTickMs immediately so the very first RAF frame steps smoothly without a 1-frame stall
      this.lastTickMs = typeof performance !== "undefined" ? performance.now() : 0;
      this.rafId = requestAnimationFrame(this.loop);
    }
  }

  setMaxFps(fps: MaxFpsSetting): void {
    this.maxFps = fps;
  }

  getMaxFps(): MaxFpsSetting {
    return this.maxFps;
  }

  setUserReducedMotion(mode: "full" | "reduced" | "off"): void {
    const prevReduced = this.isReducedMotion();
    this.userMotionMode = mode;
    const nextReduced = this.isReducedMotion();
    this.pausedByReducedMotion = nextReduced;
    if (nextReduced) {
      this.lastPauseReason = "reduced_motion";
    } else if (this.lastPauseReason === "reduced_motion") {
      this.lastPauseReason = this.callbacks.size > 0 ? "none" : "idle";
    }
    if (nextReduced !== prevReduced) {
      for (const listener of Array.from(this.reducedMotionListeners)) {
        listener(nextReduced);
      }
    }
    if (this.callbacks.size === 0) {
      this.cancelActiveRaf();
    }
  }

  getUserMotionMode(): "full" | "reduced" | "off" {
    return this.userMotionMode;
  }

  isOsReducedMotion(): boolean {
    if (this.reducedMotionQuery) {
      return Boolean(this.reducedMotionQuery.matches);
    }
    if (typeof window === "undefined" || typeof window.matchMedia !== "function") {
      return false;
    }
    return Boolean(window.matchMedia("(prefers-reduced-motion: reduce)").matches);
  }

  isReducedMotion(): boolean {
    const reduced = this.isOsReducedMotion() || this.userMotionMode === "off";
    this.pausedByReducedMotion = reduced;
    return reduced;
  }

  onReducedMotionChange(cb: ReducedMotionListener): () => void {
    this.reducedMotionListeners.add(cb);
    return () => {
      this.reducedMotionListeners.delete(cb);
    };
  }

  reportOffscreenPaused(delta: number): void {
    if (!Number.isFinite(delta) || delta === 0) return;
    this.offscreenPausedCount = Math.max(0, Math.round(this.offscreenPausedCount + delta));
  }

  setLastPauseReason(reason: MotionPauseReason): void {
    this.lastPauseReason = reason;
  }

  getDiagnosticsSnapshot(): MotionDiagnosticsSnapshot {
    const reduced = this.isReducedMotion();
    return {
      activeSubscribers: this.callbacks.size,
      rafRunning: this.rafId !== null,
      maxFps: this.maxFps,
      measuredFps: this.callbacks.size > 0 && !this.pausedByVisibility ? Number(this.measuredFps.toFixed(1)) : 0,
      pausedByVisibility: this.pausedByVisibility,
      pausedByReducedMotion: reduced,
      offscreenPausedCount: this.offscreenPausedCount,
      totalFrames: this.totalFrames,
      lastPauseReason:
        this.callbacks.size > 0 && !this.pausedByVisibility
          ? "none"
          : this.pausedByVisibility
            ? this.lastPauseReason === "pagehide"
              ? "pagehide"
              : "hidden"
            : reduced
              ? "reduced_motion"
              : this.lastPauseReason,
    };
  }

  subscribe(cb: FrameCallback): () => void {
    this.callbacks.add(cb);
    if (!this.pausedByVisibility) {
      this.lastPauseReason = "none";
      this.ensureRaf();
    }
    return () => {
      this.callbacks.delete(cb);
      if (this.callbacks.size === 0) {
        this.cancelActiveRaf();
        if (!this.pausedByVisibility && this.lastPauseReason === "none") {
          this.lastPauseReason = this.pausedByReducedMotion ? "reduced_motion" : "idle";
        }
      }
    };
  }

  private loop = (nowMs: number): void => {
    this.rafId = null;
    if (this.pausedByVisibility || this.callbacks.size === 0) {
      this.measuredFps = 0;
      return;
    }

    if (this.lastTickMs === 0) {
      this.lastTickMs = nowMs - 16;
    }

    const elapsedMs = Math.max(1, nowMs - this.lastTickMs);
    if (this.maxFps !== "unlimited") {
      const minInterval = (1000 / this.maxFps) * 0.92;
      if (elapsedMs < minInterval) {
        this.rafId = requestAnimationFrame(this.loop);
        return;
      }
    }

    this.lastTickMs = nowMs;
    this.totalFrames += 1;
    const instantFps = Math.min(240, 1000 / elapsedMs);
    this.measuredFps =
      this.measuredFps === 0 ? instantFps : this.measuredFps * 0.8 + instantFps * 0.2;

    // Clamp dt to 50ms to prevent explosions on frame drops / wakeups
    const dt = Math.min(0.05, Math.max(0.001, elapsedMs / 1000));

    // Snapshot iteration so callbacks can safely unsubscribe mid-tick
    for (const cb of Array.from(this.callbacks)) {
      cb(dt, nowMs);
    }

    if (!this.pausedByVisibility && this.callbacks.size > 0) {
      this.rafId = requestAnimationFrame(this.loop);
    } else {
      this.measuredFps = 0;
      if (!this.pausedByVisibility && this.callbacks.size === 0 && this.lastPauseReason === "none") {
        this.lastPauseReason = this.pausedByReducedMotion ? "reduced_motion" : "idle";
      }
    }
  };
}

export const globalScheduler = new FrameScheduler();

export class SpringAnimator {
  public position: number;
  public velocity: number;
  public target: number;
  private config: SpringConfig;
  private scheduler: FrameScheduler;
  private unsubscribe: (() => void) | null = null;
  private onUpdate?: (value: number, velocity: number) => void;
  private onRest?: (value: number) => void;
  private respectReducedMotion: boolean;

  constructor(options: {
    initial: number;
    config?: SpringConfig;
    scheduler?: FrameScheduler;
    onUpdate?: (value: number, velocity: number) => void;
    onRest?: (value: number) => void;
    respectReducedMotion?: boolean;
  }) {
    const safeInitial = Number.isFinite(options.initial) ? options.initial : 0;
    this.position = safeInitial;
    this.target = safeInitial;
    this.velocity = 0;
    this.config = options.config ?? SPRING_PRESETS.spatialDefault;
    this.scheduler = options.scheduler ?? globalScheduler;
    this.onUpdate = options.onUpdate;
    this.onRest = options.onRest;
    this.respectReducedMotion = options.respectReducedMotion ?? true;
  }

  /**
   * Pure deterministic physics step (also directly unit-testable!).
   * Sub-steps at <= 1/240s for guaranteed numerical stability even at 30fps,
   * with hard velocity clamping to prevent runaway energy.
   */
  public step(dtSeconds: number): boolean {
    if (!Number.isFinite(this.position) || !Number.isFinite(this.target) || !Number.isFinite(this.velocity)) {
      this.position = Number.isFinite(this.target) ? this.target : 0;
      this.target = this.position;
      this.velocity = 0;
      return true;
    }

    const mass = Math.max(0.05, this.config.mass ?? 1);
    const k = Math.max(0.01, this.config.stiffness);
    const zeta = Math.max(0.05, this.config.dampingRatio);
    const c = 2 * zeta * Math.sqrt(k * mass);
    const restDelta = this.config.restDelta ?? 0.001;
    const restSpeed = this.config.restSpeed ?? 0.01;

    const maxSubStep = 1 / 240;
    let remaining = Math.min(0.05, Math.max(0, dtSeconds));

    this.velocity = clampFinite(this.velocity, MAX_SPRING_VELOCITY);

    while (remaining > 0) {
      const h = Math.min(remaining, maxSubStep);
      const displacement = this.position - this.target;
      const force = -k * displacement - c * this.velocity;
      const accel = force / mass;
      this.velocity = clampFinite(this.velocity + accel * h, MAX_SPRING_VELOCITY);
      this.position += this.velocity * h;
      remaining -= h;
    }

    if (!Number.isFinite(this.position) || !Number.isFinite(this.velocity)) {
      this.position = this.target;
      this.velocity = 0;
      return true;
    }

    const atRest =
      Math.abs(this.position - this.target) <= restDelta &&
      Math.abs(this.velocity) <= restSpeed;

    if (atRest) {
      this.position = this.target;
      this.velocity = 0;
    }
    return atRest;
  }

  /**
   * Interruptible target update: preserves current position & velocity
   * while bounding added impulse and total velocity against rapid-tap blowup.
   */
  public setTarget(nextTarget: number, impulseVelocity = 0): void {
    const safeTarget = Number.isFinite(nextTarget) ? nextTarget : this.target;
    this.target = safeTarget;
    if (impulseVelocity !== 0) {
      const clampedImpulse = clampFinite(impulseVelocity, MAX_IMPULSE_VELOCITY);
      this.velocity = clampFinite(this.velocity + clampedImpulse, MAX_SPRING_VELOCITY);
    }

    if (this.respectReducedMotion && this.scheduler.isReducedMotion()) {
      this.position = safeTarget;
      this.velocity = 0;
      this.stop();
      this.onUpdate?.(this.position, 0);
      this.onRest?.(this.position);
      return;
    }

    if (!this.unsubscribe) {
      this.unsubscribe = this.scheduler.subscribe(this.handleTick);
    }
  }

  public setImmediate(value: number): void {
    const safeValue = Number.isFinite(value) ? value : 0;
    this.stop();
    this.position = safeValue;
    this.target = safeValue;
    this.velocity = 0;
    this.onUpdate?.(safeValue, 0);
  }

  public stop(): void {
    if (this.unsubscribe) {
      this.unsubscribe();
      this.unsubscribe = null;
    }
  }

  public isRunning(): boolean {
    return this.unsubscribe !== null;
  }

  private handleTick = (dt: number): void => {
    if (this.respectReducedMotion && this.scheduler.isReducedMotion()) {
      this.position = this.target;
      this.velocity = 0;
      this.stop();
      this.onUpdate?.(this.position, 0);
      this.onRest?.(this.position);
      return;
    }
    const settled = this.step(dt);
    this.onUpdate?.(this.position, this.velocity);
    if (settled) {
      this.stop();
      this.onRest?.(this.position);
    }
  };
}

/**
 * Coupled 2D Spatial Spring (x, y) sharing a single FrameScheduler subscription.
 * Ideal for subtle surface specular sheen tracking, drag-to-dismiss Lightbox gestures,
 * and magnetic icon micro-parallax with full velocity inheritance and safety bounds.
 */
export class Spring2D {
  public x: SpringAnimator;
  public y: SpringAnimator;
  private scheduler: FrameScheduler;
  private unsubscribe: (() => void) | null = null;
  private onUpdate?: (x: number, y: number, vx: number, vy: number) => void;
  private onRest?: (x: number, y: number) => void;

  constructor(options: {
    initialX: number;
    initialY: number;
    config?: SpringConfig;
    scheduler?: FrameScheduler;
    onUpdate?: (x: number, y: number, vx: number, vy: number) => void;
    onRest?: (x: number, y: number) => void;
  }) {
    const cfg = options.config ?? SPRING_PRESETS.spatialDefault;
    this.scheduler = options.scheduler ?? globalScheduler;
    this.x = new SpringAnimator({ initial: options.initialX, config: cfg, scheduler: this.scheduler });
    this.y = new SpringAnimator({ initial: options.initialY, config: cfg, scheduler: this.scheduler });
    this.onUpdate = options.onUpdate;
    this.onRest = options.onRest;
  }

  public setTarget(tx: number, ty: number, vxImpulse = 0, vyImpulse = 0): void {
    const safeTx = Number.isFinite(tx) ? tx : this.x.target;
    const safeTy = Number.isFinite(ty) ? ty : this.y.target;
    this.x.target = safeTx;
    this.y.target = safeTy;

    if (vxImpulse !== 0) {
      const clampedVx = clampFinite(vxImpulse, MAX_IMPULSE_VELOCITY);
      this.x.velocity = clampFinite(this.x.velocity + clampedVx, MAX_SPRING_VELOCITY);
    }
    if (vyImpulse !== 0) {
      const clampedVy = clampFinite(vyImpulse, MAX_IMPULSE_VELOCITY);
      this.y.velocity = clampFinite(this.y.velocity + clampedVy, MAX_SPRING_VELOCITY);
    }

    if (this.scheduler.isReducedMotion()) {
      this.x.position = safeTx;
      this.y.position = safeTy;
      this.x.velocity = 0;
      this.y.velocity = 0;
      this.stop();
      this.onUpdate?.(safeTx, safeTy, 0, 0);
      this.onRest?.(safeTx, safeTy);
      return;
    }

    if (!this.unsubscribe) {
      this.unsubscribe = this.scheduler.subscribe(this.handleTick);
    }
  }

  public setImmediate(x: number, y: number): void {
    const safeX = Number.isFinite(x) ? x : 0;
    const safeY = Number.isFinite(y) ? y : 0;
    this.stop();
    this.x.position = safeX;
    this.x.target = safeX;
    this.x.velocity = 0;
    this.y.position = safeY;
    this.y.target = safeY;
    this.y.velocity = 0;
    this.onUpdate?.(safeX, safeY, 0, 0);
  }

  public stop(): void {
    if (this.unsubscribe) {
      this.unsubscribe();
      this.unsubscribe = null;
    }
  }

  public isRunning(): boolean {
    return this.unsubscribe !== null;
  }

  private handleTick = (dt: number): void => {
    if (this.scheduler.isReducedMotion()) {
      this.x.position = this.x.target;
      this.y.position = this.y.target;
      this.x.velocity = 0;
      this.y.velocity = 0;
      this.stop();
      this.onUpdate?.(this.x.position, this.y.position, 0, 0);
      this.onRest?.(this.x.position, this.y.position);
      return;
    }

    const rx = this.x.step(dt);
    const ry = this.y.step(dt);
    this.onUpdate?.(this.x.position, this.y.position, this.x.velocity, this.y.velocity);
    if (rx && ry) {
      this.stop();
      this.onRest?.(this.x.position, this.y.position);
    }
  };
}
