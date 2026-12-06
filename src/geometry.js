// geometry.js — pure functions that turn slider values into print layers.
// No DOM, no Three.js: everything here runs in Node too (see tests/).
//
// Coordinates are the PRINT frame, in millimetres: z is the build direction.
// Every generator returns `loops`: one array per layer, each exactly N points [x, y, z, (r)].
// z rises a little at every point, so the layers join into one continuous spiral.
// The optional 4th value r (radius) lets the overhang check measure radial steps.

import { TYPES, MATS } from './models.js';

// N and resample live in shape-utils.js so custom generators can use them without circular imports.
import { N, resample } from './shape-utils.js';
export { N, resample };

/** Upright vase-mode piece (stool, side table). */
export function shell(P, lh) {
  const layers = Math.max(2, Math.ceil(P.H / lh));
  const loops = [];
  const tw = (P.twist * Math.PI) / 180;
  for (let k = 0; k <= layers; k++) {
    const L = [];
    for (let i = 0; i < N; i++) {
      const th = (2 * Math.PI * i) / N;              // angle around the piece
      const zz = Math.min(P.H, (k + i / N) * lh);     // spiral height
      const t = zz / P.H;                             // 0 at the floor, 1 at the top
      const se = 1 / Math.pow(Math.abs(Math.cos(th)) ** P.sq + Math.abs(Math.sin(th)) ** P.sq, 1 / P.sq); // superellipse
      const base = P.Rb + (P.Rt - P.Rb) * t + P.waist * Math.sin(Math.PI * t);
      const r = base * se
        + P.lobeD * Math.cos(P.lobes * (th + tw * t))
        + P.wave * Math.sin(2 * Math.PI * P.waveN * t);
      L.push([r * Math.cos(th), r * Math.sin(th), zz, r]);
    }
    loops.push(L);
  }
  return loops;
}

/** Bench side outline: an arch-shaped bridge, one closed loop, always starting at the bottom-left corner. */
export function outline(D, H, seat, leg, rc, arch) {
  const pts = [];
  const seg = (a, b, n) => { for (let j = 0; j < n; j++) pts.push([a[0] + (b[0] - a[0]) * j / n, a[1] + (b[1] - a[1]) * j / n]); };
  const arc = (cx, cy, a, b, r0, r1, n) => { for (let j = 0; j < n; j++) { const f = a + (b - a) * j / n; pts.push([cx + r0 * Math.cos(f), cy + r1 * Math.sin(f)]); } };
  rc = Math.min(rc, D / 2 - 1, H / 2);
  arch = Math.max(0, Math.min(arch, H - seat - 20));
  const a = D / 2 - leg, cy = H - seat - arch;
  seg([-D / 2, 0], [-D / 2, H - rc], 20);
  arc(-D / 2 + rc, H - rc, Math.PI, Math.PI / 2, rc, rc, 12);
  seg([-D / 2 + rc, H], [D / 2 - rc, H], 20);
  arc(D / 2 - rc, H - rc, Math.PI / 2, 0, rc, rc, 12);
  seg([D / 2, H - rc], [D / 2, 0], 20);
  seg([D / 2, 0], [a, 0], 6);
  seg([a, 0], [a, cy], 16);
  arc(0, cy, 0, Math.PI, a, Math.max(arch, 0.01), 28);
  seg([-a, cy], [-a, 0], 16);
  seg([-a, 0], [-D / 2, 0], 6);
  return resample(pts);
}

/** Side-printed piece: the bench outline repeated along its length, with a wave. */
export function profile(P, lh) {
  const layers = Math.max(2, Math.ceil(P.L / lh));
  const loops = [];
  for (let k = 0; k <= layers; k++) {
    const t = k / layers;
    const w = Math.sin(2 * Math.PI * P.waveN * t);
    const end = Math.sin(Math.PI * t);
    const o = outline(P.D + P.wave * w, P.H, P.seat, P.leg, P.corner, P.arch * (0.6 + 0.4 * end));
    loops.push(o.map((p, i) => [p[0], p[1], Math.min(P.L, (k + i / N) * lh)]));
  }
  return loops;
}

// Default generator for each kind. A model's own `gen` takes priority.
export const GEN = { shell, profile };

/**
 * Build the current model and measure it.
 * @param {object} S app state (see state.js)
 * @returns {{loops, len, over, mn, mx, mass, secs, kind}}
 */
export function build(S) {
  const T = TYPES[S.type], P = S.shape[S.type], lh = S.print.lh;
  const loops = (T.gen || GEN[T.kind])(P, lh);
  let len = 0, prev = null, over = 0;
  const mn = [1e9, 1e9, 1e9], mx = [-1e9, -1e9, -1e9];
  loops.forEach((L, k) => L.forEach((p, i) => {
    if (prev) len += Math.hypot(p[0] - prev[0], p[1] - prev[1], p[2] - prev[2]);
    prev = p;
    for (let a = 0; a < 3; a++) { mn[a] = Math.min(mn[a], p[a]); mx[a] = Math.max(mx[a], p[a]); }
    if (k > 0) {
      const q = loops[k - 1][i];
      const d = p[3] !== undefined ? Math.abs(p[3] - q[3]) : Math.hypot(p[0] - q[0], p[1] - q[1]);
      over = Math.max(over, (Math.atan2(d, lh) * 180) / Math.PI);
    }
  }));
  const vol = (len * S.print.bead * lh) / 1000;     // cm³
  const mass = (vol * MATS[S.mat][1]) / 1000;       // kg
  const secs = len / S.print.speed;
  return { loops, len, over, mn, mx, mass, secs, kind: T.kind };
}

/** Pass/fail checks shown on the print-job card. */
export function checks(G, S) {
  const R = S.robot, sz = [G.mx[0] - G.mn[0], G.mx[1] - G.mn[1], G.mx[2] - G.mn[2]];
  return [
    { ok: sz[0] <= R.bx && sz[1] <= R.by, id: 'bed', sz },
    { ok: sz[2] <= R.bz, id: 'height', sz },
    { ok: G.over <= 45, id: 'overhang' },
    { ok: S.print.lh <= 0.7 * S.print.bead, id: 'layer' },
  ];
}
