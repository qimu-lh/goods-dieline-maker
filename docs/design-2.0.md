# MOA Goods Maker 2.0 — design

> Settled in 2026-09. The flow is defined by `docs/mockup-v2.html` (a clickable mockup); this document covers the data model and the order in which that mockup was turned into code.

## 1. User flow (six-step wizard)

Left step rail + center step panel + right canvas (fixed). Any earlier step can be revisited freely; steps not yet reached are dimmed.

| Step | Content | Notes |
|---|---|---|
| 1 Product | Sticker / Acrylic / Assembly goods | Names only, no descriptions |
| 2 Type · Image | Pick a type → image drop zone. Stand = base mode, Korotto = flat/roly-poly. DPI is read from the file and displayed. Sticker = board (single sheet auto/manual, sheet size) | For assembly goods the product preset creates the items automatically |
| 3 Cutline | Margin · smoothing · close gaps · fill holes, anchor preview/minimize, detection settings collapsed. Stickers get margin presets + layout (gap · edge · auto/manual). Plate items get "plate shape" (regular shape / guide file) | |
| 4 Parts | Per type: holes / loop / tab·base / bottom (roly-poly) / clip·magnet shape. Shapes (preset · form · size · corner · position · color) can be overlaid on any acrylic type. **Not available for stickers** | Assembly goods have pairing constraints (slot ↔ tab, module seat ↔ module, shared holes) |
| 5 White / Background | Acrylic: follow artwork / custom file (opaque % shown), margin, format (vector/image), preview toggle. Sticker: print background on/off, solid color / background file | Assembly goods follow per-plate rules (full back · window excluded · none) |
| 6 Export | Fixed board size, separate body/base, board per plate, guidance for plates of different thickness, formats (PDF/PSD/SVG/PNG bundle) | Format cards carry no description |

Canvas: select · move · rotate items (handle + toolbar 15°/0°/90°), item list (art/plate badges), **Draft / Finished preview** toggle.
Sidebar bottom: language → light/dark → 5 accent colors → version · check for updates · release-notes popover · "You are on the latest version ✓".

## 2. Product rules (settled)

- **Sticker = board + N stickers.** Single sheet vs. sheet differs only in N and whether the board size is automatic. The background (solid/file) covers the **whole board**, stickers get **half-cut** lines, and only the board outline is **fully cut**. A background file is not cropped — the file size *is* the board size. Turn the background off to keep transparent margins. (The old "silhouette + margin board" is dropped.)
- **Acrylic white** is based on the silhouette (independent of the cutline margin). Vector paths by default. White that cannot be a path (gradients, color customs) keeps the raster fallback but **warns before export** (option B).
- **Plain acrylic also has a Parts step** — the clip/magnet shape is the body.
- **PDF keeps cutline, shapes and white as paths.** Only the design page is an image.
- **Assembly goods**: Spin stand / 3-panel diorama / Shaker keyring / Noodle stopper. Print-shop guide files are not bundled; the **user imports them** (SVG/PDF/PNG). Only circle/rect/rounded-rect regular shapes are built in. The 15mm rotating hardware is not drawn, only checked (body bottom width ≥ 15mm, with a marker on the base plate).

## 3. Data model

