"use client";

import { getActivePage, useEditor } from "@/store/editor";
import type { ChartData, ChartElement, EditorElement, GridElement, TableElement } from "@/lib/schema";
import { createImageFill, createImage, newId } from "@/lib/factory";
import { slotAt, slotBoxes } from "@/lib/grid";
import { cellAt, colsOf, expandRange, rowsOf, styleCells, type CellRange, type TablePatch } from "@/lib/table";
import { coverPlacement } from "@/lib/imageFilters";
import type { MediaAsset } from "@/lib/media";

/** Page point → element-local point (undoes rotation about the centre). */
export function toLocal(el: EditorElement, px: number, py: number): [number, number] {
  const cx = el.x + el.width / 2;
  const cy = el.y + el.height / 2;
  const a = (-el.rotation * Math.PI) / 180;
  const dx = px - cx;
  const dy = py - cy;
  return [dx * Math.cos(a) - dy * Math.sin(a) + el.width / 2, dx * Math.sin(a) + dy * Math.cos(a) + el.height / 2];
}

const find = (id: string) => getActivePage().elements.find((e) => e.id === id);

// ---------------------------------------------------------------- tables

export const getTable = (id: string) => {
  const el = find(id);
  return el?.type === "table" ? el : null;
};

/** Apply a pure table operation as one undo step. Returns false when the op was refused. */
export function editTable(id: string, op: (t: TableElement) => TablePatch | null, opts?: { coalesce?: string }): boolean {
  const t = getTable(id);
  if (!t || t.locked) return false;
  const patch = op(t);
  if (!patch) return false;
  useEditor.getState().updateElements([id], patch, opts);
  return true;
}

/** Current cell range for the selected table (clamped to its size), or null. */
export function selectedRange(t: TableElement): CellRange | null {
  const sel = useEditor.getState().cellSel;
  if (!sel || sel.id !== t.id) return null;
  const clamp = (v: number, max: number) => Math.max(0, Math.min(max - 1, v));
  const R = rowsOf(t);
  const C = colsOf(t);
  return { r0: clamp(sel.range.r0, R), c0: clamp(sel.range.c0, C), r1: clamp(sel.range.r1, R), c1: clamp(sel.range.c1, C) };
}

/** Anchor (top-left) cell of the selection, or the first cell. */
export function anchorCell(t: TableElement): { r: number; c: number } {
  const r = selectedRange(t);
  if (!r) return { r: 0, c: 0 };
  const n = expandRange(t, r);
  return { r: n.r0, c: n.c0 };
}

/** Style the selected cells (all cells when none are selected) as one step. */
export function styleSelectedCells(id: string, patch: Parameters<typeof styleCells>[2], opts?: { coalesce?: string }) {
  return editTable(id, (t) => styleCells(t, selectedRange(t), patch), opts);
}

export function tableCellAt(t: TableElement, px: number, py: number) {
  const [x, y] = toLocal(t, px, py);
  return cellAt(t, x, y);
}

export function startCellEdit(id: string, r: number, c: number) {
  const s = useEditor.getState();
  s.select([id]);
  s.setCellSel({ id, range: { r0: r, c0: c, r1: r, c1: c } });
  s.setCellEdit({ id, r, c });
}

// ---------------------------------------------------------------- grids

export const getGrid = (id: string) => {
  const el = find(id);
  return el?.type === "grid" ? el : null;
};

/** Top-most unlocked grid slot under a page point. */
export function gridSlotAt(px: number, py: number): { id: string; index: number } | null {
  const els = getActivePage().elements;
  for (let i = els.length - 1; i >= 0; i--) {
    const e = els[i];
    if (e.type !== "grid" || e.locked) continue;
    const [x, y] = toLocal(e, px, py);
    if (x < 0 || y < 0 || x > e.width || y > e.height) continue;
    const index = slotAt(e, x, y);
    if (index !== null) return { id: e.id, index };
  }
  return null;
}

function setSlot(id: string, index: number, value: GridElement["slots"][number]) {
  useEditor.getState().updateElements([id], (e) => {
    if (e.type !== "grid") return {};
    const slots = e.cells.map((_, i) => (i === index ? value : (e.slots[i] ?? null)));
    return { slots };
  });
}

/** Put an image into one slot (one undo step). */
export function fillSlot(id: string, index: number, asset: Pick<MediaAsset, "src" | "width" | "height">) {
  setSlot(id, index, createImageFill(asset.src, asset.width, asset.height));
}

export const clearSlot = (id: string, index: number) => setSlot(id, index, null);

/** "Detach image": the slot's picture becomes a free image over the slot, and the slot empties (one step). */
export function detachSlot(id: string, index: number): string | null {
  const g = getGrid(id);
  const img = g?.slots[index];
  if (!g || !img) return null;
  const b = slotBoxes(g)[index];
  const place = coverPlacement(img.naturalWidth, img.naturalHeight, b, img.scale, img.focusX, img.focusY);
  const image = createImage(img.src, img.naturalWidth, img.naturalHeight, 0, 0, 1e6, 1e6);
  const [cx, cy] = [g.x + b.x + b.width / 2, g.y + b.y + b.height / 2];
  // Crop to what the slot showed.
  const crop = {
    x: Math.max(0, (b.x - place.x) / place.width),
    y: Math.max(0, (b.y - place.y) / place.height),
    width: Math.min(1, b.width / place.width),
    height: Math.min(1, b.height / place.height),
  };
  const out = { ...image, id: newId("el"), x: cx - b.width / 2, y: cy - b.height / 2, width: b.width, height: b.height, crop, adjust: img.adjust, filter: img.filter, flipX: img.flipX, flipY: img.flipY };
  const s = useEditor.getState();
  s.beginGesture();
  setSlot(id, index, null);
  s.addElement(out);
  s.endGesture();
  return out.id;
}

/** Enter pan mode for a filled slot (double-click). */
export function enterSlotPan(id: string, index: number) {
  const g = getGrid(id);
  if (!g || g.locked || !g.slots[index]) return;
  const s = useEditor.getState();
  s.select([id]);
  s.setSlotSel({ id, index });
  s.setPanId(id);
}

export function setSlotZoom(id: string, index: number, scale: number, opts?: { coalesce?: string }) {
  useEditor.getState().updateElements(
    [id],
    (e) => {
      if (e.type !== "grid" || !e.slots[index]) return {};
      const slots = e.slots.map((s, i) => (i === index && s ? { ...s, scale: Math.max(1, Math.min(5, scale)) } : s));
      return { slots };
    },
    opts,
  );
}

// ---------------------------------------------------------------- charts

export const getChart = (id: string) => {
  const el = find(id);
  return el?.type === "chart" ? el : null;
};

export function editChart(id: string, fn: (c: ChartElement) => Partial<ChartElement> | null, opts?: { coalesce?: string }) {
  const c = getChart(id);
  if (!c || c.locked) return;
  const patch = fn(c);
  if (patch) useEditor.getState().updateElements([id], patch, opts);
}

export const editChartData = (id: string, fn: (d: ChartData) => ChartData, opts?: { coalesce?: string }) =>
  editChart(id, (c) => {
    const data = fn(c.data);
    return data === c.data ? null : { data };
  }, opts);
