// main.js — page wiring: controls, print-job card, program preview, copy buttons.
import { TYPES, PRINT, MATS, ROBOT, defaults } from './models.js';
import { build, checks } from './geometry.js';
import { krl, csv } from './krl.js';
import { load, save, history } from './state.js';

let S = load();
let G = null;
let draw3d = null;

const $ = (id) => document.getElementById(id);
const fmt = (n, d = 0) => n.toLocaleString('en-US', { maximumFractionDigits: d, minimumFractionDigits: d });
const hm = (s) => { const h = Math.floor(s / 3600), m = Math.round((s / 60) % 60); return `${h} h ${String(m).padStart(2, '0')} min`; };
const unit = (v, u, st) => (st < 1 ? fmt(v, 1) : fmt(v)) + (u ? (u === '°' ? '°' : ' ' + u) : '');

function slider(q, obj) {
  const [k, lab, mn, mx, , st, u] = q;
  return `<div class="row"><label for="s-${k}">${lab}</label><output id="o-${k}">${unit(obj[k], u, st)}</output>`
    + `<input type="range" id="s-${k}" data-k="${k}" min="${mn}" max="${mx}" step="${st}" value="${obj[k]}"></div>`;
}

function renderControls() {
  $('types').innerHTML = Object.entries(TYPES).map(([k, t]) => `<button data-t="${k}" aria-pressed="${k === S.type}">${t.name}</button>`).join('');
  $('shape').innerHTML = TYPES[S.type].p.map((q) => slider(q, S.shape[S.type])).join('');
  $('print').innerHTML = PRINT.map((q) => slider(q, S.print)).join('');
  $('mat').innerHTML = MATS.map((m, i) => `<option value="${i}"${i == S.mat ? ' selected' : ''}>${m[0]} · ${m[1]} g/cm³</option>`).join('');
  $('robotf').innerHTML = ROBOT.map((q) => `<label for="r-${q[0]}">${q[1]}<input class="num" type="number" id="r-${q[0]}" data-r="${q[0]}" value="${S.robot[q[0]]}"></label>`).join('');
}

function update() {
  G = build(S);
  const T = TYPES[S.type], R = S.robot;
  const sz = [G.mx[0] - G.mn[0], G.mx[1] - G.mn[1], G.mx[2] - G.mn[2]];
  const world = T.kind !== 'profile' ? sz : [sz[2], sz[0], sz[1]];

  $('hud').innerHTML = `<span>${T.name}: <b>${fmt(world[0])} × ${fmt(world[1])} × ${fmt(world[2])} mm</b></span>`
    + `<span>${T.kind === 'profile' ? 'Printed on its side' : 'Printed upright'}</span><span>Drag to orbit, scroll to zoom</span>`;

  $('figs').innerHTML = [
    [fmt(G.loops.length - 1), 'layers'],
    [fmt(G.len / 1000, 1) + ' m', 'toolpath'],
    [fmt(G.mass, 1) + ' kg', MATS[S.mat][0]],
    [hm(G.secs), 'print time'],
    [fmt(G.over) + '°', 'max overhang'],
  ].map((f) => `<div class="fig"><b>${f[0]}</b><span>${f[1]}</span></div>`).join('');

  const text = {
    bed: `Footprint on the bed ${fmt(sz[0])} × ${fmt(sz[1])} mm (bed ${fmt(R.bx)} × ${fmt(R.by)})`,
    height: `Build height ${fmt(sz[2])} mm (max ${fmt(R.bz)})`,
    overhang: `Steepest overhang ${fmt(G.over)}° (keep at or under 45° without supports)`,
    layer: `Layer ${S.print.lh} mm is ${fmt((100 * S.print.lh) / S.print.bead)}% of bead width (aim for 70% or less)`,
  };
  const C = checks(G, S);
  $('checks').innerHTML = C.map((c) => `<li class="${c.ok ? '' : 'bad'}">${text[c.id]}</li>`).join('');
  const ok = C.every((c) => c.ok);
  $('status').className = 'status ' + (ok ? 'ok' : 'bad');
  $('status').textContent = ok ? 'Ready: program below prints in one continuous spiral.' : 'Fix the red checks before printing.';

  const lines = krl(G, S);
  $('krl').textContent = lines.slice(0, 40).join('\n') + `\n… ${fmt(lines.length - 40)} more lines`;
  save(S);
  if (draw3d) draw3d(G, S);
}

// ---- events ----
document.addEventListener('pointerdown', (e) => { if (e.target.matches('input[type=range]')) history.push(S); });
document.addEventListener('keydown', (e) => { if (e.target.matches('input[type=range]') && !e.repeat) history.push(S); });
document.addEventListener('input', (e) => {
  const t = e.target;
  if (t.dataset.k) {
    const isPrint = PRINT.some((q) => q[0] === t.dataset.k);
    const obj = isPrint ? S.print : S.shape[S.type];
    const q = [...TYPES[S.type].p, ...PRINT].find((q) => q[0] === t.dataset.k);
    obj[t.dataset.k] = +t.value;
    $('o-' + t.dataset.k).textContent = unit(+t.value, q[6], q[5]);
    update();
  }
  if (t.dataset.r) { history.push(S); S.robot[t.dataset.r] = +t.value || 0; update(); }
  if (t.id === 'mat') { history.push(S); S.mat = +t.value; update(); }
});
$('types').addEventListener('click', (e) => {
  const b = e.target.closest('button');
  if (!b) return;
  history.push(S); S.type = b.dataset.t; renderControls(); update();
});
$('reset').onclick = () => { history.push(S); S.shape[S.type] = defaults(S.type); renderControls(); update(); };
$('undo').onclick = () => { const h = history.pop(); if (!h) return; S = h; renderControls(); update(); };
$('rand').onclick = () => {
  history.push(S);
  const P = S.shape[S.type];
  TYPES[S.type].p.forEach(([k, , mn, mx, , st]) => { if (k === 'H' || k === 'L') return; P[k] = Math.round((mn + Math.random() * (mx - mn)) / st) * st; });
  renderControls(); update();
};

async function copy(txt, label) {
  try { await navigator.clipboard.writeText(txt); $('copied').textContent = label + ' copied'; }
  catch (e) { $('copied').textContent = 'Copy was blocked here; select the text in the box instead.'; $('krl').textContent = txt.slice(0, 200000); }
}
$('copyk').onclick = () => { const l = krl(G, S); copy(l.join('\r\n'), `Program (${fmt(l.length)} lines)`); };
$('copyc').onclick = () => copy(csv(G, S), 'Toolpath CSV');

renderControls();
update();

// 3D view loads separately so the rest of the page works offline.
import('./viewer.js')
  .then(({ createViewer }) => { $('loading').remove(); draw3d = createViewer($('view')); draw3d(G, S); })
  .catch((err) => { console.error(err); $('loading').textContent = 'The 3D view could not load (are you online?). Shapes, checks and the program still work.'; });
