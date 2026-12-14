"use client";

import { useEffect, useId, useMemo, useRef, useState } from "react";
import {
  ArrowLeft,
  Check,
  ChevronDown,
  Download,
  Eye,
  FileArchive,
  FileImage,
  FileJson,
  FileText,
  FileUp,
  Link2,
  Loader2,
  Play,
  Presentation as PptIcon,
  Share2,
} from "lucide-react";
import { useEditor } from "@/store/editor";
import { describePages } from "@/lib/exportFormats";
import { writePreviewSnapshot } from "@/lib/viewSource";
import type { ExportFormat, ExportProgress, PdfPreset } from "@/lib/export";
import { ScaledPage } from "./PageView";
import { cx } from "./ui";
import { importDocumentFromFile } from "./docActions";

/**
 * Share popover + Download panel (parity spec batch 4 §2–3, §5.1–5.2).
 * ≈440 px dialog right-aligned under the top-bar Share button. The main view
 * has a view-only link and an action grid; Download has a File type listbox,
 * per-format options, a page selector and a progress bar with Cancel.
 */

type View = "main" | "download";

const FORMATS: { id: ExportFormat; label: string; desc: string; badge?: string; Icon: typeof FileText }[] = [
  { id: "pdf", label: "PDF", desc: "Best for sending and printing", badge: "Suggested", Icon: FileText },
  { id: "pptx", label: "PPTX", desc: "Editable PowerPoint / Keynote deck", Icon: PptIcon },
  { id: "png", label: "PNG", desc: "Sharp graphics, optional transparency", Icon: FileImage },
  { id: "jpg", label: "JPG", desc: "Small photos for sharing", Icon: FileImage },
  { id: "json", label: "JSON", desc: "Editable Easel backup of the whole design", Icon: FileJson },
];

function useDismiss(ref: React.RefObject<HTMLElement | null>, open: boolean, close: () => void) {
  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => {
      if (!ref.current?.contains(e.target as Node)) close();
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") close();
    };
    window.addEventListener("pointerdown", onDown);
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("pointerdown", onDown);
      window.removeEventListener("keydown", onKey);
    };
  }, [ref, open, close]);
}

// ---------------------------------------------------------------- top-bar trigger

export function ShareButton() {
  const [open, setOpen] = useState(false);
  const [view, setView] = useState<View>("main");
  const [format, setFormat] = useState<ExportFormat>("pdf");
  const [busy, setBusy] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  useDismiss(ref, open, () => {
    if (!busy) setOpen(false);
  });
  useEffect(() => {
    if (open) panelRef.current?.querySelector<HTMLElement>("[data-autofocus]")?.focus();
  }, [open, view]);

  return (
    <div ref={ref} className="relative">
      <button
        role="menuitem"
        type="button"
        aria-haspopup="dialog"
        aria-expanded={open}
        onClick={() => {
          setOpen((o) => !o);
          setView("main");
        }}
        className="inline-flex h-9 items-center gap-1.5 rounded-md bg-white px-3 text-sm font-medium text-violet-700 hover:bg-violet-50"
      >
        <Share2 size={16} /> Share
      </button>
      {open && (
        <div
          ref={panelRef}
          role="dialog"
          aria-label={view === "main" ? "Share design" : "Download"}
          // Keep editor shortcuts (arrows nudge, Delete…) out of the popover; Esc still dismisses.
          onKeyDown={(e) => {
            if (e.key !== "Escape") e.stopPropagation();
          }}
          className="absolute right-0 top-full z-[60] mt-2 flex max-h-[calc(100dvh-72px)] w-[440px] flex-col overflow-hidden rounded-xl border border-neutral-200 bg-white text-neutral-900 shadow-2xl"
        >
          {view === "main" ? (
            <ShareMain
              onDownload={(f) => {
                if (f) setFormat(f);
                setView("download");
              }}
              onClose={() => setOpen(false)}
            />
          ) : (
            <DownloadView format={format} setFormat={setFormat} onBack={() => setView("main")} onBusy={setBusy} />
          )}
        </div>
      )}
    </div>
  );
}

// ---------------------------------------------------------------- main view

