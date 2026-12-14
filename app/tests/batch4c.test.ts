import { beforeEach, describe, expect, it } from "vitest";
import { DocumentSchema, ElementAnimationSchema, PageSchema, PageTransitionSchema, type EditorElement, type Page } from "@/lib/schema";
import { parseDocument, serializeDocument } from "@/lib/io";
import { createShape, createText } from "@/lib/factory";
import { getActivePage, redo, undo, useEditor } from "@/store/editor";
import {
  ANIMATIONS,
  PAGE_PRESETS,
  TRANSITIONS,
  buildTimeline,
  elementMotion,
  makeAnimation,
  makeTransition,
  pageStyleAnimations,
  restFrame,
  timelineLength,
  transitionBetween,
  transitionMotion,
  withPageStyle,
} from "@/lib/animation";
import {
  applyPageStyle,
  applyStyleToAllPages,
  applyTransitionToAll,
  removeAllAnimations,
  removeElementAnimation,
  setElementAnimation,
  setPageTrigger,
  setTransitionKind,
  updateElementAnimation,
  updateTransition,
} from "@/components/editor/animationActions";
import { pptxPlan } from "@/lib/exportFormats";

const steps = () => useEditor.temporal.getState().pastStates.length;
const el = (id: string) => getActivePage().elements.find((e) => e.id === id)!;

function seed(): { text: EditorElement; shape: EditorElement } {
  const text = createText("heading", 400, 300, "Hello");
  const shape = { ...createShape("rect", 900, 500), rotation: 30, opacity: 0.6 };
  useEditor.getState().addElements([text, shape]);
  useEditor.temporal.getState().clear();
  return { text, shape };
}

beforeEach(() => {
  useEditor.getState().newDocument();
});

describe("schema (batch 4C, backwards compatible)", () => {
  it("pre-4C documents parse unchanged: no animation or transition fields appear", () => {
    const doc = useEditor.getState().doc;
    const old = JSON.parse(serializeDocument(doc));
    const r = parseDocument(JSON.stringify(old));
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.doc.schemaVersion).toBe(1);
    expect("transition" in r.doc.pages[0]).toBe(false);
    expect("animation" in r.doc.pages[0]).toBe(false);
  });

  it("fills animation and transition defaults from partial objects", () => {
    expect(ElementAnimationSchema.parse({ kind: "rise" })).toEqual({ kind: "rise", trigger: "both", speed: 0.8, direction: "up", delay: 0, order: 0, reverseExit: false });
    expect(PageTransitionSchema.parse({ kind: "slide" })).toEqual({ kind: "slide", duration: 0.5, direction: "left", color: "#7c3aed" });
    const page = PageSchema.parse({ id: "p", elements: [{ type: "shape", shape: "rect", id: "s", x: 0, y: 0, width: 10, height: 10, animation: { kind: "fade" } }], transition: { kind: "dissolve" }, animation: { style: "party" } });
    expect(page.elements[0].animation?.speed).toBe(0.8);
    expect(page.transition?.duration).toBe(0.5);
    expect(page.animation?.trigger).toBe("both");
  });

  it("rejects out-of-range speed / duration and unknown kinds", () => {
    expect(ElementAnimationSchema.safeParse({ kind: "rise", speed: 3 }).success).toBe(false);
    expect(ElementAnimationSchema.safeParse({ kind: "rise", speed: 0.1 }).success).toBe(false);
    expect(ElementAnimationSchema.safeParse({ kind: "spin" }).success).toBe(false);
    expect(PageTransitionSchema.safeParse({ kind: "dissolve", duration: 2 }).success).toBe(false);
    expect(PageTransitionSchema.safeParse({ kind: "match-move" }).success).toBe(false);
  });

  it("animated documents survive a JSON round trip", () => {
    const { text } = seed();
    setElementAnimation([text.id], "typewriter");
    setTransitionKind(getActivePage().id, "circle-wipe");
    const doc = useEditor.getState().doc;
    expect(DocumentSchema.parse(JSON.parse(serializeDocument(doc)))).toEqual(doc);
  });
});

describe("catalogues", () => {
  it("has 12 element animations incl. the requested ones and text-only Typewriter / Ascend", () => {
    expect(ANIMATIONS.map((a) => a.kind)).toEqual(expect.arrayContaining(["rise", "pan", "fade", "pop", "wipe", "breathe", "tumble", "drift", "baseline", "typewriter", "ascend"]));
    expect(ANIMATIONS.filter((a) => a.group === "text").map((a) => a.kind)).toEqual(["typewriter", "ascend"]);
  });
  it("has the page presets and transitions from the spec", () => {
    expect(PAGE_PRESETS.map((p) => p.label)).toEqual(["Simple", "Sleek", "Fun", "Party", "Corporate", "Chill"]);
    expect(TRANSITIONS.map((t) => t.label)).toEqual(["None", "Dissolve", "Slide", "Circle Wipe", "Colour Wipe", "Line Wipe", "Flow", "Stack"]);
  });
});

