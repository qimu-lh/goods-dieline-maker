# MOA Goods Maker — Licenses and Credits

**MOA Goods Maker** © 2026 Modi · X [@Modi_ing](https://x.com/Modi_ing) · 1000sbin@gmail.com

---

## 1. Code in this project

The cutline pipeline (mask generation, distance transform, contour extraction, smoothing, curve fitting, corner rounding, figure detection, part stamping, white layer, export) is **code written for this project**. It includes implementations based on the public algorithms in section 3, but contains no source code copied from any specific person or project.

## 2. Bundled third-party libraries

The single-file distribution inlines the libraries below; each library's license notice is preserved verbatim inside the inlined code.

| Library | Version | License | Purpose |
|---|---|---|---|
| [ag-psd](https://github.com/Agamnentzar/ag-psd) | 31.0.2 | MIT | PSD (RGB) read/write |
| [JSZip](https://stuk.github.io/jszip/) | 3.10.1 | MIT or GPL-3.0-or-later | PNG bundle ZIP |
| [jsPDF](https://github.com/parallax/jsPDF) | 4.2.1 | MIT | PDF vector export |

## 3. Referenced public algorithms

The following are standard algorithms published in papers and textbooks. The formulas and procedures were re-implemented from scratch to fit this project's data structures.

- **Curve fitting**: Philip J. Schneider, *"An Algorithm for Automatically Fitting Digitized Curves"*, Graphics Gems (Academic Press, 1990) — least-squares Bezier fitting + Newton-Raphson reparameterization
- **Euclidean distance transform (EDT)**: P. Felzenszwalb & D. Huttenlocher, *"Distance Transforms of Sampled Functions"*, Theory of Computing 8 (2012) — two-pass lower-envelope-of-parabolas
- **Contour extraction**: Marching Squares (standard computer graphics algorithm, including median saddle-point resolution)
- **Polyline simplification**: Ramer–Douglas–Peucker
- **Curve subdivision**: Chaikin's corner cutting algorithm (1974)
- **Morphology**: distance-transform based dilation/erosion/closing/opening (standard image processing)
- **Connected-component labeling**: BFS-based 4-connectivity labeling (standard)

## 4. File format implementations

- **CMYK PSD writer**: implemented directly from the public Adobe Photoshop File Formats Specification (4 channels + alpha, inverted CMYK storage convention, ResolutionInfo (1005) resource, UTF-16 layer names (luni))
- **PNG pHYs / JPEG JFIF density parsing**: implemented directly from each format's public spec
- **SVG / PDF output**: based on W3C SVG 1.1 and the PDF specification (PDF goes through jsPDF)

## 5. Fonts and assets

- UI font: system font stack (no bundled font files)
- Icons: made by the author
