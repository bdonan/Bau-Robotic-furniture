// viewer.js — the Three.js 3D view. Loaded from a CDN (needs internet).
// Pinned to r128 so the API matches this code.
import * as THREE from 'https://cdn.jsdelivr.net/npm/three@0.128.0/build/three.module.js';
import { OrbitControls } from 'https://cdn.jsdelivr.net/npm/three@0.128.0/examples/jsm/controls/OrbitControls.js';
import { MATS } from './models.js';

/** Create the viewer inside `view`; returns draw(G, S) to redraw the piece. */
export function createViewer(view) {
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(2, devicePixelRatio));
  view.prepend(renderer.domElement);

  const scene = new THREE.Scene();
  const cam = new THREE.PerspectiveCamera(35, 1, 10, 20000);
  cam.position.set(1400, 1000, 1600);
  const ctl = new OrbitControls(cam, renderer.domElement);
  ctl.enableDamping = true;
  ctl.target.set(0, 220, 0);

  scene.add(new THREE.HemisphereLight(0xffffff, 0x8a8f96, 0.75));
  const sun = new THREE.DirectionalLight(0xffffff, 0.85);
  sun.position.set(900, 1600, 700);
  scene.add(sun);
  const grid = new THREE.GridHelper(3000, 30, 0x9aa0a8, 0xc7cbd0);
  grid.material.transparent = true;
  grid.material.opacity = 0.45;
  scene.add(grid);

  let mesh = null, bed = null;
  const size = () => {
    const w = view.clientWidth, h = view.clientHeight;
    renderer.setSize(w, h, false);
    cam.aspect = w / h;
    cam.updateProjectionMatrix();
  };
  new ResizeObserver(size).observe(view);
  size();

  (function loop() { requestAnimationFrame(loop); ctl.update(); renderer.render(scene, cam); })();

  return function draw(G, S) {
    if (mesh) { scene.remove(mesh); mesh.geometry.dispose(); mesh.material.dispose(); }
    if (bed) { scene.remove(bed); bed.geometry.dispose(); bed = null; }

    const L = G.loops, K = L.length, n = L[0].length;
    const pos = new Float32Array(K * n * 3), col = new Float32Array(K * n * 3), idx = [];
    const base = new THREE.Color(MATS[S.mat][2]);
    const prof = G.kind === 'profile';
    const off = prof ? (G.mx[2] + G.mn[2]) / 2 : 0;

    L.forEach((Lp, k) => Lp.forEach((p, i) => {
      const j = (k * n + i) * 3;
      // print frame -> world: upright pieces stand on z; side-printed pieces lie along world X
      if (prof) { pos[j] = p[2] - off; pos[j + 1] = p[1]; pos[j + 2] = p[0]; }
      else { pos[j] = p[0]; pos[j + 1] = p[2]; pos[j + 2] = p[1]; }
      const s = k % 2 ? 0.86 : 1; // alternate layer shading shows print lines
      col[j] = base.r * s; col[j + 1] = base.g * s; col[j + 2] = base.b * s;
      if (k < K - 1) {
        const a = k * n + i, b = k * n + ((i + 1) % n), c = (k + 1) * n + ((i + 1) % n), d = (k + 1) * n + i;
        idx.push(a, b, c, a, c, d);
      }
    }));

    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    g.setIndex(idx);
    g.computeVertexNormals();
    mesh = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5, metalness: 0, side: THREE.DoubleSide }));
    scene.add(mesh);

    if (!prof) {
      const R = S.robot;
      bed = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.PlaneGeometry(R.bx, R.by)), new THREE.LineBasicMaterial({ color: 0xff5f00 }));
      bed.rotation.x = -Math.PI / 2;
      bed.position.y = 1;
      scene.add(bed);
    }
  };
}
