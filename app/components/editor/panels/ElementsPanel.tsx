"use client";

import { useMemo, useState } from "react";
import { ArrowLeft } from "lucide-react";
import type { FrameMaskKind, ShapeElement } from "@/lib/schema";
import { FRAME_MASKS } from "@/lib/frames";
import { FrameGraphic } from "../ElementView";
import { SHAPE_PRESETS, SHAPE_SECTIONS, searchPresets, shapeGeometry, linearVector, type ShapePreset } from "@/lib/shapes";
import { createFrame, shapeDefaults } from "@/lib/factory";
import { useEditor } from "@/store/editor";
import type { InsertPayload } from "../Stage";
import { SearchBox, SectionTitle, cx } from "../ui";
import { GridsSection, TablesSection } from "./DataElements";
import { ChartLibrary, ChartsSection } from "./ChartLibrary";
import { dragProps, insertAtCenter } from "./insert";
import { IconGrid, useIconSearch } from "./IconPicker";

type View = { kind: "root" } | { kind: "charts" } | { kind: "category"; id: "shapes" | "lines" | "icons" | "frames" };

const CATEGORIES = [
  { id: "shapes", label: "Shapes" },
  { id: "lines", label: "Lines" },
  { id: "icons", label: "Icons" },
  { id: "frames", label: "Frames" },
] as const;

/** Mini rendering of an empty frame with the real frame geometry. */
function FrameThumb({ mask, box = 64 }: { mask: FrameMaskKind; box?: number }) {
  const def = FRAME_MASKS.find((m) => m.mask === mask)!;
  const s = box / Math.max(def.width, def.height);
  const el = useMemo(() => createFrame(mask, 0, 0), [mask]);
  return (
    <span className="block" style={{ width: def.width * s, height: def.height * s }}>
      <FrameGraphic el={el} />
    </span>
  );
}

function FrameTile({ mask, label, large }: { mask: FrameMaskKind; label: string; large?: boolean }) {
  const payload: InsertPayload = { kind: "frame", mask };
  const recent = { key: `frame:${mask}`, label: `${label} frame` };
  return (
    <button
      type="button"
      title={`${label} frame: click to add, then drop an image into it`}
      aria-label={`Add ${label} frame to the canvas`}
      onClick={() => void insertAtCenter(payload, recent)}
      {...dragProps(payload, recent)}
      className={cx("flex items-center justify-center rounded-lg bg-neutral-100 hover:bg-neutral-200", large ? "aspect-square" : "h-20")}
    >
      <FrameThumb mask={mask} box={large ? 72 : 56} />
    </button>
  );
}

function FramesGrid({ items, cols = 4 }: { items: typeof FRAME_MASKS; cols?: 3 | 4 }) {
  return (
    <div className={cx("grid gap-2", cols === 3 ? "grid-cols-3" : "grid-cols-4")}>
      {items.map((f) => (
        <FrameTile key={f.mask} mask={f.mask} label={f.label} large={cols === 3} />
      ))}
    </div>
  );
}

const searchFrames = (q: string) => {
  const s = q.trim().toLowerCase();
  if (!s) return FRAME_MASKS;
  return FRAME_MASKS.filter((f) => `${f.label} ${f.mask} frame mask photo`.toLowerCase().includes(s));
};

const presetPayload = (p: ShapePreset): InsertPayload => ({ kind: "shape", shape: p.shape, props: p.props });

