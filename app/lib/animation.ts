import {
  ElementAnimationSchema,
  PAGE_ANIMATION_PRESETS,
  PageTransitionSchema,
  type AnimationKindName,
  type AnimationTriggerName,
  type EditorElement,
  type ElementAnimation,
  type MotionDirectionName,
  type Page,
  type PageAnimationStyleName,
  type PageTransition,
  type TransitionKindName,
} from "./schema";

/**
 * Batch 4C (parity spec specs/parity/batch4c-animations-transitions.md):
 * animation catalogues, page presets, the playback timeline and the
 * keyframes for element animations and page transitions. Everything here is
 * pure data; components/editor/animationPlayer.ts feeds it to the Web
 * Animations API. Keyframes always END on the element's resting style
 * (its own rotation and opacity), so a finished or cancelled animation leaves
 * nothing behind and static renders never need to know about animations.
 */

// ---------------------------------------------------------------- catalogue

export interface AnimationInfo {
  kind: Exclude<AnimationKindName, "none">;
  label: string;
  group: "text" | "general";
  directions: MotionDirectionName[];
  /** Duration multiplier relative to the speed setting. */
  pace: number;
  /** Direction used when the kind is first applied. */
  defaultDir?: MotionDirectionName;
}

const ALL_DIRS: MotionDirectionName[] = ["up", "down", "left", "right"];

export const ANIMATIONS: AnimationInfo[] = [
  { kind: "typewriter", label: "Typewriter", group: "text", directions: [], pace: 1.6 },
  { kind: "ascend", label: "Ascend", group: "text", directions: [], pace: 1.1 },
  { kind: "rise", label: "Rise", group: "general", directions: ["up", "down"], pace: 1 },
  { kind: "pan", label: "Pan", group: "general", directions: ["left", "right"], pace: 1, defaultDir: "right" },
  { kind: "fade", label: "Fade", group: "general", directions: [], pace: 1 },
  { kind: "pop", label: "Pop", group: "general", directions: [], pace: 0.9 },
  { kind: "wipe", label: "Wipe", group: "general", directions: ALL_DIRS, pace: 1, defaultDir: "right" },
  { kind: "blur", label: "Blur", group: "general", directions: [], pace: 1 },
  { kind: "breathe", label: "Breathe", group: "general", directions: [], pace: 1.3 },
  { kind: "baseline", label: "Baseline", group: "general", directions: ["up", "down"], pace: 1 },
  { kind: "drift", label: "Drift", group: "general", directions: ALL_DIRS, pace: 1.5, defaultDir: "right" },
  { kind: "tumble", label: "Tumble", group: "general", directions: [], pace: 1.1 },
];

export const animationInfo = (kind: AnimationKindName) => ANIMATIONS.find((a) => a.kind === kind);

/** Default direction when a kind is first applied. */
export function defaultDirection(kind: AnimationKindName): MotionDirectionName {
  const info = animationInfo(kind);
  return info?.defaultDir ?? info?.directions[0] ?? "up";
}

export const SPEED_PRESETS = [
  { id: "slow", label: "Slow", value: 1.2 },
  { id: "medium", label: "Medium", value: 0.8 },
  { id: "fast", label: "Fast", value: 0.45 },
] as const;

export const TRIGGERS: { id: AnimationTriggerName; label: string }[] = [
  { id: "both", label: "Both" },
  { id: "enter", label: "On enter" },
  { id: "exit", label: "On exit" },
];

export const DIRECTION_LABELS: Record<MotionDirectionName, string> = { up: "Up", down: "Down", left: "Left", right: "Right" };

/** A complete element animation with defaults filled in. */
export function makeAnimation(kind: Exclude<AnimationKindName, "none">, partial: Partial<ElementAnimation> = {}): ElementAnimation {
  return ElementAnimationSchema.parse({ direction: defaultDirection(kind), ...partial, kind });
}

/** True when an element has an animation that plays in this phase. */
export function playsIn(anim: ElementAnimation | undefined, phase: "enter" | "exit"): anim is ElementAnimation {
  return !!anim && anim.kind !== "none" && (anim.trigger === "both" || anim.trigger === phase);
}

export const isAnimated = (el: EditorElement) => !!el.animation && el.animation.kind !== "none";

// ---------------------------------------------------------------- page presets

