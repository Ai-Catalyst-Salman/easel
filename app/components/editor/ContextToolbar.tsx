"use client";

import {
  AlignCenter,
  AlignJustify,
  AlignLeft,
  AlignRight,
  ArrowDown,
  ArrowUp,
  Bold,
  BringToFront,
  Copy,
  Italic,
  List,
  ListOrdered,
  Lock,
  CaseUpper,
  Strikethrough,
  Sparkles,
  ChevronDown,
  MoveVertical,
  SendToBack,
  Trash2,
  Underline,
  Unlock,
} from "lucide-react";
import { useActivePage, useEditor } from "@/store/editor";
import type { EditorElement, ShapeElement, TextElement } from "@/lib/schema";
import { displayName, hasBold, hasItalic, nearestWeight } from "@/lib/fonts";
import { isLineLike } from "@/lib/shapes";
import { applyList, sliderGesture } from "./actions";
import { ColorButton as ColorSwatch, Divider, IconButton, Popover, SliderField, cx } from "./ui";
import { FrameToolbar, ImageToolbar, PositionControl, TransparencyControl } from "./ImageToolbar";
import { ChartToolbar, GridToolbar, TableToolbar } from "./DataToolbars";
import { AnimateButton, CommentButton, CopyStyleButton, ShadowsButton } from "./ProButtons";

function NumberField({ label, short, value, min, max, step = 1, onChange, suffix }: { label: string; short?: string; value: number; min: number; max: number; step?: number; onChange: (v: number) => void; suffix?: string }) {
  return (
    <label className="inline-flex items-center gap-1 text-xs text-neutral-500" title={label}>
      {short ? <span aria-hidden>{short}</span> : <span className="sr-only">{label}</span>}
      <input
        type="number"
        aria-label={label}
        value={Math.round(value * 10) / 10}
        min={min}
        max={max}
        step={step}
        onChange={(e) => {
          const v = Number(e.target.value);
          if (Number.isFinite(v)) onChange(Math.min(max, Math.max(min, v)));
        }}
        onKeyDown={(e) => e.stopPropagation()}
        className="h-8 w-16 rounded-md border border-neutral-300 px-1.5 text-sm text-neutral-800 outline-none focus:border-violet-500"
      />
      {suffix}
    </label>
  );
}

