import { beforeEach, describe, expect, it } from "vitest";
import JSZip from "jszip";
import { PDFDocument } from "pdf-lib";
import { DocumentSchema, type EditorDocument, type EditorElement, type ShapeElement, type TextElement } from "@/lib/schema";
import {
  base64FromBytes,
  buildPdf,
  buildPptx,
  buildZip,
  cssColorToHex,
  describePages,
  htmlToParagraphs,
  parsePageRange,
  pngSize,
  pptxPlan,
  rasterPad,
  sniff,
} from "@/lib/exportFormats";
import { codePointsOf, faceCovers, inlineFaceUrls, parseFontFaces, parseUnicodeRange, selectFaces } from "@/lib/fontEmbed";
import { DOC_STORAGE_KEY, PREVIEW_STORAGE_KEY, driveViewSource, localViewSource, previewViewSource, viewSourceFor, writePreviewSnapshot } from "@/lib/viewSource";
import { PDF_PRESETS, exportDesign } from "@/lib/export";
import { safeScale } from "@/lib/render";
import { createFrame, createImage, createShape, createText } from "@/lib/factory";
import { serializeDocument } from "@/lib/io";

const b64 = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
const PNG_B64 = "iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAYAAABytg0kAAAAFklEQVR4nGP8z8DwnwEIGBmhNAMDAwA7aQQBkTtF3QAAAABJRU5ErkJggg==";
const PNG = b64(PNG_B64);
const JPG = b64("/9j/4AAQSkZJRgABAQEASABIAAD/2wBDAP//////////////////////////////////////////////////////////////////////////////////////wgALCAABAAEBAREA/8QAFBABAAAAAAAAAAAAAAAAAAAAAP/aAAgBAQABPxA=");
const ascii = (s: string) => new TextEncoder().encode(s);

function makeDoc(elements: EditorElement[], extra: Partial<EditorDocument["pages"][number]> = {}): EditorDocument {
  return DocumentSchema.parse({
    schemaVersion: 1,
    id: "doc",
    title: "Gala Deck",
    createdAt: "2026-12-12T00:00:00Z",
    updatedAt: "2026-12-12T00:00:00Z",
    size: { width: 1920, height: 1080 },
    pages: [
      { id: "p1", title: "Cover", background: "#fdf8ee", notes: "Welcome everyone", elements, ...extra },
      { id: "p2", title: "Second", background: "#ffffff", elements: [] },
    ],
  });
}

const text = (html: string, over: Partial<TextElement> = {}): TextElement => ({ ...createText("body", 100, 100, "x"), html, x: 100, y: 120, width: 600, height: 80, ...over });

// ---------------------------------------------------------------- signatures

describe("file signatures", () => {
  it("sniffs PNG, JPG, PDF and ZIP magic bytes", () => {
    expect(sniff(PNG)).toBe("png");
    expect(sniff(JPG)).toBe("jpg");
    expect(sniff(ascii("%PDF-1.7\n"))).toBe("pdf");
    expect(sniff(new Uint8Array([0x50, 0x4b, 0x03, 0x04, 0]))).toBe("zip");
    expect(sniff(ascii("hello"))).toBeNull();
  });
  it("reads PNG dimensions from IHDR", () => {
    expect(pngSize(PNG)).toEqual({ width: 2, height: 2 });
    expect(pngSize(JPG)).toBeNull();
  });
  it("base64 round-trips bytes", () => {
    expect(base64FromBytes(PNG)).toBe(PNG_B64);
  });
});

// ---------------------------------------------------------------- PDF / ZIP

