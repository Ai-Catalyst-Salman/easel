import type { TableBorders, TableCell, TableEdge, TableElement, TableMerge } from "./schema";
import { TABLE_MAX_COLS, TABLE_MAX_ROWS } from "./schema";

/**
 * Pure table model operations (batch 4B parity §1). Every function returns a
 * patch for the table element; the store applies it as one undo step.
 */

export type TablePatch = Partial<Pick<TableElement, "cells" | "colWidths" | "rowHeights" | "merges" | "borders" | "padding" | "height" | "width">>;

export interface CellRange {
  r0: number;
  c0: number;
  r1: number;
  c1: number;
}

export const emptyCell = (): TableCell => ({ text: "", fill: "transparent" });

export const rowsOf = (t: Pick<TableElement, "cells">) => t.cells.length;
export const colsOf = (t: Pick<TableElement, "cells">) => t.cells[0]?.length ?? 0;

export const evenFractions = (n: number) => Array.from({ length: n }, () => 1 / n);

/** Rescale fractions so they sum to exactly 1. */
export function normalize(fr: number[]): number[] {
  const sum = fr.reduce((a, b) => a + b, 0) || 1;
  return fr.map((f) => f / sum);
}

export function normRange(r: CellRange): CellRange {
  return { r0: Math.min(r.r0, r.r1), c0: Math.min(r.c0, r.c1), r1: Math.max(r.r0, r.r1), c1: Math.max(r.c0, r.c1) };
}

// ---------------------------------------------------------------- merges

/** Merge that starts at (r, c), if any. */
export const mergeAt = (t: Pick<TableElement, "merges">, r: number, c: number) => t.merges.find((m) => m.r === r && m.c === c);

/** The merge covering (r, c) (including its anchor), if any. */
export function mergeCovering(t: Pick<TableElement, "merges">, r: number, c: number): TableMerge | undefined {
  return t.merges.find((m) => r >= m.r && r < m.r + m.rs && c >= m.c && c < m.c + m.cs);
}

/** Cells hidden under another cell's merge. */
export function isCovered(t: Pick<TableElement, "merges">, r: number, c: number): boolean {
  const m = mergeCovering(t, r, c);
  return !!m && !(m.r === r && m.c === c);
}

/** Grow a range until it contains every merge it touches (selections snap to whole merged cells). */
export function expandRange(t: Pick<TableElement, "merges">, range: CellRange): CellRange {
  let r = normRange(range);
  for (let guard = 0; guard < 50; guard++) {
    let changed = false;
    for (const m of t.merges) {
      const hit = m.r <= r.r1 && m.r + m.rs - 1 >= r.r0 && m.c <= r.c1 && m.c + m.cs - 1 >= r.c0;
      if (!hit) continue;
      const n = { r0: Math.min(r.r0, m.r), c0: Math.min(r.c0, m.c), r1: Math.max(r.r1, m.r + m.rs - 1), c1: Math.max(r.c1, m.c + m.cs - 1) };
      if (n.r0 !== r.r0 || n.c0 !== r.c0 || n.r1 !== r.r1 || n.c1 !== r.c1) {
        r = n;
        changed = true;
      }
    }
    if (!changed) break;
  }
  return r;
}

/** Merge a rectangle into one cell; texts join with newlines into the top-left cell. */
export function mergeCells(t: TableElement, range: CellRange): TablePatch | null {
  const r = expandRange(t, range);
  if (r.r0 === r.r1 && r.c0 === r.c1) return null;
  const texts: string[] = [];
  for (let i = r.r0; i <= r.r1; i++) for (let j = r.c0; j <= r.c1; j++) if (t.cells[i][j].text.trim()) texts.push(t.cells[i][j].text);
  const cells = t.cells.map((row, i) =>
    row.map((cell, j) => {
      if (i < r.r0 || i > r.r1 || j < r.c0 || j > r.c1) return cell;
      return i === r.r0 && j === r.c0 ? { ...cell, text: texts.join("\n") } : { ...cell, text: "" };
    }),
  );
  const merges = t.merges.filter((m) => !(m.r >= r.r0 && m.r <= r.r1 && m.c >= r.c0 && m.c <= r.c1));
  merges.push({ r: r.r0, c: r.c0, rs: r.r1 - r.r0 + 1, cs: r.c1 - r.c0 + 1 });
  return { cells, merges };
}

