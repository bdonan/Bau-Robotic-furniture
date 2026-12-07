# CLAUDE.md

Guidance for Claude Code when working in this repository.

## What this is

A browser configurator for robot-printed furniture. The user picks a model (stool, side table, lamp shade, bench, C table), shapes it with sliders, sees a 3D preview with print layers, gets print-job figures and checks, and copies a KUKA KRL program (`.src`) that prints the piece as one continuous spiral (vase mode) with a pellet extruder on a KUKA arm.

Plain HTML, CSS and JavaScript ES modules. **No build step and no npm dependencies.** Three.js r128 loads from a CDN in `src/viewer.js`; the import map in `index.html` points the bare name `three` (used by OrbitControls) at the same file. Fonts are self-hosted in `assets/fonts/` (`css/fonts.css`).

## Commands

- `npm run dev` — serve at http://localhost:5173 (ES modules need http, not `file://`)
- `npm test` — Node's built-in test runner on `tests/*.test.js` (Node 18+)

Run `npm test` after every change to `src/models.js`, `src/geometry.js` or `src/krl.js`.

## Architecture

The data flows in one direction:

```
slider -> state S -> build(S) -> generator(P, lh) -> loops -> { figures, checks, krl(), csv(), draw3d() }
```

| File | Role | Has DOM? |
|---|---|---|
| `src/models.js` | `TYPES` (models + sliders), `PRINT`, `MATS`, `ROBOT`, `defaults()` | no |
| `src/shape-utils.js` | `N` (points per layer), `resample()`, and `triangulate2D()`; no imports | no |
| `src/geometry.js` | `shell()`, `profile()`, `outline()`, `capped()`, `cappedProfile()`, `GEN`, `build()`, `checks()` | no |
| `src/generators/*.js` | custom generators for individual models | no |
| `src/elevation.js` | `elevation(loops, kind)`: flat 2D SVG paths for the model buttons and the no-3D fallback | no |
| `src/units.js` | `UNITS` ('us' or 'metric'), `len()`, `size3()`, `weight()`, `sliderScale()`: client-facing inches and pounds; the app itself stays in mm and kg | no |
| `src/pricing.js` | `estimate(G, S)`: price from `PRICING` and each material's price per kg (example rates) | no |
| `src/checkout.js` | `startPayment(order)`: the one hook for a hosted payment page; `PAYMENT.endpoint` empty = not connected, and checkout ends with `orderEmail(order)`, a mailto to `ORDER.email` (placeholder until the studio's address is set) | fetch only |
| `src/krl.js` | `krl(G, S)` program lines, `krlPreview(G, S)`, `csv(G, S)` | no |
| `src/state.js` | `fresh()`, `load()`, `save()` (localStorage key `rfc-state`), undo `history` | localStorage only |
| `src/main.js` | renders controls, figures, checks, program preview; events; lazy-loads the viewer | yes |
| `src/viewer.js` | Three.js scene; `createViewer(el)` returns `draw(G, S)` | yes |
| `index.html`, `css/styles.css` | layout and theme (light/dark via `light-dark()`) | — |

`models.js`, `shape-utils.js`, `geometry.js`, `generators/`, `elevation.js`, `units.js`, `pricing.js` and `krl.js` must stay pure (importable in Node) so the tests can run them.

## Invariants — do not break

1. **Every layer has exactly `N` (160) points**, in the same order on every layer. The 3D mesh joins point *i* of layer *k* to point *i* of layer *k+1*.
2. **z never decreases** along `[...G.cap, ...G.loops.flat(), ...(G.topCap || [])]`. That is what makes one continuous path. A test checks it.
3. Side-printed outlines are **one closed loop that never crosses itself**, starting from the **same corner on every layer**. Use `resample()` to get N evenly spaced points.
4. Upright generators push `[x, y, z, r]`; the 4th value feeds the radial overhang check.
5. `kind` means print orientation: `'shell'` = upright, `'profile'` = on its side (rotated to stand upright in the viewer; KRL centres it on the bed).
6. Never collect card details on the page; payments go through `startPayment()` to a hosted provider, and the server must recompute the price. Prices shown are estimates from example rates and say so.
7. Keep the safety comments in the KRL header and the UI notes ("verify frames, simulate, first run in T1"). Generated robot programs must never be presented as ready to run unchecked.
8. Three.js is pinned to **r128**. If you upgrade, check lighting intensity and colour-management changes (r152+, r155+).
9. **Finished solid forms:** Consumer-facing structural pieces (stool, side table, bench, C table) must render as finished solid products with crisp flat closing faces (never open hollow tubes and never tapered end bevels), backed by real closing layers in the toolpath (`cap` / `topCap`). Open silhouettes are only for intentionally open pieces like lamp shades.

## Adding a model

1. **Preset (same maths, new defaults):** add an entry to `TYPES` in `src/models.js` with `kind` and sliders, no `gen`. It must keep every key its kind's default generator reads (listed at the top of `models.js`).
2. **New maths:** create `src/generators/<name>.js` exporting `function name(P, lh) { ... return loops; }`. Import `N` and `resample` from `../shape-utils.js` (never from `geometry.js` — that would be a circular import). Then import the function in `models.js` and set `gen: name` on the entry.
3. Run `npm test`. Tests loop over every model automatically: all layers N points, z rising, defaults passing every print check, min/max sliders still building, KRL well formed.

Working examples: `src/generators/facet-shell.js` (upright, Lamp shade) and `src/generators/c-table.js` (side-printed, C table). A step-by-step walkthrough is in `docs/new-model-examples.md`.

## Style

- Small pure functions, millimetres everywhere, degrees only at the UI and KRL edges. The client sees inches and pounds through `src/units.js`; the studio section and the robot program stay metric.
- Slider rows: `['key', 'Label', min, max, default, step, 'unit']`, plus optional end labels `['Round', 'Square']` for values with no everyday unit (shown as a percentage).
- Client-facing text uses plain words: finish names (`MATS[i][4]`), not plastics; "printer", not bed or cell. Plastic names and measured figures stay in the studio section.
- Sentence-case UI text. No emoji.
- Values from users go into the page with `textContent` or numeric formatting, never raw HTML.

## Domain notes

- KRL: `$VEL.CP` is in m/s; `LIN {X,Y,Z,A,B,C} C_DIS` blends moves; KUKA tools work along their X axis, so `B 90` points the nozzle down when the tool frame follows that convention. Frames, home position and extruder I/O depend on the real cell; they are user settings, not facts.
- The 45° overhang limit and "layer height ≤ 70% of bead width" are rules of thumb for extrusion printing, used as warnings.
- Big programs: a 1.2 m bench is ~25k lines. `krl(G, S, every)` thins points per layer.
