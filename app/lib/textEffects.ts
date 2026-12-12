import type { CSSProperties } from "react";
import type { TextEffect, TextEffectKind, TextElement } from "./schema";

/**
 * Converts a text element's effect into CSS. Straight text uses
 * text-shadow / -webkit-text-stroke / a padded background "pill"; curved text
 * reuses the same paint through SVG presentation (see ElementView).
 * Distances scale with the font size so effects survive resizing.
 */

export const EFFECT_LABELS: Record<Exclude<TextEffectKind, "none">, string> = {
  shadow: "Shadow",
  lift: "Lift",
  echo: "Echo",
  outline: "Outline",
  background: "Background",
  splice: "Splice",
  hollow: "Hollow",
  neon: "Neon",
  glitch: "Glitch",
};

export const EFFECT_ORDER = Object.keys(EFFECT_LABELS) as Exclude<TextEffectKind, "none">[];

export function hexToRgb(hex: string): [number, number, number] | null {
  const m = /^#?([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(hex.trim());
  if (!m) return null;
  let h = m[1];
  if (h.length === 3) h = h.split("").map((c) => c + c).join("");
  const n = parseInt(h, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

export function rgba(hex: string, alpha: number): string {
  const rgb = hexToRgb(hex);
  const a = Math.max(0, Math.min(1, alpha));
  return rgb ? `rgba(${rgb[0]}, ${rgb[1]}, ${rgb[2]}, ${round(a)})` : hex;
}

/** Mix a colour with white (t = 0..1). */
export function lighten(hex: string, t: number): string {
  const rgb = hexToRgb(hex);
  if (!rgb) return hex;
  const [r, g, b] = rgb.map((c) => Math.round(c + (255 - c) * t));
  return `#${[r, g, b].map((c) => c.toString(16).padStart(2, "0")).join("")}`;
}

const round = (n: number) => Math.round(n * 1000) / 1000;

/** Unit vector for an effect direction (degrees, counter-clockwise, -45 = down-right). */
export function directionVector(deg: number): [number, number] {
  const a = (deg * Math.PI) / 180;
  return [round(Math.cos(a)), round(-Math.sin(a))];
}

export interface EffectCss {
  /** Applied to the text node. */
  text: CSSProperties;
  /** Applied to the wrapper (background pill); may use negative margins. */
  wrapper?: CSSProperties;
}

export function effectCss(el: Pick<TextElement, "effect" | "fontSize" | "color" | "lineHeight">): EffectCss {
  const fx: TextEffect = el.effect ?? { kind: "none" };
  const fs = el.fontSize;
  switch (fx.kind) {
    case "none":
      return { text: {} };
    case "shadow": {
      const [ux, uy] = directionVector(fx.direction);
      const d = (fx.offset / 100) * fs * 0.25;
      const blur = (fx.blur / 100) * fs * 0.3;
      return { text: { textShadow: `${round(ux * d)}px ${round(uy * d)}px ${round(blur)}px ${rgba(fx.color, fx.opacity / 100)}` } };
    }
    case "lift": {
      const k = fx.intensity / 100;
      return { text: { textShadow: `0px ${round(fs * 0.05)}px ${round(fs * (0.08 + 0.3 * k))}px rgba(0, 0, 0, ${round(0.1 + 0.45 * k)})` } };
    }
    case "echo": {
      const [ux, uy] = directionVector(fx.direction);
      const d = (fx.offset / 100) * fs * 0.15;
      const c = fx.color ?? el.color;
      return {
        text: { textShadow: `${round(ux * d)}px ${round(uy * d)}px 0px ${rgba(c, 0.5)}, ${round(ux * d * 2)}px ${round(uy * d * 2)}px 0px ${rgba(c, 0.25)}` },
      };
    }
    case "outline": {
      const w = (fx.thickness / 100) * fs * 0.06;
      // paint-order draws the stroke under the fill, so double the width to show `w` outside the glyph.
      return { text: { WebkitTextStroke: `${round(w * 2)}px ${fx.color}`, paintOrder: "stroke fill" } };
    }
    case "hollow": {
      const w = Math.max(0.5, (fx.thickness / 100) * fs * 0.05);
      return { text: { WebkitTextFillColor: "transparent", WebkitTextStroke: `${round(w)}px ${el.color}` } };
    }
    case "splice": {
      const [ux, uy] = directionVector(fx.direction);
      const d = (fx.offset / 100) * fs * 0.12;
      const w = Math.max(0.5, (fx.thickness / 100) * fs * 0.05);
      return {
        text: {
          WebkitTextFillColor: "transparent",
          WebkitTextStroke: `${round(w)}px ${el.color}`,
          textShadow: `${round(ux * d)}px ${round(uy * d)}px 0px ${fx.color}`,
        },
      };
    }
    case "neon": {
      const k = fx.intensity / 100;
      const glow = (m: number) => `0px 0px ${round(fs * m * (0.2 + k))}px ${rgba(el.color, 0.6 + 0.4 * k)}`;
      return { text: { WebkitTextFillColor: lighten(el.color, 0.6), textShadow: [glow(0.04), glow(0.12), glow(0.3)].join(", ") } };
    }
    case "glitch": {
      const d = (fx.offset / 100) * fs * 0.08;
      const [a, b] = fx.palette === "blue-red" ? ["#2563eb", "#ef4444"] : ["#00e5ff", "#ff00d4"];
      return { text: { textShadow: `${round(-d)}px 0px 0px ${a}, ${round(d)}px 0px 0px ${b}` } };
    }
    case "background": {
      const pad = (fx.spread / 100) * fs * 0.6;
      const radius = (fx.roundness / 100) * ((fs * el.lineHeight) / 2 + pad);
      return {
        text: {},
        wrapper: {
          background: rgba(fx.color, fx.opacity / 100),
          padding: round(pad),
          margin: round(-pad),
          borderRadius: round(radius),
        },
      };
    }
  }
}

// ---------------------------------------------------------------- curve

export interface CurveLayout {
  /** SVG path for the baseline arc. */
  d: string;
  width: number;
  height: number;
}

/**
 * Arc layout for curved text. `curve` 100 bends the text into ~90% of a
 * circle; the sign picks the direction (positive = arch, negative = smile).
 * `textLength` is the measured straight length in px.
 */
export function curveLayout(curve: number, textLength: number, fontSize: number): CurveLayout | null {
  if (!curve || textLength <= 0) return null;
  const theta = (Math.abs(curve) / 100) * Math.PI * 1.8;
  const R = textLength / theta;
  const chord = 2 * R * Math.sin(theta / 2);
  const sag = R * (1 - Math.cos(theta / 2));
  const ascent = fontSize * 0.95;
  const descent = fontSize * 0.35;
  const width = Math.max(chord, theta > Math.PI ? 2 * R : chord) + fontSize;
  const cx = width / 2;
  const large = theta > Math.PI ? 1 : 0;
  if (curve > 0) {
    // Arch: endpoints low, apex at the top.
    const y = ascent + sag;
    const d = `M${round(cx - chord / 2)} ${round(y)} A${round(R)} ${round(R)} 0 ${large} 1 ${round(cx + chord / 2)} ${round(y)}`;
    const height = theta > Math.PI ? ascent + 2 * R + descent : y + descent;
    return { d, width: round(width), height: round(height) };
  }
  // Smile: endpoints high, lowest point at the bottom.
  const y = ascent + (theta > Math.PI ? 2 * R - sag : 0);
  const d = `M${round(cx - chord / 2)} ${round(y)} A${round(R)} ${round(R)} 0 ${large} 0 ${round(cx + chord / 2)} ${round(y)}`;
  const height = theta > Math.PI ? ascent + 2 * R + descent : ascent + sag + descent;
  return { d, width: round(width), height: round(height) };
}

let measureCtx: CanvasRenderingContext2D | null = null;

/** Measure a single line of text with the element's font (call after fonts are ready). */
export function measureTextWidth(text: string, el: Pick<TextElement, "fontFamily" | "fontSize" | "fontWeight" | "italic" | "letterSpacing" | "uppercase">): number {
  if (typeof document === "undefined") return text.length * el.fontSize * 0.55;
  measureCtx ??= document.createElement("canvas").getContext("2d");
  if (!measureCtx) return text.length * el.fontSize * 0.55;
  measureCtx.font = `${el.italic ? "italic " : ""}${el.fontWeight} ${el.fontSize}px ${el.fontFamily}`;
  const t = el.uppercase ? text.toUpperCase() : text;
  return measureCtx.measureText(t).width + el.letterSpacing * t.length;
}
