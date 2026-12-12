# Batch 3 parity spec: image tools, crop/adjust, frames, templates

Image contextual toolbar and its popovers, the Edit image and Adjust panels, crop mode, the Templates drawer and the template preview.

- **Captured:** 2026-12-12, read-only, one state at a time.
- **Target:** CDP target `843736B4B6DF6AEB98202E14428CFA76` (the Presentation editor tab) on `127.0.0.1:9222`. No other target was attached.
- **Method:** `inspect_web_page` (DOM and accessibility tree only: no script sources, no storage keys or values, no cookies or tokens, no network bodies) plus `capture_web_screenshot` for geometry.
  - The user opened each state by hand and said "ready". I never clicked, typed, navigated or evaluated script in the page.
  - Scratch screenshots and accessibility extracts were kept outside `specs/` and deleted once this file was written.
- **Clean-room rule (unchanged):**
  - This file records control inventory, layout geometry and interaction behaviour only.
  - It records no code, CSS, assets, icons, fonts, filter recipes, template names or template content.
  - The 10 starter templates in `app/` are original designs written for this project.

Geometry was measured from 1920×827 screenshots (rail about 80 px, page zoom 50%). Treat pixel values as proportions, not exact CSS.

## Evidence

| State | What was open | Evidence id |
|---|---|---|
| S1 | Image selected, contextual toolbar (a11y only; screenshot timed out while the tab was hidden) | `ev_28790836d619206a45f81065efa46338593fcffcc79288f36d8d7b64d0857c47` |
| S2 | Edit image panel (root) + toolbar geometry | `ev_5212deff24c705e8d83fa6b8183cbc2fddb3be302fd71fa6cff367d477a6250c` / shot `ev_7ec0b4f8b78b1a1282e9d6cfbe1c6ac9b4875f4a2df1e5a5fa0004d61b3934e7` |
| S2b | Edit image → Adjust | `ev_53771104117da912ed3ae3c3bb68ae12f8f69877edf744038b58013fc9b1358a` / shot `ev_12637f0276ae7ef62f8f76da584a52a8efdc4c08b5e8c6800314b0f18d452111` |
| S3 | Crop mode | `ev_aa580f428e33a7ecb63363b4e08aa751bfc1b18b48e2bda1cd067761643ba508` / shot `ev_2dd9c55d57dc86ad9c2fe3c0f31052f8f08f9d33ebedf444b5b14285b6838f6a` |
| S3b | Flip menu | `ev_93f33c9132bf2a1f47c094cdbc38ab04c19e5c6caed8f9e47097737cc32361de` / shot `ev_e42f97f8f590bd2c4a2f303e7b2f183c764fd189bf3936c80604cea277424c91` |
| S3c | Stroke style popover | `ev_a2ff92e3986e3e035f49218d1d30ab16e4e38aa67736962d1264c8603c9674ef` / shot `ev_091324cb92d4502fcaba0f9f132aae252da830cf995fe0d23913f54c7ac906f3` |
| S3d | Corner rounding popover | `ev_0fe28470bd596abca684ffd74226bfd235c9fb9ee36705ec37e02e8986100aa5` / shot `ev_9b5ba07a5dc0d1c524d04d29e6122be70bf184463dea60f2611b63397824b789` |
| S4 | Templates drawer root | `ev_4bc486c7bf1237d86107f3321380d67b1a9cd64b6668bd63c7d3606041ea07bb` / shot `ev_95dc0a5f49333d4ca1eedce68734900a7394f14bfd592120b097b7e36d03f3bb` |
| S4b | Template preview (multi-page) | `ev_97b2dc7f984e03b4f54bcb80c5f64c98218fc4ec0cf1332a6464cd41e0369010` / shot `ev_634bc9032afbf6e619ac1f5e4a1adb07d5a999db5a5717ff3a979778e9f62c03` |

Not captured:
- The Transparency and Position popovers. The rebuild gives Transparency the captured one-slider popover pattern (§1.3), and Position is *designed*.
- Filter preset parameters (only the names and tile layout were visible) and the Filters "See all" view. The rebuild's 8 presets are original.
- The Element/Area/Foreground/Background select modes, Magic tools, BG Remover, Style Match, Shadows and Apps. These are AI or paid features and out of scope.
- Crop → Expand (paid) and Smart Crop (AI). Out of scope.
- Frames were captured in Batch 2 (S1d: sections Basic shapes, Film and photo, Devices and others; an empty frame shows a clipped placeholder; a dropped image replaces it).

## 1. Image contextual toolbar (S1, S2)

### 1.1 Layout

- `toolbar "Selected element common controls"` floats centred above the canvas, about 10 px below the top bar.
- It is about 44 px tall with large radius, white, with a soft shadow. It does not cover the page top edge when the page is fitted.
- A second, small pill toolbar sits about 36 px below the selection: Comment · Lock · Duplicate · Delete · More.
- The selection box has 8 handles. The side handles are pills and the corners are circles. A separate circular rotate button sits off the right edge, vertically centred.
- When the drawer closes, the page re-centres in the wider canvas area. The toolbar stays centred on the canvas, not on the page.

