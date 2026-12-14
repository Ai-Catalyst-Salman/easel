"use client";

import { useEffect } from "react";
import { useEditor, undo, redo, getActivePage, getSelectedElements } from "@/store/editor";
import { CLIPBOARD_MIME, CLIPBOARD_TEXT_PREFIX, parseClipboardElements } from "@/lib/io";
import { getMediaStore } from "@/lib/media";
import { finishCrop } from "@/components/editor/imageActions";
import { createImage, createText } from "@/lib/factory";
import { escapeText } from "@/lib/sanitize";
import { stageApi } from "@/components/editor/stageApi";
import { openCommentComposer } from "@/components/editor/ProButtons";
import { clearSlot, startCellEdit } from "@/components/editor/dataActions";
import { colsOf, expandRange, rowsOf, stepCell, mergeCovering } from "@/lib/table";

/** Keys while table cells are selected (not editing). Returns true when handled. */
function handleCellKeys(e: KeyboardEvent): boolean {
  const s = useEditor.getState();
  const sel = s.cellSel!;
  const t = getActivePage().elements.find((x) => x.id === sel.id);
  if (t?.type !== "table") {
    s.setCellSel(null);
    return false;
  }
  const { r0, c0, r1, c1 } = sel.range;
  const one = (r: number, c: number) => {
    const m = mergeCovering(t, r, c);
    const rr = m ? m.r : r;
    const cc = m ? m.c : c;
    s.setCellSel({ id: t.id, range: { r0: rr, c0: cc, r1: rr, c1: cc } });
  };
  switch (e.key) {
    case "Escape":
      e.preventDefault();
      s.setCellSel(null);
      return true;
    case "Enter":
    case "F2":
      e.preventDefault();
      if (!t.locked) startCellEdit(t.id, Math.min(r0, r1), Math.min(c0, c1));
      return true;
    case "Tab": {
      e.preventDefault();
      const next = stepCell(t, r1, c1, e.shiftKey ? -1 : 1);
      if (next) one(next.r, next.c);
      return true;
    }
    case "Delete":
    case "Backspace": {
      e.preventDefault();
      if (t.locked) return true;
      const n = expandRange(t, sel.range);
      const cells = t.cells.map((row, r) => row.map((c, k) => (r >= n.r0 && r <= n.r1 && k >= n.c0 && k <= n.c1 ? { ...c, text: "" } : c)));
      s.updateElements([t.id], { cells });
      return true;
    }
    case "ArrowUp":
    case "ArrowDown":
    case "ArrowLeft":
    case "ArrowRight": {
      e.preventDefault();
      const dr = e.key === "ArrowUp" ? -1 : e.key === "ArrowDown" ? 1 : 0;
      const dc = e.key === "ArrowLeft" ? -1 : e.key === "ArrowRight" ? 1 : 0;
      const m = mergeCovering(t, r1, c1);
      // Step past the far edge of a merged block.
      const fromR = dr > 0 && m ? m.r + m.rs - 1 : r1;
      const fromC = dc > 0 && m ? m.c + m.cs - 1 : c1;
      const r = Math.max(0, Math.min(rowsOf(t) - 1, fromR + dr));
      const c = Math.max(0, Math.min(colsOf(t) - 1, fromC + dc));
      if (e.shiftKey) s.setCellSel({ id: t.id, range: { r0, c0, r1: r, c1: c } });
      else one(r, c);
      return true;
    }
  }
  return false;
}

function isTypingTarget(t: EventTarget | null): boolean {
  if (!(t instanceof HTMLElement)) return false;
  if (t.isContentEditable) return true;
  const tag = t.tagName;
  if (tag === "TEXTAREA" || tag === "SELECT") return true;
  if (tag === "INPUT") {
    const type = (t as HTMLInputElement).type;
    return !["range", "color", "checkbox", "radio", "button"].includes(type);
  }
  return false;
}

function center(): [number, number] {
  const { width, height } = useEditor.getState().doc.size;
  return stageApi.visibleCenter() ?? [width / 2, height / 2];
}

