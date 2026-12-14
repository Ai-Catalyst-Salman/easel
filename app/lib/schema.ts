import * as z from "zod";

/**
 * Document schema v1: Document -> Pages[] -> Elements[].
 * All geometry is in logical page units (top-left origin). Rotation is in
 * degrees about the element centre. Array order of `elements` is z-order
 * (index 0 is the bottom layer).
 *
 * Batch 2, 3, 4A, 4B and 4C added fields and element types without bumping
 * the version: every new field is optional or has a default, so documents
 * written by M1 still parse and gain the defaults on load.
 */

export const SCHEMA_VERSION = 1 as const;

const id = z.string().min(1);
const color = z.string().max(64);
const pct = z.number().min(0).max(100);

/**
 * Element shadow (batch 4A parity §3). Slider values mirror the Shadows panel
 * (0..100); lib/shadow.ts turns them into px relative to the element size.
 * Each kind reads a subset: drop = blur/angle/distance, glow/outline = size,
 * curved = size/blur. `intensity` is the shadow opacity in percent.
 */
export const ShadowKind = z.enum(["none", "glow", "drop", "outline", "curved"]);
export const ElementShadowSchema = z.object({
  kind: ShadowKind.default("none"),
  size: pct.default(50),
  blur: pct.default(20),
  angle: pct.default(62),
  distance: pct.default(50),
  intensity: pct.default(50),
  color: color.default("#000000"),
});
export const NO_SHADOW = { kind: "none", size: 50, blur: 20, angle: 62, distance: 50, intensity: 50, color: "#000000" } as const;

/**
 * Element animation (batch 4C parity §1). Optional on every element: missing
 * means "not animated", so pre-4C documents parse unchanged. Played only by
 * the slide player (Present, /view, Play page); static renders and exports
 * never read it and always show the resting state.
 */
export const AnimationKind = z.enum(["none", "rise", "pan", "fade", "pop", "wipe", "blur", "breathe", "baseline", "drift", "tumble", "typewriter", "ascend"]);
export const AnimationTrigger = z.enum(["both", "enter", "exit"]);
export const MotionDirection = z.enum(["up", "down", "left", "right"]);
export const ANIMATION_SPEED_MIN = 0.25;
export const ANIMATION_SPEED_MAX = 2.5;
export const ElementAnimationSchema = z.object({
  kind: AnimationKind.default("none"),
  trigger: AnimationTrigger.default("both"),
  /** Seconds for one element's entrance (or exit). */
  speed: z.number().min(ANIMATION_SPEED_MIN).max(ANIMATION_SPEED_MAX).default(0.8),
  direction: MotionDirection.default("up"),
  /** Extra seconds before this element starts. */
  delay: z.number().min(0).max(5).default(0),
  /** Play order on the page (ascending; ties use layer order). */
  order: z.number().int().min(0).max(99).default(0),
  /** Exit keeps moving the same way instead of retracing the entrance. */
  reverseExit: z.boolean().default(false),
});

const BaseElement = z.object({
  id,
  name: z.string().optional(),
  x: z.number(),
  y: z.number(),
  width: z.number().min(1),
  height: z.number().min(1),
  rotation: z.number().default(0),
  opacity: z.number().min(0).max(1).default(1),
  locked: z.boolean().default(false),
  lockAspect: z.boolean().default(false),
  shadow: ElementShadowSchema.default({ ...NO_SHADOW }),
  // Batch 4C (optional)
  animation: ElementAnimationSchema.optional(),
});

// ---------------------------------------------------------------- text

/**
 * One style effect per text element (parity spec §2.3). Percent-style
 * parameters mirror the side panel sliders; renderers turn them into px
 * relative to the font size. `opacity` is what the observed UI labels
 * "Transparency" (100 = solid).
 */
