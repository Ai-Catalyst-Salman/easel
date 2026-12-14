import * as z from "zod";
import { DocumentSchema, ElementSchema, type EditorDocument, type EditorElement } from "./schema";
import { sanitizeHtml, sanitizeSvg } from "./sanitize";

export const CLIPBOARD_MIME = "application/x-easel-elements+json";
export const CLIPBOARD_TEXT_PREFIX = "easel-elements:";

export function serializeDocument(doc: EditorDocument): string {
  return JSON.stringify(doc, null, 2);
}

export type ParseResult = { ok: true; doc: EditorDocument } | { ok: false; error: string };

/** Image sources the document accepts (kept in sync with lib/media.ts). */
const IMAGE_SRC = /^(data:image\/|blob:|https?:)/i;
const DRIVE_SRC = /^\/api\/drive\/media\/[A-Za-z0-9%_.~-]+$/;
export const isImageSrcAllowed = (src: string) => IMAGE_SRC.test(src) || DRIVE_SRC.test(src);

/** Every image source an element carries (images, filled frames and grid slots). */
export function elementImageSrcs(e: EditorElement): string[] {
  if (e.type === "image") return [e.src];
  if (e.type === "frame" && e.image) return [e.image.src];
  if (e.type === "grid") return e.slots.flatMap((s) => (s ? [s.src] : []));
  return [];
}

/** The first image source an element carries, if any. */
export const elementImageSrc = (e: EditorElement): string | null => elementImageSrcs(e)[0] ?? null;

const srcsAllowed = (e: EditorElement) => elementImageSrcs(e).every(isImageSrcAllowed);

/** DOMPurify every markup-bearing element; SVG elements that sanitize to nothing are dropped. */
export function sanitizeElements(els: EditorElement[]): EditorElement[] {
  const out: EditorElement[] = [];
  for (const e of els) {
    if (e.type === "text") out.push({ ...e, html: sanitizeHtml(e.html) });
    else if (e.type === "svg") {
      const markup = sanitizeSvg(e.markup);
      if (markup) out.push({ ...e, markup });
    } else out.push(e);
  }
  return out;
}

export function parseDocument(json: string): ParseResult {
  let raw: unknown;
  try {
    raw = JSON.parse(json);
  } catch {
    return { ok: false, error: "File is not valid JSON." };
  }
  const result = DocumentSchema.safeParse(raw);
  if (!result.success) return { ok: false, error: z.prettifyError(result.error) };
  const doc = result.data;
  // Image sources must be data:, blob:, http(s): URLs or the Drive media route.
  for (const p of doc.pages)
    for (const e of p.elements) {
      if (!srcsAllowed(e)) return { ok: false, error: `Unsupported image source in element ${e.id}.` };
    }
  return { ok: true, doc: { ...doc, pages: doc.pages.map((p) => ({ ...p, elements: sanitizeElements(p.elements) })) } };
}

export function parseClipboardElements(text: string): EditorElement[] | null {
  const body = text.startsWith(CLIPBOARD_TEXT_PREFIX) ? text.slice(CLIPBOARD_TEXT_PREFIX.length) : text;
  try {
    const parsed = z.array(ElementSchema).safeParse(JSON.parse(body));
    if (!parsed.success) return null;
    return sanitizeElements(parsed.data.filter(srcsAllowed));
  } catch {
    return null;
  }
}

export function downloadText(filename: string, text: string, mime = "application/json") {
  const url = URL.createObjectURL(new Blob([text], { type: mime }));
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function safeFilename(name: string) {
  return (name.trim() || "design").replace(/[^\w\- ]+/g, "").replace(/\s+/g, "-").toLowerCase();
}

export function pickFile(accept: string): Promise<File | null> {
  return new Promise((resolve) => {
    const input = document.createElement("input");
    input.type = "file";
    input.accept = accept;
    input.onchange = () => resolve(input.files?.[0] ?? null);
    input.click();
  });
}

export interface LoadedImage {
  src: string;
  width: number;
  height: number;
  name: string;
}

/**
 * Read an SVG file, sanitize it with DOMPurify and return it as a data URL
 * plus its intrinsic size (from the view box).
 */
export async function readSvgFile(file: File): Promise<LoadedImage & { markup: string }> {
  const text = await file.text();
  const markup = sanitizeSvg(text);
  if (!markup) throw new Error("The SVG has no drawable content.");
  const vb = /viewBox="[\d.\-]+[ ,]+[\d.\-]+[ ,]+([\d.]+)[ ,]+([\d.]+)"/i.exec(markup);
  const width = vb ? Math.max(1, parseFloat(vb[1])) : 300;
  const height = vb ? Math.max(1, parseFloat(vb[2])) : 300;
  return { src: svgDataUrl(markup), width, height, name: file.name, markup };
}

export function svgDataUrl(markup: string): string {
  const bytes = new TextEncoder().encode(markup);
  let bin = "";
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return `data:image/svg+xml;base64,${btoa(bin)}`;
}

/** Read a local image file as a data URL (local preview; R2 upload arrives in M2). */
export function readImageFile(file: File): Promise<LoadedImage> {
  return new Promise((resolve, reject) => {
    if (!file.type.startsWith("image/")) return reject(new Error("Not an image file."));
    const reader = new FileReader();
    reader.onerror = () => reject(reader.error);
    reader.onload = () => {
      const src = String(reader.result);
      const img = new Image();
      img.onload = () => resolve({ src, width: img.naturalWidth || 400, height: img.naturalHeight || 300, name: file.name });
      img.onerror = () => reject(new Error("Could not decode image."));
      img.src = src;
    };
    reader.readAsDataURL(file);
  });
}
