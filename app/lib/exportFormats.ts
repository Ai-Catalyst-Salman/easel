import { dropGeometry, shadowExtent } from "./shadow";
import type { EditorDocument, EditorElement, Page, ShapeElement, TableEdge, TableElement, TextElement } from "./schema";
import { chartSummary } from "./chart";
import { primaryFamily } from "./fonts";
import { directionVector } from "./textEffects";
import { sanitizeHtml } from "./sanitize";

/**
 * Pure (DOM-light) builders for the export formats. Rasterizing lives in
 * lib/render.ts; this module turns already-encoded page images and the
 * document model into PDF / ZIP / PPTX bytes, so it is unit-testable in
 * jsdom. Heavy libraries are imported lazily to keep the editor bundle lean.
 */

// ---------------------------------------------------------------- page selection

/** "All pages" or a compact list like "Pages 1–3, 5" (1-based). */
export function describePages(selected: number[], total: number): string {
  const s = [...new Set(selected)].filter((i) => i >= 0 && i < total).sort((a, b) => a - b);
  if (!s.length) return "No pages";
  if (s.length === total) return total === 1 ? "Page 1" : `All pages (${total})`;
  const parts: string[] = [];
  for (let i = 0; i < s.length; i++) {
    let j = i;
    while (j + 1 < s.length && s[j + 1] === s[j] + 1) j++;
    parts.push(j > i ? `${s[i] + 1}–${s[j] + 1}` : `${s[i] + 1}`);
    i = j;
  }
  return `${s.length === 1 ? "Page" : "Pages"} ${parts.join(", ")}`;
}

/** Parse "1-3, 5" (1-based, inclusive) into sorted 0-based indexes; invalid parts are ignored. */
export function parsePageRange(input: string, total: number): number[] {
  const out = new Set<number>();
  for (const part of input.split(/[,;\s]+/)) {
    const m = /^(\d+)(?:\s*[-–]\s*(\d+))?$/.exec(part.trim());
    if (!m) continue;
    let a = Number(m[1]);
    let b = m[2] ? Number(m[2]) : a;
    if (a > b) [a, b] = [b, a];
    for (let i = Math.max(1, a); i <= Math.min(total, b); i++) out.add(i - 1);
  }
  return [...out].sort((x, y) => x - y);
}

// ---------------------------------------------------------------- file signatures

export type SniffedType = "png" | "jpg" | "pdf" | "zip" | null;

