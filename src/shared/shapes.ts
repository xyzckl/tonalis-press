import type { ExpressiveShape } from "./types";

export interface Point2D {
  x: number;
  y: number;
}

const SAMPLE_COUNT = 48;
const CENTER = 50;
const BASE_RADIUS = 45;

export const EXPRESSIVE_SHAPES: readonly ExpressiveShape[] = [
  "soft-burst",
  "cookie-8",
  "cookie-12",
  "rounded-diamond",
  "squircle",
  "arch",
  "pill",
] as const;

export const SHAPE_LABELS: Record<ExpressiveShape, string> = {
  "soft-burst": "四叶软星 (Soft Burst)",
  "cookie-8": "八瓣饼干 (Cookie-8)",
  "cookie-12": "十二瓣钝角 (Cookie-12)",
  "rounded-diamond": "圆角菱形 (Diamond)",
  squircle: "超椭圆 (Squircle)",
  arch: "拱形 (Arch)",
  pill: "圆胶囊 (Pill)",
};

/**
 * Computes polar radius for each Expressive MD3 shape at angle theta (radians).
 * Every shape shares identical angular parameterization so continuous morphing
 * between any two shapes is smooth, deterministic, and completely kink-free.
 */
function radiusForShape(shape: ExpressiveShape, theta: number): number {
  const c = Math.cos(theta);
  const s = Math.sin(theta);

  switch (shape) {
    case "soft-burst": {
      // 4-sided obtuse soft clover / burst
      return BASE_RADIUS * (0.83 + 0.16 * Math.cos(4 * (theta + Math.PI / 4)));
    }
    case "cookie-8": {
      // 8-sided scalloped obtuse cookie (Pixel Android 16 style)
      return BASE_RADIUS * (0.9 + 0.095 * Math.cos(8 * theta));
    }
    case "cookie-12": {
      // 12-sided subtle obtuse rounded polygon
      return BASE_RADIUS * (0.935 + 0.06 * Math.cos(12 * theta));
    }
    case "rounded-diamond": {
      // 45-degree rotated superellipse (soft diamond)
      const phi = theta - Math.PI / 4;
      const p = 2.35;
      const denom = Math.pow(
        Math.pow(Math.abs(Math.cos(phi)), p) + Math.pow(Math.abs(Math.sin(phi)), p),
        1 / p,
      );
      return (BASE_RADIUS * 0.96) / denom;
    }
    case "squircle": {
      // Superellipse n=4.2
      const p = 4.2;
      const denom = Math.pow(
        Math.pow(Math.abs(c), p) + Math.pow(Math.abs(s), p),
        1 / p,
      );
      return (BASE_RADIUS * 0.94) / denom;
    }
    case "arch": {
      // Semicircular upper dome + soft flat squircle base
      if (s <= 0) {
        return BASE_RADIUS * 0.94;
      }
      const p = 5.4;
      const denom = Math.pow(
        Math.pow(Math.abs(c), p) + Math.pow(Math.abs(s), p),
        1 / p,
      );
      return (BASE_RADIUS * 0.94) / denom;
    }
    case "pill":
    default:
      return BASE_RADIUS * 0.94;
  }
}

export function sampleShapePoints(shape: ExpressiveShape): Point2D[] {
  const pts: Point2D[] = [];
  for (let i = 0; i < SAMPLE_COUNT; i++) {
    const theta = -Math.PI / 2 + (i * Math.PI * 2) / SAMPLE_COUNT;
    const r = radiusForShape(shape, theta);
    pts.push({
      x: CENTER + r * Math.cos(theta),
      y: CENTER + r * Math.sin(theta),
    });
  }
  return pts;
}

/**
 * Converts a closed ring of points into a smooth Catmull-Rom cubic Bezier SVG path.
 */
