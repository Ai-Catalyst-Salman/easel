# Batch 4C parity spec: element animations, page animations and page transitions

Clean-room notes from a read-only REA capture of the Canva editor (loopback CDP on port 9222, target `/design/…/edit`), captured 2026-12-14. Only control names, roles, ranges and geometry are recorded here. No code, CSS, assets, motion curves or wording beyond control labels. The scratch screenshots and accessibility dumps were kept outside `specs/` (`D:\rea-tmp\b4c`) and deleted after this file was written.

## Evidence

| State | What was open | Accessibility | Screenshot |
|---|---|---|---|
| Targets | CDP target list | `ev_168a86bc5ef4999c5d716f987cf5e4c54decbbc7fd1c7785343edcd339da72ff` | — |
| S1 | Text element selected, Animate panel, Rise applied (options open) | `ev_6519b8d274bd8d9ce017b5bb28727de6399e8e7efed5058a132e8087ad8f2046` | `ev_734969502c2d6011329e24c86f3f8cc2b9e3ca21d87dc9138e8a8f90da238b08` |
| S2 | Page background selected, Page Animations panel, Party applied | `ev_99af608d46506203ae6c4e41e54d04a14f0cfa9dbdf1344b661f64648abbf30f` | `ev_1879585053290573d2bfb422e367b4d58ff7d35b536c22332bea6a5f05318ddb` |
| S3 | Page strip transition marker clicked, Transitions panel, Dissolve applied | `ev_a74716bbd95fc337c1eb18f667db59982a383298f2238708b70deaf9f2f33971` | `ev_b58ca22322c7cb962b5a1f90159cc5328a4ecc202da01314d66f004a83a97770` |

The viewport was 1920 × 827 in all three states. S1 and S2 were captured at a lower device scale than S3, so pixel geometry is taken from S3 and only relative layout is taken from S1 and S2.

**Not captured:**
- The **Speed › Custom** control. The S1 tree exposes a "Custom" button next to Slow / Medium / Fast, but the control it opens was not open at capture time.
- How the motion looks (curves, distances, timing). Only names were recorded, so every animation below is designed from scratch.
- The "Create an Animation" motion-path recorder, "Magic Animate" (AI), and the **Match & Move** and **Chop** transitions.
- The page-timing editor behind "5.0s, Edit timing".
- Pro-only items (Add-on effects, pro-badged Speed / Direction).

## 1. Element animations (S1)

### Observed

- **Entry point:** the toolbar button **Animate** sits between Effects and Position. Once an animation is applied, its accessible name becomes "Animation applied; Panel open" and `aria-pressed=true` while the panel is open.
- **Panel:**
  - h5 heading **Animate** with a Close button.
  - A horizontal tablist **Page | Text**. The second tab is named after the element kind, and it is selected when an element is selected.
- **Presentation settings:** switch **Appear on click** (off).
- **Custom:** card "Create an Animation" ("Drag elements around the canvas to create your own animations.").
- **Animation tiles:**
  - Each tile is `role=switch`. Its `aria-checked` shows whether it is applied, and its accessible name is the label (repeated, because the preview image has the same name).
  - Tiles sit in a 3-column grid with the label under each tile.
  - The selected tile has a dark fill and a purple ring.
- **Sections and tiles, in order:**
  - **Suggested** (text-specific): Typewriter, Ascend, Shift, Merge, Block, Burst, Bounce, Roll, Skate, Spread, Clarify.
  - **General:** Rise, Pan, Fade, Pop, Wipe, Blur, Succession, Breathe, Baseline, Drift, Tectonic, Tumble, Neon, Scrapbook, Stomp.
  - **Add-on effects** (Pro): Rotate, Flicker, Pulse, Wiggle, plus one more that was cut off.
- **Options inset:**
  - A grey box that opens directly **below the row that contains the applied tile** and pushes the later rows down.
  - **Animate:** segmented buttons **Both | On enter | On exit** (Both selected).
  - **Speed:** **Slow | Medium | Fast** (Medium selected), with a **Custom** link at the right of the label.
  - **Direction:** arrow buttons. Rise has **Up | Down**, with Up selected.
  - Switch **Reverse exit animation** (off).
- **Footer:** a sticky, full-width, filled **Remove animation** button.

### Rebuild decisions

