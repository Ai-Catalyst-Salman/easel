# Batch 4A parity spec: Pro canvas tools

Scope: rulers and guides, margins and print bleed, Resize, Shadows, Notes, Timer, Grid view, Comments and Copy style.

Clean-room notes: control names, roles, ranges and geometry were observed read-only through the REA CDP tools on a Canva presentation (1920×1080 design, 1920×827 viewport). No Canva code, CSS, assets or copy is reused. Where the observation is silent, the rebuild decision is marked **(decision)**.

## Evidence

| State | What | Accessibility evidence | Screenshot evidence |
|---|---|---|---|
| T | Target list (`/design/…/edit`, target `843736B4…`) | `ev_a7d02a07b1ac5b2ae1b774e7be85dbcc7e6434400962fb8df54150caefe39d6a` | – |
| S1 | File menu → Rulers and guides submenu, rulers on | `ev_8d3e2e9f053243b676ba29bd9d4422646eb830fddf5a66d9c2e20a6f52058c10` | `ev_c2dfd86c2b6f0ddb42b2fd635ab9a431a2a0ab09e0fe41a4f8d1adca4f01256f` |
| S2 | Resize → Custom size, Units listbox open | `ev_99990479805363a42415474d4d7d6f4d4fa29baf5982064c8a64434f61b2b380` | `ev_cdafa74f6b4d143c186b0e28bcc2c7ac15344654f7387bfd555567e0b7c97931` |
| S3 | Image → Edit → Shadows, Drop | `ev_f5d62c16f64a44342adc6fc6091581be9a2c129e240587c46d2662c559e0260c` | `ev_c1a8621042d2cdefe75611208073e27b17c5b6d1782e3350693707463586e6c1` |
| S3b | Shadows, Outline | `ev_d23b621a8a66d94061e56a6ab38b5684fa856744638002ad9825e79008ff2c01` | `ev_158dd384f1d84513f6249711417bc94636b5fc3c21d542b391d0edb4bcf1f4c5` |
| S4 | Notes panel + Timer widget | `ev_4a4645c519f10185e85f69ae11009f9300038ad568b2153e51cac42646d9de9e` | `ev_0c18063b8fdd2068c9468b3d7b446abc53f5ec8b7f8469463ba0bb038b3e927a` |
| S4b | Grid view | `ev_4863198ccbe96e7130f2e40e30325f79b78af4ab3af4ca05be9f3b951494ada3` | `ev_6700267a304e2e3624d460c6d358215c98e1e08b1476393fe2aad86b5d2c39b3` |
| S5 | Comment thread + element More menu | `ev_af0186aca53b7ac14e3b27629cab82330dd6b83efffdc570ff9bf94702b7d95a` | `ev_79fa4b9c5b73a16316e39c7a2926f8d18494cbac29ee17e4ea0a1c6fe2591736` |
| S5b | Copy style armed | – (the capture failed because the host C: drive was full) | `ev_8e7495c0ed79aded340428eafa286faf38b7d2ad875d42394e887a35243a8184` |

### Not captured

- **Resize presets:** Canva's own preset list failed to load ("There was an error loading the list"). The *Copy & resize* / *Resize* footer was replaced by a paid upsell on this free account.
- **Shadows:** the Glow, Curved, Page lift, Angled and Backdrop settings (only Drop and Outline were opened). The colour dialog. Slider minimums (not exposed; assumed 0).
- **Rulers and guides:** the *Add guides* dialog, the margin and bleed overlays, and guide dragging.
- **Grid view:** a multi-page grid (the design had 1 page when opened), hover controls and drag reorder.
- **Comments:** the new-comment composer, the comment **More** menu, the resolved state and reactions.
- **Copy style:** the accessibility tree of the armed state, and the cursor.

## 1. Rulers and guides (S1)

**File menu placement.** The File menu panel is 240 px wide, top 43, with rows about 25.5 px tall and groups separated by rules. **Rulers and guides** is its own File item, with a `#` icon and a submenu, placed between *Page view* and *Save*. It is not under *Settings*.

**Submenu.** `role=menu "Rulers and guides"` is 240 px wide and opens to the right of its item. Items, in order:
1. **Show rulers and guides**: kbd chip `Shift+R`, trailing check when on.
2. **Add guides**: opens a dialog (not captured).
3. Separator.
4. **Show margins**.
5. **Show print bleed**.

