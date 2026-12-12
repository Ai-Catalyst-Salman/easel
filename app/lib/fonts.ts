/**
 * Curated Google Fonts catalogue (all SIL OFL or Apache 2.0) and a lazy
 * loader. One stylesheet per family declares every weight; the browser only
 * downloads glyph files for faces that are actually used. Callers await
 * `loadFont()` (which ends with `document.fonts.ready`) before measuring.
 */

export type FontCategory = "Sans Serif" | "Serif" | "Display" | "Handwriting" | "Monospaced";

export interface FontDef {
  family: string;
  category: FontCategory;
  /** css2 axis spec, e.g. "wght@100..900" or "ital,wght@0,400;0,700;1,400". */
  axes: string;
  /** Upright weights available (for disabling Bold). */
  weights: number[];
  italic: boolean;
}

const range = (a: number, b: number) => Array.from({ length: (b - a) / 100 + 1 }, (_, i) => a + i * 100);
const v = (family: string, category: FontCategory, min: number, max: number, italic: boolean): FontDef => ({
  family,
  category,
  axes: italic ? `ital,wght@0,${min}..${max};1,${min}..${max}` : `wght@${min}..${max}`,
  weights: range(min, max),
  italic,
});
const s = (family: string, category: FontCategory, weights: number[], italicWeights: number[] = []): FontDef => ({
  family,
  category,
  axes: italicWeights.length
    ? `ital,wght@${[...weights.map((w) => `0,${w}`), ...italicWeights.map((w) => `1,${w}`)].join(";")}`
    : weights.length === 1 && weights[0] === 400
      ? ""
      : `wght@${weights.join(";")}`,
  weights,
  italic: italicWeights.length > 0,
});

export const FONT_CATALOGUE: FontDef[] = [
  v("Inter", "Sans Serif", 100, 900, true),
  v("Roboto", "Sans Serif", 100, 900, true),
  v("Open Sans", "Sans Serif", 300, 800, true),
  v("Montserrat", "Sans Serif", 100, 900, true),
  s("Poppins", "Sans Serif", range(100, 900), range(100, 900)),
  s("Lato", "Sans Serif", [100, 300, 400, 700, 900], [100, 300, 400, 700, 900]),
  v("DM Sans", "Sans Serif", 100, 900, true),
  v("Work Sans", "Sans Serif", 100, 900, true),
  v("Nunito", "Sans Serif", 200, 900, true),
  v("Raleway", "Sans Serif", 100, 900, true),
  v("Rubik", "Sans Serif", 300, 900, true),
  v("Manrope", "Sans Serif", 200, 800, false),
  v("Space Grotesk", "Sans Serif", 300, 700, false),
  v("Outfit", "Sans Serif", 100, 900, false),
  v("Archivo", "Sans Serif", 100, 900, true),
  v("Public Sans", "Sans Serif", 100, 900, true),
  v("League Spartan", "Sans Serif", 100, 900, false),
  v("Josefin Sans", "Sans Serif", 100, 700, true),

  v("Playfair Display", "Serif", 400, 900, true),
  s("Merriweather", "Serif", [300, 400, 700, 900], [300, 400, 700, 900]),
  v("Lora", "Serif", 400, 700, true),
  s("Libre Baskerville", "Serif", [400, 700], [400]),
  v("EB Garamond", "Serif", 400, 800, true),
  s("Cormorant Garamond", "Serif", [300, 400, 500, 600, 700], [300, 400, 500, 600, 700]),
  s("DM Serif Display", "Serif", [400], [400]),
  v("Crimson Pro", "Serif", 200, 900, true),
  v("Roboto Slab", "Serif", 100, 900, false),
  s("Arvo", "Serif", [400, 700], [400, 700]),

  s("Bebas Neue", "Display", [400]),
  s("Anton", "Display", [400]),
  v("Oswald", "Display", 200, 700, false),
  s("Abril Fatface", "Display", [400]),
  s("Righteous", "Display", [400]),
  s("Lobster", "Display", [400]),
  s("Bungee", "Display", [400]),
  s("Alfa Slab One", "Display", [400]),

  s("Pacifico", "Handwriting", [400]),
  v("Caveat", "Handwriting", 400, 700, false),
  v("Dancing Script", "Handwriting", 400, 700, false),
  s("Great Vibes", "Handwriting", [400]),
  s("Satisfy", "Handwriting", [400]),
  s("Permanent Marker", "Handwriting", [400]),
  s("Shadows Into Light", "Handwriting", [400]),

  v("JetBrains Mono", "Monospaced", 100, 800, true),
  s("Space Mono", "Monospaced", [400, 700], [400, 700]),
  s("IBM Plex Mono", "Monospaced", [100, 200, 300, 400, 500, 600, 700], [100, 200, 300, 400, 500, 600, 700]),
];

export const FONT_CATEGORIES: FontCategory[] = ["Sans Serif", "Serif", "Display", "Handwriting", "Monospaced"];

const FALLBACK: Record<FontCategory, string> = {
  "Sans Serif": "system-ui, sans-serif",
  Serif: "Georgia, serif",
  Display: "Impact, sans-serif",
  Handwriting: "cursive",
  Monospaced: "ui-monospace, monospace",
};

const byFamily = new Map(FONT_CATALOGUE.map((f) => [f.family.toLowerCase(), f]));