export const TextEffectSchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("none") }),
  z.object({
    kind: z.literal("shadow"),
    direction: z.number().min(-180).max(180).default(-45),
    offset: pct.default(20),
    blur: pct.default(10),
    opacity: pct.default(30),
    color: color.default("#000000"),
  }),
  z.object({ kind: z.literal("lift"), intensity: pct.default(40) }),
  z.object({
    kind: z.literal("echo"),
    direction: z.number().min(-180).max(180).default(-45),
    offset: pct.default(30),
    color: color.optional(),
  }),
  z.object({ kind: z.literal("outline"), thickness: z.number().min(0).max(200).default(50), color: color.default("#bfbfbf") }),
  z.object({
    kind: z.literal("background"),
    roundness: pct.default(50),
    spread: pct.default(50),
    opacity: pct.default(100),
    color: color.default("#ffed00"),
  }),
  z.object({
    kind: z.literal("splice"),
    thickness: pct.default(50),
    offset: pct.default(30),
    direction: z.number().min(-180).max(180).default(-45),
    color: color.default("#ffd60a"),
  }),
  z.object({ kind: z.literal("hollow"), thickness: pct.default(50) }),
  z.object({ kind: z.literal("neon"), intensity: pct.default(50) }),
  z.object({ kind: z.literal("glitch"), offset: pct.default(30), palette: z.enum(["cyan-magenta", "blue-red"]).default("cyan-magenta") }),
]);

export const TextElementSchema = BaseElement.extend({
  type: z.literal("text"),
  html: z.string(),
  fontFamily: z.string().default("Inter, system-ui, sans-serif"),
  fontSize: z.number().min(1).default(48),
  fontWeight: z.number().min(100).max(900).default(400),
  italic: z.boolean().default(false),
  underline: z.boolean().default(false),
  strike: z.boolean().default(false),
  uppercase: z.boolean().default(false),
  color: color.default("#111827"),
  align: z.enum(["left", "center", "right", "justify"]).default("left"),
  lineHeight: z.number().min(0.5).max(4).default(1.3),
  /** px, positive or negative. */
  letterSpacing: z.number().default(0),
  listType: z.enum(["none", "bullet", "number"]).default("none"),
  effect: TextEffectSchema.default({ kind: "none" }),
  /** -100..100; 0 = straight text. Stacks with `effect`. */
  curve: z.number().min(-100).max(100).default(0),
});

// ---------------------------------------------------------------- shapes

export const ShapeKind = z.enum([
  "rect",
  "ellipse",
  "line",
  "arrow",
  "triangle",
  "diamond",
  "polygon",
  "star",
  "speechBubble",
  "divider",
]);

export const GradientSchema = z.object({
  type: z.enum(["linear", "radial"]),
  /** Degrees, 0 = left to right, 90 = top to bottom (linear only). */
  angle: z.number().default(90),
  stops: z
    .array(z.object({ offset: z.number().min(0).max(1), color }))
    .min(2)
    .max(8),
});

export const LineCap = z.enum(["none", "arrow", "circle", "square", "diamond"]);

export const ShapeElementSchema = BaseElement.extend({
  type: z.literal("shape"),
  shape: ShapeKind,
  fill: color.default("#6366f1"),
  /** When set, replaces the solid fill. */
  gradient: GradientSchema.optional(),
  stroke: color.default("transparent"),
  strokeWidth: z.number().min(0).default(0),
  strokeDash: z.enum(["solid", "dashed", "dotted"]).default("solid"),
  cornerRadius: z.number().min(0).default(0),
  /** polygon */
  sides: z.number().int().min(3).max(12).default(6),
  /** star */
  points: z.number().int().min(3).max(24).default(5),
  innerRatio: z.number().min(0.1).max(0.95).default(0.5),
  /** line */
  startCap: LineCap.default("none"),
  endCap: LineCap.default("none"),
});

// ---------------------------------------------------------------- images

/**
 * Non-destructive colour adjustments (parity spec §2.2). Rendered as one CSS
 * `filter` string (lib/imageFilters.ts) that is also valid for canvas export.
 */
export const ImageAdjustSchema = z.object({
  brightness: z.number().min(-100).max(100).default(0),
  contrast: z.number().min(-100).max(100).default(0),
  saturation: z.number().min(-100).max(100).default(0),
  hue: z.number().min(-180).max(180).default(0),
  blur: z.number().min(0).max(100).default(0),
  grayscale: z.number().min(0).max(100).default(0),
  sepia: z.number().min(0).max(100).default(0),
});

