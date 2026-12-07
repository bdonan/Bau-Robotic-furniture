// Run with: npm test   (Node 18+, no installs needed)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { TYPES, defaults } from '../src/models.js';
import { build, checks, N } from '../src/geometry.js';
import { krl, krlPreview, csv } from '../src/krl.js';
import { estimate } from '../src/pricing.js';
import { elevation } from '../src/elevation.js';
import { outline } from '../src/geometry.js';
import { triangulate2D } from '../src/shape-utils.js';
import { clampRobot } from '../src/state.js';

const state = (type) => ({
  type,
  shape: Object.fromEntries(Object.keys(TYPES).map((t) => [t, defaults(t)])),
  print: { lh: 4, bead: 10, speed: 60 },
  mat: 0,
  robot: { bx: 1500, by: 1500, bz: 1500, tool: 1, base: 1, out: 1, A: 0, B: 90, C: 0, appr: 50 },
});

for (const type of Object.keys(TYPES)) {
  test(`${type}: every layer has N points and all numbers are finite`, () => {
    const G = build(state(type));
    assert.ok(G.loops.length > 2);
    for (const L of G.loops) {
      assert.equal(L.length, N);
      for (const p of L) for (const v of p.slice(0, 3)) assert.ok(Number.isFinite(v), `bad value ${v}`);
    }
  });

  test(`${type}: z only ever rises (one continuous spiral)`, () => {
    const G = build(state(type));
    let last = -Infinity;
    for (const p of [...G.cap, ...G.loops.flat(), ...(G.topCap || [])]) { assert.ok(p[2] >= last - 1e-9); last = p[2]; }
  });

  test(`${type}: solid top only where the model asks for one`, () => {
    const G = build(state(type));
    assert.equal(G.capped, !!TYPES[type].cap);
    if (G.capped) {
      const end = G.cap[G.cap.length - 1], start = G.loops[0][0];
      assert.ok(Math.hypot(end[0] - start[0], end[1] - start[1]) < 30, 'top must end on the rim where the wall starts');
      assert.ok(G.cap.every((p) => p[2] < TYPES[type].cap + 1e-9));
    }
  });

  test(`${type}: defaults pass every print check`, () => {
    const S = state(type), G = build(S);
    for (const c of checks(G, S)) assert.ok(c.ok, `check failed: ${c.id}`);
  });

  test(`${type}: sliders at min and max still build`, () => {
    for (const end of [2, 3]) {
      const S = state(type);
      for (const q of TYPES[type].p) S.shape[type][q[0]] = q[end];
      const G = build(S);
      assert.ok(Number.isFinite(G.len) && G.len > 0);
    }
  });

  test(`${type}: KRL program is well formed`, () => {
    const S = state(type), G = build(S), L = krl(G, S);
    assert.match(L[1], /^DEF [A-Z0-9_]{1,24}\( \)$/);
    assert.equal(L[L.length - 1], 'END');
    assert.ok(L.includes('$OUT[1]=TRUE ; extruder on'));
    const firstLin = L.find((l) => l.endsWith('C_DIS'));
    const z = +firstLin.match(/Z (-?[\d.]+)/)[1];
    assert.ok(z >= S.print.lh - 1e-9, 'nozzle must start one layer above the bed');
  });
}

test('CSV has a header and one row per point', () => {
  const S = state('stool'), G = build(S), rows = csv(G, S).split('\n');
  assert.equal(rows[0], 'x,y,z');
  assert.equal(rows.length - 1, G.cap.length + G.loops.length * N);
});

for (const type of Object.keys(TYPES)) {
  test(`${type}: price estimate is a positive, rounded total`, () => {
    const S = state(type), G = build(S), E = estimate(G, S);
    assert.ok(Number.isFinite(E.total) && E.total > 0);
    assert.ok(E.total >= E.setup + E.material + E.robot - 1e-9);
    assert.equal(E.total % 5, 0);
  });

  test(`${type}: 2D drawing has an outline and no NaN`, () => {
    const G = build(state(type)), e = elevation(G.loops, G.kind);
    assert.ok(e.outline.length > 10);
    assert.ok(!/NaN/.test(e.viewBox + e.outline + e.layers));
  });
}

