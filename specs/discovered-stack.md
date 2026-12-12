# Discovered Stack & Architecture Blueprint: Presentation Editor

**Source:** passive CDP observation (REA) of one logged-in Presentation editor tab, 2026-12-11.
**Method:** DOM and accessibility structure, listener descriptors, script and resource metadata (URLs, sizes, source-map presence) and counts of marker strings in two vendor chunks. No JS was evaluated, no UI was clicked, and no script source, cookies, storage values or auth headers were read or saved.
**Clean-room rule:** this document records only architecture, layout geometry, UX flows and interaction contracts. The rebuild must use its own name, branding, icons, fonts, templates and copy. Do not copy any code, CSS, WASM, template or media asset from the observed product.

---

## 1. Evidence summary

| Finding | Evidence | Confidence |
|---|---|---|
| **React** (React 17+ root event delegation) | `<body>` has one capture and one bubble listener for nearly every DOM event type (~157 total). `touchstart`, `touchmove` and `wheel` are passive. This matches `react-dom`'s `listenToAllSupportedEvents`. The vendor chunk contains `__reactFiber`, `__reactProps`, `react-dom` and `scheduler` markers. | High |
| **MobX** for state | The vendor chunk has 33× `mobx`, 14× `MobX` and 63× `observable`. Redux appears only 4×, probably from a dependency. | High |
| **Mostly DOM rendering, plus WebGL** | 1,636 DOM nodes (721 DIV, 330 SPAN, 58 inline SVG) and exactly **one `<canvas>`**. The vendor chunk has `getContext("webgl…")` markers. Page content is exposed as an accessible `application > group "Page 1"` tree, so elements are DOM nodes. The single canvas is probably a WebGL layer for effects, images or video. | Medium-high |
| **WebAssembly module** | `static/web/wasm/<hash>.wasm`, 3.5 MB, loaded by the editor. Its purpose is unknown. Likely candidates are text shaping and layout, image processing or document codec work. | Observed (role unknown) |
| **Bundler** | A webpack-style `runtime.js` (485 KB) plus content-hashed chunks. Main chunks are 6.0 MB, 4.8 MB and 1.8 MB, with several vendor splits. 18 of 19 scripts declare source maps (not fetched). Scripts are classic, not ES modules. | High |
| **Styling** | About 19 small content-hashed `*.ltr.css` files. The naming implies matching `.rtl.css` builds and suggests CSS Modules extracted per chunk with automatic RTL flipping. There are also two large global sheets (~175 KB and ~294 KB). | Medium |
| **Fonts** | Fonts load from a separate font CDN as hashed `woff2` subsets, plus a ~590 KB `@font-face` stylesheet for the user font catalogue. | High |
| **Assets** | Template thumbnails come from a template-image host and media from a media host, both on separate subdomains (CDN split by asset class). | High |
| **Workers** | 7 workers exist but fall outside page-target scope, so their types and roles were not captured. Markers: `SharedWorker` in the Sentry chunk, `WebSocket` in vendor and Sentry. | Unknown roles |
| **Realtime / API** | No requests during the 6 s idle window. The markers (`WebSocket`, 1× `graphql`, 1× `protobuf`) do not settle the protocol. | Unknown |
| **Telemetry** | Sentry browser SDK. Google Tag Manager is served first-party from the `/gtg/` path. | High |
| **Storage** | ~1.9 MB origin usage; no IndexedDB databases or Cache Storage were reported in the attached window. | Observed |
| **Editor shell** | An `editor/shell` inline bootstrap script, 1.7 KB. | Observed |

### Open unknowns (next probes, if wanted)
1. Worker types and roles: run `observe-web-execution` with worker targets in scope.
2. Sync protocol: capture network while editing, with value-free WebSocket and JSON shapes only.
3. What the WASM does: needs `inspect-wasm-artifact` on export and import names only.
4. What draws into the single canvas: check its geometry and stacking position.

---

## 2. UI chrome map (from the accessibility tree)

```
┌──────────────────────────────── banner / menubar "Main" ───────────────────────────────────┐
│ Home · File▾ · Resize▾ · Editing · [save-state] │ [Design title] │ upgrade CTA · avatar▾   │
│                                                 │                │ Analytics · Comments▾ · │
│                                                 │                │ Present · Present modes▾│
│                                                 │                │ Share                   │
├──────┬────────────────────┬────────────────────────────────────────────────────────────────┤
│ RAIL │ SIDE PANEL         │ main "Canvas"                                                  │
│ tab- │ tabpanel           │  ┌── contextual floating toolbar (selection-dependent) ──┐     │
│ list │  ├ searchbox       │  └──────────────────────────────────────────────────────┘     │
│ vert │  ├ filter button   │  application "Canvas content" (editable)                       │
│      │  ├ category chips  │    group "Page N"  ← DOM element tree                          │
│ AI   │  ├ results grid    │                                                                │
│ Tmpl │  │  item: open /   │  navigation "Page"                                             │
│ Elem │  │  details popup /│    Page Thumbnails list · Add page · Add page type             │
│ Text │  │  play preview   │    per page: title textbox · options menu▾                     │
│ Brand│  └ next page       │                                                                │
│ Upl. │ [Collapse]         │                                                                │
│ Tools│                    │                                                                │
│ Proj │                    │                                                                │
│ Apps │                    │                                                                │
├──────┴────────────────────┴────────────────────────────────────────────────────────────────┤
│ contentinfo: Notes · Timer · Pages(toggle) │                 Zoom slider · Zoom▾ · Grid view │
│                                            │                 Full-screen present · Help     │
└────────────────────────────────────────────────────────────────────────────────────────────┘
```

