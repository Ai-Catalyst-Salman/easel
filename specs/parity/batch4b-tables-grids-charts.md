# Batch 4B parity spec: editable tables, multi-slot photo grids, live data charts

Clean-room notes from a read-only REA capture of the Canva editor (loopback CDP on port 9222, target `/design/…/edit`), captured 2026-12-14. Only control names, roles, ranges and geometry are recorded here. No code, CSS, assets or wording beyond control labels. The scratch screenshots and accessibility dumps were kept outside `specs/` and deleted after this file was written.

## Evidence

| State | What was open | Accessibility | Screenshot |
|---|---|---|---|
| Targets | CDP target list | `ev_042c05ceeedc7007a9eb920731c3950b26b4b49016cfa9efb791ebb4d5fbe123` | — |
| S1 | Table inserted + selected, More menu open | `ev_f95f3026e56ffbb3e4948b1cdd747c14a62bdfbacea50feded98fbee9d50158b` | `ev_101d84594a5b8ac5a61bff182c38ef7344fb7b1959a205c0d4ac558edd37e975` |
| S2 | Elements › Grids list | `ev_324db5dedce355eee0e4be024a6954e4d52ffe1effb17d92fc2ef4e322858c43` | `ev_61ad3030bcec08bde76e0179a7755c8dd6b4fc3d172d31084c46a8ac25ffd05c` |
| S2b | 3-cell grid, one slot filled + selected, More menu | `ev_ed2eb5b406f2fdbf9d13cd59c6ac38c676f31e0f11eb1e3ccc731d28f0ddbff1` | `ev_1927404cb3199529e7b4dffd4d5b9900d21cd6e97ee70b2b68af34d5127e072e` |
| S3 | Chart gallery page, bar chart selected, Data tab | `ev_2f1e4a1b497710580d2db602dfd88d283a991a9fb72abcc776f2e83e09ec0b05` | `ev_ac7f0317adbf6275d413cb58f4bd8e00fcff4d2c82d359fde5541fd036ce9f93` |
| S4 | Chart Customise tab | `ev_959bfa8b7cc749386e36f272e09320eead15362f9315015368546ed1856d7af0` | `ev_42703cf9fbf82b6bfff70c60dc3a47c5fa466df319ab4b9fa81c5b3353b3f560` |
| S4b | Table Border popover | `ev_10dbc28d9e6167305173a47e583b74297f3edf6512871adf9a51073f916e97de` | `ev_944a1f6fcb0ac1435cafca05a5cc277afc092558226a48b3b508bdceb0bbae53` |
| S4c | Table Border › Border style | `ev_898a0ad4a2bc60542eef7cb5d49f2f305c0b0514c4b94ff84a8d9756907b46c7` | `ev_c4019bf8bdbbc816b000610e71c4fc0671141cb81f4b9933ff06de874611edd5` |

**Not captured:**
- The Elements › Tables preset list. In this build the table was inserted from the Tools dock ("Tables").
- The table and grid **Spacing** popovers, and the grid **Corner rounding** menu.
- The chart-type picker dialog ("Select chart type").
- Drag-reordering of rows and columns, and slot drag/drop between grid cells.

The rebuild decisions below fill these gaps.

## 1. Tables

### Observed

- **Insertion:** Tools dock › **Tables**. Live region: "Added 1 Table element".
- **Default table:** 3 columns × 4 rows of empty cells, with 1–2 design-px black grid lines. Accessibility: `table › row › cell` with name "Empty".
- **Toolbar** ("Selected element common controls"), in order:
  - Current colour (cell fill, Transparent)
  - **Border**
  - **Spacing**
  - Font
  - Font size (− / combobox / +)
  - Text colour
  - Bold, Italics, Underline, Strikethrough, Uppercase
  - Alignment
  - List, List settings
  - Advanced settings
  - Transparency
  - Position
  - Copy style
