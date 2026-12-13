// Premium costume looks (shared by the world hero and the shop showcase) + the 3D showcase stage.
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { buildCharacter, CLIPS, addRim } from './assets.js';
import { HEROES, SKINS, WINGS, SPECIALS, heroLook } from './data.js';
import { TEX, initTex } from './vfx.js';
import { addClassGear } from './classgear.js';
import { wingTexture } from './world.js';

export const PAT_TIME = { value: 0 };
// material finish per costume
const FINISH = {
  golden: { metalness: 0.9, roughness: 0.26, pat: 'shine' },
  crystal: { metalness: 0.25, roughness: 0.1, pat: 'facet' },
  obsidian: { metalness: 0.45, roughness: 0.35, pat: 'lava' },
  dragonscale: { metalness: 0.55, roughness: 0.3, pat: 'lava' },
  phoenix: { metalness: 0.3, roughness: 0.4, pat: 'lava' },
  celestial: { metalness: 0.5, roughness: 0.25, pat: 'stars' },
  crescent: { metalness: 0.4, roughness: 0.3, pat: 'stars' },
  voidwalker: { metalness: 0.35, roughness: 0.3, pat: 'stars' },
  shadow: { metalness: 0.3, roughness: 0.45, pat: 'stars' },
  prism: { metalness: 0.7, roughness: 0.2, pat: 'facet' },
  storm: { metalness: 0.6, roughness: 0.25, pat: 'facet' },
  bloodmoon: { metalness: 0.5, roughness: 0.3, pat: 'shine' },
  emerald: { metalness: 0.5, roughness: 0.3, pat: 'shine' },
  ocean: { metalness: 0.45, roughness: 0.2, pat: 'facet' },
  sakura: { metalness: 0.2, roughness: 0.4, pat: 'stars' },
};
const GLSL = {
  shine: 'float sb = pow(max(0.0, sin(vPat.y * 2.4 - uPatT * 2.6 + vPat.x * 0.9)), 36.0); totalEmissiveRadiance += vec3(1.0, 0.94, 0.75) * sb * 1.8;',
  lava: 'vec3 lq = vPat * 6.5; float ln = abs(sin(lq.x + sin(lq.y * 1.3 + uPatT * 0.5)) * sin(lq.y * 1.1 + sin(lq.z * 1.7)) * sin(lq.z + sin(lq.x * 1.2))); float lc = 1.0 - smoothstep(0.0, 0.075, ln); totalEmissiveRadiance += uPatC * lc * (1.7 + 0.7 * sin(uPatT * 3.0));',
  stars: 'vec3 sc = floor(vPat * 24.0); float sr = fract(sin(dot(sc, vec3(12.9898, 78.233, 45.164))) * 43758.5453); float tw = step(0.962, sr) * (0.55 + 0.45 * sin(uPatT * 4.0 + sr * 50.0)); totalEmissiveRadiance += mix(vec3(1.0), uPatC, 0.45) * tw * 2.6;',
  facet: 'float fb = pow(0.5 + 0.5 * sin(vPat.y * 13.0 + vPat.x * 7.0 - uPatT * 3.2), 10.0); totalEmissiveRadiance += uPatC * fb * 1.2;',
};
function applyPattern(mat, pat, color) {
  mat.userData.pat = pat;
  mat.userData.patC = { value: new THREE.Color(color) };
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uPatT = PAT_TIME; sh.uniforms.uPatC = mat.userData.patC;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vPat;').replace('#include <skinning_vertex>', '#include <skinning_vertex>\nvPat = transformed;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vPat; uniform float uPatT; uniform vec3 uPatC;')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n{ ' + GLSL[pat] + ' }');
  };
}
// tint, glow, metal finish, animated pattern and rim light for a built hero
export function dressCharacter(obj, skin) {
  const f = skin && FINISH[skin.id];
  for (const m of obj.userData.meshes) {
    const mat = m.material;
    if (mat.userData.face || !mat.isMeshStandardMaterial) continue;
    if (skin && skin.tint) mat.color.set(skin.tint);
    if (skin && skin.glow) { mat.emissive = new THREE.Color(skin.glow); mat.emissiveIntensity = f ? 0.06 : 0.12; }
    if (f) { mat.metalness = f.metalness; mat.roughness = f.roughness; applyPattern(mat, f.pat, skin.glow || '#ffffff'); }
    if (!f) mat.userData.sheen = true; // steel parts of the outfit catch the light
    addRim(mat, skin && skin.glow ? skin.glow : '#fff1d0', skin && skin.glow ? 0.6 : 0.32);
    mat.needsUpdate = true;
  }
}
// Wings sit low on the upper back and sweep backwards, so they never cut through hats or hoods.
// `hat` (Mage kit) pushes them further back and lower: the brim of the wizard hat is wide.
export const WING_POSE = { y: 0.02, z: -0.5, tilt: -0.62, yaw: 0.92, roll: -0.08, s: 0.78, hatY: -0.12, hatZ: -0.62, hatS: 0.7 };
export function wingMeshes(chest, wingDef, list = [], hat = false) {
  const tex = wingTexture(wingDef), P = WING_POSE;
  for (const sx of [-1, 1]) {
    const big = wingDef.style === 'fairy' ? [1.6, 2.3] : [1.9, 3.1];
    const geo = new THREE.PlaneGeometry(big[0], big[1]); geo.translate(big[0] / 2, big[1] * 0.4, 0);
    const wing = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: wingDef.style === 'shard' || wingDef.id === 'phoenix' ? THREE.AdditiveBlending : THREE.NormalBlending }));
    placeWing(wing, sx, hat);
    chest.add(wing); list.push(wing);
  }
  return list;
}
export function placeWing(wing, sx, hat) {
  const P = WING_POSE, k = hat ? P.hatS : P.s;
  wing.position.set(sx * 0.1, hat ? P.hatY : P.y, hat ? P.hatZ : P.z);
  wing.rotation.set(P.tilt, sx * P.yaw, sx * P.roll, 'YXZ');
  wing.scale.set(sx * k, k, k);
  wing.userData.yaw = P.yaw;
}
export const flapWings = (wings, t) => { for (const w of wings) w.rotation.y = Math.sign(w.scale.x) * ((w.userData.yaw ?? 0.62) + Math.sin(t * 3) * 0.12); };

