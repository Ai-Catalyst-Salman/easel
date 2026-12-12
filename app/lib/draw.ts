/**
 * Freehand stroke maths: simplification, smoothing and hit testing.
 * Points are flattened [x0, y0, x1, y1, ...] arrays.
 */

export type Brush = "pen" | "marker" | "highlighter" | "eraser";
export type InkBrush = Exclude<Brush, "eraser">;

export interface BrushSettings {
  color: string;
  /** 1..100 (UI "Weight"). */
  weight: number;
  /** 1..100 (UI "Transparency", 100 = solid). */
  opacity: number;
}

/** Defaults from the parity capture (pen: weight 4, opacity 100, #0571d3). */
export const DEFAULT_BRUSHES: Record<Brush, BrushSettings> = {
  pen: { color: "#0571d3", weight: 4, opacity: 100 },
  marker: { color: "#e11d48", weight: 8, opacity: 100 },
  highlighter: { color: "#fde047", weight: 24, opacity: 45 },
  eraser: { color: "#000000", weight: 16, opacity: 100 },
};

/** Logical stroke width (page units) for a brush weight at a given zoom. */
export function strokeWidthFor(brush: InkBrush, weight: number): number {
  const k = brush === "marker" ? 2 : brush === "highlighter" ? 2.5 : 1;
  return Math.max(0.5, weight * k);
}

function perpDist(px: number, py: number, ax: number, ay: number, bx: number, by: number): number {
  const dx = bx - ax;
  const dy = by - ay;
  const len2 = dx * dx + dy * dy;
  if (len2 === 0) return Math.hypot(px - ax, py - ay);
  const t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / len2));
  return Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
}

/** Ramer–Douglas–Peucker simplification (iterative). */
export function simplify(points: number[], tolerance: number): number[] {
  const n = points.length / 2;
  if (n <= 2 || tolerance <= 0) return points.slice();
  const keep = new Uint8Array(n);
  keep[0] = keep[n - 1] = 1;
  const stack: [number, number][] = [[0, n - 1]];
  while (stack.length) {
    const [a, b] = stack.pop()!;
    let maxD = 0;
    let idx = -1;
    for (let i = a + 1; i < b; i++) {
      const d = perpDist(points[i * 2], points[i * 2 + 1], points[a * 2], points[a * 2 + 1], points[b * 2], points[b * 2 + 1]);
      if (d > maxD) {
        maxD = d;
        idx = i;
      }
    }
    if (idx >= 0 && maxD > tolerance) {
      keep[idx] = 1;
      stack.push([a, idx], [idx, b]);
    }
  }
  const out: number[] = [];
  for (let i = 0; i < n; i++) if (keep[i]) out.push(points[i * 2], points[i * 2 + 1]);
  return out;
}

const r1 = (n: number) => Math.round(n * 10) / 10;

/**
 * Smooth path: quadratic Béziers through segment midpoints, using each
 * sampled point as the control point. A single point becomes a dot.
 */
export function smoothPath(points: number[]): string {
  const n = points.length / 2;
  if (n === 0) return "";
  const x = (i: number) => r1(points[i * 2]);
  const y = (i: number) => r1(points[i * 2 + 1]);
  if (n === 1) return `M${x(0)} ${y(0)} L${x(0)} ${y(0)}`;
  if (n === 2) return `M${x(0)} ${y(0)} L${x(1)} ${y(1)}`;
  let d = `M${x(0)} ${y(0)}`;
  for (let i = 1; i < n - 1; i++) {
    const mx = r1((points[i * 2] + points[i * 2 + 2]) / 2);
    const my = r1((points[i * 2 + 1] + points[i * 2 + 3]) / 2);
    d += ` Q${x(i)} ${y(i)} ${mx} ${my}`;
  }
  d += ` L${x(n - 1)} ${y(n - 1)}`;
  return d;
}

export interface NormalizedStroke {
  x: number;
  y: number;
  width: number;
  height: number;
  /** Points relative to (x, y). */
  points: number[];
}

/** Bounding box (padded by half the stroke width) and local points. */
export function normalizeStroke(points: number[], strokeWidth: number): NormalizedStroke {
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (let i = 0; i < points.length; i += 2) {
    minX = Math.min(minX, points[i]);
    maxX = Math.max(maxX, points[i]);
    minY = Math.min(minY, points[i + 1]);
    maxY = Math.max(maxY, points[i + 1]);
  }
  const pad = strokeWidth / 2 + 1;
  const x = minX - pad;
  const y = minY - pad;
  const local: number[] = [];
  for (let i = 0; i < points.length; i += 2) local.push(r1(points[i] - x), r1(points[i + 1] - y));
  return { x: r1(x), y: r1(y), width: Math.max(1, r1(maxX - minX + pad * 2)), height: Math.max(1, r1(maxY - minY + pad * 2)), points: local };
}

/** Map a page point into a path element's local (view box) space, undoing rotation and scale. */
export function toLocal(
  el: { x: number; y: number; width: number; height: number; rotation: number; baseWidth: number; baseHeight: number },
  px: number,
  py: number,
): [number, number] {
  const cx = el.x + el.width / 2;
  const cy = el.y + el.height / 2;
  const a = (-el.rotation * Math.PI) / 180;
  const dx = px - cx;
  const dy = py - cy;
  const rx = dx * Math.cos(a) - dy * Math.sin(a) + el.width / 2;
  const ry = dx * Math.sin(a) + dy * Math.cos(a) + el.height / 2;
  return [(rx * el.baseWidth) / el.width, (ry * el.baseHeight) / el.height];
}

/** True when any eraser point comes within `radius` (+ half the stroke width) of the stroke. */
export function strokeHit(
  el: { x: number; y: number; width: number; height: number; rotation: number; baseWidth: number; baseHeight: number; points: number[]; strokeWidth: number },
  eraser: number[],
  radius: number,
): boolean {
  const scale = Math.max(el.width / el.baseWidth, el.height / el.baseHeight);
  const reach = radius / scale + el.strokeWidth / 2;
  const pts = el.points;
  for (let e = 0; e < eraser.length; e += 2) {
    const [lx, ly] = toLocal(el, eraser[e], eraser[e + 1]);
    if (lx < -reach || ly < -reach || lx > el.baseWidth + reach || ly > el.baseHeight + reach) continue;
    if (pts.length === 2 && Math.hypot(lx - pts[0], ly - pts[1]) <= reach) return true;
    for (let i = 0; i + 3 < pts.length; i += 2) {
      if (perpDist(lx, ly, pts[i], pts[i + 1], pts[i + 2], pts[i + 3]) <= reach) return true;
    }
  }
  return false;
}
