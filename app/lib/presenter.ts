import type { EditorDocument, Page, RulerGuide } from "./schema";

/** Speaker notes, timer and guide helpers (batch 4A parity §1, §4). */

export const NOTES_MAX = 5000;
export const WORDS_PER_MINUTE = 140;

export const wordCount = (text: string) => (text.trim() ? text.trim().split(/\s+/).length : 0);

/** Estimated speaking time in whole seconds at 140 words per minute. */
export const pageTimeSeconds = (text: string, wpm = WORDS_PER_MINUTE) => Math.round((wordCount(text) / wpm) * 60);

export function formatDuration(totalSeconds: number): string {
  const s = Math.max(0, Math.round(totalSeconds));
  if (s < 60) return `${s}s`;
  const m = Math.floor(s / 60);
  const r = s % 60;
  return r ? `${m}m ${r}s` : `${m}m`;
}

/** Plain-text export of every page's notes ("Download notes"). */
export function notesToText(doc: EditorDocument): string {
  const lines = [doc.title || "Untitled design", ""];
  doc.pages.forEach((p, i) => {
    lines.push(`Page ${i + 1}${p.title ? ` - ${p.title}` : ""}`, p.notes.trim() || "(no notes)", "");
  });
  return lines.join("\n");
}

export const hasNotes = (doc: EditorDocument) => doc.pages.some((p) => p.notes.trim().length > 0);

// ---------------------------------------------------------------- timer

export const TIMER_MAX_MS = (99 * 60 + 59) * 1000;
export const DEFAULT_TIMER_MS = 5 * 60 * 1000;

export interface TimerState {
  /** The duration set by the user (reset target). */
  durationMs: number;
  /** Remaining time when paused (or at the moment `startedAt` was taken). */
  remainingMs: number;
  /** Date.now() when the countdown last started, null when paused. */
  startedAt: number | null;
}

export const clampTimer = (ms: number) => Math.max(0, Math.min(TIMER_MAX_MS, Math.round(ms / 1000) * 1000));

export function remainingAt(t: TimerState, now = Date.now()): number {
  if (t.startedAt === null) return t.remainingMs;
  return Math.max(0, t.remainingMs - (now - t.startedAt));
}

/** "05:00" (minutes may exceed 59 up to 99). */
export function formatClock(ms: number): string {
  const total = Math.ceil(Math.max(0, ms) / 1000);
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

// ---------------------------------------------------------------- guides

/**
 * Evenly spaced column/row guides ("Add guides"): `cols` columns separated by
 * `gap` px across the page produce the column edges (2 lines per gap, or 1
 * when gap is 0). Positions are rounded to 0.01 px.
 */
export function gridGuides(width: number, height: number, cols: number, rows: number, gap: number, newId: () => string): RulerGuide[] {
  const out: RulerGuide[] = [];
  const add = (axis: "x" | "y", pos: number) => out.push({ id: newId(), axis, pos: Math.round(pos * 100) / 100 });
  const lines = (axis: "x" | "y", n: number, extent: number) => {
    const cells = Math.max(1, Math.floor(n));
    if (cells < 2) return;
    const g = Math.max(0, Math.min(gap, extent / cells));
    const cell = (extent - g * (cells - 1)) / cells;
    for (let i = 1; i < cells; i++) {
      const edge = i * cell + (i - 1) * g;
      add(axis, edge);
      if (g > 0) add(axis, edge + g);
    }
  };
  lines("x", cols, width);
  lines("y", rows, height);
  return out;
}

/** Margin inset in page px (3.75 % of the shorter side: 40 px on 1920×1080). */
export const marginInset = (width: number, height: number) => Math.round(Math.min(width, height) * 0.0375);
/** Print bleed band (3 mm at 96 dpi). */
export const BLEED_PX = Math.round((3 / 25.4) * 96);

export const guidesOf = (page: Page) => page.guides ?? [];
