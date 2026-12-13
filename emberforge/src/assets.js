// Loads the model packs once; hands out clones of characters/props and the shared animation clips.
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import * as SkeletonUtils from 'three/examples/jsm/utils/SkeletonUtils.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { faceDetails } from './face.js';

const BASE = (import.meta.env?.BASE_URL || './') + 'assets/';
const loader = new GLTFLoader();
loader.setMeshoptDecoder(MeshoptDecoder);
const cache = {};
export const CLIPS = {};
const CHAR_FILES = ['Knight', 'Rogue_Hooded', 'Rogue', 'Barbarian', 'Mage', 'Skeleton_Warrior', 'Skeleton_Mage', 'Skeleton_Rogue', 'Skeleton_Minion'];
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
  // repaint faces: the bead eyes become flat skin (painted eyes go on top), noses get a bit smaller
  for (const n of CHAR_FILES) if (!n.startsWith('Skeleton')) cache['char:' + n].scene.traverse((o) => { if (o.isSkinnedMesh && /_Head$/.test(o.name)) reshapeHead(o); });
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
// Hair/beard sit in one column of the shared KayKit gradient atlas: recolor just that block.
const hairTex = new Map();
function recolorHair(map, color) {
  const key = map.uuid + color;
  if (hairTex.has(key)) return hairTex.get(key);
  const img = map.image, W = img.width, H = img.height;
  const c = document.createElement('canvas'); c.width = W; c.height = H;
  const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(img, 0, 0);
  const x0 = Math.floor(W * 0.13), x1 = Math.ceil(W * 0.25), y1 = Math.ceil(H * 0.27);
  const d = g.getImageData(x0, 0, x1 - x0, y1);
  const px = d.data, T = {}; new THREE.Color(color).getRGB(T, THREE.SRGBColorSpace);
  let sum = 0, n = 0;
  for (let i = 0; i < px.length; i += 4) { sum += 0.3 * px[i] + 0.59 * px[i + 1] + 0.11 * px[i + 2]; n++; }
  const mid = Math.max(20, sum / n);
  const tr = T.r * 255, tg = T.g * 255, tb = T.b * 255;
  for (let i = 0; i < px.length; i += 4) {
    const l = (0.3 * px[i] + 0.59 * px[i + 1] + 0.11 * px[i + 2]) / mid;
    const k = 0.35 + 0.65 * l;
    px[i] = Math.min(255, tr * k); px[i + 1] = Math.min(255, tg * k); px[i + 2] = Math.min(255, tb * k);
  }
  g.putImageData(d, x0, 0);
  const t = new THREE.CanvasTexture(c);
  t.flipY = map.flipY; t.colorSpace = map.colorSpace; t.wrapS = map.wrapS; t.wrapT = map.wrapT; t.anisotropy = 4;
  t.magFilter = map.magFilter; t.minFilter = map.minFilter;
  hairTex.set(key, t);
  return t;
}
// A skinned part taken from another adventurer (same rig): re-expressed in this skeleton's bind space.
// Softer, feminine face on the shared head: thinner arched brows, smaller nose (head-bone space).
function feminize(v, u, w) {
  const hair = u > 0.13 && u < 0.25 && w < 0.27;
  const ax = Math.abs(v.x);
  if (hair && v.y > 0.43 && v.y < 0.556 && ax > 0.08 && ax < 0.34 && v.z < 0.47) {
    const arch = 0.03 * Math.max(0, 1 - ((ax - 0.2) / 0.14) ** 2);
    v.y = 0.497 + (v.y - 0.49) * 0.38 + arch;
    v.z = 0.36 + (v.z - 0.36) * 0.9;
  } else if (!hair && ax < 0.1 && v.y > 0.19 && v.y < 0.31 && v.z > 0.445) {
    v.z = 0.442 + (v.z - 0.442) * 0.3; v.x *= 0.6; v.y = 0.27 + (v.y - 0.27) * 0.68;
  }
}
function reshapeHead(m) {
  const geo = m.geometry; if (geo.userData.reshaped) return; geo.userData.reshaped = true;
  const hi = m.skeleton.bones.findIndex((b) => b.name === 'head'); if (hi < 0) return;
  const toLocal = new THREE.Matrix4().copy(m.skeleton.boneInverses[hi]).multiply(m.bindMatrix), back = toLocal.clone().invert();
  const pos = geo.attributes.position, uv = geo.attributes.uv, v = new THREE.Vector3();
  // a skin texel: the face vertex nearest the inner eye corner
  let best = 1e9, su = 0, sv = 0;
  for (let i = 0; i < pos.count; i++) { const u = uv.getX(i), w = uv.getY(i); if (u > 0.28 && u < 0.33) continue; v.fromBufferAttribute(pos, i).applyMatrix4(toLocal); const d = (Math.abs(v.x) - 0.12) ** 2 + (v.y - 0.38) ** 2 + (v.z - 0.44) ** 2; if (d < best) { best = d; su = u; sv = w; } }
  const zFace = (ax) => 0.4624 - 1.3 * ax * ax;
  const flat = [];
  for (let i = 0; i < pos.count; i++) {
    const u = uv.getX(i), w = uv.getY(i);
    v.fromBufferAttribute(pos, i).applyMatrix4(toLocal);
    const ax = Math.abs(v.x);
    if (u > 0.28 && u < 0.33 && w < 0.2 && ax > 0.12 && ax < 0.29 && v.y > 0.29 && v.y < 0.44) {
      if (v.z > zFace(ax) - 0.03) { v.z = zFace(ax) - 0.012; flat.push([i, Math.sign(v.x) * 2.6 * ax]); }
      uv.setXY(i, su, sv);
    } else if (!(u > 0.13 && u < 0.25 && w < 0.27) && ax < 0.1 && v.y > 0.19 && v.y < 0.31 && v.z > 0.445) {
      v.z = 0.445 + (v.z - 0.445) * 0.62; v.x *= 0.85;
    } else continue;
    v.applyMatrix4(back); pos.setXYZ(i, v.x, v.y, v.z);
  }
  pos.needsUpdate = true; uv.needsUpdate = true; geo.computeVertexNormals();
  // flattened eye patches take the face's own normal so no outline of the old bead shows
  const nm = new THREE.Matrix3().getNormalMatrix(back), nor = geo.attributes.normal;
  for (const [i, slope] of flat) { v.set(slope, 0, 1).normalize().applyMatrix3(nm).normalize(); nor.setXYZ(i, v.x, v.y, v.z); }
}
// A skinned part taken from another adventurer (same rig): re-expressed in this skeleton's bind space.
function foreignPart(skeleton, refBindInv, from, meshName, fem = false) {
  const src = cache['char:' + from].scene.getObjectByName(meshName);
  if (!src || !src.isSkinnedMesh) return null;
  const g = normalizeGeo(src.geometry);
  const S2 = src.skeleton;
  const map = S2.bones.map((b) => Math.max(0, skeleton.bones.findIndex((x) => x.name === b.name)));
  const headIdx = S2.bones.findIndex((b) => b.name === 'head');
  const si = g.attributes.skinIndex, sw = g.attributes.skinWeight, pos = g.attributes.position, nor = g.attributes.normal, uv = g.attributes.uv;
  const v = new THREE.Vector3();
  const mats = new Map();
  for (let i = 0; i < pos.count; i++) {
    let best = 0, bw = -1;
    for (let k = 0; k < 4; k++) { const w = sw.getComponent(i, k); if (w > bw) { bw = w; best = si.getComponent(i, k); } }
    if (!mats.has(best)) {
      const j = map[best];
      const toLocal = new THREE.Matrix4().copy(S2.boneInverses[best]).multiply(src.bindMatrix);
      const toTarget = new THREE.Matrix4().copy(refBindInv).multiply(new THREE.Matrix4().copy(skeleton.boneInverses[j]).invert());
      const m = new THREE.Matrix4().multiplyMatrices(toTarget, toLocal);
      mats.set(best, [toLocal, toTarget, new THREE.Matrix3().getNormalMatrix(m)]);
    }
    const [toLocal, toTarget, nm] = mats.get(best);
    v.fromBufferAttribute(pos, i).applyMatrix4(toLocal);
    if (fem && best === headIdx) feminize(v, uv.getX(i), uv.getY(i));
    v.applyMatrix4(toTarget); pos.setXYZ(i, v.x, v.y, v.z);
    v.fromBufferAttribute(nor, i).applyMatrix3(nm).normalize(); nor.setXYZ(i, v.x, v.y, v.z);
    for (let k = 0; k < 4; k++) si.setComponent(i, k, map[si.getComponent(i, k)]);
  }
  if (fem) g.computeVertexNormals();
  return { g, mat: src.material };
}
export function buildCharacter(name, { hideable = [], show = [], attach = [], parts = [], hide = [], hair = null, face = null } = {}) {
  const obj = SkeletonUtils.clone(cache['char:' + name].scene);
  for (const n of hideable) { const o = obj.getObjectByName(n); if (o) o.visible = show.includes(n); }
  for (const n of hide) { const o = obj.getObjectByName(n); if (o) o.visible = false; }
  if (face) { const hb = obj.getObjectByName('head'); if (hb) hb.add(faceDetails(face)); }
  for (const a of attach) {
    const bone = obj.getObjectByName(a.bone) || obj.getObjectByName(THREE.PropertyBinding.sanitizeNodeName(a.bone));
    const p = prop(a.pack, a.name);
    if (!bone || !p) continue;
    if (a.color) p.traverse((o) => { if (o.isMesh) { o.material = o.material.clone(); o.material.color.set(a.color); } });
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
  const headMats = new Map();
  const hairMat = (mat) => {
    if (!hair || !mat.map) return mat;
    if (!headMats.has(mat)) { const c = mat.clone(); c.map = recolorHair(mat.map, hair); headMats.set(mat, c); }
    return headMats.get(mat);
  };
  for (const p of parts) {
    const f = foreignPart(skeleton, ref.bindMatrixInverse, p.from, p.mesh, !!(face && face.gender === 'f'));
    if (f) push(hairMat(f.mat), f.g);
  }
  for (const m of skinned) {
    const g = normalizeGeo(m.geometry);
    // meshes may carry different inverse-bind matrices (quantisation): fold the difference into the vertices
    const D = new THREE.Matrix4().copy(skeleton.boneInverses[0]).invert().multiply(m.skeleton.boneInverses[0]);
    _m.copy(ref.bindMatrixInverse).multiply(D).multiply(m.bindMatrix);
    g.applyMatrix4(_m);
    const mat0 = Array.isArray(m.material) ? m.material[0] : m.material;
    push(/_Head/.test(m.name) ? hairMat(mat0) : mat0, g);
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

// ---------------------------------------------------------------------------
// Fox pets: recolour the fur in the real texture (keeps the white chest / dark paws) instead of a flat colour.
const furCache = new Map();
export function foxSkin(obj, tint, emissive, glow = 0.06) {
  obj.traverse((o) => {
    if (!o.isMesh) return;
    const src = o.userData.furSrc || o.material.map; o.userData.furSrc = src;
    if (src && tint && tint.toLowerCase() !== '#ffffff') {
      const key = src.uuid + tint;
      if (!furCache.has(key)) {
        const img = src.image, c = document.createElement('canvas'); c.width = img.width; c.height = img.height;
        const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(img, 0, 0);
        const d = g.getImageData(0, 0, c.width, c.height), px = d.data;
        const T = new THREE.Color(tint), hsl = {}; T.getHSL(hsl);
        const col = new THREE.Color(), h2 = {};
        for (let i = 0; i < px.length; i += 4) {
          col.setRGB(px[i] / 255, px[i + 1] / 255, px[i + 2] / 255, THREE.SRGBColorSpace); col.getHSL(h2, THREE.SRGBColorSpace);
          if (h2.s < 0.22 || h2.h > 0.16 || h2.l < 0.08) continue; // keep whites, greys, blacks
          const l = Math.min(0.95, h2.l * (0.35 + hsl.l * 1.25));
          col.setHSL(hsl.h, Math.min(1, hsl.s * 0.85 + 0.1), l, THREE.SRGBColorSpace);
          const out = {}; col.getRGB(out, THREE.SRGBColorSpace);
          px[i] = out.r * 255; px[i + 1] = out.g * 255; px[i + 2] = out.b * 255;
        }
        g.putImageData(d, 0, 0);
        const t = new THREE.CanvasTexture(c); t.flipY = src.flipY; t.colorSpace = src.colorSpace; t.anisotropy = 4;
        furCache.set(key, t);
      }
      o.material.map = furCache.get(key);
    } else if (src) o.material.map = src;
    o.material.color.set('#ffffff'); o.material.roughness = 0.75; o.material.metalness = 0;
    o.material.emissive = new THREE.Color(emissive || '#000'); o.material.emissiveIntensity = glow;
    o.material.needsUpdate = true;
    addRim(o.material, emissive || '#ffffff', 0.45);
  });
}
// soft rim light so characters stand out from the ground (cheap fresnel term)
export function addRim(m, color, strength) {
  if (!m || !m.isMeshStandardMaterial || m.userData.face) return;
  if (m.userData.rimC) { m.userData.rimC.value.set(color); m.userData.rimS.value = strength; return; }
  m.userData.rimC = { value: new THREE.Color(color) }; m.userData.rimS = { value: strength };
  const prev = m.onBeforeCompile;
  m.onBeforeCompile = (sh, r) => {
    if (prev) prev(sh, r);
    sh.uniforms.rimColor = m.userData.rimC; sh.uniforms.rimS = m.userData.rimS;
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec3 rimColor; uniform float rimS;')
      .replace('#include <opaque_fragment>', 'float rimF = pow(1.0 - saturate(dot(normal, normalize(vViewPosition))), 2.6);\n  outgoingLight += rimColor * rimF * rimS;\n#include <opaque_fragment>');
    // grey, unsaturated texels of the outfit (armour plates, buckles, blades) become polished metal;
    // the hair/beard column of the atlas is left alone
    if (m.userData.sheen) sh.fragmentShader = sh.fragmentShader.replace('#include <metalnessmap_fragment>', `#include <metalnessmap_fragment>
#ifdef USE_MAP
  { vec3 dc = diffuseColor.rgb; float mx = max(dc.r, max(dc.g, dc.b)), mn = min(dc.r, min(dc.g, dc.b)); float sat = (mx - mn) / max(mx, 1e-3);
    float metal = (1.0 - smoothstep(0.08, 0.2, sat)) * smoothstep(0.06, 0.2, mx) * (1.0 - smoothstep(0.7, 0.9, mx));
    if (vMapUv.x > 0.13 && vMapUv.x < 0.25 && vMapUv.y < 0.27) metal = 0.0;
    metalnessFactor = mix(metalnessFactor, 0.85, metal); roughnessFactor = mix(roughnessFactor, 0.3, metal); }
#endif`);
  };
  m.customProgramCacheKey = () => 'rim' + (m.userData.pat || '') + (m.userData.sheen ? 's' : '');
  m.needsUpdate = true;
}
