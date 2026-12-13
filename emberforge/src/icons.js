// Icons: 3D renders of heroes/weapons/pets + painted icons for gear, skills, currencies.
import * as THREE from 'three';
import { buildCharacter, charNode, fox, CLIPS , foxSkin } from './assets.js';
import { createAnimal } from 'procedural-animals';
import { HEROES, SERIES, RARITIES, ELEMENT_COLORS, PETS , heroLook , GRAB_PETS , EGGS } from './data.js';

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
  // animal portraits are rendered in the background (procedural-animals builds are async); eggs until then
  ICON.pet = {}; ICON.grab = {};
  for (const p of Object.values(PETS)) ICON.pet[p.id] = eggIcon((EGGS.find((e) => e.pet === p.id) || {}).color || p.emissive);
  for (const p of GRAB_PETS) ICON.grab[p.id] = eggIcon(p.emissive);
  r.dispose();
  r.forceContextLoss();
}

// ------------------------------------------------------------------ painted icons
function roundRect(g, x, y, w, h, r) { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); }
const gearCache = new Map();
const rgba = (hex, a) => { const c = new THREE.Color(hex); return `rgba(${Math.round(c.r * 255)},${Math.round(c.g * 255)},${Math.round(c.b * 255)},${a})`; };
// SVG paths in a -50..50 box; painted with metal gradients, bevel light, gold trim and a gem in the series colour
const GEAR = {
  helm: { p: 'M-40 20 C-44 -26 -22 -48 0 -48 C22 -48 44 -26 40 20 L32 40 L14 40 L12 14 L-12 14 L-14 40 L-32 40 Z',
    d: (g, gold, dark) => { g.fillStyle = dark; g.beginPath(); g.roundRect(-26, -6, 52, 9, 4); g.fill(); g.fillStyle = gold; g.fillRect(-3, -48, 6, 54); [[-30, 22], [30, 22], [-22, -26], [22, -26]].forEach(([x, y]) => { g.beginPath(); g.arc(x, y, 3.2, 0, 7); g.fill(); }); }, gem: [0, -30, 8] },
  armor: { p: 'M-46 -24 L-22 -42 Q0 -32 22 -42 L46 -24 L38 4 L28 -4 L27 44 L-27 44 L-28 -4 L-38 4 Z',
    d: (g, gold, dark) => { g.strokeStyle = dark; g.lineWidth = 3; g.beginPath(); g.moveTo(0, -30); g.lineTo(0, 44); g.moveTo(-26, 14); g.quadraticCurveTo(0, 22, 26, 14); g.moveTo(-26, 30); g.quadraticCurveTo(0, 37, 26, 30); g.stroke(); g.strokeStyle = gold; g.lineWidth = 4; g.beginPath(); g.moveTo(-22, -40); g.quadraticCurveTo(0, -28, 22, -40); g.stroke(); }, gem: [0, -16, 9] },
  gloves: { p: 'M-24 44 L-26 2 L-36 -8 L-28 -18 L-17 -8 L-17 -40 Q-11 -46 -5 -40 L-4 -14 L-2 -46 Q4 -52 10 -46 L10 -14 L14 -42 Q20 -47 25 -40 L23 -8 L28 -30 Q34 -34 37 -27 L28 12 L26 44 Z',
    d: (g, gold, dark) => { g.fillStyle = gold; g.beginPath(); g.roundRect(-27, 26, 54, 12, 4); g.fill(); g.strokeStyle = dark; g.lineWidth = 2.5; g.beginPath(); [-11, 4, 19].forEach((x) => { g.moveTo(x - 4, -22); g.lineTo(x + 4, -22); }); g.moveTo(-24, 6); g.lineTo(26, 6); g.stroke(); }, gem: [0, 32, 6] },
  boots: { p: 'M-28 -46 L10 -46 L12 8 L40 20 Q50 42 30 44 L-30 44 Z',
    d: (g, gold, dark) => { g.fillStyle = dark; g.fillRect(-30, 34, 76, 10); g.fillStyle = gold; g.beginPath(); g.roundRect(-30, -42, 42, 10, 4); g.fill(); g.strokeStyle = dark; g.lineWidth = 2.5; g.beginPath(); g.moveTo(-26, -6); g.lineTo(10, -6); g.moveTo(-26, 12); g.lineTo(12, 12); g.stroke(); }, gem: [-9, -37, 5.5] },
  ring: { p: 'M0 -6 A40 34 0 1 1 -0.01 -6 Z M0 4 A28 23 0 1 0 0.01 4 Z', even: true,
    d: (g, gold) => { g.strokeStyle = gold; g.lineWidth = 2; g.beginPath(); g.ellipse(0, 28, 34, 29, 0, Math.PI * 1.1, Math.PI * 1.9); g.stroke(); }, gem: [0, -18, 15] },
};
function paintGem(g, x, y, r, col) {
  g.save(); g.translate(x, y);
  g.shadowColor = col; g.shadowBlur = 14;
  const gr = g.createRadialGradient(-r * 0.35, -r * 0.4, r * 0.1, 0, 0, r * 1.1); gr.addColorStop(0, '#ffffff'); gr.addColorStop(0.35, shade(col, 0.25)); gr.addColorStop(1, shade(col, -0.55));
  g.fillStyle = gr; g.beginPath(); g.moveTo(0, -r); g.lineTo(r, -r * 0.2); g.lineTo(r * 0.6, r); g.lineTo(-r * 0.6, r); g.lineTo(-r, -r * 0.2); g.closePath(); g.fill();
  g.shadowBlur = 0; g.strokeStyle = 'rgba(255,255,255,.85)'; g.lineWidth = 1.4; g.stroke();
  g.fillStyle = 'rgba(255,255,255,.8)'; g.beginPath(); g.ellipse(-r * 0.3, -r * 0.35, r * 0.25, r * 0.15, -0.6, 0, 7); g.fill();
  g.restore();
}
export function gearIcon(slot, seriesIdx) {
  const key = slot + seriesIdx;
  if (gearCache.has(key)) return gearCache.get(key);
  const col = SERIES[seriesIdx].color, G2 = GEAR[slot];
  const [c, g] = cv(128);
  const halo = g.createRadialGradient(64, 62, 4, 64, 64, 62); halo.addColorStop(0, rgba(col, 0.5)); halo.addColorStop(1, rgba(col, 0)); g.fillStyle = halo; g.fillRect(0, 0, 128, 128);
  g.translate(64, 64);
  const path = new Path2D(G2.p), rule = G2.even ? 'evenodd' : 'nonzero';
  g.save(); g.shadowColor = 'rgba(0,0,0,.7)'; g.shadowBlur = 10; g.shadowOffsetY = 5; g.fillStyle = '#000'; g.fill(path, rule); g.restore();
  const metal = g.createLinearGradient(-46, -50, 42, 50);
  metal.addColorStop(0, shade(col, 0.8)); metal.addColorStop(0.22, shade(col, 0.35)); metal.addColorStop(0.5, shade(col, -0.05)); metal.addColorStop(0.78, shade(col, -0.4)); metal.addColorStop(1, shade(col, -0.65));
  g.fillStyle = metal; g.fill(path, rule);
  g.save(); g.clip(path, rule);
  const sheen = g.createLinearGradient(0, -50, 0, 50); sheen.addColorStop(0, 'rgba(255,255,255,.55)'); sheen.addColorStop(0.42, 'rgba(255,255,255,0)'); sheen.addColorStop(1, 'rgba(0,0,0,.4)');
  g.fillStyle = sheen; g.fillRect(-60, -60, 120, 120);
  g.fillStyle = 'rgba(255,255,255,.35)'; g.beginPath(); g.ellipse(-18, -22, 8, 20, 0.5, 0, 7); g.fill();
  const goldG = g.createLinearGradient(0, -50, 0, 50); goldG.addColorStop(0, '#fff3c0'); goldG.addColorStop(0.5, '#ffcf4a'); goldG.addColorStop(1, '#a8701e');
  G2.d(g, goldG, shade(col, -0.72));
  g.restore();
  g.lineJoin = 'round'; g.lineWidth = 3.5; g.strokeStyle = shade(col, -0.78); g.stroke(path);
  g.lineWidth = 1.2; g.strokeStyle = 'rgba(255,255,255,.35)'; g.stroke(path);
  paintGem(g, G2.gem[0], G2.gem[1], G2.gem[2], col);
  // sparkle
  g.fillStyle = '#fff'; g.save(); g.translate(30, -34); g.beginPath(); for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2, r = i % 2 ? 2 : 8; g.lineTo(Math.cos(a) * r, Math.sin(a) * r); } g.fill(); g.restore();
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
export function skillIcon(heroId, sk, round = false) {
  const key = heroId + sk.id + (round ? 'o' : '');
  if (skillCache.has(key)) return skillCache.get(key);
  const [c1, c2] = ELEMENT_COLORS[HEROES[heroId].element];
  const [c, g] = cv(128);
  const shape = (pad, r) => { if (round) { g.beginPath(); g.arc(64, 64, 64 - pad, 0, Math.PI * 2); } else roundRect(g, pad, pad, 128 - 2 * pad, 128 - 2 * pad, r); };
  const bg = g.createRadialGradient(64, 54, 4, 64, 64, 86); bg.addColorStop(0, shade(c2, 0.15)); bg.addColorStop(0.45, shade(c2, -0.35)); bg.addColorStop(1, '#0c0612');
  shape(4, 28); g.fillStyle = bg; g.fill();
  g.save(); g.clip(); g.translate(64, 64); g.globalAlpha = 0.16; g.fillStyle = shade(c1, 0.4);
  for (let i = 0; i < 16; i++) { g.rotate(Math.PI / 8); g.beginPath(); g.moveTo(0, 0); g.lineTo(-6, -90); g.lineTo(6, -90); g.closePath(); g.fill(); }
  g.restore();
  const ring = g.createLinearGradient(0, 0, 128, 128); ring.addColorStop(0, '#fff3c0'); ring.addColorStop(0.5, '#d9a24a'); ring.addColorStop(1, '#6a4416');
  shape(4, 28); g.lineWidth = 6; g.strokeStyle = ring; g.stroke();
  shape(10, 22); g.lineWidth = 2; g.strokeStyle = rgba(c1, 0.8); g.stroke();
  g.translate(64, 64);
  g.lineCap = 'round'; g.lineJoin = 'round';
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
  if (glyph) {
    // pass 1: wide coloured glow, pass 2: bright core, pass 3: white-hot centre
    g.save(); g.shadowColor = c1; g.shadowBlur = 26; g.fillStyle = shade(c1, 0.1); g.strokeStyle = shade(c1, 0.1); g.lineWidth = 12; glyph(); g.restore();
    g.save(); g.shadowColor = c2; g.shadowBlur = 10; g.fillStyle = shade(c1, 0.55); g.strokeStyle = shade(c1, 0.55); g.lineWidth = 7; glyph(); g.restore();
    g.save(); g.fillStyle = '#ffffff'; g.strokeStyle = '#ffffff'; g.lineWidth = 3; g.globalAlpha = 0.9; glyph(); g.restore();
  }
  g.setTransform(1, 0, 0, 1, 0, 0);
  shape(8, 22); g.save(); g.clip();
  const gloss = g.createLinearGradient(0, 8, 0, 64); gloss.addColorStop(0, 'rgba(255,255,255,.22)'); gloss.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gloss; g.beginPath(); g.ellipse(64, 20, 70, 40, 0, 0, Math.PI * 2); g.fill(); g.restore();
  const url = c.toDataURL();
  skillCache.set(key, url);
  return url;
}

