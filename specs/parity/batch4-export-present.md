# Batch 4 parity spec: Share popover, Download (export) and Present

Clean-room notes from a read-only REA capture of the reference editor (Chrome on CDP 127.0.0.1:9222,
target `/design/…/edit`, viewport 1920×827, a 1-page 1920×1080 presentation). Only the accessibility
tree and viewport screenshots were read. No cookies, tokens, storage values, bundles or network
bodies were read. Scratch screenshots were kept outside `specs/` and deleted after this file was
written. Nothing below copies code, CSS, icons, wording beyond control names, or assets.

## Evidence

| State | What was open | AX tree evidence | Screenshot evidence |
| --- | --- | --- | --- |
| S1 | Share popover (top bar "Share") | `ev_59419a1cfd2247610d8a3ff8c68b5d0f7cd892e60f7c14178eb5c29fcad09de0` | `ev_29b75ff2721089c7db0caf8bcaf33efbd1463c4db909534f7d5924a8e563f0be` |
| S2 | Share → Download, File type listbox open | `ev_defdc7c659d6bc586a0a8307311bb02b23e88ab0d2af56fcce0708373f1d7699` | `ev_13eaa723e1c7252009b2f965b6117105f7aa88adfd3bcaff34443ff36c278fdb` |
| S3 | Present chevron ("All present modes") menu | `ev_4c7a3429577156f113dd21e33a0024ab373f6319836a083f7299e6edb6d507c7` | `ev_6b23dcc46f68dbffa5ca75d296a65d5ae166f88db66e2e118ad08a36a59e4ed4` |

Target listing: `ev_f054e641fa4de2c636e9e109c6766b8d03b7ea3158d2ce800451af53980352e9`.

### Not captured (3-state budget)

- PNG / JPG option panes (size multiplier, quality, transparent background). Rebuilt from the brief.
- Page selector: hidden in the capture because the design had one page. Rebuilt from the brief.
- The full-screen presentation itself and Presenter view.
- Access-level listbox options, the "Public view link", "Website", "Embed" and "See all" flows.
- Paid or cloud features (crown badges, MP4/GIF/SVG export, Google Drive, PowerPoint upload).

## 1. Top bar: Present + Share

- Group "Share and publish" (right of the title): a **split button** made of `Present` (description
  "Present full screen") plus a chevron `All present modes`, followed by `Share` (hasPopup=menu,
  white pill, high contrast on the gradient bar).
- Geometry @1920: Present ≈ 1684–1822 × 9–53 (≈138×44; the chevron segment ≈ 44 wide, divided by a
  hairline), Share ≈ 1832–1910 × 9–53.

## 2. Share popover (S1)

- Anchored under Share and right-aligned ~8 px from the viewport edge: x ≈ 1443–1912 (**≈470 px
  wide**), top ≈ 64, max height ≈ viewport − 72, scrolls internally, radius ≈ 12, shadow. Focus
  moves into it on open. Esc and outside click close it.
- Content, top to bottom (24 px side padding, inner width ≈ 408):
  1. Header row: heading **"Share design"** (h4), then icon buttons on the right: "0 visitors"
     (analytics) and "Share settings" (gear).
  2. "People with access" label, "Add people" search field (≈408×44), avatar row (owner, add).
  3. "Access level" label + combobox "Access level", value "Only you can access" (lock icon in a
     circle, chevron).
  4. Primary full-width **"Copy link"** button (≈408×46, filled accent, link icon).
  5. "Personalise your link" (paid).
  6. Separator.
  7. **Action grid, 4 columns**: 56 px round icon tile with a label under it, wrapping to 2 lines.
     Order: **Download**, **Present**, Public view link, Website, Microsoft PowerPoint, Google
     Drive, Embed, See all.

## 3. Download panel (S2)

- Same popover box. Header row: **"Back"** chevron button + heading **"Download"** (h5), then a
  separator.
- Form:
  - Label **"File type"** + combobox "File type" (≈408×44: file icon, value, "Suggested" badge on
    PDF, chevron; accent focus ring).
  - Its listbox opens below as a card (≈408 wide, rows ≈65 high: icon, title, one-line description,
    check on the selected row). Options in order: PDF *(Suggested)* "Best for documents and
    printing" · PPTX "Microsoft PowerPoint document" · MP4 Video · JPG "Best for sharing" · PNG
    "Best for complex images, illustrations" · SVG *(paid)* · GIF · WebP.
  - PDF options: **"Presets"** radiogroup *Digital | Print*; "Colour profile" combobox; collapsible
    **"Advanced Settings"** region of switches (Crop marks and bleed, Flatten PDF, Include notes,
    Match reading order to layers, Save download settings), each with a help link.
  - Primary full-width **"Download"** button at the bottom, which stays visible.

