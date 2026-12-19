// ─────────────────────────────────────────────────────────────
// TANDEM — carte 3D isométrique stylisée de Bruxelles (Three.js)
// 1 km = 10 unités. x = est, z = sud.
// ─────────────────────────────────────────────────────────────
import * as THREE from 'three';
import { MapControls } from '../vendor/MapControls.js';
import { PARKS, WATER, CANAL, PENTAGON, ROUTES } from './data.js';

const K = 10;
const COL = {
  bg: 0xf1efe8, plate: 0xe7e8e3, side: 0xd5d7d0, walk: 0xf8f8f5, building: 0xf4f4f1,
  park: 0x45f2a8, forest: 0x2fd98f, water: 0x9fdcff, canal: 0x8ccff7,
  tree: 0x2fe39a, trunk: 0xf0702c, ring: 0xfafaf6,
};

// distance point → segment (km)
function segDist(px, pz, ax, az, bx, bz) {
  const dx = bx - ax, dz = bz - az;
  const t = Math.max(0, Math.min(1, ((px - ax) * dx + (pz - az) * dz) / (dx * dx + dz * dz || 1)));
  return Math.hypot(px - (ax + t * dx), pz - (az + t * dz));
}
const nearLine = (x, z, pts, d) => pts.some((p, i) => i && segDist(x, z, pts[i - 1][0], pts[i - 1][1], p[0], p[1]) < d);
function inPoly(x, z, poly) {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, zi] = poly[i], [xj, zj] = poly[j];
    if (zi > z !== zj > z && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) inside = !inside;
  }
  return inside;
}
function rnd(seed) { let a = seed; return () => { a = (a * 16807) % 2147483647; return (a - 1) / 2147483646; }; }

function shapeMesh(poly, height, color, y = 0) {
  const s = new THREE.Shape(poly.map(([x, z]) => new THREE.Vector2(x * K, z * K)));
  const g = new THREE.ExtrudeGeometry(s, { depth: height, bevelEnabled: false, curveSegments: 18 });
  g.rotateX(Math.PI / 2);          // extrusion vers le bas → on remonte
  g.translate(0, y + height, 0);
  const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color, roughness: 0.9 }));
  m.receiveShadow = true;
  return m;
}

function ribbon(pts, width, color, y) {
  const group = new THREE.Group();
  const mat = new THREE.MeshStandardMaterial({ color, roughness: 0.6 });
  for (let i = 1; i < pts.length; i++) {
    const [ax, az] = pts[i - 1], [bx, bz] = pts[i];
    const len = Math.hypot(bx - ax, bz - az) * K;
    const box = new THREE.Mesh(new THREE.BoxGeometry(len, 0.12, width), mat);
    box.position.set(((ax + bx) / 2) * K, y, ((az + bz) / 2) * K);
    box.rotation.y = -Math.atan2(bz - az, bx - ax);
    box.receiveShadow = true;
    group.add(box);
    const j = new THREE.Mesh(new THREE.CylinderGeometry(width / 2, width / 2, 0.12, 16), mat);
    j.position.set(bx * K, y, bz * K);
    group.add(j);
  }
  return group;
}

