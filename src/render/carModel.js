// Procedural car modeller: lofted body + greenhouse, real wheel arches, lights, wheels, decals.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { DecalGeometry } from 'three/examples/jsm/geometries/DecalGeometry.js';
import { liveryTextures, plateTexture, detailTexture, radialTexture } from './livery.js';
import { mergeByMaterial } from './merge.js';

// Profiles: s runs 0 (rear tip) → 1 (front tip). Heights are fractions of H unless noted.
// yt = top of lower body (deck/beltline/hood), yb = underside in metres, cab = greenhouse stations.
const SHAPES = {
  hatch: {
    cl: 0.15, fo: 0.82,
    yt: [[0, 0.50], [0.035, 0.69], [0.1, 0.715], [0.45, 0.69], [0.68, 0.665], [0.84, 0.605], [0.95, 0.55], [1, 0.40]],
    yb: [[0, 0.40], [0.05, 0.25], [0.13, 0.15], [0.86, 0.15], [0.95, 0.22], [1, 0.32]],
    cab: { c: 0.05, r: 0.15, f: 0.53, a: 0.685, roof: [[0, 0.985], [0.5, 1.0], [1, 0.99]], rearCurve: 1.15, wsCurve: 1.5 },
    nTop: 3.0, nBot: 6, ef: 0.085, er: 0.06, pf: 2.6, pr: 3.2, tumble: 0.71, wmul: [[0, 0.97], [0.2, 1], [0.8, 1], [1, 0.97]], doors: [0.36, 0.6],
  },
  sedan: {
    cl: 0.15, fo: 0.92,
    yt: [[0, 0.48], [0.03, 0.68], [0.12, 0.715], [0.26, 0.705], [0.45, 0.69], [0.64, 0.665], [0.84, 0.6], [0.95, 0.545], [1, 0.40]],
    yb: [[0, 0.40], [0.05, 0.26], [0.14, 0.15], [0.86, 0.15], [0.95, 0.22], [1, 0.31]],
    cab: { c: 0.255, r: 0.38, f: 0.57, a: 0.655, roof: [[0, 0.975], [0.45, 1.0], [1, 0.99]], rearCurve: 1.7, wsCurve: 1.6 },
    nTop: 3.0, nBot: 6, ef: 0.075, er: 0.05, pf: 2.6, pr: 3.0, tumble: 0.7, wmul: [[0, 0.97], [0.2, 1], [0.8, 1], [1, 0.97]], doors: [0.4, 0.57],
  },
  fastback: {
    cl: 0.14, fo: 0.92,
    yt: [[0, 0.5], [0.03, 0.70], [0.08, 0.725], [0.4, 0.70], [0.66, 0.665], [0.84, 0.6], [0.95, 0.54], [1, 0.40]],
    yb: [[0, 0.40], [0.05, 0.26], [0.14, 0.14], [0.86, 0.14], [0.95, 0.21], [1, 0.30]],
    cab: { c: 0.09, r: 0.34, f: 0.58, a: 0.675, roof: [[0, 0.96], [0.5, 1.0], [1, 0.995]], rearCurve: 1.9, wsCurve: 1.7 },
    nTop: 2.9, nBot: 6, ef: 0.075, er: 0.05, pf: 2.6, pr: 3.0, tumble: 0.69, wmul: [[0, 0.96], [0.2, 1], [0.8, 1], [1, 0.97]], doors: [0.38, 0.58],
  },
  streamliner: {
    cl: 0.14, fo: 0.95,
    yt: [[0, 0.55], [0.025, 0.73], [0.07, 0.745], [0.3, 0.71], [0.68, 0.655], [0.85, 0.585], [0.95, 0.52], [1, 0.38]],
    yb: [[0, 0.42], [0.05, 0.27], [0.14, 0.14], [0.86, 0.14], [0.95, 0.2], [1, 0.29]],
    cab: { c: 0.07, r: 0.42, f: 0.55, a: 0.69, roof: [[0, 0.975], [0.5, 1.0], [1, 0.995]], rearCurve: 2.3, wsCurve: 1.8 },
    nTop: 2.6, nBot: 5.5, ef: 0.09, er: 0.06, pf: 2.3, pr: 2.6, tumble: 0.68, wmul: [[0, 0.94], [0.25, 1], [0.8, 1], [1, 0.95]], doors: [0.38, 0.58],
  },
  suv: {
    cl: 0.19, fo: 0.90,
    yt: [[0, 0.46], [0.03, 0.64], [0.08, 0.665], [0.45, 0.645], [0.71, 0.62], [0.86, 0.595], [0.96, 0.55], [1, 0.42]],
    yb: [[0, 0.42], [0.05, 0.3], [0.13, 0.2], [0.87, 0.2], [0.95, 0.27], [1, 0.36]],
    cab: { c: 0.04, r: 0.1, f: 0.57, a: 0.71, roof: [[0, 0.985], [0.5, 1.0], [1, 0.995]], rearCurve: 1.0, wsCurve: 1.4 },
    nTop: 3.6, nBot: 7, ef: 0.07, er: 0.05, pf: 3.0, pr: 3.6, tumble: 0.76, wmul: [[0, 0.98], [0.2, 1], [0.8, 1], [1, 0.98]], doors: [0.36, 0.6], rails: true, cladding: true,
  },
  coupesuv: {
    cl: 0.18, fo: 0.88,
    yt: [[0, 0.5], [0.03, 0.66], [0.08, 0.68], [0.45, 0.65], [0.7, 0.625], [0.86, 0.6], [0.96, 0.55], [1, 0.42]],
    yb: [[0, 0.42], [0.05, 0.3], [0.13, 0.19], [0.87, 0.19], [0.95, 0.26], [1, 0.35]],
    cab: { c: 0.075, r: 0.3, f: 0.56, a: 0.70, roof: [[0, 0.9], [0.35, 0.985], [0.7, 1.0], [1, 0.995]], rearCurve: 1.5, wsCurve: 1.5 },
    nTop: 3.2, nBot: 7, ef: 0.075, er: 0.055, pf: 2.8, pr: 3.0, tumble: 0.7, wmul: [[0, 0.96], [0.15, 1.0], [0.4, 0.97], [0.8, 1], [1, 0.97]], doors: [0.37, 0.58], cladding: true,
  },
  boxy: {
    cl: 0.17, fo: 0.83,
    yt: [[0, 0.52], [0.025, 0.67], [0.07, 0.685], [0.5, 0.665], [0.69, 0.645], [0.86, 0.61], [0.97, 0.565], [1, 0.45]],
    yb: [[0, 0.40], [0.04, 0.28], [0.12, 0.17], [0.88, 0.17], [0.96, 0.24], [1, 0.33]],
    cab: { c: 0.035, r: 0.085, f: 0.555, a: 0.69, roof: [[0, 0.99], [0.5, 1.0], [1, 0.995]], rearCurve: 1.0, wsCurve: 1.35 },
    nTop: 4.0, nBot: 7, ef: 0.06, er: 0.045, pf: 3.6, pr: 4.0, tumble: 0.76, wmul: [[0, 0.99], [0.1, 1], [0.9, 1], [1, 0.99]], doors: [0.37, 0.59],
  },
  supercar: {
    cl: 0.11, fo: 1.0,
    yt: [[0, 0.56], [0.025, 0.71], [0.12, 0.735], [0.3, 0.725], [0.45, 0.70], [0.6, 0.69], [0.8, 0.715], [0.9, 0.62], [0.97, 0.48], [1, 0.32]],
    yb: [[0, 0.34], [0.05, 0.2], [0.13, 0.11], [0.87, 0.11], [0.95, 0.15], [1, 0.22]],
    cab: { c: 0.27, r: 0.4, f: 0.53, a: 0.63, roof: [[0, 0.97], [0.5, 1.0], [1, 0.985]], rearCurve: 1.4, wsCurve: 1.9 },
    nTop: 2.4, nBot: 5, ef: 0.1, er: 0.06, pf: 2.2, pr: 2.8, tumble: 0.62, fender: 0.07, wmul: [[0, 0.98], [0.2, 1.0], [0.42, 0.93], [0.62, 0.95], [0.82, 1.0], [1, 0.96]], doors: [0.46, 0.6], wing: true,
  },
  gt: {
    cl: 0.12, fo: 0.95,
    yt: [[0, 0.56], [0.025, 0.72], [0.12, 0.74], [0.24, 0.725], [0.5, 0.695], [0.7, 0.70], [0.83, 0.68], [0.94, 0.56], [1, 0.36]],
    yb: [[0, 0.36], [0.05, 0.22], [0.13, 0.12], [0.87, 0.12], [0.95, 0.16], [1, 0.24]],
    cab: { c: 0.22, r: 0.33, f: 0.47, a: 0.56, roof: [[0, 0.97], [0.5, 1.0], [1, 0.985]], rearCurve: 1.6, wsCurve: 1.9 },
    nTop: 2.5, nBot: 5, ef: 0.1, er: 0.065, pf: 2.3, pr: 2.6, tumble: 0.63, fender: 0.06, wmul: [[0, 0.97], [0.18, 1.0], [0.4, 0.94], [0.6, 0.95], [0.8, 1.0], [1, 0.96]], doors: [0.36, 0.52], ducktail: true,
  },
};