/** Small original preview of a shape preset, drawn with the same geometry as the canvas. */
export function ShapeThumb({ shape, props, size = 44 }: { shape: ShapeElement["shape"]; props?: Partial<ShapeElement>; size?: number }) {
  const line = shape === "line" || shape === "arrow" || shape === "divider";
  const el = { ...shapeDefaults(shape), ...props, width: size, height: line ? 12 : size, strokeWidth: line ? 2.5 : 0 } as ShapeElement;
  const gid = `thumb-${shape}-${props?.gradient ? props.gradient.type : "s"}`;
  const fill = el.gradient ? `url(#${gid})` : "currentColor";
  if (line) {
    const w = size;
    const h = 12;
    const dash = el.strokeDash === "dashed" ? "6 4" : el.strokeDash === "dotted" ? "0 5" : undefined;
    const cap = (kind: ShapeElement["startCap"], x: number, dir: 1 | -1) =>
      kind === "arrow" ? (
        <polygon points={`${x - dir * 7},${h / 2 - 4} ${x},${h / 2} ${x - dir * 7},${h / 2 + 4}`} fill="currentColor" />
      ) : kind === "circle" ? (
        <circle cx={x - dir * 3} cy={h / 2} r={3} fill="currentColor" />
      ) : kind === "diamond" ? (
        <polygon points={`${x},${h / 2} ${x - dir * 3.5},${h / 2 - 3.5} ${x - dir * 7},${h / 2} ${x - dir * 3.5},${h / 2 + 3.5}`} fill="currentColor" />
      ) : null;
    return (
      <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} overflow="visible" aria-hidden>
        {shape === "divider" ? (
          <>
            <line x1={0} y1={h / 2} x2={w / 2 - 6} y2={h / 2} stroke="currentColor" strokeWidth={2} />
            <line x1={w / 2 + 6} y1={h / 2} x2={w} y2={h / 2} stroke="currentColor" strokeWidth={2} />
            <polygon points={`${w / 2},${h / 2 - 4} ${w / 2 + 4},${h / 2} ${w / 2},${h / 2 + 4} ${w / 2 - 4},${h / 2}`} fill="currentColor" />
          </>
        ) : (
          <>
            <line x1={el.startCap === "none" ? 0 : 6} y1={h / 2} x2={el.endCap === "none" ? w : w - 6} y2={h / 2} stroke="currentColor" strokeWidth={2.5} strokeDasharray={dash} strokeLinecap="round" />
            {cap(el.startCap, 0, -1)}
            {cap(el.endCap, w, 1)}
          </>
        )}
      </svg>
    );
  }
  const g = shapeGeometry({ ...el, cornerRadius: (el.cornerRadius ?? 0) * (size / 320) });
  return (
    <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} aria-hidden>
      {el.gradient && (
        <defs>
          {el.gradient.type === "linear" ? (
            <linearGradient id={gid} {...linearVector(el.gradient.angle)}>
              {el.gradient.stops.map((s, i) => <stop key={i} offset={s.offset} stopColor={s.color} />)}
            </linearGradient>
          ) : (
            <radialGradient id={gid}>{el.gradient.stops.map((s, i) => <stop key={i} offset={s.offset} stopColor={s.color} />)}</radialGradient>
          )}
        </defs>
      )}
      {g?.kind === "rect" && <rect x={g.x} y={g.y} width={g.width} height={g.height} rx={g.rx} fill={fill} />}
      {g?.kind === "ellipse" && <ellipse cx={g.cx} cy={g.cy} rx={g.rx} ry={g.ry} fill={fill} />}
      {g?.kind === "path" && <path d={g.d} fill={fill} />}
    </svg>
  );
}

function PresetTile({ preset, large }: { preset: ShapePreset; large?: boolean }) {
  const payload = presetPayload(preset);
  const recent = { key: `shape:${preset.id}`, label: preset.name };
  return (
    <button
      type="button"
      title={`${preset.name}: click to add or drag onto the page`}
      aria-label={`Add ${preset.name} graphic to the canvas`}
      onClick={() => void insertAtCenter(payload, recent)}
      {...dragProps(payload, recent)}
      className={cx(
        "flex items-center justify-center rounded-lg bg-neutral-100 text-neutral-800 hover:bg-neutral-200",
        large ? "aspect-square" : "h-16",
      )}
    >
      <ShapeThumb shape={preset.shape} props={preset.props} size={large ? 64 : 44} />
    </button>
  );
}

function Section({ title, items, limit = 5, onSeeAll }: { title: string; items: ShapePreset[]; limit?: number; onSeeAll?: () => void }) {
  const [all, setAll] = useState(false);
  if (!items.length) return null;
  const shown = all ? items : items.slice(0, limit);
  return (
    <section aria-label={title}>
      <SectionTitle
        action={
          items.length > limit || onSeeAll ? (
            <button type="button" className="text-xs font-medium text-neutral-600 hover:text-neutral-900" onClick={() => (onSeeAll ? onSeeAll() : setAll((a) => !a))}>
              {all ? "Show less" : "See all"}
            </button>
          ) : undefined
        }
      >
        {title}
      </SectionTitle>
      <div className="grid grid-cols-4 gap-2">
        {shown.map((p) => (
          <PresetTile key={p.id} preset={p} />
        ))}
      </div>
    </section>
  );
}

