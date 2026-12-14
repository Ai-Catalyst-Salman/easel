export interface Box {
  x: number;
  y: number;
  width: number;
  height: number;
  rotation: number; // degrees
}

export interface AABB {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
}

export const deg2rad = (d: number) => (d * Math.PI) / 180;
export const rad2deg = (r: number) => (r * 180) / Math.PI;

export function rotate(px: number, py: number, deg: number): [number, number] {
  const r = deg2rad(deg);
  const c = Math.cos(r);
  const s = Math.sin(r);
  return [px * c - py * s, px * s + py * c];
}

export function center(b: Box): [number, number] {
  return [b.x + b.width / 2, b.y + b.height / 2];
}

/** Axis-aligned bounds of a (possibly rotated) box. */
export function aabb(b: Box): AABB {
  const [cx, cy] = center(b);
  const hw = b.width / 2;
  const hh = b.height / 2;
  const pts = [
    rotate(-hw, -hh, b.rotation),
    rotate(hw, -hh, b.rotation),
    rotate(hw, hh, b.rotation),
    rotate(-hw, hh, b.rotation),
  ];
  return {
    minX: cx + Math.min(...pts.map((p) => p[0])),
    maxX: cx + Math.max(...pts.map((p) => p[0])),
    minY: cy + Math.min(...pts.map((p) => p[1])),
    maxY: cy + Math.max(...pts.map((p) => p[1])),
  };
}

export function unionAABB(list: AABB[]): AABB | null {
  if (!list.length) return null;
  return list.reduce((a, b) => ({
    minX: Math.min(a.minX, b.minX),
    minY: Math.min(a.minY, b.minY),
    maxX: Math.max(a.maxX, b.maxX),
    maxY: Math.max(a.maxY, b.maxY),
  }));
}

/** Handle direction: -1 = left/top, 0 = middle, 1 = right/bottom. */
export interface HandleDir {
  hx: -1 | 0 | 1;
  hy: -1 | 0 | 1;
}

export const HANDLES: (HandleDir & { key: string; cursor: string })[] = [
  { key: "nw", hx: -1, hy: -1, cursor: "nwse-resize" },
  { key: "n", hx: 0, hy: -1, cursor: "ns-resize" },
  { key: "ne", hx: 1, hy: -1, cursor: "nesw-resize" },
  { key: "e", hx: 1, hy: 0, cursor: "ew-resize" },
  { key: "se", hx: 1, hy: 1, cursor: "nwse-resize" },
  { key: "s", hx: 0, hy: 1, cursor: "ns-resize" },
  { key: "sw", hx: -1, hy: 1, cursor: "nesw-resize" },
  { key: "w", hx: -1, hy: 0, cursor: "ew-resize" },
];

/**
 * Resize a rotated box by dragging one handle. The opposite edge/corner stays
 * fixed in page space. `dx, dy` is the pointer delta in page units since the
 * gesture began; `start` is the box at gesture start.
 */
export function resizeBox(
  start: Box,
  handle: HandleDir,
  dx: number,
  dy: number,
  keepAspect: boolean,
  minSize = 8,
): { x: number; y: number; width: number; height: number; scale: number } {
  const [ldx, ldy] = rotate(dx, dy, -start.rotation);
  let w = start.width + handle.hx * ldx;
  let h = start.height + handle.hy * ldy;
  const isCorner = handle.hx !== 0 && handle.hy !== 0;

  if (keepAspect && isCorner) {
    const sx = w / start.width;
    const sy = h / start.height;
    const s = Math.abs(sx - 1) > Math.abs(sy - 1) ? sx : sy;
    w = start.width * s;
    h = start.height * s;
  } else if (keepAspect && !isCorner) {
    // Edge handle with aspect lock: scale the other axis around the centre.
    if (handle.hx !== 0) h = (start.height * w) / start.width;
    else w = (start.width * h) / start.height;
  }
  const ratio = start.width / start.height;
  if (w < minSize) {
    w = minSize;
    if (keepAspect) h = w / ratio;
  }
  if (h < minSize) {
    h = minSize;
    if (keepAspect) w = h * ratio;
  }

  // Keep the anchor (opposite handle) fixed in page space.
  const [cx, cy] = center(start);
  const [ax, ay] = rotate((-handle.hx * start.width) / 2, (-handle.hy * start.height) / 2, start.rotation);
  const anchorX = cx + ax;
  const anchorY = cy + ay;
  const [nax, nay] = rotate((-handle.hx * w) / 2, (-handle.hy * h) / 2, start.rotation);
  // For edge handles with aspect lock, the perpendicular axis grows around the centre.
  const ncx = anchorX - nax;
  const ncy = anchorY - nay;
  return { x: ncx - w / 2, y: ncy - h / 2, width: w, height: h, scale: w / start.width };
}

