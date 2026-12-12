# Easel: Milestone 1 editor

A clean-room presentation and poster editor built with Next.js 16 (App Router), React 19, TypeScript, Tailwind CSS 4, Zustand + zundo and zod.

```bash
npm install
npm run dev            # http://localhost:3000
npm run typecheck && npm run lint && npm test
npm run schema         # regenerate ../specs/document.schema.json
npm run build && npx next start -p 3100 &   # then:
node scripts/smoke.mjs http://localhost:3100   # browser smoke test (uses installed Chrome)
```

## Architecture

| Path | Role |
|---|---|
| `lib/schema.ts` | Document → Pages[] → Elements[] (zod). The single source of truth for types and JSON Schema. |
| `lib/geometry.ts` | Rotation-aware bounds, anchored resize, angle snapping, move snapping. |
| `store/editor.ts` | Zustand store. zundo tracks only `doc` (50 steps). `beginGesture`/`endGesture` turn a drag into one step, and `coalesce` merges slider and colour edits. |
| `components/editor/Stage.tsx` | Viewport: page at logical size under `scale(zoom)`, pointer gestures, drop target, wheel zoom. |
| `components/editor/PageView.tsx` | Pure renderer of one page. It is reused by thumbnails and present mode, and is the render target for M3 exports. |
| `components/editor/SelectionOverlay.tsx` | Screen-space handles, rotation, guides. |
| `hooks/useShortcuts.ts` | Keyboard and clipboard contracts. |

## Integration points for later milestones
- **M2 (Supabase + R2):** replace `useLocalAutosave` in `Editor.tsx` with a Supabase repository that stores `doc` as JSONB, validated against `specs/document.schema.json`. Replace the `data:` image URLs from `lib/io.ts#readImageFile` with R2 presigned uploads. The schema already accepts `https:` sources.
- **M3 (Playwright / PptxGenJS):** render `PageView` from exported JSON in a headless route for PNG/PDF. Map elements 1:1 to PptxGenJS shapes, text and images; geometry is already in logical units with centre-based rotation.

## Known limits (tracked in `../specs/ledger.json`)
- Resize and rotate apply to single selections only. There is no grouping or align/distribute yet.
- Fonts are the browser's system fonts until the M2 font catalogue.
- Uploaded images are stored inline as data URLs, which makes large designs too big for localStorage (the save indicator shows this).
