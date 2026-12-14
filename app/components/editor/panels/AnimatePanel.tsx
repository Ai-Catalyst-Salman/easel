"use client";

import { Fragment, useEffect, useRef, useState } from "react";
import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp, Loader2, Play } from "lucide-react";
import type { AnimationKindName, AnimationTriggerName, EditorElement, ElementAnimation, MotionDirectionName, Page, PageAnimationStyleName } from "@/lib/schema";
import { ANIMATION_SPEED_MAX, ANIMATION_SPEED_MIN } from "@/lib/schema";
import { useActivePage, useEditor } from "@/store/editor";
import {
  ANIMATIONS,
  DIRECTION_LABELS,
  PAGE_GENERAL_KINDS,
  PAGE_PRESETS,
  SPEED_PRESETS,
  TRIGGERS,
  animationInfo,
  elementMotion,
  makeAnimation,
  pageStyleAnimations,
  pageStyleLabel,
} from "@/lib/animation";
import { sliderGesture } from "../actions";
import { SliderField, cx } from "../ui";
import { playStagePage, previewLoop, stopStagePlayback } from "../animationPlayer";
import {
  applyPageStyle,
  applyStyleToAllPages,
  removeAllAnimations,
  removeElementAnimation,
  setElementAnimation,
  setPageTrigger,
  updateElementAnimation,
} from "../animationActions";

/**
 * Batch 4C Animate panel (parity spec §1-2). With a selection: tabs
 * Page | <element kind>; without: Page Animations. Tiles are switches in a
 * 3-column grid; the options inset opens below the applied tile's row.
 * Hovering a tile loops it on the canvas (no history); every click is one
 * undo step.
 */

const DIR_ICONS: Record<MotionDirectionName, React.ComponentType<{ size?: number }>> = { up: ArrowUp, down: ArrowDown, left: ArrowLeft, right: ArrowRight };

function kindLabel(els: EditorElement[]): string {
  const types = new Set(els.map((e) => e.type));
  if (types.size > 1) return "Elements";
  const t = els[0].type;
  return t === "text" ? "Text" : t === "shape" ? "Shape" : t === "image" ? "Image" : t === "frame" ? "Frame" : t === "chart" ? "Chart" : t === "table" ? "Table" : "Element";
}

export function AnimatePanel() {
  const page = useActivePage();
  const ids = useEditor((s) => s.selectedIds);
  const tabPref = useEditor((s) => s.animateTab);
  const selected = page.elements.filter((e) => ids.includes(e.id));
  const tab = selected.length ? tabPref : "page";
  useEffect(() => () => stopStagePlayback(), []);

  return (
    <div className="flex min-h-full flex-col gap-3">
      {selected.length > 0 && (
        <div role="tablist" aria-label="Animate" className="grid grid-cols-2 border-b border-neutral-200 text-sm">
          {(["page", "element"] as const).map((t) => (
            <button
              key={t}
              type="button"
              role="tab"
              aria-selected={tab === t}
              onClick={() => useEditor.getState().setAnimateTab(t)}
              className={cx("-mb-px border-b-2 py-2", tab === t ? "border-violet-600 font-medium text-violet-700" : "border-transparent text-neutral-600 hover:text-neutral-900")}
            >
              {t === "page" ? "Page" : kindLabel(selected)}
            </button>
          ))}
        </div>
      )}
      <PlayPageButton page={page} />
      {tab === "page" ? <PageAnimations page={page} /> : <ElementAnimations els={selected} />}
    </div>
  );
}

function PlayPageButton({ page }: { page: Page }) {
  const [playing, setPlaying] = useState(false);
  const any = page.elements.some((e) => e.animation && e.animation.kind !== "none" && e.animation.trigger !== "exit");
  return (
    <button
      type="button"
      disabled={!any || playing}
      onClick={() => {
        setPlaying(true);
        void playStagePage(page).finally(() => setPlaying(false));
      }}
      className="inline-flex h-9 items-center justify-center gap-2 rounded-md border border-neutral-300 text-sm font-medium text-neutral-800 hover:bg-neutral-50 disabled:cursor-not-allowed disabled:opacity-50"
    >
      {playing ? <Loader2 size={15} className="animate-spin" /> : <Play size={15} />}
      {playing ? "Playing…" : "Play page"}
    </button>
  );
}

// ---------------------------------------------------------------- tiles

interface TileDef {
  id: string;
  label: string;
  /** Animation used for the tile glyph and the canvas preview. */
  preview: ElementAnimation;
  text?: boolean;
}

