// Browser smoke test for Milestone 1 + Batch 2 (left-rail creative tools) + Batch 3 (images, frames, templates). Usage: node scripts/smoke.mjs [baseUrl]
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
await page.getByRole("menuitem", { name: "Present" }).click();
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

check("no console/page errors", errors.length === 0, errors.slice(0, 3).join(" | "));
await browser.close();

const failed = results.filter((r) => !r.ok);
console.log(`\n${results.length - failed.length}/${results.length} checks passed. Screenshot: ${join(OUT, "editor.png")}`);
process.exit(failed.length ? 1 : 0);
