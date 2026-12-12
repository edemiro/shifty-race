// Builds a district circuit: spline road, sidewalks, barriers, buildings, trees, water, landmarks.
import * as THREE from 'three';
import { THEMES, seedOf, rng } from '../data/districts.js';
import { facadeMaterial, BuildingBatch } from '../render/buildings.js';
import { TreeBatch, waterMaterial, groundMaterial, hills } from '../render/nature.js';
import { LANDMARKS, setLandmarkNight } from '../render/landmarks.js';
import { mergeByMaterial } from '../render/merge.js';

export const ROAD_W = 13;
export const SIDEWALK = 3.6;
export const WALL = ROAD_W / 2 + SIDEWALK - 0.9; // lateral limit for car centre + half width check

const PALETTES = {
  apart: ['#efe6d6', '#e8d4b8', '#f0dcc8', '#dcc9b0', '#e9e2cf', '#d9b99b', '#c9d3d6', '#f1e0c0', '#e0c2a8', '#f4efe6'],
  tower: ['#a9bccd', '#aebba5', '#c6b8a0', '#93a9bd', '#bccad6', '#d1d6db'],
  old: ['#d9775f', '#e8b66a', '#7fa7b5', '#b6c99a', '#e0a0a0', '#f1e3c6', '#9db1d1', '#c98b6b'],
  block: ['#ece7dd', '#dfe3e6', '#e9dccb', '#d7dfd2', '#efe9df'],
  villa: ['#f2ead8', '#ecd9c0', '#e4e8e2', '#f5f0e6', '#e8cfc0'],
  ware: ['#b8bec4', '#9fb0bf', '#c7c2b5', '#a9b3a3'],
  mansion: ['#f3e3c8', '#e8c9d4', '#cfe0e8', '#f1f1e8', '#e6d2b0'],
};

function makeLoop(R, theme, attempt) {
  const grid = ['urban', 'historic', 'downtown', 'suburb', 'industrial'].includes(theme);
  const N = 11 + Math.floor(R() * 5);
  const base = 210 + R() * 80;
  const stretch = 1.15 + R() * 0.35;
  const pts = [];
  const rot = R() * Math.PI * 2;
  for (let i = 0; i < N; i++) {
    const a = (i / N) * Math.PI * 2 + (R() - 0.5) * (0.5 / N) * Math.PI * 2;
    let r = base * (0.72 + R() * 0.5);
    let c = Math.cos(a), s = Math.sin(a);
    if (grid) { const n = 4.5; c = Math.sign(c) * Math.pow(Math.abs(c), 2 / n); s = Math.sign(s) * Math.pow(Math.abs(s), 2 / n); r = base * (0.85 + R() * 0.3); }
    if (i % 4 === 2 && R() < 0.6) r *= 0.62; // inward notch → chicane / hairpin
    let x = c * r * stretch, z = s * r;
    // rotate
    const xr = x * Math.cos(rot) - z * Math.sin(rot), zr = x * Math.sin(rot) + z * Math.cos(rot);
    pts.push(new THREE.Vector3(xr, 0, zr));
  }
  void attempt;
  return pts;
}

function sampleLoop(ctrl, step = 2) {
  const curve = new THREE.CatmullRomCurve3(ctrl, true, 'centripetal', 0.5);
  const len = curve.getLength();
  const n = Math.round(len / step);
  const pts = curve.getSpacedPoints(n).slice(0, n);
  const S = [];
  let d = 0;
  for (let i = 0; i < n; i++) {
    const p = pts[i], q = pts[(i + 1) % n], o = pts[(i - 1 + n) % n];
    let tx = q.x - o.x, tz = q.z - o.z;
    const l = Math.hypot(tx, tz); tx /= l; tz /= l;
    if (i > 0) d += Math.hypot(p.x - pts[i - 1].x, p.z - pts[i - 1].z);
    S.push({ x: p.x, z: p.z, tx, tz, nx: -tz, nz: tx, d, curv: 0 });
  }
  const total = d + Math.hypot(pts[0].x - pts[n - 1].x, pts[0].z - pts[n - 1].z);
  for (let i = 0; i < n; i++) {
    const a = S[(i - 3 + n) % n], b = S[(i + 3) % n];
    const cross = a.tx * b.tz - a.tz * b.tx;
    S[i].curv = cross / 12; // signed 1/R approx (6 samples * 2m)
  }
  return { S, total };
}

function validate(S, total) {
  let minR = 1e9;
  for (const s of S) minR = Math.min(minR, 1 / Math.max(1e-6, Math.abs(s.curv)));
  if (minR < 30) return false;
  if (total < 1100 || total > 2600) return false;
  const n = S.length, clear = ROAD_W + SIDEWALK * 2 + 14;
  for (let i = 0; i < n; i += 3) for (let j = i + 40; j < n; j += 3) {
    if (n - j + i < 40) continue;
    const dx = S[i].x - S[j].x, dz = S[i].z - S[j].z;
    if (dx * dx + dz * dz < clear * clear) return false;
  }
  return true;
}

