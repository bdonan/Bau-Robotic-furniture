# Adding a new model

A model is one entry in `TYPES` (`src/models.js`):

```js
key: { name: 'Button text', kind: 'shell' | 'profile', p: [ ...sliders ], gen: optionalFunction }
```

- `kind: 'shell'` — printed upright, vase mode.
- `kind: 'profile'` — a 2D outline repeated along a length, printed on its side.
- Slider row: `['key', 'Label', min, max, default, step, 'unit']`. Your generator reads `P.key`.

Everything else (controls, saved settings, checks, 3D view, KRL, CSV, tests) picks the model up automatically.

## Level 1 — a preset (no new maths)

Copy the stool entry, rename the key and `name`, change defaults:

```js
planter: { name: 'Planter', kind: 'shell', p: [
  ['H','Height',200,700,380,5,'mm'],
  ['Rb','Base radius',100,300,140,1,'mm'],
  ['Rt','Top radius',120,350,210,1,'mm'],
  ['waist','Waist',-90,60,20,1,'mm'],
  ['sq','Squareness',2,8,4,.1,''],
  ['lobes','Ribs',0,24,8,1,''],
  ['lobeD','Rib depth',0,30,6,1,'mm'],
  ['twist','Twist',-180,180,30,1,'°'],
  ['wave','Ripple',0,20,0,1,'mm'],
  ['waveN','Ripple count',1,12,3,1,''] ] },
```

A preset without `gen` must keep all keys its kind's default generator reads:
`shell` → `H Rb Rt waist sq lobes lobeD twist wave waveN`; `profile` → `L H D seat leg corner arch wave waveN`.

## Level 2 — an upright shape with its own maths

See `src/generators/facet-shell.js` (the Lamp shade). Every upright generator has the same skeleton; only the line computing `r` changes:

```js
import { N } from '../shape-utils.js';

export function myShape(P, lh) {
  const layers = Math.max(2, Math.ceil(P.H / lh)), loops = [];
  for (let k = 0; k <= layers; k++) {
    const L = [];
    for (let i = 0; i < N; i++) {
      const th = 2 * Math.PI * i / N;               // angle around (0..2π)
      const z = Math.min(P.H, (k + i / N) * lh);    // spiral height
      const t = z / P.H;                            // 0 at floor, 1 at top
      const r = /* your radius formula using th, t and P.* */ 150;
      L.push([r * Math.cos(th), r * Math.sin(th), z, r]);
    }
    loops.push(L);
  }
  return loops;
}
```

Then in `models.js`: `import { myShape } from './generators/my-shape.js';` and add `gen: myShape` to the entry.

Ideas for `r`: `150 + 20*Math.sin(5*th)` (5 smooth lobes) · `150 + 40*t` (cone) · `150 + 15*Math.sin(8*th + 6*Math.PI*t)` (spiralling ribs) · `150*(1 + 0.3*Math.sin(Math.PI*t))` (barrel).

## Level 3 — a side-printed shape

See `src/generators/c-table.js` (the C table). Describe the outline as corner points going around **once**, never crossing, starting from the **same corner** every layer; densify the edges; call `resample()` to get exactly N points; then stack the outline along the length.

A shape with a hole through it (an O) needs two loops, which a single continuous spiral can't print.

## Checklist for a new model

1. Sketch it; decide upright or on its side.
2. Pick 3–6 measurements a buyer would change: those are the sliders.
3. Copy the closest example and rename.
4. Change the maths one line at a time; keep `npm run dev` open and watch the browser console (Cmd+Option+J).
5. `npm test` — every model is tested automatically. If "defaults pass every print check" fails, adjust defaults until the overhang stays at or under 45°.
6. Commit.