// ------------------------------------------------------------------ 3D showcase for the shop
export class Showcase {
  constructor() {
    initTex();
    this.canvas = document.createElement('canvas');
    this.canvas.className = 'stage';
    const r = new THREE.WebGLRenderer({ canvas: this.canvas, antialias: true, alpha: true });
    r.outputColorSpace = THREE.SRGBColorSpace; r.toneMapping = THREE.ACESFilmicToneMapping; r.toneMappingExposure = 1.1;
    r.setPixelRatio(Math.min(1.75, window.devicePixelRatio || 1));
    this.r = r;
    const s = new THREE.Scene();
    const pm = new THREE.PMREMGenerator(r); s.environment = pm.fromScene(new RoomEnvironment(), 0.04).texture; pm.dispose();
    s.environmentIntensity = 0.8;
    s.add(new THREE.HemisphereLight('#fff4e0', '#3a2a4a', 1.2));
    const key = new THREE.DirectionalLight('#ffffff', 2.4); key.position.set(3, 5, 4); s.add(key);
    const rim = new THREE.DirectionalLight('#9fc4ff', 2.2); rim.position.set(-4, 3, -5); s.add(rim);
    const floor = new THREE.Mesh(new THREE.CircleGeometry(1.5, 48), new THREE.MeshBasicMaterial({ map: TEX.rune, color: '#ffcf5a', transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false }));
    floor.rotation.x = -Math.PI / 2; floor.position.y = 0.01; s.add(floor); this.floor = floor;
    const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: TEX.glow, color: '#ffb347', transparent: true, opacity: 0.35, blending: THREE.AdditiveBlending, depthWrite: false })); glow.scale.set(4, 1.2, 1); glow.position.y = 0.1; s.add(glow);
    this.scene = s;
    this.cam = new THREE.PerspectiveCamera(30, 1, 0.1, 50);
    this.cam.position.set(0, 1.45, 6.2); this.cam.lookAt(0, 1.05, 0);
    this.last = performance.now();
    this.spin = 0.4;
  }
  show(heroId, { skin, wing, special } = {}) {
    if (this.obj) { this.scene.remove(this.obj); }
    const d = HEROES[heroId];
    const variant = special ? special.variant : 0;
    const obj = buildCharacter(d.model, { ...heroLook(d), show: d.weapons[variant].main });
    dressCharacter(obj, skin && skin.id !== 'default' ? skin : null);
    obj.userData.classAnim = addClassGear(obj, d);
    const chest = obj.getObjectByName('chest'), hand = obj.getObjectByName('handslotr') || obj.getObjectByName('handr');
    this.motes = [];
    if (wing && wing.id !== 'none' && chest) this.wings = wingMeshes(chest, wing, [], d.model === 'Mage'); else this.wings = [];
    if (special && hand) { const gl = new THREE.Sprite(new THREE.SpriteMaterial({ map: TEX.glow, color: special.color, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false })); gl.scale.setScalar(1.6); gl.position.set(0, 0.55, 0); hand.add(gl); }
    if (skin && skin.aura) for (let i = 0; i < 16; i++) { const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: TEX.glow, color: skin.glow, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false })); sp.userData.ph = i * 0.39; sp.userData.r = 0.6 + (i % 3) * 0.2; obj.add(sp); this.motes.push(sp); }
    this.floor.material.color.set(skin && skin.glow ? skin.glow : special ? special.color : '#ffcf5a');
    const mixer = new THREE.AnimationMixer(obj);
    mixer.clipAction(CLIPS[special && special.variant >= 2 && d.melee ? '2H_Melee_Idle' : 'Idle']).play();
    this.mixer = mixer; this.obj = obj; this.skin = skin;
    obj.rotation.y = 0.5;
    this.scene.add(obj);
    this.start();
  }
  resize() {
    const w = this.canvas.clientWidth || 300, h = this.canvas.clientHeight || 220;
    if (this.w !== w || this.h !== h) { this.w = w; this.h = h; this.r.setSize(w, h, false); this.cam.aspect = w / h; this.cam.updateProjectionMatrix(); }
  }
  start() {
    if (this.raf) return;
    this.last = performance.now();
    const loop = () => {
      if (!this.canvas.isConnected) { this.raf = null; return; }
      this.raf = requestAnimationFrame(loop);
      const now = performance.now(); if (now - this.last < 30) return; // 30 fps is plenty for a turntable
      const dt = Math.min(0.05, (now - this.last) / 1000); this.last = now;
      const t = (PAT_TIME.value = performance.now() / 1000);
      this.resize();
      if (this.obj) {
        if (this.sway) { this.swayT = (this.swayT || 0) + dt; this.obj.rotation.y = 0.3 + Math.sin(this.swayT * 0.55) * 0.75; } else this.obj.rotation.y += dt * this.spin;
        this.mixer.update(dt);
        flapWings(this.wings, t);
        if (this.obj.userData.classAnim) this.obj.userData.classAnim(t);
        this.motes.forEach((sp) => { const a = t * 1.4 + sp.userData.ph; const y = (t * 0.5 + sp.userData.ph) % 2.4; sp.position.set(Math.cos(a) * sp.userData.r, y, Math.sin(a) * sp.userData.r); sp.material.opacity = Math.sin((y / 2.4) * Math.PI); sp.scale.setScalar(0.18); if (this.skin && this.skin.rainbow) sp.material.color.setHSL((t * 0.2 + sp.userData.ph) % 1, 0.9, 0.65); });
        if (this.skin && this.skin.rainbow) for (const m of this.obj.userData.meshes) if (m.material.emissive && !m.material.userData.face) { m.material.emissive.setHSL((t * 0.12) % 1, 0.9, 0.5); m.material.emissiveIntensity = 0.22; }
      }
      this.floor.rotation.z += dt * 0.5;
      this.r.render(this.scene, this.cam);
    };
    loop();
  }
}
