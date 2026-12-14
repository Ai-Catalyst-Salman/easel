"use client";

import { useEffect, useRef, useState } from "react";
import { ArrowLeft, ChevronDown, Lock, LockOpen } from "lucide-react";
import { useEditor } from "@/store/editor";
import { RESIZE_PRESETS, clampPage, orientationOf, withOrientation, type Orientation } from "@/lib/resize";
import { UNITS, formatUnit, toPx, type Unit } from "@/lib/units";
import { cx } from "./ui";

/**
 * Resize popover (batch 4A parity §2): search, presets, custom size with
 * units, aspect lock and orientation, "Scale content to fit". Applying is one
 * undo step (store.resizeDesign).
 */
export function ResizePopover() {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => !ref.current?.contains(e.target as Node) && setOpen(false);
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    window.addEventListener("pointerdown", onDown);
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("pointerdown", onDown);
      window.removeEventListener("keydown", onKey);
    };
  }, [open]);
  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        role="menuitem"
        aria-haspopup="dialog"
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
        className="inline-flex h-8 items-center gap-1 rounded-md px-2.5 text-sm hover:bg-white/15"
      >
        Resize <ChevronDown size={14} />
      </button>
      {open && <ResizePanel onDone={() => setOpen(false)} />}
    </div>
  );
}

