// Loads the model packs once; hands out clones of characters/props and the shared animation clips.
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import * as SkeletonUtils from 'three/examples/jsm/utils/SkeletonUtils.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

const BASE = (import.meta.env?.BASE_URL || './') + 'assets/';
const loader = new GLTFLoader();
loader.setMeshoptDecoder(MeshoptDecoder);
const cache = {};
export const CLIPS = {};
const CHAR_FILES = ['Knight', 'Rogue_Hooded', 'Barbarian', 'Mage', 'Skeleton_Warrior', 'Skeleton_Mage', 'Skeleton_Rogue', 'Skeleton_Minion'];
const PACKS = ['nature', 'buildings', 'dungeon', 'spooky', 'skelgear', 'fox'];

function load(url) { return new Promise((res, rej) => loader.load(url, res, undefined, rej)); }

export async function loadAll(onProgress = () => {}) {
  const jobs = [
    ...CHAR_FILES.map((n) => ['char:' + n, BASE + 'chars/' + n + '.glb']),
    ...PACKS.map((n) => ['pack:' + n, BASE + n + '.glb']),
    ['anims', BASE + 'anims.glb'],
  ];
  let done = 0;
  await Promise.all(jobs.map(async ([key, url]) => {
    const g = await load(url);
    cache[key] = g;
    done++; onProgress(done / jobs.length);
  }));
  for (const c of cache.anims.animations) CLIPS[c.name] = c;
  // tidy materials: crisp low-poly look
  for (const key of Object.keys(cache)) {
    cache[key].scene.traverse((o) => {
      if (o.isMesh) {
        o.castShadow = true; o.receiveShadow = false;
        const ms = Array.isArray(o.material) ? o.material : [o.material];
        for (const m of ms) { if (m.map) { m.map.anisotropy = 4; } m.roughness = Math.max(0.55, m.roughness ?? 1); m.metalness = Math.min(0.2, m.metalness ?? 0); }
      }
    });
  }
}

// A skinned character clone with its own materials (so it can be tinted)
export function character(name) {
  const src = cache['char:' + name].scene;
  const obj = SkeletonUtils.clone(src);
  obj.traverse((o) => {
    if (o.isMesh) {
      o.material = Array.isArray(o.material) ? o.material.map((m) => m.clone()) : o.material.clone();
      o.castShadow = true;
      o.frustumCulled = false;
    }
  });
  return obj;
}
export function fox() {
  const obj = SkeletonUtils.clone(cache['pack:fox'].scene);
  obj.traverse((o) => { if (o.isMesh) { o.material = o.material.clone(); o.castShadow = true; o.frustumCulled = false; } });
  return { obj, clips: cache['pack:fox'].animations };
}

// A static prop clone (shared geometry/material)
export function prop(pack, name) {
  const root = cache['pack:' + pack].scene.getObjectByName(name);
  if (!root) { console.warn('missing prop', pack, name); return new THREE.Group(); }
  const c = root.clone(true);
  c.position.set(0, 0, 0); c.rotation.set(0, 0, 0); c.scale.set(1, 1, 1);
  return c;
}
// raw node from a character file (weapons etc.)
export function charNode(charName, nodeName) {
  const n = cache['char:' + charName].scene.getObjectByName(nodeName);
  return n ? n.clone(true) : null;
}
export function packNames(pack) { return cache['pack:' + pack].scene.children.map((c) => c.name); }

