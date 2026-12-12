"use client";

import { useEffect, useMemo, useState } from "react";
import type { LucideIcon } from "lucide-react";
import { sanitizeSvg } from "@/lib/sanitize";
import type { InsertPayload } from "../Stage";
import { insertAtCenter } from "./insert";
import { DND_MIME } from "../Stage";
import { useEditor } from "@/store/editor";

type IconEntry = { id: string; label: string; search: string; Icon: LucideIcon };

let catalogue: Promise<IconEntry[]> | null = null;

/** Lazily import the full lucide-react icon set (code-split from the editor bundle). */
function loadIcons(): Promise<IconEntry[]> {
  catalogue ??= import("lucide-react").then((m) =>
    Object.entries(m.icons as Record<string, LucideIcon>)
      .map(([id, Icon]) => {
        const label = id.replace(/([a-z0-9])([A-Z])/g, "$1 $2").replace(/([A-Z])([A-Z][a-z])/g, "$1 $2");
        return { id, label, search: label.toLowerCase(), Icon };
      })
      .sort((a, b) => a.label.localeCompare(b.label)),
  );
  return catalogue;
}

export interface IconSearch {
  results: IconEntry[] | null;
  loading: boolean;
}

/** `query === null` means "not needed yet" (nothing is loaded). */
export function useIconSearch(query: string | null): IconSearch {
  const [all, setAll] = useState<IconEntry[] | null>(null);
  const wanted = query !== null;
  useEffect(() => {
    if (!wanted || all) return;
    let alive = true;
    void loadIcons().then((list) => alive && setAll(list));
    return () => {
      alive = false;
    };
  }, [wanted, all]);
  const results = useMemo(() => {
    if (!all || query === null) return null;
    const terms = query.toLowerCase().split(/\s+/).filter(Boolean);
    if (!terms.length) return all;
    // Prefix matches first, then substring matches.
    const hits = all.filter((e) => terms.every((t) => e.search.includes(t)));
    return hits.sort((a, b) => Number(!a.search.startsWith(terms[0])) - Number(!b.search.startsWith(terms[0])));
  }, [all, query]);
  return { results, loading: wanted && !all };
}

/** Read the rendered icon from the tile and sanitize it into a standalone SVG. */
function markupFrom(button: HTMLElement): string | null {
  const svg = button.querySelector("svg");
  if (!svg) return null;
  const clone = svg.cloneNode(true) as SVGElement;
  clone.removeAttribute("class");
  clone.removeAttribute("aria-hidden");
  clone.setAttribute("xmlns", "http://www.w3.org/2000/svg");
  return sanitizeSvg(clone.outerHTML);
}

const PAGE = 96;

export function IconGrid({ search, limit }: { search: IconSearch; limit?: number }) {
  const [shown, setShown] = useState(PAGE);
  if (search.loading || !search.results) return <p className="py-4 text-center text-xs text-neutral-500">Loading icons…</p>;
  if (!search.results.length) return <p className="text-sm text-neutral-500">No icons found.</p>;
  const max = limit ?? shown;
  const list = search.results.slice(0, max);

  const payloadFor = (btn: HTMLElement, label: string): InsertPayload | null => {
    const markup = markupFrom(btn);
    return markup ? { kind: "svg", markup, name: label, strokeWidth: 2, recolor: true } : null;
  };

  return (
    <div>
      <div className="grid grid-cols-6 gap-1">
        {list.map(({ id, label, Icon }) => (
          <button
            key={id}
            type="button"
            title={label}
            aria-label={`Add ${label} icon to the canvas`}
            draggable
            onDragStart={(e) => {
              const p = payloadFor(e.currentTarget, label);
              if (!p) return;
              e.dataTransfer.setData(DND_MIME, JSON.stringify(p));
              e.dataTransfer.effectAllowed = "copy";
              useEditor.getState().pushRecent({ key: `icon:${id}`, label, payload: p });
            }}
            onClick={(e) => {
              const p = payloadFor(e.currentTarget, label);
              if (p) void insertAtCenter(p, { key: `icon:${id}`, label });
            }}
            className="flex aspect-square items-center justify-center rounded-md text-neutral-800 hover:bg-neutral-100"
          >
            <Icon size={22} strokeWidth={2} aria-hidden />
          </button>
        ))}
      </div>
      {!limit && search.results.length > shown && (
        <button type="button" onClick={() => setShown((n) => n + PAGE)} className="mt-2 w-full rounded-lg border border-neutral-300 py-2 text-sm hover:bg-neutral-50">
          Show more ({search.results.length - shown} left)
        </button>
      )}
    </div>
  );
}