/** Visible window of the source image, normalized to 0..1 (default: whole image). */
export const CropSchema = z.object({
  x: z.number().min(0).max(1).default(0),
  y: z.number().min(0).max(1).default(0),
  width: z.number().min(0.001).max(1).default(1),
  height: z.number().min(0.001).max(1).default(1),
});

export const BorderStyle = z.enum(["solid", "long-dash", "short-dash", "dots"]);

export const ImageElementSchema = BaseElement.extend({
  type: z.literal("image"),
  src: z.string().min(1),
  fit: z.enum(["cover", "contain", "fill"]).default("cover"),
  cornerRadius: z.number().min(0).default(0),
  // Batch 3 (all defaulted)
  naturalWidth: z.number().min(1).optional(),
  naturalHeight: z.number().min(1).optional(),
  flipX: z.boolean().default(false),
  flipY: z.boolean().default(false),
  crop: CropSchema.default({ x: 0, y: 0, width: 1, height: 1 }),
  adjust: ImageAdjustSchema.default({ brightness: 0, contrast: 0, saturation: 0, hue: 0, blur: 0, grayscale: 0, sepia: 0 }),
  /** Preset id last applied ("none" when adjusted by hand or reset). */
  filter: z.string().max(32).default("none"),
  borderWidth: z.number().min(0).max(1000).default(0),
  borderColor: color.default("#111827"),
  borderStyle: BorderStyle.default("solid"),
});

// ---------------------------------------------------------------- frames

export const FrameMask = z.enum(["circle", "rounded", "arch", "hexagon", "star", "polaroid", "laptop", "phone"]);

/** An image placed inside a frame's mask: cover-fitted, then zoomed and panned. */
export const ImageFillSchema = z.object({
  src: z.string().min(1),
  naturalWidth: z.number().min(1),
  naturalHeight: z.number().min(1),
  /** 1 = cover the hole exactly. */
  scale: z.number().min(1).max(5).default(1),
  /** Focal point of the overflow, 0..1 (0.5 = centred). */
  focusX: z.number().min(0).max(1).default(0.5),
  focusY: z.number().min(0).max(1).default(0.5),
  flipX: z.boolean().default(false),
  flipY: z.boolean().default(false),
  adjust: ImageAdjustSchema.default({ brightness: 0, contrast: 0, saturation: 0, hue: 0, blur: 0, grayscale: 0, sepia: 0 }),
  filter: z.string().max(32).default("none"),
});

export const FrameElementSchema = BaseElement.extend({
  type: z.literal("frame"),
  mask: FrameMask,
  /** Empty frames show a placeholder until an image is dropped in. */
  image: ImageFillSchema.optional(),
  /** Placeholder tint for empty frames. */
  placeholder: color.default("#d4d4d8"),
  /** Device body / polaroid paper colour. */
  chrome: color.default("#111827"),
});

/** Inline SVG graphic (icons, vector logos). `markup` is DOMPurify-sanitized. */
export const SvgElementSchema = BaseElement.extend({
  type: z.literal("svg"),
  markup: z.string().min(1).max(500_000),
  /** Tint applied as `color` (icons draw with currentColor). */
  color: color.default("#111827"),
  /** Overrides the root stroke width when > 0 (line icons). */
  strokeWidth: z.number().min(0).max(16).default(0),
  recolor: z.boolean().default(true),
});

/**
 * Freehand stroke. `points` are flattened x,y pairs in the element's local
 * space at creation (`baseWidth` x `baseHeight`); resizing scales the view box.
 */
export const PathElementSchema = BaseElement.extend({
  type: z.literal("path"),
  points: z.array(z.number()).min(4).max(40_000),
  baseWidth: z.number().min(1),
  baseHeight: z.number().min(1),
  brush: z.enum(["pen", "marker", "highlighter"]).default("pen"),
  stroke: color.default("#0571d3"),
  strokeWidth: z.number().min(0.5).max(400).default(4),
  strokeOpacity: z.number().min(0).max(1).default(1),
});

// ---------------------------------------------------------------- tables (batch 4B §1)

