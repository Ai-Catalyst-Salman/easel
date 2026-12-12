"use client";

import { useMemo, useState } from "react";
import { useEditor } from "@/store/editor";
import { createPage, createShape, createText } from "@/lib/factory";
import type { EditorElement, Page } from "@/lib/schema";
import { ScaledPage } from "../PageView";

/**
 * Original starter layouts, generated for the current page size.
 * All layouts are written for this project; none are copied from elsewhere.
 */
type Builder = (w: number, h: number) => Page;

const t = (preset: "heading" | "subheading" | "body", x: number, y: number, width: number, text: string, extra: Partial<EditorElement> = {}) => {
  const el = createText(preset, 0, 0, text);
  return { ...el, x, y, width, align: "left" as const, ...extra } as EditorElement;
};
const rect = (x: number, y: number, width: number, height: number, fill: string, extra: Partial<EditorElement> = {}) =>
  ({ ...createShape("rect", 0, 0), x, y, width, height, fill, ...extra }) as EditorElement;

const LAYOUTS: { id: string; name: string; build: Builder }[] = [
  {
    id: "title",
    name: "Title slide",
    build: (w, h) =>
      createPage({
        background: "#0f172a",
        elements: [
          rect(w * 0.08, h * 0.3, w * 0.012, h * 0.34, "#a78bfa"),
          t("heading", w * 0.11, h * 0.3, w * 0.75, "Your big idea", { color: "#f8fafc", fontSize: Math.round(w * 0.055) } as Partial<EditorElement>),
          t("body", w * 0.11, h * 0.52, w * 0.6, "A short subtitle that explains it", { color: "#cbd5e1", fontSize: Math.round(w * 0.02) } as Partial<EditorElement>),
        ],
      }),
  },
  {
    id: "section",
    name: "Section header",
    build: (w, h) =>
      createPage({
        background: "#f5f3ff",
        elements: [
          t("body", w * 0.08, h * 0.36, w * 0.4, "01", { color: "#7c3aed", fontSize: Math.round(w * 0.03), fontWeight: 700 } as Partial<EditorElement>),
          t("heading", w * 0.08, h * 0.45, w * 0.8, "Section title", { color: "#1e1b4b", fontSize: Math.round(w * 0.05) } as Partial<EditorElement>),
        ],
      }),
  },
  {
    id: "two-col",
    name: "Two columns",
    build: (w, h) =>
      createPage({
        background: "#ffffff",
        elements: [
          t("subheading", w * 0.06, h * 0.08, w * 0.88, "Compare two things", { color: "#111827", fontSize: Math.round(w * 0.03) } as Partial<EditorElement>),
          rect(w * 0.06, h * 0.26, w * 0.42, h * 0.62, "#eef2ff", { cornerRadius: 24 } as Partial<EditorElement>),
          rect(w * 0.52, h * 0.26, w * 0.42, h * 0.62, "#fdf2f8", { cornerRadius: 24 } as Partial<EditorElement>),
          t("body", w * 0.09, h * 0.31, w * 0.36, "Point one goes here. Keep it short.", { fontSize: Math.round(w * 0.016) } as Partial<EditorElement>),
          t("body", w * 0.55, h * 0.31, w * 0.36, "Point two goes here. Keep it short.", { fontSize: Math.round(w * 0.016) } as Partial<EditorElement>),
        ],
      }),
  },
  {
    id: "quote",
    name: "Quote",
    build: (w, h) =>
      createPage({
        background: "#fff7ed",
        elements: [
          t("heading", w * 0.12, h * 0.3, w * 0.76, "“Make it simple, but significant.”", { color: "#7c2d12", align: "center", fontSize: Math.round(w * 0.04), italic: true } as Partial<EditorElement>),
          t("body", w * 0.12, h * 0.62, w * 0.76, "— Someone wise", { color: "#9a3412", align: "center", fontSize: Math.round(w * 0.018) } as Partial<EditorElement>),
        ],
      }),
  },
  {
    id: "poster",
    name: "Event poster",
    build: (w, h) =>
      createPage({
        background: "#111827",
        elements: [
          { ...createShape("ellipse", 0, 0), x: w * 0.45, y: -h * 0.1, width: w * 0.8, height: w * 0.8, fill: "#7c3aed", opacity: 0.85 } as EditorElement,
          { ...createShape("ellipse", 0, 0), x: -w * 0.2, y: h * 0.55, width: w * 0.6, height: w * 0.6, fill: "#f472b6", opacity: 0.7 } as EditorElement,
          t("heading", w * 0.08, h * 0.38, w * 0.84, "SUMMER MEETUP", { color: "#ffffff", fontSize: Math.round(Math.min(w, h) * 0.09), fontWeight: 900 } as Partial<EditorElement>),
          t("body", w * 0.08, h * 0.58, w * 0.84, "Friday · 7 PM · Main Hall", { color: "#e5e7eb", fontSize: Math.round(Math.min(w, h) * 0.035) } as Partial<EditorElement>),
        ],
      }),
  },
];

export function TemplatesPanel() {
  const size = useEditor((s) => s.doc.size);
  const [q, setQ] = useState("");
  const built = useMemo(() => LAYOUTS.map((l) => ({ ...l, page: l.build(size.width, size.height) })), [size.width, size.height]);
  const shown = built.filter((l) => l.name.toLowerCase().includes(q.toLowerCase()));

  return (
    <div className="space-y-3">
      <input
        type="search"
        role="searchbox"
        aria-label="Search layouts"
        placeholder="Search layouts"
        value={q}
        onChange={(e) => setQ(e.target.value)}
        className="w-full rounded-md border border-neutral-300 px-3 py-2 text-sm outline-none focus:border-violet-500"
      />
      <p className="text-xs text-neutral-500">Click to add as a new page after the current one. Shift+click replaces the current page.</p>
      <div className="grid grid-cols-2 gap-2">
        {shown.map((l) => (
          <button
            key={l.id}
            type="button"
            title={l.name}
            onClick={(e) => useEditor.getState().applyTemplatePages([l.page], e.shiftKey ? "replace-current" : "append")}
            className="group overflow-hidden rounded-md border border-neutral-200 text-left hover:ring-2 hover:ring-violet-500"
          >
            <ScaledPage page={l.page} width={size.width} height={size.height} boxWidth={136} />
            <span className="block truncate px-2 py-1 text-xs text-neutral-600">{l.name}</span>
          </button>
        ))}
      </div>
    </div>
  );
}