// spatial hash of samples for fast nearest queries
class Grid {
  constructor(S, cell = 24) {
    this.cell = cell; this.map = new Map(); this.S = S;
    S.forEach((s, i) => { const k = this.key(s.x, s.z); if (!this.map.has(k)) this.map.set(k, []); this.map.get(k).push(i); });
  }
  key(x, z) { return `${Math.floor(x / this.cell)},${Math.floor(z / this.cell)}`; }
  minDist(x, z, rad = 1) {
    const cx = Math.floor(x / this.cell), cz = Math.floor(z / this.cell);
    let best = 1e9;
    for (let i = -rad; i <= rad; i++) for (let j = -rad; j <= rad; j++) {
      const l = this.map.get(`${cx + i},${cz + j}`);
      if (!l) continue;
      for (const k of l) { const s = this.S[k]; const d = (s.x - x) ** 2 + (s.z - z) ** 2; if (d < best) best = d; }
    }
    return Math.sqrt(best);
  }
}

function asphaltTexture(theme) {
  const c = document.createElement('canvas'); c.width = 256; c.height = 512;
  const g = c.getContext('2d');
  const base = theme === 'historic' ? '#4a4845' : '#3b3d40';
  g.fillStyle = base; g.fillRect(0, 0, 256, 512);
  for (let i = 0; i < 26000; i++) {
    const v = Math.random();
    g.fillStyle = v < 0.5 ? `rgba(0,0,0,${Math.random() * 0.25})` : `rgba(255,255,255,${Math.random() * 0.12})`;
    g.fillRect(Math.random() * 256, Math.random() * 512, 1 + Math.random() * 1.5, 1 + Math.random() * 1.5);
  }
  // worn tyre tracks
  g.fillStyle = 'rgba(0,0,0,0.13)';
  for (const u of [0.13, 0.23, 0.43, 0.56, 0.76, 0.87]) g.fillRect(u * 256 - 6, 0, 12, 512);
  // patches
  for (let i = 0; i < 4; i++) { g.fillStyle = `rgba(20,20,22,${0.2 + Math.random() * 0.2})`; g.fillRect(Math.random() * 200, Math.random() * 460, 20 + Math.random() * 50, 20 + Math.random() * 60); }
  // edge lines
  g.fillStyle = '#e9e6dc';
  g.fillRect(256 * 0.03, 0, 4, 512); g.fillRect(256 * 0.97 - 4, 0, 4, 512);
  // lane dashes (3 lanes) : 24 m texture, dash 3 m every 12 m
  for (const u of [1 / 3, 2 / 3]) for (const v0 of [0, 0.5]) g.fillRect(u * 256 - 2, v0 * 512, 4, 512 * 0.125);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = THREE.ClampToEdgeWrapping; t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  return t;
}
function pavingTexture(color) {
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const g = c.getContext('2d');
  g.fillStyle = color; g.fillRect(0, 0, 128, 128);
  g.strokeStyle = 'rgba(0,0,0,0.18)'; g.lineWidth = 2;
  for (let i = 0; i <= 128; i += 32) { g.beginPath(); g.moveTo(i, 0); g.lineTo(i, 128); g.stroke(); g.beginPath(); g.moveTo(0, i); g.lineTo(128, i); g.stroke(); }
  for (let i = 0; i < 1500; i++) { g.fillStyle = `rgba(0,0,0,${Math.random() * 0.1})`; g.fillRect(Math.random() * 128, Math.random() * 128, 2, 2); }
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
function bannerTexture(title, sub) {
  const c = document.createElement('canvas'); c.width = 1024; c.height = 128;
  const g = c.getContext('2d');
  const gr = g.createLinearGradient(0, 0, 1024, 0); gr.addColorStop(0, '#ff5a1f'); gr.addColorStop(1, '#ff2d55');
  g.fillStyle = gr; g.fillRect(0, 0, 1024, 128);
  for (let i = 0; i < 16; i++) { g.fillStyle = (i % 2) ? '#111' : '#fff'; g.fillRect(i * 16, 0, 16, 64); g.fillStyle = (i % 2) ? '#fff' : '#111'; g.fillRect(i * 16, 64, 16, 64); }
  for (let i = 0; i < 16; i++) { g.fillStyle = (i % 2) ? '#111' : '#fff'; g.fillRect(768 + i * 16, 0, 16, 64); g.fillStyle = (i % 2) ? '#fff' : '#111'; g.fillRect(768 + i * 16, 64, 16, 64); }
  g.fillStyle = '#fff'; g.font = 'italic 900 64px -apple-system, Helvetica, Arial'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText(title, 512, 52);
  g.font = '700 26px -apple-system, Helvetica, Arial'; g.fillText(sub.toUpperCase(), 512, 102);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return t;
}

export function buildTrack(district, timeKey, quality = 'auto') {
  const theme = district.theme;
  const TH = THEMES[theme];
  const night = timeKey === 'night' ? 1 : timeKey === 'sunset' ? 0.35 : 0;
  const R = rng(seedOf(district.id));
  // ---------- generate a valid loop
  let S, total, ctrl;
  for (let attempt = 0; attempt < 60; attempt++) {
    ctrl = makeLoop(R, theme, attempt);
    if (TH.sea) {
      // flatten the +x side into a coastal straight
      const xs = ctrl.map((p) => p.x).sort((a, b) => a - b);
      const coast = xs[Math.floor(xs.length * 0.62)];
      for (const p of ctrl) if (p.x > coast) p.x = coast + (p.x - coast) * 0.08;
    }
    ({ S, total } = sampleLoop(ctrl));
    if (validate(S, total)) break;
  }
  const n = S.length;
  const grid = new Grid(S);
  let minX = 1e9, maxX = -1e9, minZ = 1e9, maxZ = -1e9, cx = 0, cz = 0;
  for (const s of S) { minX = Math.min(minX, s.x); maxX = Math.max(maxX, s.x); minZ = Math.min(minZ, s.z); maxZ = Math.max(maxZ, s.z); cx += s.x; cz += s.z; }
  cx /= n; cz /= n;
  const coastX = TH.sea ? maxX + ROAD_W / 2 + SIDEWALK + 3 : Infinity;

  const group = new THREE.Group();
  const nightU = { value: night >= 1 ? 1 : night * 0.25 };
  const tickers = [];

  // ---------- ground & water
  const urbanGround = ['urban', 'historic', 'downtown', 'suburb', 'industrial'].includes(theme);
  const groundCol = urbanGround ? '#6f6d68' : TH.ground;
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(7000, 7000), groundMaterial(groundCol, urbanGround));
  ground.rotation.x = -Math.PI / 2;
  ground.receiveShadow = true;
  if (TH.sea) {
    // land only up to the coast
    ground.geometry = new THREE.PlaneGeometry(7000, 7000).translate(-3500 + coastX, 0, 0);
    ground.rotation.x = -Math.PI / 2;
    const wm = waterMaterial(theme === 'blacksea' ? '#163a4c' : theme === 'lake' ? '#2a5560' : '#1b4760', night);
    const water = new THREE.Mesh(new THREE.PlaneGeometry(9000, 9000), wm);
    water.rotation.x = -Math.PI / 2; water.position.set(coastX + 4500, -1.4, 0);
    group.add(water);
    tickers.push((t) => wm.userData.tick(t));
    // sea wall
    const wall = new THREE.Mesh(new THREE.BoxGeometry(3, 3, 7000), new THREE.MeshStandardMaterial({ color: '#9b958a', roughness: 0.9 }));
    wall.position.set(coastX + 1.5, -1.4, 0); wall.receiveShadow = true;
    group.add(wall);
    // rocks along the wall
    const rockG = new THREE.DodecahedronGeometry(1.6, 0);
    const rocks = new THREE.InstancedMesh(rockG, new THREE.MeshStandardMaterial({ color: '#7c776e', roughness: 1, flatShading: true }), 500);
    const m4 = new THREE.Matrix4();
    for (let i = 0; i < 500; i++) {
      const z = minZ - 400 + (i / 500) * (maxZ - minZ + 800);
      m4.makeRotationFromEuler(new THREE.Euler(R() * 3, R() * 3, R() * 3));
      m4.setPosition(coastX + 3.5 + R() * 3, -1.2, z);
      m4.scale(new THREE.Vector3(0.7 + R(), 0.6 + R() * 0.5, 0.7 + R()));
      rocks.setMatrixAt(i, m4);
    }
    group.add(rocks);
  }
  group.add(ground);

  // ---------- road + sidewalks
  const roadMat = new THREE.MeshStandardMaterial({ map: asphaltTexture(theme), roughness: night >= 1 ? 0.55 : 0.82, metalness: 0.05, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  const swMat = new THREE.MeshStandardMaterial({ map: pavingTexture(theme === 'historic' ? '#b7a68e' : '#a9a7a1'), roughness: 0.9 });
  const curbMat = new THREE.MeshStandardMaterial({ color: '#cfccc5', roughness: 0.8 });
  const hw = ROAD_W / 2;
  const ribbon = (latA, latB, yA, yB, uvScale, vScale) => {
    const pos = [], uv = [], idx = [];
    for (let i = 0; i <= n; i++) {
      const s = S[i % n];
      const d = i === n ? total : s.d;
      pos.push(s.x + s.nx * latA, yA, s.z + s.nz * latA, s.x + s.nx * latB, yB, s.z + s.nz * latB);
      uv.push(0, d / vScale, uvScale, d / vScale);
    }
    for (let i = 0; i < n; i++) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(idx);
    g.computeVertexNormals();
    // ensure normals face up
    const nn = g.attributes.normal;
    let up = 0; for (let i = 0; i < nn.count; i++) up += nn.getY(i);
    if (up < 0) { g.setIndex(idx.map((v, i) => idx[i - (i % 3) + (2 - (i % 3))])); g.computeVertexNormals(); }
    return g;
  };
  const road = new THREE.Mesh(ribbon(-hw, hw, 0.02, 0.02, 1, 24), roadMat);
  road.receiveShadow = true;
  group.add(road);
  for (const side of [-1, 1]) {
    const a = side * hw, b = side * (hw + SIDEWALK);
    const sw = new THREE.Mesh(ribbon(Math.min(a, b), Math.max(a, b), 0.17, 0.17, SIDEWALK / 2, 2), swMat);
    sw.receiveShadow = true; group.add(sw);
    // curb face (vertical): build ribbon with lat equal, different y — normal horizontal
    const pos = [], idx = [];
    for (let i = 0; i <= n; i++) { const s = S[i % n]; pos.push(s.x + s.nx * a, 0.0, s.z + s.nz * a, s.x + s.nx * a, 0.18, s.z + s.nz * a); }
    for (let i = 0; i < n; i++) { const k = i * 2; idx.push(k, k + 2, k + 1, k + 1, k + 2, k + 3); }
    const cg = new THREE.BufferGeometry(); cg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); cg.setIndex(idx); cg.computeVertexNormals();
    const curb = new THREE.Mesh(cg, curbMat); curb.material.side = THREE.DoubleSide; group.add(curb);
  }

  // ---------- barriers (guardrail) on both sides
  const railLat = hw + SIDEWALK - 0.35;
  {
    const railMat = new THREE.MeshStandardMaterial({ color: TH.sea ? '#3a6f9a' : '#b9bec3', roughness: 0.4, metalness: 0.7 });
    for (const side of [-1, 1]) {
      const pos = [], idx = [];
      for (let i = 0; i <= n; i++) {
        const s = S[i % n];
        const x = s.x + s.nx * side * railLat, z = s.z + s.nz * side * railLat;
        pos.push(x, 0.55, z, x, 0.85, z);
      }
      for (let i = 0; i < n; i++) { const k = i * 2; idx.push(k, k + 2, k + 1, k + 1, k + 2, k + 3); }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
      const rail = new THREE.Mesh(g, railMat); railMat.side = THREE.DoubleSide; group.add(rail);
    }
    const postG = new THREE.BoxGeometry(0.12, 0.9, 0.12).translate(0, 0.45, 0);
    const cnt = Math.floor(n / 2) * 2;
    const posts = new THREE.InstancedMesh(postG, railMat, cnt);
    const m4 = new THREE.Matrix4();
    let k = 0;
    for (let i = 0; i < n && k < cnt; i += 2) for (const side of [-1, 1]) {
      const s = S[i];
      m4.makeTranslation(s.x + s.nx * side * railLat, 0, s.z + s.nz * side * railLat);
      posts.setMatrixAt(k++, m4);
    }
    posts.count = k;
    group.add(posts);
  }

  // ---------- street lights (+ light pools at night)
  {
    const lampLat = hw + SIDEWALK - 0.8;
    const poleG = new THREE.CylinderGeometry(0.09, 0.13, 8, 6).translate(0, 4, 0);
    const armG = new THREE.BoxGeometry(0.1, 0.1, 2.4).translate(0, 7.9, -1.2);
    const headG = new THREE.BoxGeometry(0.5, 0.16, 0.9).translate(0, 7.8, -2.3);
    const poleMat = new THREE.MeshStandardMaterial({ color: '#4a4f55', roughness: 0.5, metalness: 0.6 });
    const headMat = new THREE.MeshStandardMaterial({ color: '#dddddd', emissive: '#ffd59a', emissiveIntensity: night >= 1 ? 4 : night > 0 ? 1.2 : 0 });
    const list = [];
    for (let i = 0; i < n; i += 16) {
      const side = (i / 16) % 2 ? 1 : -1;
      const s = S[i];
      list.push({ x: s.x + s.nx * side * lampLat, z: s.z + s.nz * side * lampLat, yaw: Math.atan2(s.nx * side, s.nz * side) });
    }
    const mk = (geo, mat) => new THREE.InstancedMesh(geo, mat, list.length);
    const poles = mk(poleG, poleMat), arms = mk(armG, poleMat), heads = mk(headG, headMat);
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), one = new THREE.Vector3(1, 1, 1);
    list.forEach((l, i) => {
      q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), l.yaw);
      m4.compose(new THREE.Vector3(l.x, 0, l.z), q, one);
      poles.setMatrixAt(i, m4); arms.setMatrixAt(i, m4); heads.setMatrixAt(i, m4);
    });
    group.add(poles, arms, heads);
    if (night > 0) {
      const c = document.createElement('canvas'); c.width = c.height = 128;
      const g = c.getContext('2d');
      const gr = g.createRadialGradient(64, 64, 0, 64, 64, 64);
      gr.addColorStop(0, 'rgba(255,214,150,0.55)'); gr.addColorStop(0.5, 'rgba(255,200,130,0.22)'); gr.addColorStop(1, 'rgba(255,200,130,0)');
      g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
      const pm = new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: night >= 1 ? 1 : 0.35 });
      const pools = new THREE.InstancedMesh(new THREE.PlaneGeometry(16, 16).rotateX(-Math.PI / 2), pm, list.length);
      list.forEach((l, i) => {
        const fx = l.x - Math.sin(l.yaw) * 2.3, fz = l.z - Math.cos(l.yaw) * 2.3;
        m4.makeTranslation(fx, 0.05, fz); pools.setMatrixAt(i, m4);
      });
      pools.renderOrder = 1;
      group.add(pools);
    }
  }

  // ---------- start / finish
  {
    const s0 = S[0];
    const yaw = Math.atan2(s0.tx, s0.tz);
    const chk = document.createElement('canvas'); chk.width = 256; chk.height = 32;
    const g = chk.getContext('2d');
    for (let i = 0; i < 32; i++) for (let j = 0; j < 4; j++) { g.fillStyle = (i + j) % 2 ? '#111' : '#f2f2f2'; g.fillRect(i * 8, j * 8, 8, 8); }
    const ct = new THREE.CanvasTexture(chk); ct.colorSpace = THREE.SRGBColorSpace;
    const line = new THREE.Mesh(new THREE.PlaneGeometry(ROAD_W, 1.6), new THREE.MeshStandardMaterial({ map: ct, roughness: 0.8, polygonOffset: true, polygonOffsetFactor: -4 }));
    line.rotation.set(-Math.PI / 2, 0, yaw);
    line.position.set(s0.x, 0.03, s0.z);
    group.add(line);
    const gantry = new THREE.Group();
    const pm = new THREE.MeshStandardMaterial({ color: '#222429', roughness: 0.5, metalness: 0.6 });
    for (const side of [-1, 1]) { const p = new THREE.Mesh(new THREE.BoxGeometry(0.6, 7.5, 0.6), pm); p.position.set(side * (hw + 2.2), 3.75, 0); p.castShadow = true; gantry.add(p); }
    const ban = new THREE.Mesh(new THREE.BoxGeometry(ROAD_W + 5, 1.8, 0.5), [pm, pm, pm, pm, new THREE.MeshStandardMaterial({ map: bannerTexture('SHIFTY RACE', `${district.name} · ${district.road}`), emissive: '#ffffff', emissiveIntensity: 0.25, emissiveMap: null }), new THREE.MeshStandardMaterial({ map: bannerTexture('SHIFTY RACE', 'Istanbul Street Racing') })]);
    ban.position.y = 7.2; ban.castShadow = true;
    gantry.add(ban);
    gantry.position.set(s0.x, 0, s0.z);
    gantry.rotation.y = yaw + Math.PI;
    group.add(gantry);
  }

  // ---------- exclusion zones (landmarks crossing/near the road)
  const excl = []; // {x,z,r}
  const isClear = (x, z, r) => { for (const e of excl) if ((e.x - x) ** 2 + (e.z - z) ** 2 < (e.r + r) ** 2) return false; return true; };

  // ---------- landmarks
  const placed = [];
  const landPos = (dist, ang) => {
    // find a point at `dist` beyond the track edge in direction ang from centre, on land
    for (let k = 0; k < 24; k++) {
      const a = ang + k * 0.45;
      const dx = Math.cos(a), dz = Math.sin(a);
      let r = 60;
      while (r < 2500 && grid.minDist(cx + dx * r, cz + dz * r, 3) < dist) r += 15;
      const x = cx + dx * r, z = cz + dz * r;
      if (x < coastX - 30 && isClear(x, z, 30) && grid.minDist(x, z, 4) >= dist - 1) return [x, z];
    }
    return [cx - 600, cz];
  };
  const add = (obj, x, z, yaw = 0, r = 30) => { mergeByMaterial(obj); obj.position.set(x, 0, z); obj.rotation.y = yaw; group.add(obj); placed.push(obj); excl.push({ x, z, r }); };
  const midZ = (minZ + maxZ) / 2;
  const roadTowards = Math.atan2(cz - 0, 1);
  void roadTowards;
  for (const id of district.lm) {
    const b = LANDMARKS[id];
    if (!b) continue;
    switch (id) {
      case 'maiden': if (TH.sea) add(b(), coastX + 320, midZ + 120, 0.4, 0); break;
      case 'ferry': if (TH.sea) for (let i = 0; i < 3; i++) { const f = b(); add(f, coastX + 140 + i * 160, minZ + (maxZ - minZ) * (0.2 + i * 0.3), 0.3 + i, 0); f.position.y = -1.2; tickers.push((t) => { f.position.z += 0.04 * (i % 2 ? 1 : -1); }); } break;
      case 'marina': if (TH.sea) { add(b(), coastX + 14, minZ + 40, 0, 0); placed[placed.length - 1].position.y = -1; } break;
      case 'pier': if (TH.sea) add(b(), coastX + 2, midZ - 80, Math.PI / 2, 0); break;
      case 'islands': if (TH.sea) add(b(), coastX + 3400, cz, 0.1, 0); break;
      case 'lighthouse': if (TH.sea) add(b(), coastX + 70, maxZ + 60, 0, 0); break;
      case 'cranes': if (TH.sea) add(b(), coastX + 40, minZ + 30, Math.PI / 2, 0); break;
      case 'haydarpasa': if (TH.sea) add(b(), coastX + 60, maxZ + 160, Math.PI / 2, 0); break;
      case 'sinanBridge': if (TH.sea) add(b(), coastX + 260, midZ, Math.PI / 2, 0); break;
      case 'bridge': case 'fsmBridge': {
        if (theme === 'bosphorus') { const br = b(); add(br, coastX + 460, (id === 'bridge' ? maxZ + 320 : minZ - 320), 0, 0); }
        break;
      }
      case 'ortakoy': if (TH.sea) add(b(), coastX + 30, maxZ + 90, 0, 0); break;
      case 'aqueduct': {
        // straddle the straightest part of the track
        let best = 0, bc = 1e9;
        for (let i = 0; i < n; i += 4) { const c = Math.abs(S[i].curv) + Math.abs(S[(i + 10) % n].curv) + Math.abs(S[(i - 10 + n) % n].curv); if (c < bc && i > n * 0.25) { bc = c; best = i; } }
        const s = S[best];
        const aq = b(360);
        add(aq, s.x, s.z, Math.atan2(-s.nz, s.nx), 0);
        excl.push({ x: s.x, z: s.z, r: 30 });
        for (let k = -180; k <= 180; k += 20) excl.push({ x: s.x + s.nx * k, z: s.z + s.nz * k, r: 14 });
        break;
      }
      case 'walls': {
        const s = S[Math.floor(n * 0.6)];
        const off = hw + SIDEWALK + 30;
        const w = b(300);
        add(w, s.x + s.nx * off, s.z + s.nz * off, Math.atan2(-s.tz, s.tx), 0);
        for (let k = -150; k <= 150; k += 20) excl.push({ x: s.x + s.nx * off + s.tx * k, z: s.z + s.nz * off + s.tz * k, r: 14 });
        break;
      }
      case 'castle': { const [x, z] = landPos(140, Math.PI * 0.9); add(b(), x, z, 0.5, 90); break; }
      case 'galata': { const [x, z] = landPos(55, 2.4); add(b(), x, z, 0, 22); break; }
      case 'grandMosque': { const [x, z] = landPos(160, 1.2); add(b(), x, z, 0.3, 80); break; }
      case 'goldenHorn': case 'mosque': { const [x, z] = landPos(80, 3.6); add(b(), x, z, R() * 3, 45); break; }
      case 'tvTower': { const [x, z] = landPos(500, 4.2); add(b(), x, z, 0, 50); break; }
      case 'airport': { const [x, z] = landPos(200, 0.5); add(b(), x, z, 0.4, 200); break; }
      case 'stadium': { const [x, z] = landPos(160, 1.0); add(b(), x, z, 0, 130); break; }
      case 'terminal': { const [x, z] = landPos(110, 2.0); add(b(), x, z, 0, 80); break; }
      case 'highrise': { const [x, z] = landPos(120, 2.8); add(b(), x, z, R() * 3, 110); break; }
      case 'skyline': { const [x, z] = landPos(150, 0.8); add(b(), x, z, R() * 3, 160); break; }
      case 'mansions': { const [x, z] = landPos(40, 3.0); add(b(), x, z, R() * 3, 110); break; }
      case 'farm': { const [x, z] = landPos(50, 2.2); add(b(), x, z, R() * 3, 50); break; }
      case 'lakeShore': case 'park': break;
      default: break;
    }
  }

  // ---------- buildings
  const facade = facadeMaterial(nightU);
  const roofMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, side: THREE.DoubleSide });
  const batch = new BuildingBatch();
  const trees = new TreeBatch();
  const bstyle = TH.build;
  const minClear = hw + SIDEWALK + 0.8;
  const tryBuilding = (x, z, w, d, yaw, h, color, style, opts = {}) => {
    const c = Math.cos(yaw), s = Math.sin(yaw);
    const pts = [[0, 0], [-w / 2, -d / 2], [w / 2, -d / 2], [w / 2, d / 2], [-w / 2, d / 2], [0, d / 2], [0, -d / 2], [w / 2, 0], [-w / 2, 0]];
    for (const [px, pz] of pts) {
      const X = x + px * c + pz * s, Z = z - px * s + pz * c;
      if (grid.minDist(X, Z, 2) < minClear) return false;
      if (X > coastX - 6) return false;
    }
    if (!isClear(x, z, Math.max(w, d) * 0.5)) return false;
    batch.addBox(x, z, w, d, h, yaw, color, style, R() * 100, opts);
    excl.push({ x, z, r: Math.min(w, d) * 0.45 });
    return true;
  };
  const pick = (arr) => arr[Math.floor(R() * arr.length)];
  const kindFor = () => {
    if (bstyle === 'mixed') return R() < 0.5 ? 'apart' : 'old';
    return bstyle;
  };
  const spec = (k) => {
    switch (k) {
      case 'apart': return { w: 12 + R() * 10, d: 12 + R() * 6, h: 3.1 * (4 + Math.floor(R() * 5)), style: 0, col: pick(PALETTES.apart), gap: 0.5 + R() * 3, set: 1 + R() * 2 };
      case 'tower': return { w: 22 + R() * 12, d: 22 + R() * 12, h: 3.2 * (12 + Math.floor(R() * 30)), style: 1, col: pick(PALETTES.tower), gap: 8 + R() * 10, set: 4 + R() * 4 };
      case 'old': return { w: 7 + R() * 4, d: 10 + R() * 4, h: 3.1 * (2 + Math.floor(R() * 3)), style: 2, col: pick(PALETTES.old), gap: 0.3 + R() * 1.5, set: 0.6 + R(), pitched: 2.2 + R(), roof: '#9c4a36' };
      case 'block': return { w: 18 + R() * 8, d: 14 + R() * 4, h: 3.1 * (9 + Math.floor(R() * 6)), style: 0, col: pick(PALETTES.block), gap: 8 + R() * 10, set: 6 + R() * 5 };
      case 'villa': return { w: 10 + R() * 4, d: 9 + R() * 3, h: 3.1 * 2, style: 2, col: pick(PALETTES.villa), gap: 18 + R() * 30, set: 6 + R() * 10, pitched: 3 + R() * 1.2, roof: pick(['#a4513a', '#8f4636', '#6d6f73']) };
      case 'ware': return { w: 30 + R() * 22, d: 24 + R() * 16, h: 4.5 * 2, style: 3, col: pick(PALETTES.ware), gap: 6 + R() * 8, set: 4 + R() * 6 };
      case 'mansion': return { w: 14, d: 12, h: 3.1 * 3, style: 2, col: pick(PALETTES.mansion), gap: 14 + R() * 14, set: 5 + R() * 6, pitched: 4, roof: '#8f4636' };
      default: return { w: 12, d: 12, h: 12, style: 0, col: '#ddd', gap: 4, set: 2 };
    }
  };
  const density = quality === 'low' ? 0.6 : 1;
  for (const side of [-1, 1]) {
    let i = Math.floor(R() * 10);
    let budget = 0;
    while (i < n) {
      const k = kindFor();
      const sp = spec(k);
      const s = S[i];
      const off = hw + SIDEWALK + sp.set + sp.d / 2;
      const x = s.x + s.nx * side * off, z = s.z + s.nz * side * off;
      const yaw = Math.atan2(-s.tz, s.tx) + (R() - 0.5) * 0.05;
      if (R() < density) {
        const ok = tryBuilding(x, z, sp.w, sp.d, yaw, sp.h, sp.col, sp.style, sp.pitched ? { pitched: sp.pitched, roofColor: sp.roof } : {});
        if (ok) budget++;
        // second row in the city
        if (ok && ['apart', 'tower', 'block', 'old'].includes(k)) {
          const sp2 = spec(k);
          const off2 = off + sp.d / 2 + 8 + R() * 6 + sp2.d / 2;
          tryBuilding(s.x + s.nx * side * off2, s.z + s.nz * side * off2, sp2.w, sp2.d, yaw, sp2.h * (1 + R() * 0.4), sp2.col, sp2.style, sp2.pitched ? { pitched: sp2.pitched, roofColor: sp2.roof } : {});
        }
      }
      // street trees in gaps
      if (TH.trees > 0.1 && R() < TH.trees) {
        const tOff = hw + SIDEWALK + 2 + R() * 6;
        trees.add(theme === 'historic' ? 'cypress' : (theme === 'forest' || theme === 'blacksea' || theme === 'island') ? 'pine' : 'round', s.x + s.nx * side * tOff, s.z + s.nz * side * tOff, 0.8 + R() * 0.5, R() * 6);
      }
      i += Math.max(2, Math.round((sp.w + sp.gap) / 2));
    }
    void budget;
  }
  // background city fill (far boxes) for urban themes
  if (urbanGround || theme === 'marmara' || theme === 'bosphorus' || theme === 'lake') {
    const count = theme === 'downtown' ? 260 : 200;
    for (let k = 0; k < count; k++) {
      const a = R() * Math.PI * 2, r = 80 + R() * 700;
      const x = cx + Math.cos(a) * r * 1.3, z = cz + Math.sin(a) * r;
      if (x > coastX - 20) continue;
      if (grid.minDist(x, z, 2) < 40) continue;
      const kk = theme === 'downtown' ? (R() < 0.5 ? 'tower' : 'block') : theme === 'historic' ? (R() < 0.7 ? 'old' : 'apart') : theme === 'suburb' ? 'block' : theme === 'industrial' ? 'ware' : 'apart';
      const sp = spec(kk);
      if (!isClear(x, z, 12)) continue;
      batch.addBox(x, z, sp.w, sp.d, sp.h, R() * Math.PI, sp.col, sp.style, R() * 100, sp.pitched ? { pitched: sp.pitched, roofColor: sp.roof } : {});
    }
  }
  // forests / countryside trees
  const treeCount = Math.round((theme === 'forest' ? 1100 : theme === 'blacksea' || theme === 'island' ? 700 : theme === 'rural' ? 450 : district.forest ? 700 : theme === 'bosphorus' || theme === 'lake' ? 260 : 120) * (quality === 'low' ? 0.5 : 1));
  for (let k = 0; k < treeCount; k++) {
    const a = R() * Math.PI * 2, r = R() * 600;
    const x = cx + Math.cos(a) * r * 1.4, z = cz + Math.sin(a) * r * 1.1;
    if (x > coastX - 8) continue;
    const dd = grid.minDist(x, z, 2);
    if (dd < hw + SIDEWALK + 3) continue;
    if (!isClear(x, z, 3)) continue;
    const kind = theme === 'forest' || theme === 'blacksea' || theme === 'island' || district.forest ? (R() < 0.6 ? 'pine' : 'round') : theme === 'historic' ? 'cypress' : R() < 0.15 ? 'cypress' : 'round';
    trees.add(kind, x, z, 0.8 + R() * 0.7, R() * 6);
  }
  if (theme === 'rural') {
    // field patches
    const cols = ['#9a8f4a', '#7f8f3d', '#b7a55a', '#6f8a40'];
    for (let k = 0; k < 18; k++) {
      const x = cx + (R() - 0.5) * 1600, z = cz + (R() - 0.5) * 1400;
      if (grid.minDist(x, z, 4) < 70) continue;
      const f = new THREE.Mesh(new THREE.PlaneGeometry(60 + R() * 80, 50 + R() * 80), new THREE.MeshStandardMaterial({ color: pick(cols), roughness: 1 }));
      f.rotation.set(-Math.PI / 2, 0, R() * 3); f.position.set(x, 0.04, z); f.receiveShadow = true;
      group.add(f);
    }
  }
  group.add(batch.build(facade, roofMat));
  group.add(trees.build(theme === 'forest' && district.id === 'cekmekoy'));

  // ---------- distant scenery
  const hillCol = theme === 'blacksea' || theme === 'forest' || district.forest ? ['#35502f', '#4a6338'] : theme === 'rural' ? ['#7d7d4c', '#8f8a57'] : ['#5f6a4c', '#77785e'];
  if (TH.sea) {
    group.add(hills({ cx, cz, r0: 1700, r1: 3400, h: 220, color: hillCol[0], color2: hillCol[1], arc: [Math.PI / 2 + 0.15, Math.PI * 1.5 - 0.15], seed: seedOf(district.id) % 1000 + 1 }));
    if (theme === 'bosphorus' || theme === 'lake') {
      // far shore with houses
      const shoreX = coastX + (theme === 'lake' ? 700 : 950);
      const fs = new THREE.Mesh(new THREE.BoxGeometry(1600, 30, 7000), new THREE.MeshStandardMaterial({ color: hillCol[0], roughness: 1 }));
      fs.position.set(shoreX + 800, -14, 0); group.add(fs);
      group.add(hills({ cx: shoreX + 1800, cz: cz, r0: 0, r1: 1700, h: 240, color: hillCol[0], color2: hillCol[1], arc: [Math.PI / 2, Math.PI * 1.5], seed: 77 }));
      const hb = new BuildingBatch();
      for (let k = 0; k < 340; k++) {
        const z = cz + (R() - 0.5) * 3400, x = shoreX + 20 + R() * 420;
        const sp = spec(theme === 'bosphorus' ? (R() < 0.5 ? 'apart' : 'old') : 'apart');
        hb.addBox(x, z, sp.w, sp.d, sp.h * 0.8, R() * 0.4, sp.col, sp.style, R() * 100, { base: 1 + (x - shoreX) * 0.22 * (0.6 + R() * 0.4) - 4 });
      }
      group.add(hb.build(facade, roofMat));
    }
  } else {
    group.add(hills({ cx, cz, r0: 1700, r1: 3600, h: theme === 'rural' ? 120 : 200, color: hillCol[0], color2: hillCol[1], seed: seedOf(district.id) % 1000 + 1 }));
  }
  setLandmarkNight(night >= 1 ? 1 : night * 0.3);

  // ---------- query helpers
  const nearest = (x, z, hint = -1) => {
    let best = -1, bd = 1e18;
    if (hint >= 0) {
      for (let k = -30; k <= 30; k++) { const i = (hint + k + n) % n; const s = S[i]; const d = (s.x - x) ** 2 + (s.z - z) ** 2; if (d < bd) { bd = d; best = i; } }
    } else {
      for (let i = 0; i < n; i++) { const s = S[i]; const d = (s.x - x) ** 2 + (s.z - z) ** 2; if (d < bd) { bd = d; best = i; } }
    }
    const s = S[best];
    const dx = x - s.x, dz = z - s.z;
    const lat = dx * s.nx + dz * s.nz;
    const along = dx * s.tx + dz * s.tz;
    return { i: best, lat, along, d: s.d + along, s };
  };

  return {
    group, S, n, total, grid, nearest, coastX, center: new THREE.Vector3(cx, 0, cz),
    bounds: { minX, maxX, minZ, maxZ },
    nightU,
    tick(t) { for (const f of tickers) f(t); },
    dispose() {
      group.traverse((o) => {
        if (o.geometry) o.geometry.dispose();
        if (o.material) (Array.isArray(o.material) ? o.material : [o.material]).forEach((m) => { if (m.map && m.map.isCanvasTexture) m.map.dispose(); m.dispose(); });
      });
    },
  };
}
