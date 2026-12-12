"use client";

import { Check, ChevronDown, CloudOff, Home, Loader2, Play, Redo2, Share2, Undo2 } from "lucide-react";
import { useEditor, useHistory, undo, redo } from "@/store/editor";
import { PAGE_PRESETS } from "@/lib/factory";
import { downloadText, parseDocument, pickFile, safeFilename, serializeDocument } from "@/lib/io";
import { Menu } from "./ui";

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

export function TopBar() {
  const title = useEditor((s) => s.doc.title);
  const size = useEditor((s) => s.doc.size);
  const saveState = useEditor((s) => s.saveState);
  const { canUndo, canRedo } = useHistory();

  return (
    <header className="flex h-14 shrink-0 items-center gap-1 bg-gradient-to-r from-violet-700 to-indigo-600 px-3 text-white">
      <div role="menubar" aria-label="Main" aria-orientation="horizontal" className="flex flex-1 items-center gap-1">
        <div className="flex items-center gap-1" role="group" aria-label="Document controls">
          <span className="mr-2 select-none font-semibold tracking-tight">Easel</span>
          <button role="menuitem" type="button" aria-label="Home" title="Home (projects arrive in Milestone 2)" className="inline-flex h-8 w-8 items-center justify-center rounded-md hover:bg-white/15">
            <Home size={18} />
          </button>
          <Menu
            label="File"
            trigger={<>File <ChevronDown size={14} /></>}
            items={[
              { label: "New presentation (1920×1080)", onSelect: () => confirmReplace() && useEditor.getState().newDocument(1920, 1080) },
              { label: "New poster (1414×2000)", onSelect: () => confirmReplace() && useEditor.getState().newDocument(1414, 2000) },
              "divider",
              { label: "Import JSON…", onSelect: () => confirmReplace() && importDocumentFromFile() },
              { label: "Export JSON", onSelect: exportDocumentJson },
            ]}
          />
          <Menu
            label="Resize"
            trigger={<>Resize <ChevronDown size={14} /></>}
            items={PAGE_PRESETS.map((p) => ({
              label: `${p.label} · ${p.width}×${p.height}${p.width === size.width && p.height === size.height ? " ✓" : ""}`,
              onSelect: () => useEditor.getState().setPageSize(p.width, p.height),
            }))}
          />
          <div className="mx-1 h-6 w-px bg-white/25" />
          <button role="menuitem" type="button" aria-label="Undo" title="Undo (Ctrl+Z)" disabled={!canUndo} onClick={undo} className="inline-flex h-8 w-8 items-center justify-center rounded-md hover:bg-white/15 disabled:opacity-40">
            <Undo2 size={18} />
          </button>
          <button role="menuitem" type="button" aria-label="Redo" title="Redo (Ctrl+Shift+Z)" disabled={!canRedo} onClick={redo} className="inline-flex h-8 w-8 items-center justify-center rounded-md hover:bg-white/15 disabled:opacity-40">
            <Redo2 size={18} />
          </button>
          <span role="status" className="ml-2 inline-flex items-center gap-1 text-xs text-white/80">
            {saveState === "saving" && <><Loader2 size={14} className="animate-spin" /> Saving…</>}
            {saveState === "saved" && <><Check size={14} /> Saved in this browser</>}
            {saveState === "error" && <><CloudOff size={14} /> Not saved (design too large for local storage)</>}
          </span>
        </div>

        <div className="flex flex-1 justify-center">
          <input
            aria-label="Design title"
            value={title}
            onChange={(e) => useEditor.getState().setTitle(e.target.value)}
            className="w-72 rounded-md bg-transparent px-2 py-1 text-center text-sm outline-none hover:bg-white/10 focus:bg-white/15"
          />
        </div>

        <div className="flex items-center gap-2" role="group" aria-label="Share and publish">
          <button
            role="menuitem"
            type="button"
            onClick={() => useEditor.getState().setPresenting(true)}
            className="inline-flex h-9 items-center gap-1.5 rounded-md bg-white/15 px-3 text-sm font-medium hover:bg-white/25"
          >
            <Play size={16} /> Present
          </button>
          <button
            role="menuitem"
            type="button"
            disabled
            title="Sharing arrives in Milestone 2"
            className="inline-flex h-9 items-center gap-1.5 rounded-md bg-white px-3 text-sm font-medium text-violet-700 disabled:opacity-70"
          >
            <Share2 size={16} /> Share
          </button>
        </div>
      </div>
    </header>
  );
}

function confirmReplace() {
  const { doc } = useEditor.getState();
  const hasContent = doc.pages.some((p) => p.elements.length > 0);
  return !hasContent || confirm("Replace the current design? Export it as JSON first if you want to keep it.");
}
