// Trees, water, ground, distant hills.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

function noiseCanvas(size, base, spread, dots = 9000, seed = 1) {
  const c = document.createElement('canvas'); c.width = c.height = size;
  const g = c.getContext('2d');
  g.fillStyle = base; g.fillRect(0, 0, size, size);
  let s = seed;
  const r = () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
  for (let i = 0; i < dots; i++) {
    const v = (r() - 0.5) * spread;
    g.fillStyle = v > 0 ? `rgba(255,255,255,${v})` : `rgba(0,0,0,${-v})`;
    const w = 1 + r() * 3;
    g.fillRect(r() * size, r() * size, w, w);
  }
  return c;
}

export function groundMaterial(color, urban) {
  const c = noiseCanvas(256, color, urban ? 0.16 : 0.3, urban ? 5000 : 12000, 7);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(220, 220);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return new THREE.MeshStandardMaterial({ map: t, roughness: 0.95, metalness: 0 });
}

// Procedural water normal map + reflective standard material (cheap on phones).
let waterNormal = null;
function waterNormalTex() {
  if (waterNormal) return waterNormal;
  const S = 256;
  const h = new Float32Array(S * S);
  const waves = [];
  for (let i = 0; i < 14; i++) waves.push({ kx: Math.round((Math.random() - 0.5) * 16), ky: Math.round((Math.random() - 0.5) * 16), p: Math.random() * 6.28, a: 1 / (1 + i * 0.35) });
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    let v = 0;
    for (const w of waves) v += Math.sin(((w.kx * x + w.ky * y) / S) * Math.PI * 2 + w.p) * w.a;
    h[y * S + x] = v;
  }
  const data = new Uint8Array(S * S * 4);
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const dx = h[y * S + ((x + 1) % S)] - h[y * S + ((x - 1 + S) % S)];
    const dy = h[((y + 1) % S) * S + x] - h[((y - 1 + S) % S) * S + x];
    const n = new THREE.Vector3(-dx * 0.35, -dy * 0.35, 1).normalize();
    const i = (y * S + x) * 4;
    data[i] = (n.x * 0.5 + 0.5) * 255; data[i + 1] = (n.y * 0.5 + 0.5) * 255; data[i + 2] = (n.z * 0.5 + 0.5) * 255; data[i + 3] = 255;
  }
  waterNormal = new THREE.DataTexture(data, S, S, THREE.RGBAFormat);
  waterNormal.wrapS = waterNormal.wrapT = THREE.RepeatWrapping;
  waterNormal.generateMipmaps = true;
  waterNormal.minFilter = THREE.LinearMipmapLinearFilter;
  waterNormal.magFilter = THREE.LinearFilter;
  waterNormal.needsUpdate = true;
  return waterNormal;
}
export function waterMaterial(color = '#1d4a63', night = 0) {
  const n = waterNormalTex().clone();
  n.needsUpdate = true;
  n.repeat.set(90, 90);
  const m = new THREE.MeshPhysicalMaterial({
    color, roughness: 0.08, metalness: 0.0, normalMap: n, normalScale: new THREE.Vector2(0.5, 0.5),
    envMapIntensity: night ? 1.6 : 1.1, clearcoat: 0.6, clearcoatRoughness: 0.15, ior: 1.33, reflectivity: 0.6,
  });
  m.userData.tick = (t) => { n.offset.set(t * 0.004, t * 0.0025); };
  return m;
}

