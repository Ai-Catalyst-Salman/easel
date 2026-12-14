"use client";

import { useState } from "react";
import { AlignCenter, AlignLeft, AlignRight, BarChart3, Bold, ImageMinus, Italic, MoreHorizontal, Move, PanelLeft, Rows3, SquareDashed, Unlink } from "lucide-react";
import { useEditor } from "@/store/editor";
import type { ChartElement, EditorElement, GridElement, TableElement, TableEdge } from "@/lib/schema";
import {
  BORDER_SCOPES,
  addColumn,
  addRow,
  colsOf,
  deleteColumn,
  deleteRow,
  expandRange,
  hasMergeIn,
  mergeCells,
  moveColumn,
  moveRow,
  rowsOf,
  scopeEdge,
  setBorders,
  unmergeCells,
  type BorderScope,
} from "@/lib/table";
import { spacingName } from "@/lib/grid";
import { sliderGesture } from "./actions";
import { ColorButton, Divider, IconButton, Menu, Popover, SliderField, cx, type MenuItem } from "./ui";
import { anchorCell, clearSlot, detachSlot, editTable, selectedRange, setSlotZoom, styleSelectedCells } from "./dataActions";
import { pickAndReplace } from "./imageActions";

type Update = (patch: Partial<EditorElement>, coalesce?: string) => void;
const gesture = (p: "begin" | "end") => sliderGesture(p);

// ---------------------------------------------------------------- tables

const PATTERNS: { id: TableEdge["style"]; label: string; dash?: string }[] = [
  { id: "none", label: "No border" },
  { id: "solid", label: "Solid" },
  { id: "long-dash", label: "Long dashes", dash: "8 4" },
  { id: "short-dash", label: "Short dashes", dash: "3 3" },
  { id: "dots", label: "Dots", dash: "0.1 4" },
];

function ScopeIcon({ scope }: { scope: BorderScope }) {
  const all = { top: "M2 2H18", bottom: "M2 18H18", left: "M2 2V18", right: "M18 2V18", innerH: "M2 10H18", innerV: "M10 2V10M10 10V18" };
  const on = BORDER_SCOPES.find((s) => s.id === scope)!.edges as readonly string[];
  return (
    <svg width="20" height="20" viewBox="0 0 20 20" aria-hidden fill="none" strokeLinecap="round">
      {Object.entries(all).map(([k, d]) => (
        <path key={k} d={d} stroke={on.includes(k) ? "#111827" : "#d4d4d8"} strokeWidth={on.includes(k) ? 2 : 1} strokeDasharray={on.includes(k) ? undefined : "1.5 2"} />
      ))}
    </svg>
  );
}

