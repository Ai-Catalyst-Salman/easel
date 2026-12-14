"use client";

import { useEffect, useMemo, useRef } from "react";
import { useId } from "./svgId";
import { ImageIcon } from "lucide-react";
import { useEditor } from "@/store/editor";
import type { ChartElement, GridElement, TableElement } from "@/lib/schema";
import { borderSegments, cellBoxes, edgeDash, expandRange, setCellText, stepCell, addRow, rowsOf, resizeTrack, trackOffsets } from "@/lib/table";
import { gridLabel, roundedRectPath, slotBoxes, slotRadius, spacingName } from "@/lib/grid";
import { chartScene, chartSummary, type Paint } from "@/lib/chart";
import { adjustToCssFilter, coverPlacement } from "@/lib/imageFilters";

/**
 * Renderers for batch 4B elements. Everything is plain DOM + SVG with text
 * as text nodes (no HTML injection), shared by the canvas, thumbnails,
 * /view, Present and the raster exports. Editing affordances render only
 * when `interactive`.
 */

// ---------------------------------------------------------------- tables

export function TableView({ el, interactive }: { el: TableElement; interactive: boolean }) {
  const sel = useEditor((s) => (interactive && s.cellSel?.id === el.id ? s.cellSel.range : null));
  const edit = useEditor((s) => (interactive && s.cellEdit?.id === el.id ? s.cellEdit : null));
  const boxes = useMemo(() => cellBoxes(el), [el]);
  const segs = useMemo(() => borderSegments(el), [el]);
  const range = sel ? expandRange(el, sel) : null;
  const selected = useEditor((s) => interactive && s.selectedIds.length === 1 && s.selectedIds[0] === el.id);
  return (
    <div className="relative h-full w-full" role="table" aria-label={el.name ?? "Table"} style={{ fontFamily: el.fontFamily, fontSize: el.fontSize, color: el.color }}>
      {boxes.map((b) => {
        const cell = el.cells[b.r]?.[b.c];
        if (!cell) return null;
        const align = cell.align ?? el.align;
        const editing = edit && edit.r === b.r && edit.c === b.c;
        return (
          <div
            key={`${b.r}-${b.c}`}
            role="cell"
            data-cell={`${b.r},${b.c}`}
            aria-label={cell.text ? undefined : "Empty"}
            className="absolute overflow-hidden"
            style={{
              left: b.x,
              top: b.y,
              width: b.w,
              height: b.h,
              background: cell.fill,
              padding: el.padding,
              display: "flex",
              flexDirection: "column",
              justifyContent: el.valign === "top" ? "flex-start" : el.valign === "bottom" ? "flex-end" : "center",
              textAlign: align,
              fontWeight: cell.bold ? 700 : 400,
              fontStyle: cell.italic ? "italic" : "normal",
              color: cell.color ?? el.color,
              lineHeight: 1.25,
              whiteSpace: "pre-wrap",
              overflowWrap: "anywhere",
            }}
          >
            {editing ? <CellEditor el={el} r={b.r} c={b.c} /> : cell.text}
          </div>
        );
      })}
      <svg className="pointer-events-none absolute inset-0" width="100%" height="100%" viewBox={`0 0 ${el.width} ${el.height}`} preserveAspectRatio="none" overflow="visible" aria-hidden>
        {segs.map((s, i) => {
          const e = el.borders[s.edge];
          if (e.style === "none" || e.width <= 0) return null;
          return (
            <line
              key={i}
              x1={s.x1}
              y1={s.y1}
              x2={s.x2}
              y2={s.y2}
              stroke={e.color}
              strokeWidth={e.width}
              strokeDasharray={edgeDash(e)}
              strokeLinecap={e.style === "dots" ? "round" : "square"}
            />
          );
        })}
      </svg>
      {selected && !el.locked && <TrackHandles el={el} />}
      {range && (
        <div
          data-cell-selection
          className="pointer-events-none absolute border-2 border-violet-600 bg-violet-500/10"
          style={(() => {
            const a = boxes.find((b) => b.r === range.r0 && b.c === range.c0);
            const zs = boxes.filter((b) => b.r >= range.r0 && b.r <= range.r1 && b.c >= range.c0 && b.c <= range.c1);
            const x0 = Math.min(...zs.map((b) => b.x), a?.x ?? 0);
            const y0 = Math.min(...zs.map((b) => b.y), a?.y ?? 0);
            const x1 = Math.max(...zs.map((b) => b.x + b.w));
            const y1 = Math.max(...zs.map((b) => b.y + b.h));
            return { left: x0, top: y0, width: x1 - x0, height: y1 - y0 };
          })()}
        />
      )}
    </div>
  );
}

