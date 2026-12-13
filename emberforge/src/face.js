// Face & hair details built in head-bone space of the KayKit adventurer head
// (x = character's left, y = up, z = forward; eyes sit at x ±0.205, y 0.365, z ~0.44).
import * as THREE from 'three';

const mats = new Map();
function mat(key, make) { if (!mats.has(key)) { const m = make(); m.userData.face = true; mats.set(key, m); } return mats.get(key); }
const solid = (color, extra = {}) => mat('s' + color + JSON.stringify(extra), () => new THREE.MeshStandardMaterial({ color, roughness: 0.65, metalness: 0, flatShading: true, ...extra }));
const flat = (color, opacity = 1) => mat('f' + color + opacity, () => new THREE.MeshBasicMaterial({ color, transparent: opacity < 1, opacity, depthWrite: opacity >= 1, side: THREE.DoubleSide }));

const EYE = { x: 0.205, y: 0.365, z: 0.445, w: 0.124, h: 0.126 };
const FACE_Z = (x, y) => 0.5 - 0.55 * x * x - 0.25 * Math.max(0, y - 0.4) ** 2; // rough front surface

function mesh(geo, m, pos, rot = [0, 0, 0], scale = 1) {
  const o = new THREE.Mesh(geo, m);
  o.position.fromArray(pos); o.rotation.fromArray(rot);
  if (Array.isArray(scale)) o.scale.fromArray(scale); else o.scale.setScalar(scale);
  return o;
}