## 4. Present menu (S3)

- The chevron toggles a menu (role=menu, vertical), right-aligned under the split button, ≈360 wide,
  rows ≈65 high: icon, title, description. Focus goes to the first item.
  - **"Full screen"**: "Present in full screen"
  - **"Presenter view"**: "View notes and upcoming slides"
- Pressing the main Present segment starts full screen directly. A live region announces
  "Presentation started".

## 5. Rebuild decisions (Easel, clean-room)

### 5.1 Share popover

- `Share` opens a ≈440 px dialog right-aligned under the button: "Share design" heading.
- "Access level" select: *Only you (this browser)* / *Anyone with the link can view*. The second is
  local-only until Batch 5 Drive sharing, and the UI says so.
- Primary **"Copy view-only link"** copies the `/view?preview=1` URL; the snapshot is written to
  localStorage.
- 4-column action grid: **Download**, **Present**, **View-only link** (opens `/view` in a new tab),
  **PowerPoint** (jumps to Download with PPTX selected), **Backup JSON**, **Import JSON**.
- Paid, people, website and embed features are omitted.

### 5.2 Download view

- Back + "Download" header, then a "File type" listbox with icon, title and description per row:
  - **PDF** *Suggested*: "Best for sending and printing"
  - **PPTX**: "Editable PowerPoint / Keynote deck"
  - **PNG**: "Sharp graphics, optional transparency"
  - **JPG**: "Small photos for sharing"
  - **JSON**: "Editable Easel backup"
- PDF options:
  - **"File size"** radiogroup: *Compressed* (≈1× raster, JPEG q≈0.72; email/WhatsApp pitch decks)
    or *High quality* (2× raster, JPEG q≈0.92; print).
  - "Include notes" is not offered; notes go to PPTX speaker notes.
- PNG and JPG options:
  - **"Size"** slider ×1–×3 (step 0.5), showing the output pixel size.
  - PNG: **"Transparent background"** switch.
  - JPG: **"Quality"** slider 10–100 (default 85).
- **"Select pages"** (when there are 2 or more pages): a disclosure listing "All pages (N)" plus a
  checkbox per page with its thumbnail, and a summary like "Pages 1–3, 5".
- Sticky **"Download"** button. During export it becomes a determinate progress bar
  ("Rendering page 2 of 5…", role=progressbar) with **Cancel**.
- Multi-page PNG/JPG downloads as a `.zip`. A single page downloads as the bare file.

### 5.3 Render pipeline

- Each page is rendered by the same `PageView` React tree the editor uses, mounted off-screen.
- Before drawing: await `document.fonts.ready` and image decode, then serialize into an SVG
  `<foreignObject>` with:
  - the app stylesheet,
  - Google Font faces inlined as data URLs (only `@font-face` blocks whose unicode-range covers the
    page's characters),
  - every image source inlined as a data URL.
- The SVG is drawn to a canvas at the export scale. Text effects and curves, clipPath frames, crops,
  flips, CSS filters, gradients and draw paths therefore match the editor exactly.

### 5.4 PPTX

- Slide size = page size ÷ 96 inches. Text boxes stay **editable**: runs, bold, italic, underline,
  colour, bullets and numbering, alignment, line and letter spacing, rotation, transparency, and the
  shadow effect.
- Native shapes: rect, rounded rect, ellipse, triangle, diamond, line and arrow with solid fill and
  stroke.
- These become 2× PNG pictures: images, frames, inline SVG, draw paths, gradients, other shapes, and
  text with curve or non-shadow effects.
- Page notes become speaker notes.

### 5.5 Present

- Split button: **Present** (full screen) + chevron menu:
  - **Full screen**: "Present in full screen"
  - **Client view**: "Open the view-only preview in a new tab"

  Presenter view is not built yet.
- Full-screen mode:
  - Keys: → / Space / PageDown next; ← / PageUp previous; Home / End; Esc exits.
  - Clicking the right ⅔ advances, the left ⅓ goes back.
  - Hover controls (previous, counter "n / N", next, exit) fade after 2.5 s idle.

### 5.6 Client view-only mode `/view`

- No editor chrome: a slim header (title, page counter, zoom: Fit / 50–200 %, optional "Download
  PDF") and a responsive centred slide.
- ← / → and buttons switch pages, plus a thumbnail strip.
- Data comes through a `ViewSource` seam:
  - `?preview=1` reads the snapshot Share wrote.
  - Otherwise it reads the local autosave.
  - Batch 5 adds `/view/[driveFileId]`.
- Documents are re-validated with zod + DOMPurify on load.