function ShareMain({ onDownload, onClose }: { onDownload: (f?: ExportFormat) => void; onClose: () => void }) {
  const [copied, setCopied] = useState<string | null>(null);
  const copy = async () => {
    const url = writePreviewSnapshot(useEditor.getState().doc);
    try {
      await navigator.clipboard.writeText(url);
      setCopied("View-only link copied");
    } catch {
      setCopied(url);
    }
  };
  const tiles: { label: string; Icon: typeof FileText; onClick: () => void; tone: string }[] = [
    { label: "Download", Icon: Download, onClick: () => onDownload(), tone: "bg-neutral-100 text-neutral-800" },
    {
      label: "Present",
      Icon: Play,
      onClick: () => {
        onClose();
        useEditor.getState().setPresenting(true);
      },
      tone: "bg-orange-500 text-white",
    },
    {
      label: "View-only link",
      Icon: Eye,
      onClick: () => {
        window.open(writePreviewSnapshot(useEditor.getState().doc), "_blank", "noopener");
      },
      tone: "bg-neutral-100 text-neutral-800",
    },
    { label: "PowerPoint", Icon: PptIcon, onClick: () => onDownload("pptx"), tone: "bg-red-600 text-white" },
    { label: "Backup JSON", Icon: FileArchive, onClick: () => onDownload("json"), tone: "bg-neutral-100 text-neutral-800" },
    {
      label: "Import JSON",
      Icon: FileUp,
      onClick: () => {
        onClose();
        const { doc } = useEditor.getState();
        if (!doc.pages.some((p) => p.elements.length) || confirm("Replace the current design? Back it up as JSON first if you want to keep it.")) void importDocumentFromFile();
      },
      tone: "bg-neutral-100 text-neutral-800",
    },
  ];
  return (
    <div className="overflow-y-auto px-6 pb-6 pt-5">
      <h2 className="text-lg font-semibold">Share design</h2>
      <p className="mt-4 text-sm font-medium">View-only link</p>
      <p className="mt-1 text-xs text-neutral-500">
        Opens a clean, read-only preview of the current design. Until cloud sharing is enabled the link works in this browser only.
      </p>
      <button
        type="button"
        data-autofocus
        onClick={() => void copy()}
        className="mt-3 flex h-11 w-full items-center justify-center gap-2 rounded-lg bg-violet-600 text-sm font-semibold text-white hover:bg-violet-700"
      >
        <Link2 size={16} /> Copy view-only link
      </button>
      <p role="status" className="mt-1 min-h-4 break-all text-xs text-emerald-700">
        {copied}
      </p>
      <div className="my-4 h-px bg-neutral-200" />
      <div className="grid grid-cols-4 gap-x-2 gap-y-4">
        {tiles.map(({ label, Icon, onClick, tone }) => (
          <button key={label} type="button" onClick={onClick} className="group flex flex-col items-center gap-1.5 text-center text-xs text-neutral-700">
            <span className={cx("flex h-14 w-14 items-center justify-center rounded-full transition group-hover:brightness-95", tone)}>
              <Icon size={22} />
            </span>
            {label}
          </button>
        ))}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------- download view

function FileTypeSelect({ value, onChange }: { value: ExportFormat; onChange: (f: ExportFormat) => void }) {
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const listId = useId();
  const ref = useRef<HTMLDivElement>(null);
  const current = FORMATS.find((f) => f.id === value)!;
  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => {
      if (!ref.current?.contains(e.target as Node)) setOpen(false);
    };
    window.addEventListener("pointerdown", onDown);
    return () => window.removeEventListener("pointerdown", onDown);
  }, [open]);
  const choose = (i: number) => {
    onChange(FORMATS[i].id);
    setOpen(false);
  };
  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        role="combobox"
        aria-label="File type"
        aria-expanded={open}
        aria-haspopup="listbox"
        aria-controls={listId}
        data-autofocus
        onClick={() => {
          setActive(FORMATS.findIndex((f) => f.id === value));
          setOpen((o) => !o);
        }}
        onKeyDown={(e) => {
          if (!open && (e.key === "ArrowDown" || e.key === "ArrowUp")) {
            e.preventDefault();
            setActive(FORMATS.findIndex((f) => f.id === value));
            setOpen(true);
          } else if (open && e.key === "ArrowDown") {
            e.preventDefault();
            setActive((a) => Math.min(FORMATS.length - 1, a + 1));
          } else if (open && e.key === "ArrowUp") {
            e.preventDefault();
            setActive((a) => Math.max(0, a - 1));
          } else if (open && (e.key === "Enter" || e.key === " ")) {
            e.preventDefault();
            choose(active);
          } else if (open && e.key === "Escape") {
            e.stopPropagation();
            e.nativeEvent.stopImmediatePropagation();
            setOpen(false);
          }
        }}
        className={cx(
          "flex h-11 w-full items-center gap-2 rounded-lg border px-3 text-left text-sm",
          open ? "border-violet-600 ring-2 ring-violet-200" : "border-neutral-300 hover:border-neutral-400",
        )}
      >
        <current.Icon size={18} className="text-neutral-600" />
        <span className="font-medium">{current.label}</span>
        {current.badge && <span className="rounded bg-violet-600 px-1.5 py-0.5 text-[10px] font-semibold text-white">{current.badge}</span>}
        <ChevronDown size={16} className="ml-auto text-neutral-500" />
      </button>
      {open && (
        <ul id={listId} role="listbox" aria-label="File type" className="absolute left-0 right-0 top-full z-10 mt-1 rounded-xl border border-neutral-200 bg-white py-1 shadow-xl">
          {FORMATS.map((f, i) => (
            <li
              key={f.id}
              role="option"
              aria-selected={f.id === value}
              onMouseEnter={() => setActive(i)}
              onClick={() => choose(i)}
              className={cx("flex cursor-pointer items-center gap-3 px-3 py-2.5", i === active && "bg-neutral-100")}
            >
              <f.Icon size={18} className="shrink-0 text-neutral-600" />
              <span className="min-w-0 flex-1">
                <span className="flex items-center gap-1.5 text-sm">
                  {f.label}
                  {f.badge && <span className="rounded bg-violet-600 px-1.5 py-0.5 text-[10px] font-semibold text-white">{f.badge}</span>}
                </span>
                <span className="block text-xs text-neutral-500">{f.desc}</span>
              </span>
              {f.id === value && <Check size={16} className="text-neutral-800" />}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function PageSelector({ selected, onChange }: { selected: number[]; onChange: (s: number[]) => void }) {
  const pages = useEditor((s) => s.doc.pages);
  const size = useEditor((s) => s.doc.size);
  const [open, setOpen] = useState(false);
  const all = selected.length === pages.length;
  const toggle = (i: number) => onChange(selected.includes(i) ? selected.filter((x) => x !== i) : [...selected, i].sort((a, b) => a - b));
  return (
    <div>
      <p className="mb-1.5 text-sm font-medium">Select pages</p>
      <button
        type="button"
        aria-label="Select pages"
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
        className="flex h-11 w-full items-center rounded-lg border border-neutral-300 px-3 text-left text-sm hover:border-neutral-400"
      >
        {describePages(selected, pages.length)}
        <ChevronDown size={16} className={cx("ml-auto text-neutral-500 transition", open && "rotate-180")} />
      </button>
      {open && (
        <div role="group" aria-label="Pages to download" className="mt-1 max-h-64 overflow-y-auto rounded-lg border border-neutral-200 p-1">
          <label className="flex items-center gap-2 rounded-md px-2 py-2 text-sm hover:bg-neutral-50">
            <input type="checkbox" checked={all} onChange={() => onChange(all ? [] : pages.map((_, i) => i))} className="h-4 w-4 accent-violet-600" />
            All pages ({pages.length})
          </label>
          {pages.map((p, i) => (
            <label key={p.id} className="flex items-center gap-2 rounded-md px-2 py-1.5 text-sm hover:bg-neutral-50">
              <input type="checkbox" checked={selected.includes(i)} onChange={() => toggle(i)} className="h-4 w-4 accent-violet-600" aria-label={`Page ${i + 1}`} />
              <span className="overflow-hidden rounded border border-neutral-200">
                <ScaledPage page={p} width={size.width} height={size.height} boxWidth={56} />
              </span>
              <span className="truncate">
                {i + 1}
                {p.title ? `. ${p.title}` : ""}
              </span>
            </label>
          ))}
          <button type="button" onClick={() => setOpen(false)} className="mt-1 w-full rounded-md bg-neutral-100 py-1.5 text-sm font-medium hover:bg-neutral-200">
            Done
          </button>
        </div>
      )}
    </div>
  );
}

function Range({ label, value, min, max, step, onChange, display }: { label: string; value: number; min: number; max: number; step: number; onChange: (v: number) => void; display: string }) {
  return (
    <div>
      <div className="mb-1.5 flex items-center justify-between text-sm">
        <span className="font-medium">{label}</span>
        <span className="tabular-nums text-neutral-600">{display}</span>
      </div>
      <input type="range" aria-label={label} min={min} max={max} step={step} value={value} onChange={(e) => onChange(Number(e.target.value))} className="w-full accent-violet-600" />
    </div>
  );
}

function Switch({ label, checked, onChange, hint }: { label: string; checked: boolean; onChange: (v: boolean) => void; hint?: string }) {
  return (
    <div className="flex items-center justify-between gap-3">
      <span>
        <span className="block text-sm font-medium">{label}</span>
        {hint && <span className="block text-xs text-neutral-500">{hint}</span>}
      </span>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        aria-label={label}
        onClick={() => onChange(!checked)}
        className={cx("relative h-6 w-11 shrink-0 rounded-full transition", checked ? "bg-violet-600" : "bg-neutral-300")}
      >
        <span className={cx("absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-all", checked ? "left-[22px]" : "left-0.5")} />
      </button>
    </div>
  );
}

export function DownloadView({ format, setFormat, onBack, onBusy }: { format: ExportFormat; setFormat: (f: ExportFormat) => void; onBack: () => void; onBusy: (b: boolean) => void }) {
  const pageCount = useEditor((s) => s.doc.pages.length);
  const size = useEditor((s) => s.doc.size);
  const [pages, setPages] = useState<number[]>(() => Array.from({ length: useEditor.getState().doc.pages.length }, (_, i) => i));
  const [scale, setScale] = useState(1);
  const [quality, setQuality] = useState(85);
  const [transparent, setTransparent] = useState(false);
  const [preset, setPreset] = useState<PdfPreset>("compressed");
  const [progress, setProgress] = useState<ExportProgress | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [doneMsg, setDoneMsg] = useState<string | null>(null);
  const abort = useRef<AbortController | null>(null);

  // Keep the selection valid when pages are added/removed while open.
  const validPages = useMemo(() => pages.filter((i) => i < pageCount), [pages, pageCount]);

  const run = async () => {
    setError(null);
    setDoneMsg(null);
    const ctrl = new AbortController();
    abort.current = ctrl;
    onBusy(true);
    setProgress({ done: 0, total: Math.max(1, validPages.length), label: "Preparing…" });
    try {
      const { exportDesign, downloadBlob } = await import("@/lib/export");
      const res = await exportDesign(
        useEditor.getState().doc,
        { format, pages: validPages, scale, quality: quality / 100, transparent, pdfPreset: preset },
        { onProgress: setProgress, signal: ctrl.signal },
      );
      downloadBlob(res.filename, res.blob);
      setDoneMsg(`Downloaded ${res.filename} (${formatBytes(res.blob.size)})`);
    } catch (e) {
      if ((e as Error).name !== "AbortError") setError((e as Error).message || "Export failed.");
    } finally {
      setProgress(null);
      abort.current = null;
      onBusy(false);
    }
  };

  const busy = progress !== null;
  const px = (n: number) => Math.round(n * scale);
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="flex items-center gap-1 border-b border-neutral-200 px-3 py-3">
        <button type="button" aria-label="Back" disabled={busy} onClick={onBack} className="flex h-8 w-8 items-center justify-center rounded-md hover:bg-neutral-100 disabled:opacity-40">
          <ArrowLeft size={18} />
        </button>
        <h2 className="text-base font-semibold">Download</h2>
      </div>
      <form
        className="min-h-0 flex-1 space-y-5 overflow-y-auto px-6 py-5"
        onSubmit={(e) => {
          e.preventDefault();
          if (!busy) void run();
        }}
        aria-label="Download options"
      >
        <div>
          <p className="mb-1.5 text-sm font-medium">File type</p>
          <FileTypeSelect value={format} onChange={setFormat} />
        </div>

        {format === "pdf" && (
          <fieldset>
            <legend className="mb-1.5 text-sm font-medium">File size</legend>
            <div role="radiogroup" aria-label="File size" className="grid grid-cols-2 gap-2">
              {(["compressed", "print"] as const).map((p) => (
                <PresetCard key={p} id={p} checked={preset === p} onSelect={() => setPreset(p)} />
              ))}
            </div>
          </fieldset>
        )}

        {(format === "png" || format === "jpg") && (
          <>
            <Range label="Size" min={1} max={3} step={0.5} value={scale} onChange={setScale} display={`×${scale} · ${px(size.width)} × ${px(size.height)} px`} />
            {format === "jpg" && <Range label="Quality" min={10} max={100} step={1} value={quality} onChange={setQuality} display={`${quality}`} />}
            {format === "png" && <Switch label="Transparent background" checked={transparent} onChange={setTransparent} hint="Removes the page background colour" />}
          </>
        )}

        {format === "pptx" && (
          <p className="rounded-lg bg-neutral-50 p-3 text-xs text-neutral-600">
            Text boxes and basic shapes stay editable in PowerPoint and Keynote. Images, frames, drawings, gradients and curved or styled text are placed as high-resolution pictures. Page notes become speaker notes.
          </p>
        )}
        {format === "json" && <p className="rounded-lg bg-neutral-50 p-3 text-xs text-neutral-600">A complete, editable backup of every page. Import it again from Share → Import JSON or File → Import JSON.</p>}

        {format !== "json" && pageCount > 1 && <PageSelector selected={validPages} onChange={setPages} />}

        {error && (
          <p role="alert" className="text-sm text-red-600">
            {error}
          </p>
        )}
        {doneMsg && (
          <p role="status" className="text-sm text-emerald-700">
            {doneMsg}
          </p>
        )}
      </form>
      <div className="border-t border-neutral-200 px-6 py-4">
        {busy ? (
          <div className="space-y-2">
            <div className="flex items-center justify-between text-xs text-neutral-600">
              <span className="inline-flex items-center gap-1.5">
                <Loader2 size={14} className="animate-spin" /> {progress.label}
              </span>
              <button type="button" onClick={() => abort.current?.abort()} className="rounded px-2 py-0.5 font-medium text-neutral-700 hover:bg-neutral-100">
                Cancel
              </button>
            </div>
            <div
              role="progressbar"
              aria-label="Export progress"
              aria-valuemin={0}
              aria-valuemax={progress.total}
              aria-valuenow={progress.done}
              aria-valuetext={progress.label}
              className="h-2 overflow-hidden rounded-full bg-neutral-200"
            >
              <div className="h-full rounded-full bg-violet-600 transition-all" style={{ width: `${Math.max(4, (progress.done / progress.total) * 100)}%` }} />
            </div>
          </div>
        ) : (
          <button
            type="button"
            disabled={format !== "json" && validPages.length === 0}
            onClick={() => void run()}
            className="flex h-11 w-full items-center justify-center gap-2 rounded-lg bg-violet-600 text-sm font-semibold text-white hover:bg-violet-700 disabled:opacity-50"
          >
            <Download size={16} /> Download
          </button>
        )}
      </div>
    </div>
  );
}

function PresetCard({ id, checked, onSelect }: { id: PdfPreset; checked: boolean; onSelect: () => void }) {
  const info = id === "compressed" ? { label: "Compressed", hint: "Smaller file for email and WhatsApp" } : { label: "High quality", hint: "Sharper pages for print" };
  return (
    <button
      type="button"
      role="radio"
      aria-checked={checked}
      aria-label={info.label}
      onClick={onSelect}
      className={cx("rounded-lg border-2 p-3 text-left", checked ? "border-violet-600 bg-violet-50" : "border-neutral-200 hover:border-neutral-300")}
    >
      <span className="block text-sm font-medium">{info.label}</span>
      <span className="block text-xs text-neutral-500">{info.hint}</span>
    </button>
  );
}

export function formatBytes(n: number): string {
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(0)} KB`;
  return `${(n / 1024 / 1024).toFixed(1)} MB`;
}
