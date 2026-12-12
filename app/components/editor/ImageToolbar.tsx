"use client";

import { useState } from "react";
import {
  AlignCenterHorizontal,
  AlignCenterVertical,
  AlignEndHorizontal,
  AlignEndVertical,
  AlignStartHorizontal,
  AlignStartVertical,
  ArrowDown,
  ArrowUp,
  BringToFront,
  Crop,
  FlipHorizontal2,
  FlipVertical2,
  ImageMinus,
  Move,
  RefreshCw,
  SendToBack,
  SlidersHorizontal,
} from "lucide-react";
import type { EditorElement, FrameElement, ImageElement } from "@/lib/schema";
import { useEditor } from "@/store/editor";
import { sliderGesture } from "./actions";
import { alignToPage, enterPan, exitPan, flip, pickAndReplace, removeFrameImage, setFrameZoom, startCrop, type AlignTarget } from "./imageActions";
import { ColorButton, Divider, IconButton, Popover, SliderField, cx } from "./ui";

/**
 * Image and frame contextual controls (parity spec batch 3 §1). Order follows
 * the captured toolbar: Edit · Replace · border colour · Stroke style ·
 * Corner rounding · Crop · Flip · Transparency · Position.
 */

type Update = (patch: Partial<EditorElement>, coalesce?: string) => void;

const BORDER_PATTERNS = [
  { id: "none", label: "No border" },
  { id: "solid", label: "Solid" },
  { id: "long-dash", label: "Long dashes" },
  { id: "short-dash", label: "Short dashes" },
  { id: "dots", label: "Dots" },
] as const;

function PatternGlyph({ id }: { id: (typeof BORDER_PATTERNS)[number]["id"] }) {
  if (id === "none")
    return (
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
        <circle cx="12" cy="12" r="9" />
        <path d="M6 18 18 6" />
      </svg>
    );
  const dash = id === "long-dash" ? "7 4" : id === "short-dash" ? "3.5 3.5" : id === "dots" ? "0 4.5" : undefined;
  return (
    <svg width="28" height="10" viewBox="0 0 28 10" aria-hidden>
      <line x1="2" y1="5" x2="26" y2="5" stroke="currentColor" strokeWidth="2.5" strokeDasharray={dash} strokeLinecap={id === "dots" ? "round" : "butt"} />
    </svg>
  );
}

function TextButton({ label, onClick, active, children }: { label: string; onClick: () => void; active?: boolean; children: React.ReactNode }) {
  return (
    <button
      type="button"
      aria-label={label}
      aria-pressed={active}
      onMouseDown={(e) => e.preventDefault()}
      onClick={onClick}
      className={cx("inline-flex h-8 items-center gap-1.5 rounded-md px-2 text-sm", active ? "bg-violet-100 text-violet-700" : "text-neutral-700 hover:bg-neutral-100")}
    >
      {children}
    </button>
  );
}

export function BorderControls({ el, update }: { el: ImageElement; update: Update }) {
  const current = el.borderWidth > 0 ? el.borderStyle : "none";
  return (
    <>
      <ColorButton label="Border colour" value={el.borderColor} onChange={(v) => update({ borderColor: v, borderWidth: el.borderWidth || 8 }, "border-color")} />
      <Popover
        label="Stroke style"
        active={el.borderWidth > 0}
        panelClassName="w-80"
        align="center"
        trigger={
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" aria-hidden>
            <path d="M4 6h16M4 12h16M4 18h16" />
          </svg>
        }
      >
        <div role="radiogroup" aria-label="Stroke pattern" className="mb-3 flex gap-2">
          {BORDER_PATTERNS.map((p) => (
            <button
              key={p.id}
              type="button"
              role="radio"
              aria-checked={current === p.id}
              aria-label={p.label}
              title={p.label}
              onClick={() =>
                p.id === "none" ? update({ borderWidth: 0 }) : update({ borderStyle: p.id, borderWidth: el.borderWidth || Math.max(4, Math.round(Math.min(el.width, el.height) * 0.02)) })
              }
              className={cx(
                "flex h-11 flex-1 items-center justify-center rounded-lg border text-neutral-800",
                current === p.id ? "border-violet-500 ring-1 ring-violet-500" : "border-neutral-300 hover:bg-neutral-50",
              )}
            >
              <PatternGlyph id={p.id} />
            </button>
          ))}
        </div>
        <SliderField label="Stroke weight" min={0} max={100} value={el.borderWidth} onGesture={sliderGesture} onChange={(v) => update({ borderWidth: v }, "border-width")} />
      </Popover>
    </>
  );
}

