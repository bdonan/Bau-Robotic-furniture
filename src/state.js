// state.js — the app state S, saving/loading it, and undo history.
import { TYPES, PRINT, MATS, ROBOT, defaults } from './models.js';

const KEY = 'rfc-state';

const ROBOT_BOUNDS = {
  bx: [100, 10000], by: [100, 10000], bz: [100, 10000],
  tool: [1, 16, true], base: [1, 32, true], out: [1, 4096, true],
  A: [-360, 360], B: [-360, 360], C: [-360, 360],
  appr: [0, 1000],
};

export function clampRobot(key, val, fallback) {
  const n = Number(val);
  if (!Number.isFinite(n)) return fallback;
  const b = ROBOT_BOUNDS[key];
  if (!b) return n;
  const clamped = Math.min(b[1], Math.max(b[0], n));
  return b[2] ? Math.round(clamped) : clamped;
}

export const fresh = () => ({
  type: 'stool',
  shape: Object.fromEntries(Object.keys(TYPES).map((t) => [t, defaults(t)])),
  print: Object.fromEntries(PRINT.map((q) => [q[0], q[4]])),
  mat: 0,
  robot: Object.fromEntries(ROBOT.map((q) => [q[0], q[2]])),
});

/** Load saved settings, filling in any model or key added since they were saved. */
export function load() {
  const S = fresh();
  try {
    const s = JSON.parse(localStorage.getItem(KEY) || 'null');
    if (!s || typeof s !== 'object') return S;
    if (TYPES[s.type]) S.type = s.type;
    if (Number.isInteger(s.mat) && MATS[s.mat]) S.mat = s.mat;
    if (Number.isInteger(s.step) && s.step >= 0 && s.step <= 3) S.step = s.step;
    if (s.shape && typeof s.shape === 'object') {
      for (const [t, T] of Object.entries(TYPES)) {
        const src = s.shape[t];
        if (!src || typeof src !== 'object') continue;
        for (const [k, , mn, mx] of T.p) {
          const v = Number(src[k]);
          if (Number.isFinite(v)) S.shape[t][k] = Math.min(mx, Math.max(mn, v));
        }
      }
    }
    if (s.print && typeof s.print === 'object') {
      for (const [k, , mn, mx] of PRINT) {
        const v = Number(s.print[k]);
        if (Number.isFinite(v)) S.print[k] = Math.min(mx, Math.max(mn, v));
      }
    }
    if (s.robot && typeof s.robot === 'object') {
      for (const [k, , def] of ROBOT) {
        if (s.robot[k] !== undefined) S.robot[k] = clampRobot(k, s.robot[k], def);
      }
    }
  } catch (e) { /* no storage: use defaults */ }
  return S;
}

export function save(S) {
  try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) { /* ignore */ }
}

const hist = [], redoStack = [];
export const history = {
  push(S) { hist.push(JSON.stringify(S)); if (hist.length > 60) hist.shift(); redoStack.length = 0; },
  pop(current) {
    const h = hist.pop();
    if (!h) return null;
    if (current) { redoStack.push(JSON.stringify(current)); if (redoStack.length > 60) redoStack.shift(); }
    return JSON.parse(h);
  },
  redo(current) {
    const r = redoStack.pop();
    if (!r) return null;
    if (current) { hist.push(JSON.stringify(current)); if (hist.length > 60) hist.shift(); }
    return JSON.parse(r);
  },
  canUndo() { return hist.length > 0; },
  canRedo() { return redoStack.length > 0; },
};