// monotone cubic interpolation over [[x,y],...]
function mono(pts) {
  const n = pts.length, xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]);
  const d = [], m = new Array(n);
  for (let i = 0; i < n - 1; i++) d.push((ys[i + 1] - ys[i]) / (xs[i + 1] - xs[i]));
  m[0] = d[0]; m[n - 1] = d[n - 2];
  for (let i = 1; i < n - 1; i++) m[i] = d[i - 1] * d[i] <= 0 ? 0 : (d[i - 1] + d[i]) / 2;
  for (let i = 0; i < n - 1; i++) {
    if (d[i] === 0) { m[i] = m[i + 1] = 0; continue; }
    const a = m[i] / d[i], b = m[i + 1] / d[i], s = a * a + b * b;
    if (s > 9) { const t = 3 / Math.sqrt(s); m[i] = t * a * d[i]; m[i + 1] = t * b * d[i]; }
  }
  return (x) => {
    if (x <= xs[0]) return ys[0];
    if (x >= xs[n - 1]) return ys[n - 1];
    let i = 0; while (x > xs[i + 1]) i++;
    const h = xs[i + 1] - xs[i], t = (x - xs[i]) / h, t2 = t * t, t3 = t2 * t;
    return (2 * t3 - 3 * t2 + 1) * ys[i] + (t3 - 2 * t2 + t) * h * m[i] + (-2 * t3 + 3 * t2) * ys[i + 1] + (t3 - t2) * h * m[i + 1];
  };
}
const spow = (v, p) => Math.sign(v) * Math.pow(Math.abs(v), p);

