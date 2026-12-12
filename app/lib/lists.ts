import { sanitizeHtml } from "./sanitize";

export type ListType = "none" | "bullet" | "number";

const BLOCK = new Set(["DIV", "P", "LI"]);

/**
 * Split sanitized rich-text HTML into line fragments (inner HTML per line):
 * list items, block children and <br>-separated inline runs.
 */
export function htmlLines(html: string): string[] {
  const tpl = document.createElement("template");
  tpl.innerHTML = sanitizeHtml(html);
  const lines: string[] = [];
  let current = "";
  const flush = () => {
    lines.push(current);
    current = "";
  };
  const walk = (nodes: NodeListOf<ChildNode> | ChildNode[]) => {
    for (const n of Array.from(nodes)) {
      if (n.nodeType === Node.ELEMENT_NODE) {
        const el = n as HTMLElement;
        if (el.tagName === "UL" || el.tagName === "OL") {
          if (current.trim()) flush();
          walk(el.childNodes);
          continue;
        }
        if (BLOCK.has(el.tagName)) {
          if (current.trim()) flush();
          const inner = el.innerHTML.replace(/<br\s*\/?>$/i, "");
          // Nested blocks (e.g. <div><ul>…</ul></div>) are flattened.
          if (/<(div|p|li|ul|ol)\b/i.test(inner)) walk(el.childNodes);
          else lines.push(inner);
          continue;
        }
        if (el.tagName === "BR") {
          flush();
          continue;
        }
        current += el.outerHTML;
      } else if (n.nodeType === Node.TEXT_NODE) {
        current += (n.textContent ?? "").replace(/[&<>]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" })[c]!);
      }
    }
  };
  walk(tpl.content.childNodes);
  if (current.length || !lines.length) flush();
  return lines;
}

/** Re-wrap the element's lines as plain lines, a bulleted list or a numbered list. */
export function setListType(html: string, type: ListType): string {
  const lines = htmlLines(html);
  if (type === "none") {
    if (lines.length === 1) return sanitizeHtml(lines[0]);
    return sanitizeHtml(lines.map((l) => `<div>${l || "<br>"}</div>`).join(""));
  }
  const tag = type === "bullet" ? "ul" : "ol";
  return sanitizeHtml(`<${tag}>${lines.map((l) => `<li>${l || "<br>"}</li>`).join("")}</${tag}>`);
}