**Rulers.**
- The top ruler is 18 px tall and the left ruler 18 px wide, both docked to the canvas viewport.
- Labels are in design px, every 100 units ("0 … 1900"), small grey type placed just right of or below the major tick, with minor ticks between.
- The ruler origin 0 is the page's top-left. The rulers scroll and zoom with the page.
- Each ruler is a single `role=button` (the drag source for new guides).

**Rebuild (decision).**
- **Menu:** the File menu gets a *Rulers and guides* submenu with `menuitemcheckbox` items: Show rulers and guides (Shift+R), Add guides…, Show margins, Show print bleed.
- **Rulers:**
  - Units: px / cm / in at 96 dpi, chosen with a small unit button in the ruler corner.
  - Major tick spacing comes from a 1-2-5 sequence, so labels stay at least about 60 screen px apart.
- **Guides:**
  - Dragging from the top ruler creates a horizontal guide (axis `y`); dragging from the left ruler creates a vertical guide (axis `x`).
  - Drag an existing guide to move it. Dragging it off the page, or double-clicking it, deletes it.
  - Every create, move or delete is one undo step.
  - Guides are stored per page (`page.guides`), so they survive reloads and JSON round-trips.
  - Element moves snap to guides (same 6 screen-px threshold as the smart guides).
- **Add guides dialog:** Columns, Rows and Gap (px). It adds evenly spaced guides as one undo step, and *Clear guides* removes all guides on the page.
- **Margins:** a dashed inset rectangle at `round(min(w,h) × 0.0375)` px (40 px on 1920×1080).
- **Print bleed:** a 3 mm (≈ 11 px) band drawn outside the page edge.
- **Never exported:** rulers, guides, margins and bleed are stage overlays, outside `PageView`, so they never appear in PNG/JPG/PDF/PPTX.

## 2. Resize (S2)

**Popover.** `region "Resize options"`, 300 px wide, anchored under the *Resize* top-bar item (which reports expanded=true). Radius about 12 with a shadow.

**Search.** `searchbox "Search resize options"`, full width, 30 px tall.

**Custom size sub-view.**
- Header: `button "Back"` + "Custom size".
- Row labels: *Width / Height / Units*. The row itself, in order:
  - checkbox "Toggle to include this custom dimension in the resize set";
  - `spinbutton "Width"` (71 px);
  - `spinbutton "Height"`;
  - `combobox "Units"`. Its listbox "Units" offers px ✓, in, mm, cm. Changing the unit converts the values;
  - `button "Lock the aspect ratio"` (padlock).
- Orientation tiles: buttons **Square**, **Portrait**, **Landscape**. The current orientation is disabled and highlighted.

**Rebuild (decision).**
- **One view:** search box, preset list, Custom size row, and a "Scale content to fit" checkbox (on by default).
- **Presets:**
  - Presentation (16:9) 1920×1080
  - Instagram Post (1:1) 1080×1080
  - Instagram Story (9:16) 1080×1920
  - A4 (portrait) 794×1123
  - A4 (landscape) 1123×794
  - Poster 1414×2000
  - Facebook cover 1640×624
- **Units:** px/in/mm/cm at 96 dpi. Values convert when the unit changes, and are clamped to the schema's 16–10000 px.
- **Footer:** a single **Resize** button. *Copy & resize* needs saved projects, so it is deferred to Batch 5.
- **Magic resize** (`lib/resize.ts`), one undo step:
  - Scale factor `s = min(nw/ow, nh/oh)`; content is centred in the new page.
  - Every element's box, font size, stroke and border widths, corner radius and letter spacing scale by `s`.
  - Guides map per axis.
  - With scaling off, only the page size changes.

## 3. Shadows (S3, S3b)

**Panel.** Floating card, 270 px wide. Header: `button "Go back"`, `heading "Shadows"`, `button "Compare (hold down)"`, `button "Close"`.