function makeProfile(car) {
  const S = SHAPES[car.shape];
  const { L, W, H } = car;
  const r = car.wheelR;
  const ytF = mono(S.yt.map(([s, y]) => [s, y * H]));
  const ybF = mono(S.yb);
  const wmF = mono(S.wmul);
  const zf = L / 2 - S.fo, zr = zf - car.wb;
  const axles = [zr, zf];
  const sOf = (z) => (z + L / 2) / L;
  const archR = r + 0.075;
  const plan = (s) => {
    const ends = (u, e, p) => (u >= e ? 1 : Math.pow(Math.max(0, 1 - Math.pow(1 - u / e, p)), 1 / p));
    return ends(s, S.er, S.pr) * ends(1 - s, S.ef, S.pf);
  };
  const halfW = (s) => (W / 2) * plan(s) * wmF(s);
  const yt = (s) => ytF(s);
  const yb = (s) => {
    let y = ybF(s);
    const z = s * L - L / 2;
    for (const az of axles) {
      const dz = z - az;
      if (Math.abs(dz) < archR) y = Math.max(y, r + Math.sqrt(archR * archR - dz * dz) * 0.97);
    }
    return Math.min(y, yt(s) - 0.09);
  };
  const cab = S.cab;
  const roofF = mono(cab.roof.map(([t, y]) => [cab.r + t * (cab.f - cab.r), y * H]));
  const roofY = (s) => {
    if (s <= cab.c || s >= cab.a) return null;
    if (s < cab.r) { const t = (s - cab.c) / (cab.r - cab.c); return yt(cab.c) + (roofF(cab.r) - yt(cab.c)) * (1 - Math.pow(1 - t, cab.rearCurve)); }
    if (s > cab.f) { const t = (cab.a - s) / (cab.a - cab.f); return yt(cab.a) + (roofF(cab.f) - yt(cab.a)) * (1 - Math.pow(1 - t, cab.wsCurve)); }
    return roofF(s);
  };
  // body cross-section point; phi in [-PI/2 .. 3PI/2], -PI/2 = bottom centre, 0 = right(+x), PI/2 = top
  const fenderK = (s) => {
    if (!S.fender) return 0;
    const front = Math.max(0, Math.min(1, (s - cab.a) / 0.08));
    const rear = Math.max(0, Math.min(1, (cab.c - s) / 0.08));
    return S.fender * Math.max(front, car.shape === 'supercar' ? rear : rear * 0.5);
  };
  const bodyPt = (s, phi) => {
    const w = halfW(s), top = yt(s), bot = yb(s);
    const yc = bot + (top - bot) * 0.5, h = (top - bot) * 0.5;
    const c = Math.cos(phi), sn = Math.sin(phi);
    const n = sn >= 0 ? S.nTop : S.nBot;
    const x = w * spow(c, 2 / n);
    let y = yc + h * spow(sn, 2 / n);
    if (sn > 0) { const fx = x / Math.max(w, 1e-4); y -= fenderK(s) * Math.pow(Math.max(0, 1 - fx * fx), 1.5) * sn; }
    return [x, y];
  };
  return { S, L, W, H, r, axles, sOf, halfW, yt, yb, roofY, cab, bodyPt };
}

function loft(stations, ringFn, ringCount, closed) {
  const cols = ringCount + (closed ? 1 : 0);
  const pos = new Float32Array(stations.length * cols * 3);
  const uv = new Float32Array(stations.length * cols * 2);
  let k = 0, q = 0;
  for (let i = 0; i < stations.length; i++) {
    const s = stations[i];
    const ring = ringFn(s);
    for (let j = 0; j < cols; j++) {
      const p = ring[j % ringCount];
      pos[k++] = p[0]; pos[k++] = p[1]; pos[k++] = p[2];
      uv[q++] = s; uv[q++] = j / (cols - 1);
    }
  }
  const idx = [];
  for (let i = 0; i < stations.length - 1; i++) {
    for (let j = 0; j < cols - 1; j++) {
      const a = i * cols + j, b = a + 1, c = a + cols, d = c + 1;
      idx.push(a, b, c, b, d, c);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

function stationsFor(P, n) {
  // denser near ends and arch edges
  const set = new Set();
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    set.add(+(0.5 - 0.5 * Math.cos(Math.PI * t)).toFixed(5));
  }
  const archR = P.r + 0.075;
  for (const az of P.axles) {
    for (let i = -14; i <= 14; i++) {
      const dz = (i / 14) * archR * 1.06;
      set.add(+P.sOf(az + dz).toFixed(5));
    }
  }
  return [...set].filter((s) => s >= 0 && s <= 1).sort((a, b) => a - b);
}

// ---------------------------------------------------------------- materials
const matCache = new Map();
function mat(key, make) { if (!matCache.has(key)) matCache.set(key, make()); return matCache.get(key); }
const glassMat = () => mat('glass', () => new THREE.MeshPhysicalMaterial({ color: 0x0a0d12, metalness: 0.1, roughness: 0.04, clearcoat: 1, clearcoatRoughness: 0.02, envMapIntensity: 1.6 }));
const blackMat = () => mat('black', () => new THREE.MeshStandardMaterial({ color: 0x0c0d0f, roughness: 0.55, metalness: 0.2 }));
const plasticMat = () => blackMat();
const chromeMat = () => mat('chrome', () => new THREE.MeshStandardMaterial({ color: 0xdfe3e8, roughness: 0.12, metalness: 1 }));
const tyreMat = () => mat('tyre', () => new THREE.MeshStandardMaterial({ color: 0x141414, roughness: 0.92, metalness: 0 }));
const discMat = () => mat('disc', () => new THREE.MeshStandardMaterial({ color: 0x77797d, roughness: 0.45, metalness: 0.9 }));
const linerMat = () => mat('liner', () => new THREE.MeshStandardMaterial({ color: 0x0c0d0f, roughness: 0.6, side: THREE.DoubleSide }));
const lensMat = () => glassMat();

function paintMaterial(color, car) {
  const pearl = car.livery === 'fairy' || car.livery === 'luna';
  const m = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(color),
    metalness: pearl ? 0.25 : 0.45,
    roughness: pearl ? 0.28 : 0.32,
    clearcoat: 1,
    clearcoatRoughness: 0.04,
    envMapIntensity: 1.15,
  });
  if (pearl) {
    m.iridescence = 0.75;
    m.iridescenceIOR = 1.45;
    const ir = car.livery === 'fairy' ? [180, 520] : [260, 640];
    m.iridescenceThicknessMinimum = ir[0]; m.iridescenceThicknessMaximum = ir[1];
    m.sheen = 0.4;
    m.sheenColor = new THREE.Color(car.livery === 'fairy' ? '#ffe2f0' : '#efe4ff');
  }
  return m;
}