export const TableBorderStyle = z.enum(["none", "solid", "long-dash", "short-dash", "dots"]);
export const TableEdgeSchema = z.object({
  /** Border weight 0..10 (design px). */
  width: z.number().min(0).max(10).default(2),
  color: color.default("#111827"),
  style: TableBorderStyle.default("solid"),
});
const EDGE = { width: 2, color: "#111827", style: "solid" } as const;
export const TableBordersSchema = z.object({
  top: TableEdgeSchema.default({ ...EDGE }),
  bottom: TableEdgeSchema.default({ ...EDGE }),
  left: TableEdgeSchema.default({ ...EDGE }),
  right: TableEdgeSchema.default({ ...EDGE }),
  innerH: TableEdgeSchema.default({ ...EDGE }),
  innerV: TableEdgeSchema.default({ ...EDGE }),
});
/** One cell: plain text (rendered as text nodes, never HTML) plus optional overrides. */
export const TableCellSchema = z.object({
  text: z.string().max(5000).default(""),
  fill: color.default("transparent"),
  color: color.optional(),
  bold: z.boolean().optional(),
  italic: z.boolean().optional(),
  align: z.enum(["left", "center", "right"]).optional(),
});
export const TableMergeSchema = z.object({
  r: z.number().int().min(0),
  c: z.number().int().min(0),
  rs: z.number().int().min(1),
  cs: z.number().int().min(1),
});
export const TABLE_MAX_ROWS = 30;
export const TABLE_MAX_COLS = 20;
export const TableElementSchema = BaseElement.extend({
  type: z.literal("table"),
  /** rows × cols; every row has the same length. */
  cells: z.array(z.array(TableCellSchema).min(1).max(TABLE_MAX_COLS)).min(1).max(TABLE_MAX_ROWS),
  /** Fractions of the element width / height (each sums to 1). */
  colWidths: z.array(z.number().positive()).min(1).max(TABLE_MAX_COLS),
  rowHeights: z.array(z.number().positive()).min(1).max(TABLE_MAX_ROWS),
  merges: z.array(TableMergeSchema).max(600).default([]),
  borders: TableBordersSchema.default({ top: { ...EDGE }, bottom: { ...EDGE }, left: { ...EDGE }, right: { ...EDGE }, innerH: { ...EDGE }, innerV: { ...EDGE } }),
  /** Cell padding in px (Spacing). */
  padding: z.number().min(0).max(40).default(10),
  fontFamily: z.string().default("Inter, system-ui, sans-serif"),
  fontSize: z.number().min(4).max(400).default(18),
  color: color.default("#111827"),
  align: z.enum(["left", "center", "right"]).default("left"),
  valign: z.enum(["top", "middle", "bottom"]).default("middle"),
});

// ---------------------------------------------------------------- photo grids (batch 4B §2)

export const GridRectSchema = z.object({
  x: z.number().min(0).max(1),
  y: z.number().min(0).max(1),
  w: z.number().min(0.001).max(1),
  h: z.number().min(0.001).max(1),
});
export const GridElementSchema = BaseElement.extend({
  type: z.literal("grid"),
  layout: z.string().max(40).default("custom"),
  /** Slot rectangles normalized to the element box. */
  cells: z.array(GridRectSchema).min(1).max(12),
  /** One entry per cell; null = empty slot. */
  slots: z.array(ImageFillSchema.nullable()).max(12).default([]),
  /** Spacing between slots in px (outer edge stays flush). */
  gap: z.number().min(0).max(100).default(8),
  cornerRadius: z.number().min(0).max(100).default(0),
  /** Empty-slot fill. */
  slotColor: color.default("#e4e4e7"),
});

// ---------------------------------------------------------------- charts (batch 4B §3)

/**
 * Chart types. Batch 4B shipped the first seven; the rest are additive
 * (Canva-style categories). Variants such as pill bars, smooth or dashed
 * lines and exploded pies are style fields, not types.
 */