/** First family name of a CSS font-family stack, without quotes. */
export function primaryFamily(stack: string): string {
  return (stack.split(",")[0] ?? "").trim().replace(/^["']|["']$/g, "");
}

export function findFont(stackOrFamily: string): FontDef | undefined {
  return byFamily.get(primaryFamily(stackOrFamily).toLowerCase());
}

/** CSS font-family stack stored on text elements. */
export function fontStack(family: string): string {
  const def = findFont(family);
  const fallback = def ? FALLBACK[def.category] : "system-ui, sans-serif";
  return `"${def?.family ?? family}", ${fallback}`;
}

export function displayName(stack: string): string {
  return findFont(stack)?.family ?? primaryFamily(stack) ?? "Font";
}

export function hasBold(stack: string): boolean {
  const def = findFont(stack);
  return !def || def.weights.some((w) => w >= 600);
}

export function hasItalic(stack: string): boolean {
  const def = findFont(stack);
  return !def || def.italic;
}

/** Nearest available weight (for presets asking for 800 on a 400-only face). */
export function nearestWeight(stack: string, wanted: number): number {
  const def = findFont(stack);
  if (!def) return wanted;
  return def.weights.reduce((best, w) => (Math.abs(w - wanted) < Math.abs(best - wanted) ? w : best), def.weights[0]);
}

export function cssUrl(def: FontDef): string {
  const fam = encodeURIComponent(def.family).replace(/%20/g, "+");
  return `https://fonts.googleapis.com/css2?family=${fam}${def.axes ? `:${def.axes}` : ""}&display=swap`;
}

const cssLoads = new Map<string, Promise<void>>();

/** Inject the family's stylesheet once. Resolves when it has loaded (or failed). */
export function ensureFontCss(family: string): Promise<void> {
  const def = findFont(family);
  if (!def || typeof document === "undefined") return Promise.resolve();
  const key = def.family;
  const existing = cssLoads.get(key);
  if (existing) return existing;
  const p = new Promise<void>((resolve) => {
    const link = document.createElement("link");
    link.rel = "stylesheet";
    link.href = cssUrl(def);
    link.dataset.easelFont = def.family;
    link.onload = () => resolve();
    link.onerror = () => resolve();
    document.head.appendChild(link);
  });
  cssLoads.set(key, p);
  return p;
}

export function ensureAllFontCss(): Promise<void> {
  return Promise.all(FONT_CATALOGUE.map((f) => ensureFontCss(f.family))).then(() => undefined);
}

/**
 * Load a face and wait until the document's fonts are settled, so text
 * measured afterwards uses the real metrics.
 */
export async function loadFont(stack: string, weight = 400, italic = false): Promise<void> {
  if (typeof document === "undefined" || !("fonts" in document)) return;
  const def = findFont(stack);
  if (!def) return;
  await ensureFontCss(def.family);
  try {
    await document.fonts.load(`${italic ? "italic " : ""}${weight} 32px "${def.family}"`);
  } catch {
    /* network failure: fall back silently to the stack's fallback */
  }
  await document.fonts.ready;
}

/** Load every face used by text elements in a document. */
export async function loadDocumentFonts(pages: { elements: { type: string }[] }[]): Promise<void> {
  const wanted = new Map<string, { stack: string; weight: number; italic: boolean }>();
  for (const p of pages)
    for (const e of p.elements as { type: string; fontFamily?: string; fontWeight?: number; italic?: boolean }[])
      if (e.type === "text" && e.fontFamily) {
        const key = `${e.fontFamily}|${e.fontWeight}|${e.italic}`;
        wanted.set(key, { stack: e.fontFamily, weight: e.fontWeight ?? 400, italic: !!e.italic });
      }
  await Promise.all([...wanted.values()].map((w) => loadFont(w.stack, w.weight, w.italic)));
}

// ---------------------------------------------------------------- pairings

export interface FontPairing {
  id: string;
  heading: string;
  body: string;
  headingWeight: number;
  sample: { kicker: string; title: string; body: string };
}

/** Original pairings for the Text drawer's "Font combinations". */
export const FONT_PAIRINGS: FontPairing[] = [
  { id: "editorial", heading: "Playfair Display", body: "Inter", headingWeight: 700, sample: { kicker: "THE WEEKLY", title: "Slow Mornings", body: "Notes on making time for the small things." } },
  { id: "launch", heading: "Bebas Neue", body: "Open Sans", headingWeight: 400, sample: { kicker: "NOW LIVE", title: "LAUNCH DAY", body: "Everything you need, in one place." } },
  { id: "studio", heading: "Montserrat", body: "Lora", headingWeight: 800, sample: { kicker: "Studio notes", title: "Make It Simple", body: "Good design is mostly subtraction." } },
  { id: "garden", heading: "Dancing Script", body: "Nunito", headingWeight: 700, sample: { kicker: "you're invited", title: "Garden Party", body: "Saturday at four, bring a friend." } },
  { id: "report", heading: "Space Grotesk", body: "IBM Plex Mono", headingWeight: 700, sample: { kicker: "Q3 REVIEW", title: "Signals & Noise", body: "What the numbers told us this quarter." } },
  { id: "classic", heading: "Libre Baskerville", body: "Work Sans", headingWeight: 700, sample: { kicker: "Since 1998", title: "Good Craft", body: "Made slowly, made to last." } },
  { id: "retro", heading: "Righteous", body: "Rubik", headingWeight: 400, sample: { kicker: "SIDE A", title: "Night Drive", body: "Ten tracks for the long road home." } },
  { id: "minimal", heading: "DM Serif Display", body: "DM Sans", headingWeight: 400, sample: { kicker: "Portfolio", title: "Quiet Rooms", body: "Interiors photographed in natural light." } },
  { id: "bold", heading: "Anton", body: "Roboto", headingWeight: 400, sample: { kicker: "TRAINING", title: "NO DAYS OFF", body: "Six weeks. One plan. Show up." } },
  { id: "notes", heading: "Caveat", body: "Manrope", headingWeight: 700, sample: { kicker: "to do", title: "Weekend list", body: "Farmers market, call Sam, finish the book." } },
];
