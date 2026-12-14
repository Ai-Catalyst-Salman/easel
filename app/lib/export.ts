"use client";

import type { EditorDocument } from "./schema";
import { safeFilename, serializeDocument } from "./io";
import { base64FromBytes, buildPdf, buildPptx, buildZip, type EncodedPage } from "./exportFormats";
import { canvasToBytes, renderBackgroundToCanvas, renderElementToCanvas, renderPageToCanvas } from "./render";

/**
 * Export engine (parity spec batch 4 §5.2–5.4): PNG / JPG (single file or a
 * .zip of pages), compressed or print-quality PDF, editable PPTX and the JSON
 * project backup. Every format renders through lib/render.ts, so exports
 * look like the editor.
 */

export type ExportFormat = "pdf" | "pptx" | "png" | "jpg" | "json";
export type PdfPreset = "compressed" | "print";

export interface ExportOptions {
  format: ExportFormat;
  /** 0-based page indexes, in document order. */
  pages: number[];
  /** PNG/JPG output multiplier (1–3). */
  scale?: number;
  /** JPG quality 0.1–1. */
  quality?: number;
  /** PNG only. */
  transparent?: boolean;
  pdfPreset?: PdfPreset;
}

export interface ExportProgress {
  done: number;
  total: number;
  label: string;
}

export interface ExportResult {
  filename: string;
  blob: Blob;
}

export const PDF_PRESETS: Record<PdfPreset, { scale: number; quality: number; label: string; hint: string }> = {
  compressed: { scale: 1, quality: 0.72, label: "Compressed", hint: "Smaller file for email and WhatsApp" },
  print: { scale: 2, quality: 0.92, label: "High quality", hint: "Sharper pages for print" },
};

const MIME: Record<ExportFormat, string> = {
  pdf: "application/pdf",
  pptx: "application/vnd.openxmlformats-officedocument.presentationml.presentation",
  png: "image/png",
  jpg: "image/jpeg",
  json: "application/json",
};

function abortIf(signal?: AbortSignal) {
  if (signal?.aborted) throw new DOMException("Export cancelled.", "AbortError");
}

const pad2 = (n: number, total: number) => String(n).padStart(Math.max(2, String(total).length), "0");

export async function exportDesign(
  doc: EditorDocument,
  opts: ExportOptions,
  { onProgress, signal }: { onProgress?: (p: ExportProgress) => void; signal?: AbortSignal } = {},
): Promise<ExportResult> {
  const base = safeFilename(doc.title);
  const pages = [...new Set(opts.pages)].filter((i) => i >= 0 && i < doc.pages.length).sort((a, b) => a - b);
  if (opts.format === "json") return { filename: `${base}.json`, blob: new Blob([serializeDocument(doc)], { type: MIME.json }) };
  if (!pages.length) throw new Error("Select at least one page.");
  const { width, height } = doc.size;
  const total = pages.length;
  const progress = (done: number, label: string) => onProgress?.({ done, total, label });

  if (opts.format === "png" || opts.format === "jpg") {
    const png = opts.format === "png";
    const files: { name: string; bytes: Uint8Array }[] = [];
    for (const [i, idx] of pages.entries()) {
      abortIf(signal);
      progress(i, `Rendering page ${i + 1} of ${total}…`);
      const canvas = await renderPageToCanvas(doc.pages[idx], width, height, {
        scale: opts.scale ?? 1,
        transparent: png && !!opts.transparent,
        matte: png ? undefined : "#ffffff",
      });
      const bytes = await canvasToBytes(canvas, png ? "image/png" : "image/jpeg", png ? undefined : (opts.quality ?? 0.85));
      files.push({ name: `${base}-${pad2(idx + 1, doc.pages.length)}.${opts.format}`, bytes });
    }
    abortIf(signal);
    if (files.length === 1) {
      const name = doc.pages.length === 1 ? `${base}.${opts.format}` : files[0].name;
      progress(total, "Done");
      return { filename: name, blob: new Blob([files[0].bytes as BlobPart], { type: MIME[opts.format] }) };
    }
    progress(total, "Zipping pages…");
    const zip = await buildZip(files);
    return { filename: `${base}-${opts.format}.zip`, blob: new Blob([zip as BlobPart], { type: "application/zip" }) };
  }

  if (opts.format === "pdf") {
    const preset = PDF_PRESETS[opts.pdfPreset ?? "compressed"];
    const encoded: EncodedPage[] = [];
    for (const [i, idx] of pages.entries()) {
      abortIf(signal);
      progress(i, `Rendering page ${i + 1} of ${total}…`);
      const canvas = await renderPageToCanvas(doc.pages[idx], width, height, { scale: preset.scale, matte: "#ffffff" });
      encoded.push({ bytes: await canvasToBytes(canvas, "image/jpeg", preset.quality), kind: "jpg", width, height });
    }
    abortIf(signal);
    progress(total, "Building PDF…");
    const pdf = await buildPdf(encoded, { title: doc.title });
    return { filename: `${base}.pdf`, blob: new Blob([pdf as BlobPart], { type: MIME.pdf }) };
  }

  // PPTX: editable text and native shapes; everything else as 2x pictures.
  let done = 0;
  progress(0, `Building slide 1 of ${total}…`);
  const bytes = await buildPptx(
    doc,
    pages,
    {
      element: async (el, pad) => {
        abortIf(signal);
        return base64FromBytes(await canvasToBytes(await renderElementToCanvas(el, pad, 2), "image/png"));
      },
      background: async (page) => base64FromBytes(await canvasToBytes(await renderBackgroundToCanvas(page, width, height, 1), "image/png")),
    },
    () => {
      done++;
      progress(done, done < total ? `Building slide ${done + 1} of ${total}…` : "Packaging deck…");
    },
  );
  abortIf(signal);
  return { filename: `${base}.pptx`, blob: new Blob([bytes as BlobPart], { type: MIME.pptx }) };
}

export function downloadBlob(filename: string, blob: Blob) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}