export function CornerControl({ el, update }: { el: ImageElement; update: Update }) {
  const maxR = Math.max(1, Math.min(el.width, el.height) / 2);
  const radius = el.cornerRadius;
  return (
    <Popover
      label="Corner rounding"
      active={radius > 0}
      align="center"
      trigger={
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" aria-hidden>
          <path d="M5 20V12a7 7 0 0 1 7-7h8" />
        </svg>
      }
    >
      <SliderField
        label="Corner rounding"
        min={0}
        max={100}
        value={Math.round(Math.min(100, (radius / maxR) * 100))}
        onGesture={sliderGesture}
        onChange={(v) => update({ cornerRadius: Math.round((v / 100) * maxR * 10) / 10 } as Partial<EditorElement>, "radius")}
      />
    </Popover>
  );
}

export function FlipMenu() {
  return (
    <Popover label="Flip" align="center" panelClassName="w-48 p-1.5" trigger={<span className="text-sm">Flip</span>}>
      <div role="menu" aria-label="Flip" className="flex flex-col">
        <button type="button" role="menuitem" onClick={() => flip("x")} className="flex items-center gap-2 rounded-md px-2 py-2 text-left text-sm hover:bg-neutral-100">
          <FlipHorizontal2 size={16} /> Flip horizontal
        </button>
        <button type="button" role="menuitem" onClick={() => flip("y")} className="flex items-center gap-2 rounded-md px-2 py-2 text-left text-sm hover:bg-neutral-100">
          <FlipVertical2 size={16} /> Flip vertical
        </button>
      </div>
    </Popover>
  );
}

export function TransparencyControl({ el, update }: { el: EditorElement; update: Update }) {
  return (
    <Popover
      label="Transparency"
      align="center"
      active={el.opacity < 1}
      trigger={
        <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden>
          {[0, 1, 2, 3].map((r) => [0, 1, 2, 3].map((c) => ((r + c) % 2 ? null : <rect key={`${r}${c}`} x={3 + c * 4.5} y={3 + r * 4.5} width="4.5" height="4.5" fill="currentColor" />)))}
        </svg>
      }
    >
      <SliderField label="Transparency" min={0} max={100} value={Math.round(el.opacity * 100)} onGesture={sliderGesture} onChange={(v) => update({ opacity: v / 100 }, "opacity")} />
    </Popover>
  );
}

const ALIGNS: { id: AlignTarget; label: string; Icon: React.ComponentType<{ size?: number }> }[] = [
  { id: "left", label: "Align left", Icon: AlignStartVertical },
  { id: "center", label: "Align centre", Icon: AlignCenterVertical },
  { id: "right", label: "Align right", Icon: AlignEndVertical },
  { id: "top", label: "Align top", Icon: AlignStartHorizontal },
  { id: "middle", label: "Align middle", Icon: AlignCenterHorizontal },
  { id: "bottom", label: "Align bottom", Icon: AlignEndHorizontal },
];

export function PositionControl() {
  const s = useEditor.getState;
  return (
    <Popover label="Position" align="center" panelClassName="w-72" trigger={<span className="text-sm">Position</span>}>
      <p className="mb-1.5 text-xs font-semibold text-neutral-700">Layer</p>
      <div className="mb-3 grid grid-cols-2 gap-1.5">
        {(
          [
            ["forward", "Forward", ArrowUp],
            ["backward", "Backward", ArrowDown],
            ["front", "To front", BringToFront],
            ["back", "To back", SendToBack],
          ] as const
        ).map(([dir, label, Icon]) => (
          <button key={dir} type="button" onClick={() => s().reorderSelected(dir)} className="flex items-center gap-2 rounded-md border border-neutral-200 px-2 py-1.5 text-sm hover:bg-neutral-50">
            <Icon size={15} /> {label}
          </button>
        ))}
      </div>
      <p className="mb-1.5 text-xs font-semibold text-neutral-700">Align to page</p>
      <div className="grid grid-cols-3 gap-1.5">
        {ALIGNS.map(({ id, label, Icon }) => (
          <button key={id} type="button" aria-label={label} title={label} onClick={() => alignToPage(id)} className="flex h-9 items-center justify-center rounded-md border border-neutral-200 hover:bg-neutral-50">
            <Icon size={16} />
          </button>
        ))}
      </div>
    </Popover>
  );
}

