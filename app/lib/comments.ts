import type { CommentThread, Page } from "./schema";

/**
 * Pure comment-thread operations (batch 4A parity §6). Bodies are plain text:
 * trimmed, length-limited and rendered as text nodes, never as HTML. The store
 * applies each operation as one undo step.
 */

export const COMMENT_MAX = 5000;
export const LOCAL_AUTHOR = "You";

export function cleanBody(raw: string): string | null {
  // Drop control characters other than newline/tab; collapse 3+ blank lines.
  const text = raw.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, "").replace(/\n{3,}/g, "\n\n").trim();
  if (!text) return null;
  return text.slice(0, COMMENT_MAX);
}

const list = (p: Page) => p.comments ?? [];

export function addThread(page: Page, t: { id: string; elementId?: string; body: string; now: string; author?: string }): Page {
  const body = cleanBody(t.body);
  if (!body) return page;
  const thread: CommentThread = { id: t.id, elementId: t.elementId, author: t.author ?? LOCAL_AUTHOR, body, createdAt: t.now, resolved: false, replies: [] };
  return { ...page, comments: [...list(page), thread] };
}

function mapThread(page: Page, threadId: string, fn: (t: CommentThread) => CommentThread | null): Page {
  let changed = false;
  const comments = list(page).flatMap((t) => {
    if (t.id !== threadId) return [t];
    changed = true;
    const next = fn(t);
    return next ? [next] : [];
  });
  return changed ? { ...page, comments } : page;
}

export function addReply(page: Page, threadId: string, r: { id: string; body: string; now: string; author?: string }): Page {
  const body = cleanBody(r.body);
  if (!body) return page;
  return mapThread(page, threadId, (t) => ({ ...t, resolved: false, replies: [...t.replies, { id: r.id, author: r.author ?? LOCAL_AUTHOR, body, createdAt: r.now }] }));
}

export const setResolved = (page: Page, threadId: string, resolved: boolean): Page => mapThread(page, threadId, (t) => ({ ...t, resolved }));
export const deleteThread = (page: Page, threadId: string): Page => mapThread(page, threadId, () => null);
export const deleteReply = (page: Page, threadId: string, replyId: string): Page =>
  mapThread(page, threadId, (t) => ({ ...t, replies: t.replies.filter((r) => r.id !== replyId) }));

/** Threads in reading order: element threads follow element z-order, page-level threads last. */
export function orderedThreads(page: Page): CommentThread[] {
  const z = new Map(page.elements.map((e, i) => [e.id, i]));
  return [...list(page)].sort((a, b) => (z.get(a.elementId ?? "") ?? 1e9) - (z.get(b.elementId ?? "") ?? 1e9) || a.createdAt.localeCompare(b.createdAt));
}

export const openThreadCount = (page: Page) => list(page).filter((t) => !t.resolved).length;

/** "just now", "1 minute ago", "3 hours ago", "2 days ago", then a date. */
export function relativeTime(iso: string, now = Date.now()): string {
  const t = Date.parse(iso);
  if (!Number.isFinite(t)) return "";
  const s = Math.max(0, Math.round((now - t) / 1000));
  if (s < 45) return "just now";
  const unit = (n: number, w: string) => `${n} ${w}${n === 1 ? "" : "s"} ago`;
  if (s < 3600) return unit(Math.max(1, Math.round(s / 60)), "minute");
  if (s < 86400) return unit(Math.round(s / 3600), "hour");
  if (s < 86400 * 7) return unit(Math.round(s / 86400), "day");
  return new Date(t).toLocaleDateString();
}
