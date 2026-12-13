// Class signature gear, so each hero type reads at a glance (Silkroad / Metin2 style silhouettes):
//   Swordmaster — steel pauldrons with gold trim and a chest crest
//   Ranger      — leather quiver full of fletched arrows and a scarf
//   Warden      — a fur mantle with a tooth necklace
//   Arcanist    — three arcane crystals orbiting the hero and a rune seal floating behind the back
// Everything is placed in character space (y up, z forward) and re-expressed in the bone it rides on.
import * as THREE from 'three';
import { TEX, initTex } from './vfx.js';

const KIT_COLOR = { rowan: '#ffcf5a', lyra: '#7dffb0', garrick: '#ff9a5a', selene: '#9fb4ff' };
const mats = new Map();
const M = (key, make) => { if (!mats.has(key)) { const m = make(); m.userData.gear = true; mats.set(key, m); } return mats.get(key); };
const std = (color, o = {}) => M('s' + color + JSON.stringify(o), () => new THREE.MeshStandardMaterial({ color, roughness: 0.55, metalness: 0.1, flatShading: true, ...o }));
const steel = () => std('#cfd5df', { metalness: 0.92, roughness: 0.28 });
const gold = () => std('#ffcf5a', { metalness: 0.95, roughness: 0.25, emissive: '#5a3a00', emissiveIntensity: 0.25 });

const _m = new THREE.Matrix4(), _inv = new THREE.Matrix4();
// put `o` at character-space position/rotation `pos`/`rot`, parented to `bone`
function attach(root, bone, o, pos, rot = [0, 0, 0], scale = 1) {
  const target = bone || root;
  root.updateMatrixWorld(true);
  const desired = new THREE.Matrix4().compose(new THREE.Vector3(...pos), new THREE.Quaternion().setFromEuler(new THREE.Euler(...rot)), new THREE.Vector3().setScalar(scale));
  // bone-in-root at rest
  _inv.copy(root.matrixWorld).invert();
  _m.multiplyMatrices(_inv, target.matrixWorld);
  const local = _m.clone().invert().multiply(desired);
  local.decompose(o.position, o.quaternion, o.scale);
  target.add(o);
  return o;
}
const mesh = (geo, mat, p = [0, 0, 0], r = [0, 0, 0], s = 1) => { const o = new THREE.Mesh(geo, mat); o.position.fromArray(p); o.rotation.set(...r); if (Array.isArray(s)) o.scale.fromArray(s); else o.scale.setScalar(s); o.castShadow = true; return o; };

