"use client";

import { useEditor } from "@/store/editor";
import { downloadText, parseDocument, pickFile, safeFilename, serializeDocument } from "@/lib/io";

/** Project JSON backup: import (zod + DOMPurify validated) and export. */
export async function importDocumentFromFile() {
  const file = await pickFile("application/json,.json");
  if (!file) return;
  const result = parseDocument(await file.text());
  if (!result.ok) {
    alert(`Could not import design:\n\n${result.error}`);
    return;
  }
  useEditor.getState().loadDocument(result.doc);
}

export function exportDocumentJson() {
  const doc = useEditor.getState().doc;
  downloadText(`${safeFilename(doc.title)}.json`, serializeDocument(doc));
}

export function confirmReplace() {
  const { doc } = useEditor.getState();
  const hasContent = doc.pages.some((p) => p.elements.length > 0);
  return !hasContent || confirm("Replace the current design? Back it up as JSON first if you want to keep it.");
}
