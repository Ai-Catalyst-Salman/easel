import { beforeEach, describe, expect, it } from "vitest";
import { DocumentSchema, NO_SHADOW, type EditorElement, type Page, type ShapeElement, type TextElement } from "@/lib/schema";
import { getActivePage, redo, undo, useEditor } from "@/store/editor";
import { createImage, createShape, createText } from "@/lib/factory";
import { curvedLayer, dropGeometry, makeShadow, shadowExtent, shadowFilter, withAlpha } from "@/lib/shadow";
import { formatUnit, rulerLabel, rulerStep, toPx } from "@/lib/units";
import { RESIZE_PRESETS, clampPage, orientationOf, resizeDocument, withOrientation } from "@/lib/resize";
import { extractStyle, stylePatch } from "@/lib/copyStyle";
import { addReply, addThread, cleanBody, deleteReply, deleteThread, orderedThreads, relativeTime, setResolved } from "@/lib/comments";
import { BLEED_PX, clampTimer, formatClock, formatDuration, gridGuides, marginInset, notesToText, pageTimeSeconds, remainingAt } from "@/lib/presenter";
import { pptxDropShadow, pptxPlan, rasterPad } from "@/lib/exportFormats";
import { snapMove } from "@/lib/geometry";
import { parseDocument, serializeDocument } from "@/lib/io";

const temporal = () => useEditor.temporal.getState();
const page = () => getActivePage();
const els = () => page().elements;
const steps = () => temporal().pastStates.length;

beforeEach(() => {
  useEditor.getState().newDocument();
});

describe("schema back-compat (schemaVersion 1)", () => {
  it("old documents without shadow/guides/comments gain defaults", () => {
    const doc = structuredClone(useEditor.getState().doc) as unknown as Record<string, unknown>;
    const shape = createShape("rect", 100, 100) as unknown as Record<string, unknown>;
    delete shape.shadow;
    const pages = doc.pages as Record<string, unknown>[];
    delete pages[0].guides;
    delete pages[0].comments;
    pages[0].elements = [shape];
    const parsed = DocumentSchema.parse(doc);
    expect(parsed.schemaVersion).toBe(1);
    expect(parsed.pages[0].guides).toEqual([]);
    expect(parsed.pages[0].comments).toEqual([]);
    expect(parsed.pages[0].elements[0].shadow).toEqual(NO_SHADOW);
  });

  it("round-trips shadows, guides and comments through JSON import", () => {
    const st = useEditor.getState();
    const s = createShape("rect", 200, 200);
    st.addElement({ ...s, shadow: makeShadow("drop", "#ff0000") });
    st.addRulerGuides([{ id: "g1", axis: "x", pos: 120.5 }]);
    st.editPage(page().id, (p) => addThread(p, { id: "c1", elementId: s.id, body: "Looks good", now: "2026-12-12T00:00:00.000Z" }));
    const r = parseDocument(serializeDocument(useEditor.getState().doc));
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.doc.pages[0].elements[0].shadow.kind).toBe("drop");
    expect(r.doc.pages[0].elements[0].shadow.color).toBe("#ff0000");
    expect(r.doc.pages[0].guides).toEqual([{ id: "g1", axis: "x", pos: 120.5 }]);
    expect(r.doc.pages[0].comments[0].body).toBe("Looks good");
  });

  it("rejects out-of-range shadow values and oversized comments", () => {
    const doc = structuredClone(useEditor.getState().doc);
    const s = { ...createShape("rect", 1, 1), shadow: { ...NO_SHADOW, kind: "drop" as const, blur: 400 } };
    doc.pages[0].elements = [s];
    expect(DocumentSchema.safeParse(doc).success).toBe(false);
    const d2 = structuredClone(useEditor.getState().doc);
    d2.pages[0].comments = [{ id: "c", author: "You", body: "x".repeat(5001), createdAt: "t", resolved: false, replies: [] }];
    expect(DocumentSchema.safeParse(d2).success).toBe(false);
  });
});

