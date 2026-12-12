"use client";

import { useRef, useState } from "react";
import { getActivePage, useEditor } from "@/store/editor";
import { simplify, smoothPath, strokeHit, strokeWidthFor } from "@/lib/draw";
import { createPath } from "@/lib/factory";

interface Props {
  zoom: number;
  width: number;
  height: number;
  toPage: (clientX: number, clientY: number) => [number, number];
}

/**
 * Pointer surface over the page while draw mode is on. Pointer positions are
 * mapped through the zoom transform (toPage), coalesced events are used for
 * smooth input, and each stroke commits as one element (one undo step) on
 * pointer-up. The eraser removes whole strokes it touches, also as one step.
 */
export function DrawLayer({ zoom, width, height, toPage }: Props) {
  const brush = useEditor((s) => s.brush);
  const settings = useEditor((s) => s.brushes[s.brush]);
  const [live, setLive] = useState<number[] | null>(null);
  const [erasing, setErasing] = useState<Set<string>>(new Set());
  const [cursor, setCursor] = useState<[number, number] | null>(null);
  const pts = useRef<number[]>([]);

  const eraserRadius = Math.max(6, settings.weight) / zoom;

  function onPointerDown(e: React.PointerEvent) {
    if (e.button !== 0) return;
    e.stopPropagation();
    e.preventDefault();
    const target = e.currentTarget as HTMLElement;
    target.setPointerCapture(e.pointerId);
    const [x, y] = toPage(e.clientX, e.clientY);
    pts.current = [x, y];
    const hits = new Set<string>();

    const collectHits = (p: number[]) => {
      for (const el of getActivePage().elements)
        if (el.type === "path" && !el.locked && !hits.has(el.id) && strokeHit(el, p, eraserRadius)) hits.add(el.id);
      setErasing(new Set(hits));
    };

    if (brush === "eraser") collectHits([x, y]);
    else setLive([x, y]);

    const move = (ev: PointerEvent) => {
      const events = typeof ev.getCoalescedEvents === "function" ? ev.getCoalescedEvents() : [];
      const batch: number[] = [];
      for (const ce of events.length ? events : [ev]) {
        const [px, py] = toPage(ce.clientX, ce.clientY);
        const n = pts.current.length;
        // Skip sub-pixel jitter (in screen px).
        if (Math.hypot((px - pts.current[n - 2]) * zoom, (py - pts.current[n - 1]) * zoom) < 1) continue;
        pts.current.push(px, py);
        batch.push(px, py);
      }
      setCursor(toPage(ev.clientX, ev.clientY));
      if (!batch.length) return;
      if (brush === "eraser") collectHits(batch);
      else setLive([...pts.current]);
    };
    const up = () => {
      target.removeEventListener("pointermove", move);
      target.removeEventListener("pointerup", up);
      target.removeEventListener("pointercancel", cancel);
      const s = useEditor.getState();
      if (brush === "eraser") s.deleteElements([...hits]);
      else {
        const simplified = simplify(pts.current, 0.75 / zoom);
        s.addElement(createPath(simplified, brush, s.brushes[brush]), false);
      }
      pts.current = [];
      setLive(null);
      setErasing(new Set());
    };
    const cancel = () => {
      target.removeEventListener("pointermove", move);
      target.removeEventListener("pointerup", up);
      target.removeEventListener("pointercancel", cancel);
      pts.current = [];
      setLive(null);
      setErasing(new Set());
    };
    target.addEventListener("pointermove", move);
    target.addEventListener("pointerup", up);
    target.addEventListener("pointercancel", cancel);
  }

  const sw = brush === "eraser" ? 0 : strokeWidthFor(brush, settings.weight);

  return (
    <div
      data-draw-layer
      role="application"
      aria-label={`Drawing surface, ${brush}`}
      className="absolute inset-0 z-10"
      style={{ cursor: brush === "eraser" ? "none" : "crosshair", touchAction: "none" }}
      onPointerDown={onPointerDown}
      onPointerMove={(e) => brush === "eraser" && setCursor(toPage(e.clientX, e.clientY))}
      onPointerLeave={() => setCursor(null)}
    >
      <svg width={width * zoom} height={height * zoom} viewBox={`0 0 ${width} ${height}`} className="pointer-events-none absolute inset-0 overflow-visible">
        {live && (
          <path
            d={smoothPath(live)}
            fill="none"
            stroke={settings.color}
            strokeOpacity={settings.opacity / 100}
            strokeWidth={sw}
            strokeLinecap={brush === "highlighter" ? "square" : "round"}
            strokeLinejoin="round"
            style={brush === "highlighter" ? { mixBlendMode: "multiply" } : undefined}
          />
        )}
        {brush === "eraser" && cursor && (
          <circle cx={cursor[0]} cy={cursor[1]} r={eraserRadius} fill="rgba(255,255,255,0.4)" stroke="#7c3aed" strokeWidth={1.5 / zoom} />
        )}
      </svg>
      {erasing.size > 0 && (
        <style>{[...erasing].map((id) => `[data-element-id="${CSS.escape(id)}"]{opacity:.25 !important}`).join("")}</style>
      )}
    </div>
  );
}
