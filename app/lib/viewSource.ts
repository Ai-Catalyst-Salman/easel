import type { EditorDocument } from "./schema";
import { parseDocument, serializeDocument } from "./io";

/**
 * Where the client view-only mode (/view) gets its design from (parity spec
 * batch 4 §5.6). Today: the editor's local autosave, or a snapshot written by
 * Share → "Copy view-only link" (`/view?preview=1`). Batch 5 adds
 * `/view/[driveFileId]` by implementing `driveViewSource` against the
 * Drive API. Every source re-validates with zod + DOMPurify (parseDocument).
 */

export const DOC_STORAGE_KEY = "easel:document:v1";
export const PREVIEW_STORAGE_KEY = "easel:preview:v1";

export interface ViewSource {
  /** Stable id for logs/analytics. */
  id: string;
  /** Human description shown when loading fails. */
  label: string;
  load(): Promise<EditorDocument>;
}

function fromStorage(key: string, label: string): ViewSource {
  return {
    id: `local:${key}`,
    label,
    async load() {
      const raw = typeof localStorage === "undefined" ? null : localStorage.getItem(key);
      if (!raw) throw new Error(`No ${label} was found in this browser.`);
      const r = parseDocument(raw);
      if (!r.ok) throw new Error(`The ${label} could not be read: ${r.error}`);
      return r.doc;
    },
  };
}

export const localViewSource = (): ViewSource => fromStorage(DOC_STORAGE_KEY, "saved design");
export const previewViewSource = (): ViewSource => fromStorage(PREVIEW_STORAGE_KEY, "shared preview");

/** Batch 5 seam: shared designs stored in Google Drive. */
export function driveViewSource(fileId: string): ViewSource {
  return {
    id: `drive:${fileId}`,
    label: "shared design",
    async load() {
      throw new Error("Opening shared designs from Drive arrives in Batch 5.");
    },
  };
}

/** Pick the source for a /view URL. */
export function viewSourceFor(search: string, driveFileId?: string): ViewSource {
  if (driveFileId) return driveViewSource(driveFileId);
  const q = new URLSearchParams(search);
  return q.get("preview") === "1" ? previewViewSource() : localViewSource();
}

/** Snapshot the current design for /view?preview=1 and return that URL. */
export function writePreviewSnapshot(doc: EditorDocument, origin = typeof location === "undefined" ? "" : location.origin): string {
  localStorage.setItem(PREVIEW_STORAGE_KEY, serializeDocument(doc));
  return `${origin}/view?preview=1`;
}
