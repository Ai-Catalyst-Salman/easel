import type { ChartData, ChartElement, ChartTypeName } from "./schema";

/**
 * Live data charts (batch 4B parity §3). `chartScene` turns a chart element
 * into a flat list of SVG primitives with deterministic geometry: the same
 * input always yields the same scene, so canvas, /view, Present and every
 * export draw identical pixels. Text is measured by an approximation (no DOM),
 * which keeps the layout independent of font loading.
 */

export const CHART_PALETTE = ["#4a7ff7", "#a78bfa", "#f5b971", "#fcd34d", "#34d399", "#f472b6", "#60a5fa", "#94a3b8"];

export type ChartCategory = "bar" | "line" | "pie" | "area" | "scatter" | "hierarchy" | "infographic" | "other";

export const CHART_CATEGORIES: { id: ChartCategory; label: string }[] = [
  { id: "bar", label: "Bar charts" },
  { id: "line", label: "Line charts" },
  { id: "pie", label: "Pie and donut charts" },
  { id: "area", label: "Area charts" },
  { id: "scatter", label: "Scatter and dot charts" },
  { id: "hierarchy", label: "Hierarchy charts" },
  { id: "infographic", label: "Infographic charts" },
  { id: "other", label: "Other charts" },
];

/** Every chart type, its display name and category (order = selector order). */
export const CHART_TYPES: { type: ChartTypeName; label: string; category: ChartCategory }[] = [
  { type: "bar", label: "Bar", category: "bar" },
  { type: "bar-stacked", label: "Stacked bar", category: "bar" },
  { type: "bar-horizontal", label: "Horizontal bar", category: "bar" },
  { type: "bar-horizontal-stacked", label: "Horizontal stacked bar", category: "bar" },
  { type: "line", label: "Line", category: "line" },
  { type: "pie", label: "Pie", category: "pie" },
  { type: "donut", label: "Donut", category: "pie" },
  { type: "semi-donut", label: "Semi-donut", category: "pie" },
  { type: "area", label: "Area", category: "area" },
  { type: "area-stacked", label: "Stacked area", category: "area" },
  { type: "scatter", label: "Scatterplot", category: "scatter" },
  { type: "bubble", label: "Bubble", category: "scatter" },
  { type: "treemap", label: "Treemap", category: "hierarchy" },
  { type: "packed-circles", label: "Packed circles", category: "hierarchy" },
  { type: "progress-ring", label: "Progress ring", category: "infographic" },
  { type: "radial-progress", label: "Radial progress", category: "infographic" },
  { type: "progress-bar", label: "Progress bar", category: "infographic" },
  { type: "histogram", label: "Histogram", category: "other" },
  { type: "funnel", label: "Funnel", category: "other" },
  { type: "radar", label: "Radar", category: "other" },
];

export const chartTypeInfo = (t: ChartTypeName) => CHART_TYPES.find((x) => x.type === t) ?? CHART_TYPES[0];

export const MAX_SERIES = 8;
export const MAX_ROWS = 50;

/** The sample data observed on a new bar chart. */
export const SAMPLE_DATA: ChartData = {
  labelHeader: "Team",
  series: [{ name: "Number of employees", color: CHART_PALETTE[0] }],
  rows: [
    { label: "Sales", values: [78] },
    { label: "Finance", values: [60] },
    { label: "Marketing", values: [45] },
    { label: "HR", values: [30] },
  ],
};

export const SAMPLE_MULTI: ChartData = {
  labelHeader: "Quarter",
  series: [
    { name: "2025", color: CHART_PALETTE[0] },
    { name: "2026", color: CHART_PALETTE[1] },
  ],
  rows: [
    { label: "Q1", values: [12, 18] },
    { label: "Q2", values: [19, 24] },
    { label: "Q3", values: [15, 27] },
    { label: "Q4", values: [24, 33] },
  ],
};

export const isPieLike = (t: ChartTypeName) => t === "pie" || t === "donut" || t === "semi-donut";
/** Types whose marks are coloured per row (slice colours) rather than per series. */
export const isRowColored = (t: ChartTypeName) =>
  isPieLike(t) || t === "treemap" || t === "packed-circles" || t === "funnel" || t === "radial-progress";
/** Types with a value axis + category axis. */
export const isCartesian = (t: ChartTypeName) =>
  t.startsWith("bar") || t === "line" || t.startsWith("area") || t === "histogram";
/** Types that read only the first series. */
export const usesFirstSeriesOnly = (t: ChartTypeName) =>
  isPieLike(t) || t === "treemap" || t === "packed-circles" || t === "funnel" || t === "histogram" || t.includes("progress");

/** What the data columns mean for a type (shown above the data grid). */
export function dataHint(t: ChartTypeName): string | null {
  switch (t) {
    case "scatter":
      return "Columns: X value, Y value. Each row is one point.";
    case "bubble":
      return "Columns: X value, Y value, bubble size. Each row is one bubble.";
    case "progress-ring":
      return "The first row's value is shown against the maximum (Settings).";
    case "radial-progress":
    case "progress-bar":
      return "Each row is one progress track, measured against the maximum (Settings).";
    case "histogram":
      return "Each row is one bin (e.g. 18–24) with its count.";
    case "radar":
      return "Each row is one axis; each series is one shape.";
    default:
      return usesFirstSeriesOnly(t) ? "Only the first value column is used." : null;
  }
}

// ---------------------------------------------------------------- numbers

/** "Nice" axis ticks (steps of 1, 2, 2.5 or 5 × 10^k) covering [min, max]. */
export function niceTicks(min: number, max: number, target = 5): number[] {
  if (!Number.isFinite(min) || !Number.isFinite(max)) return [0, 1];
  if (min === max) {
    if (min === 0) return [0, 1];
    if (min > 0) min = 0;
    else max = 0;
  }
  const span = max - min;
  const raw = span / Math.max(1, target);
  const mag = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((s) => s >= raw - 1e-12) ?? 10 * mag;
  const lo = Math.floor(min / step + 1e-9) * step;
  const hi = Math.ceil(max / step - 1e-9) * step;
  const out: number[] = [];
  for (let v = lo, i = 0; v <= hi + step / 2 && i < 100; v += step, i++) out.push(Math.round(v / step) * step);
  return out.map((v) => Number(v.toPrecision(12)));
}

/** 1,234.5 style (max 2 decimals), en-US grouping, deterministic. */
export function formatNumber(v: number): string {
  // Round half away from zero (Math.round rounds -12.5 to -12).
  const r = (Math.sign(v) * Math.round(Math.abs(v) * 100)) / 100;
  const [i, d] = Math.abs(r).toFixed(2).replace(/0+$/, "").replace(/\.$/, "").split(".");
  const grouped = i.replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  return `${r < 0 ? "-" : ""}${grouped}${d ? `.${d}` : ""}`;
}

/** Parse a cell: "1,234.5", " 12 ", "45%", "$3" → number; blank → null; other text → NaN. */
export function parseNumber(raw: string): number | null {
  const s = raw.trim();
  if (!s) return null;
  const cleaned = s.replace(/[,\s]/g, "").replace(/^[$€£¥]/, "").replace(/%$/, "");
  if (!/^[-+]?(\d+\.?\d*|\.\d+)(e[-+]?\d+)?$/i.test(cleaned)) return NaN;
  const n = Number(cleaned);
  return Number.isFinite(n) ? n : NaN;
}

// ---------------------------------------------------------------- data editing

