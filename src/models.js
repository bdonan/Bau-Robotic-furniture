// models.js — every furniture model, print setting, material and robot setting.
//
// Slider rows follow one pattern:
//   ['key', 'Label', min, max, default, step, 'unit', ['Left end', 'Right end']]
// The generator reads the current value as P.key (e.g. P.H for height).
// The optional end labels suit values with no everyday unit: the slider then names its two ends
// and shows how far along it is as a percentage, instead of the raw number.
//
// A model has:
//   name  button text
//   kind  'shell'   = printed upright (vase mode)
//         'profile' = a 2D outline repeated along a length, printed on its side
//   p     its sliders
//   cap   (optional) mm of solid flat closing layers:
//         - upright ('shell'): printed first on the bed as flat layers, piece flipped over after
//           printing so the solid side is the seat or tabletop. Leave out for open pieces.
//         - side-printed ('profile'): solid flat end caps printed at both ends of the piece.
//   groups (optional) sections of the shape step: [['Name', [keys], open?], ...], each key once.
//         Unlisted models show one plain list. Closed groups fold away (texture, fine detail).
//   needs  (optional) { child: 'parent' }: the child slider does nothing while the parent is 0,
//         so it is greyed out until then (e.g. rib depth needs ribs).
//   gen   (optional) a custom generator function from geometry.js; without it the
//         kind's default generator is used and the model must keep that generator's keys:
//           shell:   H Rb Rt waist sq lobes lobeD twist wave waveN
//           profile: L H D seat leg corner arch wave waveN

import { facetShell } from './generators/facet-shell.js';
import { cTable } from './generators/c-table.js';

export const TYPES = {
  stool: {
    name: 'Stool', kind: 'shell', cap: 12, p: [
      ['H', 'Height', 300, 600, 450, 5, 'mm'],
      ['Rb', 'Base radius', 120, 300, 190, 1, 'mm'],
      ['Rt', 'Top radius', 120, 300, 165, 1, 'mm'],
      ['waist', 'Waist (pinch or bulge)', -90, 60, -40, 1, 'mm'],
      ['sq', 'Round to square', 2, 8, 2.6, 0.1, '', ['Round', 'Square']],
      ['lobes', 'Ribs', 0, 24, 12, 1, ''],
      ['lobeD', 'Rib depth', 0, 30, 9, 1, 'mm'],
      ['twist', 'Twist', -180, 180, 60, 1, '°'],
      ['wave', 'Ripple', 0, 20, 0, 1, 'mm'],
      ['waveN', 'Ripple count', 1, 12, 4, 1, ''],
    ],
    groups: [['Size', ['H', 'Rb', 'Rt'], true], ['Form', ['waist', 'sq'], true], ['Texture', ['lobes', 'lobeD', 'twist', 'wave', 'waveN']]],
    needs: { lobeD: 'lobes', waveN: 'wave' },
  },
  table: {
    name: 'Side table', kind: 'shell', cap: 12, p: [
      ['H', 'Height', 400, 650, 520, 5, 'mm'],
      ['Rb', 'Base radius', 120, 300, 150, 1, 'mm'],
      ['Rt', 'Top radius', 150, 320, 255, 1, 'mm'],
      ['waist', 'Waist (pinch or bulge)', -90, 60, -55, 1, 'mm'],
      ['sq', 'Round to square', 2, 8, 2, 0.1, '', ['Round', 'Square']],
      ['lobes', 'Ribs', 0, 24, 0, 1, ''],
      ['lobeD', 'Rib depth', 0, 30, 0, 1, 'mm'],
      ['twist', 'Twist', -180, 180, 0, 1, '°'],
      ['wave', 'Ripple', 0, 20, 5, 1, 'mm'],
      ['waveN', 'Ripple count', 1, 12, 6, 1, ''],
    ],
    groups: [['Size', ['H', 'Rb', 'Rt'], true], ['Form', ['waist', 'sq'], true], ['Texture', ['lobes', 'lobeD', 'twist', 'wave', 'waveN']]],
    needs: { lobeD: 'lobes', waveN: 'wave' },
  },
  // Example of a custom upright generator (src/generators/facet-shell.js)
  lamp: {
    name: 'Lamp shade', kind: 'shell', gen: facetShell, p: [
      ['H', 'Height', 150, 500, 300, 5, 'mm'],
      ['R', 'Radius', 80, 250, 140, 1, 'mm'],
      ['sides', 'Sides', 3, 12, 6, 1, ''],
      ['twist', 'Twist', -180, 180, 90, 1, '°'],
      ['flare', 'Flare', -60, 60, 25, 1, 'mm'],
    ],
  },
  bench: {
    name: 'Bench', kind: 'profile', cap: 8, p: [
      ['L', 'Length', 600, 1800, 1200, 10, 'mm'],
      ['H', 'Seat height', 350, 500, 440, 5, 'mm'],
      ['D', 'Depth', 300, 500, 380, 5, 'mm'],
      ['seat', 'Seat thickness', 40, 150, 80, 5, 'mm'],
      ['leg', 'Leg width', 40, 150, 70, 5, 'mm'],
      ['corner', 'Corner radius', 0, 120, 45, 1, 'mm'],
      ['arch', 'Arch rise', 0, 200, 110, 5, 'mm'],
      ['wave', 'Wave', 0, 60, 22, 1, 'mm'],
      ['waveN', 'Waves', 0, 6, 2, 0.5, ''],
    ],
    groups: [['Size', ['L', 'H', 'D'], true], ['Form', ['seat', 'leg', 'corner', 'arch'], true], ['Texture', ['wave', 'waveN']]],
    needs: { waveN: 'wave' },
  },
};

