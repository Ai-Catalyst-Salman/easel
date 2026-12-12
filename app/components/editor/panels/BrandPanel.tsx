"use client";

import { useEffect, useRef, useState } from "react";
import { ImagePlus, Pencil, Plus, Trash2, X } from "lucide-react";
import { useBrand } from "@/store/brand";
import { useEditor } from "@/store/editor";
import { FONT_CATALOGUE, ensureFontCss, fontStack } from "@/lib/fonts";
import { MAX_LOGO_BYTES, type BrandFontRoleT } from "@/lib/brand";
import { pickFile, readImageFile, readSvgFile } from "@/lib/io";
import { applyColor, applyFont, selectedText } from "../actions";
import { insertAtCenter } from "./insert";
import { cx } from "../ui";

type Section = "all" | "logos" | "colours" | "fonts";

const NAV: { id: Section; label: string }[] = [
  { id: "all", label: "All assets" },
  { id: "logos", label: "Logos" },
  { id: "colours", label: "Colours" },
  { id: "fonts", label: "Fonts" },
];

const ROLE_LABEL: Record<BrandFontRoleT, string> = { heading: "Heading", subheading: "Subheading", body: "Body" };

function Colours() {
  const kit = useBrand((s) => s.activeKit());
  const [custom, setCustom] = useState("#7c3aed");
  return (
    <section aria-label="Brand colours" className="space-y-2">
      <h3 className="text-sm font-semibold">Colours</h3>
      <p className="text-xs text-neutral-500">Click to apply to the selection, or to the page background when nothing is selected.</p>
      <div className="grid grid-cols-6 gap-2">
        {kit.colors.map((c) => (
          <div key={c.id} className="group relative">
            <button
              type="button"
              aria-label={`Apply colour ${c.hex}`}
              title={c.hex}
              onClick={() => applyColor(c.hex)}
              className="aspect-square w-full rounded-full border border-neutral-300 transition-transform hover:scale-110"
              style={{ background: c.hex }}
            />
            <button
              type="button"
              aria-label={`Remove colour ${c.hex}`}
              onClick={() => useBrand.getState().removeColor(c.id)}
              className="absolute -right-1 -top-1 hidden h-4 w-4 items-center justify-center rounded-full bg-white text-neutral-600 shadow group-hover:flex"
            >
              <X size={10} />
            </button>
          </div>
        ))}
      </div>
      <div className="flex items-center gap-2">
        <input type="color" value={custom} onChange={(e) => setCustom(e.target.value)} aria-label="New brand colour" className="h-8 w-10 cursor-pointer" />
        <input
          type="text"
          aria-label="New brand colour hex"
          value={custom}
          onChange={(e) => setCustom(e.target.value)}
          onKeyDown={(e) => e.stopPropagation()}
          className="h-8 w-24 rounded-md border border-neutral-300 px-2 font-mono text-xs"
        />
        <button type="button" onClick={() => useBrand.getState().addColor(custom)} className="flex items-center gap-1 rounded-md border px-2 py-1 text-xs hover:bg-neutral-50">
          <Plus size={12} /> Add colour
        </button>
      </div>
    </section>
  );
}

function Fonts() {
  const kit = useBrand((s) => s.activeKit());
  const hasText = useEditor((s) => s.selectedIds.length > 0) && selectedText().length > 0;
  useEffect(() => {
    for (const r of ["heading", "subheading", "body"] as const) if (kit.fonts[r]) void ensureFontCss(kit.fonts[r]!);
  }, [kit.fonts]);
  return (
    <section aria-label="Brand fonts" className="space-y-2">
      <h3 className="text-sm font-semibold">Fonts</h3>
      <p className="text-xs text-neutral-500">{hasText ? "Click a font to apply it to the selected text." : "Click a font to add text in it."}</p>
      {(["heading", "subheading", "body"] as const).map((role) => {
        const family = kit.fonts[role];
        return (
          <div key={role} className="rounded-lg border border-neutral-200 p-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-neutral-500">{ROLE_LABEL[role]}</span>
              <select
                aria-label={`Brand ${role} font`}
                value={family ?? ""}
                onChange={(e) => {
                  const f = e.target.value || null;
                  if (f) void ensureFontCss(f);
                  useBrand.getState().setFont(role, f);
                }}
                className="h-7 max-w-36 rounded-md border border-neutral-300 px-1 text-xs"
              >
                <option value="">Not set</option>
                {FONT_CATALOGUE.map((f) => (
                  <option key={f.family} value={f.family}>
                    {f.family}
                  </option>
                ))}
              </select>
            </div>
            {family && (
              <button
                type="button"
                aria-label={`Apply brand ${role} font ${family}`}
                onClick={() => {
                  if (selectedText().length) void applyFont(family);
                  else void insertAtCenter({ kind: "text", preset: role, family });
                }}
                className="mt-1 block w-full truncate rounded-md px-1 py-1 text-left hover:bg-neutral-100"
                style={{ fontFamily: fontStack(family), fontSize: role === "heading" ? 22 : role === "subheading" ? 17 : 14, fontWeight: role === "body" ? 400 : 700 }}
              >
                {family}
              </button>
            )}
          </div>
        );
      })}
    </section>
  );
}