/** Split CSV or TSV text into rows of cells (quotes supported for CSV). */
export function parseDelimited(text: string): string[][] {
  const src = text.replace(/\r\n?/g, "\n").replace(/\n+$/, "");
  if (!src.trim()) return [];
  const firstLine = src.split("\n")[0];
  const delim = firstLine.includes("\t") ? "\t" : firstLine.includes(";") && !firstLine.includes(",") ? ";" : ",";
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let quoted = false;
  for (let i = 0; i < src.length; i++) {
    const ch = src[i];
    if (quoted) {
      if (ch === '"' && src[i + 1] === '"') {
        cell += '"';
        i++;
      } else if (ch === '"') quoted = false;
      else cell += ch;
    } else if (ch === '"' && cell === "") quoted = true;
    else if (ch === delim) {
      row.push(cell);
      cell = "";
    } else if (ch === "\n") {
      row.push(cell);
      rows.push(row);
      row = [];
      cell = "";
    } else cell += ch;
  }
  row.push(cell);
  rows.push(row);
  return rows.map((r) => r.map((c) => c.trim()));
}

/**
 * Build chart data from a pasted grid. The first row is a header when any of
 * its value cells is not a number; the first column holds the labels.
 */
export function gridToChartData(grid: string[][], prev?: ChartData): ChartData | null {
  const rows = grid.filter((r) => r.some((c) => c !== ""));
  if (!rows.length) return null;
  const width = Math.min(MAX_SERIES + 1, Math.max(2, ...rows.map((r) => r.length)));
  const head = rows[0];
  const hasHeader = head.slice(1).some((c) => c !== "" && Number.isNaN(parseNumber(c))) || (head.length === 1 && Number.isNaN(parseNumber(head[0] ?? "")));
  const body = (hasHeader ? rows.slice(1) : rows).slice(0, MAX_ROWS);
  const nSeries = width - 1;
  const series = Array.from({ length: nSeries }, (_, k) => ({
    name: (hasHeader ? head[k + 1] : "") || prev?.series[k]?.name || `Series ${k + 1}`,
    color: prev?.series[k]?.color ?? CHART_PALETTE[k % CHART_PALETTE.length],
  }));
  return {
    labelHeader: (hasHeader ? head[0] : "") || prev?.labelHeader || "Label",
    series,
    rows: body.map((r) => ({
      label: (r[0] ?? "").slice(0, 120),
      values: series.map((_, k) => {
        const n = parseNumber(r[k + 1] ?? "");
        return n === null || Number.isNaN(n) ? null : n;
      }),
    })),
  };
}

/** The data as a text grid (header + rows), e.g. for copy or the editable table. */
export function chartDataToGrid(d: ChartData): string[][] {
  return [[d.labelHeader, ...d.series.map((s) => s.name)], ...d.rows.map((r) => [r.label, ...d.series.map((_, k) => (r.values[k] === null || r.values[k] === undefined ? "" : String(r.values[k])))])];
}

/** Rows become series and series become rows (limits applied). */
export function swapRowsColumns(d: ChartData): ChartData {
  const rows = d.rows.slice(0, MAX_SERIES);
  return {
    labelHeader: d.labelHeader,
    series: rows.map((r, k) => ({ name: r.label || `Series ${k + 1}`, color: d.series[k]?.color ?? CHART_PALETTE[k % CHART_PALETTE.length] })),
    rows: d.series.slice(0, MAX_ROWS).map((s, k) => ({ label: s.name, values: rows.map((r) => r.values[k] ?? null) })),
  };
}

export function setCell(d: ChartData, row: number, col: number, raw: string): ChartData {
  // col 0 = label column; row -1 = header row.
  if (row < 0) {
    if (col === 0) return { ...d, labelHeader: raw.slice(0, 120) };
    return { ...d, series: d.series.map((s, k) => (k === col - 1 ? { ...s, name: raw.slice(0, 120) } : s)) };
  }
  return {
    ...d,
    rows: d.rows.map((r, i) => {
      if (i !== row) return r;
      if (col === 0) return { ...r, label: raw.slice(0, 120) };
      const n = parseNumber(raw);
      const values = d.series.map((_, k) => (k === col - 1 ? (n === null || Number.isNaN(n) ? null : n) : (r.values[k] ?? null)));
      return { ...r, values };
    }),
  };
}

export function addDataRow(d: ChartData, at = d.rows.length): ChartData {
  if (d.rows.length >= MAX_ROWS) return d;
  const row = { label: `Item ${d.rows.length + 1}`, values: d.series.map(() => null) };
  return { ...d, rows: [...d.rows.slice(0, at), row, ...d.rows.slice(at)] };
}

export function deleteDataRow(d: ChartData, at: number): ChartData {
  return at < 0 || at >= d.rows.length ? d : { ...d, rows: d.rows.filter((_, i) => i !== at) };
}

export function addSeries(d: ChartData): ChartData {
  if (d.series.length >= MAX_SERIES) return d;
  const k = d.series.length;
  return {
    ...d,
    series: [...d.series, { name: `Series ${k + 1}`, color: CHART_PALETTE[k % CHART_PALETTE.length] }],
    rows: d.rows.map((r) => ({ ...r, values: [...d.series.map((_, i) => r.values[i] ?? null), null] })),
  };
}

export function deleteSeries(d: ChartData, k: number): ChartData {
  if (d.series.length <= 1 || k < 0 || k >= d.series.length) return d;
  return { ...d, series: d.series.filter((_, i) => i !== k), rows: d.rows.map((r) => ({ ...r, values: r.values.filter((_, i) => i !== k) })) };
}

export const clearData = (d: ChartData): ChartData => ({ ...d, rows: d.rows.map((r) => ({ ...r, label: "", values: d.series.map(() => null) })) });

/** Text summary for screen readers and the PPTX alt text. */
export function chartSummary(el: Pick<ChartElement, "chartType" | "data" | "title">): string {
  const t = chartTypeInfo(el.chartType).label;
  const cols = usesFirstSeriesOnly(el.chartType) ? el.data.series.slice(0, 1) : el.data.series;
  const fmt = (v: number | null | undefined) => (v === null || v === undefined ? "–" : formatNumber(v));
  const rows = el.data.rows.map((r) => `${r.label || "–"}: ${cols.map((_, k) => fmt(r.values[k])).join(", ")}`);
  return `${el.title ? `${el.title}. ` : ""}${t} chart of ${cols.map((s) => s.name).join(", ")} by ${el.data.labelHeader}. ${rows.join("; ")}`;
}

// ---------------------------------------------------------------- scene

/** Mark paint: "gradient" and "tint" follow the chart's fillStyle (resolved by the renderer). */
export type Paint = "solid" | "gradient" | "tint";

export type Prim =
  | { k: "rect"; x: number; y: number; w: number; h: number; fill: string; rx?: number; paint?: Paint; opacity?: number; stroke?: string; sw?: number }
  | { k: "path"; d: string; fill?: string; stroke?: string; sw?: number; opacity?: number; dash?: string; cap?: "round" | "butt"; paint?: Paint }
  | { k: "line"; x1: number; y1: number; x2: number; y2: number; stroke: string; sw: number; dash?: string }
  | { k: "circle"; cx: number; cy: number; r: number; fill: string; stroke?: string; sw?: number; opacity?: number; paint?: Paint }
  | { k: "text"; x: number; y: number; text: string; size: number; anchor: "start" | "middle" | "end"; weight?: number; fill?: string; baseline?: "middle" | "hanging" | "auto" };

