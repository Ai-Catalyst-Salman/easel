/**
 * DOMPurify-based sanitizers for everything that enters the document as
 * markup: rich-text HTML in text elements and inline SVG (icons, logos).
 *
 * Two separate DOMPurify instances keep their hooks apart. On the server
 * (no DOM) HTML is reduced to text and SVG is rejected; the editor only
 * stores markup produced in the browser.
 */
import createDOMPurify, { type DOMPurify } from "dompurify";

const HTML_TAGS = ["b", "strong", "i", "em", "u", "s", "br", "div", "p", "span", "ul", "ol", "li"];
const HTML_STYLES = new Set(["font-weight", "font-style", "text-decoration", "color"]);
const SVG_STYLES = new Set([
  "fill",
  "fill-opacity",
  "fill-rule",
  "stroke",
  "stroke-width",
  "stroke-opacity",
  "stroke-linecap",
  "stroke-linejoin",
  "stroke-dasharray",
  "opacity",
  "stop-color",
  "stop-opacity",
  "display",
]);

function filterStyle(value: string, allowed: Set<string>): string {
  return value
    .split(";")
    .map((d) => d.trim())
    .filter((d) => {
      const [prop, ...rest] = d.split(":");
      const v = rest.join(":").toLowerCase();
      return allowed.has(prop?.trim().toLowerCase() ?? "") && !/url\(|expression|javascript:|@import/.test(v);
    })
    .join("; ");
}

let htmlPurifier: DOMPurify | null = null;
let svgPurifier: DOMPurify | null = null;

function hasDom() {
  return typeof window !== "undefined" && typeof window.document !== "undefined";
}

function getHtmlPurifier(): DOMPurify {
  if (htmlPurifier) return htmlPurifier;
  const p = createDOMPurify(window);
  p.addHook("uponSanitizeAttribute", (_node, data) => {
    if (data.attrName === "style") {
      const kept = filterStyle(data.attrValue, HTML_STYLES);
      if (kept) data.attrValue = kept;
      else data.keepAttr = false;
    }
  });
  htmlPurifier = p;
  return p;
}

function getSvgPurifier(): DOMPurify {
  if (svgPurifier) return svgPurifier;
  const p = createDOMPurify(window);
  p.addHook("uponSanitizeAttribute", (_node, data) => {
    const name = data.attrName.toLowerCase();
    if (name === "style") {
      const kept = filterStyle(data.attrValue, SVG_STYLES);
      if (kept) data.attrValue = kept;
      else data.keepAttr = false;
    }
    // Only same-document references (gradients, <use href="#id">).
    if ((name === "href" || name === "xlink:href") && !data.attrValue.trim().startsWith("#")) data.keepAttr = false;
    if (/^on/.test(name)) data.keepAttr = false;
  });
  svgPurifier = p;
  return p;
}

/** Sanitize rich-text HTML: inline formatting, line blocks and lists only. */
export function sanitizeHtml(html: string): string {
  if (!hasDom()) return html.replace(/<[^>]*>/g, "");
  return getHtmlPurifier().sanitize(html, {
    ALLOWED_TAGS: HTML_TAGS,
    ALLOWED_ATTR: ["style"],
    ALLOW_DATA_ATTR: false,
    ALLOW_ARIA_ATTR: false,
  });
}

/**
 * Sanitize an SVG document fragment. Returns the markup of a single root
 * <svg> or null when nothing usable remains.
 */
export function sanitizeSvg(markup: string): string | null {
  if (!hasDom() || !markup.trim()) return null;
  const clean = getSvgPurifier().sanitize(markup, {
    USE_PROFILES: { svg: true, svgFilters: false },
    FORBID_TAGS: ["foreignObject", "script", "style", "image", "a", "animate", "set", "animateMotion", "animateTransform"],
    FORBID_ATTR: ["class"],
    ALLOW_DATA_ATTR: false,
  });
  const tpl = document.createElement("template");
  tpl.innerHTML = clean;
  const svg = Array.from(tpl.content.childNodes).find((n) => n.nodeName.toLowerCase() === "svg") as Element | undefined;
  if (!svg) return null;
  svg.removeAttribute("width");
  svg.removeAttribute("height");
  return svg.outerHTML;
}

export function escapeText(text: string): string {
  return text.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
}

/** Plain text of a sanitized HTML fragment (lines joined by spaces). */
export function htmlToPlainText(html: string): string {
  if (!hasDom()) return html.replace(/<br\s*\/?>/gi, " ").replace(/<[^>]*>/g, "");
  const tpl = document.createElement("template");
  tpl.innerHTML = sanitizeHtml(html.replace(/<br\s*\/?>/gi, " ").replace(/<\/(div|p|li)>/gi, " </$1>"));
  return (tpl.content.textContent ?? "").replace(/\s+/g, " ").trim();
}
