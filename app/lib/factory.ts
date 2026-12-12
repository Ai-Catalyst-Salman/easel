import { nanoid } from "nanoid";
import {
  SCHEMA_VERSION,
  type EditorDocument,
  type EditorElement,
  type FrameElement,
  type FrameMaskKind,
  type ImageElement,
  type ImageFill,
  type Page,
  type PathElement,
  type ShapeElement,
  type SvgElement,
  type TextElement,
} from "./schema";
import { escapeText } from "./sanitize";
import { normalizeStroke, strokeWidthFor, type BrushSettings, type InkBrush } from "./draw";
import { fontStack, nearestWeight, type FontPairing } from "./fonts";
import { isLineLike } from "./shapes";
import { DEFAULT_ADJUST, FULL_CROP } from "./imageFilters";
import { FRAME_MASKS } from "./frames";

export const newId = (prefix: string) => `${prefix}_${nanoid(10)}`;

export const PAGE_PRESETS = [
  { id: "presentation", label: "Presentation (16:9)", width: 1920, height: 1080 },
  { id: "poster-portrait", label: "Poster (A-series portrait)", width: 1414, height: 2000 },
  { id: "social-square", label: "Square post", width: 1080, height: 1080 },
  { id: "portrait-post", label: "Portrait post (4:5)", width: 1080, height: 1350 },
  { id: "story", label: "Story (9:16)", width: 1080, height: 1920 },
] as const;

export const DEFAULT_FONT = "Inter, system-ui, sans-serif";

export function createPage(partial: Partial<Page> = {}): Page {
  return { id: newId("pg"), title: "", background: "#ffffff", notes: "", elements: [], ...partial };
}

export function createDocument(width = 1920, height = 1080): EditorDocument {
  const now = new Date().toISOString();
  return {
    schemaVersion: SCHEMA_VERSION,
    id: newId("doc"),
    title: "Untitled design",
    size: { width, height },
    pages: [createPage()],
    createdAt: now,
    updatedAt: now,
  };
}

const base = (x: number, y: number, width: number, height: number) => ({
  id: newId("el"),
  x,
  y,
  width,
  height,
  rotation: 0,
  opacity: 1,
  locked: false,
  lockAspect: false,
});

export type TextPreset = "heading" | "subheading" | "body" | "textbox";

const TEXT_PRESETS: Record<TextPreset, { fontSize: number; fontWeight: number; width: number; label: string; align: TextElement["align"] }> = {
  heading: { fontSize: 96, fontWeight: 800, width: 1000, label: "Add a heading", align: "center" },
  subheading: { fontSize: 56, fontWeight: 600, width: 800, label: "Add a subheading", align: "center" },
  body: { fontSize: 32, fontWeight: 400, width: 700, label: "Add a little bit of body text", align: "center" },
  textbox: { fontSize: 40, fontWeight: 400, width: 600, label: "Your text here", align: "left" },
};

export function textDefaults(): Omit<TextElement, "id" | "x" | "y" | "width" | "height" | "rotation" | "opacity" | "locked" | "lockAspect" | "html"> {
  return {
    type: "text",
    fontFamily: DEFAULT_FONT,
    fontSize: 48,
    fontWeight: 400,
    italic: false,
    underline: false,
    strike: false,
    uppercase: false,
    color: "#111827",
    align: "left",
    lineHeight: 1.3,
    letterSpacing: 0,
    listType: "none",
    effect: { kind: "none" },
    curve: 0,
  };
}

export function createText(preset: TextPreset, cx: number, cy: number, text?: string, fontFamily?: string): TextElement {
  const conf = TEXT_PRESETS[preset];
  const height = Math.round(conf.fontSize * 1.3);
  const family = fontFamily ? fontStack(fontFamily) : DEFAULT_FONT;
  return {
    ...base(cx - conf.width / 2, cy - height / 2, conf.width, height),
    ...textDefaults(),
    html: escapeText(text ?? conf.label),
    fontFamily: family,
    fontSize: conf.fontSize,
    fontWeight: fontFamily ? nearestWeight(family, conf.fontWeight) : conf.fontWeight,
    align: conf.align,
  };
}

/** Heading + kicker + body stacked around (cx, cy), in the pairing's fonts. */
export function createPairing(p: FontPairing, cx: number, cy: number): TextElement[] {
  const width = 900;
  const kicker = { ...createText("body", cx, 0, p.sample.kicker, p.body), width, x: cx - width / 2, fontSize: 28, letterSpacing: 4 };
  const title = { ...createText("heading", cx, 0, p.sample.title, p.heading), width, x: cx - width / 2, fontSize: 110 };
  title.fontWeight = nearestWeight(title.fontFamily, p.headingWeight);
  const body = { ...createText("body", cx, 0, p.sample.body, p.body), width, x: cx - width / 2, fontSize: 34 };
  const hK = Math.round(kicker.fontSize * kicker.lineHeight);
  const hT = Math.round(title.fontSize * title.lineHeight);
  const hB = Math.round(body.fontSize * body.lineHeight);
  const gap = 18;
  let y = cy - (hK + hT + hB + gap * 2) / 2;
  kicker.y = y;
  kicker.height = hK;
  y += hK + gap;
  title.y = y;
  title.height = hT;
  y += hT + gap;
  body.y = y;
  body.height = hB;
  return [kicker, title, body];
}