- **On-canvas handles:**
  - "Add Column" buttons on each vertical edge (4 for 3 columns) and "Add Row" buttons on each horizontal edge (5 for 4 rows).
  - "Rearrange Column" / "Rearrange Row" drag handles (⋯) above each column and left of each row.
  - The selected cell is outlined purple.
- **Floating bar:** Lock, Delete, More.
- **More menu:**
  - Copy (Ctrl+C), Copy style (Ctrl+Alt+C), Paste (Ctrl+V), Duplicate (Ctrl+D), **Delete table**
  - **Delete column, Delete row, Add column, Add row**
  - **Size row to content, Size column to content, Move row up, Move row down, Move column right, Move column left**
  - Convert to Sheet
  - Align to page › (Left, Centre, Right, Top, Middle, Bottom)
  - Lock (Alt+Shift+L), Show element timing, Alternative text
- **Border popover** (S4b):
  - A 3×3 grid of scope toggles (`aria-pressed`): **All borders** (default), Outer borders, Inner borders / Top borders, Horizontal inner borders, Bottom borders / Left borders, Vertical inner borders, Right borders.
  - A separator, then **Border colour** (swatch `#000000`) and **Border style**.
- **Border style** (S4c):
  - Radiogroup "Border pattern": **No border, Solid** (default), **Long dashes, Short dashes, Dots**.
  - **Border weight:** slider plus spinbutton, 0–10, value 4.

### Rebuild decisions

- **Element** `type: "table"`.
  - `cells[r][c] = { text, fill, color?, bold?, italic?, align? }`, where text is plain and rendered as text nodes, never as HTML.
  - `colWidths` / `rowHeights` are fractions that sum to 1, so resizing the element scales the grid.
  - `merges: {r, c, rs, cs}[]`.
  - `borders`: six edge groups (`top`, `bottom`, `left`, `right`, `innerH`, `innerV`), each `{ width 0–10, color, style none|solid|long-dash|short-dash|dots }`.
  - `padding` 0–40 px, plus font family, size and colour.
  - Limits: 1–30 rows × 1–20 columns.
- **Presets** under Elements › **Tables**:
  - 3×3, 4×4 and 3×4 plain
  - "Header row" (filled dark header, white bold text)
  - "Striped rows"
  - "Header column"
  - "Minimal" (horizontal inner lines only)
- **Editing:**
  - Double-click a cell to edit its text in place.
  - **Tab / Shift+Tab** move to the next or previous cell; Tab on the last cell adds a row.
  - **Enter** inserts a newline, and **Esc** leaves editing.
  - Each cell edit is one undo step (typing coalesces).
- **Cell selection:**
  - Clicking a cell of the selected table selects it; Shift+click extends to a rectangle; arrow keys move the selection.
  - Fill, text colour, bold, italic and alignment apply to the selected cells, or to all cells when none are selected.
- **Structure:**
  - Add/delete row and column and move row/column live in the More menu, the toolbar "Table" menu and the on-canvas "+" edge buttons.
  - **Merge cells** / **Unmerge** work on the selected rectangle and keep the top-left text.
  - Dragging an interior line resizes the adjacent rows/columns; minimum 4 % of the total each.
  - Each operation is one undo step; a drag is one gesture.
- **Border popover:**
  - The same 9 scope toggles, colour, the 5 patterns and weight 0–10 (default 2, observed 4 on the selected sample).
  - Changes apply to the edge groups in the chosen scope.
- **Spacing popover:** cell padding 0–40 (not captured; chosen to match the 0–n slider style).
- **Export:**
  - PNG/JPG/PDF via the shared DOM render.
  - PPTX: native `addTable` (editable cells, merges, fills, solid/dash borders); dotted borders map to dash.

## 2. Photo grids

### Observed