**Landmarks:** `banner` (top bar), `complementary` (rail and side panel), `main` (canvas, plus a `navigation` page strip), `contentinfo` (bottom bar). The rebuild should keep these landmarks for accessibility.

**Rail tabs** (vertical `tablist`, single-select), mapped to our own names: AI assistant · Templates · Elements · Text · Brand kit · Uploads · Tools · Projects · Apps/Plugins.

**Interaction contracts**
- **Pointer:** pointer events with capture (`gotpointercapture` and `lostpointercapture` are listened for). Mouse fallbacks exist. Touch start and move are passive; `wheel` is passive, so zoom is likely handled through pointer/gesture state or a non-passive listener lower in the tree.
- **Keyboard:** global `keydown`, `keypress` and `keyup`, plus composition events (IME text editing) and `textInput`.
- **Clipboard:** `copy`, `cut` and `paste` are handled at the root, so the editor uses a custom clipboard serialisation.
- **Drag and drop:** the full HTML5 DnD set, for dragging from the side panel to the canvas and for file drops.
- **Fullscreen:** `fullscreenchange` and `fullscreenerror`, for present mode.
- **Context menu:** `contextmenu` is intercepted, so there is a custom right-click menu.
- **Media:** a full set of media events (`play`, `timeupdate` and others), so video and audio elements can sit on pages.

---

## 3. Rebuild architecture (hostable, open source)

The rebuild does not need to match the observed stack. It only needs to deliver the same capabilities. Where the observed stack is a reasonable choice, the table follows it (React and an observable store). Otherwise it picks the most self-hostable option.

| Layer | Observed | Recommended self-hostable equivalent |
|---|---|---|
| UI framework | React (17+) | **React 19 + Next.js (App Router)**, or Vite SPA + React |
| State | MobX | **MobX** (closest match), or Zustand + `zundo` for undo/redo. Use a command/patch history either way. |
| Styling | CSS Modules + LTR/RTL builds | **Tailwind CSS** + logical properties (`ms-`/`me-`) for RTL, or CSS Modules + `rtlcss` |
| Canvas stage | DOM elements + one WebGL canvas | **DOM/SVG stage** (best text fidelity and accessibility) with a **PixiJS/WebGL** effects layer. Simpler option: **Fabric.js** or **Konva** on Canvas2D (weaker text and accessibility). |
| Text layout / WASM | 3.5 MB WASM (role unknown) | **HarfBuzz (harfbuzzjs)** for shaping and **opentype.js** for metrics, both only if needed |
| Realtime collab / sync | Unknown (WebSocket markers) | **Yjs** + **Hocuspocus** (self-hosted WebSocket server); presence through Yjs awareness |
| Persistence / DB | Proprietary | **PostgreSQL** (via **Supabase** self-hosted, or plain Postgres + Prisma/Drizzle) |
| Auth | Proprietary | **Supabase Auth**, **Auth.js**, **Keycloak** or **Ory Kratos** |
| Object storage / assets CDN | Separate media, template and font hosts | **Cloudflare R2**, or self-hosted **MinIO** / **Garage** (S3 API), behind a CDN or **imgproxy** |
| Image transforms | Proprietary | **imgproxy** or **Thumbor** (resize, crop, format) |
| Fonts | Font CDN + hashed subsets | Self-host Google Fonts/OFL fonts; subset with **fonttools `pyftsubset`** |
| Template catalogue / search | Proprietary search plus template DB | Postgres + **Meilisearch** or **Typesense**; author your own templates |
| Stock media | Proprietary library | **Openverse**, **Unsplash** or **Pexels** APIs (check licences), or your own uploads |
| Export: PNG/JPG/PDF | Proprietary export workers | **Playwright/Puppeteer headless Chromium** rendering the same DOM stage → PNG/PDF; **pdf-lib** for post-processing; a queue on **BullMQ (Redis)** or **pg-boss** |
| Export: video/GIF | Proprietary | **FFmpeg** worker (frame capture → encode), or **Remotion** (self-hosted render) |
| Export: PPTX | Proprietary | **PptxGenJS** |
| Present mode | Built-in | The same stage in a fullscreen route; speaker notes and timer from page metadata |
| Comments | Proprietary | Postgres tables + Yjs-anchored element IDs; or **Liveblocks** if SaaS is acceptable |
| AI assistant | Proprietary | Any LLM API behind a server route, with tool calls that emit document patches |
| Error telemetry | Sentry | **Sentry** self-hosted, or **GlitchTip** |
| Analytics | GTM (first-party path) | **Plausible** or **Umami** (self-hosted) |
| Workers | 7 (unknown roles) | Web Workers for thumbnail rendering, image decode, font loading and search indexing; a Service Worker for offline asset caching |

### Document model (our own design)
```
Design { id, title, ownerId, pageSize{w,h,unit}, pages: Page[], brandKitId?, version }
Page   { id, title, background, notes, durationMs?, elements: Element[] }
Element (discriminated union by type):
  text | shape | image | video | group | line | sticker/svg | table | chart
  common: id, x, y, w, h, rotation, opacity, locked, zIndex, flipX/Y, link?, animation?
```
Store the model as Yjs `Y.Map` and `Y.Array` structures for collaboration. Snapshot it to Postgres as JSONB on an interval and on close.

### Deployment
One `docker-compose` file with: web (Next.js), hocuspocus, postgres (or Supabase), redis, export-worker (Chromium + FFmpeg), imgproxy, meilisearch and minio (or R2 instead of minio).
