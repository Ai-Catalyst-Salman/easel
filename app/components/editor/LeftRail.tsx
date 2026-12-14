"use client";

import { ArrowLeft, ChevronLeft, FolderOpen, LayoutGrid, LayoutTemplate, Palette, Shapes, Sparkles, Type, Upload, Wrench } from "lucide-react";
import { useEditor, type RailTab } from "@/store/editor";
import { cx } from "./ui";
import { ElementsPanel } from "./panels/ElementsPanel";
import { TextPanel } from "./panels/TextPanel";
import { UploadsPanel } from "./panels/UploadsPanel";
import { TemplatesPanel } from "./panels/TemplatesPanel";
import { PlaceholderPanel, ToolsPanel } from "./panels/MiscPanels";
import { BrandPanel } from "./panels/BrandPanel";
import { EffectsPanel, FontPanel } from "./panels/SidePanels";
import { CropPanel, ImageEditPanel } from "./panels/ImagePanels";
import { finishCrop } from "./imageActions";
import { NotesPanel } from "./panels/NotesPanel";
import { ShadowPanel } from "./panels/ShadowPanel";
import { ChartPanel } from "./panels/ChartPanel";
import { AnimatePanel } from "./panels/AnimatePanel";
import { TransitionsPanel } from "./panels/TransitionsPanel";

const SIDE_TITLES = { effects: "Effects", font: "Font", image: "Edit image", crop: "Crop", notes: "Notes", shadow: "Shadows", chart: "Chart", animate: "Animate", transition: "Transitions" } as const;

const TABS: { id: RailTab; label: string; Icon: React.ComponentType<{ size?: number }> }[] = [
  { id: "ai", label: "AI", Icon: Sparkles },
  { id: "templates", label: "Templates", Icon: LayoutTemplate },
  { id: "elements", label: "Elements", Icon: Shapes },
  { id: "text", label: "Text", Icon: Type },
  { id: "brand", label: "Brand", Icon: Palette },
  { id: "uploads", label: "Uploads", Icon: Upload },
  { id: "tools", label: "Tools", Icon: Wrench },
  { id: "projects", label: "Projects", Icon: FolderOpen },
  { id: "apps", label: "Apps", Icon: LayoutGrid },
];

function PanelBody({ tab }: { tab: RailTab }) {
  switch (tab) {
    case "templates":
      return <TemplatesPanel />;
    case "elements":
      return <ElementsPanel />;
    case "text":
      return <TextPanel />;
    case "uploads":
      return <UploadsPanel />;
    case "brand":
      return <BrandPanel />;
    case "tools":
      return <ToolsPanel />;
    case "ai":
      return <PlaceholderPanel title="AI assistant" milestone="a later milestone" body="Describe what you want and get text, layouts or images as edits you can undo." />;
    case "projects":
      return <PlaceholderPanel title="Projects" milestone="Milestone 2 (Supabase)" body="Browse your saved designs and assets." />;
    case "apps":
      return <PlaceholderPanel title="Apps" milestone="a later milestone" body="Sandboxed plugins that can add content to your design." />;
  }
}

export function LeftRail() {
  const railTab = useEditor((s) => s.railTab);
  const drawerOpen = useEditor((s) => s.drawerOpen);
  const sidePanel = useEditor((s) => s.sidePanel);
  // Remount the chart panel per chart so a new chart opens on its Data tab.
  const selectedChartKey = useEditor((s) => (s.sidePanel === "chart" ? (s.selectedIds[0] ?? "none") : "none"));
  const active = TABS.find((t) => t.id === railTab)!;
  const hasSelection = useEditor((s) => s.selectedIds.length > 0);
  const title = sidePanel === "animate" && !hasSelection ? "Page Animations" : sidePanel ? SIDE_TITLES[sidePanel] : active.label;
  const wide = !sidePanel && railTab === "brand";
  const mid = !sidePanel && railTab === "templates";

  function onKeyDown(e: React.KeyboardEvent) {
    if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
    e.preventDefault();
    e.stopPropagation();
    const i = TABS.findIndex((t) => t.id === railTab);
    const next = TABS[(i + (e.key === "ArrowDown" ? 1 : -1) + TABS.length) % TABS.length];
    useEditor.setState({ railTab: next.id, drawerOpen: true, sidePanel: null });
    document.getElementById(`rail-tab-${next.id}`)?.focus();
  }

  return (
    <aside aria-label="Side Panel" className="flex h-full shrink-0 border-r border-neutral-200 bg-white">
      <div role="tablist" aria-label="Side Panel" aria-orientation="vertical" onKeyDown={onKeyDown} className="flex w-[72px] flex-col items-center gap-1 overflow-y-auto border-r border-neutral-100 py-2">
        {TABS.map(({ id, label, Icon }) => {
          const selected = railTab === id && drawerOpen && !sidePanel;
          return (
            <button
              key={id}
              id={`rail-tab-${id}`}
              role="tab"
              type="button"
              aria-selected={selected}
              aria-controls="rail-panel"
              tabIndex={railTab === id ? 0 : -1}
              onClick={() => useEditor.getState().setRailTab(id)}
              className={cx(
                "flex w-16 flex-col items-center gap-1 rounded-lg py-2 text-[11px]",
                selected ? "bg-violet-50 text-violet-700" : "text-neutral-600 hover:bg-neutral-100",
              )}
            >
              <Icon size={20} />
              {label}
            </button>
          );
        })}
      </div>
      {drawerOpen && (
        <div
          id="rail-panel"
          role={sidePanel ? "region" : "tabpanel"}
          aria-label={title}
          className={cx("relative flex flex-col transition-[width]", wide ? "w-[560px]" : mid || sidePanel === "image" || sidePanel === "crop" || sidePanel === "chart" || sidePanel === "animate" || sidePanel === "transition" ? "w-[340px]" : "w-[300px]")}
        >
          <div className="flex h-12 shrink-0 items-center gap-2 px-4">
            {sidePanel && (
              <button
                type="button"
                aria-label={`Close ${title.toLowerCase()} panel`}
                onClick={() => (sidePanel === "crop" ? finishCrop(false) : useEditor.getState().setSidePanel(null))}
                className="-ml-2 flex h-8 w-8 items-center justify-center rounded-md hover:bg-neutral-100"
              >
                <ArrowLeft size={16} />
              </button>
            )}
            <h2 className="text-sm font-semibold">{title}</h2>
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto px-4 pb-4">
            {sidePanel === "effects" ? (
              <EffectsPanel />
            ) : sidePanel === "font" ? (
              <FontPanel />
            ) : sidePanel === "image" ? (
              <ImageEditPanel />
            ) : sidePanel === "crop" ? (
              <CropPanel />
            ) : sidePanel === "notes" ? (
              <NotesPanel />
            ) : sidePanel === "shadow" ? (
              <ShadowPanel showHeader />
            ) : sidePanel === "chart" ? (
              <ChartPanel key={selectedChartKey} />
            ) : sidePanel === "animate" ? (
              <AnimatePanel />
            ) : sidePanel === "transition" ? (
              <TransitionsPanel />
            ) : (
              <PanelBody tab={railTab} />
            )}
          </div>
          <button
            type="button"
            aria-label="Collapse"
            title="Collapse panel"
            onClick={() => useEditor.getState().setDrawerOpen(false)}
            className="absolute -right-4 top-1/2 z-10 flex h-16 w-4 -translate-y-1/2 items-center justify-center rounded-r-md border border-l-0 border-neutral-200 bg-white text-neutral-500 hover:text-neutral-900"
          >
            <ChevronLeft size={14} />
          </button>
        </div>
      )}
    </aside>
  );
}