- **Elements › Grids** sub-view: "Go back", heading "Grids" (h5).
- The list holds 34 tiles named "Grid, N cells": 1×"1 cell", 6×"2 cells", 21×"3 cells" and 6×"4 cells", with more loading on scroll. Tiles are about 100 px in a 2-column list, with placeholder sky/hill art.
- An inserted grid fills the page (3 horizontal bands, about 6 design px of white gap).
- **Accessibility:** group "Grid, 3 cells, Spacing thin, To start navigating the grid contents, press Enter", containing images "Empty" / "Image".
- **Selected filled slot toolbar:**
  - Edit, Replace, BG Remover, Eraser
  - Current colour (slot fill), **Stroke style**, **Corner rounding**, **Spacing**
  - Crop, Flip, Transparency, Effects, Animate, Position, Style
- **More menu:**
  - Copy, Copy style ›, Paste, Duplicate, **Delete grid**
  - Create component, Comment (Ctrl+Alt+N), Lock, Link (Ctrl+K), Show element timing, Alternative text
  - **Detach image**, Apply colours to page, Info

### Rebuild decisions

- **Element** `type: "grid"`:
  - `layout` id
  - `cells` (normalized rects 0–1)
  - `slots: (ImageFill | null)[]`
  - `gap` 0–100 px (default 8, the "thin" setting)
  - `cornerRadius` 0–100 px
  - `slotColor` (empty-slot fill)
- **12 layouts** (tile names follow "Grid, N cells"):
  - full
  - 2 columns, 2 rows
  - 3 columns, 3 rows
  - big-left + 2 right, big-top + 2 bottom
  - 2×2
  - 1 left + 3 right
  - 3×2, 2×3
  - 1 big + 4 small
- **Gap and rounding:**
  - The gap applies between slots only; the outer edge stays flush with the element box.
  - Rounding applies to every slot.
- **Slots:**
  - Click a slot of the selected grid to select it (purple outline).
  - **Drop** an upload or photo onto a slot to fill it; drops go to the slot under the pointer.
  - The Uploads panel's click-to-add fills the selected slot.
  - **Replace** fills the selected slot.
  - **Detach image** moves the slot image out as a free image element.
  - **Clear slot** empties it.
- **Pan/zoom:**
  - Double-click a filled slot to enter pan mode: drag pans, and the toolbar zoom slider runs 100–500 %. This reuses the frame cover/focus maths.
  - Enter or Esc leaves pan mode.
  - Each gesture is one undo step.
- **Toolbar:** Spacing (gap slider), Corner rounding (slider), slot colour, Replace, Clear slot, Detach image.
- **Export:**
  - PNG/JPG/PDF via the shared render (SVG clip paths).
  - PPTX as a picture.

## 3. Charts

### Observed

- The chart gallery on the sample page shows: pie with outside labels ("Sales 55%"), vertical bar, smooth line with points, scatter with axis titles, bubble, horizontal bar with value labels, single number, donut progress ("67%") and histogram.
- Charts render as **SVG** (accessibility: `figure` › `SvgRoot`).
- **Bar defaults:**
  - Series colour Vividblue `#4a7ff7`.
  - Light grey horizontal gridlines; value axis 0–80 in steps of 20; category labels under the bars; band gap about 20 %.
- **Left side panel** "Chart" (h5):
  - Close.
  - **"Select chart type. Currently selected: Bar"**, which opens a dialog.
  - Tabs **Data | Customise**.
- **Data tab:**
  - A spreadsheet grid: "Select all cells", "Select column" headers (the series column shows its colour swatch; type icons abc / 123), "Select row" row headers.
  - Cells are textboxes named "Edit value".
  - Row 1 holds the headers "Team" | "Number of employees"; data Sales 78, Finance 60, Marketing 45, HR 30. About 14 blank rows are visible.
  - "Expand data table".
  - **Import data**, **Swap rows and columns**, **Clear data**.
  - "Chart setup": combobox "Labels – What to show", button "Bars – What values to show", combobox "Colour by", combobox "Aggregate data" (None).