// ---------------------------------------------------------------- wheels
function wheelGeometries(car) {
  const r = car.wheelR, tw = car.shape === 'supercar' || car.shape === 'gt' ? 0.27 : car.W > 1.86 ? 0.25 : 0.22;
  const rimR = r * 0.64;
  // tyre lathe profile (x = radius, y = axial)
  const prof = [];
  const hw = tw / 2;
  const sw = r - rimR;
  const pts = [
    [rimR, -hw * 0.92], [rimR + sw * 0.25, -hw], [r - sw * 0.25, -hw * 0.98], [r - 0.012, -hw * 0.82], [r, -hw * 0.55],
    [r, hw * 0.55], [r - 0.012, hw * 0.82], [r - sw * 0.25, hw * 0.98], [rimR + sw * 0.25, hw], [rimR, hw * 0.92],
  ];
  for (const [x, y] of pts) prof.push(new THREE.Vector2(x, y));
  const tyre = new THREE.LatheGeometry(prof, 40);
  tyre.rotateZ(Math.PI / 2); // axis → x
  // rim barrel + face
  const barrel = new THREE.CylinderGeometry(rimR, rimR, tw * 0.9, 32, 1, true);
  barrel.rotateZ(Math.PI / 2);
  const face = new THREE.CylinderGeometry(rimR * 0.98, rimR * 0.98, 0.02, 32);
  face.rotateZ(Math.PI / 2);
  const hub = new THREE.CylinderGeometry(rimR * 0.24, rimR * 0.28, 0.05, 20);
  hub.rotateZ(Math.PI / 2);
  const disc = new THREE.CylinderGeometry(rimR * 0.82, rimR * 0.82, 0.025, 28);
  disc.rotateZ(Math.PI / 2);
  return { tyre, barrel, face, hub, disc, r, tw, rimR };
}
function buildWheel(G, car, rimMat, calMat, side, spokes) {
  const w = new THREE.Group();
  const spin = new THREE.Group();
  w.add(spin);
  spin.add(new THREE.Mesh(G.tyre, tyreMat()));
  const barrel = new THREE.Mesh(G.barrel, rimMat); spin.add(barrel);
  const outer = side * G.tw * 0.36;
  // spokes
  const spokeG = new THREE.BoxGeometry(0.035, G.rimR * 0.82, G.rimR * 0.16);
  spokeG.translate(0, G.rimR * 0.5, 0);
  for (let i = 0; i < spokes; i++) {
    const sp = new THREE.Mesh(spokeG, rimMat);
    sp.rotation.x = (i / spokes) * Math.PI * 2;
    sp.position.x = outer;
    spin.add(sp);
    if (spokes <= 6) {
      const sp2 = sp.clone();
      sp2.rotation.x += 0.18;
      spin.add(sp2);
    }
  }
  const lip = new THREE.Mesh(new THREE.TorusGeometry(G.rimR * 0.97, 0.014, 6, 36), rimMat);
  lip.rotation.y = Math.PI / 2; lip.position.x = outer + side * 0.01; spin.add(lip);
  const hub = new THREE.Mesh(G.hub, rimMat); hub.position.x = outer; spin.add(hub);
  const cap = new THREE.Mesh(new THREE.CylinderGeometry(G.rimR * 0.12, G.rimR * 0.12, 0.012, 16).rotateZ(Math.PI / 2), rimMat);
  cap.position.x = outer + side * 0.03; spin.add(cap);
  // brake disc + caliper don't spin
  const disc = new THREE.Mesh(G.disc, discMat()); disc.position.x = side * -0.02; w.add(disc);
  const cal = new THREE.Mesh(new RoundedBoxGeometry(0.05, G.rimR * 0.5, G.rimR * 0.32, 2, 0.015), calMat);
  cal.position.set(side * 0.0, G.rimR * 0.45, -G.rimR * 0.35); w.add(cal);
  return { w, spin };
}
const darkRim = () => mat('darkrim', () => new THREE.MeshStandardMaterial({ color: 0x2a2c30, metalness: 0.7, roughness: 0.4 }));

