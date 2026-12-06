// Run with: npm test   (Node 18+, no installs needed)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { TYPES, defaults } from '../src/models.js';
import { build, checks, N } from '../src/geometry.js';
import { krl, csv } from '../src/krl.js';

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
    for (const L of G.loops) for (const p of L) { assert.ok(p[2] >= last - 1e-9); last = p[2]; }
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
    assert.equal(L.at(-1), 'END');
    assert.ok(L.includes('$OUT[1]=TRUE ; extruder on'));
    const firstLin = L.find((l) => l.endsWith('C_DIS'));
    const z = +firstLin.match(/Z (-?[\d.]+)/)[1];
    assert.ok(z >= S.print.lh - 1e-9, 'nozzle must start one layer above the bed');
  });
}

test('CSV has a header and one row per point', () => {
  const S = state('stool'), G = build(S), rows = csv(G, S).split('\n');
  assert.equal(rows[0], 'x,y,z');
  assert.equal(rows.length - 1, G.loops.length * N);
});
