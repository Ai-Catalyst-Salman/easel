"use client";

import { ArrowLeft, SplitSquareHorizontal } from "lucide-react";
import { useActivePage, useEditor, withoutHistory } from "@/store/editor";
import type { EditorElement, ElementShadow, ShadowKindName } from "@/lib/schema";
import { SHADOW_CONTROLS, SHADOW_KINDS, SHADOW_LABELS, curvedLayer, makeShadow, shadowFilter } from "@/lib/shadow";
import { NO_SHADOW } from "@/lib/schema";
import { sliderGesture } from "../actions";
import { ColorButton, SliderField, cx } from "../ui";

/** Elements the Shadows panel edits: the current selection minus text (text keeps Effects → Shadow). */
export function useShadowTargets(): EditorElement[] {
  const page = useActivePage();
  const ids = useEditor((s) => s.selectedIds);
  return page.elements.filter((e) => ids.includes(e.id) && e.type !== "text");
}

const ids = (els: EditorElement[]) => els.map((e) => e.id);

export function setShadowKind(els: EditorElement[], kind: ShadowKindName) {
  if (!els.length) return;
  const keep = els[0].shadow?.color;
  useEditor.getState().updateElements(ids(els), { shadow: makeShadow(kind, keep && keep !== NO_SHADOW.color ? keep : undefined) });
}

function setParam(els: EditorElement[], key: keyof ElementShadow, value: number | string) {
  useEditor.getState().updateElements(ids(els), (e) => ({ shadow: { ...(e.shadow ?? NO_SHADOW), [key]: value } }), { coalesce: `shadow-${key}` });
}

/** Tile preview: a lilac rounded square wearing the effect's default shadow. */
function Preview({ kind }: { kind: ShadowKindName }) {
  const s = makeShadow(kind, kind === "glow" ? "#7c3aed" : "#4b5563");
  const curved = curvedLayer(s, 40, 40);
  return (
    <span className="relative block h-10 w-10">
      {curved && <span className="absolute rounded-[50%]" style={{ left: curved.left, top: curved.top, width: curved.width, height: curved.height, background: curved.background, filter: `blur(${curved.blur}px)` }} />}
      <span className="absolute inset-0 rounded-md bg-violet-200" style={{ filter: shadowFilter(s, 40, 40) }} />
    </span>
  );
}

export function ShadowPanel({ onBack, showHeader = true }: { onBack?: () => void; showHeader?: boolean }) {
  const targets = useShadowTargets();
  if (!targets.length) return <p className="text-sm text-neutral-500">Select an image, shape, graphic, drawing or frame to add a shadow.</p>;
  const shadow = targets[0].shadow ?? NO_SHADOW;
  const kind = shadow.kind;

  /** Hold to compare: hide the shadow without recording history, restore on release. */
  const compare = (phase: "down" | "up") => {
    const saved = compareMemo;
    if (phase === "down") {
      compareMemo = new Map(targets.map((e) => [e.id, e.shadow]));
      withoutHistory(() => useEditor.getState().updateElements(ids(targets), { shadow: { ...NO_SHADOW } }, { silent: true }));
    } else if (saved) {
      compareMemo = null;
      withoutHistory(() => useEditor.getState().updateElements([...saved.keys()], (e) => ({ shadow: saved.get(e.id) ?? e.shadow }), { silent: true }));
    }
  };

  const tile = (k: ShadowKindName) => {
    const label = SHADOW_KINDS.find((x) => x.kind === k)!.label;
    return (
      <button
        key={k}
        type="button"
        aria-pressed={kind === k}
        onClick={() => setShadowKind(targets, k)}
        className="group flex flex-col items-center gap-1 text-xs text-neutral-700"
      >
        <span className={cx("flex aspect-square w-full items-center justify-center rounded-lg border bg-white", kind === k ? "border-violet-600 ring-1 ring-violet-600" : "border-neutral-200 group-hover:border-neutral-400")}>
          <Preview kind={k} />
        </span>
        {label}
      </button>
    );
  };

  return (
    <div className="space-y-3">
      {showHeader && (
        <div className="flex items-center gap-2">
          {onBack && (
            <button type="button" aria-label="Go back" onClick={onBack} className="-ml-1 flex h-8 w-8 items-center justify-center rounded-md hover:bg-neutral-100">
              <ArrowLeft size={18} />
            </button>
          )}
          <h3 className="flex-1 text-sm font-semibold">Shadows</h3>
          <button
            type="button"
            aria-label="Compare (hold down)"
            title="Compare (hold down)"
            disabled={kind === "none"}
            onPointerDown={() => compare("down")}
            onPointerUp={() => compare("up")}
            onPointerLeave={() => compare("up")}
            onPointerCancel={() => compare("up")}
            className="flex h-8 w-8 items-center justify-center rounded-md hover:bg-neutral-100 disabled:opacity-40"
          >
            <SplitSquareHorizontal size={16} />
          </button>
        </div>
      )}
      <div role="group" aria-label="Shadow effects" className="space-y-3">
        <div className="grid grid-cols-3 gap-2">{tile("none")}</div>
        <div className="grid grid-cols-3 gap-2">{(["glow", "drop", "outline"] as const).map(tile)}</div>
        {(kind === "glow" || kind === "drop" || kind === "outline") && <Settings els={targets} shadow={shadow} />}
        <div className="grid grid-cols-3 gap-2">{tile("curved")}</div>
        {kind === "curved" && <Settings els={targets} shadow={shadow} />}
      </div>
    </div>
  );
}

let compareMemo: Map<string, ElementShadow | undefined> | null = null;

function Settings({ els, shadow }: { els: EditorElement[]; shadow: ElementShadow }) {
  return (
    <div className="space-y-3 rounded-lg bg-neutral-50 p-3" aria-label={`${shadow.kind} settings`} role="group">
      {SHADOW_CONTROLS[shadow.kind].map((c) =>
        c === "color" ? (
          <div key="color" className="flex items-center justify-between text-xs text-neutral-600">
            <span>Colour</span>
            <ColorButton label="Shadow colour" value={shadow.color} onChange={(v) => setParam(els, "color", v)} />
          </div>
        ) : (
          <SliderField key={c} label={SHADOW_LABELS[c]} min={0} max={100} value={shadow[c]} onGesture={sliderGesture} onChange={(v) => setParam(els, c, Math.round(v))} />
        ),
      )}
    </div>
  );
}
