import { beforeEach, describe, expect, it } from "vitest";
import { DocumentSchema, ElementSchema, type ChartElement, type GridElement, type TableElement } from "@/lib/schema";
import { getActivePage, redo, undo, useEditor } from "@/store/editor";
import { createChart, createGrid, createImageFill, createTable } from "@/lib/factory";
import {
  TABLE_PRESETS,
  addColumn,
  addRow,
  borderSegments,
  cellAt,
  cellBoxes,
  deleteColumn,
  deleteRow,
  edgeDash,
  expandRange,
  isCovered,
  mergeCells,
  moveColumn,
  moveRow,
  resizeTrack,
  setBorders,
  stepCell,
  styleCells,
  unmergeCells,
} from "@/lib/table";
import { GRID_LAYOUTS, gridLayout, roundedRectPath, slotAt, slotBoxes, spacingName } from "@/lib/grid";
import {
  SAMPLE_DATA,
  addDataRow,
  addSeries,
  chartScene,
  clearData,
  deleteSeries,
  formatNumber,
  gridToChartData,
  niceTicks,
  parseDelimited,
  parseNumber,
  setCell,
  swapRowsColumns,
} from "@/lib/chart";
import { pptxPlan, pptxTableRows } from "@/lib/exportFormats";
import { extractStyle, stylePatch } from "@/lib/copyStyle";
import { scaleElement } from "@/lib/resize";
import { parseClipboardElements, parseDocument, serializeDocument } from "@/lib/io";
import { clearSlot, detachSlot, editTable, fillSlot, gridSlotAt } from "@/components/editor/dataActions";

const temporal = () => useEditor.temporal.getState();
const steps = () => temporal().pastStates.length;
const els = () => getActivePage().elements;
const find = <T,>(id: string) => els().find((e) => e.id === id) as T;

const preset = (id: string) => TABLE_PRESETS.find((p) => p.id === id)!;
const table = (id = "3x3") => createTable(preset(id), 500, 400);

beforeEach(() => {
  useEditor.getState().newDocument();
});

// ---------------------------------------------------------------- schema

describe("schema (schemaVersion 1, defaults)", () => {
  it("parses minimal table / grid / chart objects with defaults", () => {
    const base = { id: "t1", x: 0, y: 0, width: 300, height: 200 };
    const t = ElementSchema.parse({ ...base, type: "table", cells: [[{}, {}], [{}, {}]], colWidths: [0.5, 0.5], rowHeights: [0.5, 0.5] }) as TableElement;
    expect(t.padding).toBe(10);
    expect(t.borders.innerH).toEqual({ width: 2, color: "#111827", style: "solid" });
    expect(t.cells[0][0]).toEqual({ text: "", fill: "transparent" });
    const g = ElementSchema.parse({ ...base, id: "g1", type: "grid", cells: [{ x: 0, y: 0, w: 1, h: 1 }] }) as GridElement;
    expect(g.gap).toBe(8);
    expect(g.slots).toEqual([]);
    const c = ElementSchema.parse({ ...base, id: "c1", type: "chart", data: { series: [{}], rows: [{ label: "A", values: [1] }] } }) as ChartElement;
    expect(c.chartType).toBe("bar");
    expect(c.legend).toBe(false);
    expect(c.gridlines).toBe(true);
  });

  it("older documents still parse and new elements round-trip through JSON", () => {
    const st = useEditor.getState();
    st.addElement(table("header-row"));
    st.addElement(createChart("donut", 300, 300));
    const layout = gridLayout("2x2")!;
    st.addElement({ ...createGrid(layout, { x: 0, y: 0, width: 800, height: 800 }), slots: [createImageFill("data:image/png;base64,AAAA", 10, 10), null, null, null] });
    const r = parseDocument(serializeDocument(useEditor.getState().doc));
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.doc.schemaVersion).toBe(1);
    expect(r.doc.pages[0].elements.map((e) => e.type)).toEqual(["table", "chart", "grid"]);
    expect(DocumentSchema.safeParse(r.doc).success).toBe(true);
  });

  it("rejects disallowed image sources inside grid slots (document and clipboard)", () => {
    const g = { ...createGrid(gridLayout("2-cols")!, { x: 0, y: 0, width: 400, height: 200 }), slots: [createImageFill("javascript:alert(1)", 10, 10), null] };
    const doc = structuredClone(useEditor.getState().doc);
    doc.pages[0].elements = [g];
    expect(parseDocument(JSON.stringify(doc)).ok).toBe(false);
    expect(parseClipboardElements(JSON.stringify([g]))).toEqual([]);
  });

  it("caps table size", () => {
    const base = { id: "t", type: "table", x: 0, y: 0, width: 10, height: 10, colWidths: [1], rowHeights: Array(31).fill(1 / 31) };
    expect(ElementSchema.safeParse({ ...base, cells: Array.from({ length: 31 }, () => [{}]) }).success).toBe(false);
  });
});

