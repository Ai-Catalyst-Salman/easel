import type { Crop, ImageElement } from "./schema";
import { croppedImageRect, fitRect, flipCrop, FULL_CROP, isFullCrop, type Rect } from "./imageFilters";

/**
 * Non-destructive crop (parity spec §3). While cropping, everything lives in
 * the element's unrotated local box (0..width, 0..height) in *displayed*
 * (post-flip) orientation:
 *   - `frame` is where the whole source image sits,
 *   - `box` is the crop window (the future element box).
 * `commitCrop` turns the pair back into an element patch: new page box
 * (rotation-aware) and a crop window in source coordinates.
 */

export interface CropRatio {
  id: string;
  label: string;
  /** width / height; null = free; "original" uses the image's own aspect. */
  value: number | null | "original";
}

export const CROP_RATIOS: CropRatio[] = [
  { id: "free", label: "Freeform", value: null },
  { id: "original", label: "Original", value: "original" },
  { id: "1:1", label: "1:1", value: 1 },
  { id: "16:9", label: "16:9", value: 16 / 9 },
  { id: "4:3", label: "4:3", value: 4 / 3 },
  { id: "9:16", label: "9:16", value: 9 / 16 },
];

export const MIN_CROP = 8;

export function beginCrop(el: ImageElement, natW: number, natH: number): { frame: Rect; box: Rect } {
  const { width: w, height: h } = el;
  const frame = isFullCrop(el.crop) ? fitRect(el.fit, natW, natH, w, h) : croppedImageRect(flipCrop(el.crop, el.flipX, el.flipY), w, h);
  return { frame, box: intersect(frame, { x: 0, y: 0, width: w, height: h }) ?? frame };
}

export function intersect(a: Rect, b: Rect): Rect | null {
  const x0 = Math.max(a.x, b.x);
  const y0 = Math.max(a.y, b.y);
  const x1 = Math.min(a.x + a.width, b.x + b.width);
  const y1 = Math.min(a.y + a.height, b.y + b.height);
  return x1 - x0 > 0 && y1 - y0 > 0 ? { x: x0, y: y0, width: x1 - x0, height: y1 - y0 } : null;
}

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

/** Move the crop box, keeping it inside the image. */
export function moveCropBox(start: Rect, dx: number, dy: number, frame: Rect): Rect {
  return {
    ...start,
    x: clamp(start.x + dx, frame.x, frame.x + frame.width - start.width),
    y: clamp(start.y + dy, frame.y, frame.y + frame.height - start.height),
  };
}

/** Scale a box about an anchor point until it fits inside `frame`. */
function fitAbout(box: Rect, ax: number, ay: number, frame: Rect): Rect {
  let s = 1;
  const right = box.x + box.width;
  const bottom = box.y + box.height;
  const fr = frame.x + frame.width;
  const fb = frame.y + frame.height;
  if (box.x < frame.x - 1e-9 && ax > box.x) s = Math.min(s, (ax - frame.x) / (ax - box.x));
  if (right > fr + 1e-9 && right > ax) s = Math.min(s, (fr - ax) / (right - ax));
  if (box.y < frame.y - 1e-9 && ay > box.y) s = Math.min(s, (ay - frame.y) / (ay - box.y));
  if (bottom > fb + 1e-9 && bottom > ay) s = Math.min(s, (fb - ay) / (bottom - ay));
  s = Math.max(0, s);
  if (s >= 1) return box;
  return {
    x: ax + (box.x - ax) * s,
    y: ay + (box.y - ay) * s,
    width: box.width * s,
    height: box.height * s,
  };
}

/**
 * Resize from a handle (hx, hy in {-1, 0, 1}). With `aspect`, the opposite
 * corner (or opposite edge centre) stays fixed and the ratio is kept; the
 * box never leaves the image.
 */
export function resizeCropBox(start: Rect, hx: number, hy: number, dx: number, dy: number, frame: Rect, aspect: number | null): Rect {
  let x0 = start.x;
  let y0 = start.y;
  let x1 = start.x + start.width;
  let y1 = start.y + start.height;
  if (hx < 0) x0 = Math.min(x1 - MIN_CROP, Math.max(frame.x, x0 + dx));
  if (hx > 0) x1 = Math.max(x0 + MIN_CROP, Math.min(frame.x + frame.width, x1 + dx));
  if (hy < 0) y0 = Math.min(y1 - MIN_CROP, Math.max(frame.y, y0 + dy));
  if (hy > 0) y1 = Math.max(y0 + MIN_CROP, Math.min(frame.y + frame.height, y1 + dy));
  if (!aspect) return { x: x0, y: y0, width: x1 - x0, height: y1 - y0 };

  // Anchor: opposite corner, or the opposite edge's centre.
  const ax = hx < 0 ? start.x + start.width : hx > 0 ? start.x : start.x + start.width / 2;
  const ay = hy < 0 ? start.y + start.height : hy > 0 ? start.y : start.y + start.height / 2;
  let w = x1 - x0;
  let h = y1 - y0;
  if (hx !== 0 && hy !== 0) {
    if (w / h > aspect) w = h * aspect;
    else h = w / aspect;
  } else if (hx !== 0) h = w / aspect;
  else w = h * aspect;
  w = Math.max(MIN_CROP, w);
  h = Math.max(MIN_CROP, h);
  const box = {
    x: hx < 0 ? ax - w : hx > 0 ? ax : ax - w / 2,
    y: hy < 0 ? ay - h : hy > 0 ? ay : ay - h / 2,
    width: w,
    height: h,
  };
  return fitAbout(box, ax, ay, frame);
}

/** Largest box of the given ratio inside the image, centred on the current box. */
export function aspectBox(current: Rect, frame: Rect, ratio: number): Rect {
  let w = frame.width;
  let h = w / ratio;
  if (h > frame.height) {
    h = frame.height;
    w = h * ratio;
  }
  const cx = current.x + current.width / 2;
  const cy = current.y + current.height / 2;
  return {
    x: clamp(cx - w / 2, frame.x, frame.x + frame.width - w),
    y: clamp(cy - h / 2, frame.y, frame.y + frame.height - h),
    width: w,
    height: h,
  };
}

/** Element patch for a finished crop (one history step). */
export function commitCrop(el: ImageElement, frame: Rect, box: Rect): Pick<ImageElement, "x" | "y" | "width" | "height" | "crop"> {
  const r = (n: number) => Math.round(n * 1e6) / 1e6;
  const shown: Crop = {
    x: clamp((box.x - frame.x) / frame.width, 0, 1),
    y: clamp((box.y - frame.y) / frame.height, 0, 1),
    width: clamp(box.width / frame.width, 0.001, 1),
    height: clamp(box.height / frame.height, 0.001, 1),
  };
  const src = flipCrop(shown, el.flipX, el.flipY);
  const crop = { x: r(src.x), y: r(src.y), width: r(src.width), height: r(src.height) };

  // Keep the crop box where it is on the page, including rotation.
  const lcx = box.x + box.width / 2 - el.width / 2;
  const lcy = box.y + box.height / 2 - el.height / 2;
  const a = (el.rotation * Math.PI) / 180;
  const pcx = el.x + el.width / 2 + lcx * Math.cos(a) - lcy * Math.sin(a);
  const pcy = el.y + el.height / 2 + lcx * Math.sin(a) + lcy * Math.cos(a);
  return {
    x: r(pcx - box.width / 2),
    y: r(pcy - box.height / 2),
    width: Math.max(1, r(box.width)),
    height: Math.max(1, r(box.height)),
    crop: isFullCrop(crop) ? { ...FULL_CROP } : crop,
  };
}
