"use client";

import { useActivePage, useEditor } from "@/store/editor";
import type { ImageElement } from "@/lib/schema";
import { adjustToCssFilter, type Rect } from "@/lib/imageFilters";
import { moveCropBox, resizeCropBox } from "@/lib/crop";
import { cropAspect, finishCrop } from "./imageActions";

/**
 * Crop mode (parity §3): the page is dimmed, the whole source image shows as
 * a ghost, the crop window shows at full strength with corner brackets and
 * 8 handles. Drafts live in `useEditor().crop` (no history); Done commits one
 * step. Pointer deltas are converted into the element's unrotated local space.
 */

const HANDLES: { hx: number; hy: number; cursor: string }[] = [
  { hx: -1, hy: -1, cursor: "nwse-resize" },
  { hx: 0, hy: -1, cursor: "ns-resize" },
  { hx: 1, hy: -1, cursor: "nesw-resize" },
  { hx: 1, hy: 0, cursor: "ew-resize" },
  { hx: 1, hy: 1, cursor: "nwse-resize" },
  { hx: 0, hy: 1, cursor: "ns-resize" },
  { hx: -1, hy: 1, cursor: "nesw-resize" },
  { hx: -1, hy: 0, cursor: "ew-resize" },
];

function ImageLayer({ el, frame, zoom }: { el: ImageElement; frame: Rect; zoom: number }) {
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={el.src}
      alt=""
      draggable={false}
      className="pointer-events-none absolute max-w-none select-none"
      style={{
        left: frame.x * zoom,
        top: frame.y * zoom,
        width: frame.width * zoom,
        height: frame.height * zoom,
        transform: el.flipX || el.flipY ? `scale(${el.flipX ? -1 : 1}, ${el.flipY ? -1 : 1})` : undefined,
        filter: adjustToCssFilter(el.adjust, Math.min(el.width, el.height) * zoom),
      }}
    />
  );
}