export interface PagePresetInfo {
  id: PageAnimationStyleName;
  label: string;
  speed: number;
  /** Element animation for the n-th element (layer order) on the page. */
  pick: (el: EditorElement, n: number) => { kind: Exclude<AnimationKindName, "none">; direction?: MotionDirectionName };
}

const PARTY = ["pop", "tumble", "drift", "breathe"] as const;

export const PAGE_PRESETS: PagePresetInfo[] = [
  { id: "simple", label: "Simple", speed: 0.7, pick: (el) => ({ kind: el.type === "text" ? "rise" : "fade" }) },
  { id: "sleek", label: "Sleek", speed: 0.8, pick: (el) => (el.type === "text" ? { kind: "baseline" } : { kind: "pan", direction: "right" }) },
  { id: "fun", label: "Fun", speed: 0.6, pick: (el) => ({ kind: el.type === "text" ? "pop" : "tumble" }) },
  { id: "party", label: "Party", speed: 0.6, pick: (_el, n) => ({ kind: PARTY[n % PARTY.length], direction: "up" }) },
  { id: "corporate", label: "Corporate", speed: 0.7, pick: (el) => (el.type === "text" ? { kind: "wipe", direction: "right" } : { kind: "rise" }) },
  { id: "chill", label: "Chill", speed: 1.2, pick: (el) => (el.type === "text" ? { kind: "fade" } : { kind: "drift", direction: "right" }) },
];

/** General kinds offered at page level (text-only kinds are element-level only). */
export const PAGE_GENERAL_KINDS = ANIMATIONS.filter((a) => a.group === "general").map((a) => a.kind as Exclude<PageAnimationStyleName, (typeof PAGE_ANIMATION_PRESETS)[number]>);

export function pageStyleLabel(style: PageAnimationStyleName): string {
  return PAGE_PRESETS.find((p) => p.id === style)?.label ?? animationInfo(style as AnimationKindName)?.label ?? style;
}

/** Element animations for a page style: one per element, ordered by layer (bottom first). */
export function pageStyleAnimations(page: Page, style: PageAnimationStyleName, trigger: AnimationTriggerName): Map<string, ElementAnimation> {
  const preset = PAGE_PRESETS.find((p) => p.id === style);
  const out = new Map<string, ElementAnimation>();
  page.elements.forEach((el, n) => {
    const order = Math.min(99, n);
    if (preset) {
      const { kind, direction } = preset.pick(el, n);
      out.set(el.id, makeAnimation(kind, { trigger, speed: preset.speed, order, ...(direction ? { direction } : {}) }));
    } else {
      out.set(el.id, makeAnimation(style as Exclude<AnimationKindName, "none">, { trigger, order }));
    }
  });
  return out;
}

/** Apply a page style (or null = remove all animations) to a page. Pure. */
export function withPageStyle(page: Page, style: PageAnimationStyleName | null, trigger: AnimationTriggerName = "both"): Page {
  if (!style) {
    const { animation: _a, ...rest } = page;
    void _a;
    return { ...rest, elements: page.elements.map(stripAnimation) };
  }
  const anims = pageStyleAnimations(page, style, trigger);
  return { ...page, animation: { style, trigger }, elements: page.elements.map((e) => ({ ...e, animation: anims.get(e.id) }) as EditorElement) };
}

export function stripAnimation<T extends EditorElement>(el: T): T {
  if (!("animation" in el)) return el;
  const { animation: _a, ...rest } = el;
  void _a;
  return rest as T;
}

// ---------------------------------------------------------------- timeline

export const ENTER_STAGGER = 0.12;
export const EXIT_STAGGER = 0.06;

export interface TimelineItem {
  el: EditorElement;
  anim: ElementAnimation;
  /** Seconds from the start of the phase. */
  start: number;
  /** Seconds. */
  duration: number;
}

export const animationDuration = (anim: ElementAnimation) => anim.speed * (animationInfo(anim.kind)?.pace ?? 1);

/**
 * The elements that animate in a phase, in play order (ascending `order`,
 * then layer order), each starting one stagger step after the previous one.
 * Enter adds each element's delay; exits ignore delays.
 */
