"use client";

import { useState } from "react";
import { ArrowLeft, Crop, FlipHorizontal2, FlipVertical2, Palette, Sparkles, Sun, SquareDashed } from "lucide-react";
import { useActivePage, useEditor } from "@/store/editor";
import type { ImageAdjust } from "@/lib/schema";
import { ADJUST_CONTROLS, DEFAULT_ADJUST, FILTER_PRESETS, adjustToCssFilter, isDefaultAdjust } from "@/lib/imageFilters";
import { CROP_RATIOS } from "@/lib/crop";
import { sliderGesture } from "../actions";
import { applyFilterPreset, finishCrop, flip, lookOf, resetAdjust, setAdjust, setCropRatio, startCrop, type ImageTarget } from "../imageActions";
import { SliderField, cx } from "../ui";
import { ShadowPanel } from "./ShadowPanel";

function useImageTarget(): ImageTarget | null {
  const page = useActivePage();
  const ids = useEditor((s) => s.selectedIds);
  if (ids.length !== 1) return null;
  const el = page.elements.find((e) => e.id === ids[0]);
  if (!el) return null;
  if (el.type === "image") return el;
  if (el.type === "frame" && el.image) return el as ImageTarget;
  return null;
}

function FilterTile({ src, label, adjust, active, onClick }: { src: string; label: string; adjust: ImageAdjust; active: boolean; onClick: () => void }) {
  return (
    <button type="button" aria-label={`Filter ${label}`} aria-pressed={active} onClick={onClick} className="group flex flex-col items-center gap-1 text-xs text-neutral-700">
      <span className={cx("block aspect-square w-full overflow-hidden rounded-lg border-2", active ? "border-violet-600" : "border-transparent group-hover:border-neutral-300")}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={src} alt="" draggable={false} className="h-full w-full object-cover" style={{ filter: adjustToCssFilter(adjust, 80) }} />
      </span>
      {label}
    </button>
  );
}

const GROUP_ICON = { Light: Sun, Colour: Palette, Effects: Sparkles } as const;

function AdjustView({ target, onBack }: { target: ImageTarget; onBack: () => void }) {
  const look = lookOf(target);
  const adjust = { ...DEFAULT_ADJUST, ...look.adjust };
  const groups = [...new Set(ADJUST_CONTROLS.map((c) => c.group))];
  return (
    <div className="flex min-h-full flex-col">
      <div className="mb-3 flex items-center gap-2">
        <button type="button" aria-label="Go back" onClick={onBack} className="-ml-1 flex h-8 w-8 items-center justify-center rounded-md hover:bg-neutral-100">
          <ArrowLeft size={18} />
        </button>
        <h3 className="text-sm font-semibold">Adjust</h3>
      </div>
      <div className="flex-1 space-y-5">
        {groups.map((g) => {
          const Icon = GROUP_ICON[g];
          return (
            <section key={g} aria-label={g} className="space-y-3">
              <h4 className="flex items-center gap-2 text-sm font-semibold text-neutral-800">
                <Icon size={15} /> {g}
              </h4>
              {ADJUST_CONTROLS.filter((c) => c.group === g).map((c) => (
                <SliderField key={c.key} label={c.label} min={c.min} max={c.max} value={adjust[c.key]} onGesture={sliderGesture} onChange={(v) => setAdjust(c.key, v)} />
              ))}
            </section>
          );
        })}
      </div>
      <div className="sticky bottom-0 -mx-4 mt-4 border-t border-neutral-200 bg-white px-4 py-3">
        <button
          type="button"
          disabled={isDefaultAdjust(adjust)}
          onClick={resetAdjust}
          className="w-full rounded-lg border border-neutral-300 py-2 text-sm font-medium hover:bg-neutral-50 disabled:cursor-not-allowed disabled:opacity-40"
        >
          Reset adjustments
        </button>
      </div>
    </div>
  );
}

