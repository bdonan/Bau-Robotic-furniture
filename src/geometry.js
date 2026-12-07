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
  const loops = new Array(layers + 1);
  const tw = (P.twist * Math.PI) / 180;
  const invSq = 1 / P.sq;
  const ths = new Float64Array(N), cosT = new Float64Array(N), sinT = new Float64Array(N), seArr = new Float64Array(N);
  for (let i = 0; i < N; i++) {
    const th = (2 * Math.PI * i) / N;
    const c = Math.cos(th), s = Math.sin(th);
    ths[i] = th; cosT[i] = c; sinT[i] = s;
    seArr[i] = 1 / Math.pow(Math.abs(c) ** P.sq + Math.abs(s) ** P.sq, invSq); // superellipse
  }
  const hasLobes = P.lobeD !== 0 && P.lobes !== 0;
  const hasWave = P.wave !== 0 && P.waveN !== 0;
  for (let k = 0; k <= layers; k++) {
    const L = new Array(N);
    for (let i = 0; i < N; i++) {
      const zz = Math.min(P.H, (k + i / N) * lh);     // spiral height
      const t = zz / P.H;                             // 0 at the floor, 1 at the top
      const base = P.Rb + (P.Rt - P.Rb) * t + P.waist * Math.sin(Math.PI * t);
      let r = base * seArr[i];
      if (hasLobes) r += P.lobeD * Math.cos(P.lobes * (ths[i] + tw * t));
      if (hasWave) r += P.wave * Math.sin(2 * Math.PI * P.waveN * t);
      if (r < 10) r = 10;                             // never turn inside out across the axis
      L[i] = [r * cosT[i], r * sinT[i], zz, r];
    }
    loops[k] = L;
  }
  return loops;
}

