// models.js — every furniture model, print setting, material and robot setting.
//
// Slider rows follow one pattern:
//   ['key', 'Label', min, max, default, step, 'unit']
// The generator reads the current value as P.key (e.g. P.H for height).
//
// A model has:
//   name  button text
//   kind  'shell'   = printed upright (vase mode)
//         'profile' = a 2D outline repeated along a length, printed on its side
//   p     its sliders
//   gen   (optional) a custom generator function from geometry.js; without it the
//         kind's default generator is used and the model must keep that generator's keys:
//           shell:   H Rb Rt waist sq lobes lobeD twist wave waveN
//           profile: L H D seat leg corner arch wave waveN

import { facetShell } from './generators/facet-shell.js';
import { cTable } from './generators/c-table.js';

export const TYPES = {
  stool: {
    name: 'Stool', kind: 'shell', p: [
      ['H', 'Height', 300, 600, 450, 5, 'mm'],
      ['Rb', 'Base radius', 120, 300, 190, 1, 'mm'],
      ['Rt', 'Top radius', 120, 300, 165, 1, 'mm'],
      ['waist', 'Waist', -90, 60, -40, 1, 'mm'],
      ['sq', 'Squareness', 2, 8, 2.6, 0.1, ''],
      ['lobes', 'Ribs', 0, 24, 12, 1, ''],
      ['lobeD', 'Rib depth', 0, 30, 9, 1, 'mm'],
      ['twist', 'Twist', -180, 180, 60, 1, '°'],
      ['wave', 'Ripple', 0, 20, 0, 1, 'mm'],
      ['waveN', 'Ripple count', 1, 12, 4, 1, ''],
    ],
  },
  table: {
    name: 'Side table', kind: 'shell', p: [
      ['H', 'Height', 400, 650, 520, 5, 'mm'],
      ['Rb', 'Base radius', 120, 300, 150, 1, 'mm'],
      ['Rt', 'Top radius', 150, 320, 255, 1, 'mm'],
      ['waist', 'Waist', -90, 60, -55, 1, 'mm'],
      ['sq', 'Squareness', 2, 8, 2, 0.1, ''],
      ['lobes', 'Ribs', 0, 24, 0, 1, ''],
      ['lobeD', 'Rib depth', 0, 30, 0, 1, 'mm'],
      ['twist', 'Twist', -180, 180, 0, 1, '°'],
      ['wave', 'Ripple', 0, 20, 5, 1, 'mm'],
      ['waveN', 'Ripple count', 1, 12, 6, 1, ''],
    ],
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
    name: 'Bench', kind: 'profile', p: [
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
  },
};

// Example of a custom side-printed generator (src/generators/c-table.js)
TYPES.ctable = {
  name: 'C table', kind: 'profile', gen: cTable, p: [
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

// [name, density g/cm³, colour in the 3D view]
export const MATS = [
  ['PETG (pellets)', 1.27, '#e8622a'],
  ['PLA', 1.24, '#f2efe8'],
  ['ABS', 1.04, '#3a3d42'],
  ['Recycled PP', 0.90, '#6d8f86'],
];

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
