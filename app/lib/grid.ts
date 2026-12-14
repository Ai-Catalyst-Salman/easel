import type { GridElement, GridRect } from "./schema";

/**
 * Multi-slot photo grids (batch 4B parity §2). Layouts are normalized
 * rectangles; the gap is applied between slots only so the outer edge stays
 * flush with the element box.
 */

export interface GridLayout {
  id: string;
  label: string;
  cells: GridRect[];
  /** Natural aspect of the tile/insert (w / h). */
  aspect: number;
}

const R = (x: number, y: number, w: number, h: number): GridRect => ({ x, y, w, h });
const t3 = 1 / 3;

export const GRID_LAYOUTS: GridLayout[] = [
  { id: "full", label: "1 cell", aspect: 16 / 9, cells: [R(0, 0, 1, 1)] },
  { id: "2-cols", label: "2 cells, side by side", aspect: 16 / 9, cells: [R(0, 0, 0.5, 1), R(0.5, 0, 0.5, 1)] },
  { id: "2-rows", label: "2 cells, stacked", aspect: 1, cells: [R(0, 0, 1, 0.5), R(0, 0.5, 1, 0.5)] },
  { id: "3-cols", label: "3 cells, columns", aspect: 16 / 9, cells: [R(0, 0, t3, 1), R(t3, 0, t3, 1), R(2 * t3, 0, t3, 1)] },
  { id: "3-rows", label: "3 cells, rows", aspect: 16 / 9, cells: [R(0, 0, 1, t3), R(0, t3, 1, t3), R(0, 2 * t3, 1, t3)] },
  { id: "big-left-2", label: "3 cells, one large left", aspect: 16 / 9, cells: [R(0, 0, 0.6, 1), R(0.6, 0, 0.4, 0.5), R(0.6, 0.5, 0.4, 0.5)] },
  { id: "big-top-2", label: "3 cells, one large top", aspect: 1, cells: [R(0, 0, 1, 0.6), R(0, 0.6, 0.5, 0.4), R(0.5, 0.6, 0.5, 0.4)] },
  { id: "2x2", label: "4 cells, 2 × 2", aspect: 1, cells: [R(0, 0, 0.5, 0.5), R(0.5, 0, 0.5, 0.5), R(0, 0.5, 0.5, 0.5), R(0.5, 0.5, 0.5, 0.5)] },
  { id: "big-left-3", label: "4 cells, one large left", aspect: 16 / 9, cells: [R(0, 0, 0.6, 1), R(0.6, 0, 0.4, t3), R(0.6, t3, 0.4, t3), R(0.6, 2 * t3, 0.4, t3)] },
  {
    id: "3x2",
    label: "6 cells, 3 × 2",
    aspect: 3 / 2,
    cells: [R(0, 0, t3, 0.5), R(t3, 0, t3, 0.5), R(2 * t3, 0, t3, 0.5), R(0, 0.5, t3, 0.5), R(t3, 0.5, t3, 0.5), R(2 * t3, 0.5, t3, 0.5)],
  },
  {
    id: "2x3",
    label: "6 cells, 2 × 3",
    aspect: 2 / 3,
    cells: [R(0, 0, 0.5, t3), R(0.5, 0, 0.5, t3), R(0, t3, 0.5, t3), R(0.5, t3, 0.5, t3), R(0, 2 * t3, 0.5, t3), R(0.5, 2 * t3, 0.5, t3)],
  },
  {
    id: "big-4",
    label: "5 cells, one large and four small",
    aspect: 16 / 9,
    cells: [R(0, 0, 0.5, 1), R(0.5, 0, 0.25, 0.5), R(0.75, 0, 0.25, 0.5), R(0.5, 0.5, 0.25, 0.5), R(0.75, 0.5, 0.25, 0.5)],
  },
];

export const gridLayout = (id: string) => GRID_LAYOUTS.find((l) => l.id === id);

const EPS = 1e-6;

export interface SlotBox {
  x: number;
  y: number;
  width: number;
  height: number;
}

/** Slot rectangles in element px: inner edges are inset by gap / 2, outer edges stay flush. */
export function slotBoxes(el: Pick<GridElement, "cells" | "gap" | "width" | "height">): SlotBox[] {
  const half = el.gap / 2;
  return el.cells.map((c) => {
    const l = c.x * el.width + (c.x > EPS ? half : 0);
    const t = c.y * el.height + (c.y > EPS ? half : 0);
    const r = (c.x + c.w) * el.width - (c.x + c.w < 1 - EPS ? half : 0);
    const b = (c.y + c.h) * el.height - (c.y + c.h < 1 - EPS ? half : 0);
    return { x: l, y: t, width: Math.max(1, r - l), height: Math.max(1, b - t) };
  });
}

/** Slot index under an element-local point (gaps return null). */
export function slotAt(el: Pick<GridElement, "cells" | "gap" | "width" | "height">, x: number, y: number): number | null {
  const boxes = slotBoxes(el);
  for (let i = 0; i < boxes.length; i++) {
    const b = boxes[i];
    if (x >= b.x && x <= b.x + b.width && y >= b.y && y <= b.y + b.height) return i;
  }
  return null;
}

/** Corner radius clamped to half the smaller side of the slot. */
export const slotRadius = (el: Pick<GridElement, "cornerRadius">, b: SlotBox) => Math.max(0, Math.min(el.cornerRadius, b.width / 2, b.height / 2));

/** Rounded-rect path for clipping. */
export function roundedRectPath(b: SlotBox, r: number): string {
  if (r <= 0) return `M${b.x},${b.y}h${b.width}v${b.height}h${-b.width}Z`;
  const { x, y, width: w, height: h } = b;
  return `M${x + r},${y}H${x + w - r}A${r},${r} 0 0 1 ${x + w},${y + r}V${y + h - r}A${r},${r} 0 0 1 ${x + w - r},${y + h}H${x + r}A${r},${r} 0 0 1 ${x},${y + h - r}V${y + r}A${r},${r} 0 0 1 ${x + r},${y}Z`;
}

/** Accessible description, mirroring "Grid, N cells". */
export const gridLabel = (n: number) => `Grid, ${n} ${n === 1 ? "cell" : "cells"}`;

/** Gap names as announced ("Spacing thin" for the default). */
export function spacingName(gap: number): string {
  if (gap <= 0) return "none";
  if (gap <= 12) return "thin";
  if (gap <= 32) return "medium";
  return "wide";
}