/** Angle (degrees) from centre to point, with 0° pointing up. */
export function angleFromCenter(cx: number, cy: number, px: number, py: number): number {
  return rad2deg(Math.atan2(py - cy, px - cx)) + 90;
}

export function normalizeAngle(a: number): number {
  let r = a % 360;
  if (r < 0) r += 360;
  return Math.round(r * 100) / 100;
}

export function snapAngle(a: number, step: number | null): number {
  const n = normalizeAngle(a);
  if (step) return normalizeAngle(Math.round(n / step) * step);
  for (const t of [0, 90, 180, 270, 360]) if (Math.abs(n - t) < 3) return t % 360;
  return n;
}

export interface Guide {
  axis: "x" | "y";
  pos: number;
  from: number;
  to: number;
}

/**
 * Snap a moving box (AABB) to target lines. Returns the correction to add to
 * the move delta and the guides to display.
 */
export function snapMove(
  moving: AABB,
  targets: AABB[],
  page: { width: number; height: number },
  threshold: number,
  /** Ruler guide positions (batch 4A): x = vertical lines, y = horizontal lines. */
  extra?: { x: number[]; y: number[] },
): { dx: number; dy: number; guides: Guide[] } {
  const xLines: { pos: number; box: AABB | null }[] = [
    { pos: 0, box: null },
    { pos: page.width / 2, box: null },
    { pos: page.width, box: null },
  ];
  const yLines: { pos: number; box: AABB | null }[] = [
    { pos: 0, box: null },
    { pos: page.height / 2, box: null },
    { pos: page.height, box: null },
  ];
  for (const pos of extra?.x ?? []) xLines.push({ pos, box: null });
  for (const pos of extra?.y ?? []) yLines.push({ pos, box: null });
  for (const t of targets) {
    xLines.push({ pos: t.minX, box: t }, { pos: (t.minX + t.maxX) / 2, box: t }, { pos: t.maxX, box: t });
    yLines.push({ pos: t.minY, box: t }, { pos: (t.minY + t.maxY) / 2, box: t }, { pos: t.maxY, box: t });
  }
  const mx = [moving.minX, (moving.minX + moving.maxX) / 2, moving.maxX];
  const my = [moving.minY, (moving.minY + moving.maxY) / 2, moving.maxY];

  let bestX: { d: number; line: (typeof xLines)[number] } | null = null;
  for (const line of xLines)
    for (const m of mx) {
      const d = line.pos - m;
      if (Math.abs(d) <= threshold && (!bestX || Math.abs(d) < Math.abs(bestX.d))) bestX = { d, line };
    }
  let bestY: { d: number; line: (typeof yLines)[number] } | null = null;
  for (const line of yLines)
    for (const m of my) {
      const d = line.pos - m;
      if (Math.abs(d) <= threshold && (!bestY || Math.abs(d) < Math.abs(bestY.d))) bestY = { d, line };
    }

  const dx = bestX?.d ?? 0;
  const dy = bestY?.d ?? 0;
  const guides: Guide[] = [];
  if (bestX) {
    const b = bestX.line.box;
    const from = Math.min(moving.minY + dy, b ? b.minY : 0);
    const to = Math.max(moving.maxY + dy, b ? b.maxY : page.height);
    guides.push({ axis: "x", pos: bestX.line.pos, from: b ? from : 0, to: b ? to : page.height });
  }
  if (bestY) {
    const b = bestY.line.box;
    const from = Math.min(moving.minX + dx, b ? b.minX : 0);
    const to = Math.max(moving.maxX + dx, b ? b.maxX : page.width);
    guides.push({ axis: "y", pos: bestY.line.pos, from: b ? from : 0, to: b ? to : page.width });
  }
  return { dx, dy, guides };
}
