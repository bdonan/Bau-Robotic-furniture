// shape-utils.js — shared helpers for generators. No imports, so any file can use it.

export const N = 160; // points per layer — the 3D mesh relies on every layer having the same count

/** Any closed 2D outline -> exactly N evenly spaced points, starting at points[0]. */
export function resample(pts) {
  const m = pts.length;
  if (!m) return Array.from({ length: N }, () => [0, 0]);
  const cum = new Float64Array(m + 1);
  for (let j = 1; j <= m; j++) {
    const p = pts[j - 1], q = pts[j % m];
    cum[j] = cum[j - 1] + Math.hypot(q[0] - p[0], q[1] - p[1]);
  }
  const tot = cum[m], out = new Array(N);
  let j = 0;
  for (let i = 0; i < N; i++) {
    const s = (tot * i) / N;
    while (j + 1 < m && cum[j + 1] < s) j++;
    const p = pts[j], q = pts[(j + 1) % m];
    const seg = cum[j + 1] - cum[j];
    const f = seg > 0 ? (s - cum[j]) / seg : 0;
    out[i] = [p[0] + (q[0] - p[0]) * f, p[1] + (q[1] - p[1]) * f];
  }
  return out;
}

/**
 * Triangulate a simple 2D polygon (convex or concave, e.g. Bench arch or C table) via ear clipping.
 * Returns flat triangle index triples [i0, i1, i2, ...] referencing `pts` (CCW winding).
 */
export function triangulate2D(pts) {
  const n = pts.length;
  if (n < 3) return [];
  let area2 = 0;
  for (let i = 0; i < n; i++) {
    const a = pts[i], b = pts[(i + 1) % n];
    area2 += a[0] * b[1] - b[0] * a[1];
  }
  const ccw = area2 >= 0;
  // Build working index ring in CCW order
  const idx = new Array(n);
  for (let i = 0; i < n; i++) idx[i] = ccw ? i : n - 1 - i;

  const cross = (a, b, c) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
  const inTri = (p, a, b, c) => {
    const c1 = cross(a, b, p), c2 = cross(b, c, p), c3 = cross(c, a, p);
    return c1 >= -1e-9 && c2 >= -1e-9 && c3 >= -1e-9;
  };

  const tris = [];
  let guard = n * n;
  while (idx.length > 2 && guard-- > 0) {
    const m = idx.length;
    let clipped = false;
    // First remove any nearly collinear vertex to avoid degenerate sliver triangles
    for (let i = 0; i < m; i++) {
      const a = pts[idx[(i - 1 + m) % m]], b = pts[idx[i]], c = pts[idx[(i + 1) % m]];
      if (Math.abs(cross(a, b, c)) < 1e-6) {
        idx.splice(i, 1);
        clipped = true;
        break;
      }
    }
    if (clipped) continue;
    for (let i = 0; i < m; i++) {
      const ia = idx[(i - 1 + m) % m], ib = idx[i], ic = idx[(i + 1) % m];
      const a = pts[ia], b = pts[ib], c = pts[ic];
      if (cross(a, b, c) <= 0) continue; // reflex vertex
      let contains = false;
      for (let j = 0; j < m; j++) {
        const ip = idx[j];
        if (ip === ia || ip === ib || ip === ic) continue;
        if (inTri(pts[ip], a, b, c)) { contains = true; break; }
      }
      if (!contains) {
        tris.push(ia, ib, ic);
        idx.splice(i, 1);
        clipped = true;
        break;
      }
    }
    if (!clipped) break;
  }
  return tris;
}