const r2 = (v: number) => Math.round(v * 100) / 100;
/** Approximate text width for layout (average glyph ≈ 0.56 em). */
export const textWidth = (s: string, size: number) => s.length * size * 0.56;
/** Conservative width used where text must not be clipped (wide glyphs, bold). */
const safeWidth = (s: string, size: number) => s.length * size * 0.62;
const GRID = "#e5e7eb";
const AXIS = "#9ca3af";
const TRACK = "#e5e7eb";
const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));
const num = (v: number | null | undefined): number | null => (typeof v === "number" && Number.isFinite(v) ? v : null);

export const sliceColor = (el: Pick<ChartElement, "data">, i: number) =>
  el.data.rows[i]?.color ?? (i === 0 ? el.data.series[0].color : CHART_PALETTE[i % CHART_PALETTE.length]);

/** Dash pattern for a line style, scaled to the stroke width. */
export function dashFor(style: ChartElement["lineStyle"], sw: number): string | undefined {
  if (style === "dashed") return `${r2(sw * 4)} ${r2(sw * 2.5)}`;
  if (style === "dotted") return `0.1 ${r2(sw * 2.2)}`;
  return undefined;
}

/** A data point: filled dot with a white rim, or a white dot with a coloured ring. */
function point(el: ChartElement, cx: number, cy: number, r: number, color: string, opacity?: number, paint?: Paint): Prim {
  return el.pointStyle === "outlined"
    ? { k: "circle", cx: r2(cx), cy: r2(cy), r: r2(r), fill: "#ffffff", stroke: color, sw: r2(Math.max(1.5, r * 0.35)), opacity }
    : { k: "circle", cx: r2(cx), cy: r2(cy), r: r2(r), fill: color, stroke: "#ffffff", sw: 1, opacity, paint };
}

/** Smooth path through points (Catmull–Rom converted to cubic Béziers). */
function smoothPath(pts: [number, number][]): string {
  if (pts.length < 3) return pts.map((p, i) => `${i ? "L" : "M"}${r2(p[0])},${r2(p[1])}`).join("");
  let d = `M${r2(pts[0][0])},${r2(pts[0][1])}`;
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[i - 1] ?? pts[i];
    const p1 = pts[i];
    const p2 = pts[i + 1];
    const p3 = pts[i + 2] ?? p2;
    const c1 = [p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6];
    const c2 = [p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6];
    d += `C${r2(c1[0])},${r2(c1[1])} ${r2(c2[0])},${r2(c2[1])} ${r2(p2[0])},${r2(p2[1])}`;
  }
  return d;
}
const polyline = (pts: [number, number][], smooth: boolean) => (smooth ? smoothPath(pts) : pts.map((p, i) => `${i ? "L" : "M"}${r2(p[0])},${r2(p[1])}`).join(""));
/** The reverse of a path through pts, continuing the current path (closes stacked areas). */
const reverseSegment = (pts: [number, number][], smooth: boolean) => polyline([...pts].reverse(), smooth).replace(/^M/, "L");

/** Bar rectangle with only the far end rounded (radius in px). */
function barPath(x: number, y: number, w: number, h: number, r: number, horizontal: boolean, negative: boolean): string {
  r = Math.max(0, Math.min(r, (horizontal ? h : w) / 2, horizontal ? Math.abs(w) : Math.abs(h)));
  if (r <= 0.01) return `M${r2(x)},${r2(y)}h${r2(w)}v${r2(h)}h${r2(-w)}Z`;
  if (!horizontal && !negative)
    return `M${r2(x)},${r2(y + h)}V${r2(y + r)}A${r2(r)},${r2(r)} 0 0 1 ${r2(x + r)},${r2(y)}H${r2(x + w - r)}A${r2(r)},${r2(r)} 0 0 1 ${r2(x + w)},${r2(y + r)}V${r2(y + h)}Z`;
  if (!horizontal && negative)
    return `M${r2(x)},${r2(y)}V${r2(y + h - r)}A${r2(r)},${r2(r)} 0 0 0 ${r2(x + r)},${r2(y + h)}H${r2(x + w - r)}A${r2(r)},${r2(r)} 0 0 0 ${r2(x + w)},${r2(y + h - r)}V${r2(y)}Z`;
  if (horizontal && !negative)
    return `M${r2(x)},${r2(y)}H${r2(x + w - r)}A${r2(r)},${r2(r)} 0 0 1 ${r2(x + w)},${r2(y + r)}V${r2(y + h - r)}A${r2(r)},${r2(r)} 0 0 1 ${r2(x + w - r)},${r2(y + h)}H${r2(x)}Z`;
  return `M${r2(x + w)},${r2(y)}H${r2(x + r)}A${r2(r)},${r2(r)} 0 0 0 ${r2(x)},${r2(y + r)}V${r2(y + h - r)}A${r2(r)},${r2(r)} 0 0 0 ${r2(x + r)},${r2(y + h)}H${r2(x + w)}Z`;
}

function arcPath(cx: number, cy: number, r: number, inner: number, a0: number, a1: number): string {
  const full = a1 - a0 >= Math.PI * 2 - 1e-6;
  if (full) a1 = a0 + Math.PI * 2 - 1e-4;
  const large = a1 - a0 > Math.PI ? 1 : 0;
  const p = (rad: number, a: number) => `${r2(cx + rad * Math.cos(a))},${r2(cy + rad * Math.sin(a))}`;
  if (inner <= 0) return `M${r2(cx)},${r2(cy)}L${p(r, a0)}A${r2(r)},${r2(r)} 0 ${large} 1 ${p(r, a1)}Z`;
  return `M${p(r, a0)}A${r2(r)},${r2(r)} 0 ${large} 1 ${p(r, a1)}L${p(inner, a1)}A${r2(inner)},${r2(inner)} 0 ${large} 0 ${p(inner, a0)}Z`;
}

/** Open arc (stroked progress rings). */
function strokeArc(cx: number, cy: number, r: number, a0: number, a1: number): string {
  if (a1 - a0 >= Math.PI * 2 - 1e-6) a1 = a0 + Math.PI * 2 - 1e-3;
  const large = a1 - a0 > Math.PI ? 1 : 0;
  const p = (a: number) => `${r2(cx + r * Math.cos(a))},${r2(cy + r * Math.sin(a))}`;
  return `M${p(a0)}A${r2(r)},${r2(r)} 0 ${large} 1 ${p(a1)}`;
}

export interface ChartScene {
  width: number;
  height: number;
  prims: Prim[];
}

interface Frame {
  W: number;
  H: number;
  fs: number;
  tc: string;
  pad: number;
  top: number;
  bottom: number;
  prims: Prim[];
  paint: Paint;
}

/** Legend entries for the chart's type. */
export function legendItems(el: ChartElement): { label: string; color: string }[] {
  const t = el.chartType;
  if (isRowColored(t)) return el.data.rows.map((r, i) => ({ label: r.label, color: sliceColor(el, i) }));
  if (t === "scatter" || t === "bubble") return [{ label: el.data.series[1]?.name ?? el.data.series[0].name, color: el.data.series[0].color }];
  if (t === "progress-ring" || t === "progress-bar" || t === "histogram") return [];
  return el.data.series.map((s) => ({ label: s.name, color: s.color }));
}

