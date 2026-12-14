import type { ChartData, ChartElement, ChartTypeName } from "./schema";
import { CHART_CATEGORIES, CHART_PALETTE, SAMPLE_DATA, SAMPLE_MULTI, chartTypeInfo, type ChartCategory } from "./chart";

/**
 * Chart library (batch 4B-2): colour themes, the categorised drawer entries
 * with realistic starter data, and per-type defaults. Everything here is
 * plain data; inserting or restyling a chart is one store update.
 */

// ---------------------------------------------------------------- colour themes

export interface ChartTheme {
  id: string;
  label: string;
  colors: string[];
  /** Chart background and text colour the theme implies. */
  background: string;
  textColor: string;
}

export const CHART_THEMES: ChartTheme[] = [
  { id: "classic", label: "Classic blue and purple", colors: CHART_PALETTE, background: "transparent", textColor: "#374151" },
  { id: "pastel", label: "Pastel", colors: ["#93c5fd", "#c4b5fd", "#fbcfe8", "#a7f3d0", "#fde68a", "#fed7aa", "#bae6fd", "#ddd6fe"], background: "transparent", textColor: "#4b5563" },
  { id: "vibrant", label: "Vibrant", colors: ["#ef4444", "#f59e0b", "#10b981", "#3b82f6", "#8b5cf6", "#ec4899", "#14b8a6", "#f97316"], background: "transparent", textColor: "#1f2937" },
  { id: "mono", label: "Monochrome", colors: ["#111827", "#374151", "#4b5563", "#6b7280", "#9ca3af", "#cbd5e1", "#1f2937", "#d1d5db"], background: "transparent", textColor: "#111827" },
  { id: "navy", label: "Corporate navy", colors: ["#1e3a8a", "#2563eb", "#60a5fa", "#0f766e", "#94a3b8", "#1d4ed8", "#38bdf8", "#475569"], background: "transparent", textColor: "#1e293b" },
  { id: "sunset", label: "Warm sunset", colors: ["#f97316", "#fb7185", "#f59e0b", "#e11d48", "#fdba74", "#be123c", "#fcd34d", "#c2410c"], background: "transparent", textColor: "#431407" },
  { id: "forest", label: "Forest", colors: ["#166534", "#22c55e", "#84cc16", "#065f46", "#a3e635", "#15803d", "#4d7c0f", "#86efac"], background: "transparent", textColor: "#14532d" },
  { id: "dark", label: "Dark contrast", colors: ["#38bdf8", "#facc15", "#f472b6", "#4ade80", "#a78bfa", "#fb923c", "#2dd4bf", "#f87171"], background: "#0f172a", textColor: "#e2e8f0" },
  { id: "ocean", label: "Ocean", colors: ["#0369a1", "#0ea5e9", "#06b6d4", "#14b8a6", "#7dd3fc", "#0e7490", "#5eead4", "#155e75"], background: "transparent", textColor: "#0c4a6e" },
];

export const chartTheme = (id: string) => CHART_THEMES.find((t) => t.id === id) ?? CHART_THEMES[0];

/** Row colours that mean "remaining" (gauge track) and are kept by theming. */
const KEEP = new Set(["#e5e7eb", "#334155"]);

/** Recolour a chart's data with a theme (series and row colours). */
export function themeData(data: ChartData, theme: ChartTheme): ChartData {
  const c = theme.colors;
  return {
    ...data,
    series: data.series.map((s, k) => ({ ...s, color: c[k % c.length] })),
    rows: data.rows.map((r, i) => {
      if (r.color && KEEP.has(r.color.toLowerCase())) return { ...r, color: theme.background === "transparent" ? "#e5e7eb" : "#334155" };
      return { ...r, color: c[i % c.length] };
    }),
  };
}

/** The patch that applies a theme to a chart (one undo step). */
export function applyThemePatch(el: Pick<ChartElement, "data">, themeId: string): Partial<ChartElement> {
  const theme = chartTheme(themeId);
  return { palette: theme.id, data: themeData(el.data, theme), background: theme.background, textColor: theme.textColor };
}

// ---------------------------------------------------------------- starter data

const D = (labelHeader: string, series: string[], rows: [string, ...(number | null)[]][]): ChartData => ({
  labelHeader,
  series: series.map((name, k) => ({ name, color: CHART_PALETTE[k % CHART_PALETTE.length] })),
  rows: rows.map(([label, ...values]) => ({ label, values })),
});