describe("shadows", () => {
  it("drop geometry follows angle/distance/blur on a 1/100-of-size unit", () => {
    const s = { ...makeShadow("drop"), angle: 25, distance: 100, blur: 50 }; // 90° → straight up offset (-sin)
    const g = dropGeometry(s, 200, 100);
    expect(g.dx).toBeCloseTo(0, 5);
    expect(g.dy).toBeCloseTo(-20, 5);
    expect(g.blur).toBeCloseTo(10, 5);
    const def = dropGeometry(makeShadow("drop"), 100, 100);
    expect(def.dx).toBeGreaterThan(0); // default 62 → down-right
    expect(def.dy).toBeGreaterThan(0);
  });

  it("builds CSS filters per kind with intensity as alpha", () => {
    expect(shadowFilter(undefined, 100, 100)).toBeUndefined();
    expect(shadowFilter(makeShadow("none"), 100, 100)).toBeUndefined();
    expect(shadowFilter(makeShadow("drop", "#000000"), 100, 100)).toMatch(/^drop-shadow\([\d.-]+px [\d.-]+px [\d.]+px rgba\(0, 0, 0, 0\.5\)\)$/);
    expect(shadowFilter(makeShadow("glow"), 100, 100)?.match(/drop-shadow/g)).toHaveLength(2);
    expect(shadowFilter(makeShadow("outline"), 100, 100)?.match(/drop-shadow/g)).toHaveLength(16);
    expect(shadowFilter({ ...makeShadow("drop"), intensity: 0 }, 100, 100)).toBeUndefined();
    expect(withAlpha("#ff8800", 0.25)).toBe("rgba(255, 136, 0, 0.25)");
  });

  it("curved shadow is a layer, not a filter", () => {
    expect(shadowFilter(makeShadow("curved"), 100, 100)).toBeUndefined();
    const l = curvedLayer(makeShadow("curved"), 200, 100)!;
    expect(l.width).toBeLessThan(200);
    expect(l.top + l.height).toBeGreaterThan(100);
  });

  it("export padding grows with the shadow extent", () => {
    const s = createShape("rect", 100, 100);
    const withShadow = { ...s, shadow: makeShadow("glow") };
    expect(shadowExtent(s)).toBe(0);
    expect(shadowExtent(withShadow)).toBeGreaterThan(0);
    expect(rasterPad(withShadow)).toBe(rasterPad(s) + shadowExtent(withShadow));
  });

  it("PPTX keeps drop shadows native and rasterizes the rest", () => {
    const s = createShape("rect", 100, 100, { fill: "#336699" });
    expect(pptxPlan({ ...s, shadow: makeShadow("drop") }).kind).toBe("shape");
    expect(pptxDropShadow({ ...s, shadow: makeShadow("drop") })).toMatchObject({ type: "outer", color: "000000", opacity: 0.5 });
    for (const k of ["glow", "outline", "curved"] as const) expect(pptxPlan({ ...s, shadow: makeShadow(k) }).kind).toBe("image");
    const t = createText("body", 100, 100, "Hi");
    expect(pptxPlan(t).kind).toBe("text");
    expect(pptxPlan({ ...t, shadow: makeShadow("drop") }).kind).toBe("image");
  });

  it("setting a shadow is one undo step", () => {
    const st = useEditor.getState();
    st.addElement(createShape("rect", 100, 100));
    const before = steps();
    st.updateElements([els()[0].id], { shadow: makeShadow("outline") });
    expect(steps()).toBe(before + 1);
    undo();
    expect(els()[0].shadow.kind).toBe("none");
    redo();
    expect(els()[0].shadow.kind).toBe("outline");
  });
});