describe("PDF builder", () => {
  it("writes a valid multi-page PDF sized px × 0.75 pt", async () => {
    const bytes = await buildPdf(
      [
        { bytes: JPG, kind: "jpg", width: 1920, height: 1080 },
        { bytes: PNG, kind: "png", width: 1920, height: 1080 },
      ],
      { title: "Gala Deck" },
    );
    expect(sniff(bytes)).toBe("pdf");
    expect(new TextDecoder().decode(bytes.slice(-6))).toMatch(/%%EOF/);
    const pdf = await PDFDocument.load(bytes);
    expect(pdf.getPageCount()).toBe(2);
    expect(pdf.getPage(0).getSize()).toEqual({ width: 1440, height: 810 });
    expect(pdf.getTitle()).toBe("Gala Deck");
  });
  it("accepts views that do not start at offset 0", async () => {
    const big = new Uint8Array(JPG.length + 7);
    big.set(JPG, 7);
    const bytes = await buildPdf([{ bytes: big.subarray(7), kind: "jpg", width: 100, height: 100 }], { title: "" });
    expect((await PDFDocument.load(bytes)).getPageCount()).toBe(1);
  });
  it("compressed preset is lighter than print", () => {
    expect(PDF_PRESETS.compressed.scale).toBeLessThan(PDF_PRESETS.print.scale);
    expect(PDF_PRESETS.compressed.quality).toBeLessThan(PDF_PRESETS.print.quality);
  });
});

describe("ZIP builder", () => {
  it("bundles page images with intact headers", async () => {
    const zipBytes = await buildZip([
      { name: "deck-01.png", bytes: PNG },
      { name: "deck-02.jpg", bytes: JPG },
    ]);
    expect(sniff(zipBytes)).toBe("zip");
    const zip = await JSZip.loadAsync(zipBytes);
    expect(Object.keys(zip.files).sort()).toEqual(["deck-01.png", "deck-02.jpg"]);
    expect(sniff(await zip.file("deck-01.png")!.async("uint8array"))).toBe("png");
    expect(sniff(await zip.file("deck-02.jpg")!.async("uint8array"))).toBe("jpg");
  });
});

// ---------------------------------------------------------------- rich text + colours

describe("rich text to PPTX runs", () => {
  it("splits blocks and keeps inline styles", () => {
    const p = htmlToParagraphs('<div>Hello <b>bold</b> <span style="color: rgb(255, 0, 0)">red</span></div><div><i>second</i></div>');
    expect(p).toHaveLength(2);
    expect(p[0].runs.map((r) => r.text).join("")).toBe("Hello bold red");
    expect(p[0].runs.find((r) => r.text === "bold")?.bold).toBe(true);
    expect(p[0].runs.find((r) => r.text === "red")?.color).toBe("FF0000");
    expect(p[1].runs[0]).toMatchObject({ text: "second", italic: true });
  });
  it("maps lists and line breaks", () => {
    const p = htmlToParagraphs("Intro<br>Line two<ul><li>One</li><li>Two</li></ul><ol><li>First</li></ol>");
    expect(p.map((x) => [x.runs.map((r) => r.text).join(""), x.list])).toEqual([
      ["Intro", "none"],
      ["Line two", "none"],
      ["One", "bullet"],
      ["Two", "bullet"],
      ["First", "number"],
    ]);
  });
  it("strips unsafe markup before parsing", () => {
    const p = htmlToParagraphs('<img src=x onerror="alert(1)">Safe<script>alert(1)</script>');
    expect(p.flatMap((x) => x.runs.map((r) => r.text)).join("")).toBe("Safe");
  });
  it("converts CSS colours to PPTX hex + alpha", () => {
    expect(cssColorToHex("#abc")).toEqual({ hex: "AABBCC", alpha: 1 });
    expect(cssColorToHex("#11223380")?.alpha).toBeCloseTo(0.5, 1);
    expect(cssColorToHex("rgba(0, 128, 255, 0.25)")).toEqual({ hex: "0080FF", alpha: 0.25 });
    expect(cssColorToHex("transparent")?.alpha).toBe(0);
    expect(cssColorToHex("hsl(10 20% 30%)")).toBeNull();
  });
});

// ---------------------------------------------------------------- PPTX