// ---------------------------------------------------------------------------------------------
// Painted anime-style eyes, mouth and blush (canvas decals) — the KayKit black bead eyes are
// flattened into skin at load time (assets.js), these planes sit on the face surface instead.
const texCache = new Map();
const shade = (hex, k) => { const c = new THREE.Color(hex); if (k < 0) c.lerp(new THREE.Color('#000'), -k); else c.lerp(new THREE.Color('#fff'), k); return '#' + c.getHexString(); };
function canvasTex(key, w, h, draw) {
  if (texCache.has(key)) return texCache.get(key);
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const g = c.getContext('2d'); draw(g, w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  texCache.set(key, t); return t;
}
// one eye of the character's LEFT side (outer corner = canvas right); mirrored for the other eye
function eyeTex(fem, iris, lid) {
  return canvasTex('eye' + fem + iris + lid, 256, 200, (g) => {
    const up = fem ? [[40, 122], [62, 52], [150, 30], [222, 92]] : [[40, 118], [70, 66], [160, 50], [224, 98]];
    const lo = fem ? [[222, 92], [205, 158], [92, 170], [40, 122]] : [[224, 98], [200, 150], [96, 156], [40, 118]];
    const shape = () => { g.beginPath(); g.moveTo(...up[0]); g.bezierCurveTo(...up[1], ...up[2], ...up[3]); g.bezierCurveTo(...lo[1], ...lo[2], ...lo[3]); g.closePath(); };
    // sclera with a soft shadow under the upper lid
    shape(); const sg = g.createLinearGradient(0, 30, 0, 170); sg.addColorStop(0, '#d9cfd6'); sg.addColorStop(0.35, '#fbf8f6'); sg.addColorStop(1, '#f1eaea'); g.fillStyle = sg; g.fill();
    g.save(); shape(); g.clip();
    // iris: deep top, glowing bottom, darker rim, fine radial fibres
    const cx = 128, cy = fem ? 106 : 104, rx = fem ? 50 : 42, ry = fem ? 60 : 48;
    const ig = g.createLinearGradient(0, cy - ry, 0, cy + ry); ig.addColorStop(0, shade(iris, -0.62)); ig.addColorStop(0.45, shade(iris, -0.1)); ig.addColorStop(0.85, shade(iris, 0.35)); ig.addColorStop(1, shade(iris, 0.5));
    g.beginPath(); g.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2); g.fillStyle = ig; g.fill();
    g.strokeStyle = shade(iris, -0.3); g.globalAlpha = 0.35; g.lineWidth = 2;
    for (let a = 0; a < Math.PI * 2; a += 0.21) { g.beginPath(); g.moveTo(cx + Math.cos(a) * rx * 0.42, cy + Math.sin(a) * ry * 0.42); g.lineTo(cx + Math.cos(a) * rx * 0.92, cy + Math.sin(a) * ry * 0.92); g.stroke(); }
    g.globalAlpha = 1; g.lineWidth = 5; g.strokeStyle = shade(iris, -0.7); g.beginPath(); g.ellipse(cx, cy, rx - 2, ry - 2, 0, 0, Math.PI * 2); g.stroke();
    // pupil
    g.beginPath(); g.ellipse(cx, cy - 2, rx * 0.42, ry * 0.46, 0, 0, Math.PI * 2); g.fillStyle = '#120a12'; g.fill();
    // lid shadow over the top of the eye
    const lg = g.createLinearGradient(0, 30, 0, 95); lg.addColorStop(0, 'rgba(40,20,30,0.55)'); lg.addColorStop(1, 'rgba(40,20,30,0)'); g.fillStyle = lg; g.fillRect(0, 0, 256, 100);
    // highlights
    g.fillStyle = '#ffffff'; g.beginPath(); g.ellipse(cx - rx * 0.38, cy - ry * 0.4, fem ? 15 : 11, fem ? 13 : 9, -0.4, 0, Math.PI * 2); g.fill();
    g.globalAlpha = 0.85; g.beginPath(); g.ellipse(cx + rx * 0.4, cy + ry * 0.45, fem ? 7 : 5, fem ? 6 : 4, 0, 0, Math.PI * 2); g.fill(); g.globalAlpha = 1;
    g.restore();
    // upper lid line: bold, thicker toward the outer corner; women get a lash wing
    g.lineCap = 'round'; g.lineJoin = 'round'; g.strokeStyle = lid; g.fillStyle = lid;
    g.beginPath(); g.moveTo(...up[0]); g.bezierCurveTo(...up[1], ...up[2], ...up[3]); g.lineWidth = fem ? 12 : 11; g.stroke();
    g.beginPath(); g.moveTo(up[2][0] - 10, up[2][1] + 14); g.bezierCurveTo(up[2][0] + 30, up[2][1] + 8, up[3][0] - 6, up[3][1] - 26, up[3][0] + 4, up[3][1] + 2); g.lineWidth = fem ? 18 : 14; g.stroke();
    if (fem) {
      g.beginPath(); g.moveTo(196, 62); g.quadraticCurveTo(230, 58, 248, 44); g.quadraticCurveTo(236, 72, 224, 90); g.closePath(); g.fill();
      g.beginPath(); g.moveTo(204, 74); g.quadraticCurveTo(236, 76, 250, 70); g.quadraticCurveTo(236, 88, 222, 96); g.closePath(); g.fill();
      g.globalAlpha = 0.3; g.lineWidth = 3; g.beginPath(); g.moveTo(74, 44); g.bezierCurveTo(104, 12, 170, 6, 212, 50); g.stroke(); g.globalAlpha = 1;
    }
    // lower lid hint (outer half)
    g.globalAlpha = fem ? 0.55 : 0.4; g.lineWidth = 3; g.beginPath(); g.moveTo(...lo[0]); g.bezierCurveTo(...lo[1], lo[2][0] + 40, lo[2][1] - 4, lo[2][0] + 10, lo[2][1] - 2); g.stroke(); g.globalAlpha = 1;
  });
}
function mouthTex(fem, color) {
  return canvasTex('mouth' + fem + color, 128, 64, (g) => {
    g.lineCap = 'round';
    if (fem) {
      // soft closed smile: a little lower-lip tint under a fine line
      const lg = g.createRadialGradient(64, 36, 2, 64, 36, 26); lg.addColorStop(0, color); lg.addColorStop(1, 'rgba(0,0,0,0)');
      g.globalAlpha = 0.45; g.fillStyle = lg; g.beginPath(); g.ellipse(64, 37, 22, 9, 0, 0, Math.PI * 2); g.fill(); g.globalAlpha = 1;
      g.strokeStyle = shade(color, -0.55); g.lineWidth = 4; g.beginPath(); g.moveTo(40, 26); g.quadraticCurveTo(64, 40, 88, 26); g.stroke();
    } else {
      g.strokeStyle = '#7a4434'; g.lineWidth = 5; g.beginPath(); g.moveTo(42, 30); g.quadraticCurveTo(64, 38, 86, 28); g.stroke();
    }
  });
}
const blushTex = () => canvasTex('blush', 64, 64, (g) => { const r = g.createRadialGradient(32, 32, 2, 32, 32, 30); r.addColorStop(0, 'rgba(255,120,140,0.9)'); r.addColorStop(1, 'rgba(255,120,140,0)'); g.fillStyle = r; g.fillRect(0, 0, 64, 64); });
const decalMat = (key, map, opacity = 1) => mat('d' + key + opacity, () => new THREE.MeshStandardMaterial({ map, transparent: true, opacity, depthWrite: false, side: THREE.DoubleSide, roughness: 0.5, metalness: 0, emissive: '#ffffff', emissiveMap: map, emissiveIntensity: 0.12, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));

const IRIS = { rowan: '#4f7fb8', kael: '#5f8a3a', garrick: '#8a5a2e', aldric: '#6c8fb4' };
export const EYE_Z = (x) => 0.4624 - 1.3 * x * x; // front of the face across the eye band (head-bone space)
function eyeGeo(w, h, cx, cy, side) {
  const geo = new THREE.PlaneGeometry(w, h, 10, 6), p = geo.attributes.position, uv = geo.attributes.uv;
  for (let i = 0; i < p.count; i++) {
    const x = side * (cx + p.getX(i)), y = cy + p.getY(i);
    p.setXYZ(i, x, y, EYE_Z(x) + 0.009);
    if (side < 0) uv.setX(i, 1 - uv.getX(i));
  }
  geo.computeVertexNormals();
  return geo;
}
function eyes(g, d) {
  const fem = d.gender === 'f', iris = (d.face && d.face.iris) || IRIS[d.id] || '#6a4a2a';
  const lid = fem ? '#2a141c' : '#2a1c18';
  const m = decalMat('eye' + fem + iris, eyeTex(fem, iris, lid));
  const w = fem ? 0.235 : 0.215, h = w * 200 / 256;
  for (const s of [-1, 1]) { const o = new THREE.Mesh(eyeGeo(w, h, 0.208, fem ? 0.362 : 0.358, s), m); o.renderOrder = 2; g.add(o); }
}
function mouth(g, d) {
  const fem = d.gender === 'f';
  const bearded = (d.parts || []).some((p) => p.mesh === 'Barbarian_Head') || (d.model === 'Barbarian' && !(d.parts || []).length);
  if (bearded) return;
  const o = mesh(new THREE.PlaneGeometry(0.11, 0.055), decalMat('mouth' + fem, mouthTex(fem, (d.face && d.face.lips) || '#e0607a')), [0, 0.163, 0.434], [-0.52, 0, 0]);
  o.renderOrder = 2; g.add(o);
}
function blush(g) {
  const geo = new THREE.PlaneGeometry(0.15, 0.08), m = decalMat('blush', blushTex(), 0.32);
  for (const s of [-1, 1]) { const x = s * 0.3, y = 0.25; const o = mesh(geo, m, [x, y, EYE_Z(x) - 0.012], [0, s * 0.62, 0]); o.renderOrder = 2; g.add(o); }
}

// long hair falling down the back (open shell behind the head, jagged tips)
function longHair(g, color, len = 1.25) {
  const geo = new THREE.CylinderGeometry(0.53, 0.47, len, 18, 5, true, Math.PI - 1.75, 3.5);
  const p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const y = p.getY(i), a = Math.atan2(p.getX(i), p.getZ(i));
    const t = Math.max(0, (len / 2 - y) / len); // 0 at the crown, 1 at the tips
    let k = 1 + 0.13 * t + 0.035 * Math.sin(a * 9) * Math.min(1, t * 3); // flare + strands
    if (y < -len / 2 + 0.01) p.setY(i, y - 0.12 * (0.5 + 0.5 * Math.cos(a * 9)) - 0.06 * Math.cos(a * 2));
    p.setX(i, p.getX(i) * k); p.setZ(i, p.getZ(i) * k);
  }
  geo.computeVertexNormals();
  g.add(mesh(geo, solid(color, { side: THREE.DoubleSide }), [0, 0.56 - len / 2, -0.04]));
  // two locks framing the face, over the shoulders
  const lock = new THREE.CylinderGeometry(0.08, 0.03, 0.7, 6, 3);
  const lp = lock.attributes.position;
  for (let i = 0; i < lp.count; i++) { const y = lp.getY(i); lp.setZ(i, lp.getZ(i) + 0.06 * Math.sin((0.35 - y) * 4)); }
  lock.computeVertexNormals();
  for (const s of [-1, 1]) g.add(mesh(lock, solid(color), [s * 0.47, 0.0, 0.12], [0.1, 0, s * 0.1]));
}