describe("units and rulers", () => {
  it("converts at 96 dpi", () => {
    expect(toPx(1, "in")).toBe(96);
    expect(toPx(2.54, "cm")).toBeCloseTo(96, 6);
    expect(formatUnit(96, "mm")).toBeCloseTo(25.4, 2);
  });
  it("picks 1-2-5 major steps that keep labels at least 60 screen px apart", () => {
    for (const z of [0.1, 0.25, 0.5, 1, 2, 4]) {
      const { major, minor } = rulerStep(z, "px");
      expect(major * z).toBeGreaterThanOrEqual(60);
      expect(major % minor).toBeCloseTo(0, 6);
      expect(String(major)).toMatch(/^[125]0*$/);
    }
    expect(rulerLabel(192, "in")).toBe("2");
  });
});

describe("guides, margins, bleed", () => {
  it("grid guides split the page into equal cells with gaps", () => {
    let n = 0;
    const g = gridGuides(1000, 500, 3, 1, 20, () => `g${n++}`);
    expect(g.map((x) => x.pos)).toEqual([320, 340, 660, 680]);
    expect(gridGuides(900, 900, 3, 3, 0, () => "x")).toHaveLength(4);
    expect(gridGuides(900, 900, 1, 1, 0, () => "x")).toHaveLength(0);
  });
  it("margins and bleed sizes", () => {
    expect(marginInset(1920, 1080)).toBe(41);
    expect(BLEED_PX).toBe(11);
  });
  it("moving elements snap to ruler guides", () => {
    const box = { minX: 103, minY: 0, maxX: 203, maxY: 50 };
    const r = snapMove(box, [], { width: 1000, height: 1000 }, 6, { x: [100], y: [] });
    expect(r.dx).toBe(-3);
  });
  it("guide drag is a single undo step and off-page release deletes", () => {
    const st = useEditor.getState();
    const base = steps();
    st.beginGesture();
    st.addRulerGuides([{ id: "g", axis: "y", pos: 10 }]);
    st.moveRulerGuide("g", 50);
    st.moveRulerGuide("g", 90.123);
    st.endGesture();
    expect(steps()).toBe(base + 1);
    expect(page().guides).toEqual([{ id: "g", axis: "y", pos: 90.12 }]);
    st.removeRulerGuide("g");
    expect(page().guides).toEqual([]);
    undo();
    expect(page().guides).toHaveLength(1);
  });
});

describe("magic resize", () => {
  it("presets cover the brief", () => {
    const sizes = RESIZE_PRESETS.map((p) => `${p.width}x${p.height}`);
    expect(sizes).toEqual(expect.arrayContaining(["1920x1080", "1080x1080", "1080x1920", "794x1123"]));
    expect(clampPage(5)).toBe(16);
    expect(orientationOf(10, 20)).toBe("portrait");
    expect(withOrientation(1920, 1080, "portrait")).toEqual({ width: 1080, height: 1920 });
  });
  it("scales and centres content proportionally", () => {
    const doc = useEditor.getState().doc;
    const t = { ...createText("heading", 960, 540, "Title"), x: 0, y: 0, width: 1920, height: 100, fontSize: 100 } as TextElement;
    const d = { ...doc, pages: [{ ...doc.pages[0], elements: [t], guides: [{ id: "g", axis: "x" as const, pos: 960 }] }] };
    const r = resizeDocument(d, 1080, 1080);
    const e = r.pages[0].elements[0] as TextElement;
    const s = 1080 / 1920;
    expect(r.size).toEqual({ width: 1080, height: 1080 });
    expect(e.width).toBeCloseTo(1080, 4);
    expect(e.fontSize).toBeCloseTo(100 * s, 4);
    expect(e.y).toBeCloseTo((1080 - 1080 * s) / 2, 4);
    expect(r.pages[0].guides[0].pos).toBeCloseTo(540, 4);
    expect(resizeDocument(d, 1080, 1080, false).pages[0].elements[0]).toBe(t);
  });
  it("is a single undo step", () => {
    const st = useEditor.getState();
    st.addElement(createShape("rect", 960, 540));
    st.addElement(createShape("ellipse", 300, 300));
    const before = steps();
    st.resizeDesign(1080, 1920, true);
    expect(steps()).toBe(before + 1);
    expect(useEditor.getState().doc.size).toEqual({ width: 1080, height: 1920 });
    undo();
    expect(useEditor.getState().doc.size).toEqual({ width: 1920, height: 1080 });
    expect(els()).toHaveLength(2);
  });
});

