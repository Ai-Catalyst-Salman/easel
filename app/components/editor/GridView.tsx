"use client";

import { useEffect, useRef, useState } from "react";
import { ArrowLeft, ArrowRight, Copy, Plus, Trash2 } from "lucide-react";
import { useEditor } from "@/store/editor";
import { ScaledPage } from "./PageView";
import { cx } from "./ui";

const TILE_W = 240;
const PAGE_DND = "application/x-easel-grid-page";

/**
 * Full-screen grid of pages (batch 4A parity §5): drag to reorder, select,
 * add / duplicate / delete / move. Double-click or Enter opens a page in the
 * editor. Each page operation is one undo step (store page actions).
 */
export function GridView() {
  const pages = useEditor((s) => s.doc.pages);
  const size = useEditor((s) => s.doc.size);
  const activeId = useEditor((s) => s.activePageId);
  const [dropIndex, setDropIndex] = useState<number | null>(null);
  const listRef = useRef<HTMLOListElement>(null);
  const st = useEditor.getState;
  const activeIndex = pages.findIndex((p) => p.id === activeId);

  useEffect(() => {
    listRef.current?.querySelector<HTMLElement>('[aria-current="page"]')?.focus();
  }, []);

  const open = (id: string) => {
    st().setActivePage(id);
    st().setGridView(false);
  };
  const focusIndex = (i: number) => requestAnimationFrame(() => listRef.current?.querySelectorAll<HTMLElement>("[data-grid-tile]")[i]?.focus());
  const move = (delta: number) => {
    const to = activeIndex + delta;
    if (to < 0 || to >= pages.length) return;
    st().movePage(activeId, to);
    focusIndex(to);
  };

  const onKey = (e: React.KeyboardEvent) => {
    if (e.target instanceof HTMLInputElement) return;
    const cols = Math.max(1, Math.floor((listRef.current?.clientWidth ?? TILE_W) / (TILE_W + 24)));
    const nav = { ArrowRight: 1, ArrowLeft: -1, ArrowDown: cols, ArrowUp: -cols } as Record<string, number>;
    if (e.key in nav) {
      e.preventDefault();
      if (e.altKey || (e.ctrlKey && e.shiftKey)) return move(Math.sign(nav[e.key]) * (Math.abs(nav[e.key]) === 1 ? 1 : cols));
      const i = Math.max(0, Math.min(pages.length - 1, activeIndex + nav[e.key]));
      st().setActivePage(pages[i].id);
      focusIndex(i);
    } else if (e.key === "Enter") {
      e.preventDefault();
      open(activeId);
    } else if ((e.key === "Delete" || e.key === "Backspace") && pages.length > 1) {
      e.preventDefault();
      st().deletePage(activeId);
    } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "d") {
      e.preventDefault();
      st().duplicatePage(activeId);
    }
  };

  return (
    <section aria-label="Grid view" className="relative flex min-h-0 flex-1 flex-col bg-neutral-100" onKeyDown={onKey}>
      <div role="toolbar" aria-label="Page actions" className="absolute left-1/2 top-3 z-10 flex -translate-x-1/2 items-center gap-0.5 rounded-lg border border-neutral-200 bg-white p-1 shadow-lg">
        <span className="px-2 text-xs text-neutral-500">
          Page {activeIndex + 1} of {pages.length}
        </span>
        <ToolButton label="Add page" onClick={() => {
          st().addPage(activeId);
          focusIndex(activeIndex + 1);
        }}>
          <Plus size={16} />
        </ToolButton>
        <ToolButton label="Duplicate page" onClick={() => st().duplicatePage(activeId)}>
          <Copy size={15} />
        </ToolButton>
        <ToolButton label="Delete page" disabled={pages.length < 2} onClick={() => st().deletePage(activeId)}>
          <Trash2 size={15} />
        </ToolButton>
        <span className="mx-1 h-5 w-px bg-neutral-200" />
        <ToolButton label="Move page left" disabled={activeIndex <= 0} onClick={() => move(-1)}>
          <ArrowLeft size={15} />
        </ToolButton>
        <ToolButton label="Move page right" disabled={activeIndex >= pages.length - 1} onClick={() => move(1)}>
          <ArrowRight size={15} />
        </ToolButton>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto px-8 pb-10 pt-20">
        <ol ref={listRef} aria-label="Pages" className="flex flex-wrap gap-6">
          {pages.map((p, i) => (
            <li
              key={p.id}
              className="relative"
              draggable
              onDragStart={(e) => {
                e.dataTransfer.setData(PAGE_DND, p.id);
                e.dataTransfer.effectAllowed = "move";
                st().setActivePage(p.id);
              }}
              onDragOver={(e) => {
                if (!e.dataTransfer.types.includes(PAGE_DND)) return;
                e.preventDefault();
                const r = e.currentTarget.getBoundingClientRect();
                setDropIndex(e.clientX < r.left + r.width / 2 ? i : i + 1);
              }}
              onDragEnd={() => setDropIndex(null)}
              onDrop={(e) => {
                e.preventDefault();
                const id = e.dataTransfer.getData(PAGE_DND);
                if (id && dropIndex !== null) {
                  const from = pages.findIndex((x) => x.id === id);
                  const to = dropIndex > from ? dropIndex - 1 : dropIndex;
                  if (to !== from) st().movePage(id, to);
                }
                setDropIndex(null);
              }}
            >
              {dropIndex === i && <span aria-hidden className="absolute -left-3.5 top-0 h-full w-1 rounded bg-violet-500" />}
              {dropIndex === i + 1 && i === pages.length - 1 && <span aria-hidden className="absolute -right-3.5 top-0 h-full w-1 rounded bg-violet-500" />}
              <button
                type="button"
                data-grid-tile
                aria-label={`Page ${i + 1}${p.title ? `: ${p.title}` : ""}`}
                aria-current={p.id === activeId ? "page" : undefined}
                tabIndex={p.id === activeId ? 0 : -1}
                onClick={() => st().setActivePage(p.id)}
                onDoubleClick={() => open(p.id)}
                className={cx(
                  "block overflow-hidden rounded-lg bg-white outline-none",
                  p.id === activeId ? "ring-[3px] ring-violet-600 ring-offset-2" : "ring-1 ring-neutral-300 hover:ring-neutral-500",
                )}
              >
                <ScaledPage page={p} width={size.width} height={size.height} boxWidth={TILE_W} />
              </button>
              <div className="mt-1.5 flex items-center gap-1.5 text-xs text-neutral-600">
                <span className="font-medium">{i + 1}</span>
                {p.title && <span className="truncate">{p.title}</span>}
                {(p.comments ?? []).some((t) => !t.resolved) && <span className="ml-auto rounded bg-violet-100 px-1 text-[10px] text-violet-700">Comments</span>}
              </div>
            </li>
          ))}
          <li>
            <button
              type="button"
              aria-label="Add page at end"
              onClick={() => {
                st().addPage(pages[pages.length - 1].id);
                focusIndex(pages.length);
              }}
              className="flex items-center justify-center rounded-lg border-2 border-dashed border-neutral-300 text-neutral-500 hover:border-violet-400 hover:text-violet-600"
              style={{ width: TILE_W, height: Math.round((TILE_W * size.height) / size.width) }}
            >
              <Plus size={24} />
            </button>
          </li>
        </ol>
      </div>
    </section>
  );
}

function ToolButton({ label, onClick, disabled, children }: { label: string; onClick: () => void; disabled?: boolean; children: React.ReactNode }) {
  return (
    <button type="button" aria-label={label} title={label} disabled={disabled} onClick={onClick} className="flex h-8 w-8 items-center justify-center rounded-md text-neutral-700 hover:bg-neutral-100 disabled:opacity-35">
      {children}
    </button>
  );
}