describe("keyframes end in the resting state", () => {
  const shape = { ...createShape("rect", 0, 0), rotation: 30, opacity: 0.6, width: 200, height: 120 };
  for (const a of ANIMATIONS) {
    it(`${a.kind}: enter ends at rest, exit starts at rest`, () => {
      for (const dir of a.directions.length ? a.directions : (["up"] as const)) {
        const anim = makeAnimation(a.kind, { direction: dir });
        const rest = restFrame(shape);
        const enter = elementMotion(shape, anim, "enter");
        const last = enter.frames[enter.frames.length - 1];
        expect(last.opacity).toBe(0.6);
        expect(last.transform).toBe(rest.transform);
        if (last.clipPath) expect(last.clipPath).toBe("inset(0% 0% 0% 0%)");
        if (last.filter) expect(last.filter).toBe("blur(0px)");
        const exit = elementMotion(shape, anim, "exit");
        expect(exit.frames[0].transform).toBe(rest.transform);
        expect(exit.frames[0].opacity).toBe(0.6);
        // Offsets are monotonic from 0 to 1.
        const offs = enter.frames.map((f) => f.offset).filter((o) => o !== undefined) as number[];
        expect(offs[0]).toBe(0);
        expect(offs[offs.length - 1]).toBe(1);
        expect([...offs].sort((x, y) => x - y)).toEqual(offs);
        // Every frame carries the same properties (interpolable lists).
        const keys = (f: object) => Object.keys(f).filter((k) => k !== "offset").sort().join();
        expect(new Set(enter.frames.map(keys)).size).toBe(1);
      }
    });
  }

  it("rise moves up into place by default and reverseExit keeps going up", () => {
    const anim = makeAnimation("rise");
    const first = elementMotion({ ...shape, rotation: 0 }, anim, "enter").frames[0].transform;
    expect(first).toMatch(/translate\(0px, [1-9][\d.]*px\)/);
    const exitBack = elementMotion({ ...shape, rotation: 0 }, anim, "exit").frames.at(-1)!.transform;
    const exitOn = elementMotion({ ...shape, rotation: 0 }, { ...anim, reverseExit: true }, "exit").frames.at(-1)!.transform;
    expect(exitBack).toMatch(/translate\(0px, [1-9]/);
    expect(exitOn).toMatch(/translate\(0px, -[1-9]/);
  });

  it("speed sets the duration; typewriter steps per character", () => {
    expect(elementMotion(shape, makeAnimation("fade", { speed: 0.5 }), "enter").duration).toBe(500);
    const tw = elementMotion({ ...shape, type: "text", html: "Hello world" }, makeAnimation("typewriter"), "enter");
    expect(tw.easing).toBe("steps(11, end)");
  });
});

describe("timeline", () => {
  it("orders by `order` then layer, staggers, adds delay, and filters by trigger", () => {
    const a = { ...createShape("rect", 0, 0), id: "a", animation: makeAnimation("fade", { order: 2 }) };
    const b = { ...createShape("rect", 0, 0), id: "b", animation: makeAnimation("rise", { order: 0, delay: 1 }) };
    const c = { ...createShape("rect", 0, 0), id: "c", animation: makeAnimation("pop", { order: 2, trigger: "exit" }) };
    const d = { ...createShape("rect", 0, 0), id: "d" };
    const page = { id: "p", title: "", background: "#fff", notes: "", guides: [], comments: [], elements: [a, b, c, d] } as Page;
    const enter = buildTimeline(page, "enter");
    expect(enter.map((i) => i.el.id)).toEqual(["b", "a"]);
    expect(enter[0].start).toBe(1);
    expect(enter[1].start).toBeCloseTo(0.12);
    const exit = buildTimeline(page, "exit");
    expect(exit.map((i) => i.el.id)).toEqual(["b", "a", "c"]);
    expect(exit[0].start).toBe(0);
    expect(timelineLength(enter)).toBeCloseTo(1 + 0.8);
  });
});

describe("transitions", () => {
  const pages = [0, 1, 2].map((i) => ({ id: `p${i}`, title: "", background: "#fff", notes: "", guides: [], comments: [], elements: [] }) as Page);
  pages[0].transition = makeTransition("slide", { direction: "left" });

  it("plays the gap's transition forward, reversed going back, none for jumps", () => {
    expect(transitionBetween(pages, 0, 1)).toEqual({ transition: pages[0].transition, reverse: false });
    expect(transitionBetween(pages, 1, 0)?.reverse).toBe(true);
    expect(transitionBetween(pages, 1, 2)).toBeNull();
    expect(transitionBetween(pages, 0, 2)).toBeNull();
  });

  it("slide left brings the new page in from the right; reversed from the left", () => {
    const fwd = transitionMotion(pages[0].transition!);
    expect(fwd.incoming[0].transform).toBe("translate(100%, 0%)");
    expect(fwd.outgoing?.[1].transform).toBe("translate(-100%, 0%)");
    expect(transitionMotion(pages[0].transition!, true).incoming[0].transform).toBe("translate(-100%, 0%)");
    expect(fwd.duration).toBe(500);
  });

  it("every transition ends fully revealed", () => {
    for (const t of TRANSITIONS.filter((x) => x.kind !== "none")) {
      const m = transitionMotion(makeTransition(t.kind));
      const end = m.incoming[m.incoming.length - 1];
      if ("opacity" in end) expect(end.opacity).toBe(1);
      if ("clipPath" in end) expect(String(end.clipPath)).toMatch(/inset\(0% 0% 0% 0%\)|circle\(75%/);
      if ("transform" in end) expect(String(end.transform)).toMatch(/translate\(0%, 0%\)|scale\(1\)|none/);
    }
  });
});

describe("store actions: one undo step each", () => {
  it("apply, tweak, remove an element animation", () => {
    const { text, shape } = seed();
    setElementAnimation([text.id, shape.id], "rise");
    expect(steps()).toBe(1);
    expect(el(text.id).animation?.kind).toBe("rise");
    updateElementAnimation([text.id], { trigger: "enter" });
    expect(steps()).toBe(2);
    // Keyboard slider bursts coalesce.
    updateElementAnimation([text.id], { speed: 1 }, "speed");
    updateElementAnimation([text.id], { speed: 1.1 }, "speed");
    expect(steps()).toBe(3);
    // Switching kind keeps timing; incompatible direction falls back.
    updateElementAnimation([text.id], { direction: "down" });
    setElementAnimation([text.id], "pan");
    expect(el(text.id).animation).toMatchObject({ kind: "pan", trigger: "enter", speed: 1.1, direction: "right" });
    removeElementAnimation([text.id]);
    expect("animation" in el(text.id)).toBe(false);
    expect(el(shape.id).animation?.kind).toBe("rise");
    const n = steps();
    undo();
    expect(el(text.id).animation?.kind).toBe("pan");
    redo();
    expect(steps()).toBe(n);
  });

  it("page style animates every element (staggered order) in one step; trigger, remove all", () => {
    const { text, shape } = seed();
    applyPageStyle("simple");
    expect(steps()).toBe(1);
    expect(getActivePage().animation).toEqual({ style: "simple", trigger: "both" });
    expect(el(text.id).animation).toMatchObject({ kind: "rise", order: 0, speed: 0.7 });
    expect(el(shape.id).animation).toMatchObject({ kind: "fade", order: 1 });
    setPageTrigger("enter");
    expect(steps()).toBe(2);
    expect(el(shape.id).animation?.trigger).toBe("enter");
    removeAllAnimations();
    expect(steps()).toBe(3);
    expect(getActivePage().animation).toBeUndefined();
    expect(getActivePage().elements.some((e) => e.animation)).toBe(false);
    undo();
    expect(getActivePage().animation?.style).toBe("simple");
  });

  it("apply to all pages is one step", () => {
    seed();
    useEditor.getState().addPage();
    useEditor.getState().addElement(createShape("ellipse", 100, 100));
    const second = getActivePage().id;
    useEditor.getState().setActivePage(useEditor.getState().doc.pages[0].id);
    useEditor.temporal.getState().clear();
    applyPageStyle("party");
    applyStyleToAllPages();
    expect(steps()).toBe(2);
    const p2 = useEditor.getState().doc.pages.find((p) => p.id === second)!;
    expect(p2.animation?.style).toBe("party");
    expect(p2.elements[0].animation?.kind).toBe("pop");
    undo();
    expect(useEditor.getState().doc.pages.find((p) => p.id === second)!.animation).toBeUndefined();
  });

  it("transitions: set, tweak, apply between all pages, none removes", () => {
    useEditor.getState().addPage();
    useEditor.getState().addPage();
    const [p0, p1, p2] = useEditor.getState().doc.pages;
    useEditor.temporal.getState().clear();
    setTransitionKind(p0.id, "slide");
    updateTransition(p0.id, { duration: 1.2 }, "duration");
    updateTransition(p0.id, { direction: "up" });
    expect(steps()).toBe(3);
    applyTransitionToAll(p0.id);
    expect(steps()).toBe(4);
    const pages = useEditor.getState().doc.pages;
    expect(pages.find((p) => p.id === p1.id)!.transition).toEqual({ kind: "slide", duration: 1.2, direction: "up", color: "#7c3aed" });
    expect(pages.find((p) => p.id === p2.id)!.transition).toBeUndefined();
    setTransitionKind(p0.id, "none");
    expect(useEditor.getState().doc.pages[0].transition).toBeUndefined();
    undo();
    expect(useEditor.getState().doc.pages[0].transition?.kind).toBe("slide");
  });
});

describe("static exports ignore animations", () => {
  it("pptx plan and page style helpers leave geometry/opacity untouched", () => {
    const { text, shape } = seed();
    const before = getActivePage();
    const after = withPageStyle(before, "fun");
    after.elements.forEach((e, i) => {
      const { animation: _a, ...rest } = e;
      void _a;
      expect(rest).toEqual(before.elements[i]);
      expect(pptxPlan(e)).toEqual(pptxPlan(before.elements[i]));
    });
    expect(pageStyleAnimations(before, "chill", "both").get(shape.id)?.kind).toBe("drift");
    expect(pageStyleAnimations(before, "chill", "both").get(text.id)?.kind).toBe("fade");
  });
});
