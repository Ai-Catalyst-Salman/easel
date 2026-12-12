"use client";

import { useEffect, useMemo, useState } from "react";
import { ArrowLeft } from "lucide-react";
import { getActivePage, useEditor } from "@/store/editor";
import type { Page } from "@/lib/schema";
import { loadDocumentFonts } from "@/lib/fonts";
import { TEMPLATES, TEMPLATE_CATEGORIES, materializeTemplate, searchTemplates, type Template, type TemplateCategory } from "@/lib/templates";
import { ScaledPage } from "../PageView";
import { SearchBox, cx } from "../ui";

/**
 * Templates drawer (parity spec batch 3 §4): search, category pills, a
 * 2-column grid, and a per-template view with every page. Every apply is
 * one undo step; fonts load before the pages land so text measures right.
 */

const previewCache = new Map<string, Page[]>();
function previewPages(t: Template): Page[] {
  let p = previewCache.get(t.id);
  if (!p) {
    p = t.build();
    previewCache.set(t.id, p);
  }
  return p;
}

export type ApplyWhich = "all-replace" | "all-append" | { page: number; replace?: boolean };

/**
 * Apply a template. A blank one-page design adopts the template's size;
 * otherwise pages are scaled to fit the current size.
 */
export async function applyTemplate(t: Template, which: ApplyWhich): Promise<void> {
  const s = useEditor.getState();
  const blank = s.doc.pages.length === 1 && s.doc.pages[0].elements.length === 0;
  const target = blank ? { width: t.width, height: t.height } : s.doc.size;
  const pages = materializeTemplate(t, target);
  await loadDocumentFonts(pages);
  const size = blank ? target : undefined;
  const st = useEditor.getState();
  if (which === "all-replace") st.applyTemplatePages(pages, "replace-all", size);
  else if (which === "all-append") st.applyTemplatePages(pages, blank ? "replace-all" : "append-all", size);
  else {
    const p = pages[which.page];
    if (!p) return;
    const empty = getActivePage().elements.length === 0;
    st.applyTemplatePages([p], which.replace || empty ? "replace-current" : "insert-after", size);
  }
}

function useTemplateFonts(templates: Template[]) {
  useEffect(() => {
    void loadDocumentFonts(templates.flatMap((t) => previewPages(t)));
  }, [templates]);
}

function TemplateTile({ t, onOpen }: { t: Template; onOpen: () => void }) {
  const first = previewPages(t)[0];
  const n = previewPages(t).length;
  return (
    <div role="group" aria-label={t.name} className="group relative">
      <button
        type="button"
        aria-label={`Open template ${t.name}`}
        title={t.name}
        onClick={onOpen}
        className="block w-full overflow-hidden rounded-md border border-neutral-200 bg-neutral-50 text-left hover:ring-2 hover:ring-violet-500"
      >
        <span className="flex h-[118px] items-center justify-center overflow-hidden">
          <ScaledPage page={first} width={t.width} height={t.height} boxWidth={Math.min(150, (118 * t.width) / t.height)} />
        </span>
      </button>
      {n > 1 && <span className="pointer-events-none absolute right-1.5 top-1.5 rounded bg-black/70 px-1.5 py-0.5 text-[10px] font-medium text-white">{n} pages</span>}
      <p className="mt-1 truncate text-xs text-neutral-600">{t.name}</p>
    </div>
  );
}

