import type { ExpressiveShape } from "./types";

export interface Point2D {
  x: number;
  y: number;
}

const SAMPLE_COUNT = 64;
const CENTER = 50;
const BASE_RADIUS = 45;

export const EXPRESSIVE_SHAPES: readonly ExpressiveShape[] = [
  "soft-burst",
  "cookie-4",
  "cookie-7",
  "cookie-8",
  "cookie-9",
  "cookie-12",
  "clover-4",
  "rounded-diamond",
  "squircle",
  "arch",
  "slanted",
  "pill",
] as const;

export const SHAPE_LABELS: Record<ExpressiveShape, string> = {
  "soft-burst": "四叶软星",
  "cookie-4": "四瓣饼干",
  "cookie-7": "七瓣饼干",
  "cookie-8": "八瓣饼干",
  "cookie-9": "九瓣饼干",
  "cookie-12": "十二瓣钝角",
  "clover-4": "四叶草",
  "rounded-diamond": "圆角菱形",
  squircle: "超椭圆",
  arch: "拱形",
  slanted: "斜切超椭圆",
  pill: "圆胶囊",
};

/**
 * Analytic 64-point periodic parameterization of 12 Android 16 Material 3 Expressive shapes.
 * Shared starting angle (-PI/2 = 12 o'clock) with vertical mirror symmetry (`alpha = theta + PI/2`)
 * guarantees EVERY shape (including odd-petal cookie-7 & cookie-9) is balanced left-to-right
 * and morphs smoothly without ever sprouting a lopsided corner.
 */
function sampleShapePointAt(shape: ExpressiveShape, theta: number): Point2D {
  const c = Math.cos(theta);
  const s = Math.sin(theta);
  // alpha = 0 at 12 o'clock (-PI/2): guarantees exact left-right bilateral symmetry for ALL N-petal shapes
  const alpha = theta + Math.PI / 2;

  if (shape === "slanted") {
    // Expressive Android 16 slanted rounded parallelogram/squircle
    const p = 4.6;
    const denom = Math.pow(Math.pow(Math.abs(c), p) + Math.pow(Math.abs(s), p), 1 / p);
    const r = (BASE_RADIUS * 0.9) / denom;
    const rawX = r * c;
    const rawY = r * s;
    return {
      x: CENTER + rawX - rawY * 0.17,
      y: CENTER + rawY * 0.96,
    };
  }

  let r: number;
  switch (shape) {
    case "soft-burst":
      r = BASE_RADIUS * (0.885 + 0.11 * Math.cos(4 * (alpha + Math.PI / 4)));
      break;
    case "cookie-4":
      r = BASE_RADIUS * (0.87 + 0.12 * Math.cos(4 * alpha));
      break;
    case "cookie-7":
      r = BASE_RADIUS * (0.9 + 0.095 * Math.cos(7 * alpha));
      break;
    case "cookie-8":
      r = BASE_RADIUS * (0.905 + 0.092 * Math.cos(8 * alpha));
      break;
    case "cookie-9":
      r = BASE_RADIUS * (0.915 + 0.08 * Math.cos(9 * alpha));
      break;
    case "cookie-12":
      r = BASE_RADIUS * (0.94 + 0.058 * Math.cos(12 * alpha));
      break;
    case "clover-4":
      // Deeper obtuse 4-petal Android 16 Clover (aligned symmetrically at 12/3/6/9 o'clock)
      r = BASE_RADIUS * (0.76 + 0.22 * Math.pow(Math.abs(Math.cos(2 * alpha)), 0.85));
      break;
    case "rounded-diamond": {
      const phi = theta - Math.PI / 4;
      const p = 2.35;
      const denom = Math.pow(
        Math.pow(Math.abs(Math.cos(phi)), p) + Math.pow(Math.abs(Math.sin(phi)), p),
        1 / p,
      );
      r = (BASE_RADIUS * 0.96) / denom;
      break;
    }
    case "squircle": {
      const p = 4.2;
      const denom = Math.pow(Math.pow(Math.abs(c), p) + Math.pow(Math.abs(s), p), 1 / p);
      r = (BASE_RADIUS * 0.94) / denom;
      break;
    }
    case "arch": {
      if (s <= 0) {
        r = BASE_RADIUS * 0.94;
      } else {
        const p = 5.4;
        const denom = Math.pow(Math.pow(Math.abs(c), p) + Math.pow(Math.abs(s), p), 1 / p);
        r = (BASE_RADIUS * 0.94) / denom;
      }
      break;
    }
    case "pill":
    default:
      r = BASE_RADIUS * 0.94;
      break;
  }

  return {
    x: CENTER + r * c,
    y: CENTER + r * s,
  };
}