export function ContextToolbar() {
  const page = useActivePage();
  const selectedIds = useEditor((s) => s.selectedIds);
  const editingId = useEditor((s) => s.editingId);
  const selected = page.elements.filter((e) => selectedIds.includes(e.id));
  const s = useEditor.getState;
  const ids = selected.map((e) => e.id);
  const update = (patch: Partial<EditorElement>, coalesce?: string) => s().updateElements(ids, patch, { coalesce });
  const sidePanel = useEditor((st) => st.sidePanel);
  const cropping = useEditor((st) => st.crop !== null);

  if (!selected.length) {
    return (
      <Shell>
        <span className="px-2 text-xs text-neutral-500">Page</span>
        <ColorSwatch label="Page background" value={page.background} onChange={(v) => s().updatePage(page.id, { background: v }, { coalesce: "bg" })} />
        <AnimateButton />
        <span className="px-2 text-xs text-neutral-400">Select an element to edit it</span>
      </Shell>
    );
  }

  const first = selected[0];
  const allType = selected.every((e) => e.type === first.type) ? first.type : null;
  const locked = selected.every((e) => e.locked);
  const editing = editingId !== null;

  // Batch 4B: tables, photo grids and charts get their own toolbars.
  if (selected.length === 1 && (first.type === "table" || first.type === "grid" || first.type === "chart")) {
    return (
      <Shell>
        {first.type === "table" && <TableToolbar el={first} update={update} />}
        {first.type === "grid" && <GridToolbar el={first} update={update} />}
        {first.type === "chart" && <ChartToolbar el={first} open={sidePanel === "chart"} />}
        <TransparencyControl el={first} update={update} />
        <PositionControl />
        <ShadowsButton />
        <CopyStyleButton />
        <AnimateButton />
        <IconButton label={locked ? "Unlock" : "Lock"} active={locked} onClick={() => update({ locked: !locked })}>
          {locked ? <Lock size={16} /> : <Unlock size={16} />}
        </IconButton>
        <IconButton label="Duplicate (Ctrl+D)" onClick={() => s().duplicateSelected()}><Copy size={16} /></IconButton>
        <IconButton label="Delete (Del)" onClick={() => s().deleteSelected()}><Trash2 size={16} /></IconButton>
        <CommentButton />
      </Shell>
    );
  }

  // Batch 3: images and frames get the captured image toolbar (Transparency and Position live in popovers).
  if (selected.length === 1 && (first.type === "image" || first.type === "frame")) {
    if (cropping) return null; // crop mode hides the floating toolbar (parity §3)
    return (
      <Shell>
        {first.type === "image" ? (
          <ImageToolbar el={first} update={update} editOpen={sidePanel === "image"} />
        ) : (
          <FrameToolbar el={first} update={update} editOpen={sidePanel === "image"} />
        )}
        {first.type === "frame" && <ShadowsButton />}
        <CopyStyleButton />
        <AnimateButton />
        <IconButton label={first.lockAspect ? "Aspect ratio locked" : "Aspect ratio free"} active={first.lockAspect} onClick={() => update({ lockAspect: !first.lockAspect })}>
          <span className="text-xs">1:1</span>
        </IconButton>
        <IconButton label={locked ? "Unlock" : "Lock"} active={locked} onClick={() => update({ locked: !locked })}>
          {locked ? <Lock size={16} /> : <Unlock size={16} />}
        </IconButton>
        <IconButton label="Duplicate (Ctrl+D)" onClick={() => s().duplicateSelected()}><Copy size={16} /></IconButton>
        <IconButton label="Delete (Del)" onClick={() => s().deleteSelected()}><Trash2 size={16} /></IconButton>
        <CommentButton />
      </Shell>
    );
  }

  return (
    <Shell>
      {allType === "text" && <TextControls el={first as TextElement} editing={editing} update={update} effectsOpen={sidePanel === "effects"} fontOpen={sidePanel === "font"} />}

      {allType === "shape" && first.type === "shape" && <ShapeControls el={first} update={update} />}

      {allType === "svg" && first.type === "svg" && (
        <>
          {first.recolor && <ColorSwatch label="Graphic colour" value={first.color} onChange={(v) => update({ color: v }, "color")} />}
          <NumberField label="Line weight" short="Weight" value={first.strokeWidth} min={0} max={16} step={0.5} onChange={(v) => update({ strokeWidth: v }, "sw")} />
          <Divider />
        </>
      )}

      {allType === "path" && first.type === "path" && (
        <>
          <ColorSwatch label="Stroke colour" value={first.stroke} onChange={(v) => update({ stroke: v }, "stroke")} />
          <NumberField label="Stroke width" short="Weight" value={first.strokeWidth} min={0.5} max={400} onChange={(v) => update({ strokeWidth: v }, "sw")} />
          <Divider />
        </>
      )}


      {allType !== "text" && !selected.some((e) => e.type === "text") && <ShadowsButton />}
      {selected.length === 1 && <CopyStyleButton />}
      <AnimateButton />
      {allType !== "text" && (
        <IconButton label={first.lockAspect ? "Aspect ratio locked" : "Aspect ratio free"} active={first.lockAspect} onClick={() => update({ lockAspect: !first.lockAspect })}>
          <span className="text-xs">1:1</span>
        </IconButton>
      )}

      <label className="inline-flex items-center gap-1 px-1 text-xs text-neutral-500" title="Transparency">
        <span>Opacity</span>
        <input
          type="range"
          aria-label="Opacity"
          min={0}
          max={100}
          value={Math.round(first.opacity * 100)}
          onPointerDown={() => sliderGesture("begin")}
          onChange={(e) => update({ opacity: Number(e.target.value) / 100 }, "opacity")}
          onKeyDown={(e) => e.stopPropagation()}
          className="w-20 accent-violet-600"
        />
      </label>
      <Divider />
      <IconButton label="Bring forward (Ctrl+])" onClick={() => s().reorderSelected("forward")}><ArrowUp size={16} /></IconButton>
      <IconButton label="Send backward (Ctrl+[)" onClick={() => s().reorderSelected("backward")}><ArrowDown size={16} /></IconButton>
      <IconButton label="Bring to front" onClick={() => s().reorderSelected("front")}><BringToFront size={16} /></IconButton>
      <IconButton label="Send to back" onClick={() => s().reorderSelected("back")}><SendToBack size={16} /></IconButton>
      <Divider />
      <IconButton label={locked ? "Unlock" : "Lock"} active={locked} onClick={() => update({ locked: !locked })}>
        {locked ? <Lock size={16} /> : <Unlock size={16} />}
      </IconButton>
      <IconButton label="Duplicate (Ctrl+D)" onClick={() => s().duplicateSelected()}><Copy size={16} /></IconButton>
      <IconButton label="Delete (Del)" onClick={() => s().deleteSelected()}><Trash2 size={16} /></IconButton>
      {selected.length === 1 && <CommentButton />}
    </Shell>
  );
}

