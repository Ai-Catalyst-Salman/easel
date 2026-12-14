"use client";

import { useEffect, useState } from "react";
import { Pause, Play, RotateCcw, X } from "lucide-react";
import { useEditor } from "@/store/editor";
import { TIMER_MAX_MS, clampTimer, formatClock, remainingAt } from "@/lib/presenter";

/** Re-render every 250 ms while the timer runs; returns the remaining ms. */
export function useTimerRemaining(): number {
  const timer = useEditor((s) => s.timer);
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (timer.startedAt === null) return;
    const t = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(t);
  }, [timer.startedAt]);
  const left = remainingAt(timer, now);
  // Auto-stop at zero (kept outside render via effect).
  useEffect(() => {
    if (timer.startedAt !== null && left <= 0) useEditor.getState().setTimer({ remainingMs: 0, startedAt: null });
  }, [left, timer.startedAt]);
  return left;
}

export const timerControls = {
  start() {
    const t = useEditor.getState().timer;
    if (t.startedAt !== null) return;
    const from = t.remainingMs > 0 ? t.remainingMs : t.durationMs;
    if (from <= 0) return;
    useEditor.getState().setTimer({ remainingMs: from, startedAt: Date.now() });
  },
  pause() {
    const t = useEditor.getState().timer;
    if (t.startedAt === null) return;
    useEditor.getState().setTimer({ remainingMs: remainingAt(t), startedAt: null });
  },
  reset() {
    const t = useEditor.getState().timer;
    useEditor.getState().setTimer({ remainingMs: t.durationMs, startedAt: null });
  },
  set(ms: number) {
    const v = clampTimer(ms);
    useEditor.getState().setTimer({ durationMs: v, remainingMs: v, startedAt: null });
  },
  add(deltaMs: number) {
    const t = useEditor.getState().timer;
    const cur = remainingAt(t);
    const v = clampTimer(cur + deltaMs);
    if (t.startedAt !== null) useEditor.getState().setTimer({ remainingMs: v, startedAt: Date.now() });
    else useEditor.getState().setTimer({ durationMs: v, remainingMs: v });
  },
};

/** Countdown timer popover above the bottom bar (parity §4). View state only, never in the document. */
export function TimerWidget() {
  const visible = useEditor((s) => s.timer.visible);
  const running = useEditor((s) => s.timer.startedAt !== null);
  const left = useTimerRemaining();
  if (!visible) return null;
  const [mm, ss] = formatClock(left).split(":");
  const editable = !running;
  const setPart = (minutes: number, seconds: number) => timerControls.set((minutes * 60 + seconds) * 1000);
  const field = (label: string, value: string, onCommit: (n: number) => void, max: number) => (
    <input
      aria-label={label}
      inputMode="numeric"
      readOnly={!editable}
      value={value}
      maxLength={2}
      onChange={(e) => {
        const n = Number(e.target.value.replace(/\D/g, "") || 0);
        onCommit(Math.min(max, n));
      }}
      onKeyDown={(e) => {
        e.stopPropagation();
        if (e.key === "ArrowUp" || e.key === "ArrowDown") {
          e.preventDefault();
          if (editable) onCommit(Math.max(0, Math.min(max, Number(value) + (e.key === "ArrowUp" ? 1 : -1))));
        }
        if (e.key === "Enter") timerControls.start();
      }}
      className="w-[2ch] bg-transparent text-center tabular-nums outline-none focus:text-violet-700"
    />
  );
  return (
    <div role="region" aria-label="Timer" className="absolute bottom-full left-3 z-30 mb-2 w-[220px] rounded-xl border border-neutral-200 bg-white p-3 shadow-xl">
      <div className="mb-2 flex items-center justify-between">
        <h2 className="text-sm font-semibold">Timer</h2>
        <button type="button" aria-label="Hide timer" onClick={() => useEditor.getState().setTimer({ visible: false })} className="flex h-6 w-6 items-center justify-center rounded hover:bg-neutral-100">
          <X size={14} />
        </button>
      </div>
      <div className="mx-auto flex h-[150px] w-[150px] flex-col items-center justify-center rounded-full border-4 border-violet-200" style={{ borderColor: running ? "#7c3aed" : undefined }}>
        <div role="timer" aria-live="off" aria-label={`${Number(mm)} minutes ${Number(ss)} seconds remaining`} className={`flex items-center text-3xl font-semibold ${left === 0 ? "text-rose-600" : ""}`}>
          {field("Edit minutes", mm, (n) => setPart(n, Number(ss)), 99)}
          <span aria-hidden>:</span>
          {field("Edit seconds", ss, (n) => setPart(Number(mm), n), 59)}
        </div>
        <div className="mt-2 flex items-center gap-1 text-xs">
          <button type="button" aria-label="Subtract 1 minute" disabled={left < 60_000} onClick={() => timerControls.add(-60_000)} className="rounded px-1.5 py-0.5 hover:bg-neutral-100 disabled:opacity-40">
            −
          </button>
          <span className="text-neutral-500">1 min</span>
          <button type="button" aria-label="Add 1 minute" disabled={left + 60_000 > TIMER_MAX_MS} onClick={() => timerControls.add(60_000)} className="rounded px-1.5 py-0.5 hover:bg-neutral-100 disabled:opacity-40">
            +
          </button>
        </div>
      </div>
      <div className="mt-3 flex justify-center gap-2">
        {running ? (
          <button type="button" aria-label="Pause timer" onClick={timerControls.pause} className="flex h-9 items-center gap-1.5 rounded-lg bg-violet-600 px-4 text-sm font-medium text-white hover:bg-violet-700">
            <Pause size={15} /> Pause
          </button>
        ) : (
          <button type="button" aria-label="Start timer" disabled={left === 0 && useEditor.getState().timer.durationMs === 0} onClick={timerControls.start} className="flex h-9 items-center gap-1.5 rounded-lg bg-violet-600 px-4 text-sm font-medium text-white hover:bg-violet-700 disabled:opacity-40">
            <Play size={15} /> Start
          </button>
        )}
        <button type="button" aria-label="Reset timer" onClick={timerControls.reset} className="flex h-9 w-9 items-center justify-center rounded-lg border border-neutral-300 hover:bg-neutral-50">
          <RotateCcw size={15} />
        </button>
      </div>
    </div>
  );
}