export function pointsToSvgPath(points: readonly Point2D[], scale = 1): string {
  const n = points.length;
  if (n < 3) return "";

  const fmt = (v: number) => (v * scale).toFixed(scale < 1 ? 4 : 2);
  const get = (idx: number): Point2D => points[((idx % n) + n) % n]!;

  const p0 = get(0);
  let d = `M ${fmt(p0.x)} ${fmt(p0.y)}`;

  for (let i = 0; i < n; i++) {
    const prev = get(i - 1);
    const curr = get(i);
    const next = get(i + 1);
    const next2 = get(i + 2);

    // Uniform Catmull-Rom to cubic Bezier conversion (tension = 1/6)
    const cp1x = curr.x + (next.x - prev.x) / 6;
    const cp1y = curr.y + (next.y - prev.y) / 6;
    const cp2x = next.x - (next2.x - curr.x) / 6;
    const cp2y = next.y - (next2.y - curr.y) / 6;

    d += ` C ${fmt(cp1x)} ${fmt(cp1y)}, ${fmt(cp2x)} ${fmt(cp2y)}, ${fmt(next.x)} ${fmt(next.y)}`;
  }

  return `${d} Z`;
}

export function interpolateShapePoints(
  from: readonly Point2D[],
  to: readonly Point2D[],
  t: number,
): Point2D[] {
  const n = Math.min(from.length, to.length);
  const result: Point2D[] = new Array(n);
  for (let i = 0; i < n; i++) {
    const a = from[i]!;
    const b = to[i]!;
    result[i] = {
      x: a.x + (b.x - a.x) * t,
      y: a.y + (b.y - a.y) * t,
    };
  }
  return result;
}

const SHAPE_POINTS_CACHE = new Map<ExpressiveShape, Point2D[]>();
const SHAPE_PATH_CACHE = new Map<ExpressiveShape, string>();
const SHAPE_UNIT_PATH_CACHE = new Map<ExpressiveShape, string>();

export function getShapePoints(shape: ExpressiveShape): Point2D[] {
  let pts = SHAPE_POINTS_CACHE.get(shape);
  if (!pts) {
    pts = sampleShapePoints(shape);
    SHAPE_POINTS_CACHE.set(shape, pts);
  }
  return pts;
}

/**
 * Returns an SVG path in viewBox="0 0 100 100".
 */
export function getShapePath(shape: ExpressiveShape): string {
  let path = SHAPE_PATH_CACHE.get(shape);
  if (!path) {
    path = pointsToSvgPath(getShapePoints(shape), 1);
    SHAPE_PATH_CACHE.set(shape, path);
  }
  return path;
}

/**
 * Returns an SVG path normalized to [0..1] for <clipPath clipPathUnits="objectBoundingBox">.
 */
export function getShapeClipPath(shape: ExpressiveShape): string {
  let path = SHAPE_UNIT_PATH_CACHE.get(shape);
  if (!path) {
    path = pointsToSvgPath(getShapePoints(shape), 0.01);
    SHAPE_UNIT_PATH_CACHE.set(shape, path);
  }
  return path;
}

/**
 * Returns the adjacent expressive polygon shape for hover morph transitions.
 */
export function getNeighborShape(shape: ExpressiveShape): ExpressiveShape {
  const cycle: ExpressiveShape[] = [
    "soft-burst",
    "cookie-8",
    "cookie-12",
    "rounded-diamond",
    "squircle",
    "arch",
    "pill",
  ];
  const idx = cycle.indexOf(shape);
  return cycle[(idx + 1) % cycle.length] ?? "cookie-8";
}

/**
 * Generates shared <svg> clipPath definitions for all Expressive MD3 shapes,
 * embedded once in the SSR document for zero-JS first-paint clipping.
 */
export function renderExpressiveClipDefsSvg(): string {
  const defs = EXPRESSIVE_SHAPES.map(
    (shape) =>
      `<clipPath id="tp-clip-${shape}" clipPathUnits="objectBoundingBox"><path d="${getShapeClipPath(shape)}"/></clipPath>`,
  ).join("");
  return `<svg width="0" height="0" aria-hidden="true" focusable="false" style="position:absolute;width:0;height:0;overflow:hidden;pointer-events:none"><defs>${defs}</defs></svg>`;
}