- **Schema:** optional `animation` on every element: `{ kind, trigger, speed, direction, delay, order, reverseExit }`. Missing means "no animation". Every inner field has a default, and `schemaVersion` stays 1.
  - `kind`: none, rise, pan, fade, pop, wipe, blur, breathe, baseline, drift, tumble, typewriter, ascend.
  - `trigger`: `both` (default), `enter` or `exit`.
  - `speed`: seconds per element, 0.25–2.5, default 0.8. The presets are **Slow 1.2 s, Medium 0.8 s, Fast 0.45 s**, and the requested slider stands in for the uncaptured Custom control.
  - `direction`: up / down / left / right. Only the directions a kind supports are shown. A new animation starts on Up for Rise and Baseline, and on Right for Pan, Wipe and Drift:

    | Kind | Directions |
    |---|---|
    | Rise | Up, Down |
    | Baseline | Up, Down |
    | Pan | Left, Right |
    | Wipe | all four |
    | Drift | all four |
    | Fade, Pop, Blur, Breathe, Tumble, Typewriter, Ascend | none |

  - `delay`: 0–5 s, added before this element's start.
  - `order`: 0–99. Elements play in ascending order; ties fall back to the layer order.
  - `reverseExit`: off means the exit retraces the entrance. On means the exit carries on in the same direction.
- **Panel:**
  - Toolbar **Animate** button on every element toolbar and on the page toolbar. Its pressed state shows the panel is open, and its accessible name gains "Animation applied" when the selection is animated.
  - Left drawer at 340 px.
  - Tabs **Page | Text / Shape / Image / Element** (the second tab is named after the selection).
  - A **Play page** button.
  - Text-only section **Text** (Typewriter, Ascend), then **General** (Rise, Pan, Fade, Pop, Wipe, Blur, Breathe, Baseline, Drift, Tumble).
  - Tiles are 3 columns, `role=switch`.
  - The options inset sits below the applied tile's row. It holds Animate (Both / On enter / On exit), Speed (Slow / Medium / Fast + a 0.25–2.5 s slider), Direction (when applicable), Delay (0–5 s), Order and Reverse exit animation.
  - Sticky footer: **Remove animation**.
- **Live preview:** hovering a tile loops that animation on the selected elements on the canvas. Leaving the tile stops it and restores the resting state. No history is recorded.
- **History:** applying a tile, changing a segmented button and removing are one undo step each. A slider drag is one step (gesture), and keyboard slider edits coalesce.
- **Out of scope:** Appear on click, Create an Animation, the other Suggested and General tiles (Shift, Merge, Block, Burst, Bounce, Roll, Skate, Spread, Clarify, Succession, Tectonic, Neon, Scrapbook, Stomp) and Add-on effects.

## 2. Page animations (S2)

### Observed

- **Entry point:** with the page background selected, the page toolbar reads Edit | Replace | **"5.0s, Edit timing"** | page colour | **Animate** | Position | copy style | comment. The page gets a purple outline.
- **Panel:** h5 heading **Page Animations** with Close, and no tabs.
- **Animate entire design:** card "Magic Animate" (New), "Instantly animate all pages in a style of your choice."
- **Featured** (switch tiles): **Simple, Sleek, Fun, Party, Corporate, Chill**. The inset under the applied row holds only **Animate: Both | On enter | On exit**; there is no speed or direction at page level.
- **General:** Rise, Pan, Fade, Pop, Wipe, Breathe, Baseline, Drift, Tectonic, Tumble, Neon, Scrapbook, Stomp, Block. Each applies one style to the whole page.
- **Sticky footer:** **Remove all animations** (outline) above **Apply to all pages** (filled).

### Rebuild decisions

- **Schema:** optional `page.animation = { style, trigger }`.
  - `style` is a preset (simple, sleek, fun, party, corporate, chill) or a general kind.
  - It records which tile is applied. The motion itself is written into each element's `animation`, so element-level edits keep working afterwards.
- **Applying a style** writes an animation to **every element on the page** in one undo step. The order follows the layers (bottom first), so playback is staggered, 0.12 s apart.

  | Preset | Text | Other elements | Speed |
  |---|---|---|---|
  | Simple | Rise | Fade | 0.7 s |
  | Sleek | Baseline | Pan | 0.8 s |
  | Fun | Pop | Tumble | 0.6 s |
  | Party | alternates Pop / Tumble / Drift / Breathe | alternates Pop / Tumble / Drift / Breathe | 0.6 s |
  | Corporate | Wipe | Rise | 0.7 s |
  | Chill | Fade | Drift | 1.2 s |

  A general style gives every element that kind. Text-only kinds are not offered at page level.
