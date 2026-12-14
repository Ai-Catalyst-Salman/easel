"use client";

import { useEffect } from "react";
import { useEditor } from "@/store/editor";
import { useShortcuts } from "@/hooks/useShortcuts";
import { parseDocument, serializeDocument } from "@/lib/io";
import { loadDocumentFonts } from "@/lib/fonts";
import { DrawDock } from "./DrawDock";
import { TopBar } from "./TopBar";
import { LeftRail } from "./LeftRail";
import { Stage } from "./Stage";
import { ContextToolbar } from "./ContextToolbar";
import { PageStrip } from "./PageStrip";
import { BottomBar } from "./BottomBar";
import { PresentMode } from "./PresentMode";
import { DOC_STORAGE_KEY as STORAGE_KEY } from "@/lib/viewSource";
import { GridView } from "./GridView";
import { CommentCard } from "./CommentCard";
import { DEFAULT_VIEW, type ViewPrefs } from "@/store/editor";

const VIEW_KEY = "easel:view:v1";

/** Rulers / margins / bleed / units / notes size persist per browser (never in the document). */
function useViewPrefs() {
  useEffect(() => {
    try {
      const raw = JSON.parse(localStorage.getItem(VIEW_KEY) ?? "null") as Partial<ViewPrefs> | null;
      if (raw && typeof raw === "object") {
        const v: ViewPrefs = { ...DEFAULT_VIEW };
        for (const k of ["rulers", "margins", "bleed"] as const) if (typeof raw[k] === "boolean") v[k] = raw[k];
        if (raw.unit && ["px", "in", "mm", "cm"].includes(raw.unit)) v.unit = raw.unit;
        if (raw.notesSize && ["small", "medium", "large"].includes(raw.notesSize)) v.notesSize = raw.notesSize;
        useEditor.getState().setView(v);
      }
    } catch {
      /* ignore corrupt prefs */
    }
    return useEditor.subscribe((s, prev) => {
      if (s.view !== prev.view) localStorage.setItem(VIEW_KEY, JSON.stringify(s.view));
    });
  }, []);
}

/** Local autosave until Milestone 2 replaces it with Supabase persistence. */
function useLocalAutosave() {
  useEffect(() => {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved) {
      const r = parseDocument(saved);
      if (r.ok) useEditor.getState().loadDocument(r.doc);
    }
    // Fetch the web fonts the document uses (text re-measures once document.fonts is ready).
    void loadDocumentFonts(useEditor.getState().doc.pages);
    let timer: ReturnType<typeof setTimeout> | undefined;
    const unsub = useEditor.subscribe((s, prev) => {
      if (s.doc === prev.doc) return;
      useEditor.getState().setSaveState("saving");
      clearTimeout(timer);
      timer = setTimeout(() => {
        try {
          localStorage.setItem(STORAGE_KEY, serializeDocument(useEditor.getState().doc));
          useEditor.getState().setSaveState("saved");
        } catch {
          useEditor.getState().setSaveState("error");
        }
      }, 600);
    });
    return () => {
      unsub();
      clearTimeout(timer);
    };
  }, []);
}

/** Keep UI references valid after undo/redo or import. */
function useConsistency() {
  useEffect(
    () =>
      useEditor.subscribe((s, prev) => {
        if (s.doc === prev.doc) return;
        const page = s.doc.pages.find((p) => p.id === s.activePageId);
        if (!page) {
          useEditor.setState({ activePageId: s.doc.pages[0].id, selectedIds: [], editingId: null });
          return;
        }
        const ids = new Set(page.elements.map((e) => e.id));
        if (s.selectedIds.some((id) => !ids.has(id)))
          useEditor.setState({ selectedIds: s.selectedIds.filter((id) => ids.has(id)) });
        if (s.editingId && !ids.has(s.editingId)) useEditor.setState({ editingId: null });
        const c = s.comments;
        if (c?.threadId && !(page.comments ?? []).some((t) => t.id === c.threadId)) useEditor.setState({ comments: { threadId: null, composeFor: null } });
      }),
    [],
  );
}

export default function Editor() {
  const showStrip = useEditor((s) => s.showStrip);
  const presenting = useEditor((s) => s.presenting);
  const gridView = useEditor((s) => s.gridView);
  useShortcuts();
  useViewPrefs();
  useLocalAutosave();
  useConsistency();

  return (
    <div className="flex h-dvh flex-col overflow-hidden bg-neutral-100 text-neutral-900">
      <a href="#canvas" className="sr-only focus:not-sr-only focus:absolute focus:left-2 focus:top-2 focus:z-50 focus:rounded focus:bg-white focus:px-3 focus:py-2">
        Skip to canvas
      </a>
      <h1 className="sr-only">Easel editor</h1>
      <TopBar />
      <div className="flex min-h-0 flex-1">
        {!gridView && <LeftRail />}
        {gridView ? (
          <main id="canvas" aria-label="Pages grid" className="relative flex min-w-0 flex-1 flex-col">
            <GridView />
          </main>
        ) : (
          <main id="canvas" aria-label="Canvas" className="relative flex min-w-0 flex-1 flex-col">
            <ContextToolbar />
            <Stage />
            <CommentCard />
            <DrawDock />
            {showStrip && <PageStrip />}
          </main>
        )}
      </div>
      <BottomBar />
      {presenting && <PresentMode />}
    </div>
  );
}