function BorderPopover({ el }: { el: TableElement }) {
  const [scope, setScope] = useState<BorderScope>("all");
  const edge = scopeEdge(el, scope);
  const apply = (patch: Partial<TableEdge>, coalesce?: string) => editTable(el.id, (t) => setBorders(t, scope, patch), { coalesce });
  return (
    <Popover
      label="Border"
      trigger={
        <span className="inline-flex items-center gap-1 text-xs">
          <SquareDashed size={16} /> Border
        </span>
      }
      panelClassName="w-72"
    >
      <div className="space-y-3">
        <div role="radiogroup" aria-label="Border scope" className="grid grid-cols-3 gap-1">
          {BORDER_SCOPES.map((s) => (
            <button
              key={s.id}
              type="button"
              role="radio"
              aria-checked={scope === s.id}
              aria-label={s.label}
              title={s.label}
              onClick={() => setScope(s.id)}
              className={cx("flex h-9 items-center justify-center rounded-md border", scope === s.id ? "border-violet-500 bg-violet-50" : "border-neutral-200 hover:bg-neutral-50")}
            >
              <ScopeIcon scope={s.id} />
            </button>
          ))}
        </div>
        <div className="flex items-center justify-between text-xs text-neutral-600">
          Border colour
          <ColorButton label="Border colour" value={edge.color} onChange={(v) => apply({ color: v }, `bc-${scope}`)} />
        </div>
        <div>
          <div className="mb-1 text-xs text-neutral-600">Border style</div>
          <div role="radiogroup" aria-label="Border style" className="flex gap-1">
            {PATTERNS.map((p) => (
              <button
                key={p.id}
                type="button"
                role="radio"
                aria-checked={edge.style === p.id}
                aria-label={p.label}
                title={p.label}
                onClick={() => apply({ style: p.id, ...(p.id !== "none" && edge.width === 0 ? { width: 2 } : {}) })}
                className={cx("flex h-8 flex-1 items-center justify-center rounded-md border", edge.style === p.id ? "border-violet-500 bg-violet-50" : "border-neutral-200 hover:bg-neutral-50")}
              >
                <svg width="28" height="10" aria-hidden>
                  {p.id === "none" ? (
                    <path d="M4 9L24 1" stroke="#ef4444" strokeWidth="1.5" />
                  ) : (
                    <line x1="2" x2="26" y1="5" y2="5" stroke="#111827" strokeWidth="2" strokeDasharray={p.dash} strokeLinecap={p.id === "dots" ? "round" : "butt"} />
                  )}
                </svg>
              </button>
            ))}
          </div>
        </div>
        <SliderField label="Border weight" value={edge.width} min={0} max={10} onChange={(v) => apply({ width: v }, `bw-${scope}`)} onGesture={gesture} />
      </div>
    </Popover>
  );
}

function TableMenu({ el }: { el: TableElement }) {
  const s = useEditor.getState;
  const { r, c } = anchorCell(el);
  const range = selectedRange(el);
  const rows = rowsOf(el);
  const cols = colsOf(el);
  const run = (op: Parameters<typeof editTable>[1], after?: () => void) => () => {
    if (editTable(el.id, op)) after?.();
  };
  const reselect = (r2: number, c2: number) => s().setCellSel({ id: el.id, range: { r0: r2, c0: c2, r1: r2, c1: c2 } });
  const multi = range && (range.r0 !== range.r1 || range.c0 !== range.c1);
  const merged = range ? hasMergeIn(el, expandRange(el, range)) : false;
  const items: MenuItem[] = [
    { label: "Merge cells", disabled: !multi, onSelect: run((t) => (range ? mergeCells(t, range) : null), () => range && reselect(Math.min(range.r0, range.r1), Math.min(range.c0, range.c1))) },
    { label: "Unmerge cells", disabled: !merged, onSelect: run((t) => (range ? unmergeCells(t, range) : null)) },
    "divider",
    { label: "Add row above", onSelect: run((t) => addRow(t, r), () => reselect(r, c)) },
    { label: "Add row below", onSelect: run((t) => addRow(t, r + 1), () => reselect(r + 1, c)) },
    { label: "Delete row", disabled: rows <= 1, onSelect: run((t) => deleteRow(t, r), () => reselect(Math.min(r, rows - 2), c)) },
    { label: "Move row up", disabled: r === 0, onSelect: run((t) => moveRow(t, r, -1), () => reselect(r - 1, c)) },
    { label: "Move row down", disabled: r >= rows - 1, onSelect: run((t) => moveRow(t, r, 1), () => reselect(r + 1, c)) },
    "divider",
    { label: "Add column left", onSelect: run((t) => addColumn(t, c), () => reselect(r, c)) },
    { label: "Add column right", onSelect: run((t) => addColumn(t, c + 1), () => reselect(r, c + 1)) },
    { label: "Delete column", disabled: cols <= 1, onSelect: run((t) => deleteColumn(t, c), () => reselect(r, Math.min(c, cols - 2))) },
    { label: "Move column left", disabled: c === 0, onSelect: run((t) => moveColumn(t, c, -1), () => reselect(r, c - 1)) },
    { label: "Move column right", disabled: c >= cols - 1, onSelect: run((t) => moveColumn(t, c, 1), () => reselect(r, c + 1)) },
    "divider",
    { label: "Delete table", onSelect: () => s().deleteSelected() },
  ];
  return <Menu label="Table options" trigger={<MoreHorizontal size={16} />} items={items} triggerClassName="text-neutral-700 hover:bg-neutral-100" />;
}

