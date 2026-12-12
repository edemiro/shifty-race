// Renderer, sky, sun, fog and image-based lighting for each time of day.
import * as THREE from 'three';
import { Sky } from 'three/examples/jsm/objects/Sky.js';

export const TIMES = {
  day: {
    label: 'Day', elev: 50, azim: 135, turbidity: 4.5, rayleigh: 1.4, mie: 0.005, mieG: 0.8, exposure: 0.42,
    sun: '#fff3e2', sunI: 2.3, hemiSky: '#cfe0ff', hemiGround: '#6f6452', hemiI: 0.42, envI: 0.65, fog: '#c3d2e2', fogD: 0.0011, night: 0,
  },
  sunset: {
    label: 'Sunset', elev: 7, azim: 255, turbidity: 9, rayleigh: 2.6, mie: 0.012, mieG: 0.86, exposure: 0.55,
    sun: '#ffb27a', sunI: 2.4, hemiSky: '#ffcfaa', hemiGround: '#3f3546', hemiI: 0.55, envI: 0.9, fog: '#d99f86', fogD: 0.0013, night: 0.35,
  },
  night: {
    label: 'Night', elev: 38, azim: 60, exposure: 1.05,
    sun: '#9fb4ff', sunI: 0.75, hemiSky: '#4a5c96', hemiGround: '#1a1820', hemiI: 0.95, fog: '#0d1426', fogD: 0.0016, night: 1,
  },
};

export function createRenderer(canvas, quality) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: quality !== 'low', powerPreference: 'high-performance', stencil: false });
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.shadowMap.enabled = quality !== 'low';
  renderer.shadowMap.type = THREE.PCFShadowMap;
  return renderer;
}

export function pixelRatioFor(quality) {
  const dpr = window.devicePixelRatio || 1;
  if (quality === 'low') return Math.min(dpr, 1);
  if (quality === 'high') return Math.min(dpr, 2);
  return Math.min(dpr, 1.6);
}

// gradient night dome with city glow + stars + moon
function nightSky() {
  const g = new THREE.Group();
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: { top: { value: new THREE.Color('#030614') }, mid: { value: new THREE.Color('#0d1836') }, glow: { value: new THREE.Color('#4a3558') } },
    vertexShader: 'varying vec3 vP; void main(){ vP = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
    fragmentShader: `varying vec3 vP; uniform vec3 top, mid, glow;
      void main(){ float h = vP.y; vec3 c = mix(mid, top, smoothstep(0.05, 0.6, h)); c = mix(c, glow, exp(-max(h,0.0)*14.0)*0.85); if (h < 0.0) c = mix(glow*0.6, vec3(0.02,0.02,0.04), smoothstep(0.0,-0.2,h)); gl_FragColor = vec4(c,1.0); }`,
  });
  g.add(new THREE.Mesh(new THREE.SphereGeometry(4000, 32, 16), mat));
  const N = 1400, pos = new Float32Array(N * 3), col = new Float32Array(N * 3);
  for (let i = 0; i < N; i++) {
    const u = Math.random(), v = Math.random() * 0.9 + 0.08;
    const th = u * Math.PI * 2, ph = Math.acos(1 - v);
    const r = 3800;
    pos[i * 3] = Math.sin(ph) * Math.cos(th) * r; pos[i * 3 + 1] = Math.cos(ph) * r; pos[i * 3 + 2] = Math.sin(ph) * Math.sin(th) * r;
    const b = 0.4 + Math.random() * 0.6; col[i * 3] = b; col[i * 3 + 1] = b; col[i * 3 + 2] = b * (0.9 + Math.random() * 0.2);
  }
  const sg = new THREE.BufferGeometry();
  sg.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  sg.setAttribute('color', new THREE.BufferAttribute(col, 3));
  g.add(new THREE.Points(sg, new THREE.PointsMaterial({ size: 6, sizeAttenuation: true, vertexColors: true, fog: false, depthWrite: false })));
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const x = c.getContext('2d');
  const gr = x.createRadialGradient(64, 64, 10, 64, 64, 64);
  gr.addColorStop(0, 'rgba(255,250,235,1)'); gr.addColorStop(0.32, 'rgba(255,248,225,1)'); gr.addColorStop(0.36, 'rgba(200,210,255,0.35)'); gr.addColorStop(1, 'rgba(120,140,255,0)');
  x.fillStyle = gr; x.fillRect(0, 0, 128, 128);
  const moon = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(c), fog: false, depthWrite: false }));
  moon.scale.set(380, 380, 1);
  moon.position.setFromSphericalCoords(3500, THREE.MathUtils.degToRad(90 - 38), THREE.MathUtils.degToRad(60));
  g.add(moon);
  return g;
}