const DATA = {
  team: SAMPLE_DATA,
  quarters: SAMPLE_MULTI,
  channels: D("Channel", ["Share of traffic (%)"], [["Organic search", 42], ["Paid ads", 31], ["Email", 18], ["Social", 12], ["Referral", 9]]),
  regions: D("Region", ["Hardware", "Software", "Services"], [["North", 32, 24, 14], ["South", 26, 30, 12], ["East", 18, 22, 20], ["West", 28, 16, 18]]),
  survey: D("Question", ["Agree", "Neutral", "Disagree"], [["Easy to use", 62, 24, 14], ["Good value", 48, 30, 22], ["Would recommend", 70, 18, 12], ["Fast support", 41, 35, 24]]),
  revenue: D("Month", ["Revenue ($k)"], [["Jan", 42], ["Feb", 48], ["Mar", 45], ["Apr", 56], ["May", 61], ["Jun", 67]]),
  visits: D("Month", ["Website", "App", "Store"], [["Jan", 120, 80, 40], ["Feb", 135, 95, 42], ["Mar", 128, 110, 47], ["Apr", 150, 118, 52], ["May", 162, 131, 58], ["Jun", 171, 140, 61]]),
  temperature: D("Month", ["Avg temperature (°C)"], [["Jan", 4], ["Feb", 6], ["Mar", 10], ["Apr", 14], ["May", 18], ["Jun", 22], ["Jul", 25], ["Aug", 24], ["Sep", 20], ["Oct", 14], ["Nov", 8], ["Dec", 5]]),
  forecast: D("Week", ["Forecast"], [["W1", 30], ["W2", 34], ["W3", 33], ["W4", 39], ["W5", 44], ["W6", 47]]),
  share: D("Brand", ["Market share (%)"], [["Northwind", 38], ["Contoso", 27], ["Fabrikam", 18], ["Others", 17]]),
  budget: D("Category", ["Budget ($k)"], [["Marketing", 45], ["Engineering", 80], ["Operations", 30], ["Design", 25]]),
  gauge: { ...D("Metric", ["Score"], [["Satisfaction", 67], ["Remaining", 33]]), rows: [{ label: "Satisfaction", values: [67] }, { label: "Remaining", values: [33], color: "#e5e7eb" }] } as ChartData,
  users: D("Year", ["Active users (k)"], [["2020", 12], ["2021", 19], ["2022", 27], ["2023", 34], ["2024", 46], ["2025", 58]]),
  energy: D("Year", ["Solar", "Wind", "Hydro"], [["2021", 12, 18, 25], ["2022", 16, 21, 24], ["2023", 22, 25, 26], ["2024", 29, 28, 25], ["2025", 36, 31, 27]]),
  heights: D("Person", ["Height (cm)", "Weight (kg)"], [["A", 152, 50], ["B", 160, 56], ["C", 165, 61], ["D", 170, 66], ["E", 174, 70], ["F", 178, 76], ["G", 183, 81], ["H", 188, 88]]),
  countries: D("Country", ["GDP per capita ($k)", "Life expectancy", "Population (m)"], [["Aland", 12, 71, 40], ["Borea", 25, 76, 12], ["Cyra", 38, 79, 65], ["Dunmor", 51, 82, 8], ["Esker", 9, 66, 110], ["Fenwick", 30, 78, 30]]),
  apps: D("Category", ["Hours per week"], [["Social", 14], ["Video", 11], ["Messaging", 8], ["Games", 6], ["News", 4], ["Music", 4], ["Shopping", 3], ["Maps", 2]]),
  teams: D("Team", ["People"], [["Engineering", 48], ["Sales", 30], ["Support", 22], ["Marketing", 16], ["Design", 10], ["Finance", 8], ["Legal", 4]]),
  course: D("Goal", ["Completion"], [["Course completion", 67]]),
  goals: D("Goal", ["Progress (%)"], [["Steps", 82], ["Sleep", 64], ["Water", 45]]),
  tasks: D("Task", ["Done (%)"], [["Research", 100], ["Design", 75], ["Build", 50], ["Launch", 20]]),
  ages: D("Age group", ["Customers"], [["18–24", 14], ["25–34", 32], ["35–44", 27], ["45–54", 18], ["55–64", 10], ["65+", 5]]),
  pipeline: D("Stage", ["People"], [["Visitors", 12000], ["Sign-ups", 5400], ["Trials", 2100], ["Customers", 640]]),
  skills: D("Skill", ["Alex", "Sam"], [["Design", 8, 6], ["Writing", 6, 9], ["Research", 7, 7], ["Coding", 9, 4], ["Speaking", 5, 8], ["Planning", 7, 6]]),
};

// ---------------------------------------------------------------- drawer entries

export interface ChartPreset {
  id: string;
  category: ChartCategory;
  label: string;
  chartType: ChartTypeName;
  data: ChartData;
  /** Style fields that make the variant (smooth, dotted, pill...). */
  style?: Partial<ChartElement>;
  /** Extra search words. */
  keywords?: string;
}

const P = (id: string, category: ChartCategory, label: string, chartType: ChartTypeName, data: ChartData, style?: Partial<ChartElement>, keywords?: string): ChartPreset => ({
  id,
  category,
  label,
  chartType,
  data,
  style,
  keywords,
});