- **Customise tab** (accordion, h3 buttons):
  - **Text:** switches **Legend** (off) and **Data labels** (off); Title, Subtitle and Source textboxes.
  - **X Axis:** X axis title; switch **X axis labels** (on).
  - **Y Axis:** Y axis title; switch Y axis labels.
    - Label formatting: Style (1,000.00), Abbreviation (None), Decimals 0–5, Prefix, Suffix.
    - Axis scale: Minimum, Maximum, Increments 2–100.
  - **Settings:** switches **Grid lines** (on) and **Tooltips** (on); Filters › Add.
- **Chart toolbar:**
  - Edit (panel open)
  - Colours group: background Transparent, series Vividblue
  - **Corner rounding**, **Spacing**
  - Font, size 12, text colour, Bold, Italics, Alignment
  - Transparency, Animate, Position, Copy style

### Rebuild decisions

- **Element** `type: "chart"`:
  - `chartType`: bar | bar-horizontal | bar-stacked | line | area | pie | donut
  - `data: { labelHeader, series: [{ name, color }], rows: [{ label, values: (number|null)[] }] }` (1–50 rows × 1–8 series)
  - settings: `legend`, `dataLabels`, `gridlines`, `xLabels`, `yLabels`, `title`, `rounded` 0–100, `spacing` 0–90 (band gap %), `donutHole` 30–90 %, `smooth`
  - font family, size and text colour; `background`
- **Rendering:**
  - React SVG with deterministic geometry (`lib/chart.ts`: "nice" axis ticks 1-2-2.5-5, band layout, stacked sums, pie arcs) and text as SVG `<text>` nodes; no HTML injection.
  - Exports stay crisp: SVG in the DOM render, and a picture in PPTX.
- **Side panel** in the left slot, titled "Chart":
  - A chart-type switcher (7 options, `aria-pressed`) and tabs **Data | Settings**. The brief names the tab "Settings"; Canva calls it "Customise".
  - **Data:**
    - An editable grid; header row = label header + series names; first column = labels; numeric cells accept `1,234.5`; blank cells mean no value.
    - Add row / Add series / Delete row / Delete series.
    - **Paste CSV/TSV** (also on pasting into a cell), **Swap rows and columns**, **Clear data**.
    - Each edit is one undo step (typing coalesces).
  - **Settings:** series colour swatches, then switches Legend, Data labels, Grid lines, X axis labels, Y axis labels; Title; Rounded corners slider (bars); Spacing slider (bar gap); Donut hole slider; Smooth line.
- **Defaults:**
  - New bar chart uses the observed sample data (Team / Number of employees; Sales 78, Finance 60, Marketing 45, HR 30).
  - Series colours `#4a7ff7, #a78bfa, #f5b971, #fcd34d, #34d399, #f472b6, #60a5fa, #94a3b8`.
  - Legend and data labels off; grid lines and axis labels on.
- **Insertion:** Elements › **Charts** (7 tiles).
- **Export:** PNG/JPG/PDF via the shared render; PPTX as a picture.

## 4. Shared contracts

- **Schema:** `schemaVersion` stays 1; the new element types are additive members of the discriminated union, with defaults.
- **Undo:** every operation is one zundo step; drags use `beginGesture` / `endGesture`; typing coalesces at 800 ms.
- **Rendering:** `/view` and Present use `PageView`, so tables, grids and charts render identically there, read-only with no editing affordances.
- **Copy style:** tables carry font/colour/border; grids carry gap/rounding; charts carry series colours.
- **Clean-room:** no Canva code, CSS or assets. Placeholder art for empty slots is a neutral icon; preset names are descriptive.

## 5. As built (differences from the decisions above)

- **Tables:**
  - Structure operations live in the toolbar **Table options** menu (Merge / Unmerge, Add row above / below, Delete row, Move row up / down, the same four for columns, Delete table). The on-canvas "+" edge buttons and "Size row / column to content" are **not built**.
  - Rows do not auto-grow while typing; overflowing text is clipped by the cell (resize the row or the table).
  - Keys with cells selected (not editing): arrows move (Shift extends), Tab / Shift+Tab step, Enter or F2 edits, Delete clears the text of the selected cells, Esc clears the cell selection.
  - Vertical alignment (top / middle / bottom) is table-wide; horizontal alignment is per cell.
  - PPTX: native table only when the table is unrotated, fully opaque and has no shadow (PowerPoint tables cannot rotate, fade or cast shadows); otherwise it is a picture.