export function buildTimeline(page: Page, phase: "enter" | "exit"): TimelineItem[] {
  const items = page.elements
    .map((el, layer) => ({ el, layer, anim: el.animation }))
    .filter((x): x is { el: EditorElement; layer: number; anim: ElementAnimation } => playsIn(x.anim, phase))
    .sort((a, b) => a.anim.order - b.anim.order || a.layer - b.layer);
  const stagger = phase === "enter" ? ENTER_STAGGER : EXIT_STAGGER;
  return items.map(({ el, anim }, rank) => ({
    el,
    anim,
    start: rank * stagger + (phase === "enter" ? anim.delay : 0),
    duration: animationDuration(anim),
  }));
}

/** Seconds until the last item of a timeline has finished. */
export const timelineLength = (items: TimelineItem[]) => items.reduce((m, i) => Math.max(m, i.start + i.duration), 0);

// ---------------------------------------------------------------- element keyframes

export interface MotionFrame {
  offset?: number;
  opacity: number;
  transform: string;
  clipPath?: string;
  filter?: string;
}

interface Pose {
  x: number;
  y: number;
  scale: number;
  spin: number;
  opacity: number;
  clip?: [number, number, number, number];
  blur?: number;
  /** Keyframe offset for an intermediate pose (overshoot). */
  offset?: number;
}

const REST: Pose = { x: 0, y: 0, scale: 1, spin: 0, opacity: 1 };

const vec = (d: MotionDirectionName): [number, number] => (d === "up" ? [0, -1] : d === "down" ? [0, 1] : d === "left" ? [-1, 0] : [1, 0]);

/** Clip that hides everything, opening toward `d` (inset top right bottom left, in %). */
function closedClip(d: MotionDirectionName): [number, number, number, number] {
  if (d === "right") return [0, 100, 0, 0];
  if (d === "left") return [0, 0, 0, 100];
  if (d === "down") return [0, 0, 100, 0];
  return [100, 0, 0, 0];
}

/** Hidden pose an element enters from (the entrance runs from this pose to REST). */
function startPose(kind: AnimationKindName, dir: MotionDirectionName, w: number, h: number): Pose[] {
  const travel = Math.max(24, Math.min(140, h * 0.4));
  const [vx, vy] = vec(dir);
  switch (kind) {
    case "rise":
      // Moves in `dir`: starts on the opposite side.
      return [{ ...REST, y: -vy * travel || travel, opacity: 0 }];
    case "pan": {
      const t = Math.max(40, Math.min(220, w * 0.35));
      return [{ ...REST, x: -vx * t, opacity: 0 }];
    }
    case "fade":
      return [{ ...REST, opacity: 0 }];
    case "pop":
      return [{ ...REST, scale: 0.6, opacity: 0 }, { ...REST, scale: 1.08, opacity: 1, offset: 0.7 }];
    case "wipe":
      return [{ ...REST, clip: closedClip(dir) }];
    case "blur":
      return [{ ...REST, opacity: 0, blur: 14 }];
    case "breathe":
      return [{ ...REST, scale: 0.82, opacity: 0 }, { ...REST, scale: 1.04, offset: 0.75 }];
    case "baseline": {
      // Slides out from behind its own bottom (or top) edge.
      const down = dir !== "down";
      const off = h * 0.7;
      return [{ ...REST, y: down ? off : -off, clip: down ? [0, 0, (off / h) * 100, 0] : [(off / h) * 100, 0, 0, 0], opacity: 0.2 }];
    }
    case "drift":
      return [{ ...REST, x: -vx * travel * 0.6, y: -vy * travel * 0.6, opacity: 0 }];
    case "tumble":
      return [{ ...REST, spin: -90, scale: 0.4, opacity: 0 }];
    case "typewriter":
      return [{ ...REST, clip: [0, 100, 0, 0] }];
    case "ascend":
      return [{ ...REST, y: travel * 0.8, opacity: 0, blur: 4 }];
    default:
      return [REST];
  }
}

const r2 = (n: number) => Math.round(n * 100) / 100;

function frameOf(p: Pose, base: { rotation: number; opacity: number }, withClip: boolean, withBlur: boolean): MotionFrame {
  const f: MotionFrame = {
    opacity: r2(p.opacity * base.opacity),
    transform: `rotate(${r2(base.rotation + p.spin)}deg) translate(${r2(p.x)}px, ${r2(p.y)}px) scale(${r2(p.scale)})`,
  };
  if (withClip) {
    const c = p.clip ?? [0, 0, 0, 0];
    f.clipPath = `inset(${r2(c[0])}% ${r2(c[1])}% ${r2(c[2])}% ${r2(c[3])}%)`;
  }
  if (withBlur) f.filter = `blur(${r2(p.blur ?? 0)}px)`;
  return f;
}