// ---------------------------------------------------------------------------
// Build a character as ONE skinned mesh per material (huge draw-call saving on phones).
// show: node names to keep visible among `hideable`; attach: [{bone, pack, name, pos?, rot?, scale?}]
const _m = new THREE.Matrix4(), _m2 = new THREE.Matrix4();
function floatAttr(a, size) {
  const out = new Float32Array(a.count * size);
  for (let i = 0; i < a.count; i++) for (let k = 0; k < size; k++) out[i * size + k] = a.getComponent(i, k);
  return new THREE.BufferAttribute(out, size);
}
function normalizeGeo(g, boneIndex) {
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', floatAttr(g.attributes.position, 3));
  if (g.attributes.normal) out.setAttribute('normal', floatAttr(g.attributes.normal, 3));
  else { out.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 3), 3)); }
  out.setAttribute('uv', g.attributes.uv ? floatAttr(g.attributes.uv, 2) : new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2));
  const n = g.attributes.position.count;
  const si = new Uint16Array(n * 4), sw = new Float32Array(n * 4);
  if (boneIndex === undefined && g.attributes.skinIndex) {
    for (let i = 0; i < n; i++) for (let k = 0; k < 4; k++) { si[i * 4 + k] = g.attributes.skinIndex.getComponent(i, k); sw[i * 4 + k] = g.attributes.skinWeight.getComponent(i, k); }
  } else {
    for (let i = 0; i < n; i++) { si[i * 4] = boneIndex || 0; sw[i * 4] = 1; }
  }
  out.setAttribute('skinIndex', new THREE.BufferAttribute(si, 4));
  out.setAttribute('skinWeight', new THREE.BufferAttribute(sw, 4));
  if (g.index) out.setIndex(Array.from(g.index.array));
  else { const idx = new Uint32Array(n); for (let i = 0; i < n; i++) idx[i] = i; out.setIndex(new THREE.BufferAttribute(idx, 1)); }
  return out;
}
export function buildCharacter(name, { hideable = [], show = [], attach = [] } = {}) {
  const obj = SkeletonUtils.clone(cache['char:' + name].scene);
  for (const n of hideable) { const o = obj.getObjectByName(n); if (o) o.visible = show.includes(n); }
  for (const a of attach) {
    const bone = obj.getObjectByName(a.bone) || obj.getObjectByName(THREE.PropertyBinding.sanitizeNodeName(a.bone));
    const p = prop(a.pack, a.name);
    if (!bone || !p) continue;
    if (a.pos) p.position.fromArray(a.pos);
    if (a.rot) p.rotation.fromArray(a.rot);
    if (a.scale) p.scale.setScalar(a.scale);
    bone.add(p);
  }
  obj.updateMatrixWorld(true);
  const skinned = [], rigid = [];
  obj.traverse((o) => {
    if (!o.isMesh) return;
    let vis = true; let p = o; while (p) { if (!p.visible) { vis = false; break; } p = p.parent; }
    if (!vis) return;
    if (o.isSkinnedMesh) skinned.push(o); else rigid.push(o);
  });
  const ref = skinned[0];
  const skeleton = ref.skeleton;
  skeleton.update();
  const refModelInv = new THREE.Matrix4().copy(ref.matrixWorld).invert();
  const byMat = new Map();
  const push = (mat, g) => { const k = mat; if (!byMat.has(k)) byMat.set(k, []); byMat.get(k).push(g); };
  for (const m of skinned) {
    const g = normalizeGeo(m.geometry);
    // meshes may carry different inverse-bind matrices (quantisation): fold the difference into the vertices
    const D = new THREE.Matrix4().copy(skeleton.boneInverses[0]).invert().multiply(m.skeleton.boneInverses[0]);
    _m.copy(ref.bindMatrixInverse).multiply(D).multiply(m.bindMatrix);
    g.applyMatrix4(_m);
    push(Array.isArray(m.material) ? m.material[0] : m.material, g);
  }
  for (const m of rigid) {
    let b = m.parent;
    while (b && !skeleton.bones.includes(b)) b = b.parent;
    const bi = b ? skeleton.bones.indexOf(b) : 0;
    const g = normalizeGeo(m.geometry, bi);
    // v_ref = bindInv * boneMatrix^-1 * bind * modelInv * W * v
    const boneMat = new THREE.Matrix4().multiplyMatrices(skeleton.bones[bi].matrixWorld, skeleton.boneInverses[bi]);
    _m.copy(ref.bindMatrixInverse).multiply(_m2.copy(boneMat).invert()).multiply(ref.bindMatrix).multiply(refModelInv).multiply(m.matrixWorld);
    g.applyMatrix4(_m);
    push(Array.isArray(m.material) ? m.material[0] : m.material, g);
  }
  const parent = ref.parent;
  const meshes = [];
  for (const [mat, geos] of byMat) {
    const geo = mergeGeometries(geos, false);
    geo.computeBoundingSphere();
    geo.boundingSphere.radius *= 2.5;
    const sm = new THREE.SkinnedMesh(geo, mat.clone());
    sm.position.copy(ref.position); sm.quaternion.copy(ref.quaternion); sm.scale.copy(ref.scale);
    sm.castShadow = true;
    sm.frustumCulled = false;
    parent.add(sm);
    sm.bind(skeleton, ref.bindMatrix);
    meshes.push(sm);
  }
  for (const m of [...skinned, ...rigid]) m.parent && m.parent.remove(m);
  // remove leftover empty mesh holders/attached props
  obj.userData.meshes = meshes;
  obj.userData.skeleton = skeleton;
  return obj;
}