- **Grids:**
  - The toolbar shows Corner rounding and Spacing popovers, the slot colour (empty slot), Replace / Add image, Adjust position + zoom 100–500 %, Detach image, Clear slot, and a **Grid options** menu (Detach image, Clear slot, Delete grid).
  - With a slot selected: Delete clears it and Esc deselects it.
  - Uploads click-to-add fills the selected slot, or else the first empty one.
  - Detach image keeps the visible crop, so the free image looks as it did in the slot.
  - Image sources in slots are validated like images and frames (document import and clipboard).
- **Charts:**
  - The type switcher is a native `<select>` labelled "Select chart type", not `aria-pressed` buttons.
  - Settings labels are "Category labels" / "Value labels" (pie: "Slice labels"), plus Font size, Text colour and Background.
  - Pie / donut slices have per-slice colours (`rows[i].color`, optional).
  - CSV / TSV comes in through **Import data**: a paste box or a `.csv` / `.tsv` file (≤ 512 KB). Pasting straight into a cell is **not built**.
  - Defaults by type:
    - Stacked bar and area start from a two-series sample with the legend on.
    - Horizontal bar starts with data labels on.
    - Line starts smoothed.
  - Toolbar: **Edit chart** (opens the panel) and a legend toggle; double-clicking a chart also opens the panel.
  - The PPTX picture carries a text summary of the data as alt text.


## 6. Batch 4B-2: chart library and design presets (as built, 2026-12-14)

### 6.1 Library (Elements drawer)

- The Elements root shows a **Charts** row: one live SVG preview per category, scrolling sideways, plus **See all**.
- **See all** opens the **← Charts** view, which has:
  - **Search charts**, matching labels, type names and keywords (e.g. "gauge", "spider", "kpi").
  - **Start with data**: inserts a bar chart and opens the chart panel on its Data tab.
  - Eight categorised sections. Each scrolls sideways; **See all** switches it to a grid and adds themed design variants (Pastel, Corporate navy, Dark contrast) of every entry.
- 24 entries in 8 categories, with 20 chart types underneath:

  | Category | Entries |
  |---|---|
  | Bar charts | Vertical bar, Horizontal bar, Grouped bar, Stacked bar, Stacked row |
  | Line charts | Line, Multi-line, Smooth curved line, Dotted line |
  | Pie and donut charts | Pie, Donut, Semi-donut (gauge) |
  | Area charts | Area, Stacked area |
  | Scatter and dot charts | Scatterplot, Bubbleplot |
  | Hierarchy charts | Treemap, Packed circles |
  | Infographic charts | Progress ring, Radial progress, Progress bar |
  | Other charts | Histogram, Funnel, Radar (spider) |

- Variants such as Grouped bar, Multi-line, Smooth and Dotted line are **presets**: a type plus starter data plus style fields. They are not separate types.
- Thumbnails come from the same `chartScene` renderer as the canvas, at thumbnail size with labels off. There are no bitmaps.
- Insert is by click (canvas centre) or drag. The payload is `{kind:"chart", chartType, preset, theme}`. An unknown preset falls back to the type's default; an unknown theme falls back to Classic.

### 6.2 Chart panel

- **Chart type** is a `<select>` with one `<optgroup>` per category, covering all 20 types.
  - Switching changes only `chartType`. Data, colours and style are kept, and the switch is one undo step.
  - Every renderer accepts any data shape:
    - Single-value types use the first value column.
    - Scatter with one column plots against the row index.
    - Radar needs 3 or more rows and shows a note otherwise.