/** Drag handles on inner row / column lines: one gesture = one undo step. */
function TrackHandles({ el }: { el: TableElement }) {
  const xs = trackOffsets(el.colWidths, el.width);
  const ys = trackOffsets(el.rowHeights, el.height);
  const start = (e: React.PointerEvent, axis: "col" | "row", i: number) => {
    e.stopPropagation();
    e.preventDefault();
    const st = useEditor.getState();
    const zoom = st.zoom;
    const a = (-el.rotation * Math.PI) / 180;
    const x0 = e.clientX;
    const y0 = e.clientY;
    const fr0 = axis === "col" ? el.colWidths : el.rowHeights;
    const size = axis === "col" ? el.width : el.height;
    st.beginGesture();
    const move = (ev: PointerEvent) => {
      const dx = (ev.clientX - x0) / zoom;
      const dy = (ev.clientY - y0) / zoom;
      const local = axis === "col" ? dx * Math.cos(a) - dy * Math.sin(a) : dx * Math.sin(a) + dy * Math.cos(a);
      const next = resizeTrack(fr0, i, local / size);
      useEditor.getState().updateElements([el.id], axis === "col" ? { colWidths: next } : { rowHeights: next });
    };
    const up = () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      useEditor.getState().endGesture();
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
  };
  return (
    <>
      {xs.slice(1, -1).map((x, i) => (
        <div
          key={`c${i}`}
          role="separator"
          aria-orientation="vertical"
          aria-label={`Resize column ${i + 1}`}
          data-track-handle="col"
          onPointerDown={(e) => start(e, "col", i)}
          className="absolute top-0 z-10 h-full w-2 -translate-x-1/2 cursor-col-resize hover:bg-violet-500/30"
          style={{ left: x }}
        />
      ))}
      {ys.slice(1, -1).map((y, i) => (
        <div
          key={`r${i}`}
          role="separator"
          aria-orientation="horizontal"
          aria-label={`Resize row ${i + 1}`}
          data-track-handle="row"
          onPointerDown={(e) => start(e, "row", i)}
          className="absolute left-0 z-10 h-2 w-full -translate-y-1/2 cursor-row-resize hover:bg-violet-500/30"
          style={{ top: y }}
        />
      ))}
    </>
  );
}