function TemplateDetail({ t, onBack }: { t: Template; onBack: () => void }) {
  const pages = previewPages(t);
  const [busy, setBusy] = useState(false);
  const run = async (which: ApplyWhich) => {
    setBusy(true);
    try {
      await applyTemplate(t, which);
    } finally {
      setBusy(false);
    }
  };
  useTemplateFonts(useMemo(() => [t], [t]));
  return (
    <div className="space-y-3">
      <button type="button" aria-label="Go back" onClick={onBack} className="-ml-1 flex h-8 w-8 items-center justify-center rounded-md hover:bg-neutral-100">
        <ArrowLeft size={18} />
      </button>
      <div>
        <h3 className="text-lg font-semibold leading-snug">{t.name}</h3>
        <p className="text-xs text-neutral-500">
          {t.categories[0]} · {t.width} × {t.height} px · {pages.length} page{pages.length > 1 ? "s" : ""}
        </p>
      </div>
      {pages.length > 1 ? (
        <div className="flex gap-2">
          <button
            type="button"
            disabled={busy}
            onClick={() => void run("all-replace")}
            className="flex-1 rounded-lg bg-violet-600 py-2 text-sm font-semibold text-white hover:bg-violet-700 disabled:opacity-60"
          >
            Apply all {pages.length} pages
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => void run("all-append")}
            className="rounded-lg border border-neutral-300 px-3 py-2 text-sm font-medium hover:bg-neutral-50 disabled:opacity-60"
          >
            Add all
          </button>
        </div>
      ) : (
        <button
          type="button"
          disabled={busy}
          onClick={() => void run({ page: 0 })}
          className="w-full rounded-lg bg-violet-600 py-2 text-sm font-semibold text-white hover:bg-violet-700 disabled:opacity-60"
        >
          Use this template
        </button>
      )}
      <p className="text-xs text-neutral-500">
        Click a page to add it after the current page (it fills the current page when that page is empty). Shift+click replaces the current page.
      </p>
      <div className="grid grid-cols-2 gap-2">
        {pages.map((p, i) => (
          <button
            key={p.id}
            type="button"
            disabled={busy}
            aria-label={`Apply page ${i + 1} of ${t.name}`}
            title={p.title || `Page ${i + 1}`}
            onClick={(e) => void run({ page: i, replace: e.shiftKey })}
            className="overflow-hidden rounded-md border border-neutral-200 text-left hover:ring-2 hover:ring-violet-500"
          >
            <span className="flex h-[104px] items-center justify-center overflow-hidden bg-neutral-50">
              <ScaledPage page={p} width={t.width} height={t.height} boxWidth={Math.min(148, (104 * t.width) / t.height)} />
            </span>
            <span className="block truncate px-2 py-1 text-[11px] text-neutral-600">
              {i + 1}. {p.title || "Page"}
            </span>
          </button>
        ))}
      </div>
    </div>
  );
}

export function TemplatesPanel() {
  const [q, setQ] = useState("");
  const [cat, setCat] = useState<TemplateCategory | "All">("All");
  const [openId, setOpenId] = useState<string | null>(null);
  const shown = useMemo(() => searchTemplates(q, cat), [q, cat]);
  useTemplateFonts(shown);
  const open = TEMPLATES.find((t) => t.id === openId);
  if (open) return <TemplateDetail t={open} onBack={() => setOpenId(null)} />;

  return (
    <div className="space-y-3">
      <SearchBox label="Search templates" value={q} onChange={setQ} />
      <div role="group" aria-label="Template categories" className="-mx-1 flex gap-1.5 overflow-x-auto px-1 pb-1">
        {(["All", ...TEMPLATE_CATEGORIES] as const).map((c) => (
          <button
            key={c}
            type="button"
            aria-pressed={cat === c}
            onClick={() => setCat(c)}
            className={cx(
              "shrink-0 rounded-full border px-3 py-1.5 text-xs font-medium",
              cat === c ? "border-violet-600 bg-violet-600 text-white" : "border-neutral-300 text-neutral-700 hover:bg-neutral-100",
            )}
          >
            {c}
          </button>
        ))}
      </div>
      {shown.length ? (
        <div className="grid grid-cols-2 gap-x-2 gap-y-3">
          {shown.map((t) => (
            <TemplateTile key={t.id} t={t} onOpen={() => setOpenId(t.id)} />
          ))}
        </div>
      ) : (
        <p className="text-sm text-neutral-500">No templates match “{q}”.</p>
      )}
    </div>
  );
}
