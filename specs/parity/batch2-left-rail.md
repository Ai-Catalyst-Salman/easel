# Batch 2 parity spec: left rail creative tools

Elements, Text and Text Effects, Font picker, Draw, Brand Kit.

- **Captured:** 2026-12-11, read-only, one state at a time.
- **Target:** CDP target `843736B4B6DF6AEB98202E14428CFA76` (the Presentation editor tab) on `127.0.0.1:9222`. No other target was attached.
- **Method:** `inspect_web_page` (DOM and accessibility tree only: no script sources, no storage keys or values, no cookies or tokens, no network bodies) plus `capture_web_screenshot` for geometry.
  - The user opened each state by hand and said "ready". I never clicked, typed, navigated or evaluated script in the page.
  - Scratch screenshots and accessibility extracts were kept outside `specs/` and deleted once this file was written.
- **Clean-room rule (unchanged from M1):**
  - This file records control inventory, layout geometry and interaction behaviour only.
  - It records no code, CSS, assets, icons, fonts, copy decks or template content.
  - The rebuild in `app/` uses its own visuals, wording and the OFL font catalogue.

Geometry was measured from 1920×827 screenshots at the browser zoom the user had (rail about 80 px). Treat pixel values as proportions, not exact CSS.

## Evidence

| State | What was open | Evidence id |
|---|---|---|
| S1 | Elements drawer, root, empty search | `ev_b34ed1ee308a190c40eb8aff210060f334907be37add598da920c793147ca74d` |
| S1b | Elements → Shapes sub-view | `ev_3472fb5e1eb3b9bff38e801c335d1a821030e1a61a01fa50d1cc7b60abc78d61` |
| S1c | Elements search "star" | `ev_b7ed65f73d4b54bf1bdd0444c166a5efb0041d105e7dc5f7e2f104a5b6e62cf8` |
| S1d | Elements → Frames sub-view | `ev_475033eaa100a2d3d637809b3a5853d1da3e9a9271920cfbf4e6275a09f2bdbf` |
| S2a | Text drawer | `ev_fc663f3ed4033fbc60e1d0bff83a9ca8d8bce8400ecc337e06c2092be867926b` |
| S2b | Text selected, Effects panel, nothing active; text toolbar | `ev_762ef76ab3c93153c416825dc0239589249dc2bf02f35e04dadd6ea1455e35f3` |
| S2c | Effects → Drop active | `ev_a72f58c66a08114e3b0e7a7779bbc8ec80b3813c9e7935ef77bb9c03b21690b7` |
| S2d | Frame selected, Effects (type-dependent list) | `ev_cd6efcb3807aec11e31a9c8a7f7356beb1bd6b659004ef8c6a3cd5882b8f0226` |
| S2e | Effects → Curve active | `ev_95cd6448bb2d661de53b9f7ee6d837e2fcfcd973f0a9b44fb431a94778e1966c` |
| S2f | Effects → Background active (+ Curve) | `ev_ce1d38b1e15650d2f69222b697583ecfc0e46a8c1e81372d2c7742b27e97303b` |
| S2g | Effects → Outline active | `ev_93b8cdf29d7b263570d759279ac2de0073cf07c3a8cba1a9d06403bd574f144e` |
| S2h | Effects → Glow active | `ev_442c52bed5a8ad2de4ef54e32da841bbb594186ebb0eb0fb3f4cd70e5db96c69` |
| S2i | Effects → Hollow active | `ev_d7bd98e1b3d069b3e937f05858acc5493ad988661784d7da2842a18fae49b580` |
| S2j | Font picker | `ev_2ed04e7611b9b642dfe2baab18c6c83f1ce41c3ba29dc73c45493848385535d2` |
| S3 | Tools → Draw (Pen) | `ev_e3a2aa6fe99097e4034ef742d1997221bea9def43a7bdb7791cac5a178278d08` |
| S4 | Brand panel (free tier) | `ev_1d9112f9a52f1364b6eb7e667b6c6be6fc21546fadb8ddf63757e0b9b2b6284f` |

Not captured:
- Parameter blocks for Echo, Splice, Neon and Glitch. The rebuild defines its own (marked *designed* below).
- The Lines, Shapes and Sticky-note tools inside the Tools dock.
- The populated Brand Kit (the account is free tier, so only the teaser and nav were visible).

## 0. Shared rail and drawer contract

- The rail is a vertical single-select `tablist` (the 9 tabs from M1). The tab label for AI differs in this build; we keep "AI".
- Drawer width depends on the tab:
  - **Default drawer:** about 400 px, one column.
  - **Brand:** about 630 px, two panes (nav about 200 px plus content).
  - **Tools:** no drawer. A floating dock sits over the canvas.
