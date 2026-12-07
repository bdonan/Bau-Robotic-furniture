// Faceted lamp shade: flat sides that twist and flare. Upright (kind 'shell').
// Sliders: H, R, sides, twist, flare.
import { N } from '../shape-utils.js';

export function facetShell(P, lh) {
  const layers = Math.max(2, Math.ceil(P.H / lh)), loops = new Array(layers + 1);
  const tw = (P.twist * Math.PI) / 180;
  const seg = (2 * Math.PI) / P.sides, halfSeg = seg / 2, cosHalf = Math.cos(halfSeg);
  const ths = new Float64Array(N), cosT = new Float64Array(N), sinT = new Float64Array(N);
  for (let i = 0; i < N; i++) {
    const th = (2 * Math.PI * i) / N;
    ths[i] = th; cosT[i] = Math.cos(th); sinT[i] = Math.sin(th);
  }
  for (let k = 0; k <= layers; k++) {
    const L = new Array(N);
    for (let i = 0; i < N; i++) {
      const z = Math.min(P.H, (k + i / N) * lh), t = z / P.H;
      const local = (((ths[i] - tw * t) % seg) + seg) % seg - halfSeg; // angle within that side
      const R = P.R + P.flare * t;                                     // radius grows with height
      const r = Math.max(10, (R * cosHalf) / Math.cos(local));         // straight edge, not a curve
      L[i] = [r * cosT[i], r * sinT[i], z, r];
    }
    loops[k] = L;
  }
  return loops;
}