/** In-place cell editor: typing coalesces into one undo step; Tab / Shift+Tab move between cells. */
function CellEditor({ el, r, c }: { el: TableElement; r: number; c: number }) {
  const ref = useRef<HTMLTextAreaElement>(null);
  useEffect(() => {
    const t = ref.current;
    if (!t) return;
    t.focus();
    t.setSelectionRange(t.value.length, t.value.length);
  }, [r, c]);
  const st = useEditor.getState;
  const go = (nr: number, nc: number) => {
    st().setCellEdit({ id: el.id, r: nr, c: nc });
    st().setCellSel({ id: el.id, range: { r0: nr, c0: nc, r1: nr, c1: nc } });
  };
  return (
    <textarea
      ref={ref}
      aria-label={`Cell ${r + 1}, ${c + 1}`}
      data-cell-editor
      value={el.cells[r]?.[c]?.text ?? ""}
      onPointerDown={(e) => e.stopPropagation()}
      onChange={(e) => {
        const patch = setCellText(el, r, c, e.target.value);
        if (patch) st().updateElements([el.id], patch, { coalesce: `cell-${el.id}-${r}-${c}` });
      }}
      onKeyDown={(e) => {
        e.stopPropagation();
        if (e.key === "Escape") {
          e.preventDefault();
          st().setCellEdit(null);
        } else if (e.key === "Tab") {
          e.preventDefault();
          const next = stepCell(el, r, c, e.shiftKey ? -1 : 1);
          if (next) go(next.r, next.c);
          else if (!e.shiftKey) {
            const patch = addRow(el, rowsOf(el));
            if (patch) {
              st().updateElements([el.id], patch);
              go(rowsOf(el), 0);
            }
          }
        }
      }}
      onBlur={() => {
        // Leave edit mode unless focus moved to another cell editor of this table.
        requestAnimationFrame(() => {
          if (!document.activeElement?.hasAttribute("data-cell-editor") && st().cellEdit?.id === el.id) st().setCellEdit(null);
        });
      }}
      className="block h-full w-full resize-none bg-transparent outline-none"
      style={{ font: "inherit", color: "inherit", textAlign: "inherit", lineHeight: "inherit", padding: 0, border: 0 }}
    />
  );
}

// ---------------------------------------------------------------- photo grids

export function PhotoGridView({ el, interactive }: { el: GridElement; interactive: boolean }) {
  const uid = useId();
  const slotSel = useEditor((s) => (interactive && s.slotSel?.id === el.id ? s.slotSel.index : null));
  const panning = useEditor((s) => interactive && s.panId === el.id);
  const boxes = useMemo(() => slotBoxes(el), [el]);
  return (
    <div className="relative h-full w-full" role="group" aria-label={`${gridLabel(el.cells.length)}, Spacing ${spacingName(el.gap)}`}>
      <svg width="100%" height="100%" viewBox={`0 0 ${el.width} ${el.height}`} preserveAspectRatio="none" style={{ display: "block", overflow: "visible" }}>
        <defs>
          {boxes.map((b, i) => (
            <clipPath key={i} id={`${uid}-s${i}`} clipPathUnits="userSpaceOnUse">
              <path d={roundedRectPath(b, slotRadius(el, b))} />
            </clipPath>
          ))}
        </defs>
        {boxes.map((b, i) => {
          const img = el.slots[i];
          const place = img ? coverPlacement(img.naturalWidth, img.naturalHeight, b, img.scale, img.focusX, img.focusY) : null;
          const filter = img ? adjustToCssFilter(img.adjust, Math.min(b.width, b.height)) : undefined;
          const flip =
            img && place && (img.flipX || img.flipY)
              ? `translate(${place.x + place.width / 2} ${place.y + place.height / 2}) scale(${img.flipX ? -1 : 1} ${img.flipY ? -1 : 1}) translate(${-(place.x + place.width / 2)} ${-(place.y + place.height / 2)})`
              : undefined;
          const picture =
            img && place ? (
              <g transform={flip}>
                <image href={img.src} x={place.x} y={place.y} width={place.width} height={place.height} preserveAspectRatio="none" style={{ filter }} />
              </g>
            ) : null;
          return (
            <g key={i} data-slot={i} data-slot-state={img ? "filled" : "empty"} role="img" aria-label={img ? "Image" : "Empty"}>
              {panning && slotSel === i && picture && <g opacity={0.35}>{picture}</g>}
              <g clipPath={`url(#${uid}-s${i})`}>
                {picture ?? (
                  <>
                    <rect x={b.x} y={b.y} width={b.width} height={b.height} fill={el.slotColor} />
                    {interactive && <SlotPlaceholder x={b.x + b.width / 2} y={b.y + b.height / 2} size={Math.min(b.width, b.height)} />}
                  </>
                )}
              </g>
              {slotSel === i && <path d={roundedRectPath(b, slotRadius(el, b))} fill="none" stroke="#7c3aed" strokeWidth={3} vectorEffect="non-scaling-stroke" data-slot-selected />}
            </g>
          );
        })}
      </svg>
    </div>
  );
}

