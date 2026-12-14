"use client";

import { useEffect, useRef, useState } from "react";
import { X } from "lucide-react";
import { useEditor, getActivePage } from "@/store/editor";
import { gridGuides } from "@/lib/presenter";
import { newId } from "@/lib/factory";

const PRESETS = [
  { label: "2 columns", cols: 2, rows: 1 },
  { label: "3 columns", cols: 3, rows: 1 },
  { label: "4 columns", cols: 4, rows: 1 },
  { label: "3 × 3 grid", cols: 3, rows: 3 },
];

/** "Add guides" (batch 4A §1): evenly spaced column/row guides, added as one undo step. */
export function AddGuidesDialog({ onClose }: { onClose: () => void }) {
  const [cols, setCols] = useState(3);
  const [rows, setRows] = useState(1);
  const [gap, setGap] = useState(0);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    ref.current?.querySelector<HTMLElement>("input")?.focus();
  }, []);
  const add = () => {
    const st = useEditor.getState();
    const { width, height } = st.doc.size;
    st.addRulerGuides(gridGuides(width, height, cols, rows, gap, () => newId("gd")));
    if (!st.view.rulers) st.setView({ rulers: true });
    onClose();
  };
  const num = (label: string, value: number, set: (v: number) => void, max: number) => (
    <label className="flex flex-1 flex-col gap-1 text-xs text-neutral-600">
      {label}
      <input
        type="number"
        min={label === "Gap (px)" ? 0 : 1}
        max={max}
        value={value}
        onChange={(e) => {
          const v = Math.round(Number(e.target.value));
          if (Number.isFinite(v)) set(Math.max(label === "Gap (px)" ? 0 : 1, Math.min(max, v)));
        }}
        className="h-9 rounded-md border border-neutral-300 px-2 text-sm text-neutral-900 outline-none focus:border-violet-500"
      />
    </label>
  );
  return (
    <div
      className="fixed inset-0 z-[70] flex items-center justify-center bg-black/30"
      onPointerDown={(e) => e.target === e.currentTarget && onClose()}
      onKeyDown={(e) => {
        e.stopPropagation();
        if (e.key === "Escape") onClose();
      }}
    >
      <div ref={ref} role="dialog" aria-modal="true" aria-label="Add guides" className="w-[360px] rounded-xl bg-white p-4 text-neutral-900 shadow-2xl">
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-base font-semibold">Add guides</h2>
          <button type="button" aria-label="Close" onClick={onClose} className="flex h-8 w-8 items-center justify-center rounded-md hover:bg-neutral-100">
            <X size={16} />
          </button>
        </div>
        <div className="mb-3 grid grid-cols-2 gap-2">
          {PRESETS.map((p) => (
            <button
              key={p.label}
              type="button"
              onClick={() => {
                setCols(p.cols);
                setRows(p.rows);
              }}
              className={`rounded-md border px-2 py-1.5 text-sm ${cols === p.cols && rows === p.rows ? "border-violet-500 bg-violet-50 text-violet-800" : "border-neutral-300 hover:bg-neutral-50"}`}
            >
              {p.label}
            </button>
          ))}
        </div>
        <div className="mb-4 flex gap-2">
          {num("Columns", cols, setCols, 24)}
          {num("Rows", rows, setRows, 24)}
          {num("Gap (px)", gap, setGap, 1000)}
        </div>
        <div className="flex justify-between gap-2">
          <button
            type="button"
            onClick={() => {
              useEditor.getState().clearRulerGuides();
              onClose();
            }}
            disabled={!(getActivePage().guides ?? []).length}
            className="rounded-lg border border-neutral-300 px-3 py-2 text-sm hover:bg-neutral-50 disabled:opacity-40"
          >
            Clear guides
          </button>
          <button type="button" onClick={add} disabled={cols < 2 && rows < 2} className="rounded-lg bg-violet-600 px-4 py-2 text-sm font-medium text-white hover:bg-violet-700 disabled:opacity-40">
            Add guides
          </button>
        </div>
      </div>
    </div>
  );
}
