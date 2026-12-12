import * as z from "zod";

/**
 * Document schema v1: Document -> Pages[] -> Elements[].
 * All geometry is in logical page units (top-left origin). Rotation is in
 * degrees about the element centre. Array order of `elements` is z-order
 * (index 0 is the bottom layer).
 *
 * Batch 2 and Batch 3 added fields and element types without bumping the
 * version: every new field is optional with a default, so documents written
 * by M1 still parse and gain the defaults on load.
 */

export const SCHEMA_VERSION = 1 as const;

const id = z.string().min(1);
const color = z.string().max(64);
const pct = z.number().min(0).max(100);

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

export const ElementSchema = z.discriminatedUnion("type", [
  TextElementSchema,
  ShapeElementSchema,
  ImageElementSchema,
  SvgElementSchema,
  PathElementSchema,
  FrameElementSchema,
]);

export const PageSchema = z.object({
  id,
  title: z.string().default(""),
  background: color.default("#ffffff"),
  notes: z.string().default(""),
  elements: z.array(ElementSchema),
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
export type FrameMaskKind = z.infer<typeof FrameMask>;
export type ImageFill = z.infer<typeof ImageFillSchema>;
export type ImageAdjust = z.infer<typeof ImageAdjustSchema>;
export type Crop = z.infer<typeof CropSchema>;
export type EditorElement = z.infer<typeof ElementSchema>;
export type ElementType = EditorElement["type"];
export type Page = z.infer<typeof PageSchema>;
export type EditorDocument = z.infer<typeof DocumentSchema>;

/** Fill a partially specified effect with its defaults. */
export function makeEffect(kind: TextEffectKind, partial: Record<string, unknown> = {}): TextEffect {
  return TextEffectSchema.parse({ ...partial, kind });
}
