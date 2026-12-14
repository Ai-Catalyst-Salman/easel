import type { Metadata } from "next";
import { ClientViewer } from "@/components/viewer/ClientViewer";

export const metadata: Metadata = {
  title: "View design · Easel",
  robots: { index: false, follow: false },
};

/** Client view-only mode. `?preview=1` shows the Share snapshot; otherwise the local autosave. */
export default function ViewPage() {
  return <ClientViewer />;
}