export const ChartType = z.enum([
  "bar",
  "bar-horizontal",
  "bar-stacked",
  "line",
  "area",
  "pie",
  "donut",
  "bar-horizontal-stacked",
  "area-stacked",
  "semi-donut",
  "scatter",
  "bubble",
  "treemap",
  "packed-circles",
  "progress-ring",
  "radial-progress",
  "progress-bar",
  "histogram",
  "funnel",
  "radar",
]);
export const ChartSeriesSchema = z.object({
  name: z.string().max(120).default("Series"),
  color: color.default("#4a7ff7"),
});
export const ChartRowSchema = z.object({
  label: z.string().max(120).default(""),
  values: z.array(z.number().finite().nullable()).max(8),
  /** Slice colour for pie / donut (falls back to the palette). */
  color: color.optional(),
});
export const ChartDataSchema = z.object({
  labelHeader: z.string().max(120).default("Label"),
  series: z.array(ChartSeriesSchema).min(1).max(8),
  rows: z.array(ChartRowSchema).max(50),
});
export const ChartElementSchema = BaseElement.extend({
  type: z.literal("chart"),
  chartType: ChartType.default("bar"),
  data: ChartDataSchema,
  title: z.string().max(200).default(""),
  legend: z.boolean().default(false),
  dataLabels: z.boolean().default(false),
  gridlines: z.boolean().default(true),
  xLabels: z.boolean().default(true),
  yLabels: z.boolean().default(true),
  /** Bar corner rounding 0..100 (% of half the bar thickness). */
  rounded: z.number().min(0).max(100).default(0),
  /** Gap between bars, % of the band. */
  spacing: z.number().min(0).max(90).default(20),
  donutHole: z.number().min(30).max(90).default(60),
  smooth: z.boolean().default(false),
  /** Line / radar stroke pattern. */
  lineStyle: z.enum(["solid", "dashed", "dotted"]).default("solid"),
  /** Point markers on lines, areas and radar. */
  markers: z.boolean().default(true),
  /** Points (markers, scatter, bubbles): filled or outlined. */
  pointStyle: z.enum(["filled", "outlined"]).default("filled"),
  /** Last applied colour theme (informational; colours live in the data). */
  palette: z.string().max(40).default("classic"),
  /** Mark fill: flat colour, vertical gradient, or a light tint with a solid outline. */
  fillStyle: z.enum(["solid", "gradient", "tint"]).default("solid"),
  /** Pie / donut slice separation in px (exploded / segmented pies). */
  explode: z.number().min(0).max(40).default(0),
  /** Full-scale value for progress charts. */
  progressMax: z.number().positive().max(1e12).default(100),
  fontFamily: z.string().default("Inter, system-ui, sans-serif"),
  fontSize: z.number().min(6).max(120).default(16),
  textColor: color.default("#374151"),
  background: color.default("transparent"),
});

export const ElementSchema = z.discriminatedUnion("type", [
  TextElementSchema,
  ShapeElementSchema,
  ImageElementSchema,
  SvgElementSchema,
  PathElementSchema,
  FrameElementSchema,
  TableElementSchema,
  GridElementSchema,
  ChartElementSchema,
]);

/** Ruler guide (batch 4A §1): a page-space line; axis "x" is vertical, "y" horizontal. */
export const RulerGuideSchema = z.object({
  id,
  axis: z.enum(["x", "y"]),
  pos: z.number(),
});

/** Plain-text comment body; rendered as text, never as HTML. */
const commentBody = z.string().min(1).max(5000);

export const CommentReplySchema = z.object({
  id,
  author: z.string().max(120).default("You"),
  body: commentBody,
  createdAt: z.string(),
});

/** Comment thread (batch 4A §6), optionally anchored to an element on the same page. */
export const CommentThreadSchema = z.object({
  id,
  elementId: z.string().optional(),
  author: z.string().max(120).default("You"),
  body: commentBody,
  createdAt: z.string(),
  resolved: z.boolean().default(false),
  replies: z.array(CommentReplySchema).default([]),
});

/** Page animation styles (batch 4C §2): featured presets, or one general kind for every element. */
export const PAGE_ANIMATION_PRESETS = ["simple", "sleek", "fun", "party", "corporate", "chill"] as const;
export const PageAnimationStyle = z.enum([...PAGE_ANIMATION_PRESETS, "rise", "pan", "fade", "pop", "wipe", "blur", "breathe", "baseline", "drift", "tumble"]);
export const PageAnimationSchema = z.object({
  style: PageAnimationStyle,
  trigger: AnimationTrigger.default("both"),
});

