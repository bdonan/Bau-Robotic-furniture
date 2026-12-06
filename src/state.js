// state.js — the app state S, saving/loading it, and undo history.
import { TYPES, PRINT, ROBOT, defaults } from './models.js';

const KEY = 'rfc-state';

export const fresh = () => ({
  type: 'stool',
  shape: Object.fromEntries(Object.keys(TYPES).map((t) => [t, defaults(t)])),
  print: Object.fromEntries(PRINT.map((q) => [q[0], q[4]])),
  mat: 0,
  robot: Object.fromEntries(ROBOT.map((q) => [q[0], q[2]])),
});

/** Load saved settings, filling in any model or key added since they were saved. */
export function load() {
  let S = fresh();
  try {
    const s = JSON.parse(localStorage.getItem(KEY) || 'null');
    if (s && s.shape && TYPES[s.type]) S = Object.assign(fresh(), s);
  } catch (e) { /* no storage: use defaults */ }
  for (const t in TYPES) S.shape[t] = Object.assign(defaults(t), S.shape[t] || {});
  return S;
}

export function save(S) {
  try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) { /* ignore */ }
}

const hist = [];
export const history = {
  push(S) { hist.push(JSON.stringify(S)); if (hist.length > 60) hist.shift(); },
  pop() { const h = hist.pop(); return h ? JSON.parse(h) : null; },
};
