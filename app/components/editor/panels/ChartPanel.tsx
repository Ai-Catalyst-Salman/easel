"use client";

import { useState } from "react";
import { ArrowLeftRight, Eraser, Plus, Trash2, Upload } from "lucide-react";
import { useActivePage, useEditor } from "@/store/editor";
import type { ChartElement, ChartTypeName } from "@/lib/schema";
import {
  CHART_CATEGORIES,
  CHART_TYPES,
  MAX_ROWS,
  dataHint,
  isCartesian,
  isRowColored,
  usesFirstSeriesOnly,
  MAX_SERIES,
  addDataRow,
  addSeries,
  clearData,
  deleteDataRow,
  deleteSeries,
  gridToChartData,
  isPieLike,
  parseDelimited,
  setCell,
  sliceColor,
  swapRowsColumns,
} from "@/lib/chart";
import { sliderGesture } from "../actions";
import { editChart, editChartData } from "../dataActions";
import { CHART_THEMES, applyThemePatch } from "@/lib/chartCatalog";
import { ColorButton, SliderField, cx } from "../ui";

/** Chart side panel: type switcher, Data tab (mini spreadsheet) and Settings tab (batch 4B parity §3). */
export function ChartPanel() {
  const page = useActivePage();
  const ids = useEditor((s) => s.selectedIds);
  const el = page.elements.find((e) => e.id === ids[0] && e.type === "chart") as ChartElement | undefined;
  const [tab, setTab] = useState<"data" | "settings">("data");
  if (!el) return <p className="text-sm text-neutral-500">Select a chart to edit it.</p>;
  return (
    <div className="space-y-4">
      <TypeSwitcher el={el} />
      <div role="tablist" aria-label="Chart panel" className="flex rounded-lg bg-neutral-100 p-0.5">
        {(["data", "settings"] as const).map((t) => (
          <button
            key={t}
            type="button"
            role="tab"
            aria-selected={tab === t}
            onClick={() => setTab(t)}
            className={cx("h-8 flex-1 rounded-md text-sm", tab === t ? "bg-white font-medium shadow-sm" : "text-neutral-600")}
          >
            {t === "data" ? "Data" : "Settings"}
          </button>
        ))}
      </div>
      <div role="tabpanel" aria-label={tab === "data" ? "Data" : "Settings"}>
        {tab === "data" ? <DataTab el={el} /> : <SettingsTab el={el} />}
      </div>
    </div>
  );
}

function TypeSwitcher({ el }: { el: ChartElement }) {
  return (
    <label className="block space-y-1 text-xs text-neutral-600">
      <span>Chart type</span>
      <select
        aria-label="Select chart type"
        value={el.chartType}
        // Only the type changes: data, colours and settings are kept (one undo step).
        onChange={(e) => editChart(el.id, () => ({ chartType: e.target.value as ChartTypeName }))}
        onKeyDown={(e) => e.stopPropagation()}
        className="h-9 w-full rounded-md border border-neutral-300 bg-white px-2 text-sm text-neutral-800"
      >
        {CHART_CATEGORIES.map((c) => (
          <optgroup key={c.id} label={c.label}>
            {CHART_TYPES.filter((t) => t.category === c.id).map((t) => (
              <option key={t.type} value={t.type}>
                {t.label}
              </option>
            ))}
          </optgroup>
        ))}
      </select>
    </label>
  );
}

function Cell({ value, label, onChange, numeric, header }: { value: string; label: string; onChange: (v: string) => void; numeric?: boolean; header?: boolean }) {
  const [draft, setDraft] = useState<string | null>(null);
  return (
    <input
      aria-label={label}
      value={draft ?? value}
      inputMode={numeric ? "decimal" : undefined}
      onFocus={() => setDraft(value)}
      onChange={(e) => {
        setDraft(e.target.value);
        onChange(e.target.value);
      }}
      onBlur={() => setDraft(null)}
      onKeyDown={(e) => {
        e.stopPropagation();
        if (e.key === "Enter") (e.target as HTMLInputElement).blur();
      }}
      className={cx("h-8 w-full min-w-0 border-0 bg-transparent px-1.5 text-xs outline-none focus:bg-violet-50", numeric && "text-right tabular-nums", header && "font-semibold")}
    />
  );
}

