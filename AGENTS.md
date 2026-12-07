# Project Rules — Robotic Furniture Configurator

Follow the architecture and conventions in `CLAUDE.md` and `PRODUCT.md`, plus these project invariants:

## Finished-Product 3D & Geometry Rules
- **Show finished, solid furniture:** Consumer-facing pieces must look like finished solid products in the 3D viewer — never leave structural furniture open/hollow and never add awkward overhang tapers to close ends (open silhouettes are only for intentionally open pieces like lamp shades).
- **The preview is the print:** Every solid closing face shown in 3D must come from real closing layers in the toolpath (`cap` for upright tops; `cap` + `topCap` via `cappedProfile()` for side-printed pieces). Keep `z` monotonically non-decreasing across `[...G.cap, ...G.loops.flat(), ...(G.topCap || [])]`.
- **Concave end faces:** Triangulate flat end caps of concave profiles (arches, C-shapes) with `triangulate2D()` from `src/shape-utils.js` using unshared end-face vertices so normals stay crisp at 90°. Never use a centroid triangle fan on concave outlines.
- **No degenerate geometry:** Guard radial shells against negative radii (`r >= 10 mm`) and guard profile outlines against crossing walls (`a >= 5 mm`).

## Viewer, KRL & Performance Rules
- **Aspect-aware 3D framing:** Frame the camera using `min(vFov, hFov)` from the bounding sphere so pieces and all three dimension rulers fit without clipping on narrow/portrait viewports.
- **On-demand rendering & GPU hygiene:** Reuse Three.js materials across redraws, dispose replaced geometries, and render on demand rather than in an infinite idle `requestAnimationFrame` loop.
- **Center KRL on both axes:** Center toolpaths using `(mn + mx) / 2` on both X and Y so asymmetric models (e.g., 3- or 5-sided shades) stay inside the bed whenever the bed check passes.
- **Fast hot paths:** Avoid regenerating full KRL programs on slider ticks while the Studio section is collapsed (use `krlPreview()`), and reuse already-built geometry from `printableValue()` in `update()`.