- **Remove all animations:** clears `page.animation` and every element animation on the page (one step).
- **Apply to all pages:** applies the current page's style and trigger to every page (one step).
- **Out of scope:** Magic Animate, page timing ("Edit timing"), Tectonic, Neon, Scrapbook, Stomp and Block.

## 3. Page transitions (S3)

### Observed

- **Entry point:**
  - A small marker button with a bow-tie icon sits **between page thumbnails** in the bottom strip.
  - Its accessible name is "Add transition" when the gap has none, otherwise "Change transition" (it is a menuitem in the reference).
  - Clicking it opens the **Transitions** drawer.
- **Geometry (S3, device px):**
  - The drawer spans x 73–410 (≈ 337 px wide).
  - h5 heading "Transitions" at y 85, with Close at the right.
  - Tiles are ≈ 94 × 94 in a 3-column grid with ≈ 10 px gaps and a 13 px label underneath.
  - Thumbnails are ≈ 112 × 64.
- **Tiles** are `button[aria-pressed]`, in this order: **None, Dissolve, Slide, Circle Wipe, Colour Wipe, Line Wipe, Match & Move, Flow, Stack, Chop**.
- **Options inset:**
  - A grey band across the full drawer width, with a caret pointing at the selected tile, placed right after that tile's row.
  - **Duration (seconds):** a slider plus spinbutton, **min 0.1, max 2.5, value 0.5** (Dissolve).
  - Dissolve shows no Direction control.
- **Footer:** a sticky, full-width outline button **Apply between all pages**.

### Rebuild decisions

- **Schema:** optional `page.transition = { kind, duration, direction, color }`, stored on the page **before** the gap and played when leaving it for the next page.
  - `kind`: none, dissolve, slide, circle-wipe, color-wipe, line-wipe, flow, stack.
  - `duration`: **0.2–1.5 s** (the range the brief asks for, inside Canva's 0.1–2.5), default 0.5.
  - `direction`: left / right / up / down, default left.
  - `color`: the Colour Wipe band, default `#7c3aed`.
- **Tiles:** None, Dissolve, Slide, Circle Wipe, Colour Wipe, Line Wipe, **Flow** (fade + scale), **Stack** (new page slides over the old one, which recedes).
  - Direction buttons appear for Slide, Colour Wipe, Line Wipe and Stack.
  - A colour swatch appears for Colour Wipe.
- **Page strip:**
  - A 22 px round marker centred in each gap between thumbnails. It is visible on strip hover or focus, and always when a transition is set (then filled violet).
  - Accessible name: "Add transition after page N" or "Change transition after page N".
  - The last page has no marker.
- **Apply between all pages:** copies this transition onto every page except the last (one step).
- **Out of scope:** Match & Move (it needs element matching across pages) and Chop.

## 4. Playback contract

- **Where it plays:** Present mode (editor), the `/view` client viewer (both its page view and its Present) and **Play page** in the editor. All three share one player.
- **Moving forward from page *i* to *i + 1*:**
  1. Exit animations on page *i*: elements with trigger `both` or `exit`, staggered 0.06 s, with no delay.
  2. The transition stored on page *i*. Both pages are layered (the incoming one on top) and clipped to the slide.
  3. Enter animations on page *i + 1*: trigger `both` or `enter`, staggered 0.12 s plus each delay. They start when the transition starts but are offset by its duration. They are held at their first frame until then, so the new page never flashes in its final state.
- **Moving back from *i* to *i − 1*:** plays page *i − 1*'s transition with the direction reversed.
- **Jumps** (Home, End, thumbnails more than one page away): no transition; enter animations only.
- **Navigating again mid-sequence** cancels the running animations, which leaves the resting state, and starts over from the new page.
- **Reduced motion:** with `prefers-reduced-motion: reduce`, nothing animates.
- **Implementation:** Web Animations API keyframes on the element wrapper.
  - Enter runs `fill: backwards`, exit runs `fill: forwards`.
  - The keyframes compose the element's own rotation and multiply its opacity, so the last enter keyframe equals the resting style.
  - When an animation finishes or is cancelled, no inline style is left behind.

## 5. Static exports

PNG, JPG, PDF, PPTX and the share thumbnails render pages through the same `PageView` without the player. Animations live only in the Web Animations timeline and never in the inline style or the stylesheet, so every element renders in its **final resting state** (its own opacity and transform). PPTX ignores `animation` and `transition`, and JSON keeps them.
