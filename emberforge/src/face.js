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

// sparkle in every eye (all heroes) — makes the faces read alive
function highlights(g, iris) {
  const geo = new THREE.CircleGeometry(1, 14);
  for (const s of [-1, 1]) {
    if (iris) {
      g.add(mesh(geo, flat(iris), [s * EYE.x, EYE.y - 0.004, EYE.z + 0.007], [0, 0, 0], [0.043, 0.047, 1]));
      g.add(mesh(geo, flat('#0c0810'), [s * EYE.x, EYE.y - 0.004, EYE.z + 0.009], [0, 0, 0], [0.022, 0.026, 1]));
    }
    g.add(mesh(geo, flat('#ffffff'), [s * EYE.x - 0.028, EYE.y + 0.03, EYE.z + 0.012], [0, 0, 0], 0.024));
    g.add(mesh(geo, flat('#ffffff'), [s * EYE.x + 0.02, EYE.y - 0.022, EYE.z + 0.012], [0, 0, 0], 0.011));
  }
}

// winged upper lash line + three lashes flicking outwards
function lashes(g) {
  const shape = new THREE.Shape();
  // upper lid arc from inner corner to a flick past the outer corner (drawn for the character's left eye; x+ = outward)
  const a0 = Math.PI * 0.92, a1 = Math.PI * 0.05;
  const rx = 0.074, ry = 0.074;
  shape.moveTo(Math.cos(a0) * rx, Math.sin(a0) * ry);
  for (let i = 1; i <= 10; i++) { const a = a0 + (a1 - a0) * (i / 10); shape.lineTo(Math.cos(a) * rx, Math.sin(a) * ry); }
  shape.lineTo(0.112, 0.05); // the wing
  for (let i = 10; i >= 0; i--) { const a = a0 + (a1 - a0) * (i / 10); shape.lineTo(Math.cos(a) * (rx - 0.017), Math.sin(a) * (ry - 0.02) + 0.004); }
  const lid = new THREE.ShapeGeometry(shape);
  const lash = new THREE.ShapeGeometry(new THREE.Shape([new THREE.Vector2(-0.008, 0), new THREE.Vector2(0.008, 0), new THREE.Vector2(0.003, 0.05)]));
  const black = flat('#1a1016');
  for (const s of [-1, 1]) {
    const grp = new THREE.Group(); grp.position.set(s * EYE.x, EYE.y + 0.004, EYE.z + 0.016); grp.scale.x = s; // mirror for the right eye
    grp.add(new THREE.Mesh(lid, black));
    [[0.04, 0.06, -0.5], [0.064, 0.045, -0.85], [0.082, 0.024, -1.15]].forEach(([x, y, r]) => grp.add(mesh(lash, black, [x, y, 0], [0, 0, r])));
    g.add(grp);
  }
}

function lips(g, color) {
  const m = solid(color, { roughness: 0.35 });
  const geo = new THREE.SphereGeometry(1, 10, 6);
  g.add(mesh(geo, m, [-0.03, 0.165, 0.452], [0, 0, 0.25], [0.04, 0.019, 0.012]));
  g.add(mesh(geo, m, [0.03, 0.165, 0.452], [0, 0, -0.25], [0.04, 0.019, 0.012]));
  g.add(mesh(geo, m, [0, 0.146, 0.45], [0, 0, 0], [0.048, 0.02, 0.012]));
}

function blush(g) {
  const geo = new THREE.CircleGeometry(1, 16);
  for (const s of [-1, 1]) {
    const x = s * 0.3, y = 0.235;
    g.add(mesh(geo, flat('#ff6f8e', 0.38), [x, y, FACE_Z(x, y) - 0.035], [0, s * 0.55, 0], [0.075, 0.045, 1]));
  }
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
  highlights(g, d.gender === 'f' ? f.iris || '#6a4a2a' : null);
  if (d.gender === 'f') {
    lashes(g);
    lips(g, f.lips || '#d9506e');
    blush(g);
    if (f.hair === 'long') longHair(g, d.hair || '#9b5a43', f.len || 1.25);
    if (f.hair === 'ponytail') ponytail(g, d.hair || '#9b5a43');
    if (f.hair === 'braids') braids(g, d.hair || '#9b5a43');
    if (f.flower) flower(g, f.flower, [0.44, 0.62, 0.22], 1);
    if (f.circlet) circlet(g);
  }
  return g;
}
