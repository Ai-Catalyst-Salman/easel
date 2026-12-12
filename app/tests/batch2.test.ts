import { beforeEach, describe, expect, it } from "vitest";
import { DocumentSchema, ElementSchema, makeEffect, type PathElement, type ShapeElement, type TextElement } from "@/lib/schema";
import { sanitizeHtml, sanitizeSvg } from "@/lib/sanitize";
import { shapeGeometry, starPoints, polygonPoints, dashArray, searchPresets, SHAPE_PRESETS } from "@/lib/shapes";
import { simplify, smoothPath, normalizeStroke, strokeHit } from "@/lib/draw";
import { htmlLines, setListType } from "@/lib/lists";
import { effectCss, curveLayout } from "@/lib/textEffects";
import { FONT_CATALOGUE, FONT_PAIRINGS, fontStack, hasBold, hasItalic, nearestWeight, displayName, findFont } from "@/lib/fonts";
import { createKit, mergeBrandKits, normalizeHex, parseBrandData } from "@/lib/brand";
import { createPairing, createPath, createShape, createSvg, createText } from "@/lib/factory";
import { parseDocument } from "@/lib/io";
import { getActivePage, undo, redo, useEditor } from "@/store/editor";
import { useBrand } from "@/store/brand";
import { applyColor, applyList, removeEffect, setCurve, toggleEffect, updateEffect } from "@/components/editor/actions";

const els = () => getActivePage().elements;
const past = () => useEditor.temporal.getState().pastStates.length;

beforeEach(() => {
  useEditor.getState().newDocument();
  useEditor.temporal.getState().clear();
});

// ---------------------------------------------------------------- schema

describe("schema backwards compatibility", () => {
  it("parses a Milestone 1 document and fills Batch 2 defaults", () => {
    const m1 = {
      schemaVersion: 1,
      id: "d1",
      title: "Old",
      createdAt: "2026-01-01T00:00:00.000Z",
      updatedAt: "2026-01-01T00:00:00.000Z",
      size: { width: 1920, height: 1080 },
      pages: [
        {
          id: "p1",
          background: "#ffffff",
          elements: [
            { id: "t1", type: "text", x: 0, y: 0, width: 400, height: 50, html: "Hello", fontFamily: "Inter, system-ui, sans-serif", fontSize: 32, fontWeight: 400, color: "#000000", align: "left", lineHeight: 1.2, letterSpacing: 0, italic: false, underline: false },
            { id: "s1", type: "shape", x: 0, y: 0, width: 100, height: 100, shape: "rect", fill: "#ff0000", stroke: "#000000", strokeWidth: 0, cornerRadius: 0 },
          ],
        },
      ],
    };
    const r = parseDocument(JSON.stringify(m1));
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    const [t, sh] = r.doc.pages[0].elements as [TextElement, ShapeElement];
    expect(t.effect).toEqual({ kind: "none" });
    expect(t.curve).toBe(0);
    expect(t.listType).toBe("none");
    expect(t.strike).toBe(false);
    expect(sh.strokeDash).toBe("solid");
    expect(sh.gradient).toBeUndefined();
    expect(sh.sides).toBe(6);
  });

  it("fills effect parameter defaults from the captured ranges", () => {
    expect(makeEffect("shadow")).toEqual({ kind: "shadow", direction: -45, offset: 20, blur: 10, opacity: 30, color: "#000000" });
    expect(makeEffect("outline")).toMatchObject({ thickness: 50, color: "#bfbfbf" });
    expect(makeEffect("background")).toMatchObject({ roundness: 50, spread: 50, opacity: 100, color: "#ffed00" });
    expect(makeEffect("lift")).toEqual({ kind: "lift", intensity: 40 });
  });

  it("rejects out-of-range values", () => {
    const t = createText("body", 0, 0);
    expect(ElementSchema.safeParse({ ...t, curve: 150 }).success).toBe(false);
    expect(ElementSchema.safeParse({ ...t, effect: { kind: "outline", thickness: 999 } }).success).toBe(false);
  });

  it("round-trips svg and path elements", () => {
    const doc = useEditor.getState().doc;
    const svg = createSvg('<svg viewBox="0 0 24 24"><path d="M0 0L24 24"/></svg>', 100, 100, { name: "x" });
    const path = createPath([0, 0, 50, 50, 100, 0], "pen", { color: "#000000", weight: 4, opacity: 100 });
    const parsed = DocumentSchema.parse({ ...doc, pages: [{ ...doc.pages[0], elements: [svg, path] }] });
    expect(parsed.pages[0].elements.map((e) => e.type)).toEqual(["svg", "path"]);
  });
});

// ---------------------------------------------------------------- sanitize