/** The element's resting style, expressed in the same function list as its keyframes. */
export function restFrame(el: Pick<EditorElement, "rotation" | "opacity">): MotionFrame {
  return frameOf(REST, { rotation: el.rotation ?? 0, opacity: el.opacity ?? 1 }, false, false);
}

export interface ElementMotion {
  frames: MotionFrame[];
  /** Milliseconds. */
  duration: number;
  easing: string;
}

/**
 * Keyframes for one element. Enter runs hidden → rest; exit runs rest →
 * hidden (retracing the entrance, or continuing in the same direction with
 * `reverseExit`). The last enter frame / first exit frame equals the
 * element's resting style.
 */
export function elementMotion(el: Pick<EditorElement, "type" | "width" | "height" | "rotation" | "opacity"> & { html?: string }, anim: ElementAnimation, phase: "enter" | "exit"): ElementMotion {
  const base = { rotation: el.rotation ?? 0, opacity: el.opacity ?? 1 };
  const exitDir: MotionDirectionName =
    phase === "exit" && anim.reverseExit ? ({ up: "down", down: "up", left: "right", right: "left" } as const)[anim.direction] : anim.direction;
  const poses = startPose(anim.kind, phase === "exit" ? exitDir : anim.direction, el.width, el.height);
  const withClip = poses.some((p) => p.clip);
  const withBlur = poses.some((p) => p.blur !== undefined);
  let frames: MotionFrame[] = poses.map((p) => ({ ...frameOf(p, base, withClip, withBlur), ...(p.offset !== undefined ? { offset: p.offset } : {}) }));
  frames.push(frameOf(REST, base, withClip, withBlur));
  if (frames[0].offset === undefined) frames[0] = { ...frames[0], offset: 0 };
  frames[frames.length - 1] = { ...frames[frames.length - 1], offset: 1 };
  if (phase === "exit") frames = frames.reverse().map((f) => ({ ...f, offset: f.offset === undefined ? undefined : r2(1 - f.offset) }));

  let easing = phase === "enter" ? "cubic-bezier(0.22, 1, 0.36, 1)" : "cubic-bezier(0.64, 0, 0.78, 0)";
  if (anim.kind === "typewriter") {
    const chars = Math.max(4, Math.min(60, (el.html ? el.html.replace(/<[^>]*>/g, "").length : 12) || 12));
    easing = `steps(${chars}, end)`;
  } else if (anim.kind === "fade" || anim.kind === "breathe") easing = "ease-in-out";
  const pace = phase === "exit" ? 0.8 : 1;
  return { frames, duration: Math.round(animationDuration(anim) * 1000 * pace), easing };
}

// ---------------------------------------------------------------- transitions

export interface TransitionInfo {
  kind: TransitionKindName;
  label: string;
  directional: boolean;
  colour: boolean;
}

export const TRANSITIONS: TransitionInfo[] = [
  { kind: "none", label: "None", directional: false, colour: false },
  { kind: "dissolve", label: "Dissolve", directional: false, colour: false },
  { kind: "slide", label: "Slide", directional: true, colour: false },
  { kind: "circle-wipe", label: "Circle Wipe", directional: false, colour: false },
  { kind: "color-wipe", label: "Colour Wipe", directional: true, colour: true },
  { kind: "line-wipe", label: "Line Wipe", directional: true, colour: false },
  { kind: "flow", label: "Flow", directional: false, colour: false },
  { kind: "stack", label: "Stack", directional: true, colour: false },
];

export const transitionInfo = (kind: TransitionKindName) => TRANSITIONS.find((t) => t.kind === kind)!;

export function makeTransition(kind: TransitionKindName, partial: Partial<PageTransition> = {}): PageTransition {
  return PageTransitionSchema.parse({ ...partial, kind });
}

/** The transition between page i and i+1 lives on page i. */
export function transitionAfter(pages: Page[], index: number): PageTransition | null {
  const t = pages[index]?.transition;
  return index < pages.length - 1 && t && t.kind !== "none" ? t : null;
}