describe("copy style", () => {
  it("copies text styling onto text and colour across types", () => {
    const src = { ...createText("heading", 0, 0, "A"), fontFamily: "Lora", fontSize: 77, color: "#ff0000", opacity: 0.5, shadow: makeShadow("glow") } as TextElement;
    const style = extractStyle(src);
    const t = createText("body", 0, 0, "B");
    const pt = stylePatch(style, t) as Partial<TextElement>;
    expect(pt).toMatchObject({ fontFamily: "Lora", fontSize: 77, color: "#ff0000", opacity: 0.5 });
    expect(pt.shadow?.kind).toBe("glow");
    const shape = createShape("rect", 0, 0);
    expect(stylePatch(style, shape)).toMatchObject({ fill: "#ff0000", opacity: 0.5 });
    const line = createShape("line", 0, 0);
    expect(stylePatch(style, line)).toMatchObject({ stroke: "#ff0000" });
  });
  it("copies shape fill/border/radius and does not alias nested objects", () => {
    const src = createShape("rect", 0, 0, { fill: "#123456", stroke: "#000000", strokeWidth: 4, cornerRadius: 12 }) as ShapeElement;
    const style = extractStyle(src);
    const p = stylePatch(style, createShape("ellipse", 0, 0)) as Partial<ShapeElement>;
    expect(p).toMatchObject({ fill: "#123456", strokeWidth: 4, cornerRadius: 12 });
    expect(p.shadow).not.toBe(src.shadow);
  });
  it("arms, applies once as one undo step, and disarms; locked targets are refused", () => {
    const st = useEditor.getState();
    const a = createShape("rect", 100, 100, { fill: "#ff0000" });
    const b = createShape("rect", 300, 300, { fill: "#00ff00" });
    st.addElement(a);
    st.addElement(b);
    st.select([a.id]);
    expect(useEditor.getState().armCopyStyle()).toBe(true);
    const before = steps();
    expect(useEditor.getState().applyCopiedStyle(b.id)).toBe(true);
    expect(steps()).toBe(before + 1);
    expect((els().find((e) => e.id === b.id) as ShapeElement).fill).toBe("#ff0000");
    expect(useEditor.getState().styleSource).toBeNull();
    expect(useEditor.getState().applyCopiedStyle(b.id)).toBe(false);
    st.updateElements([b.id], { locked: true });
    st.select([a.id]);
    useEditor.getState().armCopyStyle();
    expect(useEditor.getState().applyCopiedStyle(b.id)).toBe(false);
    useEditor.getState().cancelCopyStyle();
    expect(useEditor.getState().styleSource).toBeNull();
  });
  it("image targets receive adjustments", () => {
    const img = createImage("data:image/png;base64,AA==", 10, 10, 0, 0, 100, 100);
    const src = { ...img, adjust: { ...img.adjust, brightness: 40 } };
    const p = stylePatch(extractStyle(src as EditorElement), img) as Partial<typeof img>;
    expect(p.adjust?.brightness).toBe(40);
  });
});

