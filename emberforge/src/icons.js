// Icons: 3D renders of heroes/weapons/pets + painted icons for gear, skills, currencies.
import * as THREE from 'three';
import { buildCharacter, charNode, fox, CLIPS } from './assets.js';
import { HEROES, SERIES, RARITIES, ELEMENT_COLORS, PETS , heroLook } from './data.js';

export const ICON = {};
const cv = (w, h = w) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d')]; };

// ------------------------------------------------------------------ 3D renders
export function render3D() {
  const size = 256;
  const canvas = document.createElement('canvas'); canvas.width = canvas.height = size;
  const r = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, preserveDrawingBuffer: true });
  r.setSize(size, size, false);
  r.toneMapping = THREE.ACESFilmicToneMapping; r.toneMappingExposure = 1.1; r.outputColorSpace = THREE.SRGBColorSpace;
  const scene = new THREE.Scene();
  scene.add(new THREE.HemisphereLight('#ffffff', '#5a4a6a', 1.6));
  const key = new THREE.DirectionalLight('#fff3e0', 2.4); key.position.set(2, 3, 4); scene.add(key);
  const rim = new THREE.DirectionalLight('#9fc8ff', 1.4); rim.position.set(-3, 2, -2); scene.add(rim);
  const cam = new THREE.PerspectiveCamera(30, 1, 0.05, 50);
  const shot = (obj, camPos, look, w = size) => {
    scene.add(obj); cam.position.copy(camPos); cam.lookAt(look);
    r.setSize(w, w, false); r.render(scene, cam);
    const url = canvas.toDataURL('image/png');
    scene.remove(obj);
    return url;
  };
  ICON.hero = {}; ICON.heroFull = {}; ICON.weapon = {};
  for (const h of Object.values(HEROES)) {
    const o = buildCharacter(h.model, { ...heroLook(h), show: h.weapons[0].main });
    const m = new THREE.AnimationMixer(o); m.clipAction(CLIPS.Idle).play(); m.update(0.6);
    o.rotation.y = 0.35;
    ICON.hero[h.id] = shot(o, new THREE.Vector3(0.35, 1.55, 2.1), new THREE.Vector3(0, 1.3, 0), 192);
    const o2 = buildCharacter(h.model, { ...heroLook(h), show: h.weapons[3].main });
    const m2 = new THREE.AnimationMixer(o2); m2.clipAction(CLIPS[h.melee ? '2H_Melee_Idle' : 'Idle']).play(); m2.update(0.8);
    o2.rotation.y = 0.45;
    ICON.heroFull[h.id] = shot(o2, new THREE.Vector3(0.6, 1.3, 4.6), new THREE.Vector3(0, 0.95, 0), 320);
    // weapon icons: 1H (variant 0) and 2H (variant 3)
    ICON.weapon[h.id] = [];
    for (const v of [0, 3]) {
      const name = h.weapons[v].main[0];
      const n = charNode(h.model, name) || new THREE.Group();
      n.position.set(0, 0, 0); n.rotation.set(0, 0, 0); n.scale.setScalar(1);
      const g = new THREE.Group(); g.add(n);
      const box = new THREE.Box3().setFromObject(g); const c = box.getCenter(new THREE.Vector3()); const sz = box.getSize(new THREE.Vector3());
      n.position.sub(c);
      g.rotation.z = sz.y > sz.x ? -0.75 : 0; g.rotation.y = 0.5;
      const dim = Math.max(sz.x, sz.y, sz.z);
      ICON.weapon[h.id].push(shot(g, new THREE.Vector3(0, 0, dim * 2.1), new THREE.Vector3(0, 0, 0), 128));
    }
  }
  ICON.pet = {};
  for (const p of Object.values(PETS)) {
    const { obj, clips } = fox();
    obj.traverse((o) => { if (o.isMesh) { if (p.id !== 'ember_fox') { o.material.map = null; o.material.needsUpdate = true; o.material.color.set(p.tint); } o.material.roughness = 0.6; o.material.emissive = new THREE.Color(p.emissive); o.material.emissiveIntensity = p.id === 'ember_fox' ? 0.05 : 0.14; } });
    obj.scale.setScalar(0.012); obj.rotation.y = 0.9;
    const m = new THREE.AnimationMixer(obj); m.clipAction(clips[0]).play(); m.update(0.3);
    ICON.pet[p.id] = shot(obj, new THREE.Vector3(0.2, 0.75, 2.2), new THREE.Vector3(0, 0.38, 0), 160);
  }
  r.dispose();
  r.forceContextLoss();
}

