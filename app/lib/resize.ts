import type { EditorDocument, EditorElement, Page, RulerGuide } from "./schema";

/** Page size presets offered by the Resize popover (batch 4A parity §2). */
export const RESIZE_PRESETS = [
  { id: "presentation", label: "Presentation (16:9)", width: 1920, height: 1080 },
  { id: "instagram-post", label: "Instagram Post (1:1)", width: 1080, height: 1080 },
  { id: "instagram-story", label: "Instagram Story (9:16)", width: 1080, height: 1920 },
  { id: "a4-portrait", label: "A4 (portrait)", width: 794, height: 1123 },
  { id: "a4-landscape", label: "A4 (landscape)", width: 1123, height: 794 },
  { id: "poster", label: "Poster", width: 1414, height: 2000 },
  { id: "facebook-cover", label: "Facebook cover", width: 1640, height: 624 },
] as const;

export const MIN_PAGE = 16;
export const MAX_PAGE = 10000;
export const clampPage = (v: number) => Math.min(MAX_PAGE, Math.max(MIN_PAGE, Math.round(v)));

export type Orientation = "square" | "portrait" | "landscape";
export const orientationOf = (w: number, h: number): Orientation => (w === h ? "square" : h > w ? "portrait" : "landscape");

/** Swap to the requested orientation keeping the longer side (square uses the longer side). */
export function withOrientation(w: number, h: number, o: Orientation): { width: number; height: number } {
  const long = Math.max(w, h);
  const short = Math.min(w, h);
  if (o === "square") return { width: long, height: long };
  return o === "portrait" ? { width: short, height: long } : { width: long, height: short };
}

const r2 = (v: number) => Math.round(v * 100) / 100;

/** Scale one element uniformly by `s` about the page origin, then offset. */
export function scaleElement(el: EditorElement, s: number, ox: number, oy: number): EditorElement {
  const box = { x: r2(ox + el.x * s), y: r2(oy + el.y * s), width: Math.max(1, r2(el.width * s)), height: Math.max(1, r2(el.height * s)) };
  switch (el.type) {
    case "text":
      return { ...el, ...box, fontSize: Math.max(1, r2(el.fontSize * s)), letterSpacing: r2(el.letterSpacing * s) };
    case "shape":
      return { ...el, ...box, strokeWidth: r2(el.strokeWidth * s), cornerRadius: r2(el.cornerRadius * s) };
    case "image":
      return { ...el, ...box, cornerRadius: r2(el.cornerRadius * s), borderWidth: Math.min(1000, r2(el.borderWidth * s)) };
    case "table": {
      const borders = Object.fromEntries(Object.entries(el.borders).map(([k, e]) => [k, { ...e, width: Math.min(10, r2(e.width * s)) }])) as typeof el.borders;
      return { ...el, ...box, fontSize: Math.min(400, Math.max(4, r2(el.fontSize * s))), padding: Math.min(40, r2(el.padding * s)), borders };
    }
    case "grid":
      return { ...el, ...box, gap: Math.min(100, r2(el.gap * s)) };
    case "chart":
      return { ...el, ...box, fontSize: Math.min(120, Math.max(6, r2(el.fontSize * s))) };
    default:
      // svg / path / frame scale through their view boxes.
      return { ...el, ...box };
  }
}

function scaleGuide(g: RulerGuide, s: number, ox: number, oy: number): RulerGuide {
  return { ...g, pos: r2((g.axis === "x" ? ox : oy) + g.pos * s) };
}

/**
 * Magic resize: change the page size and (optionally) scale all content
 * uniformly by min(nw/ow, nh/oh), centred in the new page. Pure; the store
 * commits the result as one undo step.
 */
export function resizeDocument(doc: EditorDocument, width: number, height: number, scaleContent = true): EditorDocument {
  const nw = clampPage(width);
  const nh = clampPage(height);
  const { width: ow, height: oh } = doc.size;
  if (nw === ow && nh === oh) return doc;
  const size = { width: nw, height: nh };
  if (!scaleContent) return { ...doc, size };
  const s = Math.min(nw / ow, nh / oh);
  const ox = (nw - ow * s) / 2;
  const oy = (nh - oh * s) / 2;
  const pages: Page[] = doc.pages.map((p) => ({
    ...p,
    elements: p.elements.map((e) => scaleElement(e, s, ox, oy)),
    guides: (p.guides ?? []).map((g) => scaleGuide(g, s, ox, oy)),
  }));
  return { ...doc, size, pages };
}
