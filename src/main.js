// main.js — the planner: steps (choose, shape, finish, checkout), live preview, price, studio section.
import { TYPES, PRINT, MATS, ROBOT, defaults } from './models.js';
import { build, checks } from './geometry.js';
import { krl, krlPreview, csv } from './krl.js';
import { elevation } from './elevation.js';
import { estimate } from './pricing.js';
import { len, lenSpoken, size3, weight, sliderScale } from './units.js';
import { startPayment, paymentConnected, orderEmail, orderEmailBody, ORDER } from './checkout.js';
import { load, save, history, clampRobot } from './state.js';

let S = load();
let G = null, E = null, C = [];
let draw3d = null;
let flat = false;         // true when the 3D view is unavailable and the 2D drawing stands in
let sub = 0;              // checkout sub-step: 0 review, 1 delivery, 2 payment
let delivery = null;      // delivery details: kept in sessionStorage only (cleared when tab closes), never stored in localStorage
try { const savedDel = JSON.parse(sessionStorage.getItem('rfc-delivery') || 'null'); if (savedDel && savedDel.name) delivery = savedDel; } catch (e) { /* ignore */ }
let sent = false;         // the order email has been opened at least once
if (!(S.step >= 0 && S.step <= 3)) S.step = 0;

const $ = (id) => document.getElementById(id);
const fmt = (n, d = 0) => n.toLocaleString('en-US', { maximumFractionDigits: d, minimumFractionDigits: d });
const money = (n, d = 0) => n.toLocaleString('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: d, minimumFractionDigits: d });
const hm = (s) => { const t = Math.max(1, Math.round(s / 60)), h = Math.floor(t / 60), m = t % 60; return h ? `${h} h ${String(m).padStart(2, '0')} min` : `${m} min`; };
const unit = (v, u, st) => (st < 1 ? fmt(v, 1) : fmt(v)) + (u ? (u === '°' ? '°' : ' ' + u) : '');
const coarse = matchMedia('(pointer: coarse)').matches;
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

const ICON = {
  ok: '<svg class="ico" viewBox="0 0 16 16" aria-hidden="true"><path d="M3.5 8.5l3 3 6-7"/></svg>',
  bad: '<svg class="ico" viewBox="0 0 16 16" aria-hidden="true"><path d="M8 4.5v4.5M8 11.5v.01"/><circle cx="8" cy="8" r="6.5"/></svg>',
};
const STEPS = ['Choose', 'Shape', 'Finish', 'Checkout'];

// Which sliders to suggest when a check fails, per model. Height uses H (upright) or L (side-printed).
// A new model without an entry gets general advice.
const FIX = {
  stool: { bed: ['Rb', 'Rt'], overhang: ['waist', 'Rt', 'wave'] },
  table: { bed: ['Rb', 'Rt'], overhang: ['waist', 'Rt', 'wave'] },
  lamp: { bed: ['R', 'flare'], overhang: ['flare'] },
  bench: { bed: ['D', 'H'], overhang: ['wave', 'arch'] },
  ctable: { bed: ['W', 'H'], overhang: [] },
};

// ---- shareable design link: the model, its shape and the material, nothing else ----
const enc = (o) => btoa(JSON.stringify(o)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const designParam = () => enc({ t: S.type, s: S.shape[S.type], m: S.mat });
const designLink = () => location.href.split('#')[0] + '#d=' + designParam();
function readLink() {
  const m = location.hash.match(/^#d=([\w-]+)$/);
  if (!m) return false;
  try {
    const b64 = m[1].replace(/-/g, '+').replace(/_/g, '/');
    const pad = b64 + '='.repeat((4 - (b64.length % 4)) % 4);
    const d = JSON.parse(atob(pad));
    if (!TYPES[d.t]) return false;
    S.type = d.t;
    S.shape[d.t] = defaults(d.t);
    for (const [k, , mn, mx] of TYPES[d.t].p) {
      const v = Number(d.s?.[k]);
      if (Number.isFinite(v)) S.shape[d.t][k] = Math.min(mx, Math.max(mn, v));
    }
    if (Number.isInteger(d.m) && MATS[d.m]) S.mat = d.m;
    return true;
  } catch (e) { return false; }
}
function designCode(str) {
  let h = 0x811c9dc5;
  for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 0x01000193); }
  return 'RF-' + (h >>> 0).toString(36).toUpperCase().padStart(7, '0').slice(-6);
}

// ---- drawing ----
function flatSvg(g, cls, lines) {
  const e = elevation(g.loops, g.kind, lines, g.capped);
  return `<svg class="${cls}" viewBox="${e.viewBox}" preserveAspectRatio="xMidYMid meet" aria-hidden="true">`
    + `<path class="body" d="${e.outline}"/>${e.layers ? `<path class="lines" d="${e.layers}"/>` : ''}</svg>`;
}

// ---- controls ----
// a slider's value as people read it: with its unit, or as a percentage between its two named ends
// client lengths read in the units of units.js (inches in the US); studio print settings stay metric
const clientLen = (q) => q[6] === 'mm' && !PRINT.includes(q);
const show = (q, v) => (q[7] ? `${fmt((100 * (v - q[2])) / (q[3] - q[2]))}%` : clientLen(q) ? len(v) : unit(v, q[6], q[5]));
const spoken = (q, v) => (q[7] ? `${show(q, v)} of the way from ${q[7][0].toLowerCase()} to ${q[7][1].toLowerCase()}` : clientLen(q) ? lenSpoken(v) : show(q, v));
// how the range input runs: millimetres, or quarter inches inside the same range (f converts back to mm)
const scale = (q) => (clientLen(q) ? sliderScale(q[2], q[3], q[5]) : { f: 1, min: q[2], max: q[3], step: q[5] });

function slider(q, obj) {
  const [k, lab] = q, u = scale(q);
  const ends = q[7] ? `<span class="ends" aria-hidden="true"><span>${q[7][0]}</span><span>${q[7][1]}</span></span>` : '';
  return `<div class="row" data-k="${k}"><label for="s-${k}">${lab}</label><output id="o-${k}" for="s-${k}">${show(q, obj[k])}</output>`
    + `<input type="range" id="s-${k}" data-k="${k}" min="${u.min}" max="${u.max}" step="${u.step}" value="${+(obj[k] / u.f).toFixed(4)}" aria-valuetext="${spoken(q, obj[k])}">${ends}</div>`;
}

const tileStats = {}; // type -> { baseMass (mass / density), secs } so tile prices stay live without rebuilding 5 models

function renderTiles() {
  const dens = MATS[S.mat][1];
  $('types').innerHTML = Object.entries(TYPES).map(([k, t]) => {
    const st = { ...S, type: k }, g = build(st);
    tileStats[k] = { baseMass: g.mass / dens, secs: g.secs };
    return `<button class="tile" type="button" data-t="${k}" aria-pressed="${k === S.type}">${flatSvg(g, 'thumb', 9)}`
      + `<span class="nm">${t.name}</span><span class="pr">about ${money(estimate(g, st).total)}</span></button>`;
  }).join('');
}

function syncTiles() {
  const dens = MATS[S.mat][1];
  document.querySelectorAll('#types .tile').forEach((el) => {
    const k = el.dataset.t;
    el.setAttribute('aria-pressed', String(k === S.type));
    const st = tileStats[k];
    if (st) {
      const est = estimate({ mass: st.baseMass * dens, secs: st.secs }, S);
      el.querySelector('.pr').textContent = 'about ' + money(est.total);
    }
  });
}

// ---- shape groups: Size, Form, Texture (models.js `groups`); a closed group says what it holds ----
const groupOpen = {}; // 'type:Group' -> open, remembered while the page is open
const isOpen = (g) => groupOpen[S.type + ':' + g[0]] ?? !!g[2];
function groupSummary(g) {
  const T = TYPES[S.type], P = S.shape[S.type], needs = T.needs || {};
  const on = g[1].filter((k) => !needs[k] && P[k] !== 0).map((k) => { const q = T.p.find((r) => r[0] === k); return `${show(q, P[k])} ${labelOf(k).toLowerCase()}`; });
  return on.length ? on.join(' · ') : 'None';
}
function renderShape() {
  const T = TYPES[S.type], P = S.shape[S.type], row = (k) => slider(T.p.find((q) => q[0] === k), P);
  $('shape').innerHTML = !T.groups ? T.p.map((q) => slider(q, P)).join('')
    : T.groups.map((g) => `<details class="group" data-g="${g[0]}"${isOpen(g) ? ' open' : ''}><summary><span class="gn">${g[0]}</span><span class="gs"></span></summary>`
      + `<div class="gb">${g[1].map(row).join('')}</div></details>`).join('');
}
// a slider that does nothing while its parent is 0 (rib depth without ribs) is greyed out, and says why
function syncShape() {
  const T = TYPES[S.type], P = S.shape[S.type];
  for (const [k, parent] of Object.entries(T.needs || {})) {
    const input = $('s-' + k), off = P[parent] === 0;
    if (!input) continue;
    input.disabled = off;
    input.closest('.row').classList.toggle('off', off);
    $('o-' + k).textContent = off ? `Needs ${labelOf(parent).toLowerCase()}` : show(T.p.find((q) => q[0] === k), P[k]);
  }
  (T.groups || []).forEach((g) => { const el = document.querySelector(`.group[data-g="${g[0]}"] .gs`); if (el) el.textContent = groupSummary(g); });
}
const openGroupOf = (el) => { const d = el && el.closest('details.group'); if (d && !d.open) d.open = true; };

function renderControls() {
  renderTiles();
  renderShape();
  $('print').innerHTML = PRINT.map((q) => slider(q, S.print)).join('');
  $('mats').innerHTML = '<legend class="sr">Material</legend>' + MATS.map((m, i) => `<label class="mat-tile"><input type="radio" name="mat" value="${i}"${i == S.mat ? ' checked' : ''}>`
    + `<span class="sw" style="--sw:${m[2]}" aria-hidden="true"></span><span class="nm">${m[4]}</span><span class="feel">${m[5]}</span><span class="tot" id="mt-${i}"></span><span class="pl">${m[0]} plastic</span></label>`).join('');
  $('robotf').innerHTML = ROBOT.map((q) => `<label for="r-${q[0]}">${q[1]}<input class="num" type="number" id="r-${q[0]}" data-r="${q[0]}" value="${S.robot[q[0]]}"></label>`).join('');
}

function syncNonShapeControls() {
  syncTiles();
  PRINT.forEach((q) => {
    const el = $('s-' + q[0]);
    if (el) {
      el.value = S.print[q[0]];
      $('o-' + q[0]).textContent = show(q, S.print[q[0]]);
      el.setAttribute('aria-valuetext', spoken(q, S.print[q[0]]));
    }
  });
  const radio = document.querySelector(`input[name="mat"][value="${S.mat}"]`);
  if (radio) radio.checked = true;
  ROBOT.forEach((q) => { const el = $('r-' + q[0]); if (el) el.value = S.robot[q[0]]; });
}

const syncUndo = () => { $('undo').disabled = !history.canUndo(); };
const pushHistory = () => { history.push(S); syncUndo(); };

const labelOf = (k) => (TYPES[S.type].p.find((q) => q[0] === k)?.[1] || k).replace(/\s*\(.*\)$/, '');
const joinList = (a, w) => (a.length > 1 ? a.slice(0, -1).join(', ') + ` ${w} ` + a[a.length - 1] : a[0] || '');
const orList = (a) => joinList(a, 'or');

// ---- keep the client's shape printable ----
const checksOk = (g, St) => checks(g, St).every((c) => c.id === 'layer' || c.ok);
const clientOk = (St) => checksOk(build(St), St);

/**
 * The value closest to `want` (towards it from the current value) that keeps every shape check passing.
 * `want` and the search run in the slider's own units `u` (see scale); the result is in millimetres,
 * paired with the already-built geometry so update() doesn't rebuild it a second time.
 */
function printableValue(obj, k, want, u) {
  const was = obj[k], mm = (x) => +(x * u.f).toFixed(6);
  const wantMm = mm(want);
  obj[k] = wantMm;
  const wantG = build(S);
  const wantChecks = checks(wantG, S);
  const blockedBy = wantChecks.filter((c) => c.id !== 'layer' && !c.ok).map((c) => c.id);
  obj[k] = was;
  if (!blockedBy.length) return { value: wantMm, built: wantG, blockedBy: [] };
  const wasOk = C.length ? C.every((c) => c.id === 'layer' || c.ok) : clientOk(S);
  if (!wasOk) return { value: wantMm, built: wantG, blockedBy: [] }; // already failing (e.g. studio cell settings): don't trap the slider
  let ok = was / u.f, bad = want, bestG = G;
  while (Math.abs(bad - ok) > u.step + 1e-9) {
    const mid = Math.round((ok + bad) / 2 / u.step) * u.step;
    if (mid === ok || mid === bad) break;
    obj[k] = mm(mid);
    const midG = build(S);
    if (checksOk(midG, S)) { ok = mid; bestG = midG; } else bad = mid;
  }
  obj[k] = was;
  return ok === was / u.f ? { value: was, built: G, blockedBy } : { value: mm(ok), built: bestG, blockedBy };
}

function limitMessage(k, valText, blockedBy) {
  if (!blockedBy.length) return '';
  const prof = TYPES[S.type].kind === 'profile';
  const fix = FIX[S.type] || {};
  const id = blockedBy[0];
  const why = id === 'overhang' ? 'stay within the 45° print overhang limit'
    : id === 'height' ? `fit within the ${len(S.robot.bz)} printer ${prof ? 'length' : 'height'} limit`
    : `fit the ${len(S.robot.bx)} × ${len(S.robot.by)} printer bed`;
  const alt = (id === 'height' ? [prof ? 'L' : 'H'] : (fix[id] || [])).filter((x) => x !== k);
  const hint = alt.length ? ` — ease ${orList(alt.map(labelOf))} to go further.` : '.';
  return `${labelOf(k)} stopped at ${valText} to ${why}${hint}`;
}

function clearLimitNote() {
  const el = $('limitNote');
  if (el) el.textContent = '';
  document.querySelectorAll('.row.limit').forEach((r) => r.classList.remove('limit'));
}

// ---- steps ----
function goStep(n, focus = true) {
  S.step = Math.max(0, Math.min(3, n));
  const failing = C.some((c) => c.id !== 'layer' && !c.ok);
  if (S.step === 3) sub = failing ? 0 : Math.min(sub, delivery ? 2 : 0);
  else if (sent) { sent = false; $('payNote').textContent = ''; } // the design may change: the next request is a new one
  document.querySelectorAll('.step').forEach((el) => { el.hidden = +el.dataset.step !== S.step; });
  document.querySelectorAll('.steps li').forEach((li, i) => {
    li.className = i < S.step ? 'done' : i === S.step ? 'now' : '';
    const b = li.querySelector('button');
    if (i === S.step) b.setAttribute('aria-current', 'step'); else b.removeAttribute('aria-current');
  });
  $('back').disabled = S.step === 0;
  $('next').hidden = S.step >= 2;
  $('next').innerHTML = S.step < 2 ? `<span>Next<span class="nx">: ${STEPS[S.step + 1].toLowerCase()}</span></span>` : '';
  document.body.dataset.step = S.step;
  renderSub();
  save(S);
  if (focus) { const h = document.querySelector(`.step[data-step="${S.step}"] h2`); h.tabIndex = -1; h.focus({ preventScroll: true }); }
}

const SUBS = () => ['Review', 'Delivery', paymentConnected() ? 'Payment' : 'Send request'];
function renderSub() {
  // finished sub-steps are buttons, so a client can go back and change their address
  document.querySelectorAll('#sub li').forEach((li, i) => {
    li.className = i < sub ? 'done' : i === sub ? 'now' : '';
    li.setAttribute('aria-current', i === sub ? 'step' : 'false');
    const label = SUBS()[i];
    if (i < sub) li.innerHTML = `<button type="button" data-sub-go="${i}">${label}</button>`; else li.textContent = label;
  });
  $('orderNext').hidden = paymentConnected();
  document.querySelectorAll('.pane').forEach((p) => { p.hidden = +p.dataset.pane !== sub; });
  renderDock();
}

// the dock's red button always carries the next forward action (outlined on Steps 0-1 so Next leads)
function renderDock() {
  const b = $('checkout'), failing = C.some((c) => c.id !== 'layer' && !c.ok);
  b.className = S.step < 2 ? 'btn go-outline' : 'btn go';
  if (S.step < 3) { b.textContent = 'Checkout'; b.disabled = false; return; }
  b.textContent = paymentConnected()
    ? ['Continue to delivery', 'Continue to payment', 'Go to payment page'][sub]
    : ['Continue to delivery', 'Review and send', sent ? 'Open the email again' : 'Send order request'][sub];
  b.disabled = failing && sub !== 1;
}

// the piece's outside size as it stands (side-printed pieces are turned upright)
function standing() {
  const sz = [G.mx[0] - G.mn[0], G.mx[1] - G.mn[1], G.mx[2] - G.mn[2]];
  return TYPES[S.type].kind === 'profile' ? [sz[2], sz[0], sz[1]] : sz;
}
const sizeText = () => size3(...standing());
const sizeMm = () => standing().map((v) => fmt(v)).join(' × ') + ' mm';

function renderKrlPreview() {
  if (!G || !$('studio').open) return;
  const { lines, total } = krlPreview(G, S, 40);
  const more = total - lines.length;
  $('krl').textContent = lines.join('\n') + (more > 0 ? `\n… ${fmt(more)} more lines` : '');
}

// ---- the main redraw ----
function update(prebuilt = null) {
  G = prebuilt || build(S);
  E = estimate(G, S);
  const T = TYPES[S.type], R = S.robot, prof = T.kind === 'profile', mat = MATS[S.mat];
  const sz = [G.mx[0] - G.mn[0], G.mx[1] - G.mn[1], G.mx[2] - G.mn[2]];
  const size = sizeText();
  tileStats[S.type] = { baseMass: G.mass / mat[1], secs: G.secs };

  // checks, with the slider that fixes each one
  C = checks(G, S);
  const fix = FIX[S.type] || {};
  // each check: plain words for the client (`text`), the measured figures for the studio (`tech`)
  const info = {
    bed: { name: 'size', tag: 'Too wide for the printer',
      text: `It measures ${len(sz[0])} by ${len(sz[1])} across; the printer takes up to ${len(R.bx)} by ${len(R.by)}.`,
      tech: `Footprint ${fmt(sz[0])} × ${fmt(sz[1])} mm, bed ${fmt(R.bx)} × ${fmt(R.by)} mm`,
      keys: fix.bed || [], remedy: (k) => (k.length ? `Make it smaller: reduce ${orList(k.map(labelOf))}` : 'Make the piece smaller') },
    height: { name: prof ? 'length' : 'height', tag: prof ? 'Too long for the printer' : 'Too tall for the printer',
      text: prof ? `It is ${len(sz[2])} long; the printer prints pieces up to ${len(R.bz)} long.` : `It is ${len(sz[2])} tall; the printer prints pieces up to ${len(R.bz)} tall.`,
      tech: prof ? `Length ${fmt(sz[2])} mm (printed standing up), max Z ${fmt(R.bz)} mm` : `Height ${fmt(sz[2])} mm, max Z ${fmt(R.bz)} mm`,
      keys: [prof ? 'L' : 'H'], remedy: (k) => `${prof ? 'Shorten' : 'Lower'} ${labelOf(k[0])} to ${len(R.bz)} or less` },
    overhang: { name: 'sides', tag: 'Sides too steep',
      text: `Part of the side leans out ${fmt(G.over)}°; the printer builds cleanly up to 45° without supports.`,
      tech: `Steepest overhang ${fmt(G.over)}°, limit 45° without supports`,
      keys: fix.overhang || [], remedy: (k) => (k.length ? `Make the sides less steep: ease ${orList(k.map(labelOf))}` : 'Make the shape change more gently from layer to layer') },
    layer: { name: 'layer height', tag: 'Too thick',
      text: `Layer height ${S.print.lh} mm is ${fmt((100 * S.print.lh) / S.print.bead)}% of bead width (aim for 70% or less)`,
      tech: `Layer height ${S.print.lh} mm is ${fmt((100 * S.print.lh) / S.print.bead)}% of bead width (aim for 70% or less)`,
      keys: [], remedy: () => 'Lower the layer height or widen the bead' },
  };
  const li = (c, words = 'text') => {
    const d = info[c.id];
    if (c.ok) return `<li class="ok">${ICON.ok}<div><span class="tag">OK</span> ${d[words]}</div></li>`;
    const fixBtn = d.keys.length ? `<button class="fix" data-focus="${d.keys[0]}">${d.remedy(d.keys)}</button>` : `<span class="fix">${d.remedy(d.keys)}</span>`;
    return `<li class="bad">${ICON.bad}<div><span class="tag">${d.tag}.</span> ${d[words]}${fixBtn}</div></li>`;
  };
  const client = C.filter((c) => c.id !== 'layer'), studio = C.filter((c) => c.id === 'layer');
  const studioOk = studio.every((c) => c.ok);
  // the client sees one line while the shape prints, and only what fails when it doesn't
  $('checks').innerHTML = !client.every((c) => c.ok)
    ? client.filter((c) => !c.ok).map((c) => li(c)).join('')
    : !studioOk
      ? `<li class="warn">${ICON.bad}<div><span class="tag">Studio check.</span> The shape fits the printer, but the studio's print settings need a look.<button type="button" class="fix" id="openStudioFromCheck">Review print settings</button></div></li>`
      : `<li class="ok">${ICON.ok}<div><span class="tag">Printable.</span> It fits the printer and builds as one continuous spiral, with no supports.</div></li>`;
  $('studioChecks').innerHTML = C.map((c) => li(c, 'tech')).join('');
  const failing = client.filter((c) => !c.ok);
  const flagged = new Set(failing.flatMap((c) => info[c.id].keys));
  document.querySelectorAll('#shape .row').forEach((r) => { r.classList.toggle('flag', flagged.has(r.dataset.k)); if (flagged.has(r.dataset.k)) openGroupOf(r); });
  syncShape();

  let state, head, sub_;
  if (failing.length) { state = 'bad'; head = 'Needs changes'; sub_ = `${failing.length} ${failing.length > 1 ? 'things' : 'thing'} to change in the shape step: ${failing.map((c) => info[c.id].name).join(', ')}.`; }
  else if (!studioOk) { state = 'warn'; head = 'Studio check'; sub_ = "The shape is fine; the studio's print settings need a look."; }
  else { state = 'ok'; head = 'Printable'; sub_ = 'All checks pass: this shape prints as one continuous spiral.'; }
  const stamp = `<b>${state === 'ok' ? '<svg class="prim" viewBox="0 0 16 16" aria-hidden="true"><rect x="1" y="1" width="14" height="14"/></svg>' : ''}${head}</b><span>${sub_}</span>${failing.length ? '<button class="fix" data-go="1">Back to shape</button>' : ''}`;
  if ($('status').innerHTML !== stamp) $('status').innerHTML = stamp;
  $('status').className = 'stamp ' + state;

  // stage
  $('hudStatus').className = 'chip ' + state;
  $('hudStatus').textContent = state === 'bad' ? `${failing.length} to change` : head;
  $('hudHint').textContent = flat ? '' : coarse ? 'Drag to turn, pinch to zoom' : 'Drag to turn, scroll to zoom';

  // dock: the piece and its running price
  $('piece').innerHTML = flatSvg(G, 'thumb', 6) + `<div><b>${T.name} <span class="state ${state}">${state === 'bad' ? `${failing.length} to change` : head}</span></b><span>${size} · ${mat[4]}</span></div>`;
  $('price').innerHTML = `<b>${money(E.total)}</b><span>estimated · ${weight(G.mass)} · ${hm(G.secs)}</span>`;

  // tiles that follow the shape and material
  const tile = document.querySelector(`#types .tile[data-t="${S.type}"]`);
  if (tile) tile.querySelector('.thumb').outerHTML = flatSvg(G, 'thumb', 9);
  syncTiles();
  MATS.forEach((m, i) => { const el = $('mt-' + i); if (el) el.textContent = 'about ' + money(estimate({ mass: (G.mass / mat[1]) * m[1], secs: G.secs }, { mat: i }).total); });

  // checkout
  const param = designParam();
  $('code').textContent = 'Design ' + designCode(param);
  $('ticketMat').innerHTML = `<span class="sw" style="--sw:${mat[2]}" aria-hidden="true"></span>`;
  $('ticketMat').append(`${mat[4]}, ${mat[0]} plastic`);
  const dl = (rows) => rows.map((f) => `<div${f[2] ? ` class="${f[2]}"` : ''}><dt>${f[0]}</dt><dd>${f[1]}</dd></div>`).join('');
  $('figs').innerHTML = dl([['Piece', T.name], ['Size', size], ['Weight', weight(G.mass)], ['Print time', hm(G.secs)]]);
  const roundDiff = E.total - Math.round(E.setup) - Math.round(E.material) - Math.round(E.robot);
  $('breakdown').innerHTML = dl([
    ['Setup', money(E.setup)],
    [`Material, ${weight(G.mass)}`, money(E.material)],
    [`Robot time, ${hm(G.secs)}`, money(E.robot)],
    ...(roundDiff ? [['Rounded to the next $5', (roundDiff > 0 ? '+' : '−') + money(Math.abs(roundDiff))]] : []),
    ['Estimated total', money(E.total), 'total'],
  ]);
  $('payInfo').textContent = paymentConnected()
    ? "Next you go to the payment provider's secure page. This page never asks for card details."
    : `Requests go to ${ORDER.email}. The price above is an estimate; you only pay once the studio has confirmed it.`;
  $('copied').textContent = '';
  $('orderCopied').textContent = '';
  renderPaySummary();
  renderDock();
  window.history.replaceState(null, '', '#d=' + param);

  renderKrlPreview();
  save(S);
  if (draw3d) draw3d(G, S);
  if (flat) drawFlat();
}

// the whole order on one screen, with a way back to change each part
function renderPaySummary() {
  if (!G) return;
  const edit = (attr, what) => `<button type="button" class="edit" ${attr}>Change<span class="sr"> ${what}</span></button>`;
  const rows = [
    ['Design', designCode(designParam())],
    ['Piece', `${TYPES[S.type].name}, ${MATS[S.mat][4]}<br>${sizeText()}${edit('data-go="1"', 'the piece')}`],
  ];
  if (delivery) {
    const d = delivery;
    const cityLine = `${esc(d.city)}${d.state ? ', ' + esc(d.state) : ''} ${esc(d.zip)}`;
    const lines = [esc(d.name), esc(d.street), ...(d.apt ? [esc(d.apt)] : []), cityLine, esc(d.country)];
    rows.push(['Deliver to', `${lines.join('<br>')}${edit('data-sub-go="1"', 'the delivery address')}`]);
    rows.push(['Email', esc(d.email)]);
  }
  rows.push(['Estimated total', money(E.total), 'total']);
  $('paySummary').innerHTML = rows.map((f) => `<div${f[2] ? ` class="${f[2]}"` : ''}><dt>${f[0]}</dt><dd>${f[1]}</dd></div>`).join('');
}

function drawFlat() {
  const old = $('view').querySelector('.flat');
  const svg = flatSvg(G, 'flat', 48);
  if (old) old.outerHTML = svg; else $('view').insertAdjacentHTML('afterbegin', svg);
}

// ---- theme toggle (light / dark) ----
const osDark = matchMedia('(prefers-color-scheme: dark)');
function syncThemeLabel() {
  const t = document.documentElement.dataset.theme;
  const darkNow = t === 'dark' || (t !== 'light' && osDark.matches);
  const btn = $('themeToggle'), lab = $('themeLabel');
  if (lab) lab.textContent = darkNow ? 'Light' : 'Dark';
  if (btn) { btn.setAttribute('aria-pressed', String(darkNow)); btn.title = darkNow ? 'Switch to light mode' : 'Switch to dark mode'; }
}
try {
  const savedTheme = localStorage.getItem('rfc-theme');
  if (savedTheme === 'light' || savedTheme === 'dark') document.documentElement.dataset.theme = savedTheme;
} catch (e) { /* ignore */ }
syncThemeLabel();
osDark.addEventListener('change', syncThemeLabel);
$('themeToggle').onclick = () => {
  const cur = document.documentElement.dataset.theme;
  const darkNow = cur === 'dark' || (cur !== 'light' && osDark.matches);
  const next = darkNow ? 'light' : 'dark';
  document.documentElement.dataset.theme = next;
  try { localStorage.setItem('rfc-theme', next); } catch (e) { /* ignore */ }
  syncThemeLabel();
};

function openStudio() {
  $('studio').open = true;
  renderKrlPreview();
  $('studio').scrollIntoView({ behavior: 'smooth', block: 'start' });
}

// ---- events ----
const RANGE_KEYS = new Set(['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Home', 'End', 'PageUp', 'PageDown']);
document.addEventListener('pointerdown', (e) => { if (e.target.matches('input[type=range]')) pushHistory(); });
document.addEventListener('keydown', (e) => {
  if (e.target.matches('input[type=range]') && !e.repeat && RANGE_KEYS.has(e.key)) { pushHistory(); return; }
  if ((e.metaKey || e.ctrlKey) && !e.target.matches('input,textarea,select')) {
    const key = e.key.toLowerCase();
    if (key === 'z' && !e.shiftKey) { e.preventDefault(); $('undo').click(); }
    else if ((key === 'z' && e.shiftKey) || key === 'y') {
      const r = history.redo(S);
      syncUndo();
      if (!r) return;
      e.preventDefault();
      r.step = S.step; S = r;
      clearLimitNote();
      renderShape(); syncNonShapeControls(); update(); goStep(S.step, false);
    }
  }
});
document.addEventListener('change', (e) => {
  const t = e.target;
  if (t.dataset.k && PRINT.some((q) => q[0] === t.dataset.k)) renderTiles();
  if (t.dataset.r) {
    const def = ROBOT.find((q) => q[0] === t.dataset.r)?.[2] ?? 0;
    const v = clampRobot(t.dataset.r, t.value, def);
    S.robot[t.dataset.r] = v;
    t.value = v;
    update();
  }
});
document.addEventListener('input', (e) => {
  const t = e.target;
  if (t.dataset.k) {
    const k = t.dataset.k, isPrint = PRINT.some((q) => q[0] === k);
    const obj = isPrint ? S.print : S.shape[S.type];
    const q = [...TYPES[S.type].p, ...PRINT].find((q) => q[0] === k);
    const row = t.closest('.row');
    document.querySelectorAll('.row.limit').forEach((r) => { if (r !== row) r.classList.remove('limit'); });
    const u = scale(q), want = +t.value;
    const res = isPrint ? { value: want * u.f, built: null, blockedBy: [] } : printableValue(obj, k, want, u);
    const v = res.value;
    const held = Math.abs(v - want * u.f) > 1e-6; // stopped at the printable limit
    obj[k] = v;
    if (held) t.value = +(v / u.f).toFixed(4);
    if (row) row.classList.toggle('limit', held);
    const shown = show(q, v);
    $('o-' + t.dataset.k).textContent = shown;
    const noteEl = $('limitNote');
    if (!isPrint && noteEl) noteEl.textContent = held ? limitMessage(k, shown, res.blockedBy) : '';
    t.setAttribute('aria-valuetext', held ? `${spoken(q, v)}, at printing limit` : spoken(q, v));
    update(res.built);
  }
  if (t.dataset.r) {
    const def = ROBOT.find((q) => q[0] === t.dataset.r)?.[2] ?? 0;
    const v = clampRobot(t.dataset.r, t.value, def);
    if (v !== S.robot[t.dataset.r]) { pushHistory(); S.robot[t.dataset.r] = v; update(); }
  }
  if (t.name === 'mat') { pushHistory(); S.mat = +t.value; update(); }
});
document.addEventListener('click', (e) => {
  if (e.target.closest('#openStudioFromCheck')) { openStudio(); return; }
  const f = e.target.closest('button.fix[data-focus]');
  if (f) {
    goStep(1, false);
    const s = $('s-' + f.dataset.focus);
    openGroupOf(s);
    if (s) { s.scrollIntoView({ block: 'center', behavior: 'smooth' }); s.focus({ preventScroll: true }); }
    return;
  }
  const g = e.target.closest('[data-go]');
  if (g) { goStep(+g.dataset.go); return; }
  const sg = e.target.closest('[data-sub-go]');
  if (sg) { sub = +sg.dataset.subGo; renderSub(); }
});
$('shape').addEventListener('toggle', (e) => { const d = e.target; if (d.matches('details.group')) groupOpen[S.type + ':' + d.dataset.g] = d.open; }, true);
$('studio').addEventListener('toggle', () => { if ($('studio').open) renderKrlPreview(); });
$('types').addEventListener('click', (e) => {
  const b = e.target.closest('.tile');
  if (!b || b.dataset.t === S.type) return;
  pushHistory(); clearLimitNote(); S.type = b.dataset.t; renderShape(); syncTiles(); update();
});
$('back').onclick = () => { if (S.step === 3 && sub > 0) { sub -= 1; renderSub(); } else goStep(S.step - 1); };
$('next').onclick = () => goStep(S.step + 1);
$('checkout').onclick = () => {
  if (S.step < 3) { sub = 0; goStep(3); return; }
  if (sub === 0) { sub = 1; renderSub(); $('delivery').elements.name.focus(); }
  else if (sub === 1) $('delivery').requestSubmit();
  else pay();
};
if (delivery) {
  const f = $('delivery');
  for (const [k, v] of Object.entries(delivery)) if (f.elements[k]) f.elements[k].value = v;
}
function fieldErrorText(el) {
  const name = el.labels[0]?.firstChild?.textContent?.trim() || el.name;
  if (el.validity.valueMissing) return `Enter your ${name.toLowerCase()}.`;
  if (el.validity.typeMismatch && el.type === 'email') return 'Enter a valid email address (for example, name@domain.com).';
  return `Check ${name.toLowerCase()}.`;
}
$('delivery').addEventListener('input', (e) => {
  const el = e.target;
  if (el.matches('input[aria-invalid="true"]')) {
    el.setAttribute('aria-invalid', 'false');
    const err = $('err-' + el.name);
    if (err) err.textContent = '';
  }
});
$('delivery').addEventListener('submit', (e) => {
  e.preventDefault();
  const f = e.target;
  f.querySelectorAll('input').forEach((el) => { el.value = el.value.trim(); });
  const bad = [...f.elements].filter((el) => el.name && !el.checkValidity());
  f.querySelectorAll('input').forEach((el) => {
    const invalid = bad.includes(el);
    el.setAttribute('aria-invalid', String(invalid));
    const err = $('err-' + el.name);
    if (err) err.textContent = invalid ? fieldErrorText(el) : '';
  });
  if (bad.length) {
    $('formErr').textContent = `Please check ${joinList(bad.map((el) => el.labels[0].firstChild.textContent.trim().toLowerCase()), 'and')}.`;
    bad[0].focus();
    return;
  }
  $('formErr').textContent = '';
  delivery = Object.fromEntries(new FormData(f));
  try { sessionStorage.setItem('rfc-delivery', JSON.stringify(delivery)); } catch (err) { /* ignore */ }
  sent = false; $('payNote').textContent = '';
  sub = 2; renderSub(); renderPaySummary(); $('checkout').focus();
});
function order() {
  return {
    design: designCode(designParam()), link: designLink(), model: S.type, piece: TYPES[S.type].name, size: `${sizeText()} (${sizeMm()})`, shape: S.shape[S.type],
    material: `${MATS[S.mat][4]} (${MATS[S.mat][0]})`, estimate: E.total, estimateText: money(E.total), currency: E.currency, delivery,
  };
}
async function pay() {
  if (!paymentConnected()) {
    location.href = orderEmail(order());
    sent = true;
    $('payNote').textContent = `Your email app should now open with the request filled in; press send there to place it. If nothing opened, use "Copy full order email" above and send it to ${ORDER.email}.`;
    renderDock();
    return;
  }
  $('checkout').disabled = true;
  $('payNote').textContent = 'Opening the payment page…';
  const res = await startPayment(order());
  if (!res.ok) { $('payNote').textContent = res.message; $('checkout').disabled = false; }
}
$('reset').onclick = () => { pushHistory(); clearLimitNote(); S.shape[S.type] = defaults(S.type); renderShape(); update(); };
$('undo').onclick = () => {
  const h = history.pop(S);
  syncUndo();
  if (!h) return;
  h.step = S.step;
  S = h;
  clearLimitNote();
  renderShape();
  syncNonShapeControls();
  update();
  goStep(S.step, false);
};
$('rand').onclick = () => {
  const P = S.shape[S.type], keep = { ...P };
  let built = null;
  for (let tries = 0; tries < 40; tries++) { // only ever land on a printable form
    TYPES[S.type].p.forEach(([k, , mn, mx, , st]) => {
      if (k === 'H' || k === 'L') return;
      const v = Math.min(mx, Math.max(mn, Math.round((mn + Math.random() * (mx - mn)) / st) * st));
      P[k] = +v.toFixed(4);
    });
    const cand = build(S);
    if (checksOk(cand, S)) { built = cand; break; }
    Object.assign(P, keep);
  }
  if (!built) return;
  const next = { ...P };
  Object.assign(P, keep);
  pushHistory();
  Object.assign(P, next);
  clearLimitNote();
  renderShape(); update(built);
};
$('studioLink').onclick = (e) => { e.preventDefault(); openStudio(); };

async function copy(txt, label, out) {
  try { await navigator.clipboard.writeText(txt); out.textContent = label + ' copied.'; return true; }
  catch (e) { out.textContent = 'Copy was blocked here; select the text in the box instead.'; return false; }
}
$('copyk').onclick = async () => { const l = krl(G, S); const t = l.join('\r\n'); if (!(await copy(t, `Program (${fmt(l.length)} lines)`, $('copied')))) $('krl').textContent = t.slice(0, 200000); };
$('copyc').onclick = async () => { const t = csv(G, S); if (!(await copy(t, 'Toolpath CSV', $('copied')))) $('krl').textContent = t.slice(0, 200000); };
$('copyEmail').onclick = () => {
  const o = order();
  const full = `To: ${ORDER.email}\r\nSubject: Order request: ${o.piece}, ${o.design}\r\n\r\n${orderEmailBody(o)}`;
  copy(full, 'Order email', $('orderCopied'));
};
$('copyOrder').onclick = () => copy(designLink(), 'Design link', $('orderCopied'));
$('copylink').onclick = () => copy(designLink(), 'Design link', $('copied'));

// a shared link opens on the shape step; reopening your own page keeps the step you were on
const saved = designParam();
const fromLink = readLink() && designParam() !== saved;
renderControls();
syncUndo();
update();
goStep(fromLink ? 1 : S.step, false);

// 3D view loads separately so the rest of the page works without it.
import('./viewer.js')
  .then(({ createViewer }) => {
    $('loading').remove(); draw3d = createViewer($('view')); draw3d(G, S);
    $('stageControls').hidden = false;
    const m = $('measure');
    m.onclick = () => { const on = m.getAttribute('aria-pressed') !== 'true'; m.setAttribute('aria-pressed', String(on)); draw3d.measurements(on); };
    $('resetView').onclick = () => draw3d.resetView();
  })
  .catch((err) => {
    console.error(err);
    flat = true;
    $('loading').className = 'flat-note';
    $('loading').textContent = "2D side view: the 3D preview isn't available right now.";
    update();
  });