/** Remove every merge anchored inside the range. */
export function unmergeCells(t: TableElement, range: CellRange): TablePatch | null {
  const r = expandRange(t, range);
  const merges = t.merges.filter((m) => !(m.r >= r.r0 && m.r <= r.r1 && m.c >= r.c0 && m.c <= r.c1));
  return merges.length === t.merges.length ? null : { merges };
}

/** True when the range (expanded) contains at least one merge anchor. */
export const hasMergeIn = (t: TableElement, range: CellRange) => {
  const r = expandRange(t, range);
  return t.merges.some((m) => m.r >= r.r0 && m.r <= r.r1 && m.c >= r.c0 && m.c <= r.c1);
};

/** Adjust merges after inserting (delta 1) or deleting (delta -1) row/col `at`. */
function shiftMerges(merges: TableMerge[], axis: "r" | "c", at: number, delta: 1 | -1): TableMerge[] {
  const span = axis === "r" ? "rs" : "cs";
  const out: TableMerge[] = [];
  for (const m of merges) {
    const start = m[axis];
    const end = start + m[span] - 1;
    const n = { ...m };
    if (delta === 1) {
      if (at <= start) n[axis] = start + 1;
      else if (at <= end) n[span] = m[span] + 1;
    } else {
      if (at < start) n[axis] = start - 1;
      else if (at <= end) n[span] = m[span] - 1;
      if (n[span] < 1) continue;
    }
    if (n.rs * n.cs > 1) out.push(n);
  }
  return out;
}

// ---------------------------------------------------------------- rows / columns

/** Insert a row at index `at` (0..rows). New rows copy fills of the neighbour; height is the average row. */
export function addRow(t: TableElement, at: number): TablePatch | null {
  const rows = rowsOf(t);
  if (rows >= TABLE_MAX_ROWS) return null;
  at = Math.max(0, Math.min(rows, at));
  const ref = t.cells[Math.min(at, rows - 1)];
  const newRow = ref.map((c) => ({ ...emptyCell(), fill: c.fill, color: c.color, bold: c.bold, italic: c.italic, align: c.align }));
  const cells = [...t.cells.slice(0, at), newRow, ...t.cells.slice(at)];
  const share = 1 / rows;
  const rowHeights = normalize([...t.rowHeights.slice(0, at), share, ...t.rowHeights.slice(at)]);
  return { cells, rowHeights, merges: shiftMerges(t.merges, "r", at, 1), height: Math.round(t.height * (1 + share) * 100) / 100 };
}

export function deleteRow(t: TableElement, at: number): TablePatch | null {
  const rows = rowsOf(t);
  if (rows <= 1 || at < 0 || at >= rows) return null;
  const removed = t.rowHeights[at];
  return {
    cells: t.cells.filter((_, i) => i !== at),
    rowHeights: normalize(t.rowHeights.filter((_, i) => i !== at)),
    merges: shiftMerges(t.merges, "r", at, -1),
    height: Math.max(8, Math.round(t.height * (1 - removed) * 100) / 100),
  };
}

export function addColumn(t: TableElement, at: number): TablePatch | null {
  const cols = colsOf(t);
  if (cols >= TABLE_MAX_COLS) return null;
  at = Math.max(0, Math.min(cols, at));
  const src = Math.min(at, cols - 1);
  const cells = t.cells.map((row) => {
    const ref = row[src];
    return [...row.slice(0, at), { ...emptyCell(), fill: ref.fill, color: ref.color, bold: ref.bold, italic: ref.italic, align: ref.align }, ...row.slice(at)];
  });
  const share = 1 / cols;
  const colWidths = normalize([...t.colWidths.slice(0, at), share, ...t.colWidths.slice(at)]);
  return { cells, colWidths, merges: shiftMerges(t.merges, "c", at, 1), width: Math.round(t.width * (1 + share) * 100) / 100 };
}

export function deleteColumn(t: TableElement, at: number): TablePatch | null {
  const cols = colsOf(t);
  if (cols <= 1 || at < 0 || at >= cols) return null;
  const removed = t.colWidths[at];
  return {
    cells: t.cells.map((row) => row.filter((_, j) => j !== at)),
    colWidths: normalize(t.colWidths.filter((_, j) => j !== at)),
    merges: shiftMerges(t.merges, "c", at, -1),
    width: Math.max(8, Math.round(t.width * (1 - removed) * 100) / 100),
  };
}