### 1.2 Control order (image)

| # | Control | Role / name | Behaviour |
|---|---|---|---|
| 1 | Edit | `button "Edit"`. While open: `"Edit panel open"`, shown pressed | Opens the **Edit image** side panel in the drawer slot (§2). |
| 2 | Replace | `button "Replace"` | Swap the image source and keep the frame box. |
| 3 | BG Remover | `button`, paid | Out of scope. |
| 4 | Eraser | `button`, `hasPopup=menu` | Out of scope. |
| 5 | Border colour | `button "Current colour <name>"` with a round swatch | Colour picker for the image border. |
| 6 | Stroke style | `button "Stroke style"`, `hasPopup=menu` | Border popover (§1.3). |
| 7 | Corner rounding | `button "Corner rounding"`, `hasPopup=menu` | One-slider popover (§1.3). |
| 8 | Crop | `button "Crop"` | Enters crop mode (§3). |
| 9 | Flip | `button "Flip"`, `hasPopup=menu`, `expanded` while open | Flip popover (§1.4). |
| 10 | Transparency | `button "Transparency"`, `hasPopup=menu`, checkerboard icon | One-slider popover. |
| 11 | Animate | toggle | Out of scope. |
| 12 | Position | `button "Position"` | Arrange/position panel. Not captured. |
| 13 | Copy style | toggle "Style" | Out of scope for Batch 3. |

Popover triggers render pressed (grey background) while their popover is open.

### 1.3 Border and corner popovers (S3c, S3d)

- **Common pattern:** a white card with radius about 12 px and a shadow, anchored under its trigger, roughly centred on it. It dismisses on outside click or Esc.
- **Stroke style popover** (about 360 px wide):
  - Row 1 is `radiogroup "Stroke pattern"` with 5 square options about 56×44 px: **No border** (default, checked), **Solid**, **Long dashes**, **Short dashes**, **Dots**.
  - Row 2 is `slider "Stroke weight"` (0..100) with a `spinbutton` that accepts up to 1000.
  - Choosing a pattern while the weight is 0 gives a visible default weight (*inferred*).
- **Corner rounding popover** (about 290 px wide): a label and `slider "Corner rounding"` (0..100) with a spinbutton that accepts up to 1000.
- **Transparency** (not captured) follows the same one-slider layout (0..100).

### 1.4 Flip popover (S3b)

- About 180 px wide, anchored under Flip.
- Two buttons with icons: **Flip horizontal** and **Flip vertical**.
- Each click toggles immediately (one undo step). The popover stays open so both can be applied.

## 2. Edit image panel and Adjust (S2, S2b)

### 2.1 Edit image root

- Drawer-slot side panel, about 405 px wide. Header: `h5 "Edit image"` plus `button "Close"`.
- **Sections, in order:**
  - **Select:** switches All, Element, Area, Foreground, Background, Text, with a next-page chevron. AI selection is out of scope; the rebuild applies edits to the whole image.
  - **Tools:** a 4-column grid of round tiles about 66 px, each with a caption, plus "See all". **Adjust** is the first tile; the rest are AI tools and out of scope.
  - **Style Match:** out of scope.
  - **Filters:** a horizontal carousel of preview tiles (about 98 px square, caption below), each showing the selected image with that filter. A "None" tile comes first and is pressed by default; there are 5 named presets visible, plus "See all".
  - **Apps:** out of scope.
  - **Shadows:** None, Glow, Drop, Outline, Curved. Out of scope for Batch 3.

### 2.2 Adjust sub-view (S2b)

- **Header:** `button "Go back"` (arrow-left), `h5 "Adjust"`, `button "Close"`.
- **Body:** the Select switches, then a full-width primary **Auto-adjust** button (AI, out of scope). Below that, slider groups, each with an icon and a bold group label:
  - **White balance:** Temperature, Tint.
  - **Light:** Brightness, Contrast, Highlights, Shadows, Whites, Blacks; also `switch "Invert"`.
  - **Colour:** Vibrance, Saturation, plus a colour swatch button.
  - **Texture:** Sharpness, Clarity, Vignette.
- **Slider row:** label above, then a track with the thumb centred at 0 and a `spinbutton` (about 44 px box) on the right.
  - Every captured slider is `valuemin -100`, `valuemax 100`, default 0.
  - Temperature and Tint tracks are tinted; the rest are neutral.
  - Row pitch is about 79 px.
- **Footer:** a sticky outlined `button "Reset adjustments"`, disabled while every value is at its default.

## 3. Crop mode (S3)

- Entering crop:
  - hides both floating toolbars,
  - hides the other elements on the page,
  - dims the canvas backdrop.
