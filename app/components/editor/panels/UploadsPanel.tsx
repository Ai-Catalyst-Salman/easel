"use client";

import { useState } from "react";
import { ImagePlus } from "lucide-react";
import { getSelectedElements, useEditor } from "@/store/editor";
import { getMediaStore, type MediaAsset } from "@/lib/media";
import { fillFrame } from "../imageActions";
import { fillSlot } from "../dataActions";
import { dragProps, insertAtCenter } from "./insert";

/**
 * Uploads: file picker + drop zone through the active MediaStore (local data
 * URLs today, Drive in Batch 5). Clicking an upload while a frame is selected
 * fills the frame; otherwise it adds an image. Tiles drag onto the page or
 * onto a frame.
 */
export function UploadsPanel() {
  const uploads = useEditor((s) => s.uploads);
  const [error, setError] = useState<string | null>(null);
  const [over, setOver] = useState(false);
  const [busy, setBusy] = useState(0);

  async function handleFiles(files: FileList | File[]) {
    setError(null);
    for (const f of Array.from(files)) {
      setBusy((n) => n + 1);
      try {
        useEditor.getState().addUpload(await getMediaStore().put(f));
      } catch (e) {
        setError(`${f.name}: ${(e as Error).message}`);
      } finally {
        setBusy((n) => n - 1);
      }
    }
  }

  function use(u: MediaAsset) {
    const sel = getSelectedElements();
    if (sel.length === 1 && sel[0].type === "frame" && !sel[0].locked) {
      fillFrame(sel[0].id, u);
      return;
    }
    // Batch 4B: with a grid selected, fill the selected slot (else the first empty one).
    if (sel.length === 1 && sel[0].type === "grid" && !sel[0].locked) {
      const g = sel[0];
      const st = useEditor.getState();
      const index = st.slotSel?.id === g.id ? st.slotSel.index : g.cells.findIndex((_, i) => !g.slots[i]);
      if (index >= 0) {
        fillSlot(g.id, index, u);
        st.setSlotSel({ id: g.id, index });
        return;
      }
    }
    void insertAtCenter({ kind: "image", src: u.src, width: u.width, height: u.height });
  }

  return (
    <div className="space-y-3">
      <label
        onDragOver={(e) => {
          if (e.dataTransfer.types.includes("Files")) {
            e.preventDefault();
            setOver(true);
          }
        }}
        onDragLeave={() => setOver(false)}
        onDrop={(e) => {
          e.preventDefault();
          setOver(false);
          void handleFiles(e.dataTransfer.files);
        }}
        className={`flex cursor-pointer flex-col items-center gap-2 rounded-lg border-2 border-dashed px-3 py-6 text-center text-sm ${
          over ? "border-violet-500 bg-violet-50" : "border-neutral-300 hover:bg-neutral-50"
        }`}
      >
        <ImagePlus className="text-violet-600" />
        <span className="font-medium">Upload images</span>
        <span className="text-xs text-neutral-500">Click or drop files (PNG, JPEG, WebP, GIF or SVG, up to 25 MB). They stay in this browser until cloud storage arrives.</span>
        <input type="file" accept="image/*" multiple aria-label="Upload images" className="sr-only" onChange={(e) => e.target.files && void handleFiles(e.target.files)} />
      </label>
      {busy > 0 && <p className="text-xs text-neutral-500">Reading {busy} file{busy > 1 ? "s" : ""}…</p>}
      {error && (
        <p role="alert" className="text-xs text-red-600">
          {error}
        </p>
      )}
      {uploads.length > 0 && <p className="text-xs text-neutral-500">Click to add, drag onto the page, or drop onto a frame to fill it.</p>}
      <div className="grid grid-cols-2 gap-2">
        {uploads.map((u) => (
          <button
            key={u.id}
            type="button"
            title={`${u.name}: click to add or drag onto the page`}
            aria-label={`Add ${u.name}`}
            onClick={() => use(u)}
            {...dragProps({ kind: "image", src: u.src, width: u.width, height: u.height })}
            className="overflow-hidden rounded-md bg-neutral-100 hover:ring-2 hover:ring-violet-500"
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={u.src} alt={u.name} className="aspect-square w-full object-cover" draggable={false} />
          </button>
        ))}
      </div>
    </div>
  );
}