function ponytail(g, color, band = '#ffd23f') {
  const geo = new THREE.IcosahedronGeometry(1, 1);
  const m = solid(color);
  [[0.62, -0.5, 0.17], [0.42, -0.66, 0.17], [0.16, -0.7, 0.155], [-0.1, -0.66, 0.13], [-0.34, -0.58, 0.1], [-0.52, -0.5, 0.065]].forEach(([y, z, r], i) => g.add(mesh(geo, m, [0, y, z], [0.3 * i, 0, 0], [r, r * 1.25, r])));
  g.add(mesh(new THREE.TorusGeometry(0.11, 0.035, 6, 12), solid(band, { metalness: 0.7, roughness: 0.3 }), [0, 0.6, -0.56], [0.5, 0, 0]));
}

function braids(g, color) {
  const geo = new THREE.IcosahedronGeometry(1, 1);
  const m = solid(color);
  for (const s of [-1, 1]) {
    for (let i = 0; i < 7; i++) {
      const t = i / 6;
      g.add(mesh(geo, m, [s * (0.46 - t * 0.08), 0.18 - t * 0.85, 0.02 + t * 0.2], [0, 0, s * 0.4], (0.1 - t * 0.035)));
    }
    g.add(mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.05, 8), solid('#e8d27a', { metalness: 0.6 }), [s * 0.385, -0.72, 0.23]));
  }
}

