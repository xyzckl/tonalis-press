import React, { useEffect, useRef } from "react";
import {
  EXPRESSIVE_SHAPES,
  SHAPE_LABELS,
  getShapePath,
  getShapePoints,
  interpolateShapePoints,
  pointsToSvgPath,
} from "../../shared/shapes";
import { getIconInnerMarkup, PICKABLE_ICON_NAMES, type IconName } from "../../shared/icons";
import type { ExpressiveShape } from "../../shared/types";
import { SPRING_PRESETS, SpringAnimator, globalScheduler } from "../../client/engine/spring";
import { triggerHaptic } from "../../client/engine/haptics";

export function MaterialIcon({
  name,
  size = 18,
  className = "tp-svg-icon",
}: {
  name: Exclude<IconName, "menu_morph">;
  size?: number;
  className?: string;
}) {
  return (
    <svg
      className={className}
      width={size}
      height={size}
      viewBox="0 0 24 24"
      aria-hidden="true"
      focusable="false"
      dangerouslySetInnerHTML={{ __html: getIconInnerMarkup(name) }}
    />
  );
}

export function Md3Switch({
  checked,
  onChange,
  label,
  description,
}: {
  checked: boolean;
  onChange: (next: boolean) => void;
  label: string;
  description?: string;
}) {
  const thumbRef = useRef<HTMLSpanElement | null>(null);
  const xSpringRef = useRef<SpringAnimator | null>(null);
  const sizeSpringRef = useRef<SpringAnimator | null>(null);
  const dragRef = useRef({
    active: false,
    moved: false,
    suppressClick: false,
    startX: 0,
    startPos: 0,
    lastX: 0,
    lastT: 0,
    vel: 0,
  });

  useEffect(() => {
    const render = (x: number, v: number, baseScale: number) => {
      if (!thumbRef.current) return;
      const stretchX = Math.min(1.28, 1 + Math.abs(v) * 0.00058);
      const squashY = Math.max(0.84, 1 / Math.sqrt(stretchX));
      thumbRef.current.style.transform = `translateX(${x.toFixed(2)}px) scale(${(baseScale * stretchX).toFixed(3)}, ${(baseScale * squashY).toFixed(3)})`;
    };

    const sizeSpring = new SpringAnimator({
      initial: checked ? 1 : 0.82,
      config: SPRING_PRESETS.spatialFast,
      onUpdate: (s) => render(xSpringRef.current?.position ?? 0, xSpringRef.current?.velocity ?? 0, s),
    });

    const xSpring = new SpringAnimator({
      initial: checked ? 24 : 0,
      config: SPRING_PRESETS.spatialFast,
      onUpdate: (x, v) => render(x, v, sizeSpring.position),
    });

    xSpringRef.current = xSpring;
    sizeSpringRef.current = sizeSpring;
    render(checked ? 24 : 0, 0, checked ? 1 : 0.82);

    return () => {
      xSpring.stop();
      sizeSpring.stop();
    };
  }, []);

  useEffect(() => {
    xSpringRef.current?.setTarget(checked ? 24 : 0);
    sizeSpringRef.current?.setTarget(checked ? 1 : 0.82);
  }, [checked]);

  return (
    <div className="adm-row adm-row--between" style={{ width: "100%" }}>
      <div style={{ minWidth: 0, flex: "1 1 180px" }}>
        <div style={{ fontWeight: 600 }}>{label}</div>
        {description ? (
          <div style={{ fontSize: "0.82rem", opacity: 0.78 }}>{description}</div>
        ) : null}
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        className="tp-md3-switch"
        style={{ touchAction: "none" }}
        onPointerDown={(e) => {
          if (e.pointerType === "mouse" && e.button !== 0) return;
          dragRef.current = {
            active: true,
            moved: false,
            suppressClick: false,
            startX: e.clientX,
            startPos: xSpringRef.current?.position ?? (checked ? 24 : 0),
            lastX: e.clientX,
            lastT: performance.now(),
            vel: 0,
          };
          e.currentTarget.setPointerCapture?.(e.pointerId);
          xSpringRef.current?.stop();
          sizeSpringRef.current?.setTarget(1.14);
        }}
        onPointerMove={(e) => {
          const d = dragRef.current;
          if (!d.active) return;
          const dx = e.clientX - d.startX;
          if (Math.abs(dx) > 4) d.moved = true;
          const now = performance.now();
          d.vel = ((e.clientX - d.lastX) / Math.max(1, now - d.lastT)) * 1000;
          d.lastX = e.clientX;
          d.lastT = now;
          const clamped = Math.max(0, Math.min(24, d.startPos + dx));
          if (xSpringRef.current) {
            xSpringRef.current.position = clamped;
          }
          if (thumbRef.current) {
            const stretchX = Math.min(1.25, 1 + Math.abs(d.vel) * 0.0003);
            const squashY = Math.max(0.86, 1 / Math.sqrt(stretchX));
            const s = sizeSpringRef.current?.position ?? 1.1;
            thumbRef.current.style.transform = `translateX(${clamped.toFixed(2)}px) scale(${(s * stretchX).toFixed(3)}, ${(s * squashY).toFixed(3)})`;
          }
        }}
        onPointerUp={(e) => {
          const d = dragRef.current;
          if (!d.active) return;
          d.active = false;
          try {
            e.currentTarget.releasePointerCapture?.(e.pointerId);
          } catch {
            // ignore
          }
          if (d.moved) {
            d.suppressClick = true;
            window.setTimeout(() => {
              dragRef.current.suppressClick = false;
            }, 120);
            const pos = xSpringRef.current?.position ?? (checked ? 24 : 0);
            const next = d.vel > 240 ? true : d.vel < -240 ? false : pos >= 12;
            sizeSpringRef.current?.setTarget(next ? 1 : 0.82);
            xSpringRef.current?.setTarget(next ? 24 : 0);
            if (next !== checked) {
              triggerHaptic("switch");
              onChange(next);
            }
          } else {
            sizeSpringRef.current?.setTarget(checked ? 1 : 0.82);
          }
        }}
        onClick={() => {
          if (dragRef.current.suppressClick) {
            dragRef.current.suppressClick = false;
            return;
          }
          triggerHaptic("switch");
          onChange(!checked);
        }}
      >
        <span className="tp-md3-switch-track">
          <span ref={thumbRef} className="tp-md3-switch-thumb">
            <span className="tp-md3-switch-icon" aria-hidden="true">
              <MaterialIcon name={checked ? "check" : "close"} size={14} />
            </span>
          </span>
        </span>
      </button>
    </div>
  );
}