export function createMap(container, { statusOf, onSelect, colors }) {
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(2, devicePixelRatio || 1));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.setClearColor(COL.bg);
  container.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  const W = () => container.clientWidth, H = () => container.clientHeight;
  const frustum = 70;
  const cam = new THREE.OrthographicCamera(-1, 1, 1, -1, -500, 1000);
  const dir = new THREE.Vector3(0.9, 1.25, 1.1).normalize();
  cam.position.copy(dir.clone().multiplyScalar(300));
  cam.zoom = 0.95;

  // Lumières
  scene.add(new THREE.HemisphereLight(0xffffff, 0xcfd6cf, 1.6));
  const sun = new THREE.DirectionalLight(0xffffff, 2.2);
  sun.position.set(-60, 120, 40);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -90, right: 90, top: 90, bottom: -90, near: 1, far: 400 });
  sun.shadow.bias = -0.0008;
  sun.shadow.normalBias = 0.04;
  sun.target.position.set(10, 0, 5);
  scene.add(sun, sun.target);

  // Socle (plateau arrondi avec tranche, comme une maquette)
  const bounds = { x0: -4.6, x1: 6.6, z0: -6.3, z1: 7.8 };
  const plate = new THREE.Shape();
  const r = 6, X0 = bounds.x0 * K, X1 = bounds.x1 * K, Z0 = bounds.z0 * K, Z1 = bounds.z1 * K;
  plate.moveTo(X0 + r, Z0); plate.lineTo(X1 - r, Z0); plate.quadraticCurveTo(X1, Z0, X1, Z0 + r);
  plate.lineTo(X1, Z1 - r); plate.quadraticCurveTo(X1, Z1, X1 - r, Z1); plate.lineTo(X0 + r, Z1);
  plate.quadraticCurveTo(X0, Z1, X0, Z1 - r); plate.lineTo(X0, Z0 + r); plate.quadraticCurveTo(X0, Z0, X0 + r, Z0);
  const pg = new THREE.ExtrudeGeometry(plate, { depth: 4, bevelEnabled: true, bevelSize: 0.8, bevelThickness: 0.8, bevelSegments: 4 });
  pg.rotateX(Math.PI / 2); pg.translate(0, -0.8, 0);
  const plateMesh = new THREE.Mesh(pg, [new THREE.MeshStandardMaterial({ color: COL.plate, roughness: 1 }), new THREE.MeshStandardMaterial({ color: COL.side, roughness: 1 })]);
  plateMesh.receiveShadow = true;
  scene.add(plateMesh);

  // Parcs, forêt, eau, canal, petite ceinture
  PARKS.forEach((p) => scene.add(shapeMesh(p.shape, 0.35, p.forest ? COL.forest : COL.park, 0)));
  WATER.forEach((w) => scene.add(shapeMesh(w.shape, 0.38, COL.water, 0.02)));
  scene.add(ribbon(CANAL, 1.1, COL.canal, 0.2));
  scene.add(ribbon(PENTAGON, 0.9, COL.ring, 0.12));

  // ─── Bâtiments (InstancedMesh) ───
  const R = rnd(42);
  const allRoutePts = ROUTES.map((rt) => rt.path);
  const boxes = [], walks = [];
  const pitch = 0.2;
  for (let x = bounds.x0 + 0.25; x < bounds.x1 - 0.2; x += pitch) {
    for (let z = bounds.z0 + 0.25; z < bounds.z1 - 0.2; z += pitch) {
      const cx = x + pitch / 2, cz = z + pitch / 2;
      const gi = Math.round((x - bounds.x0) / pitch), gj = Math.round((z - bounds.z0) / pitch);
      if (gi % 6 === 0 || gj % 7 === 0) continue;
      if (PARKS.some((p) => inPoly(cx, cz, p.shape)) || WATER.some((w) => inPoly(cx, cz, w.shape))) continue;
      if (nearLine(cx, cz, CANAL, 0.13)) continue;
      if (nearLine(cx, cz, PENTAGON, 0.06)) continue;
      if (allRoutePts.some((pts) => nearLine(cx, cz, pts, 0.07))) continue;
      const dist = Math.hypot(cx - 0.3, cz - 0.3);
      const density = dist < 1.6 ? 0.96 : dist < 3.5 ? 0.82 : 0.55;
      if (R() > density) continue;
      // trottoir / îlot
      walks.push([cx, cz]);
      const n = 1 + Math.floor(R() * 3);
      for (let k = 0; k < n; k++) {
        const w = 0.05 + R() * 0.08, d = 0.05 + R() * 0.08;
        const ox = (R() - 0.5) * (0.15 - w), oz = (R() - 0.5) * (0.15 - d);
        let hgt = (dist < 1.4 ? 0.9 : dist < 3 ? 0.6 : 0.4) + R() * (dist < 1.4 ? 1.6 : 0.8);
        // quartier des tours (gare du Nord) et quartier européen
        if (Math.hypot(cx - 0.35, cz + 1.25) < 0.45 && R() > 0.5) hgt += 2.5 + R() * 3;
        if (Math.hypot(cx - 2.1, cz - 0.4) < 0.4 && R() > 0.6) hgt += 1.5 + R() * 1.5;
        boxes.push([cx + ox, cz + oz, w, d, hgt]);
      }
    }
  }
  const dummy = new THREE.Object3D();
  const bGeo = new THREE.BoxGeometry(1, 1, 1); bGeo.translate(0, 0.5, 0);
  const bMesh = new THREE.InstancedMesh(bGeo, new THREE.MeshStandardMaterial({ color: COL.building, roughness: 0.85 }), boxes.length);
  boxes.forEach(([x, z, w, d, hh], i) => {
    dummy.position.set(x * K, 0.1, z * K); dummy.scale.set(w * K, hh, d * K); dummy.rotation.set(0, 0, 0);
    dummy.updateMatrix(); bMesh.setMatrixAt(i, dummy.matrix);
  });
  bMesh.castShadow = true; bMesh.receiveShadow = true;
  scene.add(bMesh);
  const wGeo = new THREE.BoxGeometry(1, 0.1, 1);
  const wMesh = new THREE.InstancedMesh(wGeo, new THREE.MeshStandardMaterial({ color: COL.walk, roughness: 1 }), walks.length);
  walks.forEach(([x, z], i) => { dummy.position.set(x * K, 0.05, z * K); dummy.scale.set(0.16 * K, 1, 0.16 * K); dummy.updateMatrix(); wMesh.setMatrixAt(i, dummy.matrix); });
  wMesh.receiveShadow = true;
  scene.add(wMesh);

  // ─── Arbres (low-poly) ───
  const trees = [];
  PARKS.forEach((p) => {
    const xs = p.shape.map((q) => q[0]), zs = p.shape.map((q) => q[1]);
    const [ax, bx, az, bz] = [Math.min(...xs), Math.max(...xs), Math.min(...zs), Math.max(...zs)];
    const n = Math.round((bx - ax) * (bz - az) * (p.forest ? 26 : 60));
    for (let i = 0; i < n; i++) {
      const x = ax + R() * (bx - ax), z = az + R() * (bz - az);
      if (!inPoly(x, z, p.shape) || WATER.some((w) => inPoly(x, z, w.shape))) continue;
      if (allRoutePts.some((pts) => nearLine(x, z, pts, 0.05))) continue;
      trees.push([x, z, 0.7 + R() * 0.6]);
    }
  });
  // alignements d'arbres le long de la petite ceinture
  PENTAGON.forEach((pt, i) => {
    if (!i) return;
    const [ax, az] = PENTAGON[i - 1];
    for (let t = 0; t < 1; t += 0.06) trees.push([ax + (pt[0] - ax) * t + 0.06, az + (pt[1] - az) * t + 0.06, 0.55]);
  });
  const coneGeo = new THREE.ConeGeometry(0.42, 1.3, 6); coneGeo.translate(0, 1.15, 0);
  const trunkGeo = new THREE.BoxGeometry(0.16, 0.5, 0.16); trunkGeo.translate(0, 0.25, 0);
  const tMesh = new THREE.InstancedMesh(coneGeo, new THREE.MeshStandardMaterial({ color: COL.tree, roughness: 0.7, flatShading: true }), trees.length);
  const trMesh = new THREE.InstancedMesh(trunkGeo, new THREE.MeshStandardMaterial({ color: COL.trunk, roughness: 0.8 }), trees.length);
  trees.forEach(([x, z, s], i) => {
    dummy.position.set(x * K, 0.35, z * K); dummy.scale.setScalar(s); dummy.rotation.y = R() * 3; dummy.updateMatrix();
    tMesh.setMatrixAt(i, dummy.matrix); trMesh.setMatrixAt(i, dummy.matrix);
  });
  tMesh.castShadow = true; trMesh.castShadow = true;
  scene.add(tMesh, trMesh);

  // ─── Monuments ───
  const white = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.3, metalness: 0.1 });
  const chrome = new THREE.MeshStandardMaterial({ color: 0xdfe6ee, roughness: 0.15, metalness: 0.75 });
  // Atomium
  const atom = new THREE.Group();
  const corners = [];
  for (const sx of [-1, 1]) for (const sy of [-1, 1]) for (const sz of [-1, 1]) corners.push(new THREE.Vector3(sx, sy, sz));
  corners.push(new THREE.Vector3(0, 0, 0));
  const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(1, 1, 1).normalize(), new THREE.Vector3(0, 1, 0));
  corners.forEach((v) => {
    v.applyQuaternion(q).multiplyScalar(1.3).add(new THREE.Vector3(0, 3.2, 0));
    const sph = new THREE.Mesh(new THREE.SphereGeometry(0.42, 20, 14), chrome); sph.position.copy(v); sph.castShadow = true; atom.add(sph);
  });
  const centre = corners[8];
  corners.slice(0, 8).forEach((v) => {
    const len = v.distanceTo(centre);
    const tube = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, len, 8), chrome);
    tube.position.copy(v.clone().add(centre).multiplyScalar(0.5));
    tube.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), v.clone().sub(centre).normalize());
    atom.add(tube);
  });
  atom.position.set(-0.77 * K, 0, -5.35 * K);
  scene.add(atom);
  // Hôtel de ville (Grand-Place)
  const gp = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.14, 1.5), new THREE.MeshStandardMaterial({ color: 0xffd24a, roughness: 0.6 }));
  gp.position.set(0, 0.12, 0); gp.receiveShadow = true; scene.add(gp);
  const tower = new THREE.Mesh(new THREE.BoxGeometry(0.3, 3.6, 0.3), white); tower.position.set(-0.45, 1.8, 0.2); tower.castShadow = true; scene.add(tower);
  const spire = new THREE.Mesh(new THREE.ConeGeometry(0.22, 1.1, 4), white); spire.position.set(-0.45, 4.15, 0.2); spire.castShadow = true; scene.add(spire);
  // Arcades du Cinquantenaire
  const arch = new THREE.Group();
  [-0.9, 0.9].forEach((dx) => { const pil = new THREE.Mesh(new THREE.BoxGeometry(0.5, 2.2, 0.6), white); pil.position.set(dx, 1.1, 0); pil.castShadow = true; arch.add(pil); });
  const top = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.5, 0.7), white); top.position.y = 2.4; top.castShadow = true; arch.add(top);
  arch.position.set(2.85 * K, 0.35, 0.75 * K); arch.rotation.y = 0.1; scene.add(arch);
  // Basilique de Koekelberg
  const bas = new THREE.Group();
  const nave = new THREE.Mesh(new THREE.BoxGeometry(2.2, 1.4, 1.2), white); nave.position.y = 0.7; nave.castShadow = true; bas.add(nave);
  const dome = new THREE.Mesh(new THREE.SphereGeometry(0.8, 20, 12, 0, Math.PI * 2, 0, Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x7fe6c4, roughness: 0.4 }));
  dome.position.y = 1.9; dome.castShadow = true; bas.add(dome);
  const drum = new THREE.Mesh(new THREE.CylinderGeometry(0.8, 0.8, 0.5, 20), white); drum.position.y = 1.65; bas.add(drum);
  bas.position.set(-2.5 * K, 0.1, -2.15 * K); bas.rotation.y = -0.5; scene.add(bas);

  // ─── Parcours ───
  const routeObjs = {};
  ROUTES.forEach((rt) => {
    const closed = rt.path.length > 2 && Math.hypot(rt.path[0][0] - rt.path.at(-1)[0], rt.path[0][1] - rt.path.at(-1)[1]) < 0.01;
    const pts = (closed ? rt.path.slice(0, -1) : rt.path).map(([x, z]) => new THREE.Vector3(x * K, 0.55, z * K));
    const curve = new THREE.CatmullRomCurve3(pts, closed, 'centripetal');
    const geo = new THREE.TubeGeometry(curve, pts.length * 12, 0.22, 8, closed);
    const mat = new THREE.MeshStandardMaterial({ color: 0x0e0e12, roughness: 0.35, emissive: 0x000000 });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.castShadow = true;
    mesh.userData.id = rt.id;
    // halo
    const glow = new THREE.Mesh(new THREE.TubeGeometry(curve, pts.length * 12, 0.55, 8, closed), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.0, depthWrite: false }));
    scene.add(glow, mesh);
    // point lumineux qui parcourt le tracé
    const runner = new THREE.Mesh(new THREE.SphereGeometry(0.42, 16, 12), new THREE.MeshBasicMaterial({ color: 0xffffff }));
    runner.visible = false; scene.add(runner);
    const box = new THREE.Box3().setFromPoints(pts);
    routeObjs[rt.id] = { mesh, glow, runner, curve, center: box.getCenter(new THREE.Vector3()), size: box.getSize(new THREE.Vector3()), start: pts[0] };
  });

  // Pastilles HTML (étiquettes des parcours)
  const pinLayer = document.createElement('div');
  pinLayer.className = 'map-pins';
  container.appendChild(pinLayer);
  const pins = {};
  ROUTES.forEach((rt, i) => {
    const el = document.createElement('button');
    el.className = 'map-pin' + (rt.boss ? ' boss' : '');
    el.dataset.id = rt.id;
    el.innerHTML = `<span class="pin-n">${rt.boss ? '★' : i + 1}</span><span class="pin-t">${rt.name}</span>`;
    el.onclick = (e) => { e.stopPropagation(); select(rt.id); };
    pinLayer.appendChild(el);
    pins[rt.id] = el;
  });
  // étiquettes de lieux
  const places = [
    ['Grand-Place', 0, -0.25], ['Atomium', -0.77, -5.9], ['Bois de la Cambre', 1.8, 5.25], ['Forêt de Soignes', 4.3, 7.0],
    ['Cinquantenaire', 2.9, 1.35], ['Canal', -1.75, 1.4], ['Koekelberg', -2.5, -2.75], ['Flagey', 1.45, 1.85], ['ULB', 2.07, 3.45], ['VUB', 3.05, 2.45],
  ].map(([t, x, z]) => {
    const el = document.createElement('div'); el.className = 'map-place'; el.textContent = t; pinLayer.appendChild(el);
    return { el, v: new THREE.Vector3(x * K, 1, z * K) };
  });

  function applyStatuses() {
    ROUTES.forEach((rt) => {
      const st = statusOf(rt.id); // { state: 'locked'|'open'|'mine'|'theirs'|'both' }
      const o = routeObjs[rt.id];
      const c = { locked: 0xb9bcb5, open: 0x0e0e12, mine: colors.me, theirs: colors.them, both: 0xc8ee2c }[st.state];
      o.mesh.material.color.set(c);
      o.mesh.material.opacity = st.state === 'locked' ? 0.7 : 1;
      o.mesh.material.transparent = st.state === 'locked';
      pins[rt.id].dataset.state = st.state;
    });
  }
  applyStatuses();

  // Contrôles
  const controls = new MapControls(cam, renderer.domElement);
  controls.enableDamping = true; controls.dampingFactor = 0.08;
  controls.minZoom = 0.45; controls.maxZoom = 8;
  controls.minPolarAngle = 0.35; controls.maxPolarAngle = 1.05;
  controls.zoomToCursor = true;
  controls.target.set(9, 0, 14);
  cam.position.copy(controls.target).add(dir.clone().multiplyScalar(300));
  controls.update();

  // Sélection au tap sur un tracé
  const ray = new THREE.Raycaster();
  const ndc = new THREE.Vector2();
  let downAt = null;
  renderer.domElement.addEventListener('pointerdown', (e) => (downAt = [e.clientX, e.clientY]));
  renderer.domElement.addEventListener('pointerup', (e) => {
    if (!downAt || Math.hypot(e.clientX - downAt[0], e.clientY - downAt[1]) > 6) return;
    const rc = renderer.domElement.getBoundingClientRect();
    ndc.set(((e.clientX - rc.left) / rc.width) * 2 - 1, -((e.clientY - rc.top) / rc.height) * 2 + 1);
    ray.setFromCamera(ndc, cam);
    ray.params.Mesh = {};
    const hit = ray.intersectObjects(Object.values(routeObjs).map((o) => o.glow), false)[0];
    if (hit) { const id = Object.keys(routeObjs).find((k) => routeObjs[k].glow === hit.object); select(id); }
    else select(null);
  });

  // Animation caméra
  let anim = null;
  function flyTo(target, zoom, ms = 900) {
    anim = { t0: performance.now(), ms, fromT: controls.target.clone(), toT: target.clone(), fromZ: cam.zoom, toZ: zoom, off: cam.position.clone().sub(controls.target) };
  }

  let selected = null;
  function select(id, silent) {
    selected = id;
    Object.entries(routeObjs).forEach(([k, o]) => {
      o.glow.material.opacity = k === id ? 0.85 : 0;
      o.runner.visible = k === id;
      pins[k].classList.toggle('sel', k === id);
      pinLayer.classList.toggle('has-sel', !!id);
    });
    if (id) {
      const o = routeObjs[id];
      const span = Math.max(o.size.x, o.size.z, 6);
      const aspect = W() / H();
      const z = Math.min(5, Math.max(0.8, (frustum * aspect) / (span * 1.9)));
      flyTo(o.center.clone().add(new THREE.Vector3(0, 0, span * 0.45)), z);
    }
    if (!silent) onSelect?.(id);
  }

  function resize() {
    const w = W(), hh = H();
    renderer.setSize(w, hh, false);
    renderer.domElement.style.width = w + 'px'; renderer.domElement.style.height = hh + 'px';
    const a = w / hh;
    cam.left = -frustum * a / 2; cam.right = frustum * a / 2; cam.top = frustum / 2; cam.bottom = -frustum / 2;
    cam.updateProjectionMatrix();
  }
  resize();
  const ro = new ResizeObserver(resize); ro.observe(container);

  // Boucle de rendu
  let running = true, raf = 0;
  const v = new THREE.Vector3();
  function project(vec, el) {
    v.copy(vec).project(cam);
    const x = (v.x * 0.5 + 0.5) * W(), y = (-v.y * 0.5 + 0.5) * H();
    const vis = v.z < 1 && x > -60 && x < W() + 60 && y > -40 && y < H() + 40;
    el.style.transform = `translate3d(${x}px, ${y}px, 0)`;
    el.style.visibility = vis ? 'visible' : 'hidden';
  }
  function loop(t) {
    if (!running) return;
    raf = requestAnimationFrame(loop);
    if (anim) {
      const k = Math.min(1, (t - anim.t0) / anim.ms), e = k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2;
      controls.target.lerpVectors(anim.fromT, anim.toT, e);
      cam.position.copy(controls.target).add(anim.off);
      cam.zoom = anim.fromZ + (anim.toZ - anim.fromZ) * e;
      cam.updateProjectionMatrix();
      if (k >= 1) anim = null;
    }
    controls.update();
    if (selected) {
      const o = routeObjs[selected];
      o.runner.position.copy(o.curve.getPointAt((t / 6000) % 1)).add(new THREE.Vector3(0, 0.25, 0));
      o.glow.material.opacity = 0.55 + Math.sin(t / 300) * 0.25;
    }
    renderer.render(scene, cam);
    ROUTES.forEach((rt) => project(routeObjs[rt.id].start, pins[rt.id]));
    const showPlaces = cam.zoom > 0.75;
    places.forEach((p) => { project(p.v, p.el); p.el.classList.toggle('on', showPlaces); });
    pinLayer.classList.toggle('compact', cam.zoom < 1.3);
  }
  raf = requestAnimationFrame(loop);

  return {
    select: (id) => select(id, true),
    refresh: applyStatuses,
    overview: () => { select(null, true); flyTo(new THREE.Vector3(9, 0, 14), 0.95); },
    pause() { running = false; cancelAnimationFrame(raf); },
    resume() { if (!running) { running = true; raf = requestAnimationFrame(loop); } },
    dispose() { running = false; cancelAnimationFrame(raf); ro.disconnect(); controls.dispose(); renderer.dispose(); container.innerHTML = ''; },
  };
}
