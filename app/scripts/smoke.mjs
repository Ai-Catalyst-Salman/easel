// Browser smoke test for Milestone 1 + Batch 2 (left-rail creative tools) + Batch 3 (images, frames, templates) + Batch 4 (export, present, view-only) + 4A (pro canvas) + 4B (tables, grids, charts) + 4C (animations, transitions). Usage: node scripts/smoke.mjs [baseUrl]
// Uses the locally installed Google Chrome (channel "chrome") with a throwaway profile.
import { chromium } from "@playwright/test";
import { mkdirSync, writeFileSync, readFileSync } from "node:fs";
import { join } from "node:path";

const BASE = process.argv[2] ?? "http://localhost:3100";
const OUT = join(process.cwd(), ".smoke");
mkdirSync(OUT, { recursive: true });

const results = [];
const check = (name, ok, detail = "") => {
  results.push({ name, ok, detail });
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail ? `  (${detail})` : ""}`);
};

const browser = await chromium.launch({ channel: "chrome", headless: true });
const context = await browser.newContext({ viewport: { width: 1600, height: 1000 }, acceptDownloads: true });
await context.grantPermissions(["clipboard-read", "clipboard-write"], { origin: BASE });
const page = await context.newPage();
const errors = [];
page.on("pageerror", (e) => errors.push(String(e)));
page.on("console", (m) => m.type() === "error" && errors.push(m.text()));

const els = () => page.locator("[data-element-id]");
const style = async (loc) =>
  loc.evaluate((n) => ({ left: parseFloat(n.style.left), top: parseFloat(n.style.top), width: parseFloat(n.style.width), transform: n.style.transform }));
const box = (loc) => loc.boundingBox();

await page.goto(BASE);
await page.evaluate(() => localStorage.clear());
await page.reload();
await page.getByRole("banner").waitFor();

// 1. Shell
check("4 landmarks", (await page.getByRole("banner").count()) === 1 && (await page.getByRole("complementary").count()) === 1 && (await page.getByRole("main").count()) === 1 && (await page.getByRole("contentinfo").count()) === 1);
check("9 rail tabs", (await page.getByRole("tab").count()) === 9);
await page.getByRole("tab", { name: "Elements" }).click(); // toggles closed (default tab)
check("drawer collapses", (await page.getByRole("tabpanel").count()) === 0);
await page.getByRole("tab", { name: "Elements" }).click();
check("drawer reopens", (await page.getByRole("tabpanel").count()) === 1);

// 2. Shapes
await page.getByRole("button", { name: "Add Square graphic to the canvas" }).first().click();
check("square added", (await els().count()) === 1);
const rect = els().first();
const s0 = await style(rect);

// 3. Drag with snapping
const b0 = await box(rect);
await page.mouse.move(b0.x + 20, b0.y + 20);
await page.mouse.down();
await page.mouse.move(b0.x + 120, b0.y + 70, { steps: 8 });
const guidesDuring = await page.locator(".bg-pink-500").count();
await page.mouse.up();
const s1 = await style(rect);
check("drag moves element", s1.left > s0.left + 50 && s1.top > s0.top + 20, `${s0.left},${s0.top} -> ${s1.left},${s1.top}`);
// Drag back near centre to trigger page-centre snapping
const b1 = await box(rect);
await page.mouse.move(b1.x + 20, b1.y + 20);
await page.mouse.down();
await page.mouse.move(b0.x + 22, b0.y + 21, { steps: 8 });
const guidesAtCentre = await page.locator(".bg-pink-500").count();
await page.mouse.up();
check("snap guides shown near page centre", guidesAtCentre > 0, `guides=${guidesAtCentre}, earlier=${guidesDuring}`);

// 4. Resize (SE handle) and aspect lock with Shift
const se = page.locator('[data-handle="se"]');
const hb = await box(se);
await page.mouse.move(hb.x + hb.width / 2, hb.y + hb.height / 2);
await page.mouse.down();
await page.mouse.move(hb.x + 80, hb.y + 10, { steps: 6 });
await page.mouse.up();
const s2 = await style(rect);
check("resize via SE handle", s2.width > s1.width, `${s1.width} -> ${s2.width}`);

// 5. Rotate
const rot = page.locator('[data-handle="rotate"]');
const rb = await box(rot);
const eb = await box(rect);
await page.mouse.move(rb.x + rb.width / 2, rb.y + rb.height / 2);
await page.mouse.down();
await page.mouse.move(eb.x + eb.width + 120, eb.y + eb.height / 2, { steps: 10 });
await page.mouse.up();
const s3 = await style(rect);
check("rotation applied", /rotate\(/.test(s3.transform), s3.transform);

// 6. Undo / redo
await page.keyboard.press("Control+z");
const sUndo = await style(rect);
check("Ctrl+Z undoes rotation in one step", !sUndo.transform, sUndo.transform || "no transform");
await page.keyboard.press("Control+Shift+z");
check("Ctrl+Shift+Z redoes", /rotate\(/.test((await style(rect)).transform));

// 7. Nudge
const n0 = await style(rect);
await page.keyboard.press("ArrowRight");
await page.keyboard.press("Shift+ArrowDown");
const n1 = await style(rect);
check("arrow nudge 1px / shift 10px", Math.abs(n1.left - n0.left - 1) < 0.01 && Math.abs(n1.top - n0.top - 10) < 0.01, `${n1.left - n0.left}, ${n1.top - n0.top}`);

// 8. Duplicate, copy/paste, delete
await page.keyboard.press("Control+d");
check("Ctrl+D duplicates", (await els().count()) === 2);
await page.keyboard.press("Control+c");
await page.keyboard.press("Control+v");
check("Ctrl+C / Ctrl+V pastes", (await els().count()) === 3);
await page.keyboard.press("Delete");
check("Delete removes selection", (await els().count()) === 2);

// 9. Text add + inline edit
await page.getByRole("tab", { name: "Text" }).click();
await page.getByRole("button", { name: "Add a heading" }).click();
check("heading added", (await els().count()) === 3);
const text = els().last();
await text.dblclick();
await page.keyboard.type("Hello Easel");
await page.keyboard.press("Escape");
check("inline text edit committed", (await text.innerText()).includes("Hello Easel"), await text.innerText());

// 10. Shift multi-select + layer order
await page.keyboard.press("Escape");
const first = els().first();
await first.click({ position: { x: 10, y: 10 }, force: true });
await text.click({ modifiers: ["Shift"], force: true });
check("shift multi-select (2 outlines + group bounds)", (await page.locator(".border-2.border-violet-500").count()) === 3, String(await page.locator(".border-2.border-violet-500").count()));
await page.keyboard.press("Escape");
await text.click({ force: true });
const orderBefore = await els().evaluateAll((n) => n.map((x) => x.dataset.elementId));
await page.getByRole("button", { name: "Send to back" }).click();
const orderAfter = await els().evaluateAll((n) => n.map((x) => x.dataset.elementId));
check("send to back reorders z-index", orderAfter[0] === orderBefore[orderBefore.length - 1]);

// 11. Image upload (local preview)
const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAYAAABytg0kAAAAFklEQVR4nGP8z8DwnwEIGBmhNAMDAwA7aQQBkTtF3QAAAABJRU5ErkJggg==", "base64");
const pngPath = join(OUT, "tiny.png");
writeFileSync(pngPath, png);
await page.getByRole("tab", { name: "Uploads" }).click();
await page.locator('input[type="file"]').setInputFiles(pngPath);
await page.getByRole("button", { name: /tiny\.png/ }).click();
check("image block added", (await page.locator("[data-element-id] img").count()) === 1);

// 12. Pages + bottom bar
await page.getByRole("button", { name: "Add page" }).click();
check("page added, counter updates", (await page.getByText("Page 2 / 2").count()) === 1);
await page.getByRole("button", { name: /^Page 1/ }).click();
await page.getByRole("button", { name: "Fit to screen" }).click();
await page.getByRole("slider", { name: "Zoom" }).fill("100");
check("zoom slider sets 100%", (await page.getByRole("combobox", { name: "Zoom options" }).inputValue()) === "" && (await page.locator("option[hidden]").innerText()) === "100%");

await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
const centreInPage = await page.evaluate(() => {
  const main = document.querySelector("main .overflow-auto").getBoundingClientRect();
  const pg = document.querySelector('main [role="group"]').getBoundingClientRect();
  const cx = main.left + main.width / 2, cy = main.top + main.height / 2;
  const pcx = pg.left + pg.width / 2, pcy = pg.top + pg.height / 2;
  return Math.abs(cx - pcx) < 40 && Math.abs(cy - pcy) < 40;
});
check("slider zoom stays centred on the view", centreInPage);
await page.screenshot({ path: join(OUT, "editor.png") });

// 13. Export / import JSON
await page.getByRole("tab", { name: "Tools" }).click();
const [download] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "Export JSON" }).click()]);
const exportPath = join(OUT, "export.json");
await download.saveAs(exportPath);
const exported = JSON.parse(readFileSync(exportPath, "utf8"));
check("export JSON is Document -> pages -> elements", exported.schemaVersion === 1 && exported.pages.length === 2 && exported.pages[0].elements.length === 4, `pages=${exported.pages.length}, els=${exported.pages[0].elements.length}`);
page.once("dialog", (d) => d.accept());
const chooserP = page.waitForEvent("filechooser");
await page.getByRole("button", { name: "Import JSON…" }).click();
await (await chooserP).setFiles(exportPath);
await page.waitForTimeout(300);
check("import JSON restores the design", (await els().count()) === 4 && (await page.getByText("Page 1 / 2").count()) === 1);

// 14. Autosave survives reload
await page.waitForTimeout(900);
await page.reload();
await page.getByRole("banner").waitFor();
check("autosave restores after reload", (await els().count()) === 4);

// Templates + present mode
await page.getByRole("tab", { name: "Templates" }).click();
await page.getByRole("button", { name: "Open template Quarterly Business Review" }).click();
await page.getByRole("button", { name: "Apply page 1 of Quarterly Business Review" }).click();
await page.getByText("Page 2 / 3").waitFor({ timeout: 10000 }).catch(() => {});
check("template adds a page", (await page.getByText("Page 2 / 3").count()) === 1);
await page.getByRole("button", { name: "Go back" }).click();
await page.getByRole("menuitem", { name: "Present", exact: true }).click();
const presenting = await page.getByRole("dialog", { name: "Presentation" }).count();
await page.keyboard.press("ArrowRight");
const slideLabel = await page.getByRole("dialog").innerText();
await page.keyboard.press("Escape");
check("present mode opens, pages and exits", presenting === 1 && slideLabel.includes("3 / 3") && (await page.getByRole("dialog").count()) === 0, slideLabel.trim());
await page.getByRole("button", { name: /^Page 1/ }).click();

await page.getByRole("button", { name: "Fit to screen" }).click();
await els().nth(1).click({ force: true });
await page.screenshot({ path: join(OUT, "selected.png") });

// ================= Batch 2: Elements, Text effects, Fonts, Draw, Brand Kit =================
await page.getByRole("button", { name: "Fit to screen" }).click();
const count = () => els().count();
const pressUndo = () => page.keyboard.press("Control+z");
const openTab = async (name) => {
  const t = page.getByRole("tab", { name });
  if ((await t.getAttribute("aria-selected")) !== "true") await t.click();
};
const settle = () => page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
await page.keyboard.press("Escape");

// B1. Elements search with result tabs + star preset
await openTab("Elements");
await page.getByRole("searchbox", { name: "Search elements" }).fill("star");
const tabNames = await page.getByRole("tablist", { name: "Result type" }).getByRole("tab").allInnerTexts();
check("B1 elements search shows All/Shapes/Lines/Icons/Frames tabs", tabNames.join(",") === "All,Shapes,Lines,Icons,Frames", tabNames.join(","));
let c0 = await count();
await page.getByRole("button", { name: "Add 5-Point Star graphic to the canvas" }).first().click();
check("B1 star preset inserted as SVG path", (await count()) === c0 + 1 && (await els().last().locator("svg path").count()) === 1);

// B2. Lucide icon picker inserts sanitized inline SVG
await page.getByRole("button", { name: "Clear" }).click();
await page.getByRole("button", { name: "Icons", exact: true }).click();
await page.getByRole("searchbox", { name: "Search icons" }).fill("heart");
const heartBtn = page.getByRole("button", { name: "Add Heart icon to the canvas" });
await heartBtn.waitFor({ timeout: 10000 });
c0 = await count();
await heartBtn.click();
const iconEl = els().last();
check("B2 icon inserted as inline svg element", (await count()) === c0 + 1 && (await iconEl.locator(".easel-svg > svg").count()) === 1);
check("B2 icon markup is sanitized (no script/handlers)", await iconEl.evaluate((n) => !/<script|on\w+=/i.test(n.innerHTML)));
await page.getByRole("button", { name: "Go back" }).click();

// B3. Text box + Effects panel (one undo step), curve
await openTab("Text");
c0 = await count();
await page.getByRole("button", { name: "Add a text box" }).click();
check("B3 text box added", (await count()) === c0 + 1);
const tb = els().last();
await page.getByRole("button", { name: "Effects" }).click();
check("B3 effects panel opens in the drawer", (await page.getByRole("region", { name: "Effects", exact: true }).count()) === 1);
await page.getByRole("button", { name: "Shadow", exact: true }).click();
const shadow = await tb.locator(".easel-text").evaluate((n) => getComputedStyle(n).textShadow);
check("B3 shadow effect renders text-shadow", shadow && shadow !== "none", shadow);
check("B3 shadow params expanded (Offset/Direction/Blur/Transparency)", (await page.getByRole("slider", { name: "Blur" }).count()) === 1 && (await page.getByRole("slider", { name: "Direction" }).count()) === 1);
await pressUndo();
check("B3 Ctrl+Z removes effect in one step", (await tb.locator(".easel-text").evaluate((n) => getComputedStyle(n).textShadow)) === "none");
await page.keyboard.press("Control+Shift+z");
await page.getByRole("button", { name: "Curve", exact: true }).click();
check("B3 curve renders SVG textPath", (await tb.locator("textPath").count()) === 1);
await pressUndo();
check("B3 curve undo restores straight text", (await tb.locator("textPath").count()) === 0);

// B4. Font picker loads a Google font and awaits document.fonts
await page.getByRole("button", { name: /^Toggle font selector, current font: / }).click();
check("B4 font panel opens", (await page.getByRole("region", { name: "Font", exact: true }).count()) === 1);
await page.getByRole("searchbox", { name: "Search fonts" }).fill("Lobster");
await page.getByRole("button", { name: "Lobster", exact: true }).click();
await page.waitForFunction(() => document.fonts.check('32px "Lobster"'), null, { timeout: 15000 }).catch(() => {});
// applyFont awaits its own font load before committing; the preview list may have loaded Lobster earlier.
for (let i = 0; i < 60 && !(await tb.locator(".easel-text").evaluate((n) => getComputedStyle(n).fontFamily)).includes("Lobster"); i++) await page.waitForTimeout(250);
const fam = await tb.locator(".easel-text").evaluate((n) => getComputedStyle(n).fontFamily);
const loaded = await page.evaluate(() => document.fonts.check('32px "Lobster"'));
check("B4 Lobster applied and loaded via document.fonts", fam.includes("Lobster") && loaded, `${fam} loaded=${loaded}`);
check("B4 Bold disabled for single-weight font", await page.getByRole("button", { name: "Bold" }).isDisabled());
check("B4 toolbar shows current font", (await page.getByRole("button", { name: "Toggle font selector, current font: Lobster" }).count()) === 1);
await page.getByRole("button", { name: "Close font panel" }).click();

// B5. Lists + letter spacing
await page.getByRole("button", { name: "Bulleted list" }).click();
check("B5 bulleted list wraps text in <ul>", (await tb.locator(".easel-text ul li").count()) >= 1);
await pressUndo();
check("B5 list undo in one step", (await tb.locator(".easel-text ul").count()) === 0);

// B6. Font combination inserts 3 elements as one step
await openTab("Text");
c0 = await count();
await page.getByRole("button", { name: /^Add font combination / }).first().click();
await page.waitForFunction((n) => document.querySelectorAll("[data-element-id]").length === n + 3, c0, { timeout: 15000 }).catch(() => {});
check("B6 font combination adds 3 text elements", (await count()) === c0 + 3);
await pressUndo();
check("B6 combination undone in one step", (await count()) === c0);

// B7. Freehand drawing: pen stroke, eraser, undo
await page.keyboard.press("Escape");
await openTab("Tools");
await page.getByRole("button", { name: "Pen" }).click();
check("B7 draw dock appears and drawer collapses", (await page.getByRole("toolbar", { name: "Draw tools" }).count()) === 1 && (await page.getByRole("tabpanel").count()) === 0);
const surface = page.locator("[data-draw-layer]");
const sb = await surface.boundingBox();
c0 = await count();
await page.mouse.move(sb.x + sb.width * 0.2, sb.y + sb.height * 0.8);
await page.mouse.down();
for (let i = 1; i <= 20; i++) await page.mouse.move(sb.x + sb.width * (0.2 + i * 0.02), sb.y + sb.height * (0.8 - Math.sin(i / 3) * 0.05));
await page.mouse.up();
check("B7 pen stroke commits one path element", (await count()) === c0 + 1 && (await page.locator("[data-element-id] svg path[stroke-linecap='round']").count()) >= 1);
await pressUndo();
check("B7 stroke undo in one step", (await count()) === c0);
await page.keyboard.press("Control+Shift+z");
await page.getByRole("button", { name: "Eraser" }).click();
await page.mouse.move(sb.x + sb.width * 0.3, sb.y + sb.height * 0.6);
await page.mouse.down();
await page.mouse.move(sb.x + sb.width * 0.3, sb.y + sb.height * 0.95, { steps: 15 });
await page.mouse.up();
check("B7 eraser removes the stroke", (await count()) === c0);
await pressUndo();
check("B7 erase undo restores the stroke", (await count()) === c0 + 1);
await page.keyboard.press("Escape");
check("B7 Esc exits draw mode", (await page.getByRole("toolbar", { name: "Draw tools" }).count()) === 0);

// B8. Brand Kit: wide two-pane drawer, add colour, 1-click apply, persistence
await page.getByRole("tab", { name: "Brand" }).click();
const bw = (await page.getByRole("tabpanel", { name: "Brand" }).boundingBox()).width;
check("B8 brand drawer widens to ~560px", Math.abs(bw - 560) < 4, String(bw));
await page.getByRole("textbox", { name: "New brand colour hex" }).fill("#13a5c8");
await page.getByRole("button", { name: "Add colour" }).click();
await els().first().click({ position: { x: 10, y: 10 }, force: true });
await page.getByRole("button", { name: "Apply colour #13a5c8" }).click();
const filled = await els().first().evaluate(
  (n) =>
    [...n.querySelectorAll("rect,path,ellipse")].some((x) => x.getAttribute("fill") === "#13a5c8") ||
    [...n.querySelectorAll(".easel-text")].some((x) => getComputedStyle(x).color === "rgb(19, 165, 200)"),
);
check("B8 brand colour applied to selection", filled);
await page.getByRole("combobox", { name: "Brand heading font" }).selectOption("Playfair Display");
await page.waitForTimeout(900);
await page.reload();
await page.getByRole("banner").waitFor();
await page.getByRole("tab", { name: "Brand" }).click();
check(
  "B8 brand kit persists across reload",
  (await page.getByRole("button", { name: "Apply colour #13a5c8" }).count()) === 1 &&
    (await page.getByRole("combobox", { name: "Brand heading font" }).inputValue()) === "Playfair Display",
);
await settle();
await page.screenshot({ path: join(OUT, "batch2.png") });

// ================= Batch 3: Image tools, Crop, Frames, Templates =================
const toolbar = () => page.getByRole("toolbar", { name: "Selection toolbar" });
const pageTotal = async () => Number((await page.getByText(/^Page \d+ \/ \d+$/).first().innerText()).split("/")[1]);
const cssFilter = (loc) => loc.evaluate((n) => [...n.querySelectorAll("*")].map((x) => getComputedStyle(x).filter).find((f) => f && f !== "none") ?? "none");
const flipped = (loc) => loc.evaluate((n) => [...n.querySelectorAll("*")].some((x) => getComputedStyle(x).transform.startsWith("matrix(-1")));

await page.keyboard.press("Escape");
await page.getByRole("button", { name: "Add page" }).click();
await settle();
check("C0 blank page for batch 3", (await count()) === 0);

// C1. Upload (file picker) through the media store, then add
const svgPath = join(OUT, "photo.svg");
writeFileSync(
  svgPath,
  '<svg xmlns="http://www.w3.org/2000/svg" width="400" height="200" viewBox="0 0 400 200" onload="alert(1)"><rect width="400" height="200" fill="#38bdf8"/><circle cx="300" cy="70" r="40" fill="#fde047"/><path d="M0 200 L150 80 L280 200Z" fill="#15803d"/></svg>',
);
await openTab("Uploads");
await page.locator('input[type="file"]').setInputFiles(svgPath);
await page.getByRole("button", { name: /photo\.svg/ }).click();
const imgEl = els().last();
check("C1 uploaded image added and selected", (await count()) === 1 && (await toolbar().getByRole("button", { name: "Edit", exact: true }).count()) === 1);
check("C1 uploaded SVG sanitized (no handlers)", await imgEl.locator("img").evaluate((n) => !decodeURIComponent(n.src).includes("onload")));

// C2. Edit image panel + filter preset (one step)
await toolbar().getByRole("button", { name: "Edit", exact: true }).click();
check("C2 edit image panel opens", (await page.getByRole("region", { name: "Edit image", exact: true }).count()) === 1);
await page.getByRole("button", { name: "Filter Noir" }).click();
const noir = await cssFilter(imgEl);
check("C2 Noir preset renders a CSS filter", noir.includes("grayscale(1)"), noir);
await pressUndo();
check("C2 preset undone in one step", (await cssFilter(imgEl)) === "none");

// C3. Adjust slider
await page.getByRole("region", { name: "Edit image", exact: true }).getByRole("button", { name: "Adjust", exact: true }).click();
await page.getByRole("slider", { name: "Brightness" }).fill("40");
const bright = await cssFilter(imgEl);
check("C3 brightness slider updates the filter", bright.includes("brightness(1.4)"), bright);
check("C3 reset adjustments enabled", await page.getByRole("button", { name: "Reset adjustments" }).isEnabled());
await page.evaluate(() => document.activeElement?.blur()); // shortcuts are ignored while a slider has focus
await pressUndo();
check("C3 slider change undone in one step", (await cssFilter(imgEl)) === "none");
await page.getByRole("button", { name: "Go back" }).click();

// C4. Crop mode with 1:1 ratio
const ib = await box(imgEl);
await toolbar().getByRole("button", { name: "Crop", exact: true }).click();
check("C4 crop mode shows the crop box and hides the toolbar", (await page.getByRole("region", { name: "Crop area" }).count()) === 1 && (await toolbar().count()) === 0);
await page.getByRole("button", { name: "Aspect ratio 1:1" }).click();
await page.getByRole("button", { name: "Done", exact: true }).click();
await settle();
const cb = await box(imgEl);
check("C4 1:1 crop applied", Math.abs(cb.width - cb.height) < 2 && Math.abs(ib.width / ib.height - 2) < 0.05, `${ib.width}x${ib.height} -> ${cb.width}x${cb.height}`);
await pressUndo();
await settle();
const ub = await box(imgEl);
check("C4 crop undone in one step", Math.abs(ub.width - ib.width) < 2);
await page.keyboard.press("Escape");

// C5. Flip menu
await imgEl.click({ force: true });
await toolbar().getByRole("button", { name: "Flip", exact: true }).click();
await page.getByRole("menuitem", { name: "Flip horizontal" }).click();
check("C5 flip horizontal mirrors the image", await flipped(imgEl));
await pressUndo();
check("C5 flip undone", !(await flipped(imgEl)));
await page.keyboard.press("Escape");

// C6. Frames: insert, fill from uploads, undo, pan mode
await openTab("Elements");
await page.getByRole("button", { name: "Add Circle frame to the canvas" }).first().click();
const frameEl = els().last();
check("C6 circle frame inserted with clipPath", (await count()) === 2 && (await frameEl.locator("clipPath").count()) === 1 && (await frameEl.locator('[data-frame="empty"]').count()) === 1);
await openTab("Uploads");
await page.getByRole("button", { name: /photo\.svg/ }).click();
check("C6 upload fills the selected frame", (await count()) === 2 && (await frameEl.locator('[data-frame="filled"]').count()) === 1 && (await frameEl.locator("image").count()) >= 1);
await pressUndo();
check("C6 fill undone in one step", (await frameEl.locator('[data-frame="empty"]').count()) === 1);
await page.keyboard.press("Control+Shift+z");
await frameEl.dblclick({ force: true });
check("C6 double-click enters image position mode", (await page.getByRole("button", { name: "Done adjusting position" }).count()) === 1);
await page.keyboard.press("Escape");
check("C6 Esc leaves position mode", (await page.getByRole("button", { name: "Adjust position" }).count()) === 1);
await settle();
await page.screenshot({ path: join(OUT, "batch3-images.png") });

// C7. Templates drawer: search, categories, apply all pages (one step)
await page.keyboard.press("Escape");
await openTab("Templates");
await page.getByRole("searchbox", { name: "Search templates" }).fill("event");
check(
  "C7 template search filters",
  (await page.getByRole("button", { name: "Open template Luxury Event Pitch Deck" }).count()) === 1 && (await page.getByRole("button", { name: "Open template Modern Resume" }).count()) === 0,
);
await page.getByRole("searchbox", { name: "Search templates" }).fill("");
await page.getByRole("button", { name: "Resumes", exact: true }).click();
check("C7 category pill filters", (await page.getByRole("button", { name: /^Open template / }).count()) === 1);
await page.getByRole("button", { name: "All", exact: true }).click();
check("C7 ten templates listed", (await page.getByRole("button", { name: /^Open template / }).count()) === 10);
await page.getByRole("button", { name: "Open template Luxury Event Pitch Deck" }).click();
const before = await pageTotal();
check("C7 preview shows Apply all 5 pages + page grid", (await page.getByRole("button", { name: "Apply all 5 pages" }).count()) === 1 && (await page.getByRole("button", { name: /^Apply page \d of Luxury/ }).count()) === 5);
await page.getByRole("button", { name: "Apply page 2 of Luxury Event Pitch Deck" }).click();
await page.waitForFunction((n) => /\/ (\d+)/.exec(document.body.innerText.match(/Page \d+ \/ \d+/)?.[0] ?? "")?.[1] == n + 1, before, { timeout: 10000 }).catch(() => {});
check("C7 single page inserted", (await pageTotal()) === before + 1);
await pressUndo();
await page.getByRole("button", { name: "Apply all 5 pages" }).click();
await page.getByText("Page 1 / 5").waitFor({ timeout: 10000 }).catch(() => {});
check("C7 apply all pages replaces the design", (await pageTotal()) === 5 && (await page.getByText("Page 1 / 5").count()) === 1);
await settle();
await page.screenshot({ path: join(OUT, "batch3-template.png") });
await pressUndo();
await settle();
check("C7 apply all undone in one step", (await pageTotal()) === before, `${await pageTotal()} vs ${before}`);

// ================= Batch 4: Share, Download (PNG/JPG/PDF/PPTX/JSON), Present, View-only =================
const sniff = (b) =>
  b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47 ? "png" : b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff ? "jpg" : b[0] === 0x25 && b[1] === 0x50 && b[2] === 0x44 && b[3] === 0x46 ? "pdf" : b[0] === 0x50 && b[1] === 0x4b && b[2] === 0x03 && b[3] === 0x04 ? "zip" : "?";
const docSize = await page.evaluate(() => JSON.parse(localStorage.getItem("easel:document:v1")).size);
await page.keyboard.press("Escape");
await page.getByRole("button", { name: /^Page 1/ }).click();
await settle();
const total = await pageTotal();
const shareDialog = () => page.getByRole("dialog", { name: "Share design" });
const dlDialog = () => page.getByRole("dialog", { name: "Download" });
async function openDownload(type) {
  if (!(await dlDialog().count())) {
    if (!(await shareDialog().count())) await page.getByRole("menuitem", { name: "Share" }).click();
    await shareDialog().getByRole("button", { name: "Download", exact: true }).click();
  }
  await dlDialog().getByRole("combobox", { name: "File type" }).click();
  await page.getByRole("option", { name: new RegExp(`^${type}\\b`) }).click();
}
let sawProgress = false;
async function runDownload() {
  const watch = dlDialog()
    .getByRole("progressbar", { name: "Export progress" })
    .waitFor({ timeout: 8000 })
    .then(() => (sawProgress = true))
    .catch(() => {});
  const [dl] = await Promise.all([page.waitForEvent("download", { timeout: 120000 }), dlDialog().getByRole("button", { name: "Download", exact: true }).click()]);
  await watch;
  const path = join(OUT, dl.suggestedFilename());
  await dl.saveAs(path);
  return { name: dl.suggestedFilename(), bytes: new Uint8Array(readFileSync(path)), path };
}

// D1. Share popover geometry + actions
await page.getByRole("menuitem", { name: "Share" }).click();
const sb4 = await shareDialog().boundingBox();
check("D1 share popover opens right-aligned (~440px)", sb4 && Math.abs(sb4.width - 440) < 3 && sb4.x + sb4.width <= 1600 && sb4.x + sb4.width > 1560, sb4 && `${sb4.x},${sb4.width}`);
const tileNames = await shareDialog().locator(".grid button").allInnerTexts();
check("D1 action grid: Download, Present, View-only link, PowerPoint, Backup JSON, Import JSON", tileNames.map((t) => t.trim()).join("|") === "Download|Present|View-only link|PowerPoint|Backup JSON|Import JSON", tileNames.join("|"));
await page.keyboard.press("Escape");
check("D1 Esc closes the popover", (await shareDialog().count()) === 0);

// D2. Download view + file type listbox
await page.getByRole("menuitem", { name: "Share" }).click();
await shareDialog().getByRole("button", { name: "Download", exact: true }).click();
check("D2 download view with Back + File type (PDF suggested)", (await dlDialog().getByRole("button", { name: "Back" }).count()) === 1 && (await dlDialog().getByRole("combobox", { name: "File type" }).innerText()).includes("PDF"));
await dlDialog().getByRole("combobox", { name: "File type" }).click();
const optNames = await page.getByRole("listbox", { name: "File type" }).getByRole("option").allInnerTexts();
check("D2 file types: PDF, PPTX, PNG, JPG, JSON", optNames.map((t) => t.split("\n")[0].trim()).join(",") === "PDF,PPTX,PNG,JPG,JSON", optNames.map((t) => t.split("\n")[0]).join(","));
await page.keyboard.press("Escape");
check("D2 Esc closes only the listbox", (await page.getByRole("listbox").count()) === 0 && (await dlDialog().count()) === 1);

// D3. PNG: one page, 2x, transparent
await openDownload("PNG");
await dlDialog().getByRole("slider", { name: "Size" }).fill("2");
await dlDialog().getByRole("switch", { name: "Transparent background" }).click();
await dlDialog().getByRole("button", { name: "Select pages" }).click();
await dlDialog().getByRole("checkbox", { name: /^All pages/ }).uncheck();
await dlDialog().getByRole("checkbox", { name: "Page 1", exact: true }).check();
check("D3 page selector summary", (await dlDialog().getByRole("button", { name: "Select pages" }).innerText()).includes("Page 1"));
await dlDialog().getByRole("button", { name: "Done" }).click();
const png1 = await runDownload();
const ihdr = new DataView(png1.bytes.buffer, png1.bytes.byteOffset);
check("D3 PNG bytes, 2x size, RGBA", sniff(png1.bytes) === "png" && ihdr.getUint32(16) === docSize.width * 2 && ihdr.getUint32(20) === docSize.height * 2 && png1.bytes[25] === 6, `${png1.name} ${ihdr.getUint32(16)}x${ihdr.getUint32(20)} type=${png1.bytes[25]}`);
const alpha0 = await page.evaluate(async (b64) => {
  const img = new Image();
  img.src = `data:image/png;base64,${b64}`;
  await img.decode();
  const c = document.createElement("canvas");
  c.width = img.width;
  c.height = img.height;
  const ctx = c.getContext("2d");
  ctx.drawImage(img, 0, 0);
  const d = ctx.getImageData(0, 0, c.width, c.height).data;
  let clear = 0;
  for (let i = 3; i < d.length; i += 4 * 97) if (d[i] === 0) clear++;
  return clear;
}, Buffer.from(png1.bytes).toString("base64"));
check("D3 transparent background has clear pixels", alpha0 > 100, String(alpha0));

// D4. JPG: all pages -> zip
await openDownload("JPG");
await dlDialog().getByRole("slider", { name: "Quality" }).fill("60");
await dlDialog().getByRole("button", { name: "Select pages" }).click();
await dlDialog().getByRole("checkbox", { name: /^All pages/ }).check();
await dlDialog().getByRole("button", { name: "Done" }).click();
const jz = await runDownload();
const JSZip = (await import("jszip")).default;
const jzip = await JSZip.loadAsync(jz.bytes);
const jpgs = Object.values(jzip.files).filter((f) => !f.dir);
const jpgHeads = await Promise.all(jpgs.map(async (f) => sniff(await f.async("uint8array"))));
check("D4 multi-page JPG zip with valid JPEGs", sniff(jz.bytes) === "zip" && jpgs.length === total && jpgHeads.every((h) => h === "jpg"), `${jz.name} ${jpgs.length}/${total}`);
check("D4 progress indicator shown during multi-page export", sawProgress);

// D5. PDF compressed vs high quality
const { PDFDocument } = await import("pdf-lib");
await openDownload("PDF");
await dlDialog().getByRole("radio", { name: "Compressed" }).click();
const pdfC = await runDownload();
const pdfDoc = await PDFDocument.load(pdfC.bytes);
check("D5 compressed PDF: header, all pages, px*0.75 pt", sniff(pdfC.bytes) === "pdf" && pdfDoc.getPageCount() === total && Math.round(pdfDoc.getPage(0).getWidth()) === Math.round(docSize.width * 0.75), `${pdfC.bytes.length} bytes`);
await dlDialog().getByRole("radio", { name: "High quality" }).click();
const pdfP = await runDownload();
check("D5 print PDF larger than compressed", sniff(pdfP.bytes) === "pdf" && pdfP.bytes.length > pdfC.bytes.length * 1.3, `${pdfC.bytes.length} < ${pdfP.bytes.length}`);

// D6. PPTX
await openDownload("PPTX");
const ppt = await runDownload();
const pzip = await JSZip.loadAsync(ppt.bytes);
const slides = Object.keys(pzip.files).filter((n) => /^ppt\/slides\/slide\d+\.xml$/.test(n));
const slideXml = (await Promise.all(slides.map((n) => pzip.file(n).async("string")))).join("");
check("D6 PPTX package with one slide per page", sniff(ppt.bytes) === "zip" && !!pzip.file("ppt/presentation.xml") && slides.length === total, `${slides.length}/${total}`);
check("D6 PPTX keeps editable text boxes", (slideXml.match(/<a:t>[^<]+<\/a:t>/g) ?? []).length >= 3 && slideXml.includes("txBox=\"1\""));

// D7. JSON backup via the share grid
await dlDialog().getByRole("button", { name: "Back" }).click();
await shareDialog().getByRole("button", { name: "Backup JSON" }).click();
const js = await runDownload();
const backup = JSON.parse(Buffer.from(js.bytes).toString("utf8"));
check("D7 JSON backup is the full document", backup.schemaVersion === 1 && backup.pages.length === total && js.name.endsWith(".json"));
await page.keyboard.press("Escape");

// D8. Pixel accuracy: export vs the live 1:1 render in the viewer
await page.getByRole("menuitem", { name: "Share" }).click();
await shareDialog().getByRole("button", { name: "Copy view-only link" }).click();
const copiedUrl = await page.evaluate(() => navigator.clipboard.readText());
check("D8 view-only link copied", /\/view\?preview=1$/.test(copiedUrl), copiedUrl);
await page.keyboard.press("Escape");
const vctx = await browser.newContext({ viewport: { width: docSize.width + 120, height: docSize.height + 200 }, acceptDownloads: true });
const view = await vctx.newPage();
const verrors = [];
view.on("pageerror", (e) => verrors.push(String(e)));
// Share wrote the snapshot into the editor context's storage: copy it across.
const snap = await page.evaluate(() => localStorage.getItem("easel:preview:v1"));
await view.goto(BASE + "/view");
await view.evaluate((s) => localStorage.setItem("easel:preview:v1", s), snap);
await view.goto(copiedUrl.replace(/^https?:\/\/[^/]+/, BASE));
await view.getByText(/^Page 1 \/ \d+$/).waitFor();
check("D8 viewer has no editor chrome", (await view.getByRole("menubar").count()) === 0 && (await view.getByText("View only").count()) === 1 && (await view.getByRole("button", { name: "Download PDF" }).count()) === 1);
await view.getByRole("combobox", { name: "Zoom level" }).selectOption("1");
await view.evaluate(() => document.fonts.ready);
await view.waitForTimeout(400);
const shot = await view.getByRole("img", { name: /^Page 1/ }).screenshot();
const pngFull = (await (async () => {
  await openDownload("PNG");
  await dlDialog().getByRole("slider", { name: "Size" }).fill("1");
  const t = dlDialog().getByRole("switch", { name: "Transparent background" });
  if ((await t.getAttribute("aria-checked")) === "true") await t.click();
  await dlDialog().getByRole("button", { name: "Select pages" }).click();
  await dlDialog().getByRole("checkbox", { name: /^All pages/ }).uncheck();
  await dlDialog().getByRole("checkbox", { name: "Page 1", exact: true }).check();
  await dlDialog().getByRole("button", { name: "Done" }).click();
  return runDownload();
})()).bytes;
await page.keyboard.press("Escape");
const diff = await view.evaluate(
  async ([a, b]) => {
    const load = async (s) => {
      const i = new Image();
      i.src = `data:image/png;base64,${s}`;
      await i.decode();
      return i;
    };
    const [ia, ib] = await Promise.all([load(a), load(b)]);
    const w = Math.min(ia.width, ib.width);
    const h = Math.min(ia.height, ib.height);
    const px = (img) => {
      const c = document.createElement("canvas");
      c.width = w;
      c.height = h;
      const ctx = c.getContext("2d");
      ctx.drawImage(img, 0, 0);
      return ctx.getImageData(0, 0, w, h).data;
    };
    const da = px(ia);
    const db = px(ib);
    let sum = 0;
    let n = 0;
    for (let i = 0; i < da.length; i += 4 * 13) {
      sum += Math.abs(da[i] - db[i]) + Math.abs(da[i + 1] - db[i + 1]) + Math.abs(da[i + 2] - db[i + 2]);
      n += 3;
    }
    return { mean: sum / n, w, h, wa: ia.width, wb: ib.width };
  },
  [Buffer.from(shot).toString("base64"), Buffer.from(pngFull).toString("base64")],
);
check("D8 exported PNG matches the on-screen render (mean diff < 4/255)", diff.mean < 4 && Math.abs(diff.wa - diff.wb) <= 1, JSON.stringify(diff));

// D9. Viewer navigation + Download PDF
await view.getByRole("button", { name: "Next page" }).click();
check("D9 viewer page switcher", (await view.getByText(`Page 2 / ${total}`).count()) === 1 && (await view.getByRole("list", { name: "Page thumbnails" }).getByRole("button").count()) === total);
await view.keyboard.press("ArrowLeft");
check("D9 viewer keyboard navigation", (await view.getByText(`Page 1 / ${total}`).count()) === 1);
const [vdl] = await Promise.all([view.waitForEvent("download", { timeout: 120000 }), view.getByRole("button", { name: "Download PDF" }).click()]);
const vpdf = join(OUT, "viewer-" + vdl.suggestedFilename());
await vdl.saveAs(vpdf);
check("D9 viewer Download PDF", sniff(new Uint8Array(readFileSync(vpdf))) === "pdf");
await view.screenshot({ path: join(OUT, "batch4-view.png") });
check("D9 viewer without errors", verrors.length === 0, verrors.join(" | "));
const empty = await (await browser.newContext()).newPage();
await empty.goto(BASE + "/view?preview=1");
// (Next.js also renders an empty role="alert" route announcer, so match by text.)
const friendly = empty.getByRole("alert").filter({ hasText: "No shared preview" });
await friendly.waitFor({ timeout: 10000 }).catch(() => {});
check("D9 missing preview shows a friendly error", (await friendly.count()) === 1 && (await empty.getByRole("heading", { name: "This design can’t be shown" }).count()) === 1);
await vctx.close();

// D10. Present split menu + full-screen controls
await page.getByRole("menuitem", { name: "All present modes" }).click();
const modeNames = await page.getByRole("menu", { name: "Present modes" }).getByRole("menuitem").allInnerTexts();
check("D10 present modes menu: Full screen, Client view", modeNames.map((t) => t.split("\n")[0]).join(",") === "Full screen,Client view", modeNames.join(","));
await page.getByRole("menuitem", { name: /^Full screen/ }).click();
const pres = page.getByRole("dialog", { name: "Presentation" });
await pres.waitFor();
const counter = () => pres.getByLabel("Slide counter").innerText();
await page.keyboard.press(" ");
const c2 = await counter();
await page.keyboard.press("ArrowLeft");
const c1 = await counter();
await page.keyboard.press("End");
const cEnd = await counter();
check("D10 Space / ArrowLeft / End navigate", c2.startsWith("2 /") && c1.startsWith("1 /") && cEnd === `${total} / ${total}`, `${c2} ${c1} ${cEnd}`);
await page.mouse.move(400, 400);
const visible = (await pres.getByRole("toolbar", { name: "Presentation controls" }).getAttribute("data-idle")) === "false";
await page.waitForTimeout(3000);
const hidden = (await pres.getByRole("toolbar", { name: "Presentation controls" }).getAttribute("data-idle")) === "true";
await page.mouse.move(500, 500);
check("D10 hover controls show on move and fade when idle", visible && hidden && (await pres.getByRole("toolbar", { name: "Presentation controls" }).getAttribute("data-idle")) === "false");
await pres.getByRole("button", { name: "Previous slide" }).click();
check("D10 on-screen previous button", (await counter()).startsWith(`${total - 1} /`));
await page.keyboard.press("Escape");
check("D10 Esc exits the presentation", (await pres.count()) === 0);
await page.screenshot({ path: join(OUT, "batch4-editor.png") });

// ================= Batch 4A: rulers/guides, resize, shadows, copy style, comments, notes, timer, grid =================
const savedDoc = async () => {
  await page.waitForTimeout(800);
  return page.evaluate(() => JSON.parse(localStorage.getItem("easel:document:v1")));
};
page.once("dialog", (d) => d.accept().catch(() => {})); // an earlier once-handler may also be pending
await page.getByRole("menuitem", { name: "File" }).click();
await page.getByRole("menuitem", { name: /^New presentation/ }).click();
await page.getByRole("button", { name: "Fit to screen" }).click();
await settle();

// E1. Rulers (Shift+R), File > Rulers and guides submenu, unit switch
await page.locator("#canvas").click({ position: { x: 5, y: 300 } });
await page.keyboard.press("Shift+R");
check("E1 Shift+R shows rulers", (await page.locator('[data-ruler="x"]').count()) === 1 && (await page.locator('[data-ruler="y"]').count()) === 1);
await page.getByRole("menuitem", { name: "File" }).click();
await page.getByRole("menuitem", { name: "Rulers and guides" }).hover();
const rgItems = await page.getByRole("menu", { name: "Rulers and guides" }).locator('[role^="menuitem"]').allInnerTexts();
const rulerCb = page.getByRole("menuitemcheckbox", { name: /Show rulers and guides/ });
check("E1 submenu: Show rulers and guides (checked, Shift+R) / Add guides / Show margins / Show print bleed",
  rgItems.length === 4 && (await rulerCb.getAttribute("aria-checked")) === "true" && rgItems[0].includes("Shift+R") && /Add guides/.test(rgItems[1]) && /Show margins/.test(rgItems[2]) && /Show print bleed/.test(rgItems[3]), rgItems.join(" | "));
await page.getByRole("menuitemcheckbox", { name: "Show margins" }).click();
await page.getByRole("menuitem", { name: "File" }).click();
await page.getByRole("menuitem", { name: "Rulers and guides" }).hover();
await page.getByRole("menuitemcheckbox", { name: "Show print bleed" }).click();
check("E1 margins and bleed overlays", (await page.locator('[data-overlay="margins"]').count()) === 1 && (await page.locator('[data-overlay="bleed"]').count()) === 1);
await page.getByRole("button", { name: /^Ruler units: px/ }).click();
check("E1 ruler unit cycles px -> in", (await page.getByRole("button", { name: /^Ruler units: in/ }).count()) === 1);
await page.getByRole("button", { name: /^Ruler units: in/ }).click();
await page.getByRole("button", { name: /^Ruler units: mm/ }).click();
await page.getByRole("button", { name: /^Ruler units: cm/ }).click();

// E2. Drag a guide out of the ruler; double-click deletes; drag off page deletes; each one undo step
const pageBox = await page.locator("[data-painting], [data-stage-page]").first().boundingBox().catch(() => null);
const hr = await page.locator('[data-ruler="x"]').boundingBox();
const canvasBox = await page.locator("#canvas").boundingBox();
const midX = canvasBox.x + canvasBox.width / 2;
await page.mouse.move(midX, hr.y + 10);
await page.mouse.down();
await page.mouse.move(midX, hr.y + 120, { steps: 6 });
await page.mouse.move(midX, hr.y + 200, { steps: 6 });
await page.mouse.up();
check("E2 dragging from the top ruler creates a horizontal guide", (await page.locator('[data-guide="y"]').count()) === 1, String(pageBox));
const g1 = (await savedDoc()).pages[0].guides;
check("E2 guide stored on the page", g1.length === 1 && g1[0].axis === "y" && g1[0].pos > 0, JSON.stringify(g1));
await page.locator('[data-guide="y"]').dblclick();
check("E2 double-click deletes the guide", (await page.locator('[data-guide="y"]').count()) === 0);
await pressUndo();
check("E2 undo restores it (one step)", (await page.locator('[data-guide="y"]').count()) === 1);
const gb = await page.locator('[data-guide="y"]').boundingBox();
await page.mouse.move(midX, gb.y + gb.height / 2);
await page.mouse.down();
await page.mouse.move(midX, hr.y + 5, { steps: 8 });
await page.mouse.up();
check("E2 dragging a guide off the page deletes it", (await page.locator('[data-guide="y"]').count()) === 0);
await page.getByRole("menuitem", { name: "File" }).click();
await page.getByRole("menuitem", { name: "Rulers and guides" }).hover();
await page.getByRole("menuitem", { name: "Add guides…" }).click();
const gd = page.getByRole("dialog", { name: "Add guides" });
await gd.getByRole("button", { name: "3 columns" }).click();
await gd.getByRole("button", { name: "Add guides" }).click();
check("E2 Add guides: 3 columns -> 2 vertical guides", (await page.locator('[data-guide="x"]').count()) === 2);
await pressUndo();
check("E2 Add guides undone in one step", (await page.locator('[data-guide="x"]').count()) === 0);

// E3. Resize popover: preset + custom, each one undo step, content scaled
const openElements = async () => {
  const tab = page.getByRole("tab", { name: "Elements" });
  if ((await tab.getAttribute("aria-selected")) !== "true" || (await page.getByRole("tabpanel").count()) === 0) await tab.click();
};
await openElements();
await page.getByRole("button", { name: "Add Square graphic to the canvas" }).first().click();
const before3 = (await savedDoc()).pages[0].elements[0];
await page.getByRole("menuitem", { name: "Resize" }).click();
const rz = page.getByRole("region", { name: "Resize options" });
check("E3 Resize options popover with search + presets", (await rz.getByRole("searchbox", { name: "Search resize options" }).count()) === 1 && (await rz.getByRole("button", { name: /Instagram Post/ }).count()) === 1);
await rz.getByRole("searchbox").fill("story");
check("E3 search filters presets", (await rz.getByRole("list", { name: "Resize presets" }).getByRole("button").count()) === 2);
await rz.getByRole("searchbox").fill("");
await rz.getByRole("button", { name: /Instagram Post/ }).click();
const d3 = await savedDoc();
const after3 = d3.pages[0].elements[0];
check("E3 preset resizes to 1080x1080 and scales content", d3.size.width === 1080 && d3.size.height === 1080 && Math.abs(after3.width - before3.width * (1080 / 1920)) < 0.5, `${JSON.stringify(d3.size)} w ${before3.width}->${after3.width}`);
await pressUndo();
check("E3 resize undone in one step", (await savedDoc()).size.width === 1920);
await page.getByRole("menuitem", { name: "Resize" }).click();
await rz.getByRole("button", { name: /^Custom size/ }).click();
await rz.getByRole("spinbutton", { name: "Width" }).fill("1000");
await rz.getByRole("spinbutton", { name: "Height" }).fill("500");
check("E3 custom size: units, lock and orientation controls", (await rz.getByRole("combobox", { name: "Units" }).count()) === 1 && (await rz.getByRole("button", { name: "Lock the aspect ratio" }).count()) === 1 && (await rz.getByRole("group", { name: "Orientation" }).getByRole("button").count()) === 3);
await rz.getByRole("button", { name: "Resize", exact: true }).click();
const d3b = await savedDoc();
check("E3 custom resize 1000x500", d3b.size.width === 1000 && d3b.size.height === 500, JSON.stringify(d3b.size));
await pressUndo();
await page.getByRole("button", { name: "Fit to screen" }).click();

// E4. Shadows (Drop) on canvas
await els().first().click();
await page.getByRole("toolbar", { name: "Selection toolbar" }).getByRole("button", { name: "Shadows" }).click();
const shp = page.getByRole("group", { name: "Shadow effects" });
check("E4 Shadows panel tiles", (await shp.getByRole("button").count()) === 5);
await shp.getByRole("button", { name: "Drop" }).click();
check("E4 drop shadow rendered on canvas", (await els().first().locator('[data-shadow="drop"]').count()) === 1 && /drop-shadow/.test(await els().first().locator('[data-shadow="drop"]').evaluate((n) => n.style.filter)));
check("E4 Drop controls: Blur amount, Angle, Distance, Intensity, Colour",
  (await page.getByRole("slider", { name: "Blur amount" }).count()) === 1 && (await page.getByRole("slider", { name: "Angle" }).count()) === 1 && (await page.getByRole("slider", { name: "Distance" }).count()) === 1 && (await page.getByRole("slider", { name: "Intensity" }).count()) === 1 && (await page.getByLabel("Shadow colour").count()) === 1);
await page.getByRole("slider", { name: "Distance" }).fill("100");
await page.getByRole("slider", { name: "Intensity" }).fill("100");
await shp.getByRole("button", { name: "Outline" }).click();
check("E4 outline swaps the effect", (await els().first().locator('[data-shadow="outline"]').count()) === 1 && (await page.getByRole("slider", { name: "Size" }).count()) === 1);
await pressUndo();
check("E4 undo returns to Drop", (await els().first().locator('[data-shadow="drop"]').count()) === 1);

// E5. Shadow in exported PNG (pixel check) with margins/bleed/guides visible on canvas
const sd = await savedDoc();
const sel = sd.pages[0].elements[0];
const pngShadow = (await (async () => {
  await openDownload("PNG");
  await dlDialog().getByRole("slider", { name: "Size" }).fill("1");
  const t = dlDialog().getByRole("switch", { name: "Transparent background" });
  if ((await t.getAttribute("aria-checked")) === "true") await t.click();
  return runDownload();
})()).bytes;
await page.keyboard.press("Escape");
await page.keyboard.press("Escape");
const px = await page.evaluate(
  async ([b64, pts]) => {
    const i = new Image();
    i.src = `data:image/png;base64,${b64}`;
    await i.decode();
    const c = document.createElement("canvas");
    c.width = i.width;
    c.height = i.height;
    const x = c.getContext("2d");
    x.drawImage(i, 0, 0);
    return { w: i.width, v: pts.map(([px, py]) => Array.from(x.getImageData(Math.round(px), Math.round(py), 1, 1).data).slice(0, 3)) };
  },
  [Buffer.from(pngShadow).toString("base64"), [[sel.x + sel.width + 6, sel.y + sel.height + 6], [sel.x - 6, sel.y - 6], [41, 300]]],
);
const lum = (c) => (c[0] + c[1] + c[2]) / 3;
check("E5 drop shadow present in exported PNG (down-right darker than up-left)", px.w === 1920 && lum(px.v[0]) < 200 && lum(px.v[1]) > 245, JSON.stringify(px));
check("E5 margins/bleed overlays excluded from export", lum(px.v[2]) > 245, JSON.stringify(px.v[2]));

// E6. Copy style (format painter)
await els().first().click();
await page.keyboard.press("Control+d");
await settle();
for (let k = 0; k < 40; k++) await page.keyboard.press("Shift+ArrowRight");
const ids6 = await els().evaluateAll((n) => n.map((x) => x.dataset.elementId));
const target6 = els().nth(ids6.length - 1);
await target6.click();
await page.getByRole("toolbar", { name: "Selection toolbar" }).getByRole("button", { name: "Shadows" }).click();
await page.getByRole("group", { name: "Shadow effects" }).getByRole("button", { name: "None" }).click();
await page.getByRole("toolbar", { name: "Selection toolbar" }).getByRole("button", { name: "Shadows" }).click();
check("E6 second element has no shadow", (await target6.locator("[data-shadow]").count()) === 0);
await els().first().click();
await page.getByRole("button", { name: "Copy style" }).click();
check("E6 Style button pressed + status chip", (await page.getByRole("button", { name: "Copy style" }).getAttribute("aria-pressed")) === "true" && (await page.getByRole("status").filter({ hasText: "paste its style" }).count()) === 1);
await target6.click();
check("E6 next click pastes the style (shadow + fill) and disarms", (await target6.locator('[data-shadow="drop"]').count()) === 1 && (await page.getByRole("status").filter({ hasText: "paste its style" }).count()) === 0);
await pressUndo();
check("E6 paste undone in one step", (await target6.locator("[data-shadow]").count()) === 0);
await els().first().click();
await page.keyboard.press("Control+Alt+c");
check("E6 Ctrl+Alt+C arms", (await page.getByRole("status").filter({ hasText: "paste its style" }).count()) === 1);
await page.keyboard.press("Escape");
check("E6 Esc cancels", (await page.getByRole("status").filter({ hasText: "paste its style" }).count()) === 0);

// E7. Comments: add, marker, reply, resolve, delete
await els().first().click();
await page.getByRole("toolbar", { name: "Selection toolbar" }).getByRole("button", { name: "Comment" }).click();
const cc = page.getByRole("region", { name: "Comments" });
await cc.getByRole("textbox", { name: "Comment" }).fill("Please <b>check</b> the colour");
await cc.getByRole("button", { name: "Comment", exact: true }).click();
check("E7 thread created as plain text + marker", (await cc.getByText("Please <b>check</b> the colour").count()) === 1 && (await page.locator("[data-comment-marker]").count()) === 1 && (await cc.locator("b").count()) === 0);
check("E7 thread nav 1 / 1 and Submit reply disabled when empty", (await cc.getByText("1 / 1").count()) === 1 && (await cc.getByRole("button", { name: "Submit reply" }).isDisabled()));
await cc.getByRole("textbox", { name: "Reply" }).fill("Fixed");
await cc.getByRole("button", { name: "Submit reply" }).click();
check("E7 reply added", (await cc.getByRole("list", { name: "Replies" }).getByText("Fixed").count()) === 1);
const d7 = await savedDoc();
check("E7 comments stored in the document", d7.pages[0].comments.length === 1 && d7.pages[0].comments[0].replies.length === 1 && d7.pages[0].comments[0].elementId === sel.id, JSON.stringify(d7.pages[0].comments).slice(0, 200));
check("E7 top bar badge counts open threads", (await page.getByRole("menuitem", { name: "View all comments" }).innerText()).includes("1"));
await cc.getByRole("button", { name: "Resolve" }).click();
check("E7 resolve closes the card and hides the marker", (await cc.count()) === 0 && (await page.locator("[data-comment-marker]").count()) === 0);
await pressUndo();
check("E7 resolve undone in one step", (await page.locator("[data-comment-marker]").count()) === 1);
await page.locator("[data-comment-marker]").click();
await cc.getByRole("button", { name: "Delete thread" }).click();
check("E7 delete thread", (await page.locator("[data-comment-marker]").count()) === 0 && (await savedDoc()).pages[0].comments.length === 0);
await els().first().click();
await page.keyboard.press("Control+Alt+n");
check("E7 Ctrl+Alt+N opens the composer", (await cc.getByRole("textbox", { name: "Comment" }).count()) === 1);
await page.keyboard.press("Escape");
await page.keyboard.press("Escape");

// E8. Notes drawer + Present notes (N)
await page.getByRole("button", { name: "Notes", exact: true }).click();
await page.getByRole("textbox", { name: "Notes" }).fill("Welcome everyone to the quarterly review");
check("E8 notes panel: page time + character count", (await page.getByText("40 out of 5,000 characters used").count()) === 1 && (await page.getByText(/^Page time: \d+s$/).count()) === 1);
check("E8 Download notes enabled", !(await page.getByRole("button", { name: "Download notes" }).isDisabled()));
check("E8 notes stored on the page", (await savedDoc()).pages[0].notes === "Welcome everyone to the quarterly review");
await page.getByRole("button", { name: "Notes", exact: true }).click();
await page.getByRole("menuitem", { name: "Present", exact: true }).click();
const pres8 = page.getByRole("dialog", { name: "Presentation" });
await pres8.waitFor();
await page.keyboard.press("n");
check("E8 N shows speaker notes in Present", (await pres8.getByRole("complementary", { name: "Speaker notes" }).getByText("Welcome everyone").count()) === 1);
await page.keyboard.press("Escape");

// E9. Timer
await page.getByRole("button", { name: "Show timer" }).click();
const tm = page.getByRole("region", { name: "Timer" });
check("E9 timer shows 05:00 with +/- 1 min", (await tm.getByRole("textbox", { name: "Edit minutes" }).inputValue()) === "05" && (await tm.getByRole("textbox", { name: "Edit seconds" }).inputValue()) === "00" && (await tm.getByRole("button", { name: "Add 1 minute" }).count()) === 1);
await tm.getByRole("button", { name: "Start timer" }).click();
await page.waitForTimeout(1600);
const running = await tm.getByRole("textbox", { name: "Edit seconds" }).inputValue();
await tm.getByRole("button", { name: "Pause timer" }).click();
check("E9 countdown runs and pauses", running !== "00" && (await tm.getByRole("button", { name: "Start timer" }).count()) === 1, running);
await tm.getByRole("button", { name: "Reset timer" }).click();
check("E9 reset returns to 05:00", (await tm.getByRole("textbox", { name: "Edit minutes" }).inputValue()) === "05" && (await tm.getByRole("textbox", { name: "Edit seconds" }).inputValue()) === "00");
await tm.getByRole("button", { name: "Hide timer" }).click();

// E10. Grid view: add / duplicate / delete / reorder / Esc
await page.getByRole("button", { name: "Grid view" }).click();
const gv = page.getByRole("region", { name: "Grid view" });
const tiles = () => gv.locator("[data-grid-tile]");
check("E10 grid view replaces the canvas", (await gv.count()) === 1 && (await page.locator('[data-ruler="x"]').count()) === 0 && (await tiles().count()) === 1);
await gv.getByRole("button", { name: "Add page", exact: true }).click();
await gv.getByRole("button", { name: "Duplicate page" }).click();
check("E10 add + duplicate", (await tiles().count()) === 3);
await gv.getByRole("button", { name: "Delete page" }).click();
check("E10 delete", (await tiles().count()) === 2);
const order0 = (await savedDoc()).pages.map((p) => p.id);
await tiles().nth(1).dragTo(tiles().nth(0), { targetPosition: { x: 10, y: 40 } });
const order1 = (await savedDoc()).pages.map((p) => p.id);
check("E10 drag reorders pages", order1[0] === order0[1] && order1[1] === order0[0], `${order0} -> ${order1}`);
await pressUndo();
check("E10 reorder undone in one step", (await savedDoc()).pages.map((p) => p.id).join() === order0.join());
await page.keyboard.press("Escape");
check("E10 Esc closes grid view", (await gv.count()) === 0 && (await page.locator('[data-ruler="x"]').count()) === 1);

// E11. View prefs persist across reload
await page.waitForTimeout(800);
await page.reload();
await page.getByRole("banner").waitFor();
check("E11 rulers/margins persist after reload", (await page.locator('[data-ruler="x"]').count()) === 1 && (await page.locator('[data-overlay="margins"]').count()) === 1);
await page.screenshot({ path: join(OUT, "batch4a-editor.png") });
await page.keyboard.press("Shift+R");

// ================= Batch 4B: tables, photo grids, charts =================
page.once("dialog", (d) => d.accept().catch(() => {}));
await page.getByRole("menuitem", { name: "File" }).click();
await page.getByRole("menuitem", { name: /^New presentation/ }).click();
await page.getByRole("button", { name: "Fit to screen" }).click();
await settle();
const openElements4b = async () => {
  await page.getByRole("tab", { name: "Elements" }).click();
  if (!(await page.getByRole("region", { name: "Tables" }).count())) await page.getByRole("tab", { name: "Elements" }).click();
  await page.getByRole("region", { name: "Tables" }).waitFor();
};
await openElements4b();

// F1. Elements: Tables / Grids / Charts sections
check("F1 Elements has 7 tables, 12 grids, 8 chart categories",
  (await page.getByRole("region", { name: "Tables" }).getByRole("button").count()) === 7 &&
  (await page.getByRole("region", { name: "Grids" }).getByRole("button", { name: /^Grid, \d+ cells?$/ }).count()) === 12 &&
  (await page.getByRole("region", { name: "Charts" }).locator("[data-chart-preset]").count()) === 8);

// F2. Grid: insert fills the page; click-to-assign and drop into slots; spacing; pan mode
await page.locator('[data-layout="2-cols"]').click();
const gridEl = page.locator("[data-element-id]").filter({ has: page.locator("[data-slot]") });
check("F2 grid inserted with 2 empty slots", (await gridEl.count()) === 1 && (await gridEl.locator('[data-slot-state="empty"]').count()) === 2);
const redPath = join(OUT, "red.png");
writeFileSync(redPath, Buffer.from((await page.evaluate(() => { const c = document.createElement("canvas"); c.width = 64; c.height = 48; const x = c.getContext("2d"); x.fillStyle = "#ff0000"; x.fillRect(0, 0, 64, 48); return c.toDataURL("image/png"); })).split(",")[1], "base64"));
await page.getByRole("tab", { name: "Uploads" }).click();
await page.locator('input[type="file"]').setInputFiles(redPath);
const redBtn = page.getByRole("button", { name: /red\.png/ }).first();
await redBtn.waitFor();
await redBtn.click();
check("F2 click-to-add fills the first empty slot", (await gridEl.locator('[data-slot="0"][data-slot-state="filled"]').count()) === 1);
const steps0 = (await savedDoc()).pages[0].elements.length;
await redBtn.dragTo(gridEl.locator('[data-slot="1"]'));
await settle();
check("F2 drop onto a slot fills it (no new element)", (await gridEl.locator('[data-slot-state="filled"]').count()) === 2 && (await savedDoc()).pages[0].elements.length === steps0);
await gridEl.locator('[data-slot="0"]').click();
await page.getByRole("button", { name: /^Spacing, / }).click();
await page.getByRole("spinbutton", { name: "Grid spacing" }).fill("30");
const gdoc = (await savedDoc()).pages[0].elements.find((e) => e.type === "grid");
check("F2 grid spacing = 30, page-filling layout", gdoc?.gap === 30 && gdoc.width === docSize.width && gdoc.height === docSize.height, `gap ${gdoc?.gap}`);
await page.keyboard.press("Escape");
await gridEl.locator('[data-slot="0"]').dblclick();
check("F2 double-click a filled slot enters pan/zoom", (await page.getByRole("slider", { name: "Image zoom" }).count()) === 1);
await page.keyboard.press("Escape");
await page.keyboard.press("Escape");

// F3. Table: insert, double-click edit, Tab moves, merge, add row, undo
await openElements4b();
await page.getByRole("button", { name: "Add 3 columns × 4 rows to the canvas" }).click();
const tbl = page.locator("[data-element-id]").filter({ has: page.getByRole("table") });
check("F3 table inserted (3 × 4 cells)", (await tbl.count()) === 1 && (await tbl.locator("[data-cell]").count()) === 12);
await tbl.locator('[data-cell="1,0"]').dblclick();
await page.locator("[data-cell-editor]").waitFor();
await page.keyboard.type("Alpha");
await page.keyboard.press("Tab");
await page.keyboard.type("Beta");
await page.keyboard.press("Escape");
const tdoc = () => savedDoc().then((d) => d.pages[0].elements.find((e) => e.type === "table"));
let t3 = await tdoc();
check("F3 cell edit + Tab to next cell", t3.cells[1][0].text === "Alpha" && t3.cells[1][1].text === "Beta", `${t3.cells[1][0].text}|${t3.cells[1][1].text}`);
await tbl.locator('[data-cell="0,0"]').click();
await tbl.locator('[data-cell="0,1"]').click({ modifiers: ["Shift"] });
await page.getByRole("menuitem", { name: "Table options" }).click();
await page.getByRole("menuitem", { name: "Merge cells", exact: true }).click();
t3 = await tdoc();
check("F3 merge cells", t3.merges.length === 1 && t3.merges[0].cs === 2 && (await tbl.locator("[data-cell]").count()) === 11);
await page.getByRole("menuitem", { name: "Table options" }).click();
await page.getByRole("menuitem", { name: "Add row below" }).click();
check("F3 add row", (await tdoc()).cells.length === 5);
await pressUndo();
t3 = await tdoc();
check("F3 undo removes the row in one step (merge kept)", t3.cells.length === 4 && t3.merges.length === 1);

// F4. Border popover: scope + pattern + weight
await page.getByRole("button", { name: "Border", exact: true }).click();
const bpop = page.getByRole("dialog", { name: "Border" });
check("F4 border popover: 9 scopes, 5 patterns, weight 0-10", (await bpop.getByRole("radiogroup", { name: "Border scope" }).getByRole("radio").count()) === 9 && (await bpop.getByRole("radiogroup", { name: "Border style" }).getByRole("radio").count()) === 5 && (await bpop.getByRole("slider", { name: "Border weight" }).getAttribute("max")) === "10");
await bpop.getByRole("radio", { name: "Outer borders" }).click();
await bpop.getByRole("radio", { name: "Long dashes" }).click();
await bpop.getByRole("spinbutton", { name: "Border weight" }).fill("6");
t3 = await tdoc();
check("F4 outer borders dashed, 6 px; inner unchanged", t3.borders.top.style === "long-dash" && t3.borders.left.width === 6 && t3.borders.innerH.style === "solid", JSON.stringify(t3.borders.top));
// Close via the trigger: number fields stop key propagation, so Esc stays in the field.
await page.getByRole("button", { name: "Border", exact: true }).click();
check("F4 popover closes; focus leaves the field", (await bpop.count()) === 0 && (await page.evaluate(() => document.activeElement?.tagName)) !== "INPUT");

// F5. Drag a column line (one undo step)
const handle5 = tbl.locator('[data-track-handle="col"]').first();
const hb5 = await handle5.boundingBox();
const before5 = (await tdoc()).colWidths[0];
await page.mouse.move(hb5.x + hb5.width / 2, hb5.y + 30);
await page.mouse.down();
await page.mouse.move(hb5.x + hb5.width / 2 + 40, hb5.y + 30, { steps: 6 });
await page.mouse.up();
const after5 = (await tdoc()).colWidths[0];
await pressUndo();
const undone5 = (await tdoc()).colWidths[0];
check("F5 column resize by dragging; undone in one step", after5 > before5 + 0.02 && Math.abs(undone5 - before5) < 1e-9, `${before5.toFixed(3)} -> ${after5.toFixed(3)} -> ${undone5.toFixed(3)}`);
await page.keyboard.press("Escape");
await page.keyboard.press("Escape");

// F6. Chart: insert, edit data, switch type, paste CSV, settings
await openElements4b();
await page.getByRole("region", { name: "Charts" }).locator('[data-chart-preset="bar"]').click();
check("F6 bar chart inserted as SVG", (await page.locator('[data-element-id] [data-chart="bar"]').count()) === 1);
await page.getByRole("button", { name: "Edit chart" }).click();
const cpanel = page.getByRole("region", { name: "Chart" });
await cpanel.getByRole("textbox", { name: "Sales, Number of employees" }).fill("120");
const cdoc = () => savedDoc().then((d) => d.pages[0].elements.find((e) => e.type === "chart"));
check("F6 Data tab edits a value", (await cdoc()).data.rows[0].values[0] === 120);
await cpanel.getByRole("combobox", { name: "Select chart type" }).selectOption("donut");
check("F6 type switcher -> donut", (await page.locator('[data-element-id] [data-chart="donut"]').count()) === 1 && (await page.locator('[data-element-id] [data-chart="bar"]').count()) === 0);
await cpanel.getByRole("button", { name: "Paste CSV/TSV" }).click();
await cpanel.getByRole("textbox", { name: "Paste CSV or TSV data" }).fill("Fruit,Sold\nApples,30\nPears,20\nPlums,10");
await cpanel.getByRole("button", { name: "Import pasted data" }).click();
let c6 = await cdoc();
check("F6 CSV import replaces data", c6.data.rows.length === 3 && c6.data.labelHeader === "Fruit" && c6.data.rows[2].values[0] === 10);
await cpanel.getByRole("tab", { name: "Settings" }).click();
await cpanel.getByRole("switch", { name: "Legend" }).check();
c6 = await cdoc();
check("F6 Settings: legend on", c6.legend === true);
await page.keyboard.press("Escape");

// F7. Exports: PNG pixels (grid slot, table border, donut), PPTX native table
await openDownload("PNG");
await dlDialog().getByRole("slider", { name: "Size" }).fill("1");
const t7 = dlDialog().getByRole("switch", { name: "Transparent background" });
if ((await t7.getAttribute("aria-checked")) === "true") await t7.click();
const png7 = await runDownload();
const doc7 = await savedDoc();
const tb7 = doc7.pages[0].elements.find((e) => e.type === "table");
const ch7 = doc7.pages[0].elements.find((e) => e.type === "chart");
const px7 = await page.evaluate(
  async ([b64, size, tb, ch]) => {
    const i = new Image();
    i.src = `data:image/png;base64,${b64}`;
    await i.decode();
    const c = document.createElement("canvas");
    c.width = i.width;
    c.height = i.height;
    const x = c.getContext("2d");
    x.drawImage(i, 0, 0);
    const k = i.width / size.width;
    const at = (px, py) => Array.from(x.getImageData(Math.round(px * k), Math.round(py * k), 1, 1).data);
    let blue = 0;
    const d = x.getImageData(Math.round(ch.x * k), Math.round(ch.y * k), Math.round(ch.width * k), Math.round(ch.height * k)).data;
    for (let j = 0; j < d.length; j += 4) if (d[j + 2] > 200 && d[j] < 120) blue++;
    // Table edge pixels that are dark (#111827), not chart blue: scan the left border.
    let dark = 0;
    for (let yy = tb.y; yy < tb.y + tb.height; yy += 2) {
      const [r, g, b] = at(tb.x, yy);
      if (r < 90 && g < 90 && b < 90) dark++;
    }
    return { slot: at(size.width / 4, size.height / 2), dark, blue, w: i.width };
  },
  [Buffer.from(png7.bytes).toString("base64"), docSize, tb7, ch7],
);
check("F7 PNG: grid slot image, table border and donut slices render", px7.slot[0] > 200 && px7.slot[1] < 60 && px7.dark > 10 && px7.blue > 500, JSON.stringify(px7));
await openDownload("PPTX");
const ppt7 = await runDownload();
const pz7 = await JSZip.loadAsync(ppt7.bytes);
const sx7 = await pz7.file("ppt/slides/slide1.xml").async("string");
check("F7 PPTX: native table (merged span, cell text) + grid/chart pictures", sx7.includes("<a:tbl>") && /gridSpan="2"/.test(sx7) && sx7.includes(">Alpha<") && (sx7.match(/<p:pic>/g) ?? []).length >= 2);
await page.keyboard.press("Escape");

// F8. Present + view-only render all three
await page.getByRole("menuitem", { name: "Present", exact: true }).click();
const pres8b = page.getByRole("dialog", { name: "Presentation" });
await pres8b.waitFor();
check("F8 Present renders table, grid and chart", (await pres8b.getByRole("table").count()) === 1 && (await pres8b.locator('[data-slot-state="filled"]').count()) === 2 && (await pres8b.locator('[data-chart="donut"]').count()) === 1);
await page.keyboard.press("Escape");
await page.getByRole("menuitem", { name: "Share" }).click();
await shareDialog().getByRole("button", { name: "Copy view-only link" }).click();
const vurl = await page.evaluate(() => navigator.clipboard.readText());
await page.keyboard.press("Escape");
const snap8 = await page.evaluate(() => localStorage.getItem("easel:preview:v1"));
const vctx8 = await browser.newContext({ viewport: { width: 1400, height: 1000 } });
const v8 = await vctx8.newPage();
await v8.goto(BASE + "/view");
await v8.evaluate((s) => localStorage.setItem("easel:preview:v1", s), snap8);
await v8.goto(vurl.replace(/^https?:\/\/[^/]+/, BASE));
await v8.getByText(/^Page 1 \/ \d+$/).waitFor();
const v8c = [await v8.getByRole("table").count(), await v8.locator('[data-slot-state="filled"]').count(), await v8.locator('[data-chart="donut"]').count(), await v8.locator("[data-track-handle]").count()];
check("F8 view-only renders table, grid and chart (no editing affordances)", v8c.join() === "1,2,1,0", v8c.join());
await vctx8.close();
await page.screenshot({ path: join(OUT, "batch4b-editor.png") });

// ================= Batch 4B-2: chart library, themes, type switching =================
page.once("dialog", (d) => d.accept().catch(() => {}));
await page.getByRole("menuitem", { name: "File" }).click();
await page.getByRole("menuitem", { name: /^New presentation/ }).click();
await page.getByRole("button", { name: "Fit to screen" }).click();
await settle();
await openElements4b();
const chartsRoot = page.getByRole("region", { name: "Charts" });
await chartsRoot.getByRole("button", { name: "See all" }).click();
const lib = page.getByRole("tabpanel");
await lib.getByRole("heading", { name: "Charts", exact: true }).waitFor();
const catNames = ["Bar charts", "Line charts", "Pie and donut charts", "Area charts", "Scatter and dot charts", "Hierarchy charts", "Infographic charts", "Other charts"];
const catCounts = [];
for (const n of catNames) catCounts.push(await lib.getByRole("region", { name: n }).locator("[data-chart-preset]").count());
check("G1 Charts library: back, search, Start with data, 8 categories", (await lib.getByRole("button", { name: "Go back" }).count()) === 1 && (await lib.getByRole("searchbox", { name: "Search charts" }).or(lib.getByLabel("Search charts")).count()) === 1 && (await lib.getByRole("button", { name: "Start with data" }).count()) === 1 && catCounts.join() === "5,4,3,2,2,2,3,3", catCounts.join());
check("G1 thumbnails are SVG previews", (await lib.locator("[data-chart-preset] svg[data-chart]").count()) === 24);
await lib.getByRole("region", { name: "Pie and donut charts" }).getByRole("button", { name: "See all" }).click();
check("G2 See all adds themed design variants", (await lib.getByRole("region", { name: "Pie and donut charts" }).locator("[data-chart-preset]").count()) === 12);
await lib.getByRole("region", { name: "Pie and donut charts" }).getByRole("button", { name: "Show less" }).click();
await lib.getByLabel("Search charts").fill("gauge");
check("G3 search finds the gauge", (await lib.locator("[data-chart-preset]").count()) === 1 && (await lib.locator('[data-chart-preset="semi-donut"]').count()) === 1);
await lib.getByLabel("Search charts").fill("");

// G4. Start with data -> bar chart + chart panel on the Data tab
await lib.getByRole("button", { name: "Start with data" }).click();
const gpanel = page.getByRole("region", { name: "Chart" });
await gpanel.waitFor();
check("G4 Start with data inserts a chart and opens the Data tab", (await page.locator('[data-element-id] [data-chart="bar"]').count()) === 1 && (await gpanel.getByRole("tab", { name: "Data" }).getAttribute("aria-selected")) === "true" && (await gpanel.getByRole("table", { name: "Chart data" }).count()) === 1);
const chartsDoc = () => savedDoc().then((d) => d.pages[0].elements.filter((e) => e.type === "chart"));
const g4 = (await chartsDoc())[0];

// G5. Type switch keeps data; one undo step
const typeOptions = await gpanel.getByRole("combobox", { name: "Select chart type" }).locator("option").count();
await gpanel.getByRole("combobox", { name: "Select chart type" }).selectOption("radar");
let g5 = (await chartsDoc())[0];
check("G5 type dropdown lists every type; switch to radar keeps the data", typeOptions === 20 && g5.chartType === "radar" && JSON.stringify(g5.data) === JSON.stringify(g4.data) && (await page.locator('[data-element-id] [data-chart="radar"]').count()) === 1, `${typeOptions} types`);
for (const t of ["treemap", "progress-ring", "funnel", "semi-donut", "bubble", "area-stacked", "bar-horizontal-stacked", "histogram"]) await gpanel.getByRole("combobox", { name: "Select chart type" }).selectOption(t);
check("G5 switching through 8 more types renders each", (await page.locator('[data-element-id] [data-chart="histogram"]').count()) === 1 && errors.length === 0);
// Undo shortcuts ignore keys typed into the <select>: move focus off it first (panel stays open).
await page.evaluate(() => document.activeElement?.blur());
await pressUndo();
g5 = (await chartsDoc())[0];
check("G5 undo steps back one type at a time", g5.chartType === "bar-horizontal-stacked", g5.chartType);

// G6. Settings: theme picker + fill style + point style
await gpanel.getByRole("tab", { name: "Settings" }).click();
const themes = gpanel.getByRole("radiogroup", { name: "Colour theme" }).getByRole("radio");
check("G6 9 colour themes", (await themes.count()) === 9);
await gpanel.getByRole("radio", { name: "Dark contrast" }).click();
let g6 = (await chartsDoc())[0];
check("G6 Dark contrast theme recolours data and background", g6.palette === "dark" && g6.background === "#0f172a" && g6.data.series[0].color === "#38bdf8");
await gpanel.getByRole("radiogroup", { name: "Fill" }).getByRole("radio", { name: "Gradient" }).click();
check("G6 gradient fill renders SVG gradients", (await page.locator("[data-element-id] [data-chart] linearGradient").count()) > 0 && (await chartsDoc())[0].fillStyle === "gradient");
await gpanel.getByRole("combobox", { name: "Select chart type" }).selectOption("line");
await gpanel.getByRole("radiogroup", { name: "Points" }).getByRole("radio", { name: "Outlined" }).click();
await gpanel.getByRole("radiogroup", { name: "Lines" }).getByRole("radio", { name: "Smooth" }).click();
g6 = (await chartsDoc())[0];
check("G6 line: outlined points + smooth", g6.pointStyle === "outlined" && g6.smooth === true && g6.chartType === "line");
await pressUndo();
check("G6 undo reverts only the last setting", (await chartsDoc())[0].smooth === false && (await chartsDoc())[0].pointStyle === "outlined");
await page.keyboard.press("Escape");

// G7. Insert one chart from each category (pie long labels too)
await openElements4b();
await chartsRoot.getByRole("button", { name: "See all" }).click();
for (const id of ["pie", "progress-ring", "treemap", "bubble", "funnel"]) await lib.locator(`[data-chart-preset="${id}"][data-chart-theme="classic"]`).first().click();
const charts7 = await chartsDoc();
check("G7 inserts from the library (6 charts on the page)", charts7.length === 6 && ["pie", "progress-ring", "treemap", "bubble", "funnel"].every((t) => charts7.some((c) => c.chartType === t)));
// Pie labels stay inside the chart box on screen
const pieEl = page.locator("[data-element-id]").filter({ has: page.locator('[data-chart="pie"]') });
const pb = await pieEl.boundingBox();
const pieText = await pieEl.locator("text").evaluateAll((ns) => ns.map((n) => n.getBoundingClientRect()).map((r) => ({ l: r.left, r: r.right })));
check("G7 pie labels inside the chart box", pieText.length > 0 && pieText.every((r) => r.l >= pb.x - 1 && r.r <= pb.x + pb.width + 1), JSON.stringify({ box: [Math.round(pb.x), Math.round(pb.x + pb.width)], min: Math.round(Math.min(...pieText.map((t) => t.l))), max: Math.round(Math.max(...pieText.map((t) => t.r))) }));
await page.keyboard.press("Escape");

// G8. Exports: PNG has the chart colours; PPTX has a picture with alt text per chart
await openDownload("PNG");
await dlDialog().getByRole("slider", { name: "Size" }).fill("1");
const png8 = await runDownload();
const colours8 = await page.evaluate(async (b64) => {
  const i = new Image();
  i.src = `data:image/png;base64,${b64}`;
  await i.decode();
  const c = document.createElement("canvas");
  c.width = i.width;
  c.height = i.height;
  const x = c.getContext("2d");
  x.drawImage(i, 0, 0);
  const d = x.getImageData(0, 0, c.width, c.height).data;
  const set = new Set();
  for (let j = 0; j < d.length; j += 4 * 97) set.add((d[j] >> 4) * 256 + (d[j + 1] >> 4) * 16 + (d[j + 2] >> 4));
  return set.size;
}, Buffer.from(png8.bytes).toString("base64"));
check("G8 PNG export draws the charts", colours8 > 20, `${colours8} colour buckets`);
await openDownload("PPTX");
const ppt8 = await runDownload();
const sx8 = await (await JSZip.loadAsync(ppt8.bytes)).file("ppt/slides/slide1.xml").async("string");
const alts = [...sx8.matchAll(/descr="([^"]*)"/g)].map((m) => m[1]);
check("G8 PPTX: one picture per chart with a data summary as alt text", (sx8.match(/<p:pic>/g) ?? []).length === 6 && alts.filter((a) => / chart of /.test(a)).length === 6, alts.slice(0, 2).join(" | "));
await page.keyboard.press("Escape");

// G9. Present + view-only render every chart
await page.getByRole("menuitem", { name: "Present", exact: true }).click();
const pres9 = page.getByRole("dialog", { name: "Presentation" });
await pres9.waitFor();
check("G9 Present renders all 6 charts", (await pres9.locator("[data-chart]").count()) === 6);
await page.keyboard.press("Escape");
await page.getByRole("menuitem", { name: "Share" }).click();
await shareDialog().getByRole("button", { name: "Copy view-only link" }).click();
const vurl9 = await page.evaluate(() => navigator.clipboard.readText());
await page.keyboard.press("Escape");
const snap9 = await page.evaluate(() => localStorage.getItem("easel:preview:v1"));
const vctx9 = await browser.newContext({ viewport: { width: 1400, height: 1000 } });
const v9 = await vctx9.newPage();
await v9.goto(BASE + "/view");
await v9.evaluate((s) => localStorage.setItem("easel:preview:v1", s), snap9);
await v9.goto(vurl9.replace(/^https?:\/\/[^/]+/, BASE));
await v9.getByText(/^Page 1 \/ \d+$/).waitFor();
check("G9 view-only renders all 6 charts", (await v9.locator("[data-chart]").count()) === 6);
await vctx9.close();
await page.screenshot({ path: join(OUT, "batch4b2-editor.png") });

// ================= Batch 4C: element animations, page animations, transitions =================
page.once("dialog", (d) => d.accept().catch(() => {}));
await page.getByRole("menuitem", { name: "File" }).click();
await page.getByRole("menuitem", { name: /^New presentation/ }).click();
await page.getByRole("button", { name: "Fit to screen" }).click();
await settle();
await openTab("Text");
await page.getByRole("button", { name: "Add a heading" }).click();
await page.keyboard.press("Escape");
await openTab("Elements");
await page.getByRole("button", { name: "Add Square graphic to the canvas" }).first().click();
await page.keyboard.press("Escape");
const h_heading = els().nth(0);
const h_selToolbar = () => page.getByRole("toolbar", { name: "Selection toolbar" });
const h_stageAnims = (loc) => loc.evaluate((n) => n.getAnimations().filter((a) => a.playState === "running" || a.playState === "pending").length);

// H1. Toolbar Animate opens the Animate panel (Page | Text tabs, Text + General tiles)
await h_heading.click({ position: { x: 8, y: 8 } });
await h_selToolbar().getByRole("button", { name: /^Animate/ }).click();
const h_anim = page.getByRole("region", { name: "Animate", exact: true });
await h_anim.waitFor();
await page.waitForTimeout(400); // drawer width transition
const h_animBox = await h_anim.boundingBox();
check(
  "H1 Animate panel: Page | Text tabs, Text tiles, 10 General tiles, 340 px",
  (await h_anim.getByRole("tab", { name: "Page" }).count()) === 1 &&
    (await h_anim.getByRole("tab", { name: "Text" }).getAttribute("aria-selected")) === "true" &&
    (await h_anim.getByRole("region", { name: "Text animations" }).getByRole("switch").count()) === 2 &&
    (await h_anim.getByRole("region", { name: "General animations" }).getByRole("switch").count()) === 10 &&
    Math.abs(h_animBox.width - 340) <= 2,
  `w=${Math.round(h_animBox.width)}`,
);

// H2. Hover preview animates the element on canvas without a document edit
const h_before2 = JSON.stringify((await savedDoc()).pages);
await h_anim.getByRole("switch", { name: "Pop" }).hover();
await page.waitForTimeout(120);
const h_running2 = await h_stageAnims(h_heading);
await h_anim.getByRole("button", { name: "Play page" }).hover();
await page.waitForTimeout(120);
const h_left2 = await h_stageAnims(h_heading);
const h_after2 = JSON.stringify((await savedDoc()).pages);
check("H2 hovering a tile previews it on canvas; leaving restores; no edit", h_running2 > 0 && h_left2 === 0 && h_after2 === h_before2, `running=${h_running2} left=${h_left2} edit=${h_after2 !== h_before2}`);

// H3. Apply Rise (one undo step) -> options inset
await h_anim.getByRole("switch", { name: "Rise" }).click();
let h_d3 = await savedDoc();
const h_opts = h_anim.getByRole("group", { name: "Rise options" });
check(
  "H3 Rise applied with options inset (Animate, Speed, Direction, Delay, Order, Reverse exit)",
  h_d3.pages[0].elements[0].animation?.kind === "rise" &&
    (await h_anim.getByRole("switch", { name: "Rise" }).getAttribute("aria-checked")) === "true" &&
    (await h_opts.getByRole("group", { name: "Animate" }).getByRole("button").count()) === 3 &&
    (await h_opts.getByRole("slider", { name: "Speed (seconds)" }).count()) === 1 &&
    (await h_opts.getByRole("group", { name: "Direction" }).getByRole("button").count()) === 2 &&
    (await h_opts.getByRole("slider", { name: "Delay (seconds)" }).count()) === 1 &&
    (await h_opts.getByRole("spinbutton", { name: "Order" }).count()) === 1 &&
    (await h_opts.getByRole("switch", { name: "Reverse exit animation" }).count()) === 1,
);
await page.evaluate(() => document.activeElement?.blur());
await page.keyboard.press("Control+z");
h_d3 = await savedDoc();
const h_undone3 = !h_d3.pages[0].elements[0].animation;
await page.keyboard.press("Control+y");
h_d3 = await savedDoc();
check("H3 apply is one undo step (undo removes, redo restores)", h_undone3 && h_d3.pages[0].elements[0].animation?.kind === "rise");

// H4. Speed preset, direction, trigger; toolbar name; remove
await h_opts.getByRole("button", { name: "Fast" }).click();
await h_opts.getByRole("button", { name: "Down" }).click();
await h_opts.getByRole("button", { name: "On enter" }).click();
let h_a4 = (await savedDoc()).pages[0].elements[0].animation;
check("H4 Fast / Down / On enter saved", h_a4.speed === 0.45 && h_a4.direction === "down" && h_a4.trigger === "enter", JSON.stringify(h_a4));
check("H4 toolbar button reports the animation", (await h_selToolbar().getByRole("button", { name: "Animate (animation applied)" }).count()) === 1);
await h_anim.getByRole("button", { name: "Remove animation" }).click();
h_a4 = (await savedDoc()).pages[0].elements[0].animation;
check("H4 Remove animation clears it", h_a4 === undefined && (await h_anim.getByRole("button", { name: "Remove animation" }).isDisabled()));

// H5. Page Animations: preset animates every element; Apply to all pages
await page.getByRole("button", { name: "Add page" }).click();
await openTab("Elements");
await page.getByRole("button", { name: "Add Square graphic to the canvas" }).first().click();
await page.getByRole("button", { name: /^Page 1/ }).click();
await settle();
await page.keyboard.press("Escape");
await page.getByRole("toolbar", { name: "Selection toolbar" }).getByRole("button", { name: /^Animate/ }).click();
const h_pageAnim = page.getByRole("region", { name: "Page Animations", exact: true });
await h_pageAnim.waitFor();
check("H5 no selection shows Page Animations with 6 featured presets", (await h_pageAnim.getByRole("region", { name: "Featured page animations" }).getByRole("switch").count()) === 6 && (await h_pageAnim.getByRole("tab").count()) === 0);
await h_pageAnim.getByRole("switch", { name: "Simple" }).click();
let h_d5 = await savedDoc();
check(
  "H5 Simple animates every element on the page (text rise, shape fade, staggered order)",
  h_d5.pages[0].animation?.style === "simple" && h_d5.pages[0].elements[0].animation?.kind === "rise" && h_d5.pages[0].elements[1].animation?.kind === "fade" && h_d5.pages[0].elements[1].animation?.order === 1 && !h_d5.pages[1].animation,
);
await h_pageAnim.getByRole("button", { name: "Apply to all pages" }).click();
h_d5 = await savedDoc();
check("H5 Apply to all pages", h_d5.pages[1].animation?.style === "simple" && h_d5.pages[1].elements[0].animation?.kind === "fade");
await page.evaluate(() => document.activeElement?.blur());
await page.keyboard.press("Control+z");
h_d5 = await savedDoc();
check("H5 Apply to all pages is one undo step", !h_d5.pages[1].animation && h_d5.pages[0].animation?.style === "simple");
await page.keyboard.press("Control+y");

// H6. Play page runs the enter animations on the stage
await h_pageAnim.getByRole("button", { name: "Play page" }).click();
await page.waitForTimeout(60);
const h_playing6 = await page.locator("main [data-element-id]").evaluateAll((ns) => ns.reduce((n, el) => n + el.getAnimations().length, 0));
await page.waitForTimeout(1600);
const h_after6 = await page.locator("main [data-element-id]").evaluateAll((ns) => ns.reduce((n, el) => n + el.getAnimations().length, 0));
check("H6 Play page animates the stage elements and finishes clean", h_playing6 >= 2 && h_after6 === 0, `${h_playing6} -> ${h_after6}`);

// H7. Transition h_marker -> Transitions panel -> Slide with duration + direction
const h_marker = page.getByRole("button", { name: "Add transition after page 1" });
check("H7 marker between thumbnails (none after the last page)", (await h_marker.count()) === 1 && (await page.getByRole("button", { name: /transition after page 2/ }).count()) === 0);
await h_marker.click();
const h_trans = page.getByRole("region", { name: "Transitions", exact: true });
await h_trans.waitFor();
const h_tiles7 = await h_trans.getByRole("group", { name: "Transitions" }).getByRole("button").allInnerTexts();
check("H7 8 transition tiles", h_tiles7.map((t) => t.trim()).join("|") === "None|Dissolve|Slide|Circle Wipe|Colour Wipe|Line Wipe|Flow|Stack", h_tiles7.join("|"));
await h_trans.getByRole("button", { name: "Slide", exact: true }).click();
const h_sopts = h_trans.getByRole("group", { name: "Slide options" });
const h_slider7 = h_sopts.getByRole("slider", { name: "Duration (seconds)" });
check("H7 Duration slider 0.2-1.5 and Direction", (await h_slider7.getAttribute("min")) === "0.2" && (await h_slider7.getAttribute("max")) === "1.5" && (await h_sopts.getByRole("group", { name: "Direction" }).getByRole("button").count()) === 4);
await h_sopts.getByRole("spinbutton", { name: "Duration (seconds)" }).fill("0.8");
await h_sopts.getByRole("button", { name: "Left" }).click();
let h_d7 = await savedDoc();
check("H7 Slide saved on page 1", h_d7.pages[0].transition?.kind === "slide" && h_d7.pages[0].transition?.duration === 0.8 && !h_d7.pages[1].transition, JSON.stringify(h_d7.pages[0].transition));
check("H7 marker now reads Change transition", (await page.getByRole("button", { name: "Change transition after page 1" }).count()) === 1);
await h_trans.getByRole("button", { name: "Apply between all pages" }).click();
h_d7 = await savedDoc();
check("H7 Apply between all pages leaves the last page without one", h_d7.pages[0].transition?.kind === "slide" && !h_d7.pages[1].transition);

// H8. Present: enter animations on open, then exits -> transition layers -> enters on the next slide
await page.getByRole("button", { name: /^Page 1/ }).click();
await page.getByRole("menuitem", { name: "Present", exact: true }).click();
const h_pres8 = page.getByRole("dialog", { name: "Presentation" });
await h_pres8.waitFor();
const h_openAnims = await h_pres8.evaluate((n) => n.getAnimations({ subtree: true }).length);
await page.waitForTimeout(1500);
await page.keyboard.press("ArrowRight");
const h_layered = await page
  .waitForFunction(() => document.querySelectorAll('[role="dialog"] [data-slide-layer]').length === 2, null, { timeout: 4000 })
  .then(() => true)
  .catch(() => false);
await page.waitForFunction(() => document.querySelector('[role="dialog"] [data-slide-player]')?.getAttribute("data-slide-mode") === "idle", null, { timeout: 5000 }).catch(() => {});
await page.waitForTimeout(1500);
const h_rest8 = await h_pres8.evaluate((n) => ({
  layers: n.querySelectorAll("[data-slide-layer]").length,
  running: n.getAnimations({ subtree: true }).length,
  opacity: [...n.querySelectorAll("[data-anim-id]")].map((e) => getComputedStyle(e).opacity),
}));
check("H8 Present plays enter animations on open", h_openAnims >= 2, `${h_openAnims}`);
check("H8 next slide: transition layers both pages", h_layered);
check("H8 then settles: one layer, no running animations, elements at rest", h_rest8.layers === 1 && h_rest8.running === 0 && h_rest8.opacity.every((o) => o === "1"), JSON.stringify(h_rest8));
check("H8 counter shows slide 2", (await h_pres8.getByLabel("Slide counter").innerText()).trim() === "2 / 2");
await page.keyboard.press("Escape");

// H9. /view plays the transition when paging; reduced motion swaps instantly
await page.getByRole("menuitem", { name: "Share" }).click();
await shareDialog().getByRole("button", { name: "Copy view-only link" }).click();
const h_vurl = await page.evaluate(() => navigator.clipboard.readText());
await page.keyboard.press("Escape");
const h_snap10 = await page.evaluate(() => localStorage.getItem("easel:preview:v1"));
for (const reduced of [false, true]) {
  const vc = await browser.newContext({ viewport: { width: 1400, height: 1000 }, reducedMotion: reduced ? "reduce" : "no-preference" });
  const v = await vc.newPage();
  await v.goto(BASE + "/view");
  await v.evaluate((s) => localStorage.setItem("easel:preview:v1", s), h_snap10);
  await v.goto(h_vurl.replace(/^https?:\/\/[^/]+/, BASE));
  await v.getByText(/^Page 1 \/ \d+$/).waitFor();
  const onLoad = await v.evaluate(() => document.getAnimations().length);
  await v.waitForTimeout(1500);
  await v.getByRole("button", { name: "Next page" }).click();
  const two = await v
    .waitForFunction(() => document.querySelectorAll("[data-slide-layer]").length === 2, null, { timeout: 3000 })
    .then(() => true)
    .catch(() => false);
  await v.getByText(/^Page 2 \/ \d+$/).waitFor();
  if (!reduced) check("H9 /view: enter animations on load, transition layers on Next", onLoad >= 2 && two, `anims=${onLoad}`);
  else check("H9 /view with reduced motion: no animations, no transition", onLoad === 0 && !two, `anims=${onLoad}`);
  await vc.close();
}

// H10. Static exports render the resting state (PNG pixels) and PPTX still builds
await page.getByRole("button", { name: /^Page 1/ }).click();
await openDownload("PNG");
await dlDialog().getByRole("slider", { name: "Size" }).fill("1");
await dlDialog().getByRole("button", { name: "Select pages" }).click();
await dlDialog().getByRole("checkbox", { name: /^All pages/ }).uncheck();
await dlDialog().getByRole("checkbox", { name: "Page 1", exact: true }).check();
await dlDialog().getByRole("button", { name: "Done" }).click();
const h_png10 = await runDownload();
const h_d10 = await savedDoc();
const h_sq = h_d10.pages[0].elements[1];
const h_px10 = await page.evaluate(
  async ([b64, r]) => {
    const i = new Image();
    i.src = `data:image/png;base64,${b64}`;
    await i.decode();
    const c = document.createElement("canvas");
    c.width = i.width;
    c.height = i.height;
    const x = c.getContext("2d");
    x.drawImage(i, 0, 0);
    const at = (px, py) => [...x.getImageData(Math.round(px), Math.round(py), 1, 1).data];
    return { centre: at(r.x + r.width / 2, r.y + r.height / 2), w: i.width };
  },
  [Buffer.from(h_png10.bytes).toString("base64"), { x: h_sq.x, y: h_sq.y, width: h_sq.width, height: h_sq.height }],
);
const h_fillHex = h_sq.fill.replace("#", "");
const h_want = [0, 2, 4].map((k) => parseInt(h_fillHex.slice(k, k + 2), 16));
check("H10 PNG shows the animated square at rest (full opacity, final position)", h_px10.centre.slice(0, 3).every((v, k) => Math.abs(v - h_want[k]) <= 6) && h_px10.centre[3] === 255, `${h_px10.centre} vs ${h_want}`);
await openDownload("PPTX");
const h_ppt10 = await runDownload();
const h_sx10 = await (await JSZip.loadAsync(h_ppt10.bytes)).file("ppt/slides/slide1.xml").async("string");
check("H10 PPTX exports the animated slide's shapes", (h_sx10.match(/<p:sp>/g) ?? []).length >= 2 && !/p:timing/.test(h_sx10));
await page.keyboard.press("Escape");
await page.screenshot({ path: join(OUT, "batch4c-editor.png") });

check("no console/page errors", errors.length === 0, errors.slice(0, 3).join(" | "));
await browser.close();

const failed = results.filter((r) => !r.ok);
console.log(`\n${results.length - failed.length}/${results.length} checks passed. Screenshot: ${join(OUT, "editor.png")}`);
process.exit(failed.length ? 1 : 0);