export function ShapeSelector({
  value,
  onChange,
  includeConcentric = false,
}: {
  value: string;
  onChange: (next: string) => void;
  includeConcentric?: boolean;
}) {
  const options: Array<{ id: string; label: string }> = [
    ...(includeConcentric ? [{ id: "concentric", label: "同心圆角" }] : []),
    ...EXPRESSIVE_SHAPES.map((s) => ({ id: s, label: SHAPE_LABELS[s] })),
  ];

  return (
    <div className="adm-row" style={{ gap: 6 }}>
      {options.map((opt) => {
        const active = value === opt.id;
        return (
          <button
            key={opt.id}
            type="button"
            className="adm-icon-chip-btn"
            style={
              active
                ? {
                    backgroundColor: "var(--md-sys-color-primary-container)",
                    color: "var(--md-sys-color-on-primary-container)",
                    borderColor: "var(--md-sys-color-primary)",
                  }
                : undefined
            }
            onClick={() => {
              triggerHaptic("tap");
              onChange(opt.id);
            }}
          >
            {opt.id !== "concentric" ? (
              <svg width="18" height="18" viewBox="0 0 100 100" aria-hidden="true">
                <path d={getShapePath(opt.id as ExpressiveShape)} fill="currentColor" />
              </svg>
            ) : (
              <MaterialIcon name="image" size={16} />
            )}
            <span>{opt.label.split(" ")[0]}</span>
          </button>
        );
      })}
    </div>
  );
}