function RecentRow() {
  const recents = useEditor((s) => s.recents);
  if (!recents.length) return null;
  return (
    <section aria-label="Recently used">
      <SectionTitle>Recently used</SectionTitle>
      <div className="flex gap-2 overflow-x-auto pb-1">
        {recents.map((r) => {
          const payload = r.payload as InsertPayload;
          return (
            <button
              key={r.key}
              type="button"
              aria-label={`Add ${r.label} graphic to the canvas`}
              title={r.label}
              onClick={() => void insertAtCenter(payload, { key: r.key, label: r.label })}
              {...dragProps(payload)}
              className="flex h-14 w-14 shrink-0 items-center justify-center rounded-lg bg-neutral-100 text-neutral-800 hover:bg-neutral-200"
            >
              {payload.kind === "shape" ? (
                <ShapeThumb shape={payload.shape} props={payload.props} size={36} />
              ) : payload.kind === "frame" ? (
                <FrameThumb mask={payload.mask} box={38} />
              ) : payload.kind === "svg" ? (
                <span className="h-8 w-8 text-neutral-800 [&>svg]:h-full [&>svg]:w-full" dangerouslySetInnerHTML={{ __html: payload.markup }} />
              ) : (
                <span className="text-xs">{r.label}</span>
              )}
            </button>
          );
        })}
      </div>
    </section>
  );
}

function CategoryArt({ id }: { id: (typeof CATEGORIES)[number]["id"] }) {
  if (id === "shapes")
    return (
      <svg viewBox="0 0 64 64" width="56" height="56" aria-hidden>
        <rect x="6" y="8" width="26" height="26" rx="6" fill="#8b5cf6" />
        <circle cx="44" cy="22" r="13" fill="#f59e0b" />
        <polygon points="20,58 34,34 48,58" fill="#10b981" />
      </svg>
    );
  if (id === "frames")
    return (
      <svg viewBox="0 0 64 64" width="56" height="56" aria-hidden>
        <path d="M6 58 V30 A14 14 0 0 1 34 30 V58 Z" fill="#c4b5fd" />
        <circle cx="47" cy="20" r="12" fill="#fda4af" />
        <rect x="38" y="38" width="20" height="22" rx="2" fill="#ffffff" stroke="#a3a3a3" strokeWidth="1.5" />
        <rect x="41" y="41" width="14" height="12" fill="#7dd3fc" />
      </svg>
    );
  if (id === "lines")
    return (
      <svg viewBox="0 0 64 64" width="56" height="56" aria-hidden fill="none" strokeLinecap="round" strokeWidth="4">
        <path d="M8 16 H56" stroke="#0ea5e9" />
        <path d="M8 32 H56" stroke="#f43f5e" strokeDasharray="6 6" />
        <path d="M8 48 H48" stroke="#111827" />
        <path d="M44 41 L54 48 L44 55" stroke="#111827" />
      </svg>
    );
  return (
    <svg viewBox="0 0 64 64" width="56" height="56" aria-hidden fill="none" stroke="#7c3aed" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round">
      <path d="M32 10 l6 13 14 2 -10 10 2 14 -12 -7 -12 7 2 -14 -10 -10 14 -2z" />
      <circle cx="14" cy="50" r="5" stroke="#10b981" />
      <path d="M46 46 h10 v10 h-10z" stroke="#f59e0b" />
    </svg>
  );
}

