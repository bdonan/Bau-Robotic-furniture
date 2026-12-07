// elevation.js — a flat 2D drawing of the piece, built from the same print layers.
// Pure (no DOM): returns SVG path strings, so it runs in Node too.
// Used for the model buttons and as the preview when the 3D view is unavailable.
//
// Upright pieces ('shell') are drawn from the side: the silhouette plus every few layers.
// Side-printed pieces ('profile') are drawn end-on: the outline the robot traces.

const r1 = (v) => Math.round(v * 10) / 10;

/**
 * @param {Array} loops print layers (see geometry.js)
 * @param {'shell'|'profile'} kind
 * @param {number} lines how many layer lines to draw at most
 * @param {boolean} capped printed seat-down with a solid top (see geometry.js capped): drawn the right way up
 * @returns {{ viewBox: string, outline: string, layers: string }}
 */
export function elevation(loops, kind, lines = 24, capped = false) {
  if (kind === 'profile') {
    // End view: x = depth (p[0]), up = p[1].
    const L = loops[Math.floor(loops.length / 2)];
    let mnx = Infinity, mxx = -Infinity, mxy = -Infinity, mny = Infinity;
    for (const p of L) { mnx = Math.min(mnx, p[0]); mxx = Math.max(mxx, p[0]); mny = Math.min(mny, p[1]); mxy = Math.max(mxy, p[1]); }
    const outline = L.map((p, i) => `${i ? 'L' : 'M'}${r1(p[0])} ${r1(mxy - p[1])}`).join('') + 'Z';
    return { viewBox: box(mnx, 0, mxx - mnx, mxy - mny), outline, layers: '' };
  }
  // Side view: x = p[0], up = p[2]. Each layer gives its left and right edge.
  const right = [], left = [];
  let mnx = Infinity, mxx = -Infinity, top = -Infinity;
  for (const L of loops) {
    let a = Infinity, b = -Infinity, z = 0;
    for (const p of L) { a = Math.min(a, p[0]); b = Math.max(b, p[0]); z = Math.max(z, p[2]); }
    left.push([a, z]); right.push([b, z]);
    mnx = Math.min(mnx, a); mxx = Math.max(mxx, b); top = Math.max(top, z);
  }
  // a capped piece was printed upside down: its print z=0 is the seat, drawn at the top, down to the wall's first ring
  if (capped) { left.unshift([left[0][0], 0]); right.unshift([right[0][0], 0]); }
  const y = capped ? (z) => r1(z) : (z) => r1(top - z);
  const pts = [...right, ...left.reverse()];
  const outline = pts.map((p, i) => `${i ? 'L' : 'M'}${r1(p[0])} ${y(p[1])}`).join('') + 'Z';
  left.reverse();
  const step = Math.max(1, Math.round(loops.length / lines));
  let layers = '';
  for (let k = step; k < left.length - 1; k += step) layers += `M${r1(left[k][0])} ${y(left[k][1])}H${r1(right[k][0])}`;
  return { viewBox: box(mnx, 0, mxx - mnx, top), outline, layers };
}

function box(x, y, w, h) {
  const pad = Math.max(w, h) * 0.04;
  return `${r1(x - pad)} ${r1(y - pad)} ${r1(w + 2 * pad)} ${r1(h + 2 * pad)}`;
}
