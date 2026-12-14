"use client";

import type { EditorElement, ElementAnimation, Page } from "@/lib/schema";
import { buildTimeline, elementMotion, type MotionFrame } from "@/lib/animation";

/**
 * Batch 4C runtime: plays lib/animation keyframes with the Web Animations
 * API. Nothing is written to inline styles or stylesheets: enter animations
 * use fill "backwards" (held at the first frame during their delay, then
 * released to the element's own style), so a finished or cancelled animation
 * leaves the element exactly in its resting state.
 */

export type NodeFinder = (id: string) => HTMLElement | null;

export function prefersReducedMotion(): boolean {
  return typeof window !== "undefined" && !!window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
}

const toKeyframes = (frames: MotionFrame[]): Keyframe[] =>
  frames.map(({ offset, ...f }) => ({ ...f, ...(offset === undefined ? {} : { offset }) }) as Keyframe);

/** Find element wrappers rendered by PageView with `animTargets`. */
export const layerFinder =
  (root: HTMLElement | null): NodeFinder =>
  (id) =>
    root?.querySelector<HTMLElement>(`[data-anim-id="${CSS.escape(id)}"]`) ?? null;

/** Find element wrappers on the editor stage. */
export const stageFinder: NodeFinder = (id) => document.querySelector<HTMLElement>(`main [data-element-id="${CSS.escape(id)}"]`);

/**
 * Start every element animation of a phase. `offsetMs` delays the whole
 * phase (enter animations wait for the page transition).
 */
export function playPhase(page: Page, phase: "enter" | "exit", find: NodeFinder, offsetMs = 0): Animation[] {
  const out: Animation[] = [];
  for (const item of buildTimeline(page, phase)) {
    const node = find(item.el.id);
    if (!node || typeof node.animate !== "function") continue;
    const m = elementMotion(item.el as EditorElement & { html?: string }, item.anim, phase);
    out.push(
      node.animate(toKeyframes(m.frames), {
        duration: m.duration,
        delay: offsetMs + item.start * 1000,
        easing: m.easing,
        fill: phase === "enter" ? "backwards" : "forwards",
      }),
    );
  }
  return out;
}

/** Resolves when every animation has finished or been cancelled. */
export function settled(anims: Animation[]): Promise<void> {
  return Promise.all(anims.map((a) => a.finished.catch(() => undefined))).then(() => undefined);
}

export function cancelAll(anims: Animation[]) {
  for (const a of anims) a.cancel();
}

/**
 * Hover preview: loop an animation on the given elements until the returned
 * stop function runs (which restores the resting state). No document edits.
 */
export function previewLoop(els: EditorElement[], anim: ElementAnimation, find: NodeFinder = stageFinder): () => void {
  const running: Animation[] = [];
  for (const el of els) {
    const node = find(el.id);
    if (!node || typeof node.animate !== "function") continue;
    const m = elementMotion(el as EditorElement & { html?: string }, anim, "enter");
    running.push(node.animate(toKeyframes(m.frames), { duration: m.duration, easing: m.easing, iterations: Infinity, endDelay: 500 }));
  }
  return () => cancelAll(running);
}

let stageRun: Animation[] = [];

/** "Play page": run the page's enter animations on the editor stage. */
export function playStagePage(page: Page): Promise<void> {
  cancelAll(stageRun);
  stageRun = playPhase(page, "enter", stageFinder);
  return settled(stageRun);
}

export function stopStagePlayback() {
  cancelAll(stageRun);
  stageRun = [];
}