**Tiles.** 78×78 tiles in a 3-column grid, each a toggle with aria-pressed. Order:
- None (its own row);
- Glow, Drop, Outline;
- *(the selected effect's settings appear here)*;
- Curved, Page lift, Angled;
- Backdrop.

**Settings rows.** Each row is a label, a slider (track about 200 px, purple fill) and a numeric box. Maximum 100 for all.

| Effect | Controls (observed defaults) |
|---|---|
| Drop | Blur amount 20 · Angle 62 · Distance 50 · Colour `#000000` (swatch button, opens a dialog) · Intensity 50 |
| Outline | Size 25 · Colour `#000000` · Intensity 100 |

Choosing an effect resets its settings to that effect's defaults. On canvas, Drop is a soft shadow offset down-right at angle 62, and Outline is a hard silhouette edge (about 10 design px at Size 25 on a 1300 px image).

**Rebuild (decision).**

- **Schema:** `element.shadow = {kind, size, blur, angle, distance, intensity, color}` (all defaulted). `kind` is one of none / glow / drop / outline / curved; Page lift, Angled and Backdrop are not built.
- **Units:** `unit = max(w, h) / 100`.
- **Drop:**
  - θ = angle × 3.6°.
  - Offset `(-cos θ, -sin θ) × distance/100 × 10·unit`, so 62 points down-right.
  - Blur = blur/100 × 10·unit.
  - Opacity = intensity/100.
- **Glow:** Size 50, Intensity 60. Two stacked zero-offset drop-shadows with radius size/100 × 8·unit.
- **Outline:** Size 25, Intensity 100. 16 zero-blur drop-shadows on a circle of radius size/100 × 4·unit, giving a hard, shape-following edge.
- **Curved:** Size 50, Blur 40, Intensity 50. A blurred elliptical shadow under the bottom edge (84 % of the width, depth from Size).
- **Where shadows render:** in `ElementView`, as CSS `filter: drop-shadow(…)` on the content wrapper (the curved shadow is a sibling layer). The canvas, thumbnails, Present, `/view` and every raster export share it.
- **Export padding:** `rasterPad` grows by the shadow's extent, so PPTX picture fallbacks are not clipped.
- **PPTX:** native shapes with a Drop shadow map to the pptxgenjs outer shadow. Other shadows force the picture fallback.
- **Where the controls live:** a *Shadows* tool in the image Edit panel (a sub-view with Go back), and a *Shadows* button for shapes, graphics, drawings and frames. Text keeps its own Effects → Shadow.
- **Undo:** slider drags are one undo step each (`sliderGesture`); a tile click is one step.

## 4. Notes and Timer (S4)

**Notes panel.**
- Opens in the left side-panel slot (card x 54–324). The bottom-bar *Notes* button reports expanded=true.
- Header: "Page 1 - " + `textbox "Page title"` (placeholder "Add page title"), `button "Font size"` (menu), `button "Download notes"` (disabled when empty), `button "Close"`.
- Body: `textbox "Notes"`, multiline, placeholder "Start writing, or generate presenter notes quickly".
- Footer stats: "Page time: 0s" (button "Based on 140 words per minute") and "0 out of 5,000 characters used".
- AI note generation is out of scope.

**Timer widget.**
- The bottom-bar button toggles between "Show timer" and "Hide timer" (expanded).
- A floating white circle, about 150 px across, docked bottom-left of the canvas.
- A chip with `button "Subtract 1 minute"` · "1 min" · `button "Add 1 minute"`.
- `role=timer`, containing `button "Edit minutes"` "05" : `button "Edit seconds"` "00" (large digits, underlined when editable).
- Below: `button "Start timer"` (filled purple play) and `button "Reset timer"`.
- Defaults to 05:00.

**Rebuild (decision).**
- **Notes:** `sidePanel = "notes"`, edited against `page.notes` with typing coalesced into one undo step.
  - Font size menu: Small / Medium / Large (a view preference).
  - Download notes writes a `.txt` of every page's notes.
  - Limit 5,000 characters (UI only; the schema is unchanged so older documents still load).
  - The same notes reach PPTX (`addNotes`) and the Present view (press `N`, or the *Notes* button in the controls).
  - The client `/view` page never shows notes.
- **Timer:** `useEditor.timer` (not in history).
  - −/+ 1 minute, minutes and seconds editable with Enter / Esc.
  - Start/Pause/Reset; the countdown is based on `Date.now()` so it doesn't drift; the range is 0:00–99:59.
  - At 0 the role=timer turns red and announces "Time's up".
  - A running timer also shows in the presentation controls.

## 5. Grid view (S4b)

**Layout.**
- Grid view replaces the stage, page strip and side panel; the top bar stays.
- The bottom bar reduces to `button "Close grid view"` (expanded), Present and Help.
- Tiles flow from the top-left: a 16:9 thumbnail (137×78), a 2 px purple ring on the selected page, and below it the page number with notes and comment indicators.
- A floating toolbar centred at the top: **Add page**, **Duplicate page**, **Delete page**, **More**.
- An **Add page** tile comes last.

**Rebuild (decision).**
- **Toggle:** `gridView` in the store, from the bottom-bar *Grid view* button.
- **Tiles:**
  - 240 px wide, using the existing `ScaledPage`.
  - Click selects; double-click or Enter opens the page in the editor.
  - Arrow keys move focus.
  - Drag a tile to reorder; a drop indicator shows. **More** offers Move left / Move right as keyboard equivalents.
  - Each tile shows a page-title input.
- **Undo:** Add, Duplicate, Delete and Move are one step each.
- **Close:** Esc closes grid view.

## 6. Comments (S5)

**Opening and marking.**
- Element More menu: Copy `Ctrl+C`, **Copy style `Ctrl+Alt+C`**, Paste, Duplicate, Delete, Align to page ›, …, **Comment `Ctrl+Alt+N`**, Lock, …
- The selection mini-bar (`toolbar "Selected element common controls"`) has a *Comment* button.
- A commented element shows `button "View comment"`, a 26 px avatar bubble just outside its top-right corner.
- The page thumbnail shows "1 comment". The top bar shows `menuitem "View all comments"`.

**Thread card.**
- Docked at the top-right, 240 px wide.
- Header: `button "Back"`, `button "Previous comment"` · "1 / 1" · `button "Next comment"`, `button "Close"`.
- Each comment: avatar, bold author, relative time ("1 minute ago"), body.
- Comment actions: `button "Add reaction"`, `button "Resolve"`, `button "More"`.
- Reply composer: `textbox "Reply draft. Add a reply or @mention."` (placeholder "Reply..."), a toolbar (mention, emoji, sticker, upload, formatting), and `button "Submit reply"`, which is disabled while empty.

**Rebuild (decision).**
- **Schema:** `page.comments: Thread[]`.
  - Thread = `{id, elementId?, author, body, createdAt, resolved, replies[]}`.
  - Reply = `{id, author, body, createdAt}`.
  - Bodies are plain text (≤ 5000 chars), rendered as text nodes and never as HTML.
  - The author is "You" until Batch 5 adds accounts and Drive sync.
- **Undo:** add thread, reply, resolve/reopen, delete thread and delete reply are one step each.
- **UI:**
  - A *Comment* button in the selection toolbar and Ctrl+Alt+N open a composer ("Add a comment", **Comment** button).
  - Markers sit at the top-right of commented elements; unresolved threads only, plus the open thread.
  - A thread card docked top-right in the canvas area (300 px) with ‹ n / N › across the page's threads, Resolve/Reopen, More → Delete, and a reply box (Ctrl+Enter submits).
  - The top-bar *View all comments* button opens the card on the first thread.
  - A thread whose element was deleted shows "Element removed" and stays attached to the page.
- **Not built:** mentions, reactions, stickers and uploads (they need accounts).

## 7. Copy style (S5, S5b)

**Observed.** The toolbar shows **Style** (a paint roller with the label "Style"), and the More menu has *Copy style* `Ctrl+Alt+C`. While armed, the Style button stays pressed (lilac fill, purple outline). Clicking another element applies the style.

**Rebuild (decision).**
- **Pure helpers:** `lib/copyStyle.ts`, with `extractStyle(el)` and `applyStyle(style, target)`.

| Source → target | What is copied |
|---|---|
| Any → any | opacity, shadow |
| Text → text | font family, size, weight, italic, underline, strike, uppercase, colour, align, line height, letter spacing, effect |
| Shape → shape | fill, gradient, stroke, stroke width, dash, corner radius |
| Image ↔ image, frame | adjust + filter; border width/colour/style and corner radius (image targets) |
| SVG → SVG | tint colour, line weight |
| Drawing → drawing | stroke colour, width, opacity |
| Across types | the primary colour is mapped (text colour ↔ shape fill ↔ graphic tint ↔ drawing stroke) |

- **Mode:** one-shot.
  - **Style** (or Ctrl+Alt+C) arms it, the button shows pressed, and the page shows a copy cursor plus a status chip "Click an element to paste its style · Esc to cancel".
  - The next click on a compatible, unlocked element applies the style as one undo step and selects that element.
  - Clicking empty canvas, pressing Esc, or clicking Style again cancels.

## 8. Shortcuts

| Key | Action |
|---|---|
| Shift+R | Toggle rulers and guides |
| Ctrl+Alt+C | Copy style |
| Ctrl+Alt+N | Comment on the selection |
| Esc | Cancel copy style / close grid view / close the comment card |
| N | In Present, toggle speaker notes |
