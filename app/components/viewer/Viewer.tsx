"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { ChevronLeft, ChevronRight, Download, Loader2, Maximize, Minus, Plus } from "lucide-react";
import type { EditorDocument } from "@/lib/schema";
import { loadDocumentFonts } from "@/lib/fonts";
import { viewSourceFor, type ViewSource } from "@/lib/viewSource";
import { ScaledPage } from "@/components/editor/PageView";
import { SlidePlayer } from "@/components/editor/SlidePlayer";
import { Presentation } from "@/components/editor/PresentMode";

/**
 * Client view-only mode (parity spec batch 4 §5.6): no editor chrome, a
 * responsive slide, page switcher, zoom and an optional "Download PDF".
 * The document comes from a ViewSource (local autosave or the Share preview
 * snapshot today; Drive in Batch 5 via /view/[driveFileId]). Batch 4C:
 * page changes play animations and transitions (SlidePlayer).
 */

const ZOOMS = [0.25, 0.5, 0.75, 1, 1.5, 2];

export default function Viewer({ driveFileId, source }: { driveFileId?: string; source?: ViewSource }) {
  const [doc, setDoc] = useState<EditorDocument | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [index, setIndex] = useState(0);
  const [zoom, setZoom] = useState<"fit" | number>("fit");
  const [box, setBox] = useState({ w: 0, h: 0 });
  const [presenting, setPresenting] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const allowDownload = typeof location === "undefined" || new URLSearchParams(location.search).get("download") !== "0";

  useEffect(() => {
    const src = source ?? viewSourceFor(location.search, driveFileId);
    let alive = true;
    src
      .load()
      .then(async (d) => {
        await loadDocumentFonts(d.pages);
        if (!alive) return;
        setDoc(d);
        document.title = `${d.title || "Design"} · View only`;
      })
      .catch((e: Error) => alive && setError(e.message));
    return () => {
      alive = false;
    };
  }, [driveFileId, source]);

  useEffect(() => {
    const node = stageRef.current;
    if (!node) return;
    const ro = new ResizeObserver(([e]) => setBox({ w: e.contentRect.width, h: e.contentRect.height }));
    ro.observe(node);
    return () => ro.disconnect();
  }, [doc]);

  const count = doc?.pages.length ?? 0;
  const fitScale = doc && box.w ? Math.max(0.05, Math.min((box.w - 48) / doc.size.width, (box.h - 48) / doc.size.height)) : 0;
  const go = useCallback((i: number) => setIndex(Math.max(0, Math.min(count - 1, i))), [count]);

  useEffect(() => {
    if (presenting) return;
    const onKey = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement)?.closest?.("input,select,textarea")) return;
      if (e.key === "ArrowRight" || e.key === "PageDown") go(index + 1);
      else if (e.key === "ArrowLeft" || e.key === "PageUp") go(index - 1);
      else if (e.key === "Home") go(0);
      else if (e.key === "End") go(count - 1);
      else if (e.key === "+" || e.key === "=") setZoom((z) => ZOOMS.find((v) => v > (z === "fit" ? fitScale : z)) ?? ZOOMS[ZOOMS.length - 1]);
      else if (e.key === "-") setZoom((z) => [...ZOOMS].reverse().find((v) => v < (z === "fit" ? fitScale : z)) ?? ZOOMS[0]);
      else return;
      e.preventDefault();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  if (error)
    return (
      <main className="flex h-dvh flex-col items-center justify-center gap-2 bg-neutral-100 p-6 text-center">
        <h1 className="text-lg font-semibold text-neutral-800">This design can’t be shown</h1>
        <p role="alert" className="max-w-md text-sm text-neutral-600">
          {error}
        </p>
      </main>
    );
  if (!doc)
    return (
      <main className="flex h-dvh items-center justify-center bg-neutral-100 text-sm text-neutral-500">
        <Loader2 className="mr-2 animate-spin" size={16} /> Loading design…
      </main>
    );

  const { width, height } = doc.size;
  const scale = zoom === "fit" ? fitScale : zoom;
  const page = doc.pages[Math.min(index, count - 1)];

  const downloadPdf = async () => {
    setBusy("Preparing PDF…");
    try {
      const { exportDesign, downloadBlob } = await import("@/lib/export");
      const res = await exportDesign(doc, { format: "pdf", pages: doc.pages.map((_, i) => i), pdfPreset: "compressed" }, { onProgress: (p) => setBusy(p.label) });
      downloadBlob(res.filename, res.blob);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(null);
    }
  };

  const iconBtn = "flex h-8 w-8 items-center justify-center rounded-md text-neutral-700 hover:bg-neutral-100 disabled:opacity-30";
  return (
    <div className="flex h-dvh flex-col bg-neutral-100 text-neutral-900">
      <header className="flex h-14 shrink-0 items-center gap-3 border-b border-neutral-200 bg-white px-4">
        <h1 className="min-w-0 flex-1 truncate text-sm font-semibold" title={doc.title}>
          {doc.title || "Untitled design"}
          <span className="ml-2 rounded bg-neutral-100 px-1.5 py-0.5 text-[11px] font-medium text-neutral-500">View only</span>
        </h1>
        <nav aria-label="Pages" className="flex items-center gap-1">
          <button type="button" aria-label="Previous page" disabled={index === 0} onClick={() => go(index - 1)} className={iconBtn}>
            <ChevronLeft size={18} />
          </button>
          <span className="min-w-20 text-center text-sm tabular-nums" aria-live="polite">
            Page {index + 1} / {count}
          </span>
          <button type="button" aria-label="Next page" disabled={index >= count - 1} onClick={() => go(index + 1)} className={iconBtn}>
            <ChevronRight size={18} />
          </button>
        </nav>
        <div className="flex items-center gap-1" role="group" aria-label="Zoom">
          <button type="button" aria-label="Zoom out" onClick={() => setZoom([...ZOOMS].reverse().find((v) => v < scale - 0.001) ?? ZOOMS[0])} className={iconBtn}>
            <Minus size={16} />
          </button>
          <select
            aria-label="Zoom level"
            value={zoom === "fit" ? "fit" : String(zoom)}
            onChange={(e) => setZoom(e.target.value === "fit" ? "fit" : Number(e.target.value))}
            className="h-8 rounded-md border border-neutral-300 bg-white px-2 text-sm"
          >
            <option value="fit">Fit ({Math.round(fitScale * 100)}%)</option>
            {ZOOMS.map((z) => (
              <option key={z} value={String(z)}>
                {Math.round(z * 100)}%
              </option>
            ))}
          </select>
          <button type="button" aria-label="Zoom in" onClick={() => setZoom(ZOOMS.find((v) => v > scale + 0.001) ?? ZOOMS[ZOOMS.length - 1])} className={iconBtn}>
            <Plus size={16} />
          </button>
        </div>
        <button type="button" onClick={() => setPresenting(true)} className="inline-flex h-9 items-center gap-1.5 rounded-md border border-neutral-300 px-3 text-sm font-medium hover:bg-neutral-50">
          <Maximize size={15} /> Present
        </button>
        {allowDownload && (
          <button
            type="button"
            disabled={!!busy}
            onClick={() => void downloadPdf()}
            className="inline-flex h-9 items-center gap-1.5 rounded-md bg-violet-600 px-3 text-sm font-semibold text-white hover:bg-violet-700 disabled:opacity-60"
          >
            {busy ? <Loader2 size={15} className="animate-spin" /> : <Download size={15} />} {busy ?? "Download PDF"}
          </button>
        )}
      </header>
      <main ref={stageRef} aria-label="Design preview" className="min-h-0 flex-1 overflow-auto">
        {scale > 0 && (
          <div className="flex min-h-full min-w-full items-center justify-center p-6" style={{ width: zoom === "fit" ? undefined : width * scale + 48 }}>
            <div className="shrink-0 bg-white shadow-lg" style={{ width: width * scale, height: height * scale }} role="img" aria-label={`Page ${index + 1}${page.title ? `: ${page.title}` : ""}`}>
              <div style={{ transform: `scale(${scale})`, transformOrigin: "0 0", width, height }}>
                <SlidePlayer pages={doc.pages} index={Math.min(index, count - 1)} width={width} height={height} />
              </div>
            </div>
          </div>
        )}
      </main>
      {count > 1 && (
        <footer className="shrink-0 border-t border-neutral-200 bg-white px-4 py-2">
          <ol aria-label="Page thumbnails" className="flex gap-2 overflow-x-auto">
            {doc.pages.map((p, i) => (
              <li key={p.id}>
                <button
                  type="button"
                  aria-label={`Go to page ${i + 1}`}
                  aria-current={i === index ? "page" : undefined}
                  onClick={() => go(i)}
                  className={`relative block overflow-hidden rounded-md border-2 ${i === index ? "border-violet-600" : "border-transparent hover:border-neutral-300"}`}
                >
                  <ScaledPage page={p} width={width} height={height} boxWidth={Math.round((56 * width) / height)} />
                  <span className="absolute bottom-0.5 left-0.5 rounded bg-black/60 px-1 text-[10px] text-white">{i + 1}</span>
                </button>
              </li>
            ))}
          </ol>
        </footer>
      )}
      {presenting && (
        <Presentation
          pages={doc.pages}
          size={doc.size}
          startIndex={index}
          onExit={() => {
            setPresenting(false);
          }}
        />
      )}
    </div>
  );
}
