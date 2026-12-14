"use client";

import { memo } from "react";
import type { Page } from "@/lib/schema";
import { ElementView } from "./ElementView";

interface Props {
  page: Page;
  width: number;
  height: number;
  interactive?: boolean;
  editingId?: string | null;
  /** Batch 4C: tag element wrappers for the slide player. Never set for exports. */
  animTargets?: boolean;
}

/**
 * Renders one page at logical size. Callers scale it with a CSS transform.
 * The same component is reused for the stage, thumbnails, present mode and
 * (Milestone 3) server-side export.
 */
export const PageView = memo(function PageView({ page, width, height, interactive = false, editingId = null, animTargets = false }: Props) {
  return (
    <div
      data-page-id={page.id}
      className="relative overflow-hidden"
      style={{ width, height, background: page.background }}
    >
      {page.elements.map((el) => (
        <ElementView key={el.id} el={el} interactive={interactive} editing={editingId === el.id} animTarget={animTargets} />
      ))}
    </div>
  );
});

/** A page scaled to fit a fixed box, for thumbnails and previews. */
export function ScaledPage({ page, width, height, boxWidth }: { page: Page; width: number; height: number; boxWidth: number }) {
  const scale = boxWidth / width;
  return (
    <div style={{ width: boxWidth, height: height * scale }} className="pointer-events-none overflow-hidden">
      <div style={{ transform: `scale(${scale})`, transformOrigin: "0 0", width, height }}>
        <PageView page={page} width={width} height={height} />
      </div>
    </div>
  );
}