function DataTab({ el }: { el: ChartElement }) {
  const d = el.data;
  const [paste, setPaste] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const firstOnly = usesFirstSeriesOnly(el.chartType);
  const hint = dataHint(el.chartType);
  const set = (r: number, c: number) => (v: string) => editChartData(el.id, (data) => setCell(data, r, c, v), { coalesce: `chart-${el.id}-${r}-${c}` });
  const importText = (text: string) => {
    const data = gridToChartData(parseDelimited(text), d);
    if (!data) {
      setMsg("Nothing to import.");
      return;
    }
    editChartData(el.id, () => data);
    setMsg(`Imported ${data.rows.length} rows × ${data.series.length} series.`);
    setPaste(null);
  };
  const pickFile = () => {
    const input = document.createElement("input");
    input.type = "file";
    input.accept = ".csv,.tsv,.txt,text/csv,text/tab-separated-values,text/plain";
    input.onchange = async () => {
      const f = input.files?.[0];
      if (!f) return;
      if (f.size > 512 * 1024) return setMsg("File is too large (max 512 KB).");
      importText(await f.text());
    };
    input.click();
  };
  return (
    <div className="space-y-3">
      {hint && (
        <p className="text-xs text-neutral-500" data-chart-hint>
          {hint}
        </p>
      )}
      <div className="overflow-x-auto rounded-lg border border-neutral-200">
        <table className="w-full border-collapse text-xs" aria-label="Chart data">
          <thead>
            <tr className="bg-neutral-50">
              <th className="w-6 border-b border-neutral-200" />
              <th className="border-b border-r border-neutral-200 p-0">
                <Cell header value={d.labelHeader} label="Label column header" onChange={set(-1, 0)} />
              </th>
              {d.series.map((s, k) => (
                <th key={k} className="border-b border-r border-neutral-200 p-0">
                  <div className="flex items-center">
                    <Cell header value={s.name} label={`Series ${k + 1} name`} onChange={set(-1, k + 1)} />
                    {d.series.length > 1 && (
                      <button type="button" aria-label={`Delete series ${s.name}`} onClick={() => editChartData(el.id, (x) => deleteSeries(x, k))} className="px-1 text-neutral-400 hover:text-red-600">
                        <Trash2 size={12} />
                      </button>
                    )}
                  </div>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {d.rows.map((r, i) => (
              <tr key={i} className="group">
                <td className="border-b border-neutral-200 text-center">
                  <button type="button" aria-label={`Delete row ${i + 1}`} onClick={() => editChartData(el.id, (x) => deleteDataRow(x, i))} className="text-neutral-300 hover:text-red-600">
                    <Trash2 size={11} />
                  </button>
                </td>
                <td className="border-b border-r border-neutral-200 p-0">
                  <Cell value={r.label} label={`Row ${i + 1} label`} onChange={set(i, 0)} />
                </td>
                {d.series.map((s, k) => (
                  <td key={k} className="border-b border-r border-neutral-200 p-0">
                    <Cell numeric value={r.values[k] === null || r.values[k] === undefined ? "" : String(r.values[k])} label={`${r.label || `Row ${i + 1}`}, ${s.name}`} onChange={set(i, k + 1)} />
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="flex flex-wrap gap-1.5">
        <SmallButton disabled={d.rows.length >= MAX_ROWS} onClick={() => editChartData(el.id, (x) => addDataRow(x))}>
          <Plus size={12} /> Add row
        </SmallButton>
        <SmallButton disabled={d.series.length >= MAX_SERIES || firstOnly} onClick={() => editChartData(el.id, addSeries)} title={firstOnly ? "This chart type uses the first value column" : undefined}>
          <Plus size={12} /> Add series
        </SmallButton>
        <SmallButton onClick={() => editChartData(el.id, swapRowsColumns)}>
          <ArrowLeftRight size={12} /> Swap rows and columns
        </SmallButton>
        <SmallButton onClick={() => editChartData(el.id, clearData)}>
          <Eraser size={12} /> Clear data
        </SmallButton>
      </div>
      <div className="space-y-2 rounded-lg border border-dashed border-neutral-300 p-2">
        <div className="flex items-center justify-between">
          <span className="text-xs font-medium text-neutral-700">Import data</span>
          <div className="flex gap-1">
            <SmallButton onClick={() => setPaste(paste === null ? "" : null)}>Paste CSV/TSV</SmallButton>
            <SmallButton onClick={pickFile}>
              <Upload size={12} /> File
            </SmallButton>
          </div>
        </div>
        {paste !== null && (
          <>
            <textarea
              aria-label="Paste CSV or TSV data"
              value={paste}
              onChange={(e) => setPaste(e.target.value)}
              onKeyDown={(e) => e.stopPropagation()}
              placeholder={"Label,Series 1\nA,10\nB,20"}
              rows={5}
              className="w-full rounded-md border border-neutral-300 p-1.5 font-mono text-xs outline-none focus:border-violet-500"
            />
            <SmallButton onClick={() => importText(paste)}>Import pasted data</SmallButton>
          </>
        )}
        {msg && (
          <p role="status" className="text-xs text-neutral-500">
            {msg}
          </p>
        )}
      </div>
    </div>
  );
}

function SmallButton({ children, onClick, disabled, title }: { children: React.ReactNode; onClick: () => void; disabled?: boolean; title?: string }) {
  return (
    <button type="button" title={title} disabled={disabled} onClick={onClick} className="inline-flex h-7 items-center gap-1 rounded-md border border-neutral-300 px-2 text-xs text-neutral-700 hover:bg-neutral-50 disabled:opacity-40">
      {children}
    </button>
  );
}

function Toggle({ label, checked, onChange }: { label: string; checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <label className="flex items-center justify-between text-sm text-neutral-700">
      {label}
      <input type="checkbox" role="switch" aria-label={label} checked={checked} onChange={(e) => onChange(e.target.checked)} className="h-4 w-4 accent-violet-600" />
    </label>
  );
}

function ThemePicker({ el }: { el: ChartElement }) {
  return (
    <div role="radiogroup" aria-label="Colour theme" className="grid grid-cols-3 gap-1.5">
      {CHART_THEMES.map((t) => (
        <button
          key={t.id}
          type="button"
          role="radio"
          aria-checked={el.palette === t.id}
          aria-label={t.label}
          title={t.label}
          onClick={() => editChart(el.id, (c) => applyThemePatch(c, t.id))}
          className={cx(
            "flex flex-col items-stretch gap-1 rounded-lg border p-1.5 text-left",
            el.palette === t.id ? "border-violet-500 ring-1 ring-violet-500" : "border-neutral-200 hover:border-neutral-300",
          )}
        >
          <span className="flex h-4 overflow-hidden rounded" style={{ background: t.background !== "transparent" ? t.background : undefined }}>
            {t.colors.slice(0, 5).map((c) => (
              <span key={c} className="flex-1" style={{ background: c }} />
            ))}
          </span>
          <span className="truncate text-[10px] text-neutral-600">{t.label}</span>
        </button>
      ))}
    </div>
  );
}

function Segmented<T extends string>({ label, value, options, onChange }: { label: string; value: T; options: { v: T; label: string }[]; onChange: (v: T) => void }) {
  return (
    <div className="space-y-1">
      <div className="text-xs text-neutral-600">{label}</div>
      <div role="radiogroup" aria-label={label} className="flex rounded-lg bg-neutral-100 p-0.5">
        {options.map((o) => (
          <button
            key={o.v}
            type="button"
            role="radio"
            aria-checked={value === o.v}
            onClick={() => onChange(o.v)}
            className={cx("h-7 flex-1 rounded-md text-xs", value === o.v ? "bg-white font-medium shadow-sm" : "text-neutral-600")}
          >
            {o.label}
          </button>
        ))}
      </div>
    </div>
  );
}

function SettingsTab({ el }: { el: ChartElement }) {
  const set = (patch: Partial<ChartElement>, coalesce?: string) => editChart(el.id, () => patch, coalesce ? { coalesce } : undefined);
  const t = el.chartType;
  const rowColored = isRowColored(t);
  const cart = isCartesian(t);
  const bars = t.startsWith("bar") || t === "histogram";
  const lines = t === "line" || t.startsWith("area") || t === "radar";
  const points = lines || t === "scatter" || t === "bubble";
  const progress = t.includes("progress");
  const ringish = t === "donut" || t === "semi-donut" || t === "progress-ring" || t === "radial-progress";
  const first = el.data.rows[0]?.values[0];
  return (
    <div className="space-y-4">
      <section className="space-y-2" aria-label="Chart style">
        <h3 className="text-xs font-semibold uppercase tracking-wide text-neutral-500">Chart style</h3>
        <ThemePicker el={el} />
        <Segmented
          label="Fill"
          value={el.fillStyle}
          options={[
            { v: "solid", label: "Solid" },
            { v: "gradient", label: "Gradient" },
            { v: "tint", label: "Tinted" },
          ]}
          onChange={(v) => set({ fillStyle: v })}
        />
      </section>
      <section className="space-y-2" aria-label="Colours">
        <h3 className="text-xs font-semibold uppercase tracking-wide text-neutral-500">Colours</h3>
        {rowColored || t === "progress-bar"
          ? el.data.rows.map((r, i) => (
              <div key={i} className="flex items-center justify-between text-sm">
                <span className="truncate">{r.label || `Item ${i + 1}`}</span>
                <ColorButton
                  label={`Colour for ${r.label || `item ${i + 1}`}`}
                  value={r.color ?? sliceColor(el, i)}
                  onChange={(v) => editChartData(el.id, (d) => ({ ...d, rows: d.rows.map((x, j) => (j === i ? { ...x, color: v } : x)) }), { coalesce: `slice-${i}` })}
                />
              </div>
            ))
          : el.data.series.map((s, k) => (
              <div key={k} className="flex items-center justify-between text-sm">
                <span className="truncate">{s.name}</span>
                <ColorButton
                  label={`Colour for ${s.name}`}
                  value={s.color}
                  onChange={(v) => editChartData(el.id, (d) => ({ ...d, series: d.series.map((x, j) => (j === k ? { ...x, color: v } : x)) }), { coalesce: `series-${k}` })}
                />
              </div>
            ))}
      </section>
      <section className="space-y-2" aria-label="Text">
        <h3 className="text-xs font-semibold uppercase tracking-wide text-neutral-500">Text</h3>
        <label className="block space-y-1 text-xs text-neutral-600">
          <span>Title</span>
          <input
            aria-label="Chart title"
            value={el.title}
            maxLength={200}
            onChange={(e) => set({ title: e.target.value }, "chartTitle")}
            onKeyDown={(e) => e.stopPropagation()}
            className="h-8 w-full rounded-md border border-neutral-300 px-2 text-sm text-neutral-800 outline-none focus:border-violet-500"
          />
        </label>
        <Toggle label="Legend" checked={el.legend} onChange={(v) => set({ legend: v })} />
        <Toggle label="Data labels" checked={el.dataLabels} onChange={(v) => set({ dataLabels: v })} />
        <Toggle label={isPieLike(t) ? "Slice labels" : cart ? "Category labels" : "Labels"} checked={el.xLabels} onChange={(v) => set({ xLabels: v })} />
        {(cart || t === "scatter" || t === "bubble" || t === "radar") && <Toggle label="Value labels" checked={el.yLabels} onChange={(v) => set({ yLabels: v })} />}
        <div className="flex items-center justify-between text-sm text-neutral-700">
          Text colour
          <ColorButton label="Chart text colour" value={el.textColor} onChange={(v) => set({ textColor: v }, "chartText")} />
        </div>
        <SliderField label="Font size" value={el.fontSize} min={6} max={120} onChange={(v) => set({ fontSize: v }, "chartFont")} onGesture={sliderGesture} />
      </section>
      <section className="space-y-2" aria-label="Settings">
        <h3 className="text-xs font-semibold uppercase tracking-wide text-neutral-500">Settings</h3>
        {(cart || t === "scatter" || t === "bubble" || t === "radar") && <Toggle label="Grid lines" checked={el.gridlines} onChange={(v) => set({ gridlines: v })} />}
        {(bars || progress || t === "treemap") && (
          <Toggle label="Rounded corners" checked={el.rounded > 0} onChange={(v) => set({ rounded: v ? (progress ? 100 : 40) : 0 })} />
        )}
        {(bars || t === "treemap") && el.rounded > 0 && (
          <SliderField label="Corner rounding" value={el.rounded} min={0} max={100} onChange={(v) => set({ rounded: v }, "chartRound")} onGesture={sliderGesture} />
        )}
        {(bars || t === "treemap" || t === "funnel") && (
          <SliderField label={bars ? "Bar spacing" : "Spacing"} value={el.spacing} min={0} max={90} onChange={(v) => set({ spacing: v }, "chartSpacing")} onGesture={sliderGesture} />
        )}
        {(t === "line" || t.startsWith("area")) && (
          <Segmented
            label="Lines"
            value={el.smooth ? "smooth" : "straight"}
            options={[
              { v: "straight", label: "Straight" },
              { v: "smooth", label: "Smooth" },
            ]}
            onChange={(v) => set({ smooth: v === "smooth" })}
          />
        )}
        {lines && (
          <Segmented
            label="Line style"
            value={el.lineStyle}
            options={[
              { v: "solid", label: "Solid" },
              { v: "dashed", label: "Dashed" },
              { v: "dotted", label: "Dotted" },
            ]}
            onChange={(v) => set({ lineStyle: v })}
          />
        )}
        {lines && <Toggle label="Show points" checked={el.markers} onChange={(v) => set({ markers: v })} />}
        {points && (
          <Segmented
            label="Points"
            value={el.pointStyle}
            options={[
              { v: "filled", label: "Filled" },
              { v: "outlined", label: "Outlined" },
            ]}
            onChange={(v) => set({ pointStyle: v })}
          />
        )}
        {ringish && (
          <SliderField
            label="Donut thickness"
            value={100 - el.donutHole}
            min={10}
            max={70}
            onChange={(v) => set({ donutHole: 100 - v }, "chartHole")}
            onGesture={sliderGesture}
          />
        )}
        {isPieLike(t) && <SliderField label="Slice separation" value={el.explode} min={0} max={40} onChange={(v) => set({ explode: v }, "chartExplode")} onGesture={sliderGesture} />}
        {progress && (
          <>
            {t === "progress-ring" && (
              <SliderField
                label="Progress value"
                value={typeof first === "number" ? first : 0}
                min={0}
                max={el.progressMax}
                onChange={(v) => editChartData(el.id, (d) => setCell(d, 0, 1, String(v)), { coalesce: "chartProgress" })}
                onGesture={sliderGesture}
              />
            )}
            <SliderField label="Maximum value" value={el.progressMax} min={1} max={1000} onChange={(v) => set({ progressMax: Math.max(1, v) }, "chartMax")} onGesture={sliderGesture} />
          </>
        )}
        <div className="flex items-center justify-between text-sm text-neutral-700">
          Background
          <div className="flex items-center gap-1">
            {el.background !== "transparent" && (
              <button type="button" className="text-xs text-neutral-500 underline" onClick={() => set({ background: "transparent" })}>
                None
              </button>
            )}
            <ColorButton label="Chart background" value={el.background === "transparent" ? "#ffffff" : el.background} onChange={(v) => set({ background: v }, "chartBg")} />
          </div>
        </div>
      </section>
    </div>
  );
}