- The drawer **collapse handle** is a small rounded tab on the drawer's right edge, centred vertically, with a chevron-left. It is a `button "Collapse"`.
- **Contextual side panels:** Effects, Font and the shape and colour pickers use the drawer slot.
  - They replace its content and show an `h5` title plus a `Close` button. The rail stays visible.
  - Closing returns to the previous tab content.
- Tiles that insert content follow a two-part pattern. The primary button inserts ("Add *Name* graphic to the canvas"); a secondary hover button "Show details popup" (`aria-haspopup=dialog`) opens metadata. Click inserts at the visible page centre; drag inserts at the drop point (existing M1 contract).

## 1. Elements drawer

### 1.1 Root (S1)

| Order | Control | Role / name | Notes |
|---|---|---|---|
| 1 | Search | `search` > `searchbox "Search elements"` | Full width, about 62 px tall, large radius, leading magnifier. No filter button until there is a query. |
| 2 | Recently used | hidden `group` of item tiles | Appears once something has been inserted (S1b shows it). |
| 3 | Heading | text "Browse categories" | Bold, about 16 px. |
| 4 | Category grid | 14 `button`s | 3 columns. Each tile is about 68 px of art plus a label underneath; row pitch is about 118 px. |

Category order: Shapes, Graphics, Photos, Videos, 3D, Forms, Animations, Audio, Sheets, Tables, Charts, Frames, Grids, Mockups.

### 1.2 Category sub-view (S1b Shapes, S1d Frames)

- **Header row:** `button "Go back"` (arrow-left) + `heading` (h5) with the category name.
- **Search:** the same searchbox sits below the header, scoped to the category, with "Show filters" when there is a query.
- **"Recently used" row:** shown at the top when non-empty.
- **Sections:** each is a title button that opens the full list, a right-aligned `button "See all"`, and a horizontal carousel.
  - Shapes tiles are about 64 px with 5 visible. Frames tiles are about 90 px with 4 visible.
  - A `button "Next page of list"` chevron sits over a right-edge fade.
  - Section pitch is about 126 px.
- **Shapes sections:**
  - **Lines:** 6 presets that differ by endpoint cap (circle, square, filled square, diamond, dot to arrow). Each tile is named "Add this line to the canvas".
  - **Basic shapes:** square, rounded square, circle, triangle up, triangle down, diamond.
  - **Polygons:** pentagon, hexagon (vertical and horizontal), heptagon, octagon, cut-corner octagon.
  - **Stars:** 4, 5, 6, 8 and 12 points, and an inflated 8-point.
  - **Arrows:** right, left, up, down, and double-headed.
  - **Flowchart:** process, decision, document, input/output, terminator, block arrow.
  - **Speech bubbles:** square, round, cloud, oblong.
  - Clouds, Hearts, Banners, Teardrops, Cogs, Square stars, Organic shapes.
- **Default insert style:** solid fill (black in the observed product), no stroke.
- **Frames (masks):**
  - Sections: Basic shapes, Film and photo, Devices, Paper, Flowers, Blobs, Retro, Letters, Numbers.
  - An empty frame shows a placeholder image clipped to the frame shape. Dropping an image into it replaces the placeholder.

### 1.3 Search results (S1c)

- With a query, the searchbox gains a trailing `button "Clear"` and `button "Show filters"`.
- A horizontal `tablist` filters by type, with an underline indicator and an overflow chevron: All, Shapes, Graphics, Photos, Frames, 3D, Videos, Mockups, Charts, Audio, Animations.
- **"All"** shows:
  - a 3×3 grid of the best-matching shapes (about 108 px tiles),
  - then a full-width outlined `button "See all Shapes"`,
  - then a "See all" carousel section for each other type.
- Matching is on item names: "star" matched 4/5/6/7/8/10/11/13-pointed stars and a starburst.

## 2. Text drawer, toolbar, Effects, Font picker

### 2.1 Text drawer (S2a)

1. `searchbox "Search fonts and combinations"`.
2. Primary filled `button "Add a text box"` (about 44 px tall, full width), then a secondary outlined button for AI writing. AI is out of scope.
3. Collapsible `button "Brand Kit"` section with `Edit` and `button "Add your brand fonts"`. Brand fonts surface here.
4. "Default text styles": `Add a heading`, `Add a subheading`, `Add a little bit of body text`, each rendered at its own size.
5. "Dynamic text" list: Page numbers. Out of scope for Batch 2.
6. Apps carousel. Out of scope.
7. "Font combinations": a 2-column grid of square cards (about 168 px, grey background, rounded). Each card is a pre-styled heading, kicker and body group in two paired fonts, and the grid lazy-loads.

### 2.2 Text contextual toolbar (S2b)

`toolbar "Selected element common controls"` floats above the canvas, centred, in this order:

