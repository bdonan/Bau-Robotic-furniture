// viewer.js — the Three.js 3D view. Loaded from a CDN (needs internet).
// Pinned to r128 so the API matches this code.
import * as THREE from 'https://cdn.jsdelivr.net/npm/three@0.128.0/build/three.module.js';
import { OrbitControls } from 'https://cdn.jsdelivr.net/npm/three@0.128.0/examples/jsm/controls/OrbitControls.js';
import { MATS } from './models.js';
import { len } from './units.js';
import { triangulate2D } from './shape-utils.js';

/** Create the viewer inside `view`; returns draw(G, S) to redraw the piece. */
export function createViewer(view) {
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(2, devicePixelRatio));
  renderer.domElement.tabIndex = 0;
  renderer.domElement.setAttribute('role', 'img');
  renderer.domElement.setAttribute('aria-label', 'Interactive 3D furniture preview. Use arrow keys to rotate, plus or minus to zoom, 0 to reset view.');
  view.prepend(renderer.domElement);

  const scene = new THREE.Scene();
  const cam = new THREE.PerspectiveCamera(35, 1, 10, 40000);
  cam.position.set(1400, 1000, 1600);
  const ctl = new OrbitControls(cam, renderer.domElement);
  ctl.enableDamping = true;
  ctl.minDistance = 200;
  ctl.maxDistance = 16000;
  ctl.maxPolarAngle = Math.PI * 0.495;
  ctl.target.set(0, 220, 0);

  scene.add(new THREE.HemisphereLight(0xffffff, 0x8a8f96, 0.75));
  const sun = new THREE.DirectionalLight(0xffffff, 0.85);
  sun.position.set(900, 1600, 700);
  scene.add(sun);

  // a flat ground in the panel tone, following light / dark mode; the red bed outline is the only drawn line
  const dark = matchMedia('(prefers-color-scheme: dark)');
  const ground = new THREE.Mesh(new THREE.CircleGeometry(14000, 64), new THREE.MeshBasicMaterial({ color: 0xf2f1ed }));
  ground.rotation.x = -Math.PI / 2;
  ground.position.y = -1;
  scene.add(ground);

  // reusable materials so slider drags never leak GPU shaders or materials
  const meshMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5, metalness: 0, side: THREE.DoubleSide });
  const bedMat = new THREE.LineBasicMaterial({ color: 0xd62828 });

  // dimension rulers, planner style: width and depth along the floor, height up one side, each with a label
  const ink = new THREE.LineBasicMaterial({ color: 0x111111 });
  const rulerPos = new Float32Array(9 * 2 * 3); // 3 rulers × (line + 2 end ticks) × 2 ends
  const rulerGeo = new THREE.BufferGeometry();
  rulerGeo.setAttribute('position', new THREE.BufferAttribute(rulerPos, 3));
  const rulers = new THREE.LineSegments(rulerGeo, ink);
  rulers.frustumCulled = false;
  scene.add(rulers);
  const labelBox = document.createElement('div');
  labelBox.className = 'dims';
  labelBox.setAttribute('aria-hidden', 'true'); // the same sizes are in the page text
  view.append(labelBox);
  const labels = ['w', 'd', 'h'].map((k) => { const el = document.createElement('span'); el.className = 'dim dim-' + k; labelBox.append(el); return el; });
  const lastTransform = ['', '', ''];

  let box = null, showDims = true;
  let viewW = 0, viewH = 0;
  let rafId = 0, dragging = false;

  const isDark = () => {
    const t = document.documentElement.dataset.theme;
    return t === 'dark' || (t !== 'light' && dark.matches);
  };
  const tone = () => {
    const d = isDark();
    ground.material.color.set(d ? 0x1b1b1a : 0xf2f1ed);
    ink.color.set(d ? 0xf1f0ec : 0x111111);
    requestRender();
  };
  dark.addEventListener('change', tone);
  new MutationObserver(tone).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });

  let mesh = null, bed = null, bedKey = '', framed = null;
  const size = () => {
    const w = view.clientWidth, h = view.clientHeight;
    if (!w || !h) return;
    viewW = w; viewH = h;
    renderer.setSize(w, h, false);
    cam.aspect = w / h;
    cam.updateProjectionMatrix();
    requestRender();
  };
  new ResizeObserver(size).observe(view);

  // place the rulers on the sides facing the camera, so they never hide behind the piece
  const v3 = new THREE.Vector3(), _c = new THREE.Vector3(), _sz = new THREE.Vector3();
  const putSeg = (j, x0, y0, z0, x1, y1, z1) => {
    const o = j * 6;
    rulerPos[o] = x0; rulerPos[o + 1] = y0; rulerPos[o + 2] = z0;
    rulerPos[o + 3] = x1; rulerPos[o + 4] = y1; rulerPos[o + 5] = z1;
  };
  function placeRulers() {
    rulers.visible = !!box && showDims;
    labelBox.hidden = !rulers.visible;
    if (!rulers.visible || !viewW || !viewH) return;
    const { min, max } = box;
    box.getCenter(_c);
    box.getSize(_sz);
    const r = Math.max(_sz.x, _sz.y, _sz.z), gap = Math.max(40, r * 0.09), tick = Math.max(20, r * 0.035);
    const sx = cam.position.x >= _c.x ? 1 : -1, sz2 = cam.position.z >= _c.z ? 1 : -1;
    const xF = (sx > 0 ? max.x : min.x) + sx * gap, zF = (sz2 > 0 ? max.z : min.z) + sz2 * gap;
    const zB = (sz2 > 0 ? min.z : max.z), y0 = min.y + 2;
    // width: along x, in front
    putSeg(0, min.x, y0, zF, max.x, y0, zF);
    putSeg(1, min.x, y0, zF - tick, min.x, y0, zF + tick);
    putSeg(2, max.x, y0, zF - tick, max.x, y0, zF + tick);
    // depth: along z, on the near side
    putSeg(3, xF, y0, min.z, xF, y0, max.z);
    putSeg(4, xF - tick, y0, min.z, xF + tick, y0, min.z);
    putSeg(5, xF - tick, y0, max.z, xF + tick, y0, max.z);
    // height: straight up at the far end of the depth ruler
    putSeg(6, xF, min.y, zB, xF, max.y, zB);
    putSeg(7, xF - tick, min.y, zB, xF + tick, min.y, zB);
    putSeg(8, xF - tick, max.y, zB, xF + tick, max.y, zB);
    rulerGeo.attributes.position.needsUpdate = true;

    const project = (j, mx, my, mz) => {
      v3.set(mx, my, mz).project(cam);
      const el = labels[j];
      const hide = v3.z > 1;
      if (el.hidden !== hide) el.hidden = hide;
      if (!hide) {
        const tf = `translate(${(((v3.x + 1) / 2) * viewW).toFixed(1)}px, ${(((1 - v3.y) / 2) * viewH).toFixed(1)}px) translate(-50%, -50%)`;
        if (lastTransform[j] !== tf) { lastTransform[j] = tf; el.style.transform = tf; }
      }
    };
    project(0, _c.x, y0, zF);
    project(1, xF, y0, _c.z);
    project(2, xF, _c.y, zB);
  }

  // Render on demand: animate smoothly while orbiting/damping, then idle at 0% GPU/CPU.
  function renderFrame() {
    rafId = 0;
    const moved = ctl.update();
    placeRulers();
    renderer.render(scene, cam);
    if (moved || dragging) requestRender();
  }
  function requestRender() {
    if (!rafId) rafId = requestAnimationFrame(renderFrame);
  }
  ctl.addEventListener('change', requestRender);
  ctl.addEventListener('start', () => { dragging = true; requestRender(); });
  ctl.addEventListener('end', () => { dragging = false; requestRender(); });

  const sph = new THREE.Spherical(), offVec = new THREE.Vector3();
  function frameCamera() {
    if (!box) return;
    box.getCenter(_c);
    box.getSize(_sz);
    const vFov = (cam.fov * Math.PI) / 180;
    const hFov = 2 * Math.atan(Math.tan(vFov / 2) * (cam.aspect || 1));
    const radius = _sz.length() * 0.5;
    const dist = (radius * 1.45) / Math.sin(Math.min(vFov, hFov) / 2);
    ctl.maxDistance = Math.max(12000, dist * 2.5);
    ctl.target.copy(_c);
    cam.position.copy(_c).add(new THREE.Vector3(1400, 1000, 1600).normalize().multiplyScalar(dist));
    ctl.update();
    requestRender();
  }
  renderer.domElement.addEventListener('keydown', (e) => {
    const k = e.key;
    if (k === '0') { e.preventDefault(); frameCamera(); return; }
    if (!['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', '+', '=', '-'].includes(k)) return;
    e.preventDefault();
    offVec.copy(cam.position).sub(ctl.target);
    sph.setFromVector3(offVec);
    if (k === 'ArrowLeft') sph.theta -= 0.14;
    if (k === 'ArrowRight') sph.theta += 0.14;
    if (k === 'ArrowUp') sph.phi = Math.max(0.12, sph.phi - 0.1);
    if (k === 'ArrowDown') sph.phi = Math.min(ctl.maxPolarAngle, sph.phi + 0.1);
    if (k === '+' || k === '=') sph.radius = Math.max(ctl.minDistance, sph.radius * 0.88);
    if (k === '-') sph.radius = Math.min(ctl.maxDistance, sph.radius * 1.14);
    offVec.setFromSpherical(sph);
    cam.position.copy(ctl.target).add(offVec);
    ctl.update();
    requestRender();
  });

  tone();
  size();

  function draw(G, S) {
    if (mesh) { scene.remove(mesh); mesh.geometry.dispose(); mesh = null; }

    const L = G.loops, K = L.length, n = L[0].length;
    const prof = G.kind === 'profile';
    const upCap = !prof && !!G.capped;
    const endCaps = prof && !!G.closedEnds;
    const tris0 = endCaps ? triangulate2D(L[0]) : null;
    const tris1 = endCaps ? triangulate2D(L[K - 1]) : null;
    const V = K * n + (upCap ? n * 2 + 1 : 0) + (endCaps ? n * 4 : 0);
    const triCount = (K - 1) * n * 2 + (upCap ? n * 3 : 0) + (endCaps ? n * 4 + (tris0.length + tris1.length) / 3 : 0);
    const pos = new Float32Array(V * 3), col = new Float32Array(V * 3);
    const idx = V <= 65535 ? new Uint16Array(triCount * 3) : new Uint32Array(triCount * 3);
    const base = new THREE.Color(MATS[S.mat][2]);
    const off = prof ? (G.mx[2] + G.mn[2]) / 2 : 0;
    const top = G.mx[2]; // capped upright pieces print seat-down; flip them back so the solid top is up

    let ti = 0;
    for (let k = 0; k < K; k++) {
      const Lp = L[k], s = k % 2 ? 0.86 : 1; // alternate layer shading shows print lines
      const r = base.r * s, g_ = base.g * s, b_ = base.b * s;
      const row = k * n, nextRow = (k + 1) * n;
      for (let i = 0; i < n; i++) {
        const p = Lp[i], j = (row + i) * 3;
        // print frame -> world: upright pieces stand on z; side-printed pieces lie along world X
        if (prof) { pos[j] = p[2] - off; pos[j + 1] = p[1]; pos[j + 2] = p[0]; }
        else { pos[j] = p[0]; pos[j + 1] = upCap ? top - p[2] : p[2]; pos[j + 2] = p[1]; }
        col[j] = r; col[j + 1] = g_; col[j + 2] = b_;
        if (k < K - 1) {
          const ni = i + 1 < n ? i + 1 : 0;
          const a = row + i, b = row + ni, c = nextRow + ni, d = nextRow + i;
          idx[ti++] = a; idx[ti++] = b; idx[ti++] = c;
          idx[ti++] = a; idx[ti++] = c; idx[ti++] = d;
        }
      }
    }

    if (upCap) {
      // the solid top: vertical rim band + unshared flat disc vertices so the 90° seat edge stays crisp
      const r0 = K * n, f0 = r0 + n, c0 = f0 + n;
      const capTop = top - G.cap[0][2];
      const L0 = L[0];
      for (let i = 0; i < n; i++) {
        const p = L0[i], jr = (r0 + i) * 3, jf = (f0 + i) * 3;
        pos[jr] = p[0]; pos[jr + 1] = capTop; pos[jr + 2] = p[1];
        pos[jf] = p[0]; pos[jf + 1] = capTop; pos[jf + 2] = p[1];
        col[jr] = base.r; col[jr + 1] = base.g; col[jr + 2] = base.b;
        col[jf] = base.r; col[jf + 1] = base.g; col[jf + 2] = base.b;
        const ni = i + 1 < n ? i + 1 : 0;
        idx[ti++] = i; idx[ti++] = ni; idx[ti++] = r0 + ni;
        idx[ti++] = i; idx[ti++] = r0 + ni; idx[ti++] = r0 + i; // band from seat edge down to the wall
        idx[ti++] = c0; idx[ti++] = f0 + i; idx[ti++] = f0 + ni; // crisp flat top disc
      }
      pos[c0 * 3] = 0; pos[c0 * 3 + 1] = capTop; pos[c0 * 3 + 2] = 0;
      col[c0 * 3] = base.r; col[c0 * 3 + 1] = base.g; col[c0 * 3 + 2] = base.b;
    }

    if (endCaps) {
      // solid flat end faces at both ends of a side-printed piece, with crisp 90° edges
      const x0 = G.mn[2] - off, x1 = G.mx[2] - off;
      const r0 = K * n, r1 = r0 + n, f0 = r1 + n, f1 = f0 + n;
      const L0 = L[0], LK = L[K - 1], lastRow = (K - 1) * n;
      for (let i = 0; i < n; i++) {
        const p0 = L0[i], p1 = LK[i], ni = i + 1 < n ? i + 1 : 0;
        const j0 = (r0 + i) * 3, j1 = (r1 + i) * 3, k0 = (f0 + i) * 3, k1 = (f1 + i) * 3;
        pos[j0] = x0; pos[j0 + 1] = p0[1]; pos[j0 + 2] = p0[0];
        pos[k0] = x0; pos[k0 + 1] = p0[1]; pos[k0 + 2] = p0[0];
        pos[j1] = x1; pos[j1 + 1] = p1[1]; pos[j1 + 2] = p1[0];
        pos[k1] = x1; pos[k1 + 1] = p1[1]; pos[k1 + 2] = p1[0];
        col[j0] = base.r; col[j0 + 1] = base.g; col[j0 + 2] = base.b;
        col[k0] = base.r; col[k0 + 1] = base.g; col[k0 + 2] = base.b;
        col[j1] = base.r; col[j1 + 1] = base.g; col[j1 + 2] = base.b;
        col[k1] = base.r; col[k1 + 1] = base.g; col[k1 + 2] = base.b;
        // bands closing the tiny cap-thickness step from the outer wall to each flat end plane
        idx[ti++] = r0 + i; idx[ti++] = r0 + ni; idx[ti++] = ni;
        idx[ti++] = r0 + i; idx[ti++] = ni; idx[ti++] = i;
        idx[ti++] = lastRow + i; idx[ti++] = lastRow + ni; idx[ti++] = r1 + ni;
        idx[ti++] = lastRow + i; idx[ti++] = r1 + ni; idx[ti++] = r1 + i;
      }
      for (let t = 0; t < tris0.length; t += 3) {
        idx[ti++] = f0 + tris0[t]; idx[ti++] = f0 + tris0[t + 1]; idx[ti++] = f0 + tris0[t + 2];
      }
      for (let t = 0; t < tris1.length; t += 3) {
        idx[ti++] = f1 + tris1[t]; idx[ti++] = f1 + tris1[t + 2]; idx[ti++] = f1 + tris1[t + 1];
      }
    }

    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    g.setIndex(new THREE.BufferAttribute(idx, 1));
    g.computeVertexNormals();
    mesh = new THREE.Mesh(g, meshMat);
    scene.add(mesh);

    // rulers measure the piece as it stands
    g.computeBoundingBox();
    box = g.boundingBox.clone();
    box.getSize(_sz);
    labels[0].textContent = len(_sz.x);
    labels[1].textContent = len(_sz.z);
    labels[2].textContent = len(_sz.y);

    // frame the piece when the model changes, respecting both vertical and horizontal FOV
    if (framed !== S.type) {
      framed = S.type;
      frameCamera();
    }

    const wantBedKey = prof ? '' : `${S.robot.bx}x${S.robot.by}`;
    if (wantBedKey !== bedKey) {
      if (bed) { scene.remove(bed); bed.geometry.dispose(); bed = null; }
      bedKey = wantBedKey;
      if (wantBedKey) {
        const plane = new THREE.PlaneGeometry(S.robot.bx, S.robot.by);
        bed = new THREE.LineSegments(new THREE.EdgesGeometry(plane), bedMat);
        plane.dispose();
        bed.rotation.x = -Math.PI / 2;
        bed.position.y = 1;
        scene.add(bed);
      }
    }
    requestRender();
  }
  draw.measurements = (on) => { showDims = on; requestRender(); };
  draw.resetView = frameCamera;
  return draw;
}
