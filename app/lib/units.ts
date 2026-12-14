/** Measurement units for rulers and the Resize popover (96 CSS px per inch). */

export type Unit = "px" | "in" | "mm" | "cm";
export const UNITS: Unit[] = ["px", "in", "mm", "cm"];
export const DPI = 96;

const PX_PER: Record<Unit, number> = { px: 1, in: DPI, mm: DPI / 25.4, cm: DPI / 2.54 };

export const toPx = (value: number, unit: Unit) => value * PX_PER[unit];
export const fromPx = (px: number, unit: Unit) => px / PX_PER[unit];

/** Display rounding per unit (px whole, in 2 dp, mm 1 dp, cm 2 dp). */
export function formatUnit(px: number, unit: Unit): number {
  const v = fromPx(px, unit);
  const d = unit === "px" ? 0 : unit === "mm" ? 1 : 2;
  return Math.round(v * 10 ** d) / 10 ** d;
}

/**
 * Ruler tick spacing: the smallest 1-2-5 step (in `unit`) whose labels are at
 * least `minLabelPx` screen px apart at `zoom`. Returns spacing in page px.
 */
export function rulerStep(zoom: number, unit: Unit, minLabelPx = 60): { major: number; minor: number; majorUnits: number } {
  const pxPerUnitOnScreen = PX_PER[unit] * zoom;
  const want = minLabelPx / Math.max(1e-6, pxPerUnitOnScreen);
  const exp = Math.floor(Math.log10(want));
  let majorUnits = 10 ** exp;
  for (const m of [1, 2, 5, 10]) {
    if (m * 10 ** exp >= want) {
      majorUnits = m * 10 ** exp;
      break;
    }
  }
  majorUnits = Math.round(majorUnits * 1e6) / 1e6;
  const major = toPx(majorUnits, unit);
  const lead = Math.round(majorUnits / 10 ** Math.floor(Math.log10(majorUnits)));
  const minorDiv = lead === 2 ? 4 : lead === 5 ? 5 : 10;
  return { major, minor: major / minorDiv, majorUnits };
}

/** Label for a ruler position (page px) in the given unit. */
export function rulerLabel(px: number, unit: Unit): string {
  const v = fromPx(px, unit);
  const r = Math.round(v * 100) / 100;
  return String(Object.is(r, -0) ? 0 : r);
}
