// The 3D open world: regions, hero, monsters, pet, combat, camera and touch controls.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { buildCharacter, CLIPS, prop, fox } from './assets.js';
import { HEROES, REGIONS, MOB_GEAR, PETS, CHARMS, ELEMENT_COLORS, SKINS, SERIES } from './data.js';
import * as G from './state.js';
import { VFX, TEX } from './vfx.js';
import { sfx } from './audio.js';
import { foliage, Ambient, campfire, pond, skyMaterial } from './scenery.js';

const HALF = 75; // playable half-size
const tmp = new THREE.Vector3(), tmp2 = new THREE.Vector3();

function rng(seed) { let s = seed >>> 0 || 1; return () => { s ^= s << 13; s >>>= 0; s ^= s >> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; }; }
function hash(str) { let h = 2166136261; for (const c of str) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); } return h >>> 0; }
const angDiff = (a, b) => { let d = b - a; while (d > Math.PI) d -= Math.PI * 2; while (d < -Math.PI) d += Math.PI * 2; return d; };

// ------------------------------------------------------------------ animation helper
class Actor {
  constructor(obj) { this.obj = obj; this.mixer = new THREE.AnimationMixer(obj); this.actions = {}; this.cur = null; this.curName = ''; }
  act(name) {
    if (!this.actions[name]) { const c = CLIPS[name]; if (!c) return null; this.actions[name] = this.mixer.clipAction(c); }
    return this.actions[name];
  }
  play(name, { fade = 0.15, once = false, speed = 1, restart = false } = {}) {
    const a = this.act(name);
    if (!a) return 0;
    if (this.curName === name && !restart && !once) { a.timeScale = speed; return a.getClip().duration; }
    a.reset(); a.timeScale = speed;
    a.setLoop(once ? THREE.LoopOnce : THREE.LoopRepeat, Infinity);
    a.clampWhenFinished = once;
    a.enabled = true;
    if (this.cur && this.cur !== a) a.crossFadeFrom(this.cur, fade, false);
    a.play();
    this.cur = a; this.curName = name;
    return a.getClip().duration / speed;
  }
  update(dt) { this.mixer.update(dt); }
}

// ------------------------------------------------------------------ static prop merging
function mergeStatic(group) {
  group.updateMatrixWorld(true);
  const buckets = new Map();
  group.traverse((o) => {
    if (!o.isMesh) return;
    const g = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone();
    for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(k)) g.deleteAttribute(k);
    for (const k of ['position', 'normal', 'uv']) {
      const a = g.attributes[k];
      if (!a) continue;
      const n = a.itemSize, arr = new Float32Array(a.count * n);
      for (let i = 0; i < a.count; i++) for (let j = 0; j < n; j++) arr[i * n + j] = a.getComponent(i, j);
      g.setAttribute(k, new THREE.BufferAttribute(arr, n));
    }
    if (!g.attributes.uv) g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2));
    g.applyMatrix4(o.matrixWorld);
    const m = Array.isArray(o.material) ? o.material[0] : o.material;
    if (!buckets.has(m)) buckets.set(m, []);
    buckets.get(m).push(g);
  });
  const out = new THREE.Group();
  for (const [m, geos] of buckets) {
    const mg = mergeGeometries(geos, false);
    if (!mg) continue;
    const mesh = new THREE.Mesh(mg, m);
    mesh.castShadow = true; mesh.receiveShadow = true;
    out.add(mesh);
  }
  return out;
}

// ------------------------------------------------------------------ textures
function groundTextures(region, pathPts, camps, arena, R) {
  const S = 1024, W = HALF * 2 + 40; // texture covers W metres
  const c = document.createElement('canvas'); c.width = c.height = S;
  const g = c.getContext('2d');
  const toPx = (x, z) => [((x + W / 2) / W) * S, ((z + W / 2) / W) * S];
  const [c0, c1, c2] = region.ground;
  g.fillStyle = c0; g.fillRect(0, 0, S, S);
  for (let i = 0; i < 900; i++) {
    g.fillStyle = [c1, c2][i % 2]; g.globalAlpha = 0.18 + R() * 0.25;
    g.beginPath(); g.ellipse(R() * S, R() * S, 6 + R() * 40, 6 + R() * 30, R() * 3, 0, Math.PI * 2); g.fill();
  }
  g.globalAlpha = 1;
  // paths
  const lavaMask = document.createElement('canvas'); lavaMask.width = lavaMask.height = S;
  const lg = lavaMask.getContext('2d'); lg.fillStyle = '#000'; lg.fillRect(0, 0, S, S);
  g.lineCap = 'round'; g.lineJoin = 'round';
  const stroke = (w, col, a) => { g.strokeStyle = col; g.globalAlpha = a; g.lineWidth = (w / W) * S; g.beginPath(); pathPts.forEach((p, i) => { const [x, y] = toPx(p.x, p.z); if (i) g.lineTo(x, y); else g.moveTo(x, y); }); g.stroke(); };
  stroke(9, region.path, 0.55); stroke(6, region.path, 0.9);
  g.globalAlpha = 1;
  for (const cp of camps) {
    const [x, y] = toPx(cp.x, cp.z);
    const gr = g.createRadialGradient(x, y, 0, x, y, (9 / W) * S);
    gr.addColorStop(0, region.path); gr.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = gr; g.globalAlpha = 0.8; g.beginPath(); g.arc(x, y, (9 / W) * S, 0, Math.PI * 2); g.fill();
  }
  g.globalAlpha = 1;
  // boss arena: stone circle
  const [ax, ay] = toPx(arena.x, arena.z), ar = (13 / W) * S;
  g.fillStyle = region.id === 'shadow' ? '#3d3448' : region.id === 'ember' ? '#4a3a34' : '#9c968a';
  g.beginPath(); g.arc(ax, ay, ar, 0, Math.PI * 2); g.fill();
  g.strokeStyle = 'rgba(0,0,0,0.35)'; g.lineWidth = 2;
  for (let r = ar * 0.25; r < ar; r += ar * 0.22) { g.beginPath(); g.arc(ax, ay, r, 0, Math.PI * 2); g.stroke(); }
  for (let i = 0; i < 16; i++) { const a = (i / 16) * Math.PI * 2; g.beginPath(); g.moveTo(ax + Math.cos(a) * ar * 0.25, ay + Math.sin(a) * ar * 0.25); g.lineTo(ax + Math.cos(a) * ar, ay + Math.sin(a) * ar); g.stroke(); }
  const map = new THREE.CanvasTexture(c); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 8;
  const emissive = region.id === 'ember' ? lavaCracks() : null;
  void lavaMask;
  return { map, emissive, W };
}
let detailTex = null;
function detail() {
  if (detailTex) return detailTex;
  const c = document.createElement('canvas'); c.width = c.height = 256;
  const g = c.getContext('2d');
  g.fillStyle = '#808080'; g.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 9000; i++) { const v = Math.floor(90 + Math.random() * 80); g.fillStyle = `rgb(${v},${v},${v})`; g.fillRect(Math.random() * 256, Math.random() * 256, 1 + Math.random() * 3, 1 + Math.random() * 3); }
  for (let i = 0; i < 260; i++) { g.strokeStyle = `rgba(${Math.random() < 0.5 ? '40,40,40' : '200,200,200'},0.35)`; g.lineWidth = 1; const x = Math.random() * 256, y = Math.random() * 256; g.beginPath(); g.moveTo(x, y); g.lineTo(x + (Math.random() - 0.5) * 6, y - 4 - Math.random() * 6); g.stroke(); }
  detailTex = new THREE.CanvasTexture(c); detailTex.wrapS = detailTex.wrapT = THREE.RepeatWrapping;
  return detailTex;
}

