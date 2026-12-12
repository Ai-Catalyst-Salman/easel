import type { ShapeElement } from "./schema";

/**
 * Pure geometry for shape elements. Everything is computed inside the
 * element box (0..w, 0..h) inset by half the stroke width so strokes stay
 * inside the selection bounds.
 */

export type ShapeGeometry =
  | { kind: "rect"; x: number; y: number; width: number; height: number; rx: number }
  | { kind: "ellipse"; cx: number; cy: number; rx: number; ry: number }
  | { kind: "path"; d: string; closed: boolean };

const r2 = (n: number) => Math.round(n * 100) / 100;

function polyD(pts: [number, number][]): string {
  return pts.map(([x, y], i) => `${i ? "L" : "M"}${r2(x)} ${r2(y)}`).join(" ") + " Z";
}

/** Regular polygon vertices inscribed in the box, first vertex at the top. */
export function polygonPoints(sides: number, w: number, h: number, inset = 0): [number, number][] {
  const cx = w / 2;
  const cy = h / 2;
  const rx = Math.max(0, w / 2 - inset);
  const ry = Math.max(0, h / 2 - inset);
  return Array.from({ length: sides }, (_, i) => {
    const a = -Math.PI / 2 + (i * 2 * Math.PI) / sides;
    return [cx + rx * Math.cos(a), cy + ry * Math.sin(a)];
  });
}

/** Star vertices alternating outer and inner radius, first point at the top. */
export function starPoints(points: number, innerRatio: number, w: number, h: number, inset = 0): [number, number][] {
  const cx = w / 2;
  const cy = h / 2;
  const rx = Math.max(0, w / 2 - inset);
  const ry = Math.max(0, h / 2 - inset);
  const out: [number, number][] = [];
  for (let i = 0; i < points * 2; i++) {
    const a = -Math.PI / 2 + (i * Math.PI) / points;
    const k = i % 2 === 0 ? 1 : innerRatio;
    out.push([cx + rx * k * Math.cos(a), cy + ry * k * Math.sin(a)]);
  }
  return out;
}

/** Rounded rectangle body with a tail on the bottom edge (speech bubble). */
export function speechBubblePath(w: number, h: number, inset: number, radius: number): string {
  const x0 = inset;
  const y0 = inset;
  const x1 = w - inset;
  const bodyBottom = (h - inset) * 0.78;
  const tailTip = h - inset;
  const r = Math.max(0, Math.min(radius, (x1 - x0) / 2, (bodyBottom - y0) / 2));
  const tailL = x0 + (x1 - x0) * 0.18;
  const tailR = x0 + (x1 - x0) * 0.36;
  const tipX = x0 + (x1 - x0) * 0.14;
  return [
    `M${r2(x0 + r)} ${r2(y0)}`,
    `L${r2(x1 - r)} ${r2(y0)}`,
    `Q${r2(x1)} ${r2(y0)} ${r2(x1)} ${r2(y0 + r)}`,
    `L${r2(x1)} ${r2(bodyBottom - r)}`,
    `Q${r2(x1)} ${r2(bodyBottom)} ${r2(x1 - r)} ${r2(bodyBottom)}`,
    `L${r2(tailR)} ${r2(bodyBottom)}`,
    `L${r2(tipX)} ${r2(tailTip)}`,
    `L${r2(tailL)} ${r2(bodyBottom)}`,
    `L${r2(x0 + r)} ${r2(bodyBottom)}`,
    `Q${r2(x0)} ${r2(bodyBottom)} ${r2(x0)} ${r2(bodyBottom - r)}`,
    `L${r2(x0)} ${r2(y0 + r)}`,
    `Q${r2(x0)} ${r2(y0)} ${r2(x0 + r)} ${r2(y0)}`,
    "Z",
  ].join(" ");
}

/** Geometry for closed/filled shapes. Lines, arrows and dividers are drawn by the renderer. */
export function shapeGeometry(el: Pick<ShapeElement, "shape" | "width" | "height" | "strokeWidth" | "cornerRadius" | "sides" | "points" | "innerRatio">): ShapeGeometry | null {
  const { width: w, height: h } = el;
  const half = el.strokeWidth / 2;
  switch (el.shape) {
    case "rect":
      return {
        kind: "rect",
        x: half,
        y: half,
        width: Math.max(0, w - el.strokeWidth),
        height: Math.max(0, h - el.strokeWidth),
        rx: Math.min(el.cornerRadius, w / 2, h / 2),
      };
    case "ellipse":
      return { kind: "ellipse", cx: w / 2, cy: h / 2, rx: Math.max(0, w / 2 - half), ry: Math.max(0, h / 2 - half) };
    case "triangle":
      return { kind: "path", closed: true, d: polyD([[w / 2, half], [w - half, h - half], [half, h - half]]) };
    case "diamond":
      return { kind: "path", closed: true, d: polyD([[w / 2, half], [w - half, h / 2], [w / 2, h - half], [half, h / 2]]) };
    case "polygon":
      return { kind: "path", closed: true, d: polyD(polygonPoints(el.sides, w, h, half)) };
    case "star":
      return { kind: "path", closed: true, d: polyD(starPoints(el.points, el.innerRatio, w, h, half)) };
    case "speechBubble":
      return { kind: "path", closed: true, d: speechBubblePath(w, h, half, el.cornerRadius || Math.min(w, h) * 0.12) };
    default:
      return null;
  }
}

export function isLineLike(shape: ShapeElement["shape"]): boolean {
  return shape === "line" || shape === "arrow" || shape === "divider";
}