// ---------------------------------------------------------------- main builder
export function buildCar(car, opts = {}) {
  const P = makeProfile(car);
  const S = P.S;
  const root = new THREE.Group();
  root.name = car.id;
  const body = new THREE.Group(); // pitches & rolls
  root.add(body);
  const paintColor = opts.paint || car.color;
  const paint = paintMaterial(paintColor, car);
  // detail map: door gaps
  const gaps = [];
  for (const d of S.doors) gaps.push(d);
  paint.map = detailTexture({ doors: gaps });
  paint.map.colorSpace = THREE.SRGBColorSpace;

  // ---- lower body
  const RING = 56;
  const st = stationsFor(P, 120);
  const bodyGeo = loft(st, (s) => {
    const z = s * P.L - P.L / 2;
    const ring = [];
    for (let j = 0; j < RING; j++) {
      const phi = -Math.PI / 2 + (j / RING) * Math.PI * 2;
      const [x, y] = P.bodyPt(s, phi);
      ring.push([x, y, z]);
    }
    return ring;
  }, RING, true);
  const bodyMesh = new THREE.Mesh(bodyGeo, paint);
  bodyMesh.castShadow = true;
  body.add(bodyMesh);

  // ---- greenhouse
  const cab = P.cab;
  const CR = 30;
  const cabSt = [];
  for (let i = 0; i <= 64; i++) cabSt.push(cab.c + (cab.a - cab.c) * (0.5 - 0.5 * Math.cos((Math.PI * i) / 64)));
  const cabRing = (s, grow = 0, phiSpan = [0, Math.PI]) => {
    const z = s * P.L - P.L / 2;
    const w = P.halfW(s);
    const top = P.roofY(s) ?? P.yt(s);
    const baseY = P.yt(s) - Math.max(0.06, (P.yt(s) - P.yb(s)) * 0.35);
    const bw = w * 0.9 + grow, tw = w * S.tumble + grow;
    const ring = [];
    for (let j = 0; j < CR; j++) {
      const phi = phiSpan[0] + (j / (CR - 1)) * (phiSpan[1] - phiSpan[0]);
      const X = spow(Math.cos(phi), 2 / 4.2), Y = Math.pow(Math.max(0, Math.sin(phi)), 2 / 4.2);
      const hh = top - baseY;
      const half = bw + (tw - bw) * Y;
      ring.push([X * half, baseY + Y * (hh + grow), z]);
    }
    return ring;
  };
  const glassGeo = loft(cabSt, (s) => cabRing(s), CR, false);
  const glass = new THREE.Mesh(glassGeo, glassMat());
  glass.castShadow = true;
  body.add(glass);
  // roof panel (painted, or black for two-tone)
  const roofSt = [];
  const r0 = cab.r - (cab.r - cab.c) * 0.06, r1 = cab.f + (cab.a - cab.f) * 0.05;
  for (let i = 0; i <= 30; i++) roofSt.push(r0 + ((r1 - r0) * i) / 30);
  const roofGeo = loft(roofSt, (s) => cabRing(s, 0.006, [Math.PI / 2 - 1.05, Math.PI / 2 + 1.05]), CR, false);
  const roofMat = car.twoTone && !opts.paint ? new THREE.MeshPhysicalMaterial({ color: car.twoTone, metalness: 0.4, roughness: 0.3, clearcoat: 1 }) : paint;
  const roof = new THREE.Mesh(roofGeo, roofMat);
  roof.castShadow = true;
  body.add(roof);
  // A-pillars (body colour strips along windshield edges)
  const pillarG = [];
  for (const side of [-1, 1]) {
    const pts = [];
    for (let i = 0; i <= 12; i++) {
      const s = cab.f + ((cab.a - cab.f) * i) / 12;
      const ring = cabRing(s, 0.008);
      const p = ring[side > 0 ? 4 : CR - 5];
      pts.push(new THREE.Vector3(p[0], p[1], p[2]));
    }
    const curve = new THREE.CatmullRomCurve3(pts);
    pillarG.push(new THREE.TubeGeometry(curve, 16, 0.028, 6, false));
  }
  for (const g of pillarG) { const m = new THREE.Mesh(g, roofMat); body.add(m); }

  // ---- arch liners (hide see-through)
  for (const az of P.axles) {
    const lg = new THREE.CylinderGeometry(P.r + 0.07, P.r + 0.07, P.W * 0.9, 24, 1, true, 0, Math.PI);
    lg.rotateZ(Math.PI / 2); // axis along x, half-shell on top
    const liner = new THREE.Mesh(lg, linerMat());
    liner.position.set(0, P.r, az);
    body.add(liner);
  }

  // helper to place things on the body surface
  const surf = (s, phi, out = 0.004) => {
    const [x, y] = P.bodyPt(s, phi);
    const [x2, y2] = P.bodyPt(s, phi + 0.01);
    const [x3] = P.bodyPt(Math.min(1, s + 0.004), phi);
    const tx = x2 - x, ty = y2 - y;
    const nl = Math.hypot(tx, ty) || 1;
    const n = new THREE.Vector3(ty / nl, -tx / nl, 0); // outward for CCW ring
    const z = s * P.L - P.L / 2;
    void x3;
    return { p: new THREE.Vector3(x, y, z).addScaledVector(n, out), n };
  };

  // ---- lights
  const headMat = new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xeaf4ff, emissiveIntensity: 1.6, roughness: 0.2 });
  const drlMat = headMat;
  const tailMat = new THREE.MeshStandardMaterial({ color: 0x4a0000, emissive: 0xff1a1a, emissiveIntensity: 0.9, roughness: 0.3 });
  const zF = P.L / 2 - 0.05, zR = -P.L / 2 + 0.05;
  const lamps = new THREE.Group();
  body.add(lamps);
  const sFront = 1 - S.ef * 0.35, sRear = S.er * 0.45;
  const headY = P.yt(1 - S.ef * 0.9) - 0.07;
  const tailY = P.yt(S.er * 0.9) - 0.06;
  const hw = P.halfW(1 - S.ef * 0.9);
  const tw = P.halfW(S.er * 0.9);
  // place a lamp flush on the nose/tail surface: finds surface z at (x,y) and aligns yaw to the surface
  const lampBox = (w, h, d, m, x, y, dir, extra = 0) => {
    const z0 = surfZ(P, x, y, dir);
    const za = surfZ(P, x - 0.04, y, dir), zb = surfZ(P, x + 0.04, y, dir);
    const yaw = Math.atan2(-(zb - za), 0.08);
    const g = new RoundedBoxGeometry(w, h, d, 2, Math.min(w, h, d) * 0.45);
    const mm = new THREE.Mesh(g, m);
    mm.position.set(x, y, z0 - dir * (d * 0.5 - 0.012 - extra));
    mm.rotation.y = yaw;
    lamps.add(mm);
    return mm;
  };
  const id = car.id;
  const F = 1, R = -1;
  // front
  if (id === 'ioniq5') {
    for (const sx of [-1, 1]) for (let i = 0; i < 4; i++) for (let j = 0; j < 2; j++) lampBox(0.05, 0.05, 0.04, (i + j) % 2 ? drlMat : headMat, sx * (hw * 0.5 + i * 0.06), headY - j * 0.06, F);
  } else if (id === 't10x' || id === 't10f' || id === 'ioniq6') {
    for (let i = -6; i <= 6; i++) lampBox(hw * 0.15, 0.022, 0.04, drlMat, (i / 6) * hw * 0.82, headY + 0.025, F);
    for (const sx of [-1, 1]) lampBox(0.24, 0.055, 0.05, headMat, sx * hw * 0.66, headY - 0.04, F);
  } else {
    for (const sx of [-1, 1]) {
      lampBox(0.36, 0.085, 0.05, lensMat(), sx * hw * 0.62, headY - 0.01, F);
      lampBox(0.3, 0.02, 0.05, drlMat, sx * hw * 0.64, headY + 0.03, F, 0.004);
      lampBox(0.09, 0.05, 0.05, headMat, sx * hw * 0.55, headY - 0.012, F, 0.004);
    }
  }
  // rear
  if (id === 't10x' || id === 't10f' || id === 'ioniq6' || id === 'chr' || id === 'tucson' || car.shape === 'gt' || car.shape === 'supercar') {
    for (let i = -7; i <= 7; i++) lampBox(tw * 0.13, 0.03, 0.04, tailMat, (i / 7) * tw * 0.86, tailY, R);
    for (const sx of [-1, 1]) lampBox(0.2, 0.065, 0.05, tailMat, sx * tw * 0.72, tailY - 0.05, R);
  } else if (id === 'ioniq5') {
    for (const sx of [-1, 1]) for (let i = 0; i < 4; i++) for (let j = 0; j < 3; j++) lampBox(0.05, 0.05, 0.04, tailMat, sx * (tw * 0.5 + i * 0.06), tailY - j * 0.06, R);
  } else {
    for (const sx of [-1, 1]) lampBox(0.3, 0.09, 0.05, tailMat, sx * tw * 0.66, tailY, R);
  }

  // ---- grille / lower intake
  const grY = (P.yb(0.985) + P.yt(0.985)) * 0.5;
  if (!car.ev || id === 't10x') {
    const gw = hw * (car.shape === 'supercar' || car.shape === 'gt' ? 1.5 : 1.15);
    const gr = new THREE.Mesh(new RoundedBoxGeometry(gw, car.shape === 'suv' ? 0.26 : 0.17, 0.08, 2, 0.03), plasticMat());
    gr.position.set(0, grY - 0.02, zF - 0.05 - (car.shape === 'gt' ? 0.03 : 0));
    body.add(gr);
  }
  const intake = new THREE.Mesh(new RoundedBoxGeometry(hw * 1.5, 0.08, 0.08, 2, 0.03), plasticMat());
  intake.position.set(0, P.yb(0.97) + 0.09, zF - 0.1);
  body.add(intake);
  // rear diffuser / bumper insert
  const diff = new THREE.Mesh(new RoundedBoxGeometry(tw * 1.6, 0.1, 0.12, 2, 0.03), plasticMat());
  diff.position.set(0, P.yb(0.03) + 0.04, zR + 0.08);
  body.add(diff);
  if (!car.ev) {
    for (const sx of car.shape === 'supercar' || car.shape === 'gt' ? [-1, -0.7, 0.7, 1] : [-1]) {
      const ex = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.12, 14).rotateX(Math.PI / 2), chromeMat());
      ex.position.set(sx * tw * 0.55, P.yb(0.03) + 0.06, zR + 0.04);
      body.add(ex);
    }
  }
  // plates
  const plateTex = plateTexture(car.plate || plateFor(car.id));
  const plateM = new THREE.MeshStandardMaterial({ map: plateTex, roughness: 0.5 });
  const pf = new THREE.Mesh(new THREE.PlaneGeometry(0.52, 0.114), plateM);
  pf.position.set(0, P.yb(0.98) + 0.17, zF + 0.0);
  body.add(pf);
  const pr = new THREE.Mesh(new THREE.PlaneGeometry(0.52, 0.114), plateM);
  pr.position.set(0, tailY - 0.17, zR - 0.0);
  pr.rotation.y = Math.PI;
  body.add(pr);
  // push plates onto surface
  pf.position.z = surfZ(P, 0, pf.position.y, 1) + 0.012;
  pr.position.z = surfZ(P, 0, pr.position.y, -1) - 0.012;

  // ---- mirrors
  for (const sx of [-1, 1]) {
    const s = cab.a - 0.015;
    const y = P.yt(s) + 0.07;
    const m = new THREE.Mesh(new RoundedBoxGeometry(0.06, 0.1, 0.17, 2, 0.03), roofMat === paint ? paint : roofMat);
    m.position.set(sx * (P.halfW(s) * 0.92 + 0.07), y, s * P.L - P.L / 2 - 0.02);
    body.add(m);
    const stalk = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.025, 0.05), blackMat());
    stalk.position.set(sx * (P.halfW(s) * 0.92 + 0.02), y - 0.02, s * P.L - P.L / 2);
    body.add(stalk);
  }
  // roof rails
  if (S.rails) {
    for (const sx of [-1, 1]) {
      const pts = [];
      for (let i = 0; i <= 10; i++) {
        const s = cab.r + 0.01 + ((cab.f - cab.r - 0.02) * i) / 10;
        const ring = cabRing(s, 0.01);
        const p = ring[sx > 0 ? 9 : CR - 10];
        pts.push(new THREE.Vector3(p[0], p[1] + 0.035, p[2]));
      }
      body.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 20, 0.018, 6), blackMat()));
    }
  }
  // wing / ducktail
  if (S.wing) {
    const z = -P.L / 2 + 0.28, y = P.yt(0.06) + 0.22;
    const wing = new THREE.Mesh(new RoundedBoxGeometry(P.W * 0.92, 0.03, 0.3, 2, 0.012), blackMat());
    wing.position.set(0, y, z); wing.rotation.x = -0.08; body.add(wing);
    for (const sx of [-1, 1]) {
      const st2 = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.22, 0.12), blackMat());
      st2.position.set(sx * P.W * 0.3, y - 0.11, z + 0.02); body.add(st2);
      const ep = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.1, 0.34), paint);
      ep.position.set(sx * P.W * 0.46, y + 0.02, z); body.add(ep);
    }
  }
  // side skirts / cladding
  if (S.cladding) {
    for (const az of P.axles) {
      for (const sx of [-1, 1]) {
        const arch = new THREE.Mesh(new THREE.TorusGeometry(P.r + 0.085, 0.035, 6, 24, Math.PI), plasticMat());
        arch.position.set(sx * (P.W / 2 - 0.035), P.r, az);
        arch.rotation.y = Math.PI / 2;
        body.add(arch);
      }
    }
  }
  const skirtL = (P.axles[1] - P.axles[0]) - (P.r + 0.08) * 2;
  for (const sx of [-1, 1]) {
    const sk = new THREE.Mesh(new RoundedBoxGeometry(0.05, S.cladding ? 0.14 : 0.07, skirtL, 2, 0.02), S.cladding ? plasticMat() : blackMat());
    const sm = P.sOf((P.axles[0] + P.axles[1]) / 2);
    sk.position.set(sx * (P.halfW(sm) - 0.03), P.yb(sm) + (S.cladding ? 0.08 : 0.04), (P.axles[0] + P.axles[1]) / 2);
    body.add(sk);
  }

  // ---- liveries (decals)
  if (car.livery && opts.livery !== false) {
    const L = liveryTextures(car.livery);
    bodyMesh.updateMatrixWorld(true);
    const mk = (t) => new THREE.MeshPhysicalMaterial({ map: t, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, roughness: 0.25, metalness: 0.3, clearcoat: 1, iridescence: 0.4 });
    const sideM = mk(L.side), hoodM = mk(L.hood);
    const doorS = (S.doors[0] + S.doors[1]) / 2 - 0.02;
    const sideY = (P.yb(doorS) + P.yt(doorS)) * 0.5 + 0.03;
    const sz = new THREE.Vector3(P.L * 0.6, P.L * 0.28, 0.7);
    for (const sx of [-1, 1]) {
      const pos = new THREE.Vector3(sx * P.W * 0.42, sideY, doorS * P.L - P.L / 2);
      const ori = new THREE.Euler(0, sx * Math.PI / 2, 0);
      const g = filterDecal(new DecalGeometry(bodyMesh, pos, ori, sz), new THREE.Vector3(sx, 0, 0), 0.45);
      body.add(new THREE.Mesh(g, sideM));
    }
    const hoodS = (cab.a + 1) / 2;
    const hp = new THREE.Vector3(0, P.yt(hoodS) + 0.3, hoodS * P.L - P.L / 2);
    const hsz = new THREE.Vector3(P.W * 0.95, P.W * 0.95, 1.2);
    const hg = filterDecal(new DecalGeometry(bodyMesh, hp, new THREE.Euler(-Math.PI / 2, 0, Math.PI), hsz), new THREE.Vector3(0, 1, 0), 0.55);
    body.add(new THREE.Mesh(hg, hoodM));
  }

  // ---- wheels
  const WG = wheelGeometries(car);
  const wheels = [];
  const spokes = { clio: 10, i20: 5, corolla: 10, megane: 5, chr: 5, tucson: 10, t10x: 5, t10f: 5, ioniq5: 4, ioniq6: 6, apex: 5, fairy: 10, luna: 6 }[car.id] || 5;
  const rimColor = opts.rim || car.rim;
  const rimMat = new THREE.MeshStandardMaterial({ color: new THREE.Color(rimColor), metalness: 0.85, roughness: 0.28 });
  const calMat = new THREE.MeshStandardMaterial({ color: car.livery === 'fairy' ? 0xe7b59a : car.livery === 'luna' ? 0xd9b76a : car.shape === 'supercar' ? 0xffc21a : 0x9a1b1b, roughness: 0.4, metalness: 0.3 });
  for (const az of P.axles) {
    for (const sx of [-1, 1]) {
      const { w, spin } = buildWheel(WG, car, rimMat, calMat, sx, spokes);
      const s = P.sOf(az);
      const x = sx * (Math.min(P.halfW(s), P.W / 2) - WG.tw / 2 - 0.035);
      w.position.set(x, P.r, az);
      w.traverse((o) => { if (o.isMesh) o.castShadow = true; });
      root.add(w);
      wheels.push({ pivot: w, spin, front: az > 0 });
    }
  }

  // ---- contact shadow
  const shadowTex = radialTexture('rgba(0,0,0,0.85)', 'rgba(0,0,0,0)');
  const sh = new THREE.Mesh(new THREE.PlaneGeometry(P.W * 1.45, P.L * 1.22), new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, depthWrite: false, opacity: 0.85 }));
  sh.rotation.x = -Math.PI / 2; sh.position.y = 0.012; sh.renderOrder = -1;
  root.add(sh);

  // ---- headlight beam glow (used at night)
  const beam = new THREE.Mesh(new THREE.PlaneGeometry(4.5, 11), new THREE.MeshBasicMaterial({ map: radialTexture('rgba(255,244,214,0.55)', 'rgba(255,244,214,0)'), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0 }));
  beam.rotation.x = -Math.PI / 2; beam.position.set(0, 0.03, P.L / 2 + 5.4);
  root.add(beam);

  // brake discs / calipers → body (static)
  root.updateMatrixWorld(true);
  for (const w of wheels) {
    for (const c of w.pivot.children.slice()) {
      if (c === w.spin) continue;
      c.position.add(w.pivot.position);
      body.add(c);
    }
  }
  mergeByMaterial(body, { castShadow: true });
  // both rear wheels spin together → one axle group
  const rear = wheels.filter((w) => !w.front);
  const axle = new THREE.Group();
  axle.position.set(0, P.r, P.axles[0]);
  root.add(axle);
  const rearSpin = new THREE.Group();
  axle.add(rearSpin);
  for (const w of rear) {
    root.remove(w.pivot);
    const sp = w.spin;
    sp.position.set(w.pivot.position.x, 0, 0);
    rearSpin.add(sp);
  }
  mergeByMaterial(rearSpin, { castShadow: true });
  const front = wheels.filter((w) => w.front);
  for (const w of front) mergeByMaterial(w.spin, { castShadow: true });
  wheels.length = 0;
  wheels.push(...front, { pivot: axle, spin: rearSpin, front: false });

  const api = {
    car, root, body, wheels, P,
    wheelBase: car.wb,
    setBrake(b) { tailMat.emissiveIntensity = b ? 3.2 : 0.9; },
    setNight(n) {
      headMat.emissiveIntensity = n ? 3.5 : 1.6;
      beam.material.opacity = n ? 1 : 0;
    },
    update(dt, speed, steer) {
      const rot = (speed * dt) / P.r;
      for (const w of wheels) {
        w.spin.rotation.x += rot;
        if (w.front) w.pivot.rotation.y = steer;
      }
    },
    dispose() {
      root.traverse((o) => {
        if (o.geometry) o.geometry.dispose();
      });
      paint.dispose();
    },
  };
  return api;
}