/** Lay out the chart inside its element box. */
export function chartScene(el: ChartElement): ChartScene {
  const W = el.width;
  const H = el.height;
  const fs = el.fontSize;
  const tc = el.textColor;
  const prims: Prim[] = [];
  if (el.background && el.background !== "transparent") prims.push({ k: "rect", x: 0, y: 0, w: W, h: H, fill: el.background });
  const pad = Math.max(4, fs * 0.5);
  let top = pad;
  let bottom = H - pad;
  if (el.title.trim()) {
    prims.push({ k: "text", x: W / 2, y: top, text: el.title.trim(), size: fs * 1.25, anchor: "middle", weight: 700, fill: tc, baseline: "hanging" });
    top += fs * 1.25 * 1.5;
  }
  const items = el.legend ? legendItems(el) : [];
  if (items.length) {
    const sw = fs * 0.75;
    const lines: { label: string; color: string; w: number }[][] = [[]];
    let lineW = 0;
    for (const it of items) {
      const w = sw + fs * 0.4 + textWidth(it.label, fs) + fs;
      if (lineW + w > W - pad * 2 && lines[lines.length - 1].length) {
        lines.push([]);
        lineW = 0;
      }
      lines[lines.length - 1].push({ ...it, w });
      lineW += w;
    }
    const lh = fs * 1.5;
    bottom -= lines.length * lh;
    lines.forEach((line, li) => {
      const total = line.reduce((a, b) => a + b.w, 0) - fs;
      let x = (W - total) / 2;
      const cy = bottom + li * lh + lh / 2 + fs * 0.2;
      for (const it of line) {
        prims.push({ k: "rect", x: r2(x), y: r2(cy - sw / 2), w: sw, h: sw, fill: it.color, rx: sw * 0.2 });
        prims.push({ k: "text", x: r2(x + sw + fs * 0.4), y: r2(cy), text: it.label, size: fs, anchor: "start", fill: tc, baseline: "middle" });
        x += it.w;
      }
    });
    bottom -= fs * 0.4;
  }
  const f: Frame = { W, H, fs, tc, pad, top, bottom, prims, paint: el.fillStyle };
  const t = el.chartType;
  if (isPieLike(t)) radialScene(el, f);
  else if (t === "scatter" || t === "bubble") scatterScene(el, f);
  else if (t === "treemap") treemapScene(el, f);
  else if (t === "packed-circles") packedScene(el, f);
  else if (t === "progress-ring" || t === "radial-progress") ringScene(el, f);
  else if (t === "progress-bar") progressBarScene(el, f);
  else if (t === "funnel") funnelScene(el, f);
  else if (t === "radar") radarScene(el, f);
  else cartesianScene(el, f);
  return { width: W, height: H, prims };
}

// ---------------------------------------------------------------- pie / donut / semi-donut

/**
 * Radius for a pie whose outside labels must stay inside the box. Each
 * slice's label sits at its mid-angle, so the constraint is per slice: a label
 * on the right needs `(R + gap)·cos + width` to fit in half the box, and so
 * on vertically. The radius never drops below a quarter of the box (labels
 * are then clamped to the edges rather than shrinking the pie to nothing).
 */
export function pieRadius(el: ChartElement, box: { w: number; h: number }, semi: boolean): number {
  const fs = el.fontSize;
  const gap = fs * 0.8;
  const labels = el.xLabels || el.dataLabels;
  const lines = el.xLabels && el.dataLabels ? 2 : 1;
  const lineH = fs * 1.2 * lines;
  const vals = el.data.rows.map((r) => Math.max(0, num(r.values[0]) ?? 0));
  const total = vals.reduce((a, b) => a + b, 0);
  const halfW = box.w / 2;
  const availH = semi ? box.h - fs * 1.5 : box.h / 2;
  let R = Math.min(halfW, availH) - el.explode;
  if (labels && total > 0) {
    let a = semi ? Math.PI : -Math.PI / 2;
    const sweepAll = semi ? Math.PI : Math.PI * 2;
    vals.forEach((v, i) => {
      if (v <= 0) return;
      const sweep = (v / total) * sweepAll;
      const mid = a + sweep / 2;
      a += sweep;
      const c = Math.abs(Math.cos(mid));
      const sn = Math.abs(Math.sin(mid));
      const pct = `${Math.round((v / total) * 100)}%`;
      const w = Math.max(el.xLabels ? safeWidth(el.data.rows[i].label, fs) : 0, el.dataLabels ? safeWidth(pct, fs) : 0);
      // Horizontal: anchored labels extend outward by their width; centred ones by half.
      const ext = c < 0.2 ? w / 2 : w;
      if (c > 1e-6) R = Math.min(R, (halfW - ext - c * gap) / c - el.explode);
      if (sn > 1e-6) R = Math.min(R, (availH - lineH / 2 - sn * gap) / sn - el.explode);
    });
  }
  return Math.max(4, Math.max(R, Math.min(halfW, availH) * 0.25));
}

function radialScene(el: ChartElement, f: Frame) {
  const { W, fs, tc, pad, top, bottom, prims } = f;
  const rows = el.data.rows;
  const semi = el.chartType === "semi-donut";
  const vals = rows.map((r) => Math.max(0, num(r.values[0]) ?? 0));
  const total = vals.reduce((a, b) => a + b, 0);
  const R = pieRadius(el, { w: W - pad * 2, h: bottom - top }, semi);
  const explode = el.explode;
  const cx = W / 2;
  // Semi-donut: the arc's flat edge sits above the read-out line at the bottom.
  const cy = semi ? bottom - fs * 1.5 : (top + bottom) / 2;
  const inner = el.chartType === "pie" ? 0 : (R * el.donutHole) / 100;
  const a0 = semi ? Math.PI : -Math.PI / 2;
  const sweepAll = semi ? Math.PI : Math.PI * 2;
  if (total <= 0) {
    prims.push({ k: "path", d: semi ? arcPath(cx, cy, R, Math.max(inner, 0.001), Math.PI, Math.PI * 2) : arcPath(cx, cy, R, inner, 0, Math.PI * 2), fill: GRID });
    return;
  }
  const stroke = el.background !== "transparent" ? el.background : "#ffffff";
  const minX = pad;
  const maxX = W - pad;
  let a = a0;
  vals.forEach((v, i) => {
    if (v <= 0) return;
    const sweep = (v / total) * sweepAll;
    const mid = a + sweep / 2;
    const ox = Math.cos(mid) * explode;
    const oy = Math.sin(mid) * explode;
    prims.push({ k: "path", d: arcPath(cx + ox, cy + oy, R, inner, a, a + sweep), fill: sliceColor(el, i), stroke, sw: Math.max(1, R * 0.01), paint: f.paint });
    if (el.xLabels || el.dataLabels) {
      const c = Math.cos(mid);
      const anchor = Math.abs(c) < 0.2 ? "middle" : c > 0 ? "start" : "end";
      const pct = `${Math.round((v / total) * 100)}%`;
      const widest = Math.max(el.xLabels ? safeWidth(rows[i].label, fs) : 0, el.dataLabels ? safeWidth(pct, fs) : 0);
      // Keep the label inside the box whatever its anchor.
      let lx = cx + ox + c * (R + fs * 0.8);
      if (anchor === "end") lx = Math.max(lx, minX + widest);
      else if (anchor === "start") lx = Math.min(lx, maxX - widest);
      else lx = clamp(lx, minX + widest / 2, maxX - widest / 2);
      const ly = cy + oy + Math.sin(mid) * (R + fs * 0.8);
      if (el.xLabels) {
        prims.push({ k: "text", x: r2(lx), y: r2(ly - (el.dataLabels ? fs * 0.55 : 0)), text: rows[i].label, size: fs, anchor, weight: 600, fill: tc, baseline: "middle" });
        if (el.dataLabels) prims.push({ k: "text", x: r2(lx), y: r2(ly + fs * 0.6), text: pct, size: fs, anchor, fill: tc, baseline: "middle" });
      } else prims.push({ k: "text", x: r2(lx), y: r2(ly), text: pct, size: fs, anchor, fill: tc, baseline: "middle" });
    }
    a += sweep;
  });
  if (semi) {
    // Gauge read-out: the first row's share, centred in the arc.
    const pct = `${Math.round((vals[0] / total) * 100)}%`;
    const big = Math.max(fs, Math.min(inner * 0.55, R * 0.3));
    prims.push({ k: "text", x: r2(cx), y: r2(cy - fs * 0.2), text: pct, size: r2(big), anchor: "middle", weight: 700, fill: tc, baseline: "auto" });
    if (rows[0]?.label) prims.push({ k: "text", x: r2(cx), y: r2(cy + fs * 0.4), text: rows[0].label, size: fs, anchor: "middle", fill: tc, baseline: "hanging" });
  }
}

