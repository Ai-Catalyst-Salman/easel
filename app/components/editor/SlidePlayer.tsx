"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import type { Page, PageTransition } from "@/lib/schema";
import { transitionBetween, transitionMotion } from "@/lib/animation";
import { PageView } from "./PageView";
import { cancelAll, layerFinder, playPhase, prefersReducedMotion, settled } from "./animationPlayer";

interface View {
  /** Outgoing page during a transition. */
  from: number | null;
  to: number;
  mode: "enter" | "transition" | "idle";
  transition: PageTransition | null;
  reverse: boolean;
}

/**
 * Batch 4C slide player (parity spec §4), shared by Present mode and the
 * /view client viewer. Renders the page at logical size (callers scale it).
 * Moving to a neighbouring page plays: exit animations on the old page → the
 * transition stored between the two pages (both layered, new on top) → enter
 * animations on the new page, which start with the transition but wait for
 * it, held at their first frame. Other jumps only play enter animations.
 * Navigating mid-sequence cancels (resting state) and starts from the new
 * page. With reduced motion, or `animate` off, pages just swap.
 */
export function SlidePlayer({ pages, index, width, height, animate = true }: { pages: Page[]; index: number; width: number; height: number; animate?: boolean }) {
  const [view, setView] = useState<View>({ from: null, to: index, mode: "enter", transition: null, reverse: false });
  const shown = useRef(index);
  const runs = useRef<Animation[]>([]);
  const busy = useRef(false);
  const token = useRef(0);
  const layers = useRef(new Map<string, HTMLDivElement>());
  const band = useRef<HTMLDivElement>(null);
  const pagesRef = useRef(pages);
  const motion = useRef(animate);

  useLayoutEffect(() => {
    pagesRef.current = pages;
    motion.current = animate && !prefersReducedMotion();
  }, [pages, animate]);

  const layerOf = (i: number) => layers.current.get(pagesRef.current[i]?.id ?? "") ?? null;

  // Navigation: run the outgoing page's exits, then hand over to the transition / enter step.
  useEffect(() => {
    const prev = shown.current;
    if (prev === index) return;
    shown.current = index;
    const t = ++token.current;
    const all = pagesRef.current;
    const interrupted = busy.current;
    cancelAll(runs.current);
    runs.current = [];
    busy.current = true;
    const canAnimate = motion.current && !interrupted && all[prev];
    const exits = canAnimate ? playPhase(all[prev], "exit", layerFinder(layerOf(prev))) : [];
    runs.current = exits;
    void settled(exits).then(() => {
      if (token.current !== t) return;
      if (!motion.current) {
        setView({ from: null, to: index, mode: "idle", transition: null, reverse: false });
        return;
      }
      const tr = canAnimate ? transitionBetween(all, prev, index) : null;
      setView(
        tr
          ? { from: prev, to: index, mode: "transition", transition: tr.transition, reverse: tr.reverse }
          : { from: null, to: index, mode: "enter", transition: null, reverse: false },
      );
    });
  }, [index]);

  // Each new view: start its animations before paint so nothing flashes.
  useLayoutEffect(() => {
    const t = token.current;
    const page = pagesRef.current[view.to];
    const finish = (anims: Animation[]) =>
      void settled(anims).then(() => {
        if (token.current === t) busy.current = false;
      });
    if (view.mode === "idle" || !page) {
      busy.current = false;
      return;
    }
    if (!motion.current) {
      busy.current = false;
      return;
    }
    const inNode = layerOf(view.to);
    if (view.mode === "enter") {
      runs.current = playPhase(page, "enter", layerFinder(inNode));
      finish(runs.current);
      return;
    }
    // Transition: animate both layers (and the colour band), enter animations wait for it.
    const m = transitionMotion(view.transition!, view.reverse);
    const opts = { duration: m.duration, easing: m.easing };
    const trans: Animation[] = [];
    if (inNode) trans.push(inNode.animate(m.incoming, { ...opts, fill: "backwards" }));
    const outNode = view.from !== null ? layerOf(view.from) : null;
    if (outNode && m.outgoing) trans.push(outNode.animate(m.outgoing, { ...opts, fill: "forwards" }));
    if (band.current && m.band) trans.push(band.current.animate(m.band, { ...opts, fill: "both" }));
    const enters = playPhase(page, "enter", layerFinder(inNode), m.duration);
    runs.current = [...trans, ...enters];
    void settled(trans).then(() => {
      if (token.current !== t) return;
      runs.current = enters;
      finish(enters);
      setView((v) => ({ ...v, from: null, mode: "idle", transition: null }));
    });
  }, [view]);

  useEffect(
    () => () => {
      token.current++;
      cancelAll(runs.current);
    },
    [],
  );

  const shownPages = (view.from !== null ? [view.from, view.to] : [view.to]).filter((i) => pages[i]);
  const showBand = view.mode === "transition" && view.transition?.kind === "color-wipe";
  return (
    <div data-slide-player="" data-slide-mode={view.mode} className="relative overflow-hidden" style={{ width, height }}>
      {shownPages.map((i) => (
        <div
          key={pages[i].id}
          data-slide-layer={i === view.to ? "in" : "out"}
          ref={(n) => {
            if (n) layers.current.set(pages[i].id, n);
            else layers.current.delete(pages[i].id);
          }}
          className="absolute inset-0"
          style={{ zIndex: i === view.to ? 2 : 1 }}
        >
          <PageView page={pages[i]} width={width} height={height} animTargets />
        </div>
      ))}
      {showBand && <div ref={band} data-slide-band="" aria-hidden className="absolute inset-0" style={{ zIndex: 3, background: view.transition!.color, clipPath: "inset(0% 0% 0% 100%)" }} />}
    </div>
  );
}