const ADMIN_LOADER_SEQ: ExpressiveShape[] = [
  "soft-burst",
  "cookie-8",
  "cookie-12",
  "rounded-diamond",
  "arch",
];

/**
 * Live Android 16 Pulsed Expressive Loading Indicator for React 19 Admin SPA.
 */
export function ExpressiveLoadingSpinner({ label = "加载中..." }: { label?: string }) {
  const svgRef = useRef<SVGSVGElement | null>(null);
  const pathRef = useRef<SVGPathElement | null>(null);

  useEffect(() => {
    const svg = svgRef.current;
    const pathEl = pathRef.current;
    if (!svg || !pathEl) return;

    let shapeIdx = 0;
    let driftDeg = 0;
    let stepTarget = 0;
    let elapsed = 0;
    let fromPts = getShapePoints(ADMIN_LOADER_SEQ[0]!);
    let toPts = getShapePoints(ADMIN_LOADER_SEQ[1]!);

    const morph = new SpringAnimator({
      initial: 0,
      config: { stiffness: 520, dampingRatio: 0.72, restDelta: 0.001, restSpeed: 0.01 },
      onUpdate: (t) => {
        const blended = interpolateShapePoints(fromPts, toPts, Math.max(-0.18, Math.min(1.18, t)));
        pathEl.setAttribute("d", pointsToSvgPath(blended, 1));
      },
    });

    const pulse = new SpringAnimator({
      initial: 0,
      config: { stiffness: 340, dampingRatio: 0.78, restDelta: 0.05, restSpeed: 0.1 },
    });

    const unsub = globalScheduler.subscribe((dt) => {
      if (globalScheduler.isReducedMotion()) return;
      driftDeg += dt * 30;
      svg.style.transform = `rotate(${((driftDeg + pulse.position) % 360).toFixed(2)}deg)`;
      elapsed += dt;
      if (elapsed >= 0.9) {
        elapsed = 0;
        const cur = interpolateShapePoints(fromPts, toPts, Math.max(0, Math.min(1, morph.position)));
        shapeIdx = (shapeIdx + 1) % ADMIN_LOADER_SEQ.length;
        fromPts = cur;
        toPts = getShapePoints(ADMIN_LOADER_SEQ[shapeIdx]!);
        morph.position = 0;
        morph.setTarget(1);
        stepTarget += 68;
        pulse.setTarget(stepTarget);
      }
    });

    return () => {
      unsub();
      morph.stop();
      pulse.stop();
    };
  }, []);

  return (
    <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 12, padding: 28 }}>
      <div className="tp-expressive-loader">
        <svg ref={svgRef} className="tp-loader-svg" viewBox="0 0 100 100">
          <path ref={pathRef} d={getShapePath("soft-burst")} />
        </svg>
      </div>
      <span style={{ fontSize: "0.9rem", opacity: 0.8 }}>{label}</span>
    </div>
  );
}

/**
 * Visual Material Symbols Rounded SVG Icon Picker (32 built-in crisp icons).
 */
export function IconPicker({
  value,
  onChange,
}: {
  value?: string;
  onChange: (next: string | undefined) => void;
}) {
  return (
    <div className="adm-icon-grid" role="radiogroup" aria-label="图标选择器">
      <button
        type="button"
        className="adm-icon-pick-btn"
        data-active={!value ? "true" : "false"}
        title="使用文字徽标"
        onClick={() => {
          triggerHaptic("tap");
          onChange(undefined);
        }}
      >
        <span style={{ fontSize: "0.72rem", fontWeight: 700 }}>无</span>
      </button>
      {PICKABLE_ICON_NAMES.map((name) => {
        const active = value === name;
        return (
          <button
            key={name}
            type="button"
            className="adm-icon-pick-btn"
            data-active={active ? "true" : "false"}
            title={name}
            onClick={() => {
              triggerHaptic("tap");
              onChange(name);
            }}
          >
            <MaterialIcon name={name} size={18} />
          </button>
        );
      })}
    </div>
  );
}