// ---------------------------------------------------------------- bars, lines, areas, histogram

function cartesianScene(el: ChartElement, f: Frame) {
  const { W, fs, tc, pad, prims } = f;
  let { top, bottom } = f;
  const t = el.chartType;
  const rows = el.data.rows;
  const series = t === "histogram" ? el.data.series.slice(0, 1) : el.data.series;
  const horizontal = t === "bar-horizontal" || t === "bar-horizontal-stacked";
  const stacked = t === "bar-stacked" || t === "bar-horizontal-stacked" || t === "area-stacked";
  const n = Math.max(1, rows.length);
  const vals = rows.flatMap((r) => series.map((_, k) => num(r.values[k])).filter((v): v is number => v !== null));
  let lo = Math.min(0, ...vals);
  let hi = Math.max(0, ...vals);
  if (stacked) {
    hi = Math.max(0, ...rows.map((r) => series.reduce((acc, _, k) => acc + Math.max(0, num(r.values[k]) ?? 0), 0)));
    lo = Math.min(0, ...rows.map((r) => series.reduce((acc, _, k) => acc + Math.min(0, num(r.values[k]) ?? 0), 0)));
  }
  const ticks = niceTicks(lo, hi, 5);
  const t0 = ticks[0];
  const t1 = ticks[ticks.length - 1];
  const tickLabels = ticks.map(formatNumber);
  const catLabels = rows.map((r) => r.label);

  let left = pad;
  let right = W - pad;
  if (horizontal) {
    if (el.xLabels) left += Math.max(0, ...catLabels.map((s) => safeWidth(s, fs))) + fs * 0.6;
    if (el.yLabels) bottom -= fs * 1.6;
    right -= textWidth(tickLabels[tickLabels.length - 1], fs) / 2;
    if (el.dataLabels) right -= textWidth(formatNumber(hi), fs) + fs * 0.4;
  } else {
    if (el.yLabels) left += Math.max(...tickLabels.map((s) => textWidth(s, fs))) + fs * 0.6;
    if (el.xLabels) bottom -= fs * 1.6;
    top += el.dataLabels ? fs * 1.3 : fs * 0.5;
  }
  const plotW = Math.max(1, right - left);
  const plotH = Math.max(1, bottom - top);
  const val = (v: number) => (horizontal ? left + ((v - t0) / (t1 - t0)) * plotW : bottom - ((v - t0) / (t1 - t0)) * plotH);

  ticks.forEach((tk, i) => {
    const p = r2(val(tk));
    if (el.gridlines || tk === 0) {
      if (horizontal) prims.push({ k: "line", x1: p, y1: r2(top), x2: p, y2: r2(bottom), stroke: tk === 0 ? AXIS : GRID, sw: 1 });
      else prims.push({ k: "line", x1: r2(left), y1: p, x2: r2(right), y2: p, stroke: tk === 0 ? AXIS : GRID, sw: 1 });
    }
    if (el.yLabels) {
      if (horizontal) prims.push({ k: "text", x: p, y: r2(bottom + fs * 0.4), text: tickLabels[i], size: fs, anchor: "middle", fill: tc, baseline: "hanging" });
      else prims.push({ k: "text", x: r2(left - fs * 0.5), y: p, text: tickLabels[i], size: fs, anchor: "end", fill: tc, baseline: "middle" });
    }
  });

  const band = (horizontal ? plotH : plotW) / n;
  const bandStart = (i: number) => (horizontal ? top : left) + i * band;
  if (el.xLabels)
    catLabels.forEach((label, i) => {
      const c = r2(bandStart(i) + band / 2);
      if (horizontal) prims.push({ k: "text", x: r2(left - fs * 0.5), y: c, text: label, size: fs, anchor: "end", fill: tc, baseline: "middle" });
      else prims.push({ k: "text", x: c, y: r2(bottom + fs * 0.4), text: label, size: fs, anchor: "middle", fill: tc, baseline: "hanging" });
    });

  const zero = val(clamp(0, t0, t1));
  const sw = Math.max(1.5, fs * 0.18);
  const markerR = Math.max(2, fs * 0.25);

  if (t === "line" || t === "area" || t === "area-stacked") {
    const cum = rows.map(() => 0);
    series.forEach((s, k) => {
      const pts: [number, number][] = [];
      const base: [number, number][] = [];
      const at: (number | null)[] = [];
      rows.forEach((r, i) => {
        const v = num(r.values[k]);
        const x = bandStart(i) + band / 2;
        if (t === "area-stacked") {
          base.push([x, val(cum[i])]);
          cum[i] += Math.max(0, v ?? 0);
          pts.push([x, val(cum[i])]);
          at.push(val(cum[i]));
        } else if (v !== null) {
          pts.push([x, val(v)]);
          at.push(val(v));
        } else at.push(null);
      });
      if (!pts.length) return;
      const line = polyline(pts, el.smooth);
      if ((t === "area" || t === "area-stacked") && pts.length > 1) {
        const close =
          t === "area-stacked"
            ? `${line}${reverseSegment(base, el.smooth)}Z`
            : `${line}L${r2(pts[pts.length - 1][0])},${r2(zero)}L${r2(pts[0][0])},${r2(zero)}Z`;
        prims.push({ k: "path", d: close, fill: s.color, opacity: t === "area-stacked" ? 0.85 : f.paint === "solid" ? 0.3 : 0.45, paint: f.paint === "tint" ? "solid" : f.paint });
      }
      prims.push({ k: "path", d: line, stroke: s.color, sw, dash: dashFor(el.lineStyle, sw), cap: "round" });
      if (el.markers) pts.forEach((p) => prims.push(point(el, p[0], p[1], markerR, s.color)));
      if (el.dataLabels)
        rows.forEach((r, i) => {
          const v = num(r.values[k]);
          const y = at[i];
          if (v !== null && y !== null) prims.push({ k: "text", x: r2(bandStart(i) + band / 2), y: r2(y - fs * 0.7), text: formatNumber(v), size: fs, anchor: "middle", fill: tc });
        });
    });
    return;
  }

  // Bars (grouped, stacked, horizontal, histogram)
  const gap = t === "histogram" ? Math.min(el.spacing, 4) : el.spacing;
  const inner = band * (1 - gap / 100);
  const groups = stacked || t === "histogram" ? 1 : series.length;
  const thick = inner / Math.max(1, groups);
  rows.forEach((r, i) => {
    let posAcc = 0;
    let negAcc = 0;
    series.forEach((s, k) => {
      const v = num(r.values[k]);
      if (v === null || v === 0) return;
      const start = stacked ? (v >= 0 ? posAcc : negAcc) : 0;
      const end = start + v;
      if (stacked) {
        if (v >= 0) posAcc = end;
        else negAcc = end;
      }
      const a = val(start);
      const b = val(end);
      const off = bandStart(i) + (band - inner) / 2 + (groups > 1 ? k * thick : 0);
      const isTop = !stacked || series.slice(k + 1).every((_, j) => (num(r.values[k + 1 + j]) ?? 0) * Math.sign(v) <= 0);
      const radius = isTop ? (el.rounded / 100) * (thick / 2) : 0;
      const d = horizontal ? barPath(Math.min(a, b), off, Math.abs(b - a), thick, radius, true, v < 0) : barPath(off, Math.min(a, b), thick, Math.abs(b - a), radius, false, v < 0);
      prims.push({ k: "path", d, fill: s.color, paint: f.paint });
      if (el.dataLabels && (!stacked || isTop)) {
        const label = formatNumber(stacked ? end : v);
        if (horizontal) prims.push({ k: "text", x: r2(Math.max(a, b) + fs * 0.4), y: r2(off + thick / 2), text: label, size: fs, anchor: "start", fill: tc, baseline: "middle" });
        else prims.push({ k: "text", x: r2(off + thick / 2), y: r2(Math.min(a, b) - fs * 0.35), text: label, size: fs, anchor: "middle", fill: tc });
      }
    });
  });
}