describe("PPTX builder", () => {
  it("plans editable text, native shapes and picture fallbacks", () => {
    const shape = (p: Partial<ShapeElement>) => ({ ...createShape("rect", 0, 0), ...p }) as ShapeElement;
    expect(pptxPlan(text("<div>Hi</div>"))).toEqual({ kind: "text" });
    expect(pptxPlan(text("<div>Hi</div>", { curve: 40 }))).toEqual({ kind: "image" });
    expect(pptxPlan(text("<div>Hi</div>", { effect: { kind: "neon", intensity: 50 } }))).toEqual({ kind: "image" });
    expect(pptxPlan(text("<div>Hi</div>", { effect: { kind: "shadow", direction: -45, offset: 20, blur: 10, opacity: 30, color: "#000000" } }))).toEqual({ kind: "text" });
    expect(pptxPlan(shape({ shape: "rect", cornerRadius: 0 }))).toEqual({ kind: "shape", shape: "rect" });
    expect(pptxPlan(shape({ shape: "rect", cornerRadius: 12 }))).toEqual({ kind: "shape", shape: "roundRect" });
    expect(pptxPlan(shape({ shape: "ellipse" }))).toEqual({ kind: "shape", shape: "ellipse" });
    expect(pptxPlan(shape({ shape: "star" }))).toEqual({ kind: "image" });
    expect(pptxPlan(shape({ shape: "rect", gradient: { type: "linear", angle: 0, stops: [{ offset: 0, color: "#000" }, { offset: 1, color: "#fff" }] } }))).toEqual({ kind: "image" });
    expect(pptxPlan(shape({ shape: "line", startCap: "square" }))).toEqual({ kind: "image" });
    expect(pptxPlan(createImage("data:image/png;base64,x", 10, 10, 0, 0, 100, 100))).toEqual({ kind: "image" });
    expect(rasterPad(shape({ width: 100, height: 50 }))).toBeGreaterThanOrEqual(8);
  });

  it("writes an editable deck: text boxes, shapes, pictures, notes, slide size", async () => {
    const els: EditorElement[] = [
      text("<div>Hello <b>Gala</b></div><ul><li>Dinner</li><li>Music</li></ul>", { fontFamily: '"Playfair Display", Georgia, serif', fontSize: 48, color: "#112233", rotation: 5 }),
      { ...createShape("rect", 0, 0), x: 10, y: 10, width: 300, height: 100, fill: "#c9a96e", cornerRadius: 0 } as ShapeElement,
      { ...createShape("rect", 0, 0), x: 10, y: 200, width: 300, height: 100, fill: "#000000", cornerRadius: 20 } as ShapeElement,
      { ...createShape("ellipse", 0, 0), x: 400, y: 10, width: 100, height: 100, fill: "#ff0000" } as ShapeElement,
      { ...createShape("arrow", 0, 0), x: 400, y: 300, width: 200, height: 20, stroke: "#333333", strokeWidth: 4 } as ShapeElement,
      { ...createShape("star", 0, 0), x: 700, y: 10, width: 100, height: 100 } as ShapeElement,
      createImage("data:image/png;base64,AAAA", 10, 10, 900, 500, 1920, 1080),
      createFrame("circle", 1200, 500),
      text("<div>Curved</div>", { curve: 50 }),
    ];
    const doc = makeDoc(els);
    const rasterized: string[] = [];
    const bytes = await buildPptx(doc, [0, 1], {
      element: async (el, pad) => {
        expect(pad).toBe(rasterPad(el));
        rasterized.push(el.type);
        return PNG_B64;
      },
      background: async () => PNG_B64,
    });
    expect(sniff(bytes)).toBe("zip");
    const zip = await JSZip.loadAsync(bytes);
    const names = Object.keys(zip.files);
    expect(names).toContain("ppt/presentation.xml");
    expect(names.filter((n) => /^ppt\/slides\/slide\d+\.xml$/.test(n))).toHaveLength(2);
    expect(rasterized.sort()).toEqual(["frame", "image", "shape", "text"]);
    expect(names.filter((n) => n.startsWith("ppt/media/") && !zip.files[n].dir)).toHaveLength(4);

    const pres = await zip.file("ppt/presentation.xml")!.async("string");
    expect(pres).toMatch(/<p:sldSz cx="18288000" cy="10287000"/);
    const slide = await zip.file("ppt/slides/slide1.xml")!.async("string");
    expect(slide).toContain("<a:t>Hello </a:t>");
    expect(slide).toMatch(/b="1"[^>]*>(?:(?!<\/a:r>)[\s\S])*<a:t>Gala<\/a:t>/);
    expect(slide).toContain("<a:t>Dinner</a:t>");
    expect(slide).toMatch(/<a:buChar/);
    expect(slide).toContain('typeface="Playfair Display"');
    for (const g of ["rect", "roundRect", "ellipse", "line"]) expect(slide).toContain(`prst="${g}"`);
    expect(slide).toMatch(/tailEnd type="triangle"/);
    expect(slide).toMatch(/srgbClr val="C9A96E"/i);
    expect(slide).toMatch(/rot="300000"/); // 5° in 60000ths
    const notes = names.filter((n) => /notesSlides\/notesSlide\d+\.xml$/.test(n));
    const allNotes = (await Promise.all(notes.map((n) => zip.file(n)!.async("string")))).join("");
    expect(allNotes).toContain("Welcome everyone");
  });

  it("rasterizes a non-colour page background", async () => {
    const doc = makeDoc([], { background: "linear-gradient(red, blue)" });
    let bgCalls = 0;
    const bytes = await buildPptx(doc, [0], {
      element: async () => PNG_B64,
      background: async () => {
        bgCalls++;
        return PNG_B64;
      },
    });
    expect(bgCalls).toBe(1);
    expect(sniff(bytes)).toBe("zip");
  });
});

