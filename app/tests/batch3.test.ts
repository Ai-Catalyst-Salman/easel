import { beforeEach, describe, expect, it } from "vitest";
import { DocumentSchema, ElementSchema, PageSchema, type FrameElement, type ImageElement } from "@/lib/schema";
import { ADJUST_CONTROLS, FILTER_PRESETS, adjustToCssFilter, blurPx, coverPlacement, fitRect, flipCrop, isFullCrop, panFocus } from "@/lib/imageFilters";
import { aspectBox, beginCrop, commitCrop, moveCropBox, resizeCropBox } from "@/lib/crop";
import { FRAME_MASKS, frameLayout } from "@/lib/frames";
import { TEMPLATES, materializeTemplate, scalePage, searchTemplates } from "@/lib/templates";
import { createFrame, createImage, createText } from "@/lib/factory";
import { parseDocument } from "@/lib/io";
import { driveMediaUrl, isAllowedImageSrc, localMediaStore } from "@/lib/media";
import { getActivePage, undo, useEditor } from "@/store/editor";
import { alignToPage, applyFilterPreset, fillFrame, finishCrop, flip, resetAdjust, setAdjust, setCropRatio, startCrop } from "@/components/editor/imageActions";
import { insertPayloadAt } from "@/components/editor/Stage";
import { applyTemplate } from "@/components/editor/panels/TemplatesPanel";

const els = () => getActivePage().elements;
const past = () => useEditor.temporal.getState().pastStates.length;
const PNG = "data:image/png;base64,iVBORw0KGgo=";

function addImage(natW = 200, natH = 100, box = { x: 100, y: 100, w: 100, h: 100 }): ImageElement {
  const el = { ...createImage(PNG, natW, natH, 0, 0, 4000, 4000), x: box.x, y: box.y, width: box.w, height: box.h };
  useEditor.getState().addElement(el);
  useEditor.temporal.getState().clear();
  return el;
}
const byId = (id: string) => els().find((e) => e.id === id)!;

beforeEach(() => {
  useEditor.getState().newDocument();
  useEditor.temporal.getState().clear();
});

// ---------------------------------------------------------------- schema

describe("schema (batch 3, backwards compatible)", () => {
  it("parses an M1 image element and fills every new default", () => {
    const r = ElementSchema.parse({ id: "i1", type: "image", x: 0, y: 0, width: 10, height: 10, src: PNG, fit: "contain", cornerRadius: 4 }) as ImageElement;
    expect(r.flipX).toBe(false);
    expect(r.flipY).toBe(false);
    expect(isFullCrop(r.crop)).toBe(true);
    expect(r.adjust).toEqual({ brightness: 0, contrast: 0, saturation: 0, hue: 0, blur: 0, grayscale: 0, sepia: 0 });
    expect(r.filter).toBe("none");
    expect(r.borderWidth).toBe(0);
    expect(r.borderStyle).toBe("solid");
    expect(r.naturalWidth).toBeUndefined();
  });

  it("parses frames with and without an image fill", () => {
    const empty = ElementSchema.parse({ id: "f1", type: "frame", x: 0, y: 0, width: 100, height: 100, mask: "arch" }) as FrameElement;
    expect(empty.image).toBeUndefined();
    expect(empty.placeholder).toBe("#d4d4d8");
    const filled = ElementSchema.parse({ id: "f2", type: "frame", x: 0, y: 0, width: 100, height: 100, mask: "phone", image: { src: PNG, naturalWidth: 10, naturalHeight: 20 } }) as FrameElement;
    expect(filled.image).toMatchObject({ scale: 1, focusX: 0.5, focusY: 0.5, filter: "none" });
  });

  it("rejects out-of-range adjust values and unknown masks", () => {
    expect(ElementSchema.safeParse({ id: "i", type: "image", x: 0, y: 0, width: 1, height: 1, src: PNG, adjust: { brightness: 500 } }).success).toBe(false);
    expect(ElementSchema.safeParse({ id: "f", type: "frame", x: 0, y: 0, width: 1, height: 1, mask: "blob" }).success).toBe(false);
  });

  it("rejects unsafe frame image sources on import but accepts the Drive media route", () => {
    const doc = (src: string) =>
      JSON.stringify({
        schemaVersion: 1,
        id: "d",
        title: "t",
        createdAt: "x",
        updatedAt: "x",
        size: { width: 100, height: 100 },
        pages: [{ id: "p", elements: [{ id: "f", type: "frame", x: 0, y: 0, width: 10, height: 10, mask: "circle", image: { src, naturalWidth: 1, naturalHeight: 1 } }] }],
      });
    expect(parseDocument(doc("javascript:alert(1)")).ok).toBe(false);
    expect(parseDocument(doc(driveMediaUrl("1AbC_d-9"))).ok).toBe(true);
    expect(parseDocument(doc("/api/drive/media/../secrets")).ok).toBe(false);
  });
});