/** Which transition (if any) plays when moving from page `from` to page `to`. */
export function transitionBetween(pages: Page[], from: number, to: number): { transition: PageTransition; reverse: boolean } | null {
  if (to === from + 1) {
    const t = transitionAfter(pages, from);
    return t ? { transition: t, reverse: false } : null;
  }
  if (to === from - 1) {
    const t = transitionAfter(pages, to);
    return t ? { transition: t, reverse: true } : null;
  }
  return null;
}

type Frames = Keyframe[];
export interface TransitionMotion {
  incoming: Frames;
  outgoing: Frames | null;
  /** Colour band frames (Colour Wipe only). */
  band: Frames | null;
  duration: number;
  easing: string;
}

const opposite = (d: MotionDirectionName): MotionDirectionName => ({ up: "down", down: "up", left: "right", right: "left" } as const)[d];

/** Translate that puts a layer one slide away on the side it comes from when moving toward `d`. */
function offscreen(d: MotionDirectionName, sign = 1): string {
  const [vx, vy] = vec(d);
  return `translate(${-vx * 100 * sign}%, ${-vy * 100 * sign}%)`;
}

/** Inset that hides a layer and reveals it moving toward `d`. */
function hiddenInset(d: MotionDirectionName): string {
  const [t, r, b, l] = closedClip(d);
  return `inset(${t}% ${r}% ${b}% ${l}%)`;
}

/**
 * Keyframes for the incoming and outgoing page layers. "left" means the
 * motion travels toward the left (the new page comes in from the right).
 * Going back through a transition reverses its direction.
 */
export function transitionMotion(t: PageTransition, reverse = false): TransitionMotion {
  const d = reverse ? opposite(t.direction) : t.direction;
  const duration = Math.round(t.duration * 1000);
  const easing = "cubic-bezier(0.65, 0, 0.35, 1)";
  const still: Frames = [{ transform: "none", opacity: 1 }, { transform: "none", opacity: 1 }];
  switch (t.kind) {
    case "dissolve":
      return { incoming: [{ opacity: 0 }, { opacity: 1 }], outgoing: null, band: null, duration, easing: "linear" };
    case "slide":
      return {
        incoming: [{ transform: offscreen(d) }, { transform: "translate(0%, 0%)" }],
        outgoing: [{ transform: "translate(0%, 0%)" }, { transform: offscreen(d, -1) }],
        band: null,
        duration,
        easing,
      };
    case "circle-wipe":
      return { incoming: [{ clipPath: "circle(0% at 50% 50%)" }, { clipPath: "circle(75% at 50% 50%)" }], outgoing: null, band: null, duration, easing };
    case "line-wipe":
      return { incoming: [{ clipPath: hiddenInset(d) }, { clipPath: "inset(0% 0% 0% 0%)" }], outgoing: null, band: null, duration, easing };
    case "color-wipe": {
      // Band sweeps in to cover the slide, the new page appears under it, then the band sweeps off.
      const leave = (() => {
        const [t0, r, b, l] = closedClip(opposite(d));
        return `inset(${t0}% ${r}% ${b}% ${l}%)`;
      })();
      return {
        incoming: [{ opacity: 0, offset: 0 }, { opacity: 0, offset: 0.5 }, { opacity: 1, offset: 0.5 }, { opacity: 1, offset: 1 }],
        outgoing: null,
        band: [
          { clipPath: hiddenInset(d), offset: 0 },
          { clipPath: "inset(0% 0% 0% 0%)", offset: 0.5 },
          { clipPath: leave, offset: 1 },
        ],
        duration,
        easing: "ease-in-out",
      };
    }
    case "flow":
      return {
        incoming: [{ opacity: 0, transform: "scale(1.08)" }, { opacity: 1, transform: "scale(1)" }],
        outgoing: [{ opacity: 1, transform: "scale(1)" }, { opacity: 0, transform: "scale(0.92)" }],
        band: null,
        duration,
        easing,
      };
    case "stack":
      return {
        incoming: [{ transform: offscreen(d) }, { transform: "translate(0%, 0%)" }],
        outgoing: [{ transform: "scale(1)", opacity: 1 }, { transform: "scale(0.9)", opacity: 0.5 }],
        band: null,
        duration,
        easing,
      };
    default:
      return { incoming: still, outgoing: null, band: null, duration: 0, easing: "linear" };
  }
}