// ------------------------------------------------------------------ painted icons
function roundRect(g, x, y, w, h, r) { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); }
const gearCache = new Map();
export function gearIcon(slot, seriesIdx) {
  const key = slot + seriesIdx;
  if (gearCache.has(key)) return gearCache.get(key);
  const col = SERIES[seriesIdx].color;
  const [c, g] = cv(128);
  g.translate(64, 64);
  const metal = g.createLinearGradient(-40, -40, 40, 40);
  metal.addColorStop(0, '#ffffff'); metal.addColorStop(0.35, col); metal.addColorStop(1, shade(col, -0.45));
  g.fillStyle = metal; g.strokeStyle = shade(col, -0.65); g.lineWidth = 4; g.lineJoin = 'round';
  const dark = shade(col, -0.55);
  switch (slot) {
    case 'helm':
      g.beginPath(); g.moveTo(-38, 18); g.bezierCurveTo(-40, -30, -18, -44, 0, -44); g.bezierCurveTo(18, -44, 40, -30, 38, 18); g.lineTo(26, 30); g.lineTo(-26, 30); g.closePath(); g.fill(); g.stroke();
      g.fillStyle = dark; g.fillRect(-26, -4, 52, 9); g.fillRect(-4, -4, 8, 30);
      g.fillStyle = '#fff6'; g.beginPath(); g.ellipse(-14, -26, 7, 12, -0.5, 0, Math.PI * 2); g.fill();
      g.fillStyle = col; g.beginPath(); g.moveTo(0, -44); g.lineTo(-6, -58); g.lineTo(6, -58); g.closePath(); g.fill();
      break;
    case 'armor':
      g.beginPath(); g.moveTo(-44, -26); g.lineTo(-20, -40); g.quadraticCurveTo(0, -30, 20, -40); g.lineTo(44, -26); g.lineTo(36, 0); g.lineTo(28, -6); g.lineTo(26, 42); g.lineTo(-26, 42); g.lineTo(-28, -6); g.lineTo(-36, 0); g.closePath(); g.fill(); g.stroke();
      g.strokeStyle = dark; g.lineWidth = 3; g.beginPath(); g.moveTo(0, -30); g.lineTo(0, 40); g.moveTo(-24, 10); g.quadraticCurveTo(0, 18, 24, 10); g.stroke();
      g.fillStyle = '#fff5'; g.beginPath(); g.ellipse(-14, -10, 6, 14, 0.2, 0, Math.PI * 2); g.fill();
      break;
    case 'gloves':
      g.beginPath(); g.moveTo(-22, 40); g.lineTo(-24, 0); g.lineTo(-32, -10); g.lineTo(-26, -18); g.lineTo(-16, -8); g.lineTo(-16, -40); g.lineTo(-6, -42); g.lineTo(-4, -14); g.lineTo(-2, -46); g.lineTo(8, -46); g.lineTo(9, -14); g.lineTo(13, -42); g.lineTo(22, -38); g.lineTo(22, -10); g.lineTo(27, -30); g.lineTo(35, -26); g.lineTo(30, 8); g.lineTo(24, 40); g.closePath(); g.fill(); g.stroke();
      g.fillStyle = dark; g.fillRect(-24, 24, 48, 10);
      break;
    case 'boots':
      g.beginPath(); g.moveTo(-26, -44); g.lineTo(10, -44); g.lineTo(12, 10); g.lineTo(42, 22); g.quadraticCurveTo(48, 40, 30, 42); g.lineTo(-28, 42); g.closePath(); g.fill(); g.stroke();
      g.fillStyle = dark; g.fillRect(-27, 30, 70, 8); g.fillRect(-26, -38, 36, 8);
      g.fillStyle = '#fff5'; g.beginPath(); g.ellipse(-12, -10, 5, 16, 0, 0, Math.PI * 2); g.fill();
      break;
    case 'ring': {
      g.lineWidth = 12; g.strokeStyle = metal; g.beginPath(); g.ellipse(0, 12, 30, 26, 0, 0, Math.PI * 2); g.stroke();
      g.lineWidth = 3; g.strokeStyle = dark; g.beginPath(); g.ellipse(0, 12, 36, 32, 0, 0, Math.PI * 2); g.stroke();
      const gem = g.createRadialGradient(-6, -32, 2, 0, -26, 20); gem.addColorStop(0, '#fff'); gem.addColorStop(0.4, col); gem.addColorStop(1, shade(col, -0.5));
      g.fillStyle = gem; g.beginPath(); g.moveTo(0, -48); g.lineTo(18, -30); g.lineTo(0, -10); g.lineTo(-18, -30); g.closePath(); g.fill(); g.strokeStyle = '#fff'; g.lineWidth = 2; g.stroke();
      break;
    }
    default: break;
  }
  const url = c.toDataURL();
  gearCache.set(key, url);
  return url;
}
export function shade(hex, amt) {
  const c = new THREE.Color(hex);
  if (amt < 0) c.multiplyScalar(1 + amt); else c.lerp(new THREE.Color('#fff'), amt);
  return '#' + c.getHexString();
}
export function rarityBg(r) { const c = RARITIES[r].color; return `radial-gradient(circle at 50% 35%, ${shade(c, 0.15)}55, ${shade(c, -0.55)} 75%)`; }