export const skillIconRound = (heroId, sk) => skillIcon(heroId, sk, true);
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

// ------------------------------------------------------------------ animal portraits (async, one at a time)
const portraitQ = [], portraitDone = new Set(), portraitFns = new Set();
let portraitBusy = false, pr = null;
export const onPortrait = (f) => portraitFns.add(f);
export function requestPortraits(list) {
  for (const [kind, def] of list) { const key = kind + ':' + def.id; if (portraitDone.has(key) || portraitQ.some((q) => q.key === key)) continue; portraitQ.push({ key, kind, def }); }
  pumpPortraits();
}
async function pumpPortraits() {
  if (portraitBusy) return;
  portraitBusy = true;
  while (portraitQ.length) {
    const q = portraitQ.shift();
    try { const url = await renderAnimal(q.def); portraitDone.add(q.key); (q.kind === 'pet' ? ICON.pet : ICON.grab)[q.def.id] = url; portraitFns.forEach((f) => f(q)); } catch (e) { console.warn('portrait', e); }
  }
  portraitBusy = false;
}
async function renderAnimal(def) {
  const a = await createAnimal(def.species, { seed: def.seed || 1, variant: def.variant, age: 'adult', quality: 'low', ground: () => 0, heading: 0.95 });
  for (let i = 0; i < 12; i++) a.update(0.05);
  if (!pr) {
    const canvas = document.createElement('canvas');
    const r = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, preserveDrawingBuffer: true });
    r.setSize(192, 192, false); r.outputColorSpace = THREE.SRGBColorSpace; r.toneMapping = THREE.ACESFilmicToneMapping;
    const scene = new THREE.Scene();
    scene.add(new THREE.HemisphereLight('#fff6e8', '#4a3a5a', 2.2));
    const d = new THREE.DirectionalLight('#ffffff', 2.4); d.position.set(3, 5, 4); scene.add(d);
    const rim = new THREE.DirectionalLight('#ffd9a0', 1.6); rim.position.set(-4, 3, -4); scene.add(rim);
    pr = { canvas, r, scene, cam: new THREE.PerspectiveCamera(28, 1, 0.02, 50) };
  }
  pr.scene.add(a.object);
  a.object.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(a.object), c = box.getCenter(new THREE.Vector3()), sz = box.getSize(new THREE.Vector3());
  const dim = Math.max(sz.x, sz.y, sz.z);
  pr.cam.position.set(c.x + dim * 0.95, c.y + dim * 0.38, c.z + dim * 1.55); pr.cam.lookAt(c.x, c.y - sz.y * 0.05, c.z);
  pr.r.render(pr.scene, pr.cam);
  const url = pr.canvas.toDataURL('image/png');
  pr.scene.remove(a.object); a.dispose();
  return url;
}
