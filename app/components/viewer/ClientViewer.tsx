"use client";

import dynamic from "next/dynamic";

/** The viewer reads browser storage, so it renders on the client only (like the editor). */
const Viewer = dynamic(() => import("./Viewer"), {
  ssr: false,
  loading: () => <div className="flex h-dvh items-center justify-center bg-neutral-100 text-sm text-neutral-500">Loading design…</div>,
});

/** `driveFileId` is reserved for Batch 5's /view/[driveFileId] route. */
export function ClientViewer({ driveFileId }: { driveFileId?: string }) {
  return <Viewer driveFileId={driveFileId} />;
}
