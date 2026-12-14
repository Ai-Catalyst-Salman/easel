import { NO_SHADOW, type EditorElement, type ElementShadow, type ShadowKindName } from "./schema";

/**
 * Element shadows (batch 4A parity §3). Panel values are 0..100; geometry is
 * relative to the element so a shadow keeps its look when the element is
 * resized. Everything renders as CSS (drop-shadow filters + one blurred layer
 * for "curved"), so the canvas, thumbnails, Present, /view and the raster
 * exports share one implementation.
 */

export const SHADOW_KINDS: { kind: ShadowKindName; label: string }[] = [
  { kind: "none", label: "None" },
  { kind: "glow", label: "Glow" },
  { kind: "drop", label: "Drop" },
  { kind: "outline", label: "Outline" },
  { kind: "curved", label: "Curved" },
];

/** Per-effect defaults; choosing an effect resets to these (observed for Drop and Outline). */
export const SHADOW_DEFAULTS: Record<ShadowKindName, Partial<ElementShadow>> = {
  none: {},
  glow: { size: 50, intensity: 60 },
  drop: { blur: 20, angle: 62, distance: 50, intensity: 50 },
  outline: { size: 25, intensity: 100 },
  curved: { size: 50, blur: 40, intensity: 50 },
};

export type ShadowSlider = "size" | "blur" | "angle" | "distance" | "intensity";

/** Panel rows per effect, in display order ("color" is the swatch row). */
export const SHADOW_CONTROLS: Record<ShadowKindName, (ShadowSlider | "color")[]> = {
  none: [],
  glow: ["size", "color", "intensity"],
  drop: ["blur", "angle", "distance", "color", "intensity"],
  outline: ["size", "color", "intensity"],
  curved: ["size", "blur", "color", "intensity"],
};

export const SHADOW_LABELS: Record<ShadowSlider, string> = {
  size: "Size",
  blur: "Blur amount",
  angle: "Angle",
  distance: "Distance",
  intensity: "Intensity",
};

export function makeShadow(kind: ShadowKindName, color?: string): ElementShadow {
  return { ...NO_SHADOW, ...SHADOW_DEFAULTS[kind], kind, ...(color ? { color } : {}) };
}

export function hasShadow(el: Pick<EditorElement, "shadow">): boolean {
  return !!el.shadow && el.shadow.kind !== "none";
}

/** `#rgb` / `#rrggbb` / `#rrggbbaa` → rgba() with the given alpha multiplier; other CSS colours pass through. */
export function withAlpha(color: string, alpha: number): string {
  const a = Math.max(0, Math.min(1, alpha));
  const m = /^#([0-9a-f]{3}|[0-9a-f]{6}|[0-9a-f]{8})$/i.exec(color.trim());
  if (!m) return color;
  let hex = m[1];
  if (hex.length === 3) hex = [...hex].map((c) => c + c).join("");
  const r = parseInt(hex.slice(0, 2), 16);
  const g = parseInt(hex.slice(2, 4), 16);
  const b = parseInt(hex.slice(4, 6), 16);
  const base = hex.length === 8 ? parseInt(hex.slice(6, 8), 16) / 255 : 1;
  return `rgba(${r}, ${g}, ${b}, ${round(a * base, 3)})`;
}

const round = (v: number, d = 2) => Math.round(v * 10 ** d) / 10 ** d;

/** 1 % of the element's longer side. */
export const shadowUnit = (w: number, h: number) => Math.max(1, Math.max(w, h)) / 100;

/** Drop shadow geometry in element px. Angle 0..100 maps to 0..360°; 62 points down-right. */
export function dropGeometry(s: ElementShadow, w: number, h: number): { dx: number; dy: number; blur: number } {
  const u = shadowUnit(w, h);
  const theta = (s.angle * 3.6 * Math.PI) / 180;
  const dist = (s.distance / 100) * 10 * u;
  return { dx: round(-Math.cos(theta) * dist), dy: round(-Math.sin(theta) * dist), blur: round((s.blur / 100) * 10 * u) };
}

export const glowRadius = (s: ElementShadow, w: number, h: number) => round((s.size / 100) * 8 * shadowUnit(w, h));
export const outlineWidth = (s: ElementShadow, w: number, h: number) => round((s.size / 100) * 4 * shadowUnit(w, h));

const OUTLINE_STEPS = 16;

/** CSS `filter` for glow / drop / outline (undefined when the element has none of those). */
export function shadowFilter(s: ElementShadow | undefined, w: number, h: number): string | undefined {
  if (!s || s.kind === "none" || s.kind === "curved") return undefined;
  const alpha = s.intensity / 100;
  if (alpha <= 0) return undefined;
  if (s.kind === "drop") {
    const g = dropGeometry(s, w, h);
    return `drop-shadow(${g.dx}px ${g.dy}px ${g.blur}px ${withAlpha(s.color, alpha)})`;
  }
  if (s.kind === "glow") {
    const r = glowRadius(s, w, h);
    const c = withAlpha(s.color, alpha);
    return `drop-shadow(0px 0px ${r}px ${c}) drop-shadow(0px 0px ${round(r / 2)}px ${c})`;
  }
  // Outline: zero-blur copies on a circle approximate a hard, shape-following edge.
  const t = outlineWidth(s, w, h);
  if (t <= 0) return undefined;
  const c = withAlpha(s.color, alpha);
  const parts: string[] = [];
  for (let i = 0; i < OUTLINE_STEPS; i++) {
    const a = (i / OUTLINE_STEPS) * Math.PI * 2;
    parts.push(`drop-shadow(${round(Math.cos(a) * t)}px ${round(Math.sin(a) * t)}px 0px ${c})`);
  }
  return parts.join(" ");
}

/** Blurred ellipse under the bottom edge (Curved), in element-local px. */
export function curvedLayer(s: ElementShadow | undefined, w: number, h: number): { left: number; top: number; width: number; height: number; blur: number; background: string } | null {
  if (!s || s.kind !== "curved" || s.intensity <= 0) return null;
  const u = shadowUnit(w, h);
  const depth = Math.max(2, (s.size / 100) * 8 * u);
  const blur = round((s.blur / 100) * 6 * u);
  return {
    left: round(w * 0.08),
    width: round(w * 0.84),
    top: round(h - depth * 0.6),
    height: round(depth * 1.6),
    blur,
    background: withAlpha(s.color, s.intensity / 100),
  };
}

/** How far (element px) the shadow can paint outside the box: export padding and culling. */
export function shadowExtent(el: Pick<EditorElement, "shadow" | "width" | "height">): number {
  const s = el.shadow;
  if (!s || s.kind === "none") return 0;
  const { width: w, height: h } = el;
  switch (s.kind) {
    case "drop": {
      const g = dropGeometry(s, w, h);
      return Math.ceil(Math.max(Math.abs(g.dx), Math.abs(g.dy)) + g.blur * 2);
    }
    case "glow":
      return Math.ceil(glowRadius(s, w, h) * 2);
    case "outline":
      return Math.ceil(outlineWidth(s, w, h) + 1);
    case "curved": {
      const c = curvedLayer(s, w, h);
      return c ? Math.ceil(c.top + c.height - h + c.blur * 2) : 0;
    }
  }
}
