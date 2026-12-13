// The 3D open world: regions, hero, monsters, pet, combat, camera and touch controls.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { buildCharacter, CLIPS, prop, fox, foxSkin, addRim } from './assets.js';
import { createAnimal } from 'procedural-animals';
import { NavGrid } from './nav.js';
import { addClassGear } from './classgear.js';
import { dressCharacter, PAT_TIME, wingMeshes, placeWing, flapWings } from './cosmetics.js';
import { HEROES, REGIONS, MOB_GEAR, PETS, CHARMS, ELEMENT_COLORS, SKINS, SERIES, WINGS, UNIQUES, RARITIES, heroLook } from './data.js';
import { ICON, gearIcon } from './icons.js';
import * as G from './state.js';
import { VFX, TEX } from './vfx.js';
import { sfx } from './audio.js';
import { foliage, Ambient, campfire, pond, skyMaterial } from './scenery.js';

export const HALF = 115; // playable half-size
const tmp = new THREE.Vector3(), tmp2 = new THREE.Vector3(), tmp3 = new THREE.Vector3();
const L2 = (o) => (o ? o[G.st().lang] || o.en : '');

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

// Animal monsters (procedural-animals) behind the same interface the monster AI uses for skeletons
class BeastActor {
  constructor(world, mob) { this.world = world; this.mob = mob; this.cur = null; this.curName = ''; this.busyT = 0; this.mixer = { update() {} }; }
  play(name, { once = false } = {}) {
    this.curName = name;
    if (!once) return 0;
    const m = this.mob, a = m.beast && m.beast.a;
    this.busyT = name.startsWith('Death') ? 99 : name.startsWith('Hit') ? 0.35 : name === 'Spawn_Ground' ? 0 : 0.75;
    this.cur = { loop: THREE.LoopOnce, isRunning: () => this.busyT > 0 };
    if (a) {
      if (name.startsWith('Death')) a.play('death').catch(() => {});
      else if (name.startsWith('Hit')) a.play('hit').catch(() => {});
      else if (name !== 'Spawn_Ground' && this.world.hero) a.play('attack', { target: this.world.hero.pos.clone().divideScalar(m.beast.scale).setY(0.4) }).catch(() => {});
    }
    return this.busyT;
  }
  update(dt) { this.busyT = Math.max(0, this.busyT - dt); }
}