describe("DOMPurify sanitizers", () => {
  it("strips scripts, handlers and unsafe styles from text HTML", () => {
    expect(sanitizeHtml('<b onclick="x()">a</b><script>bad()</script>')).toBe("<b>a</b>");
    expect(sanitizeHtml('<span style="color:#f00;background:url(javascript:x)">a</span>')).toBe('<span style="color:#f00">a</span>');
    expect(sanitizeHtml("<ul><li>one</li></ul>")).toBe("<ul><li>one</li></ul>");
  });

  it("cleans SVG markup", () => {
    const dirty =
      '<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" onload="alert(1)"><script>alert(1)</script><foreignObject><div>x</div></foreignObject><a href="javascript:alert(1)"><path d="M0 0"/></a><use href="https://evil/x.svg#a"/><use href="#ok"/><path d="M1 1" style="fill:red;background:url(x)"/></svg>';
    const clean = sanitizeSvg(dirty)!;
    expect(clean).toContain("<svg");
    expect(clean).not.toMatch(/script|onload|foreignObject|javascript|evil|width="24"|url\(/i);
    // DOMPurify drops <use> entirely (external-reference vector), which is stricter than needed and fine.
    expect(clean).not.toContain("<use");
    expect(clean).toContain("fill:red");
  });

  it("returns null for non-SVG input", () => {
    expect(sanitizeSvg("<div>no</div>")).toBeNull();
    expect(sanitizeSvg("")).toBeNull();
  });
});

// ---------------------------------------------------------------- shapes

describe("shape geometry", () => {
  it("generates polygon and star vertices", () => {
    expect(polygonPoints(6, 100, 100)).toHaveLength(6);
    expect(starPoints(5, 0.5, 100, 100)).toHaveLength(10);
  });

  it("insets geometry by half the stroke", () => {
    const rect = shapeGeometry({ shape: "rect", width: 100, height: 50, strokeWidth: 10, cornerRadius: 0, sides: 6, points: 5, innerRatio: 0.5 });
    expect(rect).toMatchObject({ kind: "rect", x: 5, y: 5, width: 90, height: 40 });
  });

  it("dash arrays scale with stroke width", () => {
    expect(dashArray("solid", 4)).toBeUndefined();
    expect(dashArray("dashed", 4)).toBe("12 8");
    expect(dashArray("dotted", 4)).toBe("0 8");
  });

  it("searches presets by name and keyword", () => {
    expect(searchPresets("star").length).toBeGreaterThanOrEqual(4);
    expect(searchPresets("speech").every((p) => p.shape === "speechBubble")).toBe(true);
    expect(SHAPE_PRESETS.length).toBeGreaterThanOrEqual(20);
  });
});

// ---------------------------------------------------------------- draw

describe("freehand drawing", () => {
  it("simplifies collinear points", () => {
    const pts = [0, 0, 1, 0, 2, 0, 3, 0, 4, 0];
    expect(simplify(pts, 0.5)).toEqual([0, 0, 4, 0]);
  });

  it("smooths into quadratic curves", () => {
    const d = smoothPath([0, 0, 10, 10, 20, 0, 30, 10]);
    expect(d.startsWith("M0 0")).toBe(true);
    expect(d).toContain("Q");
  });

  it("normalizes strokes to a padded local box", () => {
    const n = normalizeStroke([100, 100, 200, 150], 10);
    expect(n.x).toBe(100 - 6);
    expect(n.width).toBe(100 + 12);
    expect(n.points[0]).toBe(6);
  });

  it("hit-tests the eraser against a stroke", () => {
    const p = createPath([0, 0, 100, 0], "pen", { color: "#000000", weight: 4, opacity: 100 }) as PathElement;
    expect(strokeHit(p, [50, 3], 4)).toBe(true);
    expect(strokeHit(p, [50, 40], 4)).toBe(false);
  });

  it("commits one stroke and erases several strokes as single undo steps", () => {
    const s = useEditor.getState();
    const a = createPath([0, 0, 10, 10], "pen", s.brushes.pen);
    const b = createPath([20, 20, 30, 30], "marker", s.brushes.marker);
    s.addElement(a, false);
    s.addElement(b, false);
    expect(els()).toHaveLength(2);
    const before = past();
    s.deleteElements([a.id, b.id]);
    expect(els()).toHaveLength(0);
    expect(past()).toBe(before + 1);
    undo();
    expect(els()).toHaveLength(2);
  });

  it("entering draw mode closes the drawer and clears selection", () => {
    const s = useEditor.getState();
    s.addElement(createShape("rect", 10, 10));
    s.setDrawing(true);
    expect(useEditor.getState()).toMatchObject({ drawing: true, drawerOpen: false, selectedIds: [] });
  });
});

// ---------------------------------------------------------------- text

describe("lists", () => {
  it("splits HTML into lines and rewraps", () => {
    expect(htmlLines("a<br>b<div>c</div>")).toEqual(["a", "b", "c"]);
    expect(setListType("one<br>two", "bullet")).toBe("<ul><li>one</li><li>two</li></ul>");
    expect(setListType("<ol><li>one</li><li>two</li></ol>", "none")).toBe("<div>one</div><div>two</div>");
  });
});

describe("text effects", () => {
  it("produces CSS for each effect", () => {
    const base = { fontSize: 100, color: "#112233", lineHeight: 1.2 };
    expect(effectCss({ ...base, effect: makeEffect("shadow") }).text.textShadow).toMatch(/rgba\(0, ?0, ?0, ?0\.3\)/);
    expect(effectCss({ ...base, effect: makeEffect("hollow") }).text.WebkitTextFillColor).toBe("transparent");
    expect(effectCss({ ...base, effect: makeEffect("background") }).wrapper?.background).toMatch(/rgba\(255, ?237, ?0/);
    expect(effectCss({ ...base, effect: { kind: "none" } }).text).toEqual({});
  });

  it("lays out curves above and below the baseline", () => {
    expect(curveLayout(0, 300, 40)).toBeNull();
    const up = curveLayout(50, 300, 40)!;
    const down = curveLayout(-50, 300, 40)!;
    expect(up.d).toMatch(/^M/);
    expect(up.d).not.toBe(down.d);
  });

  it("switching effect, editing a parameter and removing are one step each", () => {
    const s = useEditor.getState();
    const t = createText("heading", 100, 100);
    s.addElement(t);
    const start = past();
    toggleEffect("shadow");
    expect((els()[0] as TextElement).effect.kind).toBe("shadow");
    updateEffect({ blur: 40 }, "fx-blur");
    updateEffect({ blur: 50 }, "fx-blur");
    expect((els()[0] as TextElement).effect).toMatchObject({ kind: "shadow", blur: 50, offset: 20 });
    setCurve(40);
    removeEffect();
    expect(past()).toBe(start + 4);
    undo();
    expect((els()[0] as TextElement).effect).toMatchObject({ kind: "shadow", blur: 50 });
    undo();
    expect((els()[0] as TextElement).curve).toBe(0);
    redo();
    expect((els()[0] as TextElement).curve).toBe(40);
  });

  it("toggles lists in one step", () => {
    const s = useEditor.getState();
    s.addElement(createText("body", 0, 0, "a\nb"));
    const start = past();
    applyList("number");
    const el = els()[0] as TextElement;
    expect(el.listType).toBe("number");
    expect(el.html.startsWith("<ol>")).toBe(true);
    expect(past()).toBe(start + 1);
  });
});

describe("fonts", () => {
  it("ships 30+ curated fonts with pairings that reference them", () => {
    expect(FONT_CATALOGUE.length).toBeGreaterThanOrEqual(30);
    for (const p of FONT_PAIRINGS) {
      expect(findFont(p.heading)).toBeTruthy();
      expect(findFont(p.body)).toBeTruthy();
    }
  });

  it("knows bold/italic availability and nearest weights", () => {
    const pacifico = fontStack("Pacifico");
    expect(displayName(pacifico)).toBe("Pacifico");
    expect(hasBold(pacifico)).toBe(false);
    expect(hasItalic(pacifico)).toBe(false);
    expect(nearestWeight(fontStack("Inter"), 650)).toBeGreaterThanOrEqual(600);
  });

  it("inserts a font combination as one undo step", () => {
    const start = past();
    useEditor.getState().addElements(createPairing(FONT_PAIRINGS[0], 500, 500));
    expect(els()).toHaveLength(3);
    expect(past()).toBe(start + 1);
  });
});

// ---------------------------------------------------------------- brand

describe("brand kit", () => {
  it("validates hex colours", () => {
    expect(normalizeHex("#ABC")).toBe("#aabbcc");
    expect(normalizeHex("12ab34")).toBe("#12ab34");
    expect(normalizeHex("red")).toBeNull();
  });

  it("rejects corrupted or unsafe stored data", () => {
    expect(parseBrandData("not json")).toBeNull();
    const kit = createKit("A");
    const bad = { version: 1, activeKitId: kit.id, kits: [{ ...kit, logos: [{ id: "l", name: "x", src: "javascript:alert(1)", width: 1, height: 1 }] }] };
    expect(parseBrandData(JSON.stringify(bad))).toBeNull();
  });

  it("merges kits last-writer-wins by updatedAt", () => {
    const a = { ...createKit("Local"), updatedAt: "2026-01-01T00:00:00.000Z" };
    const b = { ...a, name: "Remote", updatedAt: "2026-02-01T00:00:00.000Z" };
    const c = createKit("Only remote");
    const merged = mergeBrandKits([a], [b, c]);
    expect(merged.find((k) => k.id === a.id)!.name).toBe("Remote");
    expect(merged).toHaveLength(2);
  });

  it("persists kit edits to localStorage", () => {
    const st = useBrand.getState();
    expect(st.addColor("#123456")).toBe(true);
    expect(st.addColor("nope")).toBe(false);
    const saved = parseBrandData(localStorage.getItem("easel:brand:v1"));
    expect(saved?.kits[0].colors.some((c) => c.hex === "#123456")).toBe(true);
  });

  it("applies a brand colour to the selection in one step", () => {
    const s = useEditor.getState();
    s.addElement(createShape("star", 100, 100));
    s.addElement(createText("body", 300, 300), false);
    s.select(els().map((e) => e.id));
    const start = past();
    applyColor("#abcdef");
    expect((els()[0] as ShapeElement).fill).toBe("#abcdef");
    expect((els()[1] as TextElement).color).toBe("#abcdef");
    expect(past()).toBe(start + 1);
  });
});
