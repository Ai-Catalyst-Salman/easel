import { describe, expect, it } from "vitest";
import { parseDocument, serializeDocument, parseClipboardElements, CLIPBOARD_TEXT_PREFIX } from "@/lib/io";
import { createDocument, createImage, createShape, createText } from "@/lib/factory";
import { sanitizeHtml } from "@/lib/sanitize";

describe("document JSON round-trip", () => {
  it("exports and re-imports a document unchanged", () => {
    const doc = createDocument();
    doc.pages[0].elements.push(createText("heading", 960, 540), createShape("arrow", 100, 100));
    const r = parseDocument(serializeDocument(doc));
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.doc).toEqual(doc);
  });

  it("rejects invalid JSON and schema violations", () => {
    expect(parseDocument("{nope").ok).toBe(false);
    const bad = { ...createDocument(), pages: [] };
    const r = parseDocument(JSON.stringify(bad));
    expect(r.ok).toBe(false);
  });

  it("rejects unsupported image sources", () => {
    const doc = createDocument();
    doc.pages[0].elements.push(createImage("javascript:alert(1)", 10, 10, 0, 0, 100, 100));
    expect(parseDocument(JSON.stringify(doc)).ok).toBe(false);
  });

  it("sanitizes text HTML on import", () => {
    const doc = createDocument();
    doc.pages[0].elements.push({ ...createText("body", 0, 0), html: '<b>hi</b><img src=x onerror="alert(1)"><script>x()</script>' });
    const r = parseDocument(JSON.stringify(doc));
    expect(r.ok).toBe(true);
    if (r.ok && r.doc.pages[0].elements[0].type === "text") {
      expect(r.doc.pages[0].elements[0].html).toBe("<b>hi</b>");
    }
  });
});

describe("sanitizeHtml", () => {
  it("keeps safe formatting and drops unsafe styles", () => {
    expect(sanitizeHtml('<span style="font-weight: 700; background: url(x)">a</span>')).toBe('<span style="font-weight: 700">a</span>');
    expect(sanitizeHtml('<a href="javascript:x">link</a>')).toBe("link");
  });
});

describe("clipboard payload", () => {
  it("parses prefixed element JSON and rejects junk", () => {
    const els = [createShape("rect", 0, 0)];
    expect(parseClipboardElements(CLIPBOARD_TEXT_PREFIX + JSON.stringify(els))).toEqual(els);
    expect(parseClipboardElements("hello")).toBeNull();
  });
});
