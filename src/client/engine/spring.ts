/**
 * Tonalis Press — Continuous Interruptible Dual-Spring Physics Engine
 * - Preserves position (x) and instantaneous velocity (v) across target updates
 * - NEVER zeroes velocity or jumps on rapid reversal / interruption
 * - Sub-stepped semi-implicit Euler integration for stability at any FPS (30..unlimited)
 * - Global FrameScheduler with admin-configurable Max FPS + Page Visibility auto-sleep
 */
import type { MaxFpsSetting } from "../../shared/types";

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

type FrameCallback = (dtSeconds: number, nowMs: number) => void;

export class FrameScheduler {
  private callbacks = new Set<FrameCallback>();
  private rafId: number | null = null;
  private lastTickMs = 0;
  private maxFps: MaxFpsSetting = "unlimited";
  private pausedByVisibility = false;
  private visibilityBound = false;

  constructor() {
    this.bindVisibility();
  }

  private bindVisibility(): void {
    if (this.visibilityBound || typeof document === "undefined") return;
    this.visibilityBound = true;
    document.addEventListener("visibilitychange", () => {
      if (document.hidden) {
        this.pausedByVisibility = true;
        if (this.rafId !== null) {
          cancelAnimationFrame(this.rafId);
          this.rafId = null;
        }
      } else {
        this.pausedByVisibility = false;
        this.lastTickMs = 0;
        if (this.callbacks.size > 0 && this.rafId === null) {
          this.rafId = requestAnimationFrame(this.loop);
        }
      }
    });
  }

  setMaxFps(fps: MaxFpsSetting): void {
    this.maxFps = fps;
  }

  getMaxFps(): MaxFpsSetting {
    return this.maxFps;
  }

  isReducedMotion(): boolean {
    if (typeof window === "undefined" || !window.matchMedia) return false;
    return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  }

  subscribe(cb: FrameCallback): () => void {
    this.callbacks.add(cb);
    if (!this.pausedByVisibility && this.rafId === null && typeof requestAnimationFrame !== "undefined") {
      // Seed lastTickMs immediately so the very first RAF frame steps smoothly without a 1-frame stall
      this.lastTickMs = typeof performance !== "undefined" ? performance.now() : 0;
      this.rafId = requestAnimationFrame(this.loop);
    }
    return () => {
      this.callbacks.delete(cb);
      if (this.callbacks.size === 0 && this.rafId !== null) {
        cancelAnimationFrame(this.rafId);
        this.rafId = null;
      }
    };
  }

  private loop = (nowMs: number): void => {
    this.rafId = null;
    if (this.pausedByVisibility || this.callbacks.size === 0) return;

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
    // Clamp dt to 50ms to prevent explosions on frame drops / wakeups
    const dt = Math.min(0.05, Math.max(0.001, elapsedMs / 1000));

    // Snapshot iteration so callbacks can safely unsubscribe mid-tick
    for (const cb of Array.from(this.callbacks)) {
      cb(dt, nowMs);
    }

    if (!this.pausedByVisibility && this.callbacks.size > 0) {
      this.rafId = requestAnimationFrame(this.loop);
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
    this.position = options.initial;
    this.target = options.initial;
    this.velocity = 0;
    this.config = options.config ?? SPRING_PRESETS.spatialDefault;
    this.scheduler = options.scheduler ?? globalScheduler;
    this.onUpdate = options.onUpdate;
    this.onRest = options.onRest;
    this.respectReducedMotion = options.respectReducedMotion ?? true;
  }

  /**
   * Pure deterministic physics step (also directly unit-testable!).
   * Sub-steps at <= 1/240s for guaranteed numerical stability even at 30fps.
   */
  public step(dtSeconds: number): boolean {
    const mass = this.config.mass ?? 1;
    const k = this.config.stiffness;
    const zeta = this.config.dampingRatio;
    const c = 2 * zeta * Math.sqrt(k * mass);
    const restDelta = this.config.restDelta ?? 0.001;
    const restSpeed = this.config.restSpeed ?? 0.01;

    const maxSubStep = 1 / 240;
    let remaining = Math.min(0.05, Math.max(0, dtSeconds));

    while (remaining > 0) {
      const h = Math.min(remaining, maxSubStep);
      const displacement = this.position - this.target;
      const force = -k * displacement - c * this.velocity;
      const accel = force / mass;
      this.velocity += accel * h;
      this.position += this.velocity * h;
      remaining -= h;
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
   * Interruptible target update: preserves current position & velocity!
   */
  public setTarget(nextTarget: number, impulseVelocity = 0): void {
    this.target = nextTarget;
    if (impulseVelocity !== 0) {
      this.velocity += impulseVelocity;
    }

    if (this.respectReducedMotion && this.scheduler.isReducedMotion()) {
      this.position = nextTarget;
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
    this.stop();
    this.position = value;
    this.target = value;
    this.velocity = 0;
    this.onUpdate?.(value, 0);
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
 * and magnetic icon micro-parallax with full velocity inheritance.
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
    this.x.target = tx;
    this.y.target = ty;
    if (vxImpulse !== 0) this.x.velocity += vxImpulse;
    if (vyImpulse !== 0) this.y.velocity += vyImpulse;

    if (this.scheduler.isReducedMotion()) {
      this.x.position = tx;
      this.y.position = ty;
      this.x.velocity = 0;
      this.y.velocity = 0;
      this.stop();
      this.onUpdate?.(tx, ty, 0, 0);
      this.onRest?.(tx, ty);
      return;
    }

    if (!this.unsubscribe) {
      this.unsubscribe = this.scheduler.subscribe(this.handleTick);
    }
  }

  public setImmediate(x: number, y: number): void {
    this.stop();
    this.x.position = x;
    this.x.target = x;
    this.x.velocity = 0;
    this.y.position = y;
    this.y.target = y;
    this.y.velocity = 0;
    this.onUpdate?.(x, y, 0, 0);
  }

  public stop(): void {
    if (this.unsubscribe) {
      this.unsubscribe();
      this.unsubscribe = null;
    }
  }

  private handleTick = (dt: number): void => {
    const rx = this.x.step(dt);
    const ry = this.y.step(dt);
    this.onUpdate?.(this.x.position, this.y.position, this.x.velocity, this.y.velocity);
    if (rx && ry) {
      this.stop();
      this.onRest?.(this.x.position, this.y.position);
    }
  };
}