// ---------------------------------------------------------------- scatter / bubble

function scatterScene(el: ChartElement, f: Frame) {
  const { W, fs, tc, pad, prims } = f;
  let { top, bottom } = f;
  const bubble = el.chartType === "bubble";
  const two = el.data.series.length >= 2;
  const pts: { x: number; y: number; s: number; label: string; color?: string }[] = [];
  el.data.rows.forEach((r, i) => {
    const x = two ? num(r.values[0]) : i + 1;
    const y = two ? num(r.values[1]) : num(r.values[0]);
    if (x !== null && y !== null) pts.push({ x, y, s: Math.abs((bubble ? num(r.values[2]) : null) ?? 0), label: r.label, color: r.color });
  });
  // Axes fit the data (zero is not forced in: heights 150–190 should fill the plot).
  const domain = (vs: number[]) => {
    if (!vs.length) return niceTicks(0, 1, 5);
    const lo = Math.min(...vs);
    const hi = Math.max(...vs);
    const padV = (hi - lo || Math.abs(hi) || 1) * 0.08;
    return niceTicks(lo >= 0 && lo - padV < 0 ? 0 : lo - padV, hi + padV, 5);
  };
  const xt = domain(pts.map((p) => p.x));
  const yt = domain(pts.map((p) => p.y));
  const ytl = yt.map(formatNumber);
  let left = pad;
  const right = W - pad - textWidth(formatNumber(xt[xt.length - 1]), fs) / 2;
  if (el.yLabels) left += Math.max(...ytl.map((s) => textWidth(s, fs))) + fs * 0.6;
  if (el.xLabels) bottom -= fs * 1.6;
  top += fs * 0.6;
  const plotW = Math.max(1, right - left);
  const plotH = Math.max(1, bottom - top);
  const X = (v: number) => left + ((v - xt[0]) / (xt[xt.length - 1] - xt[0])) * plotW;
  const Y = (v: number) => bottom - ((v - yt[0]) / (yt[yt.length - 1] - yt[0])) * plotH;
  yt.forEach((v, i) => {
    if (el.gridlines || v === 0) prims.push({ k: "line", x1: r2(left), y1: r2(Y(v)), x2: r2(right), y2: r2(Y(v)), stroke: v === 0 ? AXIS : GRID, sw: 1 });
    if (el.yLabels) prims.push({ k: "text", x: r2(left - fs * 0.5), y: r2(Y(v)), text: ytl[i], size: fs, anchor: "end", fill: tc, baseline: "middle" });
  });
  xt.forEach((v) => {
    if (el.gridlines || v === 0) prims.push({ k: "line", x1: r2(X(v)), y1: r2(top), x2: r2(X(v)), y2: r2(bottom), stroke: v === 0 ? AXIS : GRID, sw: 1 });
    if (el.xLabels) prims.push({ k: "text", x: r2(X(v)), y: r2(bottom + fs * 0.4), text: formatNumber(v), size: fs, anchor: "middle", fill: tc, baseline: "hanging" });
  });
  const sMax = Math.max(1e-9, ...pts.map((p) => p.s));
  const rMax = Math.max(6, Math.min(plotW, plotH) * 0.09);
  const base = el.data.series[0].color;
  pts.forEach((p) => {
    const r = bubble ? Math.max(3, Math.sqrt(p.s / sMax) * rMax) : Math.max(3, fs * 0.32);
    prims.push(point(el, X(p.x), Y(p.y), r, p.color ?? base, bubble ? 0.8 : undefined, f.paint));
    if (el.dataLabels && p.label) prims.push({ k: "text", x: r2(X(p.x)), y: r2(Y(p.y) - r - fs * 0.3), text: p.label, size: fs * 0.85, anchor: "middle", fill: tc });
  });
}

// ---------------------------------------------------------------- treemap

/** Squarified treemap layout: one rectangle per value inside the box (zero values get an empty box). */
export function squarify(values: number[], box: { x: number; y: number; w: number; h: number }): { x: number; y: number; w: number; h: number }[] {
  const total = values.reduce((a, b) => a + Math.max(0, b), 0);
  const out = values.map(() => ({ x: box.x, y: box.y, w: 0, h: 0 }));
  if (total <= 0 || box.w <= 0 || box.h <= 0) return out;
  const scale = (box.w * box.h) / total;
  const items = values.map((v, i) => ({ i, a: Math.max(0, v) * scale })).filter((b) => b.a > 0);
  let { x, y, w, h } = box;
  let row: { i: number; a: number }[] = [];
  const worst = (r: { a: number }[], side: number) => {
    const s = r.reduce((acc, b) => acc + b.a, 0);
    const mx = Math.max(...r.map((b) => b.a));
    const mn = Math.min(...r.map((b) => b.a));
    return Math.max((side * side * mx) / (s * s), (s * s) / (side * side * mn));
  };
  const layoutRow = (r: { i: number; a: number }[]) => {
    const s = r.reduce((acc, b) => acc + b.a, 0);
    if (w >= h) {
      const cw = s / h;
      let yy = y;
      for (const b of r) {
        const bh = b.a / cw;
        out[b.i] = { x, y: yy, w: cw, h: bh };
        yy += bh;
      }
      x += cw;
      w -= cw;
    } else {
      const rh = s / w;
      let xx = x;
      for (const b of r) {
        const bw = b.a / rh;
        out[b.i] = { x: xx, y, w: bw, h: rh };
        xx += bw;
      }
      y += rh;
      h -= rh;
    }
  };
  for (const it of items) {
    const side = Math.min(w, h);
    if (!row.length || worst([...row, it], side) <= worst(row, side)) row.push(it);
    else {
      layoutRow(row);
      row = [it];
    }
  }
  if (row.length) layoutRow(row);
  return out;
}