export function sampleShapePoints(shape: ExpressiveShape): Point2D[] {
  const pts: Point2D[] = [];
  for (let i = 0; i < SAMPLE_COUNT; i++) {
    const theta = -Math.PI / 2 + (i * Math.PI * 2) / SAMPLE_COUNT;
    pts.push(sampleShapePointAt(shape, theta));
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
const SHAPE_CSS_POLYGON_CACHE = new Map<ExpressiveShape, string>();

export function getShapePoints(shape: ExpressiveShape): Point2D[] {
  let pts = SHAPE_POINTS_CACHE.get(shape);
  if (!pts) {
    pts = sampleShapePoints(shape);
    SHAPE_POINTS_CACHE.set(shape, pts);
  }
  return pts;
}

export function getShapePath(shape: ExpressiveShape): string {
  let path = SHAPE_PATH_CACHE.get(shape);
  if (!path) {
    path = pointsToSvgPath(getShapePoints(shape), 1);
    SHAPE_PATH_CACHE.set(shape, path);
  }
  return path;
}

export function getShapeClipPath(shape: ExpressiveShape): string {
  let path = SHAPE_UNIT_PATH_CACHE.get(shape);
  if (!path) {
    path = pointsToSvgPath(getShapePoints(shape), 0.01);
    SHAPE_UNIT_PATH_CACHE.set(shape, path);
  }
  return path;
}

/**
 * Generates a pure CSS `polygon(x% y%, ...)` clip-path directly from the 64-point shape contour.
 * Unlike SVG `url(#clipPath)` on 0x0 hidden SVGs, CSS `polygon()` works 100% reliably on iOS Safari,
 * macOS Safari, Chrome, and Firefox without ever hiding Logo or Avatar images.
 */
export function getShapeCssPolygon(shape: ExpressiveShape): string {
  let poly = SHAPE_CSS_POLYGON_CACHE.get(shape);
  if (!poly) {
    const pts = getShapePoints(shape);
    poly = `polygon(${pts.map((p) => `${p.x.toFixed(2)}% ${p.y.toFixed(2)}%`).join(",")})`;
    SHAPE_CSS_POLYGON_CACHE.set(shape, poly);
  }
  return poly;
}

/**
 * Symmetry-compatible 4-fold/harmonic morph sequence for rotating Android 16 loaders & Hero avatars.
 * Every transition shares exact rotational symmetry — zero wobble, zero stray corner!
 */
export const SYMMETRIC_LOADER_SEQUENCE: readonly ExpressiveShape[] = [
  "soft-burst",
  "cookie-8",
  "pill",
  "clover-4",
  "cookie-12",
  "squircle",
  "rounded-diamond",
] as const;

/**
 * Harmonic symmetry-preserving hover morph partners.
 * NEVER morphs N-petal -> (N+1)-petal (which sprouts ONE asymmetric extra corner!);
 * every pair preserves rotational or mirror symmetry at every intermediate frame t.
 */
const HARMONIC_MORPH_PAIR: Record<ExpressiveShape, ExpressiveShape> = {
  "soft-burst": "cookie-4",
  "cookie-4": "squircle",
  "cookie-7": "pill",
  "cookie-8": "squircle",
  "cookie-9": "pill",
  "cookie-12": "pill",
  "clover-4": "soft-burst",
  "rounded-diamond": "squircle",
  squircle: "pill",
  arch: "pill",
  slanted: "squircle",
  pill: "squircle",
};

export function getNeighborShape(shape: ExpressiveShape): ExpressiveShape {
  return HARMONIC_MORPH_PAIR[shape] ?? "pill";
}

export function renderExpressiveClipDefsSvg(): string {
  const defs = EXPRESSIVE_SHAPES.map(
    (shape) =>
      `<clipPath id="tp-clip-${shape}" clipPathUnits="objectBoundingBox"><path d="${getShapeClipPath(shape)}"/></clipPath>`,
  ).join("");
  return `<svg width="0" height="0" aria-hidden="true" focusable="false" style="position:absolute;width:0;height:0;overflow:hidden;pointer-events:none"><defs>${defs}</defs></svg>`;
}