// ---------------------------------------------------------------- page selection

describe("page selection", () => {
  it("describes selections compactly", () => {
    expect(describePages([0, 1, 2, 3, 4], 5)).toBe("All pages (5)");
    expect(describePages([0, 1, 2, 4], 6)).toBe("Pages 1–3, 5");
    expect(describePages([3], 6)).toBe("Page 4");
    expect(describePages([], 6)).toBe("No pages");
    expect(describePages([0], 1)).toBe("Page 1");
  });
  it("parses typed ranges", () => {
    expect(parsePageRange("1-3, 5", 6)).toEqual([0, 1, 2, 4]);
    expect(parsePageRange("4-2; 9, x", 6)).toEqual([1, 2, 3]);
  });
});

// ---------------------------------------------------------------- fonts

const GOOGLE_CSS = `
/* latin-ext */
@font-face {
  font-family: 'Playfair Display';
  font-style: normal;
  font-weight: 400 900;
  font-display: swap;
  src: url(https://fonts.gstatic.com/s/pf/latinext.woff2) format('woff2');
  unicode-range: U+0100-02BA, U+02BD-02C5, U+1E00-1EFF;
}
/* latin */
@font-face {
  font-family: 'Playfair Display';
  font-style: normal;
  font-weight: 400 900;
  src: url(https://fonts.gstatic.com/s/pf/latin.woff2) format('woff2');
  unicode-range: U+0000-00FF, U+0131, U+2000-206F;
}
/* latin italic */
@font-face {
  font-family: 'Playfair Display';
  font-style: italic;
  font-weight: 400;
  src: url(https://fonts.gstatic.com/s/pf/latin-italic.woff2) format('woff2');
  unicode-range: U+0000-00FF;
}`;

