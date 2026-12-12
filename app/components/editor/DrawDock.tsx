"use client";

import { Eraser, Highlighter, MousePointer2, PenLine, PenTool, Settings2, X } from "lucide-react";
import { useEditor } from "@/store/editor";
import type { Brush } from "@/lib/draw";
import { ColorButton, Popover, SliderField, cx } from "./ui";

export const BRUSH_META: { id: Brush; label: string; Icon: React.ComponentType<{ size?: number }> }[] = [
  { id: "pen", label: "Pen", Icon: PenTool },
  { id: "marker", label: "Marker", Icon: PenLine },
  { id: "highlighter", label: "Highlighter", Icon: Highlighter },
  { id: "eraser", label: "Eraser", Icon: Eraser },
];

const QUICK_COLOURS = ["#111827", "#0571d3", "#e11d48", "#16a34a", "#f59e0b", "#7c3aed", "#fde047", "#ffffff"];

/** Floating toolbar shown while draw mode is active (parity spec §4). */
export function DrawDock() {
  const drawing = useEditor((s) => s.drawing);
  const brush = useEditor((s) => s.brush);
  const settings = useEditor((s) => s.brushes[s.brush]);
  if (!drawing) return null;
  const s = useEditor.getState;
  const ink = brush !== "eraser";

  return (
    <div
      role="toolbar"
      aria-label="Draw tools"
      className="pointer-events-auto absolute bottom-16 left-1/2 z-30 flex -translate-x-1/2 items-center gap-1 rounded-2xl border border-neutral-200 bg-white p-1.5 shadow-xl"
    >
      <button type="button" aria-label="Select" title="Select (Esc)" onClick={() => s().setDrawing(false)} className="flex h-10 w-10 items-center justify-center rounded-xl text-neutral-700 hover:bg-neutral-100">
        <MousePointer2 size={18} />
      </button>
      <span className="mx-1 h-6 w-px bg-neutral-200" aria-hidden />
      {BRUSH_META.map(({ id, label, Icon }) => (
        <button
          key={id}
          type="button"
          aria-label={label}
          title={label}
          aria-pressed={brush === id}
          onClick={() => s().setBrush(id)}
          className={cx("flex h-10 w-10 items-center justify-center rounded-xl", brush === id ? "bg-violet-100 text-violet-700" : "text-neutral-700 hover:bg-neutral-100")}
        >
          <Icon size={18} />
        </button>
      ))}
      <span className="mx-1 h-6 w-px bg-neutral-200" aria-hidden />
      {ink && (
        <Popover
          label="Colour"
          trigger={<span className="h-5 w-5 rounded-full border border-neutral-300" style={{ background: settings.color }} />}
          triggerClassName="h-10 w-10 rounded-xl"
        >
          <div className="space-y-2">
            <p className="text-xs font-medium text-neutral-600">Colour</p>
            <div className="grid grid-cols-8 gap-1.5">
              {QUICK_COLOURS.map((c) => (
                <button
                  key={c}
                  type="button"
                  aria-label={`Brush colour ${c}`}
                  aria-pressed={settings.color === c}
                  onClick={() => s().updateBrush(brush, { color: c })}
                  className={cx("aspect-square rounded-full border", settings.color === c ? "ring-2 ring-violet-500 ring-offset-1" : "border-neutral-300")}
                  style={{ background: c }}
                />
              ))}
            </div>
            <div className="flex items-center justify-between text-xs text-neutral-600">
              <span>Custom</span>
              <ColorButton label="Custom brush colour" value={settings.color} onChange={(c) => s().updateBrush(brush, { color: c })} />
            </div>
          </div>
        </Popover>
      )}
      <Popover label="Settings" trigger={<Settings2 size={18} />} triggerClassName="h-10 w-10 rounded-xl" align="right">
        <div className="space-y-3">
          <SliderField label={ink ? "Weight" : "Size"} min={1} max={100} value={settings.weight} onChange={(v) => s().updateBrush(brush, { weight: v })} />
          {ink && <SliderField label="Transparency" min={1} max={100} value={settings.opacity} onChange={(v) => s().updateBrush(brush, { opacity: v })} />}
        </div>
      </Popover>
      <button type="button" aria-label="Close drawing" title="Done" onClick={() => s().setDrawing(false)} className="ml-1 flex h-10 w-10 items-center justify-center rounded-xl text-neutral-700 hover:bg-neutral-100">
        <X size={18} />
      </button>
    </div>
  );
}