- **Font picker:** `button "Toggle font selector, current font: <name>"` (about 135 px, truncates). Opens the Font side panel (§2.4).
- **Font size:** `group "Font size"` = `Decrease font size` · `combobox "Font size"` (listbox popup) · `Increase font size`.
- **Text colour:** `button "Current text colour <name>"` (an "A" with a colour bar underneath).
- **Style toggles:**
  - `Bold`, `Italics`, `Underline`, `Strikethrough`, `Uppercase`, all `aria-pressed` toggles.
  - Bold and Italics are **disabled when the current font has no bold weight or italic style**.
- **Alignment:** one button that **cycles** Left, Centre, Right, Justify (`"Toggle text alignment, current alignment: Left"`).
- **Lists:** `List` toggle plus a `List settings` chevron (bulleted or numbered).
- **Spacing:** `Advanced settings` opens letter spacing and line height.
- **Transparency** (menu popup), **Effects** (opens §2.3), Animate and Position (out of scope).

A mini toolbar on the element itself holds Link, Comment, Lock and More. The rotate and move handles sit below the element.

### 2.3 Effects side panel (S2b–S2i)

- **Header:** `h5 "Effects"` + `Close`.
- **Style grid:** 3 columns of about 108 px square cards, each an "Ag" preview plus a label. The cards are `aria-pressed` toggles that act **like a radio group**: at most one style is active, and clicking the active one switches it off.
- The **active card's parameter block expands inline** directly below the grid. Every parameter is a label, a slider, and `Decrease`/spinbutton/`Increase`.
- A sticky footer `button "Remove effect"` appears while any style is active.
- A **`region "Shape"`** holds `Curve`, an independent toggle that **stacks with any style**.
- **The effect list depends on the element type (S2d):**
  - Text gets all 9 styles plus Curve.
  - Graphics and frames get only Drop, Glow, Echo and Glitch.
- **Advanced presets and Apps regions:** out of scope.

Text styles and parameters (observed defaults; *designed* means not captured):

| Style (observed label) | Batch 2 name | Parameters (range, default) |
|---|---|---|
| Drop | `shadow` | Direction −180..180 = −45°; Offset 0..100 = 20; Blur 0..100 = 10; Transparency 0..100 = 30 (acts as opacity); Colour = #000000 |
| Glow | `lift` | Intensity 0..100 = 40 (soft shadow below the glyphs, no colour control) |
| Echo | `echo` | *designed:* Direction −180..180 = −45; Offset 0..100 = 30; Colour = text colour |
| Outline | `outline` | Thickness 0..200 = 50; Colour = #bfbfbf |
| Background | `background` | Roundness 0..100 = 50; Spread 0..100 = 50; Transparency 0..100 = 100 (acts as opacity, so 100 = solid); Colour = #ffed00 |
| Splice | `splice` | *designed:* Thickness 0..100 = 50; Offset 0..100 = 30; Direction = −45; Colour = #ffd60a |
| Hollow | `hollow` | Thickness 0..100 = 50 (stroke uses the text colour, fill is transparent) |
| Neon | `neon` | *designed:* Intensity 0..100 = 50 (glow in the text colour) |
| Glitch | `glitch` | *designed:* Offset 0..100 = 30; Colour pair = cyan/magenta, as one "Colour" choice of 2 presets |
| Curve (Shape) | `curve` | −100..100. Our default when switched on is 50 (the user had set 8). The sign sets the arc direction; 0 = flat. The element box grows to fit the arc. |

### 2.4 Font side panel (S2j)

- **Header:** `h5 "Font"` + `Close`. Horizontal tabs: **Font** | Text styles (Text styles is out of scope).
- **Search:** `searchbox` with an example-style placeholder, plus a `Show filters` toggle.
- **Category chips:** a horizontal carousel, each chip rendered in a representative font. Observed: Handwriting, Corporate, Display, Headings, Paragraph, Sans Serif, Serif, Rounded, Modern, Bold, Elegant, Vintage, Calligraphy, Minimal, Brush, Slab Serif, Narrow, Geometric, Monospaced… (34).
- **Sections,** split by separators:
  - **Document fonts:** fonts used in the design. The current font's row is highlighted with a check.
  - **Recommended fonts.**
  - **Brand Kit:** collapsible. When empty it shows a single row: "No brand fonts — Add your brand fonts in Brand Kit".
  - **Popular fonts.**
- **Row (about 50 px):**
  - `Show the font styles for X`: an expand chevron revealing weights and italics.
  - `button "X"`: the font name **rendered in that font**.
  - A check if it's the current font, and a hover `More options` menu.
- **Footer:** "Upload a font" (paid). Out of scope.
- Picking a font applies straight away to the selection.

## 3. Draw (S3)