// Example of a custom side-printed generator (src/generators/c-table.js)
TYPES.ctable = {
  name: 'C table', kind: 'profile', gen: cTable, cap: 8, p: [
    ['L', 'Length', 300, 900, 500, 10, 'mm'],
    ['W', 'Width', 300, 600, 450, 5, 'mm'],
    ['H', 'Height', 400, 650, 550, 5, 'mm'],
    ['T', 'Thickness', 30, 100, 50, 5, 'mm'],
  ],
};

export const PRINT = [
  ['lh', 'Layer height', 2, 10, 4, 0.5, 'mm'],
  ['bead', 'Bead width', 4, 20, 10, 0.5, 'mm'],
  ['speed', 'Print speed', 10, 200, 60, 5, 'mm/s'],
];

// [plastic (studio name), density g/cm³, colour in the 3D view, example price per kg in PRICING.currency,
//  finish name the client sees, one line on how it looks and where it suits]
// The colour comes with the plastic. The suitability notes are general rules of thumb: check them with your supplier.
export const MATS = [
  ['PETG', 1.27, '#e8622a', 14, 'Terracotta', 'Glossy and tough. Fine indoors or on a covered terrace.'],
  ['PLA', 1.24, '#f2efe8', 12, 'Chalk white', 'Smooth, soft sheen. For indoors, away from strong heat.'],
  ['ABS', 1.04, '#3a3d42', 13, 'Graphite', 'Satin and hard-wearing. For indoors.'],
  ['Recycled PP', 0.90, '#6d8f86', 9, 'Sage', 'Matte and slightly flexible, made from recycled plastic.'],
];

// Price estimate: setup + material (kg × the material's price per kg) + robot time (hours × robotPerHour),
// rounded up to `roundTo`. EXAMPLE RATES ONLY: replace them with the studio's real prices.
export const PRICING = {
  currency: 'USD',
  setup: 60,          // per job: preparing the cell, purging, first-layer check
  robotPerHour: 45,   // printing time on the arm
  roundTo: 5,
};

// [key, label, default] — example values, not a specific shop's cell.
export const ROBOT = [
  ['bx', 'Bed X (mm)', 1500],
  ['by', 'Bed Y (mm)', 1500],
  ['bz', 'Max Z (mm)', 1500],
  ['tool', 'Tool no.', 1],
  ['base', 'Base no.', 1],
  ['out', 'Extruder output', 1],
  ['A', 'A (°)', 0],
  ['B', 'B (°)', 90],
  ['C', 'C (°)', 0],
  ['appr', 'Approach (mm)', 50],
];

export const defaults = (type) => Object.fromEntries(TYPES[type].p.map((q) => [q[0], q[4]]));
