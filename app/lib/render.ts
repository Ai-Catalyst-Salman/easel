"use client";

import { createElement } from "react";
import { flushSync } from "react-dom";
import { createRoot } from "react-dom/client";
import { PageView } from "@/components/editor/PageView";
import type { EditorElement, Page } from "./schema";
import { cssUrl, findFont, loadDocumentFonts } from "./fonts";
import { codePointsOf, inlineFaceUrls, parseFontFaces, selectFaces, type FaceUse } from "./fontEmbed";
import { htmlToPlainText } from "./sanitize";

/**
 * Client-side render-to-canvas pipeline (parity spec batch 4 §5.3).
 *
 * A page is rendered by the very same React tree the editor uses (PageView),
 * mounted off-screen, then serialized into an SVG <foreignObject> together
 * with the app stylesheet, the Google Font faces the page needs (as data
 * URLs) and every image source (as data URLs). Drawing that SVG to a canvas
 * reproduces text effects/curves, clipPath frames, crops, flips, CSS filters,
 * gradients and draw paths exactly as they look in the editor.
 */

export const MAX_CANVAS_PIXELS = 60_000_000;

export interface RenderOptions {
  /** Output pixels per page unit. */
  scale?: number;
  /** Drop the page background (PNG transparency). */
  transparent?: boolean;
  /** Paint this colour under everything (JPEG has no alpha). */
  matte?: string;
}

/** Largest scale ≤ wanted that keeps the canvas under the browser limits. */
export function safeScale(width: number, height: number, wanted: number): number {
  const byArea = Math.sqrt(MAX_CANVAS_PIXELS / (width * height));
  const byEdge = 16_000 / Math.max(width, height);
  return Math.max(0.05, Math.min(wanted, byArea, byEdge));
}

// ---------------------------------------------------------------- resources

const dataUrlCache = new Map<string, Promise<string | null>>();

function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result));
    r.onerror = () => reject(r.error);
    r.readAsDataURL(blob);
  });
}

/** Fetch any same-origin / CORS-enabled URL as a data URL (cached). Null if it cannot be read. */
export function toDataUrl(url: string): Promise<string | null> {
  if (url.startsWith("data:")) return Promise.resolve(url);
  let p = dataUrlCache.get(url);
  if (!p) {
    p = fetch(url, { mode: "cors", credentials: "same-origin" })
      .then((r) => (r.ok ? r.blob() : null))
      .then((b) => (b ? blobToDataUrl(b) : null))
      .catch(() => null);
    dataUrlCache.set(url, p);
  }
  return p;
}

let appCssCache: string | null = null;

/** The app's own stylesheet text (cross-origin sheets such as Google Fonts are skipped). */
function appCss(): string {
  if (appCssCache !== null) return appCssCache;
  const parts: string[] = [];
  for (const sheet of Array.from(document.styleSheets)) {
    if (sheet.href && !sheet.href.startsWith(location.origin)) continue;
    let rules: CSSRuleList;
    try {
      rules = sheet.cssRules;
    } catch {
      continue;
    }
    for (const r of Array.from(rules)) if (!(r instanceof CSSFontFaceRule)) parts.push(r.cssText);
  }
  appCssCache = parts.join("\n");
  return appCssCache;
}

const fontCssCache = new Map<string, Promise<string>>();

/** @font-face rules (with inlined font files) for the faces used by text on these pages. */
async function embeddedFontCss(pages: Page[]): Promise<string> {
  const byFamily = new Map<string, { uses: FaceUse[]; text: string }>();
  for (const p of pages)
    for (const e of p.elements) {
      if (e.type !== "text") continue;
      const def = findFont(e.fontFamily);
      if (!def) continue;
      const entry = byFamily.get(def.family) ?? { uses: [], text: "" };
      entry.uses.push({ weight: e.fontWeight, italic: e.italic });
      // Rich text can carry bold spans: include the bold face too.
      if (/<(b|strong)\b|font-weight/i.test(e.html)) entry.uses.push({ weight: 700, italic: e.italic });
      const plain = htmlToPlainText(e.html);
      entry.text += e.uppercase ? plain + plain.toUpperCase() : plain;
      byFamily.set(def.family, entry);
    }
  const blocks: string[] = [];
  for (const [family, { uses, text }] of byFamily) {
    const def = findFont(family)!;
    const url = cssUrl(def);
    let cssP = fontCssCache.get(url);
    if (!cssP) {
      cssP = fetch(url)
        .then((r) => (r.ok ? r.text() : ""))
        .catch(() => "");
      fontCssCache.set(url, cssP);
    }
    const faces = selectFaces(parseFontFaces(await cssP), uses, codePointsOf(text + " "));
    const urls = new Map<string, string>();
    await Promise.all(
      faces.flatMap((f) =>
        f.urls.map(async (u) => {
          const d = await toDataUrl(u);
          if (d) urls.set(u, d);
        }),
      ),
    );
    for (const f of faces) blocks.push(inlineFaceUrls(f, urls));
  }
  return blocks.join("\n");
}

// ---------------------------------------------------------------- mount + serialize

const nextFrame = () => new Promise<void>((r) => requestAnimationFrame(() => r()));

