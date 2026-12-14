"use client";

import { TABLE_PRESETS, HEADER_FILL, STRIPE_FILL, type TablePreset } from "@/lib/table";
import { GRID_LAYOUTS, gridLabel, type GridLayout } from "@/lib/grid";
import { SectionTitle } from "../ui";
import { dragProps, insertAtCenter } from "./insert";

/** Elements › Tables, Grids and Charts sections (batch 4B parity §1–3). */

function TableThumb({ p }: { p: TablePreset }) {
  const w = 72;
  const h = 48;
  const cw = w / p.cols;
  const rh = h / p.rows;
  const line = p.minimal ? "#9ca3af" : p.header || p.striped ? "#d1d5db" : "#111827";
  return (
    <svg viewBox={`0 0 ${w} ${h}`} width={w} height={h} aria-hidden>
      {Array.from({ length: p.rows }, (_, r) =>
        Array.from({ length: p.cols }, (_, c) => {
          const head = (p.header === "row" && r === 0) || (p.header === "column" && c === 0);
          const fill = head ? HEADER_FILL : p.striped && r % 2 === 0 ? STRIPE_FILL : "#ffffff";
          return <rect key={`${r}${c}`} x={c * cw} y={r * rh} width={cw} height={rh} fill={fill} />;
        }),
      )}
      {!p.minimal && <rect x={0.5} y={0.5} width={w - 1} height={h - 1} fill="none" stroke={line} />}
      {Array.from({ length: p.rows - 1 }, (_, r) => (
        <line key={`h${r}`} x1={0} x2={w} y1={(r + 1) * rh} y2={(r + 1) * rh} stroke={line} />
      ))}
      {!p.minimal &&
        Array.from({ length: p.cols - 1 }, (_, c) => <line key={`v${c}`} y1={0} y2={h} x1={(c + 1) * cw} x2={(c + 1) * cw} stroke={line} />)}
      {p.minimal && <line x1={0} x2={w} y1={h - 0.5} y2={h - 0.5} stroke="#111827" />}
    </svg>
  );
}

function GridThumb({ l }: { l: GridLayout }) {
  const w = 72;
  const h = Math.round(Math.min(72, Math.max(40, w / l.aspect)));
  const g = 1.5;
  return (
    <svg viewBox={`0 0 ${w} ${h}`} width={w} height={h} aria-hidden>
      {l.cells.map((c, i) => (
        <rect key={i} x={c.x * w + (c.x > 0 ? g : 0)} y={c.y * h + (c.y > 0 ? g : 0)} width={c.w * w - (c.x > 0 ? g : 0) - (c.x + c.w < 0.999 ? g : 0)} height={c.h * h - (c.y > 0 ? g : 0) - (c.y + c.h < 0.999 ? g : 0)} fill={i % 2 ? "#c7d2fe" : "#a5b4fc"} rx={1.5} />
      ))}
    </svg>
  );
}

const tile = "flex flex-col items-center gap-1 rounded-lg p-1.5 text-[11px] text-neutral-600 hover:bg-neutral-100";

export function TablesSection() {
  return (
    <section aria-label="Tables">
      <SectionTitle>Tables</SectionTitle>
      <div className="grid grid-cols-3 gap-1">
        {TABLE_PRESETS.map((p) => {
          const payload = { kind: "table" as const, preset: p.id };
          const recent = { key: `table:${p.id}`, label: p.label };
          return (
            <button key={p.id} type="button" aria-label={`Add ${p.label} to the canvas`} title={p.label} onClick={() => void insertAtCenter(payload, recent)} {...dragProps(payload, recent)} className={tile}>
              <TableThumb p={p} />
            </button>
          );
        })}
      </div>
    </section>
  );
}

export function GridsSection() {
  return (
    <section aria-label="Grids">
      <SectionTitle>Grids</SectionTitle>
      <div className="grid grid-cols-3 gap-1">
        {GRID_LAYOUTS.map((l) => {
          const payload = { kind: "grid" as const, layout: l.id };
          const name = gridLabel(l.cells.length);
          const recent = { key: `grid:${l.id}`, label: name };
          return (
            <button key={l.id} type="button" aria-label={name} title={l.label} data-layout={l.id} onClick={() => void insertAtCenter(payload, recent)} {...dragProps(payload, recent)} className={tile}>
              <GridThumb l={l} />
            </button>
          );
        })}
      </div>
    </section>
  );
}