export function useShortcuts() {
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const s = useEditor.getState();
      if (s.presenting || isTypingTarget(e.target)) return;
      const mod = e.ctrlKey || e.metaKey;
      const key = e.key.toLowerCase();

      // Crop mode: Enter applies, Esc cancels; other editing keys are inert (parity §3).
      if (s.crop) {
        if (e.key === "Enter" || e.key === "Escape") {
          e.preventDefault();
          finishCrop(e.key === "Enter");
        }
        return;
      }
      // Frame pan mode: Enter / Esc leave it.
      if (s.panId && (e.key === "Enter" || e.key === "Escape")) {
        e.preventDefault();
        s.setPanId(null);
        return;
      }

      // Batch 4A: copy style (Ctrl+Alt+C) and comment (Ctrl+Alt+N), matching the element More menu.
      if (mod && e.altKey && (key === "c" || e.code === "KeyC")) {
        e.preventDefault();
        if (s.styleSource) s.cancelCopyStyle();
        else s.armCopyStyle();
        return;
      }
      if (mod && e.altKey && (key === "n" || e.code === "KeyN")) {
        e.preventDefault();
        openCommentComposer();
        return;
      }

      if (mod && key === "z") {
        e.preventDefault();
        if (e.shiftKey) redo();
        else undo();
        return;
      }
      if (mod && key === "y") {
        e.preventDefault();
        redo();
        return;
      }
      if (mod && key === "d") {
        e.preventDefault();
        s.duplicateSelected();
        return;
      }
      if (mod && key === "a") {
        e.preventDefault();
        s.select(getActivePage().elements.map((el) => el.id));
        return;
      }
      if (mod && (e.key === "]" || e.key === "[")) {
        e.preventDefault();
        s.reorderSelected(e.key === "]" ? (e.shiftKey ? "front" : "forward") : e.shiftKey ? "back" : "backward");
        return;
      }
      if (mod) return; // leave other browser shortcuts alone (copy/paste handled by clipboard events)

      if (e.shiftKey && !e.altKey && e.code === "KeyR") {
        e.preventDefault();
        s.setView({ rulers: !s.view.rulers });
        return;
      }
      if (s.gridView && e.key !== "Escape") return; // grid view handles its own keys

      // Batch 4B: a table cell selection takes the editing keys.
      if (s.cellSel && !mod && handleCellKeys(e)) return;
      // A selected grid slot: Delete clears it, Esc deselects it.
      if (s.slotSel && !mod && (e.key === "Delete" || e.key === "Backspace" || e.key === "Escape")) {
        e.preventDefault();
        if (e.key === "Escape") s.setSlotSel(null);
        else {
          const g = getActivePage().elements.find((x) => x.id === s.slotSel!.id);
          if (g?.type === "grid" && g.slots[s.slotSel.index]) clearSlot(g.id, s.slotSel.index);
          else s.deleteSelected();
        }
        return;
      }

      switch (e.key) {
        case "Delete":
        case "Backspace":
          if (s.selectedIds.length) {
            e.preventDefault();
            s.deleteSelected();
          }
          break;
        case "ArrowUp":
        case "ArrowDown":
        case "ArrowLeft":
        case "ArrowRight": {
          if (!s.selectedIds.length) return;
          e.preventDefault();
          const step = e.shiftKey ? 10 : 1;
          const dx = e.key === "ArrowLeft" ? -step : e.key === "ArrowRight" ? step : 0;
          const dy = e.key === "ArrowUp" ? -step : e.key === "ArrowDown" ? step : 0;
          s.nudgeSelected(dx, dy);
          break;
        }
        case "Escape":
          if (s.styleSource) s.cancelCopyStyle();
          else if (s.gridView) s.setGridView(false);
          else if (s.comments) s.setComments(null);
          else if (s.drawing) s.setDrawing(false);
          else if (s.sidePanel) s.setSidePanel(null);
          else s.select([]);
          break;
        case "Enter": {
          const sel = getSelectedElements();
          if (sel.length === 1 && sel[0].type === "text" && !sel[0].locked) {
            e.preventDefault();
            s.setEditing(sel[0].id);
          }
          break;
        }
      }
    };

    const writeClipboard = (e: ClipboardEvent) => {
      const els = useEditor.getState().copySelected();
      if (!els.length || !e.clipboardData) return false;
      e.preventDefault();
      const json = JSON.stringify(els);
      e.clipboardData.setData(CLIPBOARD_MIME, json);
      e.clipboardData.setData("text/plain", CLIPBOARD_TEXT_PREFIX + json);
      return true;
    };

    const onCopy = (e: ClipboardEvent) => {
      if (isTypingTarget(e.target) || useEditor.getState().presenting) return;
      writeClipboard(e);
    };
    const onCut = (e: ClipboardEvent) => {
      if (isTypingTarget(e.target) || useEditor.getState().presenting) return;
      if (writeClipboard(e)) useEditor.getState().deleteSelected();
    };
    const onPaste = async (e: ClipboardEvent) => {
      const s = useEditor.getState();
      if (isTypingTarget(e.target) || s.presenting) return;
      const data = e.clipboardData;
      if (!data) return;
      e.preventDefault();

      const files = Array.from(data.files).filter((f) => f.type.startsWith("image/"));
      if (files.length) {
        const [cx, cy] = center();
        for (const f of files) {
          try {
            const img = await getMediaStore().put(f);
            s.addUpload(img);
            s.addElement(createImage(img.src, img.width, img.height, cx, cy, s.doc.size.width, s.doc.size.height));
          } catch {
            /* skip */
          }
        }
        return;
      }
      const custom = data.getData(CLIPBOARD_MIME);
      const text = data.getData("text/plain");
      const els = (custom && parseClipboardElements(custom)) || (text.startsWith(CLIPBOARD_TEXT_PREFIX) && parseClipboardElements(text)) || null;
      if (els && els.length) {
        s.pasteElements(els);
        return;
      }
      if (text.trim()) {
        const [cx, cy] = center();
        const el = createText("body", cx, cy, text.trim());
        s.addElement({ ...el, html: escapeText(text.trim()).replace(/\n/g, "<br>") });
        return;
      }
      s.pasteElements();
    };

    window.addEventListener("keydown", onKeyDown);
    document.addEventListener("copy", onCopy);
    document.addEventListener("cut", onCut);
    document.addEventListener("paste", onPaste);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      document.removeEventListener("copy", onCopy);
      document.removeEventListener("cut", onCut);
      document.removeEventListener("paste", onPaste);
    };
  }, []);
}
