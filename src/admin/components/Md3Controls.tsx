import React, { useEffect, useRef } from "react";
import { EXPRESSIVE_SHAPES, SHAPE_LABELS, getShapePath } from "../../shared/shapes";
import type { ExpressiveShape } from "../../shared/types";
import { SPRING_PRESETS, SpringAnimator } from "../../client/engine/spring";
import { triggerHaptic } from "../../client/engine/haptics";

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
  const springRef = useRef<SpringAnimator | null>(null);

  useEffect(() => {
    const spring = new SpringAnimator({
      initial: checked ? 24 : 0,
      config: SPRING_PRESETS.spatialFast,
      onUpdate: (x, v) => {
        if (!thumbRef.current) return;
        const stretchX = Math.min(1.26, 1 + Math.abs(v) * 0.00055);
        const squashY = Math.max(0.86, 1 / Math.sqrt(stretchX));
        thumbRef.current.style.transform = `translateX(${x.toFixed(2)}px) scale(${stretchX.toFixed(3)}, ${squashY.toFixed(3)})`;
      },
    });
    springRef.current = spring;
    if (thumbRef.current) {
      thumbRef.current.style.transform = `translateX(${checked ? 24 : 0}px)`;
    }
    return () => spring.stop();
  }, []);

  useEffect(() => {
    springRef.current?.setTarget(checked ? 24 : 0);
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
        onClick={() => {
          triggerHaptic("switch");
          onChange(!checked);
        }}
      >
        <span className="tp-md3-switch-track">
          <span ref={thumbRef} className="tp-md3-switch-thumb">
            <span className="tp-md3-switch-icon" aria-hidden="true">
              {checked ? "✓" : "×"}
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
              <span>▢</span>
            )}
            <span>{opt.label.split(" ")[0]}</span>
          </button>
        );
      })}
    </div>
  );
}

export function ExpressiveLoadingSpinner({ label = "加载中..." }: { label?: string }) {
  return (
    <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 12, padding: 28 }}>
      <div className="tp-expressive-loader">
        <svg className="tp-loader-svg" viewBox="0 0 100 100">
          <path d={getShapePath("cookie-8")} />
        </svg>
      </div>
      <span style={{ fontSize: "0.9rem", opacity: 0.8 }}>{label}</span>
    </div>
  );
}