function Shell({ children }: { children: React.ReactNode }) {
  const rulers = useEditor((st) => st.view.rulers);
  return (
    <div className={cx("pointer-events-none absolute inset-x-0 z-30 flex justify-center px-4", rulers ? "top-8" : "top-3")}>
      <div role="toolbar" aria-label="Selection toolbar" className="pointer-events-auto flex max-w-full flex-wrap items-center gap-0.5 rounded-xl border border-neutral-200 bg-white px-2 py-1 shadow-lg">
        {children}
      </div>
    </div>
  );
}

const ALIGN_CYCLE = [
  { v: "left", Icon: AlignLeft },
  { v: "center", Icon: AlignCenter },
  { v: "right", Icon: AlignRight },
  { v: "justify", Icon: AlignJustify },
] as const;

function TextControls({
  el,
  editing,
  update,
  effectsOpen,
  fontOpen,
}: {
  el: TextElement;
  editing: boolean;
  update: (p: Partial<EditorElement>, c?: string) => void;
  effectsOpen: boolean;
  fontOpen: boolean;
}) {
  // While editing, B/I/U/S apply to the selected characters; otherwise to the whole element.
  const inline = (cmd: "bold" | "italic" | "underline" | "strikeThrough") => {
    document.execCommand(cmd);
  };
  const canBold = hasBold(el.fontFamily);
  const canItalic = hasItalic(el.fontFamily);
  const name = displayName(el.fontFamily);
  const alignIdx = ALIGN_CYCLE.findIndex((a) => a.v === el.align);
  const AlignIcon = ALIGN_CYCLE[Math.max(0, alignIdx)].Icon;
  const nextAlign = ALIGN_CYCLE[(alignIdx + 1) % ALIGN_CYCLE.length].v;
  const sidePanel = (p: "font" | "effects") => {
    const st = useEditor.getState();
    st.setSidePanel(st.sidePanel === p ? null : p);
  };
  return (
    <>
      <button
        type="button"
        aria-label={`Toggle font selector, current font: ${name}`}
        aria-pressed={fontOpen}
        title="Font"
        onMouseDown={(e) => e.preventDefault()}
        onClick={() => sidePanel("font")}
        className={cx(
          "flex h-8 w-36 items-center justify-between gap-1 rounded-md border px-2 text-sm",
          fontOpen ? "border-violet-500 bg-violet-50" : "border-neutral-300 hover:bg-neutral-50",
        )}
      >
        <span className="truncate" style={{ fontFamily: el.fontFamily }}>
          {name}
        </span>
        <ChevronDown size={14} className="shrink-0 text-neutral-500" />
      </button>
      <NumberField label="Font size" value={el.fontSize} min={4} max={1000} onChange={(v) => update({ fontSize: v }, "fontSize")} />
      <ColorSwatch label="Text colour" value={el.color} onChange={(v) => update({ color: v }, "color")} />
      <Divider />
      <IconButton
        keepFocus
        label="Bold"
        disabled={!canBold && el.fontWeight < 600}
        active={!editing && el.fontWeight >= 600}
        onClick={() => (editing ? inline("bold") : update({ fontWeight: el.fontWeight >= 600 ? nearestWeight(el.fontFamily, 400) : nearestWeight(el.fontFamily, 700) }))}
      >
        <Bold size={16} />
      </IconButton>
      <IconButton keepFocus label="Italic" disabled={!canItalic && !el.italic} active={!editing && el.italic} onClick={() => (editing ? inline("italic") : update({ italic: !el.italic }))}>
        <Italic size={16} />
      </IconButton>
      <IconButton keepFocus label="Underline" active={!editing && el.underline} onClick={() => (editing ? inline("underline") : update({ underline: !el.underline }))}>
        <Underline size={16} />
      </IconButton>
      <IconButton keepFocus label="Strikethrough" active={!editing && el.strike} onClick={() => (editing ? inline("strikeThrough") : update({ strike: !el.strike }))}>
        <Strikethrough size={16} />
      </IconButton>
      <IconButton keepFocus label="Uppercase" active={el.uppercase} onClick={() => update({ uppercase: !el.uppercase })}>
        <CaseUpper size={16} />
      </IconButton>
      <Divider />
      <IconButton keepFocus label={`Alignment: ${el.align}`} onClick={() => update({ align: nextAlign })}>
        <AlignIcon size={16} />
      </IconButton>
      <IconButton keepFocus label="Bulleted list" disabled={editing} active={el.listType === "bullet"} onClick={() => applyList(el.listType === "bullet" ? "none" : "bullet")}>
        <List size={16} />
      </IconButton>
      <IconButton keepFocus label="Numbered list" disabled={editing} active={el.listType === "number"} onClick={() => applyList(el.listType === "number" ? "none" : "number")}>
        <ListOrdered size={16} />
      </IconButton>
      <Popover label="Spacing" trigger={<MoveVertical size={16} />}>
        <div className="space-y-3">
          <SliderField
            label="Letter spacing"
            min={-20}
            max={200}
            value={el.letterSpacing}
            onGesture={sliderGesture}
            onChange={(v) => update({ letterSpacing: v }, "letterSpacing")}
          />
          <SliderField
            label="Line spacing"
            min={0.5}
            max={2.5}
            step={0.05}
            value={el.lineHeight}
            onGesture={sliderGesture}
            onChange={(v) => update({ lineHeight: v }, "lineHeight")}
          />
        </div>
      </Popover>
      <Divider />
      <button
        type="button"
        aria-label="Effects"
        aria-pressed={effectsOpen}
        onMouseDown={(e) => e.preventDefault()}
        onClick={() => sidePanel("effects")}
        className={cx("inline-flex h-8 items-center gap-1 rounded-md px-2 text-sm", effectsOpen ? "bg-violet-100 text-violet-700" : "text-neutral-700 hover:bg-neutral-100")}
      >
        <Sparkles size={15} /> Effects
      </button>
      <Divider />
    </>
  );
}