const skillCache = new Map();
export function skillIcon(heroId, sk) {
  const key = heroId + sk.id;
  if (skillCache.has(key)) return skillCache.get(key);
  const [c1, c2] = ELEMENT_COLORS[HEROES[heroId].element];
  const [c, g] = cv(128);
  const bg = g.createRadialGradient(64, 50, 4, 64, 64, 80); bg.addColorStop(0, shade(c2, -0.1)); bg.addColorStop(1, shade(c2, -0.8));
  roundRect(g, 4, 4, 120, 120, 26); g.fillStyle = bg; g.fill();
  g.lineWidth = 5; g.strokeStyle = shade(c1, -0.1); g.stroke();
  g.translate(64, 64);
  g.shadowColor = c1; g.shadowBlur = 18;
  g.fillStyle = '#fff'; g.strokeStyle = '#fff'; g.lineWidth = 7; g.lineCap = 'round'; g.lineJoin = 'round';
  const glyph = {
    strike: () => { g.beginPath(); g.moveTo(-34, 34); g.lineTo(30, -30); g.stroke(); g.beginPath(); g.moveTo(16, -36); g.lineTo(36, -36); g.lineTo(36, -16); g.stroke(); g.lineWidth = 4; g.beginPath(); g.arc(-10, 10, 30, -2.4, -0.6); g.stroke(); },
    wave: () => { for (let i = 0; i < 3; i++) { g.beginPath(); g.arc(-40, 0, 24 + i * 16, -0.8, 0.8); g.stroke(); } },
    nova: () => { for (let i = 0; i < 12; i++) { const a = (i / 12) * Math.PI * 2; g.beginPath(); g.moveTo(Math.cos(a) * 14, Math.sin(a) * 14); g.lineTo(Math.cos(a) * 40, Math.sin(a) * 40); g.stroke(); } g.beginPath(); g.arc(0, 0, 10, 0, Math.PI * 2); g.fill(); },
    rain: () => { for (let i = 0; i < 5; i++) { const x = -32 + i * 16; g.beginPath(); g.moveTo(x + 8, -36 + (i % 2) * 10); g.lineTo(x - 4, 0 + (i % 2) * 10); g.stroke(); } g.beginPath(); g.ellipse(0, 30, 36, 8, 0, 0, Math.PI * 2); g.stroke(); },
    projectile: () => { g.beginPath(); g.arc(18, -18, 15, 0, Math.PI * 2); g.fill(); for (let i = 0; i < 3; i++) { g.beginPath(); g.moveTo(4 - i * 8, -4 + i * 8); g.lineTo(-34 + i * 4, 30 - i * 4); g.stroke(); } },
    multishot: () => { for (const a of [-0.45, 0, 0.45]) { g.save(); g.rotate(a); g.beginPath(); g.moveTo(0, 38); g.lineTo(0, -32); g.stroke(); g.beginPath(); g.moveTo(-9, -22); g.lineTo(0, -38); g.lineTo(9, -22); g.stroke(); g.restore(); } },
    meteor: () => { g.beginPath(); g.arc(14, 14, 18, 0, Math.PI * 2); g.fill(); g.lineWidth = 9; g.beginPath(); g.moveTo(-36, -36); g.lineTo(2, 2); g.stroke(); g.lineWidth = 5; g.beginPath(); g.moveTo(-20, -40); g.lineTo(6, -12); g.stroke(); g.beginPath(); g.moveTo(-40, -20); g.lineTo(-12, 6); g.stroke(); },
    dash: () => { g.beginPath(); g.moveTo(-36, 0); g.lineTo(20, 0); g.stroke(); g.beginPath(); g.moveTo(8, -20); g.lineTo(36, 0); g.lineTo(8, 20); g.stroke(); g.lineWidth = 4; g.beginPath(); g.moveTo(-36, -16); g.lineTo(0, -16); g.moveTo(-36, 16); g.lineTo(0, 16); g.stroke(); },
    buff: () => { g.beginPath(); g.moveTo(0, -38); g.lineTo(28, -6); g.lineTo(10, -6); g.lineTo(10, 34); g.lineTo(-10, 34); g.lineTo(-10, -6); g.lineTo(-28, -6); g.closePath(); g.fill(); },
    heal: () => { g.beginPath(); g.moveTo(0, 34); g.bezierCurveTo(-44, 6, -30, -36, 0, -16); g.bezierCurveTo(30, -36, 44, 6, 0, 34); g.fill(); },
    shield: () => { g.beginPath(); g.moveTo(0, -38); g.lineTo(32, -26); g.quadraticCurveTo(32, 18, 0, 38); g.quadraticCurveTo(-32, 18, -32, -26); g.closePath(); g.stroke(); g.beginPath(); g.moveTo(0, -24); g.lineTo(0, 24); g.stroke(); },
  }[sk.kind];
  glyph && glyph();
  const url = c.toDataURL();
  skillCache.set(key, url);
  return url;
}