- The Data tab shows a short per-type hint, e.g. "Bubble: columns are X, Y and size".
- **Settings → Chart style**:
  - **Colour theme**: one-click radio swatches for 9 themes: Classic, Pastel, Vibrant, Monochrome, Corporate navy, Warm sunset, Forest, Dark contrast and Ocean.
    - Applying a theme recolours series and rows and sets the background and text colour. It is one patch, so one undo step.
    - Gauge and progress tracks stay neutral.
  - **Fill**: Solid, Gradient (an SVG `linearGradient` per colour) or Tinted (translucent fill plus a coloured outline).
- **Settings**: controls appear only where they apply to the type.
  - Rounded corners plus Corner rounding (bars, treemap, progress).
  - Bar spacing.
  - Lines: Straight / Smooth.
  - Line style: Solid / Dashed / Dotted.
  - Show points.
  - Points: Filled / Outlined.
  - Donut thickness (donut, gauge, rings).
  - Slice separation (pie-like).
  - Progress value and Maximum value (infographic types).
  - Grid lines, Legend, Data labels, Category / Value labels, Font size, Text colour and Background, as before.
- The panel is keyed by chart id, so selecting another chart resets its tab state.
- Copy style also copies line style, markers, point style, fill style, explode and palette.

### 6.3 Schema (still `schemaVersion: 1`)

- New chart types: `semi-donut`, `scatter`, `bubble`, `treemap`, `packed-circles`, `progress-ring`, `radial-progress`, `progress-bar`, `histogram`, `funnel`, `radar`.
- New chart fields, all defaulted so Batch 4B documents parse unchanged:

  | Field | Values | Default |
  |---|---|---|
  | `lineStyle` | solid / dashed / dotted | solid |
  | `markers` | boolean | true |
  | `pointStyle` | filled / outlined | filled |
  | `fillStyle` | solid / gradient / tint | solid |
  | `explode` | 0–40 | 0 |
  | `progressMax` | number | 100 |
  | `palette` | theme id | classic |

- `specs/document.schema.json` is regenerated.

### 6.4 Rendering and the label-clipping fix

- **Pie, donut and gauge**:
  - The radius is computed per slice. Each outside label sits at its slice's mid-angle, and the radius shrinks until that label's estimated width (0.62 em per character, deliberately generous) and height fit in the box.
  - The radius has a floor of 25 % of the box. Labels are then clamped inside the box by their anchor.
  - Unit test: long labels ("Marketing", "Engineering and IT") in a 420×320 box stay inside the bounds for pie, donut and semi-donut.
  - Smoke test: the on-screen text boxes of an inserted pie stay inside the element.
- **Horizontal bars** reserve the full width of the category labels, so "Would recommend" is not clipped.
- **Scatter and bubble** axes fit the data, with zero included only when it is close to the data.
- **Funnel** stages have a minimum width so later stages stay visible. Labels shrink to fit a stage, or move beside it.
- **Treemap** uses squarified layout (area-proportional, unit-tested).
- **Packed circles** use greedy front-chain packing (no overlaps, unit-tested).
- The same deterministic SVG serves the canvas, `/view`, Present, the PNG/JPG/PDF rasters, and PPTX (as a picture with a data-summary alt text).

### 6.5 Verification

- Typecheck clean, lint clean.
- Unit tests 180/180, of which 14 are new in `tests/batch4b2.test.ts`:
  - The catalogue matches the brief's list.
  - Every type and preset × theme scene is deterministic and NaN-free, including with empty data and after type switching.
  - Back-compat parse.
  - Pie label bounds.
  - Progress clamp.
  - Squarify and packing geometry.
  - Gradient, dash and outlined paint.
  - Type switch and theme as single undo steps.
- Production build OK.
- Smoke 208/208, with checks G1–G9:
  - Library categories, previews, See all variants, search, Start with data.
  - 20-type dropdown keeps data; undo steps back one type at a time.
  - 9 themes; Dark contrast; gradient; outlined plus smooth; undo.
  - Library insert of 5 types; pie labels inside the box.
  - PNG pixels; PPTX picture plus alt text per chart; Present; `/view`.