/** Neutral image glyph for empty slots (editor only, not exported). */
function SlotPlaceholder({ x, y, size }: { x: number; y: number; size: number }) {
  const s = Math.max(12, Math.min(64, size * 0.22));
  return (
    <foreignObject x={x - s / 2} y={y - s / 2} width={s} height={s} style={{ pointerEvents: "none" }}>
      <ImageIcon width={s} height={s} color="#a1a1aa" strokeWidth={1.5} />
    </foreignObject>
  );
}

// ---------------------------------------------------------------- charts

/** Resolved fill / stroke for a chart mark with the chart's paint (gradient or tint). */
function paintProps(p: { fill?: string; stroke?: string; sw?: number; paint?: Paint }, grad: (c: string) => string) {
  if (!p.fill || p.fill === "none" || !p.paint || p.paint === "solid") return { fill: p.fill ?? "none", stroke: p.stroke, strokeWidth: p.sw };
  if (p.paint === "gradient") return { fill: `url(#${grad(p.fill)})`, stroke: p.stroke, strokeWidth: p.sw };
  return { fill: p.fill, fillOpacity: 0.28, stroke: p.fill, strokeWidth: Math.max(1.5, p.sw ?? 0) };
}

export function ChartView({ el }: { el: ChartElement }) {
  const uid = useId();
  const scene = useMemo(() => chartScene(el), [el]);
  const gradColors = useMemo(() => {
    const set = new Set<string>();
    for (const p of scene.prims) if ((p.k === "rect" || p.k === "path" || p.k === "circle") && p.paint === "gradient" && p.fill && p.fill !== "none") set.add(p.fill);
    return [...set];
  }, [scene]);
  const grad = (c: string) => `${uid}-g${gradColors.indexOf(c)}`;
  return (
    <svg
      width="100%"
      height="100%"
      viewBox={`0 0 ${el.width} ${el.height}`}
      preserveAspectRatio="none"
      role="img"
      aria-label={chartSummary(el)}
      data-chart={el.chartType}
      style={{ display: "block", overflow: "visible", fontFamily: el.fontFamily }}
    >
      {gradColors.length > 0 && (
        <defs>
          {gradColors.map((c, i) => (
            <linearGradient key={c} id={`${uid}-g${i}`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor={c} />
              <stop offset="1" stopColor={c} stopOpacity={0.45} />
            </linearGradient>
          ))}
        </defs>
      )}
      {scene.prims.map((p, i) => {
        switch (p.k) {
          case "rect":
            return <rect key={i} x={p.x} y={p.y} width={p.w} height={p.h} rx={p.rx} opacity={p.opacity} {...paintProps(p, grad)} />;
          case "path":
            return (
              <path
                key={i}
                d={p.d}
                opacity={p.opacity}
                strokeDasharray={p.dash}
                strokeLinejoin="round"
                strokeLinecap={p.cap ?? "round"}
                {...paintProps(p, grad)}
              />
            );
          case "line":
            return <line key={i} x1={p.x1} y1={p.y1} x2={p.x2} y2={p.y2} stroke={p.stroke} strokeWidth={p.sw} strokeDasharray={p.dash} />;
          case "circle":
            return <circle key={i} cx={p.cx} cy={p.cy} r={p.r} opacity={p.opacity} {...paintProps(p, grad)} />;
          case "text":
            return (
              <text
                key={i}
                x={p.x}
                y={p.y}
                fontSize={p.size}
                textAnchor={p.anchor}
                fontWeight={p.weight}
                fill={p.fill}
                dominantBaseline={p.baseline === "hanging" ? "hanging" : p.baseline === "middle" ? "central" : "auto"}
              >
                {p.text}
              </text>
            );
        }
      })}
    </svg>
  );
}