export function ElementsPanel() {
  const [view, setView] = useState<View>({ kind: "root" });
  const [query, setQuery] = useState("");
  const [tab, setTab] = useState<"all" | "shapes" | "lines" | "icons" | "frames">("all");
  const searching = query.trim().length > 0;

  const shapes = useMemo(() => SHAPE_PRESETS.filter((p) => p.section !== "Lines"), []);
  const lines = useMemo(() => SHAPE_PRESETS.filter((p) => p.section === "Lines"), []);
  const shapeHits = useMemo(() => searchPresets(query, shapes), [query, shapes]);
  const lineHits = useMemo(() => searchPresets(query, lines), [query, lines]);
  const iconSearch = useIconSearch(searching || (view.kind === "category" && view.id === "icons") ? query : null);
  const frameHits = useMemo(() => searchFrames(query), [query]);

  const header =
    view.kind === "category" ? (
      <div className="mb-3 flex items-center gap-2">
        <button
          type="button"
          aria-label="Go back"
          onClick={() => {
            setView({ kind: "root" });
            setQuery("");
          }}
          className="flex h-8 w-8 items-center justify-center rounded-md hover:bg-neutral-100"
        >
          <ArrowLeft size={18} />
        </button>
        <h3 className="text-sm font-semibold">{CATEGORIES.find((c) => c.id === view.id)!.label}</h3>
      </div>
    ) : null;

  const search = (
    <SearchBox
      label={view.kind === "category" && view.id === "icons" ? "Search icons" : "Search elements"}
      value={query}
      onChange={(v) => {
        setQuery(v);
        setTab("all");
      }}
    />
  );

  // ---- Charts library (batch 4B-2)
  if (view.kind === "charts") return <ChartLibrary onBack={() => setView({ kind: "root" })} />;

  // ---- Icons category: full searchable picker
  if (view.kind === "category" && view.id === "icons") {
    return (
      <div className="space-y-3">
        {header}
        {search}
        <IconGrid search={iconSearch} />
      </div>
    );
  }

  // ---- Frames category
  if (view.kind === "category" && view.id === "frames") {
    return (
      <div className="space-y-4">
        {header}
        {search}
        <p className="text-xs text-neutral-500">Add a frame, then drop a photo onto it (or select it and click an upload). Double-click a filled frame to reposition the photo.</p>
        {frameHits.length ? <FramesGrid items={frameHits} cols={3} /> : <p className="text-sm text-neutral-500">No frames match “{query}”.</p>}
      </div>
    );
  }

  // ---- Shapes / Lines category
  if (view.kind === "category") {
    const list = view.id === "lines" ? lines : shapes;
    const hits = searching ? searchPresets(query, list) : null;
    return (
      <div className="space-y-4">
        {header}
        {search}
        {hits ? (
          hits.length ? (
            <div className="grid grid-cols-3 gap-2">
              {hits.map((p) => (
                <PresetTile key={p.id} preset={p} large />
              ))}
            </div>
          ) : (
            <p className="text-sm text-neutral-500">No matches for “{query}”.</p>
          )
        ) : view.id === "lines" ? (
          <div className="grid grid-cols-2 gap-2">
            {lines.map((p) => (
              <PresetTile key={p.id} preset={p} />
            ))}
          </div>
        ) : (
          <>
            <RecentRow />
            {SHAPE_SECTIONS.map((sec) => (
              <Section key={sec} title={sec} items={shapes.filter((p) => p.section === sec)} />
            ))}
          </>
        )}
      </div>
    );
  }

  // ---- Root: search results
  if (searching) {
    const tabs = [
      { id: "all", label: "All" },
      { id: "shapes", label: "Shapes" },
      { id: "lines", label: "Lines" },
      { id: "icons", label: "Icons" },
      { id: "frames", label: "Frames" },
    ] as const;
    return (
      <div className="space-y-3">
        {search}
        <div role="tablist" aria-label="Result type" className="flex gap-4 border-b border-neutral-200 text-sm">
          {tabs.map((t) => (
            <button
              key={t.id}
              role="tab"
              type="button"
              aria-selected={tab === t.id}
              onClick={() => setTab(t.id)}
              className={cx("-mb-px border-b-2 pb-2", tab === t.id ? "border-violet-600 font-semibold text-neutral-900" : "border-transparent text-neutral-600")}
            >
              {t.label}
            </button>
          ))}
        </div>
        <div role="tabpanel" aria-label={tabs.find((t) => t.id === tab)!.label} className="space-y-4">
          {(tab === "all" || tab === "shapes") && shapeHits.length > 0 && (
            <>
              <div className="grid grid-cols-3 gap-2">
                {(tab === "all" ? shapeHits.slice(0, 9) : shapeHits).map((p) => (
                  <PresetTile key={p.id} preset={p} large />
                ))}
              </div>
              {tab === "all" && shapeHits.length > 9 && (
                <button type="button" onClick={() => setTab("shapes")} className="w-full rounded-lg border border-neutral-300 py-2 text-sm font-medium hover:bg-neutral-50">
                  See all Shapes
                </button>
              )}
            </>
          )}
          {(tab === "all" || tab === "lines") && lineHits.length > 0 && (
            <Section title="Lines" items={lineHits} limit={tab === "all" ? 4 : 99} onSeeAll={tab === "all" ? () => setTab("lines") : undefined} />
          )}
          {(tab === "all" || tab === "icons") && (
            <section aria-label="Icons">
              {tab === "all" && (
                <SectionTitle
                  action={
                    <button type="button" className="text-xs font-medium text-neutral-600 hover:text-neutral-900" onClick={() => setTab("icons")}>
                      See all
                    </button>
                  }
                >
                  Icons
                </SectionTitle>
              )}
              <IconGrid search={iconSearch} limit={tab === "all" ? 12 : undefined} />
            </section>
          )}
          {(tab === "all" || tab === "frames") && frameHits.length > 0 && (
            <section aria-label="Frames">
              {tab === "all" && (
                <SectionTitle
                  action={
                    <button type="button" className="text-xs font-medium text-neutral-600 hover:text-neutral-900" onClick={() => setTab("frames")}>
                      See all
                    </button>
                  }
                >
                  Frames
                </SectionTitle>
              )}
              <FramesGrid items={tab === "all" ? frameHits.slice(0, 4) : frameHits} />
            </section>
          )}
          {tab === "frames" && !frameHits.length && <p className="text-sm text-neutral-500">No frames match “{query}”.</p>}
          {tab !== "icons" && tab !== "frames" && !shapeHits.length && !lineHits.length && !frameHits.length && iconSearch.results?.length === 0 && (
            <p className="text-sm text-neutral-500">No elements match “{query}”.</p>
          )}
        </div>
      </div>
    );
  }

  // ---- Root: browse
  return (
    <div className="space-y-4">
      {search}
      <RecentRow />
      <section aria-label="Browse categories">
        <SectionTitle>Browse categories</SectionTitle>
        <div className="grid grid-cols-3 gap-3">
          {CATEGORIES.map((c) => (
            <button
              key={c.id}
              type="button"
              onClick={() => setView({ kind: "category", id: c.id })}
              className="flex flex-col items-center gap-1.5 rounded-xl p-2 text-xs text-neutral-700 hover:bg-neutral-100"
            >
              <span className="flex h-16 w-16 items-center justify-center rounded-2xl bg-neutral-100">
                <CategoryArt id={c.id} />
              </span>
              {c.label}
            </button>
          ))}
        </div>
      </section>
      <Section title="Basic shapes" items={shapes.filter((p) => p.section === "Basic shapes")} onSeeAll={() => setView({ kind: "category", id: "shapes" })} />
      <Section title="Lines" items={lines} limit={4} onSeeAll={() => setView({ kind: "category", id: "lines" })} />
      <section aria-label="Frames">
        <SectionTitle
          action={
            <button type="button" className="text-xs font-medium text-neutral-600 hover:text-neutral-900" onClick={() => setView({ kind: "category", id: "frames" })}>
              See all
            </button>
          }
        >
          Frames
        </SectionTitle>
        <FramesGrid items={FRAME_MASKS} />
      </section>
      <TablesSection />
      <GridsSection />
      <ChartsSection onSeeAll={() => setView({ kind: "charts" })} />
      <p className="text-xs text-neutral-500">
        Tip: hold <kbd className="rounded border px-1">Shift</kbd> while resizing a shape to keep its proportions, and hold{" "}
        <kbd className="rounded border px-1">Alt</kbd> while dragging to turn off snapping.
      </p>
    </div>
  );
}