export function TableToolbar({ el, update }: { el: TableElement; update: Update }) {
  const sel = useEditor((st) => (st.cellSel?.id === el.id ? st.cellSel.range : null));
  const anchor = sel ? el.cells[Math.min(sel.r0, sel.r1)]?.[Math.min(sel.c0, sel.c1)] : undefined;
  const target = sel ? "selected cells" : "all cells";
  const allCells = el.cells.flat();
  const bold = anchor ? !!anchor.bold : allCells.every((x) => x.bold);
  const italic = anchor ? !!anchor.italic : allCells.every((x) => x.italic);
  const align = anchor?.align ?? el.align;
  const nextAlign = align === "left" ? "center" : align === "center" ? "right" : "left";
  const AlignIcon = align === "center" ? AlignCenter : align === "right" ? AlignRight : AlignLeft;
  return (
    <>
      <ColorButton label={`Cell colour (${target})`} value={anchor?.fill && anchor.fill !== "transparent" ? anchor.fill : "#ffffff"} onChange={(v) => styleSelectedCells(el.id, { fill: v }, { coalesce: "cellfill" })} />
      <BorderPopover el={el} />
      <Popover label="Spacing" trigger={<span className="text-xs">Spacing</span>} panelClassName="w-64">
        <SliderField label="Cell spacing" value={el.padding} min={0} max={40} onChange={(v) => update({ padding: v } as Partial<EditorElement>, "padding")} onGesture={gesture} />
      </Popover>
      <Divider />
      <label className="inline-flex items-center gap-1 text-xs text-neutral-500" title="Font size">
        <span className="sr-only">Font size</span>
        <input
          type="number"
          aria-label="Font size"
          value={el.fontSize}
          min={4}
          max={400}
          onChange={(e) => {
            const v = Number(e.target.value);
            if (Number.isFinite(v)) update({ fontSize: Math.min(400, Math.max(4, v)) } as Partial<EditorElement>, "fontSize");
          }}
          onKeyDown={(e) => e.stopPropagation()}
          className="h-8 w-14 rounded-md border border-neutral-300 px-1.5 text-sm text-neutral-800 outline-none focus:border-violet-500"
        />
      </label>
      <ColorButton label={`Text colour (${target})`} value={anchor?.color ?? el.color} onChange={(v) => (sel ? styleSelectedCells(el.id, { color: v }, { coalesce: "cellcolor" }) : update({ color: v } as Partial<EditorElement>, "color"))} />
      <IconButton label="Bold" active={bold} onClick={() => styleSelectedCells(el.id, { bold: !bold })}>
        <Bold size={16} />
      </IconButton>
      <IconButton label="Italic" active={italic} onClick={() => styleSelectedCells(el.id, { italic: !italic })}>
        <Italic size={16} />
      </IconButton>
      <IconButton label={`Alignment: ${align}`} onClick={() => styleSelectedCells(el.id, { align: nextAlign })}>
        <AlignIcon size={16} />
      </IconButton>
      <IconButton
        label={`Vertical alignment: ${el.valign}`}
        onClick={() => update({ valign: el.valign === "top" ? "middle" : el.valign === "middle" ? "bottom" : "top" } as Partial<EditorElement>)}
      >
        <Rows3 size={16} />
      </IconButton>
      <TableMenu el={el} />
      <Divider />
    </>
  );
}

// ---------------------------------------------------------------- grids