function treemapScene(el: ChartElement, f: Frame) {
  const { W, fs, pad, top, bottom, prims } = f;
  const rows = el.data.rows;
  const vals = rows.map((r) => Math.max(0, num(r.values[0]) ?? 0));
  const order = vals.map((_, i) => i).sort((a, b) => vals[b] - vals[a] || a - b);
  const rects = squarify(order.map((i) => vals[i]), { x: pad, y: top, w: W - pad * 2, h: bottom - top });
  const g = 2 + el.spacing / 20;
  const rx = (el.rounded / 100) * 16;
  const ink = f.paint === "tint" ? f.tc : "#ffffff";
  order.forEach((i, j) => {
    const b = rects[j];
    if (b.w <= 0 || b.h <= 0) return;
    const x = b.x + g / 2;
    const y = b.y + g / 2;
    const w = Math.max(0, b.w - g);
    const h = Math.max(0, b.h - g);
    prims.push({ k: "rect", x: r2(x), y: r2(y), w: r2(w), h: r2(h), fill: sliceColor(el, i), rx: r2(Math.min(rx, w / 2, h / 2)), paint: f.paint });
    const fit = safeWidth(rows[i].label, fs) < w - fs && h > fs * (el.dataLabels ? 2.8 : 1.8);
    if (el.xLabels && fit) {
      prims.push({ k: "text", x: r2(x + fs * 0.5), y: r2(y + fs * 0.5), text: rows[i].label, size: fs, anchor: "start", weight: 600, fill: ink, baseline: "hanging" });
      if (el.dataLabels) prims.push({ k: "text", x: r2(x + fs * 0.5), y: r2(y + fs * 1.8), text: formatNumber(vals[i]), size: fs * 0.9, anchor: "start", fill: ink, baseline: "hanging" });
    }
  });
}

// ---------------------------------------------------------------- packed circles

/** Deterministic greedy circle packing; centres around (0,0) for the given radii. */
export function packCircles(radii: number[]): { x: number; y: number }[] {
  const placed: { x: number; y: number; r: number }[] = [];
  const out = radii.map(() => ({ x: 0, y: 0 }));
  const order = radii.map((_, i) => i).sort((a, b) => radii[b] - radii[a] || a - b);
  for (const i of order) {
    const r = radii[i];
    if (r <= 0) continue;
    if (!placed.length) {
      placed.push({ x: 0, y: 0, r });
      continue;
    }
    let best: { x: number; y: number; d: number } | null = null;
    for (const p of placed)
      for (let s = 0; s < 36; s++) {
        const a = (s / 36) * Math.PI * 2;
        const x = p.x + Math.cos(a) * (p.r + r + 0.5);
        const y = p.y + Math.sin(a) * (p.r + r + 0.5);
        if (placed.some((q) => Math.hypot(q.x - x, q.y - y) < q.r + r - 1e-9)) continue;
        const d = Math.hypot(x, y);
        if (!best || d < best.d - 1e-9) best = { x, y, d };
      }
    const c = best ?? { x: 0, y: 0 };
    placed.push({ x: c.x, y: c.y, r });
    out[i] = { x: c.x, y: c.y };
  }
  return out;
}

function packedScene(el: ChartElement, f: Frame) {
  const { W, fs, pad, top, bottom, prims } = f;
  const rows = el.data.rows;
  const vals = rows.map((r) => Math.max(0, num(r.values[0]) ?? 0));
  const radii = vals.map((v) => Math.sqrt(v));
  const pos = packCircles(radii);
  const live = radii.map((_, i) => i).filter((i) => radii[i] > 0);
  if (!live.length) return;
  const minX = Math.min(...live.map((i) => pos[i].x - radii[i]));
  const maxX = Math.max(...live.map((i) => pos[i].x + radii[i]));
  const minY = Math.min(...live.map((i) => pos[i].y - radii[i]));
  const maxY = Math.max(...live.map((i) => pos[i].y + radii[i]));
  const boxW = W - pad * 2;
  const boxH = bottom - top;
  const k = Math.min(boxW / Math.max(1e-9, maxX - minX), boxH / Math.max(1e-9, maxY - minY));
  const ox = pad + (boxW - (maxX - minX) * k) / 2 - minX * k;
  const oy = top + (boxH - (maxY - minY) * k) / 2 - minY * k;
  const ink = f.paint === "tint" ? f.tc : "#ffffff";
  for (const i of live) {
    const r = radii[i] * k;
    const cx = ox + pos[i].x * k;
    const cy = oy + pos[i].y * k;
    prims.push({ k: "circle", cx: r2(cx), cy: r2(cy), r: r2(Math.max(0.5, r - 1)), fill: sliceColor(el, i), paint: f.paint });
    if (el.xLabels && safeWidth(rows[i].label, fs) < r * 1.7 && r > fs) {
      prims.push({ k: "text", x: r2(cx), y: r2(cy - (el.dataLabels ? fs * 0.55 : 0)), text: rows[i].label, size: fs, anchor: "middle", weight: 600, fill: ink, baseline: "middle" });
      if (el.dataLabels) prims.push({ k: "text", x: r2(cx), y: r2(cy + fs * 0.6), text: formatNumber(vals[i]), size: fs * 0.9, anchor: "middle", fill: ink, baseline: "middle" });
    }
  }
}

// ---------------------------------------------------------------- progress ring / radial progress / progress bar

export const progressPct = (v: number | null | undefined, max: number) => clamp((num(v) ?? 0) / max, 0, 1);

function ringScene(el: ChartElement, f: Frame) {
  const { W, fs, tc, pad, top, bottom, prims } = f;
  const cap = el.rounded > 0 ? "round" : "butt";
  const max = el.progressMax;
  const cx = W / 2;
  const cy = (top + bottom) / 2;
  const R = Math.max(4, Math.min(W - pad * 2, bottom - top) / 2);
  if (el.chartType === "progress-ring") {
    const row = el.data.rows[0];
    const thick = Math.max(2, R * (1 - el.donutHole / 100));
    const rr = R - thick / 2;
    const pct = progressPct(row?.values[0], max);
    prims.push({ k: "circle", cx: r2(cx), cy: r2(cy), r: r2(rr), fill: "none", stroke: TRACK, sw: r2(thick) });
    if (pct > 0) prims.push({ k: "path", d: strokeArc(cx, cy, rr, -Math.PI / 2, -Math.PI / 2 + pct * Math.PI * 2), stroke: row?.color ?? el.data.series[0].color, sw: r2(thick), cap });
    const big = Math.max(fs, (rr - thick / 2) * 0.55);
    prims.push({ k: "text", x: r2(cx), y: r2(cy), text: `${Math.round(pct * 100)}%`, size: r2(big), anchor: "middle", weight: 700, fill: tc, baseline: "middle" });
    if (el.xLabels && row?.label) prims.push({ k: "text", x: r2(cx), y: r2(cy + big * 0.7), text: row.label, size: fs, anchor: "middle", fill: tc, baseline: "hanging" });
    return;
  }
  // Radial progress: one concentric ring per row, outermost first.
  const rows = el.data.rows.slice(0, 8);
  const n = Math.max(1, rows.length);
  const hole = (R * el.donutHole) / 100 / 2;
  const ringW = (R - hole) / n;
  const thick = Math.max(2, ringW * 0.72);
  rows.forEach((row, i) => {
    const rr = R - ringW * i - ringW / 2;
    const pct = progressPct(row.values[0], max);
    prims.push({ k: "circle", cx: r2(cx), cy: r2(cy), r: r2(rr), fill: "none", stroke: TRACK, sw: r2(thick) });
    if (pct > 0) prims.push({ k: "path", d: strokeArc(cx, cy, rr, -Math.PI / 2, -Math.PI / 2 + pct * Math.PI * 2), stroke: sliceColor(el, i), sw: r2(thick), cap });
    if (el.xLabels || el.dataLabels) {
      const text = [el.xLabels ? row.label : "", el.dataLabels ? `${Math.round(pct * 100)}%` : ""].filter(Boolean).join(" ");
      prims.push({ k: "text", x: r2(cx - fs * 0.4), y: r2(cy - rr), text, size: r2(Math.min(fs, thick * 0.8)), anchor: "end", fill: tc, baseline: "middle" });
    }
  });
}

