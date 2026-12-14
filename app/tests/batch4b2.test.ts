import { beforeEach, describe, expect, it } from "vitest";
import { ElementSchema, type ChartElement } from "@/lib/schema";
import { ChartType } from "@/lib/schema";
import { getActivePage, redo, undo, useEditor } from "@/store/editor";
import { createChart, createChartFromPreset } from "@/lib/factory";
import { CHART_CATEGORIES, CHART_TYPES, chartScene, chartSummary, legendItems, packCircles, pieRadius, squarify, textWidth } from "@/lib/chart";
import { CHART_PRESETS, CHART_THEMES, applyThemePatch, chartPreset, defaultPresetFor, drawerItems, searchPresets } from "@/lib/chartCatalog";
import { pptxPlan } from "@/lib/exportFormats";
import { editChart } from "@/components/editor/dataActions";

const steps = () => useEditor.temporal.getState().pastStates.length;
const chartById = (id: string) => getActivePage().elements.find((e) => e.id === id) as ChartElement;
const preset = (id: string) => chartPreset(id)!;

beforeEach(() => {
  useEditor.getState().newDocument();
});

describe("chart library catalogue", () => {
  it("has the 8 Canva categories with the requested entries", () => {
    expect(CHART_CATEGORIES.map((c) => c.label)).toEqual([
      "Bar charts",
      "Line charts",
      "Pie and donut charts",
      "Area charts",
      "Scatter and dot charts",
      "Hierarchy charts",
      "Infographic charts",
      "Other charts",
    ]);
    const labels = (cat: string) => CHART_PRESETS.filter((p) => p.category === cat).map((p) => p.label);
    expect(labels("bar")).toEqual(["Vertical bar", "Horizontal bar", "Grouped bar", "Stacked bar", "Stacked row"]);
    expect(labels("line")).toEqual(["Line", "Multi-line", "Smooth curved line", "Dotted line"]);
    expect(labels("pie")).toEqual(["Pie", "Donut", "Semi-donut (gauge)"]);
    expect(labels("area")).toEqual(["Area", "Stacked area"]);
    expect(labels("scatter")).toEqual(["Scatterplot", "Bubbleplot"]);
    expect(labels("hierarchy")).toEqual(["Treemap", "Packed circles"]);
    expect(labels("infographic")).toEqual(["Progress ring", "Radial progress", "Progress bar"]);
    expect(labels("other")).toEqual(["Histogram", "Funnel", "Radar (spider)"]);
  });

  it("every chart type has metadata and a default entry", () => {
    for (const t of ChartType.options) {
      expect(CHART_TYPES.some((x) => x.type === t)).toBe(true);
      expect(defaultPresetFor(t).chartType).toBe(t);
    }
  });

  it("has 8+ colour themes; See all adds themed variants; search finds by keyword", () => {
    expect(CHART_THEMES.length).toBeGreaterThanOrEqual(8);
    expect(CHART_THEMES.map((t) => t.id)).toEqual(expect.arrayContaining(["classic", "pastel", "vibrant", "mono", "navy", "sunset", "forest", "dark"]));
    expect(drawerItems("pie", false)).toHaveLength(3);
    expect(drawerItems("pie", true).length).toBeGreaterThan(6);
    expect(searchPresets("gauge").map((p) => p.id)).toEqual(["semi-donut"]);
    expect(searchPresets("spider").map((p) => p.id)).toEqual(["radar"]);
  });

  it("variants are style fields on existing types (dotted, smooth, grouped)", () => {
    expect(createChartFromPreset(preset("line-dotted"), 0, 0).lineStyle).toBe("dotted");
    expect(createChartFromPreset(preset("line-smooth"), 0, 0).smooth).toBe(true);
    expect(createChartFromPreset(preset("bar-grouped"), 0, 0).data.series).toHaveLength(2);
  });
});

describe("schema back-compat", () => {
  it("a Batch 4B chart without the new fields parses with defaults", () => {
    const old = { id: "c", type: "chart", x: 0, y: 0, width: 400, height: 300, chartType: "donut", data: { series: [{}], rows: [{ label: "A", values: [1] }] } };
    const c = ElementSchema.parse(old) as ChartElement;
    expect(c).toMatchObject({ lineStyle: "solid", markers: true, pointStyle: "filled", fillStyle: "solid", explode: 0, progressMax: 100, palette: "classic" });
  });
});