for (const [type, T] of Object.entries(TYPES)) {
  test(`${type}: slider groups list every slider once, and dependencies name real sliders`, () => {
    const keys = T.p.map((q) => q[0]);
    if (T.groups) {
      const listed = T.groups.flatMap((g) => g[1]);
      assert.deepEqual([...listed].sort(), [...keys].sort());
    }
    for (const [child, parent] of Object.entries(T.needs || {})) {
      assert.ok(keys.includes(child) && keys.includes(parent), `${child} needs ${parent}`);
      const q = T.p.find((r) => r[0] === parent);
      assert.ok(q[2] <= 0, `${parent} can reach 0`);
    }
  });
}

test('order request email carries the design, delivery (with apt/state) and link, safely encoded', async () => {
  const { orderEmail, orderEmailBody, ORDER } = await import('../src/checkout.js');
  const order = {
    design: 'RF-ABC123', link: 'http://x/#d=abc', piece: 'Stool', size: '380 × 380 × 450 mm', material: 'Terracotta (PETG)',
    estimateText: '$205', delivery: { name: 'A & B', email: 'a@example.test', street: '1 Test St', apt: 'Suite 4B', city: 'Testville', state: 'FL', zip: '32801', country: 'United States' },
  };
  const url = orderEmail(order);
  assert.ok(url.startsWith(`mailto:${ORDER.email}?subject=`));
  const body = decodeURIComponent(url.split('&body=')[1]);
  assert.equal(body, orderEmailBody(order));
  for (const s of ['RF-ABC123', 'Terracotta (PETG)', 'A & B', '1 Test St', 'Suite 4B', 'Testville, FL 32801', 'http://x/#d=abc', '$205']) assert.ok(body.includes(s), s);
  assert.ok(!url.split('?')[1].includes('&B'), 'ampersands in values are encoded');
});

test('US units: feet and inches to the eighth, spoken lengths, pounds, quarter-inch sliders inside the mm range', async () => {
  const u = await import('../src/units.js');
  if (u.UNITS !== 'us') return;
  assert.equal(u.inches(450), '17¾');
  assert.equal(u.inches(25.4), '1');
  assert.equal(u.inches(12.7), '½');
  assert.equal(u.inches(-38.1), '−1½');
  assert.equal(u.len(1500), '4′ 11″');
  assert.equal(u.len(450), '1′ 5¾″');
  assert.equal(u.len(1219.2), '4′');
  assert.equal(u.len(280), '11″');
  assert.equal(u.len(-38.1), '−1½″');
  assert.equal(u.lenSpoken(450), '1 foot 5 and 3/4 inches');
  assert.equal(u.lenSpoken(12.7), '1/2 inches');
  assert.equal(u.weight(1), '2.2 lb');
  const sc = u.sliderScale(300, 600, 5);
  assert.ok(sc.min * sc.f >= 300 && sc.max * sc.f <= 600 && sc.step === 0.25);
});

for (const type of ['bench', 'ctable']) {
  test(`${type}: flat closed ends keep full untapered profile and triangulate accurately`, () => {
    const G = build(state(type));
    assert.ok(G.closedEnds && G.cap.length > 0 && G.topCap.length > 0);
    const area = (P) => Math.abs(P.reduce((a, p, i) => { const q = P[(i + 1) % P.length]; return a + p[0] * q[1] - q[0] * p[1]; }, 0)) / 2;
    const midArea = area(G.loops[Math.floor(G.loops.length / 2)]);
    for (const L of [G.loops[0], G.loops[G.loops.length - 1]]) {
      const polyArea = area(L);
      assert.ok(polyArea > 0.7 * midArea, 'end layer keeps the full untapered profile');
      const tris = triangulate2D(L);
      assert.ok(tris.length >= 18);
      let triArea = 0;
      for (let t = 0; t < tris.length; t += 3) {
        const a = L[tris[t]], b = L[tris[t + 1]], c = L[tris[t + 2]];
        triArea += Math.abs((b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])) / 2;
      }
      assert.ok(Math.abs(triArea - polyArea) / polyArea < 1e-4, `triangulated area ${triArea} != polygon area ${polyArea}`);
    }
    if (type === 'ctable') assert.ok(G.over < 1e-6, 'C table has zero overhang with flat closed ends');
  });
}