// ------------------------------------------------------------------ static prop merging
const WIND = { time: null };
// standing height (m) of each species' adult, used to size pets against the chibi heroes
const SPECIES_H = { spider: 0.3, bear: 1.2, blackbear: 1.0, lion: 1.15, wolf: 0.85, cheetah: 0.9, boar: 0.85, fox: 0.5, dog: 0.7, cat: 0.33 };
// colour grade in linear HDR, before tone mapping: saturation, contrast, warm tint, soft vignette
const GradeShader = {
  uniforms: { tDiffuse: { value: null }, sat: { value: 1.14 }, con: { value: 1.07 }, tint: { value: new THREE.Color(1.02, 1.0, 0.97) }, vig: { value: 0.28 } },
  vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  fragmentShader: `uniform sampler2D tDiffuse; uniform float sat, con, vig; uniform vec3 tint; varying vec2 vUv;
    void main(){ vec4 c = texture2D(tDiffuse, vUv); vec3 col = c.rgb;
      float l = dot(col, vec3(0.2126, 0.7152, 0.0722)); col = mix(vec3(l), col, sat);
      col = max((col - 0.18) * con + 0.18, 0.0) * tint;
      float d = distance(vUv, vec2(0.5)); col *= mix(1.0, smoothstep(0.95, 0.35, d), vig);
      gl_FragColor = vec4(col, c.a); }`,
};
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
    if (m.userData.nature && !m.userData.sway && WIND.time) {
      m.userData.sway = true;
      m.onBeforeCompile = (sh) => {
        sh.uniforms.uWind = WIND.time;
        sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nuniform float uWind;').replace('#include <begin_vertex>', `#include <begin_vertex>
          float sw = clamp(position.y - 1.2, 0.0, 6.0) * 0.045;
          transformed.x += sin(uWind * 1.6 + position.x * 0.35 + position.z * 0.21) * sw;
          transformed.z += cos(uWind * 1.25 + position.z * 0.3 + position.x * 0.13) * sw * 0.6;`);
      };
      m.needsUpdate = true;
    }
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
  const S = G.st().quality === 'low' ? 1024 : 2048, W = HALF * 2 + 40; // texture covers W metres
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
    for (const d of this.drops || []) this.scene.remove(d.obj);
    this.drops = [];
    this.mobs = []; this.chests = []; this.colliders = [];
    this.numbers = [];
    this.t = 0;
    this.viewW = 1; this.viewH = 1;
    this.camPos = new THREE.Vector3(); this.camLook = new THREE.Vector3();
    { const sc = G.st().cam; this.camCtl = sc && isFinite(sc.dist) ? { yaw: sc.yaw || 0, pitch: sc.pitch || 0.74, dist: sc.dist } : { yaw: 0, pitch: 0.74, dist: [11, 17, 24][G.st().camera ?? 1] ?? 17 }; }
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
    this.sun.shadow.mapSize.set(2048, 2048);
    Object.assign(this.sun.shadow.camera, { left: -26, right: 26, top: 26, bottom: -26, near: 1, far: 130 });
    this.sun.shadow.radius = 3;
    this.sun.shadow.bias = -0.0006; this.sun.shadow.normalBias = 0.04;
    this.scene.add(this.hemi, this.sun, this.sun.target);
    const skyMat = skyMaterial();
    this.rim = new THREE.DirectionalLight('#9fc4ff', 0.9);
    this.scene.add(this.rim, this.rim.target);
    this.timeU = { value: 0 };
    WIND.time = this.timeU;
    this.sky = new THREE.Mesh(new THREE.SphereGeometry(400, 24, 12), skyMat);
    this.scene.add(this.sky);
  }

  // 'high' (desktop) or 'med'/'low' (phones): drives MSAA, bloom size, shadow map and animal fur detail
  setTier(tier) {
    this.tier = tier;
    const size = tier === 'high' ? 2048 : 1024;
    if (this.sun.shadow.mapSize.x !== size) { this.sun.shadow.mapSize.set(size, size); if (this.sun.shadow.map) { this.sun.shadow.map.dispose(); this.sun.shadow.map = null; } }
  }
  setupPost(enabled) {
    this.composer = null;
    if (!enabled) return;
    const rt = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: this.tier === 'high' ? 4 : 2 });
    const c = new EffectComposer(this.r, rt);
    c.addPass(new RenderPass(this.scene, this.camera));
    this.bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), 0.42, 0.55, 0.92);
    c.addPass(this.bloom);
    this.grade = new ShaderPass(GradeShader); c.addPass(this.grade);
    c.addPass(new OutputPass());
    this.composer = c;
    if (this.viewW) this.composer.setSize(this.viewW, this.viewH);
  }
  resize(w, h) {
    this.viewW = w; this.viewH = h;
    if (this.composer) { this.composer.setSize(w, h); const k = this.tier === 'high' ? 2 : 3; this.bloom.resolution.set(w / k, h / k); }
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
    for (const m of this.mobs) { this.scene.remove(m.obj); m.removed = true; if (m.beast) m.beast.a.dispose(); if (m.fx) this.scene.remove(m.fx); }
    this.vfx.clear();
    this.queue = [];
    for (const d of this.drops || []) this.scene.remove(d.obj);
    this.drops = [];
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
    for (let i = 0; i <= 9; i++) { const z = HALF - 6 - (i / 9) * (HALF * 2 - 22); ctrl.push(new THREE.Vector3(i === 0 || i === 9 ? 0 : (R() - 0.5) * HALF * 1.15, 0, z)); }
    const curve = new THREE.CatmullRomCurve3(ctrl);
    this.pathPts = curve.getSpacedPoints(180);
    this.entrance = this.pathPts[2].clone();
    this.arena = this.pathPts[this.pathPts.length - 1].clone();
    // camps
    const camps = [];
    const NC = 16;
    for (let i = 0; i < NC; i++) {
      const t = 0.1 + (i / (NC - 1)) * 0.78;
      const p = curve.getPointAt(t);
      const tan = curve.getTangentAt(t);
      const side = i % 2 ? 1 : -1;
      const off = 10 + R() * 14;
      camps.push({ x: p.x - tan.z * off * side, z: p.z + tan.x * off * side, t });
    }
    // wild camps out in the open land, levelled by the nearest stretch of road
    for (let tries = 0, n = 0; n < 9 && tries < 400; tries++) {
      const x = (R() * 2 - 1) * (HALF - 16), z = (R() * 2 - 1) * (HALF - 16);
      let bi = 0, bd = 1e9;
      this.pathPts.forEach((p, i) => { const d = (p.x - x) ** 2 + (p.z - z) ** 2; if (d < bd) { bd = d; bi = i; } });
      if (bd < 26 * 26 || camps.some((c) => (c.x - x) ** 2 + (c.z - z) ** 2 < 28 * 28)) continue;
      if (z > this.entrance.z - 20 && Math.abs(x - this.entrance.x) < 30) continue;
      camps.push({ x, z, t: Math.min(0.88, Math.max(0.1, bi / (this.pathPts.length - 1))), wild: true });
      n++;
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
    for (let i = 0; i < 104; i++) {
      const a = (i / 104) * Math.PI * 2;
      const r = HALF + 6 + R() * 10;
      const x = Math.cos(a) * r * 1.05, z = Math.sin(a) * r * 1.05;
      if (Math.abs(x) < 14 && z > 0) continue; // entrance gap (south)
      const big = pr.rocks.find((n) => n.startsWith('mountain')) || pr.trees[0];
      place(R() < 0.55 ? big : pr.trees[i % pr.trees.length], x, z, 1.1 + R() * 0.6);
    }
    // trees
    const nTrees = (region.id === 'jade' ? 190 : region.id === 'sun' ? 60 : region.id === 'ember' ? 70 : 130) * 2.3;
    for (let i = 0; i < nTrees; i++) {
      const x = (R() * 2 - 1) * (HALF - 3), z = (R() * 2 - 1) * (HALF - 3);
      if (nearPath(x, z, 6) || nearCamp(x, z, 10)) continue;
      const n = pr.trees[Math.floor(R() * pr.trees.length)];
      const s = 0.8 + R() * 0.5;
      place(n, x, z, s, undefined, n.includes('trees_') ? 2.6 : 1.1);
    }
    for (let i = 0; i < 110; i++) {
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
    if (tint) { const tm = new Map(); props.traverse((o) => { if (o.isMesh) { if (!tm.has(o.material)) { const c = o.material.clone(); c.color.set(tint); tm.set(o.material, c); } o.material = tm.get(o.material); } }); }
    // merge props per map tile so the camera only draws the tiles it can see
    props.traverse((o) => { if (o.isMesh) { let q = o; while (q && q.parent !== props) q = q.parent; if (q && /^(tree|trees)/.test(q.name || '') ) o.material.userData.nature = true; } });
    const tiles = new Map(), TS = 46;
    for (const c of [...props.children]) {
      const k = Math.floor((c.position.x + HALF + 40) / TS) + ',' + Math.floor((c.position.z + HALF + 40) / TS);
      if (!tiles.has(k)) tiles.set(k, new THREE.Group());
      tiles.get(k).add(c);
    }
    for (const tg of tiles.values()) group.add(mergeStatic(tg));
    // ponds
    const pondCount = { vale: 4, jade: 5, frost: 3 }[region.id] || 0;
    for (let i = 0, tries = 0; i < pondCount && tries < 60; tries++) {
      const x = (R() * 2 - 1) * (HALF - 14), z = (R() * 2 - 1) * (HALF - 14), r = 4 + R() * 4;
      if (nearPath(x, z, r + 5) || nearCamp(x, z, r + 10) || this.colliders.some((c) => (c.x - x) ** 2 + (c.z - z) ** 2 < (c.r + r) ** 2)) continue;
      const pd = pond(r, region.id === 'frost'); pd.position.set(x, 0, z); group.add(pd);
      if (region.id !== 'frost') this.colliders.push({ x, z, r: r * 0.85, flat: true });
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
      const q = (G.st().quality === 'low' ? 0.4 : 1) * 1.8;
      group.add(foliage({ count: Math.round(FOL.count * q), area: HALF - 2, avoid, kind: FOL.kind, colors: FOL.colors, time: this.timeU, flowers: Math.round((FOL.flowers || 0) * q), R }));
    }
    // campfires in camps
    this.fires = [];
    camps.forEach((cp, i) => { if (i % 2 === 0) { const f = campfire(this.timeU); f.position.set(cp.x, 0, cp.z); group.add(f); this.fires.push(f); this.colliders.push({ x: cp.x, z: cp.z, r: 0.7 }); } });
    // ambient particles
    if (this.ambient) this.ambient.dispose(this.scene);
    this.ambient = new Ambient(this.scene, { vale: 'pollen', jade: 'fireflies', frost: 'snow', ember: 'embers', sun: 'dust', shadow: 'wisps' }[region.id]);

    // chests
    for (let i = 0; i < 10; i++) {
      const cp = camps[1 + Math.floor((i / 10) * (camps.length - 1))];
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
      const beastCamp = region.beasts && ci % 2 === 1;
      const count = beastCamp ? 3 : 4;
      for (let k = 0; k < count; k++) {
        const variant = beastCamp ? region.beasts[(ci + (k === 0 ? 0 : 1)) % region.beasts.length] : region.mobs[(ci + k) % region.mobs.length];
        const kind = k === 0 && ci % 2 === 1 ? 'elite' : 'normal';
        const a = (k / count) * Math.PI * 2 + R();
        const home = new THREE.Vector3(cp.x + Math.cos(a) * 3.5, 0, cp.z + Math.sin(a) * 3.5);
        this.spawnMob(variant, Math.max(region.min, Math.round(lvl0 + (ci ? (R() - 0.5) * 2 : 0))), kind, home);
      }
    });
    this.spawnMob(region.boss, region.max, 'boss', this.arena.clone());
    // unique monsters: two are out at once, the rest show up over time
    this.uniques = (UNIQUES[region.id] || []).map((u, i) => ({ def: u, mob: null, at: this.t + (i < 2 || u[0].startsWith('beast:') ? 1 + i * 4 : 50 + i * 45 + Math.random() * 60) }));
    this.nav = new NavGrid(HALF, this.colliders, 0.62);
    // place hero
    this.respawnHero(true);
    this.emit('region', region);
  }

  spawnUnique(slot) {
    const [model, en, tr, off, color] = slot.def;
    const R = Math.random;
    let home = null;
    for (let i = 0; i < 40 && !home; i++) {
      const x = (R() * 2 - 1) * (HALF - 20), z = (R() * 2 - 1) * (HALF - 20);
      if ((x - this.entrance.x) ** 2 + (z - this.entrance.z) ** 2 < 45 * 45) continue;
      if (this.colliders.some((c) => (c.x - x) ** 2 + (c.z - z) ** 2 < (c.r + 2) ** 2)) continue;
      home = new THREE.Vector3(x, 0, z);
    }
    home ||= this.camps[this.camps.length - 1] ? new THREE.Vector3(this.camps[this.camps.length - 1].x, 0, this.camps[this.camps.length - 1].z) : this.arena.clone();
    const m = this.spawnMob([model, en, tr], this.region.min + off, 'unique', home, color);
    m.slot = slot; slot.mob = m;
    this.vfx.pillar(home, color, 14, 1.4, 1.6);
    this.emit('notice', { kind: 'spawn', name: m.name, region: this.region, color });
  }
  spawnBeastMob(variant, lvl, kind, home, uColor = null) {
    const [model, en, tr] = variant;
    const [, species, vr, seed] = model.split(':');
    const spec = { species, variant: vr || undefined, seed: +seed || 1 };
    const base = { bear: 1.75, lion: 1.6, cheetah: 1.4, wolf: 1.3, boar: 1.2, spider: 0.95 }[species] || 1.2;
    const target = base * (kind === 'unique' ? 2.1 : kind === 'elite' ? 1.25 : 1);
    const sc = this.beastScale(spec, target);
    const obj = new THREE.Group(); obj.userData.meshes = [];
    const st = G.monsterStats(lvl, kind);
    const glow = new THREE.Color(uColor || this.region.glow);
    const mob = {
      name: { en, tr }, model, kind, lvl, obj, pos: home.clone(), home: home.clone(), prev: home.clone(), yaw: Math.random() * 6,
      hp: st.hp, maxHp: st.hp, atk: st.atk, def: st.def, state: 'idle', aggro: false, atkT: 1 + Math.random(), deadT: 0, respawnT: 0,
      ranged: 0, magic: false, wanderT: Math.random() * 4, wanderTo: null, height: target + 0.3, radius: 0.5 + target * 0.25, flash: 0, scale: 1, glow, isBeast: true,
    };
    mob.actor = new BeastActor(this, mob);
    if (kind === 'elite' || kind === 'unique') {
      const fx = new THREE.Group(), big = kind === 'unique';
      if (big) { const aura = new THREE.Sprite(new THREE.SpriteMaterial({ map: TEX.glow, color: glow, transparent: true, opacity: 0.5, blending: THREE.AdditiveBlending, depthWrite: false })); aura.scale.set(5, 3.4, 1); aura.position.y = 1.2; fx.add(aura); mob.aura = aura; }
      const ring = new THREE.Mesh(new THREE.PlaneGeometry(big ? 5 : 3, big ? 5 : 3), new THREE.MeshBasicMaterial({ map: TEX.rune, color: glow, transparent: true, opacity: 0.6, depthWrite: false, blending: THREE.AdditiveBlending }));
      ring.rotation.x = -Math.PI / 2; ring.position.y = 0.05; fx.add(ring); mob.ring = ring; mob.fx = fx; this.scene.add(fx);
    }
    this.scene.add(obj);
    this.mobs.push(mob);
    this.spawnBeast(spec, sc, home, kind === 'unique' ? (this.tier === 'high' ? 'medium' : 'low') : 'crowd').then((b) => {
      if (mob.removed || !this.mobs.includes(mob)) { b.a.dispose(); return; }
      b.a.setLod(kind === 'normal' ? 2 : 1);
      mob.beast = b; obj.add(b.group);
    }).catch((e) => console.warn('beast', e));
    return mob;
  }
  spawnMob(variant, lvl, kind, home, uColor = null) {
    if (variant[0].startsWith('beast:')) return this.spawnBeastMob(variant, lvl, kind, home, uColor);
    const [model, en, tr] = variant;
    const gear = MOB_GEAR[model];
    const attach = [];
    if (gear.r) attach.push({ bone: 'handslot.r', pack: 'skelgear', name: gear.r });
    if (gear.l) attach.push({ bone: 'handslot.l', pack: 'skelgear', name: gear.l });
    if (kind === 'boss') attach.push({ bone: 'handslot.l', pack: 'skelgear', name: 'Skeleton_Shield_Large_A' });
    if (kind === 'unique' && !gear.l && !MOB_GEAR[model].ranged) attach.push({ bone: 'handslot.l', pack: 'skelgear', name: 'Skeleton_Shield_Large_A' });
    const obj = buildCharacter(model, { attach });
    const sc = kind === 'boss' ? 1.9 : kind === 'unique' ? 1.65 : kind === 'elite' ? 1.3 : 1;
    obj.scale.setScalar(sc);
    const glow = new THREE.Color(uColor || this.region.glow);
    for (const m of obj.userData.meshes) {
      if (m.material.name !== 'Glow') {
        m.material.color.set(uColor ? new THREE.Color(this.region.tint).lerp(new THREE.Color(uColor), 0.55) : this.region.tint);
        if (kind !== 'normal') { m.material.emissive = glow.clone(); m.material.emissiveIntensity = kind === 'unique' ? 0.3 : kind === 'boss' ? 0.22 : 0.14; }
      } else { m.material.color.set(uColor || this.region.glow); }
      addRim(m.material, glow, kind === 'normal' ? 0.35 : kind === 'elite' ? 0.7 : 1.0);
    }
    const st = G.monsterStats(lvl, kind);
    const mob = {
      name: { en, tr }, model, kind, lvl, obj, actor: new Actor(obj), pos: home.clone(), home: home.clone(), yaw: Math.random() * 6,
      hp: st.hp, maxHp: st.hp, atk: st.atk, def: st.def, state: 'idle', aggro: false, atkT: 1 + Math.random(), deadT: 0, respawnT: 0,
      ranged: gear.ranged || 0, magic: !!gear.magic, wanderT: Math.random() * 4, wanderTo: null, height: 2.1 * sc, radius: 0.55 * sc, flash: 0, scale: sc, glow,
    };
    if (kind === 'boss' || kind === 'unique') {
      const ring = new THREE.Mesh(new THREE.PlaneGeometry(kind === 'unique' ? 3.6 : 5, kind === 'unique' ? 3.6 : 5), new THREE.MeshBasicMaterial({ map: TEX.rune, color: glow, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
      ring.rotation.x = -Math.PI / 2; ring.position.y = 0.05; obj.add(ring); mob.ring = ring;
    }
    if (kind === 'unique') {
      const aura = new THREE.Sprite(new THREE.SpriteMaterial({ map: TEX.glow, color: glow, transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false }));
      aura.scale.set(2.2, 3.2, 1); aura.position.y = 1.1; obj.add(aura); mob.aura = aura;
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
    const obj = buildCharacter(d.model, { ...heroLook(d), show });
    const skin = SKINS.find((s) => s.id === h.skin);
    const wingDef = WINGS.find((x) => x.id === h.wing && x.id !== 'none');
    const stage = G.evolutionStage();
    dressCharacter(obj, skin && skin.id !== 'default' ? skin : null);
    obj.userData.classAnim = addClassGear(obj, d);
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
    if (stage >= 3 && chest && !wingDef) {
      const wingTex = (() => { const c = document.createElement('canvas'); c.width = 128; c.height = 256; const g = c.getContext('2d'); const gr = g.createLinearGradient(0, 0, 128, 256); gr.addColorStop(0, 'rgba(255,255,255,0.95)'); gr.addColorStop(1, 'rgba(255,220,140,0)'); g.fillStyle = gr; g.beginPath(); g.moveTo(10, 240); g.bezierCurveTo(0, 120, 40, 20, 125, 5); g.bezierCurveTo(90, 80, 110, 160, 10, 240); g.fill(); for (let i = 0; i < 5; i++) { g.strokeStyle = 'rgba(255,255,255,0.6)'; g.beginPath(); g.moveTo(14, 236); g.quadraticCurveTo(40 + i * 12, 120, 110 - i * 12, 20 + i * 30); g.stroke(); } const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; })();
      for (const sx of [-1, 1]) {
        const wing = new THREE.Mesh(new THREE.PlaneGeometry(1.4, 2.5), new THREE.MeshBasicMaterial({ map: wingTex, color: col.clone().lerp(new THREE.Color('#ffffff'), 0.35), transparent: true, opacity: 0.92, depthWrite: false, side: THREE.DoubleSide }));
        placeWing(wing, sx, HEROES[G.st().hero]?.model === 'Mage'); wing.geometry.translate(0.7, 1.0, 0);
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
    if (wingDef && chest) wingMeshes(chest, wingDef, (adorn.userData.wings ||= []), HEROES[G.st().hero]?.model === 'Mage');
    // skin aura: a few glowing motes around the hero
    if (skin && skin.aura) {
      const motes = [];
      const n = 14;
      for (let i = 0; i < n; i++) {
        const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: TEX.glow, color: new THREE.Color(skin.glow), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
        sp.userData = { ph: (i / n) * Math.PI * 2, sp: 0.6 + Math.random() * 0.8, r: 0.55 + Math.random() * 0.45, y: Math.random() * 2 };
        adorn.add(sp); motes.push(sp);
      }
      adorn.userData.motes = motes; adorn.userData.auraKind = skin.aura;
    }
    if (skin && skin.rainbow) adorn.userData.rainbow = obj.userData.meshes.filter((m) => m.material.isMeshStandardMaterial && !m.material.userData.face);
    // weapon glow (series / special)
    const spec = G.specialDef(w);
    if (spec) {
      const hand = obj.getObjectByName('handslotr') || obj.getObjectByName('handr');
      if (hand) {
        const gl = new THREE.Sprite(new THREE.SpriteMaterial({ map: TEX.glow, color: new THREE.Color(spec.color), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
        gl.scale.setScalar(1.5); gl.position.set(0, 0.55, 0); hand.add(gl); adorn.userData.wglow = gl;
        for (let i = 0; i < 2; i++) { const s2 = gl.clone(); s2.material = gl.material.clone(); s2.scale.setScalar(0.5); s2.position.set(0, 0.2 + i * 0.6, 0); hand.add(s2); }
      }
    } else if (w && w.rarity >= 3) {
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
    if (!this.pet || !G.activePet() || this.pet.ap.id !== G.activePet().id) this.buildPet();
    if (!this.grab) this.buildGrab();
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
    if (this.pet) { this.pet.pos.copy(h.pos).add(new THREE.Vector3(1.5, 0, 1.5)); }
    this.snapCamera = true;
  }

  // ---------------------------------------------------------------- loot on the ground
  spawnDrop(it, at) {
    const a = Math.random() * Math.PI * 2, r = 0.8 + Math.random() * 1.6;
    const pos = new THREE.Vector3(at.x + Math.cos(a) * r, 0, at.z + Math.sin(a) * r);
    const col = new THREE.Color(RARITIES[it.rarity].color);
    const g = new THREE.Group(); g.position.copy(pos);
    const url = it.slot === 'weapon' ? ICON.weapon[it.hero][it.variant >= 2 ? 1 : 0] : gearIcon(it.slot, it.series);
    this.dropTex ||= new Map();
    if (!this.dropTex.has(url)) { const tx = new THREE.TextureLoader().load(url); tx.colorSpace = THREE.SRGBColorSpace; this.dropTex.set(url, tx); }
    const icon = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.dropTex.get(url), transparent: true, depthWrite: false }));
    icon.scale.setScalar(0.85); icon.position.y = 0.6; g.add(icon);
    const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: TEX.glow, color: col, transparent: true, opacity: 0.8, blending: THREE.AdditiveBlending, depthWrite: false }));
    glow.scale.setScalar(it.rarity >= 3 ? 2 : 1.3); glow.position.y = 0.45; g.add(glow);
    if (it.rarity >= 2) {
      const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.16, 4, 8, 1, true), new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.45, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
      beam.position.y = 2; g.add(beam);
    }
    this.scene.add(g);
    this.drops.push({ it, pos, obj: g, icon, t0: this.t, col: RARITIES[it.rarity].color });
    if (it.rarity >= 4) sfx('rare');
  }
  collect(d, by = 'hero') {
    const i = this.drops.indexOf(d); if (i < 0) return;
    this.drops.splice(i, 1); this.scene.remove(d.obj);
    const res = G.pickup(d.it);
    const name = G.itemName(d.it);
    if (res === 'equip') { this.log(this.tr ? `✦ Kuşanıldı: ${name}` : `✦ Equipped: ${name}`, d.col); this.buildHero(); }
    else if (res === 'sold') this.log(this.tr ? `${name} → satıldı (+${G.sellPrice(d.it)} altın)` : `${name} → sold (+${G.sellPrice(d.it)} gold)`, '#a99db5');
    else this.log(this.tr ? `+ ${name} çantaya` : `+ ${name} to bag`, d.col);
    this.vfx.burst(d.pos.clone().setY(0.6), d.col, 8, 0.3, 3, 2);
    sfx(d.it.rarity >= 3 ? 'rare' : 'coin');
    this.emit('loot', d.it, res, by);
  }
  updateDrops(dt) {
    const h = this.hero;
    for (let i = this.drops.length - 1; i >= 0; i--) {
      const d = this.drops[i];
      d.icon.position.y = 0.6 + Math.sin((this.t - d.t0) * 3 + i) * 0.08;
      if (this.t - d.t0 > 180) { this.scene.remove(d.obj); this.drops.splice(i, 1); continue; }
      if (h && !h.dead && Math.hypot(d.pos.x - h.pos.x, d.pos.z - h.pos.z) < 1.4) this.collect(d, 'hero');
    }
    this.updateGrab(dt);
  }
  // ---------------------------------------------------------------- animals (procedural-animals)
  // Each animal lives in its own scaled group (the library wants an identity transform on its object),
  // so a 1.5× bear is simply a bear in a 1.5× space. Positions are converted to that space.
  beastScale(spec, target) { return (target / (SPECIES_H[spec.variant === 'black' && spec.species === 'bear' ? 'blackbear' : spec.species] || 0.8)) * (spec.scale || 1); }
  async spawnBeast(spec, scale, pos, quality = 'medium') {
    const group = new THREE.Group(); group.scale.setScalar(scale);
    const a = await createAnimal(spec.species, { seed: spec.seed || 1, variant: spec.variant, age: 'adult', quality, position: pos.clone().divideScalar(scale), heading: 0, ground: () => 0 });
    group.add(a.object);
    a.object.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.frustumCulled = false; } });
    return { a, group, scale };
  }
  beastFx(color, n) {
    const fx = new THREE.Group();
    const ring = new THREE.Mesh(new THREE.PlaneGeometry(1.6, 1.6), new THREE.MeshBasicMaterial({ map: TEX.rune, color, transparent: true, opacity: 0.35, depthWrite: false, blending: THREE.AdditiveBlending }));
    ring.rotation.x = -Math.PI / 2; ring.position.y = 0.04; fx.add(ring); fx.userData.ring = ring;
    fx.userData.motes = [];
    for (let i = 0; i < n; i++) { const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: TEX.glow, color, transparent: true, opacity: 0.8, blending: THREE.AdditiveBlending, depthWrite: false })); sp.scale.setScalar(0.22); fx.add(sp); fx.userData.motes.push(sp); }
    return fx;
  }
  steerBeast(p, dt, goal, maxSpeed, faceYaw = null) {
    const dx = goal.x - p.pos.x, dz = goal.z - p.pos.z, d = Math.hypot(dx, dz);
    const prev = p.pos.clone();
    if (d > 0.3) {
      const sp = Math.min(maxSpeed, d > 6 ? maxSpeed : d > 2 ? maxSpeed * 0.7 : maxSpeed * 0.35);
      const st = Math.min(d, sp * dt);
      p.pos.x += (dx / d) * st; p.pos.z += (dz / d) * st;
      p.yaw = Math.atan2(dx, dz);
    } else if (faceYaw !== null) p.yaw = faceYaw;
    if (d > 30) { p.pos.copy(goal); prev.copy(goal); }
    this.collide(p.pos, 0.45);
    const S = p.b.scale;
    p.vel.subVectors(p.pos, prev).divideScalar(Math.max(1e-3, dt) * S);
    p.b.a.follow(tmp.copy(p.pos).divideScalar(S), p.vel, { heading: p.yaw });
    p.b.a.update(dt);
    if (p.fx) {
      p.fx.position.set(p.pos.x, 0, p.pos.z);
      p.fx.userData.ring.rotation.z += dt * 0.8;
      p.fx.userData.motes.forEach((sp, i) => { const ang = this.t * 1.5 + i * 1.1; sp.position.set(Math.cos(ang) * 0.9, 0.6 + Math.sin(this.t * 2 + i) * 0.3, Math.sin(ang) * 0.9); sp.material.opacity = 0.45 + 0.45 * Math.sin(this.t * 4 + i); });
    }
  }
  async buildGrab() {
    const token = (this.grabToken = (this.grabToken || 0) + 1);
    const def = G.grabPet();
    if (!def) { this.removeGrab(); return; }
    const h = this.hero;
    const pos = this.grab ? this.grab.pos.clone() : (h ? h.pos.clone() : new THREE.Vector3()).add(new THREE.Vector3(-1.5, 0, 1.2));
    let b;
    try { b = await this.spawnBeast(def, this.beastScale(def, 1.05), pos, this.tier === 'high' ? 'low' : 'crowd'); } catch (e) { console.warn('grab pet', e); return; }
    if (token !== this.grabToken) { b.a.dispose(); return; }
    this.removeGrab();
    this.scene.add(b.group);
    const fx = this.beastFx(def.emissive, def.id === 'spirit' || def.id === 'frost' ? 6 : 0);
    this.scene.add(fx);
    this.grab = { def, b, fx, pos, vel: new THREE.Vector3(), yaw: 0, target: null };
  }
  removeGrab() { if (this.grab) { this.scene.remove(this.grab.b.group); this.scene.remove(this.grab.fx); this.grab.b.a.dispose(); this.grab = null; } }
  // Collector pet: sprints to every drop around you (much faster than you), vacuums items within
  // ~1.8 m, blinks to far drops, routes around obstacles, and otherwise trots at your side.
  updateGrab(dt) {
    const p = this.grab, h = this.hero;
    if (!p || !h) return;
    const R = p.def.radius + 14;
    if (p.target && !this.drops.includes(p.target)) p.target = null;
    if (!p.target || (p.retarget || 0) < this.t) {
      p.retarget = this.t + 0.5;
      let best = p.target, bd = p.target ? Math.hypot(p.target.pos.x - p.pos.x, p.target.pos.z - p.pos.z) : Infinity;
      for (const d of this.drops) {
        const dh = Math.hypot(d.pos.x - h.pos.x, d.pos.z - h.pos.z), dp = Math.hypot(d.pos.x - p.pos.x, d.pos.z - p.pos.z);
        if (dh > R && dp > p.def.radius) continue;
        if (dp < bd) { bd = dp; best = d; }
      }
      p.target = best;
    }
    // vacuum: everything close to the pet flies in
    for (let i = this.drops.length - 1; i >= 0; i--) { const d = this.drops[i]; if (Math.hypot(d.pos.x - p.pos.x, d.pos.z - p.pos.z) < 1.8) this.collect(d, 'pet'); }
    if (p.target && !this.drops.includes(p.target)) p.target = null;
    const prev = (p.prevPos ||= new THREE.Vector3()).copy(p.pos);
    let goal, speed;
    if (p.target) {
      goal = p.target.pos; speed = 6 + p.def.speed; // 14 … 22 m/s
      const far = Math.hypot(goal.x - p.pos.x, goal.z - p.pos.z);
      if (far > 18) { // blink
        this.vfx.ring(p.pos, p.def.emissive, 1.4, 0.4);
        p.pos.set(goal.x + 1, 0, goal.z + 1); this.collide(p.pos, 0.45); prev.copy(p.pos); p.path = null;
        this.vfx.ring(p.pos, p.def.emissive, 1.4, 0.4);
      }
    } else {
      goal = tmp2.set(h.pos.x - Math.sin(h.yaw + 0.9) * 1.8, 0, h.pos.z - Math.cos(h.yaw + 0.9) * 1.8);
      speed = Math.hypot(goal.x - p.pos.x, goal.z - p.pos.z) > 4 ? 9 : 5.5;
      if (Math.hypot(goal.x - p.pos.x, goal.z - p.pos.z) > 28) { p.pos.copy(goal); prev.copy(goal); p.path = null; }
    }
    const d = Math.hypot(goal.x - p.pos.x, goal.z - p.pos.z);
    if (d > 0.3) {
      const [wx, wz] = this.navStep(p, goal.x, goal.z);
      const dx = wx - p.pos.x, dz = wz - p.pos.z, dw = Math.max(1e-4, Math.hypot(dx, dz));
      const st = Math.min(Math.max(dw, 0.05), speed * dt);
      p.pos.x += (dx / dw) * st; p.pos.z += (dz / dw) * st; p.yaw = Math.atan2(dx, dz);
    }
    this.collide(p.pos, 0.45);
    const S = p.b.scale;
    p.vel.subVectors(p.pos, prev).divideScalar(Math.max(1e-3, dt) * S);
    p.b.a.follow(tmp3.copy(p.pos).divideScalar(S), p.vel, { heading: p.yaw });
    p.b.a.update(dt);
    if (p.fx) {
      p.fx.position.set(p.pos.x, 0, p.pos.z); p.fx.userData.ring.rotation.z += dt * 0.8;
      p.fx.userData.motes.forEach((sp, i) => { const ang = this.t * 1.5 + i * 1.1; sp.position.set(Math.cos(ang) * 0.9, 0.6 + Math.sin(this.t * 2 + i) * 0.3, Math.sin(ang) * 0.9); sp.material.opacity = 0.45 + 0.45 * Math.sin(this.t * 4 + i); });
    }
  }

  // ---------------------------------------------------------------- pet
  async buildPet() {
    const token = (this.petToken = (this.petToken || 0) + 1);
    const ap = G.activePet();
    if (!ap) { this.removePet(); return; }
    const h = this.hero;
    const stage = G.petStage(ap.data.lvl);
    const scale = this.beastScale(ap.def, 1.75 * stage.scale);
    const pos = this.pet ? this.pet.pos.clone() : (h ? h.pos.clone() : new THREE.Vector3()).add(new THREE.Vector3(1.5, 0, 1.5));
    let b;
    try { b = await this.spawnBeast(ap.def, scale, pos, this.tier === 'high' ? 'medium' : 'low'); } catch (e) { console.warn('pet', e); return; }
    if (token !== this.petToken) { b.a.dispose(); return; }
    this.removePet();
    this.scene.add(b.group);
    const fx = this.beastFx(ap.def.emissive, 3 + PETS_STAGE_IDX(ap.data.lvl) * 3);
    this.scene.add(fx);
    const p = { ap, b, fx, pos, vel: new THREE.Vector3(), yaw: 0, assistT: 2, count: 0, pending: null };
    b.a.on('attackHit', () => { if (p.pending) { const t = p.pending; p.pending = null; this.petHit(p, t); } });
    this.pet = p;
  }
  removePet() { if (this.pet) { this.scene.remove(this.pet.b.group); this.scene.remove(this.pet.fx); this.pet.b.a.dispose(); this.pet = null; } }

  // ---------------------------------------------------------------- input
  bindInput() {
    const el = this.overlay;
    el.style.touchAction = 'none';
    const cam = this.camCtl;
    const pts = new Map();
    let start = null, pinch = null, orbit = null;
    const two = () => { const [a, b] = [...pts.values()]; return { d: Math.max(10, Math.hypot(a.x - b.x, a.y - b.y)), ang: Math.atan2(b.y - a.y, b.x - a.x), mx: (a.x + b.x) / 2, my: (a.y + b.y) / 2 }; };
    const rotate = (dx, dy) => { cam.yaw -= dx * 0.0085; cam.pitch = THREE.MathUtils.clamp(cam.pitch + dy * 0.005, 0.2, 1.32); cam.touched = true; };
    el.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      el.setPointerCapture(e.pointerId);
      pts.set(e.pointerId, { x: e.offsetX, y: e.offsetY });
      if (pts.size >= 2) { start = null; orbit = null; this.joy = null; pinch = two(); return; }
      if (e.pointerType === 'mouse' && e.button !== 0) { orbit = { x: e.offsetX, y: e.offsetY, id: e.pointerId }; return; }
      // left part of the view: drag = move; right part: drag = turn the camera
      start = { x: e.offsetX, y: e.offsetY, lx: e.offsetX, ly: e.offsetY, id: e.pointerId, t: performance.now(), drag: false, cam: e.offsetX > this.viewW * 0.55 };
      this.joy = null;
    });
    el.addEventListener('pointermove', (e) => {
      if (pts.has(e.pointerId)) pts.set(e.pointerId, { x: e.offsetX, y: e.offsetY });
      if (pinch && pts.size >= 2) {
        const g = two();
        cam.dist = THREE.MathUtils.clamp(cam.dist * (pinch.d / g.d), 5, 34);
        let da = g.ang - pinch.ang; if (da > Math.PI) da -= Math.PI * 2; if (da < -Math.PI) da += Math.PI * 2;
        cam.yaw -= da;
        cam.pitch = THREE.MathUtils.clamp(cam.pitch + (g.my - pinch.my) * 0.004, 0.2, 1.32);
        cam.touched = true;
        pinch = g; return;
      }
      if (orbit && e.pointerId === orbit.id) { rotate(e.offsetX - orbit.x, e.offsetY - orbit.y); orbit.x = e.offsetX; orbit.y = e.offsetY; return; }
      if (!start || e.pointerId !== start.id) return;
      const dx = e.offsetX - start.x, dy = e.offsetY - start.y;
      if (!start.drag && Math.hypot(dx, dy) > 12) { start.drag = true; if (!start.cam) this.cancelAuto(); }
      if (!start.drag) return;
      if (start.cam) { rotate(e.offsetX - start.lx, e.offsetY - start.ly); start.lx = e.offsetX; start.ly = e.offsetY; return; }
      const len = Math.min(60, Math.hypot(dx, dy));
      const a = Math.atan2(dy, dx);
      const sx = Math.cos(a) * (len / 60), sy = Math.sin(a) * (len / 60);
      // screen direction -> world direction for the current camera heading
      const cy = Math.cos(cam.yaw), sn = Math.sin(cam.yaw);
      this.joy = { cx: start.x, cy: start.y, x: start.x + Math.cos(a) * len, y: start.y + Math.sin(a) * len, dx: sx * cy + sy * sn, dz: -sx * sn + sy * cy };
    });
    const up = (e) => {
      pts.delete(e.pointerId);
      if (pinch) { if (pts.size < 2) { pinch = null; G.st().cam = { yaw: cam.yaw, pitch: cam.pitch, dist: cam.dist }; G.save(); } return; }
      if (orbit && e.pointerId === orbit.id) { orbit = null; G.st().cam = { yaw: cam.yaw, pitch: cam.pitch, dist: cam.dist }; G.save(); return; }
      if (!start || e.pointerId !== start.id) return;
      if (!start.drag) this.tap(start.x, start.y);
      else if (start.cam) { G.st().cam = { yaw: cam.yaw, pitch: cam.pitch, dist: cam.dist }; G.save(); }
      start = null; this.joy = null;
    };
    el.addEventListener('pointerup', up);
    el.addEventListener('pointercancel', up);
    el.addEventListener('wheel', (e) => { e.preventDefault(); cam.dist = THREE.MathUtils.clamp(cam.dist * (1 + Math.sign(e.deltaY) * 0.1), 5, 34); G.st().cam = { yaw: cam.yaw, pitch: cam.pitch, dist: cam.dist }; G.save(); }, { passive: false });
    el.addEventListener('contextmenu', (e) => e.preventDefault());
  }
  camPreset(n) {
    const c = this.camCtl; c.dist = [11, 17, 24][n] ?? 17; c.yaw = 0; c.pitch = 0.74;
    G.st().camera = n; G.st().cam = { yaw: 0, pitch: 0.74, dist: c.dist }; G.save();
  }
  resetCamera() { this.camPreset(G.st().camera ?? 1); }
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
    let drop = null, dd = 40;
    for (const d of this.drops) { tmp2.copy(d.pos); tmp2.y = 0.6; const p = this.project(tmp2); const q = Math.hypot(p.x - x, p.y - y); if (q < dd) { dd = q; drop = d; } }
    this.cancelAuto();
    if (drop && (!best || dd < bd)) { this.hero.target = null; this.emit('target', null); this.hero.moveTo = drop.pos.clone(); sfx('click'); return; }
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
  get tr() { return G.st().lang === 'tr'; }
  log(text, color) { this.emit('log', text, color); }
  setTarget(m) { this.hero.target = m; if (m) m.aggro = true; this.emit('target', m); }
  toggleAuto() {
    const h = this.hero;
    if (!h) return;
    h.auto = !h.auto;
    h.anchor = h.auto ? h.pos.clone() : null;
    h.roamTo = null;
    if (h.auto) { h.moveTo = null; this.vfx.ring(h.pos, '#ffd23f', Math.min(30, G.st().autoRange), 0.8); }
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
  // auto-hunt: nearest sensible monster to the hero inside the hunting circle
  // next point to walk to on the way to (gx, gz): straight if nothing is in the way, else along an A* path
  navStep(h, gx, gz) {
    const nav = this.nav;
    if (!nav || nav.clear(h.pos.x, h.pos.z, gx, gz)) { h.path = null; return [gx, gz]; }
    if (!h.path || !h.pathGoal || Math.hypot(h.pathGoal[0] - gx, h.pathGoal[1] - gz) > 2 || this.t > h.pathT) {
      h.path = nav.path(h.pos.x, h.pos.z, gx, gz); h.pathGoal = [gx, gz]; h.pathT = this.t + 1.5;
    }
    const P = h.path;
    if (!P || !P.length) return [gx, gz];
    while (P.length > 1 && Math.hypot(P[0][0] - h.pos.x, P[0][1] - h.pos.z) < 0.7) P.shift();
    if (P.length > 1 && nav.clear(h.pos.x, h.pos.z, P[1][0], P[1][1])) P.shift();
    return P[0];
  }
  // walking but not getting anywhere: re-plan; for auto hunt, give up on that target for a while
  stuckCheck(h, moving) {
    if (!moving) { h.stuckN = 0; h.stuckAt = null; return; }
    if (!h.stuckAt) { h.stuckAt = h.pos.clone(); h.stuckT = this.t + 0.8; return; }
    if (this.t < h.stuckT) return;
    if (h.pos.distanceTo(h.stuckAt) < 0.35) {
      h.path = null; h.stuckN = (h.stuckN || 0) + 1;
      if (h.stuckN >= 3 && h.auto) {
        if (h.target) { h.target.skipUntil = this.t + 10; this.setTarget(null); }
        if (h.roamTo) { h.roamTo = null; h.moveTo = null; }
        h.stuckN = 0;
      }
    } else h.stuckN = 0;
    h.stuckAt.copy(h.pos); h.stuckT = this.t + 0.8;
  }
  autoPick() {
    const h = this.hero, S = G.st(), R = S.autoRange;
    let best = null, bd = Infinity;
    for (const m of this.mobs) {
      if (m.state === 'dead' || !h.anchor) continue;
      if (m.skipUntil > this.t && !(m.aggro && m.pos.distanceTo(h.pos) < 4)) continue;
      if ((m.pos.x - h.anchor.x) ** 2 + (m.pos.z - h.anchor.z) ** 2 > R * R) continue;
      const fighting = m.aggro && m.pos.distanceTo(h.pos) < 10;
      if (!fighting && m.lvl > S.level + ((m.kind === 'unique' || m.kind === 'boss') ? 1 : 3)) continue;
      const d = (m.pos.x - h.pos.x) ** 2 + (m.pos.z - h.pos.z) ** 2 - (fighting ? 400 : 0);
      if (d < bd) { bd = d; best = m; }
    }
    return best;
  }
  attackNearest() {
    const h = this.hero; if (!h || h.dead) return null;
    const m = this.findTarget(4, 28) || this.findTarget(99, 28);
    if (!m) return null;
    this.cancelAuto(); h.moveTo = null; this.setTarget(m);
    return m;
  }
  walkTo(x, z) {
    const h = this.hero; if (!h || h.dead) return;
    this.cancelAuto(); h.target = null; this.emit('target', null);
    h.moveTo = new THREE.Vector3(x, 0, z);
    this.marker = { pos: h.moveTo.clone(), t: 0 };
  }
  teleport(x, z) {
    const h = this.hero; if (!h || h.dead) return;
    this.cancelAuto(); h.target = null; h.moveTo = null; this.emit('target', null);
    this.vfx.pillar(h.pos, '#7fd8ff', 10, 0.8, 1);
    h.pos.set(x, 0, z); this.collide(h.pos, h.radius); h.obj.position.copy(h.pos);
    if (this.pet) { this.pet.pos.copy(h.pos).add(new THREE.Vector3(1.5, 0, 1.5)); }
    if (this.grab) { this.grab.pos.copy(h.pos).add(new THREE.Vector3(-1.5, 0, 1.2)); }
    this.snapCamera = true;
    this.vfx.pillar(h.pos, '#7fd8ff', 12, 1, 1.2); this.vfx.ring(h.pos, '#bfefff', 4, 0.7);
    sfx('evolve');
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
    const gap = G.levelGap(mob.lvl);
    if (Math.random() < gap.miss) { mob.aggro = true; this.number(mob, 0, '#c9c9d6', false, 'MISS'); return 0; }
    const crit = Math.random() < s.crit;
    const red = mob.def / (mob.def + 40 + 8 * mob.lvl);
    let dmg = s.atk * mult * gap.dealt * (0.9 + Math.random() * 0.2) * (crit ? 1.8 : 1) * (1 - red);
    dmg = Math.max(1, Math.round(dmg));
    mob.hp -= dmg;
    mob.flash = 0.12;
    mob.aggro = true;
    if (s.lifesteal) h.hp = Math.min(h.maxHp, h.hp + dmg * s.lifesteal);
    this.number(mob, dmg, crit ? '#ffd23f' : opts.color || '#ffffff', crit);
    if (!opts.silent) sfx(crit ? 'crit' : 'hit');
    if (mob.hp <= 0) this.kill(mob);
    else if (mob.state !== 'attack' && mob.actor.curName !== 'Hit_A' && Math.random() < 0.35 && mob.kind === 'normal' && mob.obj.visible) { mob.actor.play('Hit_A', { once: true, fade: 0.05 }); mob.hitT = 0.35; }
    return dmg;
  }
  number(ent, value, color, big = false, text = null) {
    this.numbers.push({ ent, pos: ent.pos.clone(), y: (ent.height || 2) + 0.3, vx: (Math.random() - 0.5) * 30, t: 0, text: text || String(value), color, big });
  }
  kill(mob) {
    const S = G.st();
    mob.state = 'dead'; mob.deadT = 0; mob.respawnT = mob.kind === 'boss' ? 90 : mob.kind === 'unique' ? 1e9 : 14;
    mob.actor.play(Math.random() < 0.5 ? 'Death_A' : 'Death_B', { once: true });
    if (this.hero.target === mob) { this.hero.target = null; this.emit('target', null); }
    const gap = G.levelGap(mob.lvl);
    const exp = G.monsterExp(mob.lvl, mob.kind) * gap.exp * (G.boostOn('exp') ? 2 : 1);
    const gp = G.grabPet();
    const gold = Math.round(G.monsterGold(mob.lvl, mob.kind) * (G.boostOn('gold') ? 2 : 1) * (1 + (gp ? gp.gold : 0)));
    const lvBefore = S.level;
    G.addExp(exp);
    S.gold += gold;
    G.addPetExp(exp);
    S.stats.kills++; G.dailyAdd('kills');
    if (mob.kind === 'elite') { S.stats.elites++; G.dailyAdd('elites'); }
    const loot = [];
    // items fall on the ground; you or your collector pet pick them up
    const luck = G.boostOn('luck') ? 1.6 : 1;
    const drops = mob.kind === 'boss' ? 2 : mob.kind === 'unique' ? 1 : Math.random() < (mob.kind === 'elite' ? 0.6 : 0.2) * luck ? 1 : 0;
    for (let i = 0; i < drops; i++) this.spawnDrop(G.makeItem(S.hero, { minRarity: mob.kind === 'unique' ? 4 : mob.kind === 'boss' ? 3 : mob.kind === 'elite' ? 1 : 0, ilvl: mob.lvl + (mob.kind === 'unique' ? 2 : 0) }), mob.pos);
    if (mob.kind !== 'normal') { S.iron += 5 + mob.lvl; loot.push('iron'); }
    if (mob.kind === 'unique') {
      const ri = REGIONS.indexOf(this.region);
      const dia = 20 + ri * 12 + Math.floor(Math.random() * 25);
      S.diamonds += dia; loot.push('diamond'); S.uniqueKills = (S.uniqueKills || 0) + 1; G.dailyAdd('uniques');
      const charms = CHARMS.filter((c) => c.region === this.region.id);
      if (Math.random() < 0.5) { const c = charms[Math.floor(Math.random() * charms.length)]; G.addCharm(c.id); this.emit('charm', c); }
      this.log(`+${dia} ${this.tr ? 'Elmas' : 'Gems'} 💎`, '#7fe3ff');
      if (mob.slot) { mob.slot.mob = null; mob.slot.at = this.t + 200 + Math.random() * 160; }
      this.vfx.pillar(mob.pos, mob.glow.getStyle(), 16, 1.2, 2);
      this.emit('notice', { kind: 'kill', name: mob.name, player: G.playerName(), color: mob.glow.getStyle() });
    }
    if (mob.kind === 'elite' && Math.random() < 0.08) { S.diamonds += 1 + Math.floor(Math.random() * 2); loot.push('diamond'); }
    if (mob.kind === 'boss') {
      S.diamonds += 15; loot.push('diamond');
      this.emit('notice', { kind: 'kill', name: mob.name, player: G.playerName(), color: this.region.glow });
      const first = !S.bossKilled[this.region.id];
      S.bossKilled[this.region.id] = true; S.stats.bosses++;
      const it = G.makeItem(S.hero, { minRarity: 3, ilvl: mob.lvl });

      const charms = CHARMS.filter((c) => c.region === this.region.id);
      if (first || Math.random() < 0.25) { const c = charms[Math.floor(Math.random() * charms.length)]; G.addCharm(c.id); this.emit('charm', c); }
    } else if (Math.random() < (mob.kind === 'elite' ? 0.05 : 0.004)) {
      const charms = CHARMS.filter((c) => c.region === this.region.id);
      const c = charms[Math.floor(Math.random() * charms.length)]; G.addCharm(c.id); this.emit('charm', c);
    }
    const xs = exp < 10 ? exp.toFixed(1) : Math.round(exp).toLocaleString('en-US');
    this.log(this.tr ? `${L2(mob.name)} öldürüldü · +${xs} EXP` : `${L2(mob.name)} slain · +${xs} EXP`, '#b9f27a');
    this.log(`+${gold.toLocaleString('en-US')} ${this.tr ? 'Altın' : 'Gold'}`, '#ffd23f');
    this.vfx.burst(mob.pos.clone().setY(1), mob.glow ? mob.glow.getStyle() : this.region.glow, mob.kind === 'boss' || mob.kind === 'unique' ? 30 : 10, 0.5, 4, 3);
    if (loot.includes('iron')) this.log(`+${5 + mob.lvl} ${this.tr ? 'Demir' : 'Iron'}`, '#c9c9d6');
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
    this.log(this.tr ? `★ Seviye atladın! Seviye ${G.st().level}` : `★ Level up! Level ${G.st().level}`, '#ffcf5a');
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
    let dmg = mob.atk * mult * G.levelGap(mob.lvl).taken * (0.85 + Math.random() * 0.3) * (1 - red);
    const pet = G.activePet();
    if (pet && pet.def.perk === 'guard') dmg *= 0.88;
    if (h.def.kit === 'garrick' && Math.random() < 0.12) { dmg *= 0.3; this.number(h, 0, '#9fe3ff', false, 'BLOCK'); }
    dmg = Math.max(1, Math.round(dmg));
    if (h.shield > 0) { const a = Math.min(h.shield, dmg); h.shield -= a; dmg -= a; if (a) this.number(h, a, '#7fd8ff'); }
    if (dmg <= 0) return;
    h.hp -= dmg; h.lastHit = this.t;
    this.number(h, dmg, '#ff5a5a');
    if (!h.target && !h.moveTo && !h.auto) this.setTarget(mob); // fight back
    else if (h.auto && (!h.target || h.target.state === 'dead' || h.target.pos.distanceTo(h.pos) > 9)) { h.moveTo = null; this.setTarget(mob); }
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
    const anim = h.def.melee ? (sk.kind === 'nova' || sk.kind === 'meteor' ? 'Spellcast_Raise' : h.is2H ? '2H_Melee_Attack_Spin' : '1H_Melee_Attack_Jump_Chop') : sk.kind === 'buff' || sk.kind === 'heal' || sk.kind === 'shield' ? 'Spellcast_Raise' : h.def.kit === 'lyra' ? (h.is2H ? '2H_Ranged_Shoot' : '1H_Ranged_Shoot') : 'Spellcast_Long';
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
    if (h.auto && !this.joy && h.target && h.target.state !== 'dead' && (h.retT || 0) < this.t) {
      // a closer monster just showed up: switch to it right away
      h.retT = this.t + 0.4;
      const dCur = h.target.pos.distanceTo(h.pos);
      if (dCur > 9) { const m = this.autoPick(); if (m && m !== h.target && m.pos.distanceTo(h.pos) + 5 < dCur) this.setTarget(m); }
    }
    if (h.auto && !this.joy && !this.grab && (!h.target || h.target.state === 'dead') && this.drops.length) {
      let near = null, nd = 144;
      for (const d of this.drops) { const dd = (d.pos.x - h.pos.x) ** 2 + (d.pos.z - h.pos.z) ** 2; if (dd < nd) { nd = dd; near = d; } }
      if (near) { h.moveTo = near.pos.clone(); h.roamTo = null; }
    }
    if (h.auto && !this.joy && (!h.target || h.target.state === 'dead') && !(h.moveTo && !this.grab && this.drops.some((d) => d.pos.distanceTo(h.moveTo) < 0.1))) {
      const m = this.autoPick();
      if (m) { h.moveTo = null; h.roamTo = null; this.setTarget(m); }
      else if (h.anchor) {
        // nothing in sight: roam around the hunting circle until something shows up
        if (!h.roamTo || Math.hypot(h.roamTo.x - h.pos.x, h.roamTo.z - h.pos.z) < 1 || (h.roamT || 0) < this.t) {
          const r = Math.max(6, S.autoRange * (0.35 + Math.random() * 0.55)), a = Math.random() * Math.PI * 2;
          h.roamTo = new THREE.Vector3(THREE.MathUtils.clamp(h.anchor.x + Math.cos(a) * r, -HALF + 4, HALF - 4), 0, THREE.MathUtils.clamp(h.anchor.z + Math.sin(a) * r, -HALF + 4, HALF - 4));
          h.roamT = this.t + 12;
        }
        h.moveTo = h.roamTo.clone();
      }
    }
    // auto skills
    if (G.H().auto && h.target && h.target.state !== 'dead' && h.target.pos.distanceTo(h.pos) < 13) {
      for (const id of G.H().bar) { const sk = G.heroSkills().find((x) => x.id === id); if (sk && this.castSkill(sk)) break; }
    }
    let moving = false;
    const speed = 5.4;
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
        const [wx, wz] = this.navStep(h, t.pos.x, t.pos.z);
        const a = Math.atan2(wx - h.pos.x, wz - h.pos.z), st = Math.min(speed * dt, Math.max(0.05, Math.hypot(wx - h.pos.x, wz - h.pos.z)));
        h.yaw = a; h.pos.x += Math.sin(a) * st; h.pos.z += Math.cos(a) * st; moving = true;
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
            else this.vfx.projectile(h.pos.clone().add(new THREE.Vector3(Math.sin(h.yaw) * 0.6, 1.3, Math.cos(h.yaw) * 0.6)), () => t.pos.clone().setY(1.1), h.def.kit === 'lyra' ? c2 : c1, h.def.kit === 'lyra' ? 0.5 : 0.8, 30, () => this.damage(t, 1));
          });
        }
      }
    } else if (h.moveTo) {
      const d = Math.hypot(h.moveTo.x - h.pos.x, h.moveTo.z - h.pos.z);
      // a spot right next to (or inside) an obstacle can't be reached exactly: close enough is fine
      const near = this.nav && this.nav.blockedAt(h.moveTo.x, h.moveTo.z) ? 1.3 : 0.35;
      if (d > near && !(h.stuckN >= 2 && d < 2.5)) {
        const [wx, wz] = this.navStep(h, h.moveTo.x, h.moveTo.z);
        const a = Math.atan2(wx - h.pos.x, wz - h.pos.z);
        h.yaw = a; const st = Math.min(Math.max(0.05, Math.hypot(wx - h.pos.x, wz - h.pos.z)), speed * dt); h.pos.x += Math.sin(a) * st; h.pos.z += Math.cos(a) * st; moving = true;
      } else {
        h.moveTo = null;
        if (h.chest) { this.openChest(h.chest); h.chest = null; }
      }
    }
    this.collide(h.pos, h.radius);
    this.stuckCheck(h, moving && !this.joy && !h.dash);
    // walk-in chest opening
    for (const c of this.chests) if (c.obj.visible && Math.hypot(c.x - h.pos.x, c.z - h.pos.z) < 1.8) this.openChest(c);
    // animation state
    const busy = h.actor.cur && h.actor.cur.loop === THREE.LoopOnce && h.actor.cur.isRunning();
    if (moving) { if (!busy || h.actor.curName.startsWith('Hit')) h.actor.play(h.def.run, { speed: 2.3 }); }
    else if (!busy) h.actor.play(h.target ? (h.is2H && h.def.melee ? '2H_Melee_Idle' : h.def.idle) : h.def.idle);
    h.obj.position.copy(h.pos);
    h.obj.rotation.y += angDiff(h.obj.rotation.y, h.yaw) * Math.min(1, dt * 14);
    h.actor.update(dt);
    if (h.adorn.userData.aura) h.adorn.userData.aura.rotation.z += dt * 0.8;
    if (h.adorn.userData.wings) flapWings(h.adorn.userData.wings, this.t);
    if (h.obj.userData.classAnim) h.obj.userData.classAnim(this.t);
    const ud = h.adorn.userData;
    if (ud.motes) {
      const k = ud.auraKind;
      for (const sp of ud.motes) {
        const u = sp.userData; const tt = this.t * u.sp + u.ph;
        if (k === 'flame' || k === 'ember' || k === 'bubble' || k === 'spark') { const y = ((this.t * u.sp * (k === 'bubble' ? 0.5 : 0.9) + u.y) % 2.4); sp.position.set(Math.cos(tt) * u.r * (1 - y * 0.15), y, Math.sin(tt) * u.r); sp.material.opacity = Math.sin((y / 2.4) * Math.PI); sp.scale.setScalar(k === 'spark' ? 0.18 + Math.random() * 0.12 : 0.28); }
        else if (k === 'petal' || k === 'leaf') { const y = 2.4 - ((this.t * u.sp * 0.5 + u.y) % 2.4); sp.position.set(Math.cos(tt * 0.7) * (u.r + 0.2), y, Math.sin(tt * 0.7) * (u.r + 0.2)); sp.material.opacity = Math.min(1, y); sp.scale.setScalar(0.22); }
        else if (k === 'void') { const r = u.r * (1.2 - ((this.t * 0.6 + u.ph) % 1)); sp.position.set(Math.cos(-tt * 1.5) * r, 0.3 + u.y * 0.6, Math.sin(-tt * 1.5) * r); sp.material.opacity = 0.8; sp.scale.setScalar(0.3); }
        else { sp.position.set(Math.cos(tt) * u.r, 0.4 + u.y * 0.8 + Math.sin(tt * 2) * 0.15, Math.sin(tt) * u.r); sp.material.opacity = 0.5 + 0.5 * Math.sin(this.t * 4 + u.ph * 3); sp.scale.setScalar(0.22); }
        if (k === 'prism') sp.material.color.setHSL((this.t * 0.2 + u.ph / 6.28) % 1, 0.9, 0.65);
      }
    }
    if (ud.rainbow) for (const m of ud.rainbow) { m.material.emissive.setHSL((this.t * 0.12) % 1, 0.9, 0.5); m.material.emissiveIntensity = 0.22; }
    if (ud.wglow) ud.wglow.material.opacity = 0.75 + Math.sin(this.t * 5) * 0.25;
  }
  openChest(c) {
    const S = G.st();
    c.obj.visible = false;
    S.chests[c.key] = Date.now() + 15 * 60 * 1000;
    const gold = Math.round((30 + c.lvl * 18) * (c.gold ? 3 : 1));
    const ore = 2 + Math.floor(Math.random() * 5) + (c.gold ? 6 : 0);
    S.gold += gold; S.ore += ore;
    let dia = 0; if (Math.random() < (c.gold ? 0.6 : 0.15)) { dia = 1 + Math.floor(Math.random() * 3); S.diamonds += dia; }
    S.stats.chests++; G.dailyAdd('chests');
    const p = new THREE.Vector3(c.x, 1, c.z);
    this.vfx.burst(p, '#ffd23f', 24, 0.6, 5, 6); this.vfx.pillar(new THREE.Vector3(c.x, 0, c.z), '#ffd23f', 4, 0.7, 0.7);
    this.log(`${this.tr ? 'Sandık' : 'Chest'}: +${gold.toLocaleString('en-US')} ${this.tr ? 'Altın' : 'Gold'} · +${ore} ${this.tr ? 'Cevher' : 'Ore'}${dia ? ` · +${dia} 💎` : ''}`, '#ffd23f');
    sfx('chest');
    this.emit('chest', { gold, ore, dia });
    G.save();
  }
  // what the camera actually sees: mobs off screen are hidden and animate at a lower rate
  inView(p, r) { this._sph ||= new THREE.Sphere(); this._sph.center.set(p.x, 1, p.z); this._sph.radius = r; return this._frus.intersectsSphere(this._sph); }
  animStep(m, dt, onScreen, dist) {
    const every = !onScreen ? 6 : dist > 22 ? 2 : 1;
    m.animAcc = (m.animAcc || 0) + dt;
    if (((this.frameNo + (m.animSlot ??= Math.floor(Math.random() * 6))) % every) !== 0) return 0;
    const d = m.animAcc; m.animAcc = 0; return Math.min(d, 0.25);
  }
  updateMobs(dt) {
    const h = this.hero;
    this.frameNo = (this.frameNo || 0) + 1;
    this._frus ||= new THREE.Frustum(); this._pm ||= new THREE.Matrix4();
    this.camera.updateMatrixWorld(); this._pm.multiplyMatrices(this.camera.projectionMatrix, this.camera.matrixWorldInverse); this._frus.setFromProjectionMatrix(this._pm);
    for (const m of this.mobs) {
      const dHero = h ? Math.hypot(m.pos.x - h.pos.x, m.pos.z - h.pos.z) : 999;
      const near = dHero < 48;
      m.onScreen = (near || m.kind === 'boss') && this.inView(m.pos, (m.height || 2) + 1.5);
      m.obj.visible = m.onScreen;
      if (m.fx) m.fx.visible = m.onScreen;
      if (m.kind === 'unique' && m.state === 'dead' && m.deadT > 6) { this.scene.remove(m.obj); if (m.fx) this.scene.remove(m.fx); if (m.beast) { m.beast.a.dispose(); m.beast = null; } m.removed = true; continue; }
      if (m.kind === 'unique' && m.state !== 'dead' && !m.aggro) {
        // uniques wander the whole region
        if (!m.wanderTo || m.pos.distanceTo(m.wanderTo) < 1) { const a = Math.random() * Math.PI * 2, r = 12 + Math.random() * 30; m.wanderTo = new THREE.Vector3(THREE.MathUtils.clamp(m.pos.x + Math.cos(a) * r, -HALF + 12, HALF - 12), 0, THREE.MathUtils.clamp(m.pos.z + Math.sin(a) * r, -HALF + 12, HALF - 12)); }
        if (!near) { const a = Math.atan2(m.wanderTo.x - m.pos.x, m.wanderTo.z - m.pos.z); m.pos.x += Math.sin(a) * 2 * dt; m.pos.z += Math.cos(a) * 2 * dt; m.home.copy(m.pos); if (m.isBeast) { m.prev.copy(m.pos); if (m.fx) m.fx.position.set(m.pos.x, 0, m.pos.z); } else m.obj.position.set(m.pos.x, 0, m.pos.z); continue; }
      }
      if (m.state === 'dead') {
        m.deadT += dt;
        if (m.deadT > 2.2) { m.obj.position.y = -(m.deadT - 2.2) * 0.8; }
        if (m.deadT > m.respawnT) {
          m.state = 'idle'; m.hp = m.maxHp; m.pos.copy(m.home); if (m.isBeast) { m.obj.position.set(0, 0, 0); m.prev.copy(m.pos); } else m.obj.position.copy(m.pos); m.aggro = false;
          m.actor.play('Spawn_Ground', { once: true, fade: 0 }); m.obj.visible = near;
          this.vfx.ring(m.pos, this.region.glow, 2, 0.6);
        }
        if (near) { const ad = this.animStep(m, dt, m.onScreen, dHero); if (ad) { m.actor.update(ad); if (m.beast) m.beast.a.update(ad); } }
        continue;
      }
      if (!near && !m.aggro) continue;
      const busy = m.actor.cur && m.actor.cur.loop === THREE.LoopOnce && m.actor.cur.isRunning();
      // aggro
      const aggroR = m.kind === 'boss' ? 11 : m.kind === 'unique' ? 9 : 7;
      if (h && !h.dead && dHero < aggroR) m.aggro = true;
      if (h && h.dead) m.aggro = false;
      const leash = m.pos.distanceTo(m.home) > (m.kind === 'boss' ? 16 : m.kind === 'unique' ? 30 : 22);
      if (leash) { m.aggro = false; m.state = 'return'; }
      let moving = false;
      const spd = m.kind === 'boss' || m.kind === 'unique' ? 3.8 : 4.2;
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
        if (m.kind === 'unique') { m.home.copy(m.pos); m.wanderT = 1; }
        else if (m.wanderT <= 0) { m.wanderT = 3 + Math.random() * 5; m.wanderTo = Math.random() < 0.6 ? m.home.clone().add(new THREE.Vector3((Math.random() - 0.5) * 6, 0, (Math.random() - 0.5) * 6)) : null; }
        if (m.wanderTo) {
          const d = m.pos.distanceTo(m.wanderTo);
          if (d > 0.3) { const a = Math.atan2(m.wanderTo.x - m.pos.x, m.wanderTo.z - m.pos.z); m.yaw = a; const ws = m.kind === 'unique' ? 2 : 1.4; m.pos.x += Math.sin(a) * ws * dt; m.pos.z += Math.cos(a) * ws * dt; moving = 'walk'; } else m.wanderTo = null;
        }
      }
      this.collide(m.pos, m.radius * 0.8);
      if (!busy) m.actor.play(moving === 'walk' ? 'Walking_A' : moving ? 'Running_A' : m.aggro ? (m.model === 'Skeleton_Mage' || m.model === 'Skeleton_Rogue' ? 'Idle' : 'Idle_Combat') : 'Idle', { speed: moving === true ? spd / 2.3 : moving === 'walk' ? (m.kind === 'unique' ? 1.9 : 1.35) : 1 });
      if (m.isBeast) {
        m.obj.position.set(0, 0, 0);
        if (m.fx) m.fx.position.set(m.pos.x, 0, m.pos.z);
        const ad = this.animStep(m, dt, m.onScreen, dHero);
        if (m.beast && ad) { const S = m.beast.scale; tmp.subVectors(m.pos, m.prev).divideScalar(Math.max(1e-3, ad) * S); m.beast.a.follow(tmp2.copy(m.pos).divideScalar(S), tmp, { heading: m.yaw }); m.beast.a.update(ad); }
        if (ad) m.prev.copy(m.pos);
      } else {
        m.obj.position.x = m.pos.x; m.obj.position.z = m.pos.z; m.obj.position.y = 0;
        m.obj.rotation.y += angDiff(m.obj.rotation.y, m.yaw) * Math.min(1, dt * 10);
      }
      if (m.flash > 0) { m.flash -= dt; for (const mm of m.obj.userData.meshes) { if (!mm.material.emissive) continue; mm.material.emissive.setRGB(1, 1, 1); mm.material.emissiveIntensity = m.flash > 0 ? 0.6 : (m.kind === 'unique' ? 0.3 : m.kind === 'boss' ? 0.22 : m.kind === 'elite' ? 0.14 : 0); if (m.flash <= 0 && m.kind !== 'normal') mm.material.emissive.copy(m.glow); } }
      if (m.ring) m.ring.rotation.z += dt;
      if (m.aura) m.aura.material.opacity = 0.4 + Math.sin(this.t * 3) * 0.15;
      if (!m.isBeast) { const ad = this.animStep(m, dt, m.onScreen, dHero); if (ad) m.actor.update(ad); } else m.actor.update(dt);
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
  petHit(p, t) {
    const h = this.hero; if (!h || !t || t.state === 'dead') return;
    p.count++;
    const ap = p.ap;
    let mult = G.petAtk(ap) / Math.max(1, h.stats.atk);
    const color = ap.def.emissive;
    if (ap.def.perk === 'burn') mult *= 2;
    if (ap.def.perk === 'nova' && p.count % 5 === 0) { mult *= 4; this.vfx.ring(t.pos, '#ffd23f', 3, 0.5); }
    this.damage(t, mult, { color, silent: true });
    this.vfx.slash(t.pos, p.yaw, color, 1.6);
    this.vfx.burst(t.pos.clone().setY(0.7), color, 12, 0.35, 3.5, 2);
    sfx('hit');
  }
  updatePet(dt) {
    const p = this.pet, h = this.hero;
    if (!p || !h) return;
    p.assistT -= dt;
    const t = h.target && h.target.state !== 'dead' ? h.target : null;
    if (t && t.pos.distanceTo(h.pos) < 16) {
      // stand beside the target on our own side, face it and attack with the animal's real attack action
      const side = Math.atan2(p.pos.x - t.pos.x, p.pos.z - t.pos.z);
      const R = (t.radius || 0.6) + 0.8 * p.b.scale;
      const spot = new THREE.Vector3(t.pos.x + Math.sin(side) * R, 0, t.pos.z + Math.cos(side) * R);
      const face = Math.atan2(t.pos.x - p.pos.x, t.pos.z - p.pos.z);
      const close = p.pos.distanceTo(t.pos) < R + 0.5;
      this.steerBeast(p, dt, close ? p.pos : spot, 7.5, face);
      if (close && p.assistT <= 0) {
        p.assistT = 1.6; p.pending = t;
        p.b.a.play('attack', { target: tmp2.copy(t.pos).divideScalar(p.b.scale).setY(0.5) }).catch(() => {});
        this.later(0.7, () => { if (p.pending === t) { p.pending = null; this.petHit(p, t); } }); // fallback if no hit event
      }
    } else {
      this.steerBeast(p, dt, tmp2.set(h.pos.x + Math.sin(h.yaw + 2.4) * 2.2, 0, h.pos.z + Math.cos(h.yaw + 2.4) * 2.2), 7);
    }
  }
  updateCamera(dt) {
    const h = this.hero;
    if (!h) return;
    const c = this.camCtl;
    let dist = c.dist, pitch = c.pitch;
    const yaw = c.yaw;
    if (this.cinematic) {
      this.cinematic.t += dt;
      const k = Math.sin(Math.min(1, this.cinematic.t / this.cinematic.dur) * Math.PI);
      dist = THREE.MathUtils.lerp(c.dist, 6, k); pitch = THREE.MathUtils.lerp(c.pitch, 0.4, k);
      if (this.cinematic.t > this.cinematic.dur) this.cinematic = null;
    }
    const fx = -Math.sin(yaw), fz = -Math.cos(yaw); // ground direction the camera looks along
    const target = new THREE.Vector3(h.pos.x + fx * dist * 0.08, 1.6, h.pos.z + fz * dist * 0.08);
    // pull the camera in front of trees/houses that would hide the hero
    if (!this.cinematic && this.colliders) {
      const chx = -fx * Math.cos(pitch), chz = -fz * Math.cos(pitch);
      let block = dist;
      for (const c of this.colliders) {
        if (c.r < 0.9 || c.flat) continue;
        const ox = c.x - h.pos.x, oz = c.z - h.pos.z;
        const t = ox * chx + oz * chz; // distance along the ground direction
        if (t < 1.2 || t > block + c.r) continue;
        const px = ox - chx * t, pz = oz - chz * t;
        if (px * px + pz * pz > (c.r + 0.4) ** 2) continue;
        const along = t / Math.max(0.2, Math.cos(pitch));
        if (1 + Math.sin(pitch) * along < 7) block = Math.min(block, Math.max(7, along - c.r - 0.6));
      }
      this.camBlock = THREE.MathUtils.lerp(this.camBlock ?? dist, block, Math.min(1, dt * (block < (this.camBlock ?? dist) ? 10 : 2.5)));
      dist = Math.min(dist, this.camBlock);
    }
    const ch = Math.cos(pitch) * dist;
    const pos = new THREE.Vector3(h.pos.x - fx * ch, Math.sin(pitch) * dist + 1, h.pos.z - fz * ch);
    if (c.touched) { c.touched = false; this.camPos.lerp(pos, 0.6); }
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
      const show = m === h?.target || m.hp < m.maxHp || m.kind !== 'normal' || (h && m.pos.distanceTo(h.pos) < 14);
      if (!show) continue;
      tmp2.set(m.pos.x, m.height + 0.35, m.pos.z);
      const p = this.project(tmp2);
      if (p.z > 1 || p.x < -50 || p.x > W + 50 || p.y < -20 || p.y > Hh + 20) continue;
      const w = m.kind === 'boss' || m.kind === 'unique' ? 86 : m.kind === 'elite' ? 62 : 48;
      const x = Math.round(p.x), y = Math.round(p.y);
      bar(x, y, w, m.hp / m.maxHp, m === h?.target ? '#ff3b3b' : '#e0453a');
      g.font = `${m.kind === 'normal' ? 600 : 800} ${m.kind === 'boss' || m.kind === 'unique' ? 12 : 10}px -apple-system, system-ui, sans-serif`;
      g.textAlign = 'center';
      const gd = m.lvl - G.st().level; const lvlCol = gd >= 5 ? '#ff4a4a' : gd >= 2 ? '#ffa24a' : gd <= -6 ? '#9aa3b8' : '#ffffff';
      const label = `${m.kind === 'unique' ? '☠ ' : ''}Lv${m.lvl} ${m.name[lang] || m.name.en}`;
      g.lineWidth = 3; g.strokeStyle = 'rgba(0,0,0,0.75)';
      g.strokeText(label, x, y - 4); g.fillStyle = m.kind === 'unique' ? '#ff8ae0' : m.kind === 'boss' ? '#ffcf5a' : m.kind === 'elite' ? (gd >= 5 ? '#ff7a5a' : '#ffd98a') : lvlCol; g.fillText(label, x, y - 4);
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
    // loot names on the ground (Silkroad style)
    g.font = '700 10px -apple-system, system-ui, sans-serif'; g.textAlign = 'center'; g.lineWidth = 3;
    for (const d of this.drops) {
      if (h && Math.hypot(d.pos.x - h.pos.x, d.pos.z - h.pos.z) > 26) continue;
      tmp2.set(d.pos.x, 1.25, d.pos.z);
      const p = this.project(tmp2);
      if (p.z > 1 || p.x < -40 || p.x > W + 40 || p.y < -10 || p.y > Hh + 10) continue;
      const label = G.itemName(d.it);
      g.strokeStyle = 'rgba(0,0,0,0.8)'; g.strokeText(label, p.x, p.y); g.fillStyle = d.col; g.fillText(label, p.x, p.y);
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
    if (this.mobs.some((m) => m.removed)) this.mobs = this.mobs.filter((m) => !m.removed);
    if (this.uniques) for (const u of this.uniques) if (!u.mob && this.t >= u.at) this.spawnUnique(u);
    this.updatePet(dt);
    this.updateDrops(dt);
    this.updateCamera(dt);
    this.runQueue();
    this.timeU.value = this.t;
    PAT_TIME.value = performance.now() / 1000;
    this.sky.material.uniforms.uTime.value = this.t;
    if (this.fires) for (const f of this.fires) f.userData.tick();
    this.vfx.update(dt);
    // chests reappear
    if (Math.floor(this.t) !== Math.floor(this.t - dt)) for (const c of this.chests) if (!c.obj.visible && !(G.st().chests[c.key] > Date.now())) c.obj.visible = true;
    this.drawOverlay(dt);
  }
  render() { this.r.toneMappingExposure = this.exposure || 1; if (this.composer) this.composer.render(); else this.r.render(this.scene, this.camera); }
}
function PETS_STAGE_IDX(lvl) { return lvl >= 75 ? 3 : lvl >= 50 ? 2 : lvl >= 25 ? 1 : 0; }
void PETS;

// ---- cosmetic wing textures (drawn once per wing type)
const wingCache = {};
export function wingTexture(w) {
  if (wingCache[w.id]) return wingCache[w.id];
  const c = document.createElement('canvas'); c.width = 256; c.height = 384; const g = c.getContext('2d');
  const gr = g.createLinearGradient(0, 380, 250, 0); gr.addColorStop(0, w.c1); gr.addColorStop(1, w.c2);
  g.fillStyle = gr; g.strokeStyle = 'rgba(255,255,255,0.55)'; g.lineWidth = 3;
  if (w.style === 'feather') {
    for (let i = 8; i >= 0; i--) {
      const a = 0.05 + i * 0.15, L = 350 - i * 21;
      g.save(); g.translate(20, 368); g.rotate(a); g.globalAlpha = 0.97;
      g.beginPath(); g.moveTo(0, 0); g.quadraticCurveTo(40, -L * 0.55, 8, -L); g.quadraticCurveTo(-26, -L * 0.5, 0, 0); g.fill(); g.stroke();
      g.strokeStyle = 'rgba(255,255,255,0.35)'; g.beginPath(); g.moveTo(0, -10); g.lineTo(6, -L * 0.92); g.stroke();
      g.restore();
    }
  } else if (w.style === 'bat') {
    g.beginPath(); g.moveTo(14, 372); g.lineTo(246, 10); g.quadraticCurveTo(215, 120, 236, 160); g.quadraticCurveTo(170, 170, 190, 240); g.quadraticCurveTo(120, 230, 130, 300); g.quadraticCurveTo(60, 290, 14, 372); g.fill();
    g.strokeStyle = w.c2; g.lineWidth = 6; for (const [x, y] of [[246, 10], [236, 160], [190, 240], [130, 300]]) { g.beginPath(); g.moveTo(14, 372); g.lineTo(x, y); g.stroke(); }
  } else if (w.style === 'fairy') {
    g.globalAlpha = 0.85; g.beginPath(); g.ellipse(130, 120, 110, 95, -0.5, 0, Math.PI * 2); g.fill(); g.stroke();
    g.beginPath(); g.ellipse(95, 280, 70, 85, 0.4, 0, Math.PI * 2); g.fill(); g.stroke();
    g.globalAlpha = 0.9; g.fillStyle = '#ffffff'; for (const [x, y, r] of [[150, 100, 16], [110, 150, 10], [90, 280, 12], [185, 140, 8]]) { g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill(); }
  } else {
    for (let i = 0; i < 6; i++) { g.globalAlpha = 0.9; const a = -0.15 + i * 0.27; const L = 330 - i * 34; g.beginPath(); g.moveTo(18, 366); g.lineTo(18 + Math.cos(-Math.PI / 2 + a) * L * 0.3 + L * Math.sin(a) * 0.9, 366 - L * Math.cos(a) * 0.95); g.lineTo(18 + L * Math.sin(a + 0.12) * 0.75, 366 - L * Math.cos(a + 0.12) * 0.7); g.closePath(); g.fill(); g.stroke(); }
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  return (wingCache[w.id] = t);
}
