"use client";

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { useActivePage, useEditor, getActivePage } from "@/store/editor";
import { PageView } from "./PageView";
import { SelectionOverlay } from "./SelectionOverlay";
import { stageApi } from "./stageApi";
import { aabb, snapMove, unionAABB, type AABB } from "@/lib/geometry";
import { createFrame, createImage, createPairing, createShape, createSvg, createText, type TextPreset } from "@/lib/factory";
import { isImageSrcAllowed } from "@/lib/io";
import { getMediaStore } from "@/lib/media";
import type { FrameMaskKind, ShapeElement } from "@/lib/schema";
import { frameLayout } from "@/lib/frames";
import { panFocus } from "@/lib/imageFilters";
import { enterPan, fillFrame, frameAt, startCrop } from "./imageActions";
import { CropOverlay } from "./CropOverlay";
import { sanitizeSvg } from "@/lib/sanitize";
import { FONT_PAIRINGS, loadFont } from "@/lib/fonts";
import { DrawLayer } from "./DrawLayer";

export const DND_MIME = "application/x-easel-insert+json";

export type InsertPayload =
  | { kind: "shape"; shape: ShapeElement["shape"]; props?: Partial<ShapeElement> }
  | { kind: "text"; preset: TextPreset; family?: string; text?: string }
  | { kind: "pairing"; id: string }
  | { kind: "svg"; markup: string; name?: string; strokeWidth?: number; recolor?: boolean }
  | { kind: "image"; src: string; width: number; height: number }
  | { kind: "frame"; mask: FrameMaskKind };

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
    case "image": {
      if (!isImageSrcAllowed(payload.src)) return;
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
    if (e.shiftKey) {
      store.toggleSelect(id);
      return;
    }
    if (!store.selectedIds.includes(id)) store.select([id]);

    const pageNow = getActivePage();
    const selIds = new Set(useEditor.getState().selectedIds);
    const moving = pageNow.elements.filter((el) => selIds.has(el.id) && !el.locked);
    if (!moving.length) return;
    const starts = new Map(moving.map((el) => [el.id, { x: el.x, y: el.y }]));
    const startBox = unionAABB(moving.map(aabb))!;
    const targets = pageNow.elements.filter((el) => !selIds.has(el.id)).map(aabb);
    const { width, height } = useEditor.getState().doc.size;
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
    if (el?.type !== "frame" || !el.image) return;
    const img = el.image;
    const captureTarget = e.currentTarget as HTMLElement;
    captureTarget.setPointerCapture(e.pointerId);
    useEditor.getState().beginGesture();
    const hole = frameLayout(el.mask, el.width, el.height).hole;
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
      useEditor.getState().updateElements([id], (cur) => (cur.type === "frame" && cur.image ? { image: { ...cur.image, ...f } } : {}));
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
    if (el.type === "text") useEditor.getState().setEditing(el.id);
    else if (el.type === "image") void startCrop(el.id);
    else if (el.type === "frame" && el.image) enterPan(el.id);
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
    <div
      ref={scrollRef}
      className="relative min-h-0 flex-1 overflow-auto bg-neutral-200/70"
      onDragOver={onDragOver}
      onDrop={onDrop}
      onPointerDown={(e) => {
        // Clicking the grey area outside the page clears the selection.
        if (e.target === e.currentTarget || (e.target as HTMLElement).dataset.stageBackdrop) {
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
          onPointerDown={onPointerDown}
          onDoubleClick={onDoubleClick}
        >
          <div style={{ width: size.width, height: size.height, transform: `scale(${zoom})`, transformOrigin: "0 0" }}>
            <PageView page={page} width={size.width} height={size.height} interactive editingId={editingId} />
          </div>
          {!drawing && !cropping && <SelectionOverlay zoom={zoom} toPage={toPage} />}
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
  );
}