test('shell: radius stays positive even at extreme pinch + ribs + ripple', () => {
  const S = state('stool');
  Object.assign(S.shape.stool, { H: 600, Rb: 120, Rt: 120, waist: -90, lobes: 12, lobeD: 30, wave: 20 });
  const G = build(S);
  for (const L of G.loops) for (const p of L) assert.ok(p[3] >= 10, `expected positive radius, got ${p[3]}`);
});

test('bench outline: legs never cross even when depth minus wave is smaller than 2 * leg', () => {
  const pts = outline(240, 440, 80, 150, 45, 110);
  assert.equal(pts.length, N);
  // signed area of a non-self-intersecting outline stays positive and substantial
  const area = Math.abs(pts.reduce((a, p, i) => { const q = pts[(i + 1) % pts.length]; return a + p[0] * q[1] - q[0] * p[1]; }, 0)) / 2;
  assert.ok(area > 10000);
});

test('krl: asymmetric lamp shade stays centered inside the bed, preview matches total, no duplicate start move', () => {
  const S = state('lamp');
  S.shape.lamp.sides = 3;
  S.shape.lamp.R = 250;
  S.shape.lamp.flare = 60;
  S.robot.bx = 700;
  S.robot.by = 700;
  const G = build(S), L = krl(G, S), prev = krlPreview(G, S, 40);
  assert.equal(prev.total, L.length);
  assert.deepEqual(prev.lines, L.slice(0, 40));
  const coords = L.filter((l) => l.startsWith('LIN {')).map((l) => {
    const m = l.match(/X (-?[\d.]+),Y (-?[\d.]+)/);
    return [+m[1], +m[2]];
  });
  for (const [x, y] of coords) {
    assert.ok(x >= -1e-2 && x <= S.robot.bx + 1e-2, `X ${x} outside bed`);
    assert.ok(y >= -1e-2 && y <= S.robot.by + 1e-2, `Y ${y} outside bed`);
  }
  const onIdx = L.indexOf('$OUT[1]=TRUE ; extruder on');
  assert.notEqual(L[onIdx - 1] + ' C_DIS', L[onIdx + 1], 'should not repeat identical start point');
});

test('krlPreview: matches krl() exact count and prefix for every model', () => {
  for (const type of Object.keys(TYPES)) {
    const S = state(type), G = build(S), full = krl(G, S), prev = krlPreview(G, S, 40);
    assert.equal(prev.total, full.length, `${type} line count mismatch`);
    assert.deepEqual(prev.lines, full.slice(0, 40), `${type} prefix mismatch`);
  }
});

test('capped elevation: renders cleanly with capped=true', () => {
  for (const type of ['stool', 'table']) {
    const G = build(state(type)), e = elevation(G.loops, G.kind, 24, G.capped);
    assert.ok(e.outline.length > 10 && e.layers.length > 10);
    assert.ok(!/NaN/.test(e.viewBox + e.outline + e.layers));
  }
});

test('clampRobot: enforces valid KRL indices and positive bed dimensions', () => {
  assert.equal(clampRobot('tool', 0, 1), 1);
  assert.equal(clampRobot('tool', 3.7, 1), 4);
  assert.equal(clampRobot('base', -5, 1), 1);
  assert.equal(clampRobot('out', 0, 1), 1);
  assert.equal(clampRobot('bx', -100, 1500), 100);
  assert.equal(clampRobot('bx', 'bad', 1500), 1500);
});
