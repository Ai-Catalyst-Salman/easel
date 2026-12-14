"use client";

import { Grid2x2, Maximize, PanelBottom, StickyNote, Timer } from "lucide-react";
import { useEditor } from "@/store/editor";
import { formatClock } from "@/lib/presenter";
import { TimerWidget, useTimerRemaining } from "./TimerWidget";
import { stageApi } from "./stageApi";
import { IconButton } from "./ui";

const ZOOM_PRESETS = [10, 25, 50, 75, 100, 125, 150, 200, 300, 400];

export function BottomBar() {
  const zoom = useEditor((s) => s.zoom);
  const showStrip = useEditor((s) => s.showStrip);
  const pageCount = useEditor((s) => s.doc.pages.length);
  const pageIndex = useEditor((s) => s.doc.pages.findIndex((p) => p.id === s.activePageId));
  const notesOpen = useEditor((s) => s.sidePanel === "notes");
  const gridView = useEditor((s) => s.gridView);
  const timerVisible = useEditor((s) => s.timer.visible);
  const timerRunning = useEditor((s) => s.timer.startedAt !== null);
  const left = useTimerRemaining();
  const pct = Math.round(zoom * 100);
  const st = useEditor.getState;

  return (
    <footer className="relative flex h-11 shrink-0 items-center gap-1 border-t border-neutral-200 bg-white px-3 text-sm">
      <IconButton label="Notes" active={notesOpen} disabled={gridView} onClick={() => st().setSidePanel(notesOpen ? null : "notes")}>
        <StickyNote size={16} />
        <span className="ml-1 text-xs">Notes</span>
      </IconButton>
      <IconButton label={timerVisible ? "Hide timer" : "Show timer"} active={timerVisible} onClick={() => st().setTimer({ visible: !timerVisible })}>
        <Timer size={16} />
        <span className="ml-1 text-xs tabular-nums">{timerRunning || left !== st().timer.durationMs ? formatClock(left) : "Timer"}</span>
      </IconButton>
      {!gridView && (
        <IconButton label="Pages" active={showStrip} onClick={() => st().setShowStrip(!showStrip)}>
          <PanelBottom size={16} />
          <span className="ml-1 text-xs">Pages</span>
        </IconButton>
      )}
      <span className="ml-2 text-xs text-neutral-500" aria-live="polite">
        Page {pageIndex + 1} / {pageCount}
      </span>

      <div className="ml-auto flex items-center gap-2">
        <IconButton label={gridView ? "Close grid view" : "Grid view"} active={gridView} onClick={() => st().setGridView(!gridView)}>
          <Grid2x2 size={16} />
        </IconButton>
        {!gridView && (
          <>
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
          </>
        )}
      </div>
      <TimerWidget />

    </footer>
  );
}
