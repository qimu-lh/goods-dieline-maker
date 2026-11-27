# Development notes

## Structure (since 1.7.0)
- `src/` is the source. `app/index.html` and `goods-dieline-maker.single.html` are **build artifacts** — never edit them directly.
  - `src/head.html` `src/styles.css` `src/body.html` `src/tail.html` + `src/js/NN-name.js` (concatenated in filename order)
- `npm run build` → produces both files (the single file inlines the libraries under app/*.js)
- `npm run bump 1.7.1` → updates package.json · APP_VER · the footer badge in one go, then builds
- `npm test` → boots the app under jsdom + node-canvas and runs the checks
  - `test/export-white.test.js` custom white PDF (`GTYPE=stand` and other env vars switch cases)
  - `test/items.test.js` Project/Item model — switching items, preserving settings
  - `test/multi.test.js` several files → items, split
  - `test/board.test.js` auto layout · board view · combined PDF/SVG/ZIP/PSD
  - `test/wizard.test.js` six-step rail · product filter · locking · finished preview
  - `test/sticker.test.js` sticker model — board background · half/full cut · background file size
  - `test/assembly.test.js` assembly goods — presets · plates · guides · DPI re-composite · drag placement
  - `test/assembly2.test.js` tab ↔ slot pairing · multiple characters · multiple parts · art-shaped plate
  - New tests can use `boot()` from `test/harness.js`
  - Run `npm install` once (jsdom and canvas are devDependencies)

## Release
```
npm run bump 1.7.1
npm test
git add . && git commit -m "v1.7.1 - ..." && git push
git tag v1.7.1 && git push origin v1.7.1
```
Pushing the tag → GitHub Actions builds Windows/macOS/Linux and uploads the Release.

## 2.0
See `DESIGN_2.0.md` and `docs/mockup-v2.html`.