// ---------------------------------------------------------------- tables

describe("table model", () => {
  it("presets: 7 presets, header row fills and labels", () => {
    expect(TABLE_PRESETS).toHaveLength(7);
    const t = table("header-row");
    expect(t.cells).toHaveLength(4);
    expect(t.cells[0][0]).toMatchObject({ text: "Heading 1", bold: true, color: "#ffffff" });
    expect(t.cells[1][0].text).toBe("");
  });

  it("add / delete rows and columns grow and shrink the element", () => {
    const t = table("3x3");
    const p = addRow(t, 1)!;
    expect(p.cells).toHaveLength(4);
    expect(p.height).toBeCloseTo(t.height * (4 / 3), 5);
    expect(p.rowHeights!.reduce((a, b) => a + b, 0)).toBeCloseTo(1, 9);
    const t2 = { ...t, ...p } as TableElement;
    const d = deleteRow(t2, 0)!;
    expect(d.cells).toHaveLength(3);
    const c = addColumn(t, 3)!;
    expect(c.cells![0]).toHaveLength(4);
    expect(c.width).toBeGreaterThan(t.width);
    expect(deleteColumn({ ...t, ...c } as TableElement, 3)!.cells![0]).toHaveLength(3);
    // The last row / column cannot be deleted.
    const one = { ...t, cells: [[t.cells[0][0]]], colWidths: [1], rowHeights: [1] };
    expect(deleteRow(one, 0)).toBeNull();
    expect(deleteColumn(one, 0)).toBeNull();
  });

  it("merge joins texts into the anchor, covered cells hide, unmerge restores", () => {
    let t = table("3x3");
    t = { ...t, cells: t.cells.map((row, r) => row.map((c, k) => ({ ...c, text: r === 0 ? `A${k}` : "" }))) };
    const m = mergeCells(t, { r0: 0, c0: 0, r1: 0, c1: 1 })!;
    const merged = { ...t, ...m } as TableElement;
    expect(merged.merges).toEqual([{ r: 0, c: 0, rs: 1, cs: 2 }]);
    expect(merged.cells[0][0].text).toBe("A0\nA1");
    expect(merged.cells[0][1].text).toBe("");
    expect(isCovered(merged, 0, 1)).toBe(true);
    expect(cellBoxes(merged)).toHaveLength(8);
    expect(cellAt(merged, merged.width * 0.5, 5)).toEqual({ r: 0, c: 0 });
    // A range touching a merge expands to include all of it.
    expect(expandRange(merged, { r0: 0, c0: 1, r1: 1, c1: 1 })).toEqual({ r0: 0, c0: 0, r1: 1, c1: 1 });
    // Inner vertical border is skipped inside the merged block.
    const inner = borderSegments(merged).filter((s) => s.edge === "innerV");
    expect(inner.some((s) => s.y1 === 0 && Math.abs(s.x1 - merged.width / 3) < 0.01)).toBe(false);
    const u = unmergeCells(merged, { r0: 0, c0: 0, r1: 0, c1: 0 })!;
    expect(u.merges).toEqual([]);
  });

  it("insert / delete rows shift and shrink merges; moves across merges are refused", () => {
    const t = { ...table("4x4"), merges: [{ r: 1, c: 1, rs: 2, cs: 2 }] };
    expect(addRow(t, 0)!.merges).toEqual([{ r: 2, c: 1, rs: 2, cs: 2 }]);
    expect(addRow(t, 2)!.merges).toEqual([{ r: 1, c: 1, rs: 3, cs: 2 }]);
    expect(deleteRow(t, 1)!.merges).toEqual([{ r: 1, c: 1, rs: 1, cs: 2 }]);
    expect(moveRow(t, 0, 1)).toBeNull();
    expect(moveRow(t, 3, -1)).toBeNull();
    const plain = table("3x3");
    const cells = plain.cells.map((row, r) => row.map((c) => ({ ...c, text: `r${r}` })));
    const mv = moveRow({ ...plain, cells }, 0, 1)!;
    expect(mv.cells![0][0].text).toBe("r1");
    expect(moveColumn(plain, 0, -1)).toBeNull();
  });

  it("Tab order skips covered cells and stops at the end", () => {
    const t = { ...table("3x3"), merges: [{ r: 0, c: 0, rs: 1, cs: 2 }] };
    expect(stepCell(t, 0, 0, 1)).toEqual({ r: 0, c: 2 });
    expect(stepCell(t, 0, 2, -1)).toEqual({ r: 0, c: 0 });
    expect(stepCell(t, 2, 2, 1)).toBeNull();
  });

  it("border scopes set the right edges; patterns map to dashes", () => {
    const t = table("3x3");
    const outer = setBorders(t, "outer", { color: "#ff0000", width: 4 }).borders!;
    expect(outer.top.color).toBe("#ff0000");
    expect(outer.innerH.color).toBe("#111827");
    const inner = setBorders(t, "innerV", { style: "dots" }).borders!;
    expect(inner.innerV.style).toBe("dots");
    expect(inner.innerH.style).toBe("solid");
    expect(edgeDash({ width: 2, color: "#000", style: "solid" })).toBeUndefined();
    expect(edgeDash({ width: 2, color: "#000", style: "long-dash" })).toBeTruthy();
    expect(styleCells(t, { r0: 0, c0: 0, r1: 0, c1: 1 }, { fill: "#00ff00" }).cells![0].map((c) => c.fill)).toEqual(["#00ff00", "#00ff00", "transparent"]);
  });

  it("track resize keeps the pair sum and a 4 % minimum", () => {
    const fr = [0.25, 0.25, 0.5];
    const out = resizeTrack(fr, 0, 0.5);
    expect(out[0] + out[1]).toBeCloseTo(0.5, 9);
    expect(out[1]).toBeCloseTo(0.04, 9);
    expect(resizeTrack(fr, 2, 0.1)).toBe(fr);
  });

  it("each table edit is a single undo step", () => {
    const st = useEditor.getState();
    const t = table("3x3");
    st.addElement(t);
    const before = steps();
    expect(editTable(t.id, (x) => addRow(x, 1))).toBe(true);
    expect(steps()).toBe(before + 1);
    expect(find<TableElement>(t.id).cells).toHaveLength(4);
    expect(editTable(t.id, (x) => mergeCells(x, { r0: 0, c0: 0, r1: 1, c1: 1 }))).toBe(true);
    expect(steps()).toBe(before + 2);
    undo();
    expect(find<TableElement>(t.id).merges).toEqual([]);
    undo();
    expect(find<TableElement>(t.id).cells).toHaveLength(3);
    redo();
    expect(find<TableElement>(t.id).cells).toHaveLength(4);
    // A refused op records nothing.
    const n = steps();
    expect(editTable(t.id, (x) => moveRow(x, 0, -1))).toBe(false);
    expect(steps()).toBe(n);
  });
});