- The image shows its full source. The crop box has L-shaped corner brackets and 4 `"Element crop drag handle"` handles at the corners, plus an `"Element rotate drag handle"`.
- A transparent `button "Exit cropping mode"` covers the area outside the image.
- **Crop side panel** (about 405 px, sized to its content, not full height):
  - **Header:** `h5 "Crop"` + `Close`.
  - **Crop/Expand:** a segmented `radiogroup` (Crop selected; Expand is paid).
  - **Smart Crop:** a full-width primary button (AI, out of scope).
  - **"Aspect ratio":** a carousel of square tiles about 116 px with an icon and a caption under each: **Freeform** (pressed by default), **Original**, **1:1**, **16:9**, then more behind a next-page chevron.
  - **"Rotate":** `slider` from −180 to 180 + `button "Auto"` + `spinbutton`.
  - **Footer:** **Cancel** (outlined) and **Done** (primary), equal width.
- **Contract:**
  - Crop is non-destructive (the source is kept).
  - Done commits the new frame box and crop window as one undo step; Cancel or Close discards.
  - Choosing a ratio tile reshapes the crop box to the largest box of that ratio inside the current one.

## 4. Templates drawer (S4, S4b)

### 4.1 Root

- `tabpanel "Templates"`, about 405 px wide.
- **Search:** a `search` region holding `searchbox "Search <design type> templates"`. It is a pill about 62 px tall with a magnifier on the left and `button "Show filters"` on the right.
- **Category pills:** a horizontal row of outlined pill `button`s about 44 px tall, with a `button "Next page of list"` chevron. Ten categories are listed.
- **Grid:** 2 columns of template tiles at the design's aspect ratio (about 168×94 px for 16:9), about 10 px gaps, rounded about 6 px, lazy-loaded on scroll.
- **Each tile** is a `group "<template name>"` containing:
  - `button "Open template item page"` (the whole tile),
  - `button "Show details popup"` (`hasPopup=dialog`, on hover),
  - and for animated templates, `button "play preview"`.

### 4.2 Template preview (S4b)

- The drawer content is replaced, not overlaid:
  1. `button "Go back"` (arrow-left only, no title in the header row).
  2. A large title (template name, about 18 px, 2 lines).
  3. A meta line: "<Design type> • <W> x <H> px".
  4. An author row (avatar + "View more by …"). Not reproduced.
  5. A full-width outlined **`button "Apply all N pages"`**.
  6. A 2-column grid of every page; each page is a tile button.
  7. A trailing `button "Apply style"` group (out of scope).
- **Contract:**
  - Clicking a page tile applies that page alone.
  - "Apply all N pages" applies the whole template.
  - Both are single undo steps.

## 5. Rebuild decisions (Batch 3)

- **Image model** (`app/lib/schema.ts`, all optional with defaults, schemaVersion stays 1):
  - `flipX`, `flipY`
  - `borderWidth`, `borderColor`, `borderStyle` (`solid | long-dash | short-dash | dots`)
  - `crop` (normalized source window, default full)
  - `naturalWidth` / `naturalHeight`
  - `adjust` (brightness, contrast, saturation, hue, blur, grayscale, sepia)
  - `filter` (preset id)
  - `fit` gains `fill`
- **Adjust ranges:**
  - Brightness, Contrast and Saturation follow the captured −100..100 (default 0).
  - Blur, Grayscale and Sepia are 0..100.
  - Hue is −180..180.
  - Temperature, Tint, Highlights/Shadows/Whites/Blacks, Vibrance, Sharpness, Clarity and Vignette are not in Batch 3.
- **Filter pipeline:** one CSS `filter` string built from `adjust`. It uses only the standard filter functions (`brightness contrast saturate hue-rotate blur grayscale sepia`), never `url(#svg-filter)`. The same string is valid for `CanvasRenderingContext2D.filter` and for headless Chromium export. Blur is in logical px, so it scales with zoom and export size.
- **Filter presets:** 8 original one-click presets. Each one writes `adjust` values and `filter` in one undo step, and "None" resets.
- **Frames:** new element type `frame` with `mask` (circle, rounded, arch, hexagon, star, polaroid, laptop, phone) and an optional `image` fill.
  - The fill is `{src, naturalWidth, naturalHeight, scale, focusX, focusY, flipX, flipY, adjust, filter}`.
  - It renders with an SVG `<clipPath>`, and device and polaroid chrome are drawn around the hole.
  - Dropping an image on a frame fills it in one undo step.
  - Double-click or "Adjust position" enters pan mode, where a drag pans and the slider zooms. Each drag is one undo step.
- **Templates:**
  - 10 original templates, each authored at its own size.
  - Applying to a design of another size scales uniformly and centres. Applying all pages to a blank one-page design adopts the template's size.
  - Every page is validated with zod and sanitized (DOMPurify) before it enters the document.
- **Uploads:**
  - Go through a `MediaStore` interface (`app/lib/media.ts`). The local store returns data URLs, and SVG files are DOMPurify-sanitized first.
  - Accepted image sources are `data:image/`, `blob:`, `http(s):` and `/api/drive/media/<fileId>`, so Batch 5 can swap in the Drive store without a schema change.