/** "Edit image" side panel: tools, Adjust sub-view and one-click filters. */
export function ImageEditPanel() {
  const target = useImageTarget();
  const [view, setView] = useState<"root" | "adjust" | "shadows">("root");
  if (!target) return <p className="text-sm text-neutral-500">Select an image, or a frame that holds an image, to edit it.</p>;
  if (view === "adjust") return <AdjustView target={target} onBack={() => setView("root")} />;
  if (view === "shadows") return <ShadowPanel onBack={() => setView("root")} />;
  const look = lookOf(target);
  const src = look.src;
  return (
    <div className="space-y-5">
      <section aria-label="Tools">
        <h3 className="mb-2 text-sm font-semibold text-neutral-800">Tools</h3>
        <div className="grid grid-cols-4 gap-2">
          {[
            { label: "Adjust", Icon: Sparkles, onClick: () => setView("adjust"), show: true },
            { label: "Shadows", Icon: SquareDashed, onClick: () => setView("shadows"), show: true },
            { label: "Crop", Icon: Crop, onClick: () => void startCrop(target.id), show: target.type === "image" },
            { label: "Flip H", Icon: FlipHorizontal2, onClick: () => flip("x"), show: true },
            { label: "Flip V", Icon: FlipVertical2, onClick: () => flip("y"), show: true },
          ]
            .filter((t) => t.show)
            .map(({ label, Icon, onClick }) => (
              <button key={label} type="button" onClick={onClick} className="flex flex-col items-center gap-1 text-xs text-neutral-700">
                <span className="flex h-14 w-14 items-center justify-center rounded-full border border-neutral-200 bg-white shadow-sm hover:bg-neutral-50">
                  <Icon size={20} />
                </span>
                {label}
              </button>
            ))}
        </div>
      </section>
      <section aria-label="Filters">
        <h3 className="mb-2 text-sm font-semibold text-neutral-800">Filters</h3>
        <div className="grid grid-cols-3 gap-2">
          <FilterTile src={src} label="None" adjust={DEFAULT_ADJUST} active={look.filter === "none" && isDefaultAdjust(look.adjust)} onClick={() => applyFilterPreset("none")} />
          {FILTER_PRESETS.map((f) => (
            <FilterTile key={f.id} src={src} label={f.label} adjust={f.adjust} active={look.filter === f.id} onClick={() => applyFilterPreset(f.id)} />
          ))}
        </div>
      </section>
    </div>
  );
}

function RatioGlyph({ value }: { value: number | null | "original" }) {
  if (value === null)
    return (
      <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
        <path d="M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5" />
      </svg>
    );
  if (value === "original")
    return (
      <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
        <rect x="3" y="5" width="18" height="14" rx="2" />
        <circle cx="9" cy="10" r="1.6" />
        <path d="m4 18 6-5 4 3 3-2 4 4" />
      </svg>
    );
  const w = value >= 1 ? 22 : 22 * value;
  const h = value >= 1 ? 22 / value : 22;
  return (
    <svg width="26" height="26" viewBox="0 0 26 26" aria-hidden>
      <rect x={(26 - w) / 2} y={(26 - h) / 2} width={w} height={h} rx="2" fill="none" stroke="currentColor" strokeWidth="2" />
    </svg>
  );
}

/** Crop side panel: aspect ratio presets, Cancel / Done (parity §3). */
export function CropPanel() {
  const crop = useEditor((s) => s.crop);
  if (!crop) return <p className="text-sm text-neutral-500">Select an image and choose Crop.</p>;
  return (
    <div className="space-y-4">
      <section aria-label="Aspect ratio">
        <h3 className="mb-2 text-sm font-semibold text-neutral-800">Aspect ratio</h3>
        <div className="grid grid-cols-3 gap-2">
          {CROP_RATIOS.map((r) => (
            <button
              key={r.id}
              type="button"
              aria-pressed={crop.ratio === r.id}
              aria-label={`Aspect ratio ${r.label}`}
              onClick={() => setCropRatio(r.id)}
              className="flex flex-col items-center gap-1 text-xs font-medium text-neutral-700"
            >
              <span
                className={cx(
                  "flex aspect-square w-full items-center justify-center rounded-xl border-2",
                  crop.ratio === r.id ? "border-violet-600 bg-white" : "border-transparent bg-neutral-100 hover:bg-neutral-200",
                )}
              >
                <RatioGlyph value={r.value} />
              </span>
              {r.label}
            </button>
          ))}
        </div>
      </section>
      <p className="text-xs text-neutral-500">Drag the box to move it and the handles to resize. Enter applies, Esc cancels.</p>
      <div className="flex gap-2 border-t border-neutral-200 pt-3">
        <button type="button" onClick={() => finishCrop(false)} className="flex-1 rounded-lg border border-neutral-300 py-2 text-sm font-medium hover:bg-neutral-50">
          Cancel
        </button>
        <button type="button" onClick={() => finishCrop(true)} className="flex-1 rounded-lg bg-violet-600 py-2 text-sm font-semibold text-white hover:bg-violet-700">
          Done
        </button>
      </div>
    </div>
  );
}