export function GridToolbar({ el, update }: { el: GridElement; update: Update }) {
  const slot = useEditor((st) => (st.slotSel?.id === el.id ? st.slotSel.index : null));
  const panning = useEditor((st) => st.panId === el.id);
  const s = useEditor.getState;
  const img = slot !== null ? el.slots[slot] : null;
  const replace = async () => {
    if (slot !== null) await pickAndReplace(el.id);
  };
  const more: MenuItem[] = [
    { label: "Detach image", disabled: !img, onSelect: () => slot !== null && detachSlot(el.id, slot) },
    { label: "Clear slot", disabled: !img, onSelect: () => slot !== null && clearSlot(el.id, slot) },
    "divider",
    { label: "Delete grid", onSelect: () => s().deleteSelected() },
  ];
  return (
    <>
      <Popover label="Corner rounding" trigger={<span className="text-xs">Corner rounding</span>} panelClassName="w-64">
        <SliderField label="Corner rounding" value={el.cornerRadius} min={0} max={100} onChange={(v) => update({ cornerRadius: v } as Partial<EditorElement>, "gridRadius")} onGesture={gesture} />
      </Popover>
      <Popover label={`Spacing, ${spacingName(el.gap)}`} trigger={<span className="text-xs">Spacing</span>} panelClassName="w-64">
        <SliderField label="Grid spacing" value={el.gap} min={0} max={100} onChange={(v) => update({ gap: v } as Partial<EditorElement>, "gridGap")} onGesture={gesture} />
      </Popover>
      {!img && <ColorButton label="Slot colour" value={el.slotColor} onChange={(v) => update({ slotColor: v } as Partial<EditorElement>, "slotColor")} />}
      {slot !== null && (
        <button type="button" onClick={() => void replace()} className="h-8 rounded-md px-2 text-xs hover:bg-neutral-100">
          {img ? "Replace" : "Add image"}
        </button>
      )}
      {img && slot !== null && (
        <>
          <IconButton label={panning ? "Done adjusting position" : "Adjust position"} active={panning} onClick={() => (panning ? s().setPanId(null) : (s().setSlotSel({ id: el.id, index: slot }), s().setPanId(el.id)))}>
            <Move size={16} />
          </IconButton>
          {panning && (
            <label className="inline-flex items-center gap-1 px-1 text-xs text-neutral-500">
              Zoom
              <input
                type="range"
                aria-label="Image zoom"
                min={100}
                max={500}
                value={Math.round(img.scale * 100)}
                onPointerDown={() => sliderGesture("begin")}
                onChange={(e) => setSlotZoom(el.id, slot, Number(e.target.value) / 100)}
                onKeyDown={(e) => e.stopPropagation()}
                className="w-24 accent-violet-600"
              />
            </label>
          )}
          <IconButton label="Detach image" onClick={() => detachSlot(el.id, slot)}>
            <Unlink size={16} />
          </IconButton>
          <IconButton label="Clear slot" onClick={() => clearSlot(el.id, slot)}>
            <ImageMinus size={16} />
          </IconButton>
        </>
      )}
      <Menu label="Grid options" trigger={<MoreHorizontal size={16} />} items={more} triggerClassName="text-neutral-700 hover:bg-neutral-100" />
      <Divider />
    </>
  );
}

// ---------------------------------------------------------------- charts

export function ChartToolbar({ el, open }: { el: ChartElement; open: boolean }) {
  const s = useEditor.getState;
  return (
    <>
      <button
        type="button"
        aria-pressed={open}
        onClick={() => s().setSidePanel(open ? null : "chart")}
        className={cx("inline-flex h-8 items-center gap-1 rounded-md px-2 text-xs", open ? "bg-violet-100 text-violet-800" : "hover:bg-neutral-100")}
      >
        <BarChart3 size={14} /> Edit chart
      </button>
      <IconButton label={el.legend ? "Hide legend" : "Show legend"} active={el.legend} onClick={() => s().updateElements([el.id], { legend: !el.legend })}>
        <PanelLeft size={16} />
      </IconButton>
      <Divider />
    </>
  );
}
