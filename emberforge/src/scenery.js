// Extra world dressing: wind-swept grass & flowers, ambient particles, campfires, ponds, clouds, sky dome.
import * as THREE from 'three';
import { TEX } from './vfx.js';

const canvas = (w, h = w) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d')]; };

// ------------------------------------------------------------------ grass card texture (alpha)
const grassTexCache = {};
function grassTexture(kind) {
  if (grassTexCache[kind]) return grassTexCache[kind];
  const [c, g] = canvas(128);
  g.clearRect(0, 0, 128, 128);
  const blades = kind === 'snow' ? 14 : kind === 'dead' ? 18 : 26;
  for (let i = 0; i < blades; i++) {
    const x = 10 + Math.random() * 108, h = 50 + Math.random() * 70, w = 3 + Math.random() * 4;
    const lean = (Math.random() - 0.5) * 30;
    const gr = g.createLinearGradient(0, 128, 0, 128 - h);
    gr.addColorStop(0, 'rgba(255,255,255,0.55)'); gr.addColorStop(1, 'rgba(255,255,255,1)');
    g.fillStyle = gr;
    g.beginPath(); g.moveTo(x - w, 128); g.quadraticCurveTo(x + lean * 0.4, 128 - h * 0.6, x + lean, 128 - h); g.quadraticCurveTo(x + lean * 0.4 + 1, 128 - h * 0.6, x + w, 128); g.closePath(); g.fill();
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  grassTexCache[kind] = t;
  return t;
}
function flowerTexture() {
  if (grassTexCache.flower) return grassTexCache.flower;
  const [c, g] = canvas(128);
  const cols = ['#ffd23f', '#ff6a8a', '#ffffff', '#b98cff', '#ff9a3d'];
  for (let i = 0; i < 6; i++) {
    const x = 16 + Math.random() * 96, y = 30 + Math.random() * 50;
    g.strokeStyle = '#3f7a2a'; g.lineWidth = 3; g.beginPath(); g.moveTo(x, 128); g.lineTo(x + (Math.random() - 0.5) * 10, y); g.stroke();
    g.fillStyle = cols[i % cols.length];
    for (let p = 0; p < 5; p++) { const a = (p / 5) * Math.PI * 2; g.beginPath(); g.ellipse(x + Math.cos(a) * 6, y + Math.sin(a) * 6, 5, 3.5, a, 0, Math.PI * 2); g.fill(); }
    g.fillStyle = '#ffe9a0'; g.beginPath(); g.arc(x, y, 3, 0, Math.PI * 2); g.fill();
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  grassTexCache.flower = t;
  return t;
}

// crossed-quad instanced foliage with wind sway
export function foliage({ count, area, avoid, kind, colors, time, flowers = 0, height = 0.9, R = Math.random }) {
  const group = new THREE.Group();
  const make = (tex, n, cols, h) => {
    const geo = new THREE.BufferGeometry();
    const P = [], UV = [], I = [];
    for (let q = 0; q < 2; q++) {
      const a = q * Math.PI / 2, cx = Math.cos(a) * 0.5, cz = Math.sin(a) * 0.5;
      const b = q * 4;
      P.push(-cx, 0, -cz, cx, 0, cz, cx, 1, cz, -cx, 1, -cz);
      UV.push(0, 0, 1, 0, 1, 1, 0, 1);
      I.push(b, b + 1, b + 2, b, b + 2, b + 3);
    }
    geo.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(UV, 2));
    geo.setAttribute('normal', new THREE.Float32BufferAttribute(new Array(P.length).fill(0).map((_, i) => (i % 3 === 1 ? 1 : 0)), 3));
    geo.setIndex(I);
    const mat = new THREE.MeshStandardMaterial({ map: tex, alphaTest: 0.45, side: THREE.DoubleSide, roughness: 1, metalness: 0 });
    mat.onBeforeCompile = (sh) => {
      sh.uniforms.uTime = time;
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nuniform float uTime;')
        .replace('#include <begin_vertex>', `#include <begin_vertex>
          vec4 wp = instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0);
          float sway = sin(uTime * 1.7 + wp.x * 0.35 + wp.z * 0.21) * 0.18 + sin(uTime * 3.1 + wp.x) * 0.05;
          transformed.x += sway * position.y; transformed.z += sway * 0.6 * position.y;`);
    };
    const im = new THREE.InstancedMesh(geo, mat, n);
    const m4 = new THREE.Matrix4(), q4 = new THREE.Quaternion(), s = new THREE.Vector3(), p = new THREE.Vector3(), col = new THREE.Color();
    let k = 0;
    for (let i = 0; i < n * 3 && k < n; i++) {
      const x = (R() * 2 - 1) * area, z = (R() * 2 - 1) * area;
      if (avoid(x, z)) continue;
      const sc = (0.6 + R() * 0.8) * h;
      q4.setFromAxisAngle(new THREE.Vector3(0, 1, 0), R() * Math.PI);
      s.set(sc * 1.2, sc, sc * 1.2); p.set(x, 0, z);
      m4.compose(p, q4, s); im.setMatrixAt(k, m4);
      col.set(cols[Math.floor(R() * cols.length)]).multiplyScalar(0.85 + R() * 0.3); im.setColorAt(k, col);
      k++;
    }
    im.count = k;
    im.receiveShadow = true;
    im.frustumCulled = false;
    group.add(im);
  };
  make(grassTexture(kind), count, colors, height);
  if (flowers) make(flowerTexture(), flowers, ['#ffffff'], 0.55);
  return group;
}

// ------------------------------------------------------------------ ambient particles that live around the camera
export class Ambient {
  constructor(scene, kind) {
    this.kind = kind;
    const N = { snow: 700, embers: 260, fireflies: 140, pollen: 160, dust: 220, wisps: 160 }[kind] || 0;
    this.N = N;
    if (!N) return;
    const pos = new Float32Array(N * 3), seed = new Float32Array(N);
    for (let i = 0; i < N; i++) { pos[i * 3] = (Math.random() - 0.5) * 70; pos[i * 3 + 1] = Math.random() * 18; pos[i * 3 + 2] = (Math.random() - 0.5) * 70; seed[i] = Math.random(); }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('seed', new THREE.BufferAttribute(seed, 1));
    const color = { snow: '#ffffff', embers: '#ff8a3a', fireflies: '#d8ff7a', pollen: '#fff2b0', dust: '#ffe2b0', wisps: '#c9a6ff' }[kind];
    const size = { snow: 0.22, embers: 0.18, fireflies: 0.3, pollen: 0.12, dust: 0.1, wisps: 0.5 }[kind];
    this.mat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: kind === 'snow' || kind === 'dust' ? THREE.NormalBlending : THREE.AdditiveBlending,
      uniforms: { uTime: { value: 0 }, uCenter: { value: new THREE.Vector3() }, uColor: { value: new THREE.Color(color) }, uSize: { value: size }, uMap: { value: TEX.glow }, uKind: { value: ['snow', 'embers', 'fireflies', 'pollen', 'dust', 'wisps'].indexOf(kind) } },
      vertexShader: `
        attribute float seed; uniform float uTime; uniform vec3 uCenter; uniform float uSize; uniform float uKind; varying float vA;
        void main(){
          vec3 p = position;
          float t = uTime;
          if (uKind < 0.5) { p.y = mod(p.y - t * (1.2 + seed), 18.0); p.x += sin(t * 0.7 + seed * 20.0) * 1.2; }
          else if (uKind < 1.5) { p.y = mod(p.y + t * (1.0 + seed * 1.5), 14.0); p.x += sin(t + seed * 30.0) * 0.8; }
          else if (uKind < 2.5) { p.y = 0.6 + mod(p.y, 3.0) + sin(t * 1.3 + seed * 40.0) * 0.6; p.x += sin(t * 0.5 + seed * 9.0) * 2.0; p.z += cos(t * 0.4 + seed * 7.0) * 2.0; }
          else { p.y = mod(p.y + t * 0.15 * (seed + 0.3), 10.0); p.x += sin(t * 0.3 + seed * 12.0) * 2.5; p.z += t * 0.6 * (seed - 0.5); }
          // wrap around the camera target so the field follows the player
          p.x = uCenter.x + mod(p.x - uCenter.x + 35.0, 70.0) - 35.0;
          p.z = uCenter.z + mod(p.z - uCenter.z + 35.0, 70.0) - 35.0;
          vA = uKind > 1.5 && uKind < 2.5 ? 0.4 + 0.6 * abs(sin(t * 2.0 + seed * 50.0)) : 1.0;
          vec4 mv = modelViewMatrix * vec4(p, 1.0);
          gl_PointSize = uSize * 520.0 / -mv.z;
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: `uniform sampler2D uMap; uniform vec3 uColor; varying float vA; void main(){ vec4 t = texture2D(uMap, gl_PointCoord); gl_FragColor = vec4(uColor, t.a * vA); }`,
    });
    this.points = new THREE.Points(g, this.mat);
    this.points.frustumCulled = false;
    scene.add(this.points);
  }
  update(t, center) { if (!this.N) return; this.mat.uniforms.uTime.value = t; this.mat.uniforms.uCenter.value.copy(center); }
  dispose(scene) { if (this.points) { scene.remove(this.points); this.points.geometry.dispose(); this.mat.dispose(); } }
}

// ------------------------------------------------------------------ campfire (logs + flickering flame sprites)
export function campfire(time) {
  const g = new THREE.Group();
  const logMat = new THREE.MeshStandardMaterial({ color: '#6a4228', roughness: 1 });
  for (let i = 0; i < 4; i++) {
    const l = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.11, 1.0, 6), logMat);
    l.rotation.z = Math.PI / 2; l.rotation.y = (i / 4) * Math.PI; l.position.y = 0.1;
    l.castShadow = true; g.add(l);
  }
  const stoneMat = new THREE.MeshStandardMaterial({ color: '#7d776e', roughness: 1, flatShading: true });
  for (let i = 0; i < 9; i++) { const s = new THREE.Mesh(new THREE.DodecahedronGeometry(0.16, 0), stoneMat); const a = (i / 9) * Math.PI * 2; s.position.set(Math.cos(a) * 0.62, 0.08, Math.sin(a) * 0.62); g.add(s); }
  const flames = [];
  for (let i = 0; i < 3; i++) {
    const f = new THREE.Sprite(new THREE.SpriteMaterial({ map: TEX.glow, color: i === 0 ? '#fff0a0' : i === 1 ? '#ffb347' : '#ff5a1f', transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
    f.position.y = 0.45 + i * 0.12; f.scale.setScalar(1.1 - i * 0.15); g.add(f); flames.push(f);
  }
  const glow = new THREE.Mesh(new THREE.PlaneGeometry(6, 6), new THREE.MeshBasicMaterial({ map: TEX.glow, color: '#ff8a3a', transparent: true, opacity: 0.35, depthWrite: false, blending: THREE.AdditiveBlending }));
  glow.rotation.x = -Math.PI / 2; glow.position.y = 0.03; g.add(glow);
  g.userData.tick = () => {
    const t = time.value;
    flames.forEach((f, i) => { const k = 1 + Math.sin(t * (9 + i * 3) + i) * 0.12 + Math.sin(t * 17 + i * 2) * 0.06; f.scale.set((1.1 - i * 0.15) * k, (1.3 - i * 0.15) * k, 1); f.position.y = 0.45 + i * 0.14 + Math.sin(t * 11 + i) * 0.03; });
    glow.material.opacity = 0.3 + Math.sin(t * 13) * 0.05;
  };
  return g;
}

// ------------------------------------------------------------------ pond / frozen lake
export function pond(radius, frozen) {
  const geo = new THREE.CircleGeometry(radius, 40);
  const p = geo.attributes.position;
  for (let i = 1; i < p.count; i++) { const x = p.getX(i), y = p.getY(i); const a = Math.atan2(y, x); const k = 1 + Math.sin(a * 3) * 0.12 + Math.sin(a * 5 + 1) * 0.07; p.setXY(i, x * k, y * k); }
  const mat = new THREE.MeshStandardMaterial({ color: frozen ? '#cfe9ff' : '#2f6f8a', roughness: frozen ? 0.15 : 0.05, metalness: frozen ? 0.1 : 0.3, transparent: true, opacity: frozen ? 0.92 : 0.85, envMapIntensity: 1.5 });
  const m = new THREE.Mesh(geo, mat);
  m.rotation.x = -Math.PI / 2; m.position.y = 0.03; m.receiveShadow = true;
  const shore = new THREE.Mesh(new THREE.RingGeometry(radius * 0.95, radius * 1.22, 40), new THREE.MeshStandardMaterial({ color: frozen ? '#ffffff' : '#8a7a5a', roughness: 1, transparent: true, opacity: 0.55 }));
  shore.rotation.x = -Math.PI / 2; shore.position.y = 0.02;
  const g = new THREE.Group(); g.add(shore, m);
  return g;
}

// ------------------------------------------------------------------ painterly sky dome with sun glow + cloud bands
export function skyMaterial() {
  return new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: { top: { value: new THREE.Color() }, bottom: { value: new THREE.Color() }, sunDir: { value: new THREE.Vector3(0, 1, 0) }, sunCol: { value: new THREE.Color() }, uTime: { value: 0 }, stars: { value: 0 } },
    vertexShader: 'varying vec3 vP; void main(){ vP = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
    fragmentShader: `varying vec3 vP; uniform vec3 top, bottom, sunCol, sunDir; uniform float uTime, stars;
      float h(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7))) * 43758.5453); }
      float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f); return mix(mix(h(i), h(i+vec2(1,0)), f.x), mix(h(i+vec2(0,1)), h(i+vec2(1,1)), f.x), f.y); }
      void main(){
        float y = vP.y;
        vec3 c = mix(bottom, top, smoothstep(-0.05, 0.55, y));
        float sd = max(0.0, dot(normalize(vP), normalize(sunDir)));
        c += sunCol * (pow(sd, 64.0) * 1.2 + pow(sd, 6.0) * 0.25);
        vec2 uv = vP.xz / max(0.15, y + 0.25) * 1.6 + vec2(uTime * 0.01, 0.0);
        float cl = n(uv) * 0.6 + n(uv * 2.3) * 0.3 + n(uv * 5.1) * 0.1;
        cl = smoothstep(0.55, 0.85, cl) * smoothstep(0.0, 0.25, y);
        c = mix(c, mix(vec3(1.0), sunCol, 0.25) * (0.75 + 0.25 * y), cl * (1.0 - stars) * 0.75);
        if (stars > 0.0) { float s = step(0.9965, h(floor(vP.xz / max(0.1, y + 0.2) * 180.0))); c += vec3(s) * stars * smoothstep(0.1, 0.4, y); }
        gl_FragColor = vec4(c, 1.0);
      }`,
  });
}
