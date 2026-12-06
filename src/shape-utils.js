// shape-utils.js — shared helpers for generators. No imports, so any file can use it.

export const N = 160; // points per layer — the 3D mesh relies on every layer having the same count

/** Any closed 2D outline -> exactly N evenly spaced points, starting at points[0]. */
export function resample(pts) {
  const cum = [0];
  for (let j = 1; j <= pts.length; j++) {
    const p = pts[j - 1], q = pts[j % pts.length];
    cum.push(cum[j - 1] + Math.hypot(q[0] - p[0], q[1] - p[1]));
  }
  const tot = cum[cum.length - 1], out = [];
  let j = 0;
  for (let i = 0; i < N; i++) {
    const s = (tot * i) / N;
    while (cum[j + 1] < s) j++;
    const p = pts[j], q = pts[(j + 1) % pts.length];
    const f = (s - cum[j]) / ((cum[j + 1] - cum[j]) || 1);
    out.push([p[0] + (q[0] - p[0]) * f, p[1] + (q[1] - p[1]) * f]);
  }
  return out;
}

