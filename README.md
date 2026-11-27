# 🍓 MOA Goods Maker

Drop in a transparent PNG and it generates **cutlines, holes, loops, tabs and white ink** automatically.
Design, cutline and white layers are kept separate and exported as **PSD · PDF · SVG · PNG** — ready to hand to a print shop.

**No install, runs in the browser** — just open one file. Images never leave your computer; everything is processed locally.

---

## Download

[**Get the latest version →**](../../releases/latest)

| Platform | File |
|---|---|
| **Web (no install)** | `goods-dieline-maker.single.html` — download, double-click, works offline |
| **Windows** | `MoaGoodsMaker-Setup-*.exe` (installer) / `-portable-*.exe` (portable) |
| **macOS** | `MoaGoodsMaker-*.dmg` (universal: Intel + Apple Silicon, signed and notarized) |
| **Linux** | `MoaGoodsMaker-*.AppImage` |

> If the app closes immediately on **macOS 26 (Tahoe)**, that is an Electron OS bug ([electron#49522](https://github.com/electron/electron/issues/49522)). Use the **web single file** meanwhile — the features are identical.

Languages: English · 中文(简体)

---

## What changed in 2.0

- **Six-step flow**: Product → Type · Image → Cutline → Parts → White/Background → Export. Jump back to any step from the left rail.
- **Multiple items**: add several images (＋ Add image), or split separate objects inside one artwork with **✂ Split**. **▦ Board view** lays them out on one sheet (drag to rearrange) and exports PDF · PSD · SVG · ZIP **as a single file**.
- **Sticker = backing + stickers**: a background (solid color or a background file) covers the whole board, stickers get half-cut lines, and only the board outline is fully cut.
- **Assembly goods**: presets for Spin stand, Shaker keyring, 3-panel diorama and Noodle stopper. Plates and artwork become items, and tabs ↔ slots / wall finger joints line up automatically.
- **👁 Finished view**: a realistic preview with plate, white and artwork stacked, no cutlines.
- Light/dark mode, 5 accent colors, update check and release notes live at the bottom of the left rail.

---

## Six steps

### ① Product
Pick **Sticker / Acrylic / Assembly goods**. Later steps then show only what that product needs (stickers skip the Parts step).

### ② Type · Image
- Choose the **type**

  | Product | Types |
  |---|---|
  | Sticker | Sticker · Sticker sheet |
  | Acrylic | Keyring · Hole / Keyring · Loop / Stand · with base / Stand · no base / Korotto (flat · roly-poly) / Plain acrylic |
  | Assembly | Spin stand / Shaker keyring / 3-panel diorama / Noodle stopper |

- Drag in a transparent PNG (JPG and white-background images work too — remove the background in step ③). **Dropping several images creates several items.**
- Enter the **art width (mm)** and the DPI is derived automatically. Clip Studio Paint and Photoshop artwork gets **automatic DPI detection**.
- **Rotation**: any angle. 90/180/270° are pixel-lossless, and every change restarts from the original.
- **Fixed board size**: for shops that require "board = order size". Once on, drag the art in the preview to reposition it.

#### Items (below the preview)
- Click an item chip to switch, use **＋ Add image**, or **✂ Split** (turns each object in one artwork into its own item — small fragments attach to the nearest object).
- With two or more items, **▦ Board view** lays them out on one sheet; dragging overrides auto-layout and is not overwritten (↺ Auto layout restores it).

### ③ Cutline
- **Margin (mm)**: how far outside the art the cut sits. Acrylic is usually 2–3mm. Stickers have tight / normal / generous presets.
- **Smoothing / corner rounding (mm) / close gaps (mm) / fill inner holes**
- **Show anchors · minimize anchor count**
- For assembly goods the **plate** shape is set here — regular shape (circle, rect, rounded rect) / **print-shop guide file** (PNG or SVG; transparent holes become cutlines) / **art shape** (cut along the artwork silhouette)

### ④ Parts (acrylic and assembly only)
- **Hole diameter / loop wall thickness** — drag holes, loops and tabs **directly** in the preview
- **Stand**: tab width and height, base size and shape, slot position. Tabs are placed automatically under the **widest span that can support them**, not at the toes.
  - Base source: **auto shape** / **upload a separate image** (silhouette cutline, and the art prints on the base) / **cut from the current artwork**
  - Slots go on the thickest row of the base; with several figures the tab spacing is preserved, and thin walls get a capsule-shaped reinforcement
- **Korotto**: flat bottom / **roly-poly** (rounds the bottom from the center of mass — rocks and returns upright). The center of mass and contact point are drawn in the preview, and ⚡ auto-fix helps when it won't stand.
- **Shape** (clip / magnet guide): presets (clip normal ⌀32 / wide 55×32 / magnet ⌀40) or custom. Can be overlaid on any acrylic type.
- **Assembly plates**: bottom tab (count, width, thickness), which edge of the floor it stands on, **wall-to-wall finger joints** (finger count · A/B). Floor and lid plates get slots and edge notches **automatically** to match the inserted items' tabs.

### ⑤ White (acrylic) / Background (stickers)
- **Acrylic white**: follow the artwork (auto) or **upload your own file** (partial white, holographic effects — the opaque percentage is shown on upload). Margin (mm), format (vector/image), preview toggle.
  - The real deviation between the exported white and the artwork is **measured** and shown (average offset mm · missing / overflow mm²)
  - White with density (gradient) cannot be vectorized and is exported as an image — you are told when exporting.
- **Sticker background**: print-background on/off, **solid color** or a **background file**. The background covers the whole board, stickers get half-cut lines, and only the board outline is fully cut. Uploading a background file makes the board size match the file. To leave margins clear with transparent stickers, turn print background off.

### ⑥ Export
- **PSD** (layers + vector paths) · **PDF** (design / cutline / white pages; cutline and white as paths) · **SVG** (vector cutline) · **PNG bundle ZIP**
- **PSD color mode** RGB/CMYK, **Cutline color (PDF)** RGB / M100 / C100 / K100
- **Multiple items**: one board (auto layout, item gap in mm) / current item only
- **Save base on its own artboard**: body and base each get a board at their own size (separate PDF pages · separate ZIP folders · separate SVG/PSD files)
- **Save folder**: once set, exports save there without asking (Chrome · Edge · desktop app)

---

## FAQ

**Q. Where do I see the real size of the goods?**
The **"Goods size"** field in the info line under the preview — the true size of the acrylic in your hand, including margin and loop. Use that number on the order form.

**Q. The size differs from what I made in Clip Studio Paint**
If your artwork is 350dpi but the tool reads 300dpi, that is a 16.7% difference. Check the **DPI auto-detect** label in step ② and type the value manually if it is wrong.

**Q. The loop isn't a perfect circle**
That is expected. The **punched hole is a true circle**; the outer silhouette is slightly teardrop-shaped because it merges into the body.

**Q. The white is slightly larger than the artwork**
It is intentional — extra coverage absorbs print registration error. If it bothers you, set **white margin to about −0.2mm**.

**Q. The stand tab attaches in a strange place**
Drag the tab in step ④. Pulling up moves it toward the hips or body.

**Q. Assembly dimensions differ from my print shop's**
Plate thickness, tabs and finger count are adjustable in the plate panel; if the shop provides a guide file, **import the guide file** and use its exact spec. The app does not bundle any shop-specific standards.

**Q. My custom white is ignored on mobile**
Fixed in 1.7.0 (a file-picker bug ignored re-selecting the same file). The opaque percentage is shown on upload — tell us if it reads 0%.

**Q. I want to continue in Illustrator**
Open the **PSD** (design and white pixels + cutline vector mask), then import the **SVG** separately for the cutline — that is the cleanest route. If you need a CMYK document, export a CMYK PSD in step ⑥.

---

## Credits

**Modi** · X [@Modi_ing](https://x.com/Modi_ing) · 1000sbin@gmail.com

Open-source libraries and referenced algorithms are listed in [docs/CREDITS.md](docs/CREDITS.md).

## License

[MIT License](LICENSE) — free to use, modify and redistribute. Just keep the copyright notice.

## Development

Source in `src/`, build with `npm run build`, test with `npm test`. Details in [docs/dev.md](docs/dev.md); the 2.0 design notes are in [docs/design-2.0.md](docs/design-2.0.md).
