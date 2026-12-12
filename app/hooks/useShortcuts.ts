"use client";

import { useEffect } from "react";
import { useEditor, undo, redo, getActivePage, getSelectedElements } from "@/store/editor";
import { CLIPBOARD_MIME, CLIPBOARD_TEXT_PREFIX, parseClipboardElements } from "@/lib/io";
import { getMediaStore } from "@/lib/media";
import { finishCrop } from "@/components/editor/imageActions";
import { createImage, createText } from "@/lib/factory";
import { escapeText } from "@/lib/sanitize";
import { stageApi } from "@/components/editor/stageApi";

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
          if (s.drawing) s.setDrawing(false);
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