function ResizePanel({ onDone }: { onDone: () => void }) {
  const size = useEditor((s) => s.doc.size);
  const [query, setQuery] = useState("");
  const [custom, setCustom] = useState(false);
  const [w, setW] = useState<number>(size.width);
  const [h, setH] = useState<number>(size.height);
  const [unit, setUnit] = useState<Unit>("px");
  const [locked, setLocked] = useState(false);
  const [scale, setScale] = useState(true);
  const q = query.trim().toLowerCase();
  const presets = RESIZE_PRESETS.filter((p) => !q || p.label.toLowerCase().includes(q) || `${p.width}x${p.height}`.includes(q.replace("×", "x")));
  const orientation = orientationOf(w, h);

  const apply = (width: number, height: number) => {
    useEditor.getState().resizeDesign(width, height, scale);
    onDone();
  };
  const setWidthPx = (px: number) => {
    const nw = clampPage(px);
    if (locked && w > 0) setH(clampPage((nw * h) / w));
    setW(nw);
  };
  const setHeightPx = (px: number) => {
    const nh = clampPage(px);
    if (locked && h > 0) setW(clampPage((nh * w) / h));
    setH(nh);
  };
  const field = (label: "Width" | "Height", px: number, set: (px: number) => void) => (
    <label className="flex min-w-0 flex-1 flex-col gap-1 text-xs text-neutral-600">
      {label}
      <input
        type="number"
        role="spinbutton"
        aria-label={label}
        min={formatUnit(16, unit)}
        max={formatUnit(10000, unit)}
        step={unit === "px" ? 1 : 0.01}
        value={formatUnit(px, unit)}
        onChange={(e) => {
          const v = Number(e.target.value);
          if (Number.isFinite(v) && v > 0) set(toPx(v, unit));
        }}
        onKeyDown={(e) => e.stopPropagation()}
        className="h-9 w-full rounded-md border border-neutral-300 px-2 text-sm text-neutral-900 outline-none focus:border-violet-500"
      />
    </label>
  );

  return (
    <div role="region" aria-label="Resize options" className="absolute left-0 top-full z-50 mt-2 w-[320px] rounded-xl border border-neutral-200 bg-white p-3 text-neutral-900 shadow-2xl">
      <input
        type="search"
        aria-label="Search resize options"
        placeholder="Search resize options"
        value={query}
        onChange={(e) => {
          setQuery(e.target.value);
          setCustom(false);
        }}
        onKeyDown={(e) => e.stopPropagation()}
        className="mb-3 h-9 w-full rounded-lg border border-neutral-300 px-3 text-sm outline-none focus:border-violet-500"
      />
      {custom ? (
        <div className="space-y-3">
          <div className="flex items-center gap-1">
            <button type="button" aria-label="Back" onClick={() => setCustom(false)} className="-ml-1 flex h-7 w-7 items-center justify-center rounded hover:bg-neutral-100">
              <ArrowLeft size={16} />
            </button>
            <h3 className="text-sm font-semibold">Custom size</h3>
          </div>
          <div className="flex items-end gap-2">
            {field("Width", w, setWidthPx)}
            {field("Height", h, setHeightPx)}
            <label className="flex flex-col gap-1 text-xs text-neutral-600">
              Units
              <select
                aria-label="Units"
                title="Changing the unit converts the values"
                value={unit}
                onChange={(e) => setUnit(e.target.value as Unit)}
                className="h-9 rounded-md border border-neutral-300 px-1 text-sm text-neutral-900"
              >
                {UNITS.map((u) => (
                  <option key={u} value={u}>
                    {u}
                  </option>
                ))}
              </select>
            </label>
            <button
              type="button"
              aria-label="Lock the aspect ratio"
              aria-pressed={locked}
              title="Lock the aspect ratio"
              onClick={() => setLocked((l) => !l)}
              className={cx("mb-0.5 flex h-8 w-8 items-center justify-center rounded-md", locked ? "bg-violet-100 text-violet-700" : "text-neutral-600 hover:bg-neutral-100")}
            >
              {locked ? <Lock size={15} /> : <LockOpen size={15} />}
            </button>
          </div>
          <div role="group" aria-label="Orientation" className="flex gap-1.5 rounded-lg bg-neutral-100 p-1">
            {(["square", "portrait", "landscape"] as Orientation[]).map((o) => (
              <button
                key={o}
                type="button"
                disabled={orientation === o}
                aria-pressed={orientation === o}
                onClick={() => {
                  const r = withOrientation(w, h, o);
                  setW(r.width);
                  setH(r.height);
                }}
                className={cx("flex-1 rounded-md py-1.5 text-xs capitalize", orientation === o ? "bg-violet-200 text-violet-800" : "hover:bg-white")}
              >
                {o}
              </button>
            ))}
          </div>
        </div>
      ) : (
        <ul aria-label="Resize presets" className="max-h-72 space-y-0.5 overflow-y-auto">
          <li>
            <button type="button" onClick={() => setCustom(true)} className="flex w-full items-center justify-between rounded-md px-2 py-2 text-left text-sm hover:bg-neutral-100">
              Custom size <span className="text-xs text-neutral-500">{size.width} × {size.height} px</span>
            </button>
          </li>
          {presets.map((p) => {
            const current = p.width === size.width && p.height === size.height;
            return (
              <li key={p.id}>
                <button
                  type="button"
                  aria-current={current ? "true" : undefined}
                  onClick={() => apply(p.width, p.height)}
                  className={cx("flex w-full items-center justify-between rounded-md px-2 py-2 text-left text-sm hover:bg-neutral-100", current && "bg-violet-50 text-violet-800")}
                >
                  <span>{p.label}</span>
                  <span className="text-xs text-neutral-500">
                    {p.width} × {p.height} px{current ? " ✓" : ""}
                  </span>
                </button>
              </li>
            );
          })}
          {!presets.length && <li className="px-2 py-2 text-sm text-neutral-500">No sizes match “{query}”.</li>}
        </ul>
      )}
      <div className="mt-3 space-y-2 border-t border-neutral-200 pt-3">
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" checked={scale} onChange={(e) => setScale(e.target.checked)} className="accent-violet-600" />
          Scale content to fit
        </label>
        {custom && (
          <button
            type="button"
            disabled={w === size.width && h === size.height}
            onClick={() => apply(w, h)}
            className="h-9 w-full rounded-lg bg-violet-600 text-sm font-medium text-white hover:bg-violet-700 disabled:opacity-40"
          >
            Resize
          </button>
        )}
      </div>
    </div>
  );
}
