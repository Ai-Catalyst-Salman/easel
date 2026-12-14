"use client";

import { useState } from "react";
import { ArrowRightLeft, Copy, Plus, Trash2 } from "lucide-react";
import { useEditor } from "@/store/editor";
import { ScaledPage } from "./PageView";
import { cx } from "./ui";

const THUMB_H = 72;
const PAGE_DND = "application/x-easel-page";

/**
 * Batch 4C (parity §3): marker centred in the gap after a page thumbnail.
 * Shown on strip hover / focus, and always once a transition is set.
 */
function TransitionMarker({ pageId, n, set, open }: { pageId: string; n: number; set: boolean; open: boolean }) {
  const label = `${set ? "Change" : "Add"} transition after page ${n}`;
  return (
    <button
      type="button"
      aria-label={label}
      title={set ? "Change transition" : "Add transition"}
      aria-pressed={open}
      draggable={false}
      onClick={() => useEditor.getState().openTransitions(pageId)}
      className={cx(
        "absolute top-1/2 z-10 flex h-[22px] w-[22px] -translate-y-1/2 items-center justify-center rounded-full border shadow-sm transition-opacity",
        set || open ? "border-violet-600 bg-violet-600 text-white opacity-100" : "border-neutral-300 bg-white text-neutral-600 opacity-0 hover:text-violet-700 focus:opacity-100 group-hover/strip:opacity-100",
      )}
      style={{ right: -17 }}
    >
      <ArrowRightLeft size={11} />
    </button>
  );
}

export function PageStrip() {
  const pages = useEditor((s) => s.doc.pages);
  const size = useEditor((s) => s.doc.size);
  const activePageId = useEditor((s) => s.activePageId);
  const editingTransition = useEditor((s) => (s.sidePanel === "transition" ? s.transitionPageId : null));
  const [dropIndex, setDropIndex] = useState<number | null>(null);
  const thumbW = Math.round((THUMB_H * size.width) / size.height);

  return (
    <nav aria-label="Page" className="shrink-0 border-t border-neutral-200 bg-white">
      <h2 className="sr-only">Page Thumbnails</h2>
      <div className="flex items-center gap-3 overflow-x-auto px-4 py-2">
        <ol aria-label="Pages" className="group/strip flex items-center gap-3">
          {pages.map((p, i) => (
            <li
              key={p.id}
              className="group relative"
              draggable
              onDragStart={(e) => {
                e.dataTransfer.setData(PAGE_DND, p.id);
                e.dataTransfer.effectAllowed = "move";
              }}
              onDragOver={(e) => {
                if (!e.dataTransfer.types.includes(PAGE_DND)) return;
                e.preventDefault();
                const r = e.currentTarget.getBoundingClientRect();
                setDropIndex(e.clientX < r.left + r.width / 2 ? i : i + 1);
              }}
              onDragLeave={() => setDropIndex(null)}
              onDrop={(e) => {
                const id = e.dataTransfer.getData(PAGE_DND);
                if (id && dropIndex !== null) {
                  const from = pages.findIndex((x) => x.id === id);
                  useEditor.getState().movePage(id, dropIndex > from ? dropIndex - 1 : dropIndex);
                }
                setDropIndex(null);
              }}
            >
              {dropIndex === i && <span className="absolute -left-2 top-0 h-full w-0.5 rounded bg-violet-500" />}
              {dropIndex === i + 1 && i === pages.length - 1 && <span className="absolute -right-2 top-0 h-full w-0.5 rounded bg-violet-500" />}
              <button
                type="button"
                aria-label={`Page ${i + 1}${p.title ? `: ${p.title}` : ""}`}
                aria-current={p.id === activePageId ? "page" : undefined}
                onClick={() => useEditor.getState().setActivePage(p.id)}
                className={cx(
                  "block overflow-hidden rounded-md border-2 bg-white",
                  p.id === activePageId ? "border-violet-600" : "border-transparent ring-1 ring-neutral-200 hover:ring-neutral-400",
                )}
              >
                <ScaledPage page={p} width={size.width} height={size.height} boxWidth={thumbW} />
              </button>
              <span className="absolute bottom-1 left-1.5 rounded bg-black/55 px-1 text-[10px] text-white">{i + 1}</span>
              <div className="absolute right-1 top-1 hidden gap-0.5 group-focus-within:flex group-hover:flex">
                <button type="button" aria-label={`Duplicate page ${i + 1}`} title="Duplicate page" onClick={() => useEditor.getState().duplicatePage(p.id)} className="rounded bg-white/90 p-0.5 shadow hover:bg-white">
                  <Copy size={12} />
                </button>
                {pages.length > 1 && (
                  <button type="button" aria-label={`Delete page ${i + 1}`} title="Delete page" onClick={() => useEditor.getState().deletePage(p.id)} className="rounded bg-white/90 p-0.5 shadow hover:bg-white">
                    <Trash2 size={12} />
                  </button>
                )}
              </div>
              {i < pages.length - 1 && <TransitionMarker pageId={p.id} n={i + 1} set={!!p.transition && p.transition.kind !== "none"} open={editingTransition === p.id} />}
            </li>
          ))}
        </ol>
        <button
          type="button"
          aria-label="Add page"
          title="Add page"
          onClick={() => useEditor.getState().addPage(activePageId)}
          className="flex shrink-0 items-center justify-center rounded-md border-2 border-dashed border-neutral-300 text-neutral-500 hover:border-violet-500 hover:text-violet-600"
          style={{ width: thumbW, height: THUMB_H + 4 }}
        >
          <Plus size={20} />
        </button>
      </div>
    </nav>
  );
}