// drop decal triangles that face away from the projection (avoids smearing over shoulders)
function filterDecal(g, dir, minDot) {
  const pos = g.attributes.position, nor = g.attributes.normal, uv = g.attributes.uv;
  const P = [], N = [], U = [];
  const n = new THREE.Vector3();
  for (let i = 0; i < pos.count; i += 3) {
    n.set(0, 0, 0);
    for (let k = 0; k < 3; k++) n.x += nor.getX(i + k), n.y += nor.getY(i + k), n.z += nor.getZ(i + k);
    n.normalize();
    if (n.dot(dir) < minDot) continue;
    for (let k = 0; k < 3; k++) {
      P.push(pos.getX(i + k), pos.getY(i + k), pos.getZ(i + k));
      N.push(nor.getX(i + k), nor.getY(i + k), nor.getZ(i + k));
      U.push(uv.getX(i + k), uv.getY(i + k));
    }
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  out.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3));
  out.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2));
  g.dispose();
  return out;
}

function inside(P, s, x, y) {
  const w = P.halfW(s), top = P.yt(s), bot = P.yb(s);
  if (w < 1e-3 || top - bot < 1e-3) return false;
  const yc = (top + bot) / 2, h = (top - bot) / 2;
  const n = y >= yc ? P.S.nTop : P.S.nBot;
  return Math.pow(Math.abs(x) / w, n) + Math.pow(Math.abs(y - yc) / h, n) <= 1;
}
function surfZ(P, x, y, dir) {
  // march from the tip inwards until (x,y) is inside the cross-section
  let lo = null;
  for (let i = 0; i <= 400; i++) {
    const s = dir > 0 ? 1 - i * 0.001 : i * 0.001;
    if (inside(P, s, x, y)) { lo = s; break; }
  }
  if (lo === null) return dir > 0 ? P.L / 2 : -P.L / 2;
  return lo * P.L - P.L / 2;
}

function plateFor(id) {
  const letters = ['SR', 'AB', 'KM', 'TR', 'EV', 'GT', 'DE', 'NK', 'YZ', 'LS', 'AP'];
  let h = 0; for (const c of id) h = (h * 31 + c.charCodeAt(0)) % 997;
  return `34 ${letters[h % letters.length]} ${100 + (h % 899)}`;
}
