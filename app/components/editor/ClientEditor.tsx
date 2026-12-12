"use client";

import dynamic from "next/dynamic";

/**
 * The editor is fully client-side (it reads localStorage, measures the DOM and
 * generates random ids), so it is not server-rendered.
 */
const Editor = dynamic(() => import("./Editor"), {
  ssr: false,
  loading: () => (
    <div className="flex h-dvh items-center justify-center bg-neutral-100 text-sm text-neutral-500">Loading editor…</div>
  ),
});

export function ClientEditor() {
  return <Editor />;
}
