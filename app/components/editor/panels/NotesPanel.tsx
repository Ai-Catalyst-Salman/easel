"use client";

import { Download } from "lucide-react";
import { useActivePage, useEditor } from "@/store/editor";
import { NOTES_MAX, WORDS_PER_MINUTE, formatDuration, hasNotes, notesToText, pageTimeSeconds } from "@/lib/presenter";
import { downloadText, safeFilename } from "@/lib/io";
import { cx } from "../ui";

const SIZES = { small: "text-sm", medium: "text-base", large: "text-lg" } as const;

/** Speaker notes for the active page (batch 4A §4). Typing coalesces into one undo step. */
export function NotesPanel() {
  const page = useActivePage();
  const pageIndex = useEditor((s) => s.doc.pages.findIndex((p) => p.id === s.activePageId));
  const size = useEditor((s) => s.view.notesSize);
  const anyNotes = useEditor((s) => hasNotes(s.doc));
  const st = useEditor.getState;
  const secs = pageTimeSeconds(page.notes);

  return (
    <div className="flex min-h-full flex-col gap-3">
      <div className="flex items-center gap-1 text-sm">
        <span className="shrink-0 font-medium">Page {pageIndex + 1} -</span>
        <input
          aria-label="Page title"
          placeholder="Add page title"
          value={page.title}
          maxLength={120}
          onChange={(e) => st().updatePage(page.id, { title: e.target.value }, { coalesce: "page-title" })}
          onKeyDown={(e) => e.stopPropagation()}
          className="min-w-0 flex-1 rounded px-1 py-0.5 text-sm outline-none placeholder:text-neutral-400 hover:bg-neutral-100 focus:bg-neutral-100"
        />
        <select
          aria-label="Font size"
          value={size}
          onChange={(e) => st().setView({ notesSize: e.target.value as keyof typeof SIZES })}
          className="h-7 rounded border border-neutral-300 px-1 text-xs"
        >
          <option value="small">Small</option>
          <option value="medium">Medium</option>
          <option value="large">Large</option>
        </select>
        <button
          type="button"
          aria-label="Download notes"
          title="Download notes"
          disabled={!anyNotes}
          onClick={() => {
            const doc = st().doc;
            downloadText(`${safeFilename(doc.title)}-notes.txt`, notesToText(doc), "text/plain;charset=utf-8");
          }}
          className="flex h-7 w-7 items-center justify-center rounded hover:bg-neutral-100 disabled:opacity-40"
        >
          <Download size={15} />
        </button>
      </div>
      <textarea
        aria-label="Notes"
        value={page.notes}
        maxLength={NOTES_MAX}
        placeholder="Start writing your speaker notes for this page"
        onChange={(e) => st().updatePage(page.id, { notes: e.target.value.slice(0, NOTES_MAX) }, { coalesce: "notes" })}
        onKeyDown={(e) => e.stopPropagation()}
        className={cx("min-h-[240px] flex-1 resize-none rounded-md border border-transparent p-1 leading-relaxed outline-none placeholder:text-neutral-400 focus:border-violet-400", SIZES[size])}
      />
      <div className="flex items-center justify-between border-t border-neutral-200 pt-2 text-xs text-neutral-500">
        <span title={`Based on ${WORDS_PER_MINUTE} words per minute`}>Page time: {formatDuration(secs)}</span>
        <span aria-live="polite">
          {page.notes.length.toLocaleString()} out of {NOTES_MAX.toLocaleString()} characters used
        </span>
      </div>
    </div>
  );
}