```js
Project {
  version: 2,
  product: 'sticker' | 'acrylic' | 'assembly',
  kind:    'single'|'sheet' | 'plain'|'ring_hole'|'ring_tab'|'stand'|'korotto' | 'spin'|'diorama'|'shaker'|'noodle',
  sheet: { dpi, unit:'mm', board:{ auto:bool, w, h }, background:{ on, mode:'solid'|'file', color, file } }, // sticker / shared board
  items: [ Item, ... ],
  selection: [itemId],
  ui: { step, view:'draft'|'final', showAnchors, whitePreview, dragging, moveMode }   // unrelated to computation
}

Item {
  id, name,
  kind: 'art' | 'plate',                    // A art item / B plate item
  role: 'body'|'base'|'module'|'panel'|'part'|'sticker'|…,   // assigned by presets
  src:  { image, w, h, dpi, rot },          // art: source. plate: artwork to place on the plate (optional)
  plate:{ tpl:'circle'|'rect'|'rrect'|'guide', w, h, r, guide:{svg|pdf|png, slots[] , cavity?} },  // plate only
  settings: {                               // everything previously read from the DOM moves here
    cut:   { off, round, gap, fillHoles, fillMax, thresh, bgmode, anchorMin },
    parts: { hole:{d,pos}, ring:{d,wall}, tab:{w,h}, base:{mode,thick,slotShift}, korotto:{flat,roly,strength}, shape:{on,preset,kind,w,h,r,pos,col} },
    white: { on, src:'auto'|'custom', file, off, fmt:'vector'|'raster', rule:'full'|'back'|'window'|'none' },
  },
  derived: { mask, srcMask, loops, baseLoops, whiteLoops, holes, comps, rolyInfo, bbox },  // cache, invalidated by settings
  placement: { x, y, rot, z },
  links: [ { type:'slot-tab'|'module-seat'|'shared-holes', to:itemId } ],   // pairing constraints
}
```

- `computeCore(S)` → `computeItem(item, project)`. The geometry functions (EDT, marching squares, Bezier fitting, roly-poly) are already decoupled from the global `S` and are reused as-is.
- Panels only **display** the settings of the selected item; input writes to settings and requests a recompute. Direct DOM reads (135 ids) are removed.
- A preset is a function that creates `items`. `ASSEMBLY.spin()` → body (art) + base plate (plate rect 70×70) + module (plate circle 70, no print), including links.

## 4. Sequence