/** Row/column moves are refused when a merge crosses the swapped lines. */
function crossesMerge(t: TableElement, axis: "r" | "c", a: number, b: number) {
  const span = axis === "r" ? "rs" : "cs";
  return t.merges.some((m) => {
    const s = m[axis];
    const e = s + m[span] - 1;
    const inA = a >= s && a <= e;
    const inB = b >= s && b <= e;
    return inA !== inB || (inA && inB);
  });
}

export function moveRow(t: TableElement, from: number, delta: -1 | 1): TablePatch | null {
  const to = from + delta;
  if (to < 0 || to >= rowsOf(t) || crossesMerge(t, "r", from, to)) return null;
  const cells = [...t.cells];
  [cells[from], cells[to]] = [cells[to], cells[from]];
  const rowHeights = [...t.rowHeights];
  [rowHeights[from], rowHeights[to]] = [rowHeights[to], rowHeights[from]];
  const merges = t.merges.map((m) => (m.r === from ? { ...m, r: to } : m.r === to ? { ...m, r: from } : m));
  return { cells, rowHeights, merges };
}

export function moveColumn(t: TableElement, from: number, delta: -1 | 1): TablePatch | null {
  const to = from + delta;
  if (to < 0 || to >= colsOf(t) || crossesMerge(t, "c", from, to)) return null;
  const cells = t.cells.map((row) => {
    const r = [...row];
    [r[from], r[to]] = [r[to], r[from]];
    return r;
  });
  const colWidths = [...t.colWidths];
  [colWidths[from], colWidths[to]] = [colWidths[to], colWidths[from]];
  const merges = t.merges.map((m) => (m.c === from ? { ...m, c: to } : m.c === to ? { ...m, c: from } : m));
  return { cells, colWidths, merges };
}

/** Drag the line between track `i` and `i+1` by `deltaFraction`; each track keeps ≥ 4 %. */
export function resizeTrack(fr: number[], i: number, deltaFraction: number, min = 0.04): number[] {
  if (i < 0 || i >= fr.length - 1) return fr;
  const pair = fr[i] + fr[i + 1];
  const a = Math.max(min, Math.min(pair - min, fr[i] + deltaFraction));
  const out = [...fr];
  out[i] = a;
  out[i + 1] = pair - a;
  return out;
}

// ---------------------------------------------------------------- cells

export function setCellText(t: TableElement, r: number, c: number, text: string): TablePatch | null {
  if (!t.cells[r]?.[c] || t.cells[r][c].text === text) return null;
  return { cells: t.cells.map((row, i) => (i !== r ? row : row.map((cell, j) => (j === c ? { ...cell, text: text.slice(0, 5000) } : cell)))) };
}

/** Apply a style patch to every cell in the range (or all cells when range is null). */
export function styleCells(t: TableElement, range: CellRange | null, patch: Partial<Omit<TableCell, "text">>): TablePatch {
  const r = range ? expandRange(t, range) : { r0: 0, c0: 0, r1: rowsOf(t) - 1, c1: colsOf(t) - 1 };
  return {
    cells: t.cells.map((row, i) => row.map((cell, j) => (i >= r.r0 && i <= r.r1 && j >= r.c0 && j <= r.c1 ? { ...cell, ...patch } : cell))),
  };
}

/** Next/previous editable (non-covered) cell in reading order, for Tab / Shift+Tab. */
export function stepCell(t: TableElement, r: number, c: number, dir: 1 | -1): { r: number; c: number } | null {
  const cols = colsOf(t);
  let k = r * cols + c;
  const total = rowsOf(t) * cols;
  for (;;) {
    k += dir;
    if (k < 0 || k >= total) return null;
    const rr = Math.floor(k / cols);
    const cc = k % cols;
    if (!isCovered(t, rr, cc)) return { r: rr, c: cc };
  }
}

// ---------------------------------------------------------------- borders

