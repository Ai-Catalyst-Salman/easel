"use client";

import { create } from "zustand";
import { temporal } from "zundo";
import { useStore } from "zustand";
import type { EditorDocument, EditorElement, Page } from "@/lib/schema";
import { clonePage, cloneElement, createDocument, createPage } from "@/lib/factory";
import type { Guide } from "@/lib/geometry";
import { DEFAULT_BRUSHES, type Brush, type BrushSettings } from "@/lib/draw";

export const HISTORY_LIMIT = 50;

export type RailTab =
  | "ai"
  | "templates"
  | "elements"
  | "text"
  | "brand"
  | "uploads"
  | "tools"
  | "projects"
  | "apps";

export type SaveState = "saved" | "saving" | "error";

/** Contextual panels that take over the drawer slot (parity spec §0). */
export type SidePanel = "effects" | "font" | null;

/** Serializable reference to something insertable from a panel (recents, drag & drop). */
export interface RecentItem {
  key: string;
  label: string;
  payload: unknown;
}

type ElementPatch = Partial<EditorElement> | ((el: EditorElement) => Partial<EditorElement>);

export interface EditorState {
  // ---- Tracked by undo history ----
  doc: EditorDocument;

  // ---- Ephemeral UI state (not tracked) ----
  activePageId: string;
  selectedIds: string[];
  editingId: string | null;
  zoom: number;
  guides: Guide[];
  clipboard: EditorElement[];
  pasteCount: number;
  railTab: RailTab;
  drawerOpen: boolean;
  showStrip: boolean;
  presenting: boolean;
  saveState: SaveState;
  uploads: { id: string; src: string; name: string; width: number; height: number }[];
  sidePanel: SidePanel;
  drawing: boolean;
  brush: Brush;
  brushes: Record<Brush, BrushSettings>;
  recents: RecentItem[];

  // ---- Document actions ----
  loadDocument: (doc: EditorDocument) => void;
  newDocument: (width?: number, height?: number) => void;
  setTitle: (title: string) => void;
  setPageSize: (width: number, height: number) => void;

  addElement: (el: EditorElement, select?: boolean) => void;
  addElements: (els: EditorElement[]) => void;
  /**
   * `silent`: do not record history. `coalesce`: merge with the previous
   * update that used the same key within 800 ms (sliders, colour pickers).
   */
  updateElements: (ids: string[], patch: ElementPatch, opts?: { silent?: boolean; coalesce?: string }) => void;
  deleteSelected: () => void;
  /** Delete specific (unlocked) elements on the active page as one history step. */
  deleteElements: (ids: string[]) => void;
  duplicateSelected: () => void;
  copySelected: () => EditorElement[];
  pasteElements: (els?: EditorElement[]) => void;
  nudgeSelected: (dx: number, dy: number) => void;
  reorderSelected: (dir: "forward" | "backward" | "front" | "back") => void;

  addPage: (afterId?: string) => void;
  duplicatePage: (pageId: string) => void;
  deletePage: (pageId: string) => void;
  movePage: (pageId: string, toIndex: number) => void;
  updatePage: (pageId: string, patch: Partial<Page>, opts?: { silent?: boolean; coalesce?: string }) => void;
  applyTemplatePages: (pages: Page[], mode: "replace-current" | "append") => void;

  // ---- UI actions ----
  setActivePage: (pageId: string) => void;
  select: (ids: string[]) => void;
  toggleSelect: (id: string) => void;
  setEditing: (id: string | null) => void;
  setZoom: (zoom: number) => void;
  setGuides: (guides: Guide[]) => void;
  setRailTab: (tab: RailTab) => void;
  setDrawerOpen: (open: boolean) => void;
  setShowStrip: (show: boolean) => void;
  setPresenting: (p: boolean) => void;
  setSaveState: (s: SaveState) => void;
  addUpload: (u: EditorState["uploads"][number]) => void;
  setSidePanel: (panel: SidePanel) => void;
  setDrawing: (on: boolean) => void;
  setBrush: (brush: Brush) => void;
  updateBrush: (brush: Brush, patch: Partial<BrushSettings>) => void;
  pushRecent: (item: RecentItem) => void;

  // ---- History helpers ----
  beginGesture: () => void;
  endGesture: () => void;
}

