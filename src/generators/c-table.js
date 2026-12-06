// C-shaped side table, printed on its side (kind 'profile').
// The outline is 8 corner points; resample() spaces them into N points per layer.
// Sliders: L (length along the print), W, H, T (slab thickness).
import { N, resample } from '../shape-utils.js';

export function cTable(P, lh) {
  const layers = Math.max(2, Math.ceil(P.L / lh)), loops = [];
  const { W, H, T } = P;
  // go around once, never crossing: base, inner, top
  const corners = [[0, 0], [W, 0], [W, T], [T, T], [T, H - T], [W, H - T], [W, H], [0, H]];
  const dense = [];
  corners.forEach((a, j) => {
    const b = corners[(j + 1) % corners.length];
    for (let s = 0; s < 20; s++) dense.push([a[0] + ((b[0] - a[0]) * s) / 20, a[1] + ((b[1] - a[1]) * s) / 20]);
  });
  const o = resample(dense).map((p) => [p[0] - W / 2, p[1]]); // centre it
  for (let k = 0; k <= layers; k++) loops.push(o.map((p, i) => [p[0], p[1], Math.min(P.L, (k + i / N) * lh)]));
  return loops;
}
