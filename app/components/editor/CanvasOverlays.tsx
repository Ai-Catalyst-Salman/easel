"use client";

import { useMemo } from "react";
import { MessageSquare } from "lucide-react";
import { useActivePage, useEditor } from "@/store/editor";
import type { RulerGuide } from "@/lib/schema";
import { aabb } from "@/lib/geometry";
import { rulerLabel, rulerStep, UNITS, type Unit } from "@/lib/units";
import { BLEED_PX, marginInset } from "@/lib/presenter";
import { newId } from "@/lib/factory";

/**
 * Stage overlays for batch 4A (parity spec §1, §6, §7). Everything here sits
 * outside PageView, so none of it reaches PNG/JPG/PDF/PPTX exports.
 */

export const RULER = 20;

type ToPage = (clientX: number, clientY: number) => [number, number];

/** Drag a guide (new or existing). Off-page release deletes; the whole drag is one undo step. */
export function startGuideDrag(e: React.PointerEvent, axis: "x" | "y", toPage: ToPage, existingId?: string) {
  e.preventDefault();
  e.stopPropagation();
  const st = useEditor.getState;
  const { width, height } = st().doc.size;
  const extent = axis === "x" ? width : height;
  const target = e.currentTarget as HTMLElement;
  target.setPointerCapture(e.pointerId);
  st().beginGesture();
  let id = existingId ?? null;
  const posOf = (ev: PointerEvent | React.PointerEvent) => {
    const [x, y] = toPage(ev.clientX, ev.clientY);
    return Math.round((axis === "x" ? x : y) * 100) / 100;
  };
  const place = (pos: number) => {
    if (!id) {
      id = newId("gd");
      st().addRulerGuides([{ id, axis, pos }]);
    } else st().moveRulerGuide(id, pos);
  };
  if (existingId) place(posOf(e));
  const move = (ev: PointerEvent) => place(posOf(ev));
  const up = (ev: PointerEvent) => {
    target.removeEventListener("pointermove", move);
    target.removeEventListener("pointerup", up);
    target.removeEventListener("pointercancel", up);
    const pos = posOf(ev);
    if (id && (pos < 0 || pos > extent)) st().removeRulerGuide(id);
    st().endGesture();
  };
  target.addEventListener("pointermove", move);
  target.addEventListener("pointerup", up);
  target.addEventListener("pointercancel", up);
}

function Ticks({ axis, length, origin, zoom, unit }: { axis: "x" | "y"; length: number; origin: number; zoom: number; unit: Unit }) {
  const { major, minor } = rulerStep(zoom, unit);
  const from = -origin / zoom;
  const to = (length - origin) / zoom;
  const ticks: React.ReactNode[] = [];
  const first = Math.floor(from / minor) * minor;
  let n = 0;
  for (let v = first; v <= to && n < 4000; v += minor, n++) {
    const p = Math.round(origin + v * zoom) + 0.5;
    const isMajor = Math.abs(v / major - Math.round(v / major)) < 1e-6;
    const len = isMajor ? RULER : RULER * 0.3;
    if (axis === "x") {
      ticks.push(<line key={n} x1={p} x2={p} y1={RULER} y2={RULER - len} stroke="#a3a3a3" strokeWidth={1} />);
      if (isMajor) ticks.push(<text key={`t${n}`} x={p + 3} y={9} fontSize={9} fill="#737373">{rulerLabel(v, unit)}</text>);
    } else {
      ticks.push(<line key={n} y1={p} y2={p} x1={RULER} x2={RULER - len} stroke="#a3a3a3" strokeWidth={1} />);
      if (isMajor)
        ticks.push(
          <text key={`t${n}`} x={9} y={p + 3} fontSize={9} fill="#737373" transform={`rotate(-90 9 ${p + 3})`} textAnchor="end">
            {rulerLabel(v, unit)}
          </text>,
        );
    }
  }
  return <>{ticks}</>;
}

