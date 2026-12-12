"use client";

import { useEffect, useMemo, useState } from "react";
import { Type } from "lucide-react";
import type { TextPreset } from "@/lib/factory";
import { FONT_PAIRINGS, ensureFontCss, fontStack } from "@/lib/fonts";
import { useBrand } from "@/store/brand";
import { useEditor } from "@/store/editor";
import { SearchBox, SectionTitle } from "../ui";
import { dragProps, insertAtCenter } from "./insert";

const PRESETS: { preset: Exclude<TextPreset, "textbox">; label: string; className: string }[] = [
  { preset: "heading", label: "Add a heading", className: "text-2xl font-extrabold" },
  { preset: "subheading", label: "Add a subheading", className: "text-lg font-semibold" },
  { preset: "body", label: "Add a little bit of body text", className: "text-sm" },
];

export function TextPanel() {
  const [query, setQuery] = useState("");
  const kit = useBrand((s) => s.kits.find((k) => k.id === s.activeKitId) ?? s.kits[0]);
  const brandFonts = (["heading", "subheading", "body"] as const).filter((r) => kit.fonts[r]);

  useEffect(() => {
    for (const p of FONT_PAIRINGS) {
      void ensureFontCss(p.heading);
      void ensureFontCss(p.body);
    }
    for (const r of ["heading", "subheading", "body"] as const) if (kit.fonts[r]) void ensureFontCss(kit.fonts[r]!);
  }, [kit]);

  const pairings = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return FONT_PAIRINGS;
    return FONT_PAIRINGS.filter((p) => `${p.heading} ${p.body} ${p.sample.title}`.toLowerCase().includes(q));
  }, [query]);

  return (
    <div className="space-y-4">
      <SearchBox label="Search fonts and combinations" value={query} onChange={setQuery} />
      <button
        type="button"
        onClick={() => void insertAtCenter({ kind: "text", preset: "textbox" })}
        {...dragProps({ kind: "text", preset: "textbox" })}
        className="flex w-full items-center justify-center gap-2 rounded-lg bg-violet-600 py-2.5 text-sm font-semibold text-white hover:bg-violet-700"
      >
        <Type size={16} /> Add a text box
      </button>

      <section aria-label="Brand Kit fonts" className="rounded-lg border border-neutral-200 p-3">
        <SectionTitle
          action={
            <button type="button" className="text-xs font-medium text-violet-700 hover:underline" onClick={() => useEditor.getState().setRailTab("brand")}>
              Edit
            </button>
          }
        >
          Brand Kit
        </SectionTitle>
        {brandFonts.length ? (
          <div className="space-y-1.5">
            {brandFonts.map((role) => {
              const family = kit.fonts[role]!;
              const preset = role as Exclude<TextPreset, "textbox">;
              const payload = { kind: "text" as const, preset, family };
              return (
                <button
                  key={role}
                  type="button"
                  aria-label={`Add brand ${role} in ${family}`}
                  onClick={() => void insertAtCenter(payload)}
                  {...dragProps(payload)}
                  className="block w-full truncate rounded-md px-2 py-1.5 text-left hover:bg-neutral-100"
                  style={{ fontFamily: fontStack(family), fontSize: role === "heading" ? 22 : role === "subheading" ? 17 : 14, fontWeight: role === "body" ? 400 : 700 }}
                >
                  {role === "heading" ? "Brand heading" : role === "subheading" ? "Brand subheading" : "Brand body text"}
                </button>
              );
            })}
          </div>
        ) : (
          <button
            type="button"
            className="w-full rounded-md border border-dashed border-neutral-300 py-2 text-xs text-neutral-600 hover:bg-neutral-50"
            onClick={() => useEditor.getState().setRailTab("brand")}
          >
            Add your brand fonts
          </button>
        )}
      </section>

      <section aria-label="Default text styles" className="space-y-2">
        <SectionTitle>Default text styles</SectionTitle>
        {PRESETS.map((p) => (
          <button
            key={p.preset}
            type="button"
            onClick={() => void insertAtCenter({ kind: "text", preset: p.preset })}
            {...dragProps({ kind: "text", preset: p.preset })}
            className={`block w-full rounded-lg border border-neutral-200 px-3 py-3 text-left hover:bg-neutral-50 ${p.className}`}
          >
            {p.label}
          </button>
        ))}
      </section>

      <section aria-label="Font combinations">
        <SectionTitle>Font combinations</SectionTitle>
        <div className="grid grid-cols-2 gap-2">
          {pairings.map((p) => {
            const payload = { kind: "pairing" as const, id: p.id };
            return (
              <button
                key={p.id}
                type="button"
                aria-label={`Add font combination ${p.heading} and ${p.body}`}
                title={`${p.heading} + ${p.body}`}
                onClick={() => void insertAtCenter(payload)}
                {...dragProps(payload)}
                className="flex aspect-square flex-col items-center justify-center gap-1 overflow-hidden rounded-lg bg-neutral-100 p-2 text-center text-neutral-900 hover:bg-neutral-200"
              >
                <span className="text-[8px] tracking-widest text-neutral-600" style={{ fontFamily: fontStack(p.body) }}>
                  {p.sample.kicker}
                </span>
                <span className="text-lg leading-tight" style={{ fontFamily: fontStack(p.heading), fontWeight: p.headingWeight }}>
                  {p.sample.title}
                </span>
                <span className="line-clamp-2 text-[9px] text-neutral-600" style={{ fontFamily: fontStack(p.body) }}>
                  {p.sample.body}
                </span>
              </button>
            );
          })}
        </div>
        {!pairings.length && <p className="text-sm text-neutral-500">No combinations match “{query}”.</p>}
      </section>
      <p className="text-xs text-neutral-500">Double-click text on the page to edit it. Press Esc to finish.</p>
    </div>
  );
}