// ---------------------------------------------------------------- media seam

describe("media store", () => {
  it("accepts data, blob, http(s) and Drive sources only", () => {
    expect(isAllowedImageSrc(PNG)).toBe(true);
    expect(isAllowedImageSrc("blob:http://x/1")).toBe(true);
    expect(isAllowedImageSrc("https://example.com/a.jpg")).toBe(true);
    expect(isAllowedImageSrc(driveMediaUrl("abc"))).toBe(true);
    expect(isAllowedImageSrc("data:text/html,<script>")).toBe(false);
    expect(isAllowedImageSrc("file:///etc/passwd")).toBe(false);
  });
  it("local store refuses non-image files", async () => {
    await expect(localMediaStore.put(new File(["x"], "a.txt", { type: "text/plain" }))).rejects.toThrow(/Not an image/);
  });
});

// ---------------------------------------------------------------- filters

describe("filter pipeline", () => {
  it("emits nothing for defaults and standard functions only otherwise", () => {
    expect(adjustToCssFilter({ brightness: 0, contrast: 0, saturation: 0, hue: 0, blur: 0, grayscale: 0, sepia: 0 })).toBeUndefined();
    const css = adjustToCssFilter({ brightness: 20, contrast: -50, saturation: 100, hue: 90, blur: 50, grayscale: 100, sepia: 25 }, 400)!;
    expect(css).toBe("brightness(1.2) contrast(0.5) saturate(2) hue-rotate(90deg) grayscale(1) sepia(0.25) blur(8px)");
    expect(css).not.toMatch(/url\(/);
  });
  it("scales blur with the element size", () => {
    expect(blurPx(100, 1000)).toBe(40);
    expect(blurPx(100, 500)).toBe(20);
  });
  it("has 8 distinct presets whose values are in range", () => {
    expect(FILTER_PRESETS).toHaveLength(8);
    expect(new Set(FILTER_PRESETS.map((p) => p.id)).size).toBe(8);
    for (const p of FILTER_PRESETS)
      for (const c of ADJUST_CONTROLS) {
        expect(p.adjust[c.key]).toBeGreaterThanOrEqual(c.min);
        expect(p.adjust[c.key]).toBeLessThanOrEqual(c.max);
      }
  });
  it("covers the 7 requested sliders", () => {
    expect(ADJUST_CONTROLS.map((c) => c.key).sort()).toEqual(["blur", "brightness", "contrast", "grayscale", "hue", "saturation", "sepia"]);
  });
});

describe("image actions are single undo steps", () => {
  it("filter preset, reset, flip", () => {
    const el = addImage();
    useEditor.getState().select([el.id]);
    applyFilterPreset("noir");
    expect(past()).toBe(1);
    expect((byId(el.id) as ImageElement).filter).toBe("noir");
    expect((byId(el.id) as ImageElement).adjust.grayscale).toBe(100);
    flip("x");
    expect((byId(el.id) as ImageElement).flipX).toBe(true);
    expect(past()).toBe(2);
    resetAdjust();
    expect((byId(el.id) as ImageElement).adjust.grayscale).toBe(0);
    undo();
    undo();
    expect((byId(el.id) as ImageElement).flipX).toBe(false);
    expect((byId(el.id) as ImageElement).filter).toBe("noir");
    undo();
    expect((byId(el.id) as ImageElement).filter).toBe("none");
  });

  it("setAdjust coalesces repeated slider edits and clears the preset", () => {
    const el = addImage();
    useEditor.getState().select([el.id]);
    applyFilterPreset("pop");
    setAdjust("brightness", 10);
    setAdjust("brightness", 20);
    setAdjust("brightness", 30);
    expect(past()).toBe(2);
    expect((byId(el.id) as ImageElement).adjust.brightness).toBe(30);
    expect((byId(el.id) as ImageElement).filter).toBe("none");
  });

  it("applies to images inside frames", () => {
    const f = createFrame("circle", 200, 200);
    useEditor.getState().addElement(f);
    fillFrame(f.id, { src: PNG, width: 40, height: 20 });
    useEditor.getState().select([f.id]);
    applyFilterPreset("retro");
    flip("y");
    const got = byId(f.id) as FrameElement;
    expect(got.image?.filter).toBe("retro");
    expect(got.image?.flipY).toBe(true);
  });

  it("alignToPage moves the selection in one step", () => {
    const el = addImage();
    useEditor.getState().select([el.id]);
    alignToPage("right");
    expect(byId(el.id).x).toBe(useEditor.getState().doc.size.width - 100);
    alignToPage("middle");
    expect(byId(el.id).y).toBe((useEditor.getState().doc.size.height - 100) / 2);
    expect(past()).toBe(2);
  });
});

// ---------------------------------------------------------------- crop

describe("crop geometry", () => {
  const img = (over: Partial<ImageElement> = {}) => ({ ...createImage(PNG, 200, 100, 0, 0, 4000, 4000), x: 100, y: 100, width: 100, height: 100, ...over }) as ImageElement;

  it("starts from what is visible: cover shows the centre", () => {
    const { frame, box } = beginCrop(img(), 200, 100);
    expect(frame).toEqual({ x: -50, y: 0, width: 200, height: 100 });
    expect(box).toEqual({ x: 0, y: 0, width: 100, height: 100 });
  });

  it("commits a crop window in source space and keeps the box on the page", () => {
    const el = img();
    const patch = commitCrop(el, { x: -50, y: 0, width: 200, height: 100 }, { x: -50, y: 0, width: 100, height: 100 });
    expect(patch.crop).toEqual({ x: 0, y: 0, width: 0.5, height: 1 });
    expect(patch).toMatchObject({ x: 50, y: 100, width: 100, height: 100 });
  });

  it("maps flipped crops back to source coordinates", () => {
    const patch = commitCrop(img({ flipX: true }), { x: -50, y: 0, width: 200, height: 100 }, { x: -50, y: 0, width: 100, height: 100 });
    expect(patch.crop.x).toBe(0.5);
    const back = flipCrop(flipCrop({ x: 0.1, y: 0.2, width: 0.3, height: 0.4 }, true, true), true, true);
    expect(back.x).toBeCloseTo(0.1);
    expect(back.y).toBeCloseTo(0.2);
    expect(back.width).toBeCloseTo(0.3);
  });

  it("is rotation-aware", () => {
    const el = img({ rotation: 90 });
    const patch = commitCrop(el, { x: 0, y: 0, width: 100, height: 100 }, { x: 50, y: 0, width: 50, height: 100 });
    // local centre offset (+25, 0) rotated by 90° -> page offset (0, +25)
    expect(patch.x + patch.width / 2).toBeCloseTo(150);
    expect(patch.y + patch.height / 2).toBeCloseTo(175);
  });

  it("box moves and resizes stay inside the image, with optional aspect", () => {
    const frame = { x: 0, y: 0, width: 200, height: 100 };
    expect(moveCropBox({ x: 10, y: 10, width: 50, height: 50 }, 500, 500, frame)).toEqual({ x: 150, y: 50, width: 50, height: 50 });
    const r = resizeCropBox({ x: 50, y: 25, width: 50, height: 50 }, 1, 1, 400, 400, frame, 1);
    expect(r.width / r.height).toBeCloseTo(1);
    expect(r.x + r.width).toBeLessThanOrEqual(200 + 1e-6);
    expect(r.y + r.height).toBeLessThanOrEqual(100 + 1e-6);
    const free = resizeCropBox({ x: 50, y: 25, width: 50, height: 50 }, -1, 0, -1000, 0, frame, null);
    expect(free.x).toBe(0);
    expect(aspectBox({ x: 0, y: 0, width: 200, height: 100 }, frame, 1)).toEqual({ x: 50, y: 0, width: 100, height: 100 });
  });

  it("fitRect contain letterboxes and fill stretches", () => {
    expect(fitRect("contain", 200, 100, 100, 100)).toEqual({ x: 0, y: 25, width: 100, height: 50 });
    expect(fitRect("fill", 200, 100, 100, 100)).toEqual({ x: 0, y: 0, width: 100, height: 100 });
  });

  it("crop session: 1:1 ratio then Done is one undo step; Cancel changes nothing", async () => {
    const el = addImage(200, 100, { x: 100, y: 100, w: 200, h: 100 });
    await startCrop(el.id);
    expect(useEditor.getState().crop?.id).toBe(el.id);
    expect(useEditor.getState().sidePanel).toBe("crop");
    setCropRatio("1:1");
    finishCrop(true);
    const got = byId(el.id) as ImageElement;
    expect(got.width).toBeCloseTo(got.height);
    expect(got.crop.width).toBeCloseTo(0.5);
    expect(past()).toBe(1);
    expect(useEditor.getState().crop).toBeNull();

    await startCrop(el.id);
    setCropRatio("16:9");
    finishCrop(false);
    expect(past()).toBe(1);
    undo();
    expect(isFullCrop((byId(el.id) as ImageElement).crop)).toBe(true);
  });
});

// ---------------------------------------------------------------- frames

describe("frames", () => {
  it("every mask yields a hole inside its box and a clip path", () => {
    for (const m of FRAME_MASKS) {
      const L = frameLayout(m.mask, m.width, m.height);
      expect(L.clip.length).toBeGreaterThan(10);
      expect(L.hole.x).toBeGreaterThanOrEqual(0);
      expect(L.hole.y).toBeGreaterThanOrEqual(0);
      expect(L.hole.x + L.hole.width).toBeLessThanOrEqual(m.width + 1e-6);
      expect(L.hole.y + L.hole.height).toBeLessThanOrEqual(m.height + 1e-6);
    }
    expect(FRAME_MASKS.map((m) => m.mask)).toEqual(["circle", "rounded", "arch", "hexagon", "star", "polaroid", "laptop", "phone"]);
  });

  it("cover placement always covers the hole; pan clamps the focal point", () => {
    const hole = { x: 10, y: 10, width: 100, height: 100 };
    const r = coverPlacement(400, 200, hole, 1.5, 0, 1);
    expect(r.x).toBeLessThanOrEqual(hole.x);
    expect(r.y + r.height).toBeGreaterThanOrEqual(hole.y + hole.height - 1e-6);
    expect(r.x + r.width).toBeGreaterThanOrEqual(hole.x + hole.width);
    const f = panFocus(400, 200, hole, 1, 0.5, 0.5, -10000, 0);
    expect(f.focusX).toBe(1);
    expect(f.focusY).toBe(0.5);
  });

  it("dropping an image on a frame fills it (one step) instead of adding an element", async () => {
    const f = createFrame("arch", 500, 500);
    useEditor.getState().addElement(f);
    useEditor.temporal.getState().clear();
    const n = els().length;
    await insertPayloadAt({ kind: "image", src: PNG, width: 30, height: 60 }, 500, 500);
    expect(els().length).toBe(n);
    expect((byId(f.id) as FrameElement).image?.src).toBe(PNG);
    expect(past()).toBe(1);
    await insertPayloadAt({ kind: "image", src: PNG, width: 30, height: 60 }, 5, 5);
    expect(els().length).toBe(n + 1);
  });

  it("frame insert payload creates a frame element", async () => {
    await insertPayloadAt({ kind: "frame", mask: "polaroid" }, 300, 300);
    const last = els().at(-1) as FrameElement;
    expect(last.type).toBe("frame");
    expect(last.mask).toBe("polaroid");
    expect(last.chrome).toBe("#ffffff");
  });
});

// ---------------------------------------------------------------- templates

describe("templates", () => {
  it("ships 10 original templates including 3 multi-page event templates", () => {
    expect(TEMPLATES).toHaveLength(10);
    const events = ["Luxury Event Pitch Deck", "Moodboard & Decor Concept", "Corporate Event Proposal"].map((n) => TEMPLATES.find((t) => t.name === n)!);
    for (const t of events) {
      expect(t.categories).toContain("Events");
      expect(t.build().length).toBeGreaterThan(2);
    }
    const kinds = new Set(TEMPLATES.flatMap((t) => t.categories));
    for (const k of ["Social", "Posters", "Flyers", "Presentations", "Resumes"]) expect(kinds.has(k as never)).toBe(true);
  });

  it("every page validates, sanitizes, and stays inside its page", () => {
    for (const t of TEMPLATES) {
      const pages = materializeTemplate(t, t);
      for (const p of pages) {
        expect(PageSchema.safeParse(p).success).toBe(true);
        for (const e of p.elements) {
          if (e.type === "text") expect(e.html).not.toMatch(/<script|on\w+=/i);
          expect(e.x).toBeLessThan(t.width);
          expect(e.y).toBeLessThan(t.height);
        }
      }
      const ids = pages.flatMap((p) => [p.id, ...p.elements.map((e) => e.id)]);
      expect(new Set(ids).size).toBe(ids.length);
    }
  });

  it("search filters by words and category", () => {
    expect(searchTemplates("", "Events").length).toBeGreaterThanOrEqual(3);
    expect(searchTemplates("wedding").map((t) => t.id)).toContain("wedding-invitation");
    expect(searchTemplates("resume", "Posters")).toHaveLength(0);
    expect(searchTemplates("zzz-nothing")).toHaveLength(0);
  });

  it("scalePage scales uniformly and centres", () => {
    const p = PageSchema.parse({ id: "p", elements: [{ ...createText("heading", 0, 0, "Hi"), x: 0, y: 0, width: 100, height: 50, fontSize: 40 }] });
    const out = scalePage(p, { width: 1000, height: 1000 }, { width: 2000, height: 1000 });
    const t = out.elements[0];
    expect(t.x).toBe(500);
    expect(t.width).toBe(100);
    expect(t.type === "text" && t.fontSize).toBe(40);
    const half = scalePage(p, { width: 1000, height: 1000 }, { width: 500, height: 500 }).elements[0];
    expect(half.type === "text" && half.fontSize).toBe(20);
  });

  it("apply all pages on a blank design adopts the size, as one undo step", async () => {
    const t = TEMPLATES.find((x) => x.id === "luxury-event-pitch")!;
    await applyTemplate(t, "all-replace");
    const s = useEditor.getState();
    expect(s.doc.pages).toHaveLength(5);
    expect(s.doc.size).toEqual({ width: 1920, height: 1080 });
    expect(past()).toBe(1);
    undo();
    expect(useEditor.getState().doc.pages).toHaveLength(1);
  });

  it("add all / single page on a non-blank design scale to the current size", async () => {
    useEditor.getState().setPageSize(1080, 1080);
    useEditor.getState().addElement(createText("body", 100, 100, "keep me"));
    useEditor.temporal.getState().clear();
    const t = TEMPLATES.find((x) => x.id === "corporate-event-proposal")!;
    await applyTemplate(t, "all-append");
    expect(useEditor.getState().doc.pages).toHaveLength(6);
    expect(useEditor.getState().doc.size).toEqual({ width: 1080, height: 1080 });
    expect(past()).toBe(1);
    // Every scaled element sits inside the 1080 page horizontally.
    for (const e of useEditor.getState().doc.pages[1].elements) expect(e.x + e.width).toBeLessThanOrEqual(1080 + 1);
    undo();
    expect(useEditor.getState().doc.pages).toHaveLength(1);

    useEditor.getState().setActivePage(useEditor.getState().doc.pages[0].id);
    await applyTemplate(t, { page: 2 });
    expect(useEditor.getState().doc.pages).toHaveLength(2);
    expect(useEditor.getState().doc.pages[0].elements[0].type).toBe("text");
    await applyTemplate(t, { page: 0, replace: true });
    expect(useEditor.getState().doc.pages).toHaveLength(2);
  });

  it("documents with frames and edited images round-trip through the schema", () => {
    const s = useEditor.getState();
    const f = createFrame("hexagon", 300, 300);
    s.addElement(f);
    fillFrame(f.id, { src: PNG, width: 10, height: 10 });
    s.addElement({ ...createImage(PNG, 10, 10, 50, 50, 1000, 1000), flipX: true, borderWidth: 4, borderStyle: "dots", crop: { x: 0.1, y: 0.1, width: 0.5, height: 0.5 } });
    const doc = useEditor.getState().doc;
    expect(DocumentSchema.parse(JSON.parse(JSON.stringify(doc)))).toEqual(doc);
  });
});