/** Top and left rulers over the stage viewport (parity §1). Dragging out of a ruler creates a guide. */
export function Rulers({ zoom, origin, viewport, toPage }: { zoom: number; origin: { x: number; y: number }; viewport: { w: number; h: number }; toPage: ToPage }) {
  const unit = useEditor((s) => s.view.unit);
  const nextUnit = UNITS[(UNITS.indexOf(unit) + 1) % UNITS.length];
  return (
    <>
      <button
        type="button"
        aria-label={`Ruler units: ${unit}. Switch to ${nextUnit}`}
        title="Ruler units"
        onClick={() => useEditor.getState().setView({ unit: nextUnit })}
        className="absolute left-0 top-0 z-30 flex items-center justify-center border-b border-r border-neutral-300 bg-white text-[9px] font-medium text-neutral-600 hover:bg-neutral-100"
        style={{ width: RULER, height: RULER }}
      >
        {unit}
      </button>
      <div
        role="button"
        tabIndex={-1}
        aria-label="Horizontal ruler. Drag down to add a horizontal guide"
        data-ruler="x"
        className="absolute top-0 z-20 cursor-row-resize select-none border-b border-neutral-300 bg-white"
        style={{ left: RULER, right: 0, height: RULER, touchAction: "none" }}
        onPointerDown={(e) => startGuideDrag(e, "y", toPage)}
      >
        <svg width="100%" height={RULER} aria-hidden>
          <Ticks axis="x" length={viewport.w} origin={origin.x - RULER} zoom={zoom} unit={unit} />
        </svg>
      </div>
      <div
        role="button"
        tabIndex={-1}
        aria-label="Vertical ruler. Drag right to add a vertical guide"
        data-ruler="y"
        className="absolute left-0 z-20 cursor-col-resize select-none border-r border-neutral-300 bg-white"
        style={{ top: RULER, bottom: 0, width: RULER, touchAction: "none" }}
        onPointerDown={(e) => startGuideDrag(e, "x", toPage)}
      >
        <svg width={RULER} height="100%" aria-hidden>
          <Ticks axis="y" length={viewport.h} origin={origin.y - RULER} zoom={zoom} unit={unit} />
        </svg>
      </div>
    </>
  );
}

/** Guides on the page (in page container coordinates). */
export function GuidesLayer({ zoom, toPage }: { zoom: number; toPage: ToPage }) {
  const page = useActivePage();
  const unit = useEditor((s) => s.view.unit);
  const guides = page.guides ?? [];
  const st = useEditor.getState;
  const onKey = (g: RulerGuide) => (e: React.KeyboardEvent) => {
    if (e.key === "Delete" || e.key === "Backspace") {
      e.preventDefault();
      e.stopPropagation();
      st().removeRulerGuide(g.id);
      return;
    }
    const step = e.shiftKey ? 10 : 1;
    const d = g.axis === "x" ? (e.key === "ArrowLeft" ? -step : e.key === "ArrowRight" ? step : 0) : e.key === "ArrowUp" ? -step : e.key === "ArrowDown" ? step : 0;
    if (d) {
      e.preventDefault();
      e.stopPropagation();
      st().moveRulerGuide(g.id, g.pos + d);
    }
  };
  return (
    <>
      {guides.map((g) => {
        const vertical = g.axis === "x";
        const p = g.pos * zoom;
        return (
          <div
            key={g.id}
            role="separator"
            tabIndex={0}
            data-guide={g.axis}
            aria-orientation={vertical ? "vertical" : "horizontal"}
            aria-valuenow={g.pos}
            aria-label={`${vertical ? "Vertical" : "Horizontal"} guide at ${rulerLabel(g.pos, unit)} ${unit}. Drag off the page or press Delete to remove`}
            title="Drag to move · double-click or drag off the page to delete"
            onPointerDown={(e) => startGuideDrag(e, g.axis, toPage, g.id)}
            onDoubleClick={(e) => {
              e.stopPropagation();
              st().removeRulerGuide(g.id);
            }}
            onKeyDown={onKey(g)}
            className="group absolute z-[15] outline-none"
            style={
              vertical
                ? { left: p - 4, top: 0, width: 9, height: "100%", cursor: "col-resize", touchAction: "none" }
                : { top: p - 4, left: 0, height: 9, width: "100%", cursor: "row-resize", touchAction: "none" }
            }
          >
            <span
              className="pointer-events-none absolute bg-fuchsia-500 group-hover:bg-fuchsia-600 group-focus-visible:bg-violet-700"
              style={vertical ? { left: 4, top: 0, width: 1, height: "100%" } : { top: 4, left: 0, height: 1, width: "100%" }}
            />
          </div>
        );
      })}
    </>
  );
}