function Logos() {
  const kit = useBrand((s) => s.activeKit());
  const [error, setError] = useState<string | null>(null);
  async function upload() {
    setError(null);
    const file = await pickFile("image/png,image/jpeg,image/webp,image/svg+xml");
    if (!file) return;
    if (file.size > MAX_LOGO_BYTES) return setError("Logos must be under 1.5 MB.");
    try {
      // SVG logos are DOMPurify-sanitized before they are stored.
      const img = file.type === "image/svg+xml" || file.name.toLowerCase().endsWith(".svg") ? await readSvgFile(file) : await readImageFile(file);
      useBrand.getState().addLogo({ name: file.name, src: img.src, width: img.width, height: img.height });
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not read that file.");
    }
  }
  return (
    <section aria-label="Brand logos" className="space-y-2">
      <h3 className="text-sm font-semibold">Logos</h3>
      <div className="grid grid-cols-3 gap-2">
        {kit.logos.map((l) => (
          <div key={l.id} className="group relative">
            <button
              type="button"
              aria-label={`Add logo ${l.name}`}
              title={l.name}
              onClick={() => void insertAtCenter({ kind: "image", src: l.src, width: l.width, height: l.height })}
              className="flex aspect-square w-full items-center justify-center rounded-lg border border-neutral-200 bg-[repeating-conic-gradient(#f3f4f6_0%_25%,#fff_0%_50%)] bg-[length:12px_12px] p-2 hover:border-violet-400"
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={l.src} alt="" className="max-h-full max-w-full object-contain" />
            </button>
            <button
              type="button"
              aria-label={`Remove logo ${l.name}`}
              onClick={() => useBrand.getState().removeLogo(l.id)}
              className="absolute -right-1 -top-1 hidden h-5 w-5 items-center justify-center rounded-full bg-white text-neutral-600 shadow group-hover:flex"
            >
              <X size={12} />
            </button>
          </div>
        ))}
        <button type="button" onClick={() => void upload()} className="flex aspect-square flex-col items-center justify-center gap-1 rounded-lg border border-dashed border-neutral-300 text-xs text-neutral-600 hover:bg-neutral-50">
          <ImagePlus size={18} /> Upload logo
        </button>
      </div>
      {error && <p role="alert" className="text-xs text-red-600">{error}</p>}
    </section>
  );
}

function ManageKit() {
  const kit = useBrand((s) => s.activeKit());
  const count = useBrand((s) => s.kits.length);
  const [renaming, setRenaming] = useState(false);
  const [name, setName] = useState(kit.name);
  const inputRef = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (renaming) inputRef.current?.select();
  }, [renaming]);
  return (
    <section aria-label="Manage Brand Kit" className="space-y-2 border-t border-neutral-200 pt-3">
      <h3 className="text-sm font-semibold">Manage Brand Kit</h3>
      {renaming ? (
        <form
          className="flex gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            useBrand.getState().renameKit(kit.id, name);
            setRenaming(false);
          }}
        >
          <input ref={inputRef} aria-label="Brand kit name" value={name} onChange={(e) => setName(e.target.value)} onKeyDown={(e) => e.stopPropagation()} className="h-8 min-w-0 flex-1 rounded-md border border-neutral-300 px-2 text-sm" />
          <button type="submit" className="rounded-md bg-violet-600 px-3 text-xs font-semibold text-white">
            Save
          </button>
        </form>
      ) : (
        <div className="grid grid-cols-3 gap-2">
          <button type="button" onClick={() => useBrand.getState().createKit()} className="flex items-center justify-center gap-1 rounded-md border py-1.5 text-xs hover:bg-neutral-50">
            <Plus size={14} /> New
          </button>
          <button
            type="button"
            onClick={() => {
              setName(kit.name);
              setRenaming(true);
            }}
            className="flex items-center justify-center gap-1 rounded-md border py-1.5 text-xs hover:bg-neutral-50"
          >
            <Pencil size={14} /> Rename
          </button>
          <button
            type="button"
            disabled={count <= 1}
            onClick={() => {
              if (confirm(`Delete “${kit.name}”? Its colours, fonts and logos will be removed.`)) useBrand.getState().deleteKit(kit.id);
            }}
            className="flex items-center justify-center gap-1 rounded-md border py-1.5 text-xs hover:bg-neutral-50 disabled:opacity-40"
          >
            <Trash2 size={14} /> Delete
          </button>
        </div>
      )}
      <p className="text-[11px] text-neutral-400">Saved on this device. Google Drive sync arrives in Batch 5.</p>
    </section>
  );
}

export function BrandPanel() {
  const [section, setSection] = useState<Section>("all");
  const kits = useBrand((s) => s.kits);
  const activeKitId = useBrand((s) => s.activeKitId);
  return (
    <div className="flex min-h-full gap-4">
      <nav aria-label="Brand Kit sections" className="w-36 shrink-0 space-y-3">
        <label className="block">
          <span className="sr-only">Brand kit</span>
          <select
            aria-label="Brand kit"
            value={activeKitId}
            onChange={(e) => useBrand.getState().setActiveKit(e.target.value)}
            className="h-9 w-full truncate rounded-lg border border-neutral-300 bg-white px-2 text-sm"
          >
            {kits.map((k) => (
              <option key={k.id} value={k.id}>
                {k.name}
              </option>
            ))}
          </select>
        </label>
        <ul className="space-y-0.5">
          {NAV.map((n) => (
            <li key={n.id}>
              <button
                type="button"
                aria-current={section === n.id ? "page" : undefined}
                onClick={() => setSection(n.id)}
                className={cx("w-full rounded-md px-2 py-1.5 text-left text-sm", section === n.id ? "bg-violet-50 font-medium text-violet-700" : "text-neutral-700 hover:bg-neutral-100")}
              >
                {n.label}
              </button>
            </li>
          ))}
        </ul>
      </nav>
      <div className="min-w-0 flex-1 space-y-5">
        {(section === "all" || section === "colours") && <Colours />}
        {(section === "all" || section === "fonts") && <Fonts />}
        {(section === "all" || section === "logos") && <Logos />}
        <ManageKit />
      </div>
    </div>
  );
}