describe("rendering", () => {
  const all = CHART_PRESETS.flatMap((p) => CHART_THEMES.slice(0, 3).map((t) => createChartFromPreset(p, 400, 300, t.id)));

  it("every entry renders a deterministic scene without NaN", () => {
    for (const c of all) {
      const a = JSON.stringify(chartScene(c));
      expect(a).not.toMatch(/NaN|Infinity/);
      expect(a).toBe(JSON.stringify(chartScene(structuredClone(c))));
      expect(chartScene(c).prims.length).toBeGreaterThan(2);
    }
  });

  it("every type survives empty data and type switching", () => {
    const base = createChart("bar", 0, 0);
    for (const t of ChartType.options) {
      const empty = { ...base, chartType: t, data: { ...base.data, rows: [] } };
      expect(JSON.stringify(chartScene(empty))).not.toMatch(/NaN|Infinity/);
      const switched = { ...base, chartType: t };
      expect(JSON.stringify(chartScene(switched))).not.toMatch(/NaN|Infinity/);
    }
  });

  it("pie / donut outside labels stay inside the box (long labels, small box)", () => {
    for (const t of ["pie", "donut", "semi-donut"] as const) {
      const c: ChartElement = {
        ...createChart(t, 0, 0),
        width: 420,
        height: 320,
        fontSize: 18,
        xLabels: true,
        dataLabels: true,
        data: {
          labelHeader: "Dept",
          series: [{ name: "Budget", color: "#4a7ff7" }],
          rows: [
            { label: "Marketing", values: [45] },
            { label: "Engineering and IT", values: [80] },
            { label: "Operations", values: [30] },
            { label: "Customer success", values: [25] },
          ],
        },
      };
      for (const p of chartScene(c).prims) {
        if (p.k !== "text") continue;
        const w = textWidth(p.text, p.size) * 1.1;
        const x0 = p.anchor === "start" ? p.x : p.anchor === "end" ? p.x - w : p.x - w / 2;
        expect(x0, `${t} "${p.text}"`).toBeGreaterThanOrEqual(-0.5);
        expect(x0 + w, `${t} "${p.text}"`).toBeLessThanOrEqual(c.width + 0.5);
        expect(p.y).toBeGreaterThanOrEqual(0);
        expect(p.y).toBeLessThanOrEqual(c.height);
      }
      expect(pieRadius(c, { w: 400, h: 300 }, t === "semi-donut")).toBeGreaterThan(20);
    }
  });

  it("progress ring shows value / max and clamps", () => {
    const c = createChartFromPreset(preset("progress-ring"), 0, 0);
    expect(chartScene(c).prims.some((p) => p.k === "text" && p.text === "67%")).toBe(true);
    const over = { ...c, progressMax: 50 };
    expect(chartScene(over).prims.some((p) => p.k === "text" && p.text === "100%")).toBe(true);
  });

  it("treemap tiles fill the box proportionally; circle packing has no overlaps", () => {
    const rects = squarify([6, 3, 1], { x: 0, y: 0, w: 100, h: 50 });
    const area = rects.map((r) => r.w * r.h);
    expect(area[0] / area[2]).toBeCloseTo(6, 5);
    expect(area.reduce((a, b) => a + b, 0)).toBeCloseTo(5000, 5);
    for (const r of rects) {
      expect(r.x + r.w).toBeLessThanOrEqual(100 + 1e-9);
      expect(r.y + r.h).toBeLessThanOrEqual(50 + 1e-9);
    }
    const radii = [5, 4, 3, 3, 2, 1];
    const pos = packCircles(radii);
    for (let i = 0; i < radii.length; i++)
      for (let j = i + 1; j < radii.length; j++) expect(Math.hypot(pos[i].x - pos[j].x, pos[i].y - pos[j].y)).toBeGreaterThanOrEqual(radii[i] + radii[j] - 1e-6);
  });

  it("outlined points, dashes and gradient paint are in the scene", () => {
    const c = { ...createChartFromPreset(preset("line-dotted"), 0, 0), fillStyle: "gradient" as const };
    const prims = chartScene(c).prims;
    expect(prims.some((p) => p.k === "path" && !!p.dash)).toBe(true);
    expect(prims.some((p) => p.k === "circle" && p.fill === "#ffffff" && !!p.stroke)).toBe(true);
    const bars = chartScene({ ...createChart("bar", 0, 0), fillStyle: "gradient" }).prims;
    expect(bars.some((p) => p.k === "path" && p.paint === "gradient")).toBe(true);
  });

  it("legend and alt text follow the type", () => {
    const pie = createChart("pie", 0, 0);
    expect(legendItems(pie).map((i) => i.label)).toEqual(pie.data.rows.map((r) => r.label));
    expect(chartSummary(pie)).toMatch(/^Pie chart of Market share/);
    expect(pptxPlan(createChartFromPreset(preset("treemap"), 0, 0))).toEqual({ kind: "image" });
  });
});

describe("editing is one undo step", () => {
  it("type switching keeps data; theme applies colours + background", () => {
    const st = useEditor.getState();
    const c = createChartFromPreset(preset("bar-grouped"), 400, 300);
    st.addElement(c);
    const n = steps();
    editChart(c.id, () => ({ chartType: "radar" }));
    expect(steps()).toBe(n + 1);
    expect(chartById(c.id).chartType).toBe("radar");
    expect(chartById(c.id).data).toEqual(c.data);
    editChart(c.id, (x) => applyThemePatch(x, "dark"));
    expect(steps()).toBe(n + 2);
    expect(chartById(c.id)).toMatchObject({ palette: "dark", background: "#0f172a" });
    expect(chartById(c.id).data.series[0].color).toBe(CHART_THEMES.find((t) => t.id === "dark")!.colors[0]);
    undo();
    expect(chartById(c.id).palette).toBe("classic");
    undo();
    expect(chartById(c.id).chartType).toBe("bar");
    redo();
    expect(chartById(c.id).chartType).toBe("radar");
  });

  it("themes keep the gauge's remaining track neutral", () => {
    const g = createChartFromPreset(preset("semi-donut"), 0, 0, "vibrant");
    expect(g.data.rows[1].color).toBe("#e5e7eb");
    expect(createChartFromPreset(preset("semi-donut"), 0, 0, "dark").data.rows[1].color).toBe("#334155");
  });
});