export const BORDER_SCOPES = [
  { id: "all", label: "All borders", edges: ["top", "bottom", "left", "right", "innerH", "innerV"] },
  { id: "outer", label: "Outer borders", edges: ["top", "bottom", "left", "right"] },
  { id: "inner", label: "Inner borders", edges: ["innerH", "innerV"] },
  { id: "top", label: "Top borders", edges: ["top"] },
  { id: "innerH", label: "Horizontal inner borders", edges: ["innerH"] },
  { id: "bottom", label: "Bottom borders", edges: ["bottom"] },
  { id: "left", label: "Left borders", edges: ["left"] },
  { id: "innerV", label: "Vertical inner borders", edges: ["innerV"] },
  { id: "right", label: "Right borders", edges: ["right"] },
] as const satisfies readonly { id: string; label: string; edges: readonly (keyof TableBorders)[] }[];
export type BorderScope = (typeof BORDER_SCOPES)[number]["id"];

export function setBorders(t: TableElement, scope: BorderScope, patch: Partial<TableEdge>): TablePatch {
  const edges = BORDER_SCOPES.find((s) => s.id === scope)!.edges;
  const borders = { ...t.borders };
  for (const e of edges) borders[e] = { ...borders[e], ...patch };
  return { borders };
}

/** Representative edge for a scope (the first edge in it). */
export const scopeEdge = (t: TableElement, scope: BorderScope): TableEdge => t.borders[BORDER_SCOPES.find((s) => s.id === scope)!.edges[0]];

/** CSS border value for an edge (none when weight 0 or style none). */
export function edgeCss(e: TableEdge): string {
  if (e.style === "none" || e.width <= 0) return "none";
  const style = e.style === "solid" ? "solid" : e.style === "dots" ? "dotted" : "dashed";
  return `${e.width}px ${style} ${e.color}`;
}

/** SVG stroke-dasharray for an edge style (matches CSS within a pixel). */
export function edgeDash(e: TableEdge): string | undefined {
  const w = Math.max(1, e.width);
  if (e.style === "long-dash") return `${w * 4} ${w * 2}`;
  if (e.style === "short-dash") return `${w * 2} ${w * 2}`;
  if (e.style === "dots") return `0.01 ${w * 2}`;
  return undefined;
}

// ---------------------------------------------------------------- layout

export interface CellBox {
  r: number;
  c: number;
  x: number;
  y: number;
  w: number;
  h: number;
  rs: number;
  cs: number;
}

/** Cumulative track offsets in px for `fr` fractions over `size`. */
export function trackOffsets(fr: number[], size: number): number[] {
  const out = [0];
  let acc = 0;
  for (const f of fr) {
    acc += f * size;
    out.push(acc);
  }
  out[out.length - 1] = size;
  return out;
}

/** Visible cells (merge anchors and unmerged cells) with their px boxes. */
export function cellBoxes(t: TableElement): CellBox[] {
  const xs = trackOffsets(t.colWidths, t.width);
  const ys = trackOffsets(t.rowHeights, t.height);
  const out: CellBox[] = [];
  for (let r = 0; r < rowsOf(t); r++)
    for (let c = 0; c < colsOf(t); c++) {
      if (isCovered(t, r, c)) continue;
      const m = mergeAt(t, r, c);
      const rs = Math.min(m?.rs ?? 1, rowsOf(t) - r);
      const cs = Math.min(m?.cs ?? 1, colsOf(t) - c);
      out.push({ r, c, x: xs[c], y: ys[r], w: xs[c + cs] - xs[c], h: ys[r + rs] - ys[r], rs, cs });
    }
  return out;
}

/** Cell under an element-local point. */
export function cellAt(t: TableElement, x: number, y: number): { r: number; c: number } | null {
  for (const b of cellBoxes(t)) if (x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h) return { r: b.r, c: b.c };
  return null;
}

/**
 * Border segments to draw: outer edges and the inner lines, skipping inner
 * segments that pass through a merged cell.
 */
