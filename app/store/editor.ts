"use client";

import { create } from "zustand";
import { temporal } from "zundo";
import { useStore } from "zustand";
import type { EditorDocument, EditorElement, Page } from "@/lib/schema";
import { clonePage, cloneElement, createDocument, createPage } from "@/lib/factory";
import type { Guide } from "@/lib/geometry";
import { DEFAULT_BRUSHES, type Brush, type BrushSettings } from "@/lib/draw";
import type { Rect } from "@/lib/imageFilters";
import type { MediaAsset } from "@/lib/media";
import type { RulerGuide } from "@/lib/schema";
import type { Unit } from "@/lib/units";
import { resizeDocument } from "@/lib/resize";
import { extractStyle, stylePatch, type CopiedStyle } from "@/lib/copyStyle";
import { DEFAULT_TIMER_MS, type TimerState } from "@/lib/presenter";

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

/** Contextual panels that take over the drawer slot (parity spec §0, batch 3 §2-3). */
/** Batch 4C adds "animate" (element / page animations) and "transition" (page transitions). */
export type SidePanel = "effects" | "font" | "image" | "crop" | "notes" | "shadow" | "chart" | "animate" | "transition" | null;

/** Batch 4B: table cell selection / editing and grid slot selection (UI only). */
export interface CellSel {
  id: string;
  range: { r0: number; c0: number; r1: number; c1: number };
}
export interface CellEdit {
  id: string;
  r: number;
  c: number;
}
export interface SlotSel {
  id: string;
  index: number;
}

/** View preferences (batch 4A §1, §4): persisted per browser, never in the document or exports. */
export interface ViewPrefs {
  rulers: boolean;
  margins: boolean;
  bleed: boolean;
  unit: Unit;
  notesSize: "small" | "medium" | "large";
}
export const DEFAULT_VIEW: ViewPrefs = { rulers: false, margins: false, bleed: false, unit: "px", notesSize: "medium" };

/** Comment card state: a thread being read, or a composer for an element ("" = the page). */
export interface CommentUi {
  threadId: string | null;
  composeFor: string | null;
}

/** Live crop draft (batch 3 §3): local, unrotated, displayed-orientation rects. Not in history. */
export interface CropSession {
  id: string;
  frame: Rect;
  box: Rect;
  ratio: string;
}