describe("font embedding", () => {
  it("parses unicode ranges including wildcards", () => {
    expect(parseUnicodeRange("U+0000-00FF, U+0131, U+4??")).toEqual([
      [0, 255],
      [0x131, 0x131],
      [0x400, 0x4ff],
    ]);
  });
  it("keeps only faces whose style, weight and characters are used", () => {
    const faces = parseFontFaces(GOOGLE_CSS);
    expect(faces).toHaveLength(3);
    expect(faces[0]).toMatchObject({ family: "Playfair Display", style: "normal", weight: [400, 900] });
    const picked = selectFaces(faces, [{ weight: 700, italic: false }], codePointsOf("Hello Gala"));
    expect(picked.map((f) => f.urls[0])).toEqual(["https://fonts.gstatic.com/s/pf/latin.woff2"]);
    expect(selectFaces(faces, [{ weight: 400, italic: false }], codePointsOf("Łódź")).map((f) => f.urls[0])).toContain("https://fonts.gstatic.com/s/pf/latinext.woff2");
    expect(selectFaces(faces, [{ weight: 700, italic: true }], codePointsOf("x")).map((f) => f.style)).toEqual(["italic"]);
    expect(faceCovers({ ranges: [] }, [0x4e00])).toBe(true);
  });
  it("inlines face URLs as data URLs", () => {
    const [f] = parseFontFaces(GOOGLE_CSS);
    const css = inlineFaceUrls(f, new Map([[f.urls[0], "data:font/woff2;base64,AAAA"]]));
    expect(css).toContain('url("data:font/woff2;base64,AAAA")');
    expect(css).not.toContain("gstatic");
  });
});

// ---------------------------------------------------------------- view-only sources

describe("view-only sources", () => {
  beforeEach(() => localStorage.clear());

  it("loads the local autosave and the Share preview snapshot", async () => {
    const doc = makeDoc([text("<div>Saved</div>")]);
    localStorage.setItem(DOC_STORAGE_KEY, serializeDocument(doc));
    expect((await localViewSource().load()).title).toBe("Gala Deck");
    const url = writePreviewSnapshot({ ...doc, title: "Preview copy" }, "http://localhost:3101");
    expect(url).toBe("http://localhost:3101/view?preview=1");
    expect(localStorage.getItem(PREVIEW_STORAGE_KEY)).toContain("Preview copy");
    expect((await previewViewSource().load()).title).toBe("Preview copy");
  });

  it("re-validates and sanitizes on load", async () => {
    const doc = makeDoc([text('<div>Hi<img src=x onerror="alert(1)"></div>')]);
    localStorage.setItem(PREVIEW_STORAGE_KEY, JSON.stringify(doc));
    const loaded = await previewViewSource().load();
    const el = loaded.pages[0].elements[0] as TextElement;
    expect(el.html).not.toMatch(/onerror/);
    localStorage.setItem(PREVIEW_STORAGE_KEY, "{not json");
    await expect(previewViewSource().load()).rejects.toThrow(/could not be read/);
    await expect(localViewSource().load()).rejects.toThrow(/No saved design/);
  });

  it("routes ?preview=1, the default and the Batch 5 Drive seam", async () => {
    expect(viewSourceFor("?preview=1").id).toBe(`local:${PREVIEW_STORAGE_KEY}`);
    expect(viewSourceFor("").id).toBe(`local:${DOC_STORAGE_KEY}`);
    expect(viewSourceFor("?preview=1", "abc").id).toBe("drive:abc");
    await expect(driveViewSource("abc").load()).rejects.toThrow(/Batch 5/);
  });
});

// ---------------------------------------------------------------- orchestration

describe("export orchestration", () => {
  it("exports the JSON backup losslessly", async () => {
    const doc = makeDoc([text("<div>Backup</div>")]);
    const res = await exportDesign(doc, { format: "json", pages: [] });
    expect(res.filename).toBe("gala-deck.json");
    const parsed = DocumentSchema.parse(JSON.parse(await res.blob.text()));
    expect(parsed).toEqual(doc);
  });
  it("refuses an empty page selection for raster formats", async () => {
    await expect(exportDesign(makeDoc([]), { format: "png", pages: [] })).rejects.toThrow(/at least one page/);
  });
  it("caps the render scale to browser canvas limits", () => {
    expect(safeScale(1920, 1080, 2)).toBe(2);
    expect(safeScale(1920, 1080, 3)).toBe(3);
    expect(safeScale(8000, 8000, 3)).toBeLessThan(1.5);
    expect(8000 * safeScale(8000, 8000, 3)).toBeLessThanOrEqual(16000);
  });
});