/** Margin inset and print bleed band (view-only). */
export function MarginBleed({ zoom, width, height }: { zoom: number; width: number; height: number }) {
  const margins = useEditor((s) => s.view.margins);
  const bleed = useEditor((s) => s.view.bleed);
  const m = marginInset(width, height) * zoom;
  const b = BLEED_PX * zoom;
  return (
    <>
      {margins && (
        <div
          data-overlay="margins"
          aria-hidden
          className="pointer-events-none absolute z-[14] border border-dashed border-sky-500/80"
          style={{ left: m, top: m, right: m, bottom: m }}
        />
      )}
      {bleed && (
        <div
          data-overlay="bleed"
          aria-hidden
          className="pointer-events-none absolute z-[14] border-dashed border-rose-400/70"
          style={{ left: -b, top: -b, right: -b, bottom: -b, borderWidth: Math.max(1, b), borderStyle: "solid", borderColor: "rgba(244,63,94,0.14)", outline: "1px dashed rgba(244,63,94,0.8)", outlineOffset: -Math.max(1, b) }}
        />
      )}
    </>
  );
}

/** Avatar markers at the top-right of commented elements (parity §6). */
export function CommentMarkers({ zoom }: { zoom: number }) {
  const page = useActivePage();
  const openId = useEditor((s) => s.comments?.threadId ?? null);
  const markers = useMemo(() => {
    const byEl = new Map(page.elements.map((e) => [e.id, e]));
    const seen = new Set<string>();
    const out: { threadId: string; elementId: string; x: number; y: number; count: number }[] = [];
    for (const t of page.comments ?? []) {
      if (!t.elementId || seen.has(t.elementId)) continue;
      const el = byEl.get(t.elementId);
      if (!el) continue;
      const open = (page.comments ?? []).filter((x) => x.elementId === t.elementId && (!x.resolved || x.id === openId));
      if (!open.length) continue;
      seen.add(t.elementId);
      const box = aabb(el);
      out.push({ threadId: open[0].id, elementId: el.id, x: box.maxX, y: box.minY, count: open.length });
    }
    return out;
  }, [page, openId]);
  return (
    <>
      {markers.map((m) => (
        <button
          key={m.elementId}
          type="button"
          data-comment-marker={m.elementId}
          aria-label={m.count > 1 ? `View ${m.count} comments` : "View comment"}
          title="View comment"
          onPointerDown={(e) => e.stopPropagation()}
          onClick={(e) => {
            e.stopPropagation();
            useEditor.getState().setComments({ threadId: m.threadId, composeFor: null });
          }}
          className={`absolute z-[25] flex h-7 w-7 items-center justify-center rounded-full rounded-bl-none bg-violet-600 text-white shadow-md ring-2 ${openId === m.threadId ? "ring-violet-300" : "ring-white"}`}
          style={{ left: m.x * zoom + 6, top: m.y * zoom - 30 }}
        >
          <MessageSquare size={13} />
          {m.count > 1 && <span className="absolute -right-1 -top-1 rounded-full bg-white px-1 text-[9px] font-semibold text-violet-700">{m.count}</span>}
        </button>
      ))}
    </>
  );
}

/** "Click an element to paste its style" chip while copy style is armed (parity §7). */
export function CopyStyleChip() {
  const armed = useEditor((s) => s.styleSource !== null);
  if (!armed) return null;
  return (
    <div className="pointer-events-none absolute bottom-4 left-1/2 z-30 -translate-x-1/2">
      <div role="status" className="pointer-events-auto flex items-center gap-2 rounded-full bg-neutral-900 px-4 py-2 text-xs text-white shadow-lg">
        Click an element to paste its style · Esc to cancel
        <button type="button" onClick={() => useEditor.getState().cancelCopyStyle()} className="rounded-full bg-white/15 px-2 py-0.5 hover:bg-white/25">
          Cancel
        </button>
      </div>
    </div>
  );
}
