"use client";

import { useState } from "react";
import { ImagePlus } from "lucide-react";
import { useEditor } from "@/store/editor";
import { readImageFile } from "@/lib/io";
import { dragProps, insertAtCenter } from "./insert";

export function UploadsPanel() {
  const uploads = useEditor((s) => s.uploads);
  const [error, setError] = useState<string | null>(null);
  const [over, setOver] = useState(false);

  async function handleFiles(files: FileList | File[]) {
    setError(null);
    for (const f of Array.from(files)) {
      try {
        const img = await readImageFile(f);
        useEditor.getState().addUpload({ id: crypto.randomUUID(), ...img });
      } catch (e) {
        setError(`${f.name}: ${(e as Error).message}`);
      }
    }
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
          handleFiles(e.dataTransfer.files);
        }}
        className={`flex cursor-pointer flex-col items-center gap-2 rounded-lg border-2 border-dashed px-3 py-6 text-center text-sm ${
          over ? "border-violet-500 bg-violet-50" : "border-neutral-300 hover:bg-neutral-50"
        }`}
      >
        <ImagePlus className="text-violet-600" />
        <span className="font-medium">Upload images</span>
        <span className="text-xs text-neutral-500">Click or drop files. They stay in this browser for now; cloud storage arrives in Milestone 2.</span>
        <input type="file" accept="image/*" multiple className="sr-only" onChange={(e) => e.target.files && handleFiles(e.target.files)} />
      </label>
      {error && <p className="text-xs text-red-600">{error}</p>}
      <div className="grid grid-cols-2 gap-2">
        {uploads.map((u) => (
          <button
            key={u.id}
            type="button"
            title={`${u.name}: click to add or drag onto the page`}
            onClick={() => insertAtCenter({ kind: "image", src: u.src, width: u.width, height: u.height })}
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