/** Identify a file by its magic bytes. */
export function sniff(bytes: Uint8Array): SniffedType {
  const b = bytes;
  if (b.length >= 8 && b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47 && b[4] === 0x0d && b[5] === 0x0a && b[6] === 0x1a && b[7] === 0x0a) return "png";
  if (b.length >= 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return "jpg";
  if (b.length >= 5 && b[0] === 0x25 && b[1] === 0x50 && b[2] === 0x44 && b[3] === 0x46 && b[4] === 0x2d) return "pdf";
  if (b.length >= 4 && b[0] === 0x50 && b[1] === 0x4b && b[2] === 0x03 && b[3] === 0x04) return "zip";
  return null;
}

/** Width/height from a PNG IHDR chunk. */
export function pngSize(bytes: Uint8Array): { width: number; height: number } | null {
  if (sniff(bytes) !== "png" || bytes.length < 24) return null;
  const v = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  return { width: v.getUint32(16), height: v.getUint32(20) };
}

export function base64FromBytes(bytes: Uint8Array): string {
  let bin = "";
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(bin);
}

// ---------------------------------------------------------------- colours

const NAMED: Record<string, string> = { black: "000000", white: "FFFFFF", red: "FF0000", green: "008000", blue: "0000FF", gray: "808080", grey: "808080" };

/** CSS colour -> PPTX hex (no '#') + alpha 0..1. Unknown syntaxes return null. */
export function cssColorToHex(input: string | undefined | null): { hex: string; alpha: number } | null {
  if (!input) return null;
  const c = input.trim().toLowerCase();
  if (c === "transparent" || c === "none") return { hex: "000000", alpha: 0 };
  if (NAMED[c]) return { hex: NAMED[c], alpha: 1 };
  let m = /^#([0-9a-f]{3,8})$/.exec(c);
  if (m) {
    let h = m[1];
    if (h.length === 3 || h.length === 4) h = [...h].map((x) => x + x).join("");
    if (h.length !== 6 && h.length !== 8) return null;
    return { hex: h.slice(0, 6).toUpperCase(), alpha: h.length === 8 ? parseInt(h.slice(6), 16) / 255 : 1 };
  }
  m = /^rgba?\(\s*([\d.]+)[\s,]+([\d.]+)[\s,]+([\d.]+)(?:[\s,/]+([\d.]+%?))?\s*\)$/.exec(c);
  if (m) {
    const hex = [m[1], m[2], m[3]].map((n) => Math.max(0, Math.min(255, Math.round(Number(n)))).toString(16).padStart(2, "0")).join("");
    const a = m[4] === undefined ? 1 : m[4].endsWith("%") ? Number(m[4].slice(0, -1)) / 100 : Number(m[4]);
    return { hex: hex.toUpperCase(), alpha: Math.max(0, Math.min(1, a)) };
  }
  return null;
}

// ---------------------------------------------------------------- rich text -> runs

export interface TextRun {
  text: string;
  bold?: boolean;
  italic?: boolean;
  underline?: boolean;
  strike?: boolean;
  color?: string;
}
export interface TextParagraph {
  runs: TextRun[];
  list: "none" | "bullet" | "number";
}

const BLOCK = new Set(["DIV", "P", "LI", "UL", "OL", "H1", "H2", "H3", "H4", "H5", "H6", "BLOCKQUOTE"]);

/** Flatten sanitized text-element HTML into paragraphs of styled runs. */
export function htmlToParagraphs(html: string, base: Pick<TextElement, "listType"> = { listType: "none" }): TextParagraph[] {
  const doc = new DOMParser().parseFromString(`<body>${sanitizeHtml(html)}</body>`, "text/html");
  const paras: TextParagraph[] = [];
  const baseList = base.listType;
  let cur: TextParagraph = { runs: [], list: baseList };
  const flush = (force = false) => {
    if (cur.runs.length || force) paras.push(cur);
    cur = { runs: [], list: cur.list };
  };
  const walk = (node: Node, style: Omit<TextRun, "text">, list: TextParagraph["list"]) => {
    if (node.nodeType === 3) {
      const t = (node.textContent ?? "").replace(/\n/g, " ");
      if (t) {
        cur.list = list;
        cur.runs.push({ text: t, ...style });
      }
      return;
    }
    if (node.nodeType !== 1) return;
    const el = node as HTMLElement;
    const tag = el.tagName;
    if (tag === "BR") {
      flush(true);
      return;
    }
    const next = { ...style };
    if (tag === "B" || tag === "STRONG") next.bold = true;
    if (tag === "I" || tag === "EM") next.italic = true;
    if (tag === "U") next.underline = true;
    if (tag === "S" || tag === "STRIKE" || tag === "DEL") next.strike = true;
    const st = el.style;
    if (st) {
      const fw = st.fontWeight;
      if (fw) next.bold = fw === "bold" || Number(fw) >= 600;
      if (st.fontStyle) next.italic = st.fontStyle === "italic";
      const deco = st.textDecoration || st.textDecorationLine;
      if (deco?.includes("underline")) next.underline = true;
      if (deco?.includes("line-through")) next.strike = true;
      const col = cssColorToHex(st.color);
      if (col && col.alpha > 0) next.color = col.hex;
    }
    const childList = tag === "UL" ? "bullet" : tag === "OL" ? "number" : list;
    const block = BLOCK.has(tag);
    if (block && tag !== "UL" && tag !== "OL") flush();
    for (const ch of Array.from(el.childNodes)) walk(ch, next, childList);
    if (block && tag !== "UL" && tag !== "OL") flush(tag !== "LI" && cur.runs.length === 0 && el.childNodes.length === 0);
  };
  for (const ch of Array.from(doc.body.childNodes)) walk(ch, {}, baseList);
  flush();
  // Drop a trailing empty paragraph produced by a final <br>.
  while (paras.length > 1 && !paras[paras.length - 1].runs.length) paras.pop();
  return paras.length ? paras : [{ runs: [{ text: "" }], list: baseList }];
}

// ---------------------------------------------------------------- PDF / ZIP

export interface EncodedPage {
  bytes: Uint8Array;
  kind: "jpg" | "png";
  /** Logical page size in px (the PDF page is px × 0.75 pt). */
  width: number;
  height: number;
}

export async function buildPdf(pages: EncodedPage[], meta: { title: string }): Promise<Uint8Array> {
  const { PDFDocument } = await import("pdf-lib");
  const pdf = await PDFDocument.create();
  pdf.setTitle(meta.title || "Design");
  pdf.setCreator("Easel");
  pdf.setProducer("Easel export (pdf-lib)");
  for (const p of pages) {
    // pdf-lib reads through a DataView of the whole buffer, so views must start at offset 0.
    const bytes = p.bytes.byteOffset ? p.bytes.slice() : p.bytes;
    const img = p.kind === "jpg" ? await pdf.embedJpg(bytes) : await pdf.embedPng(bytes);
    const w = p.width * 0.75;
    const h = p.height * 0.75;
    pdf.addPage([w, h]).drawImage(img, { x: 0, y: 0, width: w, height: h });
  }
  return pdf.save({ useObjectStreams: true });
}

export async function buildZip(files: { name: string; bytes: Uint8Array }[]): Promise<Uint8Array> {
  const { default: JSZip } = await import("jszip");
  const zip = new JSZip();
  // PNG/JPEG are already compressed: store them as-is.
  for (const f of files) zip.file(f.name, f.bytes, { binary: true, compression: "STORE" });
  return zip.generateAsync({ type: "uint8array", compression: "STORE" });
}

// ---------------------------------------------------------------- PPTX

const IN = (px: number) => px / 96;
const PT = (px: number) => Math.round(px * 0.75 * 100) / 100;

export type PptxPlan = { kind: "text" } | { kind: "shape"; shape: "rect" | "roundRect" | "ellipse" | "triangle" | "diamond" | "line" } | { kind: "table" } | { kind: "image" };

const CAP: Partial<Record<ShapeElement["startCap"], "triangle" | "oval" | "diamond">> = { arrow: "triangle", circle: "oval", diamond: "diamond" };

/** How an element is written to PPTX: editable text, a native shape, or a picture. */
export function pptxPlan(el: EditorElement): PptxPlan {
  const sk = el.shadow?.kind ?? "none";
  if (el.type === "text") {
    const native = sk === "none" && el.curve === 0 && (el.effect.kind === "none" || el.effect.kind === "shadow") && cssColorToHex(el.color) !== null;
    return native ? { kind: "text" } : { kind: "image" };
  }
  if (el.type === "shape") {
    // Batch 4A: a drop shadow maps to the native outer shadow; glow/outline/curved are rasterized.
    if (el.gradient || (sk !== "none" && sk !== "drop")) return { kind: "image" };
    const fill = cssColorToHex(el.fill);
    const stroke = el.strokeWidth > 0 ? cssColorToHex(el.stroke) : { hex: "000000", alpha: 0 };
    if (!fill || !stroke) return { kind: "image" };
    switch (el.shape) {
      case "rect":
        return { kind: "shape", shape: el.cornerRadius > 0 ? "roundRect" : "rect" };
      case "ellipse":
        return { kind: "shape", shape: "ellipse" };
      case "triangle":
        return { kind: "shape", shape: "triangle" };
      case "diamond":
        return { kind: "shape", shape: "diamond" };
      case "line":
      case "arrow": {
        const ok = (c: ShapeElement["startCap"]) => c === "none" || CAP[c] !== undefined;
        return el.shape === "arrow" || (ok(el.startCap) && ok(el.endCap)) ? { kind: "shape", shape: "line" } : { kind: "image" };
      }
      default:
        return { kind: "image" };
    }
  }
  if (el.type === "table") {
    // Native PowerPoint tables cannot rotate, fade or cast shadows: those are rasterized.
    const colours = [el.color, ...el.cells.flat().flatMap((c) => [c.fill, c.color ?? el.color]), ...Object.values(el.borders).map((b) => b.color)];
    const ok = sk === "none" && el.rotation === 0 && el.opacity === 1 && colours.every((c) => c === "transparent" || cssColorToHex(c) !== null);
    return ok ? { kind: "table" } : { kind: "image" };
  }
  // Photo grids and charts are pictures (deterministic SVG rendering, parity §2–3).
  return { kind: "image" };
}

type PptxBorder = { type: "none" | "solid" | "dash"; pt: number; color: string };
const pptxEdge = (e: TableEdge): PptxBorder =>
  e.style === "none" || e.width <= 0 ? { type: "none", pt: 0, color: "000000" } : { type: e.style === "solid" ? "solid" : "dash", pt: PT(e.width), color: cssColorToHex(e.color)?.hex ?? "000000" };

/**
 * Rows for pptxgenjs `addTable`: covered (merged) cells are omitted, spans set
 * via colspan/rowspan, borders per side in TRBL order (outer vs inner edges).
 */
export function pptxTableRows(el: TableElement): { text: string; options: Record<string, unknown> }[][] {
  const R = el.cells.length;
  const C = el.cells[0]?.length ?? 0;
  const covered = new Set<string>();
  const span = new Map<string, { rs: number; cs: number }>();
  for (const m of el.merges) {
    span.set(`${m.r},${m.c}`, { rs: m.rs, cs: m.cs });
    for (let r = m.r; r < m.r + m.rs; r++) for (let c = m.c; c < m.c + m.cs; c++) if (r !== m.r || c !== m.c) covered.add(`${r},${c}`);
  }
  const rows: { text: string; options: Record<string, unknown> }[][] = [];
  for (let r = 0; r < R; r++) {
    const row: { text: string; options: Record<string, unknown> }[] = [];
    for (let c = 0; c < C; c++) {
      if (covered.has(`${r},${c}`)) continue;
      const cell = el.cells[r][c];
      const sp = span.get(`${r},${c}`) ?? { rs: 1, cs: 1 };
      const last = { r: r + sp.rs - 1, c: c + sp.cs - 1 };
      const fill = cell.fill !== "transparent" ? cssColorToHex(cell.fill) : null;
      const color = cssColorToHex(cell.color ?? el.color);
      row.push({
        text: cell.text,
        options: {
          ...(sp.cs > 1 ? { colspan: sp.cs } : {}),
          ...(sp.rs > 1 ? { rowspan: sp.rs } : {}),
          ...(fill && fill.alpha > 0 ? { fill: { color: fill.hex, ...(fill.alpha < 1 ? { transparency: Math.round((1 - fill.alpha) * 100) } : {}) } } : {}),
          ...(color ? { color: color.hex } : {}),
          bold: !!cell.bold,
          italic: !!cell.italic,
          align: cell.align ?? el.align,
          border: [
            pptxEdge(r === 0 ? el.borders.top : el.borders.innerH),
            pptxEdge(last.c === C - 1 ? el.borders.right : el.borders.innerV),
            pptxEdge(last.r === R - 1 ? el.borders.bottom : el.borders.innerH),
            pptxEdge(c === 0 ? el.borders.left : el.borders.innerV),
          ],
        },
      });
    }
    rows.push(row);
  }
  return rows;
}

function tableOptions(el: TableElement) {
  return {
    x: IN(el.x),
    y: IN(el.y),
    w: IN(el.width),
    colW: el.colWidths.map((f) => IN(f * el.width)),
    rowH: el.rowHeights.map((f) => IN(f * el.height)),
    fontFace: primaryFamily(el.fontFamily),
    fontSize: PT(el.fontSize),
    valign: el.valign,
    // Inches (always < 1 in: padding is at most 40 px).
    margin: IN(el.padding),
    autoPage: false,
  };
}

/** Pad (px) around rasterized elements so effects and strokes are not clipped. */
export function rasterPad(el: EditorElement): number {
  return Math.round(Math.min(120, Math.max(8, Math.max(el.width, el.height) * 0.12))) + shadowExtent(el);
}

/** PPTX outer shadow for an element drop shadow (same geometry as the canvas filter). */
export function pptxDropShadow(el: EditorElement): object | undefined {
  const s = el.shadow;
  if (!s || s.kind !== "drop") return undefined;
  const g = dropGeometry(s, el.width, el.height);
  const c = cssColorToHex(s.color) ?? { hex: "000000", alpha: 1 };
  return {
    type: "outer",
    angle: Math.round(((Math.atan2(g.dy, g.dx) * 180) / Math.PI + 360) % 360),
    offset: PT(Math.hypot(g.dx, g.dy)),
    blur: PT(g.blur),
    color: c.hex,
    opacity: Math.round((s.intensity / 100) * c.alpha * 100) / 100,
  };
}

export interface PptxRasterizer {
  /** Base64 PNG (no prefix) of the element unrotated, padded by `pad` px on every side. */
  element(el: EditorElement, pad: number): Promise<string>;
  /** Base64 PNG of a page background that is not a plain colour. */
  background(page: Page): Promise<string>;
}

type Slide = {
  background?: object;
  addText(text: unknown, opts: object): void;
  addShape(shape: string, opts: object): void;
  addImage(opts: object): void;
  addTable(rows: unknown, opts: object): void;
  addNotes(notes: string): void;
};

function textRuns(el: TextElement) {
  const paras = htmlToParagraphs(el.html, el);
  const out: { text: string; options: object }[] = [];
  paras.forEach((p, pi) => {
    const runs = p.runs.length ? p.runs : [{ text: "" }];
    runs.forEach((r, ri) => {
      const t = el.uppercase ? r.text.toUpperCase() : r.text;
      out.push({
        text: t,
        options: {
          ...(r.bold !== undefined ? { bold: r.bold } : {}),
          ...(r.italic !== undefined ? { italic: r.italic } : {}),
          ...(r.underline ? { underline: { style: "sng" } } : {}),
          ...(r.strike ? { strike: "sngStrike" } : {}),
          ...(r.color ? { color: r.color } : {}),
          ...(p.list === "bullet" ? { bullet: true } : p.list === "number" ? { bullet: { type: "number" } } : {}),
          ...(ri === runs.length - 1 && pi < paras.length - 1 ? { breakLine: true } : {}),
        },
      });
    });
  });
  return out;
}

function textOptions(el: TextElement) {
  const color = cssColorToHex(el.color)!;
  const fx = el.effect;
  let shadow: object | undefined;
  if (fx.kind === "shadow") {
    const [ux, uy] = directionVector(fx.direction);
    const d = (fx.offset / 100) * el.fontSize * 0.25;
    const sc = cssColorToHex(fx.color) ?? { hex: "000000", alpha: 1 };
    shadow = {
      type: "outer",
      angle: Math.round(((Math.atan2(uy, ux) * 180) / Math.PI + 360) % 360),
      offset: PT(d),
      blur: PT((fx.blur / 100) * el.fontSize * 0.3),
      color: sc.hex,
      opacity: Math.round((fx.opacity / 100) * sc.alpha * 100) / 100,
    };
  }
  return {
    x: IN(el.x),
    y: IN(el.y),
    w: IN(el.width),
    h: IN(el.height),
    fontFace: primaryFamily(el.fontFamily),
    fontSize: PT(el.fontSize),
    color: color.hex,
    bold: el.fontWeight >= 600,
    italic: el.italic,
    ...(el.underline ? { underline: { style: "sng" } } : {}),
    ...(el.strike ? { strike: "sngStrike" } : {}),
    align: el.align,
    valign: "top",
    margin: 0,
    // PowerPoint's single spacing is ~1.2em; CSS line-height is relative to 1em.
    lineSpacingMultiple: Math.round((el.lineHeight / 1.2) * 100) / 100,
    charSpacing: PT(el.letterSpacing),
    paraSpaceAfter: 0,
    rotate: el.rotation,
    transparency: Math.round((1 - el.opacity * color.alpha) * 100),
    fit: "none",
    wrap: true,
    isTextBox: true,
    ...(shadow ? { shadow } : {}),
  };
}

function shapeOptions(el: ShapeElement, shape: string) {
  const fill = cssColorToHex(el.fill)!;
  const stroke = el.strokeWidth > 0 ? cssColorToHex(el.stroke)! : { hex: "000000", alpha: 0 };
  const dashType = el.strokeDash === "dashed" ? "dash" : el.strokeDash === "dotted" ? "sysDot" : "solid";
  if (shape === "line") {
    const begin = el.shape === "arrow" ? undefined : CAP[el.startCap];
    const end = el.shape === "arrow" ? "triangle" : CAP[el.endCap];
    return {
      x: IN(el.x),
      y: IN(el.y + el.height / 2),
      w: IN(el.width),
      h: 0,
      rotate: el.rotation,
      line: {
        color: stroke.alpha > 0 ? stroke.hex : cssColorToHex(el.stroke)?.hex ?? "111827",
        width: PT(el.strokeWidth || 1),
        dashType,
        transparency: Math.round((1 - el.opacity * (stroke.alpha || 1)) * 100),
        ...(begin ? { beginArrowType: begin } : {}),
        ...(end ? { endArrowType: end } : {}),
      },
      ...(pptxDropShadow(el) ? { shadow: pptxDropShadow(el) } : {}),
    };
  }
  return {
    x: IN(el.x),
    y: IN(el.y),
    w: IN(el.width),
    h: IN(el.height),
    rotate: el.rotation,
    fill: fill.alpha > 0 ? { color: fill.hex, transparency: Math.round((1 - el.opacity * fill.alpha) * 100) } : { type: "none" },
    line: stroke.alpha > 0 ? { color: stroke.hex, width: PT(el.strokeWidth), dashType, transparency: Math.round((1 - el.opacity * stroke.alpha) * 100) } : { type: "none" },
    ...(shape === "roundRect" ? { rectRadius: IN(Math.min(el.cornerRadius, Math.min(el.width, el.height) / 2)) } : {}),
    ...(pptxDropShadow(el) ? { shadow: pptxDropShadow(el) } : {}),
  };
}

/** Build an editable .pptx for the selected pages (0-based indexes). */
export async function buildPptx(
  doc: EditorDocument,
  pageIndexes: number[],
  raster: PptxRasterizer,
  onElement?: (pageIdx: number) => void,
): Promise<Uint8Array> {
  const { default: PptxGenJS } = await import("pptxgenjs");
  const pptx = new PptxGenJS();
  pptx.defineLayout({ name: "EASEL", width: IN(doc.size.width), height: IN(doc.size.height) });
  pptx.layout = "EASEL";
  pptx.title = doc.title;
  pptx.author = "Easel";
  pptx.company = "Easel";
  for (const idx of pageIndexes) {
    const page = doc.pages[idx];
    if (!page) continue;
    const slide = pptx.addSlide() as unknown as Slide;
    const bg = cssColorToHex(page.background);
    if (bg && bg.alpha > 0) slide.background = { color: bg.hex, ...(bg.alpha < 1 ? { transparency: Math.round((1 - bg.alpha) * 100) } : {}) };
    else if (!bg) slide.background = { data: `image/png;base64,${await raster.background(page)}` };
    for (const el of page.elements) {
      const plan = pptxPlan(el);
      if (plan.kind === "text" && el.type === "text") slide.addText(textRuns(el), textOptions(el));
      else if (plan.kind === "shape" && el.type === "shape") slide.addShape(plan.shape, shapeOptions(el, plan.shape));
      else if (plan.kind === "table" && el.type === "table") slide.addTable(pptxTableRows(el), tableOptions(el));
      else {
        const pad = rasterPad(el);
        const data = await raster.element(el, pad);
        slide.addImage({
          data: `image/png;base64,${data}`,
          x: IN(el.x - pad),
          y: IN(el.y - pad),
          w: IN(el.width + pad * 2),
          h: IN(el.height + pad * 2),
          rotate: el.rotation,
          altText: el.type === "chart" ? chartSummary(el).slice(0, 1000) : (el.name ?? el.type),
        });
      }
    }
    if (page.notes.trim()) slide.addNotes(page.notes);
    onElement?.(idx);
  }
  return (await pptx.write({ outputType: "uint8array", compression: true })) as Uint8Array;
}