export function borderSegments(t: TableElement): { x1: number; y1: number; x2: number; y2: number; edge: keyof TableBorders }[] {
  const xs = trackOffsets(t.colWidths, t.width);
  const ys = trackOffsets(t.rowHeights, t.height);
  const R = rowsOf(t);
  const C = colsOf(t);
  const segs: { x1: number; y1: number; x2: number; y2: number; edge: keyof TableBorders }[] = [];
  segs.push({ x1: 0, y1: 0, x2: t.width, y2: 0, edge: "top" });
  segs.push({ x1: 0, y1: t.height, x2: t.width, y2: t.height, edge: "bottom" });
  segs.push({ x1: 0, y1: 0, x2: 0, y2: t.height, edge: "left" });
  segs.push({ x1: t.width, y1: 0, x2: t.width, y2: t.height, edge: "right" });
  const same = (a: TableMerge | undefined, b: TableMerge | undefined) => !!a && a === b;
  // Horizontal inner line between row r-1 and r, split per column.
  for (let r = 1; r < R; r++)
    for (let c = 0; c < C; c++) {
      if (same(mergeCovering(t, r - 1, c), mergeCovering(t, r, c))) continue;
      const last = segs[segs.length - 1];
      if (last && last.edge === "innerH" && last.y1 === ys[r] && last.x2 === xs[c]) last.x2 = xs[c + 1];
      else segs.push({ x1: xs[c], y1: ys[r], x2: xs[c + 1], y2: ys[r], edge: "innerH" });
    }
  for (let c = 1; c < C; c++)
    for (let r = 0; r < R; r++) {
      if (same(mergeCovering(t, r, c - 1), mergeCovering(t, r, c))) continue;
      const last = segs[segs.length - 1];
      if (last && last.edge === "innerV" && last.x1 === xs[c] && last.y2 === ys[r]) last.y2 = ys[r + 1];
      else segs.push({ x1: xs[c], y1: ys[r], x2: xs[c], y2: ys[r + 1], edge: "innerV" });
    }
  return segs;
}

// ---------------------------------------------------------------- presets

export interface TablePreset {
  id: string;
  label: string;
  rows: number;
  cols: number;
  header?: "row" | "column";
  striped?: boolean;
  minimal?: boolean;
}

export const TABLE_PRESETS: TablePreset[] = [
  { id: "3x3", label: "3 × 3 table", rows: 3, cols: 3 },
  { id: "4x4", label: "4 × 4 table", rows: 4, cols: 4 },
  { id: "3x4", label: "3 columns × 4 rows", rows: 4, cols: 3 },
  { id: "header-row", label: "Header row table", rows: 4, cols: 3, header: "row" },
  { id: "striped", label: "Striped rows table", rows: 5, cols: 3, header: "row", striped: true },
  { id: "header-col", label: "Header column table", rows: 4, cols: 3, header: "column" },
  { id: "minimal", label: "Minimal lines table", rows: 4, cols: 3, minimal: true },
];

export const HEADER_FILL = "#1f2937";
export const STRIPE_FILL = "#f3f4f6";

/** Cells, borders and sizes for a preset (texts are empty except headers). */
export function presetModel(p: TablePreset): Pick<TableElement, "cells" | "colWidths" | "rowHeights" | "merges" | "borders"> {
  const cells: TableCell[][] = Array.from({ length: p.rows }, (_, r) =>
    Array.from({ length: p.cols }, (_, c) => {
      const head = (p.header === "row" && r === 0) || (p.header === "column" && c === 0);
      if (head) return { text: p.header === "row" ? `Heading ${c + 1}` : `Heading ${r + 1}`, fill: HEADER_FILL, color: "#ffffff", bold: true };
      if (p.striped && r % 2 === 0) return { ...emptyCell(), fill: STRIPE_FILL };
      return emptyCell();
    }),
  );
  const edge = (width: number, color = "#111827", style: TableEdge["style"] = "solid"): TableEdge => ({ width, color, style });
  const borders: TableBorders = p.minimal
    ? { top: edge(0, "#111827", "none"), bottom: edge(2), left: edge(0, "#111827", "none"), right: edge(0, "#111827", "none"), innerH: edge(1, "#9ca3af"), innerV: edge(0, "#111827", "none") }
    : p.header || p.striped
      ? { top: edge(1, "#d1d5db"), bottom: edge(1, "#d1d5db"), left: edge(1, "#d1d5db"), right: edge(1, "#d1d5db"), innerH: edge(1, "#d1d5db"), innerV: edge(1, "#d1d5db") }
      : { top: edge(2), bottom: edge(2), left: edge(2), right: edge(2), innerH: edge(2), innerV: edge(2) };
  return { cells, colWidths: evenFractions(p.cols), rowHeights: evenFractions(p.rows), merges: [], borders };
}

/** Plain text of a table, tab/newline separated (copy, search, accessibility). */
export function tableToText(t: TableElement): string {
  return t.cells.map((row) => row.map((c) => c.text.replace(/\s+/g, " ")).join("\t")).join("\n");
}