/** 3-column tile rows with an inset after the row holding the applied tile. */
function TileRows({ items, active, inset, tile }: { items: TileDef[]; active: string | null; inset: React.ReactNode; tile: (t: TileDef) => React.ReactNode }) {
  const rows: TileDef[][] = [];
  for (let i = 0; i < items.length; i += 3) rows.push(items.slice(i, i + 3));
  return (
    <>
      {rows.map((row, r) => (
        <Fragment key={r}>
          <div className="grid grid-cols-3 gap-2">{row.map(tile)}</div>
          {active && row.some((t) => t.id === active) && inset}
        </Fragment>
      ))}
    </>
  );
}

const GLYPH_EL = { type: "shape" as const, width: 30, height: 30, rotation: 0, opacity: 1 };

function Tile({ def, on, onClick, onPreview }: { def: TileDef; on: boolean; onClick: () => void; onPreview: (on: boolean) => void }) {
  const glyph = useRef<HTMLSpanElement>(null);
  const loop = useRef<Animation | null>(null);
  const start = () => {
    onPreview(true);
    const n = glyph.current;
    if (!n || typeof n.animate !== "function") return;
    const m = elementMotion({ ...GLYPH_EL, type: def.text ? "text" : "shape", html: "Aa" }, def.preview, "enter");
    loop.current?.cancel();
    loop.current = n.animate(m.frames.map(({ offset, ...f }) => ({ ...f, ...(offset === undefined ? {} : { offset }) })) as Keyframe[], { duration: m.duration, easing: m.easing, iterations: Infinity, endDelay: 400 });
  };
  const stop = () => {
    onPreview(false);
    loop.current?.cancel();
    loop.current = null;
  };
  useEffect(() => () => loop.current?.cancel(), []);
  // Faint "ghost" at the pose the animation starts from: a static hint of the motion.
  const from = elementMotion({ ...GLYPH_EL, type: def.text ? "text" : "shape", html: "Aa" }, def.preview, "enter").frames[0];
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      aria-label={def.label}
      onClick={onClick}
      onMouseEnter={start}
      onMouseLeave={stop}
      onFocus={start}
      onBlur={stop}
      className="group flex flex-col items-center gap-1 text-xs text-neutral-700"
    >
      <span
        className={cx(
          "relative flex aspect-square w-full items-center justify-center overflow-hidden rounded-lg border",
          on ? "border-violet-600 bg-violet-950/90 ring-1 ring-violet-600" : "border-neutral-200 bg-white group-hover:border-neutral-400",
        )}
      >
        <span
          aria-hidden
          className={cx("absolute h-[30px] w-[30px] rounded-md", on ? "bg-violet-300/40" : "bg-violet-400/30")}
          style={{ transform: from.transform, clipPath: from.clipPath ? "none" : undefined }}
        />
        <span
          ref={glyph}
          className={cx(
            "flex h-[30px] w-[30px] items-center justify-center rounded-md text-[13px] font-semibold",
            def.text ? (on ? "text-white" : "text-violet-700") : on ? "bg-violet-300" : "bg-gradient-to-br from-violet-400 to-violet-600",
          )}
        >
          {def.text ? "Aa" : ""}
        </span>
      </span>
      {def.label}
    </button>
  );
}

function Segmented<T extends string>({ label, value, options, onChange }: { label: string; value: T; options: { id: T; label: string }[]; onChange: (v: T) => void }) {
  return (
    <div className="space-y-1">
      <div className="text-xs text-neutral-600">{label}</div>
      <div role="group" aria-label={label} className="flex flex-wrap gap-1.5">
        {options.map((o) => (
          <button
            key={o.id}
            type="button"
            aria-pressed={value === o.id}
            onClick={() => onChange(o.id)}
            className={cx("h-8 rounded-md border px-2.5 text-xs", value === o.id ? "border-violet-600 bg-violet-50 font-medium text-violet-700" : "border-neutral-300 bg-white hover:bg-neutral-100")}
          >
            {o.label}
          </button>
        ))}
      </div>
    </div>
  );
}

function Inset({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div role="group" aria-label={label} className="-mx-4 space-y-3 bg-neutral-50 px-4 py-3">
      {children}
    </div>
  );
}

function Footer({ children }: { children: React.ReactNode }) {
  return <div className="sticky bottom-0 -mx-4 mt-auto space-y-2 border-t border-neutral-200 bg-white px-4 pb-1 pt-3">{children}</div>;
}

// ---------------------------------------------------------------- element tab

