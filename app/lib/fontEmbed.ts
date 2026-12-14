/**
 * Pure helpers for embedding web fonts into an export SVG. An SVG drawn to a
 * canvas cannot fetch anything, so every face it needs must be inlined as a
 * data URL. Only faces whose unicode-range covers characters actually on the
 * page (and whose weight/style are used) are kept, so exports stay small.
 */

export interface FontFace {
  family: string;
  style: "normal" | "italic";
  /** Inclusive weight range (a static face has min === max). */
  weight: [number, number];
  /** Inclusive code point ranges; empty means "all". */
  ranges: [number, number][];
  /** The url(...) targets in src, in order. */
  urls: string[];
  /** The original block text. */
  css: string;
}

const prop = (block: string, name: string) => new RegExp(`${name}\\s*:\\s*([^;}]+)`, "i").exec(block)?.[1].trim();

/** Parse one `unicode-range` value (supports `U+0-7F`, `U+4??` wildcards and lists). */
export function parseUnicodeRange(value: string): [number, number][] {
  const out: [number, number][] = [];
  for (const part of value.split(",")) {
    const m = /u\+([0-9a-f?]+)(?:-([0-9a-f]+))?/i.exec(part.trim());
    if (!m) continue;
    if (m[1].includes("?")) {
      out.push([parseInt(m[1].replace(/\?/g, "0"), 16), parseInt(m[1].replace(/\?/g, "F"), 16)]);
    } else {
      const a = parseInt(m[1], 16);
      out.push([a, m[2] ? parseInt(m[2], 16) : a]);
    }
  }
  return out;
}

/** Split a stylesheet into its @font-face blocks. */
export function parseFontFaces(css: string): FontFace[] {
  const faces: FontFace[] = [];
  for (const m of css.matchAll(/@font-face\s*\{[^}]*\}/gi)) {
    const block = m[0];
    const family = (prop(block, "font-family") ?? "").replace(/^["']|["']$/g, "");
    const style = /italic|oblique/i.test(prop(block, "font-style") ?? "") ? "italic" : "normal";
    const w = (prop(block, "font-weight") ?? "400").split(/\s+/).map((n) => (n === "bold" ? 700 : n === "normal" ? 400 : Number(n)));
    const weight: [number, number] = [w[0] || 400, w[1] || w[0] || 400];
    const ur = prop(block, "unicode-range");
    const urls = [...block.matchAll(/url\(\s*(['"]?)([^'")]+)\1\s*\)/gi)].map((u) => u[2]);
    if (family && urls.length) faces.push({ family, style, weight, ranges: ur ? parseUnicodeRange(ur) : [], urls, css: block });
  }
  return faces;
}

/** True if any code point falls inside the face's unicode-range (or it has none). */
export function faceCovers(face: Pick<FontFace, "ranges">, codePoints: Iterable<number>): boolean {
  if (!face.ranges.length) return true;
  for (const cp of codePoints) for (const [a, b] of face.ranges) if (cp >= a && cp <= b) return true;
  return false;
}

/** Code points used by a string (with an upper-case copy when text is transformed). */
export function codePointsOf(text: string, uppercase = false): Set<number> {
  const s = new Set<number>();
  for (const ch of uppercase ? text + text.toUpperCase() : text) s.add(ch.codePointAt(0)!);
  return s;
}

export interface FaceUse {
  weight: number;
  italic: boolean;
}

/** The faces of one family needed for the given weights/styles and characters. */
export function selectFaces(faces: FontFace[], uses: FaceUse[], codePoints: Set<number>): FontFace[] {
  return faces.filter((f) => {
    const used = uses.some((u) => (u.italic ? "italic" : "normal") === f.style && u.weight >= f.weight[0] && u.weight <= f.weight[1]);
    // Fall back to the nearest static weight when no face range contains the requested weight.
    const nearest =
      !used &&
      uses.some((u) => {
        const same = faces.filter((g) => g.style === (u.italic ? "italic" : "normal"));
        if (!same.length || same.some((g) => u.weight >= g.weight[0] && u.weight <= g.weight[1])) return false;
        const dist = (g: FontFace) => Math.min(Math.abs(u.weight - g.weight[0]), Math.abs(u.weight - g.weight[1]));
        const best = Math.min(...same.map(dist));
        return f.style === (u.italic ? "italic" : "normal") && dist(f) === best;
      });
    return (used || nearest) && faceCovers(f, codePoints);
  });
}

/** Replace each url(...) in a face block with the mapped data URL. */
export function inlineFaceUrls(face: FontFace, dataUrls: Map<string, string>): string {
  return face.css.replace(/url\(\s*(['"]?)([^'")]+)\1\s*\)/gi, (whole, _q, url: string) => {
    const d = dataUrls.get(url);
    return d ? `url("${d}")` : whole;
  });
}
