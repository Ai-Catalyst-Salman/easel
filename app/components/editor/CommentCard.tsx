"use client";

import { useEffect, useRef, useState } from "react";
import { ArrowLeft, Check, ChevronLeft, ChevronRight, MessageSquarePlus, RotateCcw, Trash2, X } from "lucide-react";
import { useActivePage, useEditor } from "@/store/editor";
import type { CommentThread, EditorElement } from "@/lib/schema";
import { COMMENT_MAX, addReply, addThread, deleteReply, deleteThread, orderedThreads, relativeTime, setResolved } from "@/lib/comments";
import { htmlToPlainText } from "@/lib/sanitize";
import { newId } from "@/lib/factory";
import { cx } from "./ui";

/**
 * Comment card docked at the top-right of the canvas (batch 4A parity §6).
 * Bodies are plain text rendered as text nodes. Every action is one undo step
 * (store.editPage) and lives in the document, ready for Drive sync in Batch 5.
 */

function describe(el: EditorElement | undefined): string {
  if (!el) return "Element removed";
  if (el.type === "text") {
    const t = htmlToPlainText(el.html).trim();
    return t ? `“${t.length > 28 ? t.slice(0, 28) + "…" : t}”` : "Text";
  }
  const names: Record<Exclude<EditorElement["type"], "text">, string> = { shape: "Shape", image: "Image", svg: "Graphic", path: "Drawing", frame: "Frame", table: "Table", grid: "Photo grid", chart: "Chart" };
  return el.name ?? names[el.type];
}

function Avatar({ name }: { name: string }) {
  return (
    <span aria-hidden className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-violet-600 text-[11px] font-semibold text-white">
      {name.slice(0, 1).toUpperCase()}
    </span>
  );
}

function Composer({ label, placeholder, submitLabel, onSubmit, autoFocus, onCancel }: { label: string; placeholder: string; submitLabel: string; onSubmit: (text: string) => void; autoFocus?: boolean; onCancel?: () => void }) {
  const [text, setText] = useState("");
  const ref = useRef<HTMLTextAreaElement>(null);
  useEffect(() => {
    if (autoFocus) ref.current?.focus();
  }, [autoFocus]);
  const submit = () => {
    if (!text.trim()) return;
    onSubmit(text);
    setText("");
  };
  return (
    <div className="space-y-2">
      <textarea
        ref={ref}
        aria-label={label}
        placeholder={placeholder}
        value={text}
        maxLength={COMMENT_MAX}
        rows={3}
        onChange={(e) => setText(e.target.value)}
        onKeyDown={(e) => {
          e.stopPropagation();
          if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) {
            e.preventDefault();
            submit();
          }
          if (e.key === "Escape") onCancel?.();
        }}
        className="w-full resize-none rounded-md border border-neutral-300 p-2 text-sm outline-none focus:border-violet-500"
      />
      <div className="flex justify-end gap-2">
        {onCancel && (
          <button type="button" onClick={onCancel} className="rounded-md px-3 py-1.5 text-sm hover:bg-neutral-100">
            Cancel
          </button>
        )}
        <button type="button" aria-label={submitLabel} disabled={!text.trim()} onClick={submit} className="rounded-md bg-violet-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-violet-700 disabled:opacity-40">
          {submitLabel === "Submit reply" ? "Reply" : submitLabel}
        </button>
      </div>
    </div>
  );
}

