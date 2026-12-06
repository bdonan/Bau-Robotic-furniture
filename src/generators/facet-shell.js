// Faceted lamp shade: flat sides that twist and flare. Upright (kind 'shell').
// Sliders: H, R, sides, twist, flare.
import { N } from '../shape-utils.js';

export function facetShell(P, lh) {
  const layers = Math.max(2, Math.ceil(P.H / lh)), loops = [], tw = (P.twist * Math.PI) / 180;
  for (let k = 0; k <= layers; k++) {
    const L = [];
    for (let i = 0; i < N; i++) {
      const th = (2 * Math.PI * i) / N, z = Math.min(P.H, (k + i / N) * lh), t = z / P.H;
      const seg = (2 * Math.PI) / P.sides;                       // angle of one side
      const local = (((th - tw * t) % seg) + seg) % seg - seg / 2; // angle within that side
      const R = P.R + P.flare * t;                               // radius grows with height
      const r = (R * Math.cos(seg / 2)) / Math.cos(local);       // straight edge, not a curve
      L.push([r * Math.cos(th), r * Math.sin(th), z, r]);
    }
    loops.push(L);
  }
  return loops;
}