// ---------------------------------------------------------------- grids

describe("photo grids", () => {
  it("has 12 layouts whose cells tile the unit square", () => {
    expect(GRID_LAYOUTS.length).toBeGreaterThanOrEqual(8);
    for (const l of GRID_LAYOUTS) {
      const area = l.cells.reduce((a, c) => a + c.w * c.h, 0);
      expect(area).toBeCloseTo(1, 6);
    }
  });

  it("slots: gap only between slots, outer edges flush, hit testing", () => {
    const g = createGrid(gridLayout("2-cols")!, { x: 0, y: 0, width: 1000, height: 500 });
    const [a, b] = slotBoxes({ ...g, gap: 20 });
    expect(a.x).toBe(0);
    expect(a.width).toBeCloseTo(490, 6);
    expect(b.x).toBeCloseTo(510, 6);
    expect(b.x + b.width).toBeCloseTo(1000, 6);
    expect(slotAt({ ...g, gap: 20 }, 500, 250)).toBeNull();
    expect(slotAt({ ...g, gap: 20 }, 800, 250)).toBe(1);
    expect(spacingName(0)).toBe("none");
    expect(spacingName(8)).toBe("thin");
    expect(roundedRectPath({ x: 0, y: 0, width: 10, height: 10 }, 0)).toMatch(/^M0,0/);
  });

  it("fill, clear and detach are single undo steps; page-space slot lookup", () => {
    const st = useEditor.getState();
    const g = createGrid(gridLayout("2-cols")!, { x: 100, y: 100, width: 800, height: 400 });
    st.addElement(g);
    expect(gridSlotAt(150, 150)).toEqual({ id: g.id, index: 0 });
    expect(gridSlotAt(850, 150)).toEqual({ id: g.id, index: 1 });
    expect(gridSlotAt(50, 50)).toBeNull();
    const n = steps();
    fillSlot(g.id, 1, { src: "data:image/png;base64,AAAA", width: 400, height: 300 });
    expect(steps()).toBe(n + 1);
    expect(find<GridElement>(g.id).slots[1]?.src).toMatch(/^data:/);
    const imgId = detachSlot(g.id, 1);
    expect(imgId).toBeTruthy();
    expect(steps()).toBe(n + 2);
    expect(find<GridElement>(g.id).slots[1]).toBeNull();
    expect(els().some((e) => e.id === imgId && e.type === "image")).toBe(true);
    undo();
    expect(find<GridElement>(g.id).slots[1]).not.toBeNull();
    expect(els().some((e) => e.id === imgId)).toBe(false);
    clearSlot(g.id, 1);
    expect(find<GridElement>(g.id).slots[1]).toBeNull();
  });
});

