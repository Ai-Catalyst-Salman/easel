"use client";

import { useEditor, useActivePage } from "@/store/editor";
import {
  HANDLES,
  aabb,
  angleFromCenter,
  center,
  resizeBox,
  snapAngle,
  unionAABB,
  type Box,
  type HandleDir,
} from "@/lib/geometry";
import type { EditorElement } from "@/lib/schema";

interface Props {
  zoom: number;
  /** Convert a client point to logical page coordinates. */
  toPage: (clientX: number, clientY: number) => [number, number];
}

const HANDLE = 10; // screen px

function visibleHandles(el: EditorElement) {
  if (el.type === "text") return HANDLES.filter((h) => h.hy === 0 || h.hx * h.hy !== 0);
  if (el.type === "shape" && (el.shape === "line" || el.shape === "arrow" || el.shape === "divider")) return HANDLES.filter((h) => h.hy === 0);
  return HANDLES;
}

export function SelectionOverlay({ zoom, toPage }: Props) {
  const page = useActivePage();
  const selectedIds = useEditor((s) => s.selectedIds);
  const editingId = useEditor((s) => s.editingId);
  const guides = useEditor((s) => s.guides);
  const panId = useEditor((s) => s.panId);
  const selected = page.elements.filter((e) => selectedIds.includes(e.id));

  const single = selected.length === 1 ? selected[0] : null;
  const union = unionAABB(selected.map(aabb));

  function startResize(e: React.PointerEvent, el: EditorElement, handle: HandleDir) {
    e.stopPropagation();
    e.preventDefault();
    const target = e.currentTarget as HTMLElement;
    target.setPointerCapture(e.pointerId);
    const store = useEditor.getState();
    store.beginGesture();
    const start: Box = { x: el.x, y: el.y, width: el.width, height: el.height, rotation: el.rotation };
    const startFont = el.type === "text" ? el.fontSize : 0;
    const [sx, sy] = toPage(e.clientX, e.clientY);
    const isCorner = handle.hx !== 0 && handle.hy !== 0;

    const move = (ev: PointerEvent) => {
      const [px, py] = toPage(ev.clientX, ev.clientY);
      const keep = el.type === "text" ? isCorner : el.lockAspect !== ev.shiftKey;
      const r = resizeBox(start, handle, px - sx, py - sy, keep);
      const patch: Partial<EditorElement> = { x: r.x, y: r.y, width: r.width, height: r.height };
      if (el.type === "text") {
        delete patch.height; // text height is content-driven
        if (isCorner) Object.assign(patch, { fontSize: Math.max(4, Math.round(startFont * r.scale * 10) / 10) });
      }
      useEditor.getState().updateElements([el.id], patch);
    };
    const up = () => {
      target.removeEventListener("pointermove", move);
      target.removeEventListener("pointerup", up);
      target.removeEventListener("pointercancel", up);
      useEditor.getState().endGesture();
    };
    target.addEventListener("pointermove", move);
    target.addEventListener("pointerup", up);
    target.addEventListener("pointercancel", up);
  }

  function startRotate(e: React.PointerEvent, el: EditorElement) {
    e.stopPropagation();
    e.preventDefault();
    const target = e.currentTarget as HTMLElement;
    target.setPointerCapture(e.pointerId);
    useEditor.getState().beginGesture();
    const [cx, cy] = center(el);
    const [sx, sy] = toPage(e.clientX, e.clientY);
    const a0 = angleFromCenter(cx, cy, sx, sy);
    const r0 = el.rotation;
    const move = (ev: PointerEvent) => {
      const [px, py] = toPage(ev.clientX, ev.clientY);
      const a = r0 + angleFromCenter(cx, cy, px, py) - a0;
      useEditor.getState().updateElements([el.id], { rotation: snapAngle(a, ev.shiftKey ? 15 : null) });
    };
    const up = () => {
      target.removeEventListener("pointermove", move);
      target.removeEventListener("pointerup", up);
      target.removeEventListener("pointercancel", up);
      useEditor.getState().endGesture();
    };
    target.addEventListener("pointermove", move);
    target.addEventListener("pointerup", up);
    target.addEventListener("pointercancel", up);
  }

  return (
    <div className="pointer-events-none absolute inset-0" aria-hidden>
      {/* Per-element outlines */}
      {selected.map((el) => (
        <div
          key={el.id}
          className="absolute border-2 border-violet-500"
          style={{
            left: el.x * zoom - 1,
            top: el.y * zoom - 1,
            width: el.width * zoom + 2,
            height: el.height * zoom + 2,
            transform: `rotate(${el.rotation}deg)`,
            borderStyle: selected.length > 1 ? "dashed" : "solid",
          }}
        >
          {single && !single.locked && editingId !== single.id && panId !== single.id && (
            <>
              {visibleHandles(single).map((h) => (
                <div
                  key={h.key}
                  data-handle={h.key}
                  onPointerDown={(e) => startResize(e, single, h)}
                  className="pointer-events-auto absolute rounded-full border border-violet-500 bg-white shadow"
                  style={{
                    width: h.hx === 0 || h.hy === 0 ? (h.hx === 0 ? HANDLE * 2 : HANDLE * 0.8) : HANDLE,
                    height: h.hx === 0 || h.hy === 0 ? (h.hy === 0 ? HANDLE * 2 : HANDLE * 0.8) : HANDLE,
                    left: `calc(${((h.hx + 1) / 2) * 100}% - ${(h.hx === 0 ? HANDLE * 2 : h.hy === 0 ? HANDLE * 0.8 : HANDLE) / 2}px)`,
                    top: `calc(${((h.hy + 1) / 2) * 100}% - ${(h.hy === 0 ? HANDLE * 2 : h.hx === 0 ? HANDLE * 0.8 : HANDLE) / 2}px)`,
                    cursor: h.cursor,
                    borderRadius: h.hx !== 0 && h.hy !== 0 ? "9999px" : "4px",
                  }}
                />
              ))}
              <div
                data-handle="rotate"
                title="Rotate (Shift: 15° steps)"
                onPointerDown={(e) => startRotate(e, single)}
                className="pointer-events-auto absolute left-1/2 flex h-6 w-6 -translate-x-1/2 items-center justify-center rounded-full border border-violet-500 bg-white text-violet-600 shadow"
                style={{ bottom: -36, cursor: "grab" }}
              >
                <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3">
                  <path d="M21 12a9 9 0 1 1-3-6.7L21 8" />
                  <path d="M21 3v5h-5" />
                </svg>
              </div>
            </>
          )}
        </div>
      ))}

      {/* Group bounds for multi-select */}
      {selected.length > 1 && union && (
        <div
          className="absolute border-2 border-violet-500"
          style={{
            left: union.minX * zoom - 4,
            top: union.minY * zoom - 4,
            width: (union.maxX - union.minX) * zoom + 8,
            height: (union.maxY - union.minY) * zoom + 8,
          }}
        />
      )}

      {/* Rotation readout */}
      {single && single.rotation !== 0 && editingId !== single.id && (
        <div
          className="absolute rounded bg-neutral-900 px-1.5 py-0.5 text-[11px] text-white"
          style={{ left: (single.x + single.width / 2) * zoom - 18, top: Math.max(0, single.y * zoom - 30) }}
        >
          {Math.round(single.rotation)}°
        </div>
      )}

      {/* Snapping guides */}
      {guides.map((g, i) =>
        g.axis === "x" ? (
          <div key={i} className="absolute w-px bg-pink-500" style={{ left: g.pos * zoom, top: g.from * zoom, height: (g.to - g.from) * zoom }} />
        ) : (
          <div key={i} className="absolute h-px bg-pink-500" style={{ top: g.pos * zoom, left: g.from * zoom, width: (g.to - g.from) * zoom }} />
        ),
      )}
    </div>
  );
}