export function dashArray(dash: ShapeElement["strokeDash"], sw: number): string | undefined {
  const w = Math.max(1, sw);
  if (dash === "dashed") return `${w * 3} ${w * 2}`;
  if (dash === "dotted") return `0 ${w * 2}`;
  return undefined;
}

/** SVG gradient vector for a linear angle (0 = left→right, 90 = top→bottom). */
export function linearVector(angle: number) {
  const a = (angle * Math.PI) / 180;
  const dx = Math.cos(a) / 2;
  const dy = Math.sin(a) / 2;
  return { x1: 0.5 - dx, y1: 0.5 - dy, x2: 0.5 + dx, y2: 0.5 + dy };
}

// ---------------------------------------------------------------- catalogue

export type ShapePreset = {
  id: string;
  name: string;
  section: "Basic shapes" | "Polygons" | "Stars" | "Speech bubbles" | "Gradients" | "Lines";
  shape: ShapeElement["shape"];
  props?: Partial<ShapeElement>;
  keywords?: string;
};

export const SHAPE_PRESETS: ShapePreset[] = [
  { id: "square", name: "Square", section: "Basic shapes", shape: "rect", keywords: "rectangle box" },
  { id: "rounded-square", name: "Rounded Square", section: "Basic shapes", shape: "rect", props: { cornerRadius: 48 }, keywords: "rounded rectangle" },
  { id: "circle", name: "Circle", section: "Basic shapes", shape: "ellipse", keywords: "ellipse oval round" },
  { id: "triangle", name: "Triangle", section: "Basic shapes", shape: "triangle" },
  { id: "diamond", name: "Diamond", section: "Basic shapes", shape: "diamond", keywords: "rhombus" },

  { id: "pentagon", name: "Pentagon", section: "Polygons", shape: "polygon", props: { sides: 5 } },
  { id: "hexagon", name: "Hexagon", section: "Polygons", shape: "polygon", props: { sides: 6 } },
  { id: "heptagon", name: "Heptagon", section: "Polygons", shape: "polygon", props: { sides: 7 } },
  { id: "octagon", name: "Octagon", section: "Polygons", shape: "polygon", props: { sides: 8 } },

  { id: "star-4", name: "4-Point Star", section: "Stars", shape: "star", props: { points: 4, innerRatio: 0.4 }, keywords: "sparkle" },
  { id: "star-5", name: "5-Point Star", section: "Stars", shape: "star", props: { points: 5, innerRatio: 0.45 } },
  { id: "star-6", name: "6-Point Star", section: "Stars", shape: "star", props: { points: 6, innerRatio: 0.55 } },
  { id: "star-8", name: "8-Point Star", section: "Stars", shape: "star", props: { points: 8, innerRatio: 0.6 } },
  { id: "starburst", name: "Starburst", section: "Stars", shape: "star", props: { points: 16, innerRatio: 0.78 }, keywords: "badge seal burst" },

  { id: "bubble-rounded", name: "Rounded Speech Bubble", section: "Speech bubbles", shape: "speechBubble", keywords: "callout chat comment" },
  { id: "bubble-square", name: "Square Speech Bubble", section: "Speech bubbles", shape: "speechBubble", props: { cornerRadius: 4 }, keywords: "callout chat comment" },

  {
    id: "gradient-square",
    name: "Linear Gradient Square",
    section: "Gradients",
    shape: "rect",
    props: { cornerRadius: 24, gradient: { type: "linear", angle: 45, stops: [{ offset: 0, color: "#7c3aed" }, { offset: 1, color: "#06b6d4" }] } },
  },
  {
    id: "gradient-circle",
    name: "Radial Gradient Circle",
    section: "Gradients",
    shape: "ellipse",
    props: { gradient: { type: "radial", angle: 90, stops: [{ offset: 0, color: "#fde68a" }, { offset: 1, color: "#f43f5e" }] } },
  },
  {
    id: "gradient-star",
    name: "Gradient Star",
    section: "Gradients",
    shape: "star",
    props: { points: 5, innerRatio: 0.45, gradient: { type: "linear", angle: 90, stops: [{ offset: 0, color: "#facc15" }, { offset: 1, color: "#f97316" }] } },
  },

  { id: "line", name: "Line", section: "Lines", shape: "line" },
  { id: "line-dashed", name: "Dashed Line", section: "Lines", shape: "line", props: { strokeDash: "dashed" } },
  { id: "line-dotted", name: "Dotted Line", section: "Lines", shape: "line", props: { strokeDash: "dotted", strokeWidth: 10 } },
  { id: "arrow", name: "Arrow", section: "Lines", shape: "line", props: { endCap: "arrow" } },
  { id: "double-arrow", name: "Double Arrow", section: "Lines", shape: "line", props: { startCap: "arrow", endCap: "arrow" } },
  { id: "line-circles", name: "Line with Circle Ends", section: "Lines", shape: "line", props: { startCap: "circle", endCap: "circle" }, keywords: "connector" },
  { id: "line-diamond", name: "Line with Diamond Ends", section: "Lines", shape: "line", props: { startCap: "diamond", endCap: "diamond" }, keywords: "connector" },
  { id: "divider", name: "Divider", section: "Lines", shape: "divider", keywords: "separator rule ornament" },
];

export const SHAPE_SECTIONS = ["Basic shapes", "Polygons", "Stars", "Speech bubbles", "Gradients"] as const;

export function searchPresets(query: string, presets = SHAPE_PRESETS): ShapePreset[] {
  const terms = query.toLowerCase().split(/\s+/).filter(Boolean);
  if (!terms.length) return presets;
  return presets.filter((p) => {
    const hay = `${p.name} ${p.section} ${p.shape} ${p.keywords ?? ""}`.toLowerCase();
    return terms.every((t) => hay.includes(t));
  });
}
