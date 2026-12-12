"use client";

import { useState } from "react";
import { Maximize, PanelBottom, StickyNote } from "lucide-react";
import { useActivePage, useEditor } from "@/store/editor";
import { stageApi } from "./stageApi";
import { IconButton } from "./ui";

const ZOOM_PRESETS = [10, 25, 50, 75, 100, 125, 150, 200, 300, 400];

export function BottomBar() {
  const zoom = useEditor((s) => s.zoom);
  const showStrip = useEditor((s) => s.showStrip);
  const pageCount = useEditor((s) => s.doc.pages.length);
  const pageIndex = useEditor((s) => s.doc.pages.findIndex((p) => p.id === s.activePageId));
  const page = useActivePage();
  const [notesOpen, setNotesOpen] = useState(false);
  const pct = Math.round(zoom * 100);

  return (
    <footer className="relative flex h-11 shrink-0 items-center gap-1 border-t border-neutral-200 bg-white px-3 text-sm">
      <IconButton label="Notes" active={notesOpen} onClick={() => setNotesOpen((o) => !o)}>
        <StickyNote size={16} />
        <span className="ml-1 text-xs">Notes</span>
      </IconButton>
      <IconButton label="Pages" active={showStrip} onClick={() => useEditor.getState().setShowStrip(!showStrip)}>
        <PanelBottom size={16} />
        <span className="ml-1 text-xs">Pages</span>
      </IconButton>
      <span className="ml-2 text-xs text-neutral-500" aria-live="polite">
        Page {pageIndex + 1} / {pageCount}
      </span>

      <div className="ml-auto flex items-center gap-2">
        <input
          type="range"
          aria-label="Zoom"
          min={10}
          max={400}
          value={pct}
          onChange={(e) => stageApi.zoomTo(Number(e.target.value) / 100)}
          onKeyDown={(e) => e.stopPropagation()}
          className="w-40 accent-violet-600"
        />
        <select
          aria-label="Zoom options"
          value=""
          onChange={(e) => {
            if (e.target.value === "fit") stageApi.fit();
            else stageApi.zoomTo(Number(e.target.value) / 100);
          }}
          className="h-8 rounded-md border border-neutral-300 px-1 text-xs"
        >
          <option value="" disabled hidden>
            {pct}%
          </option>
          <option value="fit">Fit to screen</option>
          {ZOOM_PRESETS.map((z) => (
            <option key={z} value={z}>
              {z}%
            </option>
          ))}
        </select>
        <IconButton label="Fit to screen" onClick={() => stageApi.fit()}>
          <Maximize size={16} />
        </IconButton>
      </div>

      {notesOpen && (
        <div className="absolute bottom-full left-3 z-30 mb-2 w-96 rounded-lg border border-neutral-200 bg-white p-3 shadow-xl">
          <label className="mb-1 block text-xs font-medium text-neutral-600" htmlFor="page-notes">
            Notes for page {pageIndex + 1}
          </label>
          <textarea
            id="page-notes"
            value={page.notes}
            onChange={(e) => useEditor.getState().updatePage(page.id, { notes: e.target.value }, { coalesce: "notes" })}
            onKeyDown={(e) => e.stopPropagation()}
            rows={4}
            className="w-full resize-none rounded-md border border-neutral-300 p-2 text-sm outline-none focus:border-violet-500"
            placeholder="Speaker notes…"
          />
        </div>
      )}
    </footer>
  );
}