/** The drawer's base entries, in category order (parity: Elements › Charts). */
export const CHART_PRESETS: ChartPreset[] = [
  P("bar", "bar", "Vertical bar", "bar", DATA.team, { rounded: 0 }, "column"),
  P("bar-horizontal", "bar", "Horizontal bar", "bar-horizontal", DATA.channels, { dataLabels: true }, "row"),
  P("bar-grouped", "bar", "Grouped bar", "bar", DATA.quarters, { legend: true }, "clustered multi"),
  P("bar-stacked", "bar", "Stacked bar", "bar-stacked", DATA.regions, { legend: true }, "column"),
  P("bar-horizontal-stacked", "bar", "Stacked row", "bar-horizontal-stacked", DATA.survey, { legend: true, spacing: 30 }, "horizontal stacked likert"),
  P("line", "line", "Line", "line", DATA.revenue, {}, "trend"),
  P("line-multi", "line", "Multi-line", "line", DATA.visits, { legend: true }, "lines series"),
  P("line-smooth", "line", "Smooth curved line", "line", DATA.temperature, { smooth: true, markers: false }, "curve spline"),
  P("line-dotted", "line", "Dotted line", "line", DATA.forecast, { lineStyle: "dotted", pointStyle: "outlined" }, "dashed forecast"),
  P("pie", "pie", "Pie", "pie", DATA.share, {}, "slices"),
  P("donut", "pie", "Donut", "donut", DATA.budget, { legend: true, xLabels: false }, "doughnut ring"),
  P("semi-donut", "pie", "Semi-donut (gauge)", "semi-donut", DATA.gauge, { xLabels: false, donutHole: 70 }, "gauge half meter"),
  P("area", "area", "Area", "area", DATA.users, { smooth: true }, "filled"),
  P("area-stacked", "area", "Stacked area", "area-stacked", DATA.energy, { legend: true }, "cumulative"),
  P("scatter", "scatter", "Scatterplot", "scatter", DATA.heights, {}, "points correlation dot"),
  P("bubble", "scatter", "Bubbleplot", "bubble", DATA.countries, { dataLabels: true }, "bubbles size"),
  P("treemap", "hierarchy", "Treemap", "treemap", DATA.apps, { dataLabels: true, rounded: 20 }, "rectangles nested"),
  P("packed-circles", "hierarchy", "Packed circles", "packed-circles", DATA.teams, { dataLabels: true }, "bubble pack"),
  P("progress-ring", "infographic", "Progress ring", "progress-ring", DATA.course, { rounded: 100, donutHole: 78 }, "percentage kpi circle"),
  P("radial-progress", "infographic", "Radial progress", "radial-progress", DATA.goals, { rounded: 100, dataLabels: true, legend: true, xLabels: false }, "rings activity"),
  P("progress-bar", "infographic", "Progress bar", "progress-bar", DATA.tasks, { rounded: 100, dataLabels: true }, "pill horizontal"),
  P("histogram", "other", "Histogram", "histogram", DATA.ages, { spacing: 2 }, "distribution bins"),
  P("funnel", "other", "Funnel", "funnel", DATA.pipeline, { dataLabels: true }, "conversion pipeline"),
  P("radar", "other", "Radar (spider)", "radar", DATA.skills, { legend: true, yLabels: false }, "spider web polar"),
];

export const chartPreset = (id: string) => CHART_PRESETS.find((p) => p.id === id);

/** Default drawer entry for a chart type. */
export const defaultPresetFor = (t: ChartTypeName) => CHART_PRESETS.find((p) => p.chartType === t) ?? CHART_PRESETS[0];

/** Design variants shown under "See all": every entry in three extra themes. */
export const VARIANT_THEMES = ["pastel", "navy", "dark"] as const;

export interface DrawerItem {
  key: string;
  preset: ChartPreset;
  theme: string;
  label: string;
}

/** Drawer items for a category: base entries, then (when expanded) themed variants. */
export function drawerItems(category: ChartCategory, expanded: boolean): DrawerItem[] {
  const base = CHART_PRESETS.filter((p) => p.category === category);
  const items: DrawerItem[] = base.map((p) => ({ key: p.id, preset: p, theme: "classic", label: p.label }));
  if (expanded)
    for (const th of VARIANT_THEMES)
      for (const p of base) items.push({ key: `${p.id}:${th}`, preset: p, theme: th, label: `${p.label}, ${chartTheme(th).label}` });
  return items;
}

/** Search entries by name, category, type and keywords. */
export function searchPresets(query: string): ChartPreset[] {
  const q = query.trim().toLowerCase();
  if (!q) return CHART_PRESETS;
  const words = q.split(/\s+/);
  return CHART_PRESETS.filter((p) => {
    const hay = `${p.label} ${CHART_CATEGORIES.find((c) => c.id === p.category)?.label ?? ""} ${chartTypeInfo(p.chartType).label} ${p.keywords ?? ""}`.toLowerCase();
    return words.every((w) => hay.includes(w));
  });
}

/** Default element size for a type. */
export function chartSize(t: ChartTypeName): { width: number; height: number } {
  if (t === "pie" || t === "donut" || t === "packed-circles" || t === "progress-ring" || t === "radial-progress" || t === "radar") return { width: 640, height: 560 };
  if (t === "semi-donut") return { width: 640, height: 420 };
  if (t === "progress-bar") return { width: 760, height: 380 };
  return { width: 800, height: 520 };
}
