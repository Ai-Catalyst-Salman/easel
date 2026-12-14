import type { ChartElement, EditorElement, ElementType, FrameElement, GridElement, ImageElement, PathElement, ShapeElement, SvgElement, TableElement, TextElement } from "./schema";

/**
 * Copy style / format painter (batch 4A parity §7). A style is a snapshot of
 * the source's visual properties; applying it to a target copies what the
 * target type understands and maps the primary colour across types.
 */
export interface CopiedStyle {
  sourceType: ElementType;
  opacity: number;
  shadow: EditorElement["shadow"];
  /** Text colour / shape fill / graphic tint / drawing stroke. */
  primaryColor?: string;
  text?: Pick<TextElement, "fontFamily" | "fontSize" | "fontWeight" | "italic" | "underline" | "strike" | "uppercase" | "color" | "align" | "lineHeight" | "letterSpacing" | "effect">;
  shape?: Pick<ShapeElement, "fill" | "gradient" | "stroke" | "strokeWidth" | "strokeDash" | "cornerRadius">;
  image?: Pick<ImageElement, "adjust" | "filter"> & Partial<Pick<ImageElement, "borderWidth" | "borderColor" | "borderStyle" | "cornerRadius">>;
  svg?: Pick<SvgElement, "color" | "strokeWidth">;
  path?: Pick<PathElement, "stroke" | "strokeWidth" | "strokeOpacity">;
  table?: Pick<TableElement, "borders" | "padding" | "fontFamily" | "fontSize" | "color" | "align" | "valign">;
  grid?: Pick<GridElement, "gap" | "cornerRadius" | "slotColor">;
  chart?: Pick<ChartElement, "legend" | "dataLabels" | "gridlines" | "xLabels" | "yLabels" | "rounded" | "spacing" | "donutHole" | "smooth" | "lineStyle" | "markers" | "pointStyle" | "fillStyle" | "explode" | "palette" | "fontFamily" | "fontSize" | "textColor" | "background"> & { colors: string[] };
}

const clone = <T>(v: T): T => (v === undefined ? v : structuredClone(v));

function primaryColorOf(el: EditorElement): string | undefined {
  switch (el.type) {
    case "text":
      return el.color;
    case "shape":
      return el.gradient ? el.gradient.stops[0]?.color : el.fill !== "transparent" ? el.fill : el.stroke;
    case "svg":
      return el.recolor ? el.color : undefined;
    case "path":
      return el.stroke;
    case "table":
      return el.color;
    case "chart":
      return el.data.series[0]?.color;
    case "frame":
    case "image":
    case "grid":
      return undefined;
  }
}

export function extractStyle(el: EditorElement): CopiedStyle {
  const style: CopiedStyle = { sourceType: el.type, opacity: el.opacity, shadow: clone(el.shadow), primaryColor: primaryColorOf(el) };
  switch (el.type) {
    case "text":
      style.text = {
        fontFamily: el.fontFamily,
        fontSize: el.fontSize,
        fontWeight: el.fontWeight,
        italic: el.italic,
        underline: el.underline,
        strike: el.strike,
        uppercase: el.uppercase,
        color: el.color,
        align: el.align,
        lineHeight: el.lineHeight,
        letterSpacing: el.letterSpacing,
        effect: clone(el.effect),
      };
      break;
    case "shape":
      style.shape = { fill: el.fill, gradient: clone(el.gradient), stroke: el.stroke, strokeWidth: el.strokeWidth, strokeDash: el.strokeDash, cornerRadius: el.cornerRadius };
      break;
    case "image":
      style.image = { adjust: clone(el.adjust), filter: el.filter, borderWidth: el.borderWidth, borderColor: el.borderColor, borderStyle: el.borderStyle, cornerRadius: el.cornerRadius };
      break;
    case "frame":
      if (el.image) style.image = { adjust: clone(el.image.adjust), filter: el.image.filter };
      break;
    case "svg":
      style.svg = { color: el.color, strokeWidth: el.strokeWidth };
      break;
    case "path":
      style.path = { stroke: el.stroke, strokeWidth: el.strokeWidth, strokeOpacity: el.strokeOpacity };
      break;
    case "table":
      style.table = { borders: clone(el.borders), padding: el.padding, fontFamily: el.fontFamily, fontSize: el.fontSize, color: el.color, align: el.align, valign: el.valign };
      break;
    case "grid":
      style.grid = { gap: el.gap, cornerRadius: el.cornerRadius, slotColor: el.slotColor };
      break;
    case "chart":
      style.chart = {
        legend: el.legend,
        dataLabels: el.dataLabels,
        gridlines: el.gridlines,
        xLabels: el.xLabels,
        yLabels: el.yLabels,
        rounded: el.rounded,
        spacing: el.spacing,
        donutHole: el.donutHole,
        smooth: el.smooth,
        lineStyle: el.lineStyle,
        markers: el.markers,
        pointStyle: el.pointStyle,
        fillStyle: el.fillStyle,
        explode: el.explode,
        palette: el.palette,
        fontFamily: el.fontFamily,
        fontSize: el.fontSize,
        textColor: el.textColor,
        background: el.background,
        colors: el.data.series.map((s) => s.color),
      };
      break;
  }
  return style;
}

/** The patch that applies `style` to `target` (opacity and shadow always apply). */
export function stylePatch(style: CopiedStyle, target: EditorElement): Partial<EditorElement> {
  const patch: Record<string, unknown> = { opacity: style.opacity, shadow: clone(style.shadow) };
  const c = style.primaryColor;
  switch (target.type) {
    case "text":
      if (style.text) Object.assign(patch, clone(style.text));
      else if (c) patch.color = c;
      break;
    case "shape":
      if (style.shape) Object.assign(patch, clone(style.shape));
      else if (c) Object.assign(patch, target.shape === "line" || target.shape === "arrow" || target.shape === "divider" ? { stroke: c } : { fill: c, gradient: undefined });
      break;
    case "image":
      if (style.image) {
        patch.adjust = clone(style.image.adjust);
        patch.filter = style.image.filter;
        if (style.image.borderWidth !== undefined) {
          patch.borderWidth = style.image.borderWidth;
          patch.borderColor = style.image.borderColor;
          patch.borderStyle = style.image.borderStyle;
          patch.cornerRadius = style.image.cornerRadius;
        }
      }
      break;
    case "frame":
      if (style.image && target.image) patch.image = { ...target.image, adjust: clone(style.image.adjust), filter: style.image.filter } satisfies FrameElement["image"];
      break;
    case "svg":
      if (style.svg) Object.assign(patch, style.svg);
      else if (c && target.recolor) patch.color = c;
      break;
    case "path":
      if (style.path) Object.assign(patch, style.path);
      else if (c) patch.stroke = c;
      break;
    case "table":
      if (style.table) Object.assign(patch, clone(style.table));
      else if (style.text) Object.assign(patch, { fontFamily: style.text.fontFamily, color: style.text.color });
      else if (c) patch.color = c;
      break;
    case "grid":
      if (style.grid) Object.assign(patch, style.grid);
      break;
    case "chart":
      if (style.chart) {
        const { colors, ...rest } = style.chart;
        Object.assign(patch, rest);
        patch.data = { ...target.data, series: target.data.series.map((s, i) => ({ ...s, color: colors[i] ?? s.color })) };
      } else if (c) patch.data = { ...target.data, series: target.data.series.map((s, i) => (i === 0 ? { ...s, color: c } : s)) };
      break;
  }
  return patch as Partial<EditorElement>;
}