function ElementAnimations({ els }: { els: EditorElement[] }) {
  const ids = els.map((e) => e.id);
  const anim = els.find((e) => e.animation && e.animation.kind !== "none")?.animation ?? null;
  const allText = els.every((e) => e.type === "text");
  const stopRef = useRef<(() => void) | null>(null);

  const preview = (a: ElementAnimation | null) => {
    stopRef.current?.();
    stopRef.current = a ? previewLoop(els, a) : null;
  };
  useEffect(() => () => stopRef.current?.(), []);

  const defs = (group: "text" | "general"): TileDef[] =>
    ANIMATIONS.filter((a) => a.group === group).map((a) => ({
      id: a.kind,
      label: a.label,
      text: a.group === "text",
      preview: makeAnimation(a.kind, anim ? { speed: anim.speed, direction: a.directions.includes(anim.direction) ? anim.direction : undefined } : {}),
    }));

  const tile = (d: TileDef) => (
    <Tile
      key={d.id}
      def={d}
      on={anim?.kind === d.id}
      onClick={() => {
        preview(null);
        setElementAnimation(ids, d.id as Exclude<AnimationKindName, "none">);
      }}
      onPreview={(on) => preview(on ? d.preview : null)}
    />
  );
  const inset = anim && <ElementOptions ids={ids} anim={anim} />;

  return (
    <>
      {allText && (
        <section aria-label="Text animations" className="space-y-2">
          <h3 className="text-xs font-semibold text-neutral-600">Text</h3>
          <TileRows items={defs("text")} active={anim?.kind ?? null} inset={inset} tile={tile} />
        </section>
      )}
      <section aria-label="General animations" className="space-y-2">
        <h3 className="text-xs font-semibold text-neutral-600">General</h3>
        <TileRows items={defs("general")} active={anim?.kind ?? null} inset={inset} tile={tile} />
      </section>
      <Footer>
        <button
          type="button"
          disabled={!anim}
          onClick={() => removeElementAnimation(ids)}
          className="h-9 w-full rounded-md bg-violet-600 text-sm font-semibold text-white hover:bg-violet-700 disabled:cursor-not-allowed disabled:opacity-40"
        >
          Remove animation
        </button>
      </Footer>
    </>
  );
}

function ElementOptions({ ids, anim }: { ids: string[]; anim: ElementAnimation }) {
  const dirs = animationInfo(anim.kind)?.directions ?? [];
  const preset = SPEED_PRESETS.find((p) => Math.abs(p.value - anim.speed) < 0.001)?.id ?? "custom";
  return (
    <Inset label={`${animationInfo(anim.kind)?.label ?? "Animation"} options`}>
      <Segmented label="Animate" value={anim.trigger} options={TRIGGERS} onChange={(trigger) => updateElementAnimation(ids, { trigger })} />
      <div className="space-y-2">
        <Segmented
          label="Speed"
          value={preset as string}
          options={SPEED_PRESETS.map((p) => ({ id: p.id as string, label: p.label }))}
          onChange={(id) => updateElementAnimation(ids, { speed: SPEED_PRESETS.find((p) => p.id === id)!.value })}
        />
        <SliderField
          label="Speed (seconds)"
          min={ANIMATION_SPEED_MIN}
          max={ANIMATION_SPEED_MAX}
          step={0.05}
          value={anim.speed}
          onGesture={sliderGesture}
          onChange={(v) => updateElementAnimation(ids, { speed: Math.round(v * 100) / 100 }, "speed")}
        />
      </div>
      {dirs.length > 0 && (
        <div className="space-y-1">
          <div className="text-xs text-neutral-600">Direction</div>
          <div role="group" aria-label="Direction" className="flex gap-1.5">
            {dirs.map((d) => {
              const Icon = DIR_ICONS[d];
              return (
                <button
                  key={d}
                  type="button"
                  aria-label={DIRECTION_LABELS[d]}
                  aria-pressed={anim.direction === d}
                  title={DIRECTION_LABELS[d]}
                  onClick={() => updateElementAnimation(ids, { direction: d })}
                  className={cx("flex h-8 w-8 items-center justify-center rounded-md border", anim.direction === d ? "border-violet-600 bg-violet-50 text-violet-700" : "border-neutral-300 bg-white hover:bg-neutral-100")}
                >
                  <Icon size={15} />
                </button>
              );
            })}
          </div>
        </div>
      )}
      <SliderField label="Delay (seconds)" min={0} max={5} step={0.1} value={anim.delay} onGesture={sliderGesture} onChange={(v) => updateElementAnimation(ids, { delay: Math.round(v * 10) / 10 }, "delay")} />
      <label className="flex items-center justify-between text-xs text-neutral-600">
        <span>Order</span>
        <input
          type="number"
          aria-label="Order"
          min={0}
          max={99}
          value={anim.order}
          onChange={(e) => {
            const v = Math.round(Number(e.target.value));
            if (Number.isFinite(v)) updateElementAnimation(ids, { order: Math.min(99, Math.max(0, v)) }, "order");
          }}
          onKeyDown={(e) => e.stopPropagation()}
          className="h-8 w-16 rounded-md border border-neutral-300 px-2 text-sm text-neutral-800 outline-none focus:border-violet-500"
        />
      </label>
      <SwitchRow label="Reverse exit animation" on={anim.reverseExit} onChange={(reverseExit) => updateElementAnimation(ids, { reverseExit })} />
    </Inset>
  );
}