/** Transition played when leaving this page for the next one (batch 4C §3). */
export const TransitionKind = z.enum(["none", "dissolve", "slide", "circle-wipe", "color-wipe", "line-wipe", "flow", "stack"]);
export const TRANSITION_MIN = 0.2;
export const TRANSITION_MAX = 1.5;
export const PageTransitionSchema = z.object({
  kind: TransitionKind.default("none"),
  /** Seconds. */
  duration: z.number().min(TRANSITION_MIN).max(TRANSITION_MAX).default(0.5),
  direction: MotionDirection.default("left"),
  /** Colour Wipe band. */
  color: color.default("#7c3aed"),
});

export const PageSchema = z.object({
  id,
  title: z.string().default(""),
  background: color.default("#ffffff"),
  notes: z.string().default(""),
  elements: z.array(ElementSchema),
  // Batch 4A (defaulted)
  guides: z.array(RulerGuideSchema).max(500).default([]),
  comments: z.array(CommentThreadSchema).max(2000).default([]),
  // Batch 4C (optional: missing = none)
  animation: PageAnimationSchema.optional(),
  transition: PageTransitionSchema.optional(),
});

export const DocumentSchema = z.object({
  schemaVersion: z.literal(SCHEMA_VERSION),
  id,
  title: z.string(),
  size: z.object({
    width: z.number().min(16).max(10000),
    height: z.number().min(16).max(10000),
  }),
  pages: z.array(PageSchema).min(1),
  createdAt: z.string(),
  updatedAt: z.string(),
});

export type TextEffect = z.infer<typeof TextEffectSchema>;
export type TextEffectKind = TextEffect["kind"];
export type Gradient = z.infer<typeof GradientSchema>;
export type TextElement = z.infer<typeof TextElementSchema>;
export type ShapeElement = z.infer<typeof ShapeElementSchema>;
export type ImageElement = z.infer<typeof ImageElementSchema>;
export type SvgElement = z.infer<typeof SvgElementSchema>;
export type PathElement = z.infer<typeof PathElementSchema>;
export type FrameElement = z.infer<typeof FrameElementSchema>;
export type TableElement = z.infer<typeof TableElementSchema>;
export type TableCell = z.infer<typeof TableCellSchema>;
export type TableEdge = z.infer<typeof TableEdgeSchema>;
export type TableBorders = z.infer<typeof TableBordersSchema>;
export type TableMerge = z.infer<typeof TableMergeSchema>;
export type GridElement = z.infer<typeof GridElementSchema>;
export type GridRect = z.infer<typeof GridRectSchema>;
export type ChartElement = z.infer<typeof ChartElementSchema>;
export type ChartTypeName = z.infer<typeof ChartType>;
export type ChartData = z.infer<typeof ChartDataSchema>;
export type FrameMaskKind = z.infer<typeof FrameMask>;
export type ImageFill = z.infer<typeof ImageFillSchema>;
export type ImageAdjust = z.infer<typeof ImageAdjustSchema>;
export type Crop = z.infer<typeof CropSchema>;
export type EditorElement = z.infer<typeof ElementSchema>;
export type ElementShadow = z.infer<typeof ElementShadowSchema>;
export type ShadowKindName = z.infer<typeof ShadowKind>;
export type RulerGuide = z.infer<typeof RulerGuideSchema>;
export type CommentThread = z.infer<typeof CommentThreadSchema>;
export type CommentReply = z.infer<typeof CommentReplySchema>;
export type ElementType = EditorElement["type"];
export type ElementAnimation = z.infer<typeof ElementAnimationSchema>;
export type AnimationKindName = z.infer<typeof AnimationKind>;
export type AnimationTriggerName = z.infer<typeof AnimationTrigger>;
export type MotionDirectionName = z.infer<typeof MotionDirection>;
export type PageAnimation = z.infer<typeof PageAnimationSchema>;
export type PageAnimationStyleName = z.infer<typeof PageAnimationStyle>;
export type PageTransition = z.infer<typeof PageTransitionSchema>;
export type TransitionKindName = z.infer<typeof TransitionKind>;
export type Page = z.infer<typeof PageSchema>;
export type EditorDocument = z.infer<typeof DocumentSchema>;

/** Fill a partially specified effect with its defaults. */
export function makeEffect(kind: TextEffectKind, partial: Record<string, unknown> = {}): TextEffect {
  return TextEffectSchema.parse({ ...partial, kind });
}
