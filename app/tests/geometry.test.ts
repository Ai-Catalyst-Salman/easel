import { describe, expect, it } from "vitest";
import { aabb, center, resizeBox, rotate, snapAngle, snapMove, type Box } from "@/lib/geometry";

const corner = (b: Box, hx: number, hy: number) => {
  const [cx, cy] = center(b);
  const [dx, dy] = rotate((hx * b.width) / 2, (hy * b.height) / 2, b.rotation);
  return [cx + dx, cy + dy];
};

describe("resizeBox", () => {
  it("keeps the opposite corner fixed for an unrotated box", () => {
    const start: Box = { x: 100, y: 100, width: 200, height: 100, rotation: 0 };
    const r = resizeBox(start, { hx: 1, hy: 1 }, 50, 30, false);
    expect(r).toMatchObject({ x: 100, y: 100, width: 250, height: 130 });
  });

  it("keeps the anchor fixed in page space for a rotated box", () => {
    const start: Box = { x: 100, y: 100, width: 200, height: 100, rotation: 37 };
    const before = corner(start, -1, -1);
    const r = resizeBox(start, { hx: 1, hy: 1 }, 40, 80, false);
    const after = corner({ ...r, rotation: 37 }, -1, -1);
    expect(after[0]).toBeCloseTo(before[0], 6);
    expect(after[1]).toBeCloseTo(before[1], 6);
  });

  it("preserves aspect ratio when locked", () => {
    const start: Box = { x: 0, y: 0, width: 400, height: 200, rotation: 0 };
    const r = resizeBox(start, { hx: 1, hy: 1 }, 200, 10, true);
    expect(r.width / r.height).toBeCloseTo(2, 6);
    expect(r.width).toBeCloseTo(600, 6);
  });

  it("enforces a minimum size", () => {
    const start: Box = { x: 0, y: 0, width: 100, height: 100, rotation: 0 };
    const r = resizeBox(start, { hx: 1, hy: 0 }, -500, 0, false);
    expect(r.width).toBe(8);
  });
});

describe("aabb", () => {
  it("bounds a 90° rotated box", () => {
    const b = aabb({ x: 0, y: 0, width: 200, height: 100, rotation: 90 });
    expect(b.maxX - b.minX).toBeCloseTo(100, 6);
    expect(b.maxY - b.minY).toBeCloseTo(200, 6);
  });
});

describe("snapping", () => {
  it("snaps a box centre to the page centre and returns a guide", () => {
    const r = snapMove({ minX: 857, maxX: 1057, minY: 0, maxY: 100 }, [], { width: 1920, height: 1080 }, 6);
    expect(r.dx).toBe(3); // centre 957 -> 960
    expect(r.guides.some((g) => g.axis === "x" && g.pos === 960)).toBe(true);
  });

  it("snaps to another element's edge", () => {
    const r = snapMove({ minX: 504, maxX: 600, minY: 300, maxY: 400 }, [{ minX: 300, maxX: 500, minY: 0, maxY: 100 }], { width: 1920, height: 1080 }, 6);
    expect(r.dx).toBe(-4);
  });

  it("does not snap outside the threshold", () => {
    const r = snapMove({ minX: 520, maxX: 600, minY: 300, maxY: 401 }, [], { width: 1920, height: 1080 }, 6);
    expect(r).toMatchObject({ dx: 0, dy: 0, guides: [] });
  });

  it("snaps rotation to right angles and 15° steps", () => {
    expect(snapAngle(91.5, null)).toBe(90);
    expect(snapAngle(-2, null)).toBe(0);
    expect(snapAngle(52, 15)).toBe(45);
  });
});