function pauldron(side) {
  const g = new THREE.Group();
  g.add(mesh(new THREE.SphereGeometry(0.2, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2), steel(), [0, 0, 0], [0, 0, 0], [1.15, 0.8, 1.05]));
  g.add(mesh(new THREE.SphereGeometry(0.2, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2), steel(), [side * 0.05, -0.07, 0], [0, 0, side * 0.5], [1.05, 0.62, 0.98]));
  g.add(mesh(new THREE.TorusGeometry(0.2, 0.022, 5, 18), gold(), [0, 0.005, 0], [Math.PI / 2, 0, 0], [1.15, 1.05, 1]));
  g.add(mesh(new THREE.ConeGeometry(0.035, 0.12, 5), gold(), [side * 0.04, 0.17, 0], [0, 0, -side * 0.35]));
  return g;
}
function crest(color) {
  const g = new THREE.Group();
  g.add(mesh(new THREE.OctahedronGeometry(0.085, 0), gold(), [0, 0, 0], [0, 0, 0], [1, 1.25, 0.35]));
  g.add(mesh(new THREE.OctahedronGeometry(0.04, 0), std(color, { emissive: color, emissiveIntensity: 1.2, metalness: 0.3, roughness: 0.2 }), [0, 0, 0.022], [0, 0, 0], [1, 1.3, 0.5]));
  return g;
}
function quiver() {
  const g = new THREE.Group();
  const leather = std('#6b4026', { roughness: 0.8 });
  g.add(mesh(new THREE.CylinderGeometry(0.09, 0.075, 0.6, 9), leather));
  for (const y of [-0.22, 0.22]) g.add(mesh(new THREE.TorusGeometry(0.088, 0.016, 4, 14), gold(), [0, y, 0], [Math.PI / 2, 0, 0]));
  const shaft = std('#c8a070'), fl = [std('#e0e0e0', { side: THREE.DoubleSide }), std('#d23a3a', { side: THREE.DoubleSide })];
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2, x = Math.cos(a) * 0.04, z = Math.sin(a) * 0.04, h = 0.3 + (i % 2) * 0.04;
    g.add(mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.36, 4), shaft, [x, 0.3 + h * 0.3, z]));
    for (const r of [0, Math.PI / 2]) g.add(mesh(new THREE.PlaneGeometry(0.05, 0.1), fl[i % 2], [x, 0.38 + h * 0.5, z], [0, r + a, 0]));
  }
  return g;
}
function scarf(color) {
  const g = new THREE.Group(), cloth = std(color, { roughness: 0.9 });
  g.add(mesh(new THREE.TorusGeometry(0.22, 0.075, 6, 16), cloth, [0, 0, 0], [Math.PI / 2, 0, 0], [1.05, 1, 0.75]));
  const tail = mesh(new THREE.BoxGeometry(0.12, 0.42, 0.03), cloth, [0.08, -0.2, -0.2], [0.25, 0, 0.12]);
  g.add(tail); g.userData.tail = tail;
  return g;
}
function furMantle() {
  const g = new THREE.Group();
  const furs = [std('#7a5a3c', { roughness: 1 }), std('#9a7a58', { roughness: 1 }), std('#5e4430', { roughness: 1 })];
  const geo = new THREE.IcosahedronGeometry(0.12, 0);
  for (let i = 0; i < 18; i++) {
    const a = (i / 18) * Math.PI * 2, rx = 0.36, rz = 0.27;
    const front = Math.cos(a) > 0.55; // keep the chest open
    if (front) continue;
    g.add(mesh(geo, furs[i % 3], [Math.sin(a) * rx, Math.abs(Math.sin(a)) * 0.04, Math.cos(a) * rz], [a, a * 2, 0], [1.25, 0.8, 1.1]));
    g.add(mesh(geo, furs[(i + 1) % 3], [Math.sin(a) * (rx + 0.05), -0.1, Math.cos(a) * (rz + 0.04)], [a * 3, a, 0], [0.9, 1.0, 0.8]));
  }
  // tooth necklace
  const cord = std('#2a1a12'), tooth = std('#f4ecd8', { roughness: 0.5 });
  for (let i = 0; i < 5; i++) { const x = (i - 2) * 0.07, y = -0.12 - Math.abs(i - 2) * -0.02; g.add(mesh(new THREE.ConeGeometry(0.022, 0.08, 4), tooth, [x, y - 0.05 + Math.abs(i - 2) * 0.02, 0.27], [Math.PI, 0, 0])); }
  g.add(mesh(new THREE.TorusGeometry(0.2, 0.008, 3, 18, Math.PI), cord, [0, -0.03, 0.2], [Math.PI * 0.62, 0, Math.PI], [1, 1, 1]));
  return g;
}
function arcane(color) {
  initTex();
  const g = new THREE.Group();
  const crystal = std(color, { emissive: color, emissiveIntensity: 0.9, metalness: 0.2, roughness: 0.15, transparent: true, opacity: 0.92 });
  const orbs = [];
  for (let i = 0; i < 3; i++) {
    const o = new THREE.Group();
    o.add(mesh(new THREE.OctahedronGeometry(0.075, 0), crystal, [0, 0, 0], [0, 0, 0], [1, 1.5, 1]));
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: TEX.glow, color, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false }));
    s.scale.setScalar(0.42); o.add(s);
    g.add(o); orbs.push(o);
  }
  g.userData.orbs = orbs;
  return g;
}
function runeSeal(color) {
  initTex();
  const m = new THREE.Mesh(new THREE.CircleGeometry(0.42, 40), new THREE.MeshBasicMaterial({ map: TEX.rune, color, transparent: true, opacity: 0.8, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
  return m;
}

// Adds the gear to a built character. Returns an animate(t) function (or null).
export function addClassGear(obj, d) {
  const B = (n) => obj.getObjectByName(n);
  const chest = B('chest'), head = B('head'), ul = B('upperarml'), ur = B('upperarmr');
  const color = KIT_COLOR[d.kit] || '#ffffff';
  const gear = [];
  if (d.kit === 'rowan') {
    if (ul) gear.push(attach(obj, ul, pauldron(1), [0.35, 1.235, -0.01], [0, 0, -0.32], 1.38));
    if (ur) gear.push(attach(obj, ur, pauldron(-1), [-0.35, 1.235, -0.01], [0, 0, 0.32], 1.38));
    if (chest) gear.push(attach(obj, chest, crest(color), [0, 1.04, 0.27]));
    return null;
  }
  if (d.kit === 'lyra') {
    let sc = null;
    if (chest) { gear.push(attach(obj, chest, quiver(), [0.2, 1.05, -0.36], [-0.2, 0, -0.62], 1.3)); sc = attach(obj, chest, scarf(d.gender === 'f' ? '#2f8a5a' : '#3d6b3a'), [0, 1.2, 0.0]); }
    return sc ? (t) => { sc.userData.tail.rotation.x = 0.25 + Math.sin(t * 3.1) * 0.12; sc.userData.tail.rotation.z = 0.12 + Math.sin(t * 2.3) * 0.08; } : null;
  }
  if (d.kit === 'garrick') {
    if (chest) gear.push(attach(obj, chest, furMantle(), [0, 1.17, -0.02]));
    return null;
  }
  if (d.kit === 'selene') {
    const orbit = arcane(color); obj.add(orbit); // upright, in character space
    const seal = chest ? attach(obj, chest, runeSeal(color), [0, 1.42, d.gender === 'f' ? -0.78 : -0.5], [0, Math.PI, 0], 1.25) : null;
    return (t) => {
      orbit.userData.orbs.forEach((o, i) => { const a = t * 1.3 + (i / 3) * Math.PI * 2; o.position.set(Math.cos(a) * 0.82, 0.95 + Math.sin(t * 2 + i * 2) * 0.12, Math.sin(a) * 0.82); o.rotation.y = t * 2 + i; });
      if (seal) { seal.rotation.z = t * 0.6; seal.material.opacity = 0.6 + Math.sin(t * 2.2) * 0.2; }
    };
  }
  return null;
}