export function CropOverlay({ zoom }: { zoom: number }) {
  const crop = useEditor((s) => s.crop);
  const page = useActivePage();
  const size = useEditor((s) => s.doc.size);
  const el = crop ? page.elements.find((e) => e.id === crop.id) : undefined;
  if (!crop || !el || el.type !== "image") return null;
  const { frame, box } = crop;
  const a = (el.rotation * Math.PI) / 180;

  /** Screen delta -> local (unrotated) logical delta. */
  const toLocal = (dx: number, dy: number): [number, number] => {
    const x = dx / zoom;
    const y = dy / zoom;
    return [x * Math.cos(a) + y * Math.sin(a), -x * Math.sin(a) + y * Math.cos(a)];
  };

  function drag(e: React.PointerEvent, kind: "move" | { hx: number; hy: number }) {
    e.stopPropagation();
    e.preventDefault();
    const target = e.currentTarget as HTMLElement;
    target.setPointerCapture(e.pointerId);
    const start = { ...box };
    const sx = e.clientX;
    const sy = e.clientY;
    const aspect = cropAspect();
    const move = (ev: PointerEvent) => {
      const [dx, dy] = toLocal(ev.clientX - sx, ev.clientY - sy);
      const s = useEditor.getState();
      if (!s.crop) return;
      const next = kind === "move" ? moveCropBox(start, dx, dy, s.crop.frame) : resizeCropBox(start, kind.hx, kind.hy, dx, dy, s.crop.frame, aspect ?? (ev.shiftKey ? start.width / start.height : null));
      s.setCrop({ ...s.crop, box: next });
    };
    const up = () => {
      target.removeEventListener("pointermove", move);
      target.removeEventListener("pointerup", up);
      target.removeEventListener("pointercancel", up);
    };
    target.addEventListener("pointermove", move);
    target.addEventListener("pointerup", up);
    target.addEventListener("pointercancel", up);
  }

  const B = 14; // bracket length, screen px
  return (
    <div className="absolute inset-0" data-crop-overlay>
      {/* Clicking outside the image applies the crop (the captured "Exit cropping mode" target). */}
      <button
        type="button"
        aria-label="Exit cropping mode"
        data-handle="crop-exit"
        onPointerDown={(e) => e.stopPropagation()}
        onClick={() => finishCrop(true)}
        className="absolute inset-0 cursor-default bg-neutral-300/80"
        style={{ width: size.width * zoom, height: size.height * zoom }}
      />
      <div
        className="absolute"
        style={{ left: el.x * zoom, top: el.y * zoom, width: el.width * zoom, height: el.height * zoom, transform: el.rotation ? `rotate(${el.rotation}deg)` : undefined }}
      >
        {/* Ghost of the whole source */}
        <div className="pointer-events-none absolute inset-0 opacity-40">
          <ImageLayer el={el} frame={frame} zoom={zoom} />
        </div>
        {/* Crop window at full strength */}
        <div
          role="region"
          aria-label="Crop area"
          data-handle="crop-move"
          onPointerDown={(e) => drag(e, "move")}
          className="absolute cursor-move overflow-hidden"
          style={{ left: box.x * zoom, top: box.y * zoom, width: box.width * zoom, height: box.height * zoom, touchAction: "none" }}
        >
          <ImageLayer el={el} frame={{ ...frame, x: frame.x - box.x, y: frame.y - box.y }} zoom={zoom} />
          {/* rule of thirds */}
          <div className="pointer-events-none absolute inset-0 border border-white/90 shadow-[0_0_0_1px_rgba(0,0,0,0.25)]">
            {[1, 2].map((i) => (
              <div key={`v${i}`} className="absolute inset-y-0 w-px bg-white/60" style={{ left: `${(i * 100) / 3}%` }} />
            ))}
            {[1, 2].map((i) => (
              <div key={`h${i}`} className="absolute inset-x-0 h-px bg-white/60" style={{ top: `${(i * 100) / 3}%` }} />
            ))}
          </div>
        </div>
        {/* Handles: L brackets at the corners, bars on the edges */}
        {HANDLES.map((h) => {
          const corner = h.hx !== 0 && h.hy !== 0;
          const cx = (box.x + ((h.hx + 1) / 2) * box.width) * zoom;
          const cy = (box.y + ((h.hy + 1) / 2) * box.height) * zoom;
          const w = corner ? B + 6 : h.hx === 0 ? 26 : 8;
          const hh = corner ? B + 6 : h.hy === 0 ? 26 : 8;
          return (
            <div
              key={`${h.hx},${h.hy}`}
              data-handle={`crop-${h.hx},${h.hy}`}
              aria-label="Crop drag handle"
              onPointerDown={(e) => drag(e, h)}
              className="absolute"
              style={{
                left: corner ? cx - (h.hx < 0 ? 3 : B + 3) : cx - w / 2,
                top: corner ? cy - (h.hy < 0 ? 3 : B + 3) : cy - hh / 2,
                width: w,
                height: hh,
                cursor: h.cursor,
                touchAction: "none",
              }}
            >
              {corner ? (
                <svg width={w} height={hh} aria-hidden>
                  <path
                    d={h.hx < 0 && h.hy < 0 ? `M3 ${B + 3} V3 H${B + 3}` : h.hx > 0 && h.hy < 0 ? `M3 3 H${B + 3} V${B + 3}` : h.hx > 0 ? `M${B + 3} 3 V${B + 3} H3` : `M3 3 V${B + 3} H${B + 3}`}
                    fill="none"
                    stroke="white"
                    strokeWidth="4"
                    strokeLinecap="round"
                    style={{ filter: "drop-shadow(0 0 1px rgba(0,0,0,.6))" }}
                  />
                </svg>
              ) : (
                <div className="h-full w-full rounded-full border border-neutral-400 bg-white shadow" />
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