function ShapeControls({ el, update }: { el: ShapeElement; update: (p: Partial<EditorElement>, c?: string) => void }) {
  const line = isLineLike(el.shape);
  const fillType = el.gradient?.type ?? "solid";
  const stops = el.gradient?.stops ?? [
    { offset: 0, color: el.fill === "transparent" ? "#7c3aed" : el.fill },
    { offset: 1, color: "#ec4899" },
  ];
  const setGradient = (patch: Partial<NonNullable<ShapeElement["gradient"]>>, coalesce?: string) =>
    update({ gradient: { type: "linear", angle: 90, stops, ...el.gradient, ...patch } }, coalesce);
  return (
    <>
      {!line && (
        <>
          <select
            aria-label="Fill type"
            value={fillType}
            onChange={(e) => {
              const v = e.target.value;
              if (v === "solid") update({ gradient: undefined, fill: stops[0].color });
              else setGradient({ type: v as "linear" | "radial" });
            }}
            className="h-8 rounded-md border border-neutral-300 px-1 text-xs"
          >
            <option value="solid">Solid</option>
            <option value="linear">Linear</option>
            <option value="radial">Radial</option>
          </select>
          {fillType === "solid" ? (
            <ColorSwatch label="Fill colour" value={el.fill} onChange={(v) => update({ fill: v }, "fill")} />
          ) : (
            <>
              <ColorSwatch label="Gradient start colour" value={stops[0].color} onChange={(v) => setGradient({ stops: [{ ...stops[0], color: v }, ...stops.slice(1)] }, "g0")} />
              <ColorSwatch
                label="Gradient end colour"
                value={stops[stops.length - 1].color}
                onChange={(v) => setGradient({ stops: [...stops.slice(0, -1), { ...stops[stops.length - 1], color: v }] }, "g1")}
              />
              {fillType === "linear" && (
                <NumberField label="Gradient angle" short="∠" value={el.gradient!.angle} min={0} max={360} onChange={(v) => setGradient({ angle: v }, "gangle")} />
              )}
            </>
          )}
          <Divider />
        </>
      )}
      <ColorSwatch label={line ? "Line colour" : "Border colour"} value={el.stroke} onChange={(v) => update({ stroke: v, strokeWidth: el.strokeWidth || 4 }, "stroke")} />
      <NumberField label={line ? "Line weight" : "Border weight"} short="W" value={el.strokeWidth} min={0} max={200} onChange={(v) => update({ strokeWidth: v }, "sw")} />
      <select
        aria-label="Border style"
        value={el.strokeDash}
        onChange={(e) => update({ strokeDash: e.target.value as ShapeElement["strokeDash"], strokeWidth: el.strokeWidth || 4 })}
        className="h-8 rounded-md border border-neutral-300 px-1 text-xs"
      >
        <option value="solid">Solid</option>
        <option value="dashed">Dashed</option>
        <option value="dotted">Dotted</option>
      </select>
      {(el.shape === "rect" || el.shape === "speechBubble") && (
        <NumberField label="Corner radius" short="Radius" value={el.cornerRadius} min={0} max={2000} onChange={(v) => update({ cornerRadius: v }, "radius")} />
      )}
      {el.shape === "polygon" && <NumberField label="Sides" short="Sides" value={el.sides} min={3} max={12} onChange={(v) => update({ sides: Math.round(v) }, "sides")} />}
      {el.shape === "star" && (
        <>
          <NumberField label="Points" short="Points" value={el.points} min={3} max={24} onChange={(v) => update({ points: Math.round(v) }, "points")} />
          <NumberField label="Inner radius" short="Inner" value={Math.round(el.innerRatio * 100)} min={10} max={95} onChange={(v) => update({ innerRatio: v / 100 }, "inner")} suffix="%" />
        </>
      )}
      {(el.shape === "line" || el.shape === "arrow") && (
        <>
          {(["startCap", "endCap"] as const).map((k) => (
            <select
              key={k}
              aria-label={k === "startCap" ? "Line start" : "Line end"}
              value={el.shape === "arrow" && k === "endCap" ? "arrow" : el[k]}
              onChange={(e) => update({ shape: "line", [k]: e.target.value, ...(el.shape === "arrow" && k === "startCap" ? { endCap: "arrow" } : {}) } as Partial<ShapeElement>)}
              className="h-8 rounded-md border border-neutral-300 px-1 text-xs"
            >
              {["none", "arrow", "circle", "square", "diamond"].map((c) => (
                <option key={c} value={c}>
                  {(k === "startCap" ? "Start: " : "End: ") + c}
                </option>
              ))}
            </select>
          ))}
        </>
      )}
      <Divider />
    </>
  );
}
