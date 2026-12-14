"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { ChevronLeft, ChevronRight, StickyNote, X } from "lucide-react";
import type { Page } from "@/lib/schema";
import { loadDocumentFonts } from "@/lib/fonts";
import { useEditor } from "@/store/editor";
import { SlidePlayer } from "./SlidePlayer";
import { formatClock } from "@/lib/presenter";
import { useTimerRemaining } from "./TimerWidget";

const IDLE_MS = 2500;

/**
 * Full-screen slideshow (parity spec batch 4 §5.5), shared by the editor and
 * the client view-only mode. Keys: → / Space / PageDown / Enter next,
 * ← / PageUp / Backspace previous, Home / End, Esc exits. Clicking the right
 * two thirds advances, the left third goes back. Hover controls fade after
 * 2.5 s without pointer movement. Batch 4A: with `notes` enabled (editor
 * only, never the client viewer), N toggles a speaker-notes panel; `clock`
 * shows the running countdown timer. Batch 4C: slides play their exit
 * animations, page transition and enter animations (SlidePlayer).
 */
export function Presentation({
  pages,
  size,
  startIndex = 0,
  onExit,
  notes = false,
  clock,
}: {
  pages: Page[];
  size: { width: number; height: number };
  startIndex?: number;
  onExit: () => void;
  notes?: boolean;
  clock?: React.ReactNode;
}) {
  const [showNotes, setShowNotes] = useState(false);
  const [index, setIndex] = useState(() => Math.min(Math.max(0, startIndex), pages.length - 1));
  const [vw, setVw] = useState(() => ({ w: window.innerWidth, h: window.innerHeight }));
  const [idle, setIdle] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const onExitRef = useRef(onExit);
  useEffect(() => {
    onExitRef.current = onExit;
  }, [onExit]);

  const last = pages.length - 1;
  const next = useCallback(() => setIndex((i) => Math.min(last, i + 1)), [last]);
  const prev = useCallback(() => setIndex((i) => Math.max(0, i - 1)), []);
  const exit = useCallback(() => {
    if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
    onExitRef.current();
  }, []);

  const wake = useCallback(() => {
    setIdle(false);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setIdle(true), IDLE_MS);
  }, []);

  useEffect(() => {
    void loadDocumentFonts(pages);
  }, [pages]);

  useEffect(() => {
    const node = ref.current!;
    node.focus();
    node.requestFullscreen?.().catch(() => {});
    const measure = () => setVw({ w: window.innerWidth, h: window.innerHeight });
    window.addEventListener("resize", measure);
    let wasFullscreen = false;
    const onFs = () => {
      if (document.fullscreenElement) wasFullscreen = true;
      else if (wasFullscreen) onExitRef.current();
    };
    document.addEventListener("fullscreenchange", onFs);
    timer.current = setTimeout(() => setIdle(true), IDLE_MS);
    return () => {
      window.removeEventListener("resize", measure);
      document.removeEventListener("fullscreenchange", onFs);
      clearTimeout(timer.current);
    };
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      e.stopPropagation();
      const k = e.key;
      if (["ArrowRight", "ArrowDown", "PageDown", " ", "Enter"].includes(k)) next();
      else if (["ArrowLeft", "ArrowUp", "PageUp", "Backspace"].includes(k)) prev();
      else if (k === "Escape") exit();
      else if (k === "Home") setIndex(0);
      else if (k === "End") setIndex(last);
      else if (notes && (k === "n" || k === "N")) setShowNotes((v) => !v);
      else return;
      e.preventDefault();
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [next, prev, exit, last, notes]);

  const page = pages[Math.min(index, last)];
  const notesOpen = notes && showNotes;
  const availH = notesOpen ? vw.h * 0.72 : vw.h;
  const scale = vw.w ? Math.min(vw.w / size.width, availH / size.height) : 0;
  const btn = "flex h-9 w-9 items-center justify-center rounded-full text-white hover:bg-white/20 disabled:opacity-30";

  return (
    <div
      ref={ref}
      role="dialog"
      aria-label="Presentation"
      aria-modal="true"
      tabIndex={-1}
      className="fixed inset-0 z-[100] flex flex-col items-center justify-center bg-black outline-none"
      style={{ cursor: idle ? "none" : "default" }}
      onMouseMove={wake}
      onClick={(e) => {
        const third = e.clientX < window.innerWidth / 3;
        if (third) prev();
        else next();
      }}
    >
      <div style={{ width: size.width * scale, height: size.height * scale }}>
        <div style={{ transform: `scale(${scale})`, transformOrigin: "0 0", width: size.width, height: size.height }}>
          <SlidePlayer pages={pages} index={Math.min(index, last)} width={size.width} height={size.height} />
        </div>
      </div>
      {notesOpen && (
        <aside
          aria-label="Speaker notes"
          onClick={(e) => e.stopPropagation()}
          className="w-full flex-1 overflow-y-auto border-t border-white/15 bg-neutral-950 px-8 py-4 text-base leading-relaxed text-neutral-100"
        >
          <p className="whitespace-pre-wrap">{page.notes.trim() || <span className="text-neutral-500">No notes for this page.</span>}</p>
        </aside>
      )}
      {clock && (
        <div className={`absolute right-5 top-5 rounded-full bg-neutral-900/85 px-3 py-1 text-sm tabular-nums text-white transition-opacity ${idle ? "opacity-40" : "opacity-100"}`}>{clock}</div>
      )}
      <p className="sr-only" aria-live="polite">
        Slide {index + 1} of {pages.length}
      </p>
      <div
        role="toolbar"
        aria-label="Presentation controls"
        data-idle={idle ? "true" : "false"}
        onClick={(e) => e.stopPropagation()}
        onMouseMove={(e) => {
          e.stopPropagation();
          wake();
        }}
        className={`absolute bottom-6 left-1/2 flex -translate-x-1/2 items-center gap-1 rounded-full bg-neutral-900/85 px-2 py-1 text-sm text-white shadow-lg transition-opacity duration-300 ${
          idle ? "pointer-events-none opacity-0" : "opacity-100"
        }`}
      >
        <button type="button" aria-label="Previous slide" disabled={index === 0} onClick={prev} className={btn}>
          <ChevronLeft size={18} />
        </button>
        <span className="min-w-14 text-center tabular-nums" aria-label="Slide counter">
          {index + 1} / {pages.length}
        </span>
        <button type="button" aria-label="Next slide" disabled={index === last} onClick={next} className={btn}>
          <ChevronRight size={18} />
        </button>
        <span className="mx-1 h-5 w-px bg-white/25" />
        {notes && (
          <button type="button" aria-label={showNotes ? "Hide notes (N)" : "Show notes (N)"} aria-pressed={showNotes} onClick={() => setShowNotes((v) => !v)} className={btn}>
            <StickyNote size={16} />
          </button>
        )}
        <button type="button" aria-label="Exit presentation" onClick={exit} className={btn}>
          <X size={16} />
        </button>
      </div>
    </div>
  );
}

/** Editor wrapper: present the current document from the active page. */
export function PresentMode() {
  const doc = useEditor((s) => s.doc);
  const [start] = useState(() => {
    const s = useEditor.getState();
    return Math.max(0, s.doc.pages.findIndex((p) => p.id === s.activePageId));
  });
  return <Presentation pages={doc.pages} size={doc.size} startIndex={start} notes clock={<PresentClock />} onExit={() => useEditor.getState().setPresenting(false)} />;
}

/** The bottom-bar countdown, shown while presenting if the timer is visible or running. */
function PresentClock() {
  const t = useEditor((s) => s.timer);
  const left = useTimerRemaining();
  if (!t.visible && t.startedAt === null) return null;
  return <span role="timer" aria-label="Timer">{formatClock(left)}</span>;
}
