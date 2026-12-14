"use client";

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { useActivePage, useEditor, getActivePage } from "@/store/editor";
import { PageView } from "./PageView";
import { SelectionOverlay } from "./SelectionOverlay";
import { stageApi } from "./stageApi";
import { aabb, snapMove, unionAABB, type AABB } from "@/lib/geometry";
import { CHART_THEMES, chartPreset } from "@/lib/chartCatalog";
import { createChart, createChartFromPreset, createFrame, createGrid, createImage, createPairing, createShape, createSvg, createTable, createText, type TextPreset } from "@/lib/factory";
import { TABLE_PRESETS } from "@/lib/table";
import { gridLayout, slotBoxes } from "@/lib/grid";
import { CHART_TYPES } from "@/lib/chart";
import { enterSlotPan, fillSlot, gridSlotAt, startCellEdit, tableCellAt } from "./dataActions";
import { isImageSrcAllowed } from "@/lib/io";
import { getMediaStore } from "@/lib/media";
import type { ChartTypeName, FrameMaskKind, ShapeElement } from "@/lib/schema";
import { frameLayout } from "@/lib/frames";
import { panFocus } from "@/lib/imageFilters";
import { enterPan, fillFrame, frameAt, startCrop } from "./imageActions";
import { CropOverlay } from "./CropOverlay";
import { sanitizeSvg } from "@/lib/sanitize";
import { FONT_PAIRINGS, loadFont } from "@/lib/fonts";
import { DrawLayer } from "./DrawLayer";
import { CommentMarkers, CopyStyleChip, GuidesLayer, MarginBleed, RULER, Rulers } from "./CanvasOverlays";

export const DND_MIME = "application/x-easel-insert+json";

export type InsertPayload =
  | { kind: "shape"; shape: ShapeElement["shape"]; props?: Partial<ShapeElement> }
  | { kind: "text"; preset: TextPreset; family?: string; text?: string }
  | { kind: "pairing"; id: string }
  | { kind: "svg"; markup: string; name?: string; strokeWidth?: number; recolor?: boolean }
  | { kind: "image"; src: string; width: number; height: number }
  | { kind: "frame"; mask: FrameMaskKind }
  | { kind: "table"; preset: string }
  | { kind: "grid"; layout: string }
  | { kind: "chart"; chartType: ChartTypeName; preset?: string; theme?: string };

const PAD = 48;

/**
 * Insert a panel item centred at (cx, cy) as one history step. Text in a web
 * font waits for the face to load (document.fonts.ready) so the first render
 * and auto-height measure use the real metrics.
 */
export async function insertPayloadAt(payload: InsertPayload, cx: number, cy: number): Promise<void> {
  const { doc, addElement, addElements } = useEditor.getState();
  switch (payload.kind) {
    case "shape":
      addElement(createShape(payload.shape, cx, cy, payload.props));
      return;
    case "text": {
      const el = createText(payload.preset, cx, cy, payload.text, payload.family);
      if (payload.family) await loadFont(el.fontFamily, el.fontWeight);
      addElement(el);
      return;
    }
    case "pairing": {
      const p = FONT_PAIRINGS.find((x) => x.id === payload.id);
      if (!p) return;
      const els = createPairing(p, cx, cy);
      await Promise.all(els.map((e) => loadFont(e.fontFamily, e.fontWeight)));
      addElements(els);
      return;
    }
    case "svg": {
      const markup = sanitizeSvg(payload.markup);
      if (markup) addElement(createSvg(markup, cx, cy, { name: payload.name, strokeWidth: payload.strokeWidth, recolor: payload.recolor }));
      return;
    }
    case "table": {
      const preset = TABLE_PRESETS.find((p) => p.id === payload.preset);
      if (preset) addElement(createTable(preset, cx, cy, doc.size.width, doc.size.height));
      return;
    }
    case "grid": {
      // A new grid fills the page, as observed (parity §2).
      const layout = gridLayout(payload.layout);
      if (layout) addElement(createGrid(layout, { x: 0, y: 0, width: doc.size.width, height: doc.size.height }));
      return;
    }
    case "chart": {
      const preset = payload.preset ? chartPreset(payload.preset) : undefined;
      if (preset) addElement(createChartFromPreset(preset, cx, cy, payload.theme && CHART_THEMES.some((t) => t.id === payload.theme) ? payload.theme : "classic"));
      else if (CHART_TYPES.some((t) => t.type === payload.chartType)) addElement(createChart(payload.chartType, cx, cy));
      return;
    }
    case "image": {
      if (!isImageSrcAllowed(payload.src)) return;
      // Dropping an image on a grid slot fills that slot.
      const slot = gridSlotAt(cx, cy);
      if (slot) {
        fillSlot(slot.id, slot.index, payload);
        useEditor.getState().select([slot.id]);
        useEditor.getState().setSlotSel({ id: slot.id, index: slot.index });
        return;
      }
      // Dropping an image on a frame fills the frame instead of adding a new element.
      const frame = frameAt(cx, cy);
      if (frame) {
        fillFrame(frame.id, payload);
        useEditor.getState().select([frame.id]);
        return;
      }
      addElement(createImage(payload.src, payload.width, payload.height, cx, cy, doc.size.width, doc.size.height));
      return;
    }
    case "frame":
      addElement(createFrame(payload.mask, cx, cy));
  }
}

