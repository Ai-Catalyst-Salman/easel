"use client";

import { getSelectedElements, useEditor } from "@/store/editor";
import type { EditorElement, TextEffectKind, TextElement } from "@/lib/schema";
import { makeEffect } from "@/lib/schema";
import { fontStack, hasBold, hasItalic, loadFont, nearestWeight } from "@/lib/fonts";
import { setListType, type ListType } from "@/lib/lists";

/**
 * Editor actions shared by panels and toolbars. Every function performs a
 * single store update so it lands as one undo step.
 */

export const selectedText = (): TextElement[] => getSelectedElements().filter((e): e is TextElement => e.type === "text");

/** Slider drags: one history step from pointer-down to pointer-up (wherever it ends). */
export function sliderGesture(phase: "begin" | "end") {
  const s = useEditor.getState();
  if (phase === "end") return s.endGesture();
  s.beginGesture();
  window.addEventListener("pointerup", () => useEditor.getState().endGesture(), { once: true });
}

/**
 * Apply a colour to the selection: text colour, shape fill (stroke for lines),
 * icon tint, drawing stroke; with nothing selected, the page background.
 */
export function applyColor(color: string, opts?: { coalesce?: string }) {
  const s = useEditor.getState();
  const sel = getSelectedElements();
  if (!sel.length) {
    s.updatePage(s.activePageId, { background: color }, opts);
    return;
  }
  s.updateElements(
    sel.map((e) => e.id),
    (e): Partial<EditorElement> => {
      switch (e.type) {
        case "text":
          return { color };
        case "shape":
          return e.shape === "line" || e.shape === "arrow" || e.shape === "divider" ? { stroke: color } : { fill: color, gradient: undefined };
        case "svg":
          return e.recolor ? { color } : {};
        case "path":
          return { stroke: color };
        default:
          return {};
      }
    },
    opts,
  );
}

/** Load a Google font, then apply it (optionally a specific weight) to the selected text in one step. */
export async function applyFont(family: string, weight?: number) {
  const targets = selectedText();
  if (!targets.length) return;
  const stack = fontStack(family);
  await Promise.all(targets.map((t) => loadFont(stack, nearestWeight(stack, weight ?? t.fontWeight), t.italic && hasItalic(stack))));
  const ids = targets.map((t) => t.id);
  useEditor.getState().updateElements(ids, (e) =>
    e.type === "text"
      ? {
          fontFamily: stack,
          fontWeight: weight ?? (hasBold(stack) || e.fontWeight < 600 ? nearestWeight(stack, e.fontWeight) : nearestWeight(stack, 400)),
          italic: e.italic && hasItalic(stack),
        }
      : {},
  );
}

/** Switch the style effect (toggle off when it is already active). */
export function toggleEffect(kind: Exclude<TextEffectKind, "none">) {
  const targets = selectedText();
  if (!targets.length) return;
  const active = targets[0].effect.kind === kind;
  useEditor.getState().updateElements(
    targets.map((t) => t.id),
    { effect: active ? { kind: "none" } : makeEffect(kind) },
  );
}

export function removeEffect() {
  const targets = selectedText();
  if (targets.length) useEditor.getState().updateElements(targets.map((t) => t.id), { effect: { kind: "none" } });
}

/** Patch the active effect's parameters (keeps the kind). */
export function updateEffect(patch: Record<string, unknown>, coalesce?: string) {
  const targets = selectedText();
  if (!targets.length) return;
  useEditor.getState().updateElements(
    targets.map((t) => t.id),
    (e) => (e.type === "text" && e.effect.kind !== "none" ? { effect: makeEffect(e.effect.kind, { ...e.effect, ...patch }) } : {}),
    { coalesce },
  );
}

export function setCurve(curve: number, coalesce?: string) {
  const targets = selectedText();
  if (targets.length) useEditor.getState().updateElements(targets.map((t) => t.id), { curve: Math.round(curve) }, { coalesce });
}

export function applyList(type: ListType) {
  const targets = selectedText();
  if (!targets.length) return;
  useEditor.getState().updateElements(
    targets.map((t) => t.id),
    (e) => (e.type === "text" ? { listType: type, html: setListType(e.html, type) } : {}),
  );
}