export function CommentCard() {
  const ui = useEditor((s) => s.comments);
  const page = useActivePage();
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!ui) return;
    const t = setInterval(() => setNow(Date.now()), 30_000);
    return () => clearInterval(t);
  }, [ui]);
  if (!ui) return null;

  const st = useEditor.getState;
  const threads = orderedThreads(page);
  const byId = new Map(page.elements.map((e) => [e.id, e]));
  const thread = ui.threadId ? threads.find((t) => t.id === ui.threadId) : undefined;
  const close = () => st().setComments(null);
  const open = (t: CommentThread) => {
    st().setComments({ threadId: t.id, composeFor: null });
    if (t.elementId && byId.has(t.elementId)) st().select([t.elementId]);
  };
  const edit = (fn: Parameters<ReturnType<typeof st>["editPage"]>[1]) => st().editPage(page.id, fn);
  const stamp = () => new Date().toISOString();

  let body: React.ReactNode;
  let heading = "Comments";
  if (ui.composeFor !== null && !thread) {
    const el = ui.composeFor ? byId.get(ui.composeFor) : undefined;
    heading = "Add a comment";
    body = (
      <div className="space-y-2 p-3">
        <p className="text-xs text-neutral-500">On {ui.composeFor ? describe(el) : "this page"}</p>
        <Composer
          label="Comment"
          placeholder="Add a comment…"
          submitLabel="Comment"
          autoFocus
          onCancel={() => st().setComments(threads.length ? { threadId: null, composeFor: null } : null)}
          onSubmit={(text) => {
            const id = newId("cm");
            edit((p) => addThread(p, { id, elementId: ui.composeFor || undefined, body: text, now: stamp() }));
            st().setComments({ threadId: id, composeFor: null });
          }}
        />
      </div>
    );
  } else if (thread) {
    const idx = threads.indexOf(thread);
    const el = thread.elementId ? byId.get(thread.elementId) : undefined;
    body = (
      <div>
        <div className="flex items-center gap-1 border-b border-neutral-200 px-2 py-1.5">
          <button type="button" aria-label="Previous comment" disabled={idx <= 0} onClick={() => open(threads[idx - 1])} className="flex h-7 w-7 items-center justify-center rounded hover:bg-neutral-100 disabled:opacity-30">
            <ChevronLeft size={16} />
          </button>
          <span className="text-xs text-neutral-600" aria-live="polite">
            {idx + 1} / {threads.length}
          </span>
          <button type="button" aria-label="Next comment" disabled={idx >= threads.length - 1} onClick={() => open(threads[idx + 1])} className="flex h-7 w-7 items-center justify-center rounded hover:bg-neutral-100 disabled:opacity-30">
            <ChevronRight size={16} />
          </button>
          <span className="ml-1 truncate text-xs text-neutral-500">{thread.elementId ? describe(el) : "Page comment"}</span>
          {thread.resolved && <span className="ml-auto rounded bg-emerald-100 px-1.5 py-0.5 text-[10px] font-medium text-emerald-800">Resolved</span>}
        </div>
        <article aria-label={`Comment by ${thread.author}`} className="space-y-1 px-3 pt-3">
          <div className="flex items-center gap-2">
            <Avatar name={thread.author} />
            <span className="text-sm font-semibold">{thread.author}</span>
            <time dateTime={thread.createdAt} className="text-[11px] text-neutral-500">
              {relativeTime(thread.createdAt, now)}
            </time>
            <span className="ml-auto flex gap-0.5">
              <button
                type="button"
                aria-label={thread.resolved ? "Reopen" : "Resolve"}
                title={thread.resolved ? "Reopen" : "Resolve"}
                onClick={() => {
                  edit((p) => setResolved(p, thread.id, !thread.resolved));
                  if (!thread.resolved) {
                    const next = threads.find((t) => t.id !== thread.id && !t.resolved);
                    st().setComments(next ? { threadId: next.id, composeFor: null } : null);
                  }
                }}
                className="flex h-7 w-7 items-center justify-center rounded hover:bg-neutral-100"
              >
                {thread.resolved ? <RotateCcw size={15} /> : <Check size={15} />}
              </button>
              <button
                type="button"
                aria-label="Delete thread"
                title="Delete thread"
                onClick={() => {
                  edit((p) => deleteThread(p, thread.id));
                  const rest = threads.filter((t) => t.id !== thread.id);
                  st().setComments(rest.length ? { threadId: rest[Math.min(idx, rest.length - 1)].id, composeFor: null } : null);
                }}
                className="flex h-7 w-7 items-center justify-center rounded hover:bg-neutral-100"
              >
                <Trash2 size={15} />
              </button>
            </span>
          </div>
          <p className="whitespace-pre-wrap break-words pl-8 text-sm text-neutral-800">{thread.body}</p>
        </article>
        {thread.replies.length > 0 && (
          <ol aria-label="Replies" className="mt-2 space-y-2 px-3">
            {thread.replies.map((r) => (
              <li key={r.id} className="group space-y-0.5 border-l-2 border-neutral-100 pl-2">
                <div className="flex items-center gap-2">
                  <Avatar name={r.author} />
                  <span className="text-sm font-semibold">{r.author}</span>
                  <time dateTime={r.createdAt} className="text-[11px] text-neutral-500">
                    {relativeTime(r.createdAt, now)}
                  </time>
                  <button
                    type="button"
                    aria-label="Delete reply"
                    title="Delete reply"
                    onClick={() => edit((p) => deleteReply(p, thread.id, r.id))}
                    className="ml-auto hidden h-6 w-6 items-center justify-center rounded hover:bg-neutral-100 group-focus-within:flex group-hover:flex"
                  >
                    <Trash2 size={13} />
                  </button>
                </div>
                <p className="whitespace-pre-wrap break-words pl-8 text-sm text-neutral-800">{r.body}</p>
              </li>
            ))}
          </ol>
        )}
        <div className="mt-3 border-t border-neutral-200 p-3">
          <Composer label="Reply" placeholder="Reply…" submitLabel="Submit reply" onSubmit={(text) => edit((p) => addReply(p, thread.id, { id: newId("cm"), body: text, now: stamp() }))} />
        </div>
      </div>
    );
  } else {
    body = (
      <div className="p-2">
        {threads.length ? (
          <ul aria-label="Comment threads" className="max-h-80 space-y-1 overflow-y-auto">
            {threads.map((t) => (
              <li key={t.id}>
                <button type="button" onClick={() => open(t)} className={cx("w-full rounded-md px-2 py-1.5 text-left hover:bg-neutral-100", t.resolved && "opacity-60")}>
                  <span className="block truncate text-sm">{t.body}</span>
                  <span className="block text-[11px] text-neutral-500">
                    {t.elementId ? describe(byId.get(t.elementId)) : "Page"} · {t.replies.length} {t.replies.length === 1 ? "reply" : "replies"}
                    {t.resolved ? " · Resolved" : ""}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        ) : (
          <p className="px-2 py-3 text-sm text-neutral-500">No comments on this page yet.</p>
        )}
        <button
          type="button"
          onClick={() => st().setComments({ threadId: null, composeFor: st().selectedIds.length === 1 ? st().selectedIds[0] : "" })}
          className="mt-2 flex w-full items-center justify-center gap-1.5 rounded-md border border-neutral-300 py-1.5 text-sm hover:bg-neutral-50"
        >
          <MessageSquarePlus size={15} /> Add comment
        </button>
      </div>
    );
  }

  return (
    <section
      aria-label="Comments"
      className="absolute right-3 top-3 z-40 w-[300px] overflow-hidden rounded-xl border border-neutral-200 bg-white text-neutral-900 shadow-xl"
      onPointerDown={(e) => e.stopPropagation()}
      onKeyDown={(e) => {
        if (e.key === "Escape") {
          e.stopPropagation();
          close();
        }
      }}
    >
      <header className="flex items-center gap-1 border-b border-neutral-200 px-2 py-1.5">
        {(thread || ui.composeFor !== null) && threads.length > 0 && (
          <button type="button" aria-label="Back" onClick={() => st().setComments({ threadId: null, composeFor: null })} className="flex h-7 w-7 items-center justify-center rounded hover:bg-neutral-100">
            <ArrowLeft size={16} />
          </button>
        )}
        <h2 className="flex-1 px-1 text-sm font-semibold">{heading}</h2>
        <button type="button" aria-label="Close" onClick={close} className="flex h-7 w-7 items-center justify-center rounded hover:bg-neutral-100">
          <X size={16} />
        </button>
      </header>
      {body}
    </section>
  );
}