export function shapeDefaults(shape: ShapeElement["shape"]): Omit<ShapeElement, "id" | "x" | "y" | "width" | "height" | "rotation" | "opacity" | "locked" | "lockAspect"> {
  const line = isLineLike(shape);
  return {
    type: "shape",
    shape,
    fill: line ? "transparent" : "#6366f1",
    stroke: line ? "#111827" : "transparent",
    strokeWidth: line ? 8 : 0,
    strokeDash: "solid",
    cornerRadius: 0,
    sides: 6,
    points: 5,
    innerRatio: 0.5,
    startCap: "none",
    endCap: "none",
  };
}

export function createShape(shape: ShapeElement["shape"], cx: number, cy: number, props: Partial<ShapeElement> = {}): ShapeElement {
  const line = isLineLike(shape);
  const width = line ? 400 : shape === "speechBubble" ? 360 : 320;
  const height = line ? (shape === "divider" ? 40 : 32) : shape === "speechBubble" ? 300 : 320;
  return {
    ...base(cx - width / 2, cy - height / 2, width, height),
    ...shapeDefaults(shape),
    ...props,
    lockAspect: false,
  } as ShapeElement;
}

export function createImage(src: string, naturalW: number, naturalH: number, cx: number, cy: number, maxW: number, maxH: number): ImageElement {
  const scale = Math.min(1, (maxW * 0.6) / naturalW, (maxH * 0.6) / naturalH);
  const width = Math.max(1, Math.round(naturalW * scale));
  const height = Math.max(1, Math.round(naturalH * scale));
  return {
    ...base(cx - width / 2, cy - height / 2, width, height),
    ...imageDefaults(),
    src,
    naturalWidth: naturalW,
    naturalHeight: naturalH,
    lockAspect: true,
  };
}

export function imageDefaults(): Omit<ImageElement, "id" | "x" | "y" | "width" | "height" | "rotation" | "opacity" | "locked" | "lockAspect" | "src"> {
  return {
    type: "image",
    fit: "cover",
    cornerRadius: 0,
    flipX: false,
    flipY: false,
    crop: { ...FULL_CROP },
    adjust: { ...DEFAULT_ADJUST },
    filter: "none",
    borderWidth: 0,
    borderColor: "#111827",
    borderStyle: "solid",
  };
}

/** Image fill for a frame, centred and cover-fitted. */
export function createImageFill(src: string, naturalWidth: number, naturalHeight: number): ImageFill {
  return { src, naturalWidth, naturalHeight, scale: 1, focusX: 0.5, focusY: 0.5, flipX: false, flipY: false, adjust: { ...DEFAULT_ADJUST }, filter: "none" };
}

/** Empty frame (placeholder) of the given mask, centred at (cx, cy). */
export function createFrame(mask: FrameMaskKind, cx: number, cy: number, props: Partial<FrameElement> = {}): FrameElement {
  const def = FRAME_MASKS.find((m) => m.mask === mask) ?? FRAME_MASKS[0];
  const width = props.width ?? def.width;
  const height = props.height ?? def.height;
  return {
    ...base(cx - width / 2, cy - height / 2, width, height),
    type: "frame",
    name: def.label,
    mask,
    placeholder: "#d4d4d8",
    chrome: def.chrome,
    lockAspect: true,
    ...props,
  };
}

/** Inline SVG graphic. `markup` must already be sanitized (sanitizeSvg). */
export function createSvg(markup: string, cx: number, cy: number, opts: { name?: string; size?: number; color?: string; strokeWidth?: number; recolor?: boolean } = {}): SvgElement {
  const size = opts.size ?? 240;
  return {
    ...base(cx - size / 2, cy - size / 2, size, size),
    type: "svg",
    name: opts.name,
    markup,
    color: opts.color ?? "#111827",
    strokeWidth: opts.strokeWidth ?? 0,
    recolor: opts.recolor ?? true,
    lockAspect: true,
  };
}

/** A finished freehand stroke from page-space points. */
export function createPath(pagePoints: number[], brush: InkBrush, settings: BrushSettings): PathElement {
  const strokeWidth = strokeWidthFor(brush, settings.weight);
  const pts = pagePoints.length >= 4 ? pagePoints : [...pagePoints, pagePoints[0], pagePoints[1]];
  const n = normalizeStroke(pts, strokeWidth);
  return {
    ...base(n.x, n.y, n.width, n.height),
    type: "path",
    name: brush === "highlighter" ? "Highlight" : "Drawing",
    points: n.points,
    baseWidth: n.width,
    baseHeight: n.height,
    brush,
    stroke: settings.color,
    strokeWidth,
    strokeOpacity: Math.max(0.01, Math.min(1, settings.opacity / 100)),
  };
}

/** Deep-clone an element with a fresh id, optionally offset. */
export function cloneElement<T extends EditorElement>(el: T, dx = 0, dy = 0): T {
  return { ...structuredClone(el), id: newId("el"), x: el.x + dx, y: el.y + dy };
}

export function clonePage(page: Page): Page {
  return { ...structuredClone(page), id: newId("pg"), elements: page.elements.map((e) => cloneElement(e)) };
}