export function FitControl({ el, update }: { el: ImageElement; update: Update }) {
  const opts = [
    { id: "cover", label: "Fill" },
    { id: "contain", label: "Fit" },
    { id: "fill", label: "Stretch" },
  ] as const;
  return (
    <Popover label="Image fit" align="center" panelClassName="w-56" trigger={<span className="text-sm">Fit</span>}>
      <div role="radiogroup" aria-label="Object fit" className="flex gap-1.5">
        {opts.map((o) => (
          <button
            key={o.id}
            type="button"
            role="radio"
            aria-checked={el.fit === o.id}
            onClick={() => update({ fit: o.id, crop: { x: 0, y: 0, width: 1, height: 1 } } as Partial<EditorElement>)}
            className={cx("flex-1 rounded-md border px-2 py-1.5 text-sm", el.fit === o.id ? "border-violet-500 bg-violet-50 text-violet-700" : "border-neutral-300 hover:bg-neutral-50")}
          >
            {o.label}
          </button>
        ))}
      </div>
      <p className="mt-2 text-xs text-neutral-500">Changing the fit resets any crop.</p>
    </Popover>
  );
}

function ReplaceButton({ id, label = "Replace" }: { id: string; label?: string }) {
  const [error, setError] = useState<string | null>(null);
  return (
    <>
      <TextButton label={label} onClick={() => void pickAndReplace(id).then(setError)}>
        <RefreshCw size={14} /> {label}
      </TextButton>
      {error && (
        <span role="alert" className="px-1 text-xs text-red-600">
          {error}
        </span>
      )}
    </>
  );
}

export function ImageToolbar({ el, update, editOpen }: { el: ImageElement; update: Update; editOpen: boolean }) {
  const s = useEditor.getState;
  return (
    <>
      <TextButton label={editOpen ? "Edit panel open" : "Edit"} active={editOpen} onClick={() => s().setSidePanel(editOpen ? null : "image")}>
        <SlidersHorizontal size={14} /> Edit
      </TextButton>
      <ReplaceButton id={el.id} />
      <Divider />
      <BorderControls el={el} update={update} />
      <CornerControl el={el} update={update} />
      <IconButton label="Crop" disabled={el.locked} onClick={() => void startCrop(el.id)}>
        <Crop size={16} />
      </IconButton>
      <FlipMenu />
      <FitControl el={el} update={update} />
      <Divider />
      <TransparencyControl el={el} update={update} />
      <PositionControl />
      <Divider />
    </>
  );
}

export function FrameToolbar({ el, update, editOpen }: { el: FrameElement; update: Update; editOpen: boolean }) {
  const s = useEditor.getState;
  const panning = useEditor((st) => st.panId === el.id);
  const device = el.mask === "polaroid" || el.mask === "laptop" || el.mask === "phone";
  return (
    <>
      {el.image && (
        <TextButton label={editOpen ? "Edit panel open" : "Edit"} active={editOpen} onClick={() => s().setSidePanel(editOpen ? null : "image")}>
          <SlidersHorizontal size={14} /> Edit
        </TextButton>
      )}
      <ReplaceButton id={el.id} label={el.image ? "Replace" : "Add image"} />
      {el.image && (
        <>
          <TextButton label={panning ? "Done adjusting position" : "Adjust position"} active={panning} onClick={() => (panning ? exitPan() : enterPan(el.id))}>
            <Move size={14} /> {panning ? "Done" : "Position image"}
          </TextButton>
          {panning && (
            <label className="inline-flex items-center gap-1 px-1 text-xs text-neutral-500">
              Zoom
              <input
                type="range"
                aria-label="Image zoom"
                min={100}
                max={500}
                value={Math.round(el.image.scale * 100)}
                onPointerDown={() => sliderGesture("begin")}
                onChange={(e) => setFrameZoom(el.id, Number(e.target.value) / 100)}
                onKeyDown={(e) => e.stopPropagation()}
                className="w-24 accent-violet-600"
              />
            </label>
          )}
          <FlipMenu />
          <IconButton label="Remove image from frame" onClick={() => removeFrameImage(el.id)}>
            <ImageMinus size={16} />
          </IconButton>
        </>
      )}
      <Divider />
      {device ? (
        <ColorButton label={el.mask === "polaroid" ? "Paper colour" : "Device colour"} value={el.chrome} onChange={(v) => update({ chrome: v } as Partial<EditorElement>, "chrome")} />
      ) : (
        !el.image && <ColorButton label="Placeholder colour" value={el.placeholder} onChange={(v) => update({ placeholder: v } as Partial<EditorElement>, "placeholder")} />
      )}
      <TransparencyControl el={el} update={update} />
      <PositionControl />
      <Divider />
    </>
  );
}
