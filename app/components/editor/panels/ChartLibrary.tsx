"use client";

import { memo, useMemo, useState } from "react";
import { ArrowLeft, Table2 } from "lucide-react";
import { useEditor } from "@/store/editor";
import { CHART_CATEGORIES, type ChartCategory } from "@/lib/chart";
import { CHART_PRESETS, drawerItems, searchPresets, type ChartPreset } from "@/lib/chartCatalog";
import { createChartFromPreset } from "@/lib/factory";
import { ChartView } from "../DataViews";
import { SearchBox, SectionTitle, cx } from "../ui";
import { dragProps, insertAtCenter } from "./insert";

/**
 * Elements › Charts (batch 4B-2): a compact row on the Elements root and a
 * categorised "← Charts" library with search, Start with data, and per
 * category See all (which adds themed design variants).
 */

/** Mini SVG preview: the real renderer with labels off at thumbnail size. */
export const ChartThumb = memo(function ChartThumb({ preset, theme = "classic", w = 72, h = 50 }: { preset: ChartPreset; theme?: string; w?: number; h?: number }) {
  const el = useMemo(() => {
    const c = createChartFromPreset(preset, 0, 0, theme);
    const big = c.chartType === "progress-ring" || c.chartType === "semi-donut";
    return {
      ...c,
      id: `thumb-${preset.id}-${theme}`,
      x: 0,
      y: 0,
      width: 160,
      height: 110,
      title: "",
      legend: false,
      dataLabels: false,
      xLabels: false,
      yLabels: false,
      gridlines: c.chartType === "radar" ? true : false,
      fontSize: big ? 14 : 10,
      explode: Math.min(c.explode, 4),
    };
  }, [preset, theme]);
  return (
    <span className={cx("block overflow-hidden rounded-md", el.background !== "transparent" && "p-0.5")} style={{ width: w, height: h, background: el.background !== "transparent" ? el.background : undefined }} aria-hidden>
      <ChartView el={el} />
    </span>
  );
});

function ChartTile({ preset, theme, label }: { preset: ChartPreset; theme: string; label: string }) {
  const payload = { kind: "chart" as const, chartType: preset.chartType, preset: preset.id, theme };
  const recent = { key: `chart:${preset.id}:${theme}`, label: `${preset.label} chart` };
  return (
    <button
      type="button"
      aria-label={`Add ${label} chart`}
      title={label}
      data-chart-preset={preset.id}
      data-chart-theme={theme}
      onClick={() => void insertAtCenter(payload, recent)}
      {...dragProps(payload, recent)}
      className="flex w-[84px] shrink-0 flex-col items-center gap-1 rounded-lg p-1.5 text-[11px] leading-tight text-neutral-600 hover:bg-neutral-100"
    >
      <span className="flex h-[54px] w-[76px] items-center justify-center rounded-md bg-neutral-50">
        <ChartThumb preset={preset} theme={theme} />
      </span>
      <span className="line-clamp-2 text-center">{preset.label}</span>
    </button>
  );
}

/** Root of the Elements drawer: one tile per category, scrolling sideways, plus See all. */
export function ChartsSection({ onSeeAll }: { onSeeAll: () => void }) {
  const firsts = CHART_CATEGORIES.map((c) => CHART_PRESETS.find((p) => p.category === c.id)!).filter(Boolean);
  return (
    <section aria-label="Charts">
      <SectionTitle
        action={
          <button type="button" className="text-xs font-medium text-neutral-600 hover:text-neutral-900" onClick={onSeeAll}>
            See all
          </button>
        }
      >
        Charts
      </SectionTitle>
      <div className="-mx-1 flex gap-1 overflow-x-auto px-1 pb-1" role="list" aria-label="Chart types">
        {firsts.map((p) => (
          <div role="listitem" key={p.id}>
            <ChartTile preset={p} theme="classic" label={p.label} />
          </div>
        ))}
      </div>
    </section>
  );
}

/** Insert the basic bar chart and open the chart panel on its Data tab. */
export async function startWithData() {
  await insertAtCenter({ kind: "chart", chartType: "bar", preset: "bar", theme: "classic" });
  useEditor.getState().setSidePanel("chart");
}

function CategorySection({ id, label }: { id: ChartCategory; label: string }) {
  const [expanded, setExpanded] = useState(false);
  const items = drawerItems(id, expanded);
  return (
    <section aria-label={label}>
      <SectionTitle
        action={
          <button type="button" aria-expanded={expanded} className="text-xs font-medium text-neutral-600 hover:text-neutral-900" onClick={() => setExpanded((e) => !e)}>
            {expanded ? "Show less" : "See all"}
          </button>
        }
      >
        {label}
      </SectionTitle>
      <div className={cx("-mx-1 gap-1 px-1 pb-1", expanded ? "grid grid-cols-3" : "flex overflow-x-auto")}>
        {items.map((it) => (
          <ChartTile key={it.key} preset={it.preset} theme={it.theme} label={it.label} />
        ))}
      </div>
    </section>
  );
}

/** The "← Charts" library view. */
export function ChartLibrary({ onBack }: { onBack: () => void }) {
  const [query, setQuery] = useState("");
  const hits = useMemo(() => searchPresets(query), [query]);
  const searching = query.trim().length > 0;
  return (
    <div className="space-y-4">
      <div className="flex items-center gap-2">
        <button type="button" aria-label="Go back" onClick={onBack} className="flex h-8 w-8 items-center justify-center rounded-md hover:bg-neutral-100">
          <ArrowLeft size={18} />
        </button>
        <h3 className="text-sm font-semibold">Charts</h3>
      </div>
      <SearchBox label="Search charts" value={query} onChange={setQuery} />
      <button
        type="button"
        onClick={() => void startWithData()}
        className="flex h-9 w-full items-center justify-center gap-2 rounded-lg bg-violet-600 text-sm font-medium text-white hover:bg-violet-700"
      >
        <Table2 size={16} /> Start with data
      </button>
      {searching ? (
        <section aria-label="Search results">
          <SectionTitle>Results</SectionTitle>
          {hits.length ? (
            <div className="grid grid-cols-3 gap-1">
              {hits.map((p) => (
                <ChartTile key={p.id} preset={p} theme="classic" label={p.label} />
              ))}
            </div>
          ) : (
            <p className="text-sm text-neutral-500">No charts match “{query}”.</p>
          )}
        </section>
      ) : (
        CHART_CATEGORIES.map((c) => <CategorySection key={c.id} id={c.id} label={c.label} />)
      )}
    </div>
  );
}