function progressBarScene(el: ChartElement, f: Frame) {
  const { W, fs, tc, pad, top, bottom, prims } = f;
  const rows = el.data.rows;
  const n = Math.max(1, rows.length);
  const slot = (bottom - top) / n;
  const labelH = el.xLabels || el.dataLabels ? fs * 1.4 : 0;
  const barH = Math.max(3, Math.min(slot - labelH - fs * 0.6, fs * 1.6));
  const w = W - pad * 2;
  const rx = (el.rounded / 100) * (barH / 2);
  rows.forEach((row, i) => {
    const y0 = top + i * slot + (slot - labelH - barH) / 2;
    const pct = progressPct(row.values[0], el.progressMax);
    if (el.xLabels) prims.push({ k: "text", x: r2(pad), y: r2(y0), text: row.label, size: fs, anchor: "start", weight: 600, fill: tc, baseline: "hanging" });
    if (el.dataLabels) prims.push({ k: "text", x: r2(pad + w), y: r2(y0), text: `${Math.round(pct * 100)}%`, size: fs, anchor: "end", fill: tc, baseline: "hanging" });
    const by = y0 + labelH;
    prims.push({ k: "rect", x: r2(pad), y: r2(by), w: r2(w), h: r2(barH), fill: TRACK, rx: r2(rx) });
    if (pct > 0) prims.push({ k: "rect", x: r2(pad), y: r2(by), w: r2(Math.max(rx * 2, w * pct)), h: r2(barH), fill: row.color ?? el.data.series[0].color, rx: r2(rx), paint: f.paint });
  });
}

// ---------------------------------------------------------------- funnel

function funnelScene(el: ChartElement, f: Frame) {
  const { W, fs, pad, top, bottom, prims } = f;
  const rows = el.data.rows;
  const vals = rows.map((r) => Math.max(0, num(r.values[0]) ?? 0));
  const max = Math.max(1e-9, ...vals);
  const n = Math.max(1, rows.length);
  const gap = Math.max(2, (el.spacing / 100) * 20);
  const h = Math.max(1, (bottom - top - gap * (n - 1)) / n);
  const full = W - pad * 2;
  const cx = W / 2;
  const ink = f.paint === "tint" ? f.tc : "#ffffff";
  // Stage width: a readable minimum plus the value's share, so late stages stay visible.
  const widthOf = (v: number) => full * (0.28 + 0.72 * (v / max));
  rows.forEach((row, i) => {
    const wTop = widthOf(vals[i]);
    const wBot = i < n - 1 ? widthOf(vals[i + 1]) : wTop * 0.8;
    const y = top + i * (h + gap);
    const d = `M${r2(cx - wTop / 2)},${r2(y)}H${r2(cx + wTop / 2)}L${r2(cx + wBot / 2)},${r2(y + h)}H${r2(cx - wBot / 2)}Z`;
    prims.push({ k: "path", d, fill: sliceColor(el, i), paint: f.paint });
    const text = [el.xLabels ? row.label : "", el.dataLabels ? formatNumber(vals[i]) : ""].filter(Boolean).join(" · ");
    if (!text) return;
    // Shrink to fit the stage; if it still cannot fit, put the label beside the stage.
    const room = Math.min(wTop, wBot) - fs * 0.6;
    const size = Math.min(fs, h * 0.6, room / Math.max(1, safeWidth(text, 1)));
    if (size >= fs * 0.6) prims.push({ k: "text", x: r2(cx), y: r2(y + h / 2), text, size: r2(size), anchor: "middle", weight: 600, fill: ink, baseline: "middle" });
    else prims.push({ k: "text", x: r2(cx + Math.max(wTop, wBot) / 2 + fs * 0.4), y: r2(y + h / 2), text, size: r2(Math.min(fs, h * 0.6)), anchor: "start", weight: 600, fill: f.tc, baseline: "middle" });
  });
}

// ---------------------------------------------------------------- radar

function radarScene(el: ChartElement, f: Frame) {
  const { W, fs, tc, pad, top, bottom, prims } = f;
  const rows = el.data.rows;
  const n = rows.length;
  if (n < 3) {
    prims.push({ k: "text", x: W / 2, y: (top + bottom) / 2, text: "Radar charts need at least 3 rows", size: fs, anchor: "middle", fill: tc, baseline: "middle" });
    return;
  }
  const labelW = el.xLabels ? Math.max(...rows.map((r) => safeWidth(r.label, fs))) + fs * 0.8 : 0;
  const R = Math.max(4, Math.min((W - pad * 2) / 2 - labelW, (bottom - top) / 2 - (el.xLabels ? fs * 1.4 : 0)));
  const cx = W / 2;
  const cy = (top + bottom) / 2;
  const vals = rows.flatMap((r) => el.data.series.map((_, k) => num(r.values[k]) ?? 0));
  const ticks = niceTicks(0, Math.max(0, ...vals), 4);
  const tmax = ticks[ticks.length - 1] || 1;
  const ang = (i: number) => -Math.PI / 2 + (i / n) * Math.PI * 2;
  const at = (i: number, v: number): [number, number] => [cx + Math.cos(ang(i)) * (v / tmax) * R, cy + Math.sin(ang(i)) * (v / tmax) * R];
  if (el.gridlines) ticks.slice(1).forEach((tk) => prims.push({ k: "path", d: polyline(rows.map((_, i) => at(i, tk)), false) + "Z", stroke: GRID, sw: 1 }));
  rows.forEach((r, i) => {
    const [x, y] = at(i, tmax);
    prims.push({ k: "line", x1: r2(cx), y1: r2(cy), x2: r2(x), y2: r2(y), stroke: GRID, sw: 1 });
    if (el.xLabels) {
      const c = Math.cos(ang(i));
      const anchor = Math.abs(c) < 0.2 ? "middle" : c > 0 ? "start" : "end";
      prims.push({ k: "text", x: r2(cx + c * (R + fs * 0.6)), y: r2(cy + Math.sin(ang(i)) * (R + fs * 0.6)), text: r.label, size: fs, anchor, fill: tc, baseline: "middle" });
    }
  });
  if (el.yLabels) ticks.slice(1).forEach((tk) => prims.push({ k: "text", x: r2(cx + fs * 0.3), y: r2(cy - (tk / tmax) * R), text: formatNumber(tk), size: fs * 0.8, anchor: "start", fill: AXIS, baseline: "middle" }));
  const sw = Math.max(1.5, fs * 0.16);
  el.data.series.forEach((s, k) => {
    const pts = rows.map((r, i) => at(i, Math.max(0, num(r.values[k]) ?? 0)));
    const d = polyline(pts, false) + "Z";
    prims.push({ k: "path", d, fill: s.color, opacity: f.paint === "solid" ? 0.25 : 0.4, paint: f.paint === "tint" ? "solid" : f.paint });
    prims.push({ k: "path", d, stroke: s.color, sw, dash: dashFor(el.lineStyle, sw) });
    if (el.markers) pts.forEach((p) => prims.push(point(el, p[0], p[1], Math.max(2, fs * 0.22), s.color)));
    if (el.dataLabels)
      rows.forEach((r, i) => {
        const v = num(r.values[k]);
        if (v !== null) prims.push({ k: "text", x: r2(pts[i][0]), y: r2(pts[i][1] - fs * 0.6), text: formatNumber(v), size: fs * 0.8, anchor: "middle", fill: tc });
      });
  });
}