const clampZoom = (z: number) => Math.min(4, Math.max(0.05, z));
const touch = (doc: EditorDocument): EditorDocument => ({ ...doc, updatedAt: new Date().toISOString() });

let gestureStartDoc: EditorDocument | null = null;
let lastNudgeAt = 0;
let lastCoalesce: { key: string; at: number } | null = null;

function shouldCoalesce(key?: string): boolean {
  if (!key) return false;
  const now = Date.now();
  const hit = lastCoalesce?.key === key && now - lastCoalesce.at < 800;
  lastCoalesce = { key, at: now };
  return hit;
}

const initialDoc = createDocument();

export const useEditor = create<EditorState>()(
  temporal(
    (set, get) => {
      /** Replace the active page (or a given page) through a mapper. */
      const mapPage = (pageId: string, fn: (p: Page) => Page, silent = false) => {
        const run = () =>
          set((s) => ({ doc: touch({ ...s.doc, pages: s.doc.pages.map((p) => (p.id === pageId ? fn(p) : p)) }) }));
        if (silent) withoutHistory(run);
        else run();
      };
      const activePage = () => {
        const s = get();
        return s.doc.pages.find((p) => p.id === s.activePageId) ?? s.doc.pages[0];
      };

      return {
        doc: initialDoc,
        activePageId: initialDoc.pages[0].id,
        selectedIds: [],
        editingId: null,
        zoom: 0.5,
        guides: [],
        clipboard: [],
        pasteCount: 0,
        railTab: "elements",
        drawerOpen: true,
        showStrip: true,
        presenting: false,
        saveState: "saved",
        uploads: [],
        sidePanel: null,
        drawing: false,
        brush: "pen",
        brushes: structuredClone(DEFAULT_BRUSHES),
        recents: [],

        loadDocument: (doc) => {
          set({ doc, activePageId: doc.pages[0].id, selectedIds: [], editingId: null });
          useEditor.temporal.getState().clear();
        },
        newDocument: (w, h) => get().loadDocument(createDocument(w, h)),
        setTitle: (title) => set((s) => ({ doc: touch({ ...s.doc, title }) })),
        setPageSize: (width, height) => set((s) => ({ doc: touch({ ...s.doc, size: { width, height } }) })),

        addElement: (el, select = true) => {
          const page = activePage();
          mapPage(page.id, (p) => ({ ...p, elements: [...p.elements, el] }));
          if (select) set({ selectedIds: [el.id], editingId: null });
        },
        addElements: (els) => {
          const page = activePage();
          mapPage(page.id, (p) => ({ ...p, elements: [...p.elements, ...els] }));
          set({ selectedIds: els.map((e) => e.id), editingId: null });
        },
        updateElements: (ids, patch, opts) => {
          if (!ids.length) return;
          const idSet = new Set(ids);
          const page = activePage();
          mapPage(
            page.id,
            (p) => ({
              ...p,
              elements: p.elements.map((e) => {
                if (!idSet.has(e.id)) return e;
                const delta = typeof patch === "function" ? patch(e) : patch;
                return { ...e, ...delta } as EditorElement;
              }),
            }),
            opts?.silent || shouldCoalesce(opts?.coalesce && `${opts.coalesce}:${ids.join(",")}`),
          );
        },
        deleteSelected: () => {
          const { selectedIds } = get();
          if (!selectedIds.length) return;
          const ids = new Set(selectedIds);
          const page = activePage();
          mapPage(page.id, (p) => ({ ...p, elements: p.elements.filter((e) => !ids.has(e.id) || e.locked) }));
          set({ selectedIds: [], editingId: null });
        },
        deleteElements: (ids) => {
          if (!ids.length) return;
          const set_ = new Set(ids);
          const page = activePage();
          if (!page.elements.some((e) => set_.has(e.id) && !e.locked)) return;
          mapPage(page.id, (p) => ({ ...p, elements: p.elements.filter((e) => !set_.has(e.id) || e.locked) }));
          set((s) => ({ selectedIds: s.selectedIds.filter((x) => !set_.has(x)) }));
        },
        duplicateSelected: () => {
          const page = activePage();
          const ids = new Set(get().selectedIds);
          const copies = page.elements.filter((e) => ids.has(e.id)).map((e) => ({ ...cloneElement(e, 24, 24), locked: false }));
          if (copies.length) get().addElements(copies);
        },
        copySelected: () => {
          const page = activePage();
          const ids = new Set(get().selectedIds);
          const els = page.elements.filter((e) => ids.has(e.id)).map((e) => structuredClone(e));
          if (els.length) set({ clipboard: els, pasteCount: 0 });
          return els;
        },
        pasteElements: (els) => {
          const source = els ?? get().clipboard;
          if (!source.length) return;
          const n = get().pasteCount + 1;
          const copies = source.map((e) => ({ ...cloneElement(e, 24 * n, 24 * n), locked: false }));
          set({ pasteCount: n });
          get().addElements(copies);
        },
        nudgeSelected: (dx, dy) => {
          const { selectedIds } = get();
          if (!selectedIds.length) return;
          const now = Date.now();
          const coalesce = now - lastNudgeAt < 700;
          lastNudgeAt = now;
          get().updateElements(
            selectedIds,
            (e) => (e.locked ? {} : { x: e.x + dx, y: e.y + dy }),
            { silent: coalesce },
          );
        },
        reorderSelected: (dir) => {
          const ids = new Set(get().selectedIds);
          if (!ids.size) return;
          const page = activePage();
          mapPage(page.id, (p) => {
            const els = [...p.elements];
            const sel = els.filter((e) => ids.has(e.id));
            const rest = els.filter((e) => !ids.has(e.id));
            if (dir === "front") return { ...p, elements: [...rest, ...sel] };
            if (dir === "back") return { ...p, elements: [...sel, ...rest] };
            if (dir === "forward") {
              for (let i = els.length - 2; i >= 0; i--)
                if (ids.has(els[i].id) && !ids.has(els[i + 1].id)) [els[i], els[i + 1]] = [els[i + 1], els[i]];
            } else {
              for (let i = 1; i < els.length; i++)
                if (ids.has(els[i].id) && !ids.has(els[i - 1].id)) [els[i], els[i - 1]] = [els[i - 1], els[i]];
            }
            return { ...p, elements: els };
          });
        },

        addPage: (afterId) => {
          const page = createPage();
          set((s) => {
            const idx = afterId ? s.doc.pages.findIndex((p) => p.id === afterId) : s.doc.pages.length - 1;
            const pages = [...s.doc.pages];
            pages.splice(idx + 1, 0, page);
            return { doc: touch({ ...s.doc, pages }), activePageId: page.id, selectedIds: [] };
          });
        },
        duplicatePage: (pageId) => {
          set((s) => {
            const idx = s.doc.pages.findIndex((p) => p.id === pageId);
            if (idx < 0) return {};
            const copy = clonePage(s.doc.pages[idx]);
            const pages = [...s.doc.pages];
            pages.splice(idx + 1, 0, copy);
            return { doc: touch({ ...s.doc, pages }), activePageId: copy.id, selectedIds: [] };
          });
        },
        deletePage: (pageId) => {
          set((s) => {
            if (s.doc.pages.length <= 1) return {};
            const idx = s.doc.pages.findIndex((p) => p.id === pageId);
            const pages = s.doc.pages.filter((p) => p.id !== pageId);
            const next = pages[Math.max(0, idx - 1)];
            return {
              doc: touch({ ...s.doc, pages }),
              activePageId: s.activePageId === pageId ? next.id : s.activePageId,
              selectedIds: [],
            };
          });
        },
        movePage: (pageId, toIndex) => {
          set((s) => {
            const pages = [...s.doc.pages];
            const from = pages.findIndex((p) => p.id === pageId);
            if (from < 0 || from === toIndex) return {};
            const [p] = pages.splice(from, 1);
            pages.splice(Math.max(0, Math.min(pages.length, toIndex)), 0, p);
            return { doc: touch({ ...s.doc, pages }) };
          });
        },
        updatePage: (pageId, patch, opts) =>
          mapPage(pageId, (p) => ({ ...p, ...patch }), opts?.silent || shouldCoalesce(opts?.coalesce && `${opts.coalesce}:${pageId}`)),
        applyTemplatePages: (pages, mode) => {
          const fresh = pages.map(clonePage);
          set((s) => {
            const all = [...s.doc.pages];
            const idx = all.findIndex((p) => p.id === s.activePageId);
            if (mode === "replace-current") all.splice(idx, 1, ...fresh);
            else all.splice(idx + 1, 0, ...fresh);
            return { doc: touch({ ...s.doc, pages: all }), activePageId: fresh[0].id, selectedIds: [], editingId: null };
          });
        },

        setActivePage: (pageId) => set({ activePageId: pageId, selectedIds: [], editingId: null }),
        select: (ids) => set((s) => ({ selectedIds: ids, editingId: ids.includes(s.editingId ?? "") ? s.editingId : null })),
        toggleSelect: (id) =>
          set((s) => ({
            selectedIds: s.selectedIds.includes(id) ? s.selectedIds.filter((x) => x !== id) : [...s.selectedIds, id],
            editingId: null,
          })),
        setEditing: (id) => set({ editingId: id, selectedIds: id ? [id] : get().selectedIds }),
        setZoom: (zoom) => set({ zoom: clampZoom(zoom) }),
        setGuides: (guides) => set({ guides }),
        setRailTab: (tab) =>
          set((s) => ({
            railTab: tab,
            // With a side panel open, clicking any tab (even the current one) returns to tab content.
            drawerOpen: s.sidePanel ? true : s.railTab === tab ? !s.drawerOpen : true,
            sidePanel: null,
            drawing: false,
          })),
        setDrawerOpen: (open) => set((s) => ({ drawerOpen: open, sidePanel: open ? s.sidePanel : null })),
        setShowStrip: (show) => set({ showStrip: show }),
        setPresenting: (presenting) => set({ presenting, selectedIds: [], editingId: null }),
        setSaveState: (saveState) => set({ saveState }),
        addUpload: (u) => set((s) => ({ uploads: [u, ...s.uploads] })),
        setSidePanel: (sidePanel) => set({ sidePanel, drawerOpen: sidePanel ? true : get().drawerOpen, drawing: false }),
        setDrawing: (drawing) =>
          set(drawing ? { drawing, drawerOpen: false, sidePanel: null, selectedIds: [], editingId: null } : { drawing }),
        setBrush: (brush) => set({ brush }),
        updateBrush: (brush, patch) => set((s) => ({ brushes: { ...s.brushes, [brush]: { ...s.brushes[brush], ...patch } } })),
        pushRecent: (item) => set((s) => ({ recents: [item, ...s.recents.filter((r) => r.key !== item.key)].slice(0, 8) })),

        beginGesture: () => {
          const t = useEditor.temporal.getState();
          if (gestureStartDoc) return;
          gestureStartDoc = get().doc;
          t.pause();
        },
        endGesture: () => {
          const start = gestureStartDoc;
          gestureStartDoc = null;
          const t = useEditor.temporal.getState();
          const final = get().doc;
          if (start && final !== start) {
            // Re-apply the start state while paused, then commit the final
            // state as a single history step.
            set({ doc: start });
            t.resume();
            set({ doc: final });
          } else {
            t.resume();
          }
          set({ guides: [] });
        },
      };
    },
    {
      limit: HISTORY_LIMIT,
      partialize: (s) => ({ doc: s.doc }),
      equality: (a, b) => a.doc === b.doc,
    },
  ),
);

/** Run a state update without recording it in history. */
export function withoutHistory(fn: () => void) {
  const t = useEditor.temporal.getState();
  if (!t.isTracking) return fn();
  t.pause();
  try {
    fn();
  } finally {
    t.resume();
  }
}

export const undo = () => useEditor.temporal.getState().undo();
export const redo = () => useEditor.temporal.getState().redo();

export function useHistory() {
  const canUndo = useStore(useEditor.temporal, (t) => t.pastStates.length > 0);
  const canRedo = useStore(useEditor.temporal, (t) => t.futureStates.length > 0);
  return { canUndo, canRedo };
}

/** Selectors */
export const useActivePage = () =>
  useEditor((s) => s.doc.pages.find((p) => p.id === s.activePageId) ?? s.doc.pages[0]);

export function getActivePage(): Page {
  const s = useEditor.getState();
  return s.doc.pages.find((p) => p.id === s.activePageId) ?? s.doc.pages[0];
}

export function getSelectedElements(): EditorElement[] {
  const s = useEditor.getState();
  const ids = new Set(s.selectedIds);
  return getActivePage().elements.filter((e) => ids.has(e.id));
}