- The **Tools** rail tab opens **no drawer**. A floating vertical **dock** (about 64 px wide, large radius, shadow) docks at the left of the canvas area, with a round `Close` above it.
- **Dock tools** (`aria-pressed`): Select, **Draw**, Shapes, Lines, Sticky notes, Text, Signature, Tables.
- **With Draw active,** a second floating column appears to its right:
  - Brush buttons `Pen` (pressed), `Marker`, `Highlighter`, `Eraser`, drawn as illustrations tinted with the current colour. The highlighter shows yellow and translucent.
  - `button "Colour"`: a round swatch, default **#0571d3**.
  - `button "Settings"`: opens a popover card (about 316×190) anchored at the bottom of the column. It holds **Weight** 1..100 (default **4**) and **Transparency** 1..100 (default **100**), each a slider plus a number box.
- Strokes become vector elements that can be selected later, and the cursor shows a brush.

## 4. Brand panel (S4, free tier)

- **Two-pane drawer (about 630 px).**
- **Left nav (about 200 px):**
  - `combobox "Search"`, then a `menuitem "All Brand Templates"`.
  - **Kit switcher:** a dropdown button with a kit icon, the kit name "Brand Kit", and a chevron.
  - Nav list 1: **All assets** (selected, tinted background), Guidelines, Brand Templates.
  - Nav list 2: **Logos, Colours, Fonts**, Brand voice, Photos, Components, Graphics, Icons, Charts.
- **Content pane, "All assets", empty kit:**
  - A hero illustration and a one-line pitch, a primary upgrade button, and a secondary outlined `+ Start with 3 free colours`.
  - Then a separator, `h5 "Manage Brand Kit"`, and side-by-side outlined `Rename` and `Delete` buttons.
- Kits are **named**, **multiple** (there is a switcher), and can be **renamed** and **deleted**.
- Brand fonts are also consumed by the Text drawer (§2.1) and the Font panel's "Brand Kit" section (§2.4).

## 5. Interaction contracts for the rebuild (`app/`)

These are binding for Batch 2. The ledger tracks them.

1. **Undo:** every user action is **one undo step** in `zundo`.
   - That covers insert, apply effect, apply font, apply brand colour, toggle list, and a whole stroke.
   - A slider drag uses `beginGesture` on pointer-down and `endGesture` on pointer-up. Keyboard and number-box edits coalesce per control (800 ms).
   - An eraser drag that removes several strokes is one step.
2. **Sanitising:** every HTML or SVG string that enters the document goes through **DOMPurify** before it is stored or rendered. That includes text HTML, inserted icon SVG, brand logo SVG, imported JSON and the clipboard.
   - Text HTML uses an allowlist of inline formatting plus `ul`/`ol`/`li`, with style declarations filtered.
   - SVG uses the `svg` profile without filters, with `foreignObject`, `script`, `style`, event handlers and external `href` forbidden.
3. **Fonts:**
   - Google Fonts load from a curated OFL catalogue (30+ families, all weights declared in one stylesheet, glyph files fetched on demand).
   - Before measuring or rendering text in a newly applied or loaded family, the editor awaits `document.fonts.load(...)` and then `document.fonts.ready`. Auto-height re-measures after that.
   - Bold and italic are disabled when the family lacks them.
4. **Effects:** at most one style effect per text element, and `curve` stacks with it. Effects are CSS-only for straight text (`text-shadow`, `-webkit-text-stroke` with `paint-order`, a padded background pill) and SVG `textPath` for curved text.
5. **Draw:**
   - Pointer coordinates map through the zoom transform (`(client − pageRect.origin) / zoom`). Coalesced pointer events are used when available.
   - Points are simplified (tolerance scaled by 1/zoom) and smoothed into quadratic Béziers through midpoints. Each stroke commits as one `path` element on pointer-up.
   - The eraser deletes whole strokes that the eraser path touches.
6. **Brand Kit:**
   - Persisted locally (`localStorage`, versioned, zod-validated), with per-kit `updatedAt` for the Drive sync merge in Batch 5.
   - One click applies a colour (text colour, shape fill, or the line/path/icon stroke; the page background when nothing is selected), a font (to the selected text) or a logo (inserts it).
7. **Layout:**
   - The default drawer stays 300 px. This is a deliberate M1 divergence from the observed ~400 px, kept for canvas room at 1280 px.
   - The Brand drawer widens to 560 px with the two-pane layout.
   - Effects and Font open in the drawer slot with title plus Close.
8. **Deliberate divergences:**
   - The Tools tab keeps the M1 utilities drawer (JSON, shortcuts) and adds a **Draw** section. Picking a brush collapses the drawer and shows the floating draw dock, which matches the observed dock behaviour.
   - Elements categories are limited to what Batch 2 builds: Shapes, Lines, Icons. Frames, photos, video, audio, charts, tables, grids and mockups stay on the ledger.
