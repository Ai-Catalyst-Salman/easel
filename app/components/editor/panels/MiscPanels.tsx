"use client";

import { Download, FileJson } from "lucide-react";
import { useEditor, useActivePage } from "@/store/editor";
import { exportDocumentJson, importDocumentFromFile } from "../docActions";
import { BRUSH_META } from "../DrawDock";
import { cx } from "../ui";

/** Re-exported for older imports; the implementation lives in actions.ts. */
export { applyColor } from "../actions";

export function ToolsPanel() {
  const page = useActivePage();
  const brush = useEditor((s) => s.brush);
  const drawing = useEditor((s) => s.drawing);
  return (
    <div className="space-y-4">
      <section aria-label="Draw" className="space-y-2">
        <h3 className="text-xs font-semibold uppercase tracking-wide text-neutral-500">Draw</h3>
        <div className="grid grid-cols-4 gap-2">
          {BRUSH_META.map(({ id, label, Icon }) => (
            <button
              key={id}
              type="button"
              aria-pressed={drawing && brush === id}
              onClick={() => {
                const s = useEditor.getState();
                s.setBrush(id);
                s.setDrawing(true);
              }}
              className={cx(
                "flex flex-col items-center gap-1 rounded-lg border py-2 text-[11px]",
                drawing && brush === id ? "border-violet-600 bg-violet-50 text-violet-700" : "border-neutral-200 hover:bg-neutral-50",
              )}
            >
              <Icon size={20} />
              {label}
            </button>
          ))}
        </div>
        <p className="text-xs text-neutral-500">Pick a brush and draw on the page. Each stroke is one undo step. Press Esc to stop drawing.</p>
      </section>
      <section className="space-y-2">
        <h3 className="text-xs font-semibold uppercase tracking-wide text-neutral-500">Document JSON</h3>
        <button type="button" onClick={exportDocumentJson} className="flex w-full items-center gap-2 rounded-md border px-3 py-2 text-sm hover:bg-neutral-50">
          <Download size={16} /> Export JSON
        </button>
        <button type="button" onClick={importDocumentFromFile} className="flex w-full items-center gap-2 rounded-md border px-3 py-2 text-sm hover:bg-neutral-50">
          <FileJson size={16} /> Import JSON…
        </button>
      </section>
      <section className="space-y-2">
        <h3 className="text-xs font-semibold uppercase tracking-wide text-neutral-500">Page background</h3>
        <input
          type="color"
          aria-label="Page background colour"
          value={/^#[0-9a-f]{6}$/i.test(page.background) ? page.background : "#ffffff"}
          onChange={(e) => useEditor.getState().updatePage(page.id, { background: e.target.value })}
          className="h-9 w-full"
        />
      </section>
      <section>
        <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-neutral-500">Keyboard shortcuts</h3>
        <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-xs text-neutral-600">
          {[
            ["Ctrl/⌘ Z", "Undo"],
            ["Ctrl/⌘ Shift Z", "Redo"],
            ["Ctrl/⌘ C / V", "Copy / paste"],
            ["Ctrl/⌘ D", "Duplicate"],
            ["Del / ⌫", "Delete"],
            ["Arrows", "Nudge 1px (Shift: 10px)"],
            ["Ctrl/⌘ ] / [", "Forward / backward"],
            ["Ctrl/⌘ A", "Select all"],
            ["Enter", "Edit selected text"],
            ["Esc", "Deselect / stop editing"],
            ["Ctrl/⌘ + wheel", "Zoom"],
            ["Esc (drawing)", "Stop drawing"],
          ].map(([k, v]) => (
            <div key={k} className="contents">
              <dt className="font-mono">{k}</dt>
              <dd>{v}</dd>
            </div>
          ))}
        </dl>
      </section>
    </div>
  );
}

export function PlaceholderPanel({ title, milestone, body }: { title: string; milestone: string; body: string }) {
  return (
    <div className="rounded-lg border border-dashed border-neutral-300 p-4 text-sm text-neutral-600">
      <p className="font-medium text-neutral-800">{title}</p>
      <p className="mt-1">{body}</p>
      <p className="mt-3 text-xs text-violet-600">Planned for {milestone}</p>
    </div>
  );
}