export function Stage() {
  const page = useActivePage();
  const size = useEditor((s) => s.doc.size);
  const zoom = useEditor((s) => s.zoom);
  const editingId = useEditor((s) => s.editingId);
  const drawing = useEditor((s) => s.drawing);
  const cropping = useEditor((s) => s.crop !== null);
  const pageIndex = useEditor((s) => s.doc.pages.findIndex((p) => p.id === s.activePageId));
  const showRulers = useEditor((s) => s.view.rulers);
  const painting = useEditor((s) => s.styleSource !== null);
  const wrapRef = useRef<HTMLDivElement>(null);
  const [origin, setOrigin] = useState({ x: 0, y: 0 });
  const scrollRef = useRef<HTMLDivElement>(null);
  const pageRef = useRef<HTMLDivElement>(null);
  const [marquee, setMarquee] = useState<AABB | null>(null);
  const [viewport, setViewport] = useState({ w: 0, h: 0 });

  const toPage = useCallback((clientX: number, clientY: number): [number, number] => {
    const rect = pageRef.current!.getBoundingClientRect();
    const z = useEditor.getState().zoom;
    return [(clientX - rect.left) / z, (clientY - rect.top) / z];
  }, []);

  // ---- Fit to screen + viewport tracking ----
  const fit = useCallback(() => {
    const el = scrollRef.current;
    if (!el) return;
    const { width, height } = useEditor.getState().doc.size;
    const z = Math.min((el.clientWidth - PAD * 2) / width, (el.clientHeight - PAD * 2) / height);
    useEditor.getState().setZoom(Math.max(0.05, Math.floor(z * 100) / 100));
  }, []);

  useLayoutEffect(() => {
    const el = scrollRef.current!;
    const ro = new ResizeObserver(() => setViewport({ w: el.clientWidth, h: el.clientHeight }));
    ro.observe(el);
    setViewport({ w: el.clientWidth, h: el.clientHeight });
    return () => ro.disconnect();
  }, []);

  // Page origin relative to the stage wrapper (rulers track scroll and zoom).
  const measureOrigin = useCallback(() => {
    const p = pageRef.current?.getBoundingClientRect();
    const w = wrapRef.current?.getBoundingClientRect();
    if (p && w) setOrigin((o) => (Math.abs(o.x - (p.left - w.left)) < 0.5 && Math.abs(o.y - (p.top - w.top)) < 0.5 ? o : { x: p.left - w.left, y: p.top - w.top }));
  }, []);
  useLayoutEffect(() => {
    if (!showRulers) return;
    measureOrigin();
    const el = scrollRef.current!;
    let raf = 0;
    const on = () => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(measureOrigin);
    };
    el.addEventListener("scroll", on, { passive: true });
    return () => {
      el.removeEventListener("scroll", on);
      cancelAnimationFrame(raf);
    };
  }, [showRulers, measureOrigin, zoom, viewport.w, viewport.h, size.width, size.height]);

  const zoomAt = useCallback(
    (zoom: number, clientX: number, clientY: number) => {
      const el = scrollRef.current;
      if (!el || !pageRef.current) return;
      const [lx, ly] = toPage(clientX, clientY);
      useEditor.getState().setZoom(zoom);
      requestAnimationFrame(() => {
        const rect = pageRef.current!.getBoundingClientRect();
        const z = useEditor.getState().zoom;
        el.scrollLeft += rect.left + lx * z - clientX;
        el.scrollTop += rect.top + ly * z - clientY;
      });
    },
    [toPage],
  );

  useEffect(() => {
    stageApi.fit = fit;
    stageApi.zoomTo = (zoom) => {
      const r = scrollRef.current?.getBoundingClientRect();
      if (r) zoomAt(zoom, r.left + r.width / 2, r.top + r.height / 2);
    };
    stageApi.visibleCenter = () => {
      const el = scrollRef.current;
      if (!el || !pageRef.current) return null;
      const r = el.getBoundingClientRect();
      const { width, height } = useEditor.getState().doc.size;
      const [x, y] = toPage(r.left + r.width / 2, r.top + r.height / 2);
      return [Math.min(width, Math.max(0, x)), Math.min(height, Math.max(0, y))];
    };
  }, [fit, toPage, zoomAt]);

  useEffect(() => {
    fit();
  }, [fit, size.width, size.height]);

  // ---- Ctrl/Cmd + wheel zoom anchored at the cursor ----
  useEffect(() => {
    const el = scrollRef.current!;
    const onWheel = (e: WheelEvent) => {
      if (!(e.ctrlKey || e.metaKey)) return;
      e.preventDefault();
      zoomAt(useEditor.getState().zoom * Math.exp(-e.deltaY * 0.0015), e.clientX, e.clientY);
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
  }, [zoomAt]);

  // ---- Pointer: select, move (with snapping), marquee ----
  function onPointerDown(e: React.PointerEvent) {
    if (e.button !== 0) return;
    const target = e.target as HTMLElement;
    if (target.closest("[data-text-editor]") || target.closest("[data-handle]")) return;
    const store = useEditor.getState();
    const elNode = target.closest<HTMLElement>("[data-element-id]");
    const [sx, sy] = toPage(e.clientX, e.clientY);
    const captureTarget = e.currentTarget as HTMLElement;

    // Copy style armed: the next click pastes the style (one undo step) or cancels on empty canvas.
    if (store.styleSource) {
      e.preventDefault();
      if (elNode) store.applyCopiedStyle(elNode.dataset.elementId!);
      else store.cancelCopyStyle();
      return;
    }

    if (store.editingId) {
      (document.activeElement as HTMLElement | null)?.blur();
    }

    if (!elNode) {
      // Empty canvas: start marquee selection.
      if (!e.shiftKey) store.select([]);
      const base = e.shiftKey ? [...store.selectedIds] : [];
      captureTarget.setPointerCapture(e.pointerId);
      const move = (ev: PointerEvent) => {
        const [px, py] = toPage(ev.clientX, ev.clientY);
        const box = { minX: Math.min(sx, px), minY: Math.min(sy, py), maxX: Math.max(sx, px), maxY: Math.max(sy, py) };
        setMarquee(box);
        const hits = getActivePage()
          .elements.filter((el) => {
            const b = aabb(el);
            return b.minX < box.maxX && b.maxX > box.minX && b.minY < box.maxY && b.maxY > box.minY;
          })
          .map((el) => el.id);
        useEditor.getState().select([...new Set([...base, ...hits])]);
      };
      const up = () => {
        captureTarget.removeEventListener("pointermove", move);
        captureTarget.removeEventListener("pointerup", up);
        captureTarget.removeEventListener("pointercancel", up);
        setMarquee(null);
      };
      captureTarget.addEventListener("pointermove", move);
      captureTarget.addEventListener("pointerup", up);
      captureTarget.addEventListener("pointercancel", up);
      return;
    }

    const id = elNode.dataset.elementId!;
    if (store.panId === id && !e.shiftKey) {
      startPan(e, id);
      return;
    }
    if ((e.target as HTMLElement).closest("[data-cell-editor]")) return;

    // Batch 4B: in a selected table, press/drag selects cells (Shift extends) instead of moving.
    const hitEl = getActivePage().elements.find((x) => x.id === id);
    if (hitEl?.type === "table" && !hitEl.locked && store.selectedIds.length === 1 && store.selectedIds[0] === id) {
      const cell = tableCellAt(hitEl, sx, sy);
      if (cell) {
        e.preventDefault();
        const prev = store.cellSel?.id === id ? store.cellSel.range : null;
        const anchor = e.shiftKey && prev ? { r: prev.r0, c: prev.c0 } : cell;
        store.setCellEdit(null);
        store.setCellSel({ id, range: { r0: anchor.r, c0: anchor.c, r1: cell.r, c1: cell.c } });
        const move = (ev: PointerEvent) => {
          const [px, py] = toPage(ev.clientX, ev.clientY);
          const t = getActivePage().elements.find((x) => x.id === id);
          if (t?.type !== "table") return;
          const c2 = tableCellAt(t, px, py);
          if (c2) useEditor.getState().setCellSel({ id, range: { r0: anchor.r, c0: anchor.c, r1: c2.r, c1: c2.c } });
        };
        const up = () => {
          window.removeEventListener("pointermove", move);
          window.removeEventListener("pointerup", up);
        };
        window.addEventListener("pointermove", move);
        window.addEventListener("pointerup", up);
        return;
      }
    }
    if (e.shiftKey) {
      store.toggleSelect(id);
      return;
    }
    if (!store.selectedIds.includes(id)) store.select([id]);
    if (hitEl?.type === "grid") {
      const hit = gridSlotAt(sx, sy);
      const index = hit && hit.id === id ? hit.index : null;
      useEditor.getState().setSlotSel(index === null ? null : { id, index });
    }

    const pageNow = getActivePage();
    const selIds = new Set(useEditor.getState().selectedIds);
    const moving = pageNow.elements.filter((el) => selIds.has(el.id) && !el.locked);
    if (!moving.length) return;
    const starts = new Map(moving.map((el) => [el.id, { x: el.x, y: el.y }]));
    const startBox = unionAABB(moving.map(aabb))!;
    const targets = pageNow.elements.filter((el) => !selIds.has(el.id)).map(aabb);
    const { width, height } = useEditor.getState().doc.size;
    const rulerGuides = useEditor.getState().view.rulers ? (pageNow.guides ?? []) : [];
    const extra = { x: rulerGuides.filter((g) => g.axis === "x").map((g) => g.pos), y: rulerGuides.filter((g) => g.axis === "y").map((g) => g.pos) };
    let started = false;
    const pointerId = e.pointerId;

    // Capture only once a drag starts: capturing on pointerdown would retarget
    // click/dblclick events to the page container.
    const move = (ev: PointerEvent) => {
      const [px, py] = toPage(ev.clientX, ev.clientY);
      let dx = px - sx;
      let dy = py - sy;
      const z = useEditor.getState().zoom;
      if (!started) {
        if (Math.hypot(dx * z, dy * z) < 3) return;
        started = true;
        captureTarget.setPointerCapture(pointerId);
        useEditor.getState().beginGesture();
      }
      if (!ev.altKey) {
        const snap = snapMove(
          { minX: startBox.minX + dx, maxX: startBox.maxX + dx, minY: startBox.minY + dy, maxY: startBox.maxY + dy },
          targets,
          { width, height },
          6 / z,
          extra,
        );
        dx += snap.dx;
        dy += snap.dy;
        useEditor.getState().setGuides(snap.guides);
      } else useEditor.getState().setGuides([]);
      useEditor.getState().updateElements([...starts.keys()], (el) => {
        const s0 = starts.get(el.id)!;
        return { x: Math.round((s0.x + dx) * 100) / 100, y: Math.round((s0.y + dy) * 100) / 100 };
      });
    };
    // Listen on window: before capture starts, the pointer may leave the page.
    const up = () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      window.removeEventListener("pointercancel", up);
      if (started) useEditor.getState().endGesture();
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
    window.addEventListener("pointercancel", up);
  }

  /** Frame pan mode: drag moves the image inside its mask (one undo step per drag). */
  function startPan(e: React.PointerEvent, id: string) {
    const el = getActivePage().elements.find((x) => x.id === id);
    // Grids pan the selected slot's picture; frames their single image.
    const slotIndex = el?.type === "grid" ? (useEditor.getState().slotSel?.id === id ? useEditor.getState().slotSel!.index : -1) : -1;
    const img = el?.type === "frame" ? el.image : el?.type === "grid" ? el.slots[slotIndex] : undefined;
    if (!el || !img) return;
    const captureTarget = e.currentTarget as HTMLElement;
    captureTarget.setPointerCapture(e.pointerId);
    useEditor.getState().beginGesture();
    const hole = el.type === "frame" ? frameLayout(el.mask, el.width, el.height).hole : slotBoxes(el as Extract<typeof el, { type: "grid" }>)[slotIndex];
    const a = (el.rotation * Math.PI) / 180;
    const sx = e.clientX;
    const sy = e.clientY;
    const move = (ev: PointerEvent) => {
      const z = useEditor.getState().zoom;
      const gx = (ev.clientX - sx) / z;
      const gy = (ev.clientY - sy) / z;
      const dx = gx * Math.cos(a) + gy * Math.sin(a);
      const dy = -gx * Math.sin(a) + gy * Math.cos(a);
      const f = panFocus(img.naturalWidth, img.naturalHeight, hole, img.scale, img.focusX, img.focusY, img.flipX ? -dx : dx, img.flipY ? -dy : dy);
      useEditor.getState().updateElements([id], (cur) => {
        if (cur.type === "frame" && cur.image) return { image: { ...cur.image, ...f } };
        if (cur.type === "grid" && cur.slots[slotIndex]) return { slots: cur.slots.map((sl, i) => (i === slotIndex && sl ? { ...sl, ...f } : sl)) };
        return {};
      });
    };
    const up = () => {
      captureTarget.removeEventListener("pointermove", move);
      captureTarget.removeEventListener("pointerup", up);
      captureTarget.removeEventListener("pointercancel", up);
      useEditor.getState().endGesture();
    };
    captureTarget.addEventListener("pointermove", move);
    captureTarget.addEventListener("pointerup", up);
    captureTarget.addEventListener("pointercancel", up);
  }

  function onDoubleClick(e: React.MouseEvent) {
    const hit = document.elementsFromPoint(e.clientX, e.clientY).find((n) => (n as HTMLElement).dataset?.elementId);
    const elNode = (hit as HTMLElement | undefined) ?? (e.target as HTMLElement).closest<HTMLElement>("[data-element-id]");
    if (!elNode) return;
    const el = getActivePage().elements.find((x) => x.id === elNode.dataset.elementId);
    if (!el || el.locked) return;
    if ((e.target as HTMLElement).closest("[data-cell-editor]")) return;
    const [px, py] = toPage(e.clientX, e.clientY);
    if (el.type === "text") useEditor.getState().setEditing(el.id);
    else if (el.type === "image") void startCrop(el.id);
    else if (el.type === "frame" && el.image) enterPan(el.id);
    else if (el.type === "table") {
      const cell = tableCellAt(el, px, py);
      if (cell) startCellEdit(el.id, cell.r, cell.c);
    } else if (el.type === "grid") {
      const hit = gridSlotAt(px, py);
      if (hit && hit.id === el.id) {
        if (el.slots[hit.index]) enterSlotPan(el.id, hit.index);
        else useEditor.getState().setSlotSel(hit);
      }
    } else if (el.type === "chart") {
      useEditor.getState().select([el.id]);
      useEditor.getState().setSidePanel("chart");
    }
  }

  // ---- Drag & drop: from side panel or from the OS ----
  function onDragOver(e: React.DragEvent) {
    if (e.dataTransfer.types.includes(DND_MIME) || e.dataTransfer.types.includes("Files")) {
      e.preventDefault();
      e.dataTransfer.dropEffect = "copy";
    }
  }
  async function onDrop(e: React.DragEvent) {
    e.preventDefault();
    const [x, y] = toPage(e.clientX, e.clientY);
    const raw = e.dataTransfer.getData(DND_MIME);
    if (raw) {
      try {
        void insertPayloadAt(JSON.parse(raw) as InsertPayload, x, y);
      } catch {
        /* ignore malformed payload */
      }
      return;
    }
    const files = Array.from(e.dataTransfer.files).filter((f) => f.type.startsWith("image/"));
    for (const [i, f] of files.entries()) {
      try {
        const asset = await getMediaStore().put(f);
        useEditor.getState().addUpload(asset);
        void insertPayloadAt({ kind: "image", src: asset.src, width: asset.width, height: asset.height }, x + i * 24, y + i * 24);
      } catch {
        /* skip unreadable files */
      }
    }
  }

  const scaledW = size.width * zoom;
  const scaledH = size.height * zoom;
  const innerW = Math.max(viewport.w, scaledW + PAD * 2);
  const innerH = Math.max(viewport.h, scaledH + PAD * 2);

  return (
    <div ref={wrapRef} className="relative flex min-h-0 flex-1 flex-col">
      {showRulers && <Rulers zoom={zoom} origin={origin} viewport={{ w: viewport.w + RULER, h: viewport.h + RULER }} toPage={toPage} />}
      <CopyStyleChip />
      <div
        ref={scrollRef}
        className="relative min-h-0 flex-1 overflow-auto bg-neutral-200/70"
        style={showRulers ? { marginLeft: RULER, marginTop: RULER } : undefined}
        onDragOver={onDragOver}
        onDrop={onDrop}
        onPointerDown={(e) => {
          // Clicking the grey area outside the page clears the selection.
          if (e.target === e.currentTarget || (e.target as HTMLElement).dataset.stageBackdrop) {
            useEditor.getState().cancelCopyStyle();
            useEditor.getState().select([]);
            (document.activeElement as HTMLElement | null)?.blur();
          }
        }}
      >
        <div data-stage-backdrop="1" className="flex items-center justify-center" style={{ width: innerW, height: innerH }}>
          <div
            ref={pageRef}
            role="group"
            aria-label={`Page ${Math.max(0, pageIndex) + 1}`}
            className="relative shrink-0 bg-white shadow-[0_2px_12px_rgba(0,0,0,0.12)]"
            style={{ width: scaledW, height: scaledH, touchAction: "none" }}
            data-painting={painting ? "1" : undefined}
            onPointerDown={onPointerDown}
            onDoubleClick={onDoubleClick}
          >
            <div style={{ width: size.width, height: size.height, transform: `scale(${zoom})`, transformOrigin: "0 0" }}>
              <PageView page={page} width={size.width} height={size.height} interactive editingId={editingId} />
            </div>
            <MarginBleed zoom={zoom} width={size.width} height={size.height} />
            {showRulers && !drawing && <GuidesLayer zoom={zoom} toPage={toPage} />}
            {!drawing && !cropping && !painting && <SelectionOverlay zoom={zoom} toPage={toPage} />}
            {!drawing && !cropping && <CommentMarkers zoom={zoom} />}
            {cropping && <CropOverlay zoom={zoom} />}
            {drawing && <DrawLayer zoom={zoom} width={size.width} height={size.height} toPage={toPage} />}
            {marquee && (
              <div
                className="pointer-events-none absolute border border-violet-500 bg-violet-500/10"
                style={{
                  left: marquee.minX * zoom,
                  top: marquee.minY * zoom,
                  width: (marquee.maxX - marquee.minX) * zoom,
                  height: (marquee.maxY - marquee.minY) * zoom,
                }}
              />
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