function SwitchRow({ label, on, onChange }: { label: string; on: boolean; onChange: (v: boolean) => void }) {
  return (
    <div className="flex items-center justify-between text-xs text-neutral-600">
      <span>{label}</span>
      <button
        type="button"
        role="switch"
        aria-checked={on}
        aria-label={label}
        onClick={() => onChange(!on)}
        className={cx("relative h-5 w-9 rounded-full transition-colors", on ? "bg-violet-600" : "bg-neutral-300")}
      >
        <span className={cx("absolute top-0.5 h-4 w-4 rounded-full bg-white shadow transition-[left]", on ? "left-[18px]" : "left-0.5")} />
      </button>
    </div>
  );
}

// ---------------------------------------------------------------- page tab

function PageAnimations({ page }: { page: Page }) {
  const style = page.animation?.style ?? null;
  const trigger = page.animation?.trigger ?? "both";
  const stopRef = useRef<(() => void) | null>(null);

  const preview = (s: PageAnimationStyleName | null) => {
    stopRef.current?.();
    stopRef.current = null;
    if (!s) return;
    const anims = pageStyleAnimations(page, s, "both");
    const stops = page.elements.map((el) => previewLoop([el], anims.get(el.id)!));
    stopRef.current = () => stops.forEach((f) => f());
  };
  useEffect(() => () => stopRef.current?.(), []);

  const featured: TileDef[] = PAGE_PRESETS.map((p) => ({ id: p.id, label: p.label, preview: makeAnimation(p.pick({ type: "shape" } as EditorElement, 0).kind, { speed: p.speed }) }));
  const general: TileDef[] = PAGE_GENERAL_KINDS.map((k) => ({ id: k, label: pageStyleLabel(k), preview: makeAnimation(k) }));
  const tile = (d: TileDef) => (
    <Tile
      key={d.id}
      def={d}
      on={style === d.id}
      onClick={() => {
        preview(null);
        applyPageStyle(d.id as PageAnimationStyleName);
      }}
      onPreview={(on) => preview(on ? (d.id as PageAnimationStyleName) : null)}
    />
  );
  const inset = style && (
    <Inset label={`${pageStyleLabel(style)} options`}>
      <Segmented<AnimationTriggerName> label="Animate" value={trigger} options={TRIGGERS} onChange={setPageTrigger} />
    </Inset>
  );
  const hasAny = !!page.animation || page.elements.some((e) => e.animation);

  return (
    <>
      {!page.elements.length && <p className="text-xs text-neutral-500">Add elements to this page to animate them.</p>}
      <section aria-label="Featured page animations" className="space-y-2">
        <h3 className="text-xs font-semibold text-neutral-600">Featured</h3>
        <TileRows items={featured} active={style} inset={inset} tile={tile} />
      </section>
      <section aria-label="General page animations" className="space-y-2">
        <h3 className="text-xs font-semibold text-neutral-600">General</h3>
        <TileRows items={general} active={style} inset={inset} tile={tile} />
      </section>
      <Footer>
        <button
          type="button"
          disabled={!hasAny}
          onClick={removeAllAnimations}
          className="h-9 w-full rounded-md border border-neutral-300 text-sm font-medium hover:bg-neutral-50 disabled:cursor-not-allowed disabled:opacity-40"
        >
          Remove all animations
        </button>
        <button
          type="button"
          disabled={!style}
          onClick={applyStyleToAllPages}
          className="h-9 w-full rounded-md bg-violet-600 text-sm font-semibold text-white hover:bg-violet-700 disabled:cursor-not-allowed disabled:opacity-40"
        >
          Apply to all pages
        </button>
      </Footer>
    </>
  );
}