export type TemplateApplyMode = "replace-current" | "insert-after" | "append" | "replace-all" | "append-all";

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
  uploads: MediaAsset[];
  sidePanel: SidePanel;
  crop: CropSession | null;
  /** Frame (or grid, with slotSel) whose image is being panned/zoomed inside its mask. */
  panId: string | null;
  cellSel: CellSel | null;
  cellEdit: CellEdit | null;
  slotSel: SlotSel | null;
  drawing: boolean;
  brush: Brush;
  brushes: Record<Brush, BrushSettings>;
  recents: RecentItem[];
  view: ViewPrefs;
  /** Armed copy-style snapshot (format painter); null when inactive. */
  styleSource: CopiedStyle | null;
  gridView: boolean;
  timer: TimerState & { visible: boolean };
  comments: CommentUi | null;
  /** Batch 4C: which tab of the Animate panel shows while an element is selected. */
  animateTab: "page" | "element";
  /** Batch 4C: page whose outgoing transition the Transitions panel edits. */
  transitionPageId: string | null;

  // ---- Document actions ----
  loadDocument: (doc: EditorDocument) => void;
  newDocument: (width?: number, height?: number) => void;
  setTitle: (title: string) => void;
  setPageSize: (width: number, height: number) => void;
  /** Magic resize: page size + optional uniform content scaling, one history step. */
  resizeDesign: (width: number, height: number, scaleContent: boolean) => void;
  /** Replace one page through a pure mapper as one history step (comments, guides). */
  editPage: (pageId: string, fn: (p: Page) => Page, opts?: { silent?: boolean }) => void;
  /** Replace every page through a pure mapper as one history step (apply to all pages). */
  editPages: (fn: (p: Page, index: number, all: Page[]) => Page, opts?: { coalesce?: string }) => void;
  addRulerGuides: (guides: RulerGuide[]) => void;
  moveRulerGuide: (id: string, pos: number) => void;
  removeRulerGuide: (id: string) => void;
  clearRulerGuides: () => void;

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
  /**
   * Apply template pages as ONE history step. Single page: "replace-current"
   * or "insert-after" ("append" is an alias). Whole template: "replace-all" or
   * "append-all". `size` adopts the template's page size in the same step.
   */
  applyTemplatePages: (pages: Page[], mode: TemplateApplyMode, size?: { width: number; height: number }) => void;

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
  addUpload: (u: MediaAsset) => void;
  setSidePanel: (panel: SidePanel) => void;
  setCrop: (crop: CropSession | null) => void;
  setPanId: (id: string | null) => void;
  setDrawing: (on: boolean) => void;
  setBrush: (brush: Brush) => void;
  updateBrush: (brush: Brush, patch: Partial<BrushSettings>) => void;
  pushRecent: (item: RecentItem) => void;
  setView: (patch: Partial<ViewPrefs>) => void;
  armCopyStyle: () => boolean;
  cancelCopyStyle: () => void;
  /** Paste the armed style onto an element (one history step) and disarm. */
  applyCopiedStyle: (targetId: string) => boolean;
  setGridView: (on: boolean) => void;
  setTimer: (patch: Partial<TimerState & { visible: boolean }>) => void;
  setComments: (ui: CommentUi | null) => void;
  setCellSel: (sel: CellSel | null) => void;
  setCellEdit: (edit: CellEdit | null) => void;
  setSlotSel: (sel: SlotSel | null) => void;
  /** Open the Animate panel (element tab when something is selected, else page animations). */
  openAnimate: () => void;
  setAnimateTab: (tab: "page" | "element") => void;
  /** Open the Transitions panel for the gap after this page. */
  openTransitions: (pageId: string) => void;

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
        crop: null,
        panId: null,
        drawing: false,
        brush: "pen",
        brushes: structuredClone(DEFAULT_BRUSHES),
        recents: [],
        view: { ...DEFAULT_VIEW },
        styleSource: null,
        gridView: false,
        timer: { durationMs: DEFAULT_TIMER_MS, remainingMs: DEFAULT_TIMER_MS, startedAt: null, visible: false },
        comments: null,
        cellSel: null,
        cellEdit: null,
        slotSel: null,
        animateTab: "element",
        transitionPageId: null,

        loadDocument: (doc) => {
          set({ doc, activePageId: doc.pages[0].id, selectedIds: [], editingId: null, styleSource: null, comments: null });
          useEditor.temporal.getState().clear();
        },
        newDocument: (w, h) => get().loadDocument(createDocument(w, h)),
        setTitle: (title) => set((s) => ({ doc: touch({ ...s.doc, title }) })),
        setPageSize: (width, height) => set((s) => ({ doc: touch({ ...s.doc, size: { width, height } }) })),
        resizeDesign: (width, height, scaleContent) => {
          const next = resizeDocument(get().doc, width, height, scaleContent);
          if (next !== get().doc) set({ doc: touch(next), crop: null, panId: null });
        },
        editPage: (pageId, fn, opts) => mapPage(pageId, fn, opts?.silent),
        editPages: (fn, opts) => {
          const run = () => set((s) => ({ doc: touch({ ...s.doc, pages: s.doc.pages.map((p, i, all) => fn(p, i, all)) }) }));
          if (shouldCoalesce(opts?.coalesce && `pages:${opts.coalesce}`)) withoutHistory(run);
          else run();
        },
        addRulerGuides: (guides) => {
          if (!guides.length) return;
          mapPage(activePage().id, (p) => ({ ...p, guides: [...(p.guides ?? []), ...guides] }));
        },
        moveRulerGuide: (id, pos) =>
          mapPage(activePage().id, (p) => ({ ...p, guides: (p.guides ?? []).map((g) => (g.id === id ? { ...g, pos: Math.round(pos * 100) / 100 } : g)) })),
        removeRulerGuide: (id) => {
          const page = activePage();
          if (!(page.guides ?? []).some((g) => g.id === id)) return;
          mapPage(page.id, (p) => ({ ...p, guides: (p.guides ?? []).filter((g) => g.id !== id) }));
        },
        clearRulerGuides: () => {
          const page = activePage();
          if (!(page.guides ?? []).length) return;
          mapPage(page.id, (p) => ({ ...p, guides: [] }));
        },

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
        applyTemplatePages: (pages, mode, size) => {
          if (!pages.length) return;
          const fresh = pages.map(clonePage);
          set((s) => {
            let all = [...s.doc.pages];
            const idx = Math.max(0, all.findIndex((p) => p.id === s.activePageId));
            if (mode === "replace-all") all = fresh;
            else if (mode === "append-all") all.push(...fresh);
            else if (mode === "replace-current") all.splice(idx, 1, ...fresh);
            else all.splice(idx + 1, 0, ...fresh);
            return {
              doc: touch({ ...s.doc, pages: all, size: size ? { ...size } : s.doc.size }),
              activePageId: fresh[0].id,
              selectedIds: [],
              editingId: null,
              crop: null,
              panId: null,
            };
          });
        },

        setActivePage: (pageId) =>
          set((s) => ({
            activePageId: pageId,
            selectedIds: [],
            editingId: null,
            crop: null,
            panId: null,
            cellSel: null,
            cellEdit: null,
            slotSel: null,
            sidePanel: s.sidePanel === "crop" || s.sidePanel === "chart" ? null : s.sidePanel,
          })),
        select: (ids) =>
          set((s) => {
            const keepCrop = !!s.crop && ids.includes(s.crop.id);
            return {
              selectedIds: ids,
              editingId: ids.includes(s.editingId ?? "") ? s.editingId : null,
              panId: s.panId && ids.includes(s.panId) ? s.panId : null,
              crop: keepCrop ? s.crop : null,
              cellSel: s.cellSel && ids.length === 1 && ids[0] === s.cellSel.id ? s.cellSel : null,
              cellEdit: s.cellEdit && ids.length === 1 && ids[0] === s.cellEdit.id ? s.cellEdit : null,
              slotSel: s.slotSel && ids.length === 1 && ids[0] === s.slotSel.id ? s.slotSel : null,
              sidePanel: (!keepCrop && s.sidePanel === "crop") || (s.sidePanel === "chart" && !ids.length) ? null : s.sidePanel,
            };
          }),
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
            crop: null,
          })),
        setDrawerOpen: (open) => set((s) => ({ drawerOpen: open, sidePanel: open ? s.sidePanel : null, crop: open ? s.crop : null })),
        setShowStrip: (show) => set({ showStrip: show }),
        setPresenting: (presenting) => set({ presenting, selectedIds: [], editingId: null }),
        setSaveState: (saveState) => set({ saveState }),
        addUpload: (u) => set((s) => ({ uploads: [u, ...s.uploads] })),
        setSidePanel: (sidePanel) =>
          set((s) => ({ sidePanel, drawerOpen: sidePanel ? true : s.drawerOpen, drawing: false, crop: sidePanel === "crop" ? s.crop : null })),
        setCrop: (crop) => set({ crop }),
        setPanId: (panId) => set({ panId }),
        setDrawing: (drawing) =>
          set(drawing ? { drawing, drawerOpen: false, sidePanel: null, selectedIds: [], editingId: null } : { drawing }),
        setBrush: (brush) => set({ brush }),
        updateBrush: (brush, patch) => set((s) => ({ brushes: { ...s.brushes, [brush]: { ...s.brushes[brush], ...patch } } })),
        pushRecent: (item) => set((s) => ({ recents: [item, ...s.recents.filter((r) => r.key !== item.key)].slice(0, 8) })),
        setView: (patch) => set((s) => ({ view: { ...s.view, ...patch } })),
        armCopyStyle: () => {
          const ids = get().selectedIds;
          if (ids.length !== 1) return false;
          const el = activePage().elements.find((e) => e.id === ids[0]);
          if (!el) return false;
          set({ styleSource: extractStyle(el), editingId: null });
          return true;
        },
        cancelCopyStyle: () => set({ styleSource: null }),
        applyCopiedStyle: (targetId) => {
          const style = get().styleSource;
          const el = activePage().elements.find((e) => e.id === targetId);
          if (!style || !el || el.locked) return false;
          get().updateElements([targetId], stylePatch(style, el));
          set({ styleSource: null, selectedIds: [targetId], editingId: null });
          return true;
        },
        setGridView: (gridView) =>
          set(gridView ? { gridView, selectedIds: [], editingId: null, crop: null, panId: null, drawing: false, styleSource: null, comments: null } : { gridView }),
        setTimer: (patch) => set((s) => ({ timer: { ...s.timer, ...patch } })),
        setComments: (comments) => set({ comments }),
        setCellSel: (cellSel) => set({ cellSel }),
        setCellEdit: (cellEdit) => set(cellEdit ? { cellEdit, selectedIds: [cellEdit.id], editingId: null } : { cellEdit }),
        setSlotSel: (slotSel) => set({ slotSel }),
        openAnimate: () =>
          set((s) => ({ sidePanel: "animate", drawerOpen: true, drawing: false, crop: null, animateTab: s.selectedIds.length ? "element" : "page" })),
        setAnimateTab: (animateTab) => set({ animateTab }),
        openTransitions: (pageId) =>
          set({ sidePanel: "transition", transitionPageId: pageId, drawerOpen: true, drawing: false, crop: null }),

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
