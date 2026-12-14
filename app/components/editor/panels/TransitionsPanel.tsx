"use client";

import { Fragment, useEffect, useRef } from "react";
import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp } from "lucide-react";
import type { MotionDirectionName, PageTransition } from "@/lib/schema";
import { TRANSITION_MAX, TRANSITION_MIN } from "@/lib/schema";
import { useEditor } from "@/store/editor";
import { DIRECTION_LABELS, TRANSITIONS, makeTransition, transitionInfo, transitionMotion, type TransitionInfo } from "@/lib/animation";
import { sliderGesture } from "../actions";
import { ColorButton, SliderField, cx } from "../ui";
import { applyTransitionToAll, setTransitionKind, updateTransition } from "../animationActions";

/**
 * Batch 4C Transitions panel (parity spec §3), opened from the marker between
 * two page thumbnails. Edits the transition stored on the page before the
 * gap. Tiles are pressed buttons in a 3-column grid; the options inset
 * (Duration, Direction, Colour) opens after the applied tile's row.
 */

const DIRS: MotionDirectionName[] = ["left", "right", "up", "down"];

/** Static mid-transition pose for each tile glyph (the hover loop plays the real keyframes). */
const MID_POSE: Partial<Record<TransitionInfo["kind"], React.CSSProperties>> = {
  dissolve: { opacity: 0.5 },
  slide: { transform: "translateX(45%)" },
  "circle-wipe": { clipPath: "circle(32% at 50% 50%)" },
  "color-wipe": { clipPath: "inset(0% 0% 0% 55%)" },
  "line-wipe": { clipPath: "inset(0% 0% 0% 50%)" },
  flow: { opacity: 0.6, transform: "scale(0.8)" },
  stack: { transform: "translateX(40%)", boxShadow: "-4px 0 6px rgba(0,0,0,.25)" },
};
const DIR_ICONS: Record<MotionDirectionName, React.ComponentType<{ size?: number }>> = { up: ArrowUp, down: ArrowDown, left: ArrowLeft, right: ArrowRight };

export function TransitionsPanel() {
  const pages = useEditor((s) => s.doc.pages);
  const pageId = useEditor((s) => s.transitionPageId);
  const idx = pages.findIndex((p) => p.id === pageId);

  if (idx < 0 || idx >= pages.length - 1)
    return <p className="text-sm text-neutral-500">Transitions play between two pages. Add a page after this one, then pick the marker between their thumbnails.</p>;

  const page = pages[idx];
  const t = page.transition;
  const kind = t?.kind ?? "none";
  const rows: TransitionInfo[][] = [];
  for (let i = 0; i < TRANSITIONS.length; i += 3) rows.push(TRANSITIONS.slice(i, i + 3));

  return (
    <div className="flex min-h-full flex-col gap-3">
      <p className="text-xs text-neutral-500">
        Between page {idx + 1} and page {idx + 2}
      </p>
      <div role="group" aria-label="Transitions" className="space-y-2">
        {rows.map((row, r) => (
          <Fragment key={r}>
            <div className="grid grid-cols-3 gap-2">
              {row.map((info) => (
                <TransitionTile key={info.kind} info={info} on={kind === info.kind} onClick={() => setTransitionKind(page.id, info.kind)} />
              ))}
            </div>
            {t && row.some((x) => x.kind === kind) && <Options pageId={page.id} t={t} />}
          </Fragment>
        ))}
      </div>
      <div className="sticky bottom-0 -mx-4 mt-auto border-t border-neutral-200 bg-white px-4 pb-1 pt-3">
        <button type="button" onClick={() => applyTransitionToAll(page.id)} className="h-9 w-full rounded-md border border-neutral-300 text-sm font-medium hover:bg-neutral-50">
          Apply between all pages
        </button>
      </div>
    </div>
  );
}

function TransitionTile({ info, on, onClick }: { info: TransitionInfo; on: boolean; onClick: () => void }) {
  const front = useRef<HTMLSpanElement>(null);
  const loop = useRef<Animation | null>(null);
  const start = () => {
    const n = front.current;
    if (!n || info.kind === "none" || typeof n.animate !== "function") return;
    const m = transitionMotion(makeTransition(info.kind, { duration: 0.8 }));
    loop.current?.cancel();
    loop.current = n.animate(m.band ?? m.incoming, { duration: m.duration, easing: m.easing, iterations: Infinity, endDelay: 500, fill: "both" });
  };
  const stop = () => {
    loop.current?.cancel();
    loop.current = null;
  };
  useEffect(() => () => loop.current?.cancel(), []);
  return (
    <button
      type="button"
      aria-pressed={on}
      aria-label={info.label}
      onClick={onClick}
      onMouseEnter={start}
      onMouseLeave={stop}
      onFocus={start}
      onBlur={stop}
      className="group flex flex-col items-center gap-1 text-xs text-neutral-700"
    >
      <span
        className={cx(
          "relative flex aspect-square w-full items-center justify-center overflow-hidden rounded-lg border bg-white",
          on ? "border-violet-600 bg-violet-50 ring-1 ring-violet-600" : "border-neutral-200 group-hover:border-neutral-400",
        )}
      >
        {info.kind === "none" ? (
          <span aria-hidden className="h-px w-1/2 rotate-[-45deg] bg-violet-500" />
        ) : (
          <span aria-hidden className="relative h-1/2 w-2/3 overflow-hidden rounded bg-violet-200">
            <span ref={front} style={MID_POSE[info.kind]} className={cx("absolute inset-0 rounded", info.kind === "color-wipe" ? "bg-fuchsia-500" : "bg-violet-600")} />
          </span>
        )}
      </span>
      {info.label}
    </button>
  );
}

function Options({ pageId, t }: { pageId: string; t: PageTransition }) {
  const info = transitionInfo(t.kind);
  return (
    <div role="group" aria-label={`${info.label} options`} className="-mx-4 space-y-3 bg-neutral-50 px-4 py-3">
      <SliderField
        label="Duration (seconds)"
        min={TRANSITION_MIN}
        max={TRANSITION_MAX}
        step={0.1}
        value={t.duration}
        onGesture={sliderGesture}
        onChange={(v) => updateTransition(pageId, { duration: Math.round(v * 10) / 10 }, "duration")}
      />
      {info.directional && (
        <div className="space-y-1">
          <div className="text-xs text-neutral-600">Direction</div>
          <div role="group" aria-label="Direction" className="flex gap-1.5">
            {DIRS.map((d) => {
              const Icon = DIR_ICONS[d];
              return (
                <button
                  key={d}
                  type="button"
                  aria-label={DIRECTION_LABELS[d]}
                  title={DIRECTION_LABELS[d]}
                  aria-pressed={t.direction === d}
                  onClick={() => updateTransition(pageId, { direction: d })}
                  className={cx("flex h-8 w-8 items-center justify-center rounded-md border", t.direction === d ? "border-violet-600 bg-violet-50 text-violet-700" : "border-neutral-300 bg-white hover:bg-neutral-100")}
                >
                  <Icon size={15} />
                </button>
              );
            })}
          </div>
        </div>
      )}
      {info.colour && (
        <div className="flex items-center justify-between text-xs text-neutral-600">
          <span>Colour</span>
          <ColorButton label="Wipe colour" value={t.color} onChange={(v) => updateTransition(pageId, { color: v }, "color")} />
        </div>
      )}
    </div>
  );
}