async function waitForImages(root: HTMLElement) {
  await Promise.all(
    Array.from(root.querySelectorAll("img")).map((img) =>
      img.complete ? img.decode().catch(() => {}) : new Promise<void>((r) => ((img.onload = () => r()), (img.onerror = () => r()))),
    ),
  );
}

async function inlineImages(root: Element) {
  const jobs: Promise<void>[] = [];
  for (const img of Array.from(root.querySelectorAll("img"))) {
    const src = img.getAttribute("src");
    if (src && !src.startsWith("data:"))
      jobs.push(
        toDataUrl(new URL(src, location.href).href).then((d) => {
          if (d) img.setAttribute("src", d);
          else img.removeAttribute("src");
        }),
      );
    img.removeAttribute("srcset");
  }
  for (const im of Array.from(root.querySelectorAll("image"))) {
    const href = im.getAttribute("href") ?? im.getAttributeNS("http://www.w3.org/1999/xlink", "href");
    if (href && !href.startsWith("data:"))
      jobs.push(
        toDataUrl(new URL(href, location.href).href).then((d) => {
          if (d) im.setAttribute("href", d);
          else im.removeAttribute("href");
        }),
      );
  }
  await Promise.all(jobs);
}

/** Render a page off-screen and serialize it as a self-contained SVG string. */
export async function pageToSvg(page: Page, width: number, height: number, opts: RenderOptions = {}): Promise<string> {
  const scale = opts.scale ?? 1;
  const shown: Page = opts.transparent ? { ...page, background: "transparent" } : page;
  // Fonts first, so curved text measures with the real face on its first render.
  await loadDocumentFonts([shown]);
  if ("fonts" in document) await document.fonts.ready;

  const host = document.createElement("div");
  host.setAttribute("aria-hidden", "true");
  host.style.cssText = `position:fixed;left:${-(width + 4000)}px;top:0;width:${width}px;height:${height}px;pointer-events:none;contain:layout paint;`;
  document.body.appendChild(host);
  const root = createRoot(host);
  try {
    flushSync(() => root.render(createElement(PageView, { page: shown, width, height })));
    await waitForImages(host);
    await nextFrame();
    await nextFrame();

    const pageNode = host.firstElementChild as HTMLElement;
    const clone = pageNode.cloneNode(true) as HTMLElement;
    const [fontCss] = await Promise.all([embeddedFontCss([shown]), inlineImages(clone)]);

    const wrapper = document.createElement("div");
    wrapper.setAttribute("xmlns", "http://www.w3.org/1999/xhtml");
    wrapper.setAttribute("style", `width:${width}px;height:${height}px;overflow:hidden;font-family:system-ui,sans-serif;line-height:1.5;-webkit-text-size-adjust:100%;`);
    const style = document.createElement("style");
    style.textContent = `${fontCss}\n${appCss()}`;
    wrapper.appendChild(style);
    wrapper.appendChild(clone);
    const body = new XMLSerializer().serializeToString(wrapper);
    return (
      `<svg xmlns="http://www.w3.org/2000/svg" width="${Math.round(width * scale)}" height="${Math.round(height * scale)}" viewBox="0 0 ${width} ${height}">` +
      `<foreignObject x="0" y="0" width="${width}" height="${height}">${body}</foreignObject></svg>`
    );
  } finally {
    root.unmount();
    host.remove();
  }
}

function loadSvgImage(svg: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.decoding = "sync";
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("The page could not be rasterized."));
    img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
  });
}

/** Render one page to a canvas at `scale` output pixels per page unit. */
export async function renderPageToCanvas(page: Page, width: number, height: number, opts: RenderOptions = {}): Promise<HTMLCanvasElement> {
  const scale = safeScale(width, height, opts.scale ?? 1);
  const svg = await pageToSvg(page, width, height, { ...opts, scale });
  const img = await loadSvgImage(svg);
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(width * scale));
  canvas.height = Math.max(1, Math.round(height * scale));
  const ctx = canvas.getContext("2d")!;
  if (opts.matte) {
    ctx.fillStyle = opts.matte;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
  }
  ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
  return canvas;
}

export function canvasToBytes(canvas: HTMLCanvasElement, type: "image/png" | "image/jpeg", quality?: number): Promise<Uint8Array> {
  return new Promise((resolve, reject) =>
    canvas.toBlob(
      (b) => (b ? b.arrayBuffer().then((buf) => resolve(new Uint8Array(buf)), reject) : reject(new Error("Canvas encoding failed."))),
      type,
      quality,
    ),
  );
}

/** One element, unrotated, on a transparent canvas padded by `pad` units (PPTX pictures). */
export async function renderElementToCanvas(el: EditorElement, pad: number, scale = 2): Promise<HTMLCanvasElement> {
  const w = Math.ceil(el.width + pad * 2);
  const h = Math.ceil(el.height + pad * 2);
  const page: Page = { id: "export-element", title: "", background: "transparent", notes: "", guides: [], comments: [], elements: [{ ...el, x: pad, y: pad, rotation: 0, locked: false } as EditorElement] };
  return renderPageToCanvas(page, w, h, { scale });
}

/** A page's background alone (for slide backgrounds that are not a plain colour). */
export function renderBackgroundToCanvas(page: Page, width: number, height: number, scale = 1): Promise<HTMLCanvasElement> {
  return renderPageToCanvas({ ...page, elements: [] }, width, height, { scale });
}