// ----------------------------------------------------------------- trees (instanced)
function tint(geo, color) {
  const c = new THREE.Color(color);
  const n = geo.attributes.position.count;
  const arr = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { arr[i * 3] = c.r; arr[i * 3 + 1] = c.g; arr[i * 3 + 2] = c.b; }
  geo.setAttribute('color', new THREE.BufferAttribute(arr, 3));
  return geo;
}
function jitter(geo, amt, seed = 3) {
  const p = geo.attributes.position;
  let s = seed;
  const r = () => { s = (s * 16807) % 2147483647; return s / 2147483647 - 0.5; };
  const map = new Map();
  for (let i = 0; i < p.count; i++) {
    const k = `${p.getX(i).toFixed(3)},${p.getY(i).toFixed(3)},${p.getZ(i).toFixed(3)}`;
    if (!map.has(k)) map.set(k, [r() * amt, r() * amt, r() * amt]);
    const d = map.get(k);
    p.setXYZ(i, p.getX(i) + d[0], p.getY(i) + d[1], p.getZ(i) + d[2]);
  }
  geo.computeVertexNormals();
  return geo;
}
const TREE_GEOS = {};
function treeGeo(kind) {
  if (TREE_GEOS[kind]) return TREE_GEOS[kind];
  const trunkC = '#5a4330';
  let parts;
  if (kind === 'round') {
    const t = tint(new THREE.CylinderGeometry(0.18, 0.28, 3, 6).translate(0, 1.5, 0), trunkC);
    const a = tint(jitter(new THREE.IcosahedronGeometry(2.4, 0), 0.5, 5).scale(1, 0.85, 1).translate(0, 4.6, 0), '#ffffff');
    const b = tint(jitter(new THREE.IcosahedronGeometry(1.7, 0), 0.4, 9).translate(1.2, 5.6, 0.6), '#f0f0f0');
    const c = tint(jitter(new THREE.IcosahedronGeometry(1.6, 0), 0.4, 13).translate(-1.1, 5.2, -0.7), '#e6e6e6');
    parts = [t, a, b, c];
  } else if (kind === 'pine') {
    const t = tint(new THREE.CylinderGeometry(0.15, 0.25, 3, 6).translate(0, 1.5, 0), trunkC);
    const cones = [];
    for (let i = 0; i < 4; i++) cones.push(tint(jitter(new THREE.ConeGeometry(2.6 - i * 0.55, 3.2, 8), 0.25, 20 + i).translate(0, 3 + i * 1.75, 0), i % 2 ? '#ffffff' : '#e8e8e8'));
    parts = [t, ...cones];
  } else if (kind === 'cypress') {
    const t = tint(new THREE.CylinderGeometry(0.12, 0.18, 1.2, 6).translate(0, 0.6, 0), trunkC);
    const c = tint(jitter(new THREE.CylinderGeometry(0.2, 1.05, 9, 8, 3).translate(0, 5.5, 0), 0.2, 31), '#ffffff');
    const top = tint(new THREE.ConeGeometry(0.2, 1.2, 6).translate(0, 10.6, 0), '#ffffff');
    parts = [t, c, top];
  } else { // palm-ish / bush
    const c = tint(jitter(new THREE.IcosahedronGeometry(1.2, 0), 0.3, 41).scale(1.3, 0.8, 1.3).translate(0, 0.9, 0), '#ffffff');
    parts = [c];
  }
  for (const p of parts) { if (p.index) continue; }
  const g = mergeGeometries(parts.map((p) => (p.index ? p.toNonIndexed() : p)));
  TREE_GEOS[kind] = g;
  return g;
}
const LEAF = { round: ['#4f7a35', '#5d8a3b', '#6b8f3a', '#46702f'], pine: ['#2f5a34', '#284f2e', '#3a6438'], cypress: ['#24462a', '#2b5230'], bush: ['#4f7d39', '#5f8c3f'] };

export class TreeBatch {
  constructor() { this.items = { round: [], pine: [], cypress: [], bush: [] }; }
  add(kind, x, z, scale = 1, rot = 0) { this.items[kind].push([x, z, scale, rot]); }
  build(autumn = false) {
    const group = new THREE.Group();
    const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, flatShading: true });
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), sc = new THREE.Vector3(), p = new THREE.Vector3();
    const col = new THREE.Color();
    for (const kind of Object.keys(this.items)) {
      const list = this.items[kind];
      if (!list.length) continue;
      const im = new THREE.InstancedMesh(treeGeo(kind), mat, list.length);
      list.forEach(([x, z, s, r], i) => {
        q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), r);
        sc.set(s, s * (0.85 + ((i * 37) % 10) / 33), s);
        p.set(x, 0, z);
        m4.compose(p, q, sc);
        im.setMatrixAt(i, m4);
        const pal = LEAF[kind];
        col.set(pal[i % pal.length]);
        if (autumn && i % 4 === 0) col.set('#a8742e');
        im.setColorAt(i, col);
      });
      im.castShadow = false;
      im.receiveShadow = false;
      im.instanceMatrix.needsUpdate = true;
      group.add(im);
    }
    return group;
  }
}

// low-poly hill ring/strip, vertex-coloured
export function hills(opts) {
  const { cx = 0, cz = 0, r0 = 1200, r1 = 2600, h = 160, seg = 96, rings = 6, color = '#55613f', color2 = '#6d7550', arc = [0, Math.PI * 2], seed = 1 } = opts;
  const pos = [], col = [], idx = [];
  const c1 = new THREE.Color(color), c2 = new THREE.Color(color2);
  let s = seed;
  const rnd = () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
  const ph = [rnd() * 6, rnd() * 6, rnd() * 6];
  for (let j = 0; j <= rings; j++) {
    const t = j / rings;
    const r = r0 + (r1 - r0) * t;
    for (let i = 0; i <= seg; i++) {
      const a = arc[0] + ((arc[1] - arc[0]) * i) / seg;
      const n = Math.sin(a * 3 + ph[0]) * 0.5 + Math.sin(a * 7 + ph[1]) * 0.3 + Math.sin(a * 13 + ph[2]) * 0.2;
      const prof = Math.sin(t * Math.PI) * (0.55 + 0.45 * n) + (j === rings ? 0 : 0);
      const y = j === 0 ? -2 : Math.max(-2, h * prof * (0.7 + rnd() * 0.3));
      pos.push(cx + Math.cos(a) * r, y, cz + Math.sin(a) * r);
      const cc = c1.clone().lerp(c2, rnd() * 0.7 + t * 0.2);
      col.push(cc.r, cc.g, cc.b);
    }
  }
  const W = seg + 1;
  for (let j = 0; j < rings; j++) for (let i = 0; i < seg; i++) {
    const a = j * W + i, b = a + 1, c = a + W, d = c + 1;
    idx.push(a, c, b, b, c, d);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, flatShading: true, side: THREE.DoubleSide }));
  return m;
}