let lavaTex = null;
function lavaCracks() {
  if (lavaTex) return lavaTex;
  const S = 512, c = document.createElement('canvas'); c.width = c.height = S;
  const g = c.getContext('2d'); const img = g.createImageData(S, S);
  const pts = []; for (let i = 0; i < 26; i++) pts.push([Math.random() * S, Math.random() * S]);
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    let d1 = 1e9, d2 = 1e9;
    for (const [px, py] of pts) for (const ox of [-S, 0, S]) for (const oy of [-S, 0, S]) {
      const dx = x - px - ox, dy = y - py - oy, d = dx * dx + dy * dy;
      if (d < d1) { d2 = d1; d1 = d; } else if (d < d2) d2 = d;
    }
    const e = Math.sqrt(d2) - Math.sqrt(d1);
    const v = Math.max(0, 1 - e / 3.2);
    const i = (y * S + x) * 4;
    img.data[i] = 255 * Math.min(1, v * 1.2); img.data[i + 1] = 120 * v * v; img.data[i + 2] = 20 * v * v * v; img.data[i + 3] = 255;
  }
  g.putImageData(img, 0, 0);
  lavaTex = new THREE.CanvasTexture(c); lavaTex.colorSpace = THREE.SRGBColorSpace;
  lavaTex.wrapS = lavaTex.wrapT = THREE.RepeatWrapping; lavaTex.repeat.set(9, 9);
  return lavaTex;
}
let blobTex = null;
function blob(size = 1.6) {
  if (!blobTex) { const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d'); const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32); gr.addColorStop(0, 'rgba(0,0,0,0.55)'); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = gr; g.fillRect(0, 0, 64, 64); blobTex = new THREE.CanvasTexture(c); }
  const m = new THREE.Mesh(new THREE.PlaneGeometry(size, size), new THREE.MeshBasicMaterial({ map: blobTex, transparent: true, depthWrite: false }));
  m.rotation.x = -Math.PI / 2; m.position.y = 0.02; m.renderOrder = -1;
  return m;
}
let detailNormalTex = null;
function detailNormal() {
  if (detailNormalTex) return detailNormalTex;
  const src = detail().image, S = 256;
  const g = src.getContext('2d'); const d = g.getImageData(0, 0, S, S).data;
  const h = (x, y) => d[(((y + S) % S) * S + ((x + S) % S)) * 4] / 255;
  const out = new Uint8Array(S * S * 4);
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const dx = (h(x + 1, y) - h(x - 1, y)) * 2.2, dy = (h(x, y + 1) - h(x, y - 1)) * 2.2;
    const l = Math.hypot(dx, dy, 1); const i = (y * S + x) * 4;
    out[i] = (-dx / l * 0.5 + 0.5) * 255; out[i + 1] = (-dy / l * 0.5 + 0.5) * 255; out[i + 2] = (1 / l * 0.5 + 0.5) * 255; out[i + 3] = 255;
  }
  detailNormalTex = new THREE.DataTexture(out, S, S); detailNormalTex.wrapS = detailNormalTex.wrapT = THREE.RepeatWrapping;
  detailNormalTex.repeat.set(1, 1); detailNormalTex.generateMipmaps = true; detailNormalTex.minFilter = THREE.LinearMipmapLinearFilter; detailNormalTex.magFilter = THREE.LinearFilter; detailNormalTex.needsUpdate = true;
  return detailNormalTex;
}
let cloudTexCache = null;
function cloudTex() {
  if (cloudTexCache) return cloudTexCache;
  const c = document.createElement('canvas'); c.width = c.height = 256; const g = c.getContext('2d');
  g.fillStyle = '#000'; g.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 40; i++) { const x = Math.random() * 256, y = Math.random() * 256, r = 20 + Math.random() * 50; for (const [ox, oy] of [[0, 0], [256, 0], [-256, 0], [0, 256], [0, -256]]) { const gr = g.createRadialGradient(x + ox, y + oy, 0, x + ox, y + oy, r); gr.addColorStop(0, 'rgba(255,255,255,0.5)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.beginPath(); g.arc(x + ox, y + oy, r, 0, Math.PI * 2); g.fill(); } }
  cloudTexCache = new THREE.CanvasTexture(c); cloudTexCache.wrapS = cloudTexCache.wrapT = THREE.RepeatWrapping;
  return cloudTexCache;
}

const SKY = {
  day: { top: '#4f8fd8', bottom: '#cfe3f2', sun: '#fff4dc', sunI: 2.6, hemi: ['#dcecff', '#5d6a48', 0.9], exp: 1.0 },
  cold: { top: '#5f8fd0', bottom: '#e2eefa', sun: '#fff3e0', sunI: 2.1, hemi: ['#d6e6ff', '#7a8aa0', 0.85], exp: 0.82 },
  ember: { top: '#3a1610', bottom: '#c8653a', sun: '#ffb27a', sunI: 2.4, hemi: ['#ffb08a', '#4a2a20', 1.3], exp: 1.15 },
  hot: { top: '#e9a04a', bottom: '#fbe2b0', sun: '#fff0c8', sunI: 2.8, hemi: ['#ffe7c0', '#8a6a40', 0.9], exp: 0.95 },
  night: { top: '#120c28', bottom: '#4a3a78', sun: '#b9c4ff', sunI: 2.0, hemi: ['#9a8ae0', '#2a2238', 1.5], exp: 1.2 },
};

// ==================================================================== World
export class World {
  constructor(renderer, overlay) {
    this.r = renderer;
    this.overlay = overlay; // 2D canvas for bars / numbers / joystick
    this.ctx = overlay.getContext('2d');
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(42, 1, 0.5, 600);
    this.vfx = new VFX(this.scene);
    this.queue = [];
    this.vfx.later = (d, f) => this.later(d, f);
    this.events = {};
    this.mobs = []; this.chests = []; this.colliders = [];
    this.numbers = [];
    this.t = 0;
    this.viewW = 1; this.viewH = 1;
    this.camPos = new THREE.Vector3(); this.camLook = new THREE.Vector3();
    this.lights();
    this.bindInput();
  }
  later(delay, fn) { this.queue.push({ at: this.t + delay, fn }); }
  runQueue() { if (!this.queue.length) return; const now = this.t; const due = this.queue.filter((q) => q.at <= now); if (!due.length) return; this.queue = this.queue.filter((q) => q.at > now); for (const q of due) q.fn(); }
  on(ev, f) { (this.events[ev] ||= []).push(f); }
  emit(ev, ...a) { for (const f of this.events[ev] || []) f(...a); }

  lights() {
    this.hemi = new THREE.HemisphereLight('#fff', '#444', 1);
    this.sun = new THREE.DirectionalLight('#fff', 2.5);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(1024, 1024);
    Object.assign(this.sun.shadow.camera, { left: -22, right: 22, top: 22, bottom: -22, near: 1, far: 120 });
    this.sun.shadow.bias = -0.0006; this.sun.shadow.normalBias = 0.04;
    this.scene.add(this.hemi, this.sun, this.sun.target);
    const skyMat = skyMaterial();
    this.rim = new THREE.DirectionalLight('#9fc4ff', 0.9);
    this.scene.add(this.rim, this.rim.target);
    this.timeU = { value: 0 };
    this.sky = new THREE.Mesh(new THREE.SphereGeometry(400, 24, 12), skyMat);
    this.scene.add(this.sky);
  }

  resize(w, h) {
    this.viewW = w; this.viewH = h;
    this.camera.aspect = w / h;
    this.camera.fov = w / h < 1 ? 50 : 40;
    this.camera.updateProjectionMatrix();
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    this.overlay.width = Math.round(w * dpr); this.overlay.height = Math.round(h * dpr);
    this.overlay.style.width = w + 'px'; this.overlay.style.height = h + 'px';
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  // ---------------------------------------------------------------- region
  loadRegion(id) {
    const region = REGIONS.find((r) => r.id === id) || REGIONS[0];
    this.region = region;
    G.st().region = region.id;
    if (this.regionGroup) { this.scene.remove(this.regionGroup); this.regionGroup.traverse((o) => { if (o.geometry) o.geometry.dispose(); }); }
    for (const m of this.mobs) this.scene.remove(m.obj);
    this.vfx.clear();
    this.queue = [];
    this.mobs = []; this.chests = []; this.colliders = [];
    const R = rng(hash(region.id));
    const group = new THREE.Group();
    this.regionGroup = group;
    this.scene.add(group);
    // sky & light
    const sk = SKY[region.sky];
    const su = this.sky.material.uniforms;
    su.top.value.set(sk.top); su.bottom.value.set(sk.bottom); su.sunCol.value.set(sk.sun); su.stars.value = region.sky === 'night' ? 1 : 0;
    su.sunDir.value.set(-0.5, region.sky === 'ember' ? 0.12 : 0.35, -0.8).normalize();
    this.scene.fog = new THREE.Fog(region.fog, 45, 150);
    this.hemi.color.set(sk.hemi[0]); this.hemi.groundColor.set(sk.hemi[1]); this.hemi.intensity = sk.hemi[2];
    this.sun.color.set(sk.sun); this.sun.intensity = sk.sunI;
    this.sunDir = new THREE.Vector3(-0.5, 1, 0.45).normalize();
    this.exposure = sk.exp;
    // image based lighting from this sky (subtle reflections on armour, water)
    if (this.envRT) this.envRT.dispose();
    const pm = new THREE.PMREMGenerator(this.r);
    const es = new THREE.Scene(); const skyClone = new THREE.Mesh(this.sky.geometry, this.sky.material); es.add(skyClone);
    es.add(new THREE.HemisphereLight(sk.hemi[0], sk.hemi[1], 1));
    this.envRT = pm.fromScene(es, 0.04, 1, 1000);
    this.scene.environment = this.envRT.texture;
    this.scene.environmentIntensity = 0.55;
    pm.dispose();
    // path & layout
    const ctrl = [];
    for (let i = 0; i <= 7; i++) { const z = HALF - 6 - (i / 7) * (HALF * 2 - 22); ctrl.push(new THREE.Vector3(i === 0 || i === 7 ? 0 : (R() - 0.5) * 70, 0, z)); }
    const curve = new THREE.CatmullRomCurve3(ctrl);
    this.pathPts = curve.getSpacedPoints(120);
    this.entrance = this.pathPts[2].clone();
    this.arena = this.pathPts[this.pathPts.length - 1].clone();
    // camps
    const camps = [];
    const NC = 11;
    for (let i = 0; i < NC; i++) {
      const t = 0.1 + (i / (NC - 1)) * 0.78;
      const p = curve.getPointAt(t);
      const tan = curve.getTangentAt(t);
      const side = i % 2 ? 1 : -1;
      const off = 9 + R() * 10;
      camps.push({ x: p.x - tan.z * off * side, z: p.z + tan.x * off * side, t });
    }
    this.camps = camps;
    // ground
    const tex = groundTextures(region, this.pathPts, camps, this.arena, R);
    const gm = new THREE.MeshStandardMaterial({ map: tex.map, roughness: region.id === 'frost' ? 0.7 : 0.95, metalness: 0, emissiveMap: tex.emissive, emissive: tex.emissive ? new THREE.Color('#ffffff') : new THREE.Color('#000'), emissiveIntensity: tex.emissive ? 1.4 : 0 });
    const dt = detail();
    const clouds = ['day', 'cold', 'hot'].includes(region.sky);
    gm.normalMap = detailNormal(); gm.normalScale = new THREE.Vector2(0.6, 0.6);
    gm.onBeforeCompile = (sh) => {
      sh.uniforms.detailMap = { value: dt };
      sh.uniforms.cloudMap = { value: cloudTex() };
      sh.uniforms.uTime = this.timeU;
      sh.uniforms.uClouds = { value: clouds ? 1 : 0 };
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D detailMap; uniform sampler2D cloudMap; uniform float uTime; uniform float uClouds;')
        .replace('#include <map_fragment>', `#include <map_fragment>
          vec3 d1 = texture2D(detailMap, vMapUv * 48.0).rgb;
          vec3 d2 = texture2D(detailMap, vMapUv * 11.0 + 0.37).rgb;
          diffuseColor.rgb *= d1 * 1.35 * (0.85 + d2.r * 0.3);
          float cs = texture2D(cloudMap, vMapUv * 2.2 + vec2(uTime * 0.006, uTime * 0.004)).r;
          diffuseColor.rgb *= mix(1.0, 0.72, smoothstep(0.45, 0.75, cs) * uClouds);`)
        .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>');
    };
    gm.normalMap.repeat.set(48, 48);
    const pg = new THREE.PlaneGeometry(tex.W, tex.W, 1, 1);
    const ground = new THREE.Mesh(pg, gm);
    ground.rotation.x = -Math.PI / 2; ground.receiveShadow = true;
    group.add(ground);
    this.ground = ground;
    // outer land beyond the map
    const outer = new THREE.Mesh(new THREE.PlaneGeometry(1200, 1200), new THREE.MeshStandardMaterial({ color: region.ground[1], roughness: 1 }));
    outer.rotation.x = -Math.PI / 2; outer.position.y = -0.05; group.add(outer);

    // props
    const props = new THREE.Group();
    const pr = region.props;
    const nearPath = (x, z, d) => { for (let i = 0; i < this.pathPts.length; i += 2) { const p = this.pathPts[i]; if ((p.x - x) ** 2 + (p.z - z) ** 2 < d * d) return true; } return false; };
    const nearCamp = (x, z, d) => camps.some((c) => (c.x - x) ** 2 + (c.z - z) ** 2 < d * d) || (this.arena.x - x) ** 2 + (this.arena.z - z) ** 2 < (d + 8) ** 2;
    const packOf = (name) => (name.startsWith('building_') ? 'buildings' : ['chest', 'chest_gold', 'torch_lit', 'pillar', 'pillar_decorated', 'banner_patternA_red', 'banner_patternB_blue', 'barrel_large', 'crates_stacked', 'coin_stack_medium'].includes(name) ? 'dungeon'
      : ['gravestone', 'grave_A', 'tree_dead_large', 'tree_dead_medium', 'lantern_standing', 'crypt', 'shrine_candles', 'post_skull', 'fence_broken', 'pumpkin_orange_jackolantern', 'skull', 'ribcage', 'tree_pine_orange_large', 'tree_pine_yellow_large', 'arch_gate', 'candle_triple', 'bone_A'].includes(name) ? 'spooky' : 'nature');
    const SCALE = { nature: 3.2, buildings: 3.6, dungeon: 1.0, spooky: 1.15 };
    const place = (name, x, z, s = 1, rot = R() * Math.PI * 2, col = 0) => {
      const pk = packOf(name);
      const o = prop(pk, name);
      const small = pk === 'nature' && !/^(tree|trees|rock|mountain|hill|cloud)/.test(name);
      const sc = (small ? 1.5 : name.startsWith('rock') ? 2.4 : SCALE[pk]) * s * (name.startsWith('mountain') ? 2.2 : name.startsWith('hill') ? 1.6 : 1);
      o.scale.setScalar(sc);
      o.position.set(x, 0, z); o.rotation.y = rot;
      props.add(o);
      if (col) this.colliders.push({ x, z, r: col * s });
      return o;
    };
    const tint = region.id === 'frost' ? '#e8f4ff' : null;
    // border ring
    for (let i = 0; i < 64; i++) {
      const a = (i / 64) * Math.PI * 2;
      const r = HALF + 6 + R() * 10;
      const x = Math.cos(a) * r * 1.05, z = Math.sin(a) * r * 1.05;
      if (Math.abs(x) < 14 && z > 0) continue; // entrance gap (south)
      const big = pr.rocks.find((n) => n.startsWith('mountain')) || pr.trees[0];
      place(R() < 0.55 ? big : pr.trees[i % pr.trees.length], x, z, 1.1 + R() * 0.6);
    }
    // trees
    const nTrees = region.id === 'jade' ? 190 : region.id === 'sun' ? 60 : region.id === 'ember' ? 70 : 130;
    for (let i = 0; i < nTrees; i++) {
      const x = (R() * 2 - 1) * (HALF - 3), z = (R() * 2 - 1) * (HALF - 3);
      if (nearPath(x, z, 6) || nearCamp(x, z, 10)) continue;
      const n = pr.trees[Math.floor(R() * pr.trees.length)];
      const s = 0.8 + R() * 0.5;
      place(n, x, z, s, undefined, n.includes('trees_') ? 2.6 : 1.1);
    }
    for (let i = 0; i < 46; i++) {
      const x = (R() * 2 - 1) * (HALF - 3), z = (R() * 2 - 1) * (HALF - 3);
      if (nearPath(x, z, 5) || nearCamp(x, z, 7)) continue;
      const inner = pr.rocks.filter((r) => !r.startsWith('mountain'));
      const n = inner[Math.floor(R() * inner.length)];
      if (n.startsWith('hill')) { if (R() < 0.7 || nearCamp(x, z, 16)) continue; place(n, x, z, 0.45 + R() * 0.25, undefined, 3.5); }
      else place(n, x, z, 0.6 + R() * 0.8, undefined, n.startsWith('rock') ? 1.4 : 0.9);
    }
    // camp dressing
    camps.forEach((cp, i) => {
      for (let k = 0; k < 3; k++) {
        const n = pr.extra[(i * 3 + k) % pr.extra.length];
        const a = R() * Math.PI * 2, d = 6 + R() * 3;
        const x = cp.x + Math.cos(a) * d, z = cp.z + Math.sin(a) * d;
        if (nearPath(x, z, 4.5)) continue;
        place(n, x, z, n.startsWith('building') ? 0.9 : 1, undefined, n.startsWith('building') ? 3.6 : 0.9);
      }
    });
    // arena pillars + torches
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2 + 0.3;
      const x = this.arena.x + Math.cos(a) * 12.5, z = this.arena.z + Math.sin(a) * 12.5;
      place(region.id === 'shadow' ? 'lantern_standing' : 'pillar_decorated', x, z, region.id === 'shadow' ? 1.6 : 1.2, -a, 0.9);
      if (i % 2 === 0) place('torch_lit', this.arena.x + Math.cos(a + 0.5) * 11, this.arena.z + Math.sin(a + 0.5) * 11, 1.4, -a);
    }
    // gate at the entrance
    for (const sx of [-1, 1]) {
      place(region.id === 'shadow' ? 'lantern_standing' : 'pillar_decorated', this.entrance.x + sx * 5.5, this.entrance.z + 4, region.id === 'shadow' ? 1.6 : 1.1, 0, 0.8);
      place('torch_lit', this.entrance.x + sx * 4.2, this.entrance.z + 3, 1.3, 0);
    }
    if (tint) props.traverse((o) => { if (o.isMesh) { o.material = o.material.clone(); o.material.color.set(tint); } });
    const merged = mergeStatic(props);
    group.add(merged);
    // ponds
    const pondCount = { vale: 2, jade: 3, frost: 2 }[region.id] || 0;
    for (let i = 0, tries = 0; i < pondCount && tries < 60; tries++) {
      const x = (R() * 2 - 1) * (HALF - 14), z = (R() * 2 - 1) * (HALF - 14), r = 4 + R() * 4;
      if (nearPath(x, z, r + 5) || nearCamp(x, z, r + 10) || this.colliders.some((c) => (c.x - x) ** 2 + (c.z - z) ** 2 < (c.r + r) ** 2)) continue;
      const pd = pond(r, region.id === 'frost'); pd.position.set(x, 0, z); group.add(pd);
      if (region.id !== 'frost') this.colliders.push({ x, z, r: r * 0.85 });
      i++;
    }
    // grass, flowers
    const avoid = (x, z) => nearPath(x, z, 3.6) || this.colliders.some((c) => (c.x - x) ** 2 + (c.z - z) ** 2 < (c.r * 0.9) ** 2) || (this.arena.x - x) ** 2 + (this.arena.z - z) ** 2 < 170;
    const FOL = {
      vale: { kind: 'grass', colors: ['#7fb04a', '#6aa03e', '#9cc25a', '#5f8f36'], count: 2600, flowers: 500 },
      jade: { kind: 'grass', colors: ['#3f7a35', '#4f8a3a', '#2f6a2e', '#5c9a45'], count: 3000, flowers: 160 },
      frost: { kind: 'snow', colors: ['#eef6ff', '#d6e8f6', '#c4dbee'], count: 900 },
      ember: { kind: 'dead', colors: ['#5a3a2a', '#7a4a30', '#3a2a22'], count: 700 },
      sun: { kind: 'dead', colors: ['#c9a65a', '#b8924a', '#d9bc70'], count: 1100 },
      shadow: { kind: 'dead', colors: ['#5a4a7a', '#6a5a8a', '#4a3d66'], count: 1000 },
    }[region.id];
    if (FOL) {
      const q = G.st().quality === 'low' ? 0.4 : 1;
      group.add(foliage({ count: Math.round(FOL.count * q), area: HALF - 2, avoid, kind: FOL.kind, colors: FOL.colors, time: this.timeU, flowers: Math.round((FOL.flowers || 0) * q), R }));
    }
    // campfires in camps
    this.fires = [];
    camps.forEach((cp, i) => { if (i % 2 === 0) { const f = campfire(this.timeU); f.position.set(cp.x, 0, cp.z); group.add(f); this.fires.push(f); this.colliders.push({ x: cp.x, z: cp.z, r: 0.7 }); } });
    // ambient particles
    if (this.ambient) this.ambient.dispose(this.scene);
    this.ambient = new Ambient(this.scene, { vale: 'pollen', jade: 'fireflies', frost: 'snow', ember: 'embers', sun: 'dust', shadow: 'wisps' }[region.id]);

    // chests
    for (let i = 0; i < 6; i++) {
      const cp = camps[1 + Math.floor((i / 6) * (camps.length - 1))];
      const x = cp.x + 4, z = cp.z - 3;
      const gold = i % 3 === 2;
      const o = prop('dungeon', gold ? 'chest_gold' : 'chest');
      o.scale.setScalar(0.85); o.position.set(x, 0, z); o.rotation.y = R() * 6;
      group.add(o);
      const key = region.id + ':' + i;
      const ready = !(G.st().chests[key] > Date.now());
      o.visible = ready;
      this.chests.push({ obj: o, x, z, key, gold, lvl: Math.round(region.min + cp.t * (region.max - region.min)) });
    }

    // monsters
    camps.forEach((cp, ci) => {
      const lvl0 = region.min + ((cp.t - 0.1) / 0.78) * (region.max - region.min - 1);
      const count = 4;
      for (let k = 0; k < count; k++) {
        const variant = region.mobs[(ci + k) % region.mobs.length];
        const kind = k === 0 && ci % 3 === 2 ? 'elite' : 'normal';
        const a = (k / count) * Math.PI * 2 + R();
        const home = new THREE.Vector3(cp.x + Math.cos(a) * 3.5, 0, cp.z + Math.sin(a) * 3.5);
        this.spawnMob(variant, Math.max(region.min, Math.round(lvl0 + (ci ? (R() - 0.5) * 2 : 0))), kind, home);
      }
    });
    this.spawnMob(region.boss, region.max, 'boss', this.arena.clone());
    // place hero
    this.respawnHero(true);
    this.emit('region', region);
  }

  spawnMob(variant, lvl, kind, home) {
    const [model, en, tr] = variant;
    const gear = MOB_GEAR[model];
    const attach = [];
    if (gear.r) attach.push({ bone: 'handslot.r', pack: 'skelgear', name: gear.r });
    if (gear.l) attach.push({ bone: 'handslot.l', pack: 'skelgear', name: gear.l });
    if (kind === 'boss') attach.push({ bone: 'handslot.l', pack: 'skelgear', name: 'Skeleton_Shield_Large_A' });
    const obj = buildCharacter(model, { attach });
    const sc = kind === 'boss' ? 1.9 : kind === 'elite' ? 1.3 : 1;
    obj.scale.setScalar(sc);
    const glow = new THREE.Color(this.region.glow);
    for (const m of obj.userData.meshes) {
      if (m.material.name !== 'Glow') {
        m.material.color.set(this.region.tint);
        if (kind !== 'normal') { m.material.emissive = glow.clone(); m.material.emissiveIntensity = kind === 'boss' ? 0.22 : 0.14; }
      } else { m.material.color.set(this.region.glow); }
    }
    const st = G.monsterStats(lvl, kind);
    const mob = {
      name: { en, tr }, model, kind, lvl, obj, actor: new Actor(obj), pos: home.clone(), home: home.clone(), yaw: Math.random() * 6,
      hp: st.hp, maxHp: st.hp, atk: st.atk, def: st.def, state: 'idle', aggro: false, atkT: 1 + Math.random(), deadT: 0, respawnT: 0,
      ranged: gear.ranged || 0, magic: !!gear.magic, wanderT: Math.random() * 4, wanderTo: null, height: 2.1 * sc, radius: 0.55 * sc, flash: 0, scale: sc,
    };
    if (kind === 'boss') {
      const ring = new THREE.Mesh(new THREE.PlaneGeometry(5, 5), new THREE.MeshBasicMaterial({ map: TEX.rune, color: this.region.glow, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
      ring.rotation.x = -Math.PI / 2; ring.position.y = 0.05; obj.add(ring); mob.ring = ring;
    }
    obj.add(blob(1.5));
    obj.position.copy(mob.pos);
    mob.actor.play(model === 'Skeleton_Warrior' || model === 'Skeleton_Minion' ? 'Idle_Combat' : 'Idle');
    mob.actor.mixer.update(Math.random() * 2);
    this.scene.add(obj);
    this.mobs.push(mob);
    return mob;
  }

  // ---------------------------------------------------------------- hero
  buildHero() {
    const S = G.st();
    const d = HEROES[S.hero];
    const h = G.H();
    const w = h.equip.weapon;
    const variant = w ? w.variant : 0;
    const show = d.weapons[variant].main;
    const old = this.hero;
    const obj = buildCharacter(d.model, { hideable: d.hide, show });
    const skin = SKINS.find((s) => s.id === h.skin);
    const stage = G.evolutionStage();
    for (const m of obj.userData.meshes) {
      if (skin && skin.tint) m.material.color.set(skin.tint);
      if (skin && skin.glow) { m.material.emissive = new THREE.Color(skin.glow); m.material.emissiveIntensity = 0.12; }
    }
    // evolution adornments
    const adorn = new THREE.Group();
    obj.add(adorn);
    obj.add(blob(1.6));
    const col = new THREE.Color(w ? SERIES[w.series].color : d.color);
    if (stage >= 1) {
      const aura = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 2.6), new THREE.MeshBasicMaterial({ map: TEX.rune, color: col, transparent: true, opacity: 0.55, depthWrite: false, blending: THREE.AdditiveBlending }));
      aura.rotation.x = -Math.PI / 2; aura.position.y = 0.04; adorn.add(aura); adorn.userData.aura = aura;
    }
    const chest = obj.getObjectByName('chest'), head = obj.getObjectByName('head');
    if (stage >= 2 && chest) {
      for (const sx of [-1, 1]) {
        const p = new THREE.Sprite(new THREE.SpriteMaterial({ map: TEX.glow, color: '#ffd23f', transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
        p.scale.setScalar(0.45); p.position.set(sx * 0.42, 0.35, 0); chest.add(p);
      }
    }
    if (stage >= 3 && chest) {
      const wingTex = (() => { const c = document.createElement('canvas'); c.width = 128; c.height = 256; const g = c.getContext('2d'); const gr = g.createLinearGradient(0, 0, 128, 256); gr.addColorStop(0, 'rgba(255,255,255,0.95)'); gr.addColorStop(1, 'rgba(255,220,140,0)'); g.fillStyle = gr; g.beginPath(); g.moveTo(10, 240); g.bezierCurveTo(0, 120, 40, 20, 125, 5); g.bezierCurveTo(90, 80, 110, 160, 10, 240); g.fill(); for (let i = 0; i < 5; i++) { g.strokeStyle = 'rgba(255,255,255,0.6)'; g.beginPath(); g.moveTo(14, 236); g.quadraticCurveTo(40 + i * 12, 120, 110 - i * 12, 20 + i * 30); g.stroke(); } const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; })();
      for (const sx of [-1, 1]) {
        const wing = new THREE.Mesh(new THREE.PlaneGeometry(1.4, 2.5), new THREE.MeshBasicMaterial({ map: wingTex, color: col.clone().lerp(new THREE.Color('#ffffff'), 0.35), transparent: true, opacity: 0.92, depthWrite: false, side: THREE.DoubleSide }));
        wing.position.set(sx * 0.7, 0.45, -0.4); wing.rotation.set(0, sx * 0.5, sx * -0.35); wing.scale.x = sx;
        chest.add(wing); (adorn.userData.wings ||= []).push(wing);
      }
    }
    if (stage >= 4 && head) {
      const crown = new THREE.Group();
      const gold = new THREE.MeshStandardMaterial({ color: '#ffd23f', metalness: 0.9, roughness: 0.25, emissive: '#7a5a00', emissiveIntensity: 0.4 });
      crown.add(new THREE.Mesh(new THREE.TorusGeometry(0.34, 0.05, 6, 20), gold));
      for (let i = 0; i < 8; i++) { const sp = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.22, 5), gold); const a = (i / 8) * Math.PI * 2; sp.position.set(Math.cos(a) * 0.34, 0.1, Math.sin(a) * 0.34); crown.add(sp); }
      crown.rotation.x = Math.PI / 2; crown.position.set(0, 1.05, 0); crown.rotation.set(0, 0, 0); crown.position.set(0, 0.95, 0);
      head.add(crown);
    }
    // weapon glow (series)
    if (w && w.rarity >= 3) {
      const hand = obj.getObjectByName('handslotr') || obj.getObjectByName('handr');
      if (hand) { const gl = new THREE.Sprite(new THREE.SpriteMaterial({ map: TEX.glow, color: new THREE.Color(SERIES[w.series].color), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false })); gl.scale.setScalar(0.9); gl.position.set(0, 0.5, 0); hand.add(gl); }
    }
    const hero = {
      def: d, obj, actor: new Actor(obj), adorn, pos: old ? old.pos.clone() : this.entrance.clone(), yaw: old ? old.yaw : Math.PI,
      hp: 1, maxHp: 1, stats: null, target: null, moveTo: null, atkT: 0, castT: 0, dead: false, deadT: 0,
      buffs: {}, shield: 0, shieldT: 0, lastHit: -9, cds: old ? old.cds : {}, auto: old ? old.auto : false, anchor: old ? old.anchor : null,
      swing: null, height: 2.1, radius: 0.5, is2H: show.some((n) => n.startsWith('2H')),
    };
    if (old) { this.scene.remove(old.obj); hero.hp = old.hp; }
    this.hero = hero;
    this.refreshStats(!old);
    obj.position.copy(hero.pos); obj.rotation.y = hero.yaw;
    hero.actor.play(d.idle);
    this.scene.add(obj);
    this.buildPet();
    return hero;
  }
  refreshStats(fill = false) {
    const h = this.hero;
    if (!h) return;
    const b = {};
    for (const [k, v] of Object.entries(h.buffs)) if (v.t > this.t) b[k] = (b[k] || 0) + v.v;
    const s = G.heroStats(G.st().hero, b);
    const ratio = h.maxHp > 1 ? h.hp / h.maxHp : 1;
    h.stats = s; h.maxHp = s.hp;
    h.hp = fill ? s.hp : Math.min(s.hp, Math.max(1, ratio * s.hp));
  }
  respawnHero(full = false) {
    if (!this.hero) this.buildHero();
    const h = this.hero;
    h.pos.copy(this.entrance); h.yaw = Math.PI; h.dead = false; h.target = null; h.moveTo = null;
    h.obj.position.copy(h.pos); h.obj.rotation.y = h.yaw;
    if (full || true) { this.refreshStats(true); }
    h.actor.play(h.def.idle, { fade: 0 });
    if (this.pet) { this.pet.pos.copy(h.pos).add(new THREE.Vector3(1.5, 0, 1.5)); this.pet.obj.position.copy(this.pet.pos); }
    this.snapCamera = true;
  }

  // ---------------------------------------------------------------- pet
  buildPet() {
    if (this.pet) { this.scene.remove(this.pet.obj); this.pet = null; }
    const ap = G.activePet();
    if (!ap) return;
    const { obj, clips } = fox();
    const def = ap.def;
    const stage = G.petStage(ap.data.lvl);
    const s = 0.017 * def.scale * stage.scale;
    obj.scale.setScalar(s);
    if (ap.id === 'shadow_cat') obj.scale.set(s * 0.95, s * 0.9, s * 1.15);
    obj.traverse((o) => {
      if (o.isMesh) {
        if (ap.id !== 'ember_fox') { o.material.map = null; o.material.needsUpdate = true; }
        o.material.color.set(ap.id === 'ember_fox' ? '#ffffff' : def.tint);
        o.material.roughness = 0.6;
        o.material.emissive = new THREE.Color(def.emissive); o.material.emissiveIntensity = (ap.id === 'ember_fox' ? 0.05 : 0.12) + 0.06 * PETS_STAGE_IDX(ap.data.lvl);
      }
    });
    obj.add(blob(60));
    if (def.wings) {
      const spine = obj.getObjectByName('b_Spine02_03');
      if (spine) for (const sx of [-1, 1]) {
        const w = new THREE.Mesh(new THREE.ConeGeometry(18, 60, 3), new THREE.MeshStandardMaterial({ color: '#b48cff', emissive: '#ffd23f', emissiveIntensity: 0.4, side: THREE.DoubleSide }));
        w.position.set(sx * 20, 15, 0); w.rotation.set(0, 0, sx * 1.2); spine.add(w);
      }
    }
    const mixer = new THREE.AnimationMixer(obj);
    const acts = {}; for (const c of clips) acts[c.name] = mixer.clipAction(c);
    acts.Survey.play();
    const pos = (this.hero ? this.hero.pos.clone() : new THREE.Vector3()).add(new THREE.Vector3(1.5, 0, 1.5));
    obj.position.copy(pos);
    if (PETS_STAGE_IDX(ap.data.lvl) >= 3) {
      const aura = new THREE.Sprite(new THREE.SpriteMaterial({ map: TEX.glow, color: def.emissive, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0.5 }));
      aura.scale.setScalar(120); aura.position.y = 40; obj.add(aura);
    }
    this.pet = { ap, obj, mixer, acts, cur: 'Survey', pos, yaw: 0, assistT: 2, count: 0, lunge: 0 };
    this.scene.add(obj);
  }
  petAnim(name) { const p = this.pet; if (!p || p.cur === name) return; p.acts[name].reset().play(); p.acts[name].crossFadeFrom(p.acts[p.cur], 0.2, false); p.cur = name; }

  // ---------------------------------------------------------------- input
  bindInput() {
    const el = this.overlay;
    el.style.touchAction = 'none';
    let start = null;
    el.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      el.setPointerCapture(e.pointerId);
      start = { x: e.offsetX, y: e.offsetY, id: e.pointerId, t: performance.now(), drag: false };
      this.joy = null;
    });
    el.addEventListener('pointermove', (e) => {
      if (!start || e.pointerId !== start.id) return;
      const dx = e.offsetX - start.x, dy = e.offsetY - start.y;
      if (!start.drag && Math.hypot(dx, dy) > 14) { start.drag = true; this.cancelAuto(); }
      if (start.drag) {
        const len = Math.min(60, Math.hypot(dx, dy));
        const a = Math.atan2(dy, dx);
        this.joy = { cx: start.x, cy: start.y, x: start.x + Math.cos(a) * len, y: start.y + Math.sin(a) * len, dx: Math.cos(a) * (len / 60), dz: Math.sin(a) * (len / 60) };
      }
    });
    const up = (e) => {
      if (!start || e.pointerId !== start.id) return;
      if (!start.drag) this.tap(start.x, start.y);
      start = null; this.joy = null;
    };
    el.addEventListener('pointerup', up);
    el.addEventListener('pointercancel', up);
    el.addEventListener('contextmenu', (e) => e.preventDefault());
  }
  project(v) { tmp.copy(v).project(this.camera); return { x: (tmp.x * 0.5 + 0.5) * this.viewW, y: (-tmp.y * 0.5 + 0.5) * this.viewH, z: tmp.z }; }
  tap(x, y) {
    if (!this.hero || this.hero.dead) return;
    // monsters first (screen-space pick)
    let best = null, bd = 46;
    for (const m of this.mobs) {
      if (m.state === 'dead' || !m.obj.visible) continue;
      tmp2.copy(m.pos); tmp2.y = m.height * 0.5;
      const p = this.project(tmp2);
      const d = Math.hypot(p.x - x, p.y - y);
      if (d < bd + m.scale * 10) { bd = d; best = m; }
    }
    this.cancelAuto();
    if (best) { this.setTarget(best); this.hero.moveTo = null; sfx('click'); return; }
    // ground
    const ray = new THREE.Raycaster();
    ray.setFromCamera(new THREE.Vector2((x / this.viewW) * 2 - 1, -(y / this.viewH) * 2 + 1), this.camera);
    const hit = new THREE.Vector3();
    ray.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), hit);
    if (!hit) return;
    hit.x = THREE.MathUtils.clamp(hit.x, -HALF, HALF); hit.z = THREE.MathUtils.clamp(hit.z, -HALF, HALF);
    // chest?
    const ch = this.chests.find((c) => c.obj.visible && Math.hypot(c.x - hit.x, c.z - hit.z) < 2.2);
    this.hero.target = null; this.emit('target', null);
    this.hero.moveTo = ch ? new THREE.Vector3(ch.x, 0, ch.z + 1.2) : hit;
    this.hero.chest = ch || null;
    this.marker = { pos: hit.clone(), t: 0 };
  }
  setTarget(m) { this.hero.target = m; if (m) m.aggro = true; this.emit('target', m); }
  toggleAuto() {
    const h = this.hero;
    if (!h) return;
    h.auto = !h.auto;
    h.anchor = h.auto ? h.pos.clone() : null;
    if (h.auto && !this.findTarget(99, G.st().autoRange, h.anchor)) {
      // nothing in range: hunt around the nearest suitable monster instead
      const m = this.findTarget(3) || this.findTarget();
      if (m) h.anchor = m.home.clone();
    }
    if (h.auto) { this.vfx.ring(h.pos, '#ffd23f', G.st().autoRange, 0.8); }
    this.emit('auto', h.auto);
  }
  cancelAuto() { if (this.hero && this.hero.auto) { this.hero.auto = false; this.hero.anchor = null; this.emit('auto', false); } }
  findTarget(maxLevelGap = 99, range = 9999, from = null) {
    const h = this.hero; const o = from || h.pos;
    let best = null, bd = range * range;
    for (const m of this.mobs) {
      if (m.state === 'dead') continue;
      if (m.lvl > G.st().level + maxLevelGap) continue;
      const d = (m.pos.x - o.x) ** 2 + (m.pos.z - o.z) ** 2;
      if (d < bd) { bd = d; best = m; }
    }
    return best;
  }
  goFindTarget() {
    const m = this.findTarget(3) || this.findTarget();
    if (m) { this.cancelAuto(); this.setTarget(m); }
    return m;
  }

  // ---------------------------------------------------------------- combat
  damage(mob, mult, opts = {}) {
    if (!mob || mob.state === 'dead') return 0;
    const h = this.hero, s = h.stats;
    const crit = Math.random() < s.crit;
    const red = mob.def / (mob.def + 40 + 8 * mob.lvl);
    let dmg = s.atk * mult * (0.9 + Math.random() * 0.2) * (crit ? 1.8 : 1) * (1 - red);
    dmg = Math.max(1, Math.round(dmg));
    mob.hp -= dmg;
    mob.flash = 0.12;
    mob.aggro = true;
    if (s.lifesteal) h.hp = Math.min(h.maxHp, h.hp + dmg * s.lifesteal);
    this.number(mob, dmg, crit ? '#ffd23f' : opts.color || '#ffffff', crit);
    if (!opts.silent) sfx(crit ? 'crit' : 'hit');
    if (mob.hp <= 0) this.kill(mob);
    else if (mob.state !== 'attack' && mob.actor.curName !== 'Hit_A' && Math.random() < 0.35 && mob.kind === 'normal') { mob.actor.play('Hit_A', { once: true, fade: 0.05 }); mob.hitT = 0.35; }
    return dmg;
  }
  number(ent, value, color, big = false, text = null) {
    this.numbers.push({ ent, pos: ent.pos.clone(), y: (ent.height || 2) + 0.3, vx: (Math.random() - 0.5) * 30, t: 0, text: text || String(value), color, big });
  }
  kill(mob) {
    const S = G.st();
    mob.state = 'dead'; mob.deadT = 0; mob.respawnT = mob.kind === 'boss' ? 90 : 14;
    mob.actor.play(Math.random() < 0.5 ? 'Death_A' : 'Death_B', { once: true });
    if (this.hero.target === mob) { this.hero.target = null; this.emit('target', null); }
    const exp = G.monsterExp(mob.lvl, mob.kind);
    const gold = G.monsterGold(mob.lvl, mob.kind);
    const lvBefore = S.level;
    G.addExp(exp);
    S.gold += gold;
    G.addPetExp(exp * 0.45 + 0.5);
    S.stats.kills++; G.dailyAdd('kills');
    if (mob.kind === 'elite') { S.stats.elites++; G.dailyAdd('elites'); }
    const loot = [];
    if (Math.random() < (mob.kind === 'normal' ? 0.18 : 1)) { S.hammers = Math.min(G.hammerCap() + 60, S.hammers + (mob.kind === 'boss' ? 10 : mob.kind === 'elite' ? 2 : 1)); loot.push('hammer'); }
    if (mob.kind !== 'normal') { S.iron += 5 + mob.lvl; loot.push('iron'); }
    if (mob.kind === 'boss') {
      S.diamonds += 3; loot.push('diamond');
      const first = !S.bossKilled[this.region.id];
      S.bossKilled[this.region.id] = true; S.stats.bosses++;
      const it = G.makeItem(S.hero, { minRarity: 3, ilvl: mob.lvl });
      S.bag.push(it); loot.push('item');
      const charms = CHARMS.filter((c) => c.region === this.region.id);
      if (first || Math.random() < 0.25) { const c = charms[Math.floor(Math.random() * charms.length)]; G.addCharm(c.id); this.emit('charm', c); }
    } else if (Math.random() < (mob.kind === 'elite' ? 0.05 : 0.004)) {
      const charms = CHARMS.filter((c) => c.region === this.region.id);
      const c = charms[Math.floor(Math.random() * charms.length)]; G.addCharm(c.id); this.emit('charm', c);
    }
    this.number(mob, 0, '#ffd23f', false, `+${gold}g  +${exp < 10 ? exp.toFixed(1) : Math.round(exp)} XP`);
    this.vfx.burst(mob.pos.clone().setY(1), this.region.glow, mob.kind === 'boss' ? 30 : 10, 0.5, 4, 3);
    if (loot.includes('hammer')) this.number(mob, 0, '#9fe3ff', false, mob.kind === 'boss' ? '🔨 +10' : '🔨 +1');
    sfx('kill');
    this.emit('kill', mob, loot);
    if (S.level > lvBefore) this.onLevelUp(lvBefore);
    G.save();
  }
  onLevelUp(before) {
    const h = this.hero;
    this.vfx.pillar(h.pos, '#ffd23f', 10, 1.2, 1.1);
    this.vfx.float(h.pos, '#ffe9a0');
    this.vfx.ring(h.pos, '#ffd23f', 4, 0.8);
    sfx('levelup');
    const stageBefore = [10, 40, 80, 120].filter((l) => before >= l).length;
    this.refreshStats(true);
    this.emit('levelup', G.st().level, G.evolutionStage() > stageBefore);
    if (G.evolutionStage() > stageBefore) this.evolve();
  }
  evolve() {
    const h = this.hero;
    this.cinematic = { t: 0, dur: 3.2 };
    this.vfx.rune(h.pos, '#ffd23f', 4.5, 3.2);
    for (let i = 0; i < 5; i++) this.later((i * 450) / 1000, () => { this.vfx.pillar(h.pos, i % 2 ? '#ffffff' : '#ffd23f', 14, 0.8, 1.4 + i * 0.3); this.vfx.burst(h.pos.clone().setY(1.2), '#ffe9a0', 20, 0.7, 6, 5); });
    this.later((1800) / 1000, () => { this.buildHero(); this.vfx.ring(h.pos, '#ffffff', 7, 1); sfx('evolve'); });
    h.actor.play('Cheer', { once: true });
    sfx('charge');
  }
  hitHero(mob, mult = 1) {
    const h = this.hero;
    if (h.dead) return;
    const s = h.stats;
    const red = s.def / (s.def + 50 + 10 * mob.lvl);
    let dmg = mob.atk * mult * (0.85 + Math.random() * 0.3) * (1 - red);
    const pet = G.activePet();
    if (pet && pet.def.perk === 'guard') dmg *= 0.88;
    if (h.def.id === 'garrick' && Math.random() < 0.12) { dmg *= 0.3; this.number(h, 0, '#9fe3ff', false, 'BLOCK'); }
    dmg = Math.max(1, Math.round(dmg));
    if (h.shield > 0) { const a = Math.min(h.shield, dmg); h.shield -= a; dmg -= a; if (a) this.number(h, a, '#7fd8ff'); }
    if (dmg <= 0) return;
    h.hp -= dmg; h.lastHit = this.t;
    this.number(h, dmg, '#ff5a5a');
    if (!h.target && !h.moveTo && !h.auto) this.setTarget(mob); // fight back
    if (h.hp <= 0) this.heroDie();
  }
  heroDie() {
    const h = this.hero;
    h.dead = true; h.deadT = 0; h.hp = 0; h.target = null; h.moveTo = null; h.auto = false;
    h.actor.play('Death_A', { once: true });
    sfx('death');
    this.emit('death');
    for (const m of this.mobs) { m.aggro = false; if (m.state !== 'dead') m.state = 'return'; }
  }

  // ---------------------------------------------------------------- skills
  castSkill(sk, manual = false) {
    const h = this.hero;
    if (!h || h.dead || h.castLock > this.t) return false;
    const rank = G.skillRank(sk.id);
    if (!rank) return false;
    if ((h.cds[sk.id] || 0) > this.t) return false;
    const needsTarget = ['strike', 'projectile', 'multishot', 'rain', 'meteor', 'dash', 'wave'].includes(sk.kind);
    let tgt = h.target && h.target.state !== 'dead' ? h.target : null;
    if (needsTarget && !tgt) { tgt = this.findTarget(99, 12); if (!tgt) return false; this.setTarget(tgt); }
    if (sk.kind === 'strike' && h.def.melee && tgt && tgt.pos.distanceTo(h.pos) > h.def.reach + tgt.radius + 1.2) { if (manual) { h.moveTo = null; } return false; }
    if (needsTarget && tgt && tgt.pos.distanceTo(h.pos) > 15) return false;
    const mult = G.skillDamageMult(sk, rank);
    const [c1, c2] = ELEMENT_COLORS[h.def.element];
    h.cds[sk.id] = this.t + G.skillCooldown(sk, rank);
    h.castLock = this.t + 0.45;
    G.st().stats.casts++; G.dailyAdd('casts');
    if (tgt) h.yaw = Math.atan2(tgt.pos.x - h.pos.x, tgt.pos.z - h.pos.z);
    const anim = h.def.melee ? (sk.kind === 'nova' || sk.kind === 'meteor' ? 'Spellcast_Raise' : h.is2H ? '2H_Melee_Attack_Spin' : '1H_Melee_Attack_Jump_Chop') : sk.kind === 'buff' || sk.kind === 'heal' || sk.kind === 'shield' ? 'Spellcast_Raise' : h.def.id === 'lyra' ? (h.is2H ? '2H_Ranged_Shoot' : '1H_Ranged_Shoot') : 'Spellcast_Long';
    h.actor.play(anim, { once: true, speed: 1.4 });
    h.atkT = Math.max(h.atkT, 0.6);
    sfx('cast');
    const inRadius = (c, r) => this.mobs.filter((m) => m.state !== 'dead' && (m.pos.x - c.x) ** 2 + (m.pos.z - c.z) ** 2 < (r + m.radius) ** 2);
    const front = h.pos.clone().add(new THREE.Vector3(Math.sin(h.yaw) * 1.2, 0, Math.cos(h.yaw) * 1.2));
    switch (sk.kind) {
      case 'strike':
        if (h.def.melee) {
          this.later((250) / 1000, () => { this.vfx.slash(tgt.pos, h.yaw, c2, 3.5); this.vfx.burst(tgt.pos.clone().setY(1.1), c1, 14, 0.6, 5, 3); this.damage(tgt, mult, { color: c1 }); });
        } else this.vfx.projectile(h.pos.clone().setY(1.3), () => tgt.pos.clone().setY(1.1), c1, 0.9, 26, () => this.damage(tgt, mult, { color: c1 }));
        break;
      case 'projectile':
        this.vfx.projectile(h.pos.clone().setY(1.3), () => tgt.pos.clone().setY(1.1), c1, 1.1, 24, () => { this.damage(tgt, mult, { color: c1 }); this.vfx.ring(tgt.pos, c2, 1.6, 0.3); });
        break;
      case 'multishot': {
        const list = inRadius(h.pos, 13).sort((a, b) => a.pos.distanceTo(h.pos) - b.pos.distanceTo(h.pos)).slice(0, sk.count);
        if (!list.includes(tgt)) list.unshift(tgt);
        list.slice(0, sk.count).forEach((m, i) => this.later(i * 0.07, () => this.vfx.projectile(h.pos.clone().setY(1.3), () => m.pos.clone().setY(1.1), c1, 0.7, 28, () => this.damage(m, mult, { color: c1, silent: i > 0 }))));
        break;
      }
      case 'wave': {
        for (let i = 1; i <= 5; i++) this.later((i * 60) / 1000, () => { const p = h.pos.clone().add(new THREE.Vector3(Math.sin(h.yaw) * i * 1.4, 0, Math.cos(h.yaw) * i * 1.4)); this.vfx.burst(p.clone().setY(0.6), i % 2 ? c1 : c2, 6, 0.8, 2, 2); this.vfx.ring(p, c2, 1.3, 0.35); });
        const hit = this.mobs.filter((m) => { if (m.state === 'dead') return false; const dx = m.pos.x - h.pos.x, dz = m.pos.z - h.pos.z; const d = Math.hypot(dx, dz); if (d > 8) return false; return Math.abs(angDiff(h.yaw, Math.atan2(dx, dz))) < 0.75; });
        this.later(0.25, () => hit.forEach((m, i) => this.damage(m, mult, { color: c1, silent: i > 0 })));
        break;
      }
      case 'nova': {
        const r = 6;
        this.vfx.ring(h.pos, c1, r, 0.55); this.vfx.ring(h.pos, c2, r * 0.7, 0.45); this.vfx.burst(h.pos.clone().setY(0.8), c1, 24, 0.7, 10, 2);
        this.later(0.18, () => inRadius(h.pos, r).forEach((m, i) => this.damage(m, mult, { color: c1, silent: i > 0 })));
        break;
      }
      case 'rain': {
        const c = tgt.pos.clone();
        this.vfx.rune(c, c2, 4, sk.hits * 0.45 + 0.4);
        this.vfx.rain(c, c1, 4, sk.hits, () => inRadius(c, 4.2).forEach((m, i) => this.damage(m, mult, { color: c1, silent: i > 0 })));
        break;
      }
      case 'meteor': {
        const c = tgt.pos.clone();
        this.vfx.meteor(c, c1, 0.75, () => { inRadius(c, 5).forEach((m, i) => this.damage(m, mult, { color: c1, silent: i > 0 })); this.shake = 0.4; sfx('boom'); }, 2.6);
        break;
      }
      case 'dash': {
        const from = h.pos.clone();
        const to = tgt.pos.clone().sub(tmp.subVectors(tgt.pos, h.pos).normalize().multiplyScalar(1.5));
        h.dash = { from, to, t: 0, dur: 0.22 };
        for (let i = 0; i < 6; i++) this.vfx.burst(from.clone().lerp(to, i / 6).setY(1), c1, 3, 0.6, 1, 1);
        this.later((230) / 1000, () => { inRadius(to, 3.2).forEach((m, i) => this.damage(m, mult, { color: c1, silent: i > 0 })); this.vfx.ring(to, c1, 3.2, 0.4); });
        break;
      }
      case 'buff':
        h.buffs[sk.stat] = { v: sk.pow * (1 + 0.03 * (rank - 1)), t: this.t + sk.dur };
        this.refreshStats();
        this.vfx.pillar(h.pos, c1, 5, 0.7, 0.9); this.vfx.float(h.pos, c1);
        this.number(h, 0, c1, true, `${sk.stat.toUpperCase()} ↑`);
        break;
      case 'heal': {
        const amt = Math.round(h.maxHp * sk.pow * (1 + 0.03 * (rank - 1)));
        h.hp = Math.min(h.maxHp, h.hp + amt);
        this.number(h, amt, '#5fe08a', true, `+${amt}`);
        this.vfx.float(h.pos, '#7dff9a'); this.vfx.ring(h.pos, '#5fe08a', 2.5, 0.6);
        break;
      }
      case 'shield':
        h.shield = Math.round(h.maxHp * sk.pow * (1 + 0.03 * (rank - 1))); h.shieldT = this.t + 8;
        this.vfx.ring(h.pos, c1, 2, 0.8); this.vfx.pillar(h.pos, c1, 3, 0.6, 1.1);
        this.number(h, 0, c1, true, 'SHIELD');
        break;
    }
    this.emit('cast', sk);
    return true;
  }

  // ---------------------------------------------------------------- per-frame
  collide(p, r) {
    for (const c of this.colliders) {
      const dx = p.x - c.x, dz = p.z - c.z, d = Math.hypot(dx, dz), m = c.r + r;
      if (d < m && d > 1e-4) { p.x = c.x + (dx / d) * m; p.z = c.z + (dz / d) * m; }
    }
    p.x = THREE.MathUtils.clamp(p.x, -HALF, HALF); p.z = THREE.MathUtils.clamp(p.z, -HALF, HALF);
  }
  updateHero(dt) {
    const h = this.hero;
    if (!h) return;
    const S = G.st();
    if (h.dead) {
      h.deadT += dt;
      if (h.deadT > 3) { this.respawnHero(true); this.emit('respawn'); }
      h.actor.update(dt);
      return;
    }
    // buffs expiry
    let changed = false;
    for (const [k, v] of Object.entries(h.buffs)) if (v.t <= this.t) { delete h.buffs[k]; changed = true; }
    if (changed) this.refreshStats();
    if (h.shieldT < this.t) h.shield = 0;
    // regen out of combat
    if (this.t - h.lastHit > 3) h.hp = Math.min(h.maxHp, h.hp + h.maxHp * h.stats.regen * dt * 2);
    // auto hunt
    if (h.auto && (!h.target || h.target.state === 'dead')) {
      const m = this.findTarget(4, S.autoRange, h.anchor) || this.findTarget(99, S.autoRange, h.anchor);
      if (m) this.setTarget(m);
      else if (h.anchor && h.pos.distanceTo(h.anchor) > 2) h.moveTo = h.anchor.clone();
    }
    // auto skills
    if (G.H().auto && h.target && h.target.state !== 'dead' && h.target.pos.distanceTo(h.pos) < 13) {
      for (const id of G.H().bar) { const sk = G.heroSkills().find((x) => x.id === id); if (sk && this.castSkill(sk)) break; }
    }
    let moving = false;
    const speed = 6.2;
    if (h.dash) {
      h.dash.t += dt;
      const k = Math.min(1, h.dash.t / h.dash.dur);
      h.pos.lerpVectors(h.dash.from, h.dash.to, k);
      if (k >= 1) h.dash = null;
    } else if (this.joy) {
      h.target = null; h.moveTo = null;
      const dx = this.joy.dx, dz = this.joy.dz;
      const mag = Math.hypot(dx, dz);
      if (mag > 0.15) {
        h.yaw = Math.atan2(dx, dz);
        h.pos.x += dx / mag * speed * Math.min(1, mag * 1.2) * dt; h.pos.z += dz / mag * speed * Math.min(1, mag * 1.2) * dt;
        moving = true;
      }
    } else if (h.target && h.target.state !== 'dead') {
      const t = h.target;
      const d = Math.hypot(t.pos.x - h.pos.x, t.pos.z - h.pos.z);
      const reach = (h.def.melee ? h.def.reach : h.def.reach) + t.radius;
      if (d > reach) {
        const a = Math.atan2(t.pos.x - h.pos.x, t.pos.z - h.pos.z);
        h.yaw = a; h.pos.x += Math.sin(a) * speed * dt; h.pos.z += Math.cos(a) * speed * dt; moving = true;
      } else {
        h.yaw += angDiff(h.yaw, Math.atan2(t.pos.x - h.pos.x, t.pos.z - h.pos.z)) * Math.min(1, dt * 12);
        h.atkT -= dt;
        if (h.atkT <= 0 && !(h.castLock > this.t)) {
          const aspd = h.stats.aspd;
          h.atkT = 1.15 / aspd;
          const list = h.is2H ? h.def.attacks2H : h.def.attacks;
          const anim = list[Math.floor(Math.random() * list.length)];
          h.actor.play(anim, { once: true, speed: 1.25 * aspd, restart: true });
          const hitAt = 0.32 / aspd;
          const [c1, c2] = ELEMENT_COLORS[h.def.element];
          this.later((hitAt * 1000) / 1000, () => {
            if (t.state === 'dead' || this.hero !== h) return;
            if (h.def.melee) { this.vfx.slash(t.pos, h.yaw, '#ffffff', 2.4); this.damage(t, 1); }
            else this.vfx.projectile(h.pos.clone().add(new THREE.Vector3(Math.sin(h.yaw) * 0.6, 1.3, Math.cos(h.yaw) * 0.6)), () => t.pos.clone().setY(1.1), h.def.id === 'lyra' ? c2 : c1, h.def.id === 'lyra' ? 0.5 : 0.8, 30, () => this.damage(t, 1));
          });
        }
      }
    } else if (h.moveTo) {
      const d = Math.hypot(h.moveTo.x - h.pos.x, h.moveTo.z - h.pos.z);
      if (d > 0.35) {
        const a = Math.atan2(h.moveTo.x - h.pos.x, h.moveTo.z - h.pos.z);
        h.yaw = a; const st = Math.min(d, speed * dt); h.pos.x += Math.sin(a) * st; h.pos.z += Math.cos(a) * st; moving = true;
      } else {
        h.moveTo = null;
        if (h.chest) { this.openChest(h.chest); h.chest = null; }
      }
    }
    this.collide(h.pos, h.radius);
    // walk-in chest opening
    for (const c of this.chests) if (c.obj.visible && Math.hypot(c.x - h.pos.x, c.z - h.pos.z) < 1.8) this.openChest(c);
    // animation state
    const busy = h.actor.cur && h.actor.cur.loop === THREE.LoopOnce && h.actor.cur.isRunning();
    if (moving) { if (!busy || h.actor.curName.startsWith('Hit')) h.actor.play(h.def.run, { speed: 1.1 }); }
    else if (!busy) h.actor.play(h.target ? (h.is2H && h.def.melee ? '2H_Melee_Idle' : h.def.idle) : h.def.idle);
    h.obj.position.copy(h.pos);
    h.obj.rotation.y += angDiff(h.obj.rotation.y, h.yaw) * Math.min(1, dt * 14);
    h.actor.update(dt);
    if (h.adorn.userData.aura) h.adorn.userData.aura.rotation.z += dt * 0.8;
    if (h.adorn.userData.wings) for (const w of h.adorn.userData.wings) w.rotation.y = Math.sign(w.scale.x) * (0.5 + Math.sin(this.t * 3) * 0.15);
  }
  openChest(c) {
    const S = G.st();
    c.obj.visible = false;
    S.chests[c.key] = Date.now() + 15 * 60 * 1000;
    const gold = Math.round((30 + c.lvl * 18) * (c.gold ? 3 : 1));
    const ore = 2 + Math.floor(Math.random() * 5) + (c.gold ? 6 : 0);
    S.gold += gold; S.ore += ore; S.hammers += 3;
    let dia = 0; if (Math.random() < (c.gold ? 0.6 : 0.15)) { dia = 1 + Math.floor(Math.random() * 3); S.diamonds += dia; }
    S.stats.chests++; G.dailyAdd('chests');
    const p = new THREE.Vector3(c.x, 1, c.z);
    this.vfx.burst(p, '#ffd23f', 24, 0.6, 5, 6); this.vfx.pillar(new THREE.Vector3(c.x, 0, c.z), '#ffd23f', 4, 0.7, 0.7);
    this.number({ pos: p, height: 1.4 }, 0, '#ffd23f', true, `+${gold}g  +${ore} ore${dia ? `  +${dia}💎` : ''}`);
    sfx('chest');
    this.emit('chest', { gold, ore, dia });
    G.save();
  }
  updateMobs(dt) {
    const h = this.hero;
    for (const m of this.mobs) {
      const dHero = h ? Math.hypot(m.pos.x - h.pos.x, m.pos.z - h.pos.z) : 999;
      const near = dHero < 48;
      m.obj.visible = near || m.kind === 'boss';
      if (m.state === 'dead') {
        m.deadT += dt;
        if (m.deadT > 2.2) { m.obj.position.y = -(m.deadT - 2.2) * 0.8; }
        if (m.deadT > m.respawnT) {
          m.state = 'idle'; m.hp = m.maxHp; m.pos.copy(m.home); m.obj.position.copy(m.pos); m.aggro = false;
          m.actor.play('Spawn_Ground', { once: true, fade: 0 }); m.obj.visible = near;
          this.vfx.ring(m.pos, this.region.glow, 2, 0.6);
        }
        if (near) m.actor.update(dt);
        continue;
      }
      if (!near && !m.aggro) continue;
      const busy = m.actor.cur && m.actor.cur.loop === THREE.LoopOnce && m.actor.cur.isRunning();
      // aggro
      const aggroR = m.kind === 'boss' ? 11 : 7;
      if (h && !h.dead && dHero < aggroR) m.aggro = true;
      if (h && h.dead) m.aggro = false;
      const leash = m.pos.distanceTo(m.home) > (m.kind === 'boss' ? 16 : 22);
      if (leash) { m.aggro = false; m.state = 'return'; }
      let moving = false;
      const spd = m.kind === 'boss' ? 3.6 : 4.2;
      if (m.aggro && h && !h.dead) {
        const range = m.ranged ? m.ranged : 1.4 + m.radius + h.radius;
        const a = Math.atan2(h.pos.x - m.pos.x, h.pos.z - m.pos.z);
        if (dHero > range) {
          if (!busy) { m.pos.x += Math.sin(a) * spd * dt; m.pos.z += Math.cos(a) * spd * dt; moving = true; }
          m.yaw = a;
        } else {
          m.yaw += angDiff(m.yaw, a) * Math.min(1, dt * 8);
          m.atkT -= dt;
          if (m.atkT <= 0) {
            m.atkT = m.kind === 'boss' ? 1.6 : 1.9 + Math.random() * 0.4;
            const big = m.kind === 'boss' && Math.random() < 0.3;
            const anim = m.magic ? 'Spellcast_Shoot' : m.ranged ? '1H_Ranged_Shoot' : big ? '2H_Melee_Attack_Spin' : m.model === 'Skeleton_Warrior' ? '1H_Melee_Attack_Chop' : '1H_Melee_Attack_Slice_Diagonal';
            m.actor.play(anim, { once: true, speed: 1.2, restart: true });
            this.later((420) / 1000, () => {
              if (m.state === 'dead' || !this.hero || this.hero.dead) return;
              if (m.ranged) this.vfx.projectile(m.pos.clone().setY(1.3 * m.scale), () => this.hero.pos.clone().setY(1.1), m.magic ? this.region.glow : '#dcdcdc', 0.5, 20, () => this.hitHero(m));
              else if (Math.hypot(m.pos.x - this.hero.pos.x, m.pos.z - this.hero.pos.z) < range + 1) {
                this.hitHero(m, big ? 2 : 1);
                if (big) { this.vfx.ring(m.pos, this.region.glow, 4, 0.5); this.shake = 0.3; }
              }
            });
          }
        }
      } else if (m.state === 'return' || m.pos.distanceTo(m.home) > 6) {
        const d = m.pos.distanceTo(m.home);
        if (d > 0.5) { const a = Math.atan2(m.home.x - m.pos.x, m.home.z - m.pos.z); m.yaw = a; m.pos.x += Math.sin(a) * spd * 1.3 * dt; m.pos.z += Math.cos(a) * spd * 1.3 * dt; moving = true; m.hp = Math.min(m.maxHp, m.hp + m.maxHp * 0.3 * dt); }
        else m.state = 'idle';
      } else {
        // idle wander
        m.wanderT -= dt;
        if (m.wanderT <= 0) { m.wanderT = 3 + Math.random() * 5; m.wanderTo = Math.random() < 0.6 ? m.home.clone().add(new THREE.Vector3((Math.random() - 0.5) * 6, 0, (Math.random() - 0.5) * 6)) : null; }
        if (m.wanderTo) {
          const d = m.pos.distanceTo(m.wanderTo);
          if (d > 0.3) { const a = Math.atan2(m.wanderTo.x - m.pos.x, m.wanderTo.z - m.pos.z); m.yaw = a; m.pos.x += Math.sin(a) * 1.4 * dt; m.pos.z += Math.cos(a) * 1.4 * dt; moving = 'walk'; } else m.wanderTo = null;
        }
      }
      this.collide(m.pos, m.radius * 0.8);
      if (!busy) m.actor.play(moving === 'walk' ? 'Walking_A' : moving ? 'Running_A' : m.aggro ? (m.model === 'Skeleton_Mage' || m.model === 'Skeleton_Rogue' ? 'Idle' : 'Idle_Combat') : 'Idle', { speed: moving === true ? 1.1 : 1 });
      m.obj.position.x = m.pos.x; m.obj.position.z = m.pos.z; m.obj.position.y = 0;
      m.obj.rotation.y += angDiff(m.obj.rotation.y, m.yaw) * Math.min(1, dt * 10);
      if (m.flash > 0) { m.flash -= dt; for (const mm of m.obj.userData.meshes) { if (!mm.material.emissive) continue; mm.material.emissive.setRGB(1, 1, 1); mm.material.emissiveIntensity = m.flash > 0 ? 0.6 : (m.kind === 'boss' ? 0.22 : m.kind === 'elite' ? 0.14 : 0); if (m.flash <= 0 && m.kind !== 'normal') mm.material.emissive.set(this.region.glow); } }
      if (m.ring) m.ring.rotation.z += dt;
      m.actor.update(dt);
    }
    // separation between monsters
    for (let i = 0; i < this.mobs.length; i++) {
      const a = this.mobs[i]; if (a.state === 'dead' || !a.aggro) continue;
      for (let j = i + 1; j < this.mobs.length; j++) {
        const b = this.mobs[j]; if (b.state === 'dead') continue;
        const dx = b.pos.x - a.pos.x, dz = b.pos.z - a.pos.z, d = Math.hypot(dx, dz), mn = a.radius + b.radius;
        if (d < mn && d > 1e-4) { const p = (mn - d) / 2; a.pos.x -= dx / d * p; a.pos.z -= dz / d * p; b.pos.x += dx / d * p; b.pos.z += dz / d * p; }
      }
    }
  }
  updatePet(dt) {
    const p = this.pet, h = this.hero;
    if (!p || !h) return;
    p.assistT -= dt;
    let goal;
    const t = h.target && h.target.state !== 'dead' ? h.target : null;
    if (t && t.pos.distanceTo(h.pos) < 14) {
      goal = t.pos.clone().add(new THREE.Vector3(Math.sin(this.t) * 1.2, 0, Math.cos(this.t) * 1.2));
      if (p.pos.distanceTo(t.pos) < 2.6 && p.assistT <= 0) {
        p.assistT = 2.2; p.count++;
        const ap = p.ap;
        let mult = G.petAtk(ap) / Math.max(1, h.stats.atk);
        let color = ap.def.emissive;
        if (ap.def.perk === 'burn') mult *= 2;
        if (ap.def.perk === 'nova' && p.count % 5 === 0) { mult *= 4; this.vfx.ring(t.pos, '#ffd23f', 3, 0.5); }
        this.damage(t, mult, { color, silent: true });
        this.vfx.burst(t.pos.clone().setY(0.8), color, 8, 0.4, 3, 2);
        p.lunge = 0.25;
      }
    } else {
      goal = h.pos.clone().add(new THREE.Vector3(Math.sin(h.yaw + 2.4) * 2, 0, Math.cos(h.yaw + 2.4) * 2));
    }
    const d = Math.hypot(goal.x - p.pos.x, goal.z - p.pos.z);
    let anim = 'Survey';
    if (d > 0.4) {
      const sp = d > 6 ? 9 : d > 2 ? 6.5 : 3.5;
      const a = Math.atan2(goal.x - p.pos.x, goal.z - p.pos.z);
      p.yaw += angDiff(p.yaw, a) * Math.min(1, dt * 8);
      p.pos.x += Math.sin(a) * Math.min(d, sp * dt); p.pos.z += Math.cos(a) * Math.min(d, sp * dt);
      anim = sp > 5 ? 'Run' : 'Walk';
    }
    if (d > 25) p.pos.copy(h.pos);
    this.collide(p.pos, 0.4);
    this.petAnim(anim);
    p.lunge = Math.max(0, p.lunge - dt);
    p.obj.position.set(p.pos.x, p.lunge > 0 ? Math.sin((p.lunge / 0.25) * Math.PI) * 0.4 : 0, p.pos.z);
    p.obj.rotation.y = p.yaw;
    p.mixer.update(dt);
  }
  updateCamera(dt) {
    const h = this.hero;
    if (!h) return;
    const zoom = [12, 17, 23][G.st().camera ?? 1];
    let dist = zoom, pitch = 0.74;
    if (this.cinematic) {
      this.cinematic.t += dt;
      const k = Math.sin(Math.min(1, this.cinematic.t / this.cinematic.dur) * Math.PI);
      dist = THREE.MathUtils.lerp(zoom, 6, k); pitch = THREE.MathUtils.lerp(0.74, 0.4, k);
      if (this.cinematic.t > this.cinematic.dur) this.cinematic = null;
    }
    const target = new THREE.Vector3(h.pos.x, 1.6, h.pos.z - dist * 0.08);
    const pos = new THREE.Vector3(h.pos.x, Math.sin(pitch) * dist + 1, h.pos.z + Math.cos(pitch) * dist);
    if (this.snapCamera) { this.camPos.copy(pos); this.camLook.copy(target); this.snapCamera = false; }
    this.camPos.lerp(pos, Math.min(1, dt * 6));
    this.camLook.lerp(target, Math.min(1, dt * 8));
    this.camera.position.copy(this.camPos);
    if (this.shake > 0) { this.camera.position.x += (Math.random() - 0.5) * this.shake; this.camera.position.y += (Math.random() - 0.5) * this.shake; this.shake = Math.max(0, this.shake - dt * 1.5); }
    this.camera.lookAt(this.camLook);
    // light follows the hero
    this.sun.target.position.copy(target);
    this.sun.position.copy(target).addScaledVector(this.sunDir, 60);
    this.sky.position.copy(this.camera.position);
    this.rim.target.position.copy(target); this.rim.position.copy(target).add(new THREE.Vector3(8, 10, -14));
    if (this.ambient) this.ambient.update(this.t, target);
  }
  drawOverlay(dt) {
    const g = this.ctx, W = this.viewW, Hh = this.viewH;
    g.clearRect(0, 0, W, Hh);
    const h = this.hero;
    const lang = G.st().lang;
    // tap marker
    if (this.marker) {
      this.marker.t += dt;
      const p = this.project(this.marker.pos);
      const k = this.marker.t / 0.6;
      if (k < 1) { g.strokeStyle = `rgba(255,220,120,${1 - k})`; g.lineWidth = 3; g.beginPath(); g.ellipse(p.x, p.y, 8 + k * 16, (8 + k * 16) * 0.5, 0, 0, Math.PI * 2); g.stroke(); }
      else this.marker = null;
    }
    // bars
    const bar = (x, y, w, f, col, back = 'rgba(0,0,0,0.55)') => {
      g.fillStyle = back; g.fillRect(x - w / 2 - 1, y - 1, w + 2, 7);
      g.fillStyle = col; g.fillRect(x - w / 2, y, w * Math.max(0, Math.min(1, f)), 5);
    };
    for (const m of this.mobs) {
      if (!m.obj.visible || m.state === 'dead') continue;
      const show = m === h?.target || m.hp < m.maxHp || m.kind !== 'normal' || (h && m.pos.distanceTo(h.pos) < 12);
      if (!show) continue;
      tmp2.set(m.pos.x, m.height + 0.35, m.pos.z);
      const p = this.project(tmp2);
      if (p.z > 1 || p.x < -50 || p.x > W + 50 || p.y < -20 || p.y > Hh + 20) continue;
      const w = m.kind === 'boss' ? 86 : m.kind === 'elite' ? 62 : 48;
      const x = Math.round(p.x), y = Math.round(p.y);
      bar(x, y, w, m.hp / m.maxHp, m === h?.target ? '#ff3b3b' : '#e0453a');
      g.font = `${m.kind === 'normal' ? 600 : 800} ${m.kind === 'boss' ? 12 : 10}px -apple-system, system-ui, sans-serif`;
      g.textAlign = 'center';
      const lvlCol = m.lvl > G.st().level + 4 ? '#ff6a6a' : m.lvl < G.st().level - 5 ? '#9aa3b8' : '#ffffff';
      const label = `Lv${m.lvl} ${m.name[lang] || m.name.en}`;
      g.lineWidth = 3; g.strokeStyle = 'rgba(0,0,0,0.75)';
      g.strokeText(label, x, y - 4); g.fillStyle = m.kind === 'boss' ? '#ffcf5a' : m.kind === 'elite' ? '#ffd98a' : lvlCol; g.fillText(label, x, y - 4);
      if (m === h?.target) { g.strokeStyle = '#ff3b3b'; g.lineWidth = 2; const fp = this.project(m.pos); g.beginPath(); g.ellipse(fp.x, fp.y, 18 * m.scale, 9 * m.scale, 0, 0, Math.PI * 2); g.stroke(); }
    }
    if (h && !h.dead) {
      tmp2.set(h.pos.x, h.height + 0.45, h.pos.z);
      const p = this.project(tmp2);
      const x = Math.round(p.x), y = Math.round(p.y);
      bar(x, y, 56, h.hp / h.maxHp, '#4fe07a');
      if (h.shield > 0) bar(x, y + 7, 56, h.shield / h.maxHp, '#7fd8ff');
      g.font = '800 10px -apple-system, system-ui, sans-serif'; g.textAlign = 'center'; g.lineWidth = 3; g.strokeStyle = 'rgba(0,0,0,0.75)';
      const label = `Lv${G.st().level} ${h.def.name}`;
      g.strokeText(label, x, y - 4); g.fillStyle = '#bff7cf'; g.fillText(label, x, y - 4);
    }
    // damage numbers
    for (let i = this.numbers.length - 1; i >= 0; i--) {
      const n = this.numbers[i];
      n.t += dt;
      if (n.t > 1.1) { this.numbers.splice(i, 1); continue; }
      tmp2.set(n.pos.x, n.y + n.t * 1.6, n.pos.z);
      const p = this.project(tmp2);
      const k = n.t / 1.1;
      g.globalAlpha = k < 0.7 ? 1 : 1 - (k - 0.7) / 0.3;
      const size = (n.big ? 20 : 15) * (n.t < 0.12 ? 1 + (0.12 - n.t) * 4 : 1);
      g.font = `900 ${size}px -apple-system, system-ui, sans-serif`;
      g.textAlign = 'center'; g.lineWidth = 4; g.strokeStyle = 'rgba(0,0,0,0.8)';
      const x = p.x + n.vx * k;
      g.strokeText(n.text, x, p.y); g.fillStyle = n.color; g.fillText(n.text, x, p.y);
      g.globalAlpha = 1;
    }
    // joystick
    if (this.joy) {
      g.fillStyle = 'rgba(255,255,255,0.12)'; g.strokeStyle = 'rgba(255,255,255,0.4)'; g.lineWidth = 2;
      g.beginPath(); g.arc(this.joy.cx, this.joy.cy, 62, 0, Math.PI * 2); g.fill(); g.stroke();
      g.fillStyle = 'rgba(255,255,255,0.55)'; g.beginPath(); g.arc(this.joy.x, this.joy.y, 26, 0, Math.PI * 2); g.fill();
    }
  }
  update(dt) {
    dt = Math.min(dt, 1 / 20);
    this.t += dt;
    this.updateHero(dt);
    this.updateMobs(dt);
    this.updatePet(dt);
    this.updateCamera(dt);
    this.runQueue();
    this.timeU.value = this.t;
    this.sky.material.uniforms.uTime.value = this.t;
    if (this.fires) for (const f of this.fires) f.userData.tick();
    this.vfx.update(dt);
    // chests reappear
    if (Math.floor(this.t) !== Math.floor(this.t - dt)) for (const c of this.chests) if (!c.obj.visible && !(G.st().chests[c.key] > Date.now())) c.obj.visible = true;
    this.drawOverlay(dt);
  }
  render() { this.r.toneMappingExposure = this.exposure || 1; this.r.render(this.scene, this.camera); }
}
function PETS_STAGE_IDX(lvl) { return lvl >= 75 ? 3 : lvl >= 50 ? 2 : lvl >= 25 ? 1 : 0; }
void PETS;