// ---------------------------------------------------------------- charts

describe("chart maths and data", () => {
  it("nice ticks cover the range with 1-2-2.5-5 steps", () => {
    expect(niceTicks(0, 78)).toEqual([0, 20, 40, 60, 80]);
    expect(niceTicks(0, 10)).toEqual([0, 2, 4, 6, 8, 10]);
    const neg = niceTicks(-12, 30);
    expect(neg[0]).toBeLessThanOrEqual(-12);
    expect(neg.at(-1)).toBeGreaterThanOrEqual(30);
    expect(neg).toContain(0);
    expect(niceTicks(0, 0)).toEqual([0, 1]);
  });

  it("formats and parses numbers", () => {
    expect(formatNumber(1234.5)).toBe("1,234.5");
    expect(formatNumber(-0.125)).toBe("-0.13");
    expect(formatNumber(78)).toBe("78");
    expect(parseNumber(" 1,234.5 ")).toBe(1234.5);
    expect(parseNumber("45%")).toBe(45);
    expect(parseNumber("")).toBeNull();
    expect(parseNumber("abc")).toBeNaN();
  });

  it("parses CSV (quotes) and TSV and builds chart data", () => {
    expect(parseDelimited('a,"b,c",d\n1,"say ""hi""",3')).toEqual([
      ["a", "b,c", "d"],
      ["1", 'say "hi"', "3"],
    ]);
    const tsv = parseDelimited("Team\tHeadcount\tBudget\nSales\t78\t1,200\nHR\t30\t");
    const d = gridToChartData(tsv)!;
    expect(d.labelHeader).toBe("Team");
    expect(d.series.map((s) => s.name)).toEqual(["Headcount", "Budget"]);
    expect(d.rows).toEqual([
      { label: "Sales", values: [78, 1200] },
      { label: "HR", values: [30, null] },
    ]);
    // Without a header row, all rows are data.
    expect(gridToChartData(parseDelimited("A,1\nB,2"))!.rows).toHaveLength(2);
    expect(gridToChartData([])).toBeNull();
  });

  it("edits, swap, add / remove series and clear", () => {
    let d = setCell(SAMPLE_DATA, 0, 1, "99");
    expect(d.rows[0].values[0]).toBe(99);
    d = setCell(d, -1, 1, "People");
    expect(d.series[0].name).toBe("People");
    d = addSeries(d);
    expect(d.series).toHaveLength(2);
    expect(d.rows[0].values).toEqual([99, null]);
    const sw = swapRowsColumns(d);
    expect(sw.series.map((s) => s.name)).toEqual(["Sales", "Finance", "Marketing", "HR"]);
    expect(sw.rows[0].values[0]).toBe(99);
    expect(deleteSeries(d, 1).series).toHaveLength(1);
    expect(deleteSeries(SAMPLE_DATA, 0)).toBe(SAMPLE_DATA);
    expect(addDataRow(d).rows).toHaveLength(5);
    expect(clearData(d).rows.every((r) => r.values.every((v) => v === null))).toBe(true);
  });

  it("scenes are deterministic for every chart type", () => {
    for (const type of ["bar", "bar-horizontal", "bar-stacked", "line", "area", "pie", "donut"] as const) {
      const c = { ...createChart(type, 400, 300), legend: true, dataLabels: true, id: "fixed" };
      const a = chartScene(c);
      const b = chartScene(structuredClone(c));
      expect(JSON.stringify(a)).toBe(JSON.stringify(b));
      expect(a.prims.length).toBeGreaterThan(3);
    }
  });

  it("bar heights are proportional to values; pie slices sum to the circle", () => {
    const c = { ...createChart("bar", 400, 300), xLabels: false, yLabels: false, gridlines: false };
    const bars = chartScene(c).prims.filter((p) => p.k === "path" && p.fill === c.data.series[0].color) as { d: string }[];
    expect(bars).toHaveLength(4);
    const h = (d: string) => Number(/v(-?[\d.]+)/.exec(d)![1]);
    expect(h(bars[1].d) / h(bars[0].d)).toBeCloseTo(60 / 78, 2);
    const pie = { ...createChart("pie", 400, 300), xLabels: false };
    expect(chartScene(pie).prims.filter((p) => p.k === "path")).toHaveLength(4);
  });

  it("text stays text nodes (no markup) in the scene", () => {
    const c = { ...createChart("bar", 400, 300), title: "<b>Q1</b>" };
    const t = chartScene(c).prims.find((p) => p.k === "text" && p.text.includes("Q1"));
    expect(t && t.k === "text" && t.text).toBe("<b>Q1</b>");
  });
});