1. **File split + build** — done (`src/`, `scripts/build.js`, byte-identical output verified). `npm run build`, `npm run bump 1.x.y`, `npm test`.
2. `S` → `Project/Item` — **done.** `src/js/03-state.js`: `project.items[]`, `S` is the current item binding (let), panel values are saved to and restored from `item.settings` / `project.sheet` (`setActiveItem`). Compute code still reads the DOM but behaves independently per item (`test/items.test.js`).
3. Multiple items — **done (except pairing constraints).**
   - `src/js/07b-items.js`: item bar under the canvas (thumbnail · select · delete · ＋add image · ✂split · ▦board view). Several files → several items. `splitCurrentItem()`: separates objects via `personComps`, attaching fragments under 4mm² to the nearest object so no pixels are lost.
   - `src/js/09b-board.js`: `autoLayout()` (shelf packing, overflow warning when the board is fixed), `renderBoard()` for board view (click to select an item), `withItem()` (temporarily applies another item's settings to the DOM and runs), combined export `exportPdfBoard / exportPsdBoard / exportSvgBoard / exportZipBoard` — each item's `boardDoc` is placed in `withDoc` to reuse the existing drawing code.
   - PDF drawing is split into `pdfDrawPage(doc,kind)`; SVG into `svgPaths()` / `buildSvgString()`.
   - Export panel: "Multiple items: one board / current item only", plus item gap (mm).
   - Remaining: drag placement and rotation in board view (auto layout only for now), pairing constraints (`links`) → step 5 assembly goods.
4. Wizard UI — **done (the sticker model switch was split into 4b).**
   - `src/js/13b-wizard.js`: finds the existing groups by id and re-parents them into six `.step-page`s (handlers and ids preserved). The rail (`#rail`) sits left of the panel, with language, theme (moved out of settings), version, update check and release-notes link at the bottom.
   - Step 1 product (sticker/acrylic/assembly) → step 2 type filter (`PRODUCT_TYPES`). Assembly goods show a hint only (unlocked at step 5). For stickers the step-4 parts disappear from the rail. Steps 3+ are locked before an image exists.
   - `renderFinal()` (07-render): finished preview — acrylic shows a glass-like plate + edge + white + artwork (artwork semi-transparent without white) + holes (loop) + shape; stickers show paper or the background file. 👁 Finished view toggle in the item bar, `project.ui.view='final'`.
   - Styling: tokens replaced with the MOA board palette (`--accent` 5 colors + light/dark `body.dark`, light-grey background, white cards). Existing variable names (`--pink`, `--milk-2`, …) are kept so only derived values change (color-mix, with fixed fallbacks). Canvas toolbar on top (draft/finished/board + mm · dpi).
   - **4b done — sticker model**: when `isStickerType()`, `whiteBaseMask` = the whole board, `whiteVectorLoops` = the board rectangle, `whiteLayerCanvas` = solid color / background file (colors preserved, fitted to the board), `customWhiteAlpha` maps the file across the board. Uploading a background file automatically sets a fixed board size to the file size (mm). `fullCutRect()` is now included in preview, PDF (`doc.rect`), SVG (`<rect id="fullcut">`) and PSD (`rectToBezierPath`). Step 5 for stickers hides white margin, format and display color, keeping only print background / background color / background file. PDF and SVG backgrounds use the print color, not the display color. `test/sticker.test.js`.
   - **Window and title bar** (Electron): initial size 92% of the work area (max 1680×1050), minimum 1100×700. `titleBarStyle:'hidden'` + `titleBarOverlay` (hiddenInset on mac) so the app draws a 38px title bar (`.titlebar`, drag region, credits on the right). In dark mode `moa.setTitleBar` in `preload.js` syncs the window button colors. The old header (title + subtitle) is removed.
   - **Layout**: full-bleed shell like the mockup — 46px header, `grid 190px | 330px | 1fr`, rail and panel use dividers instead of cards, only the canvas is a card. Rail bottom: language segment (4), light/dark, 5 accent colors, version, credits. Wizard Back/Next are pinned to the bottom of the panel.
5. Assembly goods — **done (except pairing constraints).** `src/js/09c-assembly.js`
   - **Plate items**: `newPlateItem()` composites the plate shape (circle/rect/rounded rect, mm) or the guide file (PNG/SVG) into an **opaque image placed in `S.img`** (`rebuildPlate`). So mask → cutline → white → export all run unchanged, and transparent holes/slots in a guide PNG automatically become inner cutlines. Plate artwork is fitted with contain and clipped outside the plate (`artScale`). When DPI changes, `prepareSource` re-composites. Plate item defaults: margin 0, fill holes off.
   - At step 3, plate items show a **plate shape panel** (`renderPlatePanel`) instead of the cutline/detection/tidy groups: regular shape / guide file, size, corner, upload plate artwork and its size.
   - **Presets** `ASSEMBLY` — Spin stand (body stand_nb + base plate 70 + spin module circle 70, no print) / Shaker (rounded rect 60 × 3 + parts) / Diorama (left and right 70×100 + floor 100×70 + characters) / Noodle stopper (lid 110×40 + characters). Choosing one at step 2 makes `applyAssemblyPreset` create the items, plates are computed immediately, and export targets one board.
   - Uploading an image onto a plate item puts it on the plate (`loadImage` branches). The item bar shows art/plate badges.
   - **Drag placement in board view**: `boardPointerDown/Move/Up`, `project.sheet.manual` — a manual move is not overwritten by auto layout and the board grows to fit the content. The ↺ Auto layout chip restores it.
   - **5b pairing (tab ↔ slot)**: plates carry `plate.tab{w,h,t}` (bottom tab; the canvas is extended by the tab height) and `plate.slotsFrom:'auto'` (every tabbed item in the same `group`: plate tabs + stand-without-base art items). `slotLayout()` places plate tabs vertically at the left and right edges and character tabs horizontally in the middle row, then punches them with `destination-out` (+0.1mm clearance). Tab width/thickness come from `tabSpec()` (plate = plate.tab, art = tab width / acrylic thickness). When pairing values change, `_slotKey` detects it and `ensurePlateFresh` (setActiveItem · withItem · prepareSource) re-composites. Per-slot x/y fine adjustment (`slotAdj`) lives in the plate panel.
   - Diorama: left/right walls with tabs 24×6, floor slots automatic, several character uploads each become a stand (no base) with a slot in the floor. Noodle: lid slots automatic. Uploading several shaker parts inherits the current item's type and settings (it uses the art defaults `artDefaults()`, so the plate default "fill holes off" does not leak in — that was the earlier cause of holes punched in parts). Spin base plate: the **art shape** button in the plate panel switches between an artwork cutline (art item) and a regular shape.
   - **5c diorama = finger joints** (photo reference): left wall, back wall and floor 100×100, thickness `plate.thick` 3. `edgeFingers(it)` builds per-edge segments (protruding "out" / notched "in") and `rebuildPlate` draws them on a canvas padded by the thickness (`_plateInset`).
     - Wall bottom `tab{w,h(= floor thickness),n,edge}` → n protruding tabs. The floor cuts **edge notches** at the same edge and ratio via `slotsFrom` (depth = wall thickness + 0.1) — no longer internal slots.
     - Wall-to-wall `corner{side,phase:'A'|'B',n,t}` **finger joints**: the side edge is split into 2n+1 cells; A protrudes on even cells and notches odd ones, B the opposite. A/B, end and finger count are chosen in the plate panel.
     - Character tabs still use internal slots in the floor (`slotLayout`, horizontal).
   - **Bezier fitting fix** (`toBezierKnots`): for polygonal chains (sparse points whose inner vertices are all <4° straight or ≥25° turns) use straight segments per edge instead of curve fitting. Previously tangents were estimated from neighbour distances and handles jumped hundreds of px (found in a diorama PDF). An initial attempt that turned *all* sparse chains into straight lines exploded anchor counts on circles and rounded corners (circle 8 → 52); reverting to a turn-angle test fixed it. Plate default `smooth` 3 — circle and rounded-rect plates went from 174 to 14 anchors, with corner deviation within 0.06mm.
   - Spin base plate and noodle lid use `slotsFrom:'auto'`, `slotRow:0.5` — the body/character tab slots sit in the middle. The **art-shaped plate** (`plate.tpl==='art'`) also keeps its slots: they are punched into the final shape *after* margin and smoothing in `computeCore` (a 2mm margin used to fill the 3mm slot). Slot layout is based on `artW/artH`.
   - Remaining: spin body bottom width ≥ 15mm warning, shaker spacer plate with a centre opening (currently a guide PNG), per-thickness file separation notes, dragging slots on the canvas. These wait for real orders to confirm specs.
5. Assembly presets (spin → shaker → diorama → noodle) + guide file import.

6. Final polish
   - **Language switch applies immediately**: static strings created by the wizard are `data-i18n` spans (updated by applyLang), while dynamic parts (rail · next button · item bar · plate panel · type hints) are re-rendered by `refreshWizardLang()`. Acrylic/white/export were added to the dictionary.
   - **Stand tab placement** (`bottomTabAnchor`): instead of searching the 4% band below the lowest point (toes) for the widest span, the band grows 4→26% to find a span supporting at least 85% of the tab width, and the tab's top edge starts at the "highest floor" of the columns within that width. This fixed chibi figures with one leg down where the tab attached beside the foot and triggered a "may not connect" warning. Compared against 1.8.0 with identical input to confirm the original behavior before improving it (`test/stand.test.js`).

## 5. What is kept / dropped from the current app

Kept: geometry, fitting and roly-poly physics, the PSD/PDF/SVG writers, the i18n dictionary, themes, update check (`checkUpdate` — a release-notes popover just needs the release body), base extraction and upload logic (→ `base` role items).
Dropped: the single-image global `S` assumption, direct DOM reads, tab-switch UI, `runBatch` (replaced by the item list), the sticker "silhouette + margin" board.