describe("comments", () => {
  const now = "2026-12-12T10:00:00.000Z";
  it("cleans bodies to plain text with a 5000 limit", () => {
    expect(cleanBody("  \n ")).toBeNull();
    expect(cleanBody("a\u0007b\n\n\n\nc")).toBe("ab\n\nc");
    expect(cleanBody("x".repeat(6000))).toHaveLength(5000);
  });
  it("add, reply, resolve, delete", () => {
    let p = page();
    p = addThread(p, { id: "t1", elementId: "e1", body: "Fix colour", now });
    p = addThread(p, { id: "t2", body: "<b>page</b>", now });
    expect(p.comments[1].body).toBe("<b>page</b>"); // stored verbatim, rendered as text
    p = addReply(p, "t1", { id: "r1", body: "Done", now });
    expect(p.comments[0].replies[0]).toMatchObject({ author: "You", body: "Done" });
    p = setResolved(p, "t1", true);
    expect(p.comments[0].resolved).toBe(true);
    p = addReply(p, "t1", { id: "r2", body: "Reopen", now });
    expect(p.comments[0].resolved).toBe(false);
    p = deleteReply(p, "t1", "r1");
    expect(p.comments[0].replies.map((r) => r.id)).toEqual(["r2"]);
    p = deleteThread(p, "t2");
    expect(p.comments.map((t) => t.id)).toEqual(["t1"]);
    expect(addThread(p, { id: "x", body: "  ", now })).toBe(p);
    expect(addReply(p, "missing", { id: "x", body: "hi", now })).toBe(p);
  });
  it("orders threads by element z-order with page threads last", () => {
    const a = createShape("rect", 0, 0);
    const b = createShape("rect", 0, 0);
    let p: Page = { ...page(), elements: [a, b] };
    p = addThread(p, { id: "page", body: "p", now });
    p = addThread(p, { id: "onB", elementId: b.id, body: "b", now });
    p = addThread(p, { id: "onA", elementId: a.id, body: "a", now });
    expect(orderedThreads(p).map((t) => t.id)).toEqual(["onA", "onB", "page"]);
  });
  it("each comment action is one undo step", () => {
    const st = useEditor.getState();
    const before = steps();
    st.editPage(page().id, (p) => addThread(p, { id: "t", body: "Hi", now }));
    st.editPage(page().id, (p) => addReply(p, "t", { id: "r", body: "Yo", now }));
    expect(steps()).toBe(before + 2);
    undo();
    expect(page().comments[0].replies).toHaveLength(0);
    undo();
    expect(page().comments).toHaveLength(0);
  });
  it("relative time", () => {
    const t0 = Date.parse(now);
    expect(relativeTime(now, t0 + 10_000)).toBe("just now");
    expect(relativeTime(now, t0 + 60_000)).toBe("1 minute ago");
    expect(relativeTime(now, t0 + 3 * 3600_000)).toBe("3 hours ago");
    expect(relativeTime("bad", t0)).toBe("");
  });
});

describe("notes and timer", () => {
  it("page time at 140 wpm and notes export", () => {
    expect(pageTimeSeconds("")).toBe(0);
    expect(pageTimeSeconds(Array(140).fill("word").join(" "))).toBe(60);
    expect(formatDuration(75)).toBe("1m 15s");
    const st = useEditor.getState();
    st.updatePage(page().id, { notes: "Say hello", title: "Intro" });
    const txt = notesToText(useEditor.getState().doc);
    expect(txt).toContain("Page 1 - Intro");
    expect(txt).toContain("Say hello");
  });
  it("timer clock maths", () => {
    expect(formatClock(5 * 60_000)).toBe("05:00");
    expect(formatClock(61_001)).toBe("01:02");
    expect(clampTimer(200 * 60_000)).toBe((99 * 60 + 59) * 1000);
    expect(clampTimer(-5)).toBe(0);
    expect(remainingAt({ durationMs: 10_000, remainingMs: 10_000, startedAt: 1000 }, 4000)).toBe(7000);
    expect(remainingAt({ durationMs: 10_000, remainingMs: 10_000, startedAt: 0 }, 99_000)).toBe(0);
  });
  it("timer and view prefs are not document history", () => {
    const st = useEditor.getState();
    const before = steps();
    st.setTimer({ visible: true, startedAt: 5 });
    st.setView({ rulers: true, unit: "cm" });
    st.setGridView(true);
    st.setGridView(false);
    expect(steps()).toBe(before);
  });
});