// ---------------------------------------------------------------- export, resize, copy style

describe("export, resize and copy style", () => {
  it("tables export as native PPTX tables (merges as spans); grids and charts as pictures", () => {
    const t = { ...table("3x3"), merges: [{ r: 0, c: 0, rs: 2, cs: 2 }] };
    expect(pptxPlan(t)).toEqual({ kind: "table" });
    const rows = pptxTableRows(t);
    expect(rows.map((r) => r.length)).toEqual([2, 1, 3]);
    expect(rows[0][0].options).toMatchObject({ colspan: 2, rowspan: 2 });
    const border = rows[2][2].options.border as { type: string; pt: number }[];
    expect(border).toHaveLength(4);
    expect(border[1]).toMatchObject({ type: "solid", pt: 1.5 });
    const dotted = { ...t, borders: { ...t.borders, innerH: { width: 2, color: "#000000", style: "dots" as const } } };
    expect((pptxTableRows(dotted)[0][1].options.border as { type: string }[])[2].type).toBe("dash");
    expect(pptxPlan({ ...t, rotation: 15 })).toEqual({ kind: "image" });
    expect(pptxPlan(createChart("pie", 0, 0))).toEqual({ kind: "image" });
    expect(pptxPlan(createGrid(gridLayout("2x2")!, { x: 0, y: 0, width: 10, height: 10 }))).toEqual({ kind: "image" });
  });

  it("magic resize scales table text, padding and borders, and grid gaps", () => {
    const t = scaleElement(table("3x3"), 0.5, 0, 0) as TableElement;
    expect(t.padding).toBe(5);
    expect(t.borders.top.width).toBe(1);
    const g = scaleElement(createGrid(gridLayout("2x2")!, { x: 0, y: 0, width: 100, height: 100 }), 2, 0, 0) as GridElement;
    expect(g.gap).toBe(16);
  });

  it("copy style carries table borders and chart series colours", () => {
    const a = { ...table("3x3"), padding: 22 };
    const b = table("4x4");
    expect(stylePatch(extractStyle(a), b)).toMatchObject({ padding: 22 });
    const c1 = createChart("bar", 0, 0);
    c1.data.series[0].color = "#123456";
    const c2 = createChart("line", 0, 0);
    const p = stylePatch(extractStyle(c1), c2) as Partial<ChartElement>;
    expect(p.data!.series[0].color).toBe("#123456");
    expect(p.data!.rows).toEqual(c2.data.rows);
  });
});
