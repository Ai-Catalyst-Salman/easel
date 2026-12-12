"use client";

import { useEffect, useRef, useState } from "react";
import { X } from "lucide-react";
import { useEditor } from "@/store/editor";
import { PageView } from "./PageView";

export function PresentMode() {
  const doc = useEditor((s) => s.doc);
  const startIndex = useEditor((s) => Math.max(0, s.doc.pages.findIndex((p) => p.id === s.activePageId)));
  const [index, setIndex] = useState(startIndex);
  const [vw, setVw] = useState({ w: 0, h: 0 });
  const ref = useRef<HTMLDivElement>(null);
  const exit = () => {
    if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
    useEditor.getState().setPresenting(false);
  };

  useEffect(() => {
    const node = ref.current!;
    node.requestFullscreen?.().catch(() => {});
    const measure = () => setVw({ w: window.innerWidth, h: window.innerHeight });
    measure();
    window.addEventListener("resize", measure);
    const onFs = () => {
      if (!document.fullscreenElement) useEditor.getState().setPresenting(false);
    };
    document.addEventListener("fullscreenchange", onFs);
    return () => {
      window.removeEventListener("resize", measure);
      document.removeEventListener("fullscreenchange", onFs);
    };
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      e.stopPropagation();
      if (["ArrowRight", "ArrowDown", "PageDown", " ", "Enter"].includes(e.key)) setIndex((i) => Math.min(doc.pages.length - 1, i + 1));
      else if (["ArrowLeft", "ArrowUp", "PageUp", "Backspace"].includes(e.key)) setIndex((i) => Math.max(0, i - 1));
      else if (e.key === "Escape") exit();
      else if (e.key === "Home") setIndex(0);
      else if (e.key === "End") setIndex(doc.pages.length - 1);
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [doc.pages.length]);

  const page = doc.pages[Math.min(index, doc.pages.length - 1)];
  const scale = vw.w ? Math.min(vw.w / doc.size.width, vw.h / doc.size.height) : 0;

  return (
    <div
      ref={ref}
      role="dialog"
      aria-label="Presentation"
      className="fixed inset-0 z-[100] flex items-center justify-center bg-black"
      onClick={() => setIndex((i) => Math.min(doc.pages.length - 1, i + 1))}
    >
      <div style={{ width: doc.size.width * scale, height: doc.size.height * scale }}>
        <div style={{ transform: `scale(${scale})`, transformOrigin: "0 0", width: doc.size.width, height: doc.size.height }}>
          <PageView page={page} width={doc.size.width} height={doc.size.height} />
        </div>
      </div>
      <div className="absolute bottom-4 right-4 flex items-center gap-3 rounded-full bg-white/10 px-3 py-1 text-xs text-white/80">
        {index + 1} / {doc.pages.length}
        <button
          type="button"
          aria-label="Exit presentation"
          onClick={(e) => {
            e.stopPropagation();
            exit();
          }}
          className="rounded-full p-1 hover:bg-white/20"
        >
          <X size={14} />
        </button>
      </div>
    </div>
  );
}