export function currencyIcons() {
  const mk = (draw) => { const [c, g] = cv(64); draw(g); return c.toDataURL(); };
  ICON.gold = mk((g) => { const r = g.createRadialGradient(24, 22, 2, 32, 32, 30); r.addColorStop(0, '#fff6b0'); r.addColorStop(0.5, '#ffc21a'); r.addColorStop(1, '#a86a00'); g.fillStyle = r; g.beginPath(); g.arc(32, 32, 26, 0, Math.PI * 2); g.fill(); g.strokeStyle = '#7a4a00'; g.lineWidth = 3; g.stroke(); g.fillStyle = '#a86a00'; g.font = 'bold 28px serif'; g.textAlign = 'center'; g.fillText('✦', 32, 42); });
  ICON.diamond = mk((g) => { const r = g.createLinearGradient(10, 10, 54, 54); r.addColorStop(0, '#e8fbff'); r.addColorStop(0.5, '#5fd0ff'); r.addColorStop(1, '#2a6bd8'); g.fillStyle = r; g.beginPath(); g.moveTo(14, 24); g.lineTo(24, 10); g.lineTo(40, 10); g.lineTo(50, 24); g.lineTo(32, 56); g.closePath(); g.fill(); g.strokeStyle = '#fff'; g.lineWidth = 2; g.stroke(); g.beginPath(); g.moveTo(14, 24); g.lineTo(50, 24); g.moveTo(24, 10); g.lineTo(32, 24); g.lineTo(40, 10); g.moveTo(32, 24); g.lineTo(32, 56); g.stroke(); });
  ICON.iron = mk((g) => { const r = g.createLinearGradient(0, 18, 0, 50); r.addColorStop(0, '#e6ebf0'); r.addColorStop(1, '#6a7580'); g.fillStyle = r; g.beginPath(); g.moveTo(8, 44); g.lineTo(16, 22); g.lineTo(48, 22); g.lineTo(56, 44); g.closePath(); g.fill(); g.strokeStyle = '#3a4048'; g.lineWidth = 3; g.stroke(); g.fillStyle = '#ffffff88'; g.fillRect(18, 26, 26, 5); });
  ICON.ore = mk((g) => { g.fillStyle = '#6a5a6a'; g.beginPath(); g.moveTo(8, 44); g.lineTo(14, 22); g.lineTo(32, 12); g.lineTo(52, 22); g.lineTo(56, 44); g.lineTo(34, 54); g.closePath(); g.fill(); g.strokeStyle = '#2a222a'; g.lineWidth = 3; g.stroke(); for (const [x, y, c] of [[22, 30, '#ff9a3d'], [38, 26, '#7fd8ff'], [34, 42, '#c08bff']]) { g.fillStyle = c; g.beginPath(); g.moveTo(x, y - 6); g.lineTo(x + 5, y); g.lineTo(x, y + 6); g.lineTo(x - 5, y); g.fill(); } });
  ICON.hammer = mk((g) => { g.save(); g.translate(32, 32); g.rotate(-0.6); g.fillStyle = '#8a5a32'; g.fillRect(-4, -6, 8, 34); const r = g.createLinearGradient(0, -24, 0, -4); r.addColorStop(0, '#f0f3f6'); r.addColorStop(1, '#7a8590'); g.fillStyle = r; g.fillRect(-20, -24, 40, 18); g.strokeStyle = '#30363c'; g.lineWidth = 3; g.strokeRect(-20, -24, 40, 18); g.restore(); });
  ICON.anvil = (() => { const [c, g] = cv(256); const r = g.createLinearGradient(0, 60, 0, 220); r.addColorStop(0, '#c9d0d8'); r.addColorStop(0.5, '#6a737d'); r.addColorStop(1, '#2a2f36'); g.fillStyle = r; g.beginPath(); g.moveTo(30, 80); g.lineTo(226, 80); g.quadraticCurveTo(220, 112, 180, 118); g.lineTo(160, 150); g.lineTo(196, 200); g.lineTo(60, 200); g.lineTo(96, 150); g.lineTo(78, 118); g.quadraticCurveTo(10, 118, 30, 80); g.closePath(); g.fill(); g.strokeStyle = '#1a1d22'; g.lineWidth = 6; g.stroke(); g.fillStyle = '#ffffff55'; g.fillRect(50, 86, 160, 8); return c.toDataURL(); })();
}
export function eggIcon(color) {
  const [c, g] = cv(128);
  const r = g.createRadialGradient(50, 44, 6, 64, 70, 60); r.addColorStop(0, '#ffffff'); r.addColorStop(0.35, color); r.addColorStop(1, shade(color, -0.6));
  g.fillStyle = r; g.beginPath(); g.ellipse(64, 70, 38, 50, 0, 0, Math.PI * 2); g.fill();
  g.strokeStyle = '#ffffff66'; g.lineWidth = 4; g.beginPath(); g.moveTo(30, 66); for (let i = 0; i < 7; i++) g.lineTo(36 + i * 9, i % 2 ? 58 : 70); g.stroke();
  for (let i = 0; i < 6; i++) { g.fillStyle = '#ffffff88'; g.beginPath(); g.arc(40 + Math.random() * 50, 80 + Math.random() * 30, 3 + Math.random() * 3, 0, Math.PI * 2); g.fill(); }
  return c.toDataURL();
}
export function charmIcon(color) {
  const [c, g] = cv(96);
  g.translate(48, 48);
  const r = g.createRadialGradient(-8, -10, 2, 0, 0, 34); r.addColorStop(0, '#fff'); r.addColorStop(0.4, color); r.addColorStop(1, shade(color, -0.6));
  g.fillStyle = r; g.beginPath(); for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2 - Math.PI / 2; g.lineTo(Math.cos(a) * 30, Math.sin(a) * 30); } g.closePath(); g.fill();
  g.strokeStyle = '#ffd23f'; g.lineWidth = 4; g.stroke();
  g.strokeStyle = '#fff8'; g.lineWidth = 2; g.beginPath(); g.moveTo(0, -30); g.lineTo(0, 30); g.moveTo(-26, -15); g.lineTo(26, 15); g.moveTo(26, -15); g.lineTo(-26, 15); g.stroke();
  return c.toDataURL();
}
