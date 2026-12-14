"use client";

import { MessageSquarePlus, PaintRoller, SquareDashed } from "lucide-react";
import { useEditor } from "@/store/editor";
import { cx } from "./ui";

/**
 * Batch 4A toolbar buttons (parity spec §3, §6, §7): Shadows, Copy style
 * ("Style", paint roller, pressed while armed) and Comment.
 */

export function CopyStyleButton() {
  const armed = useEditor((s) => s.styleSource !== null);
  return (
    <button
      type="button"
      aria-label="Copy style"
      aria-pressed={armed}
      title="Copy style (Ctrl+Alt+C)"
      onMouseDown={(e) => e.preventDefault()}
      onClick={() => {
        const st = useEditor.getState();
        if (armed) st.cancelCopyStyle();
        else st.armCopyStyle();
      }}
      className={cx(
        "inline-flex h-8 items-center gap-1.5 rounded-md px-2 text-sm",
        armed ? "bg-violet-100 text-violet-700 ring-1 ring-violet-500" : "text-neutral-700 hover:bg-neutral-100",
      )}
    >
      <PaintRoller size={15} /> Style
    </button>
  );
}

export function openCommentComposer() {
  const st = useEditor.getState();
  const id = st.selectedIds.length === 1 ? st.selectedIds[0] : "";
  st.setComments({ threadId: null, composeFor: id });
}

export function CommentButton() {
  return (
    <button
      type="button"
      aria-label="Comment"
      title="Comment (Ctrl+Alt+N)"
      onMouseDown={(e) => e.preventDefault()}
      onClick={openCommentComposer}
      className="inline-flex h-8 min-w-8 items-center justify-center rounded-md px-1.5 text-neutral-700 hover:bg-neutral-100"
    >
      <MessageSquarePlus size={16} />
    </button>
  );
}

export function ShadowsButton() {
  const open = useEditor((s) => s.sidePanel === "shadow");
  return (
    <button
      type="button"
      aria-label="Shadows"
      aria-pressed={open}
      onMouseDown={(e) => e.preventDefault()}
      onClick={() => useEditor.getState().setSidePanel(open ? null : "shadow")}
      className={cx("inline-flex h-8 items-center gap-1.5 rounded-md px-2 text-sm", open ? "bg-violet-100 text-violet-700" : "text-neutral-700 hover:bg-neutral-100")}
    >
      <SquareDashed size={15} /> Shadows
    </button>
  );
}