function flower(g, color, pos, size = 1) {
  const petal = new THREE.SphereGeometry(1, 8, 5);
  const grp = new THREE.Group(); grp.position.fromArray(pos); grp.rotation.set(0, Math.sign(pos[0]) * 0.9, 0); grp.scale.setScalar(size);
  for (let i = 0; i < 5; i++) { const a = (i / 5) * Math.PI * 2; grp.add(mesh(petal, solid(color), [Math.cos(a) * 0.055, Math.sin(a) * 0.055, 0], [0, 0, a], [0.05, 0.03, 0.02])); }
  grp.add(mesh(petal, solid('#ffe066'), [0, 0, 0.012], [0, 0, 0], 0.028));
  g.add(grp);
}

function circlet(g) {
  const gold = solid('#ffcf4a', { metalness: 0.85, roughness: 0.3, emissive: '#5a3a00', emissiveIntensity: 0.3 });
  g.add(mesh(new THREE.TorusGeometry(0.54, 0.024, 6, 32), gold, [0, 0.64, 0.0], [Math.PI / 2 - 0.22, 0, 0]));
  g.add(mesh(new THREE.OctahedronGeometry(0.05, 0), solid('#ff4d6a', { roughness: 0.2, emissive: '#801020', emissiveIntensity: 0.5 }), [0, 0.76, 0.53], [0, 0, 0], [0.8, 1.2, 0.5]));
}

// The full set for a hero; returns a Group to hang on the head bone
export function faceDetails(d) {
  const g = new THREE.Group();
  const f = d.face || {};
  eyes(g, d);
  mouth(g, d);
  if (d.gender === 'f') {
    blush(g);
    if (f.hair === 'long') longHair(g, d.hair || '#9b5a43', f.len || 1.25);
    if (f.hair === 'ponytail') ponytail(g, d.hair || '#9b5a43');
    if (f.hair === 'braids') braids(g, d.hair || '#9b5a43');
    if (f.flower) flower(g, f.flower, [0.44, 0.62, 0.22], 1);
    if (f.circlet) circlet(g);
  }
  return g;
}
