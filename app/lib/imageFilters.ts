import type { Crop, ImageAdjust } from "./schema";

/**
 * Image adjustment pipeline (parity spec §5). Adjustments are stored as
 * numbers and rendered as one CSS `filter` string built only from the
 * standard filter functions, never `url(#svg-filter)`, so the exact same string
 * works in the DOM, in `CanvasRenderingContext2D.filter` and in a headless
 * Chromium export.
 */

export const DEFAULT_ADJUST: ImageAdjust = { brightness: 0, contrast: 0, saturation: 0, hue: 0, blur: 0, grayscale: 0, sepia: 0 };
export const FULL_CROP: Crop = { x: 0, y: 0, width: 1, height: 1 };

export interface AdjustControl {
  key: keyof ImageAdjust;
  label: string;
  min: number;
  max: number;
  group: "Light" | "Colour" | "Effects";
}

/** Sliders in panel order, grouped like the captured Adjust view. */
export const ADJUST_CONTROLS: AdjustControl[] = [
  { key: "brightness", label: "Brightness", min: -100, max: 100, group: "Light" },
  { key: "contrast", label: "Contrast", min: -100, max: 100, group: "Light" },
  { key: "saturation", label: "Saturation", min: -100, max: 100, group: "Colour" },
  { key: "hue", label: "Hue", min: -180, max: 180, group: "Colour" },
  { key: "grayscale", label: "Grayscale", min: 0, max: 100, group: "Colour" },
  { key: "sepia", label: "Sepia", min: 0, max: 100, group: "Colour" },
  { key: "blur", label: "Blur", min: 0, max: 100, group: "Effects" },
];

export function isDefaultAdjust(a: ImageAdjust): boolean {
  return (Object.keys(DEFAULT_ADJUST) as (keyof ImageAdjust)[]).every((k) => (a[k] ?? 0) === 0);
}

const r2 = (n: number) => Math.round(n * 1000) / 1000;

/** Blur in logical px: 100 = 4% of the element's shorter side (scales with zoom and export size). */
export function blurPx(blur: number, minSide: number): number {
  return r2((Math.max(0, blur) / 100) * Math.max(1, minSide) * 0.04);
}

/**
 * CSS filter string for an adjustment set. Returns undefined when nothing is
 * adjusted so the renderer can skip the filter entirely.
 */
export function adjustToCssFilter(a: ImageAdjust | undefined, minSide = 400): string | undefined {
  if (!a || isDefaultAdjust(a)) return undefined;
  const parts: string[] = [];
  if (a.brightness) parts.push(`brightness(${r2(1 + a.brightness / 100)})`);
  if (a.contrast) parts.push(`contrast(${r2(1 + a.contrast / 100)})`);
  if (a.saturation) parts.push(`saturate(${r2(1 + a.saturation / 100)})`);
  if (a.hue) parts.push(`hue-rotate(${r2(a.hue)}deg)`);
  if (a.grayscale) parts.push(`grayscale(${r2(a.grayscale / 100)})`);
  if (a.sepia) parts.push(`sepia(${r2(a.sepia / 100)})`);
  if (a.blur) parts.push(`blur(${blurPx(a.blur, minSide)}px)`);
  return parts.join(" ") || undefined;
}

export interface FilterPreset {
  id: string;
  label: string;
  adjust: ImageAdjust;
}

const p = (id: string, label: string, adjust: Partial<ImageAdjust>): FilterPreset => ({ id, label, adjust: { ...DEFAULT_ADJUST, ...adjust } });

/** Eight original one-click looks. Each is just a set of adjust values. */
export const FILTER_PRESETS: FilterPreset[] = [
  p("gentle", "Gentle", { brightness: 8, contrast: -12, saturation: -10 }),
  p("retro", "Retro", { sepia: 45, contrast: -8, saturation: -20, brightness: 5 }),
  p("bw", "B&W", { grayscale: 100, contrast: 10 }),
  p("noir", "Noir", { grayscale: 100, contrast: 45, brightness: -12 }),
  p("golden", "Golden", { sepia: 22, saturation: 18, hue: -8, brightness: 4 }),
  p("frost", "Frost", { hue: 14, saturation: -12, brightness: 6, contrast: -6 }),
  p("pop", "Pop", { saturation: 45, contrast: 15 }),
  p("matte", "Matte", { contrast: -30, brightness: 12, saturation: -25 }),
];

export function findPreset(id: string): FilterPreset | undefined {
  return FILTER_PRESETS.find((f) => f.id === id);
}

// ---------------------------------------------------------------- crop / fit geometry

export interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export const isFullCrop = (c: Crop | undefined) => !c || (c.x <= 1e-6 && c.y <= 1e-6 && c.width >= 1 - 1e-6 && c.height >= 1 - 1e-6);

/** Rect (in a w×h box) where a natW×natH image is drawn with object-fit cover/contain/fill. */
export function fitRect(fit: "cover" | "contain" | "fill", natW: number, natH: number, w: number, h: number): Rect {
  if (fit === "fill" || natW <= 0 || natH <= 0) return { x: 0, y: 0, width: w, height: h };
  const s = fit === "cover" ? Math.max(w / natW, h / natH) : Math.min(w / natW, h / natH);
  const iw = natW * s;
  const ih = natH * s;
  return { x: (w - iw) / 2, y: (h - ih) / 2, width: iw, height: ih };
}

/** Where the full source image sits (in the element's local box) for a cropped image. */
export function croppedImageRect(crop: Crop, w: number, h: number): Rect {
  const width = w / crop.width;
  const height = h / crop.height;
  return { x: -crop.x * width, y: -crop.y * height, width, height };
}

/** Mirror a crop window horizontally and/or vertically (source <-> displayed space). */
export function flipCrop(c: Crop, flipX: boolean, flipY: boolean): Crop {
  return {
    x: flipX ? 1 - c.x - c.width : c.x,
    y: flipY ? 1 - c.y - c.height : c.y,
    width: c.width,
    height: c.height,
  };
}

/**
 * Cover-fit an image into a hole, then zoom by `scale` and pan by the focal
 * point (0..1 of the overflow). Used by frames.
 */
export function coverPlacement(natW: number, natH: number, hole: Rect, scale: number, focusX: number, focusY: number): Rect {
  const s = Math.max(hole.width / natW, hole.height / natH) * Math.max(1, scale);
  const width = natW * s;
  const height = natH * s;
  const fx = Math.min(1, Math.max(0, focusX));
  const fy = Math.min(1, Math.max(0, focusY));
  return { x: hole.x - (width - hole.width) * fx, y: hole.y - (height - hole.height) * fy, width, height };
}

/** Inverse of a pan drag: new focal point after moving the image by (dx, dy) in hole units. */
export function panFocus(natW: number, natH: number, hole: Rect, scale: number, focusX: number, focusY: number, dx: number, dy: number) {
  const r = coverPlacement(natW, natH, hole, scale, focusX, focusY);
  const ox = r.width - hole.width;
  const oy = r.height - hole.height;
  return {
    focusX: ox > 0.5 ? Math.min(1, Math.max(0, focusX - dx / ox)) : 0.5,
    focusY: oy > 0.5 ? Math.min(1, Math.max(0, focusY - dy / oy)) : 0.5,
  };
}