/** Bench side outline: an arch-shaped bridge, one closed loop, always starting at the bottom-left corner. */
export function outline(D, H, seat, leg, rc, arch) {
  const pts = [];
  const seg = (a, b, n) => { for (let j = 0; j < n; j++) pts.push([a[0] + (b[0] - a[0]) * j / n, a[1] + (b[1] - a[1]) * j / n]); };
  const arc = (cx, cy, a, b, r0, r1, n) => { for (let j = 0; j < n; j++) { const f = a + (b - a) * j / n; pts.push([cx + r0 * Math.cos(f), cy + r1 * Math.sin(f)]); } };
  rc = Math.max(0, Math.min(rc, D / 2 - 1, H / 2));
  arch = Math.max(0, Math.min(arch, H - seat - 20));
  const a = Math.max(5, D / 2 - leg), cy = H - seat - arch;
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
 * @returns {{loops, cap, capped, len, over, mn, mx, mass, secs, kind}}
 */
export function build(S) {
  const T = TYPES[S.type], P = S.shape[S.type], lh = S.print.lh;
  let loops = (T.gen || GEN[T.kind])(P, lh), cap = [], topCap = [];
  if (T.cap) {
    if (T.kind === 'profile') ({ loops, cap, topCap } = cappedProfile(loops, T.cap, lh, S.print.bead));
    else ({ loops, cap } = capped(loops, T.cap, lh, S.print.bead));
  }
  let len = 0, px = 0, py = 0, pz = 0, hasPrev = false, maxD = 0;
  let mn0 = 1e9, mn1 = 1e9, mn2 = 1e9, mx0 = -1e9, mx1 = -1e9, mx2 = -1e9;
  const visitArr = (arr) => {
    for (let i = 0; i < arr.length; i++) {
      const p = arr[i], x = p[0], y = p[1], z = p[2];
      if (hasPrev) { const dx = x - px, dy = y - py, dz = z - pz; len += Math.sqrt(dx * dx + dy * dy + dz * dz); }
      px = x; py = y; pz = z; hasPrev = true;
      if (x < mn0) mn0 = x; if (x > mx0) mx0 = x;
      if (y < mn1) mn1 = y; if (y > mx1) mx1 = y;
      if (z < mn2) mn2 = z; if (z > mx2) mx2 = z;
    }
  };
  visitArr(cap);
  for (let k = 0; k < loops.length; k++) {
    const L = loops[k], prevL = k > 0 ? loops[k - 1] : null;
    for (let i = 0; i < L.length; i++) {
      const p = L[i], x = p[0], y = p[1], z = p[2];
      if (hasPrev) { const dx = x - px, dy = y - py, dz = z - pz; len += Math.sqrt(dx * dx + dy * dy + dz * dz); }
      px = x; py = y; pz = z; hasPrev = true;
      if (x < mn0) mn0 = x; if (x > mx0) mx0 = x;
      if (y < mn1) mn1 = y; if (y > mx1) mx1 = y;
      if (z < mn2) mn2 = z; if (z > mx2) mx2 = z;
      if (prevL) {
        const q = prevL[i];
        let d;
        if (p[3] !== undefined) d = Math.abs(p[3] - q[3]);
        else { const dx = x - q[0], dy = y - q[1]; d = Math.sqrt(dx * dx + dy * dy); }
        if (d > maxD) maxD = d;
      }
    }
  }
  visitArr(topCap);
  const over = (Math.atan2(maxD, lh) * 180) / Math.PI;
  const mn = [mn0, mn1, mn2], mx = [mx0, mx1, mx2];
  const vol = (len * S.print.bead * lh) / 1000;     // cm³
  const mass = (vol * MATS[S.mat][1]) / 1000;       // kg
  const secs = len / S.print.speed;
  return { loops, cap, topCap, capped: cap.length > 0, closedEnds: topCap.length > 0, len, over, mn, mx, mass, secs, kind: T.kind };
}

/**
 * Solid top for upright pieces people sit on or put things on (stool, side table).
 * The piece is printed upside down: first `capT` mm of flat layers that fill the outline
 * (a spiral from the rim to the centre and back, alternating, so the path never breaks),
 * then the wall spirals up from the rim as usual. Flipped over, the solid layers are the seat.
 * Returns the wall `loops` (still N points per layer, z rising) and the `cap` points, printed first.
 */
export function capped(up, capT, lh, bead) {
  let top = 0;
  const lastUp = up[up.length - 1];
  for (let i = 0; i < lastUp.length; i++) if (lastUp[i][2] > top) top = lastUp[i][2];
  // upside down: reverse layers and points so z still only rises
  const inv = new Array(up.length);
  for (let k = 0; k < up.length; k++) {
    const src = up[up.length - 1 - k], dst = new Array(src.length);
    for (let i = 0; i < src.length; i++) {
      const p = src[src.length - 1 - i];
      dst[i] = p.length > 3 ? [p[0], p[1], top - p[2], p[3]] : [p[0], p[1], top - p[2]];
    }
    inv[k] = dst;
  }
  const n = Math.min(inv.length - 3, Math.max(1, Math.ceil(capT / lh)));
  const minWallZ = (n - 1) * lh - 1e-6;
  let firstWall = inv.findIndex((L) => L[0][2] >= minWallZ);
  if (firstWall < 1) firstWall = Math.min(n, inv.length - 3);
  firstWall = Math.min(firstWall, inv.length - 3);
  const loops = inv.slice(firstWall);
  const z0 = loops[0][0][2];
  const cap = [], step = 2, per = Math.ceil(N / step);
  for (let j = 0; j < n; j++) {
    const ringIdx = n === 1 ? firstWall : Math.round((j / (n - 1)) * firstWall);
    const ring = inv[ringIdx], z = Math.min(j * lh, z0);
    let R = 0;
    for (let i = 0; i < ring.length; i++) {
      const r = Math.hypot(ring[i][0], ring[i][1]);
      if (r > R) R = r;
    }
    const turns = Math.max(1, Math.ceil(R / bead));
    const totalSteps = turns * per;
    const layer = new Array(totalSteps + 1);
    for (let u = 0; u <= totalSteps; u++) {
      const s = 1 - u / totalSteps, p = ring[(u * step) % N];
      layer[u] = [p[0] * s, p[1] * s, z];
    }
    // the last layer runs outward so it ends on the rim, where the wall starts
    if ((n - 1 - j) % 2 === 0) {
      for (let u = totalSteps; u >= 0; u--) cap.push(layer[u]);
    } else {
      for (let u = 0; u <= totalSteps; u++) cap.push(layer[u]);
    }
  }
  return { loops, cap };
}

/** Intersect a scanline at coordinate `v` along `axis` (0 = vertical x=v, 1 = horizontal y=v) with closed polygon `ring`. */
function scanIntersections(ring, axis, v) {
  const other = 1 - axis, hits = [], n = ring.length;
  for (let i = 0; i < n; i++) {
    const a = ring[i], b = ring[(i + 1) % n];
    const va = a[axis], vb = b[axis];
    if ((va <= v && vb > v) || (vb <= v && va > v)) {
      hits.push(a[other] + ((v - va) / (vb - va)) * (b[other] - a[other]));
    }
  }
  hits.sort((x, y) => x - y);
  return hits;
}

/** Pick scan axis (0 = vertical, 1 = horizontal) that avoids splitting across empty openings (e.g. arch or C gap). */
function bestScanAxis(ring) {
  let mn0 = Infinity, mx0 = -Infinity, mn1 = Infinity, mx1 = -Infinity;
  for (let i = 0; i < ring.length; i++) {
    const x = ring[i][0], y = ring[i][1];
    if (x < mn0) mn0 = x; if (x > mx0) mx0 = x;
    if (y < mn1) mn1 = y; if (y > mx1) mx1 = y;
  }
  let split0 = 0, split1 = 0;
  for (let s = 1; s <= 9; s++) {
    if (scanIntersections(ring, 0, mn0 + ((mx0 - mn0) * s) / 10).length > 2) split0++;
    if (scanIntersections(ring, 1, mn1 + ((mx1 - mn1) * s) / 10).length > 2) split1++;
  }
  return split0 <= split1 ? 0 : 1;
}

/** One continuous flat raster layer filling a 2D profile (perimeter + serpentine fill at height `z`). */
function profileFillLayer(ring, z, bead, axis, reverse, step = 2) {
  let mn = Infinity, mx = -Infinity;
  for (let i = 0; i < ring.length; i++) {
    const v = ring[i][axis];
    if (v < mn) mn = v; if (v > mx) mx = v;
  }
  const pad = Math.min((mx - mn) * 0.25, bead * 0.45);
  const lo = mn + pad, hi = mx - pad;
  const count = Math.max(1, Math.round((hi - lo) / bead));
  const fill = [];
  let flip = false;
  for (let s = 0; s <= count; s++) {
    const f = reverse ? 1 - s / count : s / count;
    const v = lo + (hi - lo) * f;
    const hits = scanIntersections(ring, axis, v);
    for (let h = 0; h + 1 < hits.length; h += 2) {
      const a = hits[h], b = hits[h + 1];
      const p0 = axis === 0 ? [v, a, z] : [a, v, z];
      const p1 = axis === 0 ? [v, b, z] : [b, v, z];
      if (flip) { fill.push(p1, p0); } else { fill.push(p0, p1); }
      flip = !flip;
    }
  }
  // Trace the outer perimeter so the flat end bonds cleanly around the full profile rim
  const rim = [];
  for (let i = 0; i < ring.length; i += step) rim.push([ring[i][0], ring[i][1], z]);
  rim.push([ring[0][0], ring[0][1], z]);
  return reverse ? [...fill, ...rim] : [...rim, ...fill];
}

/**
 * Solid flat end caps for side-printed pieces (Bench, C table):
 * prints `capT` mm of flat layers on the bed (first end), spirals straight up the body with
 * crisp untapered walls, then finishes with `capT` mm of flat closing layers at the top end.
 */
export function cappedProfile(up, capT, lh, bead) {
  const top = up[up.length - 1].reduce((m, p) => Math.max(m, p[2]), 0);
  const n = Math.min(Math.floor((up.length - 4) / 2), Math.max(1, Math.ceil(capT / lh)));
  const startIdx = Math.min(n, up.length - 4);
  const endIdx = Math.max(startIdx + 2, up.length - 1 - n);
  const loops = up.slice(startIdx, endIdx + 1);
  const zStart = loops[0][0][2];
  const lastLoop = loops[loops.length - 1];
  const zEnd = lastLoop[lastLoop.length - 1][2];

  const axis0 = bestScanAxis(loops[0]);
  const axis1 = bestScanAxis(lastLoop);

  const cap = [];
  for (let j = 0; j < n; j++) {
    const ring = j === n - 1 ? loops[0] : up[Math.min(startIdx, j)];
    const z = Math.min(j * lh, zStart);
    // Final bottom-cap layer ends on the rim at ring[0], right where loops[0][0] starts
    const rev = (n - 1 - j) % 2 === 0;
    cap.push(...profileFillLayer(ring, z, bead, axis0, rev));
  }

  const topCap = [];
  for (let j = 0; j < n; j++) {
    const ring = j === 0 ? lastLoop : up[Math.min(up.length - 1, endIdx + j + 1)];
    const z = j === n - 1 ? top : Math.max(zEnd, Math.min(top, top - (n - 1 - j) * lh));
    // First top-cap layer starts on the rim at ring[0], right where the wall finishes
    const rev = j % 2 === 1;
    topCap.push(...profileFillLayer(ring, z, bead, axis1, rev));
  }

  return { loops, cap, topCap };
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