// Builds sky + lights for a scene. Returns handle with update(center) to keep shadows around the player.
export function setupEnvironment(renderer, scene, timeKey, opts = {}) {
  const T = TIMES[timeKey] || TIMES.day;
  renderer.toneMappingExposure = T.exposure;
  const group = new THREE.Group();
  scene.add(group);
  let skyObj;
  const sunDir = new THREE.Vector3().setFromSphericalCoords(1, THREE.MathUtils.degToRad(90 - T.elev), THREE.MathUtils.degToRad(T.azim));
  const isNight = T.night >= 1;
  if (isNight) {
    skyObj = nightSky();
  } else {
    const sky = new Sky();
    sky.scale.setScalar(8000);
    const u = sky.material.uniforms;
    u.turbidity.value = T.turbidity; u.rayleigh.value = T.rayleigh;
    u.mieCoefficient.value = T.mie; u.mieDirectionalG.value = T.mieG;
    u.sunPosition.value.copy(sunDir);
    skyObj = sky;
  }
  group.add(skyObj);

  // environment map from the sky (car paint & glass reflections)
  const pm = new THREE.PMREMGenerator(renderer);
  const envScene = new THREE.Scene();
  const envSky = isNight ? nightSky() : skyObj.clone();
  envScene.add(envSky);
  if (isNight) {
    // city lights for reflections
    const lm = new THREE.MeshBasicMaterial({ color: '#ffcf8a' });
    for (let i = 0; i < 26; i++) {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(260, 40), lm);
      const a = (i / 26) * Math.PI * 2;
      m.position.set(Math.cos(a) * 1500, 60 + (i % 3) * 30, Math.sin(a) * 1500);
      m.lookAt(0, 60, 0);
      envScene.add(m);
    }
  }
  const envRT = pm.fromScene(envScene, 0.02, 1, 9000);
  scene.environment = envRT.texture;
  scene.environmentIntensity = isNight ? 0.55 : (T.envI || 1);
  pm.dispose();

  scene.fog = new THREE.FogExp2(new THREE.Color(T.fog), opts.fogScale ? T.fogD * opts.fogScale : T.fogD);
  if (!isNight) scene.background = null; else scene.background = new THREE.Color('#05070f');

  const hemi = new THREE.HemisphereLight(T.hemiSky, T.hemiGround, T.hemiI);
  group.add(hemi);
  const sun = new THREE.DirectionalLight(T.sun, T.sunI);
  sun.position.copy(sunDir).multiplyScalar(120);
  sun.castShadow = renderer.shadowMap.enabled;
  const sz = opts.shadowSize || 38;
  sun.shadow.mapSize.set(opts.shadowRes || 1024, opts.shadowRes || 1024);
  Object.assign(sun.shadow.camera, { left: -sz, right: sz, top: sz, bottom: -sz, near: 1, far: 400 });
  sun.shadow.bias = -0.0008;
  sun.shadow.normalBias = 0.09;
  group.add(sun);
  group.add(sun.target);

  return {
    T, sun, hemi, group, sunDir,
    night: T.night,
    update(center) {
      sun.target.position.copy(center);
      sun.position.copy(center).addScaledVector(sunDir, 150);
      skyObj.position.set(center.x, 0, center.z);
    },
    dispose() {
      scene.remove(group);
      envRT.dispose();
      scene.environment = null;
    },
  };
}
